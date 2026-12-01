import { MAX_DECAL_SOURCE_BYTES } from './catalog';

/**
 * Structural validation for decal data URLs, shared by the deserialization
 * boundary (core) and the image registry (engine). Keeping it in core avoids a
 * backwards dependency from core to engine.
 */
const DECAL_DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export const MAX_DECAL_DATA_URL_LENGTH =
  Math.ceil((MAX_DECAL_SOURCE_BYTES * 4) / 3) + 128;

export function isValidDecalSource(src: unknown): src is string {
  return (
    typeof src === 'string' &&
    src.length <= MAX_DECAL_DATA_URL_LENGTH &&
    DECAL_DATA_URL_PATTERN.test(src)
  );
}