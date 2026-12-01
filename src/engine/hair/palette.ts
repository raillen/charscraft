import * as THREE from 'three';
import {
  HairColorZoneId,
  HairParams,
  HairStreakPlacement,
} from '../../types/character';

export function blendHex(hexA: string, hexB: string, t: number): string {
  const a = new THREE.Color(hexA);
  const b = new THREE.Color(hexB);
  a.lerp(b, THREE.MathUtils.clamp(t, 0, 1));
  return `#${a.getHexString()}`;
}

export function shadeHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

export interface HairStrandDescriptor {
  /** Primary anatomical region of this hair lock. */
  zone: HairColorZoneId;
  /** Horizontal position in [-1, 1] (-1 = character's right / viewer left, +1 = character's left). */
  sideX?: number;
  /** Depth layer: inner/underlayer vs main mid vs outer highlight layer. */
  layer?: 'inner' | 'mid' | 'outer';
  /** Deterministic index of this strand within its group (used for rhythmic streaks). */
  lockIndex?: number;
  /** Subtle per-strand highlight weight (0..1) for natural tonal variation. */
  highlightWeight?: number;
  /** Additional shade multiplier for inner depth/crevice grounding (default 1). */
  depthShade?: number;
  /** Whether this strand sits near the front hairline (used by money_piece / front streaks). */
  isFront?: boolean;
}

export interface ResolvedStrandColors {
  rootColor: string;
  midColor: string;
  tipColor: string;
  gradientBalance: number;
}

/**
 * Legacy helper retained for callers/tests that only provide primary/secondary/highlights.
 */
export function resolveLockGradient(
  primary: string,
  secondary: string,
  highlights: number,
  highlightStrength = 0.0
): { rootColor: string; midColor: string; tipColor: string } {
  const rootColor = shadeHex(primary, 0.8);
  const hl = THREE.MathUtils.clamp(highlights * highlightStrength, 0, 0.72);
  const midColor = hl > 0.04 ? blendHex(primary, secondary, hl * 0.45) : primary;
  const tipColor =
    hl > 0.04
      ? blendHex(primary, secondary, hl)
      : blendHex(primary, '#ffffff', 0.08);
  return { rootColor, midColor, tipColor };
}

function matchesStreakPlacement(
  placement: HairStreakPlacement,
  zone: HairColorZoneId,
  isFront: boolean
): boolean {
  switch (placement) {
    case 'front':
      return isFront || zone === 'bangs' || zone === 'front_left' || zone === 'front_right';
    case 'crown':
      return zone === 'crown' || zone === 'accents';
    case 'sides':
      return zone === 'left_side' || zone === 'right_side' || zone === 'front_left' || zone === 'front_right';
    case 'tips':
      return true;
    case 'all':
    default:
      return true;
  }
}

function applyRootShadow(baseRoot: string, hair: HairParams): string {
  const shadow = THREE.MathUtils.clamp(hair.rootShadow ?? 0.35, 0, 1);
  if (shadow <= 0.01) return shadeHex(baseRoot, 0.92);
  const rootTarget = hair.rootColor || shadeHex(hair.primaryColor, 0.55);
  return blendHex(shadeHex(baseRoot, 0.84), rootTarget, shadow * 0.78);
}

/**
 * Resolves a cohesive root/mid/tip vertex-color gradient for any hair lock across all
 * 33 hairstyles, supporting multi-color dye patterns AND per-zone painted strands ("mechas").
 */
export function resolveStrandColors(
  hair: HairParams,
  desc: HairStrandDescriptor
): ResolvedStrandColors {
  const primary = hair.primaryColor;
  const secondary = hair.secondaryColor || primary;
  const tertiary = hair.tertiaryColor || secondary;
  const pattern = hair.colorPattern ?? 'ombre';
  const hl = THREE.MathUtils.clamp(hair.highlights ?? 0, 0, 1);
  const gradient = THREE.MathUtils.clamp(hair.gradient ?? 0, 0, 1);
  const balance = THREE.MathUtils.clamp(hair.gradientBalance ?? 0.5, 0.15, 0.85);
  const splitBalance = THREE.MathUtils.clamp(hair.splitBalance ?? 0, -0.5, 0.5);
  const streakAmount = THREE.MathUtils.clamp(hair.streakAmount ?? 0, 0, 1);
  const streakColor = hair.streakColor || secondary;
  const streakPlacement: HairStreakPlacement = hair.streakPlacement ?? 'all';
  const zones = hair.zoneColors ?? {};

  const sideX = desc.sideX ?? 0;
  const layer = desc.layer ?? 'outer';
  const lockIndex = desc.lockIndex ?? 0;
  const hlWeight = THREE.MathUtils.clamp(desc.highlightWeight ?? 0.25, 0, 1);
  const depthShade = desc.depthShade ?? 1;
  const isFront = desc.isFront ?? (
    desc.zone === 'bangs' || desc.zone === 'front_left' || desc.zone === 'front_right'
  );

  let rootColor = applyRootShadow(primary, hair);
  let midColor = primary;
  let tipColor = blendHex(primary, '#ffffff', 0.07);
  let outBalance = balance;

  // 1. Pattern-level multi-color dye computation
  if (pattern === 'solid') {
    const hlMix = hl * hlWeight * 0.45;
    if (hlMix > 0.03) {
      midColor = blendHex(primary, secondary, hlMix * 0.55);
      tipColor = blendHex(primary, secondary, hlMix);
    }
  } else if (pattern === 'ombre') {
    const strength = Math.max(0.25, gradient);
    midColor = blendHex(primary, secondary, strength * 0.48);
    tipColor = blendHex(primary, secondary, Math.min(1, strength * 1.05));
    if (hl > 0.05) {
      midColor = blendHex(midColor, secondary, hl * hlWeight * 0.25);
    }
  } else if (pattern === 'tri_tone') {
    const strength = Math.max(0.35, gradient);
    rootColor = applyRootShadow(primary, hair);
    midColor = blendHex(primary, secondary, Math.min(1, 0.45 + strength * 0.55));
    tipColor = blendHex(secondary, tertiary, Math.min(1, 0.55 + strength * 0.45));
  } else if (pattern === 'split') {
    const isRightHalf = sideX >= splitBalance;
    const halfBase = isRightHalf ? secondary : primary;
    rootColor = applyRootShadow(halfBase, hair);
    midColor = halfBase;
    tipColor = gradient > 0.25
      ? blendHex(halfBase, tertiary, (gradient - 0.25) * 1.15)
      : blendHex(halfBase, '#ffffff', 0.08);
  } else if (pattern === 'money_piece') {
    const isMoneyPiece =
      desc.zone === 'front_left' ||
      desc.zone === 'front_right' ||
      desc.zone === 'bangs' ||
      (isFront && Math.abs(sideX) < 0.55);
    if (isMoneyPiece) {
      rootColor = blendHex(shadeHex(secondary, 0.78), applyRootShadow(primary, hair), 0.25);
      midColor = secondary;
      tipColor = gradient > 0.2
        ? blendHex(secondary, tertiary, gradient * 0.85)
        : blendHex(secondary, '#ffffff', 0.1);
    } else if (gradient > 0.2) {
      midColor = blendHex(primary, secondary, gradient * 0.22);
      tipColor = blendHex(primary, tertiary, gradient * 0.48);
    }
  } else if (pattern === 'underlayer') {
    const isUnder = layer === 'inner' || desc.zone === 'underlayer';
    if (isUnder) {
      rootColor = shadeHex(secondary, 0.76);
      midColor = secondary;
      tipColor = gradient > 0.2 ? blendHex(secondary, tertiary, gradient * 0.85) : secondary;
    } else {
      const hlMix = hl * hlWeight * 0.35;
      midColor = hlMix > 0.03 ? blendHex(primary, secondary, hlMix * 0.4) : primary;
      tipColor = hlMix > 0.03 ? blendHex(primary, tertiary, hlMix * 0.65) : blendHex(primary, '#ffffff', 0.06);
    }
  } else if (pattern === 'frosted_tips') {
    outBalance = THREE.MathUtils.clamp(Math.max(balance, 0.68), 0.55, 0.86);
    midColor = blendHex(primary, secondary, 0.15 + hl * hlWeight * 0.22);
    tipColor = blendHex(secondary, tertiary, gradient * 0.55);
  } else if (pattern === 'streaks') {
    const isAlt = lockIndex % 3 === 0 || (lockIndex % 2 === 0 && streakAmount > 0.55);
    const matchesRegion = matchesStreakPlacement(streakPlacement, desc.zone, isFront);
    if (isAlt && matchesRegion) {
      const accent = lockIndex % 6 === 0 && tertiary !== secondary ? tertiary : secondary;
      rootColor = blendHex(shadeHex(accent, 0.72), rootColor, 0.32);
      midColor = accent;
      tipColor = blendHex(accent, tertiary, 0.38);
    } else if (hl > 0.05) {
      midColor = blendHex(primary, secondary, hl * hlWeight * 0.35);
      tipColor = blendHex(primary, secondary, hl * hlWeight * 0.55);
    }
  } else if (pattern === 'custom_zones') {
    if (gradient > 0.15) {
      midColor = blendHex(primary, secondary, gradient * 0.32);
      tipColor = blendHex(primary, secondary, gradient * 0.68);
    }
  }

  // 2. Additional configurable reflection streaks (mechas) on top of any pattern
  if (streakAmount > 0.02 && matchesStreakPlacement(streakPlacement, desc.zone, isFront)) {
    const streakEvery = Math.max(2, Math.round(7 - streakAmount * 5));
    const hit = ((Math.abs(lockIndex) + (isFront ? 1 : 0)) % streakEvery) === 0;
    if (hit) {
      if (streakPlacement === 'tips') {
        tipColor = blendHex(tipColor, streakColor, 0.85);
        midColor = blendHex(midColor, streakColor, 0.28);
      } else {
        rootColor = blendHex(rootColor, shadeHex(streakColor, 0.72), 0.35);
        midColor = blendHex(midColor, streakColor, 0.78);
        tipColor = blendHex(tipColor, streakColor, 0.94);
      }
    }
  }

  // 3. Per-zone painted strands ("pintar mechas") — highest priority override!
  // Check exact zone first, then side fallback (left_side / right_side) if painted.
  const sideZone: HairColorZoneId | null =
    sideX < -0.15 ? 'right_side' : sideX > 0.15 ? 'left_side' : null;
  const directZoneColor = zones[desc.zone];
  const underZoneColor = layer === 'inner' ? zones.underlayer : undefined;
  const sideZoneColor =
    desc.zone === 'crown' && sideZone ? zones[sideZone] : undefined;
  const paintedColor = directZoneColor ?? underZoneColor ?? sideZoneColor;

  if (paintedColor) {
    rootColor = blendHex(shadeHex(paintedColor, 0.72), applyRootShadow(paintedColor, hair), 0.45);
    midColor = paintedColor;
    tipColor = blendHex(paintedColor, '#ffffff', 0.08);
  }

  // Dedicated 'tips' zone paints the ends of EVERY strand (dip-dye tips!)
  if (zones.tips) {
    tipColor = zones.tips;
    midColor = blendHex(midColor, zones.tips, 0.22);
    outBalance = Math.max(outBalance, 0.56);
  }

  if (depthShade !== 1) {
    rootColor = shadeHex(rootColor, depthShade);
    midColor = shadeHex(midColor, depthShade);
    tipColor = shadeHex(tipColor, depthShade);
  }

  return {
    rootColor,
    midColor,
    tipColor,
    gradientBalance: outBalance,
  };
}

/**
 * Computes a coherent vertex color for continuous hair volumes (root shadow cap,
 * sculpted cohesive afro cloud) so multi-color patterns & painted zones show cleanly
 * even on non-strand meshes.
 */
export function resolveVolumeVertexColor(
  hair: HairParams,
  sx: number,
  sy: number,
  sz: number,
  heightT: number,
  out: THREE.Color
): THREE.Color {
  const zone: HairColorZoneId =
    sz > 0.45 && sy < 0.65
      ? (Math.abs(sx) < 0.32 ? 'bangs' : sx >= 0 ? 'front_left' : 'front_right')
      : sy > 0.65
        ? 'crown'
        : sz < -0.35
          ? 'back'
          : sx >= 0
            ? 'left_side'
            : 'right_side';

  const resolved = resolveStrandColors(hair, {
    zone,
    sideX: sx,
    layer: 'outer',
    lockIndex: Math.abs(Math.round((sx * 7 + sz * 5) * 3)),
    highlightWeight: THREE.MathUtils.clamp(heightT, 0, 1),
    isFront: sz > 0.4,
  });

  const cRoot = new THREE.Color(resolved.rootColor);
  const cMid = new THREE.Color(resolved.midColor);
  const cTip = new THREE.Color(resolved.tipColor);
  const t = THREE.MathUtils.clamp(heightT, 0, 1);
  if (t < resolved.gradientBalance) {
    out.copy(cRoot).lerp(cMid, t / Math.max(0.05, resolved.gradientBalance));
  } else {
    out.copy(cMid).lerp(cTip, (t - resolved.gradientBalance) / Math.max(0.05, 1 - resolved.gradientBalance));
  }
  return out;
}
