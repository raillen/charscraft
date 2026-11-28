import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveLockGradient } from '../palette';

export function addSpiky(ctx: HairStyleContext): void {
  const { style, poly, r, vol, len, fit, hatScale, hairGroup, rng, primary, secondary, hl, hairVertMat, hairSolidMat, sampleSkull } = ctx;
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
}
