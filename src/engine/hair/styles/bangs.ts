import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveLockGradient } from '../palette';

export function addBangs(ctx: HairStyleContext): void {
  const { config, landmarks, hs, style, poly, r, fw, vol, fit, hairGroup, rng, primary, secondary, hl, hTex, hairVertMat, hairSolidMat, sampleSkull } = ctx;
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
}
