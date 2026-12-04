import * as THREE from 'three';
import { CharacterConfig } from '../../types/character';
import { ModularCharacterAssembly } from '../characterBuilder';
import { resolveAccessorySockets, resolveSocketWorldPosition } from '../accessories/sockets';
import { buildPoseCapsulesFromHierarchy } from '../collision/dynamicSolver';
import { disposeObject3D } from '../dispose';
import { DiagnosticDisplaySettings, DiagnosticSessionReport } from './types';

interface SavedMeshAppearance {
  material: THREE.Material | THREE.Material[];
}

const savedMeshMaterials = new WeakMap<THREE.Mesh, SavedMeshAppearance>();
const savedOutlineVisibility = new WeakMap<THREE.Object3D, boolean>();

function createNeutralClayMaterial(source: THREE.Material): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ADA599'),
    roughness: 0.78,
    metalness: 0.0,
    side: source.side,
    wireframe: false,
  });
  mat.userData.isClayOverride = true;
  mat.userData.originalMaterial = source;
  if (source.userData.clothLegCollision) {
    mat.userData.clothLegCollision = true;
    mat.userData.clothCollisionHipY = source.userData.clothCollisionHipY;
    mat.userData.clothCollisionState = source.userData.clothCollisionState;
  }
  return mat;
}

/**
 * Non-destructive Clay inspection mode (R1): replaces rendered materials with a
 * neutral matte clay shader (no textures, no outlines) without mutating CharacterConfig.
 * Restoring puts the exact original materials and outline visibilities back in place.
 */
export function applyClayModeOverride(root: THREE.Object3D, enabled: boolean): void {
  if (!enabled) {
    restoreClayModeOverride(root);
    return;
  }

  root.traverse((object) => {
    if (object.userData.isDiagnosticOverlay) return;

    if (object.userData.isOutline || object.userData.isWireframeOverlay) {
      if (!savedOutlineVisibility.has(object)) {
        savedOutlineVisibility.set(object, object.visible);
      }
      object.visible = false;
      return;
    }

    if (!(object instanceof THREE.Mesh)) return;

    // Skip if already swapped to Clay
    const firstMat = Array.isArray(object.material) ? object.material[0] : object.material;
    if (firstMat?.userData?.isClayOverride) return;

    savedMeshMaterials.set(object, { material: object.material });

    if (Array.isArray(object.material)) {
      object.material = object.material.map((m) => createNeutralClayMaterial(m));
    } else {
      object.material = createNeutralClayMaterial(object.material);
    }
  });
}

export function restoreClayModeOverride(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object.userData.isDiagnosticOverlay) return;

    if (object.userData.isOutline || object.userData.isWireframeOverlay) {
      if (savedOutlineVisibility.has(object)) {
        object.visible = savedOutlineVisibility.get(object)!;
        savedOutlineVisibility.delete(object);
      }
      return;
    }

    if (!(object instanceof THREE.Mesh)) return;

    const saved = savedMeshMaterials.get(object);
    if (!saved) return;

    const currentMats = Array.isArray(object.material) ? object.material : [object.material];
    for (const m of currentMats) {
      if (m.userData?.isClayOverride) {
        m.dispose();
      }
    }
    object.material = saved.material;
    savedMeshMaterials.delete(object);
  });
}

function tagOverlay(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    child.userData.isDiagnosticOverlay = true;
    child.castShadow = false;
    child.receiveShadow = false;
  });
}

function buildCapsuleWireframe(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  colorHex: number
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(0.001, dir.length());
  const geo = new THREE.CapsuleGeometry(radius, length, 4, 12);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    wireframe: true,
    transparent: true,
    opacity: 0.45,
    depthTest: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.addVectors(start, end).multiplyScalar(0.5);
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());
  mesh.quaternion.copy(quat);
  mesh.renderOrder = 15;
  return mesh;
}

/**
 * Rebuilds the viewport 3D diagnostic overlay group (reference surface, wireframe,
 * semantic sockets, active collision capsules, and contact points). Every child is
 * tagged `userData.isDiagnosticOverlay = true` so stats and 3D exports ignore them.
 */
export function syncDiagnosticOverlays(
  overlayGroup: THREE.Group,
  character: ModularCharacterAssembly,
  config: CharacterConfig,
  settings: DiagnosticDisplaySettings,
  report: DiagnosticSessionReport | null
): void {
  // Dispose previous overlay children cleanly
  while (overlayGroup.children.length > 0) {
    const child = overlayGroup.children[0];
    overlayGroup.remove(child);
    disposeObject3D(child);
  }

  overlayGroup.userData.isDiagnosticOverlay = true;

  const anyOverlayActive =
    settings.showReferenceSurface ||
    settings.showWireframe ||
    settings.showSockets ||
    settings.showColliders ||
    settings.showContacts;
  if (!anyOverlayActive) return;

  character.rig.root.updateMatrixWorld(true);

  // 1. Complete Unmasked Anatomical Reference Surface (R2)
  if (settings.showReferenceSurface && character.referenceSurface) {
    const refGeo = character.referenceSurface.bodyGeometry.clone();
    const refMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const refMesh = new THREE.Mesh(refGeo, refMat);
    refMesh.name = 'Diagnostic_ReferenceSurface';
    refMesh.applyMatrix4(character.rig.root.matrixWorld);
    refMesh.renderOrder = 12;
    tagOverlay(refMesh);
    overlayGroup.add(refMesh);
  }

  // 2. Clean Topology Wireframe Overlay (works independently of Clay)
  if (settings.showWireframe) {
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const wireContainer = new THREE.Group();
    wireContainer.name = 'Diagnostic_Wireframe';

    character.rig.root.traverse((obj) => {
      if (
        !(obj instanceof THREE.Mesh) ||
        obj.userData.isOutline ||
        obj.userData.isWireframeOverlay ||
        obj.userData.isDiagnosticOverlay
      ) {
        return;
      }
      if (obj instanceof THREE.SkinnedMesh) {
        const skinnedWire = new THREE.SkinnedMesh(obj.geometry.clone(), wireMat.clone());
        skinnedWire.bind(obj.skeleton, obj.bindMatrix.clone());
        skinnedWire.frustumCulled = false;
        skinnedWire.renderOrder = 13;
        wireContainer.add(skinnedWire);
      } else {
        const staticWire = new THREE.Mesh(obj.geometry.clone(), wireMat.clone());
        staticWire.applyMatrix4(obj.matrixWorld);
        staticWire.renderOrder = 13;
        wireContainer.add(staticWire);
      }
    });
    wireMat.dispose();
    tagOverlay(wireContainer);
    overlayGroup.add(wireContainer);
  }

  // 3. Semantic Accessory Sockets + Normal Vectors (R3)
  if (settings.showSockets && character.referenceSurface) {
    const sockets = resolveAccessorySockets(config, character.referenceSurface);
    const socketGroup = new THREE.Group();
    socketGroup.name = 'Diagnostic_Sockets';

    const sphereGeo = new THREE.SphereGeometry(0.011, 10, 8);
    const lineVertices: number[] = [];

    for (const socket of sockets.all) {
      const worldPos = resolveSocketWorldPosition(socket, character.referenceSurface, character.rig);
      const isActive =
        (socket.category === 'eyewear' && config.accessories.eyewear !== 'none') ||
        (socket.category === 'earrings' && config.accessories.earrings !== 'none') ||
        (socket.category === 'belt' && config.accessories.belt !== 'none') ||
        (socket.category === 'back' && config.accessories.back !== 'none');

      const mat = new THREE.MeshBasicMaterial({
        color: isActive ? 0x10b981 : 0x64748b,
        depthTest: false,
      });
      const marker = new THREE.Mesh(sphereGeo.clone(), mat);
      marker.position.copy(worldPos);
      marker.renderOrder = 18;
      socketGroup.add(marker);

      const tip = worldPos.clone().addScaledVector(socket.normal, 0.045);
      lineVertices.push(worldPos.x, worldPos.y, worldPos.z, tip.x, tip.y, tip.z);
    }
    sphereGeo.dispose();

    if (lineVertices.length > 0) {
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVertices, 3));
      const lineMat = new THREE.LineBasicMaterial({ color: 0x0ea5e9, depthTest: false });
      const lines = new THREE.LineSegments(lineGeo, lineMat);
      lines.renderOrder = 18;
      socketGroup.add(lines);
    }

    tagOverlay(socketGroup);
    overlayGroup.add(socketGroup);
  }

  // 4. Active Posed Collision Capsules (R4/R5)
  if (settings.showColliders) {
    const capsules = buildPoseCapsulesFromHierarchy(character.rig.root, character.metrics);
    const colliderGroup = new THREE.Group();
    colliderGroup.name = 'Diagnostic_Colliders';

    for (const cap of capsules) {
      const worldStart = cap.start.clone().applyMatrix4(character.rig.root.matrixWorld);
      const worldEnd = cap.end.clone().applyMatrix4(character.rig.root.matrixWorld);
      const capMesh = buildCapsuleWireframe(
        worldStart,
        worldEnd,
        cap.radius,
        cap.region === 'back' ? 0x38bdf8 : 0x14b8a6
      );
      colliderGroup.add(capMesh);
    }

    tagOverlay(colliderGroup);
    overlayGroup.add(colliderGroup);
  }

  // 5. Contact & Penetration Point Markers from Latest Report (R1/R4/R5)
  if (settings.showContacts && report) {
    const allDiagnostics = [
      ...report.staticReport.diagnostics,
      ...report.dynamicFrames.flatMap((f) => f.diagnostics),
    ];
    if (allDiagnostics.length > 0) {
      const contactGroup = new THREE.Group();
      contactGroup.name = 'Diagnostic_Contacts';
      const markerGeo = new THREE.SphereGeometry(0.015, 10, 8);
      const normalLines: number[] = [];

      for (const diag of allDiagnostics.slice(0, 60)) {
        const color =
          diag.severity === 'critical'
            ? 0xef4444
            : diag.severity === 'warning'
              ? 0xf59e0b
              : 0x0ea5e9;
        const mat = new THREE.MeshBasicMaterial({ color, depthTest: false });
        const marker = new THREE.Mesh(markerGeo.clone(), mat);
        marker.position.set(diag.point[0], diag.point[1], diag.point[2]);
        marker.renderOrder = 20;
        contactGroup.add(marker);

        normalLines.push(
          diag.point[0],
          diag.point[1],
          diag.point[2],
          diag.point[0] + diag.normal[0] * 0.055,
          diag.point[1] + diag.normal[1] * 0.055,
          diag.point[2] + diag.normal[2] * 0.055
        );
      }
      markerGeo.dispose();

      if (normalLines.length > 0) {
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(normalLines, 3));
        const lineMat = new THREE.LineBasicMaterial({ color: 0xef4444, depthTest: false });
        const lines = new THREE.LineSegments(lineGeo, lineMat);
        lines.renderOrder = 20;
        contactGroup.add(lines);
      }

      tagOverlay(contactGroup);
      overlayGroup.add(contactGroup);
    }
  }
}
