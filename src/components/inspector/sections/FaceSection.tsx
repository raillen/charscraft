import React from 'react';
import { FaceDetailsParams } from '../../../types/character';
import { ColorField, SegmentedField, SliderField } from '../../InspectorControls';
import { SliceSectionProps } from '../types';

interface FaceSectionProps extends SliceSectionProps<FaceDetailsParams> {
  isChild?: boolean;
}

const SCAR_OPTIONS: Array<{ id: FaceDetailsParams['scar']; label: string }> = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'eye_slash', label: 'Olho' },
  { id: 'cheek_cross', label: 'Cruz' },
  { id: 'nose_bridge', label: 'Nariz' },
  { id: 'chin_nick', label: 'Queixo' },
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'lip_cut', label: 'Lábio' },
  { id: 'temple', label: 'Têmpora' },
  { id: 'cleft', label: 'Sinal' },
];

const MAKEUP_OPTIONS: Array<{ id: FaceDetailsParams['makeup']; label: string }> = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'blush', label: 'Blush' },
  { id: 'eyeliner', label: 'Delineador' },
  { id: 'lipstick', label: 'Batom' },
  { id: 'warrior_paint', label: 'Tribal' },
  { id: 'cyber_lines', label: 'Tech' },
  { id: 'star_cheek', label: 'Bochecha' },
  { id: 'glitter', label: 'Glitter' },
  { id: 'star_eye', label: 'Estrela' },
  { id: 'half_mask', label: 'Máscara' },
];

const FACIAL_HAIR_OPTIONS: Array<{ id: FaceDetailsParams['facialHair']; label: string }> = [
  { id: 'none', label: 'Nenhum' },
  { id: 'stubble', label: 'Por fazer' },
  { id: 'mustache', label: 'Bigode' },
  { id: 'handlebar', label: 'Curvado' },
  { id: 'soul_patch', label: 'Soul Patch' },
  { id: 'chinstrap', label: 'Chinstrap' },
  { id: 'van_dyke', label: 'Van Dyke' },
  { id: 'sideburns', label: 'Costeletas' },
  { id: 'goatee', label: 'Cavanhaque' },
  { id: 'full_beard', label: 'Cheia' },
  { id: 'long_beard', label: 'Longa' },
];

function SelectorChips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; label: string }>;
  onChange: (next: T) => void;
}) {
  return (
    <div className="space-y-1.5 pt-1">
      <span className="block text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
        {label}
      </span>
      <div className="grid grid-cols-3 gap-1">
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              aria-pressed={active}
              className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-medium truncate transition-colors ${
                active
                  ? 'border-[#0F766E] dark:border-[#14B8A6] bg-[#F0FDFA] dark:bg-[#0F766E]/20 text-[#0F766E] dark:text-[#5EEAD4] font-semibold'
                  : 'border-[#E2E8F0] dark:border-[#272D38] bg-white dark:bg-[#191D25] text-[#475569] dark:text-[#CBD5E1] hover:border-[#CBD5E1] dark:hover:border-[#3A4354]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const FaceSection: React.FC<FaceSectionProps> = ({ value, onPatch, isChild = false }) => (
  <div className="space-y-2.5">
    <SegmentedField
      label="Técnica facial"
      value={value.technique}
      options={[
        { id: 'auto', label: 'Auto' },
        { id: 'texture', label: 'Textura' },
        { id: 'hybrid', label: 'Híbrida' },
        { id: 'geometry', label: '3D' },
      ]}
      onChange={(technique) => onPatch({ technique })}
    />
    <SliderField label="Sardas" value={value.freckles} min={0} max={1} defaultValue={0.25} onChange={(freckles) => onPatch({ freckles })} />
    <SliderField label="Densidade das sardas" value={value.freckleDensity} min={0.4} max={1.6} defaultValue={1} onChange={(freckleDensity) => onPatch({ freckleDensity })} />

    <SelectorChips
      label="Cicatrizes"
      value={value.scar}
      options={SCAR_OPTIONS}
      onChange={(scar) => onPatch({ scar })}
    />
    {value.scar !== 'none' && (
      <SliderField label="Intensidade da cicatriz" value={value.scarIntensity} min={0} max={1} defaultValue={0.7} onChange={(scarIntensity) => onPatch({ scarIntensity })} />
    )}

    <SelectorChips
      label="Maquiagem / Pintura"
      value={value.makeup}
      options={MAKEUP_OPTIONS}
      onChange={(makeup) => onPatch({ makeup })}
    />
    {value.makeup !== 'none' && (
      <>
        <SliderField label="Intensidade da maquiagem" value={value.makeupIntensity} min={0} max={1} defaultValue={0.7} onChange={(makeupIntensity) => onPatch({ makeupIntensity })} />
        <ColorField label="Cor da maquiagem" value={value.makeupColor} onChange={(makeupColor) => onPatch({ makeupColor })} />
      </>
    )}

    {!isChild && (
      <>
        <SelectorChips
          label="Barba e bigode"
          value={value.facialHair}
          options={FACIAL_HAIR_OPTIONS}
          onChange={(facialHair) => onPatch({ facialHair })}
        />
        {value.facialHair !== 'none' && (
          <ColorField label="Cor da barba" value={value.facialHairColor} onChange={(facialHairColor) => onPatch({ facialHairColor })} />
        )}
      </>
    )}
  </div>
);
