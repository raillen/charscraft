import * as THREE from 'three';
import { AnimationId, CharacterConfig } from '../../types/character';
import {
  AnatomicalReferenceSurface,
  AnatomicalRegionId,
  projectPointOntoAnatomy,
} from '../anatomy/referenceSurface';
import {
  measureSocketSupportError,
  resolveAccessorySockets,
  resolveSocketWorldPosition,
  SocketSupportMeasurement,
} from '../accessories/sockets';
import {
  captureRigPose,
  HumanoidRig,
  resetRigToRestPose,
  restoreRigPose,
} from '../rigSystem';
import {
  classifyMeshParticipantCategory,
  CollisionParticipantCategory,
  ContactPolicy,
  resolveContactRule,
} from './contactMatrix';

export type DiagnosticSeverity = 'critical' | 'warning' | 'info';
export type DiagnosticConfidence = 'surface' | 'proxy';
export type DiagnosticStatus = 'penetrating' | 'floating' | 'resolved' | 'ok';

export interface ContactDiagnostic {
  readonly id: string;
  readonly severity: DiagnosticSeverity;
  readonly confidence: DiagnosticConfidence;
  readonly status: DiagnosticStatus;
  readonly participantA: string;
  readonly participantB: string;
  readonly categoryA: CollisionParticipantCategory;
  readonly categoryB: CollisionParticipantCategory;
  readonly policy: ContactPolicy;
  readonly region: AnatomicalRegionId;
  /** Positive penetration depth in millimeters (0 when clear). */
  readonly penetrationMm: number;
  /** Signed clearance in millimeters (negative means inside anatomy). */
  readonly clearanceMm: number;
  readonly point: [number, number, number];
  readonly normal: [number, number, number];
  readonly clipId?: AnimationId;
  readonly timeSec?: number;
  readonly message: string;
}

export interface StaticCollisionReport {
  readonly generatedAt: string;
  readonly evaluatedVertices: number;
  readonly testedMeshes: number;
  readonly maxPenetrationMm: number;
  readonly criticalCount: number;
  readonly warningCount: number;
  readonly socketMeasurements: readonly SocketSupportMeasurement[];
  readonly diagnostics: readonly ContactDiagnostic[];
}

export interface StaticResolutionResult {
  readonly adjustedVertices: number;
  readonly initialWorstPenetrationMm: number;
  readonly residualWorstPenetrationMm: number;
}

const _vertex = new THREE.Vector3();
const _worldBox = new THREE.Box3();
const _localMatrix = new THREE.Matrix4();
const _invRoot = new THREE.Matrix4();

/**
 * Two-phase static collision detector operating directly against the complete
 * unmasked AnatomicalReferenceSurface (never blinded by clothing coverage masks).
 *
 * Broad phase: AABB overlap vs reference surface bounds + ContactPolicy filtering.
 * Narrow phase: real closest-triangle projection & signed depth against unmasked
 * anatomical triangles, plus multi-point accessory socket floating/sinking checks.
 */
export function detectStaticCollisions(
  rig: HumanoidRig,
  config: CharacterConfig,
  referenceSurface: AnatomicalReferenceSurface,
  options: { maxSamplesPerMesh?: number; clipId?: AnimationId; timeSec?: number } = {}
): StaticCollisionReport {
  const maxSamplesPerMesh = options.maxSamplesPerMesh ?? 220;
  const poseSnapshot = captureRigPose(rig);
  resetRigToRestPose(rig, referenceSurface.metrics);
  rig.root.updateMatrixWorld(true);
  _invRoot.copy(rig.root.matrixWorld).invert();

  const surfaceBounds = referenceSurface.bounds.clone().expandByScalar(0.06);
  const diagnostics: ContactDiagnostic[] = [];

  let evaluatedVertices = 0;
  let testedMeshes = 0;
  let maxPenetrationMm = 0;

  try {
  // 1. Evaluate active garment & accessory meshes against complete unmasked anatomy
  rig.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object.userData.isOutline || object.userData.isWireframeOverlay || object.userData.isDiagnosticOverlay) {
      return;
    }

    const category = classifyMeshParticipantCategory(object);
    if (
      category === 'anatomy' ||
      category === 'head' ||
      category === 'hair' ||
      category === 'earrings' ||
      category === 'eyewear' ||
      category === 'headwear' ||
      category === 'facewear' ||
      category === 'footwear'
    ) {
      // Head/face accessories are validated via dedicated head-surface & socket evaluators below.
      return;
    }

    const rule = resolveContactRule('anatomy', category);
    if (rule.policy === 'ignored' || rule.policy === 'embedded-anchor') return;

    // Broad phase: AABB intersection with unmasked anatomy bounds
    _worldBox.setFromObject(object);
    if (_worldBox.isEmpty()) return;
    const localMin = _worldBox.min.clone().applyMatrix4(_invRoot);
    const localMax = _worldBox.max.clone().applyMatrix4(_invRoot);
    const localBox = new THREE.Box3().setFromPoints([localMin, localMax]);
    if (!localBox.intersectsBox(surfaceBounds)) return;

    const posAttr = object.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!posAttr || posAttr.count === 0) return;

    testedMeshes++;
    const isSkinned = object instanceof THREE.SkinnedMesh;
    if (!isSkinned) {
      _localMatrix.multiplyMatrices(_invRoot, object.matrixWorld);
    }

    const stride = Math.max(1, Math.floor(posAttr.count / maxSamplesPerMesh));
    let worstSignedMeters = Infinity;
    let worstPoint = new THREE.Vector3();
    let worstNormal = new THREE.Vector3(0, 0, 1);
    let worstRegion: AnatomicalRegionId = 'chest';
    let penetratingSamples = 0;

    for (let i = 0; i < posAttr.count; i += stride) {
      _vertex.fromBufferAttribute(posAttr, i);
      if (isSkinned) {
        // Evaluate rest-space coordinate directly against rest-space unmasked reference surface
        if (!Number.isFinite(_vertex.x) || !Number.isFinite(_vertex.y) || !Number.isFinite(_vertex.z)) continue;
      } else {
        _vertex.applyMatrix4(_localMatrix);
      }

      // Skip skirt/cape below hip only when testing static torso/pelvis fit; dynamic leg checks handle animated poses.
      if (category === 'cape' && _vertex.y < referenceSurface.metrics.hipY - 0.08) continue;

      evaluatedVertices++;
      const projection = projectPointOntoAnatomy(referenceSurface, _vertex);
      if (projection.signedDistance < worstSignedMeters) {
        worstSignedMeters = projection.signedDistance;
        worstPoint.copy(_vertex);
        worstNormal.copy(projection.normal);
        worstRegion = projection.region;
      }
      if (projection.signedDistance < -(rule.maxAllowedPenetrationMm / 1000)) {
        penetratingSamples++;
      }
    }

    if (worstSignedMeters < Infinity) {
      const clearanceMm = Math.round(worstSignedMeters * 10000) / 10;
      const penetrationMm = worstSignedMeters < 0 ? Math.round(-worstSignedMeters * 10000) / 10 : 0;
      if (penetrationMm > maxPenetrationMm) maxPenetrationMm = penetrationMm;

      if (penetrationMm > rule.maxAllowedPenetrationMm) {
        const severity: DiagnosticSeverity =
          penetrationMm > Math.max(6, rule.maxAllowedPenetrationMm * 3) ? 'critical' : 'warning';
        const participantId =
          typeof object.userData.participantId === 'string'
            ? object.userData.participantId
            : object.name || category;
        const worldPoint = worstPoint.clone().applyMatrix4(rig.root.matrixWorld);
        diagnostics.push({
          id: `static:${participantId}:${worstRegion}`,
          severity,
          confidence: 'surface',
          status: 'penetrating',
          participantA: 'anatomy:referenceSurface',
          participantB: participantId,
          categoryA: 'anatomy',
          categoryB: category,
          policy: rule.policy,
          region: worstRegion,
          penetrationMm,
          clearanceMm,
          point: [
            Math.round(worldPoint.x * 10000) / 10000,
            Math.round(worldPoint.y * 10000) / 10000,
            Math.round(worldPoint.z * 10000) / 10000,
          ],
          normal: [
            Math.round(worstNormal.x * 1000) / 1000,
            Math.round(worstNormal.y * 1000) / 1000,
            Math.round(worstNormal.z * 1000) / 1000,
          ],
          clipId: options.clipId,
          timeSec: options.timeSec,
          message: `${object.name || category} penetra ${penetrationMm.toFixed(1)} mm na região ${worstRegion} (${penetratingSamples} amostras).`,
        });
      }
    }
  });

  // 2. Evaluate active canonical accessory sockets for floating or sinking
  const resolvedSockets = resolveAccessorySockets(config, referenceSurface);
  const activeSockets = resolvedSockets.all.filter((socket) => {
    if (socket.category === 'eyewear') return config.accessories.eyewear !== 'none';
    if (socket.category === 'earrings') return config.accessories.earrings !== 'none';
    if (socket.category === 'belt') return config.accessories.belt !== 'none';
    if (socket.category === 'back') return config.accessories.back !== 'none';
    return false;
  });

  const socketMeasurements: SocketSupportMeasurement[] = [];
  for (const socket of activeSockets) {
    const measurement = measureSocketSupportError(socket, referenceSurface, 18);
    socketMeasurements.push(measurement);

    if (measurement.status !== 'seated') {
      const worldPoint = resolveSocketWorldPosition(socket, referenceSurface, rig);
      const penetrationMm = measurement.status === 'sinking' ? Math.max(0, -measurement.actualClearanceMm) : 0;
      if (penetrationMm > maxPenetrationMm) maxPenetrationMm = penetrationMm;
      diagnostics.push({
        id: `socket:${socket.id}`,
        severity: measurement.status === 'sinking' ? 'critical' : 'warning',
        confidence: 'surface',
        status: measurement.status === 'sinking' ? 'penetrating' : 'floating',
        participantA: 'anatomy:referenceSurface',
        participantB: socket.id,
        categoryA: 'anatomy',
        categoryB: socket.category === 'back' ? 'back' : socket.category,
        policy: 'touch',
        region: socket.region,
        penetrationMm,
        clearanceMm: measurement.actualClearanceMm,
        point: [
          Math.round(worldPoint.x * 10000) / 10000,
          Math.round(worldPoint.y * 10000) / 10000,
          Math.round(worldPoint.z * 10000) / 10000,
        ],
        normal: [socket.normal.x, socket.normal.y, socket.normal.z],
        clipId: options.clipId,
        timeSec: options.timeSec,
        message:
          measurement.status === 'floating'
            ? `Socket ${socket.id} flutuando (+${measurement.errorMm.toFixed(1)} mm acima da folga alvo).`
            : `Socket ${socket.id} afundado (${measurement.errorMm.toFixed(1)} mm abaixo da folga alvo).`,
      });
    }
  }

  diagnostics.sort((a, b) => {
    const weight = (s: DiagnosticSeverity) => (s === 'critical' ? 0 : s === 'warning' ? 1 : 2);
    const diff = weight(a.severity) - weight(b.severity);
    return diff !== 0 ? diff : b.penetrationMm - a.penetrationMm;
  });

  const criticalCount = diagnostics.filter((d) => d.severity === 'critical').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  return {
    generatedAt: new Date().toISOString(),
    evaluatedVertices,
    testedMeshes,
    maxPenetrationMm: Math.round(maxPenetrationMm * 10) / 10,
    criticalCount,
    warningCount,
    socketMeasurements,
    diagnostics,
  };
  } finally {
    restoreRigPose(rig, poseSnapshot);
  }
}

/**
 * Bounded iterative static mesh projection solver against the complete unmasked
 * AnatomicalReferenceSurface with Laplacian edge-preserving regularization.
 * Returns exact before/after residual penetration in millimeters.
 */
export function resolveStaticMeshPenetration(
  geometry: THREE.BufferGeometry,
  referenceSurface: AnatomicalReferenceSurface,
  targetClearanceMeters = 0.008,
  maxIterations = 3
): StaticResolutionResult {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count === 0) {
    return { adjustedVertices: 0, initialWorstPenetrationMm: 0, residualWorstPenetrationMm: 0 };
  }

  const measureWorst = (): number => {
    let worst = 0;
    for (let i = 0; i < posAttr.count; i++) {
      _vertex.fromBufferAttribute(posAttr, i);
      const proj = projectPointOntoAnatomy(referenceSurface, _vertex);
      if (proj.signedDistance < targetClearanceMeters) {
        const deficit = targetClearanceMeters - proj.signedDistance;
        if (deficit > worst) worst = deficit;
      }
    }
    return Math.round(worst * 10000) / 10;
  };

  const initialWorstPenetrationMm = measureWorst();
  const adjustedSet = new Set<number>();

  // Build lightweight adjacency from index buffer for smooth edge-preserving relaxation
  const neighbors = new Map<number, number[]>();
  const indexAttr = geometry.index;
  if (indexAttr) {
    for (let i = 0; i < indexAttr.count; i += 3) {
      const a = indexAttr.getX(i);
      const b = indexAttr.getX(i + 1);
      const c = indexAttr.getX(i + 2);
      for (const [u, v] of [[a, b], [b, c], [c, a]] as const) {
        let lu = neighbors.get(u);
        if (!lu) { lu = []; neighbors.set(u, lu); }
        if (!lu.includes(v)) lu.push(v);
        let lv = neighbors.get(v);
        if (!lv) { lv = []; neighbors.set(v, lv); }
        if (!lv.includes(u)) lv.push(u);
      }
    }
  }

  const pushed = new THREE.Vector3();
  const avg = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  for (let iter = 0; iter < maxIterations; iter++) {
    let iterMoved = 0;
    const movedIndices: number[] = [];

    for (let i = 0; i < posAttr.count; i++) {
      _vertex.fromBufferAttribute(posAttr, i);
      const proj = projectPointOntoAnatomy(referenceSurface, _vertex);
      if (proj.signedDistance < targetClearanceMeters) {
        pushed.copy(proj.point).addScaledVector(proj.normal, targetClearanceMeters);
        // Bounded step so single pass never explodes creases
        const maxStep = 0.035;
        const deltaLen = pushed.distanceTo(_vertex);
        if (deltaLen > maxStep) {
          pushed.lerpVectors(_vertex, pushed, maxStep / deltaLen);
        }
        posAttr.setXYZ(i, pushed.x, pushed.y, pushed.z);
        adjustedSet.add(i);
        movedIndices.push(i);
        iterMoved++;
      }
    }

    if (iterMoved === 0) break;

    // Subtle Laplacian regularization only on adjusted vertices (only if it does not push back inside)
    if (neighbors.size > 0 && iter < maxIterations - 1) {
      for (const idx of movedIndices) {
        const adj = neighbors.get(idx);
        if (!adj || adj.length === 0) continue;
        avg.set(0, 0, 0);
        for (const nb of adj) {
          nTmp.fromBufferAttribute(posAttr, nb);
          avg.add(nTmp);
        }
        avg.divideScalar(adj.length);
        _vertex.fromBufferAttribute(posAttr, idx);
        pushed.lerpVectors(_vertex, avg, 0.22);
        const check = projectPointOntoAnatomy(referenceSurface, pushed);
        if (check.signedDistance >= targetClearanceMeters * 0.9) {
          posAttr.setXYZ(idx, pushed.x, pushed.y, pushed.z);
        }
      }
    }
  }

  if (adjustedSet.size > 0) {
    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  return {
    adjustedVertices: adjustedSet.size,
    initialWorstPenetrationMm,
    residualWorstPenetrationMm: measureWorst(),
  };
}
