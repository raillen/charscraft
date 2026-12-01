import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../../core/catalog';
import { resolveHeadCenterY } from '../../core/headProfiles';
import { HeadSurfaceParams } from '../anatomy/faceSurface';
import {
  applyHairNormalTransfer,
  computeProxyHairNormal,
  resolveHairMeshTransferStrength,
} from './normalTransfer';

function makeSurfaceParams(): HeadSurfaceParams {
  return {
    style: 'highpoly',
    radius: 0.19,
    head: { ...DEFAULT_CHARACTER_CONFIG.head, headShape: 'oval', faceWidth: 1.0 },
    gender: 'neutral',
    eyes: DEFAULT_CHARACTER_CONFIG.eyes,
  };
}

test('resolveHairMeshTransferStrength prioritizes smooth domes and preserves braid/loc relief', () => {
  const rootStrength = resolveHairMeshTransferStrength('Hair_Root_Shadow');
  const crownStrength = resolveHairMeshTransferStrength('Crown_Cards_Outer');
  const wispsStrength = resolveHairMeshTransferStrength('Bangs_Wisps');
  const braidStrength = resolveHairMeshTransferStrength('Cornrow_Braids');
  assert.ok(rootStrength > crownStrength, 'root shadow should be smoothest');
  assert.ok(crownStrength > braidStrength, 'crown should blend stronger than braids');
  assert.ok(wispsStrength >= 0.6, 'hybrid alpha wisps need high proxy transfer to prevent grazing dark planes');
  assert.equal(resolveHairMeshTransferStrength('Any_Mesh', 0.25), 0.25);
});

test('computeProxyHairNormal transitions smoothly from cranial sphere to hanging curtain capsule', () => {
  const surfaceParams = makeSurfaceParams();
  const r = surfaceParams.radius;
  const cy = resolveHeadCenterY(surfaceParams.head, r);
  const out = new THREE.Vector3();

  // Top of crown should point strongly upward (+Y)
  computeProxyHairNormal(new THREE.Vector3(0, cy + r * 1.1, 0), { surfaceParams }, out);
  assert.ok(out.y > 0.92, `expected top crown normal near +Y, got (${out.x}, ${out.y}, ${out.z})`);

  // Hanging curtain far below head should point mostly radially outward with gentle upward tilt
  computeProxyHairNormal(new THREE.Vector3(r * 0.95, cy - r * 1.6, 0), { surfaceParams }, out);
  assert.ok(out.x > 0.85, `expected side curtain normal pointing +X, got (${out.x}, ${out.y}, ${out.z})`);
  assert.ok(out.y > 0.05 && out.y < 0.35, `expected subtle upward sheen tilt on curtain, got y=${out.y}`);

  // Local bun center override radiates cleanly from bun center
  const bunCenter = new THREE.Vector3(0.18, cy + 0.16, -0.05);
  computeProxyHairNormal(new THREE.Vector3(0.18, cy + 0.28, -0.05), { surfaceParams }, out, bunCenter);
  assert.ok(out.y > 0.95, 'bun top should radiate +Y from local bun center');
});

test('applyHairNormalTransfer blends normals smoothly, stays unit-length, and respects skip flags', () => {
  const surfaceParams = makeSurfaceParams();
  const r = surfaceParams.radius;
  const cy = resolveHeadCenterY(surfaceParams.head, r);

  const group = new THREE.Group();
  // Create a faceted box sitting on top of the crown; side faces initially point +/-X and +/-Z
  const boxGeo = new THREE.BoxGeometry(0.08, 0.04, 0.08);
  const crownMesh = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial());
  crownMesh.name = 'Crown_Cards_Outer';
  crownMesh.position.set(0, cy + r * 1.05, 0);
  group.add(crownMesh);

  // Create a hair tie marked skipNormalTransfer
  const tieGeo = new THREE.BoxGeometry(0.04, 0.04, 0.04);
  const tieMesh = new THREE.Mesh(tieGeo, new THREE.MeshBasicMaterial());
  tieMesh.name = 'Hair_Tie';
  tieMesh.position.set(0, cy + r * 1.05, 0);
  tieMesh.userData.skipNormalTransfer = true;
  group.add(tieMesh);

  const beforeCrownNormals = Float32Array.from(boxGeo.attributes.normal.array as ArrayLike<number>);
  const beforeTieNormals = Float32Array.from(tieGeo.attributes.normal.array as ArrayLike<number>);

  applyHairNormalTransfer(group, { surfaceParams });

  const afterCrown = boxGeo.attributes.normal;
  let liftedCount = 0;
  for (let i = 0; i < afterCrown.count; i++) {
    const nx = afterCrown.getX(i);
    const ny = afterCrown.getY(i);
    const nz = afterCrown.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-4, `vertex ${i} normal must be unit length, got ${len}`);
    if (Math.abs(beforeCrownNormals[i * 3 + 1]) < 0.01 && ny > 0.4) {
      liftedCount++;
    }
  }
  assert.ok(liftedCount > 0, 'side faces on crown clump must tilt upward toward smooth cranial proxy');

  // Hair tie must remain untouched
  const afterTie = tieGeo.attributes.normal;
  for (let i = 0; i < afterTie.count; i++) {
    assert.equal(afterTie.getX(i), beforeTieNormals[i * 3]);
    assert.equal(afterTie.getY(i), beforeTieNormals[i * 3 + 1]);
    assert.equal(afterTie.getZ(i), beforeTieNormals[i * 3 + 2]);
  }
});
