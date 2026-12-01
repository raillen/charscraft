import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveStrandColors } from '../palette';
import { addMergedCards } from './cardUtils';

export function addMohawk(ctx: HairStyleContext): void {
  const { config, style, poly, r, vol, len, cy, fit, hatScale, hairGroup, hairVertMat, hairSolidMat, skullPt } = ctx;
  if (fit.suppressTopLocks) return;

  const finCount = style === 'voxel' ? 6 : 9;
  if (style === 'voxel') {
    for (let i = 0; i < finCount; i++) {
      const t = i / (finCount - 1);
      const el = THREE.MathUtils.lerp(0.68, Math.PI - 0.22, t);
      const ny = Math.sin(el);
      const nz = Math.cos(el);
      const basePos = skullPt(0, ny, nz, -r * 0.04);
      const outDir = basePos.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
      const archProfile = Math.sin(Math.pow(t, 0.88) * Math.PI);
      const finHeight = r * (0.34 + archProfile * 0.56) * len * hatScale;
      const sweepBack = new THREE.Vector3(0, 0.12 * (1 - t), -0.32 - t * 0.18);
      const pMid = basePos.clone().addScaledVector(outDir, finHeight * 0.56).addScaledVector(sweepBack, finHeight * 0.22);
      const pTip = basePos.clone().addScaledVector(outDir, finHeight).addScaledVector(sweepBack, finHeight * 0.42);
      const colors = resolveStrandColors(config.hair, {
        zone: 'accents',
        sideX: 0,
        lockIndex: i,
        highlightWeight: THREE.MathUtils.lerp(0.45, 0.85, archProfile),
        isFront: t < 0.35,
      });
      const fin = new THREE.Mesh(
        createParallelTransportHairLockGeometry({
          points: [basePos, pMid, pTip],
          baseWidth: r * (0.16 + archProfile * 0.09) * vol,
          tipWidth: r * 0.032,
          style,
          polyDensity: poly,
          thicknessRatio: 0.62,
          initialNormal: new THREE.Vector3(1, 0, 0),
          rootTaper: 0.22,
          ...colors,
        }),
        hairSolidMat
      );
      fin.castShadow = true;
      hairGroup.add(fin);
    }
    return;
  }

  const lockGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < finCount; i++) {
    const t = i / (finCount - 1);
    const el = THREE.MathUtils.lerp(0.66, Math.PI - 0.24, t);
    const ny = Math.sin(el);
    const nz = Math.cos(el);
    const sideShift = (i % 2 === 0 ? -1 : 1) * 0.035;
    const basePos = skullPt(sideShift, ny, nz, r * 0.062);
    const outDir = basePos.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
    const archProfile = Math.sin(Math.pow(t, 0.88) * Math.PI);
    const finHeight = r * (0.36 + archProfile * 0.58) * len * hatScale;
    const sweepBack = new THREE.Vector3(0, 0.12 * (1 - t), -0.32 - t * 0.18);

    const pMid = basePos.clone().addScaledVector(outDir, finHeight * 0.56).addScaledVector(sweepBack, finHeight * 0.22);
    const pTip = basePos.clone().addScaledVector(outDir, finHeight).addScaledVector(sweepBack, finHeight * 0.42);
    const colors = resolveStrandColors(config.hair, {
      zone: 'accents',
      sideX: sideShift * 4,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: THREE.MathUtils.lerp(0.45, 0.9, archProfile),
      depthShade: i % 2 === 0 ? 1.02 : 0.92,
      isFront: t < 0.35,
    });

    lockGeos.push(createParallelTransportHairLockGeometry({
      points: [basePos, pMid, pTip],
      baseWidth: r * (0.16 + archProfile * 0.08) * vol,
      tipWidth: r * 0.024,
      style,
      polyDensity: poly * 0.85,
      thicknessRatio: 0.58,
      initialNormal: new THREE.Vector3(1, 0, 0),
      rootTaper: 0.22,
      hairTexture: ctx.hTex,
      waveAmount: config.hair.waveAmount * 0.2,
      curlAmount: config.hair.curlAmount * 0.22,
      strandScale: config.hair.strandThickness,
      ...colors,
    }));
  }
  addMergedCards(ctx, lockGeos, hairVertMat, 'Mohawk_Cards');
}
