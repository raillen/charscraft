import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../../core/catalog';
import { computeBodyMetrics } from '../anatomy/bodyMetrics';
import { applyBodyFit, torsoRadiusProfile } from './bodyFit';

test('body fit projects garment vertices outside the torso for any body shape', () => {
  for (const torsoShape of ['balanced', 'broad', 'pear'] as const) {
    const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
    config.body.torsoShape = torsoShape;
    const m = computeBodyMetrics(config);

    // A garment shell deliberately INSIDE the body (skin would poke through).
    const geo = new THREE.CylinderGeometry(m.chestW * 0.5, m.hipW * 0.5, m.torsoHeight, 12, 4, true);
    geo.translate(0, m.hipY + m.torsoHeight / 2, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
    const group = new THREE.Group();
    group.add(mesh);

    applyBodyFit(group, m, { torso: true, margin: 0.012 });

    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp((y - m.hipY) / m.torsoHeight, 0, 1);
      // Above the chest the body follows the shoulder/trapezius rings, not the
      // naive hip->chest ellipse; that region is covered by the collar test.
      if (t > 0.713) continue;
      const w = t < 0.45
        ? THREE.MathUtils.lerp(m.hipW, m.waistW, t / 0.45)
        : THREE.MathUtils.lerp(m.waistW, m.chestW, (t - 0.45) / 0.55);
      const n = (x / (w + 0.012)) ** 2 + (z / (m.torsoDepth + 0.012)) ** 2;
      assert.ok(n >= 0.999, `${torsoShape}: vertex ${i} still inside torso (n=${n.toFixed(3)})`);
    }
    group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
});

test('body fit keeps the collar opening at the base of the neck', () => {
  const m = computeBodyMetrics(DEFAULT_CHARACTER_CONFIG);
  const height = m.hipY + m.torsoHeight;
  const geo = new THREE.RingGeometry(m.neckRadius * 0.72, m.neckRadius * 0.88, 32);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, height, 0);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial()));
  applyBodyFit(group, m, { torso: true, shoulders: true });
  const position = geo.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const radius = Math.hypot(position.getX(i), position.getZ(i));
    assert.ok(radius >= m.neckRadius * 1.1);
    assert.ok(radius < m.chestW * 0.6);
  }
  geo.dispose();
});

test('body fit pushes cloth out of the shoulder/deltoid so sleeveless tops do not bleed', () => {
  const m = computeBodyMetrics(DEFAULT_CHARACTER_CONFIG);
  const geo = new THREE.SphereGeometry(m.armRadius * 0.5, 10, 8);
  geo.translate(m.shoulderX * 0.92, m.shoulderY - m.armRadius * 0.2, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  const group = new THREE.Group();
  group.add(mesh);
  applyBodyFit(group, m, { shoulders: true, margin: 0.012 });
  const c = new THREE.Vector3(m.shoulderX * 0.92, m.shoulderY - m.armRadius * 0.2, 0);
  const pos = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    assert.ok(v.distanceTo(c) >= m.armRadius * 1.32 + 0.012 - 1e-4, `shoulder vertex ${i} inside deltoid`);
  }
  mesh.geometry.dispose();
});

test('body fit follows the shoulder shelf so sleeveless straps do not sink into the trapezius', () => {
  const m = computeBodyMetrics(DEFAULT_CHARACTER_CONFIG);
  // A shell deliberately inside the shoulder yoke / trapezius.
  const geo = new THREE.CylinderGeometry(m.chestW * 0.4, m.chestW * 0.4, m.torsoHeight * 0.4, 16, 4, true);
  geo.translate(0, m.hipY + m.torsoHeight * 0.85, 0);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial()));
  applyBodyFit(group, m, { torso: true, margin: 0.012 });
  const pos = (group.children[0] as THREE.Mesh).geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = (y - m.hipY) / m.torsoHeight;
    if (t < 0.75 || t > 1.0) continue;
    const [rx, rz] = torsoRadiusProfile(m, t);
    const n = (pos.getX(i) / (rx + 0.012)) ** 2 + (pos.getZ(i) / (rz + 0.012)) ** 2;
    assert.ok(n >= 0.999, `shoulder vertex ${i} inside yoke (n=${n.toFixed(3)})`);
  }
  group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
});
