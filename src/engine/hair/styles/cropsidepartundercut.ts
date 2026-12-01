import * as THREE from 'three';
import { HairStyleContext, shortCutWaveMul } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { getHairTextureProfile } from '../textureProfile';
import { resolveStrandColors } from '../palette';
import { addMergedCards } from './cardUtils';

export function addCropSidePartUndercut(ctx: HairStyleContext): void {
  const { config, hs, style, poly, r, vol, cy, fit, hatScale, hairGroup, rng, hTex, hairSolidMat, skullPt } = ctx;
  if (fit.suppressTopLocks) return;

  const profile = getHairTextureProfile(hTex, config.hair);
  const partSign = config.hair.sidePart >= 0 ? 1 : -1;
  const partX = THREE.MathUtils.clamp(config.hair.sidePart * 0.34, -0.34, 0.34);
  const lockCount = hs === 'undercut' ? 7 : hs === 'side_part' ? 6 : 5;
  const liftMul = hs === 'undercut' ? 0.28 : hs === 'quiff' ? 0.24 : hs === 'side_part' ? 0.17 : 0.12;

  if (style === 'voxel') {
    for (let i = 0; i < lockCount; i++) {
      const t = i / (lockCount - 1);
      const zN = THREE.MathUtils.lerp(0.54, -0.48, t);
      const yRootN = Math.sqrt(Math.max(0.2, 1.0 - partX * partX - zN * zN));
      const pRoot = skullPt(partX, yRootN, zN, r * 0.015 * hatScale);
      const midX = THREE.MathUtils.clamp(partX + partSign * 0.46, -0.82, 0.82);
      const midZ = THREE.MathUtils.clamp(zN + (1 - t) * 0.08, -0.78, 0.78);
      const midYN = Math.sqrt(Math.max(0.15, 1.0 - midX * midX - midZ * midZ));
      const pMid = skullPt(midX, midYN, midZ, r * (0.09 + liftMul * vol * (1.0 - t * 0.32)) * hatScale);
      const tipX = partSign * THREE.MathUtils.lerp(0.84, 0.74, t);
      const tipZ = THREE.MathUtils.clamp(zN - 0.06, -0.82, 0.62);
      const tipYN = Math.sqrt(Math.max(0.08, 1.0 - tipX * tipX - tipZ * tipZ)) * 0.62;
      const pTip = skullPt(tipX, tipYN, tipZ, r * (0.055 + 0.04 * vol) * hatScale);
      const outN = pMid.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
      const colors = resolveStrandColors(config.hair, {
        zone: 'crown',
        sideX: midX,
        lockIndex: i,
        highlightWeight: 0.4,
      });
      const lock = new THREE.Mesh(
        createParallelTransportHairLockGeometry({
          points: [pRoot, pMid, pTip],
          baseWidth: r * 0.23 * vol,
          tipWidth: r * 0.055,
          style,
          polyDensity: poly,
          initialNormal: outN,
          ...colors,
        }),
        hairSolidMat
      );
      lock.castShadow = true;
      hairGroup.add(lock);
    }
    return;
  }

  const lockGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < lockCount; i++) {
    const t = i / (lockCount - 1);
    const zN = THREE.MathUtils.lerp(0.56, -0.48, t);
    const yRootN = Math.sqrt(Math.max(0.2, 1.0 - partX * partX - zN * zN));
    const pRoot = skullPt(partX, yRootN, zN, r * 0.068 * hatScale);

    const midX = THREE.MathUtils.clamp(partX + partSign * 0.48, -0.82, 0.82);
    const midZ = THREE.MathUtils.clamp(zN + (1 - t) * 0.09, -0.78, 0.78);
    const midYN = Math.sqrt(Math.max(0.15, 1.0 - midX * midX - midZ * midZ));
    const crestPad = r * (0.105 + liftMul * vol * (1.0 - t * 0.3)) * hatScale;
    const pMid = skullPt(midX, midYN, midZ, crestPad);

    const tipX = partSign * THREE.MathUtils.lerp(0.84, 0.74, t);
    const tipZ = THREE.MathUtils.clamp(zN - 0.05, -0.82, 0.52);
    const tipYN = Math.max(0.28, Math.sqrt(Math.max(0.08, 1.0 - tipX * tipX - tipZ * tipZ)) * 0.68);
    const pTip = skullPt(tipX, tipYN, tipZ, r * (0.072 + 0.036 * vol) * hatScale);
    const browClearY = Math.max(ctx.landmarks.leftBrow.position.y, ctx.landmarks.rightBrow.position.y) + r * 0.07;
    if (tipZ > 0.18 && pTip.y < browClearY) pTip.y = browClearY;

    const outN = pMid.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
    const isFrontLock = i <= 1;
    const colors = resolveStrandColors(config.hair, {
      zone: isFrontLock ? (midX >= 0 ? 'front_left' : 'front_right') : 'crown',
      sideX: midX,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: i === 1 || (hs === 'undercut' && i === 2) ? 0.78 : 0.32,
      depthShade: i % 2 === 0 ? 1.02 : 0.92,
      isFront: isFrontLock,
    });

    lockGeos.push(createParallelTransportHairLockGeometry({
      points: [pRoot, pMid, pTip],
      baseWidth: r * (hs === 'undercut' ? 0.24 : 0.21) * THREE.MathUtils.lerp(0.88, vol, 0.45),
      tipWidth: r * 0.045,
      style,
      polyDensity: poly * 0.88,
      thicknessRatio: 0.48,
      initialNormal: outN,
      rootTaper: 0.35,
      hairTexture: hTex,
      wavePhase: i * 0.55 + rng.range(-0.18, 0.18),
      waveAmount: profile.wave * 0.3 * shortCutWaveMul(hs),
      curlAmount: profile.curl * 0.44,
      strandScale: config.hair.strandThickness,
      ...colors,
    }));
  }

  // Opposite smaller side-sweep so the part line reads crisply on BOTH sides!
  for (let i = 0; i < 3; i++) {
    const t = i / 2;
    const zN = THREE.MathUtils.lerp(0.45, -0.35, t);
    const yRootN = Math.sqrt(Math.max(0.2, 1.0 - partX * partX - zN * zN));
    const oppSign = -partSign;
    const pRoot = skullPt(partX, yRootN, zN, r * 0.066 * hatScale);
    const midX = THREE.MathUtils.clamp(partX + oppSign * 0.44, -0.84, 0.84);
    const midYN = Math.sqrt(Math.max(0.15, 1.0 - midX * midX - zN * zN));
    const pMid = skullPt(midX, midYN, zN, r * (0.095 + liftMul * 0.45 * vol) * hatScale);
    const tipX = oppSign * 0.82;
    const tipZ = THREE.MathUtils.clamp(zN, -0.78, 0.36);
    const tipYN = Math.max(0.32, Math.sqrt(Math.max(0.08, 1.0 - tipX * tipX - tipZ * tipZ)) * 0.65);
    const pTip = skullPt(tipX, tipYN, tipZ, r * 0.068 * hatScale);
    const browClearY = Math.max(ctx.landmarks.leftBrow.position.y, ctx.landmarks.rightBrow.position.y) + r * 0.08;
    if (tipZ > 0.12 && pTip.y < browClearY) pTip.y = browClearY;
    const outN = pMid.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
    const colors = resolveStrandColors(config.hair, {
      zone: oppSign > 0 ? 'left_side' : 'right_side',
      sideX: midX,
      layer: 'outer',
      lockIndex: i + 10,
      highlightWeight: 0.3,
      depthShade: 0.94,
      isFront: i === 0,
    });
    lockGeos.push(createParallelTransportHairLockGeometry({
      points: [pRoot, pMid, pTip],
      baseWidth: r * 0.19 * vol,
      tipWidth: r * 0.04,
      style,
      polyDensity: poly * 0.8,
      thicknessRatio: 0.45,
      initialNormal: outN,
      rootTaper: 0.35,
      hairTexture: hTex,
      waveAmount: profile.wave * 0.24 * shortCutWaveMul(hs),
      curlAmount: profile.curl * 0.38,
      strandScale: config.hair.strandThickness,
      ...colors,
    }));
  }

  for (const side of [-1, 1] as const) {
    const bRoot = skullPt(side * 0.34, 0.72, -0.6, r * 0.068 * hatScale);
    const bMid = skullPt(side * 0.44, 0.26, -0.86, r * 0.092 * hatScale);
    const bTip = skullPt(side * 0.36, -0.26, -0.89, r * 0.064 * hatScale);
    const colors = resolveStrandColors(config.hair, {
      zone: 'back',
      sideX: side * 0.4,
      layer: 'outer',
      lockIndex: side > 0 ? 15 : 16,
      highlightWeight: 0.2,
      depthShade: 0.9,
    });
    lockGeos.push(createParallelTransportHairLockGeometry({
      points: [bRoot, bMid, bTip],
      baseWidth: r * 0.22 * vol,
      tipWidth: r * 0.05,
      style,
      polyDensity: poly * 0.78,
      thicknessRatio: 0.45,
      initialNormal: new THREE.Vector3(side * 0.35, 0.2, -0.92).normalize(),
      rootTaper: 0.35,
      hairTexture: hTex,
      waveAmount: profile.wave * 0.3 * shortCutWaveMul(hs),
      curlAmount: profile.curl * 0.45,
      strandScale: config.hair.strandThickness,
      ...colors,
    }));
  }

  addMergedCards(ctx, lockGeos, ctx.hairVertMat, 'Top_Swept_Cards');
}
