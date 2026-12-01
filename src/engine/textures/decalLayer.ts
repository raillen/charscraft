import { FabricBlendMode, FabricDecal } from '../../types/character';
import { DecalImage, getDecalImage } from './decalAssets';

/**
 * Draws one decal layer over an already painted fabric canvas.
 *
 * The layer lives in UV space: `tileX`/`tileY` repeat the image like a print
 * grid, `offsetX`/`offsetY` slide the grid, and `scale`/`rotation`/`mirrorX`
 * transform each copy around its cell centre. Blend modes map to canvas
 * composite operations so a multiply logo can darken the weave while a screen
 * logo lights it.
 */
const BLEND_OPERATIONS: Record<FabricBlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  'soft-light': 'soft-light',
  add: 'lighter',
};

export function blendOperation(mode: FabricBlendMode): GlobalCompositeOperation {
  return BLEND_OPERATIONS[mode] ?? 'source-over';
}

/** FNV-1a, used to key texture caches without storing megabytes of data URL. */
export function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

const tintCache = new WeakMap<DecalImage, Map<string, HTMLCanvasElement>>();

function imageSize(image: DecalImage): { width: number; height: number } {
  if (image instanceof HTMLImageElement) {
    return { width: image.naturalWidth || image.width, height: image.naturalHeight || image.height };
  }
  return { width: image.width, height: image.height };
}

function tintedImage(image: DecalImage, tint: string): DecalImage {
  const { width, height } = imageSize(image);
  if (!width || !height) return image;
  let byTint = tintCache.get(image);
  if (!byTint) {
    byTint = new Map();
    tintCache.set(image, byTint);
  }
  const cached = byTint.get(tint);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return image;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, width, height);
  byTint.set(tint, canvas);
  return canvas;
}

/** Positions of every repeated copy, in canvas pixels. */
export function decalTileCenters(
  size: number,
  tileX: number,
  tileY: number,
  offsetX: number,
  offsetY: number
): Array<{ x: number; y: number; cellW: number; cellH: number }> {
  const tilesX = Math.max(1, Math.min(8, Math.round(Number.isFinite(tileX) ? tileX : 1)));
  const tilesY = Math.max(1, Math.min(8, Math.round(Number.isFinite(tileY) ? tileY : 1)));
  const cellW = size / tilesX;
  const cellH = size / tilesY;
  const centers: Array<{ x: number; y: number; cellW: number; cellH: number }> = [];
  for (let row = 0; row < tilesY; row++) {
    for (let col = 0; col < tilesX; col++) {
      centers.push({
        x: (col + 0.5) * cellW + offsetX * cellW,
        y: (row + 0.5) * cellH + offsetY * cellH,
        cellW,
        cellH,
      });
    }
  }
  return centers;
}

export function drawDecalLayer(
  ctx: CanvasRenderingContext2D,
  size: number,
  decal: FabricDecal
): boolean {
  if (!decal.enabled) return false;
  const image = getDecalImage(decal.src);
  if (!image) return false;
  const { width, height } = imageSize(image);
  if (!width || !height) return false;

  const source = decal.tint && decal.tint.toLowerCase() !== '#ffffff'
    ? tintedImage(image, decal.tint)
    : image;
  const centers = decalTileCenters(size, decal.tileX, decal.tileY, decal.offsetX, decal.offsetY);
  const opacity = Math.max(0, Math.min(1, Number.isFinite(decal.opacity) ? decal.opacity : 1));

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = blendOperation(decal.blend);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (const center of centers) {
    const scale = Number.isFinite(decal.scale) ? decal.scale : 1;
    const fit = Math.min(center.cellW / width, center.cellH / height) * Math.max(0.05, scale);
    const drawW = width * fit;
    const drawH = height * fit;
    ctx.save();
    ctx.translate(center.x, center.y);
    if (Number.isFinite(decal.rotation) && decal.rotation) {
      ctx.rotate((decal.rotation * Math.PI) / 180);
    }
    if (decal.mirrorX) ctx.scale(-1, 1);
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  ctx.restore();
  return true;
}

/** Short cache signature for a decal list (no data URLs). */
export function decalsSignature(decals: readonly FabricDecal[] | undefined): string {
  if (!decals || decals.length === 0) return 'none';
  return decals
    .map((decal) =>
      [
        hashString(decal.src),
        decal.enabled ? 1 : 0,
        decal.blend,
        decal.opacity.toFixed(3),
        decal.tileX,
        decal.tileY,
        decal.offsetX.toFixed(3),
        decal.offsetY.toFixed(3),
        decal.scale.toFixed(3),
        decal.rotation.toFixed(1),
        decal.tint,
        decal.mirrorX ? 1 : 0,
      ].join(':')
    )
    .join(',');
}