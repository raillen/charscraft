import * as THREE from 'three';
import { BodyMetrics } from '../anatomy/bodyMetrics';

export interface BodyFitOptions {
  /** Project against the torso profile from hips through the base of the neck. */
  torso?: boolean;
  /** Project against the shoulder/deltoid spheres (stops sleeveless bleed). */
  shoulders?: boolean;
  /** Project against the arm capsules (sleeves). */
  arms?: boolean;
  /** Project against hip + leg capsules (bottoms/skirts). */
  legs?: boolean;
  /** Extra outward clearance so cloth sits clearly proud of the skin. */
  margin?: number;
}

interface Sphere { c: THREE.Vector3; r: number }
interface Capsule { a: THREE.Vector3; b: THREE.Vector3; r: number }

/**
 * Half-width / half-depth of the body's shoulder shelf / trapezius / neck collar
 * at normalized height `t` (0.713 = chest apex .. 1.045 = neck collar), following
 * the same rings as the sculpted body so cloth never collapses inside the yoke.
 */
export function torsoRadiusProfile(m: BodyMetrics, t: number): [number, number] {
  const neckCollarRx = Math.max(m.neckRadius * 1.12, m.chestW * 0.31);
  const neckCollarRz = Math.max(m.neckRadius * 1.08, m.torsoDepth * 0.48);
  const knots: Array<[number, number, number]> = [
    [0.713, m.chestW, m.torsoDepth * 0.99],
    [0.846, m.chestW * 0.91, m.torsoDepth * 0.84],
    [0.925, THREE.MathUtils.lerp(m.chestW * 0.72, neckCollarRx, 0.38), THREE.MathUtils.lerp(m.torsoDepth * 0.68, neckCollarRz, 0.38)],
    [0.983, Math.max(m.neckRadius * 1.2, m.chestW * 0.36), m.neckRadius * 1.17],
    [1.045, neckCollarRx, neckCollarRz],
  ];
  const x = THREE.MathUtils.clamp(t, 0.713, 1.045);
  for (let i = 0; i < knots.length - 1; i++) {
    const [t0, rx0, rz0] = knots[i];
    const [t1, rx1, rz1] = knots[i + 1];
    if (x <= t1) {
      const k = (x - t0) / (t1 - t0);
      return [THREE.MathUtils.lerp(rx0, rx1, k), THREE.MathUtils.lerp(rz0, rz1, k)];
    }
  }
  const last = knots[knots.length - 1];
  return [last[1], last[2]];
}

/**
 * Rest-space "shrinkwrap + offset" body fitting. Every garment/accessory vertex that
 * falls inside the actual body volume is projected outward to the body surface plus a
 * margin, so cloth adapts to ANY body type and skin can never poke through.
 */
export function applyBodyFit(group: THREE.Object3D, m: BodyMetrics, opts: BodyFitOptions = {}): void {
  const margin = opts.margin ?? 0.012;
  const spheres: Sphere[] = [];
  const capsules: Capsule[] = [];

  if (opts.shoulders) {
    for (const side of [-1, 1] as const) {
      spheres.push({
        c: new THREE.Vector3(side * m.shoulderX * 0.92, m.shoulderY - m.armRadius * 0.2, 0),
        r: m.armRadius * 1.32 + margin,
      });
    }
  }
  if (opts.arms) {
    for (const side of [-1, 1] as const) {
      const shoulder = new THREE.Vector3(side * m.shoulderX, m.shoulderY, 0);
      const elbow = new THREE.Vector3(side * m.shoulderX, m.shoulderY - m.upperArmLen, 0);
      const wrist = new THREE.Vector3(side * m.shoulderX, m.shoulderY - m.upperArmLen - m.forearmLen, 0);
      capsules.push({ a: shoulder, b: elbow, r: m.armRadius * 1.08 + margin });
      capsules.push({ a: elbow, b: wrist, r: m.armRadius * 0.9 + margin });
    }
  }
  if (opts.legs) {
    for (const side of [-1, 1] as const) {
      const hip = new THREE.Vector3(side * m.hipOffsetX, m.hipY, 0);
      const knee = new THREE.Vector3(side * m.hipOffsetX, m.hipY - m.thighLen, 0);
      const ankle = new THREE.Vector3(side * m.hipOffsetX, m.hipY - m.thighLen - m.shinLen, 0);
      capsules.push({ a: hip, b: knee, r: m.legRadius * 1.12 + margin });
      capsules.push({ a: knee, b: ankle, r: m.legRadius * 0.9 + margin });
    }
  }

  const torsoTop = m.hipY + m.torsoHeight;
  const radiiAt = (y: number): [number, number] => {
    const t = THREE.MathUtils.clamp((y - m.hipY) / m.torsoHeight, 0, 1.045);
    if (t < 0.713) {
      // Conservative full-depth ellipse through hip/waist/chest (covers fat belly).
      const w = t < 0.45
        ? THREE.MathUtils.lerp(m.hipW, m.waistW, t / 0.45)
        : THREE.MathUtils.lerp(m.waistW, m.chestW, (t - 0.45) / 0.55);
      return [w + margin, m.torsoDepth + margin];
    }
    // Above the chest the body narrows through the shoulder shelf and trapezius;
    // follow those rings so cloth never collapses inside the yoke.
    const [rx, rz] = torsoRadiusProfile(m, t);
    return [rx + margin, rz + margin];
  };

  const v = new THREE.Vector3();
  const delta = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ap = new THREE.Vector3();
  const closest = new THREE.Vector3();

  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();

  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const position = object.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!position) return;
    const toRoot = inv.clone().multiply(object.matrixWorld);
    const toLocal = toRoot.clone().invert();

    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(toRoot);

      for (let pass = 0; pass < 2; pass++) {
        if (opts.torso && v.y > m.hipY - 0.03 && v.y < torsoTop + 0.03) {
          const [wx, wz] = radiiAt(v.y);
          const n = (v.x / wx) ** 2 + (v.z / wz) ** 2;
          if (n < 1 && n > 1e-8) {
            const s = 1 / Math.sqrt(n);
            v.x *= s;
            v.z *= s;
          }
        }
        for (const s of spheres) {
          delta.copy(v).sub(s.c);
          const d = delta.length();
          if (d < s.r) {
            if (d < 1e-6) delta.set(0, 0, 1); else delta.divideScalar(d);
            v.copy(s.c).addScaledVector(delta, s.r);
          }
        }
        for (const c of capsules) {
          ab.copy(c.b).sub(c.a);
          ap.copy(v).sub(c.a);
          const t = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1);
          closest.copy(c.a).addScaledVector(ab, t);
          delta.copy(v).sub(closest);
          const d = delta.length();
          if (d < c.r) {
            if (d < 1e-6) delta.set(0, 0, 1); else delta.divideScalar(d);
            v.copy(closest).addScaledVector(delta, c.r);
          }
        }
      }

      v.applyMatrix4(toLocal);
      position.setXYZ(i, v.x, v.y, v.z);
    }
    position.needsUpdate = true;
    object.geometry.computeVertexNormals();
    object.geometry.computeBoundingBox();
    object.geometry.computeBoundingSphere();
  });
}
