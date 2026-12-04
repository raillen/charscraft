import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { clonePilotConfig, PILOT_CHARACTERS } from '../../core/pilotCharacters';
import { ModularCharacterAssembly } from '../characterBuilder';
import {
  buildCollisionProxy,
  measureCrossSection,
  projectPointOntoAnatomy,
  resolveAnatomicalLandmark,
  sampleAnatomicalSurface,
  verifySurfaceConsistency,
} from './referenceSurface';

test('R2: AnatomicalReferenceSurface preserves complete unmasked body geometry even when clothing hides skin', () => {
  const config = clonePilotConfig('P03'); // broad jacket + cargo pants + boots (heavy coverage masking)
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const bodyMesh = assembly.rig.root.getObjectByName('Body_Skinned') as THREE.SkinnedMesh | undefined;
    assert.ok(bodyMesh, 'Body_Skinned must exist');

    const visualTriCount = (bodyMesh.geometry.index?.count ?? 0) / 3;
    const referenceTriCount = assembly.referenceSurface.triangles.length / 3;
    assert.ok(
      referenceTriCount > visualTriCount,
      `unmasked reference surface (${referenceTriCount} tris) must retain hidden skin triangles omitted from visual mesh (${visualTriCount} tris)`
    );

    const report = verifySurfaceConsistency(assembly.referenceSurface);
    assert.equal(report.valid, true, `reference surface must be consistent: ${report.notes.join('; ')}`);
    assert.equal(report.nonFiniteVertices, 0);
    assert.equal(report.lateralityValid, true);
  } finally {
    assembly.dispose();
  }
});

test('R2: projectPointOntoAnatomy distinguishes exterior vs interior (penetration) points accurately', () => {
  const config = clonePilotConfig('P04'); // plus-size high-volume anatomy
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const surface = assembly.referenceSurface;
    const chestSample = sampleAnatomicalSurface(surface, 'chest', 0, 0.55);

    const outsidePoint = chestSample.position.clone().addScaledVector(chestSample.normal, 0.03);
    const insidePoint = chestSample.position.clone().addScaledVector(chestSample.normal, -0.025);

    const outsideProj = projectPointOntoAnatomy(surface, outsidePoint);
    const insideProj = projectPointOntoAnatomy(surface, insidePoint);

    assert.ok(outsideProj.signedDistance > 0.015, `exterior point must have positive signed distance, got ${outsideProj.signedDistance}`);
    assert.ok(insideProj.signedDistance < -0.01, `interior point must have negative signed distance, got ${insideProj.signedDistance}`);

    const waistSection = measureCrossSection(surface, surface.metrics.hipY + surface.metrics.torsoHeight * 0.25, 24);
    assert.equal(waistSection.samples.length, 24);
    assert.ok(waistSection.meanRadius > 0.08, 'waist cross-section radius must be positive');

    const capsules = buildCollisionProxy(surface, assembly.rig);
    assert.ok(capsules.length >= 10, 'collision proxy must expose torso, head, arm, and leg capsules');

    const nose = resolveAnatomicalLandmark(surface, 'noseBridge');
    assert.ok(nose.position.y > surface.metrics.hipY + surface.metrics.torsoHeight, 'nose bridge must sit on head');
  } finally {
    assembly.dispose();
  }
});

test('R1/A18: hair outline vertices match cleared hair geometry (outline created after clearance)', () => {
  const config = clonePilotConfig('P02'); // long hair + cape + outlineEnabled
  config.hair.style = 'braids';
  config.shader.outlineEnabled = true;
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const sourceMeshes = new Map<string, THREE.Mesh>();
    const outlines: THREE.Mesh[] = [];
    assembly.rig.head.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (object.userData.moduleSlot !== 'hair') return;
      if (object.userData.isOutline && typeof object.userData.outlineSource === 'string') {
        outlines.push(object);
      } else if (!object.userData.isOutline) {
        sourceMeshes.set(object.uuid, object);
      }
    });

    assert.ok(outlines.length > 0, 'P02 hair must generate outline clones');
    for (const outline of outlines) {
      const source = sourceMeshes.get(outline.userData.outlineSource as string);
      assert.ok(source, 'outline must reference a valid hair source mesh');
      const srcPos = source.geometry.attributes.position;
      const outPos = outline.geometry.attributes.position;
      assert.equal(outPos.count, srcPos.count, 'outline vertex count must match cleared source');

      let maxDelta = 0;
      for (let i = 0; i < srcPos.count; i++) {
        const dx = outPos.getX(i) - srcPos.getX(i);
        const dy = outPos.getY(i) - srcPos.getY(i);
        const dz = outPos.getZ(i) - srcPos.getZ(i);
        const d = Math.hypot(dx, dy, dz);
        if (d > maxDelta) maxDelta = d;
      }
      assert.ok(maxDelta < 1e-5, `hair outline base positions must match post-clearance mesh (maxDelta=${maxDelta})`);
    }
  } finally {
    assembly.dispose();
  }
});

test('R1/A10: changing config.top.fit or config.accessories.back invalidates and rebuilds hair slot', () => {
  const config = clonePilotConfig('P02');
  config.accessories.back = 'none';
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const hairBefore = assembly.rig.head.children.find((child) => child.userData.moduleSlot === 'hair');
    assert.ok(hairBefore, 'hair group must exist initially');

    const withBackpack = structuredClone(config);
    withBackpack.accessories.back = 'backpack';
    const rebuiltBack = assembly.syncConfig(withBackpack, false);
    assert.equal(rebuiltBack, true);
    const hairAfterBack = assembly.rig.head.children.find((child) => child.userData.moduleSlot === 'hair');
    assert.ok(hairAfterBack && hairAfterBack !== hairBefore, 'changing accessories.back must rebuild hair clearance');

    const withOversizedTop = structuredClone(withBackpack);
    withOversizedTop.top.fit = 0.95;
    const rebuiltFit = assembly.syncConfig(withOversizedTop, false);
    assert.equal(rebuiltFit, true);
    const hairAfterFit = assembly.rig.head.children.find((child) => child.userData.moduleSlot === 'hair');
    assert.ok(hairAfterFit && hairAfterFit !== hairAfterBack, 'changing top.fit must rebuild hair clearance');
  } finally {
    assembly.dispose();
  }
});

test('R2: surface consistency passes across all highpoly pilot characters P01..P11', () => {
  for (const pilot of PILOT_CHARACTERS) {
    if (pilot.config.artStyle === 'voxel') continue;
    const assembly = new ModularCharacterAssembly(clonePilotConfig(pilot.id), false);
    try {
      const report = verifySurfaceConsistency(assembly.referenceSurface);
      assert.equal(report.valid, true, `${pilot.id} consistency failed: ${report.notes.join('; ')}`);
    } finally {
      assembly.dispose();
    }
  }
});
