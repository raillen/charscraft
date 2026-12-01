import * as THREE from 'three';
import { FingerLayout, getFingerLayout, handTwist } from '../anatomy/fingers';
import { BONE_INDEX } from '../anatomy/skinWeights';
import { blendWeights, rigidWeight, sideOpening, SkinSurface, splitRim } from './skinSurface';
import type { BodyMetrics } from '../anatomy/bodyMetrics';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Anatomically sculpted palm cross-sections from metacarpal knuckle ridge (ring 0)
 * up to the carpal wrist transition (ring 5). Fuller palmar depth prevents flat paddle hands,
 * while smooth twist/radius interpolation eliminates pinched wrist seams.
 */
const PALM_RINGS = [
  { y: -0.680, width: 0.455, depth: 0.146, heel: 0.010, thumb: 0.020, wrist: 0.00 },
  { y: -0.565, width: 0.472, depth: 0.178, heel: 0.036, thumb: 0.062, wrist: 0.00 },
  { y: -0.430, width: 0.450, depth: 0.198, heel: 0.078, thumb: 0.132, wrist: 0.00 },
  { y: -0.295, width: 0.415, depth: 0.206, heel: 0.095, thumb: 0.152, wrist: 0.12 },
  { y: -0.165, width: 0.362, depth: 0.210, heel: 0.072, thumb: 0.074, wrist: 0.36 },
  { y: -0.062, width: 0.322, depth: 0.214, heel: 0.025, thumb: 0.020, wrist: 0.68 },
] as const;

const smooth = THREE.MathUtils.smoothstep;

function sampleFinger(finger: FingerLayout, segment: number, t: number, theta: number, padding: number): THREE.Vector3 {
  const { axes, joints, radius, widthRadius, name } = finger;
  const axis = axes[segment].clone();
  if (segment > 0 && t < 0.24) axis.slerp(axes[segment - 1], 0.5 * (1 - smooth(t, 0, 0.24)));
  if (segment < 2 && t > 0.76) axis.slerp(axes[segment + 1], 0.5 * smooth(t, 0.76, 1));

  const isTip = segment === 2;
  const along = segment + t;
  const taper = 1 - along * 0.076;
  // Distinct anatomical PIP (along=1) and DIP (along=2) knuckle contours
  const knuckle =
    0.088 * Math.exp(-(((along - 1) / 0.21) ** 2)) +
    0.072 * Math.exp(-(((along - 2) / 0.19) ** 2));
  const tipCurve = smooth(t, 0.72, 1.19);
  const tipRadius = isTip ? Math.cos(tipCurve * Math.PI * 0.5) : 1;
  const width = widthRadius * (taper + knuckle * 0.72) * tipRadius * padding;
  const depth = radius * (taper * (name === 'Thumb' ? 0.90 : 0.82) + knuckle) * tipRadius * padding;
  const pad = Math.max(0, Math.sin(theta));
  const dorsal = Math.max(0, -Math.sin(theta));
  const pulp = isTip ? 0.20 * smooth(t, 0.08, 0.42) : 0.09;
  const section = new THREE.Vector3(
    Math.cos(theta) * width,
    0,
    depth * (Math.sin(theta) + pulp * pad ** 3 - knuckle * 1.15 * dorsal ** 4)
  );
  return section.applyQuaternion(axis).add(joints[segment].clone().lerp(joints[segment + 1], t));
}

function fingerSkin(finger: FingerLayout, segment: number, t: number, handIndex: number) {
  const { indices } = finger;
  const current = rigidWeight(indices[segment]);
  if (t < 0.22) {
    const previous = rigidWeight(segment === 0 ? handIndex : indices[segment - 1]);
    return blendWeights(
      previous,
      current,
      (segment === 0 ? 0.35 : 0.5) + (segment === 0 ? 0.65 : 0.5) * smooth(t, 0, 0.22)
    );
  }
  if (segment < 2 && t > 0.78) {
    return blendWeights(current, rigidWeight(indices[segment + 1]), 0.5 * smooth(t, 0.78, 1));
  }
  return current;
}

function addFinger(
  surface: SkinSurface,
  wrist: THREE.Vector3,
  finger: FingerLayout,
  handIndex: number,
  segments: number,
  padding: number,
  fingerless: boolean
): number[] {
  const loops: number[][] = [];
  const jointCount = fingerless ? 1 : finger.indices.length;
  for (let k = 0; k < jointCount; k++) {
    const times = fingerless
      ? [0, 0.22, 0.46]
      : k === 2
      ? [0, 0.19, 0.42, 0.64, 0.81, 0.97, 1.09, 1.16, 1.18]
      : [0, 0.16, 0.38, 0.62, 0.81, 0.94];
    for (const t of times) {
      const weight = fingerSkin(finger, k, t, handIndex);
      loops.unshift(
        Array.from({ length: segments }, (_, j) => {
          const angle = (j / segments) * Math.PI * 2;
          return surface.vertex(sampleFinger(finger, k, t, angle, padding).add(wrist), weight);
        })
      );
    }
  }
  if (!fingerless) {
    const tip = finger.joints[2].clone().lerp(finger.joints[3], 1.19).add(wrist);
    const tipIndex = surface.vertex(tip, rigidWeight(finger.indices[2]));
    loops[0].forEach((id, j) => surface.triangle(tipIndex, id, loops[0][(j + 1) % segments]));
  }
  surface.rows(loops);
  return loops[loops.length - 1];
}

export function addArticulatedHand(
  surface: SkinSurface,
  m: BodyMetrics,
  side: -1 | 1,
  wrist: THREE.Vector3,
  wristRim: number[],
  padding = 1,
  fingerless = false
): number[] {
  const hand = side > 0 ? BONE_INDEX.handL : BONE_INDEX.handR;
  const forearm = side > 0 ? BONE_INDEX.forearmL : BONE_INDEX.forearmR;
  const segments = wristRim.length;
  const size = m.handSize;
  const handWeight = rigidWeight(hand);

  // Measure actual wristRim width & depth so the carpal transition adapts cleanly to any arm/hand proportion!
  let maxWrX = 0;
  let maxWrZ = 0;
  for (const id of wristRim) {
    const p = surface.points[id];
    maxWrX = Math.max(maxWrX, Math.abs(p.x - wrist.x));
    maxWrZ = Math.max(maxWrZ, Math.abs(p.z - wrist.z));
  }
  const wristHalfX = Math.max(maxWrX, m.armRadius * 0.56);
  const wristHalfZ = Math.max(maxWrZ, m.armRadius * 0.45);

  const rows = PALM_RINGS.map((ring, i) => {
    // Match the forearm's pre-rotated wrist twist smoothly (0.45 at wristRim -> 1.0 at mid-palm)
    const twistFraction = THREE.MathUtils.lerp(1.0, 0.52, ring.wrist);
    const orientation = new THREE.Quaternion().setFromAxisAngle(UP, handTwist(side) * twistFraction);
    const targetHalfW = THREE.MathUtils.lerp(ring.width * m.palmWidth * size, wristHalfX * 1.03, ring.wrist * 0.85);
    const targetHalfD = THREE.MathUtils.lerp(ring.depth * size, wristHalfZ * 1.04, ring.wrist * 0.85);

    return Array.from({ length: segments }, (_, j) => {
      const angle = (j / segments) * Math.PI * 2;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      const arch = i < 2 ? (i === 0 ? 0.118 : 0.042) * Math.abs(x) ** 1.5 + 0.035 * x * side : 0;
      const medial = x * side;
      const thenar = ring.thumb * Math.exp(-(((medial - 0.58) / 0.42) ** 2));
      const hypothenar = ring.heel * Math.exp(-(((medial + 0.62) / 0.44) ** 2));
      // Sculpted dorsal metacarpal knuckle bumps on ring 0 & extensor tendons on rings 1-2
      const knuckleBump =
        i === 0
          ? 0.036 * Math.max(0, -z) * Math.cos(medial / 0.24 * Math.PI * 2) ** 4
          : 0.022 * Math.max(0, -z) * (i === 1 || i === 2 ? 1 : 0.35) * Math.cos(medial / 0.25 * Math.PI * 2) ** 4;
      const localX = x * (1 + (1 - x * x) * 0.16) * targetHalfW * padding;
      const localY = (ring.y + arch) * size;
      const localZ =
        (z * targetHalfD + (Math.max(0, z) ** 2 * (thenar + hypothenar) - knuckleBump) * size) * padding;
      const point = new THREE.Vector3(localX, localY, localZ).applyQuaternion(orientation).add(wrist);
      const weight = blendWeights(handWeight, rigidWeight(forearm), ring.wrist * 0.56);
      return surface.vertex(point, weight);
    });
  });

  rows.push(wristRim);
  const thumb = sideOpening(rows, 1, 4, side > 0 ? 0 : segments / 2, segments / 8);
  surface.rows(rows, undefined, thumb.cuts);

  const [thumbFinger, ...fingers] = getFingerLayout(m, side);
  if (side < 0) fingers.reverse();
  const cuts = [(segments * 3) / 16, segments / 4, (segments * 5) / 16];
  const fingerSockets = splitRim(rows[0], cuts);
  const webJunction = new Set<number>([...rows[0], ...thumb.loop]);
  for (const [i, cut] of cuts.entries()) {
    const a = rows[0][cut];
    const b = rows[0][segments - cut];
    const point = surface.points[a].clone().lerp(surface.points[b], 0.5).addScaledVector(UP, size * 0.018);
    const web = surface.vertex(point, handWeight);
    fingerSockets[i].splice(fingerSockets[i].indexOf(a) + 1, 0, web);
    fingerSockets[i + 1].splice(fingerSockets[i + 1].indexOf(b) + 1, 0, web);
    webJunction.add(web);
  }
  const radial = segments === 16 ? 10 : 14;
  for (const [index, finger] of fingers.entries()) {
    const root = addFinger(surface, wrist, finger, hand, radial, padding, fingerless);
    surface.bridge(root, fingerSockets[index]);
    root.forEach((id) => webJunction.add(id));
  }
  const thumbRoot = addFinger(surface, wrist, thumbFinger, hand, radial, padding, fingerless);
  surface.bridge(thumbRoot, thumb.loop);
  thumbRoot.forEach((id) => webJunction.add(id));

  // Gentle web smoothing keeps fingers crisp and distinct instead of melting into mittens
  surface.smoothArea(webJunction, 2, 0.24);
  return [...rows[4], ...rows[5], ...wristRim];
}

export function createArticulatedGlove(m: BodyMetrics, side: -1 | 1, fingerless = false): THREE.BufferGeometry {
  const surface = new SkinSurface();
  const wrist = new THREE.Vector3(side * m.shoulderX, m.shoulderY - m.upperArmLen - m.forearmLen, 0);
  const hand = rigidWeight(side > 0 ? BONE_INDEX.handL : BONE_INDEX.handR);
  const wristTwist = handTwist(side) * 0.45;
  const cosT = Math.cos(wristTwist);
  const sinT = Math.sin(wristTwist);
  const rim = Array.from({ length: 32 }, (_, j) => {
    const angle = (j / 32) * Math.PI * 2;
    const dx = Math.cos(angle) * m.armRadius * 0.68;
    const dz = Math.sin(angle) * m.armRadius * 0.56;
    return surface.vertex(
      new THREE.Vector3(dx * cosT + dz * sinT, 0, -dx * sinT + dz * cosT).add(wrist),
      hand
    );
  });
  addArticulatedHand(surface, m, side, wrist, rim, fingerless ? 1.11 : 1.10, fingerless);
  surface.cap(rim, true);
  return surface.finish();
}

export function createFingernails(m: BodyMetrics): THREE.BufferGeometry {
  const surface = new SkinSurface();
  for (const side of [-1, 1] as const) {
    const wrist = new THREE.Vector3(side * m.shoulderX, m.shoulderY - m.upperArmLen - m.forearmLen, 0);
    for (const finger of getFingerLayout(m, side)) {
      const rows = [0.28, 0.37, 0.53, 0.70, 0.85, 0.95].map((t, i, steps) => {
        const halfAngle = (i === 0 || i === steps.length - 1 ? 0.54 : 0.87) * (finger.name === 'Thumb' ? 1.09 : 1);
        return Array.from({ length: 7 }, (_, j) => {
          const theta = -Math.PI / 2 + ((j / 6) * 2 - 1) * halfAngle;
          const point = sampleFinger(finger, 2, t, theta, 1).add(wrist);
          point.add(
            new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta))
              .applyQuaternion(finger.axes[2])
              .multiplyScalar(finger.radius * (0.095 + 0.022 * Math.sin((j / 6) * Math.PI)))
          );
          return surface.vertex(point, rigidWeight(finger.indices[2]));
        });
      });
      for (let i = 0; i < rows.length - 1; i++) {
        for (let j = 0; j < rows[i].length - 1; j++) {
          const [a, b, c, d] = [rows[i][j], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]];
          surface.triangle(a, b, c);
          surface.triangle(b, d, c);
        }
      }
    }
  }
  return surface.finish();
}
