import * as THREE from 'three';
import { ArtStyleId, HairTextureType } from '../../types/character';
import { hashSeed, SeededRandom } from '../../core/prng';
import {
  frizzNoise,
  getHairTextureProfile,
  hermiteWidth,
  smoothstep,
} from '../hair/textureProfile';
import { getOrCreateTexture } from './textureCache';

export type HairCardVariant = 'lock' | 'crown' | 'curl';

function drawPointedMask(
  ctx: CanvasRenderingContext2D,
  s: number,
  variant: HairCardVariant
): void {
  const tips = variant === 'crown'
    ? [
        { x: 0.16, y: 0.8, w: 0.12 },
        { x: 0.38, y: 0.94, w: 0.14 },
        { x: 0.62, y: 0.97, w: 0.14 },
        { x: 0.85, y: 0.82, w: 0.12 },
      ]
    : variant === 'curl'
      ? [
          { x: 0.2, y: 0.78, w: 0.13 },
          { x: 0.42, y: 0.96, w: 0.14 },
          { x: 0.63, y: 0.94, w: 0.14 },
          { x: 0.82, y: 0.76, w: 0.12 },
        ]
      : [
          { x: 0.22, y: 0.78, w: 0.12 },
          { x: 0.44, y: 0.98, w: 0.14 },
          { x: 0.66, y: 0.9, w: 0.13 },
          { x: 0.83, y: 0.76, w: 0.11 },
        ];

  const rootLeft = variant === 'crown' ? 0.01 : 0.04;
  const rootRight = variant === 'crown' ? 0.99 : 0.96;
  const splitY = variant === 'crown' ? 0.68 : 0.66;

  ctx.beginPath();
  ctx.moveTo(s * rootLeft, s * 0.03);
  ctx.quadraticCurveTo(s * 0.5, 0, s * rootRight, s * 0.03);
  ctx.quadraticCurveTo(s * (rootRight + 0.01), s * 0.42, s * Math.min(0.98, tips[tips.length - 1].x + 0.09), s * splitY);

  for (let i = tips.length - 1; i >= 0; i--) {
    const tip = tips[i];
    const rightEdge = Math.min(0.98, tip.x + tip.w * 0.55);
    const leftEdge = Math.max(0.02, tip.x - tip.w * 0.55);
    const curlShift = variant === 'curl' ? (i % 2 === 0 ? 0.035 : -0.035) : 0;
    ctx.quadraticCurveTo(s * (rightEdge + curlShift), s * (splitY + (tip.y - splitY) * 0.55), s * tip.x, s * tip.y);
    if (i > 0) {
      const prev = tips[i - 1];
      const valleyX = (tip.x + prev.x) * 0.5;
      const valleyY = splitY + (i % 2 === 0 ? 0.05 : 0.02);
      ctx.quadraticCurveTo(s * (leftEdge - curlShift), s * (splitY + (tip.y - splitY) * 0.5), s * valleyX, s * valleyY);
    } else {
      ctx.quadraticCurveTo(s * (leftEdge - curlShift), s * (splitY + (tip.y - splitY) * 0.5), s * Math.max(0.02, tip.x - 0.09), s * splitY);
    }
  }

  ctx.quadraticCurveTo(s * Math.max(0.0, rootLeft - 0.01), s * 0.42, s * rootLeft, 0);
  ctx.closePath();
}

interface StrandLayerSpec {
  count: number;
  opacity: number;
  widthMul: number;
  triangular: boolean;
  ampMul: number;
  highlights: boolean;
}

/**
 * Procedural alpha hair card painted with a layered strand recipe (reimplemented
 * generic techniques: volumetric mass + 3 strand layers + density-mask alpha +
 * per-strand Hermite width / color ramp / frizz / clumping / tip spread).
 * Root stays at the canvas top (v=1) and tips at the bottom prongs (v=0).
 */
export function createHairCardTexture(params: {
  texture: HairTextureType;
  artStyle: ArtStyleId;
  resolution: 64 | 128 | 256 | 512;
  filter: 'nearest' | 'linear';
  variant?: HairCardVariant;
}): THREE.Texture {
  const variant = params.variant ?? 'lock';
  const size = params.artStyle === 'voxel' ? 64 : Math.min(256, params.resolution);
  const key = JSON.stringify({ ...params, variant });
  const texture = getOrCreateTexture(`hair-card:${key}`, size, params.filter, true, (ctx, s) => {
    const profile = getHairTextureProfile(params.texture, { waveAmount: 0, curlAmount: 0 });
    const rng = new SeededRandom(hashSeed(`hair-card|${params.texture}|${variant}`));

    ctx.clearRect(0, 0, s, s);
    ctx.save();
    drawPointedMask(ctx, s, variant);
    ctx.clip();

    // Base root→tip gradient (kept subtle so strand layers supply the detail).
    const base = ctx.createLinearGradient(0, 0, 0, s);
    base.addColorStop(0, '#6e655d');
    base.addColorStop(0.2, '#b3aaa0');
    base.addColorStop(0.42, '#e6e0d8');
    base.addColorStop(0.7, '#cbc3b9');
    base.addColorStop(1, '#e9e4dd');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);

    // A1 — volumetric mass: broad blurred clumps give the card soft body.
    ctx.save();
    ctx.filter = `blur(${Math.max(1, s * 0.01)}px)`;
    ctx.lineCap = 'round';
    for (let c = 0; c < profile.clumpCount; c++) {
      const cx = s * (0.5 + ((c + 0.5) / profile.clumpCount - 0.5) * 0.8);
      ctx.beginPath();
      ctx.moveTo(cx + rng.range(-s * 0.04, s * 0.04), -s * 0.02);
      ctx.quadraticCurveTo(cx + rng.range(-s * 0.06, s * 0.06), s * 0.5, cx + rng.range(-s * 0.05, s * 0.05), s * 0.9);
      ctx.strokeStyle = 'rgba(120,108,98,0.22)';
      ctx.lineWidth = s * 0.09;
      ctx.stroke();
    }
    ctx.restore();

    // Curved anisotropic sheen band (stronger for sleek textures).
    const sheen = ctx.createRadialGradient(s * 0.5, s * 0.36, s * 0.04, s * 0.5, s * 0.38, s * 0.42);
    sheen.addColorStop(0, `rgba(255,255,255,${0.16 + profile.sheen * 0.3})`);
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.08)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, s, s);

    // A3 — density accumulation canvas (blurred later, used as an alpha mask).
    const densityCanvas = document.createElement('canvas');
    densityCanvas.width = s;
    densityCanvas.height = s;
    const dctx = densityCanvas.getContext('2d')!;

    const waveFreq = params.texture === 'coily' ? 5.0 : params.texture === 'curly' ? 3.8 : params.texture === 'wavy' ? 2.4 : 1.0;
    const waveAmp = params.texture === 'coily' ? 0.02 : params.texture === 'curly' ? 0.026 : params.texture === 'wavy' ? 0.016 : 0.004;

    const layers: StrandLayerSpec[] = [
      { count: 30, opacity: profile.primaryOpacity, widthMul: 1.0, triangular: true, ampMul: 1.0, highlights: true },
      { count: 24, opacity: profile.secondaryOpacity, widthMul: 0.6, triangular: false, ampMul: 1.05, highlights: false },
      { count: 16, opacity: profile.flyawayOpacity, widthMul: 0.42, triangular: false, ampMul: 1.5, highlights: false },
    ];

    const SEG = 12;
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const u = layer.triangular ? (rng.next() + rng.next()) * 0.5 : rng.next();
        const rootX = s * (0.5 + (u - 0.5) * 0.92);
        const clumpIdx = Math.min(profile.clumpCount - 1, Math.floor(u * profile.clumpCount));
        const clumpX = s * (0.5 + ((clumpIdx + 0.5) / profile.clumpCount - 0.5) * 0.8);
        const phase = rng.range(0, Math.PI * 2);
        const offset = rng.next();
        const amp = s * waveAmp * layer.ampMul * rng.range(0.78, 1.24);
        const tipDir = rng.range(-1, 1);
        const lenFrac = 1 - rng.next() * profile.lengthVariation;
        const widthVar = 1 + rng.range(-profile.widthVariation, profile.widthVariation);
        const baseW = s * 0.011 * layer.widthMul * widthVar;
        const colorShift = rng.range(-profile.colorVariation, profile.colorVariation);
        const isHighlight = layer.highlights && rng.next() < profile.highlightProbability;

        // Centerline + half-width samples (A5).
        const cx: number[] = [];
        const hw: number[] = [];
        const alpha: number[] = [];
        for (let j = 0; j <= SEG; j++) {
          const t = j / SEG;
          const clumpPull = (clumpX - rootX) * profile.clump * smoothstep(0, 0.5, t) * 0.5;
          const wave = Math.sin(t * Math.PI * waveFreq + phase) * amp * Math.sin(t * Math.PI);
          const wave2 = Math.sin(t * Math.PI * waveFreq * 1.71 + phase * 1.71) * amp * 0.3;
          const frizz = frizzNoise(t, phase, offset) * s * profile.frizz * 0.02;
          const spread = tipDir * s * profile.tipSpread * 0.1 * smoothstep(0.62, 1, t);
          cx.push(rootX + clumpPull + wave + wave2 + frizz + spread);
          const rootProfile = 1 - 0.18 * smoothstep(0, 0.2, t);
          const tipProfile = 1 - 0.93 * smoothstep(0.58, 1, t);
          hw.push(Math.max(0.4, baseW * hermiteWidth(t, profile.rootWidthPct, profile.middleWidthPct, profile.tipWidthPct) * rootProfile * tipProfile));
          alpha.push((layer.opacity / 255) * (1 - 0.52 * smoothstep(0.76, 1, t)));
        }

        // Color ramp root→mid→tip with per-strand shift / probabilistic highlight.
        const grad = ctx.createLinearGradient(0, 0, 0, s * lenFrac);
        const shift = Math.round(colorShift * 60);
        const rootC = isHighlight ? 235 : 96 + shift;
        const midC = isHighlight ? 250 : 150 + shift;
        const tipC = isHighlight ? 255 : 196 + shift;
        grad.addColorStop(0, `rgb(${rootC},${rootC - 8},${rootC - 16})`);
        grad.addColorStop(0.45, `rgb(${midC},${midC - 6},${midC - 12})`);
        grad.addColorStop(1, `rgb(${tipC},${tipC - 4},${tipC - 10})`);

        // Filled tapered ribbon (variable width) on the main canvas.
        ctx.beginPath();
        for (let j = 0; j <= SEG; j++) ctx.lineTo(cx[j] - hw[j], j === 0 ? 0 : (j / SEG) * s * lenFrac);
        for (let j = SEG; j >= 0; j--) ctx.lineTo(cx[j] + hw[j], (j / SEG) * s * lenFrac);
        ctx.closePath();
        ctx.globalAlpha = alpha[Math.round(SEG * 0.4)];
        ctx.fillStyle = grad;
        ctx.fill();

        // Accumulate coverage into the density canvas.
        dctx.beginPath();
        for (let j = 0; j <= SEG; j++) dctx.lineTo(cx[j] - hw[j], (j / SEG) * s * lenFrac);
        for (let j = SEG; j >= 0; j--) dctx.lineTo(cx[j] + hw[j], (j / SEG) * s * lenFrac);
        dctx.closePath();
        dctx.globalAlpha = (layer.opacity / 255) * 0.78;
        dctx.fillStyle = '#ffffff';
        dctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // A3 — alpha_final ≈ min(strand, density): blur coverage and mask the card.
    // Frizzier textures get a wider blur so alpha edges soften (no confetti shards).
    ctx.save();
    ctx.filter = `blur(${Math.max(0.5, s * (0.002 + profile.frizz * 0.01))}px)`;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(densityCanvas, 0, 0);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';

    // Tip-only separation slits between the bottom prongs.
    ctx.globalCompositeOperation = 'destination-out';
    for (const gxFrac of [0.3, 0.54, 0.74]) {
      const gx = s * gxFrac;
      ctx.beginPath();
      ctx.moveTo(gx, s * 0.74);
      ctx.lineTo(gx - s * 0.018, s * 1.02);
      ctx.lineTo(gx + s * 0.018, s * 1.02);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.fill();
    }

    ctx.restore();
  });

  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
