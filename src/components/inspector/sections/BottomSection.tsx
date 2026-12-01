import React from 'react';
import { BOTTOM_OPTIONS, PATTERN_OPTIONS } from '../../../core/catalog';
import { BottomClothingParams } from '../../../types/character';
import { ColorField, SliderField, SwitchField, ThumbnailGridField } from '../../InspectorControls';
import { SliceSectionProps } from '../types';
import { FabricDecalEditor } from './FabricDecalEditor';

interface BottomSectionProps extends SliceSectionProps<BottomClothingParams> {
  isOnePieceDressActive?: boolean;
  onePieceKind?: 'dress' | 'overall' | null;
  onSwitchToSeparateOutfit?: () => void;
}

export const BottomSection: React.FC<BottomSectionProps> = ({
  value,
  onPatch,
  isOnePieceDressActive = false,
  onePieceKind = null,
  onSwitchToSeparateOutfit,
}) => {
  const activeOnePiece = onePieceKind ?? (isOnePieceDressActive ? 'dress' : null);

  if (activeOnePiece) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] dark:border-[#272D38] bg-[#F8FAFC] dark:bg-[#181C24] p-3 space-y-2.5">
        <p className="text-[11.5px] text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
          {activeOnePiece === 'overall' ? (
            <>
              O personagem está usando um <strong className="text-[#0F766E] dark:text-[#5EEAD4]">macacão de peça única</strong>. A jardineira, as alças e a calça são modeladas juntas em <strong>Parte Superior</strong>.
            </>
          ) : (
            <>
              O personagem está usando um <strong className="text-[#0F766E] dark:text-[#5EEAD4]">vestido de peça única</strong>. A saia e o corpete são modelados juntos em <strong>Parte Superior</strong>.
            </>
          )}
        </p>
        {onSwitchToSeparateOutfit && (
          <button
            type="button"
            onClick={onSwitchToSeparateOutfit}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#0F766E] text-[#0F766E] dark:text-[#5EEAD4] text-[11px] font-semibold hover:bg-[#F0FDFA] dark:hover:bg-[#0F766E]/20 transition-colors"
          >
            Trocar para camiseta + peça inferior
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <ThumbnailGridField
        label="Peça inferior"
        kind="bottom"
        columns={3}
        accent={value.primaryColor}
        value={value.style}
        options={BOTTOM_OPTIONS}
        onChange={(style) => onPatch({ style })}
      />
      <ThumbnailGridField
        label="Padrão do tecido"
        kind="pattern"
        columns={4}
        accent={value.primaryColor}
        value={value.pattern}
        options={PATTERN_OPTIONS}
        onChange={(pattern) => onPatch({ pattern })}
      />
      <ColorField label="Cor principal" value={value.primaryColor} onChange={(primaryColor) => onPatch({ primaryColor })} />
      <ColorField label="Cor de barra / bolso" value={value.secondaryColor} onChange={(secondaryColor) => onPatch({ secondaryColor })} />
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
      <SliderField label="Comprimento" value={value.length} min={0.3} max={1} defaultValue={0.96} onChange={(length) => onPatch({ length })} />
      <SliderField label="Volume" value={value.volume} min={0.8} max={1.35} defaultValue={1} onChange={(volume) => onPatch({ volume })} />
      <SwitchField label="Detalhe de barra / punho" checked={value.cuffDetail} onChange={(cuffDetail) => onPatch({ cuffDetail })} />
    </>
  );
};
