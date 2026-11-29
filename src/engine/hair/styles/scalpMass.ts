import * as THREE from 'three';
import { HairStyleContext } from './context';
import {
  createCohesiveAfroGeometry,
  createConformingHairCapGeometry,
  evaluateHairlineNy,
} from '../scalp';
import { createHairCardGeometry } from '../hairCardGeometry';
import { resolveLockGradient, shadeHex } from '../palette';
import { addMergedCards } from './cardUtils';

const PULLED_BACK_STYLES = new Set([
  'ponytail',
  'high_bun',
  'twin_buns',
  'space_buns',
  'braids',
  'single_braid',
  'messy_bun',
  'afro_puffs',
]);

function addRecessedRootShadow(
  ctx: HairStyleContext,
  hairlineInset: number,
  depthShade: number
): void {
  const { r, fw, vol, hatScale, segs, config, surfaceParams, primary, secondary, hairGroup } = ctx;
  const shadowGeo = createConformingHairCapGeometry({
    radius: r,
    faceWidth: fw,
    volume: Math.min(vol, 1.0),
    hatScale,
    segments: Math.max(16, Math.round(segs * 0.85)),
    sidePart: config.hair.sidePart,
    surfaceParams,
    primaryColor: shadeHex(primary, 0.8),
    secondaryColor: secondary,
    highlights: 0,
    variant: ctx.hs === 'mohawk' ? 'mohawk_base' : 'standard',
    hairlineInset,
    depthShade,
    baseOffset: ctx.fit.coverElevation !== null ? r * 0.046 : r * 0.054,
  });
  const mesh = new THREE.Mesh(shadowGeo, ctx.hairShadowMat);
  mesh.name = 'Hair_Root_Shadow';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.noOutline = true;
  hairGroup.add(mesh);
}

function resolveSweepTarget(ctx: HairStyleContext, az: number): { targetAz: number; targetEl: number } {
  const { hs } = ctx;
  const side = az >= 0 ? 1 : -1;
  if (hs === 'space_buns' || hs === 'twin_buns' || hs === 'afro_puffs') {
    const el = hs === 'space_buns' || hs === 'afro_puffs' ? 1.12 : 0.78;
    return { targetAz: side * 1.38, targetEl: el };
  }
  if (hs === 'braids' || hs === 'single_braid') {
    return hs === 'braids'
      ? { targetAz: side * 2.25, targetEl: -0.22 }
      : { targetAz: Math.PI, targetEl: -0.26 };
  }
  if (hs === 'high_bun' || hs === 'messy_bun') {
    return { targetAz: Math.PI, targetEl: 1.08 };
  }
  return { targetAz: Math.PI, targetEl: 0.42 };
}

function addPulledBackCrownCards(ctx: HairStyleContext): void {
  const { config, r, vol, fit, hatScale, primary, secondary, hl, hTex, poly, rng, sampleSkull } = ctx;
  const density = THREE.MathUtils.clamp(config.hair.strandDensity, 0.7, 1.45);
  const innerGeos: THREE.BufferGeometry[] = [];
  const outerGeos: THREE.BufferGeometry[] = [];
  const underHat = fit.suppressTopLocks;

  for (const tier of [0, 1] as const) {
    const count = Math.round((tier === 0 ? 22 : 20) * density);
    const basePad = underHat ? (tier === 0 ? 0.056 : 0.062) : (tier === 0 ? 0.066 : 0.082);
    const pad = r * basePad * THREE.MathUtils.lerp(0.9, vol, 0.45) * hatScale;
    const depthShade = tier === 0 ? 0.78 : 1.0;
    const geos = tier === 0 ? innerGeos : outerGeos;

    for (let i = 0; i < count; i++) {
      const frac = (i + (tier === 1 ? 0.5 : 0)) / count;
      const az = -Math.PI + frac * Math.PI * 2 + rng.range(-0.03, 0.03);
      const nx = Math.sin(az);
      const nz = Math.cos(az);
      const hairlineNy = evaluateHairlineNy(nx, nz, config.hair.sidePart, 'standard');
      const stagger = (i % 2 === 0 ? -0.02 : 0.015);
      const rootEl = Math.asin(THREE.MathUtils.clamp(hairlineNy - 0.02 + stagger, -0.65, 0.76));
      const { targetAz, targetEl } = resolveSweepTarget(ctx, az);
    const isCenterFront = Math.abs(az) < 0.88 && (ctx.hs === 'ponytail' || ctx.hs === 'high_bun' || ctx.hs === 'single_braid');
    const isSplitPart = Math.abs(az) < 0.45 && (ctx.hs === 'space_buns' || ctx.hs === 'twin_buns' || ctx.hs === 'braids');
    const coverEl = fit.coverElevation;
    if (coverEl !== null && rootEl >= coverEl + 0.05) continue;

      let dAz = targetAz - az;
      while (dAz > Math.PI) dAz -= Math.PI * 2;
      while (dAz < -Math.PI) dAz += Math.PI * 2;

      const pts: THREE.Vector3[] = [];
      let rootNormal = new THREE.Vector3(0, 1, 0);
      for (let s = 0; s <= 3; s++) {
        const t = s / 3;
        let curAz: number;
        let curEl: number;
        if (isCenterFront) {
          const overTop = Math.sin(t * Math.PI * 0.85);
          curAz = t < 0.55 ? az * (1 - t * 0.7) : (az >= 0 ? 1 : -1) * THREE.MathUtils.lerp(Math.abs(az) * 0.62, Math.PI, (t - 0.55) / 0.45);
          curEl = THREE.MathUtils.lerp(rootEl, targetEl, Math.pow(t, 0.88)) + overTop * (1.16 - Math.max(rootEl, targetEl));
        } else if (isSplitPart) {
          // Keep full forehead/temple coverage smoothly across the hairline before curving toward each bun/braid.
          curAz = s === 0 ? az : az + dAz * Math.pow(t, 1.15);
          curEl = THREE.MathUtils.lerp(rootEl, targetEl, Math.pow(t, 0.85)) + Math.sin(t * Math.PI) * 0.22;
        } else {
          curAz = az + dAz * Math.pow(t, 0.92);
          curEl = THREE.MathUtils.lerp(rootEl, targetEl, Math.pow(t, 0.85)) + Math.sin(t * Math.PI) * 0.2;
        }
        const anchor = sampleSkull(curAz, THREE.MathUtils.clamp(curEl, -0.65, 1.54));
        if (s === 0) rootNormal = anchor.normal.clone();
        // Tuck the root into the hairline and stay tight inside any hat dome.
        const insideHat = coverEl !== null && curEl > coverEl;
        const rootTuck = insideHat
          ? 0.48
          : s === 0
            ? 0.72
            : 0.96 + Math.sin(t * Math.PI) * (underHat ? 0.1 : 0.24);
        pts.push(anchor.position.clone().addScaledVector(anchor.normal, pad * rootTuck));
      }

      const grad = resolveLockGradient(primary, secondary, hl, tier === 1 && i % 3 === 0 ? 0.32 : 0.1);
      geos.push(createHairCardGeometry({
        points: pts,
        baseWidth: r * (tier === 0 ? 0.48 : 0.39) * THREE.MathUtils.lerp(0.9, vol, 0.4),
        tipWidth: r * 0.17,
        initialNormal: rootNormal,
        camber: 0.24,
        polyDensity: poly,
        hairTexture: hTex,
        waveAmount: Math.min(0.12, config.hair.waveAmount * 0.2),
        curlAmount: 0,
        wavePhase: rng.range(0, Math.PI * 2),
        strandScale: config.hair.strandThickness,
        depthShade,
        widthSegs: 4,
        lengthSegs: 6,
        ...grad,
      }));
    }
  }

  // Baby-hair / edge wisps along the pulled-back hairline so the slicked base reads as
  // real hair with a broken fringe instead of a smooth helmet band.
  const edgeCount = 12;
  for (let i = 0; i < edgeCount; i++) {
    const frac = i / (edgeCount - 1);
    const az = -1.35 + frac * 2.7 + rng.range(-0.05, 0.05);
    const nx = Math.sin(az);
    const nz = Math.cos(az);
    const hairlineNy = evaluateHairlineNy(nx, nz, config.hair.sidePart, 'standard');
    const rootEl = Math.asin(THREE.MathUtils.clamp(hairlineNy + 0.02, -0.6, 0.8));
    const root = sampleSkull(az, rootEl);
    const tip = sampleSkull(az + rng.range(-0.06, 0.06), rootEl - rng.range(0.1, 0.2));
    const p0 = root.position.clone().addScaledVector(root.normal, r * 0.05);
    const p1 = tip.position.clone().addScaledVector(tip.normal, r * 0.055);
    const grad = resolveLockGradient(primary, secondary, hl, 0.16);
    outerGeos.push(createHairCardGeometry({
      points: [p0, p1],
      baseWidth: r * 0.11,
      tipWidth: r * 0.035,
      initialNormal: root.normal,
      camber: 0.3,
      polyDensity: poly * 0.8,
      hairTexture: hTex,
      waveAmount: 0.06,
      curlAmount: 0,
      strandScale: config.hair.strandThickness,
      depthShade: 0.95,
      widthSegs: 3,
      lengthSegs: 4,
      ...grad,
    }));
  }

  for (const side of [-1, 1] as const) {
    const earAnchor = side > 0 ? ctx.landmarks.leftEar : ctx.landmarks.rightEar;
    const templeAnchor = side > 0 ? ctx.landmarks.leftTemple : ctx.landmarks.rightTemple;
    const p0 = templeAnchor.position.clone().add(new THREE.Vector3(side * r * 0.03, r * 0.14, -r * 0.08));
    const p1 = earAnchor.position.clone().add(new THREE.Vector3(side * r * 0.035, r * 0.08, r * 0.18));
    const p2 = earAnchor.position.clone().add(new THREE.Vector3(side * r * 0.01, -r * 0.12, r * 0.14));
    const grad = resolveLockGradient(primary, secondary, hl, 0.12);
    outerGeos.push(createHairCardGeometry({
      points: [p0, p1, p2],
      baseWidth: r * 0.15 * THREE.MathUtils.lerp(0.9, vol, 0.45),
      tipWidth: r * 0.05,
      initialNormal: new THREE.Vector3(side, 0, 0.3).normalize(),
      camber: 0.25,
      polyDensity: poly * 0.85,
      hairTexture: hTex,
      waveAmount: 0.05,
      curlAmount: 0,
      strandScale: config.hair.strandThickness,
      depthShade: 0.94,
      widthSegs: 3,
      lengthSegs: 5,
      ...grad,
    }));
  }

  addMergedCards(ctx, innerGeos, ctx.hairCardCrownMat, 'Crown_Cards_Inner');
  addMergedCards(ctx, outerGeos, ctx.hairCardCrownMat, 'Crown_Cards_Outer');
}

function addRadiatingCrownCards(ctx: HairStyleContext): void {
  const { config, hs, r, vol, fit, hatScale, primary, secondary, hl, hTex, poly, rng, sampleSkull } = ctx;
  const isCurly = hs === 'short_curly' || hs === 'long_curly' || hTex === 'curly' || hTex === 'coily';
  const isUndercut = hs === 'undercut';
  const isShaggy = hs === 'shag' || hs === 'wolf_cut' || hs === 'spiky';
  const partX = config.hair.sidePart * 0.26;
  const partSign = config.hair.sidePart >= 0 ? 1 : -1;
  const density = THREE.MathUtils.clamp(config.hair.strandDensity, 0.7, 1.45);
  const cardMat = isCurly ? ctx.hairCardCurlMat : ctx.hairCardCrownMat;
  const underHat = fit.suppressTopLocks;

  const innerGeos: THREE.BufferGeometry[] = [];
  const outerGeos: THREE.BufferGeometry[] = [];

  const rings = [
    { count: Math.round(20 * density), startEl: 1.24, pad: underHat ? 0.058 : 0.068, width: 0.46, tipW: 0.24, shade: 0.72, target: innerGeos },
    { count: Math.round(18 * density), startEl: 1.48, pad: underHat ? 0.066 : 0.086, width: 0.4, tipW: 0.18, shade: 0.94, target: outerGeos },
    ...(underHat ? [] : [
      { count: Math.round(11 * density), startEl: 1.5, pad: 0.106, width: 0.3, tipW: 0.12, shade: 1.03, target: outerGeos },
    ]),
  ];

  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    for (let i = 0; i < ring.count; i++) {
      const frac = (i + ri * 0.37) / ring.count;
      const az = -Math.PI + frac * Math.PI * 2 + rng.range(-0.04, 0.04);
      const nx = Math.sin(az);
      const nz = Math.cos(az);
      const frontness = Math.max(0, nz);
      const hairlineNy = evaluateHairlineNy(nx, nz, config.hair.sidePart, 'standard');
      const endElBase = Math.asin(THREE.MathUtils.clamp(hairlineNy - 0.01, -0.65, 0.72));

      const sweepFront = frontness > 0.35 ? partSign * 0.18 * frontness : 0;
      const endAz = az + sweepFront + (isUndercut && Math.abs(nx) > 0.45 ? 0 : rng.range(-0.05, 0.05));
      const endEl = ri === 2
        ? THREE.MathUtils.lerp(ring.startEl, endElBase + 0.16, 0.68)
        : endElBase + (frontness > 0.45 ? -0.12 : -0.1);

      const startAz = az + (ri > 0 ? -partX * 0.22 : 0);
      const coverEl = fit.coverElevation;
      if (coverEl !== null && endEl >= coverEl - 0.04) continue;
      const rawStartEl = THREE.MathUtils.clamp(ring.startEl + rng.range(-0.03, 0.03), 0.78, 1.54);
      const startEl = coverEl !== null ? Math.min(rawStartEl, coverEl + 0.08) : rawStartEl;

      const undercutMul = isUndercut
        ? (ri === 0 && Math.abs(nx) > 0.55 ? 0.8 : 1.18)
        : 1.0;
      const liftMul = (underHat ? 0.94 : isCurly ? 1.14 : isShaggy ? 1.08 : 1.0) * undercutMul;
      const pad = r * ring.pad * THREE.MathUtils.lerp(0.88, vol, 0.46) * liftMul * hatScale;

      const pts: THREE.Vector3[] = [];
      let rootNormal = new THREE.Vector3(0, 1, 0);
      for (let s = 0; s <= 3; s++) {
        const t = s / 3;
        const curAz = THREE.MathUtils.lerp(startAz, endAz, Math.pow(t, 0.86));
        const curEl = THREE.MathUtils.lerp(startEl, endEl, Math.pow(t, 0.92));
        const anchor = sampleSkull(curAz, THREE.MathUtils.clamp(curEl, -0.65, 1.55));
        if (s === 0) rootNormal = anchor.normal.clone();
        const insideHat = coverEl !== null && (s === 0 || curEl > coverEl - 0.04);
        const arch = insideHat ? 0.48 : 0.88 + Math.sin(t * Math.PI) * (underHat ? 0.12 : 0.34);
        pts.push(anchor.position.clone().addScaledVector(anchor.normal, pad * arch));
      }

      const grad = resolveLockGradient(primary, secondary, hl, ri === 2 && i % 2 === 0 ? 0.34 : ri === 1 && i % 3 === 0 ? 0.2 : 0.08);
      ring.target.push(createHairCardGeometry({
        points: pts,
        baseWidth: r * ring.width * THREE.MathUtils.lerp(0.9, vol, 0.4),
        tipWidth: r * ring.tipW * THREE.MathUtils.lerp(0.9, vol, 0.3),
        initialNormal: rootNormal,
        camber: isCurly ? 0.34 : 0.24,
        polyDensity: poly,
        hairTexture: hTex,
        waveAmount: isCurly ? 0.28 : Math.min(0.22, config.hair.waveAmount * 0.35),
        curlAmount: isCurly ? 0.38 : 0,
        wavePhase: rng.range(0, Math.PI * 2),
        strandScale: config.hair.strandThickness,
        depthShade: ring.shade,
        widthSegs: 4,
        lengthSegs: isCurly ? 9 : 6,
        ...grad,
      }));
    }
  }

  for (const side of [-1, 1] as const) {
    const earAnchor = side > 0 ? ctx.landmarks.leftEar : ctx.landmarks.rightEar;
    const templeAnchor = side > 0 ? ctx.landmarks.leftTemple : ctx.landmarks.rightTemple;
    const p0 = templeAnchor.position.clone().add(new THREE.Vector3(side * r * 0.03, r * 0.14, -r * 0.1));
    const p1 = earAnchor.position.clone().add(new THREE.Vector3(side * r * 0.04, r * 0.08, r * 0.18));
    const p2 = earAnchor.position.clone().add(new THREE.Vector3(side * r * 0.01, -r * 0.14, r * 0.14));
    const grad = resolveLockGradient(primary, secondary, hl, 0.12);
    outerGeos.push(createHairCardGeometry({
      points: [p0, p1, p2],
      baseWidth: r * 0.15 * THREE.MathUtils.lerp(0.9, vol, 0.45),
      tipWidth: r * 0.05,
      initialNormal: new THREE.Vector3(side, 0, 0.3).normalize(),
      camber: 0.25,
      polyDensity: poly * 0.85,
      hairTexture: hTex,
      waveAmount: 0.06,
      curlAmount: 0,
      strandScale: config.hair.strandThickness,
      depthShade: 0.94,
      widthSegs: 3,
      lengthSegs: 5,
      ...grad,
    }));
  }

  addMergedCards(ctx, innerGeos, cardMat, 'Crown_Cards_Inner');
  addMergedCards(ctx, outerGeos, cardMat, 'Crown_Cards_Outer');
}

function addAfroCrownCards(ctx: HairStyleContext): void {
  const { config, r, vol, fit, primary, secondary, hl, poly, rng } = ctx;
  const innerGeos: THREE.BufferGeometry[] = [];
  const outerGeos: THREE.BufferGeometry[] = [];
  const density = THREE.MathUtils.clamp(config.hair.strandDensity, 0.8, 1.4);
  const shellRadius = r * (1.09 + vol * 0.11) * fit.afroScale;
  const center = new THREE.Vector3(0, ctx.cy + r * 0.02 * fit.afroScale, -r * 0.01);
  const coverSy = fit.coverElevation !== null ? Math.sin(fit.coverElevation + 0.03) : 2.0;

  const layers = [
    { count: Math.round(48 * density), pad: 0, width: 0.56, tipW: 0.34, spanMul: 0.34, shade: 0.78, target: innerGeos },
    { count: Math.round(44 * density), pad: 0.048, width: 0.46, tipW: 0.25, spanMul: 0.32, shade: 1.0, target: outerGeos },
  ];

  for (let li = 0; li < layers.length; li++) {
    const layer = layers[li];
    for (let i = 0; i < layer.count; i++) {
      const frac = (i + 0.5) / layer.count;
      const y = 0.985 - frac * 1.38;
      const rad = Math.sqrt(Math.max(0.015, 1 - y * y));
      const theta = frac * Math.PI * 2 * 2.39996 + li * 1.1 + rng.range(-0.07, 0.07);
      const out = new THREE.Vector3(Math.sin(theta) * rad, y, Math.cos(theta) * rad).normalize();
      // Frame forehead cleanly above brows without blocking eyes
      if (out.z > 0.52 && out.y < 0.38) continue;
      if (out.y > coverSy) continue;

      const tangent = new THREE.Vector3().crossVectors(out, new THREE.Vector3(0, 1, 0));
      if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0);
      else tangent.normalize();
      if ((i + li) % 2 === 1) tangent.negate();

      const start = center.clone().addScaledVector(out, shellRadius + r * layer.pad * fit.afroScale);
      const span = r * (layer.spanMul + vol * 0.08) * fit.afroScale;
      // Smoothly curved curly tufts wrapping the afro halo with zero spiky zig-zags
      const p0 = start.clone().addScaledVector(tangent, -span * 0.28);
      const p1 = start.clone().addScaledVector(out, span * 0.36).addScaledVector(tangent, span * 0.24);
      const p2 = start.clone().addScaledVector(out, span * 0.12).addScaledVector(tangent, span * 0.72).add(new THREE.Vector3(0, -r * 0.03, 0));
      const grad = resolveLockGradient(primary, secondary, hl, li === 1 && i % 4 === 0 ? 0.3 : 0.08);

      layer.target.push(createHairCardGeometry({
        points: [p0, p1, p2],
        baseWidth: r * layer.width * vol * fit.afroScale,
        tipWidth: r * layer.tipW * vol * fit.afroScale,
        initialNormal: out,
        camber: 0.44,
        polyDensity: poly * 0.85,
        hairTexture: 'coily',
        waveAmount: 0.1,
        curlAmount: 0.18,
        wavePhase: rng.range(0, Math.PI * 2),
        strandScale: config.hair.strandThickness,
        depthShade: i % 2 === 0 ? layer.shade : layer.shade * 0.86,
        widthSegs: 4,
        lengthSegs: 6,
        ...grad,
      }));
    }
  }

  addMergedCards(ctx, innerGeos, ctx.hairCardCurlMat, 'Afro_Crown_Cards_Inner');
  addMergedCards(ctx, outerGeos, ctx.hairCardCurlMat, 'Afro_Crown_Cards');
}

export function addScalpMass(ctx: HairStyleContext): void {
  const { config, surfaceParams, hs, style, r, fw, vol, len, cy, fit, hatScale, hairGroup, primary, secondary, hTex, hairSolidMat } = ctx;

  if (style === 'voxel') {
    if (hs !== 'mohawk' && hs !== 'curly_afro') {
      const topW = r * 2.12 * fw * THREE.MathUtils.lerp(1.0, vol, 0.35) * hatScale;
      const topH = r * 0.64 * THREE.MathUtils.lerp(1.0, vol, 0.45) * hatScale;
      const topD = r * 2.12 * THREE.MathUtils.lerp(1.0, vol, 0.35) * hatScale;
      const capGeo = new THREE.BoxGeometry(topW, topH, topD);
      capGeo.translate(0, cy + r * 0.78 * hatScale, -r * 0.04);
      const capMesh = new THREE.Mesh(capGeo, hairSolidMat);
      capMesh.castShadow = true;
      hairGroup.add(capMesh);

      const backGeo = new THREE.BoxGeometry(topW * 0.99, r * 1.32, r * 0.52);
      const backMesh = new THREE.Mesh(backGeo, hairSolidMat);
      backMesh.position.set(0, cy + r * 0.02, -r * 0.84 * hatScale);
      backMesh.castShadow = true;
      hairGroup.add(backMesh);
    }
    return;
  }

  if (hs === 'curly_afro') {
    const afroGeo = createCohesiveAfroGeometry({
      surfaceParams,
      volume: vol,
      length: len,
      hatScale,
      afroScale: fit.afroScale * 0.08,
      polyDensity: ctx.poly,
      seed: config.seed,
      primaryColor: shadeHex(primary, 0.36),
      secondaryColor: secondary,
      highlights: 0,
      hairTexture: hTex,
      coverElevation: fit.coverElevation,
    });
    const afroMesh = new THREE.Mesh(afroGeo, ctx.hairShadowMat);
    afroMesh.castShadow = true;
    afroMesh.receiveShadow = true;
    afroMesh.userData.noOutline = true;
    hairGroup.add(afroMesh);

    addAfroCrownCards(ctx);
    return;
  }

  if (hs === 'mohawk') {
    addRecessedRootShadow(ctx, 0.0, 0.5);
    return;
  }

  if (hs === 'buzz_cut') {
    addRecessedRootShadow(ctx, 0.0, 0.62);
    return;
  }

  if (hs === 'cornrows') {
    addRecessedRootShadow(ctx, 0.0, 0.5);
    return;
  }

  // Full-hairline hair-textured base (the tutorial's painted scalp layer). It conforms to
  // every head shape down to the natural hairline so NO skin/bald patch can show through
  // gaps between the outer alpha cards; the cards above supply the broken silhouette.
  addRecessedRootShadow(ctx, 0.02, 0.55);

  if (PULLED_BACK_STYLES.has(hs)) {
    addPulledBackCrownCards(ctx);
  } else {
    addRadiatingCrownCards(ctx);
  }
}
