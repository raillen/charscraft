import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveLockGradient } from '../palette';

export function addPonytail(ctx: HairStyleContext): void {
  const { style, poly, r, vol, len, hatScale, hairGroup, primary, secondary, hl, hTex, hairVertMat, hairSolidMat, tieMat, skullPt } = ctx;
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
}
