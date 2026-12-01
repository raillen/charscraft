import * as THREE from 'three';
import { HairStyleContext, shortCutWaveMul } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { getHairTextureProfile } from '../textureProfile';
import { resolveStrandColors } from '../palette';
import { addMergedCards } from './cardUtils';

export function addPompadour(ctx: HairStyleContext): void {
  const { config, style, poly, r, vol, len, fit, hatScale, hairGroup, hairVertMat, hairSolidMat, skullPt } = ctx;
  if (fit.suppressTopLocks) return;

  const profile = getHairTextureProfile(ctx.hTex, config.hair);
  if (style === 'voxel') {
    for (let i = -1; i <= 1; i++) {
      const xFrac = i * 0.28;
      const hMul = i === 0 ? 1.0 : 0.85;
      const p0 = skullPt(xFrac * 0.85, 0.72, -0.68, r * 0.04 * hatScale);
      const p1 = skullPt(xFrac, 0.96, 0.14, r * (0.28 * vol * hMul) * hatScale);
      const p2 = skullPt(xFrac * 0.88, 0.72, 0.72, r * (0.34 * vol * hMul * len) * hatScale);
      const p3 = skullPt(xFrac * 0.66, 0.56, 0.84, r * (0.14 * vol * hMul) * hatScale);
      const colors = resolveStrandColors(config.hair, {
        zone: 'crown',
        sideX: xFrac,
        lockIndex: i + 2,
        highlightWeight: i === 0 ? 0.7 : 0.35,
        isFront: true,
      });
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
          ...colors,
        }),
        hairSolidMat
      );
      wave.castShadow = true;
      hairGroup.add(wave);
    }
    return;
  }

  const lockGeos: THREE.BufferGeometry[] = [];
  for (let i = -2; i <= 2; i++) {
    const xFrac = i * 0.19;
    const hMul = 1.0 - Math.abs(i) * 0.11;
    const p0 = skullPt(xFrac * 0.8, 0.56, 0.84, r * 0.075 * hatScale);
    const p1 = skullPt(xFrac * 0.9, 0.76, 0.74, r * (0.34 * vol * hMul * len) * hatScale);
    const p2 = skullPt(xFrac, 0.97, 0.14, r * (0.28 * vol * hMul) * hatScale);
    const p3 = skullPt(xFrac * 0.85, 0.72, -0.68, r * 0.082 * hatScale);

    const colors = resolveStrandColors(config.hair, {
      zone: i === 0 ? 'bangs' : 'crown',
      sideX: xFrac * 2,
      layer: 'outer',
      lockIndex: i + 2,
      highlightWeight: i === 0 ? 0.78 : 0.35,
      depthShade: Math.abs(i) % 2 === 0 ? 1.02 : 0.92,
      isFront: true,
    });

    lockGeos.push(createParallelTransportHairLockGeometry({
      points: [p0, p1, p2, p3],
      baseWidth: r * 0.23 * vol,
      tipWidth: r * 0.12 * vol,
      style,
      polyDensity: poly * 0.88,
      thicknessRatio: 0.62,
      initialNormal: new THREE.Vector3(0, 1, 0.15).normalize(),
      rootTaper: 0.28,
      hairTexture: ctx.hTex,
      waveAmount: profile.wave * 0.25 * shortCutWaveMul(ctx.hs),
      curlAmount: profile.curl * 0.28,
      strandScale: config.hair.strandThickness,
      ...colors,
    }));
  }
  addMergedCards(ctx, lockGeos, hairVertMat, 'Pompadour_Cards');
}
