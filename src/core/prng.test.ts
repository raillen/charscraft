import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SeededRandom,
  adaptCharacterToGender,
  applyArtStyleIdentity,
  enforceCompatibility,
  hashSeed,
  randomizeCharacter,
} from './prng';
import { ART_STYLES, DEFAULT_CHARACTER_CONFIG, GENDER_ITEM_POOLS } from './catalog';

test('only High Quality Low Poly and Voxel art styles exist', () => {
  const ids = ART_STYLES.map((s) => s.id);
  assert.deepEqual(ids, ['highpoly', 'voxel']);
});

test('hashSeed produces deterministic unsigned integers', () => {
  const a = hashSeed('PF-TEST-1234');
  const b = hashSeed('PF-TEST-1234');
  const c = hashSeed('PF-TEST-5678');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(a >= 0);
});

test('SeededRandom reproduces identical sequences for identical seeds', () => {
  const r1 = new SeededRandom('SEED-ALPHA');
  const r2 = new SeededRandom('SEED-ALPHA');
  for (let i = 0; i < 12; i++) {
    assert.equal(r1.next(), r2.next());
  }
});

test('randomizeCharacter is strictly deterministic for a given seed', () => {
  const c1 = randomizeCharacter(DEFAULT_CHARACTER_CONFIG, 'PF-DETERMINISTIC-01');
  const c2 = randomizeCharacter(DEFAULT_CHARACTER_CONFIG, 'PF-DETERMINISTIC-01');
  assert.deepEqual(c1, c2);
});

test('randomizeCharacter respects section and property locks', () => {
  const locks = {
    hair: true,
    'body.skinColor': true,
    'top.primaryColor': true,
  };
  const randomized = randomizeCharacter(DEFAULT_CHARACTER_CONFIG, 'PF-LOCKED-99', locks);
  assert.deepEqual(randomized.hair, DEFAULT_CHARACTER_CONFIG.hair);
  assert.equal(randomized.body.skinColor, DEFAULT_CHARACTER_CONFIG.body.skinColor);
  assert.equal(randomized.top.primaryColor, DEFAULT_CHARACTER_CONFIG.top.primaryColor);
  assert.equal(randomized.seed, 'PF-LOCKED-99');
});

test('randomizeCharacter strictly aligns clothing and accessories to gender', () => {
  for (let i = 0; i < 20; i++) {
    const femBase = structuredClone(DEFAULT_CHARACTER_CONFIG);
    femBase.body.gender = 'feminine';
    const fem = randomizeCharacter(femBase, `PF-FEM-${i}`, { 'body.gender': true });
    assert.equal(fem.body.gender, 'feminine');
    assert.equal(fem.face.facialHair, 'none');
    assert.ok((GENDER_ITEM_POOLS.feminine.hair as readonly string[]).includes(fem.hair.style));
    assert.ok((GENDER_ITEM_POOLS.feminine.bottom as readonly string[]).includes(fem.bottom.style) || fem.bottom.style === 'overalls');
    assert.notEqual(fem.accessories.neckwear, 'tie');

    const mascBase = structuredClone(DEFAULT_CHARACTER_CONFIG);
    mascBase.body.gender = 'masculine';
    const masc = randomizeCharacter(mascBase, `PF-MASC-${i}`, { 'body.gender': true });
    assert.equal(masc.body.gender, 'masculine');
    assert.ok(!['skirt_short', 'skirt_long', 'dress_skirt'].includes(masc.bottom.style));
    assert.ok((GENDER_ITEM_POOLS.masculine.hair as readonly string[]).includes(masc.hair.style));
    assert.notEqual(masc.accessories.neckwear, 'choker');
  }
});

test('adaptCharacterToGender updates gender-incompatible clothing and accessories', () => {
  const fem = adaptCharacterToGender(DEFAULT_CHARACTER_CONFIG, 'feminine');
  assert.equal(fem.body.gender, 'feminine');
  assert.equal(fem.face.facialHair, 'none');
  assert.ok((GENDER_ITEM_POOLS.feminine.hair as readonly string[]).includes(fem.hair.style));

  fem.bottom.style = 'skirt_long';
  fem.accessories.earrings = 'drops';
  fem.accessories.neckwear = 'choker';

  const masc = adaptCharacterToGender(fem, 'masculine');
  assert.equal(masc.body.gender, 'masculine');
  assert.ok(!['skirt_short', 'skirt_long', 'dress_skirt'].includes(masc.bottom.style));
  assert.equal(masc.accessories.earrings, 'none');
  assert.notEqual(masc.accessories.neckwear, 'choker');
});

test('applyArtStyleIdentity switches style-specific texture and shader defaults', () => {
  const voxel = applyArtStyleIdentity(DEFAULT_CHARACTER_CONFIG, 'voxel');
  assert.equal(voxel.artStyle, 'voxel');
  assert.equal(voxel.materials.textureResolution, 64);
  assert.equal(voxel.materials.textureFilter, 'nearest');
  assert.equal(voxel.eyes.eyeStyle, 'pixel');

  const hq = applyArtStyleIdentity(voxel, 'highpoly');
  assert.equal(hq.artStyle, 'highpoly');
  assert.equal(hq.materials.textureResolution, 512);
  assert.equal(hq.materials.textureFilter, 'linear');
  assert.equal(hq.eyes.eyeStyle, 'expressive');
});

test('enforceCompatibility clamps extreme values and reconciles overall combinations', () => {
  const extreme = structuredClone(DEFAULT_CHARACTER_CONFIG);
  extreme.body.height = 5.0;
  extreme.body.weight = 0.05;
  extreme.top.style = 'overall_top';
  extreme.bottom.style = 'dress_skirt';

  const safe = enforceCompatibility(extreme);
  assert.equal(safe.body.height, 1.25);
  assert.equal(safe.body.weight, 0.7);
  assert.equal(safe.bottom.style, 'overalls');
});
