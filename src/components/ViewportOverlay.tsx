import React from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowsClockwise,
  ArrowsOut,
  Bone,
  Camera,
  Crosshair,
  Cube,
  CubeTransparent,
  DownloadSimple,
  GridFour,
  Keyboard,
  MagnifyingGlass,
  Moon,
  Pause,
  Play,
  Shuffle,
  SidebarSimple,
  SlidersHorizontal,
  Sphere,
  Sun,
  SunHorizon,
} from '@phosphor-icons/react';
import { SHADER_CATALOG } from '../core/catalog';
import {
  AnimationId,
  CameraPresetId,
  LightingPresetId,
  ModelStats,
  ShaderId,
  ViewportSettings,
} from '../types/character';

interface ViewportOverlayProps {
  viewport: ViewportSettings;
  onUpdateViewport: (patch: Partial<ViewportSettings>) => void;
  activeShader: ShaderId;
  onChangeShader: (shader: ShaderId) => void;
  onCustomizeShader: () => void;
  onCameraPreset: (preset: CameraPresetId) => void;
  onFrame: () => void;
  onScreenshot: () => void;
  onToggleFullscreen: () => void;
  stats: ModelStats;
  isPlaying: boolean;
  animation: AnimationId;
  onTogglePlay: () => void;
  showSkeleton: boolean;
  onToggleSkeleton: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRandomizeAll: () => void;
  onOpenExport: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenShortcuts: () => void;
  clayMode: boolean;
  onToggleClay: () => void;
  diagnosticOpen: boolean;
  onToggleDiagnostic: () => void;
  uiHidden: boolean;
}

const CAMERA_VIEWS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'threeQuarter', label: '3/4' },
  { id: 'front', label: 'Frente' },
  { id: 'side', label: 'Lateral' },
  { id: 'back', label: 'Costas' },
  { id: 'face', label: 'Rosto' },
];

const LIGHTING_OPTIONS: Array<{ id: LightingPresetId; label: string }> = [
  { id: 'studio', label: 'Estúdio' },
  { id: 'warm', label: 'Quente' },
  { id: 'cool', label: 'Frio' },
  { id: 'dramatic', label: 'Dramático' },
  { id: 'flat', label: 'Neutro' },
];

export const ViewportOverlay: React.FC<ViewportOverlayProps> = ({
  viewport,
  onUpdateViewport,
  activeShader,
  onChangeShader,
  onCustomizeShader,
  onCameraPreset,
  onFrame,
  onScreenshot,
  onToggleFullscreen,
  stats,
  isPlaying,
  animation,
  onTogglePlay,
  showSkeleton,
  onToggleSkeleton,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRandomizeAll,
  onOpenExport,
  theme,
  onToggleTheme,
  inspectorOpen,
  onToggleInspector,
  onOpenShortcuts,
  clayMode,
  onToggleClay,
  diagnosticOpen,
  onToggleDiagnostic,
  uiHidden,
}) => {
  if (uiHidden) return null;

  const activeBtnClass =
    'bg-[#CCFBF1] dark:bg-[#0F766E]/35 text-[#0F766E] dark:text-[#5EEAD4]';
  const idleBtnClass =
    'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#232936]';

  return (
    <>
      {/* Top-Left: Brand Identity & Compact Mesh Telemetry (zero backdrop-blur over WebGL) */}
      <div className="absolute top-3.5 left-3.5 z-10 flex items-center gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl px-3 py-1.5 shadow-sm">
          <span className="w-6 h-6 rounded-lg bg-[#0F766E] text-white flex items-center justify-center shrink-0">
            <Cube size={14} weight="fill" />
          </span>
          <div className="leading-none">
            <span className="text-[12.5px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              PolyForge
            </span>
            <span className="text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8] ml-1.5">
              Estúdio 3D
            </span>
          </div>
        </div>

        <div
          data-testid="model-stats"
          className="hidden sm:flex items-center gap-1.5 text-[10.5px] font-mono-num text-[#475569] dark:text-[#94A3B8] bg-white/95 dark:bg-[#161920]/95 border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl px-2.5 py-1.5 shadow-xs"
        >
          <span>{stats.triangles.toLocaleString('pt-BR')} tris</span>
          <span aria-hidden="true">·</span>
          <span>{stats.meshes} meshes</span>
          <span aria-hidden="true">·</span>
          <span>{stats.materials} mats</span>
        </div>
      </div>

      {/* Top-Right: Camera Views, Quick Shader, Theme, Shortcuts & Sidebar Toggle */}
      <div className="absolute top-3.5 right-3.5 z-10 flex flex-wrap items-center justify-end gap-1.5 pointer-events-none">
        <div className="pointer-events-auto flex items-center bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl p-1 shadow-sm">
          {CAMERA_VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              onClick={() => onCameraPreset(view.id)}
              className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${idleBtnClass}`}
            >
              {view.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto hidden lg:flex items-center gap-1 bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl pl-2.5 pr-1 h-8 shadow-sm">
          <label htmlFor="vp-shader-select" className="sr-only">
            Shader ativo
          </label>
          <select
            id="vp-shader-select"
            value={activeShader}
            onChange={(e) => onChangeShader(e.target.value as ShaderId)}
            className="bg-transparent text-[11px] font-semibold text-[#1E293B] dark:text-[#E2E8F0] focus:outline-none cursor-pointer"
          >
            {SHADER_CATALOG.map((sh) => (
              <option key={sh.id} value={sh.id} className="bg-white dark:bg-[#161920]">
                {sh.label}
              </option>
            ))}
          </select>
          <span className="w-px h-3.5 bg-[#E2E8F0] dark:bg-[#272E3B]" aria-hidden="true" />
          <button
            type="button"
            onClick={onCustomizeShader}
            title="Personalizar shader"
            aria-label="Personalizar shader"
            className={`p-1 rounded-lg transition-colors ${idleBtnClass}`}
          >
            <SlidersHorizontal size={14} />
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-0.5 bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl p-1 shadow-sm">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            className={`p-1.5 rounded-lg transition-colors ${idleBtnClass}`}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Atalhos de teclado"
            aria-label="Atalhos de teclado"
            className={`p-1.5 rounded-lg transition-colors ${idleBtnClass}`}
          >
            <Keyboard size={15} />
          </button>

          <button
            type="button"
            onClick={onToggleInspector}
            aria-pressed={inspectorOpen}
            title={inspectorOpen ? 'Recolher painel de personalização' : 'Abrir painel de personalização'}
            aria-label={inspectorOpen ? 'Recolher painel de personalização' : 'Abrir painel de personalização'}
            className={`p-1.5 rounded-lg transition-colors ${
              inspectorOpen ? activeBtnClass : idleBtnClass
            }`}
          >
            <SidebarSimple size={15} />
          </button>
        </div>
      </div>

      {/* Bottom-Left: Viewport Inspection Tools & Lighting */}
      <div className="absolute bottom-3.5 left-3.5 z-10 flex flex-wrap items-center gap-1.5 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-0.5 bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl p-1 shadow-sm">
          <button
            type="button"
            onClick={onFrame}
            title="Enquadrar personagem (F)"
            aria-label="Enquadrar personagem"
            className={`p-1.5 rounded-lg transition-colors ${idleBtnClass}`}
          >
            <Crosshair size={15} />
          </button>

          <button
            type="button"
            onClick={() => onUpdateViewport({ autoRotate: !viewport.autoRotate })}
            aria-pressed={viewport.autoRotate}
            title="Rotação automática"
            aria-label="Alternar rotação automática"
            className={`p-1.5 rounded-lg transition-colors ${
              viewport.autoRotate ? activeBtnClass : idleBtnClass
            }`}
          >
            <ArrowsClockwise size={15} />
          </button>

          <button
            type="button"
            onClick={() => onUpdateViewport({ showGrid: !viewport.showGrid })}
            aria-pressed={viewport.showGrid}
            title="Alternar Grid (G)"
            aria-label="Alternar grid"
            className={`p-1.5 rounded-lg transition-colors ${
              viewport.showGrid ? activeBtnClass : idleBtnClass
            }`}
          >
            <GridFour size={15} />
          </button>

          <button
            type="button"
            onClick={() => onUpdateViewport({ wireframe: !viewport.wireframe })}
            aria-pressed={viewport.wireframe}
            title="Alternar Wireframe (W)"
            aria-label="Alternar wireframe"
            className={`p-1.5 rounded-lg transition-colors ${
              viewport.wireframe ? activeBtnClass : idleBtnClass
            }`}
          >
            <CubeTransparent size={15} />
          </button>

          <button
            type="button"
            onClick={onToggleSkeleton}
            aria-pressed={showSkeleton}
            title="Exibir esqueleto / rig"
            aria-label="Alternar visualização do esqueleto"
            className={`p-1.5 rounded-lg transition-colors ${
              showSkeleton ? activeBtnClass : idleBtnClass
            }`}
          >
            <Bone size={15} />
          </button>

          <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#272E3B] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleClay}
            aria-pressed={clayMode}
            data-testid="toggle-clay-btn"
            title="Modo Clay neutro (sem texturas e sem outlines)"
            aria-label="Alternar modo Clay neutro"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
              clayMode ? activeBtnClass : idleBtnClass
            }`}
          >
            <Sphere size={14} weight={clayMode ? 'fill' : 'regular'} />
            <span>Clay</span>
          </button>

          <button
            type="button"
            onClick={onToggleDiagnostic}
            aria-pressed={diagnosticOpen}
            data-testid="toggle-diagnostic-btn"
            title="Painel de diagnóstico geométrico, pilotos e colisões"
            aria-label="Alternar painel de diagnóstico"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
              diagnosticOpen ? activeBtnClass : idleBtnClass
            }`}
          >
            <MagnifyingGlass size={14} weight={diagnosticOpen ? 'bold' : 'regular'} />
            <span>Diagnóstico</span>
          </button>

          <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#272E3B] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onScreenshot}
            title="Capturar PNG"
            aria-label="Capturar PNG"
            className={`p-1.5 rounded-lg transition-colors ${idleBtnClass}`}
          >
            <Camera size={15} />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title="Tela cheia"
            aria-label="Alternar tela cheia"
            className={`p-1.5 rounded-lg transition-colors ${idleBtnClass}`}
          >
            <ArrowsOut size={15} />
          </button>
        </div>

        <div className="pointer-events-auto hidden md:flex items-center gap-1.5 bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl px-2.5 h-8 shadow-sm">
          <SunHorizon size={14} className="text-[#64748B]" />
          <label htmlFor="vp-lighting-select" className="sr-only">
            Ambiente de iluminação
          </label>
          <select
            id="vp-lighting-select"
            value={viewport.lightingPreset}
            onChange={(e) => onUpdateViewport({ lightingPreset: e.target.value as LightingPresetId })}
            className="bg-transparent text-[11px] font-medium text-[#334155] dark:text-[#E2E8F0] focus:outline-none cursor-pointer"
          >
            {LIGHTING_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-white dark:bg-[#161920]">
                {opt.label}
              </option>
            ))}
          </select>
          <span className="w-px h-3.5 bg-[#E2E8F0] dark:bg-[#272E3B]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => onUpdateViewport({ transparentBg: !viewport.transparentBg })}
            aria-pressed={viewport.transparentBg}
            title="Fundo transparente"
            className={`px-1.5 py-0.5 text-[10.5px] font-semibold rounded-md transition-colors ${
              viewport.transparentBg ? activeBtnClass : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A]'
            }`}
          >
            Alpha
          </button>
        </div>
      </div>

      {/* Bottom-Right: Playback, History, Randomize & Emerald Primary Export CTA */}
      <div className="absolute bottom-3.5 right-3.5 z-10 flex items-center gap-1.5 pointer-events-auto">
        <div className="flex items-center gap-0.5 bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl p-1 shadow-sm">
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? `Pausar (${animation})` : 'Reproduzir animação'}
            aria-label={isPlaying ? 'Pausar animação' : 'Reproduzir animação'}
            className={`p-1.5 rounded-lg transition-colors ${
              isPlaying ? activeBtnClass : idleBtnClass
            }`}
          >
            {isPlaying ? <Pause size={15} weight="fill" /> : <Play size={15} weight="fill" />}
          </button>

          <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#272E3B] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            aria-label="Desfazer"
            className={`p-1.5 rounded-lg transition-colors disabled:opacity-35 disabled:pointer-events-none ${idleBtnClass}`}
          >
            <ArrowCounterClockwise size={15} />
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Refazer (Ctrl+Y)"
            aria-label="Refazer"
            className={`p-1.5 rounded-lg transition-colors disabled:opacity-35 disabled:pointer-events-none ${idleBtnClass}`}
          >
            <ArrowClockwise size={15} />
          </button>
        </div>

        <button
          type="button"
          onClick={onRandomizeAll}
          title="Gerar personagem aleatório (R)"
          className="h-9 px-3 rounded-xl bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] hover:border-[#0F766E] dark:hover:border-[#14B8A6] text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] shadow-sm inline-flex items-center gap-1.5 transition-colors"
        >
          <Shuffle size={15} className="text-[#0F766E] dark:text-[#5EEAD4]" />
          <span>Aleatório</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title="Exportar modelo 3D (Ctrl+E)"
          className="h-9 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#0D665F] text-white text-[12px] font-semibold shadow-sm inline-flex items-center gap-1.5 transition-colors"
        >
          <DownloadSimple size={15} weight="bold" />
          <span>Exportar</span>
        </button>
      </div>
    </>
  );
};
