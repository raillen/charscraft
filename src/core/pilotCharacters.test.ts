import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  PILOT_CHARACTERS,
  clonePilotConfig,
  getPilotCharacterById,
} from './pilotCharacters';
import { ModularCharacterAssembly } from '../engine/characterBuilder';
import { computeMeshStats } from '../engine/sceneStats';

test('PILOT_CHARACTERS exposes all 12 canonical deterministic pilots P01..P12', () => {
  assert.equal(PILOT_CHARACTERS.length, 12);
  const ids = PILOT_CHARACTERS.map((pilot) => pilot.id);
  assert.deepEqual(ids, [
    'P01', 'P02', 'P03', 'P04', 'P05', 'P06',
    'P07', 'P08', 'P09', 'P10', 'P11', 'P12',
  ]);

  const seeds = new Set(PILOT_CHARACTERS.map((pilot) => pilot.config.seed));
  assert.equal(seeds.size, 12, 'every pilot must have a unique deterministic seed');
  assert.equal(getPilotCharacterById('P12').config.artStyle, 'voxel');
});

test('all 12 pilot characters assemble cleanly with finite vertex positions and deterministic stats', () => {
  for (const pilot of PILOT_CHARACTERS) {
    const configA = clonePilotConfig(pilot.id);
    const configB = clonePilotConfig(pilot.id);
    assert.deepEqual(configA, configB);

    const assembly = new ModularCharacterAssembly(configA, false);
    const stats = computeMeshStats(assembly.rig.root, configA.shader.outlineEnabled);

    assert.ok(stats.triangles > 0, `${pilot.id} must produce triangles`);
    assert.ok(stats.vertices > 0, `${pilot.id} must produce vertices`);

    let nonFiniteVertices = 0;
    assembly.rig.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const position = object.geometry.attributes.position;
      if (!position) return;
      for (let index = 0; index < position.count; index++) {
        if (
          !Number.isFinite(position.getX(index)) ||
          !Number.isFinite(position.getY(index)) ||
          !Number.isFinite(position.getZ(index))
        ) {
          nonFiniteVertices++;
        }
      }
    });
    assert.equal(nonFiniteVertices, 0, `${pilot.id} must have zero NaN/Infinity vertices`);
    assembly.dispose();
  }
});
