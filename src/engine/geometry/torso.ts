import * as THREE from 'three';
import { AgeGroup, ArtStyleId, GenderPresentation, TorsoShape } from '../../types/character';
import { LoftRing, createLoftGeometry } from './loft';
import { getRadialSegments } from './primitives';

/**
 * Builds a seamless sculpted anatomical torso flowing from pelvis saddle -> hips ->
 * tapered waist -> ribcage -> age- & gender-aware chest/bust -> sloping trapezius -> neck base collar.
 */
export function createTorsoGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  height: number;
  chestW: number;
  waistW: number;
  hipW: number;
  depth: number;
  neckRadius: number;
  musculature: number;
  bodyFat?: number;
  torsoShape: TorsoShape;
  gender: GenderPresentation;
  age?: AgeGroup;
  isClothing?: boolean;
  sleeveless?: boolean;
  hemFlare?: number;
  bottomExtend?: number;
  bodyNeckHeight?: number;
  bodyNeckDetail?: number;
  radialSegments?: number;
}): THREE.BufferGeometry {
  const {
    style,
    polyDensity,
    height,
    chestW,
    waistW,
    hipW,
    depth,
    neckRadius,
    musculature,
    bodyFat = 0.25,
    torsoShape,
    gender,
    age = 'adult',
    isClothing = false,
    sleeveless = false,
    hemFlare = 0,
    bottomExtend = 0,
    bodyNeckHeight,
    bodyNeckDetail = 0.5,
    radialSegments,
  } = params;

  if (style === 'voxel') {
    const h = height + bottomExtend;
    const geo = new THREE.BoxGeometry(chestW * 1.94, h, depth * 1.9);
    geo.translate(0, height * 0.5 - bottomExtend * 0.5, 0);
    return geo;
  }

  const shapeMul =
    torsoShape === 'athletic'
      ? { chest: 1.03, waist: 0.94, hip: 0.98 }
      : torsoShape === 'broad'
      ? { chest: 1.04, waist: 1.02, hip: 1.01 }
      : torsoShape === 'pear'
      ? { chest: 0.97, waist: 0.95, hip: 1.03 }
      : torsoShape === 'compact'
      ? { chest: 1.01, waist: 1.02, hip: 1.02 }
      : { chest: 1.0, waist: 0.98, hip: 1.0 };

  const isFem = gender === 'feminine';
  const isMasc = gender === 'masculine';
  const isChild = age === 'child';
  const isTeen = age === 'teen';
  const isElder = age === 'elder';

  // Age-modulated dimorphism & muscle crispness (ZERO adult bust on children; softer elder relief)
  const dimorphism = isChild ? 0.0 : isTeen ? 0.58 : isElder ? 0.78 : 1.0;
  const ageMuscFactor = isChild ? 0.2 : isTeen ? 0.72 : isElder ? 0.52 : 1.0;
  const fat = THREE.MathUtils.clamp(bodyFat, 0, 1);
  const effMusc = THREE.MathUtils.clamp(musculature, 0, 1) * ageMuscFactor;
  const definedMusc = effMusc * (1 - fat * 0.65);

  const sq = isChild
    ? 0.07
    : isMasc
    ? THREE.MathUtils.lerp(0.11, 0.20, dimorphism)
    : isFem
    ? 0.09
    : 0.13;

  // Pectoral & bust relief scaled strictly proportional to depth (never absolute cm that explodes on small bodies!)
  const pecBump = (isMasc ? definedMusc * 0.18 : definedMusc * 0.07) * depth;
  const bustScale = isFem ? dimorphism * (isElder ? 0.85 : 1.0) : 0;
  const bustAmt = bustScale * (isClothing ? depth * 0.17 : depth * 0.21);
  // Subtle lower bust drop on elder feminine torso
  const bustApexT = isElder && isFem ? 0.68 : 0.72;
  const waistTaper = isFem ? THREE.MathUtils.lerp(1.0, 0.94, dimorphism) : isMasc ? 1.0 : 0.97;

  // Soft lower-belly adipose contour (plus-size) + slight elder midsection softness
  // Aligned closely between bare body and clothing so belts & waist layers conform uniformly.
  const elderBelly = isElder ? depth * 0.06 : 0;
  const bellyBulge = fat * depth * 0.28 + elderBelly;
  const abWall = isClothing ? 0 : definedMusc * depth * 0.10;
  const latSpread = 1 + definedMusc * 0.07;

  const neckCollarRx = Math.max(neckRadius * (isClothing ? 1.28 : 1.12), chestW * 0.31);
  const neckCollarRz = Math.max(neckRadius * (isClothing ? 1.2 : 1.08), depth * 0.48);

  const baseHipRx = hipW * shapeMul.hip;
  const baseHipRz = depth * (isFem ? 1.0 : 0.95);
  const segs = radialSegments ?? getRadialSegments(style, polyDensity, 20);
  const loftOptions = { axialSubdivisions: 2, smoothProfile: true, smoothUvSeam: true };

  if (bodyNeckHeight !== undefined) {
    const trap = (0.48 + 0.52 * bodyNeckDetail) * (isChild ? 0.65 : isElder ? 0.72 : 1.0);
    const hip = baseHipRx;
    const waist = waistW * (1.01 - (1 - fat) * 0.03);
    const belly = depth * (fat * 0.28 + (isElder ? 0.06 : 0));
    const chest = chestW * (1.005 + definedMusc * 0.03);
    const gluteBack = isChild ? -depth * 0.04 : isFem ? -depth * 0.075 : -depth * 0.055;
    const skinRings: LoftRing[] = [
      // Pelvis saddle & distinct gluteal fold separation
      { y: -height * 0.068, rx: hip * 0.95, rz: depth * 0.80, zOffset: gluteBack * 1.1, squareness: sq * 0.70 },
      { y: height * 0.135, rx: hip, rz: depth * 0.92, zOffset: gluteBack, squareness: sq * 0.64, backIndent: isChild ? 0.002 : 0.006 * (1 - fat * 0.5) },
      // Iliac crest / lower belly
      { y: height * 0.278, rx: THREE.MathUtils.lerp(hip, waist, 0.44) * (1 + fat * 0.03), rz: depth * (0.91 + fat * 0.07), zOffset: belly * 0.14, frontBulge: belly * 0.92 },
      // Natural waist hollow
      { y: height * 0.407, rx: waist, rz: depth * (0.86 + fat * 0.07), zOffset: belly * 0.12, frontBulge: belly * 0.68 + abWall * 0.75, backIndent: 0.006 * (1 - fat * 0.6) },
      // Lower ribcage / oblique transition
      { y: height * 0.555, rx: THREE.MathUtils.lerp(waist, chest, 0.48) * latSpread, rz: depth * 0.95, frontBulge: belly * 0.22 + bustAmt * 0.28, backIndent: 0.005 },
      // Chest / Bust / Pectorals
      { y: height * bustApexT, rx: chest, rz: depth * 0.99 + pecBump * 0.75, zOffset: depth * 0.025, frontBulge: bustAmt * 0.60 + pecBump * 0.35, bustSplit: bustAmt * 0.50 + pecBump * 0.45, backIndent: 0.005, squareness: sq * 0.74 },
      // Clavicle & acromion shelf (crisp upper chest separation)
      { y: height * 0.848, rx: chest * 0.91, rz: depth * 0.83, zOffset: -depth * 0.015, squareness: sq * 0.52 },
      // Sloping trapezius
      { y: height * 0.926, rx: chest * (0.63 + 0.07 * trap), rz: depth * 0.65, zOffset: -depth * 0.042, squareness: 0.06 },
      // Neck root collar
      { y: height * 0.984, rx: Math.max(neckRadius * (1.15 + 0.14 * trap), chestW * 0.34), rz: neckRadius * 1.15, zOffset: -neckRadius * 0.12 },
      { y: height + bodyNeckHeight * 0.3, rx: neckRadius * 0.97, rz: neckRadius * 0.97, zOffset: -neckRadius * 0.10, frontBulge: neckRadius * 0.06 * trap },
      { y: height + bodyNeckHeight * 0.82, rx: neckRadius * 0.89, rz: neckRadius * 0.94, zOffset: -neckRadius * 0.08, frontBulge: neckRadius * 0.075 * trap },
      { y: height + bodyNeckHeight + neckRadius * 0.37, rx: neckRadius, rz: neckRadius * 0.98, zOffset: -neckRadius * 0.09 },
      { y: height + bodyNeckHeight + neckRadius * 0.92, rx: neckRadius * 0.92, rz: neckRadius * 0.90, zOffset: -neckRadius * 0.06 },
      { y: height + bodyNeckHeight + neckRadius * 1.45, rx: neckRadius * 1.12, rz: neckRadius * 1.0, zOffset: -neckRadius * 0.05 },
    ];
    return createLoftGeometry(skinRings, segs, false, false, loftOptions);
  }

  const rings: LoftRing[] = [];
  if (isClothing) {
    const clampedFlare = Math.min(0.1, hemFlare);
    const hemRx = baseHipRx * (1.0 + clampedFlare);
    const hemRz = baseHipRz * (1.0 + clampedFlare * 0.9);
    if (bottomExtend > 0.01) {
      rings.push(
        { y: -bottomExtend, rx: hemRx * 1.05, rz: hemRz * 1.04, zOffset: -0.002, squareness: sq * 0.55 },
        { y: -bottomExtend * 0.45, rx: hemRx * 1.02, rz: hemRz * 1.01, zOffset: -0.002, squareness: sq * 0.6 }
      );
    }
    rings.push({ y: 0.0, rx: baseHipRx * 1.01, rz: baseHipRz * 0.99, zOffset: -0.002, squareness: sq * 0.68 });
  } else {
    rings.push({
      y: -0.082 * (height / 0.575),
      rx: baseHipRx * 0.44,
      rz: depth * 0.44,
      zOffset: -0.002,
      squareness: 0.04,
    });
    rings.push({
      y: -0.018 * (height / 0.575),
      rx: baseHipRx * 0.88,
      rz: depth * 0.84,
      zOffset: -0.004,
      squareness: sq * 0.55,
    });
  }

  rings.push(
    {
      y: height * 0.16,
      rx: baseHipRx * 1.0,
      rz: baseHipRz * 0.98,
      zOffset: isFem ? -0.005 : -0.002,
      squareness: sq * 0.68,
      backIndent: isClothing ? 0 : 0.006,
    },
    {
      y: height * 0.3,
      rx: THREE.MathUtils.lerp(baseHipRx, waistW, 0.48) * (1 + fat * 0.04),
      rz: depth * (0.91 + fat * 0.08),
      zOffset: bellyBulge * 0.15,
      squareness: sq * 0.6,
      frontBulge: bellyBulge * 0.92,
      backIndent: isClothing ? 0.002 : 0.006 * (1 - fat * 0.6),
    },
    {
      y: height * 0.4,
      rx: waistW * shapeMul.waist * waistTaper,
      rz: depth * (isFem ? 0.85 : 0.87) * (1 + fat * 0.08),
      zOffset: bellyBulge * 0.12,
      squareness: sq * 0.65,
      frontBulge: bellyBulge * 0.66 + abWall,
      backIndent: isClothing ? 0.003 : 0.009 * (1 - fat * 0.7),
    },
    {
      y: height * 0.57,
      rx: THREE.MathUtils.lerp(waistW * waistTaper, chestW, 0.64) * shapeMul.chest * latSpread,
      rz: depth * 0.95 + pecBump * 0.3,
      zOffset: 0.005,
      squareness: sq * 0.78,
      frontBulge: bellyBulge * 0.22 + bustAmt * 0.28 + abWall * 0.6,
      backIndent: isClothing ? 0.002 : 0.007,
    },
    {
      y: height * bustApexT,
      rx: chestW * (isClothing && sleeveless ? 0.89 : 1.01) * shapeMul.chest,
      rz: depth * (isFem ? 0.98 : 1.01) + pecBump,
      zOffset: depth * 0.025 + pecBump * 0.25,
      squareness: sq + (isMasc ? 0.05 : 0.01),
      frontBulge: isFem ? bustAmt * 0.56 : pecBump * 0.42,
      bustSplit: isFem ? bustAmt * 0.52 : 0,
      backIndent: isClothing ? 0.002 : 0.005,
    },
    {
      y: height * 0.85,
      rx: chestW * (isClothing && sleeveless ? 0.74 : isMasc ? 0.93 : 0.89) * shapeMul.chest,
      rz: depth * (isClothing && sleeveless ? 0.81 : 0.84),
      zOffset: -depth * 0.012,
      squareness: sq * 0.42,
    },
    {
      y: height * 0.93,
      rx: THREE.MathUtils.lerp(chestW * (isClothing && sleeveless ? 0.58 : 0.72), neckCollarRx, 0.38),
      rz: THREE.MathUtils.lerp(depth * 0.68, neckCollarRz, 0.38),
      zOffset: -depth * 0.032,
      squareness: 0.12,
    },
    {
      y: height * (isClothing ? 1.005 : 1.045),
      rx: neckCollarRx,
      rz: neckCollarRz,
      zOffset: -neckRadius * 0.10,
      squareness: 0.05,
    }
  );

  return createLoftGeometry(rings, segs, true, !isClothing, loftOptions);
}

/**
 * Seamless anatomically tapered neck loft that embeds deep into the trapezius
 * at the base and into the skull base at the top — zero step or air gap at any head rotation!
 */
export function createSculptedNeckGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  neckRadius: number;
  neckHeight: number;
}): THREE.BufferGeometry {
  const { style, polyDensity, neckRadius, neckHeight } = params;

  if (style === 'voxel') {
    const geo = new THREE.BoxGeometry(neckRadius * 1.95, neckHeight + 0.05, neckRadius * 1.95);
    geo.translate(0, neckHeight * 0.45, 0);
    return geo;
  }

  const rings: LoftRing[] = [
    { y: -0.085, rx: neckRadius * 1.62, rz: neckRadius * 1.44, zOffset: -0.005, squareness: 0.07 },
    { y: -0.012, rx: neckRadius * 1.18, rz: neckRadius * 1.1, zOffset: -0.002, squareness: 0.04 },
    { y: neckHeight * 0.5, rx: neckRadius * 0.92, rz: neckRadius * 0.95, zOffset: 0.002, squareness: 0.03 },
    { y: neckHeight + 0.095, rx: neckRadius * 1.1, rz: neckRadius * 1.12, zOffset: 0.005, squareness: 0.03 },
  ];

  return createLoftGeometry(rings, getRadialSegments(style, polyDensity, 12), true, true, {
    axialSubdivisions: 1,
    smoothProfile: true,
    smoothUvSeam: true,
  });
}
