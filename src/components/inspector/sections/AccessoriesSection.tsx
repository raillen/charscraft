import React from 'react';
import {
  BACK_ACCESSORY_OPTIONS,
  BELT_OPTIONS,
  EARRING_OPTIONS,
  EYEWEAR_OPTIONS,
  FACEWEAR_OPTIONS,
  HAND_ACCESSORY_OPTIONS,
  HEADWEAR_OPTIONS,
  NECKWEAR_OPTIONS,
  CatalogOption,
} from '../../../core/catalog';
import { AccessoriesParams } from '../../../types/character';
import { ColorField, ThumbnailGridField } from '../../InspectorControls';
import { SliceSectionProps } from '../types';

interface AccessorySlotProps<T extends string> {
  label: string;
  value: T;
  options: CatalogOption<T>[];
  colorLabel: string;
  color: string;
  onChange: (value: T) => void;
  onColorChange: (color: string) => void;
}

function AccessorySlot<T extends string>({
  label,
  value,
  options,
  colorLabel,
  color,
  onChange,
  onColorChange,
}: AccessorySlotProps<T>) {
  return (
    <div className="space-y-2 pb-2.5 border-b border-[#ECEFF4] dark:border-[#222833] last:border-b-0 last:pb-0">
      <ThumbnailGridField
        label={label}
        kind="accessory"
        columns={3}
        accent={color}
        value={value}
        options={options}
        onChange={onChange}
      />
      {value !== 'none' && <ColorField label={colorLabel} value={color} onChange={onColorChange} />}
    </div>
  );
}

export const AccessoriesSection: React.FC<SliceSectionProps<AccessoriesParams>> = ({
  value,
  onPatch,
}) => (
  <div className="space-y-3">
    <AccessorySlot
      label="Chapéu / Capacete"
      value={value.headwear}
      options={HEADWEAR_OPTIONS}
      colorLabel="Cor do chapéu"
      color={value.headwearColor}
      onChange={(headwear) => onPatch({ headwear })}
      onColorChange={(headwearColor) => onPatch({ headwearColor })}
    />
    <AccessorySlot
      label="Óculos / Visor"
      value={value.eyewear}
      options={EYEWEAR_OPTIONS}
      colorLabel="Cor da armação"
      color={value.eyewearColor}
      onChange={(eyewear) => onPatch({ eyewear })}
      onColorChange={(eyewearColor) => onPatch({ eyewearColor })}
    />
    <AccessorySlot
      label="Pescoço"
      value={value.neckwear}
      options={NECKWEAR_OPTIONS}
      colorLabel="Cor do pescoço"
      color={value.neckwearColor}
      onChange={(neckwear) => onPatch({ neckwear })}
      onColorChange={(neckwearColor) => onPatch({ neckwearColor })}
    />
    <AccessorySlot
      label="Costas / Mochila"
      value={value.back}
      options={BACK_ACCESSORY_OPTIONS}
      colorLabel="Cor das costas"
      color={value.backColor}
      onChange={(back) => onPatch({ back })}
      onColorChange={(backColor) => onPatch({ backColor })}
    />
    <AccessorySlot
      label="Cinto / Faixa"
      value={value.belt}
      options={BELT_OPTIONS}
      colorLabel="Cor do cinto"
      color={value.beltColor}
      onChange={(belt) => onPatch({ belt })}
      onColorChange={(beltColor) => onPatch({ beltColor })}
    />
    <AccessorySlot
      label="Mãos e pulsos"
      value={value.hands}
      options={HAND_ACCESSORY_OPTIONS}
      colorLabel="Cor das mãos"
      color={value.handsColor}
      onChange={(hands) => onPatch({ hands })}
      onColorChange={(handsColor) => onPatch({ handsColor })}
    />
    <AccessorySlot
      label="Máscara facial"
      value={value.facewear}
      options={FACEWEAR_OPTIONS}
      colorLabel="Cor da máscara"
      color={value.facewearColor}
      onChange={(facewear) => onPatch({ facewear })}
      onColorChange={(facewearColor) => onPatch({ facewearColor })}
    />
    <AccessorySlot
      label="Brincos"
      value={value.earrings}
      options={EARRING_OPTIONS}
      colorLabel="Cor dos brincos"
      color={value.earringsColor}
      onChange={(earrings) => onPatch({ earrings })}
      onColorChange={(earringsColor) => onPatch({ earringsColor })}
    />
  </div>
);
