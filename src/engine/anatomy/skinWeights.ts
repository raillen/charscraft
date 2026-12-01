import * as THREE from 'three';
import { ArtStyleId } from '../../types/character';
import { LoftRing, createLoftGeometry, getRadialSegments } from '../geometryHelpers';

/**
 * Bone index order matching HumanoidRig.allBones in src/engine/rigSystem.ts.
 */
export const BONE_INDEX = {
  hips: 0,
  spine: 1,
  chest: 2,
  neck: 3,
  head: 4,
  shoulderL: 5,
  upperArmL: 6,
  forearmL: 7,
  handL: 8,
  shoulderR: 9,
  upperArmR: 10,
  forearmR: 11,
  handR: 12,
  thighL: 13,
  shinL: 14,
  footL: 15,
  thighR: 16,
  shinR: 17,
  footR: 18,
} as const;

export interface SkinWeightSample {
  indices: [number, number, number, number];
  weights: [number, number, number, number];
}

/**
 * Computes normalized linear-blend skinning weights for a single 2-segment limb (e.g. UpperArm/Forearm
 * or Thigh/Shin) with an optional gentle proximal socket blend (e.g. Hips at the top of a thigh).
 */
export function computeLimbSkinWeight(params: {
  y: number;
  jointY: number;
  jointBlendHalf: number;
  upperBoneIdx: number;
  lowerBoneIdx: number;
  socketBoneIdx?: number;
  socketY?: number;
  socketBlendSpan?: number;
  socketMaxWeight?: number;
}): SkinWeightSample {
  const {
    y,
    jointY,
    jointBlendHalf,
    upperBoneIdx,
    lowerBoneIdx,
    socketBoneIdx,
    socketY,
    socketBlendSpan = 0.05,
    socketMaxWeight = 0.0,
  } = params;

  const lowerT = THREE.MathUtils.smoothstep(
    jointY - y,
    -jointBlendHalf,
    jointBlendHalf
  );
  let wLower = lowerT;
  let wUpper = 1 - lowerT;
  let wSocket = 0;

  if (
    socketBoneIdx !== undefined &&
    socketY !== undefined &&
    socketMaxWeight > 0 &&
    socketBlendSpan > 0 &&
    y > jointY + jointBlendHalf
  ) {
    const sT = THREE.MathUtils.smoothstep(
      y,
      socketY - socketBlendSpan,
      socketY + socketBlendSpan * 0.45
    );
    wSocket = sT * socketMaxWeight;
    const rem = 1 - wSocket;
    wUpper *= rem;
    wLower *= rem;
  }

  const sum = wUpper + wLower + wSocket || 1;
  wUpper /= sum;
  wLower /= sum;
  wSocket /= sum;

  if (wSocket > 1e-4 && socketBoneIdx !== undefined) {
    return {
      indices: [upperBoneIdx, lowerBoneIdx, socketBoneIdx, 0],
      weights: [wUpper, wLower, wSocket, 0],
    };
  }
  return {
    indices: [upperBoneIdx, lowerBoneIdx, 0, 0],
    weights: [wUpper, wLower, 0, 0],
  };
}

/**
 * Attaches normalized `skinIndex` and `skinWeight` BufferAttributes to a limb BufferGeometry
 * built in `rig.root` rest-pose coordinates.
 */
export function applyLimbSkinWeights(
  geo: THREE.BufferGeometry,
  params: {
    jointY: number;
    jointBlendHalf: number;
    upperBoneIdx: number;
    lowerBoneIdx: number;
    socketBoneIdx?: number;
    socketY?: number;
    socketBlendSpan?: number;
    socketMaxWeight?: number;
  }
): void {
  const pos = geo.attributes.position;
  const skinIndices = new Uint16Array(pos.count * 4);
  const skinWeights = new Float32Array(pos.count * 4);

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const sample = computeLimbSkinWeight({
      ...params,
      y,
    });
    const base = i * 4;
    skinIndices[base] = sample.indices[0];
    skinIndices[base + 1] = sample.indices[1];
    skinIndices[base + 2] = sample.indices[2];
    skinIndices[base + 3] = sample.indices[3];
    skinWeights[base] = sample.weights[0];
    skinWeights[base + 1] = sample.weights[1];
    skinWeights[base + 2] = sample.weights[2];
    skinWeights[base + 3] = sample.weights[3];
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

/**
 * Builds a single continuous sculpted anatomical arm (deltoid cap -> deltoid insertion groove ->
 * biceps/triceps -> articulated 3-loop elbow -> brachioradialis forearm -> tapered elliptical wrist)
 * in `rig.root` rest-pose space, pre-weighted for `UpperArm` and `Forearm` bones.
 */
export function createContinuousArmGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  side: -1 | 1;
  shoulderX: number;
  shoulderY: number;
  upperArmLen: number;
  forearmLen: number;
  armRadius: number;
  musculature: number;
  bodyFat?: number;
  isSleeve?: boolean;
  sleevePad?: number;
  forearmFraction?: number;
  upperArmFraction?: number;
  surfaceSegments?: number;
}): THREE.BufferGeometry {
  const {
    style,
    polyDensity,
    side,
    shoulderX,
    shoulderY,
    upperArmLen,
    forearmLen,
    armRadius,
    musculature,
    bodyFat = 0.25,
    isSleeve = false,
    sleevePad = 0,
    forearmFraction = 1.0,
    upperArmFraction = 1.0,
    surfaceSegments,
  } = params;

  const pad = isSleeve ? sleevePad : 0;
  const fat = THREE.MathUtils.clamp(bodyFat, 0, 1);
  const definedMusc = THREE.MathUtils.clamp(musculature, 0, 1) * (1 - fat * 0.55);
  const fatSoft = fat * armRadius * 0.14;
  const xOff = side * shoulderX;
  const elbowY = shoulderY - upperArmLen;
  const clampedUpperFrac = THREE.MathUtils.clamp(upperArmFraction, 0.28, 1.0);
  const isShortUpperSleeve = isSleeve && clampedUpperFrac < 0.99;
  const endY = isShortUpperSleeve
    ? shoulderY - upperArmLen * clampedUpperFrac
    : elbowY - forearmLen * forearmFraction;

  const deltoidR = isSleeve
    ? armRadius * (1.05 + definedMusc * 0.16) + pad * 0.84 + fatSoft * 0.85
    : armRadius * (1.08 + definedMusc * 0.22) + fatSoft;
  const deltGrooveR = armRadius * (isSleeve ? 1.00 : 0.93 + definedMusc * 0.10) + pad * 0.88 + fatSoft * 0.88;
  const bicepR = armRadius * (0.98 + definedMusc * 0.17) + pad * 0.92 + fatSoft * 0.94;
  const elbowR = armRadius * (isSleeve ? 0.90 : 0.81) + pad * 0.90 + fatSoft * 0.65;
  const foreTopR = armRadius * (isSleeve ? 0.87 : 0.85 + definedMusc * 0.08) + pad * 0.86 + fatSoft * 0.65;
  const foreMidR = armRadius * (isSleeve ? 0.82 : 0.74) + pad * 0.78 + fatSoft * 0.50;
  const wristR = armRadius * (isSleeve ? 0.74 : 0.60) + pad * 0.64 + fatSoft * 0.25;

  const capH = deltoidR * 0.76;
  const elbowBand = Math.min(upperArmLen, forearmLen) * 0.115;
  const rings: LoftRing[] = [];

  if (isShortUpperSleeve) {
    // True short sleeve ending smoothly on the upper arm (respects sleeveLength!)
    const cuffR = THREE.MathUtils.lerp(deltoidR * 0.98, bicepR * 1.02, clampedUpperFrac);
    rings.push({
      y: endY,
      rx: cuffR * 1.04,
      rz: cuffR * 1.04,
      xOffset: xOff,
      zOffset: armRadius * 0.02,
      squareness: 0.09,
    });
    if (clampedUpperFrac > 0.58) {
      rings.push({
        y: THREE.MathUtils.lerp(endY, shoulderY - upperArmLen * 0.28, 0.5),
        rx: bicepR * 1.02,
        rz: bicepR * 1.03,
        xOffset: xOff,
        zOffset: armRadius * 0.02,
        squareness: 0.09,
      });
    }
  } else {
    if (!isSleeve && surfaceSegments === undefined) {
      rings.push(
        { y: endY - wristR * 0.42, rx: wristR * 0.48, rz: wristR * 0.44, xOffset: xOff, squareness: 0.05 },
        { y: endY - wristR * 0.12, rx: wristR * 0.92, rz: wristR * 0.84, xOffset: xOff, squareness: 0.1 }
      );
    }
    rings.push({
      y: endY,
      rx: wristR * (isSleeve ? 1.0 : 1.04),
      rz: wristR * (isSleeve ? 0.96 : 0.80),
      xOffset: xOff,
      squareness: 0.12,
    });

    const foreLenActual = elbowY - endY;
    if (foreLenActual > elbowBand * 1.4) {
      rings.push(
        {
          y: endY + foreLenActual * 0.18,
          rx: THREE.MathUtils.lerp(wristR, foreMidR, 0.28),
          rz: THREE.MathUtils.lerp(wristR * 0.82, foreMidR * 0.92, 0.28),
          xOffset: xOff,
          zOffset: armRadius * 0.01,
          squareness: 0.10,
        },
        {
          y: endY + foreLenActual * 0.44,
          rx: foreMidR,
          rz: foreMidR * 0.94,
          xOffset: xOff,
          zOffset: armRadius * 0.03,
          squareness: 0.10,
        },
        {
          y: endY + foreLenActual * 0.72,
          rx: foreTopR,
          rz: foreTopR * 0.98,
          xOffset: xOff,
          zOffset: armRadius * 0.08,
          squareness: 0.11,
        }
      );
    }

    if (foreLenActual > elbowBand * 0.75) {
      rings.push({
        y: elbowY - elbowBand,
        rx: elbowR * 1.01,
        rz: elbowR * 0.98,
        xOffset: xOff,
        zOffset: 0.001,
        squareness: 0.09,
      });
    }
    rings.push(
      {
        y: elbowY,
        rx: elbowR * 0.98,
        rz: elbowR * 0.96,
        xOffset: xOff,
        zOffset: isSleeve ? -armRadius * 0.05 : -armRadius * 0.10,
        squareness: 0.08,
      },
      {
        y: elbowY + elbowBand,
        rx: elbowR * 1.02,
        rz: elbowR * 1.00,
        xOffset: xOff,
        zOffset: 0.001,
        squareness: 0.09,
      }
    );

    rings.push({
      y: elbowY + upperArmLen * 0.44,
      rx: bicepR,
      rz: bicepR * (1.04 + definedMusc * 0.11),
      xOffset: xOff,
      zOffset: armRadius * 0.03,
      frontBulge: definedMusc * armRadius * 0.14,
      backIndent: -definedMusc * armRadius * 0.10,
      squareness: 0.10,
    });
  }

  // Deltoid insertion groove & rounded deltoid cap
  if (!isShortUpperSleeve || endY < shoulderY - upperArmLen * 0.34) {
    rings.push({
      y: shoulderY - upperArmLen * 0.30,
      rx: deltGrooveR,
      rz: deltGrooveR * 0.99,
      xOffset: xOff,
      zOffset: 0.001,
      squareness: 0.08,
    });
  }

  rings.push(
    {
      y: shoulderY - upperArmLen * 0.13,
      rx: deltoidR * 0.97,
      rz: deltoidR * 0.99,
      xOffset: xOff - side * deltoidR * 0.04,
      zOffset: 0.001,
      squareness: 0.09,
    },
    {
      y: shoulderY + capH * 0.06,
      rx: deltoidR * 0.91,
      rz: deltoidR * 0.93,
      xOffset: xOff - side * deltoidR * 0.12,
      squareness: 0.04,
    },
    {
      y: shoulderY + capH * 0.4,
      rx: deltoidR * 0.72,
      rz: deltoidR * 0.74,
      xOffset: xOff - side * deltoidR * 0.24,
      squareness: 0.02,
    },
    {
      y: shoulderY + capH * 0.72,
      rx: deltoidR * 0.36,
      rz: deltoidR * 0.38,
      xOffset: xOff - side * deltoidR * 0.32,
      squareness: 0.0,
    }
  );

  if (surfaceSegments !== undefined) rings.splice(-3);
  const segs = surfaceSegments ?? getRadialSegments(style, polyDensity, 14);
  const geo = createLoftGeometry(rings, segs, surfaceSegments === undefined && !isSleeve, surfaceSegments === undefined, {
    axialSubdivisions: 1,
    smoothProfile: true,
    smoothUvSeam: true,
  });

  applyLimbSkinWeights(geo, {
    jointY: elbowY,
    jointBlendHalf: surfaceSegments === undefined
      ? Math.max(0.028, elbowBand * 1.25)
      : Math.max(0.036, elbowBand * 1.45, armRadius * 1.05),
    upperBoneIdx: side > 0 ? BONE_INDEX.upperArmL : BONE_INDEX.upperArmR,
    lowerBoneIdx: side > 0 ? BONE_INDEX.forearmL : BONE_INDEX.forearmR,
  });

  return geo;
}

/**
 * Builds a single continuous sculpted anatomical leg (hip socket -> quadriceps/hamstring ->
 * articulated 3-loop knee with patella -> gastrocnemius calf -> slender ankle malleoli) in `rig.root` rest-pose space,
 * pre-weighted for `Thigh` and `Shin` (with subtle proximal `Hips` socket blend). Zero knee seam cut!
 */
export function createContinuousLegGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  side: -1 | 1;
  hipOffsetX: number;
  hipY: number;
  thighLen: number;
  shinLen: number;
  legRadius: number;
  musculature?: number;
  bodyFat?: number;
  isTrouser?: boolean;
  trouserPad?: number;
  isBaggy?: boolean;
  isJoggers?: boolean;
  shinFraction?: number;
  surfaceSegments?: number;
}): THREE.BufferGeometry {
  const {
    style,
    polyDensity,
    side,
    hipOffsetX,
    hipY,
    thighLen,
    shinLen,
    legRadius,
    musculature = 0.4,
    bodyFat = 0.25,
    isTrouser = false,
    trouserPad = 0,
    isBaggy = false,
    isJoggers = false,
    shinFraction = 1.0,
    surfaceSegments,
  } = params;

  const pad = isTrouser ? trouserPad : 0;
  const fat = THREE.MathUtils.clamp(bodyFat, 0, 1);
  const definedMusc = THREE.MathUtils.clamp(musculature, 0, 1) * (1 - fat * 0.55);
  const fatSoft = fat * legRadius * 0.13;
  const xOff = side * hipOffsetX;
  const socketY = hipY - 0.01;
  const kneeY = socketY - thighLen;
  const endY = kneeY - shinLen * shinFraction;

  const upperThighR = legRadius * (isTrouser ? 1.08 : 1.09) + pad + fatSoft;
  const midThighR = legRadius * (isBaggy ? 1.04 : isTrouser ? 0.97 : 0.95) + pad * 0.96 + fatSoft * 0.88;
  const kneeR = legRadius * (isBaggy ? 0.95 : isTrouser ? 0.87 : 0.76) + pad * 0.90 + fatSoft * 0.52;
  const calfR = legRadius * (isBaggy ? 0.94 : isTrouser ? 0.86 : 0.82 + definedMusc * 0.10) + pad * 0.84 + fatSoft * 0.55;
  const ankleR =
    legRadius *
      (isTrouser ? (isJoggers ? 0.7 : 0.78) : 0.55) +
    pad * (isJoggers ? 0.6 : 0.68) +
    fatSoft * 0.22;

  const kneeBand = Math.min(thighLen, shinLen) * 0.12;
  const capH = upperThighR * 0.68;
  const rings: LoftRing[] = [];

  if (!isTrouser && surfaceSegments === undefined) {
    rings.push(
      { y: endY - ankleR * 0.35, rx: ankleR * 0.62, rz: ankleR * 0.64, xOffset: xOff, squareness: 0.04 }
    );
  }
  rings.push({
    y: endY,
    rx: ankleR * (isTrouser ? 1.0 : 1.03),
    rz: ankleR * 1.05,
    xOffset: xOff,
    squareness: 0.08,
  });

  const shinActual = kneeY - endY;
  if (shinActual > kneeBand * 1.5) {
    rings.push({
      y: endY + shinActual * 0.22,
      rx: THREE.MathUtils.lerp(ankleR, calfR, 0.30),
      rz: THREE.MathUtils.lerp(ankleR, calfR * 1.02, 0.32),
      xOffset: xOff,
      zOffset: -legRadius * 0.03,
      squareness: 0.08,
    });
    rings.push({
      y: endY + shinActual * 0.60,
      rx: calfR,
      rz: calfR * (isTrouser ? 1.04 : 1.10 + definedMusc * 0.12),
      xOffset: xOff,
      zOffset: isTrouser ? -legRadius * 0.04 : -legRadius * (0.10 + definedMusc * 0.07),
      squareness: 0.10,
    });
  }

  if (shinActual > kneeBand * 0.8) {
    rings.push({
      y: kneeY - kneeBand,
      rx: kneeR * 0.99,
      rz: kneeR * 0.99,
      xOffset: xOff,
      zOffset: 0.002,
      squareness: 0.08,
    });
  }
  rings.push(
    {
      y: kneeY,
      rx: kneeR * 0.96,
      rz: kneeR * 1.03,
      xOffset: xOff,
      zOffset: isTrouser ? legRadius * 0.07 : legRadius * 0.13,
      frontBulge: isTrouser ? 0 : legRadius * 0.09,
      backIndent: isTrouser ? 0 : legRadius * 0.05,
      squareness: 0.08,
    },
    {
      y: kneeY + kneeBand,
      rx: kneeR * 1.03,
      rz: kneeR * 1.03,
      xOffset: xOff,
      zOffset: 0.004,
      squareness: 0.09,
    }
  );

  rings.push(
    {
      y: kneeY + thighLen * 0.46,
      rx: midThighR,
      rz: midThighR * (1.05 + definedMusc * 0.09),
      xOffset: xOff,
      zOffset: legRadius * 0.04,
      frontBulge: definedMusc * legRadius * 0.13,
      squareness: 0.11,
    },
    {
      y: socketY - thighLen * 0.14,
      rx: upperThighR,
      rz: upperThighR * 1.04,
      xOffset: xOff,
      zOffset: 0.002,
      squareness: 0.10,
    },
    {
      y: socketY + capH * 0.15,
      rx: upperThighR * 0.96,
      rz: upperThighR * 0.98,
      xOffset: xOff - side * upperThighR * 0.06,
      squareness: 0.06,
    },
    {
      y: socketY + capH * 0.56,
      rx: upperThighR * 0.72,
      rz: upperThighR * 0.74,
      xOffset: xOff - side * upperThighR * 0.16,
      squareness: 0.02,
    },
    {
      y: socketY + capH * 0.88,
      rx: upperThighR * 0.36,
      rz: upperThighR * 0.38,
      xOffset: xOff - side * upperThighR * 0.24,
      squareness: 0.0,
    }
  );

  if (surfaceSegments !== undefined) rings.splice(-3);
  const segs = surfaceSegments ?? getRadialSegments(style, polyDensity, 14);
  const geo = createLoftGeometry(rings, segs, surfaceSegments === undefined && !isTrouser, surfaceSegments === undefined, {
    axialSubdivisions: 1,
    smoothProfile: true,
    smoothUvSeam: true,
  });

  applyLimbSkinWeights(geo, {
    jointY: kneeY,
    jointBlendHalf: Math.max(0.036, kneeBand * 1.35),
    upperBoneIdx: side > 0 ? BONE_INDEX.thighL : BONE_INDEX.thighR,
    lowerBoneIdx: side > 0 ? BONE_INDEX.shinL : BONE_INDEX.shinR,
    socketBoneIdx: BONE_INDEX.hips,
    socketY,
    socketBlendSpan: capH * 1.1,
    socketMaxWeight: 0.82,
  });

  return geo;
}

/**
 * Validates that a skinned BufferGeometry has well-formed, finite, non-negative,
 * normalized skin weights and in-bounds bone indices.
 */
export function validateSkinAttributes(
  geo: THREE.BufferGeometry,
  boneCount: number
): { valid: boolean; reason?: string } {
  const pos = geo.attributes.position;
  const sIdx = geo.attributes.skinIndex;
  const sWgt = geo.attributes.skinWeight;
  if (!pos || !sIdx || !sWgt) {
    return { valid: false, reason: 'Missing position, skinIndex, or skinWeight attribute' };
  }
  if (sIdx.count !== pos.count || sWgt.count !== pos.count) {
    return { valid: false, reason: 'Skin attribute vertex count mismatch' };
  }
  for (let i = 0; i < pos.count; i++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const idx = sIdx.getComponent(i, k);
      const w = sWgt.getComponent(i, k);
      if (!Number.isFinite(w) || w < -1e-6) {
        return { valid: false, reason: `Invalid skinWeight ${w} at vertex ${i}` };
      }
      if (w > 1e-6 && (!Number.isInteger(idx) || idx < 0 || idx >= boneCount)) {
        return { valid: false, reason: `Out-of-bounds skinIndex ${idx} at vertex ${i}` };
      }
      sum += w;
    }
    if (Math.abs(sum - 1.0) > 1e-3) {
      return { valid: false, reason: `Unnormalized skinWeight sum ${sum} at vertex ${i}` };
    }
  }
  return { valid: true };
}
