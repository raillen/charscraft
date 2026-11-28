import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveLockGradient } from '../palette';

export function addPompadour(ctx: HairStyleContext): void {
  const { style, poly, r, vol, len, fit, hatScale, hairGroup, primary, secondary, hl, hairVertMat, hairSolidMat, skullPt } = ctx;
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
