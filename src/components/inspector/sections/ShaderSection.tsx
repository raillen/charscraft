import React from 'react';
import { ArrowCounterClockwise } from '@phosphor-icons/react';
import { SHADER_CATALOG } from '../../../core/catalog';
import {
  SHADER_LOOK_PRESETS,
  ShaderLookPreset,
  applyShaderLookPreset,
  getDefaultShaderParamsForMode,
} from '../../../core/shaderPresets';
import { ShaderId } from '../../../types/character';
import { ColorField, SliderField, SwitchField } from '../../InspectorControls';
import { ShaderSectionProps } from '../types';

const SHADER_SWATCH: Record<ShaderId, { bg: string; ring?: string }> = {
  hand_painted: { bg: 'linear-gradient(135deg,#FDE68A 0%,#F59E0B 48%,#6D28D9 100%)' },
  standard: { bg: 'linear-gradient(135deg,#F8FAFC 0%,#94A3B8 55%,#334155 100%)' },
  cel: { bg: 'linear-gradient(135deg,#FB7185 0%,#FB7185 52%,#3B2F63 52%,#3B2F63 100%)', ring: '#111827' },
  flat: { bg: 'conic-gradient(from 45deg,#14B8A6 0deg 90deg,#0F766E 90deg 180deg,#5EEAD4 180deg 270deg,#115E59 270deg)' },
  retro_ps1: { bg: 'repeating-conic-gradient(#64748B 0% 25%,#1E293B 0% 50%) 0/8px 8px' },
  pixelart: { bg: 'repeating-conic-gradient(#10B981 0% 25%,#065F46 0% 50%) 0/6px 6px' },
};

function isPresetActive(
  value: ShaderSectionProps['value'],
  preset: ShaderLookPreset
): boolean {
  const entries = Object.entries(preset.patch) as Array<[keyof typeof value, unknown]>;
  return entries.every(([key, target]) => {
    const current = value[key];
    if (typeof target === 'number' && typeof current === 'number') {
      return Math.abs(current - target) < 0.005;
    }
    if (typeof target === 'string' && typeof current === 'string') {
      return current.toLowerCase() === target.toLowerCase();
    }
    return current === target;
  });
}

export const ShaderSection: React.FC<ShaderSectionProps> = ({ value, onPatch, onChangeShader }) => {
  const active = value.activeShader;
  const activeShaderMeta = SHADER_CATALOG.find((shader) => shader.id === active);
  const lookPresets = SHADER_LOOK_PRESETS[active] ?? [];
  const defaults = getDefaultShaderParamsForMode(active);

  const isStandard = active === 'standard';
  const isRetroPs1 = active === 'retro_ps1';
  const isPixelArt = active === 'pixelart';
  const supportsShadowSteps = active === 'cel' || active === 'pixelart';
  const supportsShadowSoftness = active === 'cel' || active === 'hand_painted' || active === 'flat';
  const supportsShadowTint = active === 'cel' || active === 'hand_painted' || active === 'flat' || active === 'pixelart';
  const supportsRimLight = active === 'cel' || active === 'hand_painted' || active === 'flat' || active === 'pixelart';
  const supportsAo = active === 'cel' || active === 'hand_painted' || active === 'flat' || active === 'pixelart';
  const supportsBrush = active === 'hand_painted';
  const supportsOptionalPosterize = active === 'hand_painted' || active === 'cel' || active === 'flat';

  const handleApplyLookPreset = (preset: ShaderLookPreset) => {
    const next = applyShaderLookPreset(value, preset);
    onPatch(next);
  };

  const handleResetShaderParams = () => {
    onPatch(getDefaultShaderParamsForMode(active));
  };

  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="block text-[11px] font-semibold tracking-tight text-[#475569] dark:text-[#94A3B8]">
            Modo de renderização
          </span>
          <button
            type="button"
            onClick={handleResetShaderParams}
            title="Restaurar ajustes padrão deste shader"
            aria-label="Restaurar padrão do shader"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-[#E2E8F0] dark:border-[#2A3140] bg-white dark:bg-[#1B1F28] text-[10px] font-medium text-[#475569] dark:text-[#CBD5E1] hover:border-[#0F766E] hover:text-[#0F766E] dark:hover:text-[#5EEAD4] transition-colors"
          >
            <ArrowCounterClockwise size={11} />
            <span>Restaurar padrão</span>
          </button>
        </div>

        <div role="group" aria-label="Shader ativo" className="grid grid-cols-3 gap-1.5">
          {SHADER_CATALOG.map((shader) => {
            const selected = shader.id === active;
            const swatch = SHADER_SWATCH[shader.id];
            return (
              <button
                key={shader.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onChangeShader(shader.id)}
                title={shader.description}
                className={`flex flex-col items-center justify-center gap-1.5 px-1.5 py-2 rounded-lg border text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                  selected
                    ? 'border-[#0F766E] dark:border-[#14B8A6] bg-[#F0FDFA] dark:bg-[#0F766E]/25 text-[#0F766E] dark:text-[#5EEAD4]'
                    : 'border-[#E2E8F0] dark:border-[#272D38] bg-[#FAFBFD] dark:bg-[#181C24] text-[#475569] dark:text-[#CBD5E1] hover:border-[#94A3B8] dark:hover:border-[#475569]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-full border border-black/15 dark:border-white/15 shrink-0 shadow-xs"
                  style={{
                    background: swatch.bg,
                    boxShadow: swatch.ring ? `inset 0 0 0 1.5px ${swatch.ring}` : undefined,
                  }}
                />
                <span className="text-[10px] font-medium leading-tight line-clamp-1 w-full">
                  {shader.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeShaderMeta && (
        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug bg-[#F8FAFC] dark:bg-[#181C24] border border-[#E2E8F0] dark:border-[#252B36] rounded-lg px-2.5 py-2">
          {activeShaderMeta.description}
        </p>
      )}

      {lookPresets.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Receitas rápidas
          </span>
          <div role="group" aria-label="Receitas rápidas do shader" className="grid grid-cols-3 gap-1.5">
            {lookPresets.map((preset) => {
              const matched = isPresetActive(value, preset);
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={matched}
                  onClick={() => handleApplyLookPreset(preset)}
                  className={`flex flex-col items-start gap-1 px-2 py-1.5 rounded-lg border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                    matched
                      ? 'border-[#0F766E] dark:border-[#14B8A6] bg-[#F0FDFA] dark:bg-[#0F766E]/25 text-[#0F766E] dark:text-[#5EEAD4]'
                      : 'border-[#E2E8F0] dark:border-[#272D38] bg-white dark:bg-[#181C24] text-[#334155] dark:text-[#CBD5E1] hover:border-[#94A3B8] dark:hover:border-[#475569]'
                  }`}
                >
                  <span className="flex items-center gap-1" aria-hidden="true">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/15"
                      style={{ backgroundColor: preset.swatches[0] }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/15"
                      style={{ backgroundColor: preset.swatches[1] }}
                    />
                  </span>
                  <span className="text-[10px] font-semibold leading-tight line-clamp-1 w-full">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Lighting & Shadows */}
      <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
        <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
          Iluminação & Sombras
        </span>

        <SliderField
          label="Intensidade de luz"
          value={value.lightIntensity}
          min={0.4}
          max={2.0}
          defaultValue={defaults.lightIntensity}
          onChange={(lightIntensity) => onPatch({ lightIntensity })}
        />

        {supportsShadowSteps && (
          <SliderField
            label="Bandas de sombra"
            value={value.shadowSteps}
            min={2}
            max={6}
            step={1}
            defaultValue={defaults.shadowSteps}
            onChange={(shadowSteps) => onPatch({ shadowSteps })}
          />
        )}

        {supportsShadowSoftness && (
          <SliderField
            label="Suavidade das bordas"
            value={value.shadowSoftness}
            min={0}
            max={1}
            defaultValue={defaults.shadowSoftness}
            onChange={(shadowSoftness) => onPatch({ shadowSoftness })}
          />
        )}

        {supportsShadowTint && (
          <>
            <ColorField
              label="Cor da sombra"
              value={value.shadowTint}
              onChange={(shadowTint) => onPatch({ shadowTint })}
            />
            <SliderField
              label="Intensidade da sombra"
              value={value.shadowTintStrength}
              min={0}
              max={1}
              defaultValue={defaults.shadowTintStrength}
              onChange={(shadowTintStrength) => onPatch({ shadowTintStrength })}
            />
          </>
        )}

        {supportsBrush && (
          <SliderField
            label="Força das pinceladas"
            value={value.brushStrength}
            min={0}
            max={1}
            defaultValue={defaults.brushStrength}
            onChange={(brushStrength) => onPatch({ brushStrength })}
          />
        )}

        <SliderField
          label="Brilho especular"
          value={value.specularStrength}
          min={0}
          max={1}
          defaultValue={defaults.specularStrength}
          onChange={(specularStrength) => onPatch({ specularStrength })}
        />

        {supportsAo && (
          <SliderField
            label="Ambient Occlusion"
            value={value.aoStrength}
            min={0}
            max={1}
            defaultValue={defaults.aoStrength}
            onChange={(aoStrength) => onPatch({ aoStrength })}
          />
        )}
      </div>

      {/* Rim Light */}
      {supportsRimLight && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Luz de contorno (Rim)
          </span>
          <SliderField
            label="Intensidade do contorno"
            value={value.rimStrength}
            min={0}
            max={1}
            defaultValue={defaults.rimStrength}
            onChange={(rimStrength) => onPatch({ rimStrength })}
          />
          <ColorField
            label="Cor do contorno (Rim)"
            value={value.rimColor}
            onChange={(rimColor) => onPatch({ rimColor })}
          />
        </div>
      )}

      {/* Outline */}
      <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
        <SwitchField
          label="Contorno (Outline)"
          checked={value.outlineEnabled}
          onChange={(outlineEnabled) => onPatch({ outlineEnabled })}
        />
        {value.outlineEnabled && (
          <>
            <SliderField
              label="Espessura do traço"
              value={value.outlineThickness}
              min={0.005}
              max={0.032}
              step={0.001}
              defaultValue={0.012}
              onChange={(outlineThickness) => onPatch({ outlineThickness })}
            />
            <ColorField
              label="Cor do traço"
              value={value.outlineColor}
              onChange={(outlineColor) => onPatch({ outlineColor })}
            />
          </>
        )}
      </div>

      {/* Color & Post-Finish */}
      {!isStandard && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Cor & Acabamento
          </span>
          <SliderField
            label="Saturação"
            value={value.saturation}
            min={0}
            max={2}
            defaultValue={defaults.saturation}
            onChange={(saturation) => onPatch({ saturation })}
          />
          <SliderField
            label="Contraste"
            value={value.contrast}
            min={0.5}
            max={1.8}
            defaultValue={defaults.contrast}
            onChange={(contrast) => onPatch({ contrast })}
          />
          {supportsOptionalPosterize && (
            <>
              <SliderField
                label="Posterização (0 = off)"
                value={value.posterize}
                min={0}
                max={16}
                step={1}
                defaultValue={0}
                onChange={(posterize) => onPatch({ posterize })}
              />
              <SliderField
                label="Dithering Bayer"
                value={value.dithering}
                min={0}
                max={1}
                defaultValue={0}
                onChange={(dithering) => onPatch({ dithering })}
              />
            </>
          )}
          <SliderField
            label="Granulação de filme"
            value={value.grain}
            min={0}
            max={0.6}
            defaultValue={defaults.grain}
            onChange={(grain) => onPatch({ grain })}
          />
        </div>
      )}

      {/* Pixel Art */}
      {isPixelArt && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Pixel Art
          </span>
          <SliderField
            label="Resolução dos pixels"
            value={value.virtualResolution}
            min={56}
            max={220}
            step={8}
            defaultValue={128}
            onChange={(virtualResolution) => onPatch({ virtualResolution })}
          />
          <SliderField
            label="Dithering Bayer"
            value={value.dithering}
            min={0}
            max={1}
            defaultValue={0.55}
            onChange={(dithering) => onPatch({ dithering })}
          />
          <SliderField
            label="Níveis de cor (Paleta)"
            value={value.posterize}
            min={3}
            max={16}
            step={1}
            defaultValue={10}
            onChange={(posterize) => onPatch({ posterize })}
          />
        </div>
      )}

      {/* Retro PS1 */}
      {isRetroPs1 && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Hardware Retro PS1
          </span>
          <SliderField
            label="Vertex Snapping"
            value={value.ps1VertexSnap}
            min={0.1}
            max={1}
            defaultValue={0.64}
            onChange={(ps1VertexSnap) => onPatch({ ps1VertexSnap })}
          />
          <SliderField
            label="Affine UV Mapping"
            value={value.ps1AffineWarp}
            min={0}
            max={1}
            defaultValue={0.85}
            onChange={(ps1AffineWarp) => onPatch({ ps1AffineWarp })}
          />
          <SliderField
            label="Tremor geométrico"
            value={value.ps1Jitter}
            min={0}
            max={1}
            defaultValue={0.08}
            onChange={(ps1Jitter) => onPatch({ ps1Jitter })}
          />
          <SliderField
            label="Dithering Bayer"
            value={value.dithering}
            min={0}
            max={1}
            defaultValue={0.88}
            onChange={(dithering) => onPatch({ dithering })}
          />
          <SliderField
            label="Quantização RGB"
            value={value.posterize}
            min={4}
            max={16}
            step={1}
            defaultValue={12}
            onChange={(posterize) => onPatch({ posterize })}
          />
        </div>
      )}
    </>
  );
};
