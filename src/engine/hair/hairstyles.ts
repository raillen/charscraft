import * as THREE from 'three';
import { CharacterConfig } from '../../types/character';
import { hashSeed, SeededRandom } from '../../core/prng';
import {
  deformHeadPoint,
  HeadSurfaceParams,
  sampleHeadSurface,
  sphericalAnglesToUnitDir,
} from '../anatomy/faceSurface';
import { FaceLandmarks } from '../anatomy/landmarks';
import { getRadialSegments, createLoftGeometry, LoftRing } from '../geometryHelpers';
import { MaterialSpec } from '../shaderSystem';
import {
  createCohesiveAfroGeometry,
  createConformingBobShellGeometry,
  createConformingHairCapGeometry,
  getHeadwearHairFit,
} from './scalp';
import { createParallelTransportHairLockGeometry } from './hairLocks';

export interface BuildHairContext {
  config: CharacterConfig;
  surfaceParams: HeadSurfaceParams;
  landmarks: FaceLandmarks;
  makeMat: (spec: MaterialSpec) => THREE.Material;
}

/**
 * Helper to blend two hex colors smoothly in sRGB space and return a #RRGGBB hex string.
 */
function blendHex(hexA: string, hexB: string, t: number): string {
  const a = new THREE.Color(hexA);
  const b = new THREE.Color(hexB);
  a.lerp(b, THREE.MathUtils.clamp(t, 0, 1));
  return `#${a.getHexString()}`;
}

function shadeHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

/**
 * Computes a coherent root/mid/tip vertex-color trio for a sculpted hair lock.
 * Secondary color appears only as subtle cohesive highlights or tip gradients —
 * never jarring polka dots or alternating stripes.
 */
function resolveLockGradient(
  primary: string,
  secondary: string,
  highlights: number,
  highlightStrength = 0.0
): { rootColor: string; midColor: string; tipColor: string } {
  const rootColor = shadeHex(primary, 0.8);
  const hl = THREE.MathUtils.clamp(highlights * highlightStrength, 0, 0.72);
  const midColor = hl > 0.04 ? blendHex(primary, secondary, hl * 0.45) : primary;
  const tipColor =
    hl > 0.04
      ? blendHex(primary, secondary, hl)
      : blendHex(primary, '#ffffff', 0.08);
  return { rootColor, midColor, tipColor };
}

/**
 * Builds the complete modular hair group for a character using:
 * - Real deformed cranial scalp conformity (`deformHeadPoint`)
 * - Parallel-transport sculpted ribbon locks
 * - Single cohesive sculpted afro volume (zero floating icosahedron balls)
 * - Deterministic sub-seed placement (`hashSeed(seed|hair|style)`)
 * - Headwear compression & clearance (`getHeadwearHairFit`)
 * - Full Voxel/Blocky stylistic parity
 */
export function buildModularHairGroup(ctx: BuildHairContext): THREE.Group | null {
  const { config, surfaceParams, landmarks, makeMat } = ctx;
  const hs = config.hair.style;
  if (hs === 'bald') return null;

  const style = config.artStyle;
  const poly = config.materials.polyDensity;
  const r = surfaceParams.radius;
  const fw = surfaceParams.head.faceWidth * (config.body.gender === 'feminine' ? 0.96 : 1.0);
  const vol = config.hair.volume;
  const len = config.hair.length;
  const cy = r * 0.96;

  const fit = getHeadwearHairFit(config.accessories.headwear);
  const hatScale = fit.crownScale;
  const hairGroup = new THREE.Group();

  if (fit.suppressAllHair) {
    // Closed helmet completely encloses the cranium
    return hairGroup;
  }

  const rng = new SeededRandom(hashSeed(`${config.seed}|hair|${hs}`));
  const primary = config.hair.primaryColor;
  const secondary = config.hair.highlights > 0.05 ? config.hair.secondaryColor : primary;
  const hl = config.hair.highlights;
  const hTex = config.hair.texture;
  const segs = getRadialSegments(style, poly, 20);

  // Vertex-colored hair material (base #ffffff multiplied by per-vertex root-to-tip & highlight colors)
  const hairVertMat = makeMat({
    color: '#ffffff',
    roughness: 0.58,
    metalness: 0.04,
    isHair: true,
    vertexColors: true,
  });

  const hairDoubleVertMat = makeMat({
    color: '#ffffff',
    roughness: 0.58,
    metalness: 0.04,
    isHair: true,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  // Flat hair material for Voxel cubes & simple accessories
  const hairSolidMat = makeMat({
    color: primary,
    roughness: 0.62,
    metalness: 0.04,
    isHair: true,
  });

  // Cohesive tie/band accent material
  const tieColor = hl > 0.12 ? secondary : blendHex(primary, '#d97706', 0.35);
  const tieMat = makeMat({
    color: tieColor,
    roughness: 0.52,
    metalness: 0.12,
  });

  // Helper to sample the real deformed skull surface point + outward normal
  const sampleSkull = (az: number, el: number) =>
    sampleHeadSurface(sphericalAnglesToUnitDir(az, el), surfaceParams);

  const skullPt = (nx: number, ny: number, nz: number, outPad = 0) => {
    const p = deformHeadPoint(nx, ny, nz, surfaceParams);
    if (outPad !== 0) {
      const dir = p.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
      p.addScaledVector(dir, outPad);
    }
    return p;
  };

  // =========================================================================
  // 1. PRIMARY CRANIAL SCALP MASS
  // =========================================================================
  if (style === 'voxel') {
    if (hs !== 'mohawk' && hs !== 'curly_afro') {
      const topW = r * 2.12 * fw * THREE.MathUtils.lerp(1.0, vol, 0.35) * hatScale;
      const topH = r * 0.64 * THREE.MathUtils.lerp(1.0, vol, 0.45) * hatScale;
      const topD = r * 2.12 * THREE.MathUtils.lerp(1.0, vol, 0.35) * hatScale;
      const capGeo = new THREE.BoxGeometry(topW, topH, topD);
      capGeo.translate(0, cy + r * 0.78 * hatScale, -r * 0.04);
      const capMesh = new THREE.Mesh(capGeo, hairSolidMat);
      capMesh.castShadow = true;
      hairGroup.add(capMesh);

      const backGeo = new THREE.BoxGeometry(topW * 0.99, r * 1.32, r * 0.52);
      const backMesh = new THREE.Mesh(backGeo, hairSolidMat);
      backMesh.position.set(0, cy + r * 0.02, -r * 0.84 * hatScale);
      backMesh.castShadow = true;
      hairGroup.add(backMesh);
    }
  } else {
    if (hs === 'curly_afro') {
      // SINGLE cohesive sculpted afro volume — replaces 24-26 floating IcosahedronGeometry balls!
      const afroGeo = createCohesiveAfroGeometry({
        surfaceParams,
        volume: vol,
        length: len,
        hatScale,
        afroScale: fit.afroScale,
        polyDensity: poly,
        seed: config.seed,
        primaryColor: primary,
        secondaryColor: secondary,
        highlights: hl,
        hairTexture: hTex,
      });
      const afroMesh = new THREE.Mesh(afroGeo, hairVertMat);
      afroMesh.castShadow = true;
      afroMesh.receiveShadow = true;
      hairGroup.add(afroMesh);

      // Subtle short sculpted curl-accent wisps along the upper hairline/temples (only when not under a closed hat)
      if (!fit.suppressTopLocks) {
        const wispCount = 6;
        for (let i = 0; i < wispCount; i++) {
          const frac = (i / (wispCount - 1) - 0.5) * 1.4;
          const az = frac * 1.25 + rng.range(-0.08, 0.08);
          const el = 0.56 + Math.cos(frac * 1.2) * 0.22;
          const rootAnchor = sampleSkull(az, el);
          const outN = rootAnchor.normal;
          const lift = r * (0.28 + 0.12 * vol) * fit.afroScale;
          const midPt = rootAnchor.position
            .clone()
            .addScaledVector(outN, lift * 0.85)
            .add(new THREE.Vector3(Math.sin(az) * r * 0.08, r * 0.05, Math.cos(az) * r * 0.04));
          const tipPt = rootAnchor.position
            .clone()
            .addScaledVector(outN, lift * 1.04)
            .add(new THREE.Vector3(Math.sin(az) * r * 0.14, -r * 0.04, Math.cos(az) * r * 0.06));
          const grad = resolveLockGradient(primary, secondary, hl, 0.42);
          const wispGeo = createParallelTransportHairLockGeometry({
            points: [
              rootAnchor.position.clone().addScaledVector(outN, lift * 0.3),
              midPt,
              tipPt,
            ],
            baseWidth: r * 0.12 * vol,
            tipWidth: r * 0.032,
            style,
            polyDensity: poly * 0.85,
            thicknessRatio: 0.68,
            initialNormal: outN,
            hairTexture: 'coily',
            wavePhase: rng.range(0, Math.PI * 2),
            ...grad,
          });
          const wisp = new THREE.Mesh(wispGeo, hairVertMat);
          wisp.userData.noOutline = true;
          hairGroup.add(wisp);
        }
      }
    } else if (hs === 'mohawk') {
      // Subtle conforming center-strip scalp base so the mohawk crest has an anatomical root
      const baseGeo = createConformingHairCapGeometry({
        radius: r,
        faceWidth: fw,
        volume: Math.min(vol, 1.0),
        hatScale,
        segments: segs,
        sidePart: 0,
        surfaceParams,
        primaryColor: shadeHex(primary, 0.9),
        secondaryColor: secondary,
        highlights: 0,
        variant: 'mohawk_base',
      });
      const baseMesh = new THREE.Mesh(baseGeo, hairVertMat);
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      baseMesh.userData.noOutline = true;
      hairGroup.add(baseMesh);
    } else {
      // Conforming cranial scalp cap derived directly from deformHeadPoint
      const capGeo = createConformingHairCapGeometry({
        radius: r,
        faceWidth: fw,
        volume: vol,
        hatScale,
        segments: segs,
        sidePart: config.hair.sidePart,
        surfaceParams,
        primaryColor: primary,
        secondaryColor: secondary,
        highlights: hl,
        variant: 'standard',
      });
      const capMesh = new THREE.Mesh(capGeo, hairVertMat);
      capMesh.castShadow = true;
      capMesh.receiveShadow = true;
      hairGroup.add(capMesh);

      // Soft sculpted sideburns hugging the actual temples just in front of the ears
      for (const side of [-1, 1] as const) {
        const earAnchor = side > 0 ? landmarks.leftEar : landmarks.rightEar;
        const templeAnchor = side > 0 ? landmarks.leftTemple : landmarks.rightTemple;
        const p0 = templeAnchor.position.clone().add(new THREE.Vector3(side * r * 0.02, r * 0.14, -r * 0.14));
        const p1 = earAnchor.position.clone().add(new THREE.Vector3(side * r * 0.015, r * 0.1, r * 0.18));
        const p2 = earAnchor.position.clone().add(new THREE.Vector3(-side * r * 0.015, -r * 0.12, r * 0.14));
        const grad = resolveLockGradient(primary, secondary, hl, 0.0);
        const burn = new THREE.Mesh(
          createParallelTransportHairLockGeometry({
            points: [p0, p1, p2],
            baseWidth: r * 0.115 * THREE.MathUtils.lerp(0.9, vol, 0.5),
            tipWidth: r * 0.028,
            style,
            polyDensity: poly * 0.85,
            thicknessRatio: 0.42,
            initialNormal: new THREE.Vector3(side, 0, 0.25).normalize(),
            rootTaper: 0.4,
            ...grad,
          }),
          hairVertMat
        );
        burn.userData.noOutline = true;
        hairGroup.add(burn);
      }
    }
  }

  // =========================================================================
  // 2. STYLE-SPECIFIC SECONDARY VOLUMES & FINISHING LOCKS
  // =========================================================================
  if (hs === 'short_crop' || hs === 'side_part' || hs === 'undercut') {
    if (!fit.suppressTopLocks) {
      const partSign = config.hair.sidePart >= 0 ? 1 : -1;
      const partX = THREE.MathUtils.clamp(config.hair.sidePart * 0.34, -0.34, 0.34);
      const lockCount = hs === 'undercut' ? 6 : 5;
      const liftMul = hs === 'undercut' ? 0.26 : hs === 'side_part' ? 0.18 : 0.13;

      for (let i = 0; i < lockCount; i++) {
        const t = i / (lockCount - 1); // 0 = front crown, 1 = back crown
        const zN = THREE.MathUtils.lerp(0.54, -0.48, t);
        const yRootN = Math.sqrt(Math.max(0.2, 1.0 - partX * partX - zN * zN));

        // Root buried smoothly inside the cranial cap along the parting line
        const pRoot = skullPt(partX, yRootN, zN, r * 0.015 * hatScale);

        // Mid crest sweeps gracefully across the crown toward partSign
        const midX = THREE.MathUtils.clamp(partX + partSign * 0.46, -0.82, 0.82);
        const midZ = THREE.MathUtils.clamp(zN + (1 - t) * 0.08, -0.78, 0.78);
        const midYN = Math.sqrt(Math.max(0.15, 1.0 - midX * midX - midZ * midZ));
        const crestPad = r * (0.09 + liftMul * vol * (1.0 - t * 0.32)) * hatScale;
        const pMid = skullPt(midX, midYN, midZ, crestPad);

        // Tip tucks naturally back against the opposite upper temple/parietal curve
        const tipX = partSign * THREE.MathUtils.lerp(0.84, 0.74, t);
        const tipZ = THREE.MathUtils.clamp(zN - 0.06, -0.82, 0.62);
        const tipYN = Math.sqrt(Math.max(0.08, 1.0 - tipX * tipX - tipZ * tipZ)) * 0.62;
        const pTip = skullPt(tipX, tipYN, tipZ, r * (0.055 + 0.04 * vol) * hatScale);

        const outN = pMid.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
        const isAccent = i === 1 || (hs === 'undercut' && i === 2);
        const grad = resolveLockGradient(primary, secondary, hl, isAccent ? 0.52 : 0.16);

        const lockGeo = createParallelTransportHairLockGeometry({
          points: [pRoot, pMid, pTip],
          baseWidth: r * (hs === 'undercut' ? 0.25 : 0.23) * THREE.MathUtils.lerp(0.85, vol, 0.55),
          tipWidth: r * 0.055,
          style,
          polyDensity: poly,
          thicknessRatio: 0.46,
          initialNormal: outN,
          rootTaper: 0.42,
          hairTexture: hTex,
          wavePhase: rng.range(0, Math.PI * 2),
          ...grad,
        });
        const lock = new THREE.Mesh(lockGeo, style === 'voxel' ? hairSolidMat : hairVertMat);
        lock.castShadow = true;
        if (i % 2 === 1) lock.userData.noOutline = true;
        hairGroup.add(lock);
      }

      // Subtle back-crown layered taper locks for clean side & rear silhouette
      if (style !== 'voxel') {
        for (const side of [-1, 1] as const) {
          const bRoot = skullPt(side * 0.34, 0.72, -0.6, r * 0.04 * hatScale);
          const bMid = skullPt(side * 0.44, 0.26, -0.86, r * 0.08 * hatScale);
          const bTip = skullPt(side * 0.36, -0.26, -0.89, r * 0.03 * hatScale);
          const grad = resolveLockGradient(primary, secondary, hl, 0.1);
          const backLock = new THREE.Mesh(
            createParallelTransportHairLockGeometry({
              points: [bRoot, bMid, bTip],
              baseWidth: r * 0.22 * vol,
              tipWidth: r * 0.06,
              style,
              polyDensity: poly * 0.85,
              thicknessRatio: 0.4,
              initialNormal: new THREE.Vector3(side * 0.35, 0.2, -0.92).normalize(),
              rootTaper: 0.38,
              ...grad,
            }),
            hairVertMat
          );
          backLock.userData.noOutline = true;
          hairGroup.add(backLock);
        }
      }
    }
  } else if (hs === 'mohawk') {
    if (!fit.suppressTopLocks) {
      // Sculpted layered sagittal crest following the real forehead -> crown -> nape arc!
      // Cohesive root-to-tip secondary gradient instead of alternating zebra fins!
      const finCount = style === 'voxel' ? 6 : 9;
      for (let i = 0; i < finCount; i++) {
        const t = i / (finCount - 1); // 0 = forehead front, 1 = nape back
        const el = THREE.MathUtils.lerp(0.68, Math.PI - 0.22, t); // angle over sagittal arch
        const ny = Math.sin(el);
        const nz = Math.cos(el);

        const basePos = skullPt(0, ny, nz, -r * 0.04);
        const outDir = basePos.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
        // Arching silhouette: proud swept front, tallest crown peak, graceful taper into nape
        const archProfile = Math.sin(Math.pow(t, 0.88) * Math.PI);
        const finHeight = r * (0.34 + archProfile * 0.56) * len * hatScale;
        const sweepBack = new THREE.Vector3(0, 0.12 * (1 - t), -0.32 - t * 0.18);

        const pMid = basePos
          .clone()
          .addScaledVector(outDir, finHeight * 0.56)
          .addScaledVector(sweepBack, finHeight * 0.22);
        const pTip = basePos
          .clone()
          .addScaledVector(outDir, finHeight)
          .addScaledVector(sweepBack, finHeight * 0.42);

        // Cohesive gradient: primary roots transitioning smoothly into secondary tips across the entire crest!
        const tipHighlight = THREE.MathUtils.lerp(0.45, 0.85, archProfile);
        const grad = resolveLockGradient(primary, secondary, hl, tipHighlight);

        const finGeo = createParallelTransportHairLockGeometry({
          points: [basePos, pMid, pTip],
          baseWidth: r * (0.16 + archProfile * 0.09) * vol,
          tipWidth: r * 0.032,
          style,
          polyDensity: poly,
          thicknessRatio: 0.62,
          // Orient almond profile edge-on along sagittal plane (normal faces +X so blade width runs front-to-back)
          initialNormal: new THREE.Vector3(1, 0, 0),
          rootTaper: 0.22,
          ...grad,
        });
        const fin = new THREE.Mesh(finGeo, style === 'voxel' ? hairSolidMat : hairVertMat);
        fin.castShadow = true;
        hairGroup.add(fin);
      }
    }
  } else if (hs === 'curly_afro' && style === 'voxel') {
    // Crisp iconic voxel blocky afro (cohesive silhouette, clears eyes/face cleanly)
    const voxelPuffs: Array<[number, number, number, number]> = [
      [0, cy + r * 0.96, -r * 0.08, 1.05],
      [-r * 0.86 * fw, cy + r * 0.72, -r * 0.06, 0.88],
      [r * 0.86 * fw, cy + r * 0.72, -r * 0.06, 0.88],
      [-r * 0.98 * fw, cy + r * 0.18, -r * 0.14, 0.84],
      [r * 0.98 * fw, cy + r * 0.18, -r * 0.14, 0.84],
      [0, cy + r * 0.36, -r * 0.96, 0.96],
      [-r * 0.64 * fw, cy + r * 0.2, -r * 0.84, 0.82],
      [r * 0.64 * fw, cy + r * 0.2, -r * 0.84, 0.82],
      [0, cy - r * 0.18, -r * 0.88, 0.78],
      [-r * 0.56 * fw, cy + r * 0.96, r * 0.42, 0.72],
      [r * 0.56 * fw, cy + r * 0.96, r * 0.42, 0.72],
    ];
    for (const [vx, vy, vz, sMul] of voxelPuffs) {
      const sz = r * 0.74 * sMul * THREE.MathUtils.lerp(0.85, vol, 0.55) * fit.afroScale;
      const box = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), hairSolidMat);
      box.position.set(vx * fit.afroScale, vy * hatScale + (1 - hatScale) * cy, vz * fit.afroScale);
      box.castShadow = true;
      hairGroup.add(box);
    }
  } else if (hs === 'spiky') {
    if (!fit.suppressTopLocks) {
      const layers = [
        { count: 8, el: 0.72, hMul: 0.56, wMul: 0.23 },
        { count: 5, el: 1.12, hMul: 0.66, wMul: 0.21 },
      ];
      for (let li = 0; li < layers.length; li++) {
        const layer = layers[li];
        for (let i = 0; i < layer.count; i++) {
          const az = (i / layer.count) * Math.PI * 2 + (li === 1 ? 0.38 : 0) + rng.range(-0.1, 0.1);
          const anchor = sampleSkull(az, layer.el);
          const outN = anchor.normal;
          const sh = r * (layer.hMul + rng.range(-0.04, 0.14)) * len * hatScale;

          const pRoot = anchor.position.clone().addScaledVector(outN, -r * 0.06);
          const pMid = anchor.position
            .clone()
            .addScaledVector(outN, sh * 0.5)
            .add(new THREE.Vector3(0, sh * 0.18, 0));
          const pTip = anchor.position
            .clone()
            .addScaledVector(outN, sh * 0.92)
            .add(new THREE.Vector3(Math.sin(az) * sh * 0.14, sh * 0.34, Math.cos(az) * sh * 0.12));

          const grad = resolveLockGradient(primary, secondary, hl, li === 1 ? 0.58 : 0.28);
          const spike = new THREE.Mesh(
            createParallelTransportHairLockGeometry({
              points: [pRoot, pMid, pTip],
              baseWidth: r * layer.wMul * vol,
              tipWidth: r * 0.028,
              style,
              polyDensity: poly,
              thicknessRatio: 0.56,
              initialNormal: anchor.tangent,
              rootTaper: 0.25,
              ...grad,
            }),
            style === 'voxel' ? hairSolidMat : hairVertMat
          );
          spike.castShadow = true;
          hairGroup.add(spike);
        }
      }
    }
  } else if (hs === 'bob' || hs === 'long_straight' || hs === 'wavy_shoulder') {
    const drop =
      hs === 'long_straight'
        ? r * 2.0 * len
        : hs === 'wavy_shoulder'
        ? r * 1.38 * len
        : r * 0.92 * len;
    const isWavy = hs === 'wavy_shoulder' || hTex === 'wavy' || hTex === 'curly';

    if (style !== 'voxel') {
      const bobShell = new THREE.Mesh(
        createConformingBobShellGeometry({
          surfaceParams,
          volume: vol,
          drop,
          hatScale,
          segments: segs,
          tuckTip: hs === 'bob',
          wavy: isWavy,
          primaryColor: primary,
          secondaryColor: secondary,
          highlights: hl,
        }),
        hairDoubleVertMat
      );
      bobShell.castShadow = true;
      bobShell.receiveShadow = true;
      hairGroup.add(bobShell);

      // Sculpted face-framing cheek locks rooted smoothly into the temples & hugging jaw silhouette
      for (const side of [-1, 1] as const) {
        const temple = side > 0 ? landmarks.leftTemple : landmarks.rightTemple;
        const jaw = side > 0 ? landmarks.jawLeft : landmarks.jawRight;
        const wave = isWavy ? side * r * 0.075 : 0;

        const p0 = skullPt(side * 0.58, 0.56, 0.58, r * 0.04 * hatScale);
        const p1 = temple.position.clone().add(new THREE.Vector3(side * r * 0.14 * vol + wave, -r * 0.18, r * 0.06));
        const p2 = jaw.position.clone().add(new THREE.Vector3(side * r * 0.22 * vol - wave, -drop * 0.28, r * 0.04));
        const p3 = new THREE.Vector3(
          side * Math.max(Math.abs(jaw.position.x) * (hs === 'bob' ? 0.92 : 1.08), r * 0.72 * fw),
          cy - drop * 0.95,
          r * 0.28
        );

        const grad = resolveLockGradient(primary, secondary, hl, 0.42);
        const cheekLock = new THREE.Mesh(
          createParallelTransportHairLockGeometry({
            points: [p0, p1, p2, p3],
            baseWidth: r * 0.21 * vol,
            tipWidth: r * 0.052,
            style,
            polyDensity: poly,
            thicknessRatio: 0.42,
            initialNormal: new THREE.Vector3(side * 0.85, 0.1, 0.52).normalize(),
            rootTaper: 0.42,
            hairTexture: isWavy ? 'wavy' : hTex,
            wavePhase: side * 0.8,
            ...grad,
          }),
          hairVertMat
        );
        cheekLock.castShadow = true;
        cheekLock.userData.noOutline = true;
        hairGroup.add(cheekLock);
      }
    } else {
      const strands = 7;
      for (let i = 0; i < strands; i++) {
        const frac = i / (strands - 1);
        const angle = Math.PI + (frac - 0.5) * Math.PI * 1.34;
        const rad = r * 1.02 * THREE.MathUtils.lerp(1.0, vol, 0.4);
        const x = Math.sin(angle) * rad * fw;
        const z = Math.cos(angle) * rad;
        const lockGeo = createParallelTransportHairLockGeometry({
          points: [
            new THREE.Vector3(x * 0.84, cy + r * 0.54 * hatScale, z * 0.84),
            new THREE.Vector3(x * 1.04, cy, z * 1.04),
            new THREE.Vector3(x * 1.02, cy - drop, z * 1.02),
          ],
          baseWidth: r * 0.32 * vol,
          tipWidth: r * 0.14,
          style,
          polyDensity: poly,
          thicknessRatio: 0.55,
        });
        const strand = new THREE.Mesh(lockGeo, hairSolidMat);
        strand.castShadow = true;
        hairGroup.add(strand);
      }
    }
  } else if (hs === 'ponytail') {
    const tieAnchor = skullPt(0, 0.38, -0.92, r * 0.08 * hatScale);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(r * 0.18, r * 0.068, 10, 18), tieMat);
    tie.position.copy(tieAnchor);
    tie.rotation.x = 0.28;
    hairGroup.add(tie);

    const tailSpecs = [
      { dx: 0, dz: 0, w: r * 0.32, dropMul: 1.0, hlStr: 0.18 },
      { dx: -r * 0.15, dz: r * 0.03, w: r * 0.21, dropMul: 0.88, hlStr: 0.46 },
      { dx: r * 0.15, dz: r * 0.03, w: r * 0.21, dropMul: 0.92, hlStr: 0.32 },
      { dx: 0, dz: -r * 0.08, w: r * 0.24, dropMul: 0.96, hlStr: 0.26 },
    ];
    for (let ti = 0; ti < tailSpecs.length; ti++) {
      const ts = tailSpecs[ti];
      const grad = resolveLockGradient(primary, secondary, hl, ts.hlStr);
      const tailGeo = createParallelTransportHairLockGeometry({
        points: [
          tieAnchor.clone().add(new THREE.Vector3(ts.dx * 0.25, 0, r * 0.04)),
          tieAnchor.clone().add(new THREE.Vector3(ts.dx * 1.15, -r * 0.14, -r * 0.44 * vol + ts.dz)),
          tieAnchor.clone().add(new THREE.Vector3(ts.dx * 1.38, -r * 0.92 * len * ts.dropMul, -r * 0.56 * vol + ts.dz)),
          tieAnchor.clone().add(new THREE.Vector3(ts.dx * 0.82, -r * 1.66 * len * ts.dropMul, -r * 0.28 + ts.dz)),
        ],
        baseWidth: ts.w * vol,
        tipWidth: r * 0.045,
        style,
        polyDensity: poly,
        thicknessRatio: 0.52,
        initialNormal: new THREE.Vector3(0, 0.3, -1).normalize(),
        rootTaper: 0.45,
        hairTexture: hTex,
        wavePhase: ti * 1.1,
        ...grad,
      });
      const tail = new THREE.Mesh(tailGeo, style === 'voxel' ? hairSolidMat : hairVertMat);
      tail.castShadow = true;
      hairGroup.add(tail);
    }
  } else if (hs === 'high_bun' || hs === 'twin_buns') {
    if (!fit.suppressTopLocks) {
      const anchors =
        hs === 'high_bun'
          ? [
              {
                pos: skullPt(0, 0.94, -0.34, r * 0.16 * vol * hatScale),
                rotY: 0,
              },
            ]
          : [
              {
                pos: skullPt(-0.74, 0.66, -0.16, r * 0.16 * vol * hatScale),
                rotY: 0.55,
              },
              {
                pos: skullPt(0.74, 0.66, -0.16, r * 0.16 * vol * hatScale),
                rotY: -0.55,
              },
            ];

      for (const a of anchors) {
        if (style === 'voxel') {
          const bun = new THREE.Mesh(
            new THREE.BoxGeometry(r * 0.62 * vol, r * 0.58 * vol, r * 0.62 * vol),
            hairSolidMat
          );
          bun.position.copy(a.pos).add(new THREE.Vector3(0, r * 0.16 * vol, 0));
          bun.castShadow = true;
          hairGroup.add(bun);
        } else {
          // Sculpted fluted chignon loft instead of a bare sphere
          const br = r * 0.41 * vol;
          const bunRings: LoftRing[] = [
            { y: -br * 0.45, rx: br * 0.72, rz: br * 0.72 },
            { y: -br * 0.08, rx: br * 1.06, rz: br * 1.04, pleats: 6, pleatAmp: 0.045 },
            { y: br * 0.34, rx: br * 0.92, rz: br * 0.9, pleats: 6, pleatAmp: 0.04 },
            { y: br * 0.64, rx: br * 0.36, rz: br * 0.36 },
          ];
          const bunGeo = createLoftGeometry(bunRings, Math.max(14, segs - 4), true, true, {
            axialSubdivisions: 1,
            smoothProfile: true,
          });
          // Apply subtle root-to-top vertex color shading
          const bp = bunGeo.attributes.position;
          const bCols = new Float32Array(bp.count * 3);
          const grad = resolveLockGradient(primary, secondary, hl, 0.25);
          const cR = new THREE.Color(grad.rootColor);
          const cT = new THREE.Color(grad.tipColor);
          const cTmp = new THREE.Color();
          for (let k = 0; k < bp.count; k++) {
            const kt = THREE.MathUtils.clamp((bp.getY(k) + br * 0.45) / (br * 1.1), 0, 1);
            cTmp.copy(cR).lerp(cT, kt);
            bCols[k * 3] = cTmp.r;
            bCols[k * 3 + 1] = cTmp.g;
            bCols[k * 3 + 2] = cTmp.b;
          }
          bunGeo.setAttribute('color', new THREE.BufferAttribute(bCols, 3));
          const bun = new THREE.Mesh(bunGeo, hairVertMat);
          bun.position.copy(a.pos).add(new THREE.Vector3(0, br * 0.35, 0));
          bun.castShadow = true;
          hairGroup.add(bun);
        }

        const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.31 * vol, r * 0.052, 8, 16), tieMat);
        band.position.copy(a.pos).add(new THREE.Vector3(0, r * 0.02, 0));
        band.rotation.x = Math.PI / 2;
        band.rotation.y = a.rotY;
        hairGroup.add(band);
      }
    }
  } else if (hs === 'braids') {
    for (const side of [-1, 1] as const) {
      const ear = side > 0 ? landmarks.leftEar : landmarks.rightEar;
      const startPos = ear.position.clone().add(new THREE.Vector3(side * r * 0.04, -r * 0.08, -r * 0.26));
      const dropLen = r * 1.52 * len;

      if (style === 'voxel') {
        for (let b = 0; b < 5; b++) {
          const t = b / 4;
          const br = r * (0.24 - t * 0.06) * vol;
          const box = new THREE.Mesh(new THREE.BoxGeometry(br, br * 1.35, br), hairSolidMat);
          box.position.set(
            startPos.x + side * t * r * 0.08,
            startPos.y - t * dropLen,
            startPos.z + t * r * 0.36
          );
          box.castShadow = true;
          hairGroup.add(box);
        }
      } else {
        // Interlocking 2-strand twisted sculpted braid ribbons (replaces 28 raw spheres!)
        for (const strand of [-1, 1] as const) {
          const pts: THREE.Vector3[] = [];
          const steps = 9;
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const twist = t * Math.PI * 5.0 + (strand > 0 ? Math.PI : 0);
            const braidRad = r * (0.075 - t * 0.025) * vol;
            pts.push(
              new THREE.Vector3(
                startPos.x + side * t * r * 0.09 + Math.cos(twist) * braidRad,
                startPos.y - t * dropLen,
                startPos.z + t * r * 0.38 + Math.sin(twist) * braidRad * 0.8
              )
            );
          }
          const grad = resolveLockGradient(primary, secondary, hl, strand > 0 ? 0.35 : 0.1);
          const braidMesh = new THREE.Mesh(
            createParallelTransportHairLockGeometry({
              points: pts,
              baseWidth: r * 0.115 * vol,
              tipWidth: r * 0.045,
              style,
              polyDensity: poly,
              thicknessRatio: 0.78,
              initialNormal: new THREE.Vector3(side, 0, 0.3).normalize(),
              rootTaper: 0.3,
              ...grad,
            }),
            hairVertMat
          );
          braidMesh.castShadow = true;
          hairGroup.add(braidMesh);
        }
      }

      const tie = new THREE.Mesh(new THREE.TorusGeometry(r * 0.095, r * 0.032, 6, 12), tieMat);
      tie.position.set(startPos.x + side * r * 0.09, startPos.y - dropLen * 0.94, startPos.z + r * 0.36);
      tie.rotation.x = Math.PI / 2;
      hairGroup.add(tie);
    }
  } else if (hs === 'pompadour') {
    if (!fit.suppressTopLocks) {
      for (let i = -1; i <= 1; i++) {
        const xFrac = i * 0.28;
        const hMul = i === 0 ? 1.0 : 0.85;
        const p0 = skullPt(xFrac * 0.85, 0.72, -0.68, r * 0.04 * hatScale);
        const p1 = skullPt(xFrac, 0.96, 0.14, r * (0.28 * vol * hMul) * hatScale);
        const p2 = skullPt(xFrac * 0.88, 0.72, 0.72, r * (0.34 * vol * hMul * len) * hatScale);
        const p3 = skullPt(xFrac * 0.66, 0.56, 0.84, r * (0.14 * vol * hMul) * hatScale);

        const grad = resolveLockGradient(primary, secondary, hl, i === 0 ? 0.38 : 0.22);
        const wave = new THREE.Mesh(
          createParallelTransportHairLockGeometry({
            points: [p0, p1, p2, p3],
            baseWidth: r * 0.29 * vol,
            tipWidth: r * 0.1,
            style,
            polyDensity: poly,
            thicknessRatio: 0.62,
            initialNormal: new THREE.Vector3(0, 1, 0.15).normalize(),
            rootTaper: 0.35,
            ...grad,
          }),
          style === 'voxel' ? hairSolidMat : hairVertMat
        );
        wave.castShadow = true;
        hairGroup.add(wave);
      }
    }
  }

  // =========================================================================
  // 3. SCULPTED FOREHEAD BANGS ROOTED ON REAL HAIRLINE (CLEARS BROWS & EYES!)
  // =========================================================================
  const allowBangs =
    config.hair.bangs !== 'none' &&
    !fit.suppressBangs &&
    hs !== 'mohawk' &&
    hs !== 'pompadour' &&
    hs !== 'curly_afro' &&
    !(style === 'voxel' && config.accessories.headwear !== 'none' && config.accessories.headwear !== 'headband' && config.accessories.headwear !== 'crown');

  if (allowBangs) {
    const bangsStyle = config.hair.bangs;
    const partSign = config.hair.sidePart >= 0 ? 1 : -1;
    const browClearY = Math.max(landmarks.leftBrow.position.y, landmarks.rightBrow.position.y) + r * 0.075;

    if (style === 'voxel') {
      // Crisp blocky voxel forehead bangs flush with front face (zero spiky triangles piercing caps!)
      const bangW = r * 1.88 * fw;
      const bangH = bangsStyle === 'curtain' ? r * 0.34 : r * 0.28;
      const bangGeo = new THREE.BoxGeometry(bangW, bangH, r * 0.24);
      const bangMesh = new THREE.Mesh(bangGeo, hairSolidMat);
      bangMesh.position.set(0, landmarks.foreheadCenter.position.y + r * 0.1, landmarks.foreheadCenter.position.z + r * 0.08);
      bangMesh.castShadow = true;
      hairGroup.add(bangMesh);
    } else {
      const bangCount = bangsStyle === 'curtain' ? 4 : 5;
      const tuck = fit.bangsTuck; // 0 = natural, >0 = neatly tucked under cap/fedora/beret brim

      for (let i = 0; i < bangCount; i++) {
        let frac: number; // roughly [-0.65, +0.65] across forehead
        if (bangsStyle === 'curtain') {
          frac = i < 2 ? -0.26 - i * 0.34 : 0.26 + (i - 2) * 0.34;
        } else {
          frac = (i / (bangCount - 1) - 0.5) * 1.18;
        }

        // Root buried organically INSIDE the cranial hairline above the forehead
        const rootAz = frac * 0.62;
        const rootEl = 0.88 - Math.abs(frac) * 0.16;
        const rootAnchor = sampleSkull(rootAz, rootEl);
        const pRoot = rootAnchor.position
          .clone()
          .addScaledVector(rootAnchor.normal, r * (0.01 + 0.03 * vol) * (1.0 - tuck * 0.45));

        // Midpoint drapes smoothly over the curved forehead surface (no floating banana slices!)
        const swayAz =
          bangsStyle === 'side_swept'
            ? 0.26 * partSign
            : bangsStyle === 'curtain'
            ? Math.sign(frac) * 0.2
            : 0;
        const midAz = THREE.MathUtils.clamp(rootAz + swayAz * 0.55, -0.95, 0.95);
        const midEl = THREE.MathUtils.lerp(0.62, 0.52, Math.abs(frac)) - tuck * 0.06;
        const midAnchor = sampleSkull(midAz, midEl);
        const padMid = r * (0.065 + 0.045 * vol) * (1.0 - tuck * 0.45);
        const pMid = midAnchor.position.clone().addScaledVector(midAnchor.normal, padMid);

        // Tip tapers softly against forehead, strictly ABOVE eyebrows & eyes
        const tipAz = THREE.MathUtils.clamp(rootAz + swayAz, -1.05, 1.05);
        const baseTipEl =
          bangsStyle === 'curtain'
            ? 0.3 - Math.abs(frac) * 0.12
            : bangsStyle === 'spiky'
            ? 0.44 + (i % 2) * 0.06
            : bangsStyle === 'side_swept'
            ? 0.38 - frac * partSign * 0.06
            : 0.42;
        const tipAnchor = sampleSkull(tipAz, baseTipEl);
        const padTip = r * (0.045 + 0.03 * vol) * (1.0 - tuck * 0.5);
        const pTip = tipAnchor.position.clone().addScaledVector(tipAnchor.normal, padTip);

        // Enforce strict eyebrow/eye clearance so bangs NEVER invade the eyes!
        if (Math.abs(frac) < 0.55 && pTip.y < browClearY) {
          pTip.y = browClearY + (bangsStyle === 'spiky' && i % 2 === 1 ? r * 0.04 : 0);
        }

        const isAccent = i === 1 || (bangsStyle === 'curtain' && i === 2);
        const grad = resolveLockGradient(primary, secondary, hl, isAccent ? 0.45 : 0.14);

        const bangGeo = createParallelTransportHairLockGeometry({
          points: [pRoot, pMid, pTip],
          baseWidth: r * (bangsStyle === 'curtain' ? 0.19 : 0.18) * THREE.MathUtils.lerp(0.85, vol, 0.5),
          tipWidth: r * (bangsStyle === 'spiky' ? 0.025 : 0.048),
          style,
          polyDensity: poly,
          thicknessRatio: 0.38,
          initialNormal: midAnchor.normal,
          rootTaper: 0.52,
          hairTexture: hTex === 'coily' ? 'curly' : hTex,
          wavePhase: rng.range(0, Math.PI * 2),
          ...grad,
        });

        const bangMesh = new THREE.Mesh(bangGeo, hairVertMat);
        bangMesh.castShadow = true;
        bangMesh.userData.noOutline = true;
        hairGroup.add(bangMesh);
      }
    }
  }

  return hairGroup;
}
