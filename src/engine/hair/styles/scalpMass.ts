import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createCohesiveAfroGeometry, createConformingHairCapGeometry } from '../scalp';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { shadeHex, resolveLockGradient } from '../palette';

export function addScalpMass(ctx: HairStyleContext): void {
  const { config, surfaceParams, landmarks, hs, style, poly, r, fw, vol, len, cy, fit, hatScale, hairGroup, rng, primary, secondary, hl, hTex, segs, hairVertMat, hairSolidMat, sampleSkull } = ctx;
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
}
