import React from 'react';
import { SHADER_CATALOG } from '../../../core/catalog';
import { ShaderId } from '../../../types/character';
import { ColorField, SliderField, SwitchField } from '../../InspectorControls';
import { ShaderSectionProps } from '../types';

const SHADER_SWATCH: Record<ShaderId, { bg: string; dot: string; ring?: string }> = {
  standard: { bg: 'linear-gradient(135deg,#E2E8F0 0%,#94A3B8 100%)', dot: '#334155' },
  hand_painted: { bg: 'linear-gradient(135deg,#FDE68A 0%,#F59E0B 50%,#6D28D9 100%)', dot: '#FFFBEB' },
  toon: { bg: 'linear-gradient(135deg,#38BDF8 0%,#38BDF8 50%,#1D4ED8 50%,#1D4ED8 100%)', dot: '#FFFFFF' },
  cel: { bg: 'linear-gradient(135deg,#FB7185 0%,#FB7185 52%,#881337 52%,#881337 100%)', dot: '#FFF1F2', ring: '#111827' },
  flat: { bg: 'conic-gradient(from 45deg,#14B8A6 0deg 90deg,#0F766E 90deg 180deg,#5EEAD4 180deg 270deg,#115E59 270deg)', dot: '#CCFBF1' },
  unlit: { bg: '#2DD4BF', dot: '#0F766E' },
  clay: { bg: 'linear-gradient(135deg,#E5D9CD 0%,#A6978B 65%,#5B524D 100%)', dot: '#FAF5F0' },
  matcap: { bg: 'radial-gradient(circle at 32% 30%,#FFFFFF 0%,#D8C8B8 38%,#5E534D 78%,#241F21 100%)', dot: '#FFFFFF' },
  retro_ps1: { bg: 'repeating-conic-gradient(#64748B 0% 25%,#334155 0% 50%) 0/8px 8px', dot: '#FACC15' },
  retro_n64: { bg: 'linear-gradient(135deg,#93C5FD 0%,#86EFAC 55%,#FDE047 100%)', dot: '#1E3A8A' },
  pixelart: { bg: 'repeating-conic-gradient(#10B981 0% 25%,#065F46 0% 50%) 0/6px 6px', dot: '#A7F3D0' },
  outline: { bg: 'repeating-linear-gradient(45deg,#F8FAFC,#F8FAFC 3px,#1E293B 3px,#1E293B 4.5px)', dot: '#0F172A', ring: '#0F172A' },
  wireframe: { bg: 'linear-gradient(#CBD5E1 1px,transparent 1px),linear-gradient(90deg,#CBD5E1 1px,transparent 1px),#F1F5F9', dot: '#0F766E' },
};

export const ShaderSection: React.FC<ShaderSectionProps> = ({ value, onPatch, onChangeShader }) => {
  const active = value.activeShader;
  const activeShaderMeta = SHADER_CATALOG.find((shader) => shader.id === active);

  const isStandard = active === 'standard';
  const isUnlit = active === 'unlit';
  const isWireframe = active === 'wireframe';
  const supportsShadowSteps = active === 'toon' || active === 'cel' || active === 'pixelart';
  const supportsSpecular =
    active === 'hand_painted' || active === 'toon' || active === 'cel' || active === 'flat' || active === 'outline' || active === 'pixelart';
  const supportsOutline = active !== 'wireframe';
  const supportsDither = active === 'pixelart' || active === 'retro_ps1' || active === 'retro_n64';

  return (
    <>
      <div className="space-y-1.5">
        <span className="block text-[11px] font-semibold tracking-tight text-[#475569] dark:text-[#94A3B8]">
          Modo de renderização
        </span>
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
                    backgroundSize: shader.id === 'wireframe' ? '6px 6px' : undefined,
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

      {!isStandard && !isUnlit && !isWireframe && (
        <SliderField label="Intensidade de luz" value={value.lightIntensity} min={0.4} max={2.0} defaultValue={1.15} onChange={(lightIntensity) => onPatch({ lightIntensity })} />
      )}

      {supportsShadowSteps && (
        <SliderField label="Bandas de sombra" value={value.shadowSteps} min={2} max={6} step={1} defaultValue={3} onChange={(shadowSteps) => onPatch({ shadowSteps })} />
      )}

      {supportsSpecular && (
        <SliderField label="Brilho especular" value={value.specularStrength} min={0} max={1} defaultValue={0.25} onChange={(specularStrength) => onPatch({ specularStrength })} />
      )}

      {!isStandard && !isUnlit && !isWireframe && (
        <SliderField label="Ambient Occlusion" value={value.aoStrength} min={0} max={1} defaultValue={0.35} onChange={(aoStrength) => onPatch({ aoStrength })} />
      )}

      {!isStandard && !isWireframe && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Ajuste de cor
          </span>
          <SliderField label="Saturação" value={value.saturation} min={0} max={2} defaultValue={1.08} onChange={(saturation) => onPatch({ saturation })} />
          <SliderField label="Contraste" value={value.contrast} min={0.5} max={1.8} defaultValue={1.04} onChange={(contrast) => onPatch({ contrast })} />
          <SliderField label="Granulação de filme" value={value.grain} min={0} max={0.6} defaultValue={0} onChange={(grain) => onPatch({ grain })} />
        </div>
      )}

      {supportsOutline && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <SwitchField label="Contorno (Outline)" checked={value.outlineEnabled} onChange={(outlineEnabled) => onPatch({ outlineEnabled })} />
          {(value.outlineEnabled || active === 'outline') && (
            <>
              <SliderField label="Espessura contorno" value={value.outlineThickness} min={0.005} max={0.032} step={0.001} defaultValue={0.014} onChange={(outlineThickness) => onPatch({ outlineThickness })} />
              <ColorField label="Cor da tinta / contorno" value={value.outlineColor} onChange={(outlineColor) => onPatch({ outlineColor })} />
            </>
          )}
        </div>
      )}

      {active === 'pixelart' && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Pixel Art
          </span>
          <SliderField label="Resolução dos pixels" value={value.virtualResolution} min={56} max={220} step={8} defaultValue={128} onChange={(virtualResolution) => onPatch({ virtualResolution })} />
          <SliderField label="Dithering Bayer" value={value.dithering} min={0} max={1} defaultValue={0.45} onChange={(dithering) => onPatch({ dithering })} />
          <SliderField label="Níveis de cor (Paleta)" value={value.posterize} min={3} max={16} step={1} defaultValue={10} onChange={(posterize) => onPatch({ posterize })} />
        </div>
      )}

      {active === 'retro_ps1' && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Hardware Retro PS1
          </span>
          <SliderField label="Vertex Snapping" value={value.ps1VertexSnap} min={0.1} max={1} defaultValue={0.55} onChange={(ps1VertexSnap) => onPatch({ ps1VertexSnap })} />
          <SliderField label="Affine UV Mapping" value={value.ps1AffineWarp} min={0} max={1} defaultValue={0.45} onChange={(ps1AffineWarp) => onPatch({ ps1AffineWarp })} />
          <SliderField label="Tremor geométrico" value={value.ps1Jitter} min={0} max={1} defaultValue={0.15} onChange={(ps1Jitter) => onPatch({ ps1Jitter })} />
          <SliderField label="Dithering Bayer" value={value.dithering} min={0} max={1} defaultValue={0.55} onChange={(dithering) => onPatch({ dithering })} />
          <SliderField label="Quantização RGB" value={value.posterize} min={4} max={16} step={1} defaultValue={10} onChange={(posterize) => onPatch({ posterize })} />
        </div>
      )}

      {supportsDither && active === 'retro_n64' && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Hardware Retro N64
          </span>
          <SliderField label="Dithering suave" value={value.dithering} min={0} max={0.5} defaultValue={0.1} onChange={(dithering) => onPatch({ dithering })} />
        </div>
      )}
    </>
  );
};
