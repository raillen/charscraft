import * as THREE from 'three';
import { ArtStyleId, GenderPresentation, TorsoShape } from '../../types/character';
import { LoftRing, createLoftGeometry } from './loft';
import { getRadialSegments } from './primitives';


/**
 * Builds a seamless sculpted anatomical torso flowing from pelvis saddle -> hips ->
 * tapered waist -> ribcage -> gender-aware chest/bust -> sloping trapezius -> neck base collar.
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
  isClothing?: boolean;
  sleeveless?: boolean;
  hemFlare?: number;
  bottomExtend?: number;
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
    isClothing = false,
    sleeveless = false,
    hemFlare = 0,
    bottomExtend = 0,
  } = params;

  if (style === 'voxel') {
    const h = height + bottomExtend;
    const geo = new THREE.BoxGeometry(chestW * 1.94, h, depth * 1.9);
    geo.translate(0, height * 0.5 - bottomExtend * 0.5, 0);
    return geo;
  }

  // Subtle residual refinement on top of computeBodyMetrics (which already reflects torsoShape & gender)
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

  const sq = isMasc ? 0.18 : isFem ? 0.09 : 0.14;
  const fat = THREE.MathUtils.clamp(bodyFat, 0, 1);
  const pecBump = isMasc ? musculature * 0.024 : musculature * 0.009;
  const bustAmt = isFem ? (isClothing ? depth * 0.16 : depth * 0.2) : 0;
  const waistTaper = isFem ? 0.95 : isMasc ? 1.0 : 0.97;
  // Plus-size belly: a soft forward volume centered below the ribcage; lean+muscular
  // instead gets a subtle abdominal wall and wider lats for the V-taper.
  const bellyBulge = isClothing ? fat * depth * 0.42 : fat * depth * 0.55;
  const abWall = isClothing ? 0 : musculature * (1 - fat) * 0.012;
  const latSpread = 1 + musculature * (1 - fat) * 0.06;

  const neckCollarRx = Math.max(neckRadius * (isClothing ? 1.28 : 1.12), chestW * 0.31);
  const neckCollarRz = Math.max(neckRadius * (isClothing ? 1.2 : 1.08), depth * 0.48);

  const rings: LoftRing[] = [];
  const baseHipRx = hipW * shapeMul.hip;
  const baseHipRz = depth * (isFem ? 1.0 : 0.95);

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
    // Deep anatomical pelvis saddle smoothly bridging between thighs (no protruding diaper shelf)
    rings.push({
      y: -0.082,
      rx: baseHipRx * 0.44,
      rz: depth * 0.44,
      zOffset: -0.002,
      squareness: 0.04,
    });
    rings.push({
      y: -0.018,
      rx: baseHipRx * 0.88,
      rz: depth * 0.84,
      zOffset: -0.004,
      squareness: sq * 0.55,
    });
  }

  rings.push(
    // Smooth iliac hip contour
    {
      y: height * 0.16,
      rx: baseHipRx * 1.0,
      rz: baseHipRz * 0.98,
      zOffset: isFem ? -0.005 : -0.002,
      squareness: sq * 0.68,
      backIndent: isClothing ? 0 : 0.006,
    },
    // Soft belly volume (plus-size) sitting low and forward; absent when lean.
    {
      y: height * 0.3,
      rx: THREE.MathUtils.lerp(baseHipRx, waistW, 0.5) * (1 + fat * 0.16),
      rz: depth * (0.86 + fat * 0.34),
      zOffset: 0.004 + bellyBulge * 0.4,
      squareness: sq * 0.6,
      frontBulge: bellyBulge,
      backIndent: isClothing ? 0.002 : 0.006 * (1 - fat * 0.6),
    },
    // Sculpted waist hollow (tight V when lean+muscular, soft when plus-size)
    {
      y: height * 0.4,
      rx: waistW * shapeMul.waist * waistTaper,
      rz: depth * (isFem ? 0.82 : 0.87) * (1 + fat * 0.2),
      zOffset: 0.002 + bellyBulge * 0.25,
      squareness: sq * 0.65,
      frontBulge: bellyBulge * 0.5 + abWall,
      backIndent: isClothing ? 0.003 : 0.01 * (1 - fat * 0.7),
    },
    // Lower ribcage expansion with muscular lat spread
    {
      y: height * 0.57,
      rx: THREE.MathUtils.lerp(waistW * waistTaper, chestW, 0.64) * shapeMul.chest * latSpread,
      rz: depth * 0.95 + pecBump * 0.3,
      zOffset: 0.007,
      squareness: sq * 0.78,
      frontBulge: bustAmt * 0.3 + abWall * 0.6,
      backIndent: isClothing ? 0.002 : 0.007,
    },
    // Bust / Pectoral apex
    {
      y: height * 0.73,
      rx: chestW * 1.01 * shapeMul.chest,
      rz: depth * (isFem ? 0.98 : 1.02) + pecBump,
      zOffset: 0.011 + pecBump * 0.3,
      squareness: sq + (isMasc ? 0.05 : 0.01),
      frontBulge: isFem ? bustAmt * 0.5 : pecBump * 0.45,
      bustSplit: isFem ? bustAmt * 0.58 : 0,
      backIndent: isClothing ? 0.002 : 0.005,
    },
    // Upper clavicle & gently rounded shoulder yoke (narrowed slightly on sleeveless tanks/vests to clear bare deltoids)
    {
      y: height * 0.85,
      rx: chestW * (isClothing && sleeveless ? 0.76 : isMasc ? 0.93 : 0.89) * shapeMul.chest,
      rz: depth * (isClothing && sleeveless ? 0.82 : 0.84),
      zOffset: 0.004,
      squareness: sq * 0.42,
    },
    // Sloping deltoid-to-trapezius shoulder ramp
    {
      y: height * 0.93,
      rx: THREE.MathUtils.lerp(chestW * (isClothing && sleeveless ? 0.62 : 0.72), neckCollarRx, 0.38),
      rz: THREE.MathUtils.lerp(depth * 0.68, neckCollarRz, 0.38),
      zOffset: 0.001,
      squareness: 0.12,
    },
    // Neck base collar seamlessly meeting the neck loft
    {
      y: height * (isClothing ? 1.005 : 1.045),
      rx: neckCollarRx,
      rz: neckCollarRz,
      zOffset: -0.002,
      squareness: 0.05,
    }
  );

  const segs = getRadialSegments(style, polyDensity, 20);
  return createLoftGeometry(rings, segs, true, true, {
    axialSubdivisions: 2,
    smoothProfile: true,
    smoothUvSeam: true,
  });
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
    // Deep trapezius root flare sunk into the torso so there is no collar step.
    { y: -0.085, rx: neckRadius * 1.62, rz: neckRadius * 1.44, zOffset: -0.005, squareness: 0.07 },
    // Clavicle collar transition
    { y: -0.012, rx: neckRadius * 1.18, rz: neckRadius * 1.1, zOffset: -0.002, squareness: 0.04 },
    // Graceful mid-neck curve
    { y: neckHeight * 0.5, rx: neckRadius * 0.92, rz: neckRadius * 0.95, zOffset: 0.002, squareness: 0.03 },
    // Jawline / skull-base socket embed raised to tuck under the jaw (no gap).
    { y: neckHeight + 0.095, rx: neckRadius * 1.1, rz: neckRadius * 1.12, zOffset: 0.005, squareness: 0.03 },
  ];

  return createLoftGeometry(rings, getRadialSegments(style, polyDensity, 12), true, true, {
    axialSubdivisions: 1,
    smoothProfile: true,
    smoothUvSeam: true,
  });
}
