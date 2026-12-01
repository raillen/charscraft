import * as THREE from 'three';
import { ArtStyleId, FabricDecal, FabricPatternId } from '../../types/character';
import { shiftHex } from '../colorUtils';
import { getOrCreateTexture } from './textureCache';
import { decalsSignature, drawDecalLayer } from './decalLayer';

/**
 * Procedural garment fabric.
 *
 * The painter is layered: tonal base → repeatable pattern tile → fibre grain →
 * stitching → user decals. Pattern tiles are drawn in a normalized square and
 * repeated, so `patternScale` changes the motif density without breaking the
 * edges of the tile (the old pipeline drew one giant motif per garment).
 */
export interface FabricTextureParams {
  pattern: FabricPatternId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  artStyle: ArtStyleId;
  resolution: 64 | 128 | 256 | 512;
  filter: 'nearest' | 'linear';
  seamDetail: boolean;
  handPainted: number;
  /** Repeats the motif across the garment UVs (0.5 = larger, 4 = denser). */
  patternScale?: number;
  /** Image layers printed over the fabric, drawn in order. */
  decals?: FabricDecal[];
}

interface Palette {
  primary: string;
  secondary: string;
  accent: string;
  light: string;
  dark: string;
  deep: string;
}

function makePalette(primary: string, secondary: string, accent: string): Palette {
  return {
    primary,
    secondary,
    accent,
    light: shiftHex(primary, 0.2),
    dark: shiftHex(primary, -0.2),
    deep: shiftHex(primary, -0.38),
  };
}

/** Deterministic value hash in [0,1) — no Math.random anywhere in the painter. */
function hash01(x: number, y: number, seed = 1): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createFabricTexture(params: FabricTextureParams): THREE.Texture {
  const {
    pattern,
    primaryColor,
    secondaryColor,
    accentColor,
    artStyle,
    resolution,
    filter,
    seamDetail,
    handPainted,
  } = params;
  const patternScale = Math.max(0.5, Math.min(4, params.patternScale ?? 1));
  const decals = params.decals ?? [];
  // The 512 option was silently clamped to 256 for every HQ garment.
  const size = artStyle === 'voxel' ? 64 : resolution;

  const key = JSON.stringify({
    pattern,
    primaryColor,
    secondaryColor,
    accentColor,
    artStyle,
    seamDetail,
    handPainted,
    patternScale,
    decals: decalsSignature(decals),
  });

  return getOrCreateTexture(`fabric:v2:${key}`, size, filter, true, (ctx, s) => {
    const palette = makePalette(primaryColor, secondaryColor, accentColor);
    paintBase(ctx, s, palette, artStyle, handPainted);
    paintPatternTiled(ctx, s, pattern, patternScale, palette, artStyle === 'voxel');
    if (artStyle !== 'voxel') paintGrain(ctx, s);
    if (seamDetail && artStyle !== 'voxel') paintSeams(ctx, s, pattern, palette);
    for (const decal of decals) drawDecalLayer(ctx, s, decal);
    if (artStyle === 'voxel') paintVoxelBevel(ctx, s);
  });
}

/**
 * Test hook: paints one pattern into any 2D context-like object. Used to prove
 * every `FabricPatternId` has a painter without needing a real canvas.
 */
export function paintPatternForTest(
  ctx: CanvasRenderingContext2D,
  size: number,
  pattern: FabricPatternId,
  primary = '#2C5E80',
  secondary = '#F2EFE4',
  accent = '#D96B4F'
): void {
  paintPattern(ctx, size, pattern, makePalette(primary, secondary, accent), false);
}

function paintBase(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: Palette,
  artStyle: ArtStyleId,
  handPainted: number
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, shiftHex(palette.primary, 0.03 * (0.4 + handPainted)));
  grad.addColorStop(0.5, palette.primary);
  grad.addColorStop(1, shiftHex(palette.primary, -0.035 * (0.4 + handPainted)));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  if (artStyle === 'voxel') return;

  // Soft large-scale tonal mottle: gives the cloth a printed, dyed feel instead
  // of a flat vector fill, without the horizontal striping removed in phase 1.
  for (let i = 0; i < 6; i++) {
    const x = hash01(i, 1, 7) * s;
    const y = hash01(i, 2, 7) * s;
    const radius = s * (0.22 + hash01(i, 3, 7) * 0.24);
    const tint = i % 2 === 0 ? palette.light : palette.deep;
    const blob = ctx.createRadialGradient(x, y, 0, x, y, radius);
    blob.addColorStop(0, tint);
    blob.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = 0.045 + handPainted * 0.03;
    ctx.fillStyle = blob;
    ctx.fillRect(0, 0, s, s);
    ctx.restore();
  }
}

function paintPatternTiled(
  ctx: CanvasRenderingContext2D,
  s: number,
  pattern: FabricPatternId,
  scale: number,
  palette: Palette,
  voxel: boolean
): void {
  if (pattern === 'solid') return;

  const tileSize = Math.round(s / scale);
  if (tileSize >= s * 0.98 && tileSize <= s * 1.02) {
    paintPattern(ctx, s, pattern, palette, voxel);
    return;
  }

  const tile = document.createElement('canvas');
  tile.width = Math.max(24, Math.min(s * 4, tileSize));
  tile.height = tile.width;
  const tileCtx = tile.getContext('2d');
  if (!tileCtx) return;
  paintPattern(tileCtx, tile.width, pattern, palette, voxel);

  const fill = ctx.createPattern(tile, 'repeat');
  if (!fill) {
    ctx.drawImage(tile, 0, 0, s, s);
    return;
  }
  ctx.save();
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, s, s);
  ctx.restore();
}

function paintPattern(
  ctx: CanvasRenderingContext2D,
  s: number,
  pattern: FabricPatternId,
  palette: Palette,
  voxel: boolean
): void {
  ctx.save();
  if (voxel) ctx.imageSmoothingEnabled = false;
  const px = (value: number) => Math.max(1, (value * s) / 256);

  switch (pattern) {
    case 'solid':
      break;

    case 'stripes_h': {
      ctx.fillStyle = palette.secondary;
      ctx.globalAlpha = 0.92;
      const period = s / 8;
      for (let y = 0; y < s; y += period) ctx.fillRect(0, y, s, period * 0.56);
      break;
    }

    case 'stripes_v': {
      ctx.fillStyle = palette.secondary;
      ctx.globalAlpha = 0.9;
      const period = s / 10;
      for (let x = 0; x < s; x += period) ctx.fillRect(x, 0, period * 0.52, s);
      break;
    }

    case 'pinstripe': {
      ctx.fillStyle = palette.light;
      ctx.globalAlpha = 0.55;
      const period = s / 26;
      const width = px(1.4);
      for (let x = 0; x < s; x += period) ctx.fillRect(x, 0, width, s);
      break;
    }

    case 'plaid': {
      const period = s / 6;
      ctx.fillStyle = palette.secondary;
      ctx.globalAlpha = 0.36;
      for (let i = 0; i < s; i += period) {
        ctx.fillRect(i, 0, period * 0.62, s);
        ctx.fillRect(0, i, s, period * 0.62);
      }
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = palette.accent;
      for (let i = period * 0.34; i < s; i += period) {
        ctx.fillRect(i, 0, px(2.4), s);
        ctx.fillRect(0, i, s, px(2.4));
      }
      break;
    }

    case 'gingham': {
      const period = s / 4;
      ctx.fillStyle = palette.secondary;
      ctx.globalAlpha = 0.3;
      for (let i = -period; i < s; i += period) {
        ctx.fillRect(i, 0, period * 0.5, s);
        ctx.fillRect(0, i, s, period * 0.5);
      }
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = palette.dark;
      for (let i = -period; i < s; i += period) {
        ctx.fillRect(i + period * 0.5, 0, period * 0.5, s);
        ctx.fillRect(0, i + period * 0.5, s, period * 0.5);
      }
      break;
    }

    case 'dots': {
      ctx.fillStyle = palette.secondary;
      const step = s / 8;
      const r = step * 0.2;
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const offset = (row % 2) * step * 0.5;
          ctx.beginPath();
          ctx.arc(col * step + offset + step * 0.5, row * step + step * 0.5, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'denim': {
      // Twill: a continuous diagonal grain plus a faint vertical warp.
      ctx.strokeStyle = palette.light;
      ctx.globalAlpha = 0.07;
      ctx.lineWidth = px(1.4);
      const step = Math.max(3, s / 64);
      for (let i = -s; i < s * 2; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s * 0.42, s);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.05;
      ctx.strokeStyle = palette.dark;
      for (let x = 0; x < s; x += step * 3) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s);
        ctx.stroke();
      }
      break;
    }

    case 'knit': {
      const step = Math.max(6, s / 16);
      ctx.strokeStyle = palette.light;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = Math.max(1, step * 0.16);
      ctx.lineCap = 'round';
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          ctx.beginPath();
          ctx.moveTo(x + step * 0.18, y + step * 0.2);
          ctx.lineTo(x + step * 0.5, y + step * 0.8);
          ctx.lineTo(x + step * 0.82, y + step * 0.2);
          ctx.stroke();
        }
      }
      break;
    }

    case 'leather': {
      ctx.globalAlpha = 0.2;
      for (let i = 0; i < 26; i++) {
        const x = hash01(i, 5, 11) * s;
        const y = hash01(i, 6, 11) * s;
        const r = s * (0.025 + hash01(i, 7, 11) * 0.05);
        ctx.fillStyle = i % 2 === 0 ? palette.light : palette.deep;
        wrapped(s, x, y, r, (cx, cy) => {
          ctx.beginPath();
          ctx.ellipse(cx, cy, r, r * 0.68, hash01(i, 8, 11) * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      break;
    }

    case 'camo': {
      const blobs: Array<[number, number, number, string]> = [
        [0.18, 0.22, 0.2, palette.secondary],
        [0.68, 0.3, 0.22, palette.deep],
        [0.42, 0.7, 0.24, palette.secondary],
        [0.86, 0.78, 0.18, palette.accent],
        [0.12, 0.82, 0.2, palette.accent],
        [0.52, 0.48, 0.12, palette.dark],
      ];
      ctx.globalAlpha = 0.92;
      for (const [bx, by, br, color] of blobs) {
        ctx.fillStyle = color;
        wrapped(s, bx * s, by * s, br * s, (cx, cy) => {
          ctx.beginPath();
          ctx.ellipse(cx, cy, br * s, br * s * 0.7, bx * 3, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      break;
    }

    case 'emblem': {
      const cx = s * 0.5;
      const cy = s * 0.5;
      ctx.fillStyle = palette.secondary;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.12);
      ctx.lineTo(cx + s * 0.09, cy);
      ctx.lineTo(cx, cy + s * 0.12);
      ctx.lineTo(cx - s * 0.09, cy);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'handpainted': {
      ctx.globalAlpha = 0.05;
      for (let i = 0; i < 22; i++) {
        const x = hash01(i, 9, 13) * s;
        const y = hash01(i, 10, 13) * s;
        const r = s * (0.06 + hash01(i, 11, 13) * 0.06);
        ctx.fillStyle = i % 2 === 0 ? palette.light : palette.deep;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.7, hash01(i, 12, 13) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'herringbone': {
      const column = s / 8;
      const run = column * 0.9;
      ctx.strokeStyle = palette.secondary;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = column * 0.36;
      for (let x = 0; x < s; x += column) {
        const down = Math.round(x / column) % 2 === 0;
        for (let y = -run; y < s + run; y += run * 2) {
          ctx.beginPath();
          ctx.moveTo(x, down ? y : y + run);
          ctx.lineTo(x + column, down ? y + run : y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = palette.light;
      ctx.lineWidth = px(1.2);
      for (let x = 0; x < s; x += column) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s);
        ctx.stroke();
      }
      break;
    }

    case 'houndstooth': {
      const unit = s / 4;
      ctx.fillStyle = palette.secondary;
      ctx.globalAlpha = 0.95;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const x = col * unit;
          const y = row * unit;
          const flipped = (row + col) % 2 === 1;
          ctx.beginPath();
          if (!flipped) {
            ctx.moveTo(x, y);
            ctx.lineTo(x + unit, y);
            ctx.lineTo(x + unit, y + unit * 0.55);
            ctx.lineTo(x + unit * 0.55, y + unit * 0.55);
            ctx.lineTo(x + unit * 0.55, y + unit);
            ctx.lineTo(x, y + unit);
          } else {
            ctx.moveTo(x + unit, y);
            ctx.lineTo(x + unit, y + unit);
            ctx.lineTo(x, y + unit);
            ctx.lineTo(x, y + unit * 0.45);
            ctx.lineTo(x + unit * 0.45, y + unit * 0.45);
            ctx.lineTo(x + unit * 0.45, y);
          }
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = palette.accent;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          if ((row + col) % 2 !== 0) continue;
          ctx.fillRect(col * unit + unit * 0.62, row * unit + unit * 0.12, unit * 0.16, unit * 0.16);
        }
      }
      break;
    }

    case 'chevron': {
      const band = s / 10;
      ctx.lineWidth = band * 0.52;
      ctx.lineJoin = 'miter';
      for (let row = -1; row < 11; row++) {
        ctx.strokeStyle = row % 2 === 0 ? palette.secondary : palette.accent;
        ctx.globalAlpha = row % 2 === 0 ? 0.75 : 0.6;
        ctx.beginPath();
        const y = row * band;
        const steps = 6;
        for (let i = 0; i <= steps; i++) {
          const x = (i / steps) * s;
          const dy = (i % 2 === 0 ? 0 : band * 0.55);
          if (i === 0) ctx.moveTo(x, y + dy);
          else ctx.lineTo(x, y + dy);
        }
        ctx.stroke();
      }
      break;
    }

    case 'argyle': {
      const step = s / 6;
      ctx.strokeStyle = palette.secondary;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = px(2);
      for (let i = -s; i < s * 2; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, s);
        ctx.lineTo(i + s, 0);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = palette.accent;
      for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 6; col++) {
          if ((row + col) % 2 !== 0) continue;
          const cx = (col + 0.5) * step;
          const cy = (row + 0.5) * step;
          ctx.beginPath();
          ctx.moveTo(cx, cy - step * 0.42);
          ctx.lineTo(cx + step * 0.42, cy);
          ctx.lineTo(cx, cy + step * 0.42);
          ctx.lineTo(cx - step * 0.42, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }

    case 'floral': {
      const step = s / 3;
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const cx = (col + 0.5) * step + (row % 2) * step * 0.5;
          const cy = (row + 0.5) * step;
          const petal = step * 0.15;
          ctx.fillStyle = palette.secondary;
          ctx.globalAlpha = 0.85;
          for (let p = 0; p < 5; p++) {
            const angle = (p / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(
              cx + Math.cos(angle) * petal * 0.9,
              cy + Math.sin(angle) * petal * 0.9,
              petal,
              petal * 0.55,
              angle,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
          ctx.fillStyle = palette.accent;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.arc(cx, cy, petal * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'stars': {
      const step = s / 4;
      ctx.fillStyle = palette.secondary;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const cx = (col + 0.5) * step + (row % 2) * step * 0.5;
          const cy = (row + 0.5) * step;
          const outer = step * 0.22;
          const inner = outer * 0.45;
          ctx.globalAlpha = 0.72 + hash01(row, col, 23) * 0.25;
          ctx.beginPath();
          for (let p = 0; p < 10; p++) {
            const r = p % 2 === 0 ? outer : inner;
            const angle = -Math.PI / 2 + (p * Math.PI) / 5;
            const x = cx + Math.cos(angle) * r;
            const y = cy + Math.sin(angle) * r;
            if (p === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }

    case 'marble': {
      ctx.fillStyle = palette.light;
      ctx.globalAlpha = 0.18;
      ctx.fillRect(0, 0, s, s);
      for (let vein = 0; vein < 6; vein++) {
        ctx.globalAlpha = 0.22 + hash01(vein, 1, 31) * 0.18;
        ctx.strokeStyle = vein % 2 === 0 ? palette.deep : palette.secondary;
        ctx.lineWidth = px(1.4 + hash01(vein, 2, 31) * 2.2);
        ctx.beginPath();
        const baseY = hash01(vein, 3, 31) * s;
        for (let x = 0; x <= s; x += s / 16) {
          const y = baseY + Math.sin((x / s) * Math.PI * 2 + vein) * s * 0.08;
          const wrappedY = ((y % s) + s) % s;
          if (x === 0) ctx.moveTo(x, wrappedY);
          else ctx.lineTo(x, wrappedY);
        }
        ctx.stroke();
      }
      break;
    }

    case 'tie_dye': {
      const centers = [
        [0.3, 0.32],
        [0.72, 0.62],
        [0.5, 0.95],
      ];
      ctx.globalAlpha = 0.11;
      for (let c = 0; c < centers.length; c++) {
        const [cx, cy] = centers[c];
        for (let r = s * 0.06; r < s * 0.72; r += s * 0.035) {
          ctx.strokeStyle = (Math.round(r / (s * 0.035)) + c) % 2 === 0 ? palette.secondary : palette.accent;
          ctx.lineWidth = s * 0.03;
          ctx.beginPath();
          ctx.arc(cx * s, cy * s, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      break;
    }

    case 'circuit': {
      const step = s / 8;
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = px(1.6);
      for (let i = 0; i < 14; i++) {
        const x = Math.round(hash01(i, 4, 41) * 8) * step;
        const y = Math.round(hash01(i, 5, 41) * 8) * step;
        const horizontalFirst = i % 2 === 0;
        const length = step * (1 + Math.round(hash01(i, 6, 41) * 2));
        ctx.beginPath();
        ctx.moveTo(x, y);
        if (horizontalFirst) {
          ctx.lineTo(x + length, y);
          ctx.lineTo(x + length, y + step);
        } else {
          ctx.lineTo(x, y + length);
          ctx.lineTo(x - step, y + length);
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, px(2.6), 0, Math.PI * 2);
        ctx.fillStyle = palette.light;
        ctx.fill();
      }
      break;
    }

    case 'terrazzo': {
      const chips = 34;
      for (let i = 0; i < chips; i++) {
        const x = hash01(i, 7, 51) * s;
        const y = hash01(i, 8, 51) * s;
        const r = s * (0.018 + hash01(i, 9, 51) * 0.035);
        const color = i % 3 === 0 ? palette.secondary : i % 3 === 1 ? palette.accent : palette.light;
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.55 + hash01(i, 10, 51) * 0.35;
        wrapped(s, x, y, r * 1.6, (cx, cy) => {
          const sides = 5 + Math.floor(hash01(i, 11, 51) * 3);
          ctx.beginPath();
          for (let p = 0; p < sides; p++) {
            const angle = (p / sides) * Math.PI * 2 + hash01(i, 12, 51) * Math.PI;
            const radius = r * (0.7 + hash01(i + p, 13, 51) * 0.6);
            const px2 = cx + Math.cos(angle) * radius;
            const py2 = cy + Math.sin(angle) * radius * 0.78;
            if (p === 0) ctx.moveTo(px2, py2);
            else ctx.lineTo(px2, py2);
          }
          ctx.closePath();
          ctx.fill();
        });
      }
      break;
    }

    default:
      break;
  }

  ctx.restore();
}

/** Draws a shape at x/y and at the wrapped copies so the tile is seamless. */
function wrapped(
  s: number,
  x: number,
  y: number,
  radius: number,
  draw: (cx: number, cy: number) => void
): void {
  const offsets = [0];
  if (x - radius < 0) offsets.push(s);
  if (x + radius > s) offsets.push(-s);
  const yOffsets = [0];
  if (y - radius < 0) yOffsets.push(s);
  if (y + radius > s) yOffsets.push(-s);
  for (const dx of offsets) for (const dy of yOffsets) draw(x + dx, y + dy);
}

let grainCanvas: HTMLCanvasElement | null = null;

function getGrainTile(): HTMLCanvasElement | null {
  if (grainCanvas) return grainCanvas;
  if (typeof document === 'undefined') return null;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (let i = 0; i < 900; i++) {
    const x = hash01(i, 1, 61) * size;
    const y = hash01(i, 2, 61) * size;
    const light = hash01(i, 3, 61) > 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.42)';
    ctx.fillRect(x, y, 1, 1);
  }
  grainCanvas = canvas;
  return canvas;
}

function paintGrain(ctx: CanvasRenderingContext2D, s: number): void {
  const tile = getGrainTile();
  if (!tile) return;
  const fill = ctx.createPattern(tile, 'repeat');
  if (!fill) return;
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, s, s);
  ctx.restore();
}

function paintSeams(
  ctx: CanvasRenderingContext2D,
  s: number,
  pattern: FabricPatternId,
  palette: Palette
): void {
  ctx.save();
  ctx.strokeStyle = pattern === 'denim' ? '#D6A45B' : palette.deep;
  ctx.globalAlpha = pattern === 'denim' ? 0.34 : 0.22;
  ctx.lineWidth = Math.max(1, s / 220);
  ctx.setLineDash([Math.max(2, s / 42), Math.max(2, s / 42)]);
  ctx.beginPath();
  ctx.moveTo(s * 0.015, s * 0.12);
  ctx.lineTo(s * 0.015, s * 0.92);
  ctx.moveTo(s * 0.5, s * 0.12);
  ctx.lineTo(s * 0.5, s * 0.92);
  ctx.stroke();

  // Hem topstitch: a second row following the garment hem (v ≈ 0).
  ctx.globalAlpha = pattern === 'denim' ? 0.3 : 0.18;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.965);
  ctx.lineTo(s, s * 0.965);
  ctx.moveTo(0, s * 0.945);
  ctx.lineTo(s, s * 0.945);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function paintVoxelBevel(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 0, s, Math.max(2, s / 16));
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, s - Math.max(2, s / 16), s, Math.max(2, s / 16));
  ctx.restore();
}
