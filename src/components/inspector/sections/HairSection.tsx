import React, { useState } from 'react';
import { Eraser, PaintBrush, Trash } from '@phosphor-icons/react';
import {
  HAIR_BRUSH_SWATCHES,
  HAIR_COLOR_PATTERN_OPTIONS,
  HAIR_COLOR_PRESETS,
  HAIR_COLOR_ZONES,
  HAIR_OPTIONS,
  HAIR_STREAK_PLACEMENT_OPTIONS,
  HAIR_STYLE_TEXTURE_PRESETS,
  HAIR_TEXTURE_CONTROLS,
} from '../../../core/catalog';
import { HairColorZoneId, HairParams, HairTextureType } from '../../../types/character';
import { ColorField, SegmentedField, SelectField, SliderField, ThumbnailGridField } from '../../InspectorControls';
import { SliceSectionProps } from '../types';

export const HairSection: React.FC<SliceSectionProps<HairParams>> = ({ value, onPatch }) => {
  const [brushColor, setBrushColor] = useState<string>('#E04F5F');
  const [eraserMode, setEraserMode] = useState<boolean>(false);

  const zoneColors = value.zoneColors ?? {};
  const paintedCount = Object.keys(zoneColors).length;

  const handleZoneClick = (zoneId: HairColorZoneId) => {
    const next = { ...zoneColors };
    if (eraserMode || next[zoneId]?.toLowerCase() === brushColor.toLowerCase()) {
      delete next[zoneId];
    } else {
      next[zoneId] = brushColor;
    }
    onPatch({ zoneColors: next });
  };

  const handleClearZones = () => {
    if (paintedCount === 0) return;
    onPatch({ zoneColors: {} });
  };

  return (
    <>
      <ThumbnailGridField
        label="Penteado 3D"
        kind="hair"
        columns={3}
        value={value.style}
        options={HAIR_OPTIONS}
        onChange={(style) => onPatch({ style, ...HAIR_STYLE_TEXTURE_PRESETS[style] })}
      />
      <SegmentedField
        label="Textura base"
        value={value.texture}
        options={[
          { id: 'straight', label: 'Liso' },
          { id: 'wavy', label: 'Ondulado' },
          { id: 'curly', label: 'Cacheado' },
          { id: 'coily', label: 'Crespo' },
        ]}
        onChange={(texture) => onPatch({ texture, ...HAIR_TEXTURE_CONTROLS[texture as HairTextureType] })}
      />
      <SelectField
        label="Franja"
        value={value.bangs}
        options={[
          { id: 'none', label: 'Sem franja' },
          { id: 'straight', label: 'Reta' },
          { id: 'side_swept', label: 'Lateral' },
          { id: 'curtain', label: 'Cortina' },
          { id: 'spiky', label: 'Repicada' },
          { id: 'blunt', label: 'Reta Cheia' },
          { id: 'micro', label: 'Microfranja' },
          { id: 'parted', label: 'Dividida' },
          { id: 'wispy', label: 'Leve / Wispy' },
        ]}
        onChange={(bangs) => onPatch({ bangs })}
      />

      <div className="pt-1 space-y-2">
        <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">Estrutura das fibras</span>
        <SliderField label="Ondulação" value={value.waveAmount} min={0} max={1} defaultValue={0.62} onChange={(waveAmount) => onPatch({ waveAmount })} />
        <SliderField label="Encaracolamento" value={value.curlAmount} min={0} max={1} defaultValue={0.04} onChange={(curlAmount) => onPatch({ curlAmount })} />
        <SliderField label="Espessura dos fios" value={value.strandThickness} min={0.6} max={1.5} defaultValue={1} onChange={(strandThickness) => onPatch({ strandThickness })} />
        <SliderField label="Densidade de mechas" value={value.strandDensity} min={0.6} max={1.5} defaultValue={1} onChange={(strandDensity) => onPatch({ strandDensity })} />
      </div>

      <div className="pt-1 space-y-2">
        <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">Franja e silhueta</span>
        <SliderField label="Comprimento da franja" value={value.bangsLength} min={0} max={1} defaultValue={0.62} onChange={(bangsLength) => onPatch({ bangsLength })} />
        <SliderField label="Direção da franja" value={value.bangsSweep} min={-1} max={1} defaultValue={0.35} onChange={(bangsSweep) => onPatch({ bangsSweep })} />
        <SliderField label="Fios soltos" value={value.flyaways} min={0} max={1} defaultValue={0.25} onChange={(flyaways) => onPatch({ flyaways })} />
        <SliderField label="Comprimento" value={value.length} min={0.6} max={1.4} defaultValue={1} onChange={(length) => onPatch({ length })} />
        <SliderField label="Volume" value={value.volume} min={0.7} max={1.4} defaultValue={1.05} onChange={(volume) => onPatch({ volume })} />
        <SliderField label="Divisão lateral" value={value.sidePart} min={-1} max={1} defaultValue={0.35} onChange={(sidePart) => onPatch({ sidePart })} />
      </div>

      <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5">
        <span className="block text-[11.5px] font-semibold text-[#1E293B] dark:text-[#F1F5F9]">
          Coloração multicolorida
        </span>

        <div className="space-y-1.5">
          <span className="block text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
            Paletas rápidas
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {HAIR_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-label={`Aplicar paleta ${preset.label}`}
                onClick={() => onPatch(preset.patch)}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] hover:border-[#3B82F6] dark:hover:border-[#60A5FA] text-left transition-colors"
              >
                <span className="flex items-center -space-x-1 shrink-0">
                  {preset.swatches.filter(Boolean).map((swatch, idx) => (
                    <span
                      key={idx}
                      className="w-3 h-3 rounded-full border border-white dark:border-[#0F172A]"
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </span>
                <span className="text-[10.5px] font-medium text-[#334155] dark:text-[#E2E8F0] truncate">
                  {preset.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        <SelectField
          label="Padrão de coloração"
          value={value.colorPattern}
          options={HAIR_COLOR_PATTERN_OPTIONS}
          onChange={(colorPattern) => onPatch({ colorPattern })}
        />

        <div className="space-y-2">
          <ColorField label="Cor primária" value={value.primaryColor} onChange={(primaryColor) => onPatch({ primaryColor })} />
          <ColorField label="Cor secundária / mechas" value={value.secondaryColor} onChange={(secondaryColor) => onPatch({ secondaryColor })} />
          {value.colorPattern !== 'solid' && (
            <ColorField label="Cor terciária / pontas" value={value.tertiaryColor} onChange={(tertiaryColor) => onPatch({ tertiaryColor })} />
          )}
          <ColorField label="Cor da raiz" value={value.rootColor} onChange={(rootColor) => onPatch({ rootColor })} />
          <SliderField label="Sombra da raiz" value={value.rootShadow} min={0} max={1} defaultValue={0.35} onChange={(rootShadow) => onPatch({ rootShadow })} />
          <ColorField label="Cor do elástico / laço" value={value.tieColor} onChange={(tieColor) => onPatch({ tieColor })} />
        </div>

        <div className="space-y-2 pt-0.5">
          <SliderField label="Intensidade das mechas" value={value.highlights} min={0} max={1} defaultValue={0.35} onChange={(highlights) => onPatch({ highlights })} />
          <SliderField label="Degradê raiz→ponta" value={value.gradient} min={0} max={1} defaultValue={0.35} onChange={(gradient) => onPatch({ gradient })} />
          <SliderField label="Altura do degradê" value={value.gradientBalance} min={0.15} max={0.85} defaultValue={0.5} onChange={(gradientBalance) => onPatch({ gradientBalance })} />
          {value.colorPattern === 'split' && (
            <SliderField label="Posição da divisão" value={value.splitBalance} min={-0.5} max={0.5} defaultValue={0} onChange={(splitBalance) => onPatch({ splitBalance })} />
          )}
          <ColorField label="Cor do reflexo (mechas)" value={value.streakColor} onChange={(streakColor) => onPatch({ streakColor })} />
          <SliderField label="Quantidade de reflexo" value={value.streakAmount} min={0} max={1} defaultValue={0} onChange={(streakAmount) => onPatch({ streakAmount })} />
          <SelectField
            label="Posição dos reflexos"
            value={value.streakPlacement}
            options={HAIR_STREAK_PLACEMENT_OPTIONS}
            onChange={(streakPlacement) => onPatch({ streakPlacement })}
          />
        </div>
      </div>

      <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E293B] dark:text-[#F1F5F9]">
            <PaintBrush size={13} weight="bold" />
            Pintar mechas por região
          </span>
          {paintedCount > 0 && (
            <button
              type="button"
              onClick={handleClearZones}
              aria-label="Limpar todas as mechas pintadas"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#450A0A]/50 transition-colors"
            >
              <Trash size={11} />
              Limpar ({paintedCount})
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex-1">
            <ColorField
              label="Cor do pincel"
              value={brushColor}
              onChange={(color) => {
                setBrushColor(color);
                setEraserMode(false);
              }}
            />
          </div>
          <button
            type="button"
            aria-label="Modo borracha para apagar região"
            aria-pressed={eraserMode}
            onClick={() => setEraserMode((prev) => !prev)}
            className={`mt-4 flex items-center gap-1 px-2 py-1.5 rounded-md border text-[10.5px] font-medium transition-colors ${
              eraserMode
                ? 'border-[#EF4444] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#F87171] dark:bg-[#450A0A]/40 dark:text-[#FCA5A5]'
                : 'border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#475569] dark:text-[#CBD5E1] hover:border-[#94A3B8]'
            }`}
          >
            <Eraser size={12} />
            Apagar
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {HAIR_BRUSH_SWATCHES.map((swatch) => {
            const active = !eraserMode && brushColor.toLowerCase() === swatch.toLowerCase();
            return (
              <button
                key={swatch}
                type="button"
                aria-label={`Selecionar cor do pincel ${swatch}`}
                aria-pressed={active}
                onClick={() => {
                  setBrushColor(swatch);
                  setEraserMode(false);
                }}
                className={`w-5 h-5 rounded-full border transition-transform ${
                  active
                    ? 'scale-110 ring-2 ring-[#3B82F6] border-white dark:border-[#0F172A]'
                    : 'border-[#CBD5E1] dark:border-[#475569] hover:scale-105'
                }`}
                style={{ backgroundColor: swatch }}
              />
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {HAIR_COLOR_ZONES.map((zone) => {
            const painted = zoneColors[zone.id];
            return (
              <button
                key={zone.id}
                type="button"
                data-zone-id={zone.id}
                aria-label={`Pintar região ${zone.label}`}
                aria-pressed={Boolean(painted)}
                onClick={() => handleZoneClick(zone.id)}
                className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md border text-left transition-colors ${
                  painted
                    ? 'border-[#3B82F6] bg-[#EFF6FF] dark:border-[#60A5FA] dark:bg-[#1E3A8A]/25'
                    : 'border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:border-[#94A3B8] dark:hover:border-[#64748B]'
                }`}
              >
                <span className="text-[10.5px] font-medium text-[#334155] dark:text-[#E2E8F0] truncate">
                  {zone.shortLabel}
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full shrink-0 border ${
                    painted
                      ? 'border-white dark:border-[#0F172A] shadow-xs'
                      : 'border-dashed border-[#94A3B8] dark:border-[#64748B] bg-transparent'
                  }`}
                  style={painted ? { backgroundColor: painted } : undefined}
                />
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};
