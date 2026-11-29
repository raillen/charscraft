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
  /** Run edge-preserving Taubin relaxation after projection (default true). */
  relax?: boolean;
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
  const baseRadiiAt = (y: number): [number, number] => {
    const t = THREE.MathUtils.clamp((y - m.hipY) / m.torsoHeight, 0, 1.045);
    if (t < 0.713) {
      // Conservative full-depth ellipse through hip/waist/chest (covers fat belly).
      const w = t < 0.45
        ? THREE.MathUtils.lerp(m.hipW, m.waistW, t / 0.45)
        : THREE.MathUtils.lerp(m.waistW, m.chestW, (t - 0.45) / 0.55);
      return [w, m.torsoDepth];
    }
    // Above the chest the body narrows through the shoulder shelf and trapezius;
    // follow those rings so cloth never collapses inside the yoke.
    return torsoRadiusProfile(m, t);
  };

  // --- Smooth signed-distance field of the body (item i) ---
  // Primitives blended with a polynomial smooth-min so the offset surface is C1
  // across the armpit / shoulder / neck junctions instead of creasing.
  const BIG = 1e3;
  const blend = m.armRadius * 0.6;
  const smin = (a: number, b: number): number => {
    const h = THREE.MathUtils.clamp(0.5 + (0.5 * (b - a)) / blend, 0, 1);
    return b * (1 - h) + a * h - blend * h * (1 - h);
  };
  const sdCapsule = (p: THREE.Vector3, c: Capsule): number => {
    ab.copy(c.b).sub(c.a);
    ap.copy(p).sub(c.a);
    const t = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1);
    closest.copy(c.a).addScaledVector(ab, t);
    return p.distanceTo(closest) - c.r;
  };
  const distance = (p: THREE.Vector3): number => {
    let d = BIG;
    if (opts.torso && p.y > m.hipY - 0.03 && p.y < torsoTop + 0.03) {
      const [rx, rz] = baseRadiiAt(p.y);
      const n = Math.hypot(p.x / rx, p.z / rz);
      d = (n - 1) * Math.min(rx, rz);
    }
    for (const s of spheres) d = smin(d, p.distanceTo(s.c) - s.r);
    for (const c of capsules) d = smin(d, sdCapsule(p, c));
    return d;
  };
  const probe = new THREE.Vector3();
  const gradient = (p: THREE.Vector3, out: THREE.Vector3): void => {
    const e = 1e-4;
    probe.copy(p); probe.x += e; const dx = distance(probe);
    probe.copy(p); probe.x -= e; const dx2 = distance(probe);
    probe.copy(p); probe.y += e; const dy = distance(probe);
    probe.copy(p); probe.y -= e; const dy2 = distance(probe);
    probe.copy(p); probe.z += e; const dz = distance(probe);
    probe.copy(p); probe.z -= e; const dz2 = distance(probe);
    out.set(dx - dx2, dy - dy2, dz - dz2);
    if (out.lengthSq() < 1e-12) out.set(0, 0, 1); else out.normalize();
  };

  const v = new THREE.Vector3();
  const g = new THREE.Vector3();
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

      // Project onto the smooth body SDF + margin (Newton along the gradient).
      for (let iter = 0; iter < 4; iter++) {
        const d = distance(v);
        if (d >= margin - 1e-6) break;
        gradient(v, g);
        v.addScaledVector(g, margin - d);
      }

      v.applyMatrix4(toLocal);
      position.setXYZ(i, v.x, v.y, v.z);
    }

    // --- (ii) Edge-preserving relaxation (Taubin) ---
    // Smooth projection noise in the interior while pinning boundary loops
    // (neckline / armhole / hem / cuffs) so edges stay crisp; re-project against
    // the SDF so relaxation never pushes cloth back inside the body.
    const index = object.geometry.index;
    if (index && opts.relax !== false) {
      const count = position.count;
      const neighbors: number[][] = Array.from({ length: count }, () => []);
      const edgeCount = new Map<string, number>();
      for (let i = 0; i < index.count; i += 3) {
        for (let j = 0; j < 3; j++) {
          const a = index.getX(i + j);
          const b = index.getX(i + (j + 1) % 3);
          neighbors[a].push(b);
          neighbors[b].push(a);
          const key = a < b ? `${a}/${b}` : `${b}/${a}`;
          edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
        }
      }
      const pinned = new Uint8Array(count);
      for (const [key, n] of edgeCount) {
        if (n === 1) {
          const [a, b] = key.split('/').map(Number);
          pinned[a] = 1;
          pinned[b] = 1;
        }
      }
      const avg = new THREE.Vector3();
      const cur = new THREE.Vector3();
      for (const factor of [0.5, -0.53, 0.5, -0.53]) {
        for (let i = 0; i < count; i++) {
          if (pinned[i] || neighbors[i].length === 0) continue;
          avg.set(0, 0, 0);
          for (const n of neighbors[i]) avg.add(cur.fromBufferAttribute(position, n));
          avg.divideScalar(neighbors[i].length);
          cur.fromBufferAttribute(position, i);
          cur.lerp(avg, factor);
          cur.applyMatrix4(toRoot);
          for (let iter = 0; iter < 2; iter++) {
            const d = distance(cur);
            if (d >= margin - 1e-6) break;
            gradient(cur, g);
            cur.addScaledVector(g, margin - d);
          }
          cur.applyMatrix4(toLocal);
          position.setXYZ(i, cur.x, cur.y, cur.z);
        }
      }
    }

    position.needsUpdate = true;
    object.geometry.computeVertexNormals();
    object.geometry.computeBoundingBox();
    object.geometry.computeBoundingSphere();
  });
}
