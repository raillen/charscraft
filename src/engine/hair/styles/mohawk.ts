import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveLockGradient } from '../palette';

export function addMohawk(ctx: HairStyleContext): void {
  const { style, poly, r, vol, len, cy, fit, hatScale, hairGroup, primary, secondary, hl, hairVertMat, hairSolidMat, skullPt } = ctx;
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
}
