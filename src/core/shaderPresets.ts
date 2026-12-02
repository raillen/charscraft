import { ShaderId, ShaderParams } from '../types/character';
import { DEFAULT_CHARACTER_CONFIG } from './catalog';

export interface ShaderLookPreset {
  id: string;
  label: string;
  swatches: [string, string];
  patch: Partial<ShaderParams>;
}

/**
 * Curated per-shader look recipes giving artists 1-click starting points that
 * can be further customized via every shader slider and color picker.
 */
export const SHADER_LOOK_PRESETS: Record<ShaderId, ShaderLookPreset[]> = {
  hand_painted: [
    {
      id: 'hp_arcane',
      label: 'Arcane',
      swatches: ['#F59E0B', '#4C3D7A'],
      patch: {
        lightIntensity: 1.16,
        shadowSoftness: 0.36,
        shadowTint: '#433878',
        shadowTintStrength: 0.62,
        rimStrength: 0.56,
        rimColor: '#FFE8B8',
        brushStrength: 0.72,
        specularStrength: 0.34,
        aoStrength: 0.52,
        saturation: 1.1,
        contrast: 1.06,
        outlineEnabled: false,
      },
    },
    {
      id: 'hp_twilight',
      label: 'Crepúsculo',
      swatches: ['#38BDF8', '#2A3564'],
      patch: {
        lightIntensity: 1.08,
        shadowSoftness: 0.44,
        shadowTint: '#24346B',
        shadowTintStrength: 0.72,
        rimStrength: 0.75,
        rimColor: '#BAE6FD',
        brushStrength: 0.58,
        specularStrength: 0.4,
        aoStrength: 0.58,
        saturation: 1.04,
        contrast: 1.08,
        outlineEnabled: false,
      },
    },
    {
      id: 'hp_soft_storybook',
      label: 'Ilustrado',
      swatches: ['#FB923C', '#6B4258'],
      patch: {
        lightIntensity: 1.2,
        shadowSoftness: 0.65,
        shadowTint: '#6B4258',
        shadowTintStrength: 0.48,
        rimStrength: 0.35,
        rimColor: '#FFF1D6',
        brushStrength: 0.38,
        specularStrength: 0.22,
        aoStrength: 0.4,
        saturation: 1.08,
        contrast: 0.98,
        outlineEnabled: true,
        outlineThickness: 0.008,
        outlineColor: '#3B282C',
      },
    },
  ],
  standard: [
    {
      id: 'pbr_studio',
      label: 'Estúdio',
      swatches: ['#E2E8F0', '#475569'],
      patch: {
        lightIntensity: 1.12,
        specularStrength: 0.38,
        outlineEnabled: false,
      },
    },
    {
      id: 'pbr_glossy',
      label: 'Brilho Polido',
      swatches: ['#F8FAFC', '#0F766E'],
      patch: {
        lightIntensity: 1.32,
        specularStrength: 0.82,
        outlineEnabled: false,
      },
    },
    {
      id: 'pbr_outlined',
      label: 'Com Traço',
      swatches: ['#CBD5E1', '#1E293B'],
      patch: {
        lightIntensity: 1.15,
        specularStrength: 0.45,
        outlineEnabled: true,
        outlineThickness: 0.01,
        outlineColor: '#1E222B',
      },
    },
  ],
  cel: [
    {
      id: 'cel_anime',
      label: 'Anime Nítido',
      swatches: ['#FB7185', '#3B2F63'],
      patch: {
        lightIntensity: 1.16,
        shadowSteps: 3,
        shadowSoftness: 0.05,
        shadowTint: '#3B3466',
        shadowTintStrength: 0.62,
        rimStrength: 0.68,
        rimColor: '#FFF5E4',
        specularStrength: 0.46,
        aoStrength: 0.42,
        saturation: 1.12,
        contrast: 1.06,
        outlineEnabled: true,
        outlineThickness: 0.01,
        outlineColor: '#1E1B2E',
      },
    },
    {
      id: 'cel_soft_toon',
      label: 'Toon Suave',
      swatches: ['#38BDF8', '#3B5998'],
      patch: {
        lightIntensity: 1.14,
        shadowSteps: 3,
        shadowSoftness: 0.72,
        shadowTint: '#3F5280',
        shadowTintStrength: 0.5,
        rimStrength: 0.44,
        rimColor: '#E0F2FE',
        specularStrength: 0.32,
        aoStrength: 0.48,
        saturation: 1.1,
        contrast: 1.02,
        outlineEnabled: false,
      },
    },
    {
      id: 'cel_comic_ink',
      label: 'HQ Ink',
      swatches: ['#FACC15', '#111827'],
      patch: {
        lightIntensity: 1.24,
        shadowSteps: 2,
        shadowSoftness: 0.02,
        shadowTint: '#1F2433',
        shadowTintStrength: 0.82,
        rimStrength: 0.85,
        rimColor: '#FFFFFF',
        specularStrength: 0.62,
        aoStrength: 0.6,
        saturation: 1.16,
        contrast: 1.18,
        outlineEnabled: true,
        outlineThickness: 0.016,
        outlineColor: '#0F131A',
      },
    },
  ],
  flat: [
    {
      id: 'flat_studio',
      label: 'Estúdio',
      swatches: ['#2DD4BF', '#1E3A5F'],
      patch: {
        lightIntensity: 1.15,
        shadowSoftness: 0.25,
        shadowTint: '#334466',
        shadowTintStrength: 0.45,
        rimStrength: 0.34,
        rimColor: '#E2F5FF',
        specularStrength: 0.28,
        aoStrength: 0.45,
        saturation: 1.08,
        contrast: 1.05,
        outlineEnabled: false,
      },
    },
    {
      id: 'flat_origami',
      label: 'Origami',
      swatches: ['#F97316', '#3B2854'],
      patch: {
        lightIntensity: 1.28,
        shadowSoftness: 0.08,
        shadowTint: '#4A2B5E',
        shadowTintStrength: 0.68,
        rimStrength: 0.62,
        rimColor: '#FFF3D1',
        specularStrength: 0.12,
        aoStrength: 0.52,
        saturation: 1.22,
        contrast: 1.12,
        outlineEnabled: false,
      },
    },
    {
      id: 'flat_blueprint',
      label: 'Com Traço',
      swatches: ['#94A3B8', '#0F172A'],
      patch: {
        lightIntensity: 1.1,
        shadowSoftness: 0.18,
        shadowTint: '#2B3A4E',
        shadowTintStrength: 0.55,
        rimStrength: 0.4,
        rimColor: '#D8F3FF',
        specularStrength: 0.2,
        aoStrength: 0.56,
        saturation: 0.96,
        contrast: 1.08,
        outlineEnabled: true,
        outlineThickness: 0.01,
        outlineColor: '#18202C',
      },
    },
  ],
  retro_ps1: [
    {
      id: 'ps1_classic',
      label: 'PS1 Clássico',
      swatches: ['#94A3B8', '#1E293B'],
      patch: {
        lightIntensity: 1.14,
        ps1VertexSnap: 0.64,
        ps1AffineWarp: 0.85,
        ps1Jitter: 0.08,
        dithering: 0.88,
        posterize: 12,
        grain: 0.04,
        saturation: 1.04,
        contrast: 1.06,
        outlineEnabled: false,
      },
    },
    {
      id: 'ps1_crisp',
      label: '32-Bit Limpo',
      swatches: ['#60A5FA', '#1E3A8A'],
      patch: {
        lightIntensity: 1.18,
        ps1VertexSnap: 0.32,
        ps1AffineWarp: 0.35,
        ps1Jitter: 0.0,
        dithering: 0.52,
        posterize: 14,
        grain: 0.0,
        saturation: 1.08,
        contrast: 1.04,
        outlineEnabled: false,
      },
    },
    {
      id: 'ps1_horror',
      label: 'Horror PS1',
      swatches: ['#78716C', '#1C1917'],
      patch: {
        lightIntensity: 0.88,
        ps1VertexSnap: 0.82,
        ps1AffineWarp: 0.95,
        ps1Jitter: 0.36,
        dithering: 1.0,
        posterize: 8,
        grain: 0.22,
        saturation: 0.78,
        contrast: 1.22,
        outlineEnabled: false,
      },
    },
  ],
  pixelart: [
    {
      id: 'px_indie',
      label: 'Indie 128px',
      swatches: ['#10B981', '#1E3A5F'],
      patch: {
        lightIntensity: 1.14,
        shadowSteps: 4,
        shadowTint: '#2E3A63',
        shadowTintStrength: 0.56,
        rimStrength: 0.42,
        rimColor: '#D1FAE5',
        virtualResolution: 128,
        dithering: 0.55,
        posterize: 10,
        specularStrength: 0.36,
        saturation: 1.1,
        contrast: 1.06,
        outlineEnabled: false,
      },
    },
    {
      id: 'px_chunky',
      label: 'Retro 80px',
      swatches: ['#F59E0B', '#312E81'],
      patch: {
        lightIntensity: 1.18,
        shadowSteps: 3,
        shadowTint: '#2B2861',
        shadowTintStrength: 0.66,
        rimStrength: 0.52,
        rimColor: '#FEF3C7',
        virtualResolution: 80,
        dithering: 0.78,
        posterize: 6,
        specularStrength: 0.28,
        saturation: 1.14,
        contrast: 1.12,
        outlineEnabled: false,
      },
    },
    {
      id: 'px_hibit',
      label: 'Hi-Bit 184px',
      swatches: ['#38BDF8', '#1E293B'],
      patch: {
        lightIntensity: 1.12,
        shadowSteps: 5,
        shadowTint: '#334155',
        shadowTintStrength: 0.48,
        rimStrength: 0.46,
        rimColor: '#E0F2FE',
        virtualResolution: 184,
        dithering: 0.38,
        posterize: 14,
        specularStrength: 0.42,
        saturation: 1.06,
        contrast: 1.04,
        outlineEnabled: true,
        outlineThickness: 0.009,
        outlineColor: '#111827',
      },
    },
  ],
};

/**
 * Returns clean default customization parameters tailored to a given shader mode.
 */
export function getDefaultShaderParamsForMode(shader: ShaderId): ShaderParams {
  const firstRecipe = SHADER_LOOK_PRESETS[shader]?.[0];
  return {
    ...DEFAULT_CHARACTER_CONFIG.shader,
    ...(firstRecipe?.patch ?? {}),
    activeShader: shader,
  };
}

/**
 * Applies a shader look preset cleanly while preserving the target shader mode.
 */
export function applyShaderLookPreset(
  current: ShaderParams,
  preset: ShaderLookPreset
): ShaderParams {
  return {
    ...current,
    ...preset.patch,
  };
}

const VALID_SHADER_IDS: ReadonlySet<string> = new Set<ShaderId>([
  'hand_painted',
  'standard',
  'cel',
  'flat',
  'retro_ps1',
  'pixelart',
]);

/**
 * Migrates removed legacy shader IDs from saved presets/JSON into the closest
 * curated shader mode with matching customization defaults.
 */
export function migrateLegacyShaderId(raw: unknown): {
  shaderId: ShaderId;
  patch?: Partial<ShaderParams>;
} {
  if (typeof raw === 'string' && VALID_SHADER_IDS.has(raw)) {
    return { shaderId: raw as ShaderId };
  }
  switch (raw) {
    case 'toon':
      return { shaderId: 'cel', patch: { shadowSoftness: 0.7, outlineEnabled: false } };
    case 'outline':
      return { shaderId: 'cel', patch: { shadowSoftness: 0.04, outlineEnabled: true, outlineThickness: 0.015 } };
    case 'retro_n64':
      return { shaderId: 'retro_ps1', patch: { ps1VertexSnap: 0.3, ps1AffineWarp: 0.25, dithering: 0.45 } };
    case 'unlit':
    case 'clay':
    case 'matcap':
    case 'wireframe':
      return { shaderId: 'flat' };
    default:
      return { shaderId: DEFAULT_CHARACTER_CONFIG.shader.activeShader };
  }
}
