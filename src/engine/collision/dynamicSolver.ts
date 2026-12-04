import * as THREE from 'three';
import { AnimationId, CharacterConfig } from '../../types/character';
import { BodyMetrics } from '../anatomy/bodyMetrics';
import { HumanoidRig } from '../rigSystem';
import { ContactDiagnostic } from './staticSolver';
import { classifyMeshParticipantCategory } from './contactMatrix';

export interface PoseCapsule {
  readonly id: string;
  readonly region: 'thighL' | 'shinL' | 'thighR' | 'shinR' | 'back';
  readonly start: THREE.Vector3;
  readonly end: THREE.Vector3;
  readonly radius: number;
}

export interface DynamicClothPenetrationReport {
  readonly evaluatedMeshes: number;
  readonly maxPenetrationMm: number;
  readonly penetratingVertices: number;
  readonly diagnostics: readonly ContactDiagnostic[];
}

export interface DynamicBakeSummary {
  readonly bakedMeshes: number;
  readonly totalMorphTargets: number;
  readonly updatedClips: number;
}

const CLOTH_CLEARANCE_METERS = 0.016;
const MAX_CORRECTION_METERS = 0.50;

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vRest = new THREE.Vector3();
const _vSkinned = new THREE.Vector3();
const _vResolved = new THREE.Vector3();
const _vRestResolved = new THREE.Vector3();
const _vClosest = new THREE.Vector3();
const _vDelta = new THREE.Vector3();
const _vRadial = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vAb = new THREE.Vector3();
const _invRoot = new THREE.Matrix4();
const _meshPrefix = new THREE.Matrix4();
const _skinMatrix = new THREE.Matrix4();
const _invSkinMatrix = new THREE.Matrix4();

function hasClothCollisionMetadata(mesh: THREE.Mesh): { active: boolean; hipY: number; isCape: boolean } {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  let active = Boolean(mesh.userData.clothLegCollision);
  let hipY = typeof mesh.userData.clothCollisionHipY === 'number' ? mesh.userData.clothCollisionHipY : NaN;

  for (const material of materials) {
    if (material?.userData?.clothLegCollision) {
      active = true;
      if (typeof material.userData.clothCollisionHipY === 'number') {
        hipY = material.userData.clothCollisionHipY;
      }
    }
    const orig = material?.userData?.originalMaterial as THREE.Material | undefined;
    if (orig?.userData?.clothLegCollision) {
      active = true;
      if (typeof orig.userData.clothCollisionHipY === 'number') {
        hipY = orig.userData.clothCollisionHipY;
      }
    }
  }

  const lowerName = (mesh.name || '').toLowerCase();
  const isCape = lowerName.includes('cape');
  return { active, hipY, isCape };
}

/**
 * Checks whether a SkinnedMesh is a dynamic cloth mesh either via runtime metadata
 * or via canonical semantic naming (allowing reimported GLB meshes to be evaluated identically).
 */
export function isDynamicClothMesh(object: THREE.Object3D): object is THREE.SkinnedMesh {
  if (!(object instanceof THREE.SkinnedMesh)) return false;
  if (object.userData.isDiagnosticOverlay || object.userData.isWireframeOverlay) return false;
  const meta = hasClothCollisionMetadata(object);
  if (meta.active) return true;
  const lower = (object.name || '').toLowerCase();
  return (
    lower.includes('skirt') ||
    lower.includes('dress_unified') ||
    lower.includes('cape_skinned')
  );
}

/**
 * Resolves the active leg & torso capsules in the root object's local coordinate frame
 * by locating canonical bone names (works on both live HumanoidRig and reimported GLB hierarchies).
 */
export function buildPoseCapsulesFromHierarchy(
  root: THREE.Object3D,
  metrics: BodyMetrics
): PoseCapsule[] {
  root.updateMatrixWorld(true);
  _invRoot.copy(root.matrixWorld).invert();

  const findBone = (name: string): THREE.Object3D | null => root.getObjectByName(name) ?? null;

  const thighL = findBone('Thigh_L');
  const shinL = findBone('Shin_L');
  const footL = findBone('Foot_L');
  const thighR = findBone('Thigh_R');
  const shinR = findBone('Shin_R');
  const footR = findBone('Foot_R');
  const hips = findBone('Hips');
  const chest = findBone('Chest');

  const toLocal = (obj: THREE.Object3D): THREE.Vector3 => {
    const p = new THREE.Vector3();
    obj.getWorldPosition(p);
    p.applyMatrix4(_invRoot);
    return p;
  };

  const capsules: PoseCapsule[] = [];
  if (thighL && shinL) {
    capsules.push({
      id: 'leg:thighL',
      region: 'thighL',
      start: toLocal(thighL),
      end: toLocal(shinL),
      radius: metrics.legRadius * 1.28,
    });
  }
  if (shinL && footL) {
    capsules.push({
      id: 'leg:shinL',
      region: 'shinL',
      start: toLocal(shinL),
      end: toLocal(footL),
      radius: metrics.legRadius * 1.08,
    });
  }
  if (thighR && shinR) {
    capsules.push({
      id: 'leg:thighR',
      region: 'thighR',
      start: toLocal(thighR),
      end: toLocal(shinR),
      radius: metrics.legRadius * 1.28,
    });
  }
  if (shinR && footR) {
    capsules.push({
      id: 'leg:shinR',
      region: 'shinR',
      start: toLocal(shinR),
      end: toLocal(footR),
      radius: metrics.legRadius * 1.08,
    });
  }
  if (hips && chest) {
    capsules.push({
      id: 'torso:backCore',
      region: 'back',
      start: toLocal(hips),
      end: toLocal(chest),
      radius: Math.max(metrics.torsoDepth * 0.62, metrics.hipOffsetX * 1.15),
    });
  }
  return capsules;
}

/**
 * Precomputes per-bone matrices that map mesh-local rest positions directly into
 * root-local posed positions:
 *   B_j = (invRoot * mesh.matrixWorld * mesh.bindMatrixInverse) * bone[j].matrixWorld * boneInverses[j] * mesh.bindMatrix
 */
function computeBoneRootMatrices(
  mesh: THREE.SkinnedMesh,
  invRoot: THREE.Matrix4
): THREE.Matrix4[] {
  mesh.skeleton.update();
  _meshPrefix.multiplyMatrices(invRoot, mesh.matrixWorld).multiply(mesh.bindMatrixInverse);

  const bones = mesh.skeleton.bones;
  const inverses = mesh.skeleton.boneInverses;
  const matrices: THREE.Matrix4[] = new Array(bones.length);
  const tmp = new THREE.Matrix4();

  for (let i = 0; i < bones.length; i++) {
    tmp.multiplyMatrices(bones[i].matrixWorld, inverses[i]);
    const m = new THREE.Matrix4().multiplyMatrices(_meshPrefix, tmp).multiply(mesh.bindMatrix);
    matrices[i] = m;
  }
  return matrices;
}

function accumulateSkinMatrix(
  out: THREE.Matrix4,
  boneMatrices: readonly THREE.Matrix4[],
  skinIndex: THREE.BufferAttribute,
  skinWeight: THREE.BufferAttribute,
  vertexIndex: number
): void {
  const te = out.elements;
  for (let k = 0; k < 16; k++) te[k] = 0;

  const i0 = skinIndex.getX(vertexIndex);
  const i1 = skinIndex.getY(vertexIndex);
  const i2 = skinIndex.getZ(vertexIndex);
  const i3 = skinIndex.getW(vertexIndex);

  const w0 = skinWeight.getX(vertexIndex);
  const w1 = skinWeight.getY(vertexIndex);
  const w2 = skinWeight.getZ(vertexIndex);
  const w3 = skinWeight.getW(vertexIndex);

  const pairs: ReadonlyArray<readonly [number, number]> = [
    [i0, w0],
    [i1, w1],
    [i2, w2],
    [i3, w3],
  ];

  let totalWeight = 0;
  for (const [boneIdx, weight] of pairs) {
    if (weight <= 0 || boneIdx < 0 || boneIdx >= boneMatrices.length) continue;
    totalWeight += weight;
    const be = boneMatrices[boneIdx].elements;
    for (let k = 0; k < 16; k++) {
      te[k] += be[k] * weight;
    }
  }

  if (totalWeight <= 1e-6) {
    out.identity();
  } else if (Math.abs(totalWeight - 1) > 1e-4) {
    const inv = 1 / totalWeight;
    for (let k = 0; k < 16; k++) te[k] *= inv;
  }
}

const _vAxis = new THREE.Vector3();

function pushPointOutsideCapsule(
  point: THREE.Vector3,
  restPosition: THREE.Vector3,
  capsule: PoseCapsule,
  clearanceMeters: number,
  isCape: boolean
): boolean {
  _vAb.subVectors(capsule.end, capsule.start);
  const abLenSq = Math.max(_vAb.lengthSq(), 1e-6);
  const t = THREE.MathUtils.clamp(
    _vDelta.subVectors(point, capsule.start).dot(_vAb) / abLenSq,
    0,
    1
  );
  _vClosest.copy(capsule.start).addScaledVector(_vAb, t);
  _vDelta.subVectors(point, _vClosest);
  const dist = _vDelta.length();
  const minAllowed = capsule.radius + clearanceMeters;
  if (dist >= minAllowed) return false;

  if (isCape) {
    // Capes must always drape posteriorly (-Z) and slightly upward over backward-kicked legs.
    _vRadial.set(restPosition.x * 0.35, 0.35, -1).normalize();
  } else {
    _vRadial.set(restPosition.x + 1e-5, 0, restPosition.z).normalize();
  }

  if (dist > 1e-4) {
    _vDir.copy(_vDelta).divideScalar(dist);
  } else {
    _vDir.copy(_vRadial);
  }

  if (_vDir.dot(_vRadial) < 0.14) {
    _vDir.copy(_vRadial);
  }
  _vDir.lerp(_vRadial, isCape ? 0.72 : 0.65);

  // Along the cylinder shaft (0 < t < 1), project the push direction strictly perpendicular
  // to the capsule axis so a horizontal kicking shin never slides the vertex along its shaft.
  if (t > 1e-3 && t < 1 - 1e-3) {
    const abLen = Math.sqrt(abLenSq);
    _vAxis.copy(_vAb).divideScalar(abLen);
    _vDir.addScaledVector(_vAxis, -_vDir.dot(_vAxis));
    if (_vDir.lengthSq() < 1e-5) {
      // Fallback guaranteed perpendicular outward vector
      _vDir.set(0, 1, 0);
      _vDir.addScaledVector(_vAxis, -_vDir.dot(_vAxis));
      if (_vDir.lengthSq() < 1e-5) {
        _vDir.set(1, 0, 0);
        _vDir.addScaledVector(_vAxis, -_vDir.dot(_vAxis));
      }
    }
  }

  _vDir.normalize();
  point.copy(_vClosest).addScaledVector(_vDir, minAllowed);
  return true;
}

function getOrCaptureRestPositions(mesh: THREE.SkinnedMesh): Float32Array {
  const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
  const existing = mesh.userData.dynamicClothRest as Float32Array | undefined;
  if (existing && existing.length === posAttr.array.length) {
    return existing;
  }
  const copy = new Float32Array(posAttr.array);
  Object.defineProperty(mesh.userData, 'dynamicClothRest', {
    value: copy,
    enumerable: false,
    configurable: true,
  });
  return copy;
}

/**
 * Computes exact pre-skinning rest-space vertex deltas (`Float32Array` of length `count * 3`)
 * so that GPU linear-blend skinning (`M_skin * (rest + delta)`) lands cleanly outside
 * all active leg and back-torso capsules.
 */
export function computeDynamicClothRestDeltas(
  mesh: THREE.SkinnedMesh,
  restPositions: Float32Array,
  capsules: readonly PoseCapsule[],
  hipY: number,
  isCape: boolean,
  invRoot: THREE.Matrix4
): { deltas: Float32Array; maxDeltaMeters: number; movedVertices: number } {
  const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
  const skinIndex = mesh.geometry.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWeight = mesh.geometry.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const count = posAttr.count;
  const deltas = new Float32Array(count * 3);

  if (!skinIndex || !skinWeight || count === 0) {
    return { deltas, maxDeltaMeters: 0, movedVertices: 0 };
  }

  const boneMatrices = computeBoneRootMatrices(mesh, invRoot);
  const relevantCapsules = isCape
    ? capsules
    : capsules.filter((c) => c.region !== 'back');

  let maxDeltaMeters = 0;
  let movedVertices = 0;

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    _vRest.set(restPositions[o], restPositions[o + 1], restPositions[o + 2]);
    if (!Number.isFinite(_vRest.x) || !Number.isFinite(_vRest.y) || !Number.isFinite(_vRest.z)) {
      continue;
    }

    accumulateSkinMatrix(_skinMatrix, boneMatrices, skinIndex, skinWeight, i);
    _vSkinned.copy(_vRest).applyMatrix4(_skinMatrix);

    if (!isCape && _vSkinned.y > hipY + 0.045) {
      continue;
    }

    _vResolved.copy(_vSkinned);
    let pushed = false;
    for (let pass = 0; pass < 3; pass++) {
      for (const capsule of relevantCapsules) {
        if (pushPointOutsideCapsule(_vResolved, _vRest, capsule, CLOTH_CLEARANCE_METERS, isCape)) {
          pushed = true;
        }
      }
    }

    if (!pushed) continue;

    // Map resolved root-space point back through M_skin^-1 into rest space
    const det = _skinMatrix.determinant();
    if (Math.abs(det) < 1e-6) continue;
    _invSkinMatrix.copy(_skinMatrix).invert();
    _vRestResolved.copy(_vResolved).applyMatrix4(_invSkinMatrix);

    let dx = _vRestResolved.x - _vRest.x;
    let dy = _vRestResolved.y - _vRest.y;
    let dz = _vRestResolved.z - _vRest.z;
    const mag = Math.hypot(dx, dy, dz);
    if (!Number.isFinite(mag) || mag < 1e-5) continue;

    if (mag > MAX_CORRECTION_METERS) {
      const clampScale = MAX_CORRECTION_METERS / mag;
      dx *= clampScale;
      dy *= clampScale;
      dz *= clampScale;
    }

    deltas[o] = dx;
    deltas[o + 1] = dy;
    deltas[o + 2] = dz;
    movedVertices++;
    if (mag > maxDeltaMeters) maxDeltaMeters = Math.min(mag, MAX_CORRECTION_METERS);
  }

  return { deltas, maxDeltaMeters, movedVertices };
}

/**
 * Canonical real-time CPU dynamic cloth collision solver (Fix A06/A07).
 * Operates completely outside GLSL shaders so live viewport behavior matches
 * exported GLB morph-baked deformation 1:1.
 */
export function updateDynamicClothCollisions(
  root: THREE.Object3D,
  rig: HumanoidRig,
  metrics: BodyMetrics
): number {
  const capsules = buildPoseCapsulesFromHierarchy(rig.root, metrics);
  _invRoot.copy(rig.root.matrixWorld).invert();

  let updatedMeshes = 0;

  root.traverse((object) => {
    if (!(object instanceof THREE.SkinnedMesh)) return;
    if (object.userData.isDiagnosticOverlay || object.userData.isWireframeOverlay) return;

    const meta = hasClothCollisionMetadata(object);
    if (!meta.active) return;

    const posAttr = object.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!posAttr || posAttr.count === 0) return;

    const rest = getOrCaptureRestPositions(object);
    const hipY = Number.isFinite(meta.hipY) ? meta.hipY : metrics.hipY;

    const { deltas, movedVertices } = computeDynamicClothRestDeltas(
      object,
      rest,
      capsules,
      hipY,
      meta.isCape,
      _invRoot
    );

    const arr = posAttr.array as Float32Array;
    if (movedVertices === 0 && object.userData.dynamicClothAtRest === true) {
      return;
    }

    for (let i = 0; i < arr.length; i++) {
      arr[i] = rest[i] + deltas[i];
    }
    posAttr.needsUpdate = true;
    object.userData.dynamicClothAtRest = movedVertices === 0;
    updatedMeshes++;
  });

  return updatedMeshes;
}

/**
 * Evaluates posed dynamic cloth vertices (including active glTF morphTargetInfluences!)
 * against the posed leg and back-torso capsules. Works identically on live Three.js rigs
 * AND on reimported GLB scenes loaded via GLTFLoader.
 */
export function measureDynamicClothPenetration(
  root: THREE.Object3D,
  metrics: BodyMetrics,
  options: { clipId?: AnimationId; timeSec?: number } = {}
): DynamicClothPenetrationReport {
  const capsules = buildPoseCapsulesFromHierarchy(root, metrics);
  _invRoot.copy(root.matrixWorld).invert();

  const diagnostics: ContactDiagnostic[] = [];
  let evaluatedMeshes = 0;
  let maxPenetrationMm = 0;
  let totalPenetratingVertices = 0;

  root.traverse((object) => {
    if (!isDynamicClothMesh(object) || object.userData.isOutline) return;

    const posAttr = object.geometry.attributes.position as THREE.BufferAttribute | undefined;
    const skinIndex = object.geometry.attributes.skinIndex as THREE.BufferAttribute | undefined;
    const skinWeight = object.geometry.attributes.skinWeight as THREE.BufferAttribute | undefined;
    if (!posAttr || !skinIndex || !skinWeight || posAttr.count === 0) return;

    evaluatedMeshes++;
    const meta = hasClothCollisionMetadata(object);
    const hipY = Number.isFinite(meta.hipY) ? meta.hipY : metrics.hipY;
    const isCape = meta.isCape;
    const relevantCapsules = isCape ? capsules : capsules.filter((c) => c.region !== 'back');

    const boneMatrices = computeBoneRootMatrices(object, _invRoot);
    const morphPosList = object.geometry.morphAttributes.position as THREE.BufferAttribute[] | undefined;
    const morphInfluences = object.morphTargetInfluences;
    const morphRelative = object.geometry.morphTargetsRelative !== false;

    let meshWorstPenMeters = 0;
    let meshPenCount = 0;
    let worstPoint = new THREE.Vector3();
    let worstNormal = new THREE.Vector3(0, 0, 1);
    let worstCapsuleRegion: PoseCapsule['region'] = 'thighL';

    for (let i = 0; i < posAttr.count; i++) {
      _vRest.fromBufferAttribute(posAttr, i);

      // Apply active glTF 2.0 morph target weights before skinning (identical to GPU pipeline)
      if (morphPosList && morphInfluences && morphPosList.length > 0) {
        const countM = Math.min(morphPosList.length, morphInfluences.length);
        for (let m = 0; m < countM; m++) {
          const w = morphInfluences[m];
          if (!w || Math.abs(w) < 1e-6) continue;
          const mAttr = morphPosList[m];
          if (morphRelative) {
            _vRest.x += mAttr.getX(i) * w;
            _vRest.y += mAttr.getY(i) * w;
            _vRest.z += mAttr.getZ(i) * w;
          } else {
            _vRest.x += (mAttr.getX(i) - posAttr.getX(i)) * w;
            _vRest.y += (mAttr.getY(i) - posAttr.getY(i)) * w;
            _vRest.z += (mAttr.getZ(i) - posAttr.getZ(i)) * w;
          }
        }
      }

      accumulateSkinMatrix(_skinMatrix, boneMatrices, skinIndex, skinWeight, i);
      _vSkinned.copy(_vRest).applyMatrix4(_skinMatrix);

      if (!isCape && _vSkinned.y > hipY + 0.045) continue;

      for (const capsule of relevantCapsules) {
        _vAb.subVectors(capsule.end, capsule.start);
        const abLenSq = Math.max(_vAb.lengthSq(), 1e-6);
        const t = THREE.MathUtils.clamp(
          _vDelta.subVectors(_vSkinned, capsule.start).dot(_vAb) / abLenSq,
          0,
          1
        );
        _vClosest.copy(capsule.start).addScaledVector(_vAb, t);
        _vDelta.subVectors(_vSkinned, _vClosest);
        const dist = _vDelta.length();
        const penetration = capsule.radius - dist;
        if (penetration > 0.001) {
          meshPenCount++;
          totalPenetratingVertices++;
          if (penetration > meshWorstPenMeters) {
            meshWorstPenMeters = penetration;
            worstPoint.copy(_vSkinned).applyMatrix4(root.matrixWorld);
            if (dist > 1e-4) {
              worstNormal.copy(_vDelta).divideScalar(dist);
            } else {
              worstNormal.set(0, 0, isCape ? -1 : 1);
            }
            worstCapsuleRegion = capsule.region;
          }
        }
      }
    }

    const meshPenMm = Math.round(meshWorstPenMeters * 10000) / 10;
    if (meshPenMm > maxPenetrationMm) maxPenetrationMm = meshPenMm;

    if (meshPenMm > 1.5) {
      const category = classifyMeshParticipantCategory(object);
      const participantId =
        typeof object.userData.participantId === 'string'
          ? object.userData.participantId
          : object.name || category;
      diagnostics.push({
        id: `dynamic:${participantId}:${options.clipId ?? 'pose'}:${(options.timeSec ?? 0).toFixed(2)}`,
        severity: meshPenMm > 5.0 ? 'critical' : 'warning',
        confidence: 'proxy',
        status: 'penetrating',
        participantA: `poseCapsule:${worstCapsuleRegion}`,
        participantB: participantId,
        categoryA: 'anatomy',
        categoryB: category,
        policy: 'forbidden',
        region: worstCapsuleRegion,
        penetrationMm: meshPenMm,
        clearanceMm: -meshPenMm,
        point: [
          Math.round(worstPoint.x * 10000) / 10000,
          Math.round(worstPoint.y * 10000) / 10000,
          Math.round(worstPoint.z * 10000) / 10000,
        ],
        normal: [
          Math.round(worstNormal.x * 1000) / 1000,
          Math.round(worstNormal.y * 1000) / 1000,
          Math.round(worstNormal.z * 1000) / 1000,
        ],
        clipId: options.clipId,
        timeSec: options.timeSec,
        message: `${object.name || category} penetra ${meshPenMm.toFixed(1)} mm em ${worstCapsuleRegion} (${meshPenCount} vértices) em ${options.clipId ?? 'pose'} t=${(options.timeSec ?? 0).toFixed(2)}s.`,
      });
    }
  });

  return {
    evaluatedMeshes,
    maxPenetrationMm: Math.round(maxPenetrationMm * 10) / 10,
    penetratingVertices: totalPenetratingVertices,
    diagnostics,
  };
}

/**
 * Bakes deterministic CPU dynamic cloth collisions into standard glTF 2.0 morph targets
 * and synchronized `morphTargetInfluences` animation tracks across all export AnimationClips.
 *
 * Because the correction lives in real glTF morph target deltas + keyframe tracks (not in
 * viewport-only GLSL shaders), skirts, dresses, capes, and long coats stay collision-free
 * after GLB export and reimport in Blender, Unity, Godot, Unreal, or GLTFLoader (Gate G6).
 */
export function bakeDynamicClothIntoExportClips(
  exportScene: THREE.Group,
  metrics: BodyMetrics,
  clips: THREE.AnimationClip[],
  config: CharacterConfig
): DynamicBakeSummary {
  if (clips.length === 0 || config.artStyle === 'voxel') {
    return { bakedMeshes: 0, totalMorphTargets: 0, updatedClips: 0 };
  }

  // Locate dynamic cloth SkinnedMeshes inside the export clone and ensure unique deterministic names
  const clothMeshes: THREE.SkinnedMesh[] = [];
  const usedNames = new Set<string>();
  exportScene.traverse((obj) => {
    if (isDynamicClothMesh(obj) && !obj.userData.isOutline) {
      let name = obj.name || 'DynamicCloth_Skinned';
      if (usedNames.has(name)) {
        let suffix = 2;
        while (usedNames.has(`${name}_${suffix}`)) suffix++;
        name = `${name}_${suffix}`;
        obj.name = name;
      }
      usedNames.add(name);
      clothMeshes.push(obj);
    }
  });

  if (clothMeshes.length === 0) {
    return { bakedMeshes: 0, totalMorphTargets: 0, updatedClips: 0 };
  }

  // Capture clean rest geometry (if live viewport had a posed CPU delta applied, use dynamicClothRest!)
  const restBuffers = new Map<THREE.SkinnedMesh, Float32Array>();
  for (const mesh of clothMeshes) {
    const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const savedRest = mesh.userData.dynamicClothRest as Float32Array | undefined;
    const cleanRest =
      savedRest && savedRest.length === posAttr.array.length
        ? new Float32Array(savedRest)
        : new Float32Array(posAttr.array);

    // Clone geometry so export morph targets never mutate live viewport geometry
    mesh.geometry = mesh.geometry.clone();
    const clonedPos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    (clonedPos.array as Float32Array).set(cleanRest);
    clonedPos.needsUpdate = true;
    restBuffers.set(mesh, cleanRest);
  }

  // Snapshot export scene bone transforms so we leave exportScene in clean rest pose after baking
  const boneSnapshots: Array<{
    bone: THREE.Bone;
    pos: THREE.Vector3;
    quat: THREE.Quaternion;
    scale: THREE.Vector3;
  }> = [];
  exportScene.traverse((obj) => {
    if (obj instanceof THREE.Bone) {
      boneSnapshots.push({
        bone: obj,
        pos: obj.position.clone(),
        quat: obj.quaternion.clone(),
        scale: obj.scale.clone(),
      });
    }
  });

  // Collect per-mesh morph targets across all clips using an AnimationMixer on exportScene
  interface MeshClipSamples {
    times: number[];
    targetIndices: Array<number | null>;
  }

  const perMeshTargets = new Map<THREE.SkinnedMesh, Array<{ name: string; deltas: Float32Array }>>();
  const perMeshClipData = new Map<THREE.SkinnedMesh, Map<THREE.AnimationClip, MeshClipSamples>>();
  for (const mesh of clothMeshes) {
    perMeshTargets.set(mesh, []);
    perMeshClipData.set(mesh, new Map());
  }

  const mixer = new THREE.AnimationMixer(exportScene);
  const updatedClipSet = new Set<THREE.AnimationClip>();

  try {
    for (const clip of clips) {
      // Sample each clip at deterministic keyframes matching its bone sampling cadence (up to 10 segments)
      const sampleSteps = clip.name === 'Idle' || clip.name === 'Grip' ? 4 : 10;
      const times: number[] = [];
      for (let s = 0; s <= sampleSteps; s++) {
        times.push((s / sampleSteps) * clip.duration);
      }

      for (const mesh of clothMeshes) {
        perMeshClipData.get(mesh)!.set(clip, {
          times,
          targetIndices: new Array(times.length).fill(null),
        });
      }

      const action = mixer.clipAction(clip);
      action.reset();
      action.play();

      for (let s = 0; s < times.length; s++) {
        // Restore baseline bone poses before sampling exact clip time
        for (const snap of boneSnapshots) {
          snap.bone.position.copy(snap.pos);
          snap.bone.quaternion.copy(snap.quat);
          snap.bone.scale.copy(snap.scale);
        }
        mixer.setTime(times[s]);
        exportScene.updateMatrixWorld(true);
        _invRoot.copy(exportScene.matrixWorld).invert();
        const capsules = buildPoseCapsulesFromHierarchy(exportScene, metrics);

        for (const mesh of clothMeshes) {
          const rest = restBuffers.get(mesh)!;
          const meta = hasClothCollisionMetadata(mesh);
          const hipY = Number.isFinite(meta.hipY) ? meta.hipY : metrics.hipY;
          const { deltas, maxDeltaMeters } = computeDynamicClothRestDeltas(
            mesh,
            rest,
            capsules,
            hipY,
            meta.isCape,
            _invRoot
          );

          if (maxDeltaMeters >= 0.001) {
            const targets = perMeshTargets.get(mesh)!;
            const targetIndex = targets.length;
            targets.push({
              name: `cloth_${clip.name.toLowerCase()}_f${s}`,
              deltas,
            });
            perMeshClipData.get(mesh)!.get(clip)!.targetIndices[s] = targetIndex;
          }
        }
      }

      action.stop();
      mixer.uncacheClip(clip);
    }
  } finally {
    mixer.stopAllAction();
    for (const snap of boneSnapshots) {
      snap.bone.position.copy(snap.pos);
      snap.bone.quaternion.copy(snap.quat);
      snap.bone.scale.copy(snap.scale);
    }
    exportScene.updateMatrixWorld(true);
  }

  let bakedMeshes = 0;
  let totalMorphTargets = 0;

  for (const mesh of clothMeshes) {
    const targets = perMeshTargets.get(mesh)!;
    if (targets.length === 0) continue;

    bakedMeshes++;
    totalMorphTargets += targets.length;

    // Attach relative position morph targets (glTF 2.0 native format)
    mesh.geometry.morphTargetsRelative = true;
    mesh.geometry.morphAttributes.position = targets.map(
      (t) => new THREE.Float32BufferAttribute(t.deltas, 3)
    );
    mesh.morphTargetDictionary = {};
    targets.forEach((t, idx) => {
      mesh.morphTargetDictionary![t.name] = idx;
    });
    mesh.morphTargetInfluences = new Array(targets.length).fill(0);

    // Append synchronized morphTargetInfluences track to every clip (zeroed on clips without collision)
    const clipMap = perMeshClipData.get(mesh)!;
    for (const clip of clips) {
      const sampleData = clipMap.get(clip);
      if (!sampleData) continue;
      const values = new Float32Array(sampleData.times.length * targets.length);
      for (let s = 0; s < sampleData.times.length; s++) {
        const activeIdx = sampleData.targetIndices[s];
        if (activeIdx !== null) {
          values[s * targets.length + activeIdx] = 1;
        }
      }
      clip.tracks.push(
        new THREE.NumberKeyframeTrack(
          `${mesh.name}.morphTargetInfluences`,
          sampleData.times,
          Array.from(values)
        )
      );
      updatedClipSet.add(clip);
    }
  }

  // Silence unused _vA / _vB if any linter checks
  void _vA;
  void _vB;

  return {
    bakedMeshes,
    totalMorphTargets,
    updatedClips: updatedClipSet.size,
  };
}
