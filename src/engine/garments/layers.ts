import * as THREE from 'three';
import { CharacterConfig, TopStyleId } from '../../types/character';
import { BodyMetrics } from '../anatomy/bodyMetrics';
import { createTorsoRadialProfile } from './bodyFit';
import { resolveTopSilhouette } from './fitting';

/**
 * Monotonic clothing layer stack.
 *
 * Every garment is projected to `body + layer offset` with at least 8–12 mm
 * separation between consecutive layers so skin never bleeds through cloth
 * and overlapping garments (inner shirt, trousers, outerwear, belts, straps)
 * never interpenetrate across any body fat, musculature, age, or height setting.
 */
export const GARMENT_LAYER_OFFSETS = {
  /** Skin itself (reference surface). */
  skin: 0,
  /** Top tucked into the bottom: sits cleanly outside skin, inside the waistband. */
  topTucked: 0.010,
  /** Trousers, shorts, overalls: cleanly outside tucked top. */
  bottom: 0.019,
  /** Skirts and unified one-piece dresses. */
  skirt: 0.022,
  /** Unified one-piece dress bodice + skirt. */
  dress: 0.022,
  /** Untucked top hanging over the bottom waistband. */
  top: 0.030,
  /** Jacket / coat / vest / armor sitting outside the inner shirt & bottom. */
  outerwear: 0.042,
} as const;

const OUTERWEAR_STYLES: ReadonlySet<TopStyleId> = new Set([
  'jacket',
  'coat',
  'vest',
  'armor_chest',
]);

const ONE_PIECE_TOP_STYLES: ReadonlySet<TopStyleId> = new Set([
  'dress',
  'dress_long',
]);

export function isOuterwearTop(style: TopStyleId): boolean {
  return OUTERWEAR_STYLES.has(style);
}

export function isOnePieceTop(style: TopStyleId): boolean {
  return ONE_PIECE_TOP_STYLES.has(style);
}

export function isOnePieceOverall(config: CharacterConfig): boolean {
  return config.top.style === 'overall_top';
}

/**
 * True whenever the active outfit is a unified one-piece dress (either via the
 * dedicated `dress`/`dress_long` top styles or legacy `bottom.style === 'dress_skirt'`).
 */
export function isOnePieceDress(config: CharacterConfig): boolean {
  if (isOnePieceOverall(config)) return false;
  return (
    ONE_PIECE_TOP_STYLES.has(config.top.style) ||
    config.bottom.style === 'dress_skirt'
  );
}

/**
 * True whenever the active outfit is a unified full-body one-piece garment
 * (dress or overalls) built completely inside `top.ts` so `bottom.ts` skips
 * emitting a duplicate colliding lower garment.
 */
export function isOnePieceOutfit(config: CharacterConfig): boolean {
  return isOnePieceDress(config) || isOnePieceOverall(config);
}

/** Layer offset used when fitting the top shell and sleeves. */
export function resolveTopLayerOffset(config: CharacterConfig): number {
  if (isOnePieceDress(config)) return GARMENT_LAYER_OFFSETS.dress;
  if (isOnePieceOverall(config)) return GARMENT_LAYER_OFFSETS.bottom;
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

/**
 * Returns the outermost active garment clearance over the torso at the waist/chest,
 * used by belts, scarves, ties, backpacks, and crossbody satchels so accessories
 * sit cleanly above EVERY active clothing layer without clipping.
 */
export function resolveOutermostTorsoLayerOffset(
  config: CharacterConfig,
  region: 'waist' | 'chest' = 'waist'
): number {
  if (config.rig.showBaseMesh) return 0.004;
  const fitExtra = config.top.fit * 0.020;
  if (isOnePieceDress(config)) return GARMENT_LAYER_OFFSETS.dress + config.top.fit * 0.016;
  if (isOnePieceOverall(config)) return GARMENT_LAYER_OFFSETS.top + config.top.fit * 0.010;
  if (isOuterwearTop(config.top.style)) {
    const baseOuter = config.top.style === 'armor_chest' ? 0.036 : region === 'waist' ? 0.026 : 0.022;
    return Math.max(GARMENT_LAYER_OFFSETS.outerwear, baseOuter + fitExtra);
  }
  if (region === 'waist' && config.top.tucked) {
    return Math.max(resolveBottomLayerOffset(config), GARMENT_LAYER_OFFSETS.bottom) + 0.005;
  }
  const baseTop = config.top.style === 'hoodie' || config.top.style === 'sweater' ? 0.024 : 0.018;
  return Math.max(resolveTopLayerOffset(config), baseTop + fitExtra);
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
  const pad = 0.016 + config.bottom.volume * 0.018;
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
  if (config.top.tucked || isOnePieceOutfit(config)) return Number.POSITIVE_INFINITY;

  const body = resolveBodyRadiusRange(config, m, y);
  const silhouette = resolveTopSilhouette(config, m);
  const topLayer = resolveTopLayerOffset(config);
  const t = Math.min(1, Math.max(0, (y - m.hipY) / Math.max(1e-5, m.torsoHeight)));
  const hipRadius = m.hipW + silhouette.hip;
  const waistRadius = m.waistW + silhouette.waist;
  const chestRadius = m.chestW + silhouette.chest;
  const baseTopRadius =
    t < 0.45
      ? THREE.MathUtils.lerp(hipRadius, waistRadius, t / 0.45)
      : THREE.MathUtils.lerp(waistRadius, chestRadius, Math.min(1, (t - 0.45) / 0.28));

  const narrowestTop = Math.max(baseTopRadius, body.min + topLayer + 0.004);
  return Math.max(0, narrowestTop - 0.010);
}

/**
 * Maximum radius a tucked top shell may use at the waist so the waistband can
 * sit outside it. Outerwear & one-piece outfits are never tucked and return `Infinity`.
 */
export function resolveTopWaistLimit(config: CharacterConfig, m: BodyMetrics): number {
  if (!config.top.tucked || isOuterwearTop(config.top.style) || isOnePieceOutfit(config)) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.max(0, resolveBottomWaistRadius(config, m) - 0.009);
}
