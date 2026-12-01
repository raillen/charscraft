import React from 'react';
import { PATTERN_OPTIONS, TOP_OPTIONS } from '../../../core/catalog';
import { TopClothingParams } from '../../../types/character';
import { ColorField, SliderField, SwitchField, ThumbnailGridField } from '../../InspectorControls';
import { LockProps, SliceSectionProps } from '../types';
import { FabricDecalEditor } from './FabricDecalEditor';

interface TopSectionProps extends SliceSectionProps<TopClothingParams>, LockProps {}

export const TopSection: React.FC<TopSectionProps> = ({ value, onPatch, locks, onToggleLock }) => {
  const isDress = value.style === 'dress' || value.style === 'dress_long';
  const isOverall = value.style === 'overall_top';
  const isOnePiece = isDress || isOverall;

  return (
    <>
      <ThumbnailGridField
        label="Peça superior / Peça única"
        kind="top"
        columns={3}
        accent={value.primaryColor}
        value={value.style}
        options={TOP_OPTIONS}
        onChange={(style) => onPatch({ style })}
      />
      {isOnePiece && (
        <div className="rounded-lg border border-[#0F766E]/25 bg-[#F0FDFA] dark:bg-[#0F766E]/15 px-2.5 py-2 text-[11px] text-[#0F766E] dark:text-[#5EEAD4]">
          {isOverall
            ? 'Macacão contínuo de peça única ativo (peitoral, alças, cintura e calça unificados sem emendas).'
            : 'Vestido contínuo de peça única ativo (corpete + saia unificados sem emendas).'}
        </div>
      )}
      <ThumbnailGridField
        label="Tecido / Estampa"
        kind="pattern"
        columns={4}
        accent={value.primaryColor}
        value={value.pattern}
        options={PATTERN_OPTIONS}
        onChange={(pattern) => onPatch({ pattern })}
      />
      <ColorField
        label="Cor principal"
        value={value.primaryColor}
        locked={Boolean(locks['top.primaryColor'])}
        onToggleLock={() => onToggleLock('top.primaryColor')}
        onChange={(primaryColor) => onPatch({ primaryColor })}
      />
      <ColorField label={isOverall ? 'Cor da camiseta interna' : 'Cor secundária'} value={value.secondaryColor} onChange={(secondaryColor) => onPatch({ secondaryColor })} />
      <ColorField label={isOverall ? 'Cor das fivelas / botões' : 'Cor de detalhe / faixa'} value={value.accentColor} onChange={(accentColor) => onPatch({ accentColor })} />
      <SliderField
        label="Escala da estampa"
        value={value.patternScale}
        min={0.5}
        max={4}
        step={0.25}
        defaultValue={1}
        onChange={(patternScale) => onPatch({ patternScale })}
      />
      <FabricDecalEditor decals={value.decals} onChange={(decals) => onPatch({ decals })} />
      <SliderField label="Comprimento manga" value={value.sleeveLength} min={0} max={1} defaultValue={0.92} onChange={(sleeveLength) => onPatch({ sleeveLength })} />
      <SliderField label={isDress ? 'Volume da saia' : 'Caimento / Volume'} value={value.fit} min={0} max={1} defaultValue={0.45} onChange={(fit) => onPatch({ fit })} />
      <SliderField label="Rugosidade tecido" value={value.materialRoughness} min={0.1} max={1} defaultValue={0.72} onChange={(materialRoughness) => onPatch({ materialRoughness })} />
      <SliderField label="Metálico" value={value.materialMetalness} min={0} max={1} defaultValue={0.05} onChange={(materialMetalness) => onPatch({ materialMetalness })} />
      <SwitchField label={isDress ? 'Faixa na cintura' : 'Detalhe de gola'} checked={value.collarDetail} onChange={(collarDetail) => onPatch({ collarDetail })} />
      {!isDress && (
        <>
          <SwitchField label="Bolso frontal" checked={value.pocketDetail} onChange={(pocketDetail) => onPatch({ pocketDetail })} />
          {!isOverall && (
            <SwitchField
              label="Por dentro da calça"
              description="A peça de baixo sobrepõe a barra na cintura."
              checked={value.tucked}
              onChange={(tucked) => onPatch({ tucked })}
            />
          )}
        </>
      )}
    </>
  );
};
