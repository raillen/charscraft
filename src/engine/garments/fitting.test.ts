import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CHARACTER_CONFIG } from '../../core/catalog';
import { CharacterConfig } from '../../types/character';
import { createTorsoGeometry } from '../geometryHelpers';
import {
  openFrontTorso,
  openSleevelessArmholes,
  resolveSleeveEndY,
  resolveTopSilhouette,
} from './fitting';
import { computeBodyMetrics } from '../anatomy/bodyMetrics';

function makeConfig(patch: (config: CharacterConfig) => void): CharacterConfig {
  const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
  patch(config);
  return config;
}

const METRICS = {
  totalHeight: 1.7,
  hipY: 0.9,
  torsoHeight: 0.5,
  neckHeight: 0.1,
  neckRadius: 0.05,
  headRadius: 0.18,
  chestW: 0.2,
  waistW: 0.17,
  hipW: 0.2,
  torsoDepth: 0.12,
  shoulderX: 0.18,
  shoulderY: 0.45,
  upperArmLen: 0.28,
  forearmLen: 0.24,
  armRadius: 0.05,
  hipOffsetX: 0.09,
  thighLen: 0.38,
  shinLen: 0.36,
  legRadius: 0.07,
  footHeight: 0.06,
  handSize: 1,
  fingerLength: 1,
  palmWidth: 1,
  fingerThickness: 1,
  voxel: false,
  footSize: 1,
  heightScale: 1,
  widthScale: 1,
  age: 'adult' as const,
};

test('per-garment silhouettes produce different torso clearances', () => {
  const tshirt = resolveTopSilhouette(makeConfig((c) => { c.top.style = 'tshirt'; }), METRICS);
  const hoodie = resolveTopSilhouette(makeConfig((c) => { c.top.style = 'hoodie'; }), METRICS);
  const coat = resolveTopSilhouette(makeConfig((c) => { c.top.style = 'coat'; }), METRICS);

  assert.ok(hoodie.chest > tshirt.chest);
  assert.ok(hoodie.depth > tshirt.depth);
  assert.ok(coat.bottomExtend > hoodie.bottomExtend);
});

test('sleeve end resolves lower for long sleeves and is absent for tank tops', () => {
  const short = resolveSleeveEndY(makeConfig((c) => { c.top.style = 'tshirt'; c.top.sleeveLength = 0.3; }), METRICS);
  const long = resolveSleeveEndY(makeConfig((c) => { c.top.style = 'shirt'; c.top.sleeveLength = 0.95; }), METRICS);
  const tank = resolveSleeveEndY(makeConfig((c) => { c.top.style = 'tank'; c.top.sleeveLength = 1; }), METRICS);

  assert.ok(short !== null && long !== null);
  assert.ok(long! < short!, 'long sleeve must extend further down the arm');
  assert.equal(tank, null);
});

test('openFrontTorso removes the front-center shell of a jacket', () => {
  const makeTorso = () =>
    createTorsoGeometry({
      style: 'highpoly',
      polyDensity: 1,
      height: METRICS.torsoHeight,
      chestW: METRICS.chestW,
      waistW: METRICS.waistW,
      hipW: METRICS.hipW,
      depth: METRICS.torsoDepth,
      neckRadius: METRICS.neckRadius,
      musculature: 0.4,
      torsoShape: 'balanced',
      gender: 'neutral',
      isClothing: true,
    });

  const closed = makeTorso();
  const opened = openFrontTorso(closed, {
    height: METRICS.torsoHeight,
    chestW: METRICS.chestW,
    openingScale: 0.14,
  });

  try {
    const closedIndex = closed.index;
    assert.ok(opened.index, 'opened shell must keep an index');
    assert.ok(closedIndex, 'closed shell must have an index');
    assert.equal(opened.index.count % 3, 0);

    const pos = opened.attributes.position;
    const hemY = 0.02;
    const neckY = METRICS.torsoHeight * 0.90;
    let frontSlitTriangles = 0;
    for (let i = 0; i < opened.index.count; i += 3) {
      const a = opened.index.getX(i);
      const b = opened.index.getX(i + 1);
      const c = opened.index.getX(i + 2);
      assert.ok(a < pos.count && b < pos.count && c < pos.count);
      const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      const minHalf = METRICS.chestW * 0.14 * 0.72;
      if (cz > 0.01 && cy > hemY && cy < neckY && Math.abs(cx) < minHalf) {
        frontSlitTriangles++;
      }
    }
    assert.equal(
      frontSlitTriangles,
      0,
      'front opening must leave zero triangles inside the open jacket slit'
    );
  } finally {
    closed.dispose();
    if (opened !== closed) opened.dispose();
  }
});

test('sleeveless armholes are closed boundary loops, not ragged intersections', () => {
  const config = makeConfig((c) => { c.top.style = 'tank'; });
  const m = computeBodyMetrics(config);
  const geo = createTorsoGeometry({
    style: 'highpoly', polyDensity: 1, height: m.torsoHeight,
    chestW: m.chestW, waistW: m.waistW, hipW: m.hipW, depth: m.torsoDepth,
    neckRadius: m.neckRadius, musculature: config.body.musculature, bodyFat: config.body.bodyFat,
    torsoShape: config.body.torsoShape, gender: config.body.gender,
    isClothing: true, sleeveless: true,
  });
  const cut = openSleevelessArmholes(geo, { shoulderX: m.shoulderX, shoulderY: m.shoulderY, armRadius: m.armRadius, hipY: m.hipY });
  const idx = cut.index!;
  const pos = cut.attributes.position;
  const deg = new Map<number, number>();
  const edges = new Map<string, number>();
  for (let i = 0; i < idx.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = idx.getX(i + j), b = idx.getX(i + (j + 1) % 3);
      const k = a < b ? `${a}/${b}` : `${b}/${a}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  }
  let armholeVerts = 0;
  for (const [k, n] of edges) {
    if (n !== 1) continue;
    const [a, b] = k.split('/').map(Number);
    for (const v of [a, b]) {
      const y = pos.getY(v), x = pos.getX(v);
      const side = x >= 0 ? 1 : -1;
      const near = Math.hypot(x - side * m.shoulderX, y - (m.shoulderY - m.hipY - m.armRadius * 1.15)) < m.armRadius * 1.6;
      if (near) { deg.set(v, (deg.get(v) ?? 0) + 1); armholeVerts++; }
    }
  }
  assert.ok(armholeVerts >= 8, 'armhole boundary should exist');
  for (const [, d] of deg) assert.equal(d, 2, 'armhole boundary must be a closed loop (degree 2)');
  geo.dispose();
  cut.dispose();
});
