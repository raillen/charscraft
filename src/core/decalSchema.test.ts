import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CHARACTER_CONFIG, MAX_DECALS_PER_GARMENT } from './catalog';
import { mergeCharacterConfig, parseCharacterJson } from './schema';

// 1x1 transparent PNG.
const VALID_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function decal(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'decal-1',
    name: 'Logo',
    src: VALID_PNG,
    enabled: true,
    blend: 'multiply',
    opacity: 0.8,
    tileX: 2,
    tileY: 3,
    offsetX: 0.25,
    offsetY: -0.5,
    scale: 1.2,
    rotation: 45,
    tint: '#ff8800',
    mirrorX: true,
    ...overrides,
  };
}

test('decals round-trip through the JSON boundary', () => {
  const config = mergeCharacterConfig({ top: { decals: [decal()] } });
  assert.equal(config.top.decals.length, 1);
  const restored = config.top.decals[0];
  assert.equal(restored.blend, 'multiply');
  assert.equal(restored.tileX, 2);
  assert.equal(restored.tileY, 3);
  assert.equal(restored.offsetY, -0.5);
  assert.equal(restored.tint, '#ff8800');
  assert.equal(restored.mirrorX, true);

  const parsed = parseCharacterJson(JSON.stringify(config));
  assert.ok(parsed);
  assert.deepEqual(parsed.top.decals, config.top.decals);
});

test('decals reject non-image and script payloads', () => {
  const hostile = [
    decal({ src: 'javascript:alert(1)' }),
    decal({ src: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }),
    decal({ src: 'https://evil.example/logo.png' }),
    decal({ src: 'data:image/png;base64,' + 'A'.repeat(2_000_000) }),
    decal({ src: 42 }),
  ];
  const config = mergeCharacterConfig({ top: { decals: hostile } });
  assert.equal(config.top.decals.length, 0);
});

test('decals clamp numeric fields and unknown enum values', () => {
  const config = mergeCharacterConfig({
    top: {
      decals: [
        decal({
          blend: 'dissolve',
          opacity: 9,
          tileX: 99,
          tileY: 0,
          offsetX: -9,
          offsetY: Number.NaN,
          scale: 500,
          rotation: 1e9,
          tint: 'red',
          mirrorX: 'yes',
          extra: 'ignored',
          id: 'x'.repeat(300),
        }),
      ],
    },
  });
  const restored = config.top.decals[0];
  assert.equal(restored.blend, 'normal');
  assert.equal(restored.opacity, 1);
  assert.equal(restored.tileX, 8);
  assert.equal(restored.tileY, 1);
  assert.equal(restored.offsetX, -1);
  assert.equal(restored.offsetY, 0);
  assert.equal(restored.scale, 2);
  assert.equal(restored.rotation, 180);
  assert.equal(restored.tint, '#ffffff');
  assert.equal(restored.mirrorX, false);
  assert.equal(restored.id.length, 64);
  assert.equal('extra' in restored, false);
});

test('a garment never accepts more decals than the limit', () => {
  const many = Array.from({ length: 9 }, (_, i) => decal({ id: `decal-${i}` }));
  const config = mergeCharacterConfig({ top: { decals: many }, bottom: { decals: many } });
  assert.equal(config.top.decals.length, MAX_DECALS_PER_GARMENT);
  assert.equal(config.bottom.decals.length, MAX_DECALS_PER_GARMENT);
});

test('legacy configs without decals keep the defaults', () => {
  const merged = mergeCharacterConfig({ seed: 'LEGACY', top: { style: 'tshirt' } });
  assert.deepEqual(merged.top.decals, []);
  assert.equal(merged.top.patternScale, 1);
  assert.equal(merged.top.tucked, DEFAULT_CHARACTER_CONFIG.top.tucked);
  assert.equal(merged.bottom.patternScale, 1);
  assert.deepEqual(merged.bottom.decals, []);
});

test('pattern scale and tuck flag are clamped', () => {
  const merged = mergeCharacterConfig({
    top: { patternScale: 99, tucked: 'yes' },
    bottom: { patternScale: -4 },
  });
  assert.equal(merged.top.patternScale, 4);
  assert.equal(merged.top.tucked, DEFAULT_CHARACTER_CONFIG.top.tucked);
  assert.equal(merged.bottom.patternScale, 0.5);
});