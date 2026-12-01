import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { createHairCardGeometry } from '../hairCardGeometry';
import { getHairTextureProfile } from '../textureProfile';
import { resolveStrandColors, shadeHex } from '../palette';
import { addMergedCards } from './cardUtils';
import { HairColorZoneId } from '../../../types/character';

function addMergedFibers(
  ctx: HairStyleContext,
  geometries: THREE.BufferGeometry[],
  name: string,
  castShadow = true
): void {
  if (geometries.length === 0) return;
  const merged = mergeGeometries(geometries, false);
  for (const geometry of geometries) geometry.dispose();
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, ctx.hairVertMat);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.noOutline = true;
  ctx.hairGroup.add(mesh);
}

function fiberOptions(ctx: HairStyleContext, phase: number) {
  return {
    style: ctx.style,
    polyDensity: ctx.poly,
    hairTexture: ctx.hTex,
    wavePhase: phase,
    waveAmount: ctx.config.hair.waveAmount,
    curlAmount: ctx.config.hair.curlAmount,
    strandScale: ctx.config.hair.strandThickness,
  };
}

function sideZoneFromX(sideX: number, fallback: HairColorZoneId = 'back'): HairColorZoneId {
  if (sideX > 0.58) return 'left_side';
  if (sideX < -0.58) return 'right_side';
  return fallback;
}

/**
 * Long sculpted layered beveled locks wrapping back and sides.
 * Single unified solid geometry pass (no muddy alpha cards or duplicate ringlets)
 * so polycount stays crisp low-poly while silhouettes read clean and dimensional.
 */
export function addLongStrands(ctx: HairStyleContext): void {
  const { config, r, vol, len, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel') return;
  const density = config.hair.strandDensity;
  const profile = getHairTextureProfile(ctx.hTex, config.hair);
  const isCurly = ctx.hTex === 'curly' || ctx.hTex === 'coily';
  const baseCount = isCurly ? 13 : ctx.hs === 'shag' || ctx.hs === 'wolf_cut' ? 12 : 11;
  const count = Math.max(7, Math.min(20, Math.round(baseCount * density * profile.lockCountMul)));
  const lockGeos: THREE.BufferGeometry[] = [];
  const tipWispGeos: THREE.BufferGeometry[] = [];
  const wispMat = isCurly ? ctx.hairCardCurlMat : ctx.hairCardLockMat;
  const dropBase =
    ctx.hs === 'long_curly' ? 1.48
    : ctx.hs === 'wavy_shoulder' ? 1.24
    : ctx.hs === 'lob' ? 1.1
    : ctx.hs === 'shag' ? 0.84
    : ctx.hs === 'wolf_cut' ? 1.04
    : ctx.hs === 'half_updo' ? 1.44
    : 1.82;

  for (let i = 0; i < count; i++) {
    const fraction = count === 1 ? 0.5 : i / (count - 1);
    const azimuth = 0.88 + fraction * (Math.PI * 2 - 1.76) + rng.range(-0.035, 0.035);
    const rawElevation = 0.48 + Math.sin(fraction * Math.PI) * 0.22 + rng.range(-0.035, 0.035);
    const elevation = ctx.fit.coverElevation !== null
      ? Math.min(rawElevation, ctx.fit.coverElevation + 0.04)
      : rawElevation;
    const root = sampleSkull(azimuth, elevation);
    const outward = root.normal.clone();
    const layered = ctx.hs === 'shag' || ctx.hs === 'wolf_cut'
      ? 0.68 + (i % 3 === 0 ? 0.14 : 0.36) * Math.abs(fraction - 0.5) * 1.4
      : 0.9 + Math.sin(fraction * Math.PI) * 0.12;
    const drop = r * dropBase * len * layered * rng.range(0.93, 1.07) * profile.lengthMul;
    const side = Math.sin(azimuth);
    const flare = side * r * (isCurly ? 0.15 : 0.105) * vol * profile.flareMul;
    const rootOffset = ctx.fit.coverElevation !== null
      ? r * 0.056 * vol
      : r * (0.076 + (i % 2) * 0.018) * vol;
    const rootPoint = root.position.clone().addScaledVector(outward, rootOffset);
    const points = [
      rootPoint,
      rootPoint.clone().addScaledVector(outward, r * 0.095 * vol).add(new THREE.Vector3(0, -r * 0.25, -r * 0.02)),
      rootPoint.clone().add(new THREE.Vector3(flare * 0.55, -drop * 0.52, -r * 0.05 * vol)),
      rootPoint.clone().add(new THREE.Vector3(flare, -drop, r * 0.025 * vol)),
    ];
    const width =
      (r * (isCurly ? 0.25 : 0.27) * vol * profile.lockWidthMul) /
      Math.sqrt(Math.max(0.65, density)) *
      (i % 3 === 0 ? 1.14 : 0.94);

    const colors = resolveStrandColors(config.hair, {
      zone: sideZoneFromX(side, 'back'),
      sideX: side,
      layer: i % 2 === 0 ? 'outer' : 'mid',
      lockIndex: i,
      highlightWeight: i % 3 === 0 ? 0.52 : 0.18,
      depthShade: i % 2 === 0 ? 1.0 : 0.86,
      isFront: Math.abs(azimuth) < 1.15,
    });

    const phase = rng.range(0, Math.PI * 2);
    lockGeos.push(createParallelTransportHairLockGeometry({
      points,
      baseWidth: width,
      tipWidth: r * 0.02 * vol,
      thicknessRatio: isCurly ? 0.5 : 0.34,
      initialNormal: outward,
      rootTaper: 0.36,
      ...fiberOptions(ctx, phase),
      ...colors,
    }));

    // Tier 3 Hybrid 1-bit alpha hemline tip wisps: feather the silhouette softly at the bottom 45%
    if (i % 2 === 0) {
      const wStart = points[1].clone().lerp(points[2], 0.52).addScaledVector(outward, r * 0.009);
      const wMid = points[2].clone().lerp(points[3], 0.54).addScaledVector(outward, r * 0.011);
      const wTip = points[3].clone().add(new THREE.Vector3(flare * 0.06, -r * 0.1 * len * profile.lengthMul, r * 0.008));
      tipWispGeos.push(createHairCardGeometry({
        points: [wStart, wMid, wTip],
        baseWidth: width * 0.84,
        tipWidth: width * 0.54,
        initialNormal: outward,
        camber: 0.28,
        polyDensity: ctx.poly * 0.72,
        hairTexture: ctx.hTex,
        wavePhase: phase + 0.35,
        waveAmount: config.hair.waveAmount * 0.65,
        curlAmount: config.hair.curlAmount * 0.75,
        strandScale: config.hair.strandThickness,
        widthSegs: 3,
        lengthSegs: 6,
        ...colors,
      }));
    }
  }

  addMergedFibers(ctx, lockGeos, 'Long_Layered_Fibers', true);
  addMergedCards(ctx, tipWispGeos, wispMat, 'Long_Tip_Wisps', false);
}

/**
 * Sculpted short curly locks for `short_curly`, or sparse bold curl highlights
 * accenting the sculpted cohesive volume of `curly_afro`.
 */
export function addShortCurls(ctx: HairStyleContext, surfaceAccent = false): void {
  const { config, r, vol, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel') return;
  const profile = getHairTextureProfile(ctx.hTex, config.hair);
  const count = surfaceAccent
    ? Math.max(8, Math.min(18, Math.round(12 * config.hair.strandDensity)))
    : Math.max(14, Math.min(26, Math.round(18 * config.hair.strandDensity * profile.lockCountMul)));
  const geometries: THREE.BufferGeometry[] = [];

  for (let i = 0; i < count; i++) {
    const fraction = (i + 0.5) / count;
    const azimuth = fraction * Math.PI * 2 + rng.range(-0.07, 0.07);
    let start: THREE.Vector3;
    let outward: THREE.Vector3;
    let tangent: THREE.Vector3;
    let length: number;
    let sideX: number;
    let zone: HairColorZoneId;

    if (surfaceAccent) {
      const y = 0.88 - fraction * 1.05;
      const radial = Math.sqrt(Math.max(0.05, 1 - y * y));
      const theta = fraction * Math.PI * 2 * 2.39996 + rng.range(-0.05, 0.05);
      outward = new THREE.Vector3(Math.sin(theta) * radial, y, Math.cos(theta) * radial).normalize();
      if (outward.z > 0.42 && outward.y < 0.46) continue;
      if (ctx.fit.coverElevation !== null && outward.y > Math.sin(ctx.fit.coverElevation + 0.04)) continue;
      const shellRadius = r * (1.1 + vol * 0.14) * ctx.fit.afroScale;
      start = new THREE.Vector3(0, ctx.cy + r * 0.025 * ctx.fit.afroScale, -r * 0.015).addScaledVector(outward, shellRadius);
      tangent = new THREE.Vector3().crossVectors(outward, new THREE.Vector3(0, 1, 0)).normalize();
      if (tangent.lengthSq() < 0.01) tangent.set(1, 0, 0);
      length = r * (0.24 + vol * 0.07) * rng.range(0.9, 1.14);
      sideX = outward.x;
      zone = outward.y > 0.58 ? 'crown' : outward.z < -0.35 ? 'back' : sideZoneFromX(sideX, 'crown');
    } else {
      const elevation = 0.44 + Math.sin(fraction * Math.PI * 5) * 0.28 + rng.range(-0.04, 0.04);
      if (ctx.fit.coverElevation !== null && elevation > ctx.fit.coverElevation + 0.05) continue;
      const root = sampleSkull(azimuth, elevation);
      outward = root.normal.clone();
      start = root.position.clone().addScaledVector(outward, r * (0.072 + (i % 2) * 0.016) * vol);
      tangent = new THREE.Vector3(Math.sin(azimuth) * 0.16, -0.95, Math.cos(azimuth) * 0.12).normalize();
      length = r * (0.25 + vol * 0.08) * rng.range(0.86, 1.14);
      sideX = Math.sin(azimuth);
      zone = elevation > 0.68 ? 'crown' : sideZoneFromX(sideX, 'back');
    }

    const points = [
      start,
      start.clone().addScaledVector(outward, length * 0.42).addScaledVector(tangent, length * 0.38),
      start.clone().addScaledVector(outward, length * 0.48).addScaledVector(tangent, length * 0.9),
    ];

    const colors = resolveStrandColors(config.hair, {
      zone,
      sideX,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: i % 3 === 0 ? 0.46 : 0.16,
      depthShade: i % 2 === 0 ? 1.0 : 0.88,
      isFront: outward.z > 0.4,
    });

    geometries.push(createParallelTransportHairLockGeometry({
      points,
      baseWidth: (r * (surfaceAccent ? 0.2 : 0.19) * vol * profile.lockWidthMul) / Math.sqrt(Math.max(0.65, config.hair.strandDensity)),
      tipWidth: r * 0.04,
      thicknessRatio: 0.62,
      initialNormal: outward,
      rootTaper: 0.34,
      lengthSegs: surfaceAccent ? 6 : 8,
      ...fiberOptions(ctx, rng.range(0, Math.PI * 2)),
      curlAmount: Math.max(0.55, config.hair.curlAmount),
      ...colors,
    }));
  }

  addMergedFibers(
    ctx,
    geometries,
    surfaceAccent ? 'Afro_Surface_Curls' : 'Short_Helical_Fibers',
    !surfaceAccent
  );
}

/** Sparse 1-bit alpha-tested hybrid accent wisps that break the outer silhouette cleanly without noise. */
export function addFlyawayFibers(ctx: HairStyleContext): void {
  const { config, r, vol, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel' || ctx.fit.suppressTopLocks || config.hair.flyaways <= 0.15 || ctx.hs === 'bald' || ctx.hs === 'mohawk') return;
  const count = 2 + Math.round(config.hair.flyaways * 3);
  const geometries: THREE.BufferGeometry[] = [];
  const cardMat = ctx.hTex === 'curly' || ctx.hTex === 'coily' ? ctx.hairCardCurlMat : ctx.hairCardLockMat;
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const azimuth = side * rng.range(0.68, 1.52);
    const elevation = rng.range(0.64, 1.02);
    const root = sampleSkull(azimuth, elevation);
    const outward = root.normal.clone();
    const length = r * rng.range(0.2, 0.31) * (0.78 + config.hair.flyaways * 0.3);
    const start = root.position.clone().addScaledVector(outward, r * 0.062 * vol);
    const points = [
      start,
      start.clone().addScaledVector(outward, r * 0.022).add(new THREE.Vector3(side * length * 0.22, -length * 0.18, -length * 0.14)),
      start.clone().addScaledVector(outward, r * 0.014).add(new THREE.Vector3(side * length * 0.3, -length * 0.58, -length * 0.22)),
    ];
    const colors = resolveStrandColors(config.hair, {
      zone: side > 0 ? 'left_side' : 'right_side',
      sideX: side,
      layer: 'outer',
      lockIndex: i + 11,
      highlightWeight: 0.48,
    });
    geometries.push(createHairCardGeometry({
      points,
      baseWidth: r * 0.092 * vol,
      tipWidth: r * 0.052 * vol,
      initialNormal: outward,
      camber: 0.28,
      polyDensity: ctx.poly * 0.72,
      hairTexture: ctx.hTex,
      wavePhase: rng.range(0, Math.PI * 2),
      waveAmount: config.hair.waveAmount * 0.38,
      curlAmount: config.hair.curlAmount * 0.28,
      strandScale: config.hair.strandThickness,
      widthSegs: 3,
      lengthSegs: 5,
      ...colors,
    }));
  }
  addMergedCards(ctx, geometries, cardMat, 'Flyaway_Fibers', false);
}

/**
 * Profile-driven 1-bit alpha-tested baby hairs / loose edges for protective styles
 * (locs, cornrows, braids, twists, single_braid). Placed at temples/sides/nape so
 * the front eye window stays clear.
 */
export function addProtectiveBabyHairs(ctx: HairStyleContext): void {
  if (ctx.style === 'voxel') return;
  const { config, r, vol, sampleSkull, rng } = ctx;
  const profile = getHairTextureProfile(ctx.hTex, config.hair);
  const count = Math.max(6, Math.min(12, Math.round(8 * config.hair.strandDensity)));
  const geos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const back = i % 3 === 2;
    const az = back ? Math.PI + side * rng.range(0.2, 0.8) : side * rng.range(0.95, 1.6);
    const el = rng.range(0.32, 0.5);
    const root = sampleSkull(az, el);
    const outward = root.normal.clone();
    const length = r * rng.range(0.095, 0.16) * profile.lengthMul;
    const start = root.position.clone().addScaledVector(outward, r * 0.054 * vol);
    const points = [
      start,
      start.clone().addScaledVector(outward, r * 0.022).add(new THREE.Vector3(side * length * 0.3, -length * 0.4, 0)),
      start.clone().add(new THREE.Vector3(side * length * 0.48, -length, -length * 0.2)),
    ];
    const colors = resolveStrandColors(config.hair, {
      zone: back ? 'back' : side > 0 ? 'front_left' : 'front_right',
      sideX: Math.sin(az),
      layer: 'outer',
      lockIndex: i,
      highlightWeight: 0.28,
      isFront: !back,
    });
    geos.push(createHairCardGeometry({
      points,
      baseWidth: r * 0.068 * profile.lockWidthMul,
      tipWidth: r * 0.036,
      initialNormal: outward,
      camber: 0.24,
      polyDensity: ctx.poly * 0.72,
      hairTexture: ctx.hTex,
      wavePhase: rng.range(0, Math.PI * 2),
      waveAmount: profile.wave * 0.45,
      curlAmount: profile.curl * 0.55,
      strandScale: config.hair.strandThickness,
      widthSegs: 3,
      lengthSegs: 4,
      ...colors,
    }));
  }
  addMergedCards(ctx, geos, ctx.hairCardCurlMat, 'Baby_Hairs', false);
}

/** Swept, layered sculpted pixie locks with feathered crown and sharp tapered tips. */
export function addPixieLocks(ctx: HairStyleContext): void {
  const { config, r, vol, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel') return;
  const count = Math.max(8, Math.min(13, Math.round(10 * config.hair.strandDensity)));
  const geometries: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const fraction = i / (count - 1);
    const azimuth = -1.35 + fraction * 2.7;
    const elevation = 0.72 + Math.sin(fraction * Math.PI) * 0.32;
    const root = sampleSkull(azimuth, elevation);
    const outward = root.normal.clone();
    const sweep = config.hair.bangsSweep * r * 0.22;
    const length = r * (0.36 + (1 - Math.abs(fraction - 0.5) * 1.6) * 0.28) * vol;
    const start = root.position.clone().addScaledVector(outward, r * (0.076 + (i % 2) * 0.015) * vol);
    const points = [
      start,
      start.clone().addScaledVector(outward, r * 0.042).add(new THREE.Vector3(sweep * 0.35, r * 0.075, r * 0.04)),
      start.clone().add(new THREE.Vector3(sweep, -length, r * 0.085)),
    ];
    const side = Math.sin(azimuth);
    const colors = resolveStrandColors(config.hair, {
      zone: Math.abs(azimuth) < 0.62 ? 'bangs' : side >= 0 ? 'left_side' : 'right_side',
      sideX: side,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: i % 3 === 0 ? 0.48 : 0.16,
      depthShade: i % 2 === 0 ? 1.0 : 0.88,
      isFront: Math.abs(azimuth) < 0.9,
    });
    geometries.push(createParallelTransportHairLockGeometry({
      points,
      baseWidth: r * 0.21 * vol,
      tipWidth: r * 0.022,
      thicknessRatio: 0.36,
      initialNormal: outward,
      rootTaper: 0.35,
      lengthSegs: 6,
      ...fiberOptions(ctx, rng.range(0, Math.PI * 2)),
      ...colors,
    }));
  }
  addMergedFibers(ctx, geometries, 'Pixie_Layered_Locks', true);
}

/** Short cropped sculpted stubble tiles for buzz cuts so the crown has tactile low-poly grain. */
export function addBuzzStubble(ctx: HairStyleContext): void {
  const { config, r, vol, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel') return;
  const count = Math.max(20, Math.min(34, Math.round(26 * config.hair.strandDensity)));
  const geometries: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const fraction = (i + 0.5) / count;
    const azimuth = -Math.PI + fraction * Math.PI * 2;
    const row = i % 3;
    const elevation = row === 0 ? 0.38 : row === 1 ? 0.8 : 1.2;
    if (ctx.fit.coverElevation !== null && elevation > ctx.fit.coverElevation + 0.04) continue;
    const root = sampleSkull(azimuth, elevation + rng.range(-0.04, 0.04));
    const end = sampleSkull(azimuth + 0.08, Math.max(0.12, elevation - 0.22));
    const outward = root.normal.clone();
    const pad = r * 0.06 * vol;
    const start = root.position.clone().addScaledVector(outward, pad);
    const mid = start.clone().lerp(end.position.clone().addScaledVector(end.normal, pad), 0.5)
      .addScaledVector(outward, r * 0.012);
    const tip = end.position.clone().addScaledVector(end.normal, pad * 0.92);
    const side = Math.sin(azimuth);
    const zone: HairColorZoneId =
      row === 2 ? 'crown' : Math.abs(azimuth) < 0.7 ? 'bangs' : sideZoneFromX(side, 'back');
    const colors = resolveStrandColors(config.hair, {
      zone,
      sideX: side,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: 0.12,
      depthShade: row === 2 ? 0.98 : 0.86,
      isFront: Math.abs(azimuth) < 0.8,
    });
    geometries.push(createParallelTransportHairLockGeometry({
      points: [start, mid, tip],
      baseWidth: r * 0.22 * vol,
      tipWidth: r * 0.1 * vol,
      thicknessRatio: 0.22,
      initialNormal: outward,
      rootTaper: 0.2,
      style: ctx.style,
      polyDensity: ctx.poly * 0.65,
      hairTexture: ctx.hTex,
      waveAmount: config.hair.waveAmount * 0.2,
      curlAmount: config.hair.curlAmount * 0.2,
      strandScale: config.hair.strandThickness,
      lengthSegs: 3,
      ...colors,
    }));
  }
  addMergedFibers(ctx, geometries, 'Buzz_Stubble', false);
}

/** High swept sculpted front volume with bold beveled quiff locks. */
export function addQuiffClumps(ctx: HairStyleContext): void {
  const { config, r, vol, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel') return;
  const count = Math.max(7, Math.min(12, Math.round(9 * config.hair.strandDensity)));
  const geometries: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const fraction = i / (count - 1);
    const azimuth = -0.82 + fraction * 1.64;
    const root = sampleSkull(azimuth, 0.78 + Math.sin(fraction * Math.PI) * 0.18);
    const outward = root.normal.clone();
    const start = root.position.clone().addScaledVector(outward, r * (0.076 + (i % 2) * 0.016) * vol);
    const sweep = config.hair.bangsSweep * r * 0.24;
    const height = r * (0.46 + Math.sin(fraction * Math.PI) * 0.24) * vol;
    const side = Math.sin(azimuth);
    const colors = resolveStrandColors(config.hair, {
      zone: Math.abs(azimuth) < 0.55 ? 'bangs' : 'crown',
      sideX: side,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: i % 3 === 0 ? 0.5 : 0.18,
      depthShade: i % 2 === 0 ? 1.02 : 0.88,
      isFront: true,
    });
    geometries.push(createParallelTransportHairLockGeometry({
      points: [
        start,
        start.clone().add(new THREE.Vector3(sweep * 0.25, height * 0.56, r * 0.16)),
        start.clone().add(new THREE.Vector3(sweep, height, -r * 0.04)),
      ],
      baseWidth: r * 0.24 * vol,
      tipWidth: r * 0.028,
      thicknessRatio: 0.44,
      initialNormal: outward,
      rootTaper: 0.34,
      lengthSegs: 6,
      ...fiberOptions(ctx, rng.range(0, Math.PI * 2)),
      waveAmount: config.hair.waveAmount * 0.28,
      curlAmount: config.hair.curlAmount * 0.28,
      ...colors,
    }));
  }
  addMergedFibers(ctx, geometries, 'Quiff_Clumps', true);
  addPartLine(ctx);
}

/** Tall central sculpted fauxhawk crest made from overlapping beveled locks. */
export function addFauxhawk(ctx: HairStyleContext): void {
  const { config, r, vol, skullPt } = ctx;
  if (ctx.style === 'voxel') return;
  const count = Math.max(7, Math.min(11, Math.round(8 * config.hair.strandDensity)));
  const geometries: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const sideJitter = (i % 2 === 0 ? -1 : 1) * 0.06;
    const root = skullPt(sideJitter, 0.96 - t * 0.28, 0.62 - t * 1.18, r * 0.072 * vol);
    const height = r * (0.8 + Math.sin(t * Math.PI) * 0.28) * vol;
    const colors = resolveStrandColors(config.hair, {
      zone: t < 0.28 ? 'bangs' : 'crown',
      sideX: sideJitter * 3,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: i % 2 === 0 ? 0.44 : 0.16,
      depthShade: i % 2 === 0 ? 1.0 : 0.88,
      isFront: t < 0.35,
    });
    geometries.push(createParallelTransportHairLockGeometry({
      points: [
        root,
        root.clone().add(new THREE.Vector3(sideJitter * r * 0.2, height * 0.54, -r * 0.04)),
        root.clone().add(new THREE.Vector3(sideJitter * r * 0.1, height, -r * 0.16)),
      ],
      baseWidth: r * 0.22 * vol,
      tipWidth: r * 0.025,
      thicknessRatio: 0.48,
      initialNormal: new THREE.Vector3(1, 0, 0),
      rootTaper: 0.32,
      lengthSegs: 6,
      ...fiberOptions(ctx, 0),
      waveAmount: config.hair.waveAmount * 0.18,
      curlAmount: config.hair.curlAmount * 0.22,
      ...colors,
    }));
  }
  addMergedFibers(ctx, geometries, 'Fauxhawk_Crest', true);
}

/** Radial cornrows made from paired low-poly braided fibers plus part line. */
export function addCornrows(ctx: HairStyleContext): void {
  const { config, r, vol, sampleSkull } = ctx;
  if (ctx.style === 'voxel') return;
  const rowCount = Math.max(5, Math.min(8, Math.round(6 * config.hair.strandDensity)));
  const geometries: THREE.BufferGeometry[] = [];
  for (let row = 0; row < rowCount; row++) {
    const fraction = (row + 0.5) / rowCount;
    for (const side of [-1, 1] as const) {
      const rootAz = config.hair.sidePart * 0.25;
      const endAz = rootAz + side * (0.35 + fraction * 1.45);
      const points: THREE.Vector3[] = [];
      for (let i = 0; i <= 7; i++) {
        const t = i / 7;
        const az = THREE.MathUtils.lerp(rootAz, endAz, t);
        const el = THREE.MathUtils.lerp(0.96, 0.34 + fraction * 0.18, t);
        const anchor = sampleSkull(az, el);
        const braid = Math.sin(t * Math.PI * 7) * r * 0.012 * vol;
        points.push(anchor.position.clone().addScaledVector(anchor.normal, r * 0.058 + braid));
      }
      for (const strand of [-1, 1] as const) {
        const twisted = points.map((point, index) => {
          const t = index / (points.length - 1);
          return point.clone().add(new THREE.Vector3(
            Math.cos(t * Math.PI * 7 + strand * Math.PI) * r * 0.01,
            0,
            Math.sin(t * Math.PI * 7 + strand * Math.PI) * r * 0.01
          ));
        });
        const colors = resolveStrandColors(config.hair, {
          zone: side > 0 ? 'left_side' : 'right_side',
          sideX: side * 0.65,
          layer: 'outer',
          lockIndex: row * 2 + (strand > 0 ? 1 : 0),
          highlightWeight: strand > 0 ? 0.34 : 0.1,
        });
        geometries.push(createParallelTransportHairLockGeometry({
          points: twisted,
          baseWidth: r * 0.042 * vol * config.hair.strandThickness,
          tipWidth: r * 0.016,
          style: ctx.style,
          polyDensity: ctx.poly,
          thicknessRatio: 0.72,
          rootTaper: 0.25,
          lengthSegs: 9,
          hairTexture: 'straight',
          waveAmount: 0,
          curlAmount: 0,
          ...colors,
        }));
      }
    }
  }
  addMergedFibers(ctx, geometries, 'Cornrow_Braids', true);
  addPartLine(ctx);
}

/** Thick segmented low-poly locs with irregular bends and tapered ends. */
export function addLocs(ctx: HairStyleContext): void {
  const { config, r, vol, len, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel') return;
  const count = Math.max(10, Math.min(16, Math.round(12 * config.hair.strandDensity)));
  const geometries: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const fraction = i / (count - 1);
    const azimuth = 0.5 + fraction * (Math.PI * 2 - 1.0);
    const root = sampleSkull(azimuth, 0.5 + Math.sin(fraction * Math.PI) * 0.18);
    const outward = root.normal.clone();
    const start = root.position.clone().addScaledVector(outward, r * 0.075 * vol);
    const drop = r * (2.0 + rng.range(-0.2, 0.25)) * len * vol;
    const sway = rng.range(-0.12, 0.12) * r;
    const points = [
      start,
      start.clone().add(new THREE.Vector3(sway * 0.2, -drop * 0.32, -r * 0.05)),
      start.clone().add(new THREE.Vector3(sway * 0.7, -drop * 0.68, -r * 0.02)),
      start.clone().add(new THREE.Vector3(sway, -drop, r * 0.05)),
    ];
    const side = Math.sin(azimuth);
    const colors = resolveStrandColors(config.hair, {
      zone: sideZoneFromX(side, 'back'),
      sideX: side,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: i % 4 === 0 ? 0.44 : 0.14,
      isFront: Math.abs(azimuth) < 1.1,
    });
    geometries.push(createParallelTransportHairLockGeometry({
      points,
      baseWidth: r * 0.112 * vol * config.hair.strandThickness,
      tipWidth: r * 0.05,
      thicknessRatio: 0.84,
      initialNormal: outward,
      rootTaper: 0.3,
      lengthSegs: 10,
      ...fiberOptions(ctx, rng.range(0, Math.PI * 2)),
      hairTexture: 'straight',
      waveAmount: 0.03,
      curlAmount: 0.08,
      wavePhase: rng.range(0, Math.PI * 2),
      ...colors,
    }));
  }
  addMergedFibers(ctx, geometries, 'LowPoly_Locs', true);
}

/** Mullet: short sculpted crown (from scalp mass) + a long sculpted layered back curtain. */
export function addMulletBack(ctx: HairStyleContext): void {
  const { config, r, vol, len, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel') return;
  const density = THREE.MathUtils.clamp(config.hair.strandDensity, 0.7, 1.4);
  const count = Math.max(7, Math.min(12, Math.round(9 * density)));
  const geos: THREE.BufferGeometry[] = [];
  const isCurly = ctx.hTex === 'curly' || ctx.hTex === 'coily';
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0.5 : i / (count - 1);
    const az = 2.1 + frac * (Math.PI * 2 - 4.2) + rng.range(-0.04, 0.04);
    const root = sampleSkull(az, 0.5 + Math.sin(frac * Math.PI) * 0.16);
    const outward = root.normal.clone();
    const drop = r * (1.48 + Math.sin(frac * Math.PI) * 0.28) * len * rng.range(0.9, 1.08);
    const side = Math.sin(az);
    const p0 = root.position.clone().addScaledVector(outward, r * 0.072 * vol);
    const points = [
      p0,
      p0.clone().addScaledVector(outward, r * 0.08).add(new THREE.Vector3(0, -drop * 0.34, -r * 0.04)),
      p0.clone().add(new THREE.Vector3(side * r * 0.08, -drop * 0.7, -r * 0.05)),
      p0.clone().add(new THREE.Vector3(side * r * 0.12, -drop, r * 0.03)),
    ];
    const colors = resolveStrandColors(config.hair, {
      zone: 'back',
      sideX: side,
      layer: 'outer',
      lockIndex: i,
      highlightWeight: i % 3 === 0 ? 0.44 : 0.14,
      depthShade: i % 2 === 0 ? 1.0 : 0.88,
    });
    geos.push(createParallelTransportHairLockGeometry({
      points,
      baseWidth: (r * 0.27 * vol) / Math.sqrt(Math.max(0.7, density)),
      tipWidth: r * 0.028,
      thicknessRatio: isCurly ? 0.5 : 0.35,
      initialNormal: outward,
      rootTaper: 0.34,
      ...fiberOptions(ctx, rng.range(0, Math.PI * 2)),
      ...colors,
    }));
  }
  addMergedFibers(ctx, geos, 'Mullet_Back_Cards', true);
}

/** Two-strand rope twists hanging from the sides/back (distinct from locs & braids). */
export function addTwists(ctx: HairStyleContext): void {
  const { config, r, vol, len, sampleSkull, rng } = ctx;
  if (ctx.style === 'voxel') return;
  const count = Math.max(8, Math.min(12, Math.round(9 * config.hair.strandDensity)));
  const geos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const frac = i / (count - 1);
    const az = 0.7 + frac * (Math.PI * 2 - 1.4);
    const root = sampleSkull(az, 0.5 + Math.sin(frac * Math.PI) * 0.16);
    const outward = root.normal.clone();
    const start = root.position.clone().addScaledVector(outward, r * 0.072 * vol);
    const drop = r * (1.6 + rng.range(-0.15, 0.2)) * len;
    const sway = rng.range(-0.1, 0.1) * r;
    const side = Math.sin(az);
    for (const strand of [-1, 1] as const) {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 9; s++) {
        const t = s / 9;
        const angle = t * Math.PI * 5 + (strand > 0 ? Math.PI : 0);
        const rad = r * (0.048 - t * 0.015) * vol;
        pts.push(new THREE.Vector3(
          start.x + Math.cos(angle) * rad + sway * t,
          start.y - t * drop,
          start.z + Math.sin(angle) * rad * 0.8 - t * r * 0.06
        ));
      }
      const colors = resolveStrandColors(config.hair, {
        zone: sideZoneFromX(side, 'back'),
        sideX: side,
        layer: 'outer',
        lockIndex: i * 2 + (strand > 0 ? 1 : 0),
        highlightWeight: strand > 0 ? 0.38 : 0.12,
      });
      geos.push(createParallelTransportHairLockGeometry({
        points: pts,
        baseWidth: r * 0.072 * vol * config.hair.strandThickness,
        tipWidth: r * 0.028,
        thicknessRatio: 0.78,
        initialNormal: outward,
        rootTaper: 0.3,
        lengthSegs: 10,
        ...fiberOptions(ctx, rng.range(0, Math.PI * 2)),
        hairTexture: 'coily',
        waveAmount: 0.04,
        curlAmount: 0.12,
        ...colors,
      }));
    }
  }
  addMergedFibers(ctx, geos, 'Rope_Twists', true);
}

/** A subtle dark part seated above the root liner. */
export function addPartLine(ctx: HairStyleContext): void {
  const { config, r, vol, skullPt, primary } = ctx;
  if (ctx.style === 'voxel') return;
  const x = config.hair.sidePart * 0.28;
  const points = [
    skullPt(x, 0.96, 0.56, r * 0.068),
    skullPt(x * 0.92, 0.99, 0.05, r * 0.072),
    skullPt(x * 0.8, 0.9, -0.62, r * 0.068),
  ];
  const dark = shadeHex(config.hair.rootColor || primary, 0.52);
  const geometry = createParallelTransportHairLockGeometry({
    points,
    baseWidth: r * 0.014 * vol,
    tipWidth: r * 0.004,
    style: ctx.style,
    polyDensity: ctx.poly,
    thicknessRatio: 0.28,
    rootTaper: 0.2,
    lengthSegs: 5,
    hairTexture: 'straight',
    waveAmount: 0,
    curlAmount: 0,
    rootColor: dark,
    midColor: dark,
    tipColor: dark,
  });
  addMergedFibers(ctx, [geometry], 'Scalp_Part_Line', false);
}

/** One substantial three-strand sculpted braid down the back. */
export function addSingleBraid(ctx: HairStyleContext): void {
  const { config, style, poly, r, vol, len, landmarks, hairGroup, tieMat } = ctx;
  if (style === 'voxel') return;
  const start = landmarks.napeCenter.position.clone().add(new THREE.Vector3(0, -r * 0.04, -r * 0.14));
  const drop = r * 1.95 * len;
  const geos: THREE.BufferGeometry[] = [];
  for (let strand = -1; strand <= 1; strand++) {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const angle = t * Math.PI * 6 + strand * (Math.PI * 2 / 3);
      const radius = r * (0.08 - t * 0.024) * vol;
      points.push(new THREE.Vector3(
        start.x + Math.cos(angle) * radius,
        start.y - t * drop,
        start.z - r * 0.08 - t * r * 0.12 + Math.sin(angle) * radius * 0.75
      ));
    }
    const colors = resolveStrandColors(config.hair, {
      zone: 'accents',
      sideX: strand * 0.2,
      layer: 'outer',
      lockIndex: strand + 1,
      highlightWeight: strand === 0 ? 0.45 : 0.16,
    });
    geos.push(createParallelTransportHairLockGeometry({
      points,
      baseWidth: r * 0.105 * vol,
      tipWidth: r * 0.036,
      style,
      polyDensity: poly,
      thicknessRatio: 0.76,
      initialNormal: new THREE.Vector3(0, 0, -1),
      rootTaper: 0.32,
      lengthSegs: 12,
      hairTexture: 'straight',
      waveAmount: 0,
      curlAmount: 0,
      ...colors,
    }));
  }
  addMergedFibers(ctx, geos, 'Single_Braid', true);

  const tie = new THREE.Mesh(new THREE.TorusGeometry(r * 0.1, r * 0.028, 6, 12), tieMat);
  tie.position.set(start.x, start.y - drop * 0.92, start.z - r * 0.18);
  tie.rotation.x = Math.PI / 2;
  tie.userData.skipNormalTransfer = true;
  hairGroup.add(tie);
}
