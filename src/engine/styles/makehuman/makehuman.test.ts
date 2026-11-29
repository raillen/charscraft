import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../../../core/catalog';
import { getStyleModule } from '../registry';
import { setRawProvider } from './data';
import { bakeBody, computeSkinWeights } from './morph';

setRawProvider({
  base: () => readFileSync(join(process.cwd(), 'assets/makehuman/base.obj'), 'utf8'),
  target: (suffix) => {
    try {
      return readFileSync(join(process.cwd(), 'assets/makehuman/targets', suffix), 'utf8');
    } catch {
      return null;
    }
  },
});

test('makehuman bake normalizes height to metrics and stays finite', () => {
  const cfg = structuredClone(DEFAULT_CHARACTER_CONFIG);
  cfg.artStyle = 'makehuman';
  const m = getStyleModule('makehuman').computeMetrics(cfg);
  const b = bakeBody(cfg, m.totalHeight);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < b.positions.length; i += 3) {
    assert.ok(Number.isFinite(b.positions[i]) && Number.isFinite(b.positions[i + 1]) && Number.isFinite(b.positions[i + 2]));
    minY = Math.min(minY, b.positions[i + 1]);
    maxY = Math.max(maxY, b.positions[i + 1]);
  }
  assert.ok(Math.abs(minY) < 1e-6, 'feet on ground');
  assert.ok(Math.abs(maxY - m.totalHeight) < 1e-4, 'height matches semantic metrics');
  assert.ok(b.chestW > 0 && b.headRadius > 0 && b.shoulderX > 0);
  assert.ok(b.indices.length > 0);
});

test('makehuman morphs respond to muscle and fat semantics', () => {
  const lean = structuredClone(DEFAULT_CHARACTER_CONFIG);
  lean.artStyle = 'makehuman';
  lean.body.musculature = 1;
  lean.body.bodyFat = 0.05;
  const plus = structuredClone(DEFAULT_CHARACTER_CONFIG);
  plus.artStyle = 'makehuman';
  plus.body.musculature = 0.1;
  plus.body.bodyFat = 0.95;
  const a = bakeBody(lean, 1.6);
  const b = bakeBody(plus, 1.6);
  const bellyFront = (p: Float32Array) => {
    let mz = 0;
    for (let i = 0; i < p.length; i += 3) {
      const y = p[i + 1];
      if (y > 0.5 * 1.6 && y < 0.62 * 1.6) mz = Math.max(mz, p[i + 2]);
    }
    return mz;
  };
  assert.ok(bellyFront(b.positions) > bellyFront(a.positions), 'plus-size belly protrudes more than lean');
  let diff = 0;
  for (let i = 0; i < a.positions.length; i++) diff = Math.max(diff, Math.abs(a.positions[i] - b.positions[i]));
  assert.ok(diff > 1e-3, 'muscle/fat semantics change the mesh');
});

test('skin weights normalize to 1 per vertex', () => {
  const positions = new Float32Array([0, 0.5, 0, 0.1, 0.8, 0]);
  const segments: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)],
  ];
  const { skinWeight, skinIndex } = computeSkinWeights(positions, segments);
  for (let v = 0; v < 2; v++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      sum += skinWeight[v * 4 + k];
      assert.ok(skinIndex[v * 4 + k] === 0);
    }
    assert.ok(Math.abs(sum - 1) < 1e-5);
  }
});
