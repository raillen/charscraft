import React from 'react';
import { HEAD_SHAPES } from '../../../core/headProfiles';
import { HeadParams } from '../../../types/character';
import { SliderField } from '../../InspectorControls';
import { SliceSectionProps } from '../types';

const NOSE_OPTIONS: Array<{ id: HeadParams['noseStyle']; label: string }> = [
  { id: 'button', label: 'Botão' },
  { id: 'straight', label: 'Reto' },
  { id: 'pointed', label: 'Pontudo' },
  { id: 'wide', label: 'Largo' },
  { id: 'flat', label: 'Plano' },
  { id: 'none', label: 'Nenhum' },
];

const EAR_OPTIONS: Array<{ id: HeadParams['earStyle']; label: string }> = [
  { id: 'normal', label: 'Clássica' },
  { id: 'round', label: 'Redonda' },
  { id: 'pointed', label: 'Elfo' },
  { id: 'large', label: 'Cartoon' },
  { id: 'minimal', label: 'Discreta' },
];

interface ChipGridProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; label: string }>;
  columns?: 2 | 3;
  onChange: (id: T) => void;
}

function ChipGrid<T extends string>({
  label,
  value,
  options,
  columns = 3,
  onChange,
}: ChipGridProps<T>) {
  return (
    <div className="space-y-1.5">
      <span className="block text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
        {label}
      </span>
      <div className={`grid ${columns === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-1`}>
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

const GroupTitle: React.FC<{ title: string }> = ({ title }) => (
  <div className="pt-2.5 first:pt-0 border-t first:border-t-0 border-[#ECEEF2] dark:border-[#222730]">
    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
      {title}
    </span>
  </div>
);

export const HeadSection: React.FC<SliceSectionProps<HeadParams>> = ({ value, onPatch }) => (
  <div className="space-y-2.5">
    <GroupTitle title="Formato e crânio" />
    <ChipGrid
      label="Formato da cabeça"
      value={value.headShape}
      options={HEAD_SHAPES}
      columns={3}
      onChange={(headShape) => onPatch({ headShape })}
    />
    <SliderField label="Altura da cabeça" value={value.faceHeight} min={0.86} max={1.16} defaultValue={1} onChange={(faceHeight) => onPatch({ faceHeight })} />
    <SliderField label="Largura da testa" value={value.foreheadWidth} min={0.82} max={1.2} defaultValue={1} onChange={(foreheadWidth) => onPatch({ foreheadWidth })} />
    <SliderField label="Largura do rosto" value={value.faceWidth} min={0.8} max={1.2} defaultValue={1} onChange={(faceWidth) => onPatch({ faceWidth })} />
    <SliderField label="Profundidade facial" value={value.faceDepth} min={0.85} max={1.15} defaultValue={1} onChange={(faceDepth) => onPatch({ faceDepth })} />

    <GroupTitle title="Mandíbula e bochechas" />
    <SliderField label="Largura da mandíbula" value={value.jawWidth} min={0.7} max={1.25} defaultValue={0.92} onChange={(jawWidth) => onPatch({ jawWidth })} />
    <SliderField label="Definição da mandíbula" value={value.jawAngle} min={0} max={1} defaultValue={0.5} onChange={(jawAngle) => onPatch({ jawAngle })} />
    <SliderField label="Largura do queixo" value={value.chinWidth} min={0.72} max={1.26} defaultValue={1} onChange={(chinWidth) => onPatch({ chinWidth })} />
    <SliderField label="Projeção do queixo" value={value.chinProjection} min={0} max={1} defaultValue={0.5} onChange={(chinProjection) => onPatch({ chinProjection })} />
    <SliderField label="Comprimento do queixo" value={value.chinLength} min={0.75} max={1.25} defaultValue={0.98} onChange={(chinLength) => onPatch({ chinLength })} />
    <SliderField label="Bochechas" value={value.cheekFullness} min={0} max={1} defaultValue={0.45} onChange={(cheekFullness) => onPatch({ cheekFullness })} />
    <SliderField label="Maçãs do rosto" value={value.cheekbone} min={0} max={1} defaultValue={0.45} onChange={(cheekbone) => onPatch({ cheekbone })} />
    <SliderField label="Relevo das sobrancelhas" value={value.browProminence} min={0} max={1} defaultValue={0.45} onChange={(browProminence) => onPatch({ browProminence })} />
    <SliderField label="Profundidade das órbitas" value={value.eyeSocketDepth} min={0} max={1} defaultValue={0.5} onChange={(eyeSocketDepth) => onPatch({ eyeSocketDepth })} />
    <SliderField label="Filtro labial" value={value.philtrum} min={0} max={1} defaultValue={0.45} onChange={(philtrum) => onPatch({ philtrum })} />

    <GroupTitle title="Nariz" />
    <ChipGrid
      label="Estilo do nariz"
      value={value.noseStyle}
      options={NOSE_OPTIONS}
      columns={3}
      onChange={(noseStyle) => onPatch({ noseStyle })}
    />
    <SliderField label="Relevo da ponte nasal" value={value.noseBridge} min={0} max={1} defaultValue={0.5} onChange={(noseBridge) => onPatch({ noseBridge })} />
    <SliderField label="Largura do nariz" value={value.noseWidth} min={0.72} max={1.34} defaultValue={1} onChange={(noseWidth) => onPatch({ noseWidth })} />
    <SliderField label="Projeção do nariz" value={value.noseProjection} min={0.6} max={1.45} defaultValue={1} onChange={(noseProjection) => onPatch({ noseProjection })} />
    <SliderField label="Tamanho do nariz" value={value.noseSize} min={0.6} max={1.4} defaultValue={1} onChange={(noseSize) => onPatch({ noseSize })} />

    <GroupTitle title="Orelhas" />
    <ChipGrid
      label="Estilo das orelhas"
      value={value.earStyle}
      options={EAR_OPTIONS}
      columns={3}
      onChange={(earStyle) => onPatch({ earStyle })}
    />
    <SliderField label="Tamanho das orelhas" value={value.earSize} min={0.6} max={1.4} defaultValue={1} onChange={(earSize) => onPatch({ earSize })} />
    <SliderField label="Inclinação das orelhas" value={value.earTilt} min={-15} max={15} step={1} unit="°" defaultValue={0} onChange={(earTilt) => onPatch({ earTilt })} />
    <SliderField label="Projeção das orelhas" value={value.earForward} min={-1} max={1} defaultValue={0} onChange={(earForward) => onPatch({ earForward })} />
  </div>
);
