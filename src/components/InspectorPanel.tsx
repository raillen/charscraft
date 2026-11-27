import React, { useState } from 'react';
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  BookmarkSimple,
  Copy,
  DownloadSimple,
  Pause,
  Play,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react';
import {
  ART_STYLES,
  ASSET_CATEGORIES,
  BACK_ACCESSORY_OPTIONS,
  BELT_OPTIONS,
  BOTTOM_OPTIONS,
  BUILTIN_PRESETS,
  COLOR_PALETTES,
  DEFAULT_CHARACTER_CONFIG,
  DEFAULT_CUSTOM_JOINTS,
  EARRING_OPTIONS,
  EYEBROW_OPTIONS,
  EYEWEAR_OPTIONS,
  EYE_OPTIONS,
  FACEWEAR_OPTIONS,
  HAIR_OPTIONS,
  HAND_ACCESSORY_OPTIONS,
  HEADWEAR_OPTIONS,
  MOUTH_OPTIONS,
  NECKWEAR_OPTIONS,
  PATTERN_OPTIONS,
  SHADER_CATALOG,
  SHOE_OPTIONS,
  SKIN_TONES,
  TOP_OPTIONS,
} from '../core/catalog';
import { adaptCharacterToGender } from '../core/prng';
import {
  ArtStyleId,
  CharacterConfig,
  CharacterPreset,
  CustomJointOverrides,
  LockableSection,
  LocksMap,
  ViewportSettings,
} from '../types/character';
import {
  AccordionSection,
  ColorField,
  SegmentedField,
  SelectField,
  SliderField,
  SwitchField,
  ThumbnailGridField,
} from './InspectorControls';

interface InspectorPanelProps {
  config: CharacterConfig;
  viewport: ViewportSettings;
  locks: LocksMap;
  openAccordions: string[];
  customPresets: CharacterPreset[];
  onToggleAccordion: (id: string) => void;
  onExpandCollapseAll: (expand: boolean) => void;
  onToggleLock: (key: string) => void;
  onUpdateConfig: (updater: (prev: CharacterConfig) => CharacterConfig) => void;
  onSelectArtStyle: (style: ArtStyleId) => void;
  onRandomizeSection: (section: LockableSection) => void;
  onApplySeed: (seed: string) => void;
  onApplyPreset: (preset: CharacterPreset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onImportJson: (jsonText: string) => void;
  onUpdateViewport: (patch: Partial<ViewportSettings>) => void;
  onOpenExportModal: () => void;
  onQuickExportFormat: (format: 'glb' | 'obj' | 'json' | 'png' | 'atlas') => void;
}

const ALL_SECTION_IDS = [
  'assetType',
  'artStyle',
  'presets',
  'body',
  'head',
  'face',
  'eyes',
  'hair',
  'top',
  'bottom',
  'footwear',
  'accessories',
  'materials',
  'shader',
  'rig',
  'export',
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  config,
  viewport,
  locks,
  openAccordions,
  customPresets,
  onToggleAccordion,
  onExpandCollapseAll,
  onToggleLock,
  onUpdateConfig,
  onSelectArtStyle,
  onRandomizeSection,
  onApplySeed,
  onApplyPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onImportJson,
  onUpdateViewport,
  onOpenExportModal,
  onQuickExportFormat,
}) => {
  const [presetName, setPresetName] = useState('');
  const [seedInput, setSeedInput] = useState(config.seed);
  const [copiedSeed, setCopiedSeed] = useState(false);

  React.useEffect(() => {
    setSeedInput(config.seed);
  }, [config.seed]);

  const isOpen = (id: string) => openAccordions.includes(id);

  const patchSection = <K extends keyof CharacterConfig>(
    section: K,
    patch: Partial<CharacterConfig[K]>
  ) => {
    onUpdateConfig((prev) => ({
      ...prev,
      [section]: {
        ...(prev[section] as object),
        ...(patch as object),
      },
    }));
  };

  const patchJoint = (joint: keyof CustomJointOverrides, axis: 'x' | 'y' | 'z', val: number) => {
    onUpdateConfig((prev) => ({
      ...prev,
      rig: {
        ...prev.rig,
        pose: 'custom',
        isPlaying: false,
        customJoints: {
          ...prev.rig.customJoints,
          [joint]: {
            ...prev.rig.customJoints[joint],
            [axis]: val,
          },
        },
      },
    }));
  };

  const handleCopySeed = async () => {
    try {
      await navigator.clipboard.writeText(config.seed);
      setCopiedSeed(true);
      setTimeout(() => setCopiedSeed(false), 1600);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim() || `Personagem ${customPresets.length + 1}`;
    onSaveCustomPreset(trimmed);
    setPresetName('');
  };

  const handleJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const allExpanded = openAccordions.length >= ALL_SECTION_IDS.length - 1;
  const activeShaderMeta = SHADER_CATALOG.find((s) => s.id === config.shader.activeShader);

  return (
    <aside
      aria-label="Painel de personalização"
      className="h-full flex flex-col bg-white dark:bg-[#14171C] border-l border-[#E2E5EA] dark:border-[#262B35] select-none"
    >
      {/* Inspector Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-[#E2E5EA] dark:border-[#262B35] bg-[#F8F9FB] dark:bg-[#171A21]">
        <span className="text-[11.5px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
          Propriedades do Asset
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onExpandCollapseAll(!allExpanded)}
            title={allExpanded ? 'Recolher todos os grupos' : 'Expandir todos os grupos'}
            aria-label={allExpanded ? 'Recolher todos os grupos' : 'Expandir todos os grupos'}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium text-[#64748B] hover:text-[#181A1F] dark:hover:text-white rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            {allExpanded ? <ArrowsInSimple size={12} /> : <ArrowsOutSimple size={12} />}
            <span>{allExpanded ? 'Recolher' : 'Expandir'}</span>
          </button>
        </div>
      </div>

      {/* Scrollable 16-Accordion Inspector */}
      <div className="flex-1 overflow-y-auto studio-scroll">
        {/* 01. Tipo de asset */}
        <AccordionSection
          id="assetType"
          index={1}
          title="Tipo de asset"
          isOpen={isOpen('assetType')}
          onToggle={onToggleAccordion}
        >
          <div className="grid grid-cols-2 gap-1.5">
            {ASSET_CATEGORIES.map((cat) => {
              const active = config.assetCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={!cat.available}
                  onClick={() =>
                    onUpdateConfig((prev) => ({ ...prev, assetCategory: cat.id }))
                  }
                  title={cat.description}
                  className={`px-2.5 py-2 rounded border text-left transition-colors ${
                    active
                      ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1D4ED8] dark:text-[#93C5FD]'
                      : cat.available
                      ? 'border-[#E2E5EA] dark:border-[#272D38] text-[#181A1F] dark:text-[#F1F3F5] hover:border-[#B6C0CE]'
                      : 'border-[#ECEEF2] dark:border-[#20242D] text-[#94A3B8] dark:text-[#64748B] bg-[#FAFBFD] dark:bg-[#16191F] opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div className="text-[11.5px] font-semibold leading-tight">{cat.label}</div>
                  <div className="text-[10px] text-[#64748B] dark:text-[#8A94A6] mt-0.5">
                    {cat.available ? 'Ativo' : 'Em breve'}
                  </div>
                </button>
              );
            })}
          </div>
        </AccordionSection>

        {/* 02. Estilo artístico */}
        <AccordionSection
          id="artStyle"
          index={2}
          title="Estilo artístico"
          isOpen={isOpen('artStyle')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.artStyle)}
          onToggleLock={() => onToggleLock('artStyle')}
          onRandomize={() => onRandomizeSection('artStyle')}
        >
          <ThumbnailGridField
            label="Direção artística e geometria"
            kind="artStyle"
            columns={2}
            value={config.artStyle}
            options={ART_STYLES.map((s) => ({
              id: s.id,
              label: s.label,
              description: s.description,
            }))}
            onChange={(style) => onSelectArtStyle(style)}
          />
          <p className="text-[11px] leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
            {ART_STYLES.find((s) => s.id === config.artStyle)?.description}
          </p>
        </AccordionSection>

        {/* 03. Presets e seeds */}
        <AccordionSection
          id="presets"
          index={3}
          title="Presets e seeds"
          isOpen={isOpen('presets')}
          onToggle={onToggleAccordion}
        >
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                aria-label="Código da seed"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && seedInput.trim()) {
                    onApplySeed(seedInput.trim());
                  }
                }}
                className="flex-1 px-2 py-1 font-mono-num text-[11.5px] bg-[#F4F5F7] dark:bg-[#1E222A] border border-[#E2E5EA] dark:border-[#2C323F] rounded text-[#181A1F] dark:text-[#F1F3F5]"
              />
              <button
                type="button"
                onClick={() => seedInput.trim() && onApplySeed(seedInput.trim())}
                className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#181A1F] dark:bg-[#2E3645] text-white hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                Aplicar
              </button>
              <button
                type="button"
                onClick={handleCopySeed}
                title="Copiar seed"
                aria-label="Copiar seed"
                className="p-1.5 rounded border border-[#E2E5EA] dark:border-[#2C323F] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F4F5F7] dark:hover:bg-[#1E222A]"
              >
                <Copy size={13} />
              </button>
            </div>
            {copiedSeed && (
              <p className="text-[10.5px] text-[#2563EB] dark:text-[#60A5FA]">
                Seed copiada para a área de transferência.
              </p>
            )}
          </div>

          <div className="space-y-1.5 pt-1">
            <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">
              Paletas harmoniosas
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {COLOR_PALETTES.map((pal) => (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      body: { ...prev.body, skinColor: pal.colors.skin },
                      hair: {
                        ...prev.hair,
                        primaryColor: pal.colors.hair,
                        secondaryColor: pal.colors.hairSecondary,
                      },
                      top: {
                        ...prev.top,
                        primaryColor: pal.colors.topPrimary,
                        secondaryColor: pal.colors.topSecondary,
                        accentColor: pal.colors.topAccent,
                      },
                      bottom: { ...prev.bottom, primaryColor: pal.colors.bottomPrimary },
                      footwear: { ...prev.footwear, primaryColor: pal.colors.shoePrimary },
                      accessories: {
                        ...prev.accessories,
                        headwearColor: pal.colors.accessory,
                        neckwearColor: pal.colors.topAccent,
                      },
                    }))
                  }
                  className="flex flex-col gap-1 p-1.5 rounded border border-[#E2E5EA] dark:border-[#272D38] hover:border-[#2563EB] transition-colors text-left"
                >
                  <span className="text-[10.5px] font-medium text-[#334155] dark:text-[#E2E8F0] truncate">
                    {pal.name}
                  </span>
                  <div className="flex h-2.5 w-full rounded-xs overflow-hidden">
                    {[
                      pal.colors.skin,
                      pal.colors.hair,
                      pal.colors.topPrimary,
                      pal.colors.topAccent,
                      pal.colors.bottomPrimary,
                    ].map((c, idx) => (
                      <span key={idx} className="flex-1" style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">
              Presets predefinidos
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {BUILTIN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  title={preset.description}
                  className="p-2 rounded border border-[#E2E5EA] dark:border-[#272D38] bg-[#FAFBFD] dark:bg-[#181C23] hover:border-[#2563EB] text-left transition-colors"
                >
                  <div className="text-[11px] font-semibold text-[#181A1F] dark:text-[#F1F3F5] truncate">
                    {preset.name}
                  </div>
                  <div className="text-[10px] text-[#64748B] dark:text-[#8A94A6] truncate">
                    {ART_STYLES.find((s) => s.id === preset.artStyle)?.shortLabel}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Save Custom Preset */}
          <form onSubmit={handleSavePreset} className="pt-2 border-t border-[#ECEEF2] dark:border-[#222730] space-y-1.5">
            <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">
              Meus presets ({customPresets.length})
            </span>
            <div className="flex gap-1.5">
              <input
                type="text"
                aria-label="Nome do novo preset"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Nome do preset..."
                className="flex-1 px-2 py-1 text-[11.5px] bg-[#F4F5F7] dark:bg-[#1E222A] border border-[#E2E5EA] dark:border-[#2C323F] rounded text-[#181A1F] dark:text-[#F1F3F5]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white whitespace-nowrap"
              >
                <BookmarkSimple size={13} />
                <span>Salvar</span>
              </button>
            </div>
            {customPresets.length > 0 && (
              <div className="space-y-1 pt-1">
                {customPresets.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex items-center justify-between gap-1 px-2 py-1 rounded border border-[#E2E5EA] dark:border-[#272D38] bg-[#FAFBFD] dark:bg-[#181C23]"
                  >
                    <button
                      type="button"
                      onClick={() => onApplyPreset(cp)}
                      className="flex-1 text-left text-[11px] font-medium text-[#181A1F] dark:text-[#F1F3F5] hover:text-[#2563EB] truncate"
                    >
                      {cp.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomPreset(cp.id)}
                      aria-label={`Excluir preset ${cp.name}`}
                      className="p-1 text-[#8A94A6] hover:text-[#DC2626] transition-colors"
                    >
                      <Trash size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#2563EB] cursor-pointer pt-1">
              <UploadSimple size={13} />
              <span>Importar configuração JSON</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleJsonUpload}
                className="sr-only"
              />
            </label>
          </form>
        </AccordionSection>

        {/* 04. Corpo */}
        <AccordionSection
          id="body"
          index={4}
          title="Corpo"
          isOpen={isOpen('body')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.body)}
          onToggleLock={() => onToggleLock('body')}
          onRandomize={() => onRandomizeSection('body')}
        >
          <SegmentedField
            label="Apresentação"
            value={config.body.gender}
            options={[
              { id: 'feminine', label: 'Feminina' },
              { id: 'neutral', label: 'Neutra' },
              { id: 'masculine', label: 'Masculina' },
            ]}
            onChange={(gender) => onUpdateConfig((prev) => adaptCharacterToGender(prev, gender))}
          />
          <SegmentedField
            label="Faixa etária estilizada"
            value={config.body.age}
            options={[
              { id: 'child', label: 'Criança' },
              { id: 'teen', label: 'Jovem' },
              { id: 'adult', label: 'Adulto' },
              { id: 'elder', label: 'Idoso' },
            ]}
            onChange={(age) => patchSection('body', { age })}
          />
          <ColorField
            label="Tom de pele"
            value={config.body.skinColor}
            swatches={SKIN_TONES}
            locked={Boolean(locks['body.skinColor'])}
            onToggleLock={() => onToggleLock('body.skinColor')}
            onChange={(skinColor) => patchSection('body', { skinColor })}
          />
          <SelectField
            label="Formato do tronco"
            value={config.body.torsoShape}
            options={[
              { id: 'balanced', label: 'Equilibrado' },
              { id: 'athletic', label: 'Atlético (V)' },
              { id: 'broad', label: 'Robusto' },
              { id: 'pear', label: 'Pera' },
              { id: 'compact', label: 'Compacto' },
            ]}
            onChange={(torsoShape) => patchSection('body', { torsoShape })}
          />
          <SelectField
            label="Postura"
            value={config.body.posture}
            options={[
              { id: 'upright', label: 'Ereta' },
              { id: 'heroic', label: 'Heroica' },
              { id: 'relaxed', label: 'Relaxada' },
              { id: 'slouched', label: 'Curvada' },
            ]}
            onChange={(posture) => patchSection('body', { posture })}
          />
          <SliderField label="Altura" value={config.body.height} min={0.72} max={1.25} defaultValue={DEFAULT_CHARACTER_CONFIG.body.height} onChange={(height) => patchSection('body', { height })} />
          <SliderField label="Peso" value={config.body.weight} min={0.7} max={1.35} defaultValue={DEFAULT_CHARACTER_CONFIG.body.weight} onChange={(weight) => patchSection('body', { weight })} />
          <SliderField label="Musculatura" value={config.body.musculature} min={0} max={1} defaultValue={DEFAULT_CHARACTER_CONFIG.body.musculature} onChange={(musculature) => patchSection('body', { musculature })} />
          <SliderField label="Porte físico" value={config.body.build} min={0} max={1} defaultValue={DEFAULT_CHARACTER_CONFIG.body.build} onChange={(build) => patchSection('body', { build })} />
          <SliderField label="Proporção da cabeça" value={config.body.headRatio} min={0.75} max={1.45} defaultValue={DEFAULT_CHARACTER_CONFIG.body.headRatio} onChange={(headRatio) => patchSection('body', { headRatio })} />
          <SliderField label="Largura dos ombros" value={config.body.shoulderWidth} min={0.75} max={1.35} defaultValue={DEFAULT_CHARACTER_CONFIG.body.shoulderWidth} onChange={(shoulderWidth) => patchSection('body', { shoulderWidth })} />
          <SliderField label="Largura do quadril" value={config.body.hipWidth} min={0.75} max={1.35} defaultValue={DEFAULT_CHARACTER_CONFIG.body.hipWidth} onChange={(hipWidth) => patchSection('body', { hipWidth })} />
          <SliderField label="Comprimento dos braços" value={config.body.armLength} min={0.8} max={1.2} defaultValue={DEFAULT_CHARACTER_CONFIG.body.armLength} onChange={(armLength) => patchSection('body', { armLength })} />
          <SliderField label="Comprimento das pernas" value={config.body.legLength} min={0.8} max={1.25} defaultValue={DEFAULT_CHARACTER_CONFIG.body.legLength} onChange={(legLength) => patchSection('body', { legLength })} />
          <SliderField label="Tamanho das mãos" value={config.body.handSize} min={0.75} max={1.35} defaultValue={DEFAULT_CHARACTER_CONFIG.body.handSize} onChange={(handSize) => patchSection('body', { handSize })} />
          <SliderField label="Tamanho dos pés" value={config.body.footSize} min={0.8} max={1.3} defaultValue={DEFAULT_CHARACTER_CONFIG.body.footSize} onChange={(footSize) => patchSection('body', { footSize })} />
        </AccordionSection>

        {/* 05. Cabeça */}
        <AccordionSection
          id="head"
          index={5}
          title="Cabeça"
          isOpen={isOpen('head')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.head)}
          onToggleLock={() => onToggleLock('head')}
          onRandomize={() => onRandomizeSection('head')}
        >
          <SelectField
            label="Formato da cabeça"
            value={config.head.headShape}
            options={[
              { id: 'oval', label: 'Oval' },
              { id: 'round', label: 'Redonda' },
              { id: 'square', label: 'Quadrada' },
              { id: 'diamond', label: 'Diamante' },
              { id: 'heart', label: 'Coração' },
              { id: 'blocky', label: 'Cúbica' },
            ]}
            onChange={(headShape) => patchSection('head', { headShape })}
          />
          <SliderField label="Largura do rosto" value={config.head.faceWidth} min={0.8} max={1.2} defaultValue={1} onChange={(faceWidth) => patchSection('head', { faceWidth })} />
          <SliderField label="Mandíbula" value={config.head.jawWidth} min={0.7} max={1.25} defaultValue={0.92} onChange={(jawWidth) => patchSection('head', { jawWidth })} />
          <SliderField label="Queixo" value={config.head.chinLength} min={0.75} max={1.25} defaultValue={0.98} onChange={(chinLength) => patchSection('head', { chinLength })} />
          <SliderField label="Bochechas" value={config.head.cheekFullness} min={0} max={1} defaultValue={0.45} onChange={(cheekFullness) => patchSection('head', { cheekFullness })} />
          <SelectField
            label="Estilo do nariz"
            value={config.head.noseStyle}
            options={[
              { id: 'button', label: 'Botão' },
              { id: 'straight', label: 'Reto' },
              { id: 'pointed', label: 'Pontiagudo' },
              { id: 'wide', label: 'Largo' },
              { id: 'flat', label: 'Plano / Bloco' },
              { id: 'none', label: 'Sem nariz 3D' },
            ]}
            onChange={(noseStyle) => patchSection('head', { noseStyle })}
          />
          <SliderField label="Tamanho do nariz" value={config.head.noseSize} min={0.6} max={1.4} defaultValue={1} onChange={(noseSize) => patchSection('head', { noseSize })} />
          <SelectField
            label="Orelhas"
            value={config.head.earStyle}
            options={[
              { id: 'normal', label: 'Clássica' },
              { id: 'round', label: 'Arredondada' },
              { id: 'pointed', label: 'Pontiaguda (Elfo)' },
              { id: 'large', label: 'Grande Cartoon' },
              { id: 'minimal', label: 'Discreta' },
            ]}
            onChange={(earStyle) => patchSection('head', { earStyle })}
          />
          <SliderField label="Tamanho das orelhas" value={config.head.earSize} min={0.6} max={1.4} defaultValue={1} onChange={(earSize) => patchSection('head', { earSize })} />
        </AccordionSection>

        {/* 06. Rosto */}
        <AccordionSection
          id="face"
          index={6}
          title="Rosto"
          isOpen={isOpen('face')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.face)}
          onToggleLock={() => onToggleLock('face')}
          onRandomize={() => onRandomizeSection('face')}
        >
          <SegmentedField
            label="Técnica facial"
            value={config.face.technique}
            options={[
              { id: 'auto', label: 'Auto' },
              { id: 'texture', label: 'Textura' },
              { id: 'hybrid', label: 'Híbrida' },
              { id: 'geometry', label: '3D' },
            ]}
            onChange={(technique) => patchSection('face', { technique })}
          />
          <SliderField label="Sardas" value={config.face.freckles} min={0} max={1} defaultValue={0.25} onChange={(freckles) => patchSection('face', { freckles })} />
          <SelectField
            label="Cicatrizes"
            value={config.face.scar}
            options={[
              { id: 'none', label: 'Nenhuma' },
              { id: 'eye_slash', label: 'Corte no Olho' },
              { id: 'cheek_cross', label: 'Cruz na Bochecha' },
              { id: 'nose_bridge', label: 'Ponte do Nariz' },
              { id: 'chin_nick', label: 'Queixo' },
            ]}
            onChange={(scar) => patchSection('face', { scar })}
          />
          <SelectField
            label="Maquiagem / Pintura"
            value={config.face.makeup}
            options={[
              { id: 'none', label: 'Nenhuma' },
              { id: 'blush', label: 'Blush Suave' },
              { id: 'eyeliner', label: 'Delineador' },
              { id: 'lipstick', label: 'Batom' },
              { id: 'warrior_paint', label: 'Pintura Tribal' },
              { id: 'cyber_lines', label: 'Linhas Tech' },
              { id: 'star_cheek', label: 'Marca Bochecha' },
            ]}
            onChange={(makeup) => patchSection('face', { makeup })}
          />
          <ColorField label="Cor da maquiagem" value={config.face.makeupColor} onChange={(makeupColor) => patchSection('face', { makeupColor })} />
          <SelectField
            label="Barba e bigode"
            value={config.face.facialHair}
            options={[
              { id: 'none', label: 'Nenhum' },
              { id: 'stubble', label: 'Barba por fazer' },
              { id: 'mustache', label: 'Bigode' },
              { id: 'handlebar', label: 'Bigode Curvado' },
              { id: 'goatee', label: 'Cavanhaque' },
              { id: 'full_beard', label: 'Barba Cheia' },
              { id: 'long_beard', label: 'Barba Longa' },
            ]}
            onChange={(facialHair) => patchSection('face', { facialHair })}
          />
          <ColorField label="Cor da barba" value={config.face.facialHairColor} onChange={(facialHairColor) => patchSection('face', { facialHairColor })} />
        </AccordionSection>

        {/* 07. Olhos e expressões */}
        <AccordionSection
          id="eyes"
          index={7}
          title="Olhos e expressões"
          isOpen={isOpen('eyes')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.eyes)}
          onToggleLock={() => onToggleLock('eyes')}
          onRandomize={() => onRandomizeSection('eyes')}
        >
          <SelectField
            label="Expressão facial"
            value={config.eyes.expression}
            options={[
              { id: 'happy', label: 'Feliz' },
              { id: 'neutral', label: 'Neutra' },
              { id: 'confident', label: 'Confiante' },
              { id: 'playful', label: 'Divertida' },
              { id: 'surprised', label: 'Surpresa' },
              { id: 'angry', label: 'Irritada' },
              { id: 'sad', label: 'Triste' },
            ]}
            onChange={(expression) => {
              const autoMouth =
                expression === 'happy'
                  ? 'smile'
                  : expression === 'angry'
                  ? 'angry'
                  : expression === 'sad'
                  ? 'sad'
                  : expression === 'surprised'
                  ? 'surprised'
                  : expression === 'confident'
                  ? 'smirk'
                  : expression === 'playful'
                  ? 'open_happy'
                  : 'neutral';
              const autoBrow =
                expression === 'angry'
                  ? 'angry'
                  : expression === 'sad'
                  ? 'worried'
                  : config.eyes.eyebrowStyle;
              patchSection('eyes', { expression, mouthStyle: autoMouth, eyebrowStyle: autoBrow });
            }}
          />
          <ThumbnailGridField
            label="Estilo dos olhos"
            kind="eye"
            columns={4}
            accent={config.eyes.eyeColor}
            value={config.eyes.eyeStyle}
            options={EYE_OPTIONS}
            onChange={(eyeStyle) => patchSection('eyes', { eyeStyle })}
          />
          <ColorField label="Cor da íris" value={config.eyes.eyeColor} onChange={(eyeColor) => patchSection('eyes', { eyeColor })} />
          <SliderField label="Escala dos olhos" value={config.eyes.eyeScale} min={0.65} max={1.4} defaultValue={1.05} onChange={(eyeScale) => patchSection('eyes', { eyeScale })} />
          <SliderField label="Espaçamento" value={config.eyes.eyeSpacing} min={0.75} max={1.3} defaultValue={1} onChange={(eyeSpacing) => patchSection('eyes', { eyeSpacing })} />
          <SliderField label="Altura dos olhos" value={config.eyes.eyeHeight} min={-0.15} max={0.15} defaultValue={0} onChange={(eyeHeight) => patchSection('eyes', { eyeHeight })} />
          <SliderField label="Rotação dos olhos" value={config.eyes.eyeRotation} min={-20} max={20} step={1} unit="°" defaultValue={0} onChange={(eyeRotation) => patchSection('eyes', { eyeRotation })} />

          <ThumbnailGridField
            label="Sobrancelhas"
            kind="eyebrow"
            columns={4}
            value={config.eyes.eyebrowStyle}
            options={EYEBROW_OPTIONS}
            onChange={(eyebrowStyle) => patchSection('eyes', { eyebrowStyle })}
          />
          <ColorField label="Cor das sobrancelhas" value={config.eyes.eyebrowColor} onChange={(eyebrowColor) => patchSection('eyes', { eyebrowColor })} />
          <SliderField label="Espessura sobrancelha" value={config.eyes.eyebrowThickness} min={0.6} max={1.5} defaultValue={1} onChange={(eyebrowThickness) => patchSection('eyes', { eyebrowThickness })} />

          <ThumbnailGridField
            label="Boca"
            kind="mouth"
            columns={3}
            accent={config.eyes.lipColor}
            value={config.eyes.mouthStyle}
            options={MOUTH_OPTIONS}
            onChange={(mouthStyle) => patchSection('eyes', { mouthStyle })}
          />
          <SliderField label="Escala da boca" value={config.eyes.mouthScale} min={0.65} max={1.4} defaultValue={1} onChange={(mouthScale) => patchSection('eyes', { mouthScale })} />
          <SliderField label="Altura da boca" value={config.eyes.mouthHeight} min={-0.15} max={0.15} defaultValue={0} onChange={(mouthHeight) => patchSection('eyes', { mouthHeight })} />
          <ColorField label="Cor dos lábios" value={config.eyes.lipColor} onChange={(lipColor) => patchSection('eyes', { lipColor })} />
        </AccordionSection>

        {/* 08. Cabelo */}
        <AccordionSection
          id="hair"
          index={8}
          title="Cabelo"
          isOpen={isOpen('hair')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.hair)}
          onToggleLock={() => onToggleLock('hair')}
          onRandomize={() => onRandomizeSection('hair')}
        >
          <ThumbnailGridField
            label="Penteado 3D"
            kind="hair"
            columns={3}
            value={config.hair.style}
            options={HAIR_OPTIONS}
            onChange={(style) => patchSection('hair', { style })}
          />
          <SegmentedField
            label="Textura"
            value={config.hair.texture}
            options={[
              { id: 'straight', label: 'Liso' },
              { id: 'wavy', label: 'Ondulado' },
              { id: 'curly', label: 'Cacheado' },
              { id: 'coily', label: 'Crespo' },
            ]}
            onChange={(texture) => patchSection('hair', { texture })}
          />
          <SelectField
            label="Franja"
            value={config.hair.bangs}
            options={[
              { id: 'none', label: 'Sem franja' },
              { id: 'straight', label: 'Reta' },
              { id: 'side_swept', label: 'Lateral' },
              { id: 'curtain', label: 'Cortina' },
              { id: 'spiky', label: 'Repicada' },
            ]}
            onChange={(bangs) => patchSection('hair', { bangs })}
          />
          <SliderField label="Comprimento" value={config.hair.length} min={0.6} max={1.4} defaultValue={1} onChange={(length) => patchSection('hair', { length })} />
          <SliderField label="Volume" value={config.hair.volume} min={0.7} max={1.4} defaultValue={1.05} onChange={(volume) => patchSection('hair', { volume })} />
          <SliderField label="Divisão lateral" value={config.hair.sidePart} min={-1} max={1} defaultValue={0.35} onChange={(sidePart) => patchSection('hair', { sidePart })} />
          <ColorField label="Cor primária" value={config.hair.primaryColor} onChange={(primaryColor) => patchSection('hair', { primaryColor })} />
          <ColorField label="Cor das mechas" value={config.hair.secondaryColor} onChange={(secondaryColor) => patchSection('hair', { secondaryColor })} />
          <SliderField label="Intensidade das mechas" value={config.hair.highlights} min={0} max={1} defaultValue={0.35} onChange={(highlights) => patchSection('hair', { highlights })} />
        </AccordionSection>

        {/* 09. Roupas superiores */}
        <AccordionSection
          id="top"
          index={9}
          title="Roupas superiores"
          isOpen={isOpen('top')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.top)}
          onToggleLock={() => onToggleLock('top')}
          onRandomize={() => onRandomizeSection('top')}
        >
          <ThumbnailGridField
            label="Peça superior"
            kind="top"
            columns={3}
            accent={config.top.primaryColor}
            value={config.top.style}
            options={TOP_OPTIONS}
            onChange={(style) => patchSection('top', { style })}
          />
          <ThumbnailGridField
            label="Tecido / Estampa"
            kind="pattern"
            columns={4}
            accent={config.top.primaryColor}
            value={config.top.pattern}
            options={PATTERN_OPTIONS}
            onChange={(pattern) => patchSection('top', { pattern })}
          />
          <ColorField label="Cor principal" value={config.top.primaryColor} locked={Boolean(locks['top.primaryColor'])} onToggleLock={() => onToggleLock('top.primaryColor')} onChange={(primaryColor) => patchSection('top', { primaryColor })} />
          <ColorField label="Cor secundária" value={config.top.secondaryColor} onChange={(secondaryColor) => patchSection('top', { secondaryColor })} />
          <ColorField label="Cor de detalhe" value={config.top.accentColor} onChange={(accentColor) => patchSection('top', { accentColor })} />
          <SliderField label="Comprimento manga" value={config.top.sleeveLength} min={0} max={1} defaultValue={0.92} onChange={(sleeveLength) => patchSection('top', { sleeveLength })} />
          <SliderField label="Caimento / Volume" value={config.top.fit} min={0} max={1} defaultValue={0.45} onChange={(fit) => patchSection('top', { fit })} />
          <SliderField label="Rugosidade tecido" value={config.top.materialRoughness} min={0.1} max={1} defaultValue={0.72} onChange={(materialRoughness) => patchSection('top', { materialRoughness })} />
          <SliderField label="Metálico" value={config.top.materialMetalness} min={0} max={1} defaultValue={0.05} onChange={(materialMetalness) => patchSection('top', { materialMetalness })} />
          <SwitchField label="Detalhe de gola" checked={config.top.collarDetail} onChange={(collarDetail) => patchSection('top', { collarDetail })} />
          <SwitchField label="Bolso frontal" checked={config.top.pocketDetail} onChange={(pocketDetail) => patchSection('top', { pocketDetail })} />
        </AccordionSection>

        {/* 10. Roupas inferiores */}
        <AccordionSection
          id="bottom"
          index={10}
          title="Roupas inferiores"
          isOpen={isOpen('bottom')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.bottom)}
          onToggleLock={() => onToggleLock('bottom')}
          onRandomize={() => onRandomizeSection('bottom')}
        >
          <ThumbnailGridField
            label="Peça inferior"
            kind="bottom"
            columns={3}
            accent={config.bottom.primaryColor}
            value={config.bottom.style}
            options={BOTTOM_OPTIONS}
            onChange={(style) => patchSection('bottom', { style })}
          />
          <ThumbnailGridField
            label="Padrão do tecido"
            kind="pattern"
            columns={4}
            accent={config.bottom.primaryColor}
            value={config.bottom.pattern}
            options={PATTERN_OPTIONS}
            onChange={(pattern) => patchSection('bottom', { pattern })}
          />
          <ColorField label="Cor principal" value={config.bottom.primaryColor} onChange={(primaryColor) => patchSection('bottom', { primaryColor })} />
          <ColorField label="Cor de barra / bolso" value={config.bottom.secondaryColor} onChange={(secondaryColor) => patchSection('bottom', { secondaryColor })} />
          <SliderField label="Comprimento" value={config.bottom.length} min={0.3} max={1} defaultValue={0.96} onChange={(length) => patchSection('bottom', { length })} />
          <SliderField label="Volume" value={config.bottom.volume} min={0.8} max={1.35} defaultValue={1} onChange={(volume) => patchSection('bottom', { volume })} />
          <SwitchField label="Detalhe de barra / punho" checked={config.bottom.cuffDetail} onChange={(cuffDetail) => patchSection('bottom', { cuffDetail })} />
        </AccordionSection>

        {/* 11. Calçados */}
        <AccordionSection
          id="footwear"
          index={11}
          title="Calçados"
          isOpen={isOpen('footwear')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.footwear)}
          onToggleLock={() => onToggleLock('footwear')}
          onRandomize={() => onRandomizeSection('footwear')}
        >
          <ThumbnailGridField
            label="Modelo de calçado"
            kind="shoe"
            columns={3}
            accent={config.footwear.primaryColor}
            value={config.footwear.style}
            options={SHOE_OPTIONS}
            onChange={(style) => patchSection('footwear', { style })}
          />
          <ColorField label="Cor principal" value={config.footwear.primaryColor} onChange={(primaryColor) => patchSection('footwear', { primaryColor })} />
          <ColorField label="Cor de detalhe" value={config.footwear.secondaryColor} onChange={(secondaryColor) => patchSection('footwear', { secondaryColor })} />
          <ColorField label="Cor do solado" value={config.footwear.soleColor} onChange={(soleColor) => patchSection('footwear', { soleColor })} />
          <SliderField label="Altura do solado" value={config.footwear.soleHeight} min={0.7} max={1.4} defaultValue={1.05} onChange={(soleHeight) => patchSection('footwear', { soleHeight })} />
          <SwitchField label="Cadarços" checked={config.footwear.laces} onChange={(laces) => patchSection('footwear', { laces })} />
        </AccordionSection>

        {/* 12. Acessórios */}
        <AccordionSection
          id="accessories"
          index={12}
          title="Acessórios"
          isOpen={isOpen('accessories')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.accessories)}
          onToggleLock={() => onToggleLock('accessories')}
          onRandomize={() => onRandomizeSection('accessories')}
        >
          <SelectField label="Chapéu / Capacete" value={config.accessories.headwear} options={HEADWEAR_OPTIONS} onChange={(headwear) => patchSection('accessories', { headwear })} />
          {config.accessories.headwear !== 'none' && (
            <ColorField label="Cor do chapéu" value={config.accessories.headwearColor} onChange={(headwearColor) => patchSection('accessories', { headwearColor })} />
          )}

          <SelectField label="Óculos / Visor" value={config.accessories.eyewear} options={EYEWEAR_OPTIONS} onChange={(eyewear) => patchSection('accessories', { eyewear })} />
          {config.accessories.eyewear !== 'none' && (
            <ColorField label="Cor da armação" value={config.accessories.eyewearColor} onChange={(eyewearColor) => patchSection('accessories', { eyewearColor })} />
          )}

          <SelectField label="Pescoço" value={config.accessories.neckwear} options={NECKWEAR_OPTIONS} onChange={(neckwear) => patchSection('accessories', { neckwear })} />
          {config.accessories.neckwear !== 'none' && (
            <ColorField label="Cor do pescoço" value={config.accessories.neckwearColor} onChange={(neckwearColor) => patchSection('accessories', { neckwearColor })} />
          )}

          <SelectField label="Costas / Mochila" value={config.accessories.back} options={BACK_ACCESSORY_OPTIONS} onChange={(back) => patchSection('accessories', { back })} />
          {config.accessories.back !== 'none' && (
            <ColorField label="Cor das costas" value={config.accessories.backColor} onChange={(backColor) => patchSection('accessories', { backColor })} />
          )}

          <SelectField label="Mãos e pulsos" value={config.accessories.hands} options={HAND_ACCESSORY_OPTIONS} onChange={(hands) => patchSection('accessories', { hands })} />
          {config.accessories.hands !== 'none' && (
            <ColorField label="Cor das mãos" value={config.accessories.handsColor} onChange={(handsColor) => patchSection('accessories', { handsColor })} />
          )}

          <SelectField label="Máscara facial" value={config.accessories.facewear} options={FACEWEAR_OPTIONS} onChange={(facewear) => patchSection('accessories', { facewear })} />
          {config.accessories.facewear !== 'none' && (
            <ColorField label="Cor da máscara" value={config.accessories.facewearColor} onChange={(facewearColor) => patchSection('accessories', { facewearColor })} />
          )}

          <SelectField label="Brincos" value={config.accessories.earrings} options={EARRING_OPTIONS} onChange={(earrings) => patchSection('accessories', { earrings })} />
          {config.accessories.earrings !== 'none' && (
            <ColorField label="Cor dos brincos" value={config.accessories.earringsColor} onChange={(earringsColor) => patchSection('accessories', { earringsColor })} />
          )}

          <SelectField label="Cinto / Faixa" value={config.accessories.belt} options={BELT_OPTIONS} onChange={(belt) => patchSection('accessories', { belt })} />
          {config.accessories.belt !== 'none' && (
            <ColorField label="Cor do cinto" value={config.accessories.beltColor} onChange={(beltColor) => patchSection('accessories', { beltColor })} />
          )}
        </AccordionSection>

        {/* 13. Materiais e texturas */}
        <AccordionSection
          id="materials"
          index={13}
          title="Materiais e texturas"
          isOpen={isOpen('materials')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.materials)}
          onToggleLock={() => onToggleLock('materials')}
        >
          <SliderField label="Densidade poligonal" value={config.materials.polyDensity} min={0.5} max={1.5} defaultValue={1} onChange={(polyDensity) => patchSection('materials', { polyDensity })} />
          <SegmentedField
            label="Resolução de textura"
            value={String(config.materials.textureResolution) as '64' | '128' | '256' | '512'}
            options={[
              { id: '64', label: '64px' },
              { id: '128', label: '128px' },
              { id: '256', label: '256px' },
              { id: '512', label: '512px' },
            ]}
            onChange={(v) => patchSection('materials', { textureResolution: Number(v) as 64 | 128 | 256 | 512 })}
          />
          <SegmentedField
            label="Filtragem de textura"
            value={config.materials.textureFilter}
            options={[
              { id: 'linear', label: 'Suave (Linear)' },
              { id: 'nearest', label: 'Pixel (Nearest)' },
            ]}
            onChange={(textureFilter) => patchSection('materials', { textureFilter })}
          />
          <SliderField label="Rugosidade da pele" value={config.materials.skinRoughness} min={0.2} max={1} defaultValue={0.68} onChange={(skinRoughness) => patchSection('materials', { skinRoughness })} />
          <SliderField label="Relevo de tecido" value={config.materials.clothDetailStrength} min={0} max={1} defaultValue={0.55} onChange={(clothDetailStrength) => patchSection('materials', { clothDetailStrength })} />
          <SliderField label="Sombreamento pintado" value={config.materials.handPaintedShading} min={0} max={1} defaultValue={0.4} onChange={(handPaintedShading) => patchSection('materials', { handPaintedShading })} />
          <SwitchField label="Costuras e bordas" checked={config.materials.seamDetail} onChange={(seamDetail) => patchSection('materials', { seamDetail })} />

          <div className="pt-2 border-t border-[#ECEEF2] dark:border-[#222730] space-y-2.5">
            <span className="block text-[11px] font-semibold text-[#64748B]">Iluminação da cena</span>
            <SliderField label="Luz principal" value={viewport.keyLightIntensity} min={0.2} max={3.0} defaultValue={1.55} onChange={(keyLightIntensity) => onUpdateViewport({ keyLightIntensity })} />
            <SliderField label="Luz ambiente" value={viewport.ambientIntensity} min={0.1} max={1.8} defaultValue={0.72} onChange={(ambientIntensity) => onUpdateViewport({ ambientIntensity })} />
            <SliderField label="Reflexo HDRI" value={viewport.environmentIntensity} min={0} max={1.8} defaultValue={0.65} onChange={(environmentIntensity) => onUpdateViewport({ environmentIntensity })} />
            <SwitchField label="Sombras suaves" checked={viewport.shadowsEnabled} onChange={(shadowsEnabled) => onUpdateViewport({ shadowsEnabled })} />
          </div>
        </AccordionSection>

        {/* 14. Shaders */}
        <AccordionSection
          id="shader"
          index={14}
          title="Shaders"
          isOpen={isOpen('shader')}
          onToggle={onToggleAccordion}
          locked={Boolean(locks.shader)}
          onToggleLock={() => onToggleLock('shader')}
        >
          <SelectField
            label="Shader ativo"
            value={config.shader.activeShader}
            options={SHADER_CATALOG.map((s) => ({ id: s.id, label: s.label }))}
            onChange={(activeShader) =>
              onUpdateConfig((prev) => ({
                ...prev,
                materials:
                  activeShader === 'retro_ps1'
                    ? { ...prev.materials, textureResolution: 128, textureFilter: 'nearest' }
                    : activeShader === 'retro_n64'
                    ? { ...prev.materials, textureResolution: 128, textureFilter: 'linear' }
                    : prev.artStyle === 'highpoly' && (prev.shader.activeShader === 'retro_ps1' || prev.shader.activeShader === 'retro_n64')
                    ? { ...prev.materials, textureResolution: 512, textureFilter: 'linear' }
                    : prev.materials,
                shader: {
                  ...prev.shader,
                  activeShader,
                  outlineEnabled: activeShader === 'outline' ? true : activeShader === 'retro_ps1' || activeShader === 'retro_n64' ? false : prev.shader.outlineEnabled,
                  ps1VertexSnap: activeShader === 'retro_ps1' ? Math.max(0.45, prev.shader.ps1VertexSnap) : 0,
                  ps1AffineWarp: activeShader === 'retro_ps1' ? Math.max(0.32, prev.shader.ps1AffineWarp) : 0,
                  dithering: activeShader === 'retro_ps1' ? Math.max(0.5, prev.shader.dithering) : activeShader === 'pixelart' ? Math.max(0.35, prev.shader.dithering) : 0,
                  posterize: activeShader === 'retro_ps1' ? (prev.shader.posterize > 0 ? prev.shader.posterize : 12) : 0,
                },
              }))
            }
          />
          {activeShaderMeta && (
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
              {activeShaderMeta.description}
            </p>
          )}
          <SliderField label="Intensidade de luz" value={config.shader.lightIntensity} min={0.3} max={2.2} defaultValue={1.15} onChange={(lightIntensity) => patchSection('shader', { lightIntensity })} />
          <SliderField label="Níveis de sombra" value={config.shader.shadowSteps} min={2} max={6} step={1} defaultValue={3} onChange={(shadowSteps) => patchSection('shader', { shadowSteps })} />
          <SwitchField label="Contorno (Outline)" checked={config.shader.outlineEnabled} onChange={(outlineEnabled) => patchSection('shader', { outlineEnabled })} />
          {config.shader.outlineEnabled && (
            <>
              <SliderField label="Espessura contorno" value={config.shader.outlineThickness} min={0.005} max={0.04} step={0.001} defaultValue={0.014} onChange={(outlineThickness) => patchSection('shader', { outlineThickness })} />
              <ColorField label="Cor do contorno" value={config.shader.outlineColor} onChange={(outlineColor) => patchSection('shader', { outlineColor })} />
            </>
          )}
          <SliderField label="Saturação" value={config.shader.saturation} min={0} max={2} defaultValue={1.08} onChange={(saturation) => patchSection('shader', { saturation })} />
          <SliderField label="Contraste" value={config.shader.contrast} min={0.5} max={1.8} defaultValue={1.04} onChange={(contrast) => patchSection('shader', { contrast })} />
          <SliderField label="Dithering" value={config.shader.dithering} min={0} max={1} defaultValue={0} onChange={(dithering) => patchSection('shader', { dithering })} />
          <SliderField label="Granulação" value={config.shader.grain} min={0} max={1} defaultValue={0.06} onChange={(grain) => patchSection('shader', { grain })} />
          <SliderField label="Posterização" value={config.shader.posterize} min={0} max={16} step={1} defaultValue={0} onChange={(posterize) => patchSection('shader', { posterize })} />
          <SliderField label="Reflexo especular" value={config.shader.specularStrength} min={0} max={1} defaultValue={0.25} onChange={(specularStrength) => patchSection('shader', { specularStrength })} />
          <SliderField label="Ambient Occlusion" value={config.shader.aoStrength} min={0} max={1} defaultValue={0.35} onChange={(aoStrength) => patchSection('shader', { aoStrength })} />
          {config.shader.activeShader === 'pixelart' && (
            <SliderField label="Resolução virtual" value={config.shader.virtualResolution} min={48} max={320} step={8} defaultValue={256} onChange={(virtualResolution) => patchSection('shader', { virtualResolution })} />
          )}
          {config.shader.activeShader === 'retro_ps1' && (
            <div className="pt-2 border-t border-[#ECEEF2] dark:border-[#222730] space-y-2.5">
              <span className="block text-[11px] font-semibold text-[#64748B]">Simulação PS1 / N64</span>
              <SliderField label="Vertex Snapping" value={config.shader.ps1VertexSnap} min={0} max={1} defaultValue={0.5} onChange={(ps1VertexSnap) => patchSection('shader', { ps1VertexSnap })} />
              <SliderField label="Affine UV Mapping" value={config.shader.ps1AffineWarp} min={0} max={1} defaultValue={0.35} onChange={(ps1AffineWarp) => patchSection('shader', { ps1AffineWarp })} />
              <SliderField label="Instabilidade geométrica" value={config.shader.ps1Jitter} min={0} max={1} defaultValue={0} onChange={(ps1Jitter) => patchSection('shader', { ps1Jitter })} />
            </div>
          )}
        </AccordionSection>

        {/* 15. Rigging e poses */}
        <AccordionSection
          id="rig"
          index={15}
          title="Rigging e poses"
          isOpen={isOpen('rig')}
          onToggle={onToggleAccordion}
        >
          <SelectField
            label="Pose estática"
            value={config.rig.pose}
            options={[
              { id: 'neutral', label: 'Pose Neutra' },
              { id: 'tpose', label: 'T-Pose' },
              { id: 'apose', label: 'A-Pose' },
              { id: 'heroic', label: 'Heroica' },
              { id: 'relaxed', label: 'Relaxada' },
              { id: 'wave', label: 'Acenando' },
              { id: 'custom', label: 'Personalizada' },
            ]}
            onChange={(pose) => patchSection('rig', { pose, isPlaying: false })}
          />

          <div className="flex items-center gap-2 pt-1">
            <div className="flex-1">
              <SelectField
                label="Animação"
                value={config.rig.animation}
                options={[
                  { id: 'idle', label: 'Idle (Respiração)' },
                  { id: 'walk', label: 'Caminhada' },
                  { id: 'run', label: 'Corrida' },
                  { id: 'wave', label: 'Saudação' },
                  { id: 'jump', label: 'Salto' },
                  { id: 'none', label: 'Nenhuma' },
                ]}
                onChange={(animation) =>
                  patchSection('rig', { animation, isPlaying: animation !== 'none' })
                }
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                patchSection('rig', {
                  isPlaying: !config.rig.isPlaying,
                  animation: config.rig.animation === 'none' ? 'idle' : config.rig.animation,
                })
              }
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium rounded border transition-colors ${
                config.rig.isPlaying
                  ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1D4ED8] dark:text-[#93C5FD]'
                  : 'border-[#E2E5EA] dark:border-[#2C323F] text-[#181A1F] dark:text-[#F1F3F5] hover:bg-[#F4F5F7] dark:hover:bg-[#1E222A]'
              }`}
            >
              {config.rig.isPlaying ? <Pause size={13} weight="fill" /> : <Play size={13} weight="fill" />}
              <span>{config.rig.isPlaying ? 'Pausar loop' : 'Reproduzir loop'}</span>
            </button>
          </div>

          <SliderField
            label="Velocidade animação"
            value={config.rig.animationSpeed}
            min={0.25}
            max={2.5}
            defaultValue={1}
            unit="x"
            onChange={(animationSpeed) => patchSection('rig', { animationSpeed })}
          />
          <SwitchField
            label="Exibir esqueleto (Rig)"
            checked={config.rig.showSkeleton}
            onChange={(showSkeleton) => patchSection('rig', { showSkeleton })}
          />

          <div className="pt-2 border-t border-[#ECEEF2] dark:border-[#222730] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#64748B]">Controle de articulações</span>
              <button
                type="button"
                onClick={() =>
                  patchSection('rig', {
                    pose: 'custom',
                    customJoints: structuredClone(DEFAULT_CUSTOM_JOINTS),
                  })
                }
                className="text-[10.5px] text-[#2563EB] hover:underline"
              >
                Resetar juntas
              </button>
            </div>
            <SliderField label="Cabeça (Yaw)" value={config.rig.customJoints.head.y} min={-45} max={45} step={1} unit="°" onChange={(v) => patchJoint('head', 'y', v)} />
            <SliderField label="Coluna (Inclinação)" value={config.rig.customJoints.spine.x} min={-35} max={35} step={1} unit="°" onChange={(v) => patchJoint('spine', 'x', v)} />
            <SliderField label="Braço Esq. (Abrir)" value={config.rig.customJoints.upperArmL.z} min={-20} max={150} step={1} unit="°" onChange={(v) => patchJoint('upperArmL', 'z', v)} />
            <SliderField label="Braço Dir. (Abrir)" value={config.rig.customJoints.upperArmR.z} min={-150} max={20} step={1} unit="°" onChange={(v) => patchJoint('upperArmR', 'z', v)} />
            <SliderField label="Antebraço Esq." value={config.rig.customJoints.forearmL.x} min={-130} max={10} step={1} unit="°" onChange={(v) => patchJoint('forearmL', 'x', v)} />
            <SliderField label="Antebraço Dir." value={config.rig.customJoints.forearmR.x} min={-130} max={10} step={1} unit="°" onChange={(v) => patchJoint('forearmR', 'x', v)} />
            <SliderField label="Perna Esq." value={config.rig.customJoints.thighL.x} min={-70} max={60} step={1} unit="°" onChange={(v) => patchJoint('thighL', 'x', v)} />
            <SliderField label="Perna Dir." value={config.rig.customJoints.thighR.x} min={-70} max={60} step={1} unit="°" onChange={(v) => patchJoint('thighR', 'x', v)} />
          </div>
        </AccordionSection>

        {/* 16. Exportação */}
        <AccordionSection
          id="export"
          index={16}
          title="Exportação"
          isOpen={isOpen('export')}
          onToggle={onToggleAccordion}
        >
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
            Exporte malhas otimizadas com rig e animações para Blender, Unity, Unreal Engine e Godot.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onQuickExportFormat('glb')}
              className="px-2.5 py-1.5 text-[11.5px] font-medium rounded border border-[#E2E5EA] dark:border-[#2C323F] hover:border-[#2563EB] text-[#181A1F] dark:text-[#F1F3F5] transition-colors"
            >
              Exportar GLB
            </button>
            <button
              type="button"
              onClick={() => onQuickExportFormat('obj')}
              className="px-2.5 py-1.5 text-[11.5px] font-medium rounded border border-[#E2E5EA] dark:border-[#2C323F] hover:border-[#2563EB] text-[#181A1F] dark:text-[#F1F3F5] transition-colors"
            >
              Exportar OBJ
            </button>
            <button
              type="button"
              onClick={() => onQuickExportFormat('png')}
              className="px-2.5 py-1.5 text-[11.5px] font-medium rounded border border-[#E2E5EA] dark:border-[#2C323F] hover:border-[#2563EB] text-[#181A1F] dark:text-[#F1F3F5] transition-colors"
            >
              PNG Transparente
            </button>
            <button
              type="button"
              onClick={() => onQuickExportFormat('atlas')}
              className="px-2.5 py-1.5 text-[11.5px] font-medium rounded border border-[#E2E5EA] dark:border-[#2C323F] hover:border-[#2563EB] text-[#181A1F] dark:text-[#F1F3F5] transition-colors"
            >
              Atlas Facial PNG
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenExportModal}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-semibold rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors"
          >
            <DownloadSimple size={15} weight="bold" />
            <span>Configurar exportação avançada</span>
          </button>
        </AccordionSection>
      </div>
    </aside>
  );
};
