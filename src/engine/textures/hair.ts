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

    // Subtle soft vertical hand-painted base tone (darker roots, airy mid, crisp tips)
    const baseGrad = ctx.createLinearGradient(0, 0, 0, s);
    baseGrad.addColorStop(0, 'rgba(65,56,52,0.09)');
    baseGrad.addColorStop(0.45, 'rgba(255,255,255,0.03)');
    baseGrad.addColorStop(1, 'rgba(75,66,62,0.05)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, s, s);

    const count = params.texture === 'coily' ? 46 : params.texture === 'curly' ? 38 : params.texture === 'wavy' ? 32 : 28;
    const step = s / count;
    const waveAmplitude = params.texture === 'straight'
      ? s * 0.0025
      : params.texture === 'wavy'
        ? s * 0.018
        : params.texture === 'curly'
          ? s * 0.026
          : s * 0.022;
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
        const frizz = frizzNoise(t, phase, offset) * s * profile.frizz * 0.01;
        const clumpPull = (clumpX - baseX) * profile.clump * 0.28;
        const px = baseX + wave + crimp + frizz + clumpPull;
        if (y === -4) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.strokeStyle = isMajorGroove ? 'rgba(54,46,42,0.22)' : 'rgba(84,74,68,0.11)';
      ctx.lineWidth = Math.max(1, step * (isMajorGroove ? 0.26 : 0.13));
      ctx.stroke();

      if (i % 3 === 1) {
        ctx.beginPath();
        for (let y = -4; y <= s + 4; y += 3) {
          const t = y / s;
          const wave = Math.sin(t * Math.PI * waveFrequency + phase) * waveAmplitude;
          const crimp = params.texture === 'coily' ? crimpWave(t, 10, phase) * s * 0.008 : 0;
          const px = baseX + wave + crimp + step * 0.26;
          if (y === -4) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        ctx.strokeStyle = `rgba(255,255,255,${0.18 + profile.sheen * 0.26})`;
        ctx.lineWidth = Math.max(1, step * 0.12);
        ctx.stroke();
      }
    }
  });
  texture.repeat.set(1.25, 1.25);
  return texture;
}
