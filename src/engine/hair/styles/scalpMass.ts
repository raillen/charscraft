import * as THREE from 'three';
import { HairColorZoneId, HairStyleId } from '../../../types/character';
import { HairStyleContext, shortCutWaveMul } from './context';
import {
  createCohesiveAfroGeometry,
  createConformingHairCapGeometry,
  evaluateHairlineNy,
} from '../scalp';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { getHairTextureProfile } from '../textureProfile';
import { resolveStrandColors, resolveVolumeVertexColor } from '../palette';
import { addMergedCards } from './cardUtils';

const TIED_STYLES: ReadonlySet<HairStyleId> = new Set([
  'ponytail', 'high_bun', 'messy_bun', 'single_braid', 'braids', 'afro_puffs', 'half_updo',
]);

const PARTED_FLOW_STYLES: ReadonlySet<HairStyleId> = new Set([
  'side_part', 'bob', 'bob_curly', 'lob', 'long_straight', 'long_curly', 'wavy_shoulder',
]);

function addRecessedRootShadow(
  ctx: HairStyleContext,
  hairlineInset: number,
  depthShade: number
): void {
  const { r, fw, vol, hatScale, segs, config, surfaceParams, primary, secondary, hairGroup } = ctx;
  const shadowGeo = createConformingHairCapGeometry({
    radius: r,
    faceWidth: fw,
    volume: Math.min(vol, 1.0),
    hatScale,
    segments: Math.max(14, Math.round(segs * 0.72)),
    sidePart: config.hair.sidePart,
    surfaceParams,
    primaryColor: primary,
    secondaryColor: secondary,
    highlights: config.hair.highlights,
    variant: ctx.hs === 'mohawk' ? 'mohawk_base' : 'standard',
    hairlineInset,
    depthShade,
    baseOffset: ctx.fit.coverElevation !== null ? r * 0.028 : r * 0.024,
    hairParams: config.hair,
  });
  const mesh = new THREE.Mesh(shadowGeo, ctx.hairShadowMat);
  mesh.name = 'Hair_Root_Shadow';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.noOutline = true;
  hairGroup.add(mesh);
}

function classifyCrownZone(nx: number, nz: number, isInner: boolean): HairColorZoneId {
  if (isInner) return 'underlayer';
  if (nz > 0.48) {
    if (Math.abs(nx) < 0.28) return 'crown';
    return nx >= 0 ? 'front_left' : 'front_right';
  }
  if (nz < -0.42) return 'back';
  return nx >= 0 ? 'left_side' : 'right_side';
}

function addRadiatingCrownCards(ctx: HairStyleContext): void {
  const { config, hs, style, r, vol, fit, hatScale, hTex, poly, rng, sampleSkull } = ctx;
  const profile = getHairTextureProfile(hTex, config.hair);
  const isTied = TIED_STYLES.has(hs);
  const isParted = PARTED_FLOW_STYLES.has(hs);
  const isUndercut = hs === 'undercut';
  const isShaggy = hs === 'shag' || hs === 'wolf_cut' || hs === 'spiky';

  const crownProfile =
    hs === 'short_crop' ? { density: 0.78, pad: 0.66, lift: 0.82 }
    : hs === 'side_part' ? { density: 0.88, pad: 0.84, lift: 0.96 }
    : hs === 'pixie' ? { density: 0.82, pad: 0.76, lift: 0.86 }
    : hs === 'quiff' || hs === 'pompadour' ? { density: 0.92, pad: 0.96, lift: 1.06 }
    : hs === 'bob' || hs === 'bob_curly' ? { density: 0.8, pad: 0.78, lift: 0.9 }
    : hs === 'lob' || hs === 'wavy_shoulder' ? { density: 0.84, pad: 0.8, lift: 0.92 }
    : hs === 'long_straight' || hs === 'long_curly' ? { density: 0.76, pad: 0.72, lift: 0.86 }
    : hs === 'shag' || hs === 'wolf_cut' ? { density: 0.96, pad: 0.98, lift: 1.05 }
    : hs === 'mullet' ? { density: 0.8, pad: 0.82, lift: 0.88 }
    : isTied ? { density: 0.76, pad: 0.64, lift: 0.78 }
    : { density: 0.88, pad: 0.86, lift: 0.94 };

  const partX = THREE.MathUtils.clamp(config.hair.sidePart * 0.28, -0.28, 0.28);
  const partSign = config.hair.sidePart >= 0 ? 1 : -1;
  const density = THREE.MathUtils.clamp(config.hair.strandDensity, 0.7, 1.4);
  const underHat = fit.suppressTopLocks;

  const innerGeos: THREE.BufferGeometry[] = [];
  const outerGeos: THREE.BufferGeometry[] = [];

  // True low-poly 2-layer architecture:
  // Layer 0 (Inner): ~14 sculpted base locks sealing scalp coverage cleanly above hairline.
  // Layer 1 (Outer): ~15 bold beveled hero locks defining parting & silhouette.
  const rings = [
    {
      count: Math.round(14 * density),
      startEl: 1.24,
      pad: underHat ? 0.048 : 0.056,
      width: 0.48,
      tipW: 0.08,
      shade: 0.85,
      densityMul: 0.65,
      isInner: true,
      target: innerGeos,
    },
    ...(underHat
      ? [{
          count: Math.round(10 * density),
          startEl: 1.08,
          pad: 0.056,
          width: 0.42,
          tipW: 0.085,
          shade: 0.96,
          densityMul: 0.8,
          isInner: false,
          target: outerGeos,
        }]
      : [{
          count: Math.round(15 * density),
          startEl: 1.44,
          pad: 0.082,
          width: 0.42,
          tipW: 0.055,
          shade: 1.0,
          densityMul: 0.92,
          isInner: false,
          target: outerGeos,
        }]),
  ];

  // Anchor target for sleek tied-back styles (ponytail/buns/braids)
  const tieTargetEl = hs === 'high_bun' || hs === 'messy_bun' ? 0.96 : hs === 'ponytail' ? 0.42 : 0.34;
  const tieTargetAz = Math.PI;

  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    const count = Math.max(8, Math.round(ring.count * crownProfile.density * Math.min(1.12, profile.lockCountMul)));

    for (let i = 0; i < count; i++) {
      const frac = (i + ri * 0.42) / count;
      const az = -Math.PI + frac * Math.PI * 2 + rng.range(-0.015, 0.015);
      const nx = Math.sin(az);
      const nz = Math.cos(az);
      const frontness = Math.max(0, nz);
      const hairlineNy = evaluateHairlineNy(nx, nz, config.hair.sidePart, 'standard');
      const endElBase = Math.asin(THREE.MathUtils.clamp(hairlineNy - 0.01, -0.62, 0.7));

      // Style-aware flow: tied styles sweep cleanly backward; parted styles drape away from sidePart!
      let startAz = az;
      let endAz = az;
      let startEl = THREE.MathUtils.clamp(ring.startEl + rng.range(-0.02, 0.02), 0.78, 1.52);
      // Keep front/temple crown ends cleanly ABOVE the brow/hairline (bangs handle forehead draping!)
      const frontLift = frontness > 0.15 ? 0.14 * frontness + (ring.isInner ? 0.06 : 0.02) : -0.06;
      let endEl = THREE.MathUtils.clamp(endElBase + frontLift, -0.62, 0.88);

      if (isTied && !underHat) {
        // Combed smoothly from hairline back toward the ponytail / bun anchor!
        startAz = az;
        startEl = Math.max(endElBase + 0.1, frontness > 0.25 ? 0.6 : 0.16);
        const sideSign = nx >= 0 ? 1 : -1;
        endAz = sideSign * THREE.MathUtils.lerp(Math.abs(az), tieTargetAz, 0.72);
        endEl = tieTargetEl + rng.range(-0.04, 0.04);
      } else if (isParted) {
        // Parting flow: locks originate near the part line and sweep gracefully left/right
        const sideFromPart = nx >= partX ? 1 : -1;
        startAz = Math.atan2(THREE.MathUtils.lerp(nx, partX, ri === 1 ? 0.55 : 0.25), nz);
        const partSweep = sideFromPart * (0.14 + frontness * 0.18);
        endAz = az + partSweep + rng.range(-0.018, 0.018);
      } else {
        const sweepFront = frontness > 0.35 ? partSign * 0.16 * frontness : 0;
        const whorlSwirl = partSign * 0.05 * Math.sin(az - Math.PI * 0.9);
        endAz = az + sweepFront + whorlSwirl + (isUndercut && Math.abs(nx) > 0.45 ? 0 : rng.range(-0.02, 0.02));
      }

      const coverEl = fit.coverElevation;
      if (coverEl !== null && endEl >= coverEl - 0.04 && startEl >= coverEl - 0.04) continue;
      if (coverEl !== null) {
        startEl = Math.min(startEl, coverEl + 0.08);
      }

      const undercutMul = isUndercut
        ? (Math.abs(nx) > 0.55 ? 0.72 : 1.16)
        : 1.0;
      const frontVolume = hs === 'quiff' || hs === 'pompadour'
        ? THREE.MathUtils.lerp(0.86, 1.18, frontness)
        : 1;
      const liftMul = (underHat ? 0.94 : profile.liftMul * (isShaggy ? 1.05 : 1.0)) *
        undercutMul * crownProfile.lift * frontVolume;
      const pad = r * ring.pad * THREE.MathUtils.lerp(0.88, vol, 0.44) * liftMul * hatScale * crownProfile.pad;

      const browClearY = Math.max(ctx.landmarks.leftBrow.position.y, ctx.landmarks.rightBrow.position.y) + r * 0.13;
      const pts: THREE.Vector3[] = [];
      let rootNormal = new THREE.Vector3(0, 1, 0);
      for (let s = 0; s <= 3; s++) {
        const t = s / 3;
        const curAz = THREE.MathUtils.lerp(startAz, endAz, Math.pow(t, 0.88));
        const curEl = THREE.MathUtils.lerp(startEl, endEl, Math.pow(t, 0.92));
        const anchor = sampleSkull(curAz, THREE.MathUtils.clamp(curEl, -0.62, 1.54));
        if (s === 0) rootNormal = anchor.normal.clone();
        const insideHat = coverEl !== null && (s === 0 || curEl > coverEl - 0.04);
        const arch = insideHat
          ? 0.5
          : isTied
            ? 0.74 + Math.sin(t * Math.PI) * 0.16
            : 0.86 + Math.sin(t * Math.PI) * (underHat ? 0.12 : 0.28);
        const pt = anchor.position.clone().addScaledVector(anchor.normal, pad * arch);
        // Never allow front-facing crown locks to drape over the eyebrows or eyes!
        if (Math.cos(curAz) > 0.25 && Math.abs(Math.sin(curAz)) < 0.86 && pt.y < browClearY) {
          pt.y = browClearY;
        }
        pts.push(pt);
      }

      const zone = classifyCrownZone(nx, nz, ring.isInner);
      const colors = resolveStrandColors(config.hair, {
        zone,
        sideX: nx,
        layer: ring.isInner ? 'inner' : 'outer',
        lockIndex: i + ri * 7,
        highlightWeight: i % 3 === 0 ? 0.7 : 0.25,
        depthShade: ring.shade,
        isFront: frontness > 0.45,
      });

      // Keep wavy/curly/coily crowns cohesive & sculpted — sleek when tied back
      const crownWave = isTied
        ? profile.wave * 0.08
        : profile.wave * 0.28 * shortCutWaveMul(hs);
      const crownCurl = isTied
        ? profile.curl * 0.14
        : profile.curl * (hTex === 'coily' ? 0.62 : 0.52);

      ring.target.push(createParallelTransportHairLockGeometry({
        points: pts,
        baseWidth: r * ring.width * THREE.MathUtils.lerp(0.9, vol, 0.38) * Math.max(0.74, profile.lockWidthMul),
        tipWidth: r * ring.tipW * (ring.isInner ? 0.7 : 0.45),
        style,
        polyDensity: poly * ring.densityMul * (hTex === 'coily' ? 0.82 : hTex === 'curly' ? 0.85 : 0.92),
        thicknessRatio: hTex === 'coily' ? 0.62 : hTex === 'curly' ? 0.54 : 0.46,
        initialNormal: rootNormal,
        rootTaper: 0.35,
        hairTexture: hTex,
        waveAmount: crownWave,
        curlAmount: crownCurl,
        wavePhase: rng.range(0, Math.PI * 2),
        strandScale: config.hair.strandThickness,
        ...colors,
      }));
    }
  }

  // Clean sculpted sideburn / temple framing locks on both sides
  for (const side of [-1, 1] as const) {
    const earAnchor = side > 0 ? ctx.landmarks.leftEar : ctx.landmarks.rightEar;
    const templeAnchor = side > 0 ? ctx.landmarks.leftTemple : ctx.landmarks.rightTemple;
    const p0 = templeAnchor.position.clone().add(new THREE.Vector3(side * r * 0.03, r * 0.14, -r * 0.08));
    const p1 = earAnchor.position.clone().add(new THREE.Vector3(side * r * 0.04, r * 0.06, r * 0.17));
    const p2 = earAnchor.position.clone().add(new THREE.Vector3(side * r * 0.015, -r * 0.14, r * 0.14));
    const colors = resolveStrandColors(config.hair, {
      zone: side > 0 ? 'front_left' : 'front_right',
      sideX: side * 0.85,
      layer: 'outer',
      lockIndex: side > 0 ? 1 : 2,
      highlightWeight: 0.3,
      isFront: true,
    });
    outerGeos.push(createParallelTransportHairLockGeometry({
      points: [p0, p1, p2],
      baseWidth: r * 0.14 * THREE.MathUtils.lerp(0.9, vol, 0.42),
      tipWidth: r * 0.025,
      style,
      polyDensity: poly * 0.75,
      thicknessRatio: 0.48,
      initialNormal: new THREE.Vector3(side, 0, 0.32).normalize(),
      rootTaper: 0.38,
      hairTexture: hTex,
      waveAmount: profile.wave * 0.18,
      curlAmount: profile.curl * 0.25,
      strandScale: config.hair.strandThickness,
      ...colors,
    }));
  }

  addMergedCards(ctx, innerGeos, ctx.hairVertMat, 'Crown_Cards_Inner');
  addMergedCards(ctx, outerGeos, ctx.hairVertMat, 'Crown_Cards_Outer');
}

function addAfroCrownCards(ctx: HairStyleContext): void {
  const { config, r, vol, fit, rng, hTex } = ctx;
  const puffGeos: THREE.BufferGeometry[] = [];
  const density = THREE.MathUtils.clamp(config.hair.strandDensity, 0.75, 1.35);
  const effectiveVol = THREE.MathUtils.clamp(vol * THREE.MathUtils.lerp(0.92, 1.12, ctx.len - 0.5), 0.72, 1.42);
  const scaleFactor = Math.max(0.08, fit.afroScale * 0.92);
  const shellRadius = r * (1.16 + 0.16 * effectiveVol) * scaleFactor;
  const center = new THREE.Vector3(0, ctx.cy + r * 0.03 * scaleFactor, -r * 0.02);
  const coverSy = fit.coverElevation !== null ? Math.sin(fit.coverElevation + 0.02) : 2.0;

  // Embedded low-poly sculpted cloud puffs nestled halfway into the cohesive afro silhouette
  // (zero floating corkscrew ribbons; unified organic stylized volume in 1 draw call!)
  const baseCount = hTex === 'coily' ? 30 : hTex === 'curly' ? 24 : 18;
  const count = Math.max(16, Math.min(36, Math.round(baseCount * density)));
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const vertCol = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const y = 0.94 - ((i + 0.5) / count) * 1.34;
    const rad = Math.sqrt(Math.max(0.02, 1 - y * y));
    const theta = i * GOLDEN + rng.range(-0.1, 0.1);
    const out = new THREE.Vector3(Math.sin(theta) * rad, y, Math.cos(theta) * rad).normalize();
    // Keep forehead, temples, eyebrows & ears smoothly unified with the cohesive afro shell
    if (out.z > 0.22 && out.y < 0.62) continue;
    if (out.y < 0.12 && out.z > -0.25) continue;
    if (out.y > coverSy) continue;

    const haloMul = 0.94 + Math.max(0, out.y) * 0.14 + Math.abs(out.x) * 0.04 - Math.max(0, out.z) * 0.16;
    const puffR = r * (hTex === 'coily' ? 0.22 : 0.26) * rng.range(0.86, 1.14) * THREE.MathUtils.lerp(0.88, effectiveVol, 0.5) * scaleFactor;
    // Embed 65% inside the cohesive afro shell so puffs organically enrich the upper/back silhouette
    const puffCenter = center.clone().addScaledVector(out, shellRadius * haloMul * 0.88 - puffR * 0.22);

    const puff = new THREE.IcosahedronGeometry(puffR, 1);
    const nonIdx = puff.index ? puff.toNonIndexed() : puff;
    if (nonIdx !== puff) puff.dispose();

    // Slightly squash puff along outward normal so it hugs the halo organically
    const squash = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    const m = new THREE.Matrix4().compose(
      puffCenter,
      squash,
      new THREE.Vector3(1.06, 0.84, 1.06)
    );
    nonIdx.applyMatrix4(m);

    const pos = nonIdx.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v) - center.x;
      const vy = pos.getY(v) - center.y;
      const vz = pos.getZ(v) - center.z;
      const vLen = Math.hypot(vx, vy, vz) || 1;
      const sx = vx / vLen;
      const sy = vy / vLen;
      const sz = vz / vLen;
      const tipFrac = THREE.MathUtils.clamp((vLen - shellRadius * 0.82) / Math.max(0.02, puffR * 1.15), 0, 1);
      resolveVolumeVertexColor(config.hair, sx, sy, sz, THREE.MathUtils.clamp(0.32 + tipFrac * 0.65, 0, 1), vertCol);
      const shade = THREE.MathUtils.lerp(0.74, 1.08, tipFrac);
      colors[v * 3] = Math.min(1, vertCol.r * shade);
      colors[v * 3 + 1] = Math.min(1, vertCol.g * shade);
      colors[v * 3 + 2] = Math.min(1, vertCol.b * shade);
    }
    nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    nonIdx.computeVertexNormals();
    puffGeos.push(nonIdx);
  }

  addMergedCards(ctx, puffGeos, ctx.hairVertMat, 'Afro_Crown_Cards');
}

export function addScalpMass(ctx: HairStyleContext): void {
  const { config, surfaceParams, hs, style, r, fw, vol, len, cy, fit, hatScale, hairGroup, primary, secondary, hTex, hairSolidMat } = ctx;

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
    return;
  }

  if (hs === 'curly_afro') {
    // Hero cohesive multi-lobe low-poly afro volume (~1,120 tris) + ~30 sculptural curl tufts!
    const afroGeo = createCohesiveAfroGeometry({
      surfaceParams,
      volume: vol,
      length: len,
      hatScale,
      afroScale: fit.afroScale * 0.92,
      polyDensity: ctx.poly,
      seed: config.seed,
      primaryColor: primary,
      secondaryColor: secondary,
      highlights: config.hair.highlights,
      hairTexture: hTex,
      coverElevation: fit.coverElevation,
      hairParams: config.hair,
    });
    const afroMesh = new THREE.Mesh(afroGeo, ctx.hairVertMat);
    afroMesh.name = 'Cohesive_Afro_Volume';
    afroMesh.castShadow = true;
    afroMesh.receiveShadow = true;
    afroMesh.userData.noOutline = true;
    hairGroup.add(afroMesh);

    addAfroCrownCards(ctx);
    return;
  }

  if (hs === 'mohawk') {
    addRecessedRootShadow(ctx, 0.0, 0.52);
    return;
  }

  if (hs === 'buzz_cut') {
    addRecessedRootShadow(ctx, 0.0, 0.72);
    return;
  }

  if (hs === 'cornrows') {
    addRecessedRootShadow(ctx, 0.0, 0.55);
    return;
  }

  addRecessedRootShadow(ctx, 0.11, 0.78);

  if (hs === 'space_buns' || hs === 'twin_buns') return;

  addRadiatingCrownCards(ctx);
}
