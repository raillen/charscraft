import * as THREE from 'three';
import { BodyMetrics } from '../anatomy/bodyMetrics';
import { CharacterConfig, TopStyleId } from '../../types/character';

interface TopProfile {
  chest: number;
  waist: number;
  hip: number;
  depth: number;
  flare: number;
  extend: number;
}

/**
 * Per-garment torso profiles. These are additive clearances applied to the
 * shared anatomical torso so a t-shirt, hoodie, jacket and coat read as
 * genuinely different silhouettes instead of the same loft with a different
 * color.
 */
const TOP_PROFILES: Record<TopStyleId, TopProfile> = {
  tshirt: { chest: 0.012, waist: 0.01, hip: 0.008, depth: 0.012, flare: 0.01, extend: 0 },
  shirt: { chest: 0.014, waist: 0.012, hip: 0.009, depth: 0.014, flare: 0.012, extend: 0 },
  tank: { chest: 0.008, waist: 0.007, hip: 0.006, depth: 0.008, flare: 0.006, extend: 0 },
  hoodie: { chest: 0.024, waist: 0.022, hip: 0.018, depth: 0.024, flare: 0.018, extend: 0.02 },
  jacket: { chest: 0.018, waist: 0.022, hip: 0.016, depth: 0.018, flare: 0.022, extend: 0 },
  coat: { chest: 0.022, waist: 0.026, hip: 0.03, depth: 0.022, flare: 0.06, extend: 0.14 },
  vest: { chest: 0.014, waist: 0.016, hip: 0.012, depth: 0.014, flare: 0.016, extend: 0 },
  sweater: { chest: 0.022, waist: 0.02, hip: 0.016, depth: 0.022, flare: 0.016, extend: 0.015 },
  sport_jersey: { chest: 0.016, waist: 0.014, hip: 0.012, depth: 0.016, flare: 0.014, extend: 0.01 },
  tunic: { chest: 0.018, waist: 0.02, hip: 0.024, depth: 0.018, flare: 0.05, extend: 0.14 },
  armor_chest: { chest: 0.036, waist: 0.032, hip: 0.024, depth: 0.036, flare: 0.012, extend: 0 },
  overall_top: { chest: 0.022, waist: 0.019, hip: 0.016, depth: 0.022, flare: 0.012, extend: 0.01 },
  dress: { chest: 0.016, waist: 0.014, hip: 0.016, depth: 0.016, flare: 0.05, extend: 0 },
  dress_long: { chest: 0.017, waist: 0.014, hip: 0.018, depth: 0.017, flare: 0.06, extend: 0 },
};

export interface TopSilhouette {
  chest: number;
  waist: number;
  hip: number;
  depth: number;
  hemFlare: number;
  bottomExtend: number;
}

/** Resolves the torso clearances for the selected top style. */
export function resolveTopSilhouette(
  config: CharacterConfig,
  metrics: BodyMetrics
): TopSilhouette {
  const profile = TOP_PROFILES[config.top.style];
  const fit = config.top.fit * 0.02;
  return {
    chest: profile.chest + fit,
    waist: profile.waist + fit,
    hip: profile.hip + fit,
    depth: profile.depth + fit,
    hemFlare: profile.flare,
    bottomExtend: metrics.torsoHeight * profile.extend,
  };
}

/**
 * Rest-pose Y where the sleeve ends. Body-arm triangles above this line are
 * hidden under the sleeve; the remaining forearm/wrist stays visible.
 */
export function resolveSleeveEndY(config: CharacterConfig, metrics: BodyMetrics): number | null {
  const factor =
    config.top.style === 'tank' || config.top.style === 'vest' ? 0 : config.top.sleeveLength;
  if (factor <= 0.05) return null;

  if (factor > 0.52) {
    const forearmFraction = Math.min(0.95, (factor - 0.5) * 1.98);
    return metrics.shoulderY - metrics.upperArmLen - metrics.forearmLen * forearmFraction;
  }

  const upperCovered = metrics.upperArmLen * Math.min(1.01, factor * 1.9);
  return metrics.shoulderY - upperCovered;
}

/** Skirt or unified one-piece dress length below hipY in metres. */
export function resolveSkirtLength(config: CharacterConfig, metrics: BodyMetrics): number {
  if (config.top.style === 'overall_top') {
    return 0;
  }
  if (config.top.style === 'dress_long') {
    return (metrics.thighLen + metrics.shinLen * 0.72) * THREE.MathUtils.clamp(config.bottom.length, 0.55, 1.0);
  }
  if (config.top.style === 'dress') {
    return (metrics.thighLen + metrics.shinLen * 0.14) * THREE.MathUtils.clamp(config.bottom.length, 0.50, 1.0);
  }
  const style = config.bottom.style;
  if (style === 'skirt_long') {
    return (metrics.thighLen + metrics.shinLen * 0.6) * config.bottom.length;
  }
  if (style === 'dress_skirt') {
    return (metrics.thighLen + metrics.shinLen * 0.34) * config.bottom.length;
  }
  if (style === 'skirt_short') {
    return metrics.thighLen * 0.84 * config.bottom.length;
  }
  return 0;
}

/** Rest-pose world Y of a skirt/dress hem, or null when neither skirt nor dress is active. */
export function resolveSkirtHemY(config: CharacterConfig, metrics: BodyMetrics): number | null {
  const length = resolveSkirtLength(config, metrics);
  return length > 0 ? metrics.hipY - length : null;
}

/** Rest-pose cutoff below which body legs may remain visible under the active garment. */
export function resolveBottomLegCutoff(
  config: CharacterConfig,
  metrics: BodyMetrics
): number | null {
  if (config.top.style === 'overall_top') {
    const shinFraction = Math.min(0.97, 0.92 * config.bottom.length);
    return metrics.hipY - metrics.thighLen - metrics.shinLen * shinFraction;
  }
  const skirtHem = resolveSkirtHemY(config, metrics);
  if (skirtHem !== null) return skirtHem;
  if (config.bottom.style === 'shorts') {
    return metrics.hipY - metrics.thighLen * 0.64 * config.bottom.length;
  }
  if (['pants', 'jeans', 'joggers', 'cargo_pants', 'overalls'].includes(config.bottom.style)) {
    const shinFraction = Math.min(0.97, 0.92 * config.bottom.length);
    return metrics.hipY - metrics.thighLen - metrics.shinLen * shinFraction;
  }
  return null;
}

/**
 * Cuts a real front opening into a closed torso shell.
 *
 * A jacket/coat/vest must not be a closed loft with a lapel on top: the front
 * triangles are removed so the inner shirt and the body are visible through the
 * opening. The cut tapers from narrow at the hem to wider at the chest, and the
 * open shell is rendered double-sided so the inside of the garment reads as
 * fabric rather than a hole.
 */
export function openFrontTorso(
  geometry: THREE.BufferGeometry,
  params: {
    height: number;
    chestW: number;
    openingScale: number;
    hemY?: number;
    neckY?: number;
  }
): THREE.BufferGeometry {
  if (!geometry.index) return geometry;
  const index = geometry.index;
  const position = geometry.attributes.position as THREE.BufferAttribute | undefined;
  if (!position) return geometry;
  const normalAttr = geometry.attributes.normal as THREE.BufferAttribute | undefined;
  const uvAttr = geometry.attributes.uv as THREE.BufferAttribute | undefined;

  const hemY = params.hemY ?? -0.02;
  const neckY = params.neckY ?? params.height * 0.96;
  const span = Math.max(0.001, neckY - hemY);

  const halfWidthAt = (y: number): number => {
    const normalizedY = THREE.MathUtils.clamp((y - hemY) / span, 0, 1);
    return params.chestW * params.openingScale * (0.78 + 0.36 * normalizedY);
  };

  interface ClipVert {
    x: number; y: number; z: number;
    nx: number; ny: number; nz: number;
    u: number; v: number;
  }

  const readVert = (idx: number): ClipVert => ({
    x: position.getX(idx),
    y: position.getY(idx),
    z: position.getZ(idx),
    nx: normalAttr ? normalAttr.getX(idx) : 0,
    ny: normalAttr ? normalAttr.getY(idx) : 0,
    nz: normalAttr ? normalAttr.getZ(idx) : 1,
    u: uvAttr ? uvAttr.getX(idx) : 0,
    v: uvAttr ? uvAttr.getY(idx) : 0,
  });

  const lerpVert = (a: ClipVert, b: ClipVert, t: number): ClipVert => {
    const nx = a.nx + (b.nx - a.nx) * t;
    const ny = a.ny + (b.ny - a.ny) * t;
    const nz = a.nz + (b.nz - a.nz) * t;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      nx: nx / nLen,
      ny: ny / nLen,
      nz: nz / nLen,
      u: a.u + (b.u - a.u) * t,
      v: a.v + (b.v - a.v) * t,
    };
  };

  // Clip a polygon against the half-space evalSigned(v) >= 0 (Sutherland-Hodgman)
  const clipPoly = (poly: ClipVert[], evalSigned: (v: ClipVert) => number): ClipVert[] => {
    if (poly.length === 0) return [];
    const out: ClipVert[] = [];
    for (let i = 0; i < poly.length; i++) {
      const curr = poly[i];
      const next = poly[(i + 1) % poly.length];
      const dCurr = evalSigned(curr);
      const dNext = evalSigned(next);
      const currIn = dCurr >= 0;
      const nextIn = dNext >= 0;
      if (currIn) out.push(curr);
      if (currIn !== nextIn) {
        const denom = dCurr - dNext;
        const t = Math.abs(denom) > 1e-7 ? THREE.MathUtils.clamp(dCurr / denom, 0, 1) : 0.5;
        out.push(lerpVert(curr, next, t));
      }
    }
    return out;
  };

  const outPos: number[] = [];
  const outNorm: number[] = [];
  const outUv: number[] = [];
  const outIdx: number[] = [];

  const pushTri = (v0: ClipVert, v1: ClipVert, v2: ClipVert) => {
    const base = outPos.length / 3;
    for (const v of [v0, v1, v2]) {
      outPos.push(v.x, v.y, v.z);
      if (normalAttr) outNorm.push(v.nx, v.ny, v.nz);
      if (uvAttr) outUv.push(v.u, v.v);
    }
    outIdx.push(base, base + 1, base + 2);
  };

  const emitPoly = (poly: ClipVert[]) => {
    for (let k = 1; k + 1 < poly.length; k++) {
      pushTri(poly[0], poly[k], poly[k + 1]);
    }
  };

  for (let i = 0; i < index.count; i += 3) {
    const va = readVert(index.getX(i));
    const vb = readVert(index.getX(i + 1));
    const vc = readVert(index.getX(i + 2));
    const cz = (va.z + vb.z + vc.z) / 3;
    const cy = (va.y + vb.y + vc.y) / 3;

    // Back faces and areas above neck/below hem stay untouched
    if (cz <= 0.01 || cy <= hemY || cy >= neckY) {
      pushTri(va, vb, vc);
      continue;
    }

    const tri = [va, vb, vc];
    const rightPoly = clipPoly(tri, (v) => v.x - halfWidthAt(v.y));
    const leftPoly = clipPoly(tri, (v) => -v.x - halfWidthAt(v.y));
    if (rightPoly.length >= 3) emitPoly(rightPoly);
    if (leftPoly.length >= 3) emitPoly(leftPoly);
  }

  if (outIdx.length === 0) return geometry;

  const clipped = new THREE.BufferGeometry();
  clipped.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (normalAttr) clipped.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
  if (uvAttr) clipped.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  clipped.setIndex(outIdx);
  if (!normalAttr) clipped.computeVertexNormals();
  clipped.computeBoundingSphere();
  clipped.computeBoundingBox();
  return clipped;
}

/**
 * Cuts real armholes into sleeveless shells so the deltoid passes through an open
 * edge instead of intersecting the cloth as a ragged seam. The cut volume sits
 * below the shoulder shelf so the strap over the trapezius stays intact.
 */
export function openSleevelessArmholes(
  geometry: THREE.BufferGeometry,
  params: { shoulderX: number; shoulderY: number; armRadius: number; hipY?: number; margin?: number }
): THREE.BufferGeometry {
  if (!geometry.index) return geometry;
  const position = geometry.attributes.position;
  if (!position) return geometry;
  const index = geometry.index;
  const margin = params.margin ?? 0.004;
  const radius = params.armRadius * 1.3 + margin;
  const centerY = params.shoulderY - (params.hipY ?? 0) - params.armRadius * 1.15;
  const kept: number[] = [];

  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    const cx = (position.getX(a) + position.getX(b) + position.getX(c)) / 3;
    const cy = (position.getY(a) + position.getY(b) + position.getY(c)) / 3;
    const cz = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3;
    const side = cx >= 0 ? 1 : -1;
    const dx = cx - side * params.shoulderX;
    const dy = cy - centerY;
    const insideArmhole = dx * dx + dy * dy + cz * cz < radius * radius;
    if (!insideArmhole) kept.push(a, b, c);
  }

  if (kept.length === 0) return geometry;
  const filtered = geometry.clone();
  filtered.setIndex(kept);

  // (iii) Clean the armhole boundary into a smooth loop: 1D relaxation along the
  // cut edge removes the triangle-step sawtooth without re-topologizing.
  const fpos = filtered.attributes.position as THREE.BufferAttribute;
  const edgeCount = new Map<string, number>();
  for (let i = 0; i < kept.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = kept[i + j];
      const b = kept[i + (j + 1) % 3];
      const key = a < b ? `${a}/${b}` : `${b}/${a}`;
      edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
    }
  }
  const boundaryAdj = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    const list = boundaryAdj.get(a);
    if (list) list.push(b);
    else boundaryAdj.set(a, [b]);
  };
  for (const [key, n] of edgeCount) {
    if (n !== 1) continue;
    const [a, b] = key.split('/').map(Number);
    link(a, b);
    link(b, a);
  }
  const visited = new Set<number>();
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (const start of boundaryAdj.keys()) {
    if (visited.has(start)) continue;
    const loop: number[] = [];
    let cur = start;
    let prev = -1;
    do {
      visited.add(cur);
      loop.push(cur);
      const next = (boundaryAdj.get(cur) ?? []).find((n) => n !== prev && !visited.has(n));
      prev = cur;
      if (next === undefined) break;
      cur = next;
    } while (cur !== start);
    if (loop.length < 4) continue;
    p.set(0, 0, 0);
    for (const id of loop) p.add(q.fromBufferAttribute(fpos, id));
    p.divideScalar(loop.length);
    const side = p.x >= 0 ? 1 : -1;
    const nearDeltoid =
      Math.hypot(p.x - side * params.shoulderX, p.y - centerY) < radius * 1.2 &&
      Math.abs(p.z) < radius;
    if (!nearDeltoid) continue;
    for (let pass = 0; pass < 3; pass++) {
      const snapshot = loop.map((id) => new THREE.Vector3().fromBufferAttribute(fpos, id));
      for (let i = 0; i < loop.length; i++) {
        const a = snapshot[(i - 1 + loop.length) % loop.length];
        const b = snapshot[(i + 1) % loop.length];
        q.copy(a).add(b).multiplyScalar(0.5);
        fpos.setXYZ(loop[i], q.x, q.y, q.z);
      }
    }
  }
  fpos.needsUpdate = true;
  filtered.computeBoundingSphere();
  filtered.computeBoundingBox();
  return filtered;
}
