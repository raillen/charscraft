import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CHARACTER_CONFIG, SHADER_CATALOG } from './catalog';
import {
  SHADER_LOOK_PRESETS,
  applyShaderLookPreset,
  getDefaultShaderParamsForMode,
  migrateLegacyShaderId,
} from './shaderPresets';
import { mergeCharacterConfig } from './schema';

test('SHADER_CATALOG contains exactly 6 distinct curated shaders and every mode has 3 look presets', () => {
  assert.equal(SHADER_CATALOG.length, 6);
  const ids = SHADER_CATALOG.map((s) => s.id);
  assert.deepEqual(ids, ['hand_painted', 'standard', 'cel', 'flat', 'retro_ps1', 'pixelart']);

  for (const id of ids) {
    const presets = SHADER_LOOK_PRESETS[id];
    assert.ok(Array.isArray(presets), `Expected presets array for ${id}`);
    assert.equal(presets.length, 3, `Expected 3 look presets for ${id}`);
  }
});

test('getDefaultShaderParamsForMode and applyShaderLookPreset produce immutable updated params', () => {
  const celDefaults = getDefaultShaderParamsForMode('cel');
  assert.equal(celDefaults.activeShader, 'cel');
  assert.equal(celDefaults.outlineEnabled, true);

  const comicInk = SHADER_LOOK_PRESETS.cel.find((p) => p.id === 'cel_comic_ink');
  assert.ok(comicInk, 'expected cel_comic_ink preset');

  const applied = applyShaderLookPreset(celDefaults, comicInk);
  assert.notEqual(applied, celDefaults);
  assert.equal(applied.activeShader, 'cel');
  assert.equal(applied.shadowSteps, 2);
  assert.equal(applied.outlineThickness, 0.016);
  assert.equal(celDefaults.shadowSteps, 3);
});

test('migrateLegacyShaderId maps removed legacy shader IDs cleanly', () => {
  assert.equal(migrateLegacyShaderId('hand_painted').shaderId, 'hand_painted');
  assert.equal(migrateLegacyShaderId('cel').shaderId, 'cel');

  const toon = migrateLegacyShaderId('toon');
  assert.equal(toon.shaderId, 'cel');
  assert.ok((toon.patch?.shadowSoftness ?? 0) >= 0.5);

  const outline = migrateLegacyShaderId('outline');
  assert.equal(outline.shaderId, 'cel');
  assert.equal(outline.patch?.outlineEnabled, true);

  const n64 = migrateLegacyShaderId('retro_n64');
  assert.equal(n64.shaderId, 'retro_ps1');

  for (const legacyFlat of ['unlit', 'clay', 'matcap', 'wireframe']) {
    assert.equal(migrateLegacyShaderId(legacyFlat).shaderId, 'flat');
  }

  assert.equal(
    migrateLegacyShaderId('unknown_shader_id').shaderId,
    DEFAULT_CHARACTER_CONFIG.shader.activeShader
  );
});

test('mergeCharacterConfig upgrades legacy saved shader configs without failing', () => {
  const upgradedOutline = mergeCharacterConfig({
    shader: { activeShader: 'outline' } as unknown as typeof DEFAULT_CHARACTER_CONFIG.shader,
  });
  assert.equal(upgradedOutline.shader.activeShader, 'cel');
  assert.equal(upgradedOutline.shader.outlineEnabled, true);

  const upgradedToon = mergeCharacterConfig({
    shader: { activeShader: 'toon' } as unknown as typeof DEFAULT_CHARACTER_CONFIG.shader,
  });
  assert.equal(upgradedToon.shader.activeShader, 'cel');
  assert.ok(upgradedToon.shader.shadowSoftness >= 0.5);
});
