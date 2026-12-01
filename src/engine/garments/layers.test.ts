import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../../core/catalog';
import { CharacterConfig } from '../../types/character';
import { ModularCharacterAssembly } from '../characterBuilder';
import { computeBodyMetrics } from '../anatomy/bodyMetrics';
import { applyBodyFit, createTorsoRadialProfile } from './bodyFit';
import {
  GARMENT_LAYER_OFFSETS,
  resolveTopLayerOffset,
  resolveBottomLayerOffset,
  resolveWaistbandLimit,
  resolveTopWaistLimit,
} from './layers';

function makeConfig(patch: (config: CharacterConfig) => void): CharacterConfig {
  const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
  patch(config);
  return config;
}

test('layer stack keeps skin, bottom, top and outerwear on distinct offsets', () => {
  const tucked = makeConfig((config) => {
    config.top.style = 'tshirt';
    config.top.tucked = true;
  });
  const untucked = makeConfig((config) => {
    config.top.style = 'tshirt';
    config.top.tucked = false;
  });
  const outerwear = makeConfig((config) => {
    config.top.style = 'jacket';
    config.top.tucked = false;
  });

  assert.equal(resolveBottomLayerOffset(untucked), GARMENT_LAYER_OFFSETS.bottom);
  assert.equal(resolveTopLayerOffset(tucked), GARMENT_LAYER_OFFSETS.topTucked);
  assert.equal(resolveTopLayerOffset(untucked), GARMENT_LAYER_OFFSETS.top);
  assert.equal(resolveTopLayerOffset(outerwear), GARMENT_LAYER_OFFSETS.outerwear);

  assert.ok(GARMENT_LAYER_OFFSETS.bottom > GARMENT_LAYER_OFFSETS.topTucked);
  assert.ok(GARMENT_LAYER_OFFSETS.top > GARMENT_LAYER_OFFSETS.bottom);
  assert.ok(GARMENT_LAYER_OFFSETS.outerwear > GARMENT_LAYER_OFFSETS.top);

  const skirt = makeConfig((config) => {
    config.bottom.style = 'skirt_long';
  });
  assert.equal(resolveBottomLayerOffset(skirt), GARMENT_LAYER_OFFSETS.skirt);
});

test('waistband limit stays inside an untucked top and open for a tucked one', () => {
  const metrics = computeBodyMetrics(DEFAULT_CHARACTER_CONFIG);
  const y = metrics.hipY + metrics.torsoHeight * 0.06;
  const untucked = makeConfig((config) => {
    config.top.style = 'tshirt';
    config.top.tucked = false;
  });
  const tucked = makeConfig((config) => {
    config.top.style = 'tshirt';
    config.top.tucked = true;
  });

  const limit = resolveWaistbandLimit(untucked, metrics, y);
  assert.ok(Number.isFinite(limit));
  assert.ok(limit > metrics.waistW * 0.9, 'waistband limit must stay outside the body');
  assert.equal(resolveWaistbandLimit(tucked, metrics, y), Number.POSITIVE_INFINITY);

  assert.ok(Number.isFinite(resolveTopWaistLimit(tucked, metrics)));
  assert.equal(resolveTopWaistLimit(untucked, metrics), Number.POSITIVE_INFINITY);
});

test('radial torso profile follows the sculpted bust instead of a plain ellipse', () => {
  const config = makeConfig((body) => {
    body.body.gender = 'feminine';
    body.body.bodyFat = 0.4;
  });
  const metrics = computeBodyMetrics(config);
  const profile = createTorsoRadialProfile(config, metrics);
  const bustY = metrics.hipY + metrics.torsoHeight * 0.73;
  const front = profile.radiusAt(bustY, 0);
  const back = profile.radiusAt(bustY, Math.PI);

  assert.ok(front > metrics.torsoDepth, 'front bust must extend beyond the base depth');
  assert.ok(front > back, 'bust must sit further forward than the spine');
  assert.ok(front < metrics.chestW * 1.5, 'profile must remain inside the chest envelope');
});

test('body fit projects cloth outside the real sculpted belly', () => {
  const config = makeConfig((body) => {
    body.body.bodyFat = 1;
    body.body.torsoShape = 'pear';
    body.top.style = 'tshirt';
    body.top.tucked = false;
  });
  const metrics = computeBodyMetrics(config);
  const profile = createTorsoRadialProfile(config, metrics);
  const bellyY = metrics.hipY + metrics.torsoHeight * 0.3;
  const frontRadius = profile.radiusAt(bellyY, 0);

  // A cylinder deliberately inside the belly, at 85% of the real surface.
  const geometry = new THREE.CylinderGeometry(
    frontRadius * 0.85,
    frontRadius * 0.85,
    0.05,
    24,
    1,
    true
  );
  geometry.translate(0, bellyY, 0);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  const group = new THREE.Group();
  group.add(mesh);

  applyBodyFit(group, metrics, { config, torso: true, margin: 0.02, relax: false });

  const position = geometry.getAttribute('position');
  const point = new THREE.Vector3();
  let checked = 0;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const radius = Math.hypot(point.x, point.z);
    const surface = profile.radiusAt(point.y, Math.atan2(point.x, point.z));
    assert.ok(
      radius >= surface + 0.012,
      `vertex ${i} still inside the belly (${radius.toFixed(4)} < ${surface.toFixed(4)})`
    );
    checked++;
  }
  assert.ok(checked > 0, 'no waist vertex was sampled');
  geometry.dispose();
});

function maxRadiusNearBand(
  object: THREE.Object3D | undefined,
  yMin: number,
  yMax: number
): number {
  if (!(object instanceof THREE.Mesh)) return 0;
  const position = object.geometry.getAttribute('position');
  let max = 0;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y < yMin || y > yMax) continue;
    max = Math.max(max, Math.hypot(position.getX(i), position.getZ(i)));
  }
  return max;
}

test('waistband never pokes through an untucked shirt', () => {
  const config = makeConfig((c) => {
    c.top.style = 'tshirt';
    c.top.tucked = false;
    c.top.fit = 0.25;
    c.bottom.style = 'jeans';
  });
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const m = assembly.metrics;
    const waistBandY = m.hipY + m.torsoHeight * 0.06;
    const band = maxRadiusNearBand(
      assembly.rig.root.getObjectByName('Bottom_Waistband'),
      waistBandY - 0.035,
      waistBandY + 0.035
    );
    const shirt = maxRadiusNearBand(
      assembly.rig.root.getObjectByName('Top_OuterTorso'),
      waistBandY - 0.035,
      waistBandY + 0.035
    );
    assert.ok(band > 0 && shirt > 0, 'missing waistband or shirt geometry');
    assert.ok(
      shirt - band >= 0.004,
      `waistband pokes through the shirt (band=${band.toFixed(4)}, shirt=${shirt.toFixed(4)})`
    );
  } finally {
    assembly.dispose();
  }
});

test('tucked shirt stays behind the waistband', () => {
  const config = makeConfig((c) => {
    c.top.style = 'tshirt';
    c.top.tucked = true;
    c.top.fit = 0.25;
    c.bottom.style = 'jeans';
  });
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const m = assembly.metrics;
    const waistBandY = m.hipY + m.torsoHeight * 0.06;
    const band = maxRadiusNearBand(
      assembly.rig.root.getObjectByName('Bottom_Waistband'),
      waistBandY - 0.035,
      waistBandY + 0.035
    );
    const shirt = maxRadiusNearBand(
      assembly.rig.root.getObjectByName('Top_OuterTorso'),
      waistBandY - 0.035,
      waistBandY + 0.035
    );
    assert.ok(band > 0 && shirt > 0, 'missing waistband or shirt geometry');
    assert.ok(
      band - shirt >= 0.004,
      `tucked shirt still covers the waistband (band=${band.toFixed(4)}, shirt=${shirt.toFixed(4)})`
    );
  } finally {
    assembly.dispose();
  }
});
test('fitting does not widen the neckline or detach the collar', () => {
  const config = makeConfig((c) => {
    c.top.style = 'tshirt';
    c.top.tucked = false;
    c.top.collarDetail = true;
  });
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const collar = assembly.rig.root.getObjectByName('Top_Collar');
    assert.ok(collar instanceof THREE.Mesh, 'collar detail is missing');
    const position = collar.geometry.getAttribute('position');
    let maxRadius = 0;
    for (let i = 0; i < position.count; i++) {
      maxRadius = Math.max(maxRadius, Math.hypot(position.getX(i), position.getZ(i)));
    }
    const neck = assembly.metrics.neckRadius;
    assert.ok(
      maxRadius <= neck * 1.75,
      `collar drifted too far from the neck (${maxRadius.toFixed(4)} vs neck ${neck.toFixed(4)})`
    );
    assert.ok(maxRadius >= neck * 1.05, 'collar collapsed into the neck');
  } finally {
    assembly.dispose();
  }
});

test('long top stays outside the skirt waist', () => {
  const config = makeConfig((c) => {
    c.top.style = 'tunic';
    c.top.tucked = false;
    c.bottom.style = 'skirt_long';
  });
  const assembly = new ModularCharacterAssembly(config, false);
  try {
    const m = assembly.metrics;
    const waistY = m.hipY + m.torsoHeight * 0.06;
    const top = maxRadiusNearBand(
      assembly.rig.root.getObjectByName('Top_OuterTorso'),
      waistY - 0.05,
      waistY + 0.05
    );
    const band = maxRadiusNearBand(
      assembly.rig.root.getObjectByName('Bottom_Waistband'),
      waistY - 0.05,
      waistY + 0.05
    );
    assert.ok(top > 0 && band > 0, 'missing tunic or waistband geometry');
    assert.ok(
      top - band >= 0.004,
      `skirt waist pokes through the tunic (top=${top.toFixed(4)}, band=${band.toFixed(4)})`
    );
  } finally {
    assembly.dispose();
  }
});
