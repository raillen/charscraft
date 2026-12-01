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
        { x: 0.14, y: 0.78, w: 0.11 },
        { x: 0.34, y: 0.93, w: 0.13 },
        { x: 0.54, y: 0.98, w: 0.13 },
        { x: 0.74, y: 0.9, w: 0.12 },
        { x: 0.89, y: 0.76, w: 0.1 },
      ]
    : variant === 'curl'
      ? [
          { x: 0.18, y: 0.76, w: 0.12 },
          { x: 0.38, y: 0.95, w: 0.13 },
          { x: 0.58, y: 0.98, w: 0.13 },
          { x: 0.78, y: 0.88, w: 0.12 },
          { x: 0.89, y: 0.72, w: 0.1 },
        ]
      : [
          { x: 0.16, y: 0.74, w: 0.11 },
          { x: 0.36, y: 0.92, w: 0.13 },
          { x: 0.55, y: 0.99, w: 0.14 },
          { x: 0.74, y: 0.9, w: 0.12 },
          { x: 0.88, y: 0.72, w: 0.1 },
        ];

  const rootLeft = variant === 'crown' ? 0.02 : 0.06;
  const rootRight = variant === 'crown' ? 0.98 : 0.94;
  const splitY = variant === 'crown' ? 0.56 : 0.52;

  ctx.beginPath();
  ctx.moveTo(s * rootLeft, s * 0.01);
  ctx.quadraticCurveTo(s * 0.5, 0, s * rootRight, s * 0.01);
  ctx.quadraticCurveTo(
    s * (rootRight + 0.01),
    s * 0.32,
    s * Math.min(0.97, tips[tips.length - 1].x + 0.07),
    s * splitY
  );

  for (let i = tips.length - 1; i >= 0; i--) {
    const tip = tips[i];
    const rightEdge = Math.min(0.97, tip.x + tip.w * 0.52);
    const leftEdge = Math.max(0.03, tip.x - tip.w * 0.52);
    const curlShift = variant === 'curl' ? (i % 2 === 0 ? 0.032 : -0.032) : 0;
    ctx.quadraticCurveTo(
      s * (rightEdge + curlShift),
      s * (splitY + (tip.y - splitY) * 0.58),
      s * tip.x,
      s * tip.y
    );
    if (i > 0) {
      const prev = tips[i - 1];
      const valleyX = (tip.x + prev.x) * 0.5;
      const valleyY = splitY + (i % 2 === 0 ? 0.04 : 0.01);
      ctx.quadraticCurveTo(
        s * (leftEdge - curlShift),
        s * (splitY + (tip.y - splitY) * 0.52),
        s * valleyX,
        s * valleyY
      );
    } else {
      ctx.quadraticCurveTo(
        s * (leftEdge - curlShift),
        s * (splitY + (tip.y - splitY) * 0.52),
        s * Math.max(0.03, tip.x - 0.07),
        s * splitY
      );
    }
  }

  ctx.quadraticCurveTo(s * Math.max(0.0, rootLeft - 0.01), s * 0.32, s * rootLeft, s * 0.01);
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
 * Procedural 1-bit-alpha-ready stylized/PS2 hair card texture:
 * Solid painted root (v=1) tapering into crisp multi-prong stylized tips (v=0)
 * with directional painted strand grooves, root AO, and an anisotropic sheen band.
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
  const key = JSON.stringify({ ...params, variant, mode: 'hybrid-1bit-v2' });
  const texture = getOrCreateTexture(`hair-card:${key}`, size, params.filter, true, (ctx, s) => {
    const profile = getHairTextureProfile(params.texture, { waveAmount: 0, curlAmount: 0 });
    const rng = new SeededRandom(hashSeed(`hair-card|${params.texture}|${variant}`));

    ctx.clearRect(0, 0, s, s);
    ctx.save();
    drawPointedMask(ctx, s, variant);
    ctx.clip();

    // Rich root-to-tip stylized painted base matching 3D sculpted hero lock luminance
    const base = ctx.createLinearGradient(0, 0, 0, s);
    base.addColorStop(0, '#968e86');
    base.addColorStop(0.22, '#ddd7d0');
    base.addColorStop(0.5, '#f6f2ec');
    base.addColorStop(0.8, '#e8e2da');
    base.addColorStop(1, '#f4efe8');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);

    // Broad sculpted clump shadow valleys so cards read with stylized volume
    ctx.lineCap = 'round';
    for (let c = 0; c < profile.clumpCount; c++) {
      const cx = s * (0.18 + ((c + 0.5) / profile.clumpCount) * 0.64);
      ctx.beginPath();
      ctx.moveTo(cx + rng.range(-s * 0.025, s * 0.025), 0);
      ctx.quadraticCurveTo(
        cx + rng.range(-s * 0.04, s * 0.04),
        s * 0.48,
        cx + rng.range(-s * 0.03, s * 0.03),
        s * 0.94
      );
      ctx.strokeStyle = 'rgba(84,74,66,0.18)';
      ctx.lineWidth = s * 0.048;
      ctx.stroke();
    }

    // Subtle painted sheen lift (dynamic shader handles the primary angel-ring highlight)
    const sheen = ctx.createLinearGradient(0, s * 0.18, 0, s * 0.48);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.45, `rgba(255,255,255,${0.09 + profile.sheen * 0.12})`);
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, s, s);

    // Painted strand detail layers (kept crisp for 1-bit alphaTest & retro filtering)
    const waveFreq = params.texture === 'coily' ? 4.6 : params.texture === 'curly' ? 3.4 : params.texture === 'wavy' ? 2.2 : 1.0;
    const waveAmp = params.texture === 'coily' ? 0.018 : params.texture === 'curly' ? 0.022 : params.texture === 'wavy' ? 0.014 : 0.003;

    const layers: StrandLayerSpec[] = [
      { count: 26, opacity: profile.primaryOpacity, widthMul: 1.15, triangular: true, ampMul: 1.0, highlights: true },
      { count: 18, opacity: profile.secondaryOpacity, widthMul: 0.68, triangular: false, ampMul: 1.08, highlights: false },
    ];

    const SEG = 10;
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const u = layer.triangular ? (rng.next() + rng.next()) * 0.5 : rng.next();
        const rootX = s * (0.5 + (u - 0.5) * 0.86);
        const clumpIdx = Math.min(profile.clumpCount - 1, Math.floor(u * profile.clumpCount));
        const clumpX = s * (0.5 + ((clumpIdx + 0.5) / profile.clumpCount - 0.5) * 0.76);
        const phase = rng.range(0, Math.PI * 2);
        const offset = rng.next();
        const amp = s * waveAmp * layer.ampMul * rng.range(0.8, 1.2);
        const tipDir = rng.range(-1, 1);
        const lenFrac = 1 - rng.next() * profile.lengthVariation * 0.85;
        const widthVar = 1 + rng.range(-profile.widthVariation, profile.widthVariation);
        const baseW = s * 0.013 * layer.widthMul * widthVar;
        const colorShift = rng.range(-profile.colorVariation, profile.colorVariation);
        const isHighlight = layer.highlights && rng.next() < Math.max(0.22, profile.highlightProbability);

        const cx: number[] = [];
        const hw: number[] = [];
        for (let j = 0; j <= SEG; j++) {
          const t = j / SEG;
          const clumpPull = (clumpX - rootX) * profile.clump * smoothstep(0, 0.5, t) * 0.45;
          const wave = Math.sin(t * Math.PI * waveFreq + phase) * amp * Math.sin(t * Math.PI);
          const frizz = frizzNoise(t, phase, offset) * s * profile.frizz * 0.015;
          const spread = tipDir * s * profile.tipSpread * 0.08 * smoothstep(0.65, 1, t);
          cx.push(rootX + clumpPull + wave + frizz + spread);
          const tipProfile = 1 - 0.92 * smoothstep(0.54, 1, t);
          hw.push(
            Math.max(
              0.5,
              baseW * hermiteWidth(t, profile.rootWidthPct, profile.middleWidthPct, profile.tipWidthPct) * tipProfile
            )
          );
        }

        const grad = ctx.createLinearGradient(0, 0, 0, s * lenFrac);
        const shift = Math.round(colorShift * 55);
        const rootC = isHighlight ? 236 : 92 + shift;
        const midC = isHighlight ? 252 : 162 + shift;
        const tipC = isHighlight ? 255 : 210 + shift;
        grad.addColorStop(0, `rgb(${rootC},${rootC - 6},${rootC - 12})`);
        grad.addColorStop(0.45, `rgb(${midC},${midC - 4},${midC - 8})`);
        grad.addColorStop(1, `rgb(${tipC},${tipC - 3},${tipC - 6})`);

        ctx.beginPath();
        for (let j = 0; j <= SEG; j++) ctx.lineTo(cx[j] - hw[j], (j / SEG) * s * lenFrac);
        for (let j = SEG; j >= 0; j--) ctx.lineTo(cx[j] + hw[j], (j / SEG) * s * lenFrac);
        ctx.closePath();
        ctx.globalAlpha = Math.min(0.95, (layer.opacity / 255) * 0.72);
        ctx.fillStyle = grad;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Crisp 1-bit tip separation slits between prongs (no mushy blurred confetti!)
    ctx.globalCompositeOperation = 'destination-out';
    for (const slit of [
      { x: 0.25, y: 0.58, w: 0.022 },
      { x: 0.45, y: 0.56, w: 0.024 },
      { x: 0.65, y: 0.57, w: 0.024 },
      { x: 0.82, y: 0.6, w: 0.02 },
    ]) {
      const gx = s * slit.x;
      ctx.beginPath();
      ctx.moveTo(gx, s * slit.y);
      ctx.lineTo(gx - s * slit.w, s * 1.02);
      ctx.lineTo(gx + s * slit.w, s * 1.02);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  });

  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
