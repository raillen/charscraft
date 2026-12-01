import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG, SHADER_CATALOG } from '../core/catalog';
import { enforceCompatibility, randomizeCharacter } from '../core/prng';
import { computeBodyMetrics } from './anatomy/bodyMetrics';
import { createTorsoRadialProfile, sampleTorsoSurfaceZ } from './garments/bodyFit';
import {
  GARMENT_LAYER_OFFSETS,
  isOnePieceDress,
  resolveOutermostTorsoLayerOffset,
} from './garments/layers';
import { ModularCharacterAssembly } from './characterBuilder';
import { createStyledMaterial } from './shaderSystem';
import { AgeGroup, CharacterConfig, GenderPresentation, TopStyleId } from '../types/character';

function makeConfig(mutator?: (cfg: CharacterConfig) => void): CharacterConfig {
  const cfg = structuredClone(DEFAULT_CHARACTER_CONFIG);
  mutator?.(cfg);
  return enforceCompatibility(cfg);
}

function assertFiniteGeometry(root: THREE.Object3D, label: string): number {
  let meshCount = 0;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    meshCount++;
    const pos = obj.geometry.getAttribute('position');
    assert.ok(pos && pos.count > 0, `${label}: mesh ${obj.name || '(unnamed)'} has empty position attribute`);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      assert.ok(
        Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z),
        `${label}: non-finite vertex in mesh ${obj.name}`
      );
    }
  });
  return meshCount;
}

test('bodyMetrics keeps short high-fat child proportional with positive arm & thigh clearance', () => {
  const childCfg = makeConfig((c) => {
    c.body.age = 'child';
    c.body.gender = 'masculine';
    c.body.height = 0.72;
    c.body.bodyFat = 0.92;
    c.body.musculature = 0.35;
  });
  const adultCfg = makeConfig((c) => {
    c.body.age = 'adult';
    c.body.gender = 'masculine';
    c.body.height = 1.0;
    c.body.bodyFat = 0.92;
    c.body.musculature = 0.35;
  });

  const child = computeBodyMetrics(childCfg);
  const adult = computeBodyMetrics(adultCfg);

  assert.ok(child.waistW < adult.waistW, 'short child waist should be narrower than adult');
  assert.ok(child.chestW < adult.chestW, 'short child chest should be narrower than adult');
  assert.ok(child.headRadius / child.totalHeight > adult.headRadius / adult.totalHeight, 'child head-to-height ratio should be larger');

  // Arms must clear torso ribs and thighs must not self-intersect at midline
  const ribHalfX = Math.max(child.chestW, child.waistW);
  assert.ok(
    child.shoulderX > ribHalfX * 0.95,
    'shoulderX must keep upper arm outside torso side wall even at high bodyFat'
  );
  assert.ok(
    child.hipOffsetX > child.legRadius * 1.12,
    'hipOffsetX must maintain inner thigh clearance even at high bodyFat'
  );
});

test('age x gender matrix produces distinct anatomical proportions and suppresses child facial hair', () => {
  const ages: AgeGroup[] = ['child', 'teen', 'adult', 'elder'];
  const genders: GenderPresentation[] = ['masculine', 'feminine'];

  for (const gender of genders) {
    const metricsByAge = Object.fromEntries(
      ages.map((age) => [
        age,
        computeBodyMetrics(
          makeConfig((c) => {
            c.body.age = age;
            c.body.gender = gender;
            c.body.height = 1.0;
            c.body.bodyFat = 0.25;
            c.body.musculature = 0.4;
          })
        ),
      ])
    ) as Record<AgeGroup, ReturnType<typeof computeBodyMetrics>>;

    assert.ok(metricsByAge.child.totalHeight < metricsByAge.teen.totalHeight, `${gender}: child shorter than teen`);
    assert.ok(metricsByAge.teen.totalHeight < metricsByAge.adult.totalHeight, `${gender}: teen shorter than adult`);
    assert.ok(metricsByAge.elder.totalHeight < metricsByAge.adult.totalHeight, `${gender}: elder slightly shorter than adult`);
  }

  // Masculine vs feminine adult silhouette distinction
  const mascAdult = computeBodyMetrics(
    makeConfig((c) => {
      c.body.age = 'adult';
      c.body.gender = 'masculine';
    })
  );
  const femAdult = computeBodyMetrics(
    makeConfig((c) => {
      c.body.age = 'adult';
      c.body.gender = 'feminine';
    })
  );
  assert.ok(mascAdult.shoulderX > femAdult.shoulderX, 'masculine adult shoulders wider than feminine');
  assert.ok(femAdult.waistW < mascAdult.waistW, 'feminine adult waist narrower than masculine');

  // Randomized child must never carry facial hair
  const childCfg = makeConfig((cfg) => {
    cfg.body.age = 'child';
    cfg.body.gender = 'masculine';
    cfg.face.facialHair = 'full_beard';
  });
  const randomizedChild = randomizeCharacter(childCfg, 'child-beard-check', { body: true });
  assert.equal(randomizedChild.face.facialHair, 'none', 'randomized child should not get facial hair');
});

test('garment layer stack is strictly monotonic and one-piece dresses unify top + skirt', () => {
  assert.ok(GARMENT_LAYER_OFFSETS.topTucked < GARMENT_LAYER_OFFSETS.bottom);
  assert.ok(GARMENT_LAYER_OFFSETS.bottom < GARMENT_LAYER_OFFSETS.top);
  assert.ok(GARMENT_LAYER_OFFSETS.top < GARMENT_LAYER_OFFSETS.outerwear);

  const dressStyles: TopStyleId[] = ['dress', 'dress_long'];
  for (const style of dressStyles) {
    const cfg = makeConfig((c) => {
      c.body.gender = 'feminine';
      c.top.style = style;
      c.bottom.style = 'jeans';
    });
    assert.equal(isOnePieceDress(cfg), true, `${style} must be recognized as one-piece dress`);

    const assembly = new ModularCharacterAssembly(cfg, false);
    try {
      const dressMesh = assembly.rig.root.getObjectByName('Dress_Unified_Skinned');
      const bottomSkinned = assembly.rig.root.getObjectByName('Bottom_Skinned');
      const skirtSkinned = assembly.rig.root.getObjectByName('Skirt_Skinned');

      assert.ok(dressMesh instanceof THREE.SkinnedMesh, `${style} must build unified Dress_Unified_Skinned mesh`);
      assert.equal(bottomSkinned, undefined, `${style} must not build a separate colliding bottom mesh`);
      assert.equal(skirtSkinned, undefined, `${style} must not build a separate skirt mesh`);
      assertFiniteGeometry(assembly.rig.root, `dress-${style}`);
    } finally {
      assembly.dispose();
    }
  }

  // Unified one-piece overalls (overall_top) must build seamless bib + straps + trousers with zero separate bottom
  {
    const overallCfg = makeConfig((c) => {
      c.top.style = 'overall_top';
      c.bottom.style = 'shorts';
    });
    const assembly = new ModularCharacterAssembly(overallCfg, false);
    try {
      const bottomSkinned = assembly.rig.root.getObjectByName('Bottom_Skinned');
      assert.equal(bottomSkinned, undefined, 'overall_top must not build a separate colliding Bottom_Skinned mesh');
      const overallLeg = assembly.rig.root.getObjectByName('Overall_Leg_L_Skinned');
      assert.ok(overallLeg instanceof THREE.SkinnedMesh, 'overall_top must build unified skinned trouser legs');
      assertFiniteGeometry(assembly.rig.root, 'overall-unified');
    } finally {
      assembly.dispose();
    }
  }

  // Torso surface sampling returns positive front Z and negative back Z across fat extremes
  const fatCfg = makeConfig((c) => {
    c.body.bodyFat = 0.95;
    c.body.musculature = 0.85;
  });
  const metrics = computeBodyMetrics(fatCfg);
  const profile = createTorsoRadialProfile(fatCfg, metrics);
  const waistY = metrics.hipY + metrics.torsoHeight * 0.4;
  const frontZ = sampleTorsoSurfaceZ(profile, waistY, 0, 0.01, 'front');
  const backZ = sampleTorsoSurfaceZ(profile, waistY, 0, 0.01, 'back');
  assert.ok(frontZ > 0.08, 'front torso surface Z must be positive');
  assert.ok(backZ < -0.05, 'back torso surface Z must be negative');
  assert.ok(resolveOutermostTorsoLayerOffset(fatCfg, 'chest') >= GARMENT_LAYER_OFFSETS.top);
});

test('all 13 rebuilt shaders produce valid materials without throwing', () => {
  assert.equal(SHADER_CATALOG.length, 13, 'expected all 13 shaders in SHADER_CATALOG');

  for (const entry of SHADER_CATALOG) {
    const cfg = makeConfig((c) => {
      c.shader.activeShader = entry.id;
    });
    const mat = createStyledMaterial(
      {
        color: '#4F8EF7',
        roughness: 0.7,
        metalness: 0.1,
      },
      cfg.shader,
      entry.id === 'wireframe'
    );
    assert.ok(mat, `shader ${entry.id} must produce a material`);
    mat.dispose();
  }
});

test('all 8 recreated accessory categories assemble finite geometry on extreme builds', () => {
  const cfg = makeConfig((c) => {
    c.body.age = 'adult';
    c.body.bodyFat = 0.88;
    c.body.musculature = 0.82;
    c.top.style = 'jacket';
    c.accessories.headwear = 'wizard_hat';
    c.accessories.eyewear = 'goggles';
    c.accessories.facewear = 'cyber_mask';
    c.accessories.earrings = 'drops';
    c.accessories.neckwear = 'scarf';
    c.accessories.back = 'backpack';
    c.accessories.belt = 'utility';
    c.accessories.hands = 'gloves';
  });

  const assembly = new ModularCharacterAssembly(cfg, false);
  try {
    assert.ok(assembly.rig.root.getObjectByName('Headwear'), 'Headwear must exist');
    assert.ok(assembly.rig.root.getObjectByName('Belt'), 'Belt must exist');
    const totalMeshes = assertFiniteGeometry(assembly.rig.root, 'extreme-accessories');
    assert.ok(totalMeshes > 10, 'full character with all accessories should contain multiple meshes');
  } finally {
    assembly.dispose();
  }
});
