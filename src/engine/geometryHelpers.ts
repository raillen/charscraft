import * as THREE from 'three';
import {
  ArtStyleId,
  EyeStyle,
  EyebrowStyle,
  GenderPresentation,
  HeadParams,
  TorsoShape,
} from '../types/character';
import { HeadSurfaceParams, deformHeadPoint } from './anatomy/faceSurface';
import { createConformingHairCapGeometry } from './hair/scalp';
import { createParallelTransportHairLockGeometry } from './hair/hairLocks';

/**
 * Returns radial segment count adapted to art style and polyDensity slider.
 */
export function getRadialSegments(style: ArtStyleId, polyDensity: number, base = 14): number {
  if (style === 'voxel') return 4;
  return Math.max(12, Math.round(base * 1.45 * polyDensity));
}

/**
 * Creates a crisp beveled / chamfered box for stylized hard-surface & craft accessories.
 * In Voxel mode, produces a sharp cubic block.
 */
export function createBeveledBox(
  w: number,
  h: number,
  d: number,
  bevel: number,
  style: ArtStyleId
): THREE.BufferGeometry {
  if (style === 'voxel' || bevel <= 0.001) {
    return new THREE.BoxGeometry(w, h, d);
  }
  const b = Math.min(bevel, w * 0.28, h * 0.28, d * 0.28);
  const bw = Math.max(0.006, w - b * 2);
  const bh = Math.max(0.006, h - b * 2);
  const bd = Math.max(0.006, d - b * 2);

  const shape = new THREE.Shape();
  const hw = bw / 2;
  const hh = bh / 2;
  const r = Math.min(b * 0.85, hw * 0.45, hh * 0.45);
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bd,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  xOffset?: number;
  zOffset?: number;
  squareness?: number; // 0 = ellipse, 1 = rounded square
  pleats?: number;     // optional sinusoidal pleat count around circumference
  pleatAmp?: number;   // optional radial pleat amplitude
  frontBulge?: number; // optional extra forward (+Z) anatomical/bust swell
  bustSplit?: number;  // optional gentle feminine dual-contour shaping on +Z
  backIndent?: number; // optional spine groove on -Z
}

export interface LoftOptions {
  /** Number of extra interpolated rings inserted between each adjacent pair of input rings (default 0). */
  axialSubdivisions?: number;
  /** When true (and axialSubdivisions > 0), uses Fritsch-Carlson monotonic cubic Hermite interpolation (no overshoot / negative radii). */
  smoothProfile?: boolean;
  /** Input ring indices that represent intentional hard profile creases (breaks normal & spline continuity). */
  hardRingIndices?: number[];
  /** Averages and normalizes vertex normals along the longitudinal UV seam (u=0 / u=1). Defaults to true. */
  smoothUvSeam?: boolean;
}

/**
 * Computes Fritsch-Carlson monotonic cubic Hermite tangents for a 1D sample array `vals`
 * over strictly increasing parameter knots `knots`. Guarantees zero overshoot between knots.
 */
function computeMonotonicTangents(knots: number[], vals: number[]): number[] {
  const n = vals.length;
  const tangents = new Array<number>(n).fill(0);
  if (n < 2) return tangents;

  const h = new Array<number>(n - 1);
  const delta = new Array<number>(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(1e-5, knots[i + 1] - knots[i]);
    delta[i] = (vals[i + 1] - vals[i]) / h[i];
  }

  tangents[0] = delta[0];
  tangents[n - 1] = delta[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      tangents[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }

  // Clamp tangents to prevent overshoot on steep transitions
  for (let i = 0; i < n - 1; i++) {
    const d = delta[i];
    if (Math.abs(d) < 1e-8) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const alpha = tangents[i] / d;
      const beta = tangents[i + 1] / d;
      const mag = Math.hypot(alpha, beta);
      if (mag > 3) {
        const tau = 3 / mag;
        tangents[i] = tau * alpha * d;
        tangents[i + 1] = tau * beta * d;
      }
    }
  }

  return tangents;
}

function evalHermite(
  t: number,
  h: number,
  v0: number,
  v1: number,
  m0: number,
  m1: number
): number {
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * v0 + h10 * h * m0 + h01 * v1 + h11 * h * m1;
}

/**
 * Expands a single smooth segment of LoftRings using monotonic cubic Hermite (or linear) interpolation.
 */
function subdivideLoftSegment(
  segRings: LoftRing[],
  axialSubdivisions: number,
  smoothProfile: boolean
): LoftRing[] {
  const n = segRings.length;
  if (n < 2 || axialSubdivisions <= 0) return segRings;

  const steps = axialSubdivisions + 1;
  const knots: number[] = [0];
  for (let i = 1; i < n; i++) {
    const dy = Math.abs(segRings[i].y - segRings[i - 1].y);
    knots.push(knots[i - 1] + Math.max(1e-4, dy));
  }

  const fieldNames = [
    'y',
    'rx',
    'rz',
    'xOffset',
    'zOffset',
    'squareness',
    'pleatAmp',
    'frontBulge',
    'bustSplit',
    'backIndent',
  ] as const;

  const series: Record<(typeof fieldNames)[number], number[]> = {
    y: segRings.map((r) => r.y),
    rx: segRings.map((r) => Math.max(1e-4, r.rx)),
    rz: segRings.map((r) => Math.max(1e-4, r.rz)),
    xOffset: segRings.map((r) => r.xOffset ?? 0),
    zOffset: segRings.map((r) => r.zOffset ?? 0),
    squareness: segRings.map((r) => r.squareness ?? 0),
    pleatAmp: segRings.map((r) => r.pleatAmp ?? 0),
    frontBulge: segRings.map((r) => r.frontBulge ?? 0),
    bustSplit: segRings.map((r) => r.bustSplit ?? 0),
    backIndent: segRings.map((r) => r.backIndent ?? 0),
  };

  const tangents = smoothProfile
    ? {
        y: computeMonotonicTangents(knots, series.y),
        rx: computeMonotonicTangents(knots, series.rx),
        rz: computeMonotonicTangents(knots, series.rz),
        xOffset: computeMonotonicTangents(knots, series.xOffset),
        zOffset: computeMonotonicTangents(knots, series.zOffset),
        squareness: computeMonotonicTangents(knots, series.squareness),
        pleatAmp: computeMonotonicTangents(knots, series.pleatAmp),
        frontBulge: computeMonotonicTangents(knots, series.frontBulge),
        bustSplit: computeMonotonicTangents(knots, series.bustSplit),
        backIndent: computeMonotonicTangents(knots, series.backIndent),
      }
    : null;

  const out: LoftRing[] = [];
  for (let i = 0; i < n - 1; i++) {
    const h = knots[i + 1] - knots[i];
    const startS = i === 0 ? 0 : 1;
    const pleats = segRings[i].pleats || segRings[i + 1].pleats || 0;

    for (let s = startS; s <= steps; s++) {
      if (s === 0) {
        out.push(segRings[i]);
        continue;
      }
      if (s === steps) {
        out.push(segRings[i + 1]);
        continue;
      }
      const t = s / steps;
      const sample = (key: (typeof fieldNames)[number]): number => {
        const v0 = series[key][i];
        const v1 = series[key][i + 1];
        if (!tangents) return THREE.MathUtils.lerp(v0, v1, t);
        const val = evalHermite(t, h, v0, v1, tangents[key][i], tangents[key][i + 1]);
        const lo = Math.min(v0, v1);
        const hi = Math.max(v0, v1);
        return THREE.MathUtils.clamp(val, lo, hi);
      };

      out.push({
        y: sample('y'),
        rx: Math.max(1e-4, sample('rx')),
        rz: Math.max(1e-4, sample('rz')),
        xOffset: sample('xOffset'),
        zOffset: sample('zOffset'),
        squareness: THREE.MathUtils.clamp(sample('squareness'), 0, 1),
        pleats,
        pleatAmp: Math.max(0, sample('pleatAmp')),
        frontBulge: sample('frontBulge'),
        bustSplit: sample('bustSplit'),
        backIndent: sample('backIndent'),
      });
    }
  }
  return out;
}

function sampleRingPoint(ring: LoftRing, theta: number): [number, number, number] {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const sq = THREE.MathUtils.clamp(ring.squareness ?? 0, 0, 1);
  const pleats = ring.pleats ?? 0;
  const pleatAmp = ring.pleatAmp ?? 0;
  const frontBulge = ring.frontBulge ?? 0;
  const bustSplit = ring.bustSplit ?? 0;
  const backIndent = ring.backIndent ?? 0;

  const exp = 1 - sq * 0.42;
  const sx = Math.sign(cosT) * Math.pow(Math.abs(cosT), exp);
  const sz = Math.sign(sinT) * Math.pow(Math.abs(sinT), exp);

  let radialMul = 1.0;
  if (pleats > 0 && pleatAmp > 0) {
    radialMul += Math.sin(theta * pleats) * pleatAmp;
  }

  const rx = Math.max(1e-4, ring.rx);
  const rz = Math.max(1e-4, ring.rz);
  const x = sx * rx * radialMul + (ring.xOffset ?? 0);
  let z = sz * rz * radialMul + (ring.zOffset ?? 0);

  if (sinT > 0) {
    if (frontBulge > 0) {
      z += frontBulge * Math.pow(sinT, 1.35);
    }
    if (bustSplit > 0) {
      const dual = Math.sin(Math.min(1, Math.abs(cosT) * 1.45) * Math.PI);
      const centerDip = Math.exp(-Math.pow(cosT * 3.8, 2));
      z += sinT * (dual * bustSplit - centerDip * bustSplit * 0.34);
    }
  } else if (backIndent > 0) {
    const spineMask = Math.exp(-Math.pow(cosT * 4.2, 2)) * Math.abs(sinT);
    z += spineMask * backIndent;
  }

  return [x, ring.y, z];
}

/**
 * Multi-ring sculpted lofted geometry supporting superellipse cross-sections,
 * Fritsch-Carlson monotonic cubic Hermite profile smoothing, hard crease rings,
 * separated cap normals, pleated skirts, anatomical contours, and seamless UV seam normals.
 */
export function createLoftGeometry(
  rings: LoftRing[],
  radialSegments: number,
  capBottom = true,
  capTop = true,
  options: LoftOptions = {}
): THREE.BufferGeometry {
  const segs = Math.max(4, radialSegments);
  const axialSubdivisions = Math.max(0, Math.floor(options.axialSubdivisions ?? 0));
  const smoothProfile = options.smoothProfile ?? false;
  const smoothUvSeam = options.smoothUvSeam ?? true;
  const hardSet = new Set(
    (options.hardRingIndices ?? []).filter((idx) => idx > 0 && idx < rings.length - 1)
  );

  // Split rings into smooth segments across explicit hard crease rings
  const rawSegments: LoftRing[][] = [];
  let currentSeg: LoftRing[] = [rings[0]];
  for (let i = 1; i < rings.length; i++) {
    currentSeg.push(rings[i]);
    if (hardSet.has(i)) {
      rawSegments.push(currentSeg);
      currentSeg = [rings[i]];
    }
  }
  if (currentSeg.length >= 2) {
    rawSegments.push(currentSeg);
  }

  const segments = rawSegments.map((seg) =>
    subdivideLoftSegment(seg, axialSubdivisions, smoothProfile)
  );

  const minY = rings[0].y;
  const maxY = rings[rings.length - 1].y;
  const spanY = Math.max(0.0001, maxY - minY);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = segs + 1;

  // Track vertex start offsets & ring counts for per-segment seam normal reconciliation
  const segMeta: Array<{ startVertex: number; ringCount: number }> = [];

  for (const segRings of segments) {
    const startVertex = positions.length / 3;
    const rc = segRings.length;
    segMeta.push({ startVertex, ringCount: rc });

    for (let r = 0; r < rc; r++) {
      const ring = segRings[r];
      const v = (ring.y - minY) / spanY;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const theta = u * Math.PI * 2;
        const [x, y, z] = sampleRingPoint(ring, theta);
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    for (let r = 0; r < rc - 1; r++) {
      for (let s = 0; s < segs; s++) {
        const a = startVertex + r * stride + s;
        const b = a + 1;
        const c = startVertex + (r + 1) * stride + s;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }
  }

  // Separate cap vertices so bottom/top caps keep pure flat normals without darkening side walls!
  const firstRing = segments[0][0];
  const lastSeg = segments[segments.length - 1];
  const lastRing = lastSeg[lastSeg.length - 1];

  if (capBottom && (firstRing.rx > 1e-4 || firstRing.rz > 1e-4)) {
    const centerIdx = positions.length / 3;
    positions.push(firstRing.xOffset ?? 0, firstRing.y, firstRing.zOffset ?? 0);
    uvs.push(0.5, 0);
    const rimStart = positions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const [x, y, z] = sampleRingPoint(firstRing, u * Math.PI * 2);
      positions.push(x, y, z);
      uvs.push(u, 0);
    }
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, rimStart + s, rimStart + s + 1);
    }
  }

  if (capTop && (lastRing.rx > 1e-4 || lastRing.rz > 1e-4)) {
    const centerIdx = positions.length / 3;
    positions.push(lastRing.xOffset ?? 0, lastRing.y, lastRing.zOffset ?? 0);
    uvs.push(0.5, 1);
    const rimStart = positions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const [x, y, z] = sampleRingPoint(lastRing, u * Math.PI * 2);
      positions.push(x, y, z);
      uvs.push(u, 1);
    }
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, rimStart + s + 1, rimStart + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  if (smoothUvSeam) {
    for (const meta of segMeta) {
      reconcileSeamNormals(geo, meta.ringCount, segs, meta.startVertex);
    }
  }
  return geo;
}

/**
 * Averages and normalizes vertex normals along the longitudinal UV seam (col = 0 and col = radialSegments)
 * of an indexed cylindrical/spherical grid so lighting and specular highlights wrap seamlessly without
 * affecting hard top/bottom cap vertices.
 */
export function reconcileSeamNormals(
  geo: THREE.BufferGeometry,
  ringCount: number,
  radialSegments: number,
  vertexOffset = 0
): void {
  const norm = geo.attributes.normal;
  if (!norm) return;
  const stride = radialSegments + 1;
  for (let r = 0; r < ringCount; r++) {
    const idx0 = vertexOffset + r * stride;
    const idx1 = vertexOffset + r * stride + radialSegments;
    if (idx1 >= norm.count) break;
    const nx = norm.getX(idx0) + norm.getX(idx1);
    const ny = norm.getY(idx0) + norm.getY(idx1);
    const nz = norm.getZ(idx0) + norm.getZ(idx1);
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(idx0, nx / len, ny / len, nz / len);
    norm.setXYZ(idx1, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
}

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
  const pecBump = isMasc ? musculature * 0.02 : musculature * 0.009;
  const bustAmt = isFem ? (isClothing ? depth * 0.16 : depth * 0.2) : 0;
  const waistTaper = isFem ? 0.95 : isMasc ? 1.0 : 0.97;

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
    // Sculpted waist hollow
    {
      y: height * 0.4,
      rx: waistW * shapeMul.waist * waistTaper,
      rz: depth * (isFem ? 0.82 : 0.87),
      zOffset: 0.002,
      squareness: sq * 0.65,
      backIndent: isClothing ? 0.003 : 0.01,
    },
    // Lower ribcage expansion
    {
      y: height * 0.57,
      rx: THREE.MathUtils.lerp(waistW * waistTaper, chestW, 0.64) * shapeMul.chest,
      rz: depth * 0.95 + pecBump * 0.3,
      zOffset: 0.007,
      squareness: sq * 0.78,
      frontBulge: bustAmt * 0.3,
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

  const segs = getRadialSegments(style, polyDensity, 16);
  return createLoftGeometry(rings, segs, true, true, {
    axialSubdivisions: 1,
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
    // Deep trapezius root flare
    { y: -0.055, rx: neckRadius * 1.52, rz: neckRadius * 1.34, zOffset: -0.005, squareness: 0.07 },
    // Clavicle collar transition
    { y: -0.008, rx: neckRadius * 1.15, rz: neckRadius * 1.08, zOffset: -0.002, squareness: 0.04 },
    // Graceful mid-neck curve
    { y: neckHeight * 0.5, rx: neckRadius * 0.92, rz: neckRadius * 0.95, zOffset: 0.002, squareness: 0.03 },
    // Jawline / skull-base socket embed
    { y: neckHeight + 0.062, rx: neckRadius * 1.04, rz: neckRadius * 1.06, zOffset: 0.005, squareness: 0.03 },
  ];

  return createLoftGeometry(rings, getRadialSegments(style, polyDensity, 12), true, true, {
    axialSubdivisions: 1,
    smoothProfile: true,
    smoothUvSeam: true,
  });
}

/**
 * Builds a single continuous anatomical limb segment with integrated hemispherical
 * joint caps at both ends and sculpted muscle tapering along the shaft — zero detached
 * glued spheres or sharp flat cuts at shoulders, elbows, hips, or knees!
 */
export function createLimbSegmentGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  length: number;
  topRadius: number;
  midRadius: number;
  bottomRadius: number;
  squareness?: number;
  capTopHemisphere?: boolean;
  capBottomHemisphere?: boolean;
  muscleProfile?: 'upperArm' | 'forearm' | 'thigh' | 'shin' | 'sleeve';
}): THREE.BufferGeometry {
  const {
    style,
    polyDensity,
    length,
    topRadius,
    midRadius,
    bottomRadius,
    squareness = 0.1,
    capTopHemisphere = true,
    capBottomHemisphere = true,
    muscleProfile = 'upperArm',
  } = params;

  if (style === 'voxel') {
    const w = (topRadius + bottomRadius) * 0.98;
    const geo = new THREE.BoxGeometry(w, length, w);
    geo.translate(0, -length * 0.5, 0);
    return geo;
  }

  const rings: LoftRing[] = [];
  const botCapR = bottomRadius * 0.86;

  // Tucked inner joint dome at bottom: stays flush with shaft wall at y=-length
  // and curves smoothly inside the mating shin/forearm so ZERO black horizontal seam band appears!
  if (capBottomHemisphere) {
    rings.push(
      { y: -length - botCapR * 0.52, rx: botCapR * 0.36, rz: botCapR * 0.36, squareness: 0 },
      { y: -length - botCapR * 0.26, rx: bottomRadius * 0.82, rz: bottomRadius * 0.82, squareness: squareness * 0.35 },
      { y: -length - 0.004, rx: bottomRadius * 0.985, rz: bottomRadius * 0.985, squareness: squareness * 0.8 },
      { y: -length + 0.012, rx: bottomRadius, rz: bottomRadius, squareness }
    );
  } else {
    rings.push({ y: -length, rx: bottomRadius, rz: bottomRadius, squareness });
  }

  // Sculpted anatomical muscle profile along shaft
  if (muscleProfile === 'shin') {
    rings.push(
      { y: -length * 0.78, rx: bottomRadius * 1.05, rz: bottomRadius * 1.08, zOffset: -bottomRadius * 0.04, squareness },
      { y: -length * 0.46, rx: midRadius * 1.02, rz: midRadius * 1.1, zOffset: -midRadius * 0.1, squareness },
      { y: -length * 0.16, rx: topRadius * 0.99, rz: topRadius * 1.02, zOffset: 0.003, squareness }
    );
  } else if (muscleProfile === 'thigh') {
    rings.push(
      { y: -length * 0.76, rx: THREE.MathUtils.lerp(bottomRadius, midRadius, 0.35), rz: THREE.MathUtils.lerp(bottomRadius, midRadius, 0.38), zOffset: 0.003, squareness },
      { y: -length * 0.42, rx: midRadius * 1.03, rz: midRadius * 1.06, zOffset: midRadius * 0.045, squareness },
      { y: -length * 0.12, rx: topRadius * 1.01, rz: topRadius * 1.04, zOffset: 0.002, squareness }
    );
  } else if (muscleProfile === 'forearm') {
    rings.push(
      { y: -length * 0.76, rx: bottomRadius * 1.08, rz: bottomRadius * 0.95, squareness },
      { y: -length * 0.38, rx: midRadius * 1.03, rz: midRadius * 1.0, zOffset: midRadius * 0.03, squareness },
      { y: -length * 0.12, rx: topRadius * 0.99, rz: topRadius * 0.99, squareness }
    );
  } else {
    // Upper arm / sleeve with organic deltoid fullness
    rings.push(
      { y: -length * 0.74, rx: THREE.MathUtils.lerp(bottomRadius, midRadius, 0.38), rz: THREE.MathUtils.lerp(bottomRadius, midRadius, 0.42), squareness },
      { y: -length * 0.38, rx: midRadius * 1.02, rz: midRadius * 1.04, zOffset: midRadius * 0.03, squareness },
      { y: -length * 0.1, rx: topRadius * 1.01, rz: topRadius * 1.03, squareness }
    );
  }

  // Smooth flush top joint cap: matches mating joint wall cleanly at y=0 and tucks inside parent bone!
  if (capTopHemisphere) {
    const isKneeOrElbowChild = muscleProfile === 'shin' || muscleProfile === 'forearm';
    const topCapR = topRadius * (isKneeOrElbowChild ? 0.84 : 0.82);
    rings.push(
      { y: -0.008, rx: topRadius, rz: topRadius, squareness: squareness * 0.7 },
      { y: 0.006, rx: topRadius * 0.98, rz: topRadius * 0.98, squareness: squareness * 0.5 },
      { y: topCapR * 0.28, rx: topCapR * 0.84, rz: topCapR * 0.84, squareness: squareness * 0.25 },
      { y: topCapR * 0.5, rx: topCapR * 0.42, rz: topCapR * 0.42, squareness: 0 }
    );
  } else {
    rings.push({ y: 0, rx: topRadius, rz: topRadius, squareness });
  }

  const segs = getRadialSegments(style, polyDensity, 12);
  return createLoftGeometry(rings, segs, true, true);
}

/**
 * Builds a monotonically parameterized, 100% fold-free sculpted cranial hair dome!
 * Each latitude row maps smoothly to an azimuth-dependent hairline (high across forehead,
 * dipping behind the ears, full down to the nape), with its lower margin curving smoothly
 * back INTO the skull so there is ZERO z-fighting and ZERO floating paper edge at temples!
 */
export function createSculptedHairCapGeometry(params: {
  radius: number;
  faceWidth: number;
  volume: number;
  hatScale: number;
  segments: number;
  sidePart: number;
  surfaceParams?: HeadSurfaceParams;
}): THREE.BufferGeometry {
  return createConformingHairCapGeometry(params);
}

/**
 * Builds a cohesive, lush sculpted bob / shoulder-length hair curtain shell wrapping
 * smoothly around the back and cheeks with a natural inward chin tuck (zero vertical slat gaps!).
 */
export function createSculptedBobShellGeometry(params: {
  radius: number;
  faceWidth: number;
  volume: number;
  drop: number;
  hatScale: number;
  segments: number;
  tuckTip: boolean;
}): THREE.BufferGeometry {
  const { radius, faceWidth, volume, drop, hatScale, segments, tuckTip } = params;
  const cols = Math.max(18, segments);
  const rows = 9;
  const cy = radius * 0.96;
  const baseR = radius * 1.09 * THREE.MathUtils.lerp(1.0, volume, 0.42) * hatScale;

  // Sweep from right temple (+0.34*PI from +Z) around back (PI) to left temple (-0.34*PI)
  const startTheta = Math.PI * 0.34;
  const endTheta = Math.PI * 1.66;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let rIdx = 0; rIdx <= rows; rIdx++) {
    const t = rIdx / rows; // 0 = crown blend, 1 = bottom tips
    const y = THREE.MathUtils.lerp(cy + radius * 0.54 * hatScale, cy - drop, t);

    // Outer hair silhouette flare & gentle inward bob curl at bottom
    const midSwell = Math.sin(t * Math.PI) * 0.14;
    const tipCurve = tuckTip ? -Math.pow(t, 2.2) * 0.15 : Math.pow(t, 1.5) * 0.08;
    const rFactor = 1.0 + midSwell + tipCurve;

    for (let cIdx = 0; cIdx <= cols; cIdx++) {
      const u = cIdx / cols;
      const theta = THREE.MathUtils.lerp(startTheta, endTheta, u);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Gently taper front face-framing edges inward into the temple so there's no harsh raw vertical wall
      const edgeT = Math.min(u, 1 - u);
      const edgeBlend = edgeT < 0.1 ? edgeT / 0.1 : 1.0;
      const edgeTuck = THREE.MathUtils.lerp(0.92, 1.0, edgeBlend);

      // Subtle scalloped lock waves along the bottom hem for painterly stylized richness
      const wave = Math.sin(u * Math.PI * 8) * radius * 0.03 * t;
      const hemScallop = Math.abs(Math.sin(u * Math.PI * 6)) * radius * 0.06 * t;

      const x = sinT * baseR * rFactor * edgeTuck * faceWidth + sinT * wave;
      const z = cosT * baseR * rFactor * edgeTuck * (cosT < 0 ? 1.06 : 1.0) - radius * 0.02 + cosT * wave;

      positions.push(x, y + hemScallop, z);
      uvs.push(u, 1 - t);
    }
  }

  const stride = cols + 1;
  for (let rIdx = 0; rIdx < rows; rIdx++) {
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const a = rIdx * stride + cIdx;
      const b = a + 1;
      const c = (rIdx + 1) * stride + cIdx;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an appealing stylized cartoon head with sculpted cranium, cheekbones,
 * orbital recesses, brow arch, integrated nasal bridge & lip cushion, refined chin/jawline,
 * and seam-safe front-centered UVs (seam cleanly hidden at -Z back of head).
 */
export function createSculptedHeadGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  radius: number;
  head: HeadParams;
  gender: GenderPresentation;
  eyes?: HeadSurfaceParams['eyes'];
}): THREE.BufferGeometry {
  const { style, polyDensity, radius, head, gender, eyes } = params;

  if (style === 'voxel') {
    const w = radius * 2.02 * head.faceWidth;
    const h = radius * 2.04 * head.chinLength;
    const d = radius * 1.98;
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h * 0.48, 0);
    return geo;
  }

  const widthSegs = Math.max(24, Math.round(28 * polyDensity));
  const heightSegs = Math.max(18, Math.round(22 * polyDensity));

  // phiStart = -PI/2 puts u=0.5 squarely on +Z (front face) and the UV seam at -Z (back of head)
  // so ZERO triangles wrap across u=0 <-> u=1!
  const geo = new THREE.SphereGeometry(radius, widthSegs, heightSegs, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  const out = new THREE.Vector3();
  const surfaceParams: HeadSurfaceParams = { style, radius, head, gender, eyes };

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / radius;
    const ny = pos.getY(i) / radius;
    const nz = pos.getZ(i) / radius;
    deformHeadPoint(nx, ny, nz, surfaceParams, out);
    pos.setXYZ(i, out.x, out.y, out.z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  reconcileSeamNormals(geo, heightSegs + 1, widthSegs);
  return geo;
}

/**
 * Builds an integrated stylized cartoon nose loft with flared nasal root that embeds
 * cleanly into the sculpted nasal bridge & philtrum (zero floating ball or sharp seam).
 * Local space: centered at mid-nose, +Z outward normal, +Y toward bridge, -Y toward philtrum.
 */
export function createSculptedNoseGeometry(
  noseStyle: string,
  noseSize: number,
  headRadius: number,
  style: ArtStyleId
): THREE.BufferGeometry {
  const s = noseSize * headRadius;
  if (style === 'voxel' || noseStyle === 'flat') {
    return new THREE.BoxGeometry(s * 0.16, s * 0.21, s * 0.13);
  }

  const width =
    noseStyle === 'wide'
      ? s * 0.148
      : noseStyle === 'pointed'
      ? s * 0.088
      : noseStyle === 'straight'
      ? s * 0.098
      : s * 0.106;
  const proj =
    noseStyle === 'pointed'
      ? s * 0.22
      : noseStyle === 'straight'
      ? s * 0.185
      : noseStyle === 'wide'
      ? s * 0.155
      : s * 0.145;
  const h = noseStyle === 'button' ? s * 0.22 : s * 0.31;
  const tipLift = noseStyle === 'button' ? h * 0.04 : noseStyle === 'pointed' ? -h * 0.02 : 0;

  // Embedded flared root on -Z smoothly merges with face surface; sculpted ridge & soft alae on +Z
  const rings: LoftRing[] = [
    { y: -h * 0.54, rx: width * 0.62, rz: proj * 0.24, zOffset: -proj * 0.42, squareness: 0.1 },
    { y: -h * 0.24, rx: width * 1.06, rz: proj * 0.66, zOffset: proj * 0.08, squareness: 0.16 },
    { y: -h * 0.04 + tipLift, rx: width * 0.82, rz: proj * 0.78, zOffset: proj * 0.2, squareness: 0.1 },
    { y: h * 0.26, rx: width * 0.52, rz: proj * 0.52, zOffset: -proj * 0.08, squareness: 0.14 },
    { y: h * 0.58, rx: width * 0.38, rz: proj * 0.24, zOffset: -proj * 0.44, squareness: 0.08 },
  ];

  return createLoftGeometry(rings, 12, true, true, {
    axialSubdivisions: 1,
    smoothProfile: true,
    smoothUvSeam: true,
  });
}

/**
 * Builds a fitted stylized 3D eye + contoured iris/pupil/catchlight + curved upper & lower eyelids
 * in local space around (0, 0, 0) with +Z outward along the orbital surface normal.
 */
export function createStylizedEyeGroup(params: {
  eyeStyle: EyeStyle;
  eyeRadius: number;
  side: -1 | 1;
  feminineLashes: boolean;
  upperLidDrop: number;
  upperLidTilt: number;
  lowerLidLift: number;
  scleraMat: THREE.Material;
  irisMat: THREE.Material;
  limbalMat: THREE.Material;
  pupilMat: THREE.Material;
  highlightMat: THREE.Material;
  lashMat: THREE.Material;
  lidSkinMat: THREE.Material;
}): THREE.Group {
  const {
    eyeStyle,
    eyeRadius: er,
    side,
    feminineLashes,
    upperLidDrop,
    upperLidTilt,
    lowerLidLift,
    scleraMat,
    irisMat,
    limbalMat,
    pupilMat,
    highlightMat,
    lashMat,
    lidSkinMat,
  } = params;

  const group = new THREE.Group();

  // Minimal / Button stylized bead eyes (Animal Crossing / cozy stylized look)
  if (eyeStyle === 'minimal' || eyeStyle === 'button') {
    const isButton = eyeStyle === 'button';
    const rx = er * (isButton ? 0.62 : 0.46);
    const ry = er * (isButton ? 0.62 : 0.74);
    const rz = er * 0.36;

    const beadGeo = new THREE.SphereGeometry(1, 12, 10);
    beadGeo.scale(rx, ry, rz);
    const bead = new THREE.Mesh(beadGeo, pupilMat);
    bead.userData.noOutline = true;
    group.add(bead);

    const specGeo = new THREE.SphereGeometry(er * (isButton ? 0.15 : 0.13), 8, 6);
    specGeo.scale(1, 1, 0.45);
    const spec = new THREE.Mesh(specGeo, highlightMat);
    spec.position.set(-rx * 0.28, ry * 0.32, rz * 0.92);
    spec.userData.noOutline = true;
    group.add(spec);

    if (feminineLashes) {
      const lashPts = [
        new THREE.Vector3(side * rx * 0.55, ry * 0.5, rz * 0.55),
        new THREE.Vector3(side * rx * 1.15, ry * 0.72, rz * 0.45),
        new THREE.Vector3(side * rx * 1.55, ry * 1.05, rz * 0.2),
      ];
      const lash = new THREE.Mesh(
        createHairLockGeometry(lashPts, er * 0.13, er * 0.03, 'highpoly', 0.85, 0.55),
        lashMat
      );
      lash.userData.noOutline = true;
      group.add(lash);
    }

    return group;
  }

  // Expressive / Anime / Large Cartoon / Half Closed / Determined almond eye
  const rx = er * (eyeStyle === 'large_cartoon' ? 1.06 : eyeStyle === 'anime' ? 1.02 : 0.96);
  const ry =
    er *
    (eyeStyle === 'large_cartoon'
      ? 1.12
      : eyeStyle === 'anime'
      ? 1.1
      : eyeStyle === 'half_closed'
      ? 0.84
      : eyeStyle === 'determined'
      ? 0.88
      : 0.94);
  const rz = er * 0.38;

  // 1. Curved almond sclera dome nestled cleanly inside the orbital socket
  const scleraGeo = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
  scleraGeo.rotateX(Math.PI / 2);
  scleraGeo.scale(rx, ry, rz);
  const sclera = new THREE.Mesh(scleraGeo, scleraMat);
  sclera.userData.noOutline = true;
  group.add(sclera);

  // 2. Appealing stylized iris & limbal ring (upper lid kisses top of iris — never startled bug-eyes!)
  const irisFrac =
    eyeStyle === 'anime'
      ? 0.8
      : eyeStyle === 'large_cartoon'
      ? 0.78
      : eyeStyle === 'determined'
      ? 0.72
      : 0.74;
  const limbalGeo = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.38);
  limbalGeo.rotateX(Math.PI / 2);
  limbalGeo.scale(rx * irisFrac * 1.04, ry * irisFrac * 1.08, rz * 1.03);
  const limbal = new THREE.Mesh(limbalGeo, limbalMat);
  limbal.position.set(0, ry * 0.01, rz * 0.018);
  limbal.userData.noOutline = true;
  group.add(limbal);

  const irisGeo = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.35);
  irisGeo.rotateX(Math.PI / 2);
  irisGeo.scale(rx * irisFrac * 0.92, ry * irisFrac * 0.96, rz * 1.055);
  const iris = new THREE.Mesh(irisGeo, irisMat);
  iris.position.set(0, ry * 0.01, rz * 0.028);
  iris.userData.noOutline = true;
  group.add(iris);

  // 3. Deep pupil cap
  const pupilGeo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.21);
  pupilGeo.rotateX(Math.PI / 2);
  pupilGeo.scale(rx * irisFrac * 0.56, ry * irisFrac * 0.6, rz * 1.085);
  const pupil = new THREE.Mesh(pupilGeo, pupilMat);
  pupil.position.set(0, ry * 0.01, rz * 0.036);
  pupil.userData.noOutline = true;
  group.add(pupil);

  // 4. Crisp dual catchlights sitting subtly proud of the cornea
  const spec1 = new THREE.Mesh(new THREE.SphereGeometry(er * 0.145, 7, 5), highlightMat);
  spec1.scale.set(1.08, 0.92, 0.28);
  spec1.position.set(-rx * 0.22, ry * 0.22, rz * 1.05);
  spec1.userData.noOutline = true;
  group.add(spec1);

  if (eyeStyle === 'anime' || eyeStyle === 'large_cartoon' || eyeStyle === 'expressive') {
    const spec2 = new THREE.Mesh(new THREE.SphereGeometry(er * 0.072, 6, 5), highlightMat);
    spec2.scale.set(1, 1, 0.28);
    spec2.position.set(rx * 0.19, -ry * 0.16, rz * 1.03);
    spec2.userData.noOutline = true;
    group.add(spec2);
  }

  // 5. Curved UPPER eyelid hood + tapered lash arch (rotates around local eye pivot!)
  // NOTE: After rotateX(+PI/2), y_new = -sin(phi)*sin(theta), so phi in [PI, 2*PI] maps cleanly to +Y (TOP)!
  const upperPivot = new THREE.Group();
  upperPivot.rotation.z = upperLidTilt;
  const clampedDrop = THREE.MathUtils.clamp(upperLidDrop, -0.22, 0.5);

  const lidStartAngle = THREE.MathUtils.clamp(0.46 - clampedDrop * 0.34, 0.18, 0.54);
  const lidSpanAngle = Math.max(0.12, 0.56 - lidStartAngle);
  const lidGeo = new THREE.SphereGeometry(
    1,
    12,
    6,
    Math.PI,
    Math.PI,
    Math.PI * lidStartAngle,
    Math.PI * lidSpanAngle
  );
  lidGeo.rotateX(Math.PI / 2);
  lidGeo.scale(rx * 1.07, ry * 1.08, rz * 1.16);
  const upperLid = new THREE.Mesh(lidGeo, lidSkinMat);
  upperLid.position.set(0, ry * (0.06 - clampedDrop * 0.28), rz * 0.02);
  upperLid.userData.noOutline = true;
  upperPivot.add(upperLid);

  // Sculpted upper lash rim hugging the upper eyelid margin
  const lashArchY = ry * (0.84 - clampedDrop * 0.68);
  const lashArchPts = [
    new THREE.Vector3(-side * rx * 0.94, ry * (0.14 - clampedDrop * 0.2), rz * 0.36),
    new THREE.Vector3(-side * rx * 0.42, lashArchY * 0.92, rz * 0.96),
    new THREE.Vector3(0, lashArchY * 1.04, rz * 1.12),
    new THREE.Vector3(side * rx * 0.54, lashArchY * 0.88, rz * 0.92),
    new THREE.Vector3(
      side * rx * (feminineLashes ? 1.18 : 1.0),
      ry * (feminineLashes ? 0.34 - clampedDrop * 0.18 : 0.1 - clampedDrop * 0.2),
      rz * (feminineLashes ? 0.48 : 0.38)
    ),
  ];
  const lashThick = er * (feminineLashes || eyeStyle === 'anime' ? 0.165 : 0.13);
  const upperLash = new THREE.Mesh(
    createHairLockGeometry(lashArchPts, lashThick, lashThick * 0.35, 'highpoly', 0.72, 0.5),
    lashMat
  );
  upperLash.userData.noOutline = true;
  upperPivot.add(upperLash);

  // Optional delicate outer lash flick for feminine/eyeliner presentation
  if (feminineLashes) {
    const wingPts = [
      new THREE.Vector3(side * rx * 0.84, ry * (0.18 - clampedDrop * 0.15), rz * 0.54),
      new THREE.Vector3(side * rx * 1.14, ry * (0.36 - clampedDrop * 0.12), rz * 0.42),
      new THREE.Vector3(side * rx * 1.32, ry * (0.56 - clampedDrop * 0.1), rz * 0.24),
    ];
    const wing = new THREE.Mesh(
      createHairLockGeometry(wingPts, er * 0.115, er * 0.025, 'highpoly', 0.65, 0.45),
      lashMat
    );
    wing.userData.noOutline = true;
    upperPivot.add(wing);
  }
  group.add(upperPivot);

  // 6. Subtle happy/playful cheek-squint lower-lid veil ONLY when smiling/playful (zero default eyebags!)
  if (lowerLidLift > 0.15) {
    const lowerSquintGeo = new THREE.SphereGeometry(
      1,
      10,
      5,
      0,
      Math.PI,
      Math.PI * (0.44 - lowerLidLift * 0.14),
      Math.PI * (0.14 + lowerLidLift * 0.14)
    );
    lowerSquintGeo.rotateX(Math.PI / 2);
    lowerSquintGeo.scale(rx * 1.04, ry * 1.04, rz * 1.1);
    const lowerSquint = new THREE.Mesh(lowerSquintGeo, lidSkinMat);
    lowerSquint.position.set(0, -ry * (0.1 - lowerLidLift * 0.12), rz * 0.01);
    lowerSquint.userData.noOutline = true;
    group.add(lowerSquint);
  }

  return group;
}

/**
 * Builds a sculpted stylized eyebrow in LOCAL space centered at (0, 0, 0), facing +Z,
 * curving cleanly backward along -Z at its tips to hug the brow arch.
 * Rotating the parent mesh/group around Z pivots around the eyebrow's own center!
 */
export function createLocalEyebrowGeometry(params: {
  eyebrowStyle: EyebrowStyle;
  width: number;
  thickness: number;
  side: -1 | 1;
  style: ArtStyleId;
  polyDensity: number;
}): THREE.BufferGeometry {
  const { eyebrowStyle, width, thickness, side, style, polyDensity } = params;
  const hw = width * 0.52;
  const arch =
    eyebrowStyle === 'arched'
      ? width * 0.16
      : eyebrowStyle === 'angry'
      ? width * 0.04
      : eyebrowStyle === 'worried'
      ? width * 0.06
      : width * 0.095;
  const thickMul =
    eyebrowStyle === 'thick' ? 1.38 : eyebrowStyle === 'thin' ? 0.62 : 1.0;

  // Inner point is toward -side, outer tail tapers gently toward +side
  const pts = [
    new THREE.Vector3(-side * hw * 0.92, -arch * 0.18, -width * 0.08),
    new THREE.Vector3(-side * hw * 0.28, arch * 0.68, width * 0.06),
    new THREE.Vector3(side * hw * 0.36, arch * 0.52, width * 0.04),
    new THREE.Vector3(side * hw * 1.02, -arch * 0.22, -width * 0.14),
  ];

  const baseW = width * 0.135 * thickness * thickMul;
  const tipW = baseW * 0.34;
  return createHairLockGeometry(pts, baseW, tipW, style, polyDensity, 0.52);
}

/**
 * Builds a low-relief sculpted 3D mouth in LOCAL space around (0, 0, 0) facing +Z
 * for `face.technique === 'geometry'`, conforming smoothly to the lip mound curvature.
 */
export function createLocalMouthGeometry(params: {
  width: number;
  smileCurve: number;
  openness: number;
  fullLips: boolean;
  lipMat: THREE.Material;
  cavityMat: THREE.Material;
  teethMat: THREE.Material;
}): THREE.Group {
  const { width, smileCurve, openness, fullLips, lipMat, cavityMat, teethMat } = params;
  const group = new THREE.Group();
  const hw = width * 0.5;
  const cornerY = smileCurve * width * 0.14;
  const zCurve = -width * 0.14;

  // Upper lip curve
  const upperPts = [
    new THREE.Vector3(-hw, cornerY, zCurve),
    new THREE.Vector3(-hw * 0.35, width * (openness > 0.15 ? 0.09 : 0.045), width * 0.03),
    new THREE.Vector3(0, width * (openness > 0.15 ? 0.07 : 0.025), width * 0.045),
    new THREE.Vector3(hw * 0.35, width * (openness > 0.15 ? 0.09 : 0.045), width * 0.03),
    new THREE.Vector3(hw, cornerY, zCurve),
  ];
  const lipThickness = width * (fullLips ? 0.095 : 0.062);
  const upperLip = new THREE.Mesh(
    createHairLockGeometry(upperPts, lipThickness, lipThickness * 0.45, 'highpoly', 0.9, 0.55),
    lipMat
  );
  upperLip.userData.noOutline = true;
  group.add(upperLip);

  // Lower lip curve
  const lowerDrop = -width * (0.045 + openness * 0.24);
  const lowerPts = [
    new THREE.Vector3(-hw * 0.92, cornerY - width * 0.015, zCurve),
    new THREE.Vector3(-hw * 0.32, lowerDrop, width * 0.03),
    new THREE.Vector3(0, lowerDrop * 1.12, width * 0.045),
    new THREE.Vector3(hw * 0.32, lowerDrop, width * 0.03),
    new THREE.Vector3(hw * 0.92, cornerY - width * 0.015, zCurve),
  ];
  const lowerLip = new THREE.Mesh(
    createHairLockGeometry(lowerPts, lipThickness * 1.05, lipThickness * 0.45, 'highpoly', 0.9, 0.55),
    lipMat
  );
  lowerLip.userData.noOutline = true;
  group.add(lowerLip);

  if (openness > 0.22) {
    const cavityGeo = new THREE.SphereGeometry(1, 12, 8);
    cavityGeo.scale(hw * 0.72, width * (0.06 + openness * 0.14), width * 0.05);
    const cavity = new THREE.Mesh(cavityGeo, cavityMat);
    cavity.position.set(0, (cornerY + lowerDrop) * 0.42, width * 0.01);
    cavity.userData.noOutline = true;
    group.add(cavity);

    if (smileCurve >= -0.7 && openness < 0.85) {
      const teethGeo = new THREE.BoxGeometry(hw * 1.1, width * 0.075, width * 0.04);
      const teeth = new THREE.Mesh(teethGeo, teethMat);
      teeth.position.set(0, width * 0.01, width * 0.025);
      teeth.userData.noOutline = true;
      group.add(teeth);
    }
  }

  return group;
}


/**
 * Builds a contoured curved outer-helix cartoon ear (extruded organic C-ear silhouette
 * with smooth bevels, not a flat rectangle!).
 */
export function createSculptedEarGeometry(
  earStyle: string,
  earSize: number,
  headRadius: number,
  side: -1 | 1,
  style: ArtStyleId
): THREE.BufferGeometry {
  const s = earSize * headRadius;
  if (style === 'voxel') {
    return new THREE.BoxGeometry(s * 0.16, s * 0.32, s * 0.2);
  }

  const h = earStyle === 'large' ? s * 0.44 : earStyle === 'minimal' ? s * 0.26 : s * 0.34;
  const w = earStyle === 'pointed' ? s * 0.36 : earStyle === 'large' ? s * 0.26 : s * 0.2;

  const shape = new THREE.Shape();
  if (earStyle === 'pointed') {
    // Stylized elf / fantasy pointed ear silhouette
    shape.moveTo(0, -h * 0.45);
    shape.quadraticCurveTo(w * 0.45, -h * 0.42, w * 1.15, h * 0.48);
    shape.quadraticCurveTo(w * 0.45, h * 0.55, 0, h * 0.32);
    shape.closePath();
  } else {
    // Organic rounded human ear with full upper helix & gentle lower lobe
    shape.moveTo(0, -h * 0.48);
    shape.bezierCurveTo(w * 0.72, -h * 0.54, w * 0.92, -h * 0.1, w * 0.98, h * 0.16);
    shape.bezierCurveTo(w * 1.02, h * 0.52, w * 0.45, h * 0.58, 0, h * 0.38);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: s * 0.06,
    bevelEnabled: true,
    bevelThickness: s * 0.032,
    bevelSize: s * 0.025,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  if (side < 0) {
    geo.scale(-1, 1, 1);
    // Flip winding after negative X scale so normals stay outward
    const idx = geo.index;
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const tmp = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, tmp);
      }
      idx.needsUpdate = true;
    } else {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = p.array[(i + 1) * 3 + k];
          (p.array as Float32Array)[(i + 1) * 3 + k] = p.array[(i + 2) * 3 + k];
          (p.array as Float32Array)[(i + 2) * 3 + k] = a;
        }
      }
      p.needsUpdate = true;
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a genuinely sculpted stylized cartoon hand that transitions cleanly from the wrist
 * into a contoured palm, 2-segment opposable thumb, and 4 softly curled tapered fingers!
 */
export function createHandGroup(
  size: number,
  wristRadius: number,
  side: -1 | 1,
  style: ArtStyleId,
  material: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  if (style === 'voxel') {
    const palm = new THREE.Mesh(
      new THREE.BoxGeometry(size * 0.78, size * 0.92, size * 0.56),
      material
    );
    palm.position.set(0, -size * 0.44, 0.005);
    palm.castShadow = true;
    palm.receiveShadow = true;
    group.add(palm);

    const thumb = new THREE.Mesh(
      new THREE.BoxGeometry(size * 0.28, size * 0.42, size * 0.28),
      material
    );
    thumb.position.set(-side * size * 0.44, -size * 0.42, size * 0.14);
    thumb.castShadow = true;
    group.add(thumb);
    return group;
  }

  // Sculpted wrist-to-knuckles palm loft (seamlessly matches forearm wristRadius!)
  const palmLen = size * 0.88;
  const palmRings: LoftRing[] = [
    { y: -palmLen, rx: size * 0.42, rz: size * 0.17, zOffset: size * 0.02, squareness: 0.35 },
    { y: -palmLen * 0.55, rx: size * 0.44, rz: size * 0.21, zOffset: size * 0.015, squareness: 0.28 },
    { y: -palmLen * 0.14, rx: Math.max(wristRadius * 0.96, size * 0.31), rz: Math.max(wristRadius * 0.84, size * 0.21), squareness: 0.14 },
    { y: wristRadius * 0.42, rx: wristRadius * 0.88, rz: wristRadius * 0.84, squareness: 0.05 },
  ];
  const palm = new THREE.Mesh(createLoftGeometry(palmRings, 12, true, true), material);
  palm.castShadow = true;
  palm.receiveShadow = true;
  group.add(palm);

  // 4 individually sculpted tapered fingers (index, middle, ring, pinky) in a graceful relaxed curl
  const fingerSpecs = [
    { xFrac: -0.66, len: size * 0.56, rad: size * 0.102, curl: 0.24, splay: -0.05 },
    { xFrac: -0.22, len: size * 0.62, rad: size * 0.105, curl: 0.3, splay: -0.01 },
    { xFrac: 0.22, len: size * 0.57, rad: size * 0.1, curl: 0.36, splay: 0.03 },
    { xFrac: 0.64, len: size * 0.45, rad: size * 0.088, curl: 0.42, splay: 0.07 },
  ];

  for (const f of fingerSpecs) {
    const fx = side * f.xFrac * size * 0.48;
    const fBase = new THREE.Group();
    fBase.position.set(fx, -palmLen * 0.92, size * 0.02);
    fBase.rotation.x = f.curl;
    fBase.rotation.z = side * f.splay;

    const fGeo = createLimbSegmentGeometry({
      style,
      polyDensity: 0.75,
      length: f.len,
      topRadius: f.rad,
      midRadius: f.rad * 0.92,
      bottomRadius: f.rad * 0.72,
      squareness: 0.08,
      capTopHemisphere: true,
      capBottomHemisphere: true,
    });
    const fMesh = new THREE.Mesh(fGeo, material);
    fMesh.castShadow = true;
    fBase.add(fMesh);
    group.add(fBase);
  }

  // Opposable sculpted thumb emerging smoothly from the thumb pad (thenar eminence)
  const thumbGroup = new THREE.Group();
  thumbGroup.position.set(-side * size * 0.34, -palmLen * 0.42, size * 0.1);
  thumbGroup.rotation.z = -side * 0.62;
  thumbGroup.rotation.x = 0.42;
  thumbGroup.rotation.y = side * 0.35;

  const thumbGeo = createLimbSegmentGeometry({
    style,
    polyDensity: 0.75,
    length: size * 0.52,
    topRadius: size * 0.125,
    midRadius: size * 0.112,
    bottomRadius: size * 0.088,
    squareness: 0.08,
    capTopHemisphere: true,
    capBottomHemisphere: true,
  });
  const thumbMesh = new THREE.Mesh(thumbGeo, material);
  thumbMesh.castShadow = true;
  thumbGroup.add(thumbMesh);
  group.add(thumbGroup);

  // Rotate hand into natural anatomical rest orientation (palms facing medially toward thighs, thumbs forward!)
  group.rotation.y = side * Math.PI * 0.42;

  return group;
}

/**
 * Builds a sculptural flattened crescent/ribbon hair lock swept along a CatmullRomCurve3!
 * Unlike round TubeGeometry sausages, ribbon locks have a crisp arched lens profile
 * (wide & softly ridged outside, slightly concave inside, tapering cleanly to a styled tip).
 */
export function createHairLockGeometry(
  points: THREE.Vector3[],
  baseWidth: number,
  tipWidth: number,
  style: ArtStyleId,
  polyDensity: number,
  thicknessRatio = 0.48
): THREE.BufferGeometry {
  return createParallelTransportHairLockGeometry({
    points,
    baseWidth,
    tipWidth,
    style,
    polyDensity,
    thicknessRatio,
    rootTaper: 0.12,
  });
}

/**
 * Helper to create an anatomical contoured shoe footprint shape (narrower heel, curved midfoot, rounded toe).
 */
function createFootprintShape(width: number, length: number): THREE.Shape {
  const hw = width * 0.5;
  const heelW = hw * 0.78;
  const toeW = hw * 1.04;
  const zBack = -length * 0.3;
  const zMid = length * 0.14;
  const zFront = length * 0.7;

  const s = new THREE.Shape();
  s.moveTo(0, zBack);
  s.bezierCurveTo(heelW, zBack, heelW * 1.06, zBack + length * 0.2, hw * 0.92, zMid);
  s.bezierCurveTo(toeW * 1.05, zMid + length * 0.25, toeW * 0.98, zFront - length * 0.04, 0, zFront);
  s.bezierCurveTo(-toeW * 0.98, zFront - length * 0.04, -toeW * 1.05, zMid + length * 0.25, -hw * 0.92, zMid);
  s.bezierCurveTo(-heelW * 1.06, zBack + length * 0.2, -heelW, zBack, 0, zBack);
  return s;
}

/**
 * Builds a high-craft sculpted shoe, boot, sandal, or anatomical barefoot mesh whose
 * bottom rests cleanly at `y = -totalHeight` relative to the ankle bone pivot.
 */
export function createShoeSilhouette(params: {
  style: ArtStyleId;
  shoeType: string;
  footSize: number;
  soleHeight: number;
  ankleRadius: number;
  laces: boolean;
  primaryMat: THREE.Material;
  secondaryMat: THREE.Material;
  soleMat: THREE.Material;
  skinMat?: THREE.Material;
}): { group: THREE.Group; totalHeight: number } {
  const {
    style,
    shoeType,
    footSize,
    soleHeight,
    ankleRadius,
    laces,
    primaryMat,
    secondaryMat,
    soleMat,
    skinMat,
  } = params;
  const group = new THREE.Group();
  const s = footSize;

  // Barefoot sculpted anatomical foot
  if (shoeType === 'barefoot') {
    const footH = 0.056 * s;
    const mat = skinMat ?? primaryMat;
    if (style === 'voxel') {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, footH, 0.21 * s), mat);
      f.position.set(0, -footH * 0.5, 0.045 * s);
      f.castShadow = true;
      group.add(f);
      return { group, totalHeight: footH };
    }
    const shape = createFootprintShape(0.1 * s, 0.22 * s);
    const footGeo = new THREE.ExtrudeGeometry(shape, {
      depth: footH * 0.52,
      bevelEnabled: true,
      bevelThickness: footH * 0.24,
      bevelSize: 0.012 * s,
      bevelSegments: 3,
      curveSegments: 10,
    });
    footGeo.rotateX(Math.PI / 2);
    footGeo.translate(0, -footH * 0.24, 0);
    footGeo.computeVertexNormals();
    const footMesh = new THREE.Mesh(footGeo, mat);
    footMesh.castShadow = true;
    footMesh.receiveShadow = true;
    group.add(footMesh);

    const ankleCap = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -footH * 0.55, rx: ankleRadius * 1.15, rz: ankleRadius * 1.25 },
          { y: 0.015, rx: ankleRadius * 0.98, rz: ankleRadius * 0.98 },
        ],
        10,
        true,
        true
      ),
      mat
    );
    group.add(ankleCap);
    return { group, totalHeight: footH };
  }

  const soleH = 0.036 * soleHeight;
  const collarTopY =
    shoeType === 'boots' || shoeType === 'combat_boots'
      ? 0.145
      : shoeType === 'high_tops'
      ? 0.085
      : shoeType === 'sandals'
      ? -0.008
      : 0.025;
  const upperDrop = 0.068 * s;
  const totalHeight = upperDrop + soleH;

  if (style === 'voxel') {
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.122 * s, soleH, 0.25 * s), soleMat);
    sole.position.set(0, -upperDrop - soleH * 0.5, 0.05 * s);
    sole.castShadow = true;
    group.add(sole);

    if (shoeType === 'sandals') {
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.022, 0.055 * s), primaryMat);
      s1.position.set(0, -upperDrop + 0.018, 0.095 * s);
      group.add(s1);
      const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.024, 0.045 * s), secondaryMat);
      s2.position.set(0, -upperDrop + 0.032, 0.01 * s);
      group.add(s2);
      return { group, totalHeight };
    }

    const shaftH = Math.max(upperDrop, upperDrop + collarTopY);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.114 * s, shaftH, 0.135 * s), primaryMat);
    shaft.position.set(0, -upperDrop + shaftH * 0.5, -0.005 * s);
    shaft.castShadow = true;
    group.add(shaft);

    const toe = new THREE.Mesh(new THREE.BoxGeometry(0.112 * s, upperDrop * 0.82, 0.13 * s), primaryMat);
    toe.position.set(0, -upperDrop + upperDrop * 0.41, 0.105 * s);
    toe.castShadow = true;
    group.add(toe);
    return { group, totalHeight };
  }

  // Contoured anatomical outsole (extruded curved shoe footprint!)
  const soleShape = createFootprintShape(0.116 * s, 0.252 * s);
  const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: Math.max(0.01, soleH * 0.64),
    bevelEnabled: true,
    bevelThickness: soleH * 0.18,
    bevelSize: 0.006 * s,
    bevelSegments: 2,
    curveSegments: 12,
  });
  soleGeo.rotateX(Math.PI / 2);
  soleGeo.translate(0, -upperDrop - soleH * 0.18, 0);
  soleGeo.computeVertexNormals();
  const soleMesh = new THREE.Mesh(soleGeo, soleMat);
  soleMesh.castShadow = true;
  soleMesh.receiveShadow = true;
  group.add(soleMesh);

  // Subtle midsole contrast welt / foxing band for sneakers & combat boots
  if (shoeType === 'sneakers' || shoeType === 'high_tops' || shoeType === 'combat_boots') {
    const weltGeo = new THREE.ExtrudeGeometry(createFootprintShape(0.118 * s, 0.254 * s), {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.002,
      bevelSegments: 1,
      curveSegments: 10,
    });
    weltGeo.rotateX(Math.PI / 2);
    weltGeo.translate(0, -upperDrop + 0.004, 0);
    const welt = new THREE.Mesh(weltGeo, shoeType === 'combat_boots' ? secondaryMat : soleMat);
    group.add(welt);
  }

  if (shoeType === 'sandals') {
    // Sculpted bare foot resting on sandal footbed + curved front & ankle straps!
    const mat = skinMat ?? primaryMat;
    const footShape = createFootprintShape(0.098 * s, 0.22 * s);
    const footGeo = new THREE.ExtrudeGeometry(footShape, {
      depth: upperDrop * 0.45,
      bevelEnabled: true,
      bevelThickness: upperDrop * 0.2,
      bevelSize: 0.01 * s,
      bevelSegments: 2,
      curveSegments: 10,
    });
    footGeo.rotateX(Math.PI / 2);
    footGeo.translate(0, -upperDrop * 0.34, 0);
    const footMesh = new THREE.Mesh(footGeo, mat);
    footMesh.castShadow = true;
    group.add(footMesh);

    const strapFront = new THREE.Mesh(
      new THREE.TorusGeometry(0.056 * s, 0.012 * s, 8, 16, Math.PI),
      primaryMat
    );
    strapFront.position.set(0, -upperDrop + 0.02, 0.095 * s);
    strapFront.scale.set(1.02, 0.72, 1.35);
    group.add(strapFront);

    const strapAnkle = new THREE.Mesh(
      new THREE.TorusGeometry(ankleRadius * 1.18, 0.011 * s, 8, 16),
      secondaryMat
    );
    strapAnkle.rotation.x = Math.PI / 2;
    strapAnkle.position.set(0, 0.006, 0);
    group.add(strapAnkle);
    return { group, totalHeight };
  }

  // Sculpted Upper / Vamp loft from footbed up to ankle collar (follows foot contour!)
  const vampShape = createFootprintShape(0.106 * s, 0.236 * s);
  const vampGeo = new THREE.ExtrudeGeometry(vampShape, {
    depth: upperDrop * 0.56,
    bevelEnabled: true,
    bevelThickness: upperDrop * 0.26,
    bevelSize: 0.014 * s,
    bevelSegments: 3,
    curveSegments: 12,
  });
  vampGeo.rotateX(Math.PI / 2);
  vampGeo.translate(0, -upperDrop * 0.22, 0);
  // Gently slope the toe vamp downward toward the front (+Z) for realistic shoe profile!
  const vPos = vampGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const vy = vPos.getY(i);
    const vz = vPos.getZ(i);
    if (vz > 0.04 * s && vy > -upperDrop * 0.72) {
      const slopeT = THREE.MathUtils.clamp((vz - 0.04 * s) / (0.14 * s), 0, 1);
      vPos.setY(i, vy - slopeT * upperDrop * 0.36);
    }
  }
  vPos.needsUpdate = true;
  vampGeo.computeVertexNormals();
  const vampMesh = new THREE.Mesh(vampGeo, primaryMat);
  vampMesh.castShadow = true;
  vampMesh.receiveShadow = true;
  group.add(vampMesh);

  // Sculpted ankle shaft / quarter cleanly hugging the lower shin (zero gap around ankle!)
  const shaftTopR = Math.max(ankleRadius * 1.18, 0.048 * s);
  const shaftBotR = Math.max(ankleRadius * 1.28, 0.056 * s);
  const shaftRings: LoftRing[] = [
    { y: -upperDrop * 0.65, rx: shaftBotR, rz: shaftBotR * 1.18, zOffset: 0.012 * s, squareness: 0.12 },
    { y: 0.0, rx: shaftTopR * 1.04, rz: shaftTopR * 1.1, zOffset: 0.004 * s, squareness: 0.08 },
    { y: collarTopY, rx: shaftTopR * (shoeType === 'boots' ? 1.1 : 1.02), rz: shaftTopR * (shoeType === 'boots' ? 1.12 : 1.04), squareness: 0.06 },
  ];
  const shaftMesh = new THREE.Mesh(createLoftGeometry(shaftRings, 14, true, true), primaryMat);
  shaftMesh.castShadow = true;
  shaftMesh.receiveShadow = true;
  group.add(shaftMesh);

  // Padded rolled ankle collar ring
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(shaftTopR * (shoeType === 'boots' ? 1.08 : 1.02), 0.013 * s, 8, 16),
    shoeType === 'loafers' ? primaryMat : secondaryMat
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, collarTopY - 0.004, 0.002 * s);
  group.add(collarRing);

  // Sculpted toe cap reinforcement (sneakers & high-tops)
  if (shoeType === 'sneakers' || shoeType === 'high_tops') {
    const capGeo = new THREE.SphereGeometry(0.054 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    capGeo.scale(0.96, 0.66, 1.05);
    const cap = new THREE.Mesh(capGeo, secondaryMat);
    cap.position.set(0, -upperDrop + 0.005, 0.118 * s);
    group.add(cap);
  }

  // Loafer penny strap detail
  if (shoeType === 'loafers') {
    const strap = new THREE.Mesh(
      createBeveledBox(0.092 * s, 0.014 * s, 0.032 * s, 0.004 * s, style),
      secondaryMat
    );
    strap.position.set(0, -upperDrop * 0.14, 0.068 * s);
    strap.rotation.x = 0.28;
    group.add(strap);
  }

  // Sculpted tongue + curved lace bars (hugging the instep slope!)
  if (laces && shoeType !== 'loafers') {
    const tongue = new THREE.Mesh(
      createBeveledBox(0.048 * s, 0.055 * s, 0.016 * s, 0.006 * s, style),
      secondaryMat
    );
    tongue.position.set(0, Math.max(-0.005, collarTopY * 0.55), 0.056 * s);
    tongue.rotation.x = -0.35;
    group.add(tongue);

    const count = shoeType === 'combat_boots' || shoeType === 'high_tops' ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const lace = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0055 * s, 0.042 * s, 4, 8),
        secondaryMat
      );
      lace.rotation.z = Math.PI / 2;
      lace.position.set(
        0,
        THREE.MathUtils.lerp(-upperDrop * 0.16, collarTopY * 0.68, t),
        THREE.MathUtils.lerp(0.095 * s, 0.054 * s, t)
      );
      group.add(lace);
    }
  }

  return { group, totalHeight };
}
