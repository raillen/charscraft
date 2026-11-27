import {
  CharacterConfig,
  CharacterPreset,
  LocksMap,
  ShortcutMap,
  ViewportSettings,
} from '../types/character';
import {
  DEFAULT_CHARACTER_CONFIG,
  DEFAULT_CUSTOM_JOINTS,
  DEFAULT_SHORTCUTS,
  DEFAULT_VIEWPORT_SETTINGS,
} from './catalog';

export const STORAGE_KEY = 'polyforge_studio_state_v1';
export const SCHEMA_VERSION = 1;

export interface PersistedStudioState {
  version: number;
  theme: 'light' | 'dark';
  inspectorWidth: number;
  inspectorOpen: boolean;
  openAccordions: string[];
  character: CharacterConfig;
  viewport: ViewportSettings;
  locks: LocksMap;
  customPresets: CharacterPreset[];
  shortcuts: ShortcutMap;
}

export const DEFAULT_OPEN_ACCORDIONS = ['artStyle', 'presets', 'body'];

export function getDefaultPersistedState(): PersistedStudioState {
  return {
    version: SCHEMA_VERSION,
    theme: 'light',
    inspectorWidth: 360,
    inspectorOpen: true,
    openAccordions: DEFAULT_OPEN_ACCORDIONS,
    character: structuredClone(DEFAULT_CHARACTER_CONFIG),
    viewport: structuredClone(DEFAULT_VIEWPORT_SETTINGS),
    locks: {},
    customPresets: [],
    shortcuts: { ...DEFAULT_SHORTCUTS },
  };
}

function mergeCharacter(partial?: Partial<CharacterConfig>): CharacterConfig {
  if (!partial) return structuredClone(DEFAULT_CHARACTER_CONFIG);
  const rawStyle = partial.artStyle as string | undefined;
  const migratedStyle = rawStyle === 'voxel' ? 'voxel' : 'highpoly';
  const wasLegacyRetro = rawStyle === 'retro';
  return {
    ...DEFAULT_CHARACTER_CONFIG,
    ...partial,
    artStyle: migratedStyle,
    body: { ...DEFAULT_CHARACTER_CONFIG.body, ...(partial.body || {}) },
    head: { ...DEFAULT_CHARACTER_CONFIG.head, ...(partial.head || {}) },
    face: { ...DEFAULT_CHARACTER_CONFIG.face, ...(partial.face || {}) },
    eyes: { ...DEFAULT_CHARACTER_CONFIG.eyes, ...(partial.eyes || {}) },
    hair: { ...DEFAULT_CHARACTER_CONFIG.hair, ...(partial.hair || {}) },
    top: { ...DEFAULT_CHARACTER_CONFIG.top, ...(partial.top || {}) },
    bottom: { ...DEFAULT_CHARACTER_CONFIG.bottom, ...(partial.bottom || {}) },
    footwear: { ...DEFAULT_CHARACTER_CONFIG.footwear, ...(partial.footwear || {}) },
    accessories: { ...DEFAULT_CHARACTER_CONFIG.accessories, ...(partial.accessories || {}) },
    materials: { ...DEFAULT_CHARACTER_CONFIG.materials, ...(partial.materials || {}) },
    shader: {
      ...DEFAULT_CHARACTER_CONFIG.shader,
      ...(partial.shader || {}),
      ...(wasLegacyRetro && !partial.shader?.activeShader ? { activeShader: 'retro_ps1' as const } : {}),
    },
    rig: {
      ...DEFAULT_CHARACTER_CONFIG.rig,
      ...(partial.rig || {}),
      customJoints: {
        ...DEFAULT_CUSTOM_JOINTS,
        ...(partial.rig?.customJoints || {}),
      },
    },
  };
}

export function loadPersistedState(): PersistedStudioState {
  const defaults = getDefaultPersistedState();
  if (typeof window === 'undefined' || !window.localStorage) return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedStudioState>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    // Future schema migrations can inspect parsed.version here
    return {
      version: SCHEMA_VERSION,
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      inspectorWidth:
        typeof parsed.inspectorWidth === 'number'
          ? Math.min(520, Math.max(280, parsed.inspectorWidth))
          : defaults.inspectorWidth,
      inspectorOpen: typeof parsed.inspectorOpen === 'boolean' ? parsed.inspectorOpen : true,
      openAccordions: Array.isArray(parsed.openAccordions)
        ? parsed.openAccordions.filter((v): v is string => typeof v === 'string')
        : defaults.openAccordions,
      character: mergeCharacter(parsed.character),
      viewport: { ...DEFAULT_VIEWPORT_SETTINGS, ...(parsed.viewport || {}) },
      locks: parsed.locks && typeof parsed.locks === 'object' ? parsed.locks : {},
      customPresets: Array.isArray(parsed.customPresets) ? parsed.customPresets : [],
      shortcuts: { ...DEFAULT_SHORTCUTS, ...(parsed.shortcuts || {}) },
    };
  } catch {
    return defaults;
  }
}

export function savePersistedState(state: PersistedStudioState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...state,
        version: SCHEMA_VERSION,
      })
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}
