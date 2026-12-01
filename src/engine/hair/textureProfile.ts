import { HairParams, HairTextureType } from '../../types/character';
import { HAIR_TEXTURE_CONTROLS } from '../../core/catalog';

/**
 * Single source of truth for how each hair texture behaves.
 *
 * The hairstyle defines the silhouette; the texture defines the FIBER behavior
 * (wave, coil, crimp, frizz, shrinkage, volume, cross-section, material) and the
 * CARD PAINT recipe (strand layers, density, clumping, highlights). Every builder
 * and texture painter consumes this profile so the four textures read clearly
 * distinct AND refined in every style.
 *
 * `wave`/`curl` carry the user's slider override (already derived from the
 * texture by schema.ts); the remaining fields come from the texture base table.
 */
export type HairSectionProfile = 'flat' | 'arched' | 'tube' | 'crimped';

export interface HairTextureProfile {
  /** Effective wave amplitude (user override of the texture base). */
  wave: number;
  /** Effective curl amplitude (user override of the texture base). */
  curl: number;
  /** Nominal texture wave, derived from catalog HAIR_TEXTURE_CONTROLS (SSOT). */
  baseWave: number;
  /** Nominal texture curl, derived from catalog HAIR_TEXTURE_CONTROLS (SSOT). */
  baseCurl: number;
  /** Helix turns along a lock. */
  coilTurns: number;
  /** Coil radius as a fraction of lock base width. */
  coilRadiusMul: number;
  /** Tight zig-zag crimp (0 straight .. 1 coily). */
  crimp: number;
  /** Multi-frequency micro irregularity / frizz amplitude (0 sleek .. 1 coily). */
  frizz: number;
  /** Length shrinkage (coily real hair shrinks ~25-35%). */
  lengthMul: number;
  /** Lateral flare / openness. */
  flareMul: number;
  /** Crown volume response. */
  volumeMul: number;
  /** Crown lift response. */
  liftMul: number;
  /** Minimum length segments so curl reads on short cards. */
  cardMinSegs: number;
  /** Material roughness (coily matte, straight sleek). */
  roughness: number;
  /** Anisotropic sheen strength (straight glossy, coily dull). */
  sheen: number;
  /** Cross-section thickness multiplier (T8/B1: flat ribbon vs round tube). */
  sectionThicknessMul: number;
  /** Cross-section width multiplier (B1: crimped coily ribbon wider/flatter). */
  sectionWidthMul: number;
  /** Cross-section shape family (B1). */
  sectionProfile: HairSectionProfile;
  /** Mid-lock width control for the Hermite taper (T2). */
  midWidthMul: number;
  /** Grain / lock clumping strength (T3: curly/coily clump, straight parallel). */
  clump: number;
  /** Number of clump centers across a card (T3). */
  clumpCount: number;
  /** Axial twist layer (T9/B2). */
  twist: number;
  /** Per-lock width scale to thin curly/coily fibers (refinement). */
  lockWidthMul: number;
  /** Per-layer lock count scale (more, thinner locks instead of few sausages). */
  lockCountMul: number;

  // --- Card paint recipe (A) ---
  /** Primary strand layer opacity (0..255). */
  primaryOpacity: number;
  /** Secondary strand layer opacity (0..255). */
  secondaryOpacity: number;
  /** Flyaway strand layer opacity (0..255). */
  flyawayOpacity: number;
  /** Root strand width fraction (A4). */
  rootWidthPct: number;
  /** Mid strand width fraction (A4/Hermite). */
  middleWidthPct: number;
  /** Tip strand width fraction (A4/Hermite). */
  tipWidthPct: number;
  /** Per-strand width variation (A4). */
  widthVariation: number;
  /** Tip fan openness (A5). */
  tipSpread: number;
  /** Tip breakup into prongs (A5). */
  tipBreakup: number;
  /** Probability a strand gets a highlight (A4). */
  highlightProbability: number;
  /** Per-strand color shift (A4). */
  colorVariation: number;
  /** Per-strand length variation (A4). */
  lengthVariation: number;
}

/** Intrinsic fiber/paint character; nominal wave/curl come from the catalog (SSOT). */
type FiberBase = Omit<HairTextureProfile, 'wave' | 'curl' | 'baseWave' | 'baseCurl'>;
type TextureBase = Omit<HairTextureProfile, 'wave' | 'curl'>;

const FIBER_BASE: Record<HairTextureType, FiberBase> = {
  straight: {
    coilTurns: 0, coilRadiusMul: 0, crimp: 0, frizz: 0.015,
    lengthMul: 1.0, flareMul: 1.0, volumeMul: 1.0, liftMul: 1.0,
    cardMinSegs: 5, roughness: 0.44, sheen: 0.62,
    sectionThicknessMul: 0.78, sectionWidthMul: 1.0, sectionProfile: 'flat', midWidthMul: 1.02,
    clump: 0.1, clumpCount: 3, twist: 0, lockWidthMul: 1.0, lockCountMul: 1.0,
    primaryOpacity: 240, secondaryOpacity: 115, flyawayOpacity: 85,
    rootWidthPct: 1.0, middleWidthPct: 1.0, tipWidthPct: 0.36, widthVariation: 0.1,
    tipSpread: 0.05, tipBreakup: 0.1, highlightProbability: 0.2, colorVariation: 0.05, lengthVariation: 0.06,
  },
  wavy: {
    coilTurns: 1.15, coilRadiusMul: 0.24, crimp: 0, frizz: 0.04,
    lengthMul: 0.96, flareMul: 1.06, volumeMul: 1.05, liftMul: 1.03,
    cardMinSegs: 7, roughness: 0.54, sheen: 0.44,
    sectionThicknessMul: 0.88, sectionWidthMul: 1.0, sectionProfile: 'arched', midWidthMul: 1.06,
    clump: 0.2, clumpCount: 4, twist: 0.14, lockWidthMul: 0.96, lockCountMul: 1.0,
    primaryOpacity: 240, secondaryOpacity: 115, flyawayOpacity: 110,
    rootWidthPct: 1.0, middleWidthPct: 1.05, tipWidthPct: 0.38, widthVariation: 0.14,
    tipSpread: 0.16, tipBreakup: 0.18, highlightProbability: 0.15, colorVariation: 0.06, lengthVariation: 0.08,
  },
  curly: {
    coilTurns: 3.1, coilRadiusMul: 0.52, crimp: 0.08, frizz: 0.1,
    lengthMul: 0.86, flareMul: 1.18, volumeMul: 1.12, liftMul: 1.08,
    cardMinSegs: 11, roughness: 0.64, sheen: 0.28,
    sectionThicknessMul: 1.15, sectionWidthMul: 0.86, sectionProfile: 'tube', midWidthMul: 1.06,
    clump: 0.5, clumpCount: 5, twist: 0.32, lockWidthMul: 0.72, lockCountMul: 1.08,
    primaryOpacity: 240, secondaryOpacity: 120, flyawayOpacity: 135,
    rootWidthPct: 1.0, middleWidthPct: 1.08, tipWidthPct: 0.32, widthVariation: 0.18,
    tipSpread: 0.26, tipBreakup: 0.4, highlightProbability: 0.12, colorVariation: 0.08, lengthVariation: 0.12,
  },
  coily: {
    coilTurns: 4.2, coilRadiusMul: 0.44, crimp: 0.48, frizz: 0.22,
    lengthMul: 0.72, flareMul: 1.32, volumeMul: 1.2, liftMul: 1.14,
    cardMinSegs: 14, roughness: 0.8, sheen: 0.14,
    sectionThicknessMul: 0.92, sectionWidthMul: 0.98, sectionProfile: 'crimped', midWidthMul: 1.08,
    clump: 0.68, clumpCount: 6, twist: 0.45, lockWidthMul: 0.76, lockCountMul: 1.12,
    primaryOpacity: 240, secondaryOpacity: 125, flyawayOpacity: 150,
    rootWidthPct: 1.0, middleWidthPct: 1.1, tipWidthPct: 0.35, widthVariation: 0.22,
    tipSpread: 0.32, tipBreakup: 0.42, highlightProbability: 0.08, colorVariation: 0.09, lengthVariation: 0.14,
  },
};

// SSOT: nominal wave/curl are DERIVED from the catalog controls, never duplicated.
const TEXTURE_BASE: Record<HairTextureType, TextureBase> = Object.fromEntries(
  (Object.keys(FIBER_BASE) as HairTextureType[]).map((texture) => [
    texture,
    {
      ...FIBER_BASE[texture],
      baseWave: HAIR_TEXTURE_CONTROLS[texture].waveAmount,
      baseCurl: HAIR_TEXTURE_CONTROLS[texture].curlAmount,
    },
  ])
) as Record<HairTextureType, TextureBase>;

/**
 * Resolve the profile for a texture. `hair` supplies the user's wave/curl
 * override; everything else is the texture's intrinsic fiber/paint character.
 */
export function getHairTextureProfile(
  texture: HairTextureType,
  hair: Pick<HairParams, 'waveAmount' | 'curlAmount'>
): HairTextureProfile {
  const base = TEXTURE_BASE[texture];
  return {
    ...base,
    wave: clamp01(hair.waveAmount),
    curl: clamp01(hair.curlAmount),
  };
}

/** Texture-only base (ignores sliders) — used where fiber character must hold. */
export function getHairTextureBase(texture: HairTextureType): TextureBase {
  return TEXTURE_BASE[texture];
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

// --- T1: deterministic multi-frequency frizz noise -------------------------
// Generic multi-octave sine sum (technique, not copied code). Phase/offset are
// derived per-lock/per-strand from the seeded PRNG so the result is deterministic.
const FRIZZ_FREQ = [1.0, 2.17, 4.43, 8.61, 15.7];
const FRIZZ_WEIGHT = [1.0, 0.55, 0.28, 0.13, 0.06];
const FRIZZ_WEIGHT_SUM = FRIZZ_WEIGHT.reduce((a, b) => a + b, 0);

/** Signed organic noise in ~[-1, 1] for centerline / strand micro-irregularity. */
export function frizzNoise(t: number, phase: number, offset: number): number {
  let n = 0;
  for (let k = 0; k < FRIZZ_FREQ.length; k++) {
    n += FRIZZ_WEIGHT[k] *
      Math.sin(Math.PI * 2 * (t * FRIZZ_FREQ[k] + offset * (k + 1)) + phase * (k + 1));
  }
  return n / FRIZZ_WEIGHT_SUM;
}

/**
 * Softened zig-zag in [-1, 1] for the coily crimp. A power-shaped sine rounds the
 * corners of a pure triangle wave so tight crimp reads organic, not angular confetti.
 */
export function crimpWave(t: number, turns: number, phase: number): number {
  const s = Math.sin(t * Math.PI * 2 * turns + phase);
  return Math.sign(s) * Math.pow(Math.abs(s), 0.7);
}

/**
 * C1 cubic Hermite width through root/mid/tip controls with a shared mean
 * tangent (T2/A5). Removes the mid-lock pinch of a plain lerp+swell.
 */
export function hermiteWidth(t: number, root: number, mid: number, tip: number): number {
  const m0 = (mid - root) * 0.5;
  const m1 = (tip - root) * 0.5;
  const m2 = (tip - mid) * 0.5;
  if (t < 0.5) {
    const u = t * 2;
    return hermiteSegment(u, root, mid, m0, m1);
  }
  const u = (t - 0.5) * 2;
  return hermiteSegment(u, mid, tip, m1, m2);
}

function hermiteSegment(u: number, p0: number, p1: number, m0: number, m1: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1;
}

/** smoothstep helper shared by paint recipes. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}
