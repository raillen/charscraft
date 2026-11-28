import React from 'react';
import { FaceDetailsParams } from '../../../types/character';
import { ColorField, SegmentedField, SelectField, SliderField } from '../../InspectorControls';
import { SliceSectionProps } from '../types';

export const FaceSection: React.FC<SliceSectionProps<FaceDetailsParams>> = ({ value, onPatch }) => (
  <>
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
    <SelectField
      label="Cicatrizes"
      value={value.scar}
      options={[
        { id: 'none', label: 'Nenhuma' },
        { id: 'eye_slash', label: 'Corte no Olho' },
        { id: 'cheek_cross', label: 'Cruz na Bochecha' },
        { id: 'nose_bridge', label: 'Ponte do Nariz' },
        { id: 'chin_nick', label: 'Queixo' },
      ]}
      onChange={(scar) => onPatch({ scar })}
    />
    <SelectField
      label="Maquiagem / Pintura"
      value={value.makeup}
      options={[
        { id: 'none', label: 'Nenhuma' },
        { id: 'blush', label: 'Blush Suave' },
        { id: 'eyeliner', label: 'Delineador' },
        { id: 'lipstick', label: 'Batom' },
        { id: 'warrior_paint', label: 'Pintura Tribal' },
        { id: 'cyber_lines', label: 'Linhas Tech' },
        { id: 'star_cheek', label: 'Marca Bochecha' },
      ]}
      onChange={(makeup) => onPatch({ makeup })}
    />
    <ColorField label="Cor da maquiagem" value={value.makeupColor} onChange={(makeupColor) => onPatch({ makeupColor })} />
    <SelectField
      label="Barba e bigode"
      value={value.facialHair}
      options={[
        { id: 'none', label: 'Nenhum' },
        { id: 'stubble', label: 'Barba por fazer' },
        { id: 'mustache', label: 'Bigode' },
        { id: 'handlebar', label: 'Bigode Curvado' },
        { id: 'goatee', label: 'Cavanhaque' },
        { id: 'full_beard', label: 'Barba Cheia' },
        { id: 'long_beard', label: 'Barba Longa' },
      ]}
      onChange={(facialHair) => onPatch({ facialHair })}
    />
    <ColorField label="Cor da barba" value={value.facialHairColor} onChange={(facialHairColor) => onPatch({ facialHairColor })} />
  </>
);
