import React, { useEffect, useState } from 'react';
import {
  ArrowCounterClockwise,
  Check,
  CoatHanger,
  Palette,
  PersonArmsSpread,
  Scissors,
  Smiley,
} from '@phosphor-icons/react';
import { ColorPalette } from '../../core/catalog';
import { adaptCharacterToGender } from '../../core/prng';
import { isOnePieceDress, isOnePieceOverall } from '../../engine/garments/layers';
import {
  ArtStyleId,
  CharacterConfig,
  CharacterPreset,
  LockableSection,
  LocksMap,
  ShaderId,
  ViewportSettings,
} from '../../types/character';
import { AccordionSection } from '../InspectorControls';
import { AccordionId, getSectionMeta } from './sectionMeta';
import { useSectionPatches } from './useSectionPatches';
import { QuickExportFormat } from './types';
import { PresetsSection } from './sections/PresetsSection';
import { BodySection } from './sections/BodySection';
import { HeadSection } from './sections/HeadSection';
import { FaceSection } from './sections/FaceSection';
import { EyesSection } from './sections/EyesSection';
import { HairSection } from './sections/HairSection';
import { TopSection } from './sections/TopSection';
import { BottomSection } from './sections/BottomSection';
import { FootwearSection } from './sections/FootwearSection';
import { AccessoriesSection } from './sections/AccessoriesSection';
import { MaterialsSection } from './sections/MaterialsSection';
import { ShaderSection } from './sections/ShaderSection';
import { RigSection } from './sections/RigSection';
import { ExportSection } from './sections/ExportSection';

export type InspectorTabId = 'body' | 'face' | 'hair' | 'outfit' | 'studio';

export interface InspectorFocusRequest {
  tab: InspectorTabId;
  card?: AccordionId;
  nonce: number;
}

interface TabDef {
  id: InspectorTabId;
  label: string;
  icon: React.ReactNode;
}

const INSPECTOR_TABS: readonly TabDef[] = [
  { id: 'body', label: 'Corpo', icon: <PersonArmsSpread size={15} weight="duotone" /> },
  { id: 'face', label: 'Rosto', icon: <Smiley size={15} weight="duotone" /> },
  { id: 'hair', label: 'Cabelo', icon: <Scissors size={15} weight="duotone" /> },
  { id: 'outfit', label: 'Roupas', icon: <CoatHanger size={15} weight="duotone" /> },
  { id: 'studio', label: 'Estúdio', icon: <Palette size={15} weight="duotone" /> },
];

const INITIAL_OPEN_CARDS: Record<AccordionId, boolean> = {
  assetType: false,
  artStyle: false,
  presets: false,
  body: true,
  head: true,
  eyes: true,
  face: false,
  hair: true,
  top: true,
  bottom: true,
  footwear: false,
  accessories: true,
  shader: true,
  materials: true,
  rig: false,
  export: false,
};

export interface InspectorPanelProps {
  config: CharacterConfig;
  viewport: ViewportSettings;
  locks: LocksMap;
  openAccordions: string[];
  customPresets: CharacterPreset[];
  onToggleAccordion: (id: AccordionId) => void;
  onExpandCollapseAll: (expand: boolean) => void;
  onToggleLock: (key: string) => void;
  onUpdateConfig: (updater: (prev: CharacterConfig) => CharacterConfig) => void;
  onSelectArtStyle: (style: ArtStyleId) => void;
  onRandomizeSection: (section: LockableSection) => void;
  onApplySeed: (seed: string) => void;
  onResetCharacter: () => void;
  onApplyPreset: (preset: CharacterPreset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onImportJson: (jsonText: string) => void;
  onApplyPalette: (palette: ColorPalette) => void;
  onUpdateViewport: (patch: Partial<ViewportSettings>) => void;
  onChangeShader: (shader: ShaderId) => void;
  onOpenExportModal: () => void;
  onQuickExportFormat: (format: QuickExportFormat) => void;
  focusSectionRequest?: InspectorFocusRequest | null;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  config,
  viewport,
  locks,
  customPresets,
  onToggleLock,
  onUpdateConfig,
  onRandomizeSection,
  onApplySeed,
  onResetCharacter,
  onApplyPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onImportJson,
  onApplyPalette,
  onUpdateViewport,
  onChangeShader,
  onOpenExportModal,
  onQuickExportFormat,
  focusSectionRequest,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTabId>('body');
  const [openCards, setOpenCards] = useState<Record<AccordionId, boolean>>(INITIAL_OPEN_CARDS);
  const [seedDraft, setSeedDraft] = useState(config.seed);

  useEffect(() => {
    setSeedDraft(config.seed);
  }, [config.seed]);

  useEffect(() => {
    if (!focusSectionRequest) return;
    setActiveTab(focusSectionRequest.tab);
    if (focusSectionRequest.card) {
      setOpenCards((prev) => ({ ...prev, [focusSectionRequest.card!]: true }));
    }
  }, [focusSectionRequest]);

  const { patch, patchJoint, patchExpression } = useSectionPatches(onUpdateConfig);
  const onePieceKind: 'dress' | 'overall' | null = isOnePieceDress(config)
    ? 'dress'
    : isOnePieceOverall(config)
    ? 'overall'
    : null;

  const toggleCard = (id: AccordionId) => {
    setOpenCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSeedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = seedDraft.trim();
    if (cleaned) onApplySeed(cleaned);
  };

  const card = (id: AccordionId, content: React.ReactNode, customTitle?: string) => {
    const meta = getSectionMeta(id);
    const lockKey = meta.lockKey;

    return (
      <AccordionSection
        key={id}
        id={id}
        title={customTitle ?? meta.title}
        isOpen={Boolean(openCards[id])}
        onToggle={() => toggleCard(id)}
        locked={lockKey ? Boolean(locks[lockKey]) : undefined}
        onToggleLock={lockKey ? () => onToggleLock(lockKey) : undefined}
        onRandomize={meta.randomizable && lockKey ? () => onRandomizeSection(lockKey) : undefined}
      >
        {content}
      </AccordionSection>
    );
  };

  return (
    <aside
      aria-label="Painel de personalização"
      className="h-full flex flex-col bg-[#F8FAFC] dark:bg-[#12151B] border-l border-[#E2E8F0] dark:border-[#242A35] select-none"
    >
      {/* Compact Studio Header with Seed & Reset */}
      <div className="shrink-0 px-3.5 pt-3 pb-2.5 bg-white dark:bg-[#161920] border-b border-[#E2E8F0] dark:border-[#242A35] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
              Personalização
            </h2>
            <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
              Anatomia, vestuário e shaders procedurais
            </p>
          </div>
          <button
            type="button"
            onClick={onResetCharacter}
            title="Restaurar personagem padrão"
            aria-label="Restaurar personagem padrão"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2E8F0] dark:border-[#2A3140] bg-white dark:bg-[#1B1F28] text-[10.5px] font-medium text-[#475569] dark:text-[#CBD5E1] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white transition-colors"
          >
            <ArrowCounterClockwise size={12} />
            <span>Restaurar</span>
          </button>
        </div>

        <form onSubmit={handleSeedSubmit} className="flex items-center gap-1.5">
          <div className="flex-1 flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#2A3140] bg-[#F8FAFC] dark:bg-[#12151B] px-2 h-7 focus-within:border-[#0F766E] dark:focus-within:border-[#14B8A6] transition-colors">
            <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#94A3B8] mr-1.5">
              Seed
            </span>
            <input
              type="text"
              value={seedDraft}
              onChange={(e) => setSeedDraft(e.target.value)}
              aria-label="Código da seed"
              placeholder="PF-XXXX"
              className="w-full bg-transparent text-[11px] font-mono-num text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            title="Aplicar seed"
            aria-label="Aplicar seed"
            className="h-7 px-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0D665F] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
          >
            <Check size={12} weight="bold" />
            <span>Aplicar</span>
          </button>
        </form>
      </div>

      {/* PolyCraft-inspired 5-Tab Bar */}
      <nav
        aria-label="Categorias de customização"
        role="tablist"
        className="shrink-0 grid grid-cols-5 bg-white dark:bg-[#161920] border-b border-[#E2E8F0] dark:border-[#242A35] px-1.5 pt-1"
      >
        {INSPECTOR_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`inspector-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10.5px] font-semibold border-b-2 transition-colors ${
                active
                  ? 'border-[#0F766E] dark:border-[#14B8A6] text-[#0F766E] dark:text-[#5EEAD4]'
                  : 'border-transparent text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {tab.icon}
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Scrollable Tab Workspace */}
      <div
        className="flex-1 overflow-y-auto studio-scroll p-3 space-y-2.5"
        tabIndex={0}
        aria-label="Controles da categoria ativa"
      >
        {activeTab === 'body' && (
          <>
            {card(
              'body',
              <BodySection
                value={config.body}
                onPatch={(patchValues) => patch('body', patchValues)}
                onGenderChange={(gender) =>
                  onUpdateConfig((prev) => adaptCharacterToGender(prev, gender))
                }
                locks={locks}
                onToggleLock={onToggleLock}
              />,
              'Anatomia e proporções'
            )}
            {card(
              'presets',
              <PresetsSection
                config={config}
                customPresets={customPresets}
                onApplySeed={onApplySeed}
                onApplyPreset={onApplyPreset}
                onSaveCustomPreset={onSaveCustomPreset}
                onDeleteCustomPreset={onDeleteCustomPreset}
                onImportJson={onImportJson}
                onApplyPalette={onApplyPalette}
              />,
              'Presets, paletas e JSON'
            )}
          </>
        )}

        {activeTab === 'face' && (
          <>
            {card(
              'head',
              <HeadSection value={config.head} onPatch={(values) => patch('head', values)} />,
              'Estrutura craniana'
            )}
            {card(
              'eyes',
              <EyesSection
                value={config.eyes}
                onPatch={(values) => patch('eyes', values)}
                onExpressionChange={(expression) =>
                  patchExpression(expression, config.eyes.eyebrowStyle)
                }
              />,
              'Olhos e expressões'
            )}
            {card(
              'face',
              <FaceSection
                value={config.face}
                onPatch={(values) => patch('face', values)}
                isChild={config.body.age === 'child'}
              />,
              'Detalhes faciais e barba'
            )}
          </>
        )}

        {activeTab === 'hair' && (
          <>
            {card(
              'hair',
              <HairSection value={config.hair} onPatch={(values) => patch('hair', values)} />,
              'Corte, mechas e pintura'
            )}
          </>
        )}

        {activeTab === 'outfit' && (
          <>
            {card(
              'top',
              <TopSection
                value={config.top}
                onPatch={(values) => patch('top', values)}
                locks={locks}
                onToggleLock={onToggleLock}
              />,
              onePieceKind === 'dress'
                ? 'Vestido (peça única)'
                : onePieceKind === 'overall'
                ? 'Macacão (peça única)'
                : 'Parte superior'
            )}
            {card(
              'bottom',
              <BottomSection
                value={config.bottom}
                onPatch={(values) => patch('bottom', values)}
                onePieceKind={onePieceKind}
                onSwitchToSeparateOutfit={() =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    top: { ...prev.top, style: 'tshirt' },
                    bottom: {
                      ...prev.bottom,
                      style:
                        prev.bottom.style === 'dress_skirt' || prev.bottom.style === 'overalls'
                          ? 'jeans'
                          : prev.bottom.style,
                    },
                  }))
                }
              />,
              'Parte inferior'
            )}
            {card(
              'footwear',
              <FootwearSection
                value={config.footwear}
                onPatch={(values) => patch('footwear', values)}
              />,
              'Calçados'
            )}
            {card(
              'accessories',
              <AccessoriesSection
                value={config.accessories}
                onPatch={(values) => patch('accessories', values)}
              />,
              'Acessórios'
            )}
          </>
        )}

        {activeTab === 'studio' && (
          <>
            {card(
              'shader',
              <ShaderSection
                value={config.shader}
                onPatch={(values) => patch('shader', values)}
                onChangeShader={onChangeShader}
              />,
              'Shaders e renderização'
            )}
            {card(
              'materials',
              <MaterialsSection
                value={config.materials}
                onPatch={(values) => patch('materials', values)}
                viewport={viewport}
                onUpdateViewport={onUpdateViewport}
              />,
              'Superfície e estúdio'
            )}
            {card(
              'rig',
              <RigSection
                value={config.rig}
                onPatch={(values) => patch('rig', values)}
                onPatchJoint={patchJoint}
              />,
              'Rig, pose e animação'
            )}
            {card(
              'export',
              <ExportSection
                onQuickExportFormat={onQuickExportFormat}
                onOpenExportModal={onOpenExportModal}
              />,
              'Exportação rápida'
            )}
          </>
        )}
      </div>
    </aside>
  );
};
