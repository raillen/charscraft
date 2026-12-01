import * as THREE from 'three';
import { ArtStyleId, HairTextureType } from '../../types/character';
import { hashSeed, SeededRandom } from '../../core/prng';
import { crimpWave, frizzNoise, getHairTextureProfile } from '../hair/textureProfile';
import { getOrCreateTexture } from './textureCache';

/**
 * Grayscale strand grain multiplied by the hair's vertex/base color. Texture-driven
 * so the four textures read distinct at a distance: straight = parallel sleek,
 * wavy = broad S, curly = spiral, coily = dense crimp zig-zag + frizz + clumping.
 */
export function createHairStrandTexture(params: {
  texture: HairTextureType;
  artStyle: ArtStyleId;
  resolution: 64 | 128 | 256 | 512;
  filter: 'nearest' | 'linear';
}): THREE.Texture {
  const size = params.artStyle === 'voxel' ? 64 : Math.min(256, params.resolution);
  const key = JSON.stringify(params);
  const texture = getOrCreateTexture(`hair-strands:${key}`, size, params.filter, true, (ctx, s) => {
    const profile = getHairTextureProfile(params.texture, { waveAmount: 0, curlAmount: 0 });
    const rng = new SeededRandom(hashSeed(`hair-strands|${params.texture}`));
    ctx.fillStyle = '#f5f3f0';
    ctx.fillRect(0, 0, s, s);

    // Soft painterly vertical depth (subtle root grounding, luminous mid-band, clean tips)
    const baseGrad = ctx.createLinearGradient(0, 0, 0, s);
    baseGrad.addColorStop(0, 'rgba(48,40,36,0.16)');
    baseGrad.addColorStop(0.28, 'rgba(255,255,255,0.06)');
    baseGrad.addColorStop(0.52, 'rgba(255,255,255,0.03)');
    baseGrad.addColorStop(1, 'rgba(65,56,50,0.07)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, s, s);

    const count = params.texture === 'coily' ? 42 : params.texture === 'curly' ? 34 : params.texture === 'wavy' ? 28 : 24;
    const step = s / count;
    const waveAmplitude = params.texture === 'straight'
      ? s * 0.0022
      : params.texture === 'wavy'
        ? s * 0.017
        : params.texture === 'curly'
          ? s * 0.025
          : s * 0.021;
    const waveFrequency = params.texture === 'coily' ? 11 : params.texture === 'curly' ? 6 : params.texture === 'wavy' ? 3 : 1;

    ctx.lineCap = 'round';
    for (let i = 0; i <= count; i++) {
      const baseX = i * step;
      const clumpIdx = Math.min(profile.clumpCount - 1, Math.floor((i / count) * profile.clumpCount));
      const clumpX = ((clumpIdx + 0.5) / profile.clumpCount) * s;
      const phase = rng.range(0, Math.PI * 2);
      const offset = rng.next();
      const isMajorGroove = i % 3 === 0;

      ctx.beginPath();
      for (let y = -4; y <= s + 4; y += 3) {
        const t = y / s;
        const wave = Math.sin(t * Math.PI * waveFrequency + phase) * waveAmplitude;
        const crimp = params.texture === 'coily' ? crimpWave(t, 10, phase) * s * 0.011 : 0;
        const frizz = frizzNoise(t, phase, offset) * s * profile.frizz * 0.009;
        const clumpPull = (clumpX - baseX) * profile.clump * 0.3;
        const px = baseX + wave + crimp + frizz + clumpPull;
        if (y === -4) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.strokeStyle = isMajorGroove ? 'rgba(42,35,31,0.28)' : 'rgba(76,66,60,0.13)';
      ctx.lineWidth = Math.max(1, step * (isMajorGroove ? 0.3 : 0.14));
      ctx.stroke();

      if (i % 3 === 1) {
        ctx.beginPath();
        for (let y = -4; y <= s + 4; y += 3) {
          const t = y / s;
          const wave = Math.sin(t * Math.PI * waveFrequency + phase) * waveAmplitude;
          const crimp = params.texture === 'coily' ? crimpWave(t, 10, phase) * s * 0.008 : 0;
          const px = baseX + wave + crimp + step * 0.28;
          if (y === -4) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        ctx.strokeStyle = `rgba(255,255,255,${0.22 + profile.sheen * 0.3})`;
        ctx.lineWidth = Math.max(1, step * 0.14);
        ctx.stroke();
      }
    }
  });
  texture.repeat.set(1.25, 1.25);
  return texture;
}
