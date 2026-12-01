import React, { useId, useRef, useState } from 'react';
import { Eye, EyeSlash, Plus, Trash } from '@phosphor-icons/react';
import { MAX_DECALS_PER_GARMENT } from '../../../core/catalog';
import { FabricBlendMode, FabricDecal } from '../../../types/character';
import { DecalImportError, fileToDecalSource } from '../../../engine/textures/decalAssets';
import { ColorField, SelectField, SliderField, SwitchField } from '../../InspectorControls';

const BLEND_OPTIONS: Array<{ id: FabricBlendMode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'multiply', label: 'Multiplicar' },
  { id: 'screen', label: 'Tela' },
  { id: 'overlay', label: 'Sobrepor' },
  { id: 'soft-light', label: 'Luz suave' },
  { id: 'add', label: 'Adicionar' },
];

let decalSequence = 0;

function nextDecalId(): string {
  decalSequence += 1;
  return `decal-${Date.now().toString(36)}-${decalSequence}`;
}

interface FabricDecalEditorProps {
  decals: FabricDecal[];
  onChange: (decals: FabricDecal[]) => void;
}

/**
 * Uploads and edits the image layers printed on one garment.
 *
 * Images are validated, downscaled and re-encoded before they touch the
 * config, so a decal can be persisted without exhausting localStorage.
 */
export const FabricDecalEditor: React.FC<FabricDecalEditorProps> = ({ decals, onChange }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = `decal-upload-${useId()}`;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const full = decals.length >= MAX_DECALS_PER_GARMENT;

  const patchDecal = (id: string, patch: Partial<FabricDecal>): void => {
    onChange(decals.map((decal) => (decal.id === id ? { ...decal, ...patch } : decal)));
  };

  const removeDecal = (id: string): void => {
    onChange(decals.filter((decal) => decal.id !== id));
  };

  const handleFiles = async (files: FileList | null): Promise<void> => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    const remaining = Math.max(0, MAX_DECALS_PER_GARMENT - decals.length);
    const accepted: FabricDecal[] = [];
    for (const file of Array.from(files).slice(0, remaining)) {
      try {
        const result = await fileToDecalSource(file);
        accepted.push({
          id: nextDecalId(),
          name: result.name || 'Decal',
          src: result.src,
          enabled: true,
          blend: 'normal',
          opacity: 0.9,
          tileX: 1,
          tileY: 1,
          // UV 0.25 is the front of the torso loft; scale 0.4 reads as a chest
          // print instead of wrapping the whole garment.
          offsetX: -0.25,
          offsetY: 0,
          scale: 0.4,
          rotation: 0,
          tint: '#ffffff',
          mirrorX: false,
        });
      } catch (caught) {
        setError(
          caught instanceof DecalImportError
            ? caught.message
            : 'Não foi possível importar a imagem.'
        );
      }
    }
    if (accepted.length > 0) {
      onChange([...decals, ...accepted]);
      setOpenId(accepted[accepted.length - 1].id);
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">
          Decals ({decals.length}/{MAX_DECALS_PER_GARMENT})
        </span>
        <label
          htmlFor={inputId}
          aria-disabled={full || busy}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium ${
            full || busy
              ? 'border-[#E2E5EA] dark:border-[#2C323F] text-[#94A3B8] cursor-not-allowed'
              : 'border-[#CBD5E1] dark:border-[#3A4354] text-[#334155] dark:text-[#E2E8F0] cursor-pointer hover:border-[#2563EB]'
          }`}
        >
          <Plus size={12} weight="bold" aria-hidden="true" />
          {busy ? 'Processando…' : 'Adicionar imagem'}
        </label>
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={full || busy}
          className="sr-only"
          onChange={(event) => void handleFiles(event.target.files)}
        />
      </div>

      <p className="text-[10.5px] text-[#8A94A6] leading-tight">
        A estampa é aplicada em toda a peça. PNG, JPEG ou WebP até 160 KB após a compressão.
      </p>
      {error && (
        <p role="alert" className="text-[10.5px] text-[#B91C1C] dark:text-[#FCA5A5] leading-tight">
          {error}
        </p>
      )}
      {full && (
        <p className="text-[10.5px] text-[#B45309] dark:text-[#FCD34D] leading-tight">
          Limite de {MAX_DECALS_PER_GARMENT} decals por peça. Remova um para adicionar outro.
        </p>
      )}

      {decals.map((decal) => (
        <details
          key={decal.id}
          className="rounded border border-[#E2E5EA] dark:border-[#2C323F] bg-[#FAFBFC] dark:bg-[#181C23]"
          open={openId === decal.id}
          onToggle={(event) => {
            const isOpen = event.currentTarget.open;
            setOpenId((current) => (isOpen ? decal.id : current === decal.id ? null : current));
          }}
        >
          <summary className="flex items-center gap-2 px-2 py-1.5 cursor-pointer list-none">
            <img
              src={decal.src}
              alt=""
              className="h-6 w-6 rounded object-cover border border-[#E2E5EA] dark:border-[#2C323F]"
            />
            <span className="min-w-0 flex-1 truncate text-[11px] text-[#334155] dark:text-[#E2E8F0]">
              {decal.name}
            </span>
            <button
              type="button"
              aria-label={decal.enabled ? `Ocultar ${decal.name}` : `Exibir ${decal.name}`}
              aria-pressed={decal.enabled}
              onClick={(event) => {
                event.preventDefault();
                patchDecal(decal.id, { enabled: !decal.enabled });
              }}
              className={`p-1 rounded ${
                decal.enabled ? 'text-[#2563EB]' : 'text-[#94A3B8]'
              } hover:bg-[#EEF2F7] dark:hover:bg-[#232A35]`}
            >
              {decal.enabled ? <Eye size={13} /> : <EyeSlash size={13} />}
            </button>
            <button
              type="button"
              aria-label={`Remover ${decal.name}`}
              onClick={(event) => {
                event.preventDefault();
                removeDecal(decal.id);
              }}
              className="p-1 rounded text-[#B91C1C] hover:bg-[#FEE2E2] dark:hover:bg-[#3B1D1D]"
            >
              <Trash size={13} />
            </button>
          </summary>

          <div className="space-y-1.5 px-2 pb-2">
            <SelectField
              label="Modo da camada"
              value={decal.blend}
              options={BLEND_OPTIONS}
              onChange={(blend) => patchDecal(decal.id, { blend })}
            />
            <SliderField
              label="Opacidade"
              value={decal.opacity}
              min={0}
              max={1}
              step={0.01}
              onChange={(opacity) => patchDecal(decal.id, { opacity })}
            />
            <SliderField
              label="Repetir na horizontal"
              value={decal.tileX}
              min={1}
              max={8}
              step={1}
              onChange={(tileX) => patchDecal(decal.id, { tileX: Math.round(tileX) })}
            />
            <SliderField
              label="Repetir na vertical"
              value={decal.tileY}
              min={1}
              max={8}
              step={1}
              onChange={(tileY) => patchDecal(decal.id, { tileY: Math.round(tileY) })}
            />
            <SliderField
              label="Posição horizontal"
              value={decal.offsetX}
              min={-1}
              max={1}
              step={0.01}
              onChange={(offsetX) => patchDecal(decal.id, { offsetX })}
            />
            <SliderField
              label="Posição vertical"
              value={decal.offsetY}
              min={-1}
              max={1}
              step={0.01}
              onChange={(offsetY) => patchDecal(decal.id, { offsetY })}
            />
            <SliderField
              label="Tamanho"
              value={decal.scale}
              min={0.1}
              max={2}
              step={0.01}
              onChange={(scale) => patchDecal(decal.id, { scale })}
            />
            <SliderField
              label="Rotação"
              value={decal.rotation}
              min={-180}
              max={180}
              step={1}
              unit="°"
              onChange={(rotation) => patchDecal(decal.id, { rotation })}
            />
            <ColorField
              label="Tingir imagem"
              value={decal.tint}
              onChange={(tint) => patchDecal(decal.id, { tint })}
            />
            <SwitchField
              label="Espelhar horizontal"
              checked={decal.mirrorX}
              onChange={(mirrorX) => patchDecal(decal.id, { mirrorX })}
            />
          </div>
        </details>
      ))}
    </div>
  );
};