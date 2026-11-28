import * as THREE from 'three';
import { ArtStyleId, GenderPresentation, HeadParams } from '../../types/character';
import { HeadSurfaceParams, deformHeadPoint } from '../anatomy/faceSurface';
import { LoftRing, createLoftGeometry, reconcileSeamNormals } from './loft';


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
