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
    ctx.fillStyle = '#f4f2ef';
    ctx.fillRect(0, 0, s, s);

    const count = params.texture === 'coily' ? 52 : params.texture === 'curly' ? 44 : params.texture === 'wavy' ? 38 : 34;
    const step = s / count;
    const waveAmplitude = params.texture === 'straight'
      ? s * 0.003
      : params.texture === 'wavy'
        ? s * 0.02
        : params.texture === 'curly'
          ? s * 0.03
          : s * 0.026;
    const waveFrequency = params.texture === 'coily' ? 12 : params.texture === 'curly' ? 6 : params.texture === 'wavy' ? 3 : 1;

    ctx.lineCap = 'round';
    for (let i = 0; i <= count; i++) {
      const baseX = i * step;
      // T3 clumping: pull strands toward clump centers for curly/coily.
      const clumpIdx = Math.min(profile.clumpCount - 1, Math.floor((i / count) * profile.clumpCount));
      const clumpX = ((clumpIdx + 0.5) / profile.clumpCount) * s;
      const phase = rng.range(0, Math.PI * 2);
      const offset = rng.next();

      ctx.beginPath();
      for (let y = -4; y <= s + 4; y += 3) {
        const t = y / s;
        const wave = Math.sin(t * Math.PI * waveFrequency + phase) * waveAmplitude;
        const crimp = params.texture === 'coily' ? crimpWave(t, 10, phase) * s * 0.012 : 0;
        const frizz = frizzNoise(t, phase, offset) * s * profile.frizz * 0.012;
        const clumpPull = (clumpX - baseX) * profile.clump * 0.3;
        const px = baseX + wave + crimp + frizz + clumpPull;
        if (y === -4) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(70,62,58,0.16)' : 'rgba(92,82,76,0.1)';
      ctx.lineWidth = Math.max(1, step * (i % 4 === 0 ? 0.22 : 0.12));
      ctx.stroke();

      if (i % 4 === 1) {
        ctx.beginPath();
        for (let y = -4; y <= s + 4; y += 3) {
          const t = y / s;
          const wave = Math.sin(t * Math.PI * waveFrequency + phase) * waveAmplitude;
          const px = baseX + wave + step * 0.24;
          if (y === -4) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        ctx.strokeStyle = `rgba(255,255,255,${0.14 + profile.sheen * 0.2})`;
        ctx.lineWidth = Math.max(1, step * 0.08);
        ctx.stroke();
      }
    }
  });
  texture.repeat.set(1.5, 1.5);
  return texture;
}
