import test from 'node:test';
import assert from 'node:assert/strict';
import { PATTERN_OPTIONS } from '../../core/catalog';
import { FabricPatternId } from '../../types/character';
import { paintPatternForTest } from './fabric';
import {
  blendOperation,
  decalTileCenters,
  decalsSignature,
  hashString,
} from './decalLayer';
import { FabricDecal } from '../../types/character';

function mockContext(): { ctx: CanvasRenderingContext2D; calls: string[] } {
  const calls: string[] = [];
  const gradient = { addColorStop: () => undefined };
  const target = {
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    fillRect: () => calls.push('fillRect'),
    strokeRect: () => calls.push('strokeRect'),
    beginPath: () => calls.push('beginPath'),
    closePath: () => calls.push('closePath'),
    moveTo: () => calls.push('moveTo'),
    lineTo: () => calls.push('lineTo'),
    arc: () => calls.push('arc'),
    ellipse: () => calls.push('ellipse'),
    fill: () => calls.push('fill'),
    stroke: () => calls.push('stroke'),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
  };
  const ctx = new Proxy(target, {
    get(object, property) {
      if (property in object) return Reflect.get(object, property);
      return () => undefined;
    },
    set(object, property, value) {
      return Reflect.set(object, property, value);
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

test('every fabric pattern has a painter and saves/restores the canvas state', () => {
  const ids = PATTERN_OPTIONS.map((option) => option.id);
  assert.equal(new Set(ids).size, ids.length, 'PATTERN_OPTIONS must not repeat ids');
  assert.ok(ids.length >= 23, `expected the expanded pattern library, got ${ids.length}`);

  for (const id of ids) {
    const { ctx, calls } = mockContext();
    assert.doesNotThrow(() => paintPatternForTest(ctx, 256, id as FabricPatternId), id);
    assert.equal(calls[0], 'save', `${id} must save the canvas state`);
    assert.equal(calls[calls.length - 1], 'restore', `${id} must restore the canvas state`);
    if (id !== 'solid') {
      assert.ok(calls.length > 2, `${id} did not paint anything`);
    }
  }
});

test('pattern ids are all covered by the union type', () => {
  const expected: FabricPatternId[] = [
    'solid',
    'stripes_h',
    'stripes_v',
    'plaid',
    'dots',
    'denim',
    'knit',
    'leather',
    'camo',
    'emblem',
    'handpainted',
    'herringbone',
    'houndstooth',
    'gingham',
    'chevron',
    'argyle',
    'floral',
    'stars',
    'marble',
    'tie_dye',
    'circuit',
    'pinstripe',
    'terrazzo',
  ];
  assert.deepEqual(PATTERN_OPTIONS.map((option) => option.id), expected);
});

test('decal tiling produces one centred copy per grid cell', () => {
  const centers = decalTileCenters(400, 2, 4, 0, 0);
  assert.equal(centers.length, 8);
  assert.ok(centers.every((center) => Math.abs(center.cellW - 200) < 1e-6));
  assert.ok(centers.every((center) => Math.abs(center.cellH - 100) < 1e-6));
  const x = [...new Set(centers.map((center) => center.x))].sort((a, b) => a - b);
  const y = [...new Set(centers.map((center) => center.y))].sort((a, b) => a - b);
  assert.deepEqual(x, [100, 300]);
  assert.deepEqual(y, [50, 150, 250, 350]);
});

test('decal tiling clamps the grid and applies the UV offset', () => {
  assert.equal(decalTileCenters(400, 0, 99, 0, 0).length, 8);
  const shifted = decalTileCenters(400, 1, 1, 0.25, -0.5);
  assert.equal(shifted.length, 1);
  assert.equal(shifted[0].x, 300);
  assert.equal(shifted[0].y, 0);
});

test('blend modes map to canvas composite operations', () => {
  assert.equal(blendOperation('normal'), 'source-over');
  assert.equal(blendOperation('multiply'), 'multiply');
  assert.equal(blendOperation('screen'), 'screen');
  assert.equal(blendOperation('overlay'), 'overlay');
  assert.equal(blendOperation('soft-light'), 'soft-light');
  assert.equal(blendOperation('add'), 'lighter');
});

test('decal signatures are stable and change with the image or its settings', () => {
  const base: FabricDecal = {
    id: 'a',
    name: 'A',
    src: 'data:image/png;base64,AAAA',
    enabled: true,
    blend: 'normal',
    opacity: 0.8,
    tileX: 1,
    tileY: 1,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    tint: '#ffffff',
    mirrorX: false,
  };
  assert.equal(decalsSignature([base]), decalsSignature([{ ...base }]));
  assert.notEqual(decalsSignature([base]), decalsSignature([{ ...base, opacity: 0.4 }]));
  assert.notEqual(
    decalsSignature([base]),
    decalsSignature([{ ...base, src: 'data:image/png;base64,BBBB' }])
  );
  assert.equal(decalsSignature([]), 'none');
  assert.equal(decalsSignature(undefined), 'none');
});

test('texture hash is stable and collision-free for different sources', () => {
  assert.equal(hashString('alpha'), hashString('alpha'));
  assert.notEqual(hashString('alpha'), hashString('beta'));
  assert.match(hashString('alpha'), /^[0-9a-z]+$/);
  assert.ok(hashString('x'.repeat(200_000)).length <= 8);
});