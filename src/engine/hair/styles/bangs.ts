import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { createHairCardGeometry } from '../hairCardGeometry';
import { getHairTextureProfile } from '../textureProfile';
import { resolveStrandColors } from '../palette';
import { addMergedCards } from './cardUtils';

export function addBangs(ctx: HairStyleContext): void {
  const { config, landmarks, hs, style, poly, r, fw, vol, fit, hairGroup, rng, hTex, hairSolidMat, sampleSkull } = ctx;
  const allowBangs =
    config.hair.bangs !== 'none' &&
    !fit.suppressBangs &&
    hs !== 'mohawk' &&
    hs !== 'pompadour' &&
    hs !== 'curly_afro' &&
    !(style === 'voxel' && config.accessories.headwear !== 'none' && config.accessories.headwear !== 'headband' && config.accessories.headwear !== 'crown');

  if (!allowBangs) return;

  const bangsStyle = config.hair.bangs;
  const browClearY = Math.max(landmarks.leftBrow.position.y, landmarks.rightBrow.position.y) + r * 0.075;

  if (style === 'voxel') {
    const bangW = r * 1.88 * fw;
    const bangH = bangsStyle === 'curtain' ? r * 0.34 : r * 0.28;
    const bangGeo = new THREE.BoxGeometry(bangW, bangH, r * 0.24);
    const bangMesh = new THREE.Mesh(bangGeo, hairSolidMat);
    bangMesh.position.set(0, landmarks.foreheadCenter.position.y + r * 0.1, landmarks.foreheadCenter.position.z + r * 0.08);
    bangMesh.castShadow = true;
    hairGroup.add(bangMesh);
    return;
  }

  const baseBangCount =
    bangsStyle === 'micro' ? 4
    : bangsStyle === 'curtain' || bangsStyle === 'parted' ? 6
    : bangsStyle === 'wispy' ? 7
    : bangsStyle === 'blunt' ? 6
    : 5;
  const bangCount = Math.max(4, Math.min(9, Math.round(baseBangCount * THREE.MathUtils.clamp(config.hair.strandDensity, 0.75, 1.35))));
  const tuck = fit.bangsTuck;
  const profile = getHairTextureProfile(hTex, config.hair);
  const lockGeos: THREE.BufferGeometry[] = [];
  const wispGeos: THREE.BufferGeometry[] = [];
  const wispMat = hTex === 'curly' || hTex === 'coily' ? ctx.hairCardCurlMat : ctx.hairCardLockMat;

  for (let i = 0; i < bangCount; i++) {
    let frac: number;
    if (bangsStyle === 'curtain' || bangsStyle === 'parted') {
      const leftCount = Math.ceil(bangCount / 2);
      frac = i < leftCount
        ? -0.18 - (i / Math.max(1, leftCount - 1)) * 0.56
        : 0.18 + ((i - leftCount) / Math.max(1, bangCount - leftCount - 1)) * 0.56;
    } else if (bangsStyle === 'micro') {
      frac = (i / (bangCount - 1) - 0.5) * 0.82;
    } else {
      frac = (i / (bangCount - 1) - 0.5) * 1.2;
    }

    const rootAz = frac * 0.6;
    const rawRootEl = 0.96 - Math.abs(frac) * 0.16;
    const rootEl = fit.coverElevation !== null
      ? Math.min(rawRootEl, fit.coverElevation + 0.08)
      : rawRootEl;
    const rootAnchor = sampleSkull(rootAz, rootEl);
    const layerPad = (i % 2) * r * (fit.coverElevation !== null ? 0.008 : 0.016);
    const pRoot = rootAnchor.position
      .clone()
      .addScaledVector(rootAnchor.normal, r * (fit.coverElevation !== null ? 0.05 : 0.068 + 0.022 * vol) * (1.0 - tuck * 0.45) + layerPad);

    const swayAz =
      bangsStyle === 'side_swept'
        ? config.hair.bangsSweep * 0.52
        : bangsStyle === 'curtain'
        ? Math.sign(frac) * 0.24
        : bangsStyle === 'parted'
        ? Math.sign(frac) * 0.16
        : 0;
    const flareBoost = 1 + Math.max(0, profile.flareMul - 1) * 0.72;
    const midAz = THREE.MathUtils.clamp((rootAz + swayAz * 0.55) * flareBoost, -1.08, 1.08);
    const midEl = THREE.MathUtils.lerp(0.65, 0.52, Math.abs(frac)) - tuck * 0.06;
    const midAnchor = sampleSkull(midAz, midEl);
    const padMid = r * (0.095 + 0.04 * vol) * (1.0 - tuck * 0.45) * flareBoost + layerPad;
    const pMid = midAnchor.position.clone().addScaledVector(midAnchor.normal, padMid);

    const tipAz = THREE.MathUtils.clamp((rootAz + swayAz) * flareBoost, -1.16, 1.16);
    const baseTipEl =
      bangsStyle === 'curtain'
        ? 0.3 - Math.abs(frac) * 0.12
        : bangsStyle === 'spiky' || bangsStyle === 'wispy'
        ? 0.44 + (i % 2) * 0.07
        : bangsStyle === 'micro'
        ? 0.58 - Math.abs(frac) * 0.08
        : bangsStyle === 'blunt'
        ? 0.36
        : bangsStyle === 'side_swept'
        ? 0.38 - frac * config.hair.bangsSweep * 0.06
        : 0.42;
    const tipEl = THREE.MathUtils.clamp(
      baseTipEl - (config.hair.bangsLength - 0.5) * 0.2 + (1 - profile.lengthMul) * 0.1,
      0.18,
      0.62
    );
    const tipAnchor = sampleSkull(tipAz, tipEl);
    const padTip = r * (0.07 + 0.026 * vol) * (1.0 - tuck * 0.5) * flareBoost + layerPad;
    const pTip = tipAnchor.position.clone().addScaledVector(tipAnchor.normal, padTip);

    if (Math.abs(frac) < 0.55 && pTip.y < browClearY) {
      pTip.y = browClearY + (bangsStyle === 'spiky' && i % 2 === 1 ? r * 0.04 : 0);
    }

    // Tier 2: Sculpted solid beveled 3D hero locks for crisp macro bangs volume
    const isOuterCurtain = (bangsStyle === 'curtain' || bangsStyle === 'parted') && Math.abs(frac) > 0.5;
    const zone = isOuterCurtain
      ? (frac > 0 ? 'front_left' : 'front_right')
      : 'bangs';
    const colors = resolveStrandColors(config.hair, {
      zone,
      sideX: Math.sin(midAz),
      layer: 'outer',
      lockIndex: i,
      highlightWeight: i === 1 || i === bangCount - 2 ? 0.65 : 0.28,
      depthShade: i % 2 === 0 ? 1.02 : 0.92,
      isFront: true,
    });

    const baseW = r * (
      bangsStyle === 'micro' ? 0.16
      : bangsStyle === 'wispy' ? 0.12
      : bangsStyle === 'curtain' || bangsStyle === 'parted' ? 0.2
      : bangsStyle === 'blunt' ? 0.21
      : 0.18
    ) * THREE.MathUtils.lerp(0.88, vol, 0.42) * (hTex === 'coily' ? 1.15 : 1) / Math.sqrt(Math.max(0.7, config.hair.strandDensity));

    lockGeos.push(createParallelTransportHairLockGeometry({
      points: [pRoot, pMid, pTip],
      baseWidth: baseW,
      tipWidth: r * (bangsStyle === 'blunt' ? 0.08 : bangsStyle === 'spiky' || bangsStyle === 'wispy' ? 0.018 : 0.036),
      style,
      polyDensity: poly * 0.88,
      thicknessRatio: hTex === 'coily' ? 0.68 : 0.46,
      initialNormal: midAnchor.normal,
      rootTaper: 0.32,
      hairTexture: hTex,
      wavePhase: rng.range(0, Math.PI * 2),
      waveAmount: profile.wave * 0.36,
      curlAmount: profile.curl * 0.58,
      strandScale: config.hair.strandThickness,
      ...colors,
    }));

    // Tier 3 (Option B Hybrid): Sparse 1-bit alpha-tested feather cards softening
    // the bangs tips without obscuring brows or creating noisy double layers.
    const wantsWisp = bangsStyle === 'wispy'
      ? i % 2 === 0 || i === bangCount - 1
      : bangsStyle !== 'micro' && (i % 2 === 1);
    if (wantsWisp) {
      const wRoot = pRoot.clone().lerp(pMid, 0.34).addScaledVector(midAnchor.normal, r * 0.008);
      const wMid = pMid.clone().addScaledVector(midAnchor.normal, r * 0.01);
      const wTip = pTip.clone().addScaledVector(tipAnchor.normal, r * 0.008);
      wTip.y = Math.max(browClearY + r * 0.005, wTip.y - r * 0.022);
      wispGeos.push(createHairCardGeometry({
        points: [wRoot, wMid, wTip],
        baseWidth: baseW * (bangsStyle === 'wispy' ? 0.92 : 0.78),
        tipWidth: baseW * 0.52,
        initialNormal: midAnchor.normal,
        camber: 0.26,
        polyDensity: poly * 0.75,
        hairTexture: hTex,
        wavePhase: rng.range(0, Math.PI * 2),
        waveAmount: profile.wave * 0.28,
        curlAmount: profile.curl * 0.38,
        strandScale: config.hair.strandThickness,
        widthSegs: 3,
        lengthSegs: 5,
        ...colors,
      }));
    }
  }

  addMergedCards(ctx, lockGeos, ctx.hairVertMat, 'Bangs_Cards');
  addMergedCards(ctx, wispGeos, wispMat, 'Bangs_Wisps', false);
}
