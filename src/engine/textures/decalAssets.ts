import { DECAL_MIME_TYPES, MAX_DECAL_EDGE_PX } from '../../core/catalog';
import { isValidDecalSource, MAX_DECAL_DATA_URL_LENGTH } from '../../core/decalValidation';
import { FabricDecal } from '../../types/character';

/**
 * Runtime registry for user decal images.
 *
 * The fabric texture is painted synchronously, so decal images must already be
 * decoded when the garment is built. Uploads are decoded before entering the
 * config; persisted configs are preloaded on start-up and the studio rebuilds
 * once the registry reports a new version.
 */
export type DecalImage = HTMLImageElement | HTMLCanvasElement;

const images = new Map<string, DecalImage>();
const pending = new Map<string, Promise<DecalImage | null>>();
const listeners = new Set<() => void>();
let version = 0;

export class DecalImportError extends Error {
  public constructor(
    public readonly code: 'format' | 'size' | 'decode' | 'quota',
    message: string
  ) {
    super(message);
    this.name = 'DecalImportError';
  }
}


export function getDecalImage(src: string): DecalImage | null {
  return images.get(src) ?? null;
}

export function isDecalReady(src: string): boolean {
  return images.has(src);
}

export function decalAssetsVersion(): number {
  return version;
}

export function subscribeDecalAssets(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(): void {
  version++;
  for (const listener of [...listeners]) listener();
}

function canDecodeImages(): boolean {
  return typeof Image !== 'undefined' && typeof document !== 'undefined';
}

/** Loads one decal source, reusing an in-flight request. */
export function preloadDecalSource(src: string): Promise<DecalImage | null> {
  if (images.has(src)) return Promise.resolve(images.get(src) ?? null);
  if (!isValidDecalSource(src)) return Promise.resolve(null);
  const inFlight = pending.get(src);
  if (inFlight) return inFlight;

  if (!canDecodeImages()) return Promise.resolve(null);

  const request = new Promise<DecalImage | null>((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      images.set(src, image);
      pending.delete(src);
      notify();
      resolve(image);
    };
    image.onerror = () => {
      pending.delete(src);
      resolve(null);
    };
    image.src = src;
  });
  pending.set(src, request);
  return request;
}

/** Loads every decal used by the character; resolves when all settle. */
export async function preloadGarmentDecals(decals: readonly FabricDecal[]): Promise<void> {
  const sources = new Set<string>();
  for (const decal of decals) {
    if (decal.enabled && isValidDecalSource(decal.src)) sources.add(decal.src);
  }
  await Promise.all([...sources].map((src) => preloadDecalSource(src)));
}

async function decodeFile(file: File): Promise<HTMLImageElement> {
  if (!(DECAL_MIME_TYPES as readonly string[]).includes(file.type)) {
    throw new DecalImportError('format', 'Formato inválido. Use PNG, JPEG ou WebP.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new DecalImportError('decode', 'Não foi possível ler a imagem.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encodeImage(canvas: HTMLCanvasElement, quality: number): string {
  return canvas.toDataURL('image/webp', quality);
}

/**
 * Validates, downscales and re-encodes an uploaded image so it can live inside
 * the character config (and localStorage) without blowing the quota.
 */
export async function fileToDecalSource(
  file: File
): Promise<{ src: string; name: string; width: number; height: number }> {
  if (file.size > 12_000_000) {
    throw new DecalImportError('size', 'Imagem muito grande (máximo 12 MB).');
  }
  const image = await decodeFile(file);
  const longest = Math.max(image.naturalWidth, image.naturalHeight);
  if (longest === 0) throw new DecalImportError('decode', 'Imagem sem dimensões válidas.');

  const baseScale = Math.min(1, MAX_DECAL_EDGE_PX / longest);
  let scale = baseScale;
  for (let attempt = 0; attempt < 6; attempt++) {
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new DecalImportError('decode', 'Canvas indisponível neste navegador.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, width, height);

    for (const quality of [0.92, 0.8, 0.66, 0.5]) {
      const src = encodeImage(canvas, quality);
      if (src.length <= MAX_DECAL_DATA_URL_LENGTH && isValidDecalSource(src)) {
        // Decode the final compressed image now so the very next build already
        // has it; otherwise the first render would silently skip the decal.
        await preloadDecalSource(src);
        return { src, name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), width, height };
      }
    }
    scale *= 0.72;
  }

  throw new DecalImportError(
    'size',
    'A imagem continua pesada depois de reduzida. Use um arquivo menor.'
  );
}

/** Test hook: forget every decoded image. */
export function clearDecalAssets(): void {
  images.clear();
  pending.clear();
  notify();
}