import * as THREE from 'three';
import type { BodyMetrics } from './bodyMetrics';
import { BONE_INDEX } from './skinWeights';

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Anatomically proportioned finger root sockets & phalange ratios.
 * Root Y aligns cleanly with the distal metacarpal knuckle arch (PALM_RINGS[0] y = -0.685)
 * so finger webs sit tightly against the palm with zero stretched mitten gaps,
 * while the thumb sits lower on the radial thenar eminence with true palmar opposition.
 */
export const FINGERS = [
  { name: 'Thumb',  x: 0.365, y: -0.365, z: 0.145, length: 0.62, radius: 0.132, spread: 0.72, curl: 0.26 },
  { name: 'Index',  x: 0.335, y: -0.695, z: 0.014, length: 0.72, radius: 0.102, spread: 0.085, curl: 0.09 },
  { name: 'Middle', x: 0.112, y: -0.735, z: 0.012, length: 0.80, radius: 0.106, spread: 0.018, curl: 0.12 },
  { name: 'Ring',   x: -0.112, y: -0.708, z: 0.008, length: 0.74, radius: 0.098, spread: -0.045, curl: 0.16 },
  { name: 'Pinky',  x: -0.322, y: -0.640, z: 0.002, length: 0.58, radius: 0.084, spread: -0.125, curl: 0.21 },
] as const;

export const FINGER_SEGMENTS = [0.46, 0.31, 0.23] as const;
const THUMB_SEGMENTS = [0.43, 0.32, 0.25] as const;
export const FINGER_JOINT_COUNT = FINGERS.length * FINGER_SEGMENTS.length;
const BASE_BONE_COUNT = BONE_INDEX.footR + 1;

export interface FingerLayout {
  name: typeof FINGERS[number]['name'];
  joints: THREE.Vector3[];
  axes: THREE.Quaternion[];
  flexAxes: THREE.Vector3[];
  radius: number;
  widthRadius: number;
  indices: number[];
}

export function handTwist(side: -1 | 1): number {
  return -side * Math.PI * 0.26;
}

type HandDimensions = Pick<BodyMetrics, 'handSize' | 'fingerLength' | 'palmWidth' | 'fingerThickness'>;

export function getFingerLayout(hand: HandDimensions, side: -1 | 1): FingerLayout[] {
  const { handSize: size, fingerLength, palmWidth, fingerThickness } = hand;
  const wrist = new THREE.Quaternion().setFromAxisAngle(UP, handTwist(side));
  return FINGERS.map((finger, i) => {
    const thumb = finger.name === 'Thumb';
    const base = new THREE.Vector3(side * finger.x * palmWidth, finger.y, finger.z)
      .multiplyScalar(size)
      .applyQuaternion(wrist);
    const joints = [base];
    const axes: THREE.Quaternion[] = [];
    const length = size * finger.length * fingerLength;
    const proportions = thumb ? THUMB_SEGMENTS : FINGER_SEGMENTS;
    for (const [segment, fraction] of proportions.entries()) {
      const splay = finger.spread * (1 - segment * (thumb ? 0.24 : 0.18));
      const thumbYaw = thumb ? -side * 0.42 : 0;
      const bend = new THREE.Euler(-finger.curl - segment * 0.09, thumbYaw, side * splay, 'ZXY');
      const axis = wrist.clone().multiply(new THREE.Quaternion().setFromEuler(bend));
      axes.push(axis);
      joints.push(DOWN.clone().applyQuaternion(axis).multiplyScalar(length * fraction).add(joints[segment]));
    }
    const flexAxes = axes.map((axis, segment) =>
      new THREE.Vector3(
        thumb && segment === 0 ? -0.58 : -1,
        0,
        thumb && segment === 0 ? -side * 0.81 : 0
      )
        .normalize()
        .applyQuaternion(axis)
    );
    const offset = BASE_BONE_COUNT + (side > 0 ? 0 : FINGER_JOINT_COUNT) + i * FINGER_SEGMENTS.length;
    const radius = size * finger.radius * fingerThickness;
    return {
      name: finger.name,
      joints,
      axes,
      flexAxes,
      radius,
      // Keep finger widths cleanly separated from neighboring digits
      widthRadius: thumb ? radius * 0.90 : Math.min(radius * 0.92, size * palmWidth * 0.096),
      indices: FINGER_SEGMENTS.map((_, segment) => offset + segment),
    };
  });
}
