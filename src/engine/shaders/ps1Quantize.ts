/**
 * Exact Sony PlayStation 1 GPU 4x4 ordered dithering matrix (nocash PSX-SPX spec).
 * Values are signed 8-bit offsets in [-4, +3] applied before 5-bit RGB555 quantization.
 */
export const PS1_DITHER_MATRIX_4X4: readonly (readonly number[])[] = [
  [-4, 0, -3, 1],
  [2, -2, 3, -1],
  [-3, 1, -4, 0],
  [3, -1, 2, -2],
];

/**
 * Quantizes an 8-bit sRGB channel [0, 255] to authentic PS1 5-bit RGB555 precision
 * using the nocash PSX-SPX 4x4 dither offset at pixel (x, y).
 */
export function quantizeChannelRgb555(value8: number, x: number, y: number): number {
  const row = PS1_DITHER_MATRIX_4X4[((y % 4) + 4) % 4];
  const offset = row[((x % 4) + 4) % 4];
  const dithered = Math.max(0, Math.min(255, Math.round(value8) + offset));
  const q5 = Math.floor(dithered / 8); // 0..31
  return Math.round((q5 / 31) * 255);
}
