import * as THREE from 'three';
import { BodyMetrics } from '../anatomy/bodyMetrics';
import { FaceLandmarks } from '../anatomy/landmarks';
import { HeadSurfaceParams, sampleHeadSurface } from '../anatomy/faceSurface';

export interface HairClearanceParams {
  metrics: BodyMetrics;
  landmarks: FaceLandmarks;
  surfaceParams: HeadSurfaceParams;
  topFit: number;
  /** Back accessory the hair must drape over instead of penetrating. */
  back?: string;
}

interface SphereCollider {
  center: THREE.Vector3;
  radius: number;
}

/**
 * Projects hair vertices out of the actual deformed skull and out of the
 * shoulder/chest volume. Roots keep their intended padding; only intersecting
 * vertices move, so curls and clump silhouettes are preserved.
 */
export function applyHairClearance(hairGroup: THREE.Group, params: HairClearanceParams): void {
  const { metrics, landmarks, surfaceParams, topFit, back } = params;
  const centerY = surfaceParams.radius * 0.96;
  const center = new THREE.Vector3(0, centerY, 0);
  const headBoneY = metrics.hipY + metrics.torsoHeight + metrics.neckHeight;
  const shoulderY = metrics.shoulderY - headBoneY;
  const browClearY = Math.max(landmarks.leftBrow.position.y, landmarks.rightBrow.position.y) - headBoneY + surfaceParams.radius * 0.05;
  const mouthY = landmarks.mouthCenter.position.y - headBoneY;
  const eyeHalfWidth = Math.max(Math.abs(landmarks.leftEye.position.x), Math.abs(landmarks.rightEye.position.x)) * 1.08;
  const chestClearX = metrics.chestW + 0.025 + topFit * 0.016;
  const chestClearZ = metrics.torsoDepth + 0.03 + topFit * 0.016;
  const skullClearance = surfaceParams.radius * 0.045;
  const projectionClearance = skullClearance + surfaceParams.radius * 0.015;
  const shoulderRadius = metrics.armRadius * 1.28 + 0.008;

  // Accessory/cloth colliders: hair must drape over these, never penetrate them.
  const colliders: SphereCollider[] = [];
  if (back === 'backpack' || back === 'satchel' || back === 'quiver' || back === 'jetpack') {
    colliders.push({
      center: new THREE.Vector3(0, shoulderY - metrics.headRadius * 0.4, -(metrics.torsoDepth + 0.1)),
      radius: metrics.chestW * 0.95 + 0.04,
    });
  } else if (back === 'cape') {
    colliders.push({
      center: new THREE.Vector3(0, shoulderY - metrics.headRadius * 0.6, -(metrics.torsoDepth + 0.06)),
      radius: metrics.chestW * 1.05 + 0.03,
    });
  }

  const vertex = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const shoulder = new THREE.Vector3();
  const delta = new THREE.Vector3();
  hairGroup.updateMatrixWorld(true);
  const hairInverse = new THREE.Matrix4().copy(hairGroup.matrixWorld).invert();

  hairGroup.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const position = object.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!position) return;
    const toHair = hairInverse.clone().multiply(object.matrixWorld);
    const toLocal = toHair.clone().invert();

    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(toHair);

      // A few projection passes converge on the deformed (non-ellipsoidal)
      // skull surface without collapsing the curl/clump silhouette.
      for (let pass = 0; pass < 3; pass++) {
        for (const side of [-1, 1] as const) {
          shoulder.set(side * metrics.shoulderX, shoulderY, 0);
          delta.copy(vertex).sub(shoulder);
          const distanceToShoulder = delta.length();
          if (distanceToShoulder < shoulderRadius) {
            if (distanceToShoulder < 1e-5) delta.set(side, 0, 0);
            else delta.divideScalar(distanceToShoulder);
            vertex.copy(shoulder).addScaledVector(delta, shoulderRadius);
          }
        }

        // Keep long fibers out of the eye/mouth window. Bangs are already
        // constrained above the brow by their own builder.
        if (
          vertex.y > mouthY &&
          vertex.y < browClearY &&
          Math.abs(vertex.x) < eyeHalfWidth &&
          vertex.z > surfaceParams.radius * 0.35
        ) {
          vertex.y = browClearY;
        }

        if (
          vertex.y < shoulderY &&
          Math.abs(vertex.x) < chestClearX &&
          Math.abs(vertex.z) < chestClearZ
        ) {
          const side = vertex.z >= 0 ? 1 : -1;
          vertex.z = side * chestClearZ;
        }

        // Drape hair over back accessories / cape instead of letting it sink in.
        for (const col of colliders) {
          delta.copy(vertex).sub(col.center);
          const d = delta.length();
          if (d < col.radius) {
            if (d < 1e-5) delta.set(0, 0, -1);
            else delta.divideScalar(d);
            vertex.copy(col.center).addScaledVector(delta, col.radius);
          }
        }

        direction.copy(vertex).sub(center);
        const distance = direction.length();
        if (distance > 1e-6) {
          direction.divideScalar(distance);
          const surface = sampleHeadSurface(direction, surfaceParams);
          const surfaceDistance = surface.position.distanceTo(center);
          if (distance < surfaceDistance + projectionClearance) {
            vertex.copy(surface.position).addScaledVector(direction, projectionClearance);
          }
        }
      }

      vertex.applyMatrix4(toLocal);
      position.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
    position.needsUpdate = true;
    object.geometry.computeVertexNormals();
    object.geometry.computeBoundingBox();
    object.geometry.computeBoundingSphere();
  });
}
