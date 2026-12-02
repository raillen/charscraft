import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { clonePilotConfig } from '../../core/pilotCharacters';
import { ModularCharacterAssembly } from '../characterBuilder';
import { sampleAnatomicalSurface } from '../anatomy/referenceSurface';
import { resolveContactRule } from './contactMatrix';
import {
  detectStaticCollisions,
  resolveStaticMeshPenetration,
} from './staticSolver';

test('R4: contact policy matrix classifies forbidden, touch, and embedded-anchor pairs consistently', () => {
  assert.equal(resolveContactRule('anatomy', 'top').policy, 'forbidden');
  assert.equal(resolveContactRule('dress', 'anatomy').policy, 'forbidden');
  assert.equal(resolveContactRule('anatomy', 'belt').policy, 'touch');
  assert.equal(resolveContactRule('anatomy', 'earrings').policy, 'embedded-anchor');
});

test('R4: detectStaticCollisions flags a deliberately penetrating test mesh against unmasked reference surface', () => {
  const config = clonePilotConfig('P03'); // broad jacket hides visual torso skin — unmasked surface must still catch clipping!
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const chestSample = sampleAnatomicalSurface(assembly.referenceSurface, 'chest', 0, 0.55);
    const badPatchGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    // Sink the patch 25mm inside the chest underneath the hidden skin mask
    badPatchGeo.translate(
      chestSample.position.x - chestSample.normal.x * 0.025,
      chestSample.position.y - chestSample.normal.y * 0.025,
      chestSample.position.z - chestSample.normal.z * 0.025
    );

    const badMesh = new THREE.Mesh(badPatchGeo, new THREE.MeshBasicMaterial());
    badMesh.name = 'TestPenetratingGarment';
    badMesh.userData.moduleSlot = 'top';
    badMesh.userData.participantId = 'top:test:penetrating';
    assembly.rig.root.add(badMesh);

    const reportBefore = detectStaticCollisions(assembly.rig, config, assembly.referenceSurface);
    const found = reportBefore.diagnostics.find((d) => d.participantB === 'top:test:penetrating');
    assert.ok(found, 'narrow-phase detector must catch penetration against unmasked reference surface');
    assert.ok(found.penetrationMm > 8, `expected significant penetration, got ${found.penetrationMm}mm`);
    assert.equal(found.confidence, 'surface');

    // Run bounded iterative static solver on the penetrating patch
    const resolution = resolveStaticMeshPenetration(badPatchGeo, assembly.referenceSurface, 0.008, 4);
    assert.ok(resolution.adjustedVertices > 0, 'solver must displace penetrating vertices');
    assert.ok(
      resolution.residualWorstPenetrationMm < resolution.initialWorstPenetrationMm,
      `solver must reduce worst penetration (${resolution.initialWorstPenetrationMm}mm -> ${resolution.residualWorstPenetrationMm}mm)`
    );

    assembly.rig.root.remove(badMesh);
    badPatchGeo.dispose();
    (badMesh.material as THREE.Material).dispose();
  } finally {
    assembly.dispose();
  }
});
