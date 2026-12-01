import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveStrandColors } from '../palette';
import { addMergedCards } from './cardUtils';

export function addSpiky(ctx: HairStyleContext): void {
  const { config, style, poly, r, vol, len, fit, hatScale, hairGroup, rng, hairVertMat, hairSolidMat, sampleSkull } = ctx;
  if (fit.suppressTopLocks) return;

  const layers = [
    { count: 9, el: 0.68, hMul: 0.58, wMul: 0.24 },
    { count: 6, el: 1.08, hMul: 0.68, wMul: 0.21 },
  ];

  if (style === 'voxel') {
    for (let li = 0; li < layers.length; li++) {
      const layer = layers[li];
      for (let i = 0; i < layer.count; i++) {
        const az = (i / layer.count) * Math.PI * 2 + (li === 1 ? 0.38 : 0) + rng.range(-0.1, 0.1);
        const anchor = sampleSkull(az, layer.el);
        const outN = anchor.normal;
        const sh = r * (layer.hMul + rng.range(-0.04, 0.14)) * len * hatScale;
        const pRoot = anchor.position.clone().addScaledVector(outN, -r * 0.06);
        const pMid = anchor.position.clone().addScaledVector(outN, sh * 0.5).add(new THREE.Vector3(0, sh * 0.18, 0));
        const pTip = anchor.position.clone().addScaledVector(outN, sh * 0.92)
          .add(new THREE.Vector3(Math.sin(az) * sh * 0.14, sh * 0.34, Math.cos(az) * sh * 0.12));
        const colors = resolveStrandColors(config.hair, {
          zone: 'crown',
          sideX: Math.sin(az),
          lockIndex: i + li * 10,
          highlightWeight: li === 1 ? 0.72 : 0.35,
        });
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
            ...colors,
          }),
          hairSolidMat
        );
        spike.castShadow = true;
        hairGroup.add(spike);
      }
    }
    return;
  }

  const lockGeos: THREE.BufferGeometry[] = [];
  for (let li = 0; li < layers.length; li++) {
    const layer = layers[li];
    for (let i = 0; i < layer.count; i++) {
      const az = (i / layer.count) * Math.PI * 2 + (li === 1 ? 0.38 : 0) + rng.range(-0.1, 0.1);
      const anchor = sampleSkull(az, layer.el);
      const outN = anchor.normal;
      const sh = r * (layer.hMul + rng.range(-0.04, 0.14)) * len * hatScale;
      const pRoot = anchor.position.clone().addScaledVector(outN, r * 0.062);
      const pMid = anchor.position.clone().addScaledVector(outN, sh * 0.55).add(new THREE.Vector3(0, sh * 0.18, 0));
      const pTip = anchor.position.clone().addScaledVector(outN, sh * 0.95)
        .add(new THREE.Vector3(Math.sin(az) * sh * 0.16, sh * 0.36, Math.cos(az) * sh * 0.14));
      const nx = Math.sin(az);
      const nz = Math.cos(az);
      const colors = resolveStrandColors(config.hair, {
        zone: li === 1 ? 'crown' : nz > 0.4 ? (nx >= 0 ? 'front_left' : 'front_right') : nz < -0.4 ? 'back' : nx >= 0 ? 'left_side' : 'right_side',
        sideX: nx,
        layer: 'outer',
        lockIndex: i + li * 10,
        highlightWeight: li === 1 ? 0.72 : 0.32,
        depthShade: li === 1 ? 1.04 : 0.92,
        isFront: nz > 0.35,
      });

      lockGeos.push(createParallelTransportHairLockGeometry({
        points: [pRoot, pMid, pTip],
        baseWidth: r * layer.wMul * vol,
        tipWidth: r * 0.02,
        style,
        polyDensity: poly * 0.8,
        thicknessRatio: 0.62,
        initialNormal: anchor.tangent,
        rootTaper: 0.25,
        hairTexture: ctx.hTex,
        waveAmount: config.hair.waveAmount * 0.22,
        curlAmount: config.hair.curlAmount * 0.25,
        strandScale: config.hair.strandThickness,
        ...colors,
      }));
    }
  }
  addMergedCards(ctx, lockGeos, hairVertMat, 'Spiky_Cards');
}
