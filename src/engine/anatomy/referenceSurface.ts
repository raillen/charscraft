import * as THREE from 'three';
import { CharacterConfig } from '../../types/character';
import { BodyMetrics } from './bodyMetrics';
import { FaceLandmarks } from './landmarks';
import { HeadSurfaceParams, sampleHeadSurface } from './faceSurface';
import { HumanoidRig } from '../rigSystem';
import { createTorsoRadialProfile, TorsoRadialProfile } from '../garments/bodyFit';

export type AnatomicalRegionId =
  | 'head'
  | 'neck'
  | 'chest'
  | 'back'
  | 'waist'
  | 'hips'
  | 'shoulderL'
  | 'shoulderR'
  | 'armL'
  | 'armR'
  | 'handL'
  | 'handR'
  | 'thighL'
  | 'thighR'
  | 'shinL'
  | 'shinR'
  | 'footL'
  | 'footR';

export type AnatomicalLandmarkId =
  | 'noseBridge'
  | 'leftEye'
  | 'rightEye'
  | 'leftEar'
  | 'rightEar'
  | 'leftTemple'
  | 'rightTemple'
  | 'foreheadCenter'
  | 'chinTip'
  | 'crownTop'
  | 'waistFront'
  | 'waistBack'
  | 'waistLeft'
  | 'waistRight'
  | 'chestCenter'
  | 'upperBackCenter'
  | 'shoulderLeft'
  | 'shoulderRight';

export interface AnatomicalSurfaceSample {
  position: THREE.Vector3;
  normal: THREE.Vector3;
  region: AnatomicalRegionId;
}

export interface AnatomicalProjectionResult {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  /** Unsigned Euclidean distance to the closest point on the reference surface. */
  distance: number;
  /** Positive outside the anatomy, negative inside (penetration depth in world units). */
  signedDistance: number;
  region: AnatomicalRegionId;
  triangleIndex: number;
}

export interface AnatomicalCrossSection {
  y: number;
  samples: Array<{
    angle: number;
    radius: number;
    point: THREE.Vector3;
    normal: THREE.Vector3;
  }>;
  minRadius: number;
  maxRadius: number;
  meanRadius: number;
}

export interface BodyCollisionCapsule {
  id: string;
  region: AnatomicalRegionId;
  start: THREE.Vector3;
  end: THREE.Vector3;
  radius: number;
}

export interface SurfaceConsistencyReport {
  valid: boolean;
  vertexCount: number;
  triangleCount: number;
  nonFiniteVertices: number;
  invertedNormalRatio: number;
  maxTorsoAnalyticalMismatchMm: number;
  lateralityValid: boolean;
  notes: string[];
}

interface SpatialCellGrid {
  cellSize: number;
  minX: number;
  minY: number;
  minZ: number;
  buckets: Map<string, number[]>;
}

/**
 * Shared, complete (unmasked) anatomical reference surface for a character build.
 * Clothing coverage masks NEVER remove triangles from this surface; fitting,
 * sockets, collision detection, and diagnostic overlays all query this single
 * source of truth.
 */
export interface AnatomicalReferenceSurface {
  readonly topologyRevision: number;
  readonly isVoxel: boolean;
  readonly metrics: BodyMetrics;
  readonly landmarks: FaceLandmarks;
  readonly headParams: HeadSurfaceParams;
  readonly headOriginY: number;
  readonly torsoProfile: TorsoRadialProfile;
  readonly bodyGeometry: THREE.BufferGeometry;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly triangles: Uint32Array;
  readonly triangleRegions: AnatomicalRegionId[];
  readonly bounds: THREE.Box3;
  readonly grid: SpatialCellGrid;
  dispose(): void;
}

let nextTopologyRevision = 1;

function classifyAnatomicalRegion(
  x: number,
  y: number,
  z: number,
  metrics: BodyMetrics
): AnatomicalRegionId {
  const neckY = metrics.hipY + metrics.torsoHeight;
  if (y >= neckY + metrics.neckHeight * 0.75) return 'head';
  if (y >= neckY - metrics.neckRadius * 0.35 && Math.hypot(x, z) <= metrics.neckRadius * 1.9) {
    return 'neck';
  }

  const armSpanX = Math.max(metrics.chestW * 0.88, metrics.shoulderX - metrics.armRadius * 1.15);
  const wristY = metrics.shoulderY - metrics.upperArmLen - metrics.forearmLen;
  if (Math.abs(x) >= armSpanX && y >= wristY - metrics.handSize * 1.8 && y <= metrics.shoulderY + metrics.armRadius * 1.8) {
    const isLeft = x >= 0;
    if (y <= wristY + metrics.armRadius * 0.35) return isLeft ? 'handL' : 'handR';
    if (y >= metrics.shoulderY - metrics.armRadius * 1.35) return isLeft ? 'shoulderL' : 'shoulderR';
    return isLeft ? 'armL' : 'armR';
  }

  const kneeY = metrics.hipY - 0.01 - metrics.thighLen;
  const ankleY = kneeY - metrics.shinLen;
  if (y < metrics.hipY - 0.025) {
    const isLeft = x >= 0;
    if (y <= ankleY + 0.025) return isLeft ? 'footL' : 'footR';
    if (y <= kneeY + 0.02) return isLeft ? 'shinL' : 'shinR';
    return isLeft ? 'thighL' : 'thighR';
  }

  const torsoT = (y - metrics.hipY) / Math.max(1e-4, metrics.torsoHeight);
  if (torsoT < 0.18) return 'hips';
  if (torsoT < 0.44) return 'waist';
  return z >= 0 ? 'chest' : 'back';
}

function buildFallbackVoxelReferenceGeometry(metrics: BodyMetrics): THREE.BufferGeometry {
  const torsoGeo = new THREE.BoxGeometry(
    metrics.chestW * 2,
    metrics.torsoHeight,
    metrics.torsoDepth * 2,
    4,
    6,
    4
  );
  torsoGeo.translate(0, metrics.hipY + metrics.torsoHeight * 0.5, 0);
  torsoGeo.computeVertexNormals();
  return torsoGeo;
}

function buildSpatialGrid(
  positions: Float32Array,
  triangles: Uint32Array,
  bounds: THREE.Box3,
  cellSize = 0.09
): SpatialCellGrid {
  const buckets = new Map<string, number[]>();
  const minX = bounds.min.x;
  const minY = bounds.min.y;
  const minZ = bounds.min.z;

  const triCount = Math.floor(triangles.length / 3);
  for (let triIndex = 0; triIndex < triCount; triIndex++) {
    const ia = triangles[triIndex * 3] * 3;
    const ib = triangles[triIndex * 3 + 1] * 3;
    const ic = triangles[triIndex * 3 + 2] * 3;

    const tMinX = Math.min(positions[ia], positions[ib], positions[ic]);
    const tMaxX = Math.max(positions[ia], positions[ib], positions[ic]);
    const tMinY = Math.min(positions[ia + 1], positions[ib + 1], positions[ic + 1]);
    const tMaxY = Math.max(positions[ia + 1], positions[ib + 1], positions[ic + 1]);
    const tMinZ = Math.min(positions[ia + 2], positions[ib + 2], positions[ic + 2]);
    const tMaxZ = Math.max(positions[ia + 2], positions[ib + 2], positions[ic + 2]);

    const cx0 = Math.floor((tMinX - minX) / cellSize);
    const cx1 = Math.floor((tMaxX - minX) / cellSize);
    const cy0 = Math.floor((tMinY - minY) / cellSize);
    const cy1 = Math.floor((tMaxY - minY) / cellSize);
    const cz0 = Math.floor((tMinZ - minZ) / cellSize);
    const cz1 = Math.floor((tMaxZ - minZ) / cellSize);

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cz = cz0; cz <= cz1; cz++) {
          const key = `${cx},${cy},${cz}`;
          let list = buckets.get(key);
          if (!list) {
            list = [];
            buckets.set(key, list);
          }
          list.push(triIndex);
        }
      }
    }
  }

  return { cellSize, minX, minY, minZ, buckets };
}

export function buildAnatomicalReferenceSurface(
  config: CharacterConfig,
  metrics: BodyMetrics,
  landmarks: FaceLandmarks,
  referenceBodyGeometry?: THREE.BufferGeometry
): AnatomicalReferenceSurface {
  const bodyGeometry = referenceBodyGeometry
    ? referenceBodyGeometry.clone()
    : buildFallbackVoxelReferenceGeometry(metrics);
  if (!bodyGeometry.attributes.normal) {
    bodyGeometry.computeVertexNormals();
  }
  bodyGeometry.computeBoundingBox();

  const posAttr = bodyGeometry.attributes.position;
  const normAttr = bodyGeometry.attributes.normal;
  const positions = new Float32Array(posAttr.array as ArrayLike<number>);
  const normals = new Float32Array(normAttr.array as ArrayLike<number>);

  let triangles: Uint32Array;
  if (bodyGeometry.index) {
    triangles = Uint32Array.from(bodyGeometry.index.array as ArrayLike<number>);
  } else {
    triangles = new Uint32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) triangles[i] = i;
  }

  const triCount = Math.floor(triangles.length / 3);
  const triangleRegions: AnatomicalRegionId[] = new Array(triCount);
  for (let t = 0; t < triCount; t++) {
    const ia = triangles[t * 3] * 3;
    const ib = triangles[t * 3 + 1] * 3;
    const ic = triangles[t * 3 + 2] * 3;
    const cx = (positions[ia] + positions[ib] + positions[ic]) / 3;
    const cy = (positions[ia + 1] + positions[ib + 1] + positions[ic + 1]) / 3;
    const cz = (positions[ia + 2] + positions[ib + 2] + positions[ic + 2]) / 3;
    triangleRegions[t] = classifyAnatomicalRegion(cx, cy, cz, metrics);
  }

  const bounds = (bodyGeometry.boundingBox ?? new THREE.Box3()).clone();
  const grid = buildSpatialGrid(positions, triangles, bounds);
  const torsoProfile = createTorsoRadialProfile(config, metrics);

  const headParams: HeadSurfaceParams = {
    style: config.artStyle,
    radius: metrics.headRadius,
    head: config.head,
    gender: config.body.gender,
    age: config.body.age,
    bodyFat: config.body.bodyFat,
    eyes: config.eyes,
  };
  const headOriginY = metrics.hipY + metrics.torsoHeight + metrics.neckHeight;

  return {
    topologyRevision: nextTopologyRevision++,
    isVoxel: config.artStyle === 'voxel',
    metrics,
    landmarks,
    headParams,
    headOriginY,
    torsoProfile,
    bodyGeometry,
    positions,
    normals,
    triangles,
    triangleRegions,
    bounds,
    grid,
    dispose() {
      bodyGeometry.dispose();
    },
  };
}

const _triA = new THREE.Vector3();
const _triB = new THREE.Vector3();
const _triC = new THREE.Vector3();
const _tri = new THREE.Triangle();
const _closest = new THREE.Vector3();
const _faceNormal = new THREE.Vector3();
const _bary = new THREE.Vector3();
const _nA = new THREE.Vector3();
const _nB = new THREE.Vector3();
const _nC = new THREE.Vector3();
const _interpNormal = new THREE.Vector3();
const _diff = new THREE.Vector3();

/**
 * Projects any 3D point in character rest space onto the closest triangle of
 * the complete (unmasked) anatomical reference surface, returning exact closest
 * point, interpolated outward surface normal, unsigned distance, and signed
 * distance (negative = inside anatomy / penetration).
 */
export function projectPointOntoAnatomy(
  surface: AnatomicalReferenceSurface,
  queryPoint: THREE.Vector3,
  allowedRegions?: ReadonlySet<AnatomicalRegionId>
): AnatomicalProjectionResult {
  const { grid, positions, normals, triangles, triangleRegions } = surface;
  const cx = Math.floor((queryPoint.x - grid.minX) / grid.cellSize);
  const cy = Math.floor((queryPoint.y - grid.minY) / grid.cellSize);
  const cz = Math.floor((queryPoint.z - grid.minZ) / grid.cellSize);

  const visited = new Set<number>();
  let bestDistSq = Infinity;
  let bestTri = -1;
  const bestPoint = new THREE.Vector3();
  const bestNormal = new THREE.Vector3(0, 0, 1);

  const evaluateCandidate = (triIndex: number): void => {
    if (visited.has(triIndex)) return;
    visited.add(triIndex);
    if (allowedRegions && !allowedRegions.has(triangleRegions[triIndex])) return;

    const i0 = triangles[triIndex * 3];
    const i1 = triangles[triIndex * 3 + 1];
    const i2 = triangles[triIndex * 3 + 2];

    _triA.set(positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]);
    _triB.set(positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]);
    _triC.set(positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]);

    _tri.set(_triA, _triB, _triC);
    _tri.closestPointToPoint(queryPoint, _closest);
    const distSq = _closest.distanceToSquared(queryPoint);
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestTri = triIndex;
      bestPoint.copy(_closest);

      _tri.getBarycoord(_closest, _bary);
      _nA.set(normals[i0 * 3], normals[i0 * 3 + 1], normals[i0 * 3 + 2]);
      _nB.set(normals[i1 * 3], normals[i1 * 3 + 1], normals[i1 * 3 + 2]);
      _nC.set(normals[i2 * 3], normals[i2 * 3 + 1], normals[i2 * 3 + 2]);
      _interpNormal
        .set(0, 0, 0)
        .addScaledVector(_nA, _bary.x)
        .addScaledVector(_nB, _bary.y)
        .addScaledVector(_nC, _bary.z);
      if (_interpNormal.lengthSq() > 1e-8) {
        bestNormal.copy(_interpNormal.normalize());
      } else {
        _tri.getNormal(_faceNormal);
        bestNormal.copy(_faceNormal);
      }
    }
  };

  // Search expanding grid shells until at least one triangle is found
  for (let radius = 1; radius <= 3; radius++) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dz = -radius; dz <= radius; dz++) {
          const bucket = grid.buckets.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            evaluateCandidate(bucket[i]);
          }
        }
      }
    }
    if (bestTri >= 0 && bestDistSq <= (radius * grid.cellSize) ** 2) {
      break;
    }
  }

  // Fallback exhaustive scan if query point is far outside grid bounds
  if (bestTri < 0) {
    const triCount = Math.floor(triangles.length / 3);
    for (let triIndex = 0; triIndex < triCount; triIndex++) {
      evaluateCandidate(triIndex);
    }
  }

  const distance = bestTri >= 0 ? Math.sqrt(bestDistSq) : 0;
  _diff.subVectors(queryPoint, bestPoint);
  const dot = _diff.dot(bestNormal);
  const signedDistance = dot < 0 ? -distance : distance;

  return {
    point: bestPoint,
    normal: bestNormal,
    distance,
    signedDistance,
    region: bestTri >= 0 ? triangleRegions[bestTri] : 'chest',
    triangleIndex: bestTri,
  };
}

/**
 * Samples a point + outward normal on a requested anatomical region using
 * normalized parametric coordinates (u in [0,1] azimuth, v in [0,1] height).
 */
export function sampleAnatomicalSurface(
  surface: AnatomicalReferenceSurface,
  region: AnatomicalRegionId,
  u: number,
  v: number
): AnatomicalSurfaceSample {
  const clampedU = THREE.MathUtils.clamp(u, 0, 1);
  const clampedV = THREE.MathUtils.clamp(v, 0, 1);

  if (region === 'head') {
    const yaw = (clampedU - 0.5) * Math.PI * 2;
    const pitch = (clampedV - 0.5) * Math.PI * 0.88;
    const cp = Math.cos(pitch);
    const dir = new THREE.Vector3(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp).normalize();
    const anchor = sampleHeadSurface(dir, surface.headParams);
    return {
      position: anchor.position.clone().add(new THREE.Vector3(0, surface.headOriginY, 0)),
      normal: anchor.normal.clone(),
      region: 'head',
    };
  }

  const m = surface.metrics;
  const y = THREE.MathUtils.lerp(m.hipY, m.hipY + m.torsoHeight, clampedV);
  const theta = clampedU * Math.PI * 2;
  const radius = surface.torsoProfile.radiusAt(y, theta);
  const probe = new THREE.Vector3(Math.sin(theta) * (radius + 0.02), y, Math.cos(theta) * (radius + 0.02));
  const projected = projectPointOntoAnatomy(surface, probe);
  return {
    position: projected.point,
    normal: projected.normal,
    region: projected.region,
  };
}

/** Resolves a canonical anatomical landmark in character rest space. */
export function resolveAnatomicalLandmark(
  surface: AnatomicalReferenceSurface,
  landmarkId: AnatomicalLandmarkId
): AnatomicalSurfaceSample {
  const m = surface.metrics;
  const lm = surface.landmarks;
  const headOffset = new THREE.Vector3(0, surface.headOriginY, 0);

  switch (landmarkId) {
    case 'noseBridge':
      return { position: lm.noseBridge.position.clone().add(headOffset), normal: lm.noseBridge.normal.clone(), region: 'head' };
    case 'leftEye':
      return { position: lm.leftEye.position.clone().add(headOffset), normal: lm.leftEye.normal.clone(), region: 'head' };
    case 'rightEye':
      return { position: lm.rightEye.position.clone().add(headOffset), normal: lm.rightEye.normal.clone(), region: 'head' };
    case 'leftEar':
      return { position: lm.leftEar.position.clone().add(headOffset), normal: lm.leftEar.normal.clone(), region: 'head' };
    case 'rightEar':
      return { position: lm.rightEar.position.clone().add(headOffset), normal: lm.rightEar.normal.clone(), region: 'head' };
    case 'leftTemple':
      return { position: lm.leftTemple.position.clone().add(headOffset), normal: lm.leftTemple.normal.clone(), region: 'head' };
    case 'rightTemple':
      return { position: lm.rightTemple.position.clone().add(headOffset), normal: lm.rightTemple.normal.clone(), region: 'head' };
    case 'foreheadCenter':
      return { position: lm.foreheadCenter.position.clone().add(headOffset), normal: lm.foreheadCenter.normal.clone(), region: 'head' };
    case 'chinTip':
      return { position: lm.chinTip.position.clone().add(headOffset), normal: lm.chinTip.normal.clone(), region: 'head' };
    case 'crownTop':
      return { position: lm.crownTop.position.clone().add(headOffset), normal: lm.crownTop.normal.clone(), region: 'head' };
    case 'waistFront':
      return sampleAnatomicalSurface(surface, 'waist', 0.0, 0.22);
    case 'waistBack':
      return sampleAnatomicalSurface(surface, 'waist', 0.5, 0.22);
    case 'waistLeft':
      return sampleAnatomicalSurface(surface, 'waist', 0.25, 0.22);
    case 'waistRight':
      return sampleAnatomicalSurface(surface, 'waist', 0.75, 0.22);
    case 'chestCenter':
      return sampleAnatomicalSurface(surface, 'chest', 0.0, 0.68);
    case 'upperBackCenter':
      return sampleAnatomicalSurface(surface, 'back', 0.5, 0.72);
    case 'shoulderLeft': {
      const probe = new THREE.Vector3(m.shoulderX, m.shoulderY + m.armRadius * 0.85, 0);
      const projected = projectPointOntoAnatomy(surface, probe);
      return { position: projected.point, normal: projected.normal, region: 'shoulderL' };
    }
    case 'shoulderRight': {
      const probe = new THREE.Vector3(-m.shoulderX, m.shoulderY + m.armRadius * 0.85, 0);
      const projected = projectPointOntoAnatomy(surface, probe);
      return { position: projected.point, normal: projected.normal, region: 'shoulderR' };
    }
  }
}

/**
 * Measures a real radial cross-section of the complete anatomical reference
 * surface at world height `y` by intersecting horizontal plane `Y = y` with
 * the triangulated mesh (with analytical torso fallback if outside mesh span).
 */
export function measureCrossSection(
  surface: AnatomicalReferenceSurface,
  y: number,
  sampleCount = 32
): AnatomicalCrossSection {
  const angularBuckets: number[] = new Array(sampleCount).fill(0);
  const { positions, triangles } = surface;
  const triCount = Math.floor(triangles.length / 3);

  const recordPoint = (px: number, pz: number): void => {
    const r = Math.hypot(px, pz);
    if (r < 1e-5) return;
    let angle = Math.atan2(px, pz);
    if (angle < 0) angle += Math.PI * 2;
    const bin = Math.floor((angle / (Math.PI * 2)) * sampleCount) % sampleCount;
    if (r > angularBuckets[bin]) angularBuckets[bin] = r;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = triangles[t * 3] * 3;
    const i1 = triangles[t * 3 + 1] * 3;
    const i2 = triangles[t * 3 + 2] * 3;
    const y0 = positions[i0 + 1];
    const y1 = positions[i1 + 1];
    const y2 = positions[i2 + 1];
    const minY = Math.min(y0, y1, y2);
    const maxY = Math.max(y0, y1, y2);
    if (y < minY || y > maxY) continue;

    // Exclude arms when measuring torso cross-section
    const avgX = Math.abs((positions[i0] + positions[i1] + positions[i2]) / 3);
    if (avgX > surface.metrics.shoulderX - surface.metrics.armRadius * 0.45 && y > surface.metrics.hipY + surface.metrics.torsoHeight * 0.15) {
      continue;
    }

    const edges: Array<[number, number]> = [
      [i0, i1],
      [i1, i2],
      [i2, i0],
    ];
    for (const [a, b] of edges) {
      const ya = positions[a + 1];
      const yb = positions[b + 1];
      if ((ya <= y && yb >= y) || (yb <= y && ya >= y)) {
        const denom = yb - ya;
        const frac = Math.abs(denom) > 1e-6 ? (y - ya) / denom : 0.5;
        const px = positions[a] + (positions[b] - positions[a]) * frac;
        const pz = positions[a + 2] + (positions[b + 2] - positions[a + 2]) * frac;
        recordPoint(px, pz);
      }
    }
  }

  const samples: AnatomicalCrossSection['samples'] = [];
  let minRadius = Infinity;
  let maxRadius = 0;
  let sumRadius = 0;

  for (let i = 0; i < sampleCount; i++) {
    const angle = (i / sampleCount) * Math.PI * 2;
    let r = angularBuckets[i];
    if (r <= 1e-5) {
      const clampedY = THREE.MathUtils.clamp(y, surface.torsoProfile.yMin, surface.torsoProfile.yMax);
      r = surface.torsoProfile.radiusAt(clampedY, angle);
    }
    const nx = Math.sin(angle);
    const nz = Math.cos(angle);
    samples.push({
      angle,
      radius: r,
      point: new THREE.Vector3(nx * r, y, nz * r),
      normal: new THREE.Vector3(nx, 0, nz),
    });
    if (r < minRadius) minRadius = r;
    if (r > maxRadius) maxRadius = r;
    sumRadius += r;
  }

  return {
    y,
    samples,
    minRadius: Number.isFinite(minRadius) ? minRadius : 0,
    maxRadius,
    meanRadius: sumRadius / sampleCount,
  };
}

/**
 * Builds posed anatomical collision capsules in rig-root local space derived
 * from the active skeleton pose and canonical body metrics.
 */
export function buildCollisionProxy(
  surface: AnatomicalReferenceSurface,
  rig: HumanoidRig
): BodyCollisionCapsule[] {
  const m = surface.metrics;
  rig.root.updateMatrixWorld(true);

  const toRootLocal = (bone: THREE.Object3D): THREE.Vector3 => {
    const p = new THREE.Vector3();
    bone.getWorldPosition(p);
    rig.root.worldToLocal(p);
    return p;
  };

  const hips = toRootLocal(rig.hips);
  const chest = toRootLocal(rig.chest);
  const neck = toRootLocal(rig.neck);
  const head = toRootLocal(rig.head);
  const headTop = head.clone().add(new THREE.Vector3(0, m.headRadius * 1.45, 0));

  const thighL = toRootLocal(rig.thighL);
  const shinL = toRootLocal(rig.shinL);
  const footL = toRootLocal(rig.footL);
  const thighR = toRootLocal(rig.thighR);
  const shinR = toRootLocal(rig.shinR);
  const footR = toRootLocal(rig.footR);

  const upperArmL = toRootLocal(rig.upperArmL);
  const forearmL = toRootLocal(rig.forearmL);
  const handL = toRootLocal(rig.handL);
  const upperArmR = toRootLocal(rig.upperArmR);
  const forearmR = toRootLocal(rig.forearmR);
  const handR = toRootLocal(rig.handR);

  return [
    { id: 'torso-lower', region: 'waist', start: hips, end: chest, radius: Math.max(m.waistW, m.torsoDepth) * 0.88 },
    { id: 'torso-upper', region: 'chest', start: chest, end: neck, radius: Math.max(m.chestW * 0.86, m.torsoDepth * 0.96) },
    { id: 'head', region: 'head', start: head, end: headTop, radius: m.headRadius * 0.96 },
    { id: 'thighL', region: 'thighL', start: thighL, end: shinL, radius: m.legRadius * 1.24 },
    { id: 'shinL', region: 'shinL', start: shinL, end: footL, radius: m.legRadius * 1.02 },
    { id: 'thighR', region: 'thighR', start: thighR, end: shinR, radius: m.legRadius * 1.24 },
    { id: 'shinR', region: 'shinR', start: shinR, end: footR, radius: m.legRadius * 1.02 },
    { id: 'upperArmL', region: 'armL', start: upperArmL, end: forearmL, radius: m.armRadius * 1.06 },
    { id: 'forearmL', region: 'armL', start: forearmL, end: handL, radius: m.armRadius * 0.88 },
    { id: 'upperArmR', region: 'armR', start: upperArmR, end: forearmR, radius: m.armRadius * 1.06 },
    { id: 'forearmR', region: 'armR', start: forearmR, end: handR, radius: m.armRadius * 0.88 },
  ];
}

/**
 * Verifies geometric consistency of the reference surface:
 * 1. Zero NaN/Infinity coordinates
 * 2. Outward-pointing normals along the torso
 * 3. Agreement between triangulated torso cross-sections and the analytical profile
 * 4. Canonical anatomical laterality (+X = left, -X = right)
 */
export function verifySurfaceConsistency(
  surface: AnatomicalReferenceSurface
): SurfaceConsistencyReport {
  const { positions, normals, triangles, metrics } = surface;
  const vertexCount = positions.length / 3;
  const triangleCount = Math.floor(triangles.length / 3);
  const notes: string[] = [];

  let nonFiniteVertices = 0;
  let torsoChecked = 0;
  let invertedNormals = 0;

  const skinIndexAttr = surface.bodyGeometry.attributes.skinIndex as THREE.BufferAttribute | undefined;

  for (let i = 0; i < vertexCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const nx = normals[i * 3];
    const ny = normals[i * 3 + 1];
    const nz = normals[i * 3 + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) {
      nonFiniteVertices++;
      continue;
    }

    const primaryBone = skinIndexAttr ? skinIndexAttr.getX(i) : 1;
    const isTorsoBone = primaryBone === 0 || primaryBone === 1 || primaryBone === 2;
    if (
      isTorsoBone &&
      y > metrics.hipY + metrics.torsoHeight * 0.15 &&
      y < metrics.hipY + metrics.torsoHeight * 0.82
    ) {
      const radialLen = Math.hypot(x, z);
      if (radialLen > 0.03) {
        torsoChecked++;
        const radialDot = (x * nx + z * nz) / radialLen;
        if (radialDot < -0.15) invertedNormals++;
      }
    }
  }

  let maxMismatchMeters = 0;
  for (const frac of [0.22, 0.5, 0.72]) {
    const y = metrics.hipY + metrics.torsoHeight * frac;
    const section = measureCrossSection(surface, y, 24);
    for (const sample of section.samples) {
      const analytical = surface.torsoProfile.radiusAt(y, sample.angle);
      const diff = Math.abs(sample.radius - analytical);
      if (diff > maxMismatchMeters) maxMismatchMeters = diff;
    }
  }

  const leftEar = resolveAnatomicalLandmark(surface, 'leftEar');
  const rightEar = resolveAnatomicalLandmark(surface, 'rightEar');
  const lateralityValid = leftEar.position.x > 0 && rightEar.position.x < 0;
  if (!lateralityValid) notes.push('Anatomical laterality mismatch (+X must be left, -X right)');
  if (nonFiniteVertices > 0) notes.push(`${nonFiniteVertices} non-finite vertices detected`);

  const invertedNormalRatio = torsoChecked > 0 ? invertedNormals / torsoChecked : 0;
  if (invertedNormalRatio > 0.05) {
    notes.push(`High inverted torso normal ratio (${(invertedNormalRatio * 100).toFixed(1)}%)`);
  }

  const maxTorsoAnalyticalMismatchMm = Math.round(maxMismatchMeters * 10000) / 10;

  return {
    valid: nonFiniteVertices === 0 && lateralityValid && invertedNormalRatio <= 0.05,
    vertexCount,
    triangleCount,
    nonFiniteVertices,
    invertedNormalRatio,
    maxTorsoAnalyticalMismatchMm,
    lateralityValid,
    notes,
  };
}
