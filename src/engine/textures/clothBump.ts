import { FabricPatternId } from '../../types/character';
import { getOrCreateTexture } from './textureCache';
import * as THREE from 'three';

/**
 * Smooth, non-grid procedural grayscale micro-bump map for cloth weave, knit
 * and leather.
 *
 * The bump is tiled with the same repeat count as the colour pattern so the
 * surface detail never drifts away from the printed motif. Organic dabs are
 * used instead of a regular grid, which used to create square checkerboard
 * artefacts when the map was magnified.
 */
export function createClothBumpTexture(
  pattern: FabricPatternId,
  patternScale = 1
): THREE.Texture {
  const tiles = Math.max(1, Math.min(4, Math.round(patternScale)));

  return getOrCreateTexture(`bump:v3:${pattern}:${tiles}`, 256, 'linear', false, (ctx, s) => {
    const tileSize = s / tiles;
    const paint = (target: CanvasRenderingContext2D, size: number): void => {
      target.fillStyle = '#808080';
      target.fillRect(0, 0, size, size);
      paintDetail(target, size, pattern);
    };

    for (let row = 0; row < tiles; row++) {
      for (let col = 0; col < tiles; col++) {
        ctx.save();
        ctx.translate(col * tileSize, row * tileSize);
        ctx.scale(tileSize / s, tileSize / s);
        paint(ctx, s);
        ctx.restore();
      }
    }
  });
}

function paintDetail(ctx: CanvasRenderingContext2D, s: number, pattern: FabricPatternId): void {
  if (pattern === 'knit') {
    const step = 12;
    ctx.strokeStyle = '#8A8A8A';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + step * 0.22, y + step * 0.25);
        ctx.lineTo(x + step * 0.5, y + step * 0.75);
        ctx.lineTo(x + step * 0.78, y + step * 0.25);
        ctx.stroke();
      }
    }
    return;
  }

  if (pattern === 'denim' || pattern === 'herringbone' || pattern === 'pinstripe') {
    ctx.strokeStyle = '#868686';
    ctx.lineWidth = 1.5;
    for (let i = -s; i < s * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + s * 0.5, s);
      ctx.stroke();
    }
    return;
  }

  if (pattern === 'leather' || pattern === 'marble') {
    for (let i = 0; i < 48; i++) {
      const x = ((i * 53 + 17) % 97) * 0.01 * s;
      const y = ((i * 41 + 29) % 97) * 0.01 * s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(136,136,136,0.35)' : 'rgba(120,120,120,0.35)';
      ctx.beginPath();
      ctx.ellipse(x, y, s * 0.05, s * 0.035, (i * 0.7) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // Soft irregular cotton weave: short dashes at two angles, never a closed grid.
  for (let i = 0; i < 90; i++) {
    const x = ((i * 61 + 13) % 96) * 0.01 * s;
    const y = ((i * 37 + 23) % 96) * 0.01 * s;
    const horizontal = i % 2 === 0;
    ctx.strokeStyle = horizontal ? 'rgba(143,143,143,0.30)' : 'rgba(116,116,116,0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (horizontal ? s * 0.035 : s * 0.006), y + (horizontal ? s * 0.006 : s * 0.035));
    ctx.stroke();
  }
}