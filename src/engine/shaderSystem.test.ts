import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStyledMaterial, updateShaderUniformsOnTree } from './shaderSystem';
import { DEFAULT_CHARACTER_CONFIG } from '../core/catalog';
import { ShaderId } from '../types/character';

test('createStyledMaterial isolates uVertexSnap, uAffineWarp, and uJitter strictly to retro_ps1', () => {
  const nonPs1Shaders: ShaderId[] = [
    'hand_painted',
    'toon',
    'cel',
    'unlit',
    'pixelart',
    'retro_n64',
    'clay',
    'matcap',
    'outline',
  ];

  for (const activeShader of nonPs1Shaders) {
    const shaderParams = {
      ...DEFAULT_CHARACTER_CONFIG.shader,
      activeShader,
      ps1VertexSnap: 0.75,
      ps1AffineWarp: 0.55,
      ps1Jitter: 0.45,
    };

    const mat = createStyledMaterial(
      { color: '#3b82f6', roughness: 0.65, metalness: 0.05 },
      shaderParams,
      false
    );
    assert.ok(mat instanceof THREE.ShaderMaterial, `Expected ShaderMaterial for ${activeShader}`);
    assert.equal(
      mat.uniforms.uVertexSnap.value,
      0,
      `uVertexSnap leaked into ${activeShader} (got ${mat.uniforms.uVertexSnap.value})`
    );
    assert.equal(
      mat.uniforms.uAffineWarp.value,
      0,
      `uAffineWarp leaked into ${activeShader} (got ${mat.uniforms.uAffineWarp.value})`
    );
    assert.equal(
      mat.uniforms.uJitter.value,
      0,
      `uJitter leaked into ${activeShader} (got ${mat.uniforms.uJitter.value})`
    );
  }
});

test('createStyledMaterial and updateShaderUniformsOnTree activate PS1 uniforms only when activeShader is retro_ps1', () => {
  const ps1Params = {
    ...DEFAULT_CHARACTER_CONFIG.shader,
    activeShader: 'retro_ps1' as const,
    ps1VertexSnap: 0.6,
    ps1AffineWarp: 0.4,
    ps1Jitter: 0.25,
  };

  const mat = createStyledMaterial(
    { color: '#22c55e', roughness: 0.7, metalness: 0.05 },
    ps1Params,
    false
  ) as THREE.ShaderMaterial;

  assert.equal(mat.uniforms.uVertexSnap.value, 0.6);
  assert.equal(mat.uniforms.uAffineWarp.value, 0.4);
  assert.equal(mat.uniforms.uJitter.value, 0.25);

  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  root.add(mesh);

  // Switch activeShader to hand_painted while keeping ps1VertexSnap/ps1AffineWarp non-zero in params
  updateShaderUniformsOnTree(
    root,
    {
      ...ps1Params,
      activeShader: 'hand_painted',
    },
    1.5
  );

  assert.equal(mat.uniforms.uVertexSnap.value, 0);
  assert.equal(mat.uniforms.uAffineWarp.value, 0);
  assert.equal(mat.uniforms.uJitter.value, 0);

  // Switch back to retro_ps1 and confirm uniforms restore cleanly
  updateShaderUniformsOnTree(root, ps1Params, 2.0);
  assert.equal(mat.uniforms.uVertexSnap.value, 0.6);
  assert.equal(mat.uniforms.uAffineWarp.value, 0.4);
  assert.equal(mat.uniforms.uJitter.value, 0.25);
  assert.equal(mat.toneMapped, false);
});

test('PropCraft PS1 RGB555 quantization and nocash PSX-SPX 4x4 dither matrix match spec', async () => {
  const { PS1_DITHER_MATRIX_4X4, quantizeChannelRgb555 } = await import('./shaders/ps1Quantize');
  assert.equal(PS1_DITHER_MATRIX_4X4.length, 4);
  assert.deepEqual(PS1_DITHER_MATRIX_4X4[0], [-4, 0, -3, 1]);
  assert.deepEqual(PS1_DITHER_MATRIX_4X4[1], [2, -2, 3, -1]);
  assert.deepEqual(PS1_DITHER_MATRIX_4X4[2], [-3, 1, -4, 0]);
  assert.deepEqual(PS1_DITHER_MATRIX_4X4[3], [3, -1, 2, -2]);

  // Pure black and white clamp cleanly to 0 and 255
  assert.equal(quantizeChannelRgb555(0, 0, 0), 0);
  assert.equal(quantizeChannelRgb555(255, 2, 1), 255);
  // Midtone dithers across adjacent 5-bit RGB555 steps depending on pixel coordinate
  const low = quantizeChannelRgb555(124, 0, 0); // 124 - 4 = 120 -> floor(120/8)=15
  const high = quantizeChannelRgb555(124, 2, 1); // 124 + 3 = 127 -> floor(127/8)=15; test 125: 125+3=128->16
  assert.equal(low, Math.round((15 / 31) * 255));
  assert.equal(high, Math.round((15 / 31) * 255));
  assert.equal(quantizeChannelRgb555(125, 0, 0), Math.round((15 / 31) * 255));
  assert.equal(quantizeChannelRgb555(125, 2, 1), Math.round((16 / 31) * 255));
});

