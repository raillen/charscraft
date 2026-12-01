import * as THREE from 'three';
import { ArtStyleId, HairTextureType } from '../../types/character';
import {
  crimpWave,
  frizzNoise,
  getHairTextureBase,
  getHairTextureProfile,
  hermiteWidth,
  HairSectionProfile,
} from './textureProfile';

export interface ParallelTransportLockOptions {
  points: THREE.Vector3[];
  baseWidth: number;
  tipWidth: number;
  style: ArtStyleId;
  polyDensity: number;
  thicknessRatio?: number;
  /** Cross-section family override. */
  sectionOverride?: HairSectionProfile;
  /** Optional explicit axial segment count override. */
  lengthSegs?: number;
  /** Initial outward skull normal at the root — anchors the ribbon's flat face cleanly against the head. */
  initialNormal?: THREE.Vector3;
  /** Root embed taper (0 = full width, 0.4 = softly pinched root embedded into scalp). */
  rootTaper?: number;
  /** Base texture preset. Explicit wave/curl controls below take precedence. */
  hairTexture?: HairTextureType;
  wavePhase?: number;
  waveAmount?: number;
  curlAmount?: number;
  strandScale?: number;
  rootColor?: string;
  midColor?: string;
  tipColor?: string;
  /** Transition midpoint along lock (0.15..0.85, default 0.48). */
  gradientBalance?: number;
}

interface FiberFrame {
  center: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  binormal: THREE.Vector3;
}

function safeTangent(tangent: THREE.Vector3): THREE.Vector3 {
  if (tangent.lengthSq() < 1e-10) return new THREE.Vector3(0, -1, 0);
  return tangent.normalize();
}

/** Parallel-transport frames that stay stable through tight curls and vertical roots. */
function computeFiberFrames(
  centers: THREE.Vector3[],
  initialNormal?: THREE.Vector3
): FiberFrame[] {
  const tangents = centers.map((_, index) => {
    const before = centers[Math.max(0, index - 1)];
    const after = centers[Math.min(centers.length - 1, index + 1)];
    return safeTangent(after.clone().sub(before));
  });

  const firstTangent = tangents[0];
  const normal = initialNormal?.clone() ?? centers[0].clone().sub(new THREE.Vector3(0, centers[0].y * 0.75, 0));
  normal.addScaledVector(firstTangent, -normal.dot(firstTangent));
  if (normal.lengthSq() < 1e-6) {
    const reference = Math.abs(firstTangent.y) < 0.85
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(0, 0, 1);
    normal.crossVectors(reference, firstTangent);
  }
  normal.normalize();

  const frames: FiberFrame[] = [];
  const stepRotation = new THREE.Quaternion();
  for (let i = 0; i < centers.length; i++) {
    const tangent = tangents[i];
    if (i > 0) {
      const previous = tangents[i - 1];
      const dot = THREE.MathUtils.clamp(previous.dot(tangent), -1, 1);
      if (dot < 0.999999 && dot > -0.999999) {
        stepRotation.setFromUnitVectors(previous, tangent);
        normal.applyQuaternion(stepRotation);
      }
      normal.addScaledVector(tangent, -normal.dot(tangent));
      if (normal.lengthSq() < 1e-8) {
        const reference = Math.abs(tangent.y) < 0.85
          ? new THREE.Vector3(0, 1, 0)
          : new THREE.Vector3(0, 0, 1);
        normal.crossVectors(reference, tangent);
      }
      normal.normalize();
    }
    frames.push({
      center: centers[i],
      tangent,
      normal: normal.clone(),
      binormal: new THREE.Vector3().crossVectors(tangent, normal).normalize(),
    });
  }
  return frames;
}

/**
 * Stylized low-poly sculpted cross-sections (6 verts each instead of 8):
 * - flat: crisp beveled diamond-crescent with prominent central specular ridge
 * - arched: plush arched wave ribbon
 * - tube: clean hexagonal sculpted ringlet
 * - crimped: bouncy faceted coily chunk
 */
const SCULPTED_SECTIONS: Record<HairSectionProfile, ReadonlyArray<[number, number]>> = {
  flat: [
    [1.0, 0.0],
    [0.46, 0.72],
    [0.0, 1.12],
    [-0.46, 0.72],
    [-1.0, 0.0],
    [0.0, -0.34],
  ],
  arched: [
    [1.0, 0.0],
    [0.54, 0.78],
    [0.0, 1.06],
    [-0.54, 0.78],
    [-1.0, 0.0],
    [0.0, -0.44],
  ],
  tube: [
    [1.0, 0.0],
    [0.5, 0.86],
    [-0.5, 0.86],
    [-1.0, 0.0],
    [-0.5, -0.86],
    [0.5, -0.86],
  ],
  crimped: [
    [1.0, 0.0],
    [0.55, 0.62],
    [0.0, 0.88],
    [-0.55, 0.62],
    [-1.0, 0.0],
    [0.0, -0.58],
  ],
};

/**
 * Builds a clean stylized low-poly sculpted hair lock along a 3D spline with
 * beveled ridged cross-sections, true wave/coil/crimp centerline motion,
 * tapered sharp tip, and root-mid-tip multi-color vertex gradients.
 */
export function createParallelTransportHairLockGeometry(
  options: ParallelTransportLockOptions
): THREE.BufferGeometry {
  const {
    points,
    baseWidth,
    tipWidth,
    style,
    polyDensity,
    thicknessRatio = 0.46,
    initialNormal,
    rootTaper = 0.35,
    hairTexture = 'straight',
    wavePhase = 0,
    rootColor,
    midColor,
    tipColor,
    gradientBalance = 0.48,
  } = options;

  const preset = getHairTextureBase(hairTexture);
  const waveAmount = THREE.MathUtils.clamp(options.waveAmount ?? preset.baseWave, 0, 1);
  const curlAmount = THREE.MathUtils.clamp(options.curlAmount ?? preset.baseCurl, 0, 1);
  const profile = getHairTextureProfile(hairTexture, { waveAmount, curlAmount });
  const fiberCurl = THREE.MathUtils.clamp(Math.max(curlAmount, preset.baseCurl * 0.6), 0, 1);
  const strandScale = Math.max(0.2, options.strandScale ?? 1);
  const density = Math.max(0.5, Math.min(1.5, polyDensity));

  // True low-poly axial budgets with smooth >=5 samples/turn on curly & coily locks
  const autoSegs =
    hairTexture === 'coily'
      ? Math.max(15, Math.round(18 * density))
      : curlAmount > 0.35 || hairTexture === 'curly'
        ? Math.max(12, Math.round(14 * density))
        : waveAmount > 0.22 || hairTexture === 'wavy'
          ? Math.max(8, Math.round(10 * density))
          : Math.max(5, Math.round(7 * density));

  const lengthSegs = options.lengthSegs !== undefined
    ? Math.max(4, Math.round(options.lengthSegs))
    : autoSegs;

  const baseCurve = new THREE.CatmullRomCurve3(points);
  const baseCenters = Array.from({ length: lengthSegs + 1 }, (_, index) =>
    baseCurve.getPoint(index / lengthSegs)
  );
  const baseFrames = computeFiberFrames(baseCenters, initialNormal);
  const centers: THREE.Vector3[] = [];

  // Enforce >= 5.2 samples per full spiral turn so curls stay smooth & sculpted (never boxy zig-zags!)
  const maxTurns = Math.max(1.2, lengthSegs / 5.2);
  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const frame = baseFrames[i];
    const center = frame.center.clone();
    const envelope = THREE.MathUtils.smoothstep(t, 0, 0.16) *
      (1 - THREE.MathUtils.smoothstep(t, 0.86, 1));

    // Helical spiral coil (curly = graceful plump ringlet; coily = tighter spring + bounce)
    if (fiberCurl > 0.02 && profile.coilRadiusMul > 0) {
      const coilRadius = baseWidth * strandScale *
        profile.coilRadiusMul * (0.62 + fiberCurl * 0.56) * envelope *
        (0.78 + Math.sin(t * Math.PI) * 0.22);
      const turns = Math.min(profile.coilTurns * (0.48 + fiberCurl * 0.44), maxTurns);
      const angle = t * Math.PI * 2 * turns + wavePhase;
      center
        .addScaledVector(frame.binormal, Math.sin(angle) * coilRadius)
        .addScaledVector(frame.normal, Math.cos(angle) * coilRadius * 0.84);
    }

    // Subtle organic micro-irregularity (kept clean so locks never look noisy/muddy)
    if (profile.frizz > 0.02) {
      const fa = baseWidth * strandScale * profile.frizz * 0.24 * envelope * (0.35 + fiberCurl * 0.65);
      center
        .addScaledVector(frame.binormal, frizzNoise(t, wavePhase, 0.13) * fa)
        .addScaledVector(frame.normal, frizzNoise(t, wavePhase + 2.1, 0.47) * fa * 0.45);
    }

    // Tight coily crimp bounce (distinct rounded wave bounce vs curly spiral, zero origami spikes)
    if (profile.crimp > 0.01 && fiberCurl > 0.05) {
      const crimpAmp = baseWidth * strandScale * profile.crimp * 0.38 * envelope * fiberCurl;
      const crimpTurns = Math.min(3.8 + fiberCurl * 1.8, lengthSegs / 4.2);
      center
        .addScaledVector(frame.binormal, crimpWave(t, crimpTurns, wavePhase) * crimpAmp)
        .addScaledVector(frame.normal, crimpWave(t, crimpTurns, wavePhase + 1.7) * crimpAmp * 0.4);
    }

    // Smooth sculpted S-wave along the ribbon
    if (waveAmount > 0.005) {
      const waveRadius = baseWidth * strandScale *
        (0.18 + waveAmount * 0.72) * Math.pow(Math.sin(t * Math.PI), 0.75);
      const waveTurns = 0.8 + waveAmount * 0.95;
      const angle = t * Math.PI * 2 * waveTurns + wavePhase;
      const secondary = Math.sin(angle * 1.5 + wavePhase * 1.5) * waveRadius * 0.1;
      center
        .addScaledVector(frame.binormal, Math.sin(angle) * waveRadius)
        .addScaledVector(frame.normal, Math.cos(angle) * waveRadius * 0.2 + secondary);
    }
    centers.push(center);
  }

  // Smooth Laplacian relaxation removes sharp coil/crimp kinks while preserving plump silhouette
  if (fiberCurl > 0.1) {
    const relax = profile.crimp > 0.3 ? 0.32 : 0.16;
    const prev = centers.map((c) => c.clone());
    for (let i = 1; i < centers.length - 1; i++) {
      const a = prev[i - 1];
      const b = prev[i + 1];
      centers[i].lerp(
        new THREE.Vector3((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5),
        relax
      );
    }
  }

  if (style === 'voxel') {
    const curve = new THREE.CatmullRomCurve3(centers);
    const geometry = new THREE.TubeGeometry(
      curve,
      Math.max(5, Math.round(lengthSegs * 0.7)),
      Math.max(0.004, baseWidth * 0.42 * strandScale),
      4,
      false
    );
    if (rootColor) {
      const count = geometry.attributes.position.count;
      const colors = new Float32Array(count * 3);
      const color = new THREE.Color(midColor ?? rootColor);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  const frames = computeFiberFrames(centers, initialNormal);
  const sectionFamily = options.sectionOverride ?? profile.sectionProfile;
  const section = SCULPTED_SECTIONS[sectionFamily];
  const sectionCount = section.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const useColors = Boolean(rootColor);
  const colors: number[] = [];
  const root = new THREE.Color(rootColor ?? '#ffffff');
  const middle = new THREE.Color(midColor ?? rootColor ?? '#ffffff');
  const tip = new THREE.Color(tipColor ?? midColor ?? rootColor ?? '#ffffff');
  const color = new THREE.Color();
  const vertex = new THREE.Vector3();
  const balance = THREE.MathUtils.clamp(gradientBalance, 0.15, 0.85);

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const frame = frames[i];
    const rootEase = rootTaper > 0
      ? THREE.MathUtils.lerp(1 - rootTaper, 1, THREE.MathUtils.smoothstep(t, 0, 0.16))
      : 1;
    // Crisp sculpted taper toward the tip (iconic stylized pointed ends)
    const tipPinch = i === lengthSegs ? 0.1 : THREE.MathUtils.lerp(1, 0.82, THREE.MathUtils.smoothstep(t, 0.72, 1));

    const width = Math.max(
      0.0012,
      hermiteWidth(
        t,
        baseWidth * strandScale,
        baseWidth * strandScale * profile.midWidthMul,
        tipWidth * strandScale
      ) * profile.sectionWidthMul * rootEase * tipPinch
    );
    const halfWidth = width * 0.56;
    const halfThick = Math.max(0.0009, halfWidth * thicknessRatio * profile.sectionThicknessMul);

    const roll = profile.twist * t * 1.1;
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const bDir = frame.binormal.clone().multiplyScalar(cosR).addScaledVector(frame.normal, sinR);
    const nDir = frame.normal.clone().multiplyScalar(cosR).addScaledVector(frame.binormal, -sinR);

    if (useColors) {
      if (t < balance) color.copy(root).lerp(middle, t / balance);
      else color.copy(middle).lerp(tip, (t - balance) / Math.max(0.05, 1 - balance));
    }

    for (let j = 0; j < sectionCount; j++) {
      const [x, y] = section[j];
      vertex
        .copy(frame.center)
        .addScaledVector(bDir, x * halfWidth)
        .addScaledVector(nDir, y * halfThick);
      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(j / sectionCount, t);
      if (useColors) {
        // Sculpted stylized vertex AO: grounded darker root & underside, luminous central ridge
        const rootAo = THREE.MathUtils.lerp(0.84, 1.0, THREE.MathUtils.smoothstep(t, 0, 0.22));
        const ridgeLift = y > 0.75 ? 1.07 : y > 0.15 ? 0.99 : y >= -0.05 ? 0.9 : 0.74;
        const shade = rootAo * ridgeLift;
        colors.push(
          Math.min(1, color.r * shade),
          Math.min(1, color.g * shade),
          Math.min(1, color.b * shade)
        );
      }
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < sectionCount; j++) {
      const next = (j + 1) % sectionCount;
      const a = i * sectionCount + j;
      const b = i * sectionCount + next;
      const c = (i + 1) * sectionCount + j;
      const d = (i + 1) * sectionCount + next;
      indices.push(a, c, b, b, c, d);
    }
  }

  const tipCenterIndex = positions.length / 3;
  const lastFrame = frames[frames.length - 1];
  const tipApex = lastFrame.center.clone().addScaledVector(
    lastFrame.tangent,
    Math.max(0.0025, tipWidth * strandScale * 0.65)
  );
  positions.push(tipApex.x, tipApex.y, tipApex.z);
  uvs.push(0.5, 1);
  if (useColors) colors.push(tip.r, tip.g, tip.b);
  const lastRing = lengthSegs * sectionCount;
  for (let j = 0; j < sectionCount; j++) {
    const next = (j + 1) % sectionCount;
    indices.push(lastRing + j, tipCenterIndex, lastRing + next);
  }

  const rootCenterIndex = positions.length / 3;
  positions.push(frames[0].center.x, frames[0].center.y, frames[0].center.z);
  uvs.push(0.5, 0);
  if (useColors) colors.push(root.r * 0.85, root.g * 0.85, root.b * 0.85);
  for (let j = 0; j < sectionCount; j++) {
    const next = (j + 1) % sectionCount;
    indices.push(rootCenterIndex, j, next);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (useColors) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Legacy wrapper retained for callers that do not need texture controls. */
export function createHairLockGeometry(
  points: THREE.Vector3[],
  baseWidth: number,
  tipWidth: number,
  style: ArtStyleId,
  polyDensity: number,
  thicknessRatio = 0.46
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
