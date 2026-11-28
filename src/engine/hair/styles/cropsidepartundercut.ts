import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveLockGradient } from '../palette';

export function addCropSidePartUndercut(ctx: HairStyleContext): void {
  const { config, hs, style, poly, r, vol, cy, fit, hatScale, hairGroup, rng, primary, secondary, hl, hTex, hairVertMat, hairSolidMat, skullPt } = ctx;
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
}
