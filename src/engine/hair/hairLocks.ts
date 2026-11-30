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
  /** Cross-section family override (e.g. 'tube' for the coily crown micro-tube). */
  sectionOverride?: HairSectionProfile;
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
 * Builds a low-poly fiber with a genuinely deformed centerline.
 *
 * Wavy hair follows a broad planar sine. Curly/coily hair follows a helical
 * coil around the base curve, with independent radius/turn controls. Frames and
 * normals are recomputed after deformation, so the mesh reads as coiled fibers
 * rather than a flat ribbon with a sinusoidal offset.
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
    thicknessRatio = 0.48,
    initialNormal,
    rootTaper = 0.35,
    hairTexture = 'straight',
    wavePhase = 0,
    rootColor,
    midColor,
    tipColor,
  } = options;
  const preset = getHairTextureBase(hairTexture);
  const waveAmount = THREE.MathUtils.clamp(options.waveAmount ?? preset.baseWave, 0, 1);
  const curlAmount = THREE.MathUtils.clamp(options.curlAmount ?? preset.baseCurl, 0, 1);
  const profile = getHairTextureProfile(hairTexture, { waveAmount, curlAmount });
  // Fiber character holds even if the curl slider is lowered: the texture still
  // defines crimp/frizz/section, scaled by how much curl is actually present.
  const fiberCurl = THREE.MathUtils.clamp(Math.max(curlAmount, preset.baseCurl * 0.6), 0, 1);
  const strandScale = Math.max(0.2, options.strandScale ?? 1);
  const density = Math.max(0.5, Math.min(1.5, polyDensity));
  const lengthSegs = Math.max(
    10,
    Math.round((
      hairTexture === 'coily'
        ? 30
        : curlAmount > 0.35
          ? 28
          : waveAmount > 0.25
            ? 16
            : 11
    ) * density)
  );

  const baseCurve = new THREE.CatmullRomCurve3(points);
  const baseCenters = Array.from({ length: lengthSegs + 1 }, (_, index) =>
    baseCurve.getPoint(index / lengthSegs)
  );
  const baseFrames = computeFiberFrames(baseCenters, initialNormal);
  const centers: THREE.Vector3[] = [];

  // Segment-aware frequency cap (>=3 samples/turn) keeps tight crimp organic.
  const maxTurns = Math.max(2, lengthSegs / 3);
  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const frame = baseFrames[i];
    const center = frame.center.clone();
    const envelope = THREE.MathUtils.smoothstep(t, 0, 0.1) *
      (1 - THREE.MathUtils.smoothstep(t, 0.88, 1));

    // Helical coil: radius/turns come from the texture profile so curly reads as
    // a defined medium spring and coily as a tighter, smaller helix (not a sausage).
    if (fiberCurl > 0.02 && profile.coilRadiusMul > 0) {
      const coilRadius = baseWidth * strandScale *
        profile.coilRadiusMul * (0.6 + fiberCurl * 0.55) * envelope *
        (0.72 + Math.sin(t * Math.PI) * 0.28);
      const turns = profile.coilTurns * (0.5 + fiberCurl * 0.6);
      const angle = t * Math.PI * 2 * turns + wavePhase;
      center
        .addScaledVector(frame.binormal, Math.sin(angle) * coilRadius)
        .addScaledVector(frame.normal, Math.cos(angle) * coilRadius);
    }

    // T1 multi-frequency frizz: organic micro-irregularity (coily high, sleek ~0).
    if (profile.frizz > 0.01) {
      const fa = baseWidth * strandScale * profile.frizz * 0.5 * envelope * (0.4 + fiberCurl * 0.6);
      center
        .addScaledVector(frame.binormal, frizzNoise(t, wavePhase, 0.13) * fa)
        .addScaledVector(frame.normal, frizzNoise(t, wavePhase + 2.1, 0.47) * fa * 0.7);
    }

    // Tight coily crimp zig-zag (distinct from the curly helix).
    if (profile.crimp > 0.01 && fiberCurl > 0.05) {
      const crimpAmp = baseWidth * strandScale * profile.crimp * 0.4 * envelope * fiberCurl;
      const crimpTurns = Math.min(8 + fiberCurl * 4, maxTurns);
      center
        .addScaledVector(frame.binormal, crimpWave(t, crimpTurns, wavePhase) * crimpAmp)
        .addScaledVector(frame.normal, crimpWave(t, crimpTurns, wavePhase + 1.7) * crimpAmp * 0.5);
    }

    if (waveAmount > 0.001) {
      // Calmer S-wave (thinner swooshes) + secondary wave at phase x1.71 so the
      // bend reads organic instead of one fat plastic horn.
      const waveRadius = baseWidth * strandScale *
        (0.22 + waveAmount * 1.7) * Math.pow(Math.sin(t * Math.PI), 0.85);
      const waveTurns = 0.8 + waveAmount * 1.45;
      const angle = t * Math.PI * 2 * waveTurns + wavePhase;
      // Secondary wave on the cross-axis (phase x1.71) adds organic irregularity
      // without shaving the primary bend's peak.
      const secondary = Math.sin(angle * 1.71 + wavePhase * 1.71) * waveRadius * 0.18;
      center
        .addScaledVector(frame.binormal, Math.sin(angle) * waveRadius)
        .addScaledVector(frame.normal, Math.cos(angle) * waveRadius * 0.24 + secondary);
    }
    centers.push(center);
  }

  // B3: light loop relaxation smooths tight-coil/crimp kinks (budget-neutral).
  if (fiberCurl > 0.1) {
    const relax = profile.crimp > 0.3 ? 0.42 : 0.12;
    for (let i = 1; i < centers.length - 1; i++) {
      const a = centers[i - 1];
      const b = centers[i + 1];
      centers[i].lerp(new THREE.Vector3((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5), relax);
    }
  }

  if (style === 'voxel') {
    const curve = new THREE.CatmullRomCurve3(centers);
    const geometry = new THREE.TubeGeometry(
      curve,
      Math.max(5, Math.round(lengthSegs * 0.7)),
      Math.max(0.004, baseWidth * 0.72 * strandScale),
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
  // Cross-section family per texture: flat cambered ribbon (straight/wavy),
  // round tube (curly ringlets), flattened crimped ribbon (coily).
  // A caller override (coily crown micro-tube) swaps the family without
  // touching the centerline fiber motion.
  const sectionFamily = options.sectionOverride ?? profile.sectionProfile;
  const section: Array<[number, number]> = sectionFamily === 'tube'
    ? [
        [1.0, 0.0], [0.7, 0.7], [0.0, 1.0], [-0.7, 0.7],
        [-1.0, 0.0], [-0.7, -0.7], [0.0, -1.0], [0.7, -0.7],
      ]
    : sectionFamily === 'crimped'
      ? [
          [1.0, 0.0], [0.6, 0.42], [0.0, 0.6], [-0.6, 0.42],
          [-1.0, 0.0], [-0.6, -0.42], [0.0, -0.6], [0.6, -0.42],
        ]
      : [
          [1.0, 0.0],
          [0.64, 0.7],
          [0.0, 1.0],
          [-0.64, 0.7],
          [-1.0, 0.0],
          [-0.56, -0.34],
          [0.0, -0.42],
          [0.56, -0.34],
        ];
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

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const frame = frames[i];
    const rootEase = rootTaper > 0
      ? THREE.MathUtils.lerp(1 - rootTaper, 1, THREE.MathUtils.smoothstep(t, 0, 0.14))
      : 1;
    const tipPinch = i === lengthSegs ? 0.12 : 1;
    // T2 C1 Hermite taper (root/mid/tip) removes the mid-lock pinch; T8 scales the
    // cross-section aspect per texture (flat ribbon / round tube / crimped flat).
    const width = Math.max(
      0.0012,
      hermiteWidth(
        t,
        baseWidth * strandScale,
        baseWidth * strandScale * profile.midWidthMul,
        tipWidth * strandScale
      ) * profile.sectionWidthMul * rootEase * tipPinch
    );
    const thickness = Math.max(0.0008, width * thicknessRatio * profile.sectionThicknessMul);

    // B2: independent axial twist layer rotates the cross-section along the lock.
    const roll = profile.twist * t * 1.2;
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const bDir = frame.binormal.clone().multiplyScalar(cosR).addScaledVector(frame.normal, sinR);
    const nDir = frame.normal.clone().multiplyScalar(cosR).addScaledVector(frame.binormal, -sinR);

    if (useColors) {
      if (t < 0.45) color.copy(root).lerp(middle, t / 0.45);
      else color.copy(middle).lerp(tip, (t - 0.45) / 0.55);
    }

    for (let j = 0; j < sectionCount; j++) {
      const [x, y] = section[j];
      vertex
        .copy(frame.center)
        .addScaledVector(bDir, x * width)
        .addScaledVector(nDir, y * thickness);
      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(j / sectionCount, t);
      if (useColors) {
        const shade = THREE.MathUtils.clamp(0.92 + y * 0.09, 0.84, 1.04);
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
    Math.max(0.002, tipWidth * strandScale * 0.55)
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
  if (useColors) colors.push(root.r, root.g, root.b);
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
