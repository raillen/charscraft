import * as THREE from 'three';
import { AgeGroup, CharacterConfig } from '../../types/character';
import { clamp } from '../../core/math';
import { resolveHeadHeightScale } from '../../core/headProfiles';

export interface BodyMetrics {
  totalHeight: number;
  hipY: number;
  torsoHeight: number;
  neckHeight: number;
  neckRadius: number;
  headRadius: number;
  chestW: number;
  waistW: number;
  hipW: number;
  torsoDepth: number;
  shoulderX: number;
  shoulderY: number;
  upperArmLen: number;
  forearmLen: number;
  armRadius: number;
  hipOffsetX: number;
  thighLen: number;
  shinLen: number;
  legRadius: number;
  footHeight: number;
  handSize: number;
  fingerLength: number;
  palmWidth: number;
  fingerThickness: number;
  voxel: boolean;
  footSize: number;
  /** Effective height scale (body.height * ageScale), useful for proportional sizing */
  heightScale: number;
  /** Effective horizontal width scale tied to heightScale so short/child bodies never bloat */
  widthScale: number;
  /** Age group carried through metrics for posture, anatomy, and garment tuning */
  age: AgeGroup;
}

export interface BodyLandmarks {
  pelvisCenter: THREE.Vector3;
  waistCenter: THREE.Vector3;
  chestCenter: THREE.Vector3;
  neckBase: THREE.Vector3;
  headBase: THREE.Vector3;
  shoulderL: THREE.Vector3;
  shoulderR: THREE.Vector3;
  elbowL: THREE.Vector3;
  elbowR: THREE.Vector3;
  wristL: THREE.Vector3;
  wristR: THREE.Vector3;
  hipL: THREE.Vector3;
  hipR: THREE.Vector3;
  kneeL: THREE.Vector3;
  kneeR: THREE.Vector3;
  ankleL: THREE.Vector3;
  ankleR: THREE.Vector3;
}

/**
 * Centralized anatomical proportion solver with height-proportional horizontal scaling,
 * decoupled musculature vs. body-fat modeling, true age x gender differentiation, and
 * collision-safe joint clearances so short, child, muscular, plus-size, and elder builds
 * stay structurally coherent.
 */
export function computeBodyMetrics(config: CharacterConfig): BodyMetrics {
  const { body, footwear, artStyle } = config;
  const isVoxel = artStyle === 'voxel';
  const isFem = body.gender === 'feminine';
  const isMasc = body.gender === 'masculine';
  const age: AgeGroup = body.age ?? 'adult';

  // Age-specific vertical stature & horizontal frame maturity
  const ageScale =
    age === 'child'
      ? 0.72
      : age === 'teen'
      ? 0.91
      : age === 'elder'
      ? 0.95
      : 1.0;

  const h = clamp(body.height, 0.72, 1.28) * ageScale;
  // CRITICAL FIX: scale ALL horizontal widths, depths, and limb radii proportionally with height
  // (using a gentle allometric exponent 0.84 so tall characters read gracefully slender and
  // short/child characters stay naturally scaled instead of turning into squashed adult barrels).
  const widthScale = Math.pow(h, 0.84);
  const ageFrameMul =
    age === 'child'
      ? 0.88
      : age === 'teen'
      ? 0.93
      : age === 'elder'
      ? 0.96
      : 1.0;
  const styleBlocky = isVoxel ? 1.04 : 1.0;

  // Sexual dimorphism strength by developmental stage (children are nearly gender-neutral)
  const dimorphism =
    age === 'child'
      ? 0.14
      : age === 'teen'
      ? 0.62
      : age === 'elder'
      ? 0.82
      : 1.0;

  const lerp = THREE.MathUtils.lerp;

  const footSize = clamp(0.95 * body.footSize * Math.pow(h, 0.72), 0.52, 1.45);
  const footHeight =
    footwear.style === 'barefoot' || (!isVoxel && config.rig.showBaseMesh)
      ? 0.056 * footSize
      : 0.068 * footSize + 0.036 * footwear.soleHeight;

  // Age-adapted leg-to-torso proportions (children have shorter legs relative to torso; teens slightly leggier)
  const legRatio =
    age === 'child'
      ? 0.70
      : age === 'teen'
      ? 0.82
      : age === 'elder'
      ? 0.78
      : 0.80;
  const legTotal = legRatio * h * clamp(body.legLength, 0.78, 1.24);
  const thighLen = legTotal * 0.515;
  const shinLen = legTotal * 0.485;
  const hipY = thighLen + shinLen + footHeight - 0.005;

  const torsoHeight =
    (age === 'child' ? 0.535 : age === 'elder' ? 0.56 : 0.575) * h;

  const baseNeckRatio = isFem
    ? lerp(0.075, 0.080, dimorphism)
    : isMasc
    ? lerp(0.075, 0.071, dimorphism)
    : 0.075;
  const ageNeckMul = age === 'child' ? 0.82 : age === 'elder' ? 0.90 : 1.0;
  const neckHeight =
    (isVoxel ? 0.036 : baseNeckRatio * ageNeckMul * clamp(body.neckLength, 0.75, 1.4)) * h;

  // Head scales gently with height (exponent 0.34) plus age neoteny so children have
  // proportionally larger heads without carrying a full adult skull width.
  const ageHeadMul =
    age === 'child'
      ? 1.18
      : age === 'teen'
      ? 1.04
      : age === 'elder'
      ? 0.99
      : 1.0;
  const baseHeadR =
    (isVoxel ? 0.198 : 0.188) *
    Math.pow(h, 0.34) *
    clamp(body.headRatio, 0.78, 1.32) *
    ageHeadMul;

  // Decoupled body composition model:
  // - weightMul & buildNorm set overall skeletal/mass scale smoothly (bounded, never runaway)
  // - fat adds soft adipose volume (lower torso, waist, hips, soft upper limbs) while dampening sharp muscle cuts
  // - musc adds athletic V-taper (shoulders, chest, lats, quads, calves) tempered by age
  const weightMul = clamp(body.weight, 0.7, 1.35);
  const fat = clamp(body.bodyFat ?? 0.25, 0, 1);
  const rawMusc = clamp(body.musculature, 0, 1);
  const ageMuscCap =
    age === 'child'
      ? 0.22
      : age === 'teen'
      ? 0.72
      : age === 'elder'
      ? 0.58
      : 1.0;
  const musc = rawMusc * ageMuscCap;
  const definedMusc = musc * (1 - fat * 0.55);
  const buildNorm = clamp(body.build, 0, 1);

  const frameScale =
    widthScale *
    ageFrameMul *
    Math.pow(weightMul, 0.56) *
    (0.91 + buildNorm * 0.18);

  const shapeMul =
    body.torsoShape === 'athletic'
      ? { chest: 1.05, waist: 0.91, hip: 0.96, depth: 1.02 }
      : body.torsoShape === 'broad'
      ? { chest: 1.07, waist: 1.03, hip: 1.02, depth: 1.05 }
      : body.torsoShape === 'pear'
      ? { chest: 0.93, waist: 0.92, hip: 1.08, depth: 0.98 }
      : body.torsoShape === 'compact'
      ? { chest: 1.01, waist: 1.04, hip: 1.02, depth: 1.04 }
      : { chest: 1.0, waist: 0.97, hip: 1.0, depth: 1.0 };

  const genderChest = isMasc
    ? lerp(0.99, 1.08, dimorphism)
    : isFem
    ? lerp(0.99, 0.90, dimorphism)
    : 0.99;
  const genderWaist = isFem
    ? lerp(0.95, 0.84, dimorphism)
    : isMasc
    ? lerp(0.95, 0.99, dimorphism)
    : 0.94;
  const genderHip = isFem
    ? lerp(0.99, 1.08, dimorphism)
    : isMasc
    ? lerp(0.99, 0.92, dimorphism)
    : 0.99;

  const ageWaistMul = age === 'child' ? 1.08 : age === 'elder' ? 1.07 : 1.0;
  const ageShoulderMul = age === 'child' ? 0.92 : age === 'elder' ? 0.95 : 1.0;

  // Chest width scales cleanly with frame, shoulder slider, athletic musculature, and moderate fat padding
  const chestW =
    0.186 *
    frameScale *
    ageShoulderMul *
    clamp(body.shoulderWidth, 0.78, 1.24) *
    genderChest *
    shapeMul.chest *
    (1 + definedMusc * 0.10 + fat * 0.14) *
    styleBlocky;

  // Waist stays tight on athletic builds, softer on children/elders, and expands naturally with bodyFat
  const rawWaistW =
    0.142 *
    frameScale *
    ageWaistMul *
    genderWaist *
    shapeMul.waist *
    (1 - definedMusc * 0.11 + fat * 0.34);

  const waistW = clamp(rawWaistW, chestW * 0.625, chestW * 0.94);

  // Hips widen smoothly with gender, hipWidth slider, and adipose tissue
  const rawHipW =
    0.170 *
    frameScale *
    clamp(body.hipWidth, 0.8, 1.24) *
    genderHip *
    shapeMul.hip *
    (1 + fat * 0.22 + definedMusc * 0.03) *
    styleBlocky;
  const hipW = clamp(rawHipW, waistW * 1.045, Math.max(chestW * 1.24, waistW * 1.34));

  // Torso depth tracks frameScale cleanly so short fat characters don't bulge absurdly front-to-back
  const torsoDepth = clamp(
    0.114 *
      frameScale *
      shapeMul.depth *
      (isFem ? lerp(1.0, 0.95, dimorphism) : 1.0) *
      (1 + fat * 0.30 + definedMusc * 0.08),
    0.048 * widthScale,
    chestW * (0.82 + fat * 0.22)
  );

  // Gracefully proportioned neck tied to head radius, frameScale, and shoulder width
  const neckGenderMul = isFem
    ? lerp(0.30, 0.27, dimorphism)
    : isMasc
    ? lerp(0.30, 0.33, dimorphism)
    : 0.30;
  const neckRadius = clamp(
    baseHeadR *
      neckGenderMul *
      Math.pow(weightMul, 0.35) *
      (1 + fat * 0.12 + definedMusc * 0.06) *
      (isVoxel ? 1 : clamp(body.neckWidth, 0.75, 1.3)),
    chestW * 0.22,
    chestW * 0.44
  );

  const armTotal =
    (age === 'child' ? 0.515 : 0.545) * h * clamp(body.armLength, 0.8, 1.24);
  const upperArmLen = armTotal * 0.52;
  const forearmLen = armTotal * 0.48;

  const genderArm = isFem
    ? lerp(0.95, 0.86, dimorphism)
    : isMasc
    ? lerp(0.95, 1.03, dimorphism)
    : 0.95;
  const limbScale = widthScale * ageFrameMul * Math.pow(weightMul, 0.48) * (0.92 + buildNorm * 0.16);
  const armRadius = clamp(
    (0.043 + definedMusc * 0.015 + fat * 0.012) * limbScale * genderArm,
    0.020 * widthScale,
    Math.min(torsoDepth * 0.54, chestW * 0.36)
  );

  const genderLeg = isFem
    ? lerp(0.97, 0.96, dimorphism)
    : isMasc
    ? lerp(0.97, 1.00, dimorphism)
    : 0.97;
  const legRadius = clamp(
    (0.061 + definedMusc * 0.014 + fat * 0.015) * limbScale * genderLeg,
    0.030 * widthScale,
    hipW * 0.46
  );

  // Seat upper-arm pivot cleanly OUTSIDE the lateral chest/deltoid contour even at max fat/muscle
  const shoulderX = isVoxel
    ? chestW * 0.98 + armRadius * 0.92
    : Math.max(
        chestW * 0.91 + armRadius * 0.28,
        waistW * 0.88 + armRadius * 0.44
      );

  // Match rigSystem shoulder height: spine(0.26) + chest(0.50) + armAttach(0.065) = 0.825 * torsoHeight
  const shoulderY = hipY + torsoHeight * 0.825;

  // Guarantee non-interpenetrating inner thighs across ALL fat/muscle/height/age combos
  const minHipOffsetX = isVoxel
    ? legRadius * 0.98
    : legRadius * (1.20 + fat * 0.14);
  const hipOffsetX = Math.max(minHipOffsetX, hipW * 0.52);

  // Hand scales proportionally with widthScale & armRadius so wrist-to-palm never pinches or balloons
  const handGenderMul = isFem ? lerp(1.0, 0.91, dimorphism) : 1.0;
  const handSize = clamp(
    0.080 * widthScale * body.handSize * handGenderMul * (age === 'child' ? 0.96 : 1.0),
    0.038,
    0.125
  );

  return {
    voxel: isVoxel,
    palmWidth: clamp(body.palmWidth, 0.78, 1.24),
    fingerThickness: clamp(body.fingerThickness, 0.78, 1.28),
    fingerLength: clamp(body.fingerLength, 0.78, 1.28),
    totalHeight:
      hipY +
      torsoHeight +
      neckHeight +
      baseHeadR * (isVoxel ? 2 : 2 * resolveHeadHeightScale(config.head) - 0.04),
    hipY,
    torsoHeight,
    neckHeight,
    neckRadius,
    headRadius: baseHeadR,
    chestW,
    waistW,
    hipW,
    torsoDepth,
    shoulderX,
    shoulderY,
    upperArmLen,
    forearmLen,
    armRadius,
    hipOffsetX,
    thighLen,
    shinLen,
    legRadius,
    footHeight,
    handSize,
    footSize,
    heightScale: h,
    widthScale,
    age,
  };
}

/**
 * Computes canonical rest-pose 3D anatomical landmarks in `rig.root` local space.
 * All procedural body, garment, and rig modules read from this shared source of truth.
 */
export function computeBodyLandmarks(m: BodyMetrics): BodyLandmarks {
  const hipSocketY = m.hipY - 0.01;
  const kneeY = hipSocketY - m.thighLen;
  const ankleY = kneeY - m.shinLen;
  const elbowY = m.shoulderY - m.upperArmLen;
  const wristY = elbowY - m.forearmLen;

  return {
    pelvisCenter: new THREE.Vector3(0, m.hipY, 0),
    waistCenter: new THREE.Vector3(0, m.hipY + m.torsoHeight * 0.4, 0),
    chestCenter: new THREE.Vector3(0, m.hipY + m.torsoHeight * 0.72, 0),
    neckBase: new THREE.Vector3(0, m.hipY + m.torsoHeight, 0),
    headBase: new THREE.Vector3(0, m.hipY + m.torsoHeight + m.neckHeight, 0),
    shoulderL: new THREE.Vector3(m.shoulderX, m.shoulderY, 0),
    shoulderR: new THREE.Vector3(-m.shoulderX, m.shoulderY, 0),
    elbowL: new THREE.Vector3(m.shoulderX, elbowY, 0),
    elbowR: new THREE.Vector3(-m.shoulderX, elbowY, 0),
    wristL: new THREE.Vector3(m.shoulderX, wristY, 0),
    wristR: new THREE.Vector3(-m.shoulderX, wristY, 0),
    hipL: new THREE.Vector3(m.hipOffsetX, hipSocketY, 0),
    hipR: new THREE.Vector3(-m.hipOffsetX, hipSocketY, 0),
    kneeL: new THREE.Vector3(m.hipOffsetX, kneeY, 0),
    kneeR: new THREE.Vector3(-m.hipOffsetX, kneeY, 0),
    ankleL: new THREE.Vector3(m.hipOffsetX, ankleY, 0),
    ankleR: new THREE.Vector3(-m.hipOffsetX, ankleY, 0),
  };
}
