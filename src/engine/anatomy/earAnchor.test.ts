import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../../core/catalog';
import {
  resolveEarDimensions,
  resolveEarLobePoint,
  resolveEarPlacement,
} from '../geometryHelpers';

const radius = 0.1955;
const anchor = {
  position: new THREE.Vector3(radius * 0.88, 0.01, -0.03),
  normal: new THREE.Vector3(0.97, 0, -0.22).normalize(),
};

function lobeInEarSpace(earForward: number, earTilt: number, earSize = 0.96) {
  const placement = resolveEarPlacement({
    anchor,
    radius,
    side: 1,
    earForward,
    earTilt,
    style: 'highpoly',
  });
  const lobe = resolveEarLobePoint({
    placement,
    earStyle: 'normal',
    earSize,
    radius,
    side: 1,
    style: 'highpoly',
  });
  const inverse = new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(0, placement.rotationY, placement.rotationZ))
    .invert();
  return lobe.sub(placement.position).applyMatrix4(inverse);
}

test('earForward slides the ear backward/forward without changing the lobe in ear space', () => {
  const back = resolveEarPlacement({
    anchor,
    radius,
    side: 1,
    earForward: -1,
    earTilt: 0,
    style: 'highpoly',
  });
  const front = resolveEarPlacement({
    anchor,
    radius,
    side: 1,
    earForward: 1,
    earTilt: 0,
    style: 'highpoly',
  });
  const expected = radius * 0.044 * 2;
  assert.ok(
    Math.abs(front.position.z - back.position.z - expected) < 1e-9,
    'earForward must move the ear along Z by radius * 0.044 per unit'
  );

  const a = lobeInEarSpace(-1, 0);
  const b = lobeInEarSpace(1, 0);
  const c = lobeInEarSpace(0, 0);
  assert.ok(a.distanceTo(b) < 1e-9, 'earring anchor must follow the ear, not the skull');
  assert.ok(c.distanceTo(a) < 1e-9, 'earring anchor must stay fixed in ear space');
});

test('earTilt rotates the lobe with the ear and keeps the jewelry attached', () => {
  const tilted = lobeInEarSpace(0, 15);
  const flat = lobeInEarSpace(0, 0);
  assert.ok(tilted.distanceTo(flat) < 1e-9, 'earTilt must not shift the anchor in ear space');

  const placement = resolveEarPlacement({
    anchor,
    radius,
    side: 1,
    earForward: 0,
    earTilt: 15,
    style: 'highpoly',
  });
  const upright = resolveEarPlacement({
    anchor,
    radius,
    side: 1,
    earForward: 0,
    earTilt: 0,
    style: 'highpoly',
  });
  const tiltedLobe = resolveEarLobePoint({
    placement,
    earStyle: 'normal',
    earSize: 0.96,
    radius,
    side: 1,
    style: 'highpoly',
  });
  const uprightLobe = resolveEarLobePoint({
    placement: upright,
    earStyle: 'normal',
    earSize: 0.96,
    radius,
    side: 1,
    style: 'highpoly',
  });
  assert.ok(
    tiltedLobe.distanceTo(uprightLobe) > radius * 0.01,
    'a tilted ear must move its lobe in world space'
  );
});

test('ear lobe sits at the bottom of every ear silhouette', () => {
  for (const earStyle of ['normal', 'round', 'large', 'pointed', 'minimal']) {
    const { height } = resolveEarDimensions(earStyle, 0.96, radius, 'highpoly');
    const placement = resolveEarPlacement({
      anchor,
      radius,
      side: 1,
      earForward: 0,
      earTilt: 0,
      style: 'highpoly',
    });
    const lobe = resolveEarLobePoint({
      placement,
      earStyle,
      earSize: 0.96,
      radius,
      side: 1,
      style: 'highpoly',
    });
    const expectedY = placement.position.y - height * 0.5;
    assert.ok(
      Math.abs(lobe.y - expectedY) < 1e-9,
      `${earStyle} lobe must sit at the bottom rim (got ${lobe.y}, expected ${expectedY})`
    );
  }
});

test('ears keep the same proportions as the config values change', () => {
  const base = resolveEarDimensions('normal', 1, radius, 'highpoly');
  const big = resolveEarDimensions('normal', 1.25, radius, 'highpoly');
  assert.ok(Math.abs(big.height / base.height - 1.25) < 1e-9);
  assert.ok(Math.abs(big.width / base.width - 1.25) < 1e-9);

  const config = DEFAULT_CHARACTER_CONFIG;
  assert.ok(config.head.earSize > 0);
});