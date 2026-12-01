import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG, HAIR_TEXTURE_CONTROLS } from '../../core/catalog';
import { CharacterConfig, HairStyleId, HairTextureType } from '../../types/character';
import { ModularCharacterAssembly } from '../characterBuilder';
import { createHairCardGeometry } from './hairCardGeometry';
import {
  frizzNoise,
  getHairTextureBase,
  getHairTextureProfile,
  hermiteWidth,
} from './textureProfile';

const TEXTURES: HairTextureType[] = ['straight', 'wavy', 'curly', 'coily'];

function configFor(style: CharacterConfig['hair']['style'], texture: HairTextureType): CharacterConfig {
  const cfg = structuredClone(DEFAULT_CHARACTER_CONFIG);
  cfg.seed = 'PF-TEX-PROFILE-TEST';
  cfg.hair.style = style;
  cfg.hair.texture = texture;
  cfg.hair.waveAmount = HAIR_TEXTURE_CONTROLS[texture].waveAmount;
  cfg.hair.curlAmount = HAIR_TEXTURE_CONTROLS[texture].curlAmount;
  cfg.hair.bangs = 'straight';
  cfg.hair.flyaways = 0;
  cfg.accessories.headwear = 'none';
  return cfg;
}

function hairMeshGeometry(cfg: CharacterConfig, name: string): THREE.BufferGeometry {
  const assembly = new ModularCharacterAssembly(cfg, false);
  try {
    const mesh = assembly.rig.root.getObjectByName(name);
    assert.ok(mesh instanceof THREE.Mesh, `missing ${name}`);
    return (mesh as THREE.Mesh).geometry.clone();
  } finally {
    assembly.dispose();
  }
}

function lateralSpan(geo: THREE.BufferGeometry): number {
  geo.computeBoundingBox();
  const size = geo.boundingBox!.getSize(new THREE.Vector3());
  return Math.max(size.x, size.z);
}

function hairTriangleCount(cfg: CharacterConfig): number {
  const assembly = new ModularCharacterAssembly(cfg, false);
  try {
    const hair = assembly.rig.root.getObjectByName('Hair');
    if (!hair) return 0;
    let tris = 0;
    hair.traverse((o) => {
      if (o.userData.isOutline) return;
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    return Math.round(tris);
  } finally {
    assembly.dispose();
  }
}

test('texture profile is a distinct single source of truth per texture', () => {
  const profiles = TEXTURES.map((t) => getHairTextureProfile(t, HAIR_TEXTURE_CONTROLS[t]));
  const [straight, , curly, coily] = profiles;
  assert.ok(straight.crimp === 0 && coily.crimp > curly.crimp, 'coily crimp must exceed curly');
  assert.ok(coily.coilTurns > curly.coilTurns, 'coily helix tighter (more turns)');
  assert.ok(coily.lengthMul < curly.lengthMul && curly.lengthMul < straight.lengthMul, 'shrinkage ordering');
  assert.ok(coily.roughness > straight.roughness, 'coily matte vs straight sleek');
  assert.equal(straight.sectionProfile, 'flat');
  assert.equal(curly.sectionProfile, 'tube');
  assert.equal(coily.sectionProfile, 'crimped');
  // user override flows through
  const overridden = getHairTextureProfile('curly', { waveAmount: 0.9, curlAmount: 0.2 });
  assert.equal(overridden.wave, 0.9);
  assert.equal(overridden.curl, 0.2);
});

test('texture base wave/curl derive from the catalog (no divergent defaults)', () => {
  for (const t of TEXTURES) {
    const base = getHairTextureBase(t);
    assert.equal(base.baseWave, HAIR_TEXTURE_CONTROLS[t].waveAmount, `${t} baseWave must match catalog`);
    assert.equal(base.baseCurl, HAIR_TEXTURE_CONTROLS[t].curlAmount, `${t} baseCurl must match catalog`);
    const profile = getHairTextureProfile(t, HAIR_TEXTURE_CONTROLS[t]);
    assert.equal(profile.baseWave, base.baseWave);
    assert.equal(profile.baseCurl, base.baseCurl);
  }
});

test('frizz noise is deterministic and hermite width is C1-continuous at the midpoint', () => {
  assert.equal(frizzNoise(0.37, 1.2, 0.4), frizzNoise(0.37, 1.2, 0.4));
  const left = hermiteWidth(0.5 - 1e-6, 1, 1.1, 0.4);
  const right = hermiteWidth(0.5 + 1e-6, 1, 1.1, 0.4);
  assert.ok(Math.abs(left - right) < 1e-3, 'hermite must be continuous at mid');
  assert.ok(Math.abs(hermiteWidth(0, 1, 1.1, 0.4) - 1) < 1e-9, 'root control honored');
  assert.ok(Math.abs(hermiteWidth(1, 1, 1.1, 0.4) - 0.4) < 1e-9, 'tip control honored');
});

test('crown responds to all four textures (not a binary curly/not decision)', () => {
  const spans = TEXTURES.map((t) => lateralSpan(hairMeshGeometry(configFor('short_crop', t), 'Crown_Cards_Outer')));
  const [straight, wavy, curly, coily] = spans;
  assert.ok(Math.abs(wavy - straight) > 1e-4, 'wavy crown must differ from straight');
  assert.ok(Math.abs(coily - curly) > 1e-4, 'coily crown must differ from curly (binary bug fixed)');
});

test('short hair card with curl forms a coil (curl gate bug fixed)', () => {
  const points = [
    new THREE.Vector3(0, 0.2, 0),
    new THREE.Vector3(0.01, 0.05, 0),
    new THREE.Vector3(0, -0.1, 0),
  ];
  const make = (texture: HairTextureType) => createHairCardGeometry({
    points,
    baseWidth: 0.08,
    tipWidth: 0.02,
    initialNormal: new THREE.Vector3(0, 0, 1),
    hairTexture: texture,
    waveAmount: HAIR_TEXTURE_CONTROLS[texture].waveAmount,
    curlAmount: HAIR_TEXTURE_CONTROLS[texture].curlAmount,
    lengthSegs: 6, // short card: previously skipped the coil entirely
  });
  const straight = make('straight');
  const curly = make('curly');
  const coily = make('coily');
  try {
    assert.ok(lateralSpan(curly) > lateralSpan(straight) * 1.2, 'short curly card must coil beyond flat width');
    assert.ok(lateralSpan(coily) > lateralSpan(straight) * 1.1, 'short coily card must crimp beyond flat width');
    assert.ok(coily.attributes.position.count > straight.attributes.position.count, 'coily short card gains coil segments');
  } finally {
    straight.dispose(); curly.dispose(); coily.dispose();
  }
});

test('long_straight + coily shrinks vs long_straight + straight (shrinkage)', () => {
  const height = (t: HairTextureType) => {
    const geo = hairMeshGeometry(configFor('long_straight', t), 'Long_Layered_Fibers');
    geo.computeBoundingBox();
    const h = geo.boundingBox!.getSize(new THREE.Vector3()).y;
    geo.dispose();
    return h;
  };
  const straight = height('straight');
  const coily = height('coily');
  assert.ok(coily < straight * 0.92, `coily long hair must hang shorter (${coily} < ${straight})`);
});

test('bangs honor coily without downgrading to curly', () => {
  const geo = (t: HairTextureType) => hairMeshGeometry(configFor('long_straight', t), 'Bangs_Cards');
  const straight = geo('straight');
  const curly = geo('curly');
  const coily = geo('coily');
  try {
    assert.notEqual(coily.attributes.position.count, curly.attributes.position.count, 'coily bangs must not equal curly (downgrade removed)');
    assert.ok(lateralSpan(coily) > lateralSpan(straight) * 1.1, 'coily bangs must curl beyond straight');
  } finally {
    straight.dispose(); curly.dispose(); coily.dispose();
  }
});

test('identical config + seed produces identical hair geometry (determinism)', () => {
  const cfg = configFor('bob', 'curly');
  const a = hairMeshGeometry(cfg, 'Curtain_Cards_Mid');
  const b = hairMeshGeometry(cfg, 'Curtain_Cards_Mid');
  try {
    const pa = a.attributes.position;
    const pb = b.attributes.position;
    assert.equal(pa.count, pb.count);
    for (let i = 0; i < pa.count; i++) {
      assert.equal(pa.getX(i), pb.getX(i));
      assert.equal(pa.getY(i), pb.getY(i));
      assert.equal(pa.getZ(i), pb.getZ(i));
    }
  } finally {
    a.dispose(); b.dispose();
  }
});

// RC2 regression: longshell-based styles (bob_curly / long_straight) must honor a
// coily texture and NOT downgrade it to wavy/curly. The curtain fibers keep the
// coily crimp character (distinct vertex budget + wider crimp span than wavy).
test('RC2: bob_curly & long_straight honor coily without downgrading to wavy', () => {
  for (const hs of ['bob_curly', 'long_straight'] as HairStyleId[]) {
    const coily = hairMeshGeometry(configFor(hs, 'coily'), 'Curtain_Cards_Mid');
    const curly = hairMeshGeometry(configFor(hs, 'curly'), 'Curtain_Cards_Mid');
    const wavy = hairMeshGeometry(configFor(hs, 'wavy'), 'Curtain_Cards_Mid');
    const straight = hairMeshGeometry(configFor(hs, 'straight'), 'Curtain_Cards_Mid');
    try {
      assert.notEqual(coily.attributes.position.count, wavy.attributes.position.count,
        `${hs}: coily curtain must not equal wavy (no downgrade)`);
      assert.notEqual(coily.attributes.position.count, curly.attributes.position.count,
        `${hs}: coily curtain must not equal curly (no downgrade)`);
      assert.ok(coily.attributes.position.count > wavy.attributes.position.count,
        `${hs}: coily needs more crimp segments than wavy`);
      assert.ok(lateralSpan(coily) > lateralSpan(straight) * 1.01,
        `${hs}: coily crimp must spread beyond flat straight`);
    } finally {
      coily.dispose(); curly.dispose(); wavy.dispose(); straight.dispose();
    }
  }
});

// RC4 regression: the ponytail tail must not read as twins between curly and
// coily from the front. The coily tail keeps tighter crimp + more coil segments
// (distinct vertex budget) and a wider crimp spread than the curly spring.
test('RC4: ponytail coily tail differs from curly (no front-view twins)', () => {
  const coily = hairMeshGeometry(configFor('ponytail', 'coily'), 'Ponytail_Cards');
  const curly = hairMeshGeometry(configFor('ponytail', 'curly'), 'Ponytail_Cards');
  try {
    assert.notEqual(coily.attributes.position.count, curly.attributes.position.count,
      'ponytail: coily tail must not equal curly (profile must drive segments)');
    assert.ok(lateralSpan(coily) > lateralSpan(curly) * 1.01,
      'ponytail: coily crimp must spread beyond the curly spring');
  } finally {
    coily.dispose(); curly.dispose();
  }
});

// Budget guard: every style x texture stays under a controlled triangle ceiling so
// refinement (more segments / locks) can never silently explode the mesh budget.
test('hair triangle budget is controlled per style x texture', () => {
  const BUDGET_CAP = 105000;
  const styles: HairStyleId[] = [
    'short_crop', 'spiky', 'side_part', 'undercut', 'bob', 'bob_curly', 'long_straight',
    'long_curly', 'lob', 'shag', 'wolf_cut', 'buzz_cut', 'quiff', 'fauxhawk', 'cornrows',
    'locs', 'space_buns', 'half_updo', 'mohawk', 'pixie', 'ponytail', 'high_bun', 'twin_buns',
    'messy_bun', 'afro_puffs', 'curly_afro', 'short_curly', 'mullet', 'twists', 'braids',
    'single_braid', 'wavy_shoulder', 'pompadour',
  ];
  for (const hs of styles) {
    for (const t of TEXTURES) {
      const tris = hairTriangleCount(configFor(hs, t));
      assert.ok(tris <= BUDGET_CAP, `${hs}/${t} hair budget ${tris} exceeds ${BUDGET_CAP}`);
      assert.ok(tris > 0, `${hs}/${t} must produce hair geometry`);
    }
  }
});
