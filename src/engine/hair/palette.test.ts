import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../../core/catalog';
import { mergeCharacterConfig } from '../../core/schema';
import { ModularCharacterAssembly } from '../characterBuilder';
import { resolveStrandColors, resolveVolumeVertexColor } from './palette';
import { HairColorPattern, HairStyleId } from '../../types/character';

function makeHair(patch: Partial<typeof DEFAULT_CHARACTER_CONFIG.hair>) {
  return {
    ...DEFAULT_CHARACTER_CONFIG.hair,
    primaryColor: '#1E293B',
    secondaryColor: '#EC4899',
    tertiaryColor: '#FACC15',
    rootColor: '#0F172A',
    rootShadow: 0.4,
    highlights: 0.35,
    gradient: 0.8,
    gradientBalance: 0.5,
    splitBalance: 0,
    streakColor: '#38BDF8',
    streakAmount: 0,
    streakPlacement: 'all' as const,
    zoneColors: {},
    ...patch,
  };
}

function countGroupTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    if (obj.userData.isOutline) return;
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const geo = obj.geometry;
      if (geo.index) tris += geo.index.count / 3;
      else if (geo.attributes.position) tris += geo.attributes.position.count / 3;
    }
  });
  return Math.round(tris);
}

test('resolveStrandColors produces distinct results for multi-color dye patterns', () => {
  const splitHair = makeHair({ colorPattern: 'split' });
  const leftSplit = resolveStrandColors(splitHair, { zone: 'left_side', sideX: 0.7 });
  const rightSplit = resolveStrandColors(splitHair, { zone: 'right_side', sideX: -0.7 });
  assert.notEqual(leftSplit.midColor.toLowerCase(), rightSplit.midColor.toLowerCase(), 'split pattern should dye left and right halves differently');
  assert.equal(leftSplit.midColor.toLowerCase(), '#ec4899');
  assert.equal(rightSplit.midColor.toLowerCase(), '#1e293b');

  const triTone = makeHair({ colorPattern: 'tri_tone', gradient: 0.9 });
  const triRes = resolveStrandColors(triTone, { zone: 'back' });
  assert.notEqual(triRes.rootColor.toLowerCase(), triRes.midColor.toLowerCase());
  assert.notEqual(triRes.midColor.toLowerCase(), triRes.tipColor.toLowerCase());

  const moneyPiece = makeHair({ colorPattern: 'money_piece' });
  const bangsColor = resolveStrandColors(moneyPiece, { zone: 'bangs', isFront: true });
  const backColor = resolveStrandColors(moneyPiece, { zone: 'back', isFront: false });
  assert.equal(bangsColor.midColor.toLowerCase(), '#ec4899');
  assert.notEqual(bangsColor.midColor.toLowerCase(), backColor.midColor.toLowerCase());

  const underlayer = makeHair({ colorPattern: 'underlayer' });
  const innerRes = resolveStrandColors(underlayer, { zone: 'underlayer', layer: 'inner' });
  const outerRes = resolveStrandColors(underlayer, { zone: 'back', layer: 'outer' });
  assert.equal(innerRes.midColor.toLowerCase(), '#ec4899');
  assert.notEqual(innerRes.midColor.toLowerCase(), outerRes.midColor.toLowerCase());

  const patterns: HairColorPattern[] = [
    'solid', 'ombre', 'tri_tone', 'split', 'money_piece', 'underlayer', 'frosted_tips', 'streaks', 'custom_zones',
  ];
  for (const pattern of patterns) {
    const out = resolveStrandColors(makeHair({ colorPattern: pattern, streakAmount: 0.5 }), {
      zone: 'crown',
      sideX: 0.3,
      lockIndex: 0,
    });
    assert.match(out.rootColor, /^#[0-9a-f]{6}$/i);
    assert.match(out.midColor, /^#[0-9a-f]{6}$/i);
    assert.match(out.tipColor, /^#[0-9a-f]{6}$/i);
  }
});

test('zoneColors strand painting overrides target regions without leaking to unpainted zones', () => {
  const hair = makeHair({
    colorPattern: 'solid',
    highlights: 0,
    zoneColors: {
      bangs: '#ff2244',
      accents: '#22cc88',
    },
  });
  const bangs = resolveStrandColors(hair, { zone: 'bangs', isFront: true });
  const accents = resolveStrandColors(hair, { zone: 'accents' });
  const back = resolveStrandColors(hair, { zone: 'back' });

  assert.equal(bangs.midColor.toLowerCase(), '#ff2244');
  assert.equal(accents.midColor.toLowerCase(), '#22cc88');
  assert.equal(back.midColor.toLowerCase(), '#1e293b');

  // Painting tips affects tipColor across every strand while keeping midColor distinct
  const tippedHair = makeHair({
    colorPattern: 'solid',
    highlights: 0,
    zoneColors: { tips: '#00ddff' },
  });
  const backTipped = resolveStrandColors(tippedHair, { zone: 'back' });
  assert.equal(backTipped.tipColor.toLowerCase(), '#00ddff');

  // Volume color helper also respects painted zones (for sculpted afro / root cap)
  const volColor = new THREE.Color();
  resolveVolumeVertexColor(hair, 0, 0.25, 0.85, 0.6, volColor);
  assert.ok(volColor.r > volColor.b * 1.5, 'painted crimson bangs should tint front volume vertices red');
});

test('mergeCharacterConfig sanitizes new multi-color fields and stays backward compatible', () => {
  const legacy = mergeCharacterConfig({
    hair: {
      style: 'long_straight',
      primaryColor: '#442211',
    },
  });
  assert.equal(legacy.hair.colorPattern, DEFAULT_CHARACTER_CONFIG.hair.colorPattern);
  assert.deepEqual(legacy.hair.zoneColors, {});
  assert.equal(legacy.hair.tertiaryColor, DEFAULT_CHARACTER_CONFIG.hair.tertiaryColor);

  const sanitized = mergeCharacterConfig({
    hair: {
      colorPattern: 'split',
      streakPlacement: 'front',
      zoneColors: {
        bangs: '#FF00AA',
        tips: 'not-a-hex',
        nonexistent_zone: '#112233',
      } as Record<string, string>,
    },
  });
  assert.equal(sanitized.hair.colorPattern, 'split');
  assert.equal(sanitized.hair.streakPlacement, 'front');
  assert.deepEqual(sanitized.hair.zoneColors, { bangs: '#FF00AA' });
});

test('overhauled sculpted low-poly hair stays strictly within lean triangle budgets', () => {
  const styles: HairStyleId[] = [
    'curly_afro',
    'long_straight',
    'bob_curly',
    'ponytail',
    'short_crop',
    'wolf_cut',
  ];
  for (const style of styles) {
    const config = mergeCharacterConfig({
      hair: {
        style,
        texture: style === 'curly_afro' ? 'coily' : style === 'bob_curly' ? 'curly' : 'wavy',
        bangs: 'side_swept',
        colorPattern: 'tri_tone',
        zoneColors: { bangs: '#E04F5F', tips: '#38BDF8' },
      },
    });
    const assembly = new ModularCharacterAssembly(config, false);
    try {
      const hairGroup = assembly.rig.root.getObjectByName('Hair');
      assert.ok(hairGroup, `Hair group must exist for ${style}`);
      const tris = countGroupTriangles(hairGroup);
      assert.ok(
        tris > 400 && tris < 18000,
        `Expected lean low-poly hair budget for ${style}, got ${tris} triangles`
      );
    } finally {
      assembly.dispose();
    }
  }
});
