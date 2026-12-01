import * as THREE from 'three';
import { BodyMetrics } from '../anatomy/bodyMetrics';
import { CharacterConfig } from '../../types/character';
import { createTorsoGeometry } from '../geometry/torso';

export interface BodyFitOptions {
  /** Config that produced the body; required for the sculpted torso profile. */
  config?: CharacterConfig;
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
 * Radial height field of the actual sculpted torso.
 *
 * The old fit used a single hip→waist→chest ellipse, which ignored the chest
 * bust, the plus-size belly, the spine groove and the lat spread: cloth was
 * pinned to an ellipse smaller than the body, so skin poked through on the
 * chest and belly. Sampling the real torso loft (the same rings the body
 * surface uses) keeps the SDF honest for every body shape.
 */
export interface TorsoRadialProfile {
  yMin: number;
  yMax: number;
  rows: number;
  cols: number;
  radii: Float32Array;
  radiusAt(y: number, theta: number): number;
}

const profileCache = new Map<string, TorsoRadialProfile>();
const PROFILE_ROWS = 56;
const PROFILE_COLS = 72;

function profileKey(config: CharacterConfig, m: BodyMetrics): string {
  return [
    config.artStyle,
    config.body.age,
    m.torsoHeight,
    m.hipY,
    m.hipW,
    m.waistW,
    m.chestW,
    m.torsoDepth,
    m.neckRadius,
    config.body.musculature,
    config.body.bodyFat,
    config.body.torsoShape,
    config.body.gender,
    config.body.neckDefinition,
  ].join('|');
}

/** Sampled mean triangle edge length, used to size the cloth margin. */
function meanEdgeLength(geometry: THREE.BufferGeometry): number {
  const index = geometry.index;
  const position = geometry.attributes.position as THREE.BufferAttribute | undefined;
  if (!index || !position) return 0.02;
  const stride = Math.max(3, Math.floor(index.count / 600 / 3) * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let sum = 0;
  let count = 0;
  for (let i = 0; i + 2 < index.count; i += stride) {
    a.fromBufferAttribute(position, index.getX(i));
    for (let k = 1; k <= 2; k++) {
      b.fromBufferAttribute(position, index.getX(i + k));
      sum += a.distanceTo(b);
      count++;
    }
  }
  return count > 0 ? sum / count : 0.02;
}

/**
 * Builds a radial height-field profile directly from any existing BufferGeometry
 * (e.g., an already-sculpted torso clothing shell) so pockets, stripes, lapels,
 * and ribbed hems conform to the EXACT millimeter of the rendered garment.
 */
export function createRadialProfileFromGeometry(
  geometry: THREE.BufferGeometry
): TorsoRadialProfile {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new THREE.Box3();
  const yMin = box.min.y;
  const yMax = box.max.y;
  const radii = new Float32Array(PROFILE_ROWS * PROFILE_COLS);
  const position = geometry.attributes.position;
  const seen = new Uint8Array(PROFILE_ROWS * PROFILE_COLS);

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-5) continue;
    const row = Math.min(
      PROFILE_ROWS - 1,
      Math.max(0, Math.floor(((y - yMin) / Math.max(1e-5, yMax - yMin)) * PROFILE_ROWS))
    );
    const col = Math.min(
      PROFILE_COLS - 1,
      Math.max(0, Math.round(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * (PROFILE_COLS - 1)))
    );
    const index = row * PROFILE_COLS + col;
    if (r > radii[index]) radii[index] = r;
    seen[index] = 1;
  }

  // Fill empty bins via multi-pass neighbor averaging so coarse clothing meshes stay smooth.
  for (let pass = 0; pass < 3; pass++) {
    for (let row = 0; row < PROFILE_ROWS; row++) {
      for (let col = 0; col < PROFILE_COLS; col++) {
        const index = row * PROFILE_COLS + col;
        if (seen[index]) continue;
        let sum = 0;
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const r = row + dr;
            const c = (col + dc + PROFILE_COLS) % PROFILE_COLS;
            if (r < 0 || r >= PROFILE_ROWS) continue;
            const value = radii[r * PROFILE_COLS + c];
            if (value > 1e-5) {
              sum += value;
              count++;
            }
          }
        }
        if (count > 0) {
          radii[index] = sum / count;
          seen[index] = 1;
        }
      }
    }
  }
  for (let i = 0; i < radii.length; i++) {
    if (radii[i] <= 1e-5) radii[i] = 0.14;
  }

  return {
    yMin,
    yMax,
    rows: PROFILE_ROWS,
    cols: PROFILE_COLS,
    radii,
    radiusAt(y: number, theta: number): number {
      const rowF = THREE.MathUtils.clamp(
        ((y - yMin) / Math.max(1e-5, yMax - yMin)) * (PROFILE_ROWS - 1),
        0,
        PROFILE_ROWS - 1
      );
      const row0 = Math.floor(rowF);
      const row1 = Math.min(PROFILE_ROWS - 1, row0 + 1);
      const rowT = rowF - row0;
      const colF = ((theta + Math.PI) / (Math.PI * 2)) * (PROFILE_COLS - 1);
      const wrapped = ((colF % PROFILE_COLS) + PROFILE_COLS) % PROFILE_COLS;
      const col0 = Math.floor(wrapped);
      const col1 = (col0 + 1) % PROFILE_COLS;
      const colT = wrapped - col0;
      const a = radii[row0 * PROFILE_COLS + col0] * (1 - colT) + radii[row0 * PROFILE_COLS + col1] * colT;
      const b = radii[row1 * PROFILE_COLS + col0] * (1 - colT) + radii[row1 * PROFILE_COLS + col1] * colT;
      return a * (1 - rowT) + b * rowT;
    },
  };
}

export function createTorsoRadialProfile(
  config: CharacterConfig,
  m: BodyMetrics
): TorsoRadialProfile {
  const key = profileKey(config, m);
  const cached = profileCache.get(key);
  if (cached) return cached;

  const geometry = createTorsoGeometry({
    style: config.artStyle,
    polyDensity: config.materials.polyDensity,
    height: m.torsoHeight,
    chestW: m.chestW,
    waistW: m.waistW,
    hipW: m.hipW,
    depth: m.torsoDepth,
    neckRadius: m.neckRadius,
    musculature: config.body.musculature,
    bodyFat: config.body.bodyFat,
    torsoShape: config.body.torsoShape,
    gender: config.body.gender,
    age: config.body.age,
    bodyNeckHeight: m.neckHeight,
    bodyNeckDetail: config.body.neckDefinition,
    radialSegments: PROFILE_COLS,
  });
  geometry.translate(0, m.hipY, 0);
  const profile = createRadialProfileFromGeometry(geometry);
  geometry.dispose();

  if (profileCache.size > 12) profileCache.clear();
  profileCache.set(key, profile);
  return profile;
}

/**
 * Samples the exact front (+Z) or back (-Z) surface Z coordinate on the real sculpted
 * torso at world `y` and lateral offset `x`, plus an outward layer margin.
 * Guarantees pockets, buttons, lapels, ties, scarves, straps, and backpacks NEVER clip
 * into busts, pecs, or plus-size bellies!
 */
export function sampleTorsoSurfaceZ(
  profile: TorsoRadialProfile,
  worldY: number,
  x: number,
  margin: number,
  side: 'front' | 'back' = 'front'
): number {
  const y = THREE.MathUtils.clamp(worldY, profile.yMin, profile.yMax);
  // Exact polar search: for front (+Z), theta in [-PI/2, +PI/2] has monotonic X(theta) = sin(theta) * (r(theta) + margin).
  // For back (-Z), mirror theta' in [-PI/2, +PI/2] via theta = PI - theta' so sin(theta) = sin(theta') and cos(theta) = -cos(theta').
  const evalX = (t: number): number => {
    const theta = side === 'front' ? t : Math.PI - t;
    return Math.sin(theta) * (profile.radiusAt(y, theta) + margin);
  };
  const maxRightX = evalX(Math.PI * 0.48);
  const maxLeftX = evalX(-Math.PI * 0.48);
  const targetX = THREE.MathUtils.clamp(x, maxLeftX * 0.96, maxRightX * 0.96);

  let lo = -Math.PI * 0.48;
  let hi = Math.PI * 0.48;
  for (let iter = 0; iter < 12; iter++) {
    const mid = (lo + hi) * 0.5;
    if (evalX(mid) < targetX) lo = mid;
    else hi = mid;
  }
  const bestT = (lo + hi) * 0.5;
  const bestTheta = side === 'front' ? bestT : Math.PI - bestT;
  const r = profile.radiusAt(y, bestTheta) + margin;
  return Math.cos(bestTheta) * r;
}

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
  const torsoProfile =
    opts.torso && opts.config ? createTorsoRadialProfile(opts.config, m) : null;
  const spheres: Sphere[] = [];
  const capsules: Capsule[] = [];

  const fat = THREE.MathUtils.clamp(opts.config?.body.bodyFat ?? 0.25, 0, 1);
  const musc = THREE.MathUtils.clamp(opts.config?.body.musculature ?? 0.35, 0, 1);
  const definedMusc = musc * (1 - fat * 0.55);
  // True bare-body radii (effectiveMargin is applied once during SDF projection below!)
  const armFatMul = 1.02 + fat * 0.12 + definedMusc * 0.14;
  const legFatMul = 1.05 + fat * 0.12 + definedMusc * 0.08;

  if (opts.shoulders) {
    for (const side of [-1, 1] as const) {
      spheres.push({
        c: new THREE.Vector3(side * m.shoulderX * 0.94, m.shoulderY - m.armRadius * 0.14, 0),
        r: m.armRadius * (1.06 + definedMusc * 0.15 + fat * 0.08),
      });
    }
  }
  if (opts.arms) {
    for (const side of [-1, 1] as const) {
      const shoulder = new THREE.Vector3(side * m.shoulderX, m.shoulderY, 0);
      const elbow = new THREE.Vector3(side * m.shoulderX, m.shoulderY - m.upperArmLen, 0);
      const wrist = new THREE.Vector3(side * m.shoulderX, m.shoulderY - m.upperArmLen - m.forearmLen, 0);
      capsules.push({ a: shoulder, b: elbow, r: m.armRadius * armFatMul });
      capsules.push({ a: elbow, b: wrist, r: m.armRadius * (0.86 + fat * 0.08) });
    }
  }
  if (opts.legs) {
    for (const side of [-1, 1] as const) {
      const hip = new THREE.Vector3(side * m.hipOffsetX, m.hipY - m.legRadius * 0.58, 0);
      const knee = new THREE.Vector3(side * m.hipOffsetX, m.hipY - 0.01 - m.thighLen, 0);
      const ankle = new THREE.Vector3(side * m.hipOffsetX, m.hipY - 0.01 - m.thighLen - m.shinLen, 0);
      capsules.push({ a: hip, b: knee, r: m.legRadius * legFatMul });
      capsules.push({ a: knee, b: ankle, r: m.legRadius * (0.88 + fat * 0.08) });
    }
  }

  const torsoTop = m.hipY + m.torsoHeight;
  /**
   * Clearance blends back to a few millimetres at the neck opening. A garment
   * offset of 2 cm applied to the collar ring would widen the neckline by the
   * same amount and leave the collar floating inside the hole.
   */
  const marginAt = (y: number, base: number): number => {
    if (!opts.torso) return base;
    const k = THREE.MathUtils.smoothstep(y, torsoTop - 0.055, torsoTop + 0.02);
    return THREE.MathUtils.lerp(base, 0.006, k);
  };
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
  const blend = m.armRadius * 0.36;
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
      if (torsoProfile && p.y >= torsoProfile.yMin && p.y <= torsoProfile.yMax) {
        // Radial distance to the sculpted torso height field. Using the real
        // rings keeps the bust, belly, spine groove and lat spread outside the
        // cloth instead of hiding them behind a plain ellipse.
        const theta = Math.atan2(p.x, p.z);
        d = Math.hypot(p.x, p.z) - torsoProfile.radiusAt(p.y, theta);
      } else {
        const [rx, rz] = baseRadiiAt(p.y);
        const n = Math.hypot(p.x / rx, p.z / rz);
        d = (n - 1) * Math.min(rx, rz);
      }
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

    // Coarse triangles bridge across the body curvature: their chord cuts
    // inside the skin even when every vertex is on the offset surface. Grow the
    // margin by the local edge length so the cloth stays proud everywhere.
    const effectiveMargin = margin + Math.min(0.006, meanEdgeLength(object.geometry) * 0.3);

    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(toRoot);

      // Project onto the smooth body SDF + margin (Newton along the gradient).
      const vertexMargin = marginAt(v.y, effectiveMargin);
      for (let iter = 0; iter < 4; iter++) {
        const d = distance(v);
        if (d >= vertexMargin - 1e-6) break;
        gradient(v, g);
        v.addScaledVector(g, vertexMargin - d);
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
          const vertexMargin = marginAt(cur.y, effectiveMargin);
          for (let iter = 0; iter < 2; iter++) {
            const d = distance(cur);
            if (d >= vertexMargin - 1e-6) break;
            gradient(cur, g);
            cur.addScaledVector(g, vertexMargin - d);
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
