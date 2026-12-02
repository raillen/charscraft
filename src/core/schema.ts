import {
  CharacterConfig,
  CharacterPreset,
  LocksMap,
  ShortcutMap,
  ViewportSettings,
} from '../types/character';
import {
  ART_STYLES,
  ASSET_CATEGORIES,
  DEFAULT_CHARACTER_CONFIG,
  DEFAULT_CUSTOM_JOINTS,
  DEFAULT_SHORTCUTS,
  DEFAULT_VIEWPORT_SETTINGS,
  HAIR_TEXTURE_CONTROLS,
  MAX_DECALS_PER_GARMENT,
} from './catalog';
import { enforceCompatibility } from './prng';
import { migrateLegacyShaderId } from './shaderPresets';
import { FabricBlendMode, FabricDecal } from '../types/character';
import { isValidDecalSource } from './decalValidation';

/**
 * Deserialization boundary for character data.
 *
 * Everything that comes from disk, clipboard or a file input is untrusted.
 * These helpers deep-merge against the canonical defaults, validate the shape
 * of each section and clamp numeric values, so a partial or corrupt payload
 * can never produce `undefined` inside the renderer.
 */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return isPlainObject(value) ? value : null;
}

function mergeSection<T extends object>(defaults: T, value: unknown): T {
  return sanitizeAgainstDefaults(defaults, value);
}

/**
 * Recursively keeps only the keys that exist in the canonical defaults,
 * replacing non-finite numbers, wrong primitive types and missing sections with
 * the default value. This makes a corrupt JSON payload harmless.
 */
function sanitizeAgainstDefaults<T>(defaults: T, candidate: unknown): T {
  if (Array.isArray(defaults)) {
    return (Array.isArray(candidate) ? candidate : defaults) as T;
  }

  if (isPlainObject(defaults)) {
    const source = isPlainObject(candidate) ? candidate : {};
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(defaults)) {
      result[key] = sanitizeAgainstDefaults(
        (defaults as Record<string, unknown>)[key],
        source[key]
      );
    }
    return result as T;
  }

  if (typeof defaults === 'number') {
    return (typeof candidate === 'number' && Number.isFinite(candidate) ? candidate : defaults) as T;
  }
  if (typeof defaults === 'boolean') {
    return (typeof candidate === 'boolean' ? candidate : defaults) as T;
  }
  if (typeof defaults === 'string') {
    return (typeof candidate === 'string' && candidate.length > 0 ? candidate : defaults) as T;
  }
  return candidate === undefined ? defaults : (candidate as T);
}

function resolveArtStyle(value: unknown): CharacterConfig['artStyle'] {
  if (value === 'voxel') return 'voxel';
  if (value === 'highpoly') return 'highpoly';
  // Legacy 'retro' style was renamed to the PS1 shader preset.
  return DEFAULT_CHARACTER_CONFIG.artStyle;
}

function isLegacyRetro(value: unknown): boolean {
  return value === 'retro';
}

function resolveAssetCategory(value: unknown): CharacterConfig['assetCategory'] {
  return ASSET_CATEGORIES.some((category) => category.id === value)
    ? (value as CharacterConfig['assetCategory'])
    : DEFAULT_CHARACTER_CONFIG.assetCategory;
}

const DECAL_BLEND_MODES: readonly FabricBlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'soft-light',
  'add',
];

function clampDecalNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function sanitizeText(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : fallback;
}

/**
 * Decals come from untrusted JSON. Only data URLs of the three accepted image
 * formats survive; every numeric field is clamped and the list is capped so a
 * crafted payload cannot exhaust memory or localStorage.
 */
function sanitizeDecals(value: unknown): FabricDecal[] {
  if (!Array.isArray(value)) return [];
  const decals: FabricDecal[] = [];
  for (let index = 0; index < value.length && decals.length < MAX_DECALS_PER_GARMENT; index++) {
    const record = asRecord(value[index]);
    if (!record) continue;
    if (!isValidDecalSource(record.src)) continue;
    const blend = DECAL_BLEND_MODES.includes(record.blend as FabricBlendMode)
      ? (record.blend as FabricBlendMode)
      : 'normal';
    decals.push({
      id: sanitizeText(record.id, `decal-${index + 1}`, 64),
      name: sanitizeText(record.name, 'Decal', 40),
      src: record.src,
      enabled: record.enabled !== false,
      blend,
      opacity: clampDecalNumber(record.opacity, 0, 1, 1),
      tileX: Math.round(clampDecalNumber(record.tileX, 1, 8, 1)),
      tileY: Math.round(clampDecalNumber(record.tileY, 1, 8, 1)),
      offsetX: clampDecalNumber(record.offsetX, -1, 1, 0),
      offsetY: clampDecalNumber(record.offsetY, -1, 1, 0),
      scale: clampDecalNumber(record.scale, 0.1, 2, 1),
      rotation: clampDecalNumber(record.rotation, -180, 180, 0),
      tint: /^#[0-9a-fA-F]{6}$/.test(String(record.tint ?? ''))
        ? String(record.tint)
        : '#ffffff',
      mirrorX: record.mirrorX === true,
    });
  }
  return decals;
}

function sanitizeGarment<T extends { patternScale: number; decals: FabricDecal[]; tucked?: boolean }>(
  garment: T
): T {
  return {
    ...garment,
    patternScale: clampDecalNumber(garment.patternScale, 0.5, 4, 1),
    decals: sanitizeDecals(garment.decals),
    ...(typeof garment.tucked === 'boolean' ? { tucked: garment.tucked } : {}),
  };
}

const VALID_HAIR_COLOR_PATTERNS = new Set([
  'solid', 'ombre', 'tri_tone', 'split', 'money_piece', 'underlayer', 'frosted_tips', 'streaks', 'custom_zones',
]);

const VALID_HAIR_STREAK_PLACEMENTS = new Set(['all', 'front', 'crown', 'sides', 'tips']);

const VALID_HAIR_ZONES = new Set([
  'bangs', 'front_left', 'front_right', 'crown', 'left_side', 'right_side', 'back', 'underlayer', 'tips', 'accents',
]);

function sanitizeHexColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function sanitizeHairZoneColors(value: unknown): CharacterConfig['hair']['zoneColors'] {
  const record = asRecord(value);
  if (!record) return {};
  const result: CharacterConfig['hair']['zoneColors'] = {};
  for (const [key, color] of Object.entries(record)) {
    if (VALID_HAIR_ZONES.has(key) && typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) {
      result[key as keyof CharacterConfig['hair']['zoneColors']] = color;
    }
  }
  return result;
}

/**
 * Deep-merges an untrusted character payload over the defaults and clamps it.
 * Returns a fully-shaped configuration; never throws and never returns undefined
 * sections.
 */
export function mergeCharacterConfig(value: unknown): CharacterConfig {
  const partial = asRecord(value);
  if (!partial) {
    return structuredClone(DEFAULT_CHARACTER_CONFIG);
  }

  const hair = mergeSection(DEFAULT_CHARACTER_CONFIG.hair, partial.hair);
  if (isPlainObject(partial.hair)) {
    const controls = HAIR_TEXTURE_CONTROLS[hair.texture];
    if (!('waveAmount' in partial.hair)) hair.waveAmount = controls.waveAmount;
    if (!('curlAmount' in partial.hair)) hair.curlAmount = controls.curlAmount;
    hair.colorPattern = VALID_HAIR_COLOR_PATTERNS.has(String(partial.hair.colorPattern))
      ? (partial.hair.colorPattern as CharacterConfig['hair']['colorPattern'])
      : DEFAULT_CHARACTER_CONFIG.hair.colorPattern;
    hair.streakPlacement = VALID_HAIR_STREAK_PLACEMENTS.has(String(partial.hair.streakPlacement))
      ? (partial.hair.streakPlacement as CharacterConfig['hair']['streakPlacement'])
      : DEFAULT_CHARACTER_CONFIG.hair.streakPlacement;
    hair.primaryColor = sanitizeHexColor(partial.hair.primaryColor, DEFAULT_CHARACTER_CONFIG.hair.primaryColor);
    hair.secondaryColor = sanitizeHexColor(partial.hair.secondaryColor, DEFAULT_CHARACTER_CONFIG.hair.secondaryColor);
    hair.tertiaryColor = sanitizeHexColor(partial.hair.tertiaryColor, DEFAULT_CHARACTER_CONFIG.hair.tertiaryColor);
    hair.rootColor = sanitizeHexColor(partial.hair.rootColor, DEFAULT_CHARACTER_CONFIG.hair.rootColor);
    hair.streakColor = sanitizeHexColor(partial.hair.streakColor, DEFAULT_CHARACTER_CONFIG.hair.streakColor);
    hair.tieColor = sanitizeHexColor(partial.hair.tieColor, DEFAULT_CHARACTER_CONFIG.hair.tieColor);
    hair.zoneColors = sanitizeHairZoneColors(partial.hair.zoneColors);
  } else {
    hair.zoneColors = {};
  }

  const merged: CharacterConfig = {
    ...DEFAULT_CHARACTER_CONFIG,
    seed: typeof partial.seed === 'string' && partial.seed.trim() ? partial.seed : DEFAULT_CHARACTER_CONFIG.seed,
    assetCategory: resolveAssetCategory(partial.assetCategory),
    artStyle: resolveArtStyle(partial.artStyle),
    body: mergeSection(DEFAULT_CHARACTER_CONFIG.body, partial.body),
    head: mergeSection(DEFAULT_CHARACTER_CONFIG.head, partial.head),
    face: mergeSection(DEFAULT_CHARACTER_CONFIG.face, partial.face),
    eyes: mergeSection(DEFAULT_CHARACTER_CONFIG.eyes, partial.eyes),
    hair,
    top: mergeSection(DEFAULT_CHARACTER_CONFIG.top, partial.top),
    bottom: mergeSection(DEFAULT_CHARACTER_CONFIG.bottom, partial.bottom),
    footwear: mergeSection(DEFAULT_CHARACTER_CONFIG.footwear, partial.footwear),
    accessories: mergeSection(DEFAULT_CHARACTER_CONFIG.accessories, partial.accessories),
    materials: mergeSection(DEFAULT_CHARACTER_CONFIG.materials, partial.materials),
    shader: mergeSection(DEFAULT_CHARACTER_CONFIG.shader, partial.shader),
    rig: {
      ...mergeSection(DEFAULT_CHARACTER_CONFIG.rig, partial.rig),
      customJoints: mergeSection(
        DEFAULT_CUSTOM_JOINTS,
        isPlainObject(partial.rig) ? partial.rig.customJoints : undefined
      ),
    },
  };

  merged.top = sanitizeGarment(merged.top);
  merged.bottom = sanitizeGarment(merged.bottom);

  if (isLegacyRetro(partial.artStyle) && !isPlainObject(partial.shader)) {
    merged.shader = { ...merged.shader, activeShader: 'retro_ps1' };
  } else {
    const rawShader = isPlainObject(partial.shader) ? partial.shader.activeShader : merged.shader.activeShader;
    const migrated = migrateLegacyShaderId(rawShader);
    if (migrated.shaderId !== merged.shader.activeShader || migrated.patch) {
      merged.shader = {
        ...merged.shader,
        ...(migrated.patch ?? {}),
        activeShader: migrated.shaderId,
      };
    }
  }

  return enforceCompatibility(merged);
}

/**
 * Accepts either a bare config or a `{ config }` envelope (preset/export shape).
 */
export function parseCharacterConfig(value: unknown): CharacterConfig | null {
  const record = asRecord(value);
  if (!record) return null;

  const candidate = isPlainObject(record.config) ? record.config : record;
  // A payload with no recognizable section is not a character at all.
  const hasCharacterSection = ['body', 'head', 'face', 'eyes', 'hair', 'top', 'bottom'].some(
    (key) => isPlainObject(candidate[key])
  );
  if (!hasCharacterSection) return null;

  return mergeCharacterConfig(candidate);
}

/** Parses raw JSON text coming from a file input or the clipboard. */
export function parseCharacterJson(jsonText: string): CharacterConfig | null {
  try {
    return parseCharacterConfig(JSON.parse(jsonText) as unknown);
  } catch {
    return null;
  }
}

/** Validates a persisted or user-created preset. */
export function parseCharacterPreset(value: unknown): CharacterPreset | null {
  const record = asRecord(value);
  if (!record) return null;

  const config = parseCharacterConfig(record.config);
  if (!config) return null;

  const name = typeof record.name === 'string' && record.name.trim() ? record.name.trim() : null;
  const id = typeof record.id === 'string' && record.id.trim() ? record.id : null;
  if (!name || !id) return null;

  return {
    id,
    name,
    description: typeof record.description === 'string' ? record.description : '',
    artStyle: config.artStyle,
    isCustom: record.isCustom === true,
    createdAt: typeof record.createdAt === 'number' ? record.createdAt : undefined,
    config,
  };
}

export function parseCharacterPresets(value: unknown): CharacterPreset[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => parseCharacterPreset(entry))
    .filter((preset): preset is CharacterPreset => preset !== null);
}

/** Validates the viewport settings persisted with the studio state. */
export function parseViewportSettings(value: unknown): ViewportSettings {
  const record = asRecord(value);
  const defaults = DEFAULT_VIEWPORT_SETTINGS;
  if (!record) return structuredClone(defaults);

  return {
    projection: record.projection === 'orthographic' ? 'orthographic' : 'perspective',
    showGrid: readBoolean(record.showGrid, defaults.showGrid),
    gridSize: clampNumber(record.gridSize, 1, 20, defaults.gridSize),
    showAxes: readBoolean(record.showAxes, defaults.showAxes),
    backgroundColor:
      typeof record.backgroundColor === 'string' ? record.backgroundColor : defaults.backgroundColor,
    transparentBg: readBoolean(record.transparentBg, defaults.transparentBg),
    autoRotate: readBoolean(record.autoRotate, defaults.autoRotate),
    wireframe: readBoolean(record.wireframe, defaults.wireframe),
    lightingPreset: isOneOf(record.lightingPreset, ['studio', 'warm', 'cool', 'dramatic', 'flat'])
      ? record.lightingPreset
      : defaults.lightingPreset,
    keyLightIntensity: clampNumber(record.keyLightIntensity, 0.2, 3, defaults.keyLightIntensity),
    ambientIntensity: clampNumber(record.ambientIntensity, 0.1, 1.8, defaults.ambientIntensity),
    environmentIntensity: clampNumber(
      record.environmentIntensity,
      0,
      1.8,
      defaults.environmentIntensity
    ),
    shadowsEnabled: readBoolean(record.shadowsEnabled, defaults.shadowsEnabled),
  };
}

/** Locks are a boolean map; unknown or non-boolean entries are dropped. */
export function parseLocksMap(value: unknown): LocksMap {
  const record = asRecord(value);
  if (!record) return {};
  const result: LocksMap = {};
  for (const [key, locked] of Object.entries(record)) {
    if (typeof locked === 'boolean') {
      result[key] = locked;
    }
  }
  return result;
}

/** Shortcuts must stay single characters; invalid entries keep their defaults. */
export function parseShortcutMap(value: unknown): ShortcutMap {
  const record = asRecord(value);
  if (!record) return { ...DEFAULT_SHORTCUTS };

  const result = { ...DEFAULT_SHORTCUTS };
  for (const key of Object.keys(DEFAULT_SHORTCUTS) as Array<keyof ShortcutMap>) {
    const candidate = record[key];
    if (typeof candidate === 'string' && candidate.length === 1) {
      result[key] = candidate.toLowerCase();
    }
  }
  return result;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === 'string' && (options as readonly string[]).includes(value);
}

/** Art styles accepted by the current generator version. */
export function isKnownArtStyle(value: unknown): value is CharacterConfig['artStyle'] {
  return ART_STYLES.some((style) => style.id === value);
}
