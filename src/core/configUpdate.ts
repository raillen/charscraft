import { ColorPalette } from './catalog';
import { CharacterConfig, MaterialSettings, ShaderId, ShaderParams } from '../types/character';

/**
 * Keys of {@link CharacterConfig} whose value is itself an object that can be
 * shallow-patched (body, head, hair, shader, ...). Scalar keys such as `seed`
 * and `artStyle` are intentionally excluded so the helper stays type-safe.
 */
export type PatchableSectionKey = {
  [K in keyof CharacterConfig]: CharacterConfig[K] extends object ? K : never;
}[keyof CharacterConfig];

/**
 * Returns a new config with a shallow patch applied to one object section.
 * The previous config is never mutated.
 */
export function patchCharacterSection<K extends PatchableSectionKey>(
  config: CharacterConfig,
  section: K,
  patch: Partial<CharacterConfig[K]>
): CharacterConfig {
  return {
    ...config,
    [section]: {
      ...config[section],
      ...patch,
    },
  };
}

/**
 * Applies a curated palette to the color-bearing sections of a character while
 * preserving geometry, proportions and every non-color parameter.
 */
export function applyColorPalette(config: CharacterConfig, palette: ColorPalette): CharacterConfig {
  return {
    ...config,
    body: { ...config.body, skinColor: palette.colors.skin },
    hair: {
      ...config.hair,
      primaryColor: palette.colors.hair,
      secondaryColor: palette.colors.hairSecondary,
    },
    top: {
      ...config.top,
      primaryColor: palette.colors.topPrimary,
      secondaryColor: palette.colors.topSecondary,
      accentColor: palette.colors.topAccent,
    },
    bottom: { ...config.bottom, primaryColor: palette.colors.bottomPrimary },
    footwear: { ...config.footwear, primaryColor: palette.colors.shoePrimary },
    accessories: {
      ...config.accessories,
      headwearColor: palette.colors.accessory,
      neckwearColor: palette.colors.topAccent,
    },
  };
}

function resolveRetroMaterials(
  config: CharacterConfig,
  shader: ShaderId
): MaterialSettings | null {
  if (shader === 'retro_ps1' || shader === 'pixelart') {
    return { ...config.materials, textureResolution: 128, textureFilter: 'nearest' };
  }
  const leavingRetro =
    config.shader.activeShader === 'retro_ps1' ||
    config.shader.activeShader === 'pixelart';
  if (leavingRetro) {
    return { ...config.materials, textureResolution: 512, textureFilter: 'linear' };
  }
  return null;
}

function resolveShaderParams(config: CharacterConfig, shader: ShaderId): ShaderParams {
  const isRetroPs1 = shader === 'retro_ps1';
  const isPixelArt = shader === 'pixelart';
  const isCel = shader === 'cel';
  const isCleanNoOutline =
    shader === 'standard' ||
    shader === 'hand_painted' ||
    shader === 'flat' ||
    shader === 'retro_ps1' ||
    shader === 'pixelart';

  return {
    ...config.shader,
    activeShader: shader,
    outlineEnabled: isCel ? true : isCleanNoOutline ? false : config.shader.outlineEnabled,
    outlineThickness: isCel
      ? Math.min(0.012, Math.max(0.008, config.shader.outlineThickness))
      : config.shader.outlineThickness,
    shadowSteps: isCel ? 3 : isPixelArt ? 4 : config.shader.shadowSteps,
    ps1VertexSnap: isRetroPs1
      ? Math.max(0.62, config.shader.ps1VertexSnap)
      : config.shader.ps1VertexSnap,
    ps1AffineWarp: isRetroPs1
      ? Math.max(0.84, config.shader.ps1AffineWarp)
      : config.shader.ps1AffineWarp,
    dithering: isRetroPs1
      ? Math.max(0.85, config.shader.dithering)
      : isPixelArt
        ? Math.max(0.45, config.shader.dithering)
        : 0,
    posterize: isRetroPs1
      ? (config.shader.posterize > 1 ? config.shader.posterize : 12)
      : isPixelArt
        ? (config.shader.posterize > 1 ? config.shader.posterize : 10)
        : 0,
    virtualResolution: isPixelArt
      ? Math.min(184, Math.max(72, config.shader.virtualResolution))
      : config.shader.virtualResolution,
  };
}

/**
 * Resolves the material/shader overrides that make a shader selection coherent.
 * Retro/pixel shaders configure crisp low-res textures and dithering; leaving
 * them restores studio defaults cleanly.
 */
export function resolveShaderSelection(
  config: CharacterConfig,
  shader: ShaderId
): Pick<CharacterConfig, 'materials' | 'shader'> {
  return {
    materials: resolveRetroMaterials(config, shader) ?? config.materials,
    shader: resolveShaderParams(config, shader),
  };
}
