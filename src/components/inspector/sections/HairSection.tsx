import React from 'react';
import { HAIR_OPTIONS } from '../../../core/catalog';
import { HairParams } from '../../../types/character';
import { ColorField, SegmentedField, SelectField, SliderField, ThumbnailGridField } from '../../InspectorControls';
import { SliceSectionProps } from '../types';

export const HairSection: React.FC<SliceSectionProps<HairParams>> = ({ value, onPatch }) => (
  <>
    <ThumbnailGridField
      label="Penteado 3D"
      kind="hair"
      columns={3}
      value={value.style}
      options={HAIR_OPTIONS}
      onChange={(style) => onPatch({ style })}
    />
    <SegmentedField
      label="Textura"
      value={value.texture}
      options={[
        { id: 'straight', label: 'Liso' },
        { id: 'wavy', label: 'Ondulado' },
        { id: 'curly', label: 'Cacheado' },
        { id: 'coily', label: 'Crespo' },
      ]}
      onChange={(texture) => onPatch({ texture })}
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
      ]}
      onChange={(bangs) => onPatch({ bangs })}
    />
    <SliderField label="Comprimento" value={value.length} min={0.6} max={1.4} defaultValue={1} onChange={(length) => onPatch({ length })} />
    <SliderField label="Volume" value={value.volume} min={0.7} max={1.4} defaultValue={1.05} onChange={(volume) => onPatch({ volume })} />
    <SliderField label="Divisão lateral" value={value.sidePart} min={-1} max={1} defaultValue={0.35} onChange={(sidePart) => onPatch({ sidePart })} />
    <ColorField label="Cor primária" value={value.primaryColor} onChange={(primaryColor) => onPatch({ primaryColor })} />
    <ColorField label="Cor das mechas" value={value.secondaryColor} onChange={(secondaryColor) => onPatch({ secondaryColor })} />
    <SliderField label="Intensidade das mechas" value={value.highlights} min={0} max={1} defaultValue={0.35} onChange={(highlights) => onPatch({ highlights })} />
  </>
);
