import * as THREE from 'three';
import { CharacterConfig, TopStyleId } from '../../types/character';
import { BodyMetrics } from '../anatomy/bodyMetrics';
import { createTorsoRadialProfile } from './bodyFit';
import { resolveTopSilhouette } from './fitting';

/**
 * Clothing layer stack.
 *
 * Every garment is projected to `body + layer offset`, so two garments can only
 * share a surface when they share an offset. The offsets below guarantee at
 * least 6 mm between the skin, the bottom, the top and outerwear, which is what
 * removes the waistband/shirt z-fighting and the skin bleeding through cloth.
 */
export const GARMENT_LAYER_OFFSETS = {
  /** Skin itself (reference surface). */
  skin: 0,
  /** Trousers, shorts, overalls. */
  bottom: 0.01,
  /** Top tucked into the bottom: bottom garment wins at the waist. */
  topTucked: 0.004,
  /** Top hanging over the bottom: top garment wins at the waist. */
  top: 0.02,
  /** Skirts and dresses. */
  skirt: 0.012,
  /** Jacket / coat / vest sitting above the shirt. */
  outerwear: 0.026,
} as const;

const OUTERWEAR_STYLES: ReadonlySet<TopStyleId> = new Set(['jacket', 'coat', 'vest']);

export function isOuterwearTop(style: TopStyleId): boolean {
  return OUTERWEAR_STYLES.has(style);
}

/** Layer offset used when fitting the top shell and sleeves. */
export function resolveTopLayerOffset(config: CharacterConfig): number {
  if (isOuterwearTop(config.top.style)) return GARMENT_LAYER_OFFSETS.outerwear;
  return config.top.tucked
    ? GARMENT_LAYER_OFFSETS.topTucked
    : GARMENT_LAYER_OFFSETS.top;
}

/** Layer offset used when fitting the bottom garment. */
export function resolveBottomLayerOffset(config: CharacterConfig): number {
  const style = config.bottom.style;
  if (style === 'skirt_short' || style === 'skirt_long' || style === 'dress_skirt') {
    return GARMENT_LAYER_OFFSETS.skirt;
  }
  return GARMENT_LAYER_OFFSETS.bottom;
}

/** Body radii around a horizontal ring, sampled from the real torso. */
export function resolveBodyRadiusRange(
  config: CharacterConfig,
  m: BodyMetrics,
  y: number
): { min: number; max: number } {
  const profile = createTorsoRadialProfile(config, m);
  let minRadius = Number.POSITIVE_INFINITY;
  let maxRadius = 0;
  for (let i = 0; i < 16; i++) {
    const theta = -Math.PI + (i / 16) * Math.PI * 2;
    const radius = profile.radiusAt(y, theta);
    minRadius = Math.min(minRadius, radius);
    maxRadius = Math.max(maxRadius, radius);
  }
  return { min: Number.isFinite(minRadius) ? minRadius : maxRadius, max: maxRadius };
}

/** Base radius of the bottom waistband, before fitting. */
export function resolveBottomWaistRadius(config: CharacterConfig, m: BodyMetrics): number {
  const pad = 0.016 + config.bottom.volume * 0.02;
  return (m.hipW + pad * 0.55) * 1.005;
}

/**
 * Maximum radius the bottom garment may use at `y` without poking through an
 * untucked top. A hanging shirt hides the waistband; a tucked shirt instead
 * gets an inset (see {@link resolveTopWaistLimit}) and the waistband stays on
 * the outside.
 */
export function resolveWaistbandLimit(
  config: CharacterConfig,
  m: BodyMetrics,
  y: number
): number {
  if (config.top.tucked) return Number.POSITIVE_INFINITY;

  const body = resolveBodyRadiusRange(config, m, y);
  const silhouette = resolveTopSilhouette(config, m);
  const topLayer = resolveTopLayerOffset(config);
  // Follow the top shell's own hip→waist→chest profile: the skirt waist sits
  // higher than the trouser waistband and is narrower than the hips.
  const t = Math.min(1, Math.max(0, (y - m.hipY) / Math.max(1e-5, m.torsoHeight)));
  const hipRadius = m.hipW + silhouette.hip;
  const waistRadius = m.waistW + silhouette.waist;
  const chestRadius = m.chestW + silhouette.chest;
  const baseTopRadius =
    t < 0.45
      ? THREE.MathUtils.lerp(hipRadius, waistRadius, t / 0.45)
      : THREE.MathUtils.lerp(waistRadius, chestRadius, Math.min(1, (t - 0.45) / 0.28));

  // The top's fitted radius varies by angle; use the narrowest ring so the
  // waistband is inside the shirt all the way around, not just at the belly.
  const narrowestTop = Math.max(baseTopRadius, body.min + topLayer + 0.006);
  return Math.max(0, narrowestTop - 0.012);
}

/**
 * Maximum radius a tucked top shell may use at the waist so the waistband can
 * sit outside it. Jackets/coats are never tucked and return `Infinity`.
 */
export function resolveTopWaistLimit(config: CharacterConfig, m: BodyMetrics): number {
  if (!config.top.tucked) return Number.POSITIVE_INFINITY;
  return Math.max(0, resolveBottomWaistRadius(config, m) - 0.008);
}
