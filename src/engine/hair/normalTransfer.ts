import * as THREE from 'three';
import { resolveHeadCenterY } from '../../core/headProfiles';
import { HeadSurfaceParams } from '../anatomy/faceSurface';

export interface HairNormalTransferParams {
  surfaceParams: HeadSurfaceParams;
  /** Optional explicit horizontal face-width ratio (defaults to surfaceParams.head.faceWidth). */
  faceWidth?: number;
}

/**
 * Resolves the proxy normal transfer blend strength [0..1] for a hair mesh by
 * its structural role. Higher values yield smoother Nintendo/Zelda/Genshin-style
 * unified dome shading; lower values preserve crisp local relief (braids, locs,
 * afro tufts).
 */
export function resolveHairMeshTransferStrength(
  meshName: string,
  explicitOverride?: number
): number {
  if (typeof explicitOverride === 'number' && Number.isFinite(explicitOverride)) {
    return THREE.MathUtils.clamp(explicitOverride, 0, 1);
  }
  if (!meshName) return 0.5;
  if (meshName === 'Hair_Root_Shadow') return 0.86;
  if (meshName === 'Scalp_Part_Line') return 0.72;
  if (
    meshName.startsWith('Crown_Cards') ||
    meshName === 'Top_Swept_Cards' ||
    meshName === 'Bun_Scalp_Sweep'
  ) {
    return 0.66;
  }
  if (
    meshName === 'Bangs_Cards' ||
    meshName === 'Bangs_Wisps' ||
    meshName === 'Long_Tip_Wisps' ||
    meshName === 'Ponytail_Tip_Wisps' ||
    meshName === 'Flyaway_Fibers' ||
    meshName === 'Baby_Hairs'
  ) {
    return 0.64;
  }
  if (
    meshName.startsWith('Curtain_Cards') ||
    meshName === 'Long_Layered_Fibers' ||
    meshName === 'Cheek_Framing_Cards' ||
    meshName === 'Mullet_Back_Cards'
  ) {
    return 0.58;
  }
  if (
    meshName.startsWith('Ponytail_') ||
    meshName.startsWith('Bun_') ||
    meshName === 'Spiky_Cards' ||
    meshName === 'Mohawk_Cards' ||
    meshName === 'Pompadour_Cards' ||
    meshName === 'Quiff_Clumps' ||
    meshName === 'Pixie_Layered_Locks' ||
    meshName === 'Fauxhawk_Crest'
  ) {
    return 0.52;
  }
  if (
    meshName === 'Cohesive_Afro_Volume' ||
    meshName === 'Afro_Crown_Cards' ||
    meshName === 'Afro_Surface_Curls' ||
    meshName === 'Short_Helical_Fibers'
  ) {
    return 0.46;
  }
  if (
    meshName === 'Cornrow_Braids' ||
    meshName === 'LowPoly_Locs' ||
    meshName === 'Single_Braid' ||
    meshName === 'Rope_Twists' ||
    meshName.includes('Braid')
  ) {
    return 0.32;
  }
  return 0.5;
}

/**
 * Computes a smooth stylized outward proxy normal in Hair-group space for a
 * vertex position.
 *
 * - Above/around the cranium: radiates smoothly from a slightly lowered cranial
 *   ellipsoid center so crown & bangs shade as one unified dome.
 * - Below the cranium (hanging curtains, long strands, ponytails): smoothly
 *   transitions into a vertical capsule/cylinder radial normal with a subtle
 *   upward tilt so hanging locks catch a cohesive horizontal "angel-ring" sheen.
 * - Optional `localCenter` (e.g. a bun sphere center) overrides the cranial
 *   proxy so sculpted buns shade as plush unified volumes.
 */
export function computeProxyHairNormal(
  posHairSpace: THREE.Vector3,
  params: HairNormalTransferParams,
  out: THREE.Vector3,
  localCenter?: THREE.Vector3
): THREE.Vector3 {
  const r = Math.max(0.05, params.surfaceParams.radius);
  const fw = THREE.MathUtils.clamp(
    params.faceWidth ?? params.surfaceParams.head.faceWidth ?? 1.0,
    0.72,
    1.35
  );

  if (localCenter) {
    out.set(
      posHairSpace.x - localCenter.x,
      posHairSpace.y - (localCenter.y - r * 0.04),
      posHairSpace.z - localCenter.z
    );
    if (out.lengthSq() < 1e-8) return out.set(0, 1, 0);
    return out.normalize();
  }

  const centerY = resolveHeadCenterY(params.surfaceParams.head, r);
  const crownOriginY = centerY - r * 0.14;
  const crownOriginZ = -r * 0.04;

  // Cranial ellipsoid outward normal (squashed horizontally by faceWidth)
  const sx = (posHairSpace.x) / (fw * fw);
  const sy = (posHairSpace.y - crownOriginY) / 1.06;
  const sz = posHairSpace.z - crownOriginZ;
  const sLen = Math.hypot(sx, sy, sz);
  const sphereX = sLen > 1e-6 ? sx / sLen : 0;
  const sphereY = sLen > 1e-6 ? sy / sLen : 1;
  const sphereZ = sLen > 1e-6 ? sz / sLen : 0;

  // Hanging curtain cylinder/capsule radial normal with gentle upward tilt
  // (smoothstep requires min < max, so invert from [yLow, yHigh] to get 0 on crown -> 1 below jaw)
  const yLow = centerY - r * 0.92;
  const yHigh = centerY - r * 0.22;
  const dropBlend = 1 - THREE.MathUtils.smoothstep(posHairSpace.y, yLow, yHigh);
  if (dropBlend <= 1e-4) {
    return out.set(sphereX, sphereY, sphereZ).normalize();
  }

  const cx = posHairSpace.x / Math.max(0.75, fw);
  const cz = posHairSpace.z + r * 0.08;
  const cHoriz = Math.hypot(cx, cz);
  const cylX = cHoriz > 1e-6 ? cx / cHoriz : 0;
  const cylZ = cHoriz > 1e-6 ? cz / cHoriz : -1;
  const cylY = 0.18;
  const cylLen = Math.hypot(cylX, cylY, cylZ);

  out.set(
    THREE.MathUtils.lerp(sphereX, cylX / cylLen, dropBlend),
    THREE.MathUtils.lerp(sphereY, cylY / cylLen, dropBlend),
    THREE.MathUtils.lerp(sphereZ, cylZ / cylLen, dropBlend)
  );
  if (out.lengthSq() < 1e-8) return out.set(0, 1, 0);
  return out.normalize();
}

/**
 * Applies Spherical / Capsule Proxy Normal Transfer across all eligible hair
 * meshes in `hairGroup`. Must run AFTER `applyHairClearance` (which calls
 * `computeVertexNormals`) so the smoothed proxy normals are preserved.
 */
export function applyHairNormalTransfer(
  hairGroup: THREE.Group,
  params: HairNormalTransferParams
): void {
  hairGroup.updateMatrixWorld(true);
  const hairInverse = new THREE.Matrix4().copy(hairGroup.matrixWorld).invert();
  const toHair = new THREE.Matrix4();
  const toHairNormal = new THREE.Matrix3();
  const toLocalNormal = new THREE.Matrix3();

  const vertex = new THREE.Vector3();
  const localNormal = new THREE.Vector3();
  const hairNormal = new THREE.Vector3();
  const proxyNormal = new THREE.Vector3();
  const blended = new THREE.Vector3();

  hairGroup.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object.userData.isOutline || object.userData.skipNormalTransfer) return;

    const strength = resolveHairMeshTransferStrength(
      object.name,
      object.userData.normalTransferStrength as number | undefined
    );
    if (strength <= 0.001) return;

    const geometry = object.geometry;
    const position = geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!position || position.count === 0) return;

    let normal = geometry.attributes.normal as THREE.BufferAttribute | undefined;
    if (!normal || normal.count !== position.count) {
      geometry.computeVertexNormals();
      normal = geometry.attributes.normal as THREE.BufferAttribute | undefined;
      if (!normal) return;
    }

    toHair.multiplyMatrices(hairInverse, object.matrixWorld);
    toHairNormal.getNormalMatrix(toHair);
    toLocalNormal.copy(toHairNormal).invert();

    const localCenter = object.userData.normalTransferCenter instanceof THREE.Vector3
      ? object.userData.normalTransferCenter
      : undefined;

    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(toHair);
      localNormal.fromBufferAttribute(normal, i);
      if (localNormal.lengthSq() < 1e-8) {
        hairNormal.set(0, 1, 0);
      } else {
        hairNormal.copy(localNormal).applyMatrix3(toHairNormal).normalize();
      }

      computeProxyHairNormal(vertex, params, proxyNormal, localCenter);

      // Protect underside faces from opposing-vector cancellation: keep a slight
      // recessed bias while still pulling smoothly toward the outer proxy shell.
      const dot = hairNormal.dot(proxyNormal);
      const effectiveStrength = dot < -0.35
        ? Math.min(0.82, strength + 0.18)
        : strength;

      blended
        .copy(hairNormal)
        .multiplyScalar(1 - effectiveStrength)
        .addScaledVector(proxyNormal, effectiveStrength);

      if (blended.lengthSq() < 1e-6) {
        blended.copy(proxyNormal);
      } else {
        blended.normalize();
      }

      blended.applyMatrix3(toLocalNormal);
      if (blended.lengthSq() < 1e-8) {
        blended.set(0, 1, 0);
      } else {
        blended.normalize();
      }

      normal.setXYZ(i, blended.x, blended.y, blended.z);
    }

    normal.needsUpdate = true;
  });
}
