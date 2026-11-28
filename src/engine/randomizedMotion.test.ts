import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../core/catalog';
import { randomizeCharacter } from '../core/prng';
import { CharacterConfig } from '../types/character';
import { ModularCharacterAssembly } from './characterBuilder';
import { validateSkinAttributes } from './anatomy/skinWeights';
import { resolveBottomLegCutoff } from './garments/fitting';
import { isLegsCoveredByBottom } from './garments/coverage';

const BOTTOMS: CharacterConfig['bottom']['style'][] = [
  'skirt_short',
  'skirt_long',
  'dress_skirt',
  'pants',
  'cargo_pants',
  'shorts',
];

function assertFinite(root: THREE.Object3D, label: string): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const position = object.geometry.attributes.position;
    if (!position) return;
    for (let i = 0; i < position.count; i++) {
      assert.ok(Number.isFinite(position.getX(i)), `${label}: X`);
      assert.ok(Number.isFinite(position.getY(i)), `${label}: Y`);
      assert.ok(Number.isFinite(position.getZ(i)), `${label}: Z`);
    }
  });
}

test('randomized character batch keeps torso, skirts and accessories coherent', () => {
  for (let i = 0; i < 48; i++) {
    const seed = `MOTION-QC-${String(i + 1).padStart(2, '0')}`;
    const config = randomizeCharacter(structuredClone(DEFAULT_CHARACTER_CONFIG), seed, {});
    config.bottom.style = BOTTOMS[i % BOTTOMS.length];
    config.rig.animation = i % 2 === 0 ? 'walk' : 'run';
    config.rig.isPlaying = true;
    const assembly = new ModularCharacterAssembly(config, false);
    try {
      assertFinite(assembly.rig.root, seed);
      assembly.rig.root.traverse((object) => {
        if (!(object instanceof THREE.SkinnedMesh)) return;
        const result = validateSkinAttributes(object.geometry, assembly.rig.allBones.length);
        assert.equal(result.valid, true, `${seed}: ${object.name}: ${result.reason ?? ''}`);
      });

      const top = assembly.rig.root.getObjectByName('Top_OuterTorso');
      if (top instanceof THREE.Mesh && config.artStyle !== 'voxel') {
        top.geometry.computeBoundingBox();
        assert.ok(
          top.geometry.boundingBox!.min.y >= assembly.metrics.hipY * 0.9,
          `${seed}: top torso escaped the chest/hip region`
        );
      }

      if (['skirt_short', 'skirt_long', 'dress_skirt'].includes(config.bottom.style)) {
        const skirt = assembly.rig.root.getObjectByName('Skirt_Skinned');
        assert.ok(skirt instanceof THREE.SkinnedMesh, `${seed}: missing skinned skirt`);
        const skirtMaterial = Array.isArray(skirt.material) ? skirt.material[0] : skirt.material;
        assert.equal(skirtMaterial.userData.clothLegCollision, true, `${seed}: skirt collision missing`);
      }

      const cutoffY = resolveBottomLegCutoff(config, assembly.metrics);
      if (cutoffY !== null && config.artStyle !== 'voxel') {
        const legsHidden = isLegsCoveredByBottom(config);
        for (const name of ['Leg_L_Skinned', 'Leg_R_Skinned']) {
          const leg = assembly.rig.root.getObjectByName(name);
          if (legsHidden) {
            assert.equal(leg, undefined, `${seed}: fully covered ${name} should be hidden`);
            continue;
          }
          assert.ok(leg instanceof THREE.Mesh, `${seed}: missing visible ${name}`);
          const index = leg.geometry.index;
          const position = leg.geometry.attributes.position;
          assert.ok(index, `${seed}: ${name} must remain indexed`);
          for (let tri = 0; tri < index.count; tri += 3) {
            const a = index.getX(tri);
            const b = index.getX(tri + 1);
            const c = index.getX(tri + 2);
            const centroidY = (position.getY(a) + position.getY(b) + position.getY(c)) / 3;
            assert.ok(
              centroidY <= cutoffY + 0.036,
              `${seed}: ${name} has exposed skin above the garment hem`
            );
          }
        }
      }

      if (config.accessories.back === 'cape' && config.artStyle !== 'voxel') {
        const cape = assembly.rig.root.getObjectByName('Cape_Skinned');
        assert.ok(cape instanceof THREE.SkinnedMesh, `${seed}: cape must be skinned`);
        cape.geometry.computeBoundingBox();
        const box = cape.geometry.boundingBox!;
        assert.ok(box.min.z < -assembly.metrics.torsoDepth, `${seed}: cape must drape behind the body`);
        assert.ok(box.max.x - box.min.x > assembly.metrics.chestW, `${seed}: cape width collapsed`);
      }

      if (config.accessories.belt !== 'none' && config.artStyle !== 'voxel') {
        const belt = assembly.rig.root.getObjectByName('Belt');
        assert.ok(belt, `${seed}: missing fitted belt`);
        let skinnedParts = 0;
        belt.traverse((object) => {
          if (object instanceof THREE.SkinnedMesh) skinnedParts++;
        });
        assert.ok(skinnedParts > 0, `${seed}: belt must follow the torso`);
      }

      if (config.accessories.headwear !== 'none') {
        assert.ok(assembly.rig.root.getObjectByName('Headwear'), `${seed}: missing headwear`);
      }

      const satchel = assembly.rig.root.getObjectByName('satchel-bag');
      if (satchel) {
        assert.equal(satchel.userData.clearance, true, `${seed}: satchel intersects the rig`);
      }
    } finally {
      assembly.dispose();
    }
  }
});
