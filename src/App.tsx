import { useCallback, useEffect, useRef, useState } from 'react';
import { DiagnosticDrawer } from './components/DiagnosticDrawer';
import { ExportModal } from './components/ExportModal';
import { InspectorFocusRequest, InspectorPanel } from './components/InspectorPanel';
import { ACCORDION_IDS, AccordionId } from './components/inspector/sectionMeta';
import { QuickExportFormat } from './components/inspector/types';
import { ShortcutsModal } from './components/ShortcutsModal';
import { ViewportOverlay } from './components/ViewportOverlay';
import { ColorPalette, DEFAULT_CHARACTER_CONFIG } from './core/catalog';
import { clonePilotConfig, getPilotCharacterById, PilotCharacterId } from './core/pilotCharacters';
import {
  DEFAULT_DIAGNOSTIC_SETTINGS,
  DiagnosticDisplaySettings,
  DiagnosticSessionReport,
} from './engine/diagnostics/types';
import { ContactDiagnostic } from './engine/collision/staticSolver';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from './core/history';
import {
  applyArtStyleIdentity,
  enforceCompatibility,
  generateSeedCode,
  randomizeCharacter,
} from './core/prng';
import { applyColorPalette, resolveShaderSelection } from './core/configUpdate';
import { createQuickExportOptions, resolveExportFileName } from './core/exportDefaults';
import { useInspectorResize } from './hooks/useInspectorResize';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useNotice } from './hooks/useNotice';
import { usePersistedStudioState } from './hooks/usePersistedStudioState';
import { useStudioTestHarness } from './hooks/useStudioTestHarness';
import { parseCharacterJson, parseCharacterPreset } from './core/schema';
import { PersistedStudioState, SCHEMA_VERSION, loadPersistedState } from './core/storage';
import { exportCharacterAsset } from './engine/exporters';
import { StudioViewportEngine } from './engine/viewportEngine';
import { preloadGarmentDecals } from './engine/textures/decalAssets';
import {
  ArtStyleId,
  CameraPresetId,
  CharacterConfig,
  CharacterPreset,
  ExportOptions,
  LockableSection,
  ModelStats,
  ShaderId,
  ShortcutMap,
  ViewportSettings,
} from './types/character';

function createPresetId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `custom_${crypto.randomUUID()}`;
  }
  return `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const initialStateRef = useRef<PersistedStudioState | null>(null);
  if (!initialStateRef.current) {
    initialStateRef.current = loadPersistedState();
  }
  const initial = initialStateRef.current;

  const [history, setHistory] = useState(() => createHistory<CharacterConfig>(initial.character));
  const [theme, setTheme] = useState<'light' | 'dark'>(initial.theme);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(initial.inspectorOpen);
  const [uiHidden, setUiHidden] = useState<boolean>(false);
  const [openAccordions, setOpenAccordions] = useState<string[]>(initial.openAccordions);
  const [viewport, setViewport] = useState<ViewportSettings>(initial.viewport);
  const [locks, setLocks] = useState(initial.locks);
  const [customPresets, setCustomPresets] = useState<CharacterPreset[]>(initial.customPresets);
  const [shortcuts, setShortcuts] = useState<ShortcutMap>(initial.shortcuts);
  const [stats, setStats] = useState<ModelStats>({
    triangles: 0,
    vertices: 0,
    materials: 0,
    meshes: 0,
    drawCalls: 0,
  });

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [diagnosticDrawerOpen, setDiagnosticDrawerOpen] = useState(false);
  const [diagnosticSettings, setDiagnosticSettings] = useState<DiagnosticDisplaySettings>({
    ...DEFAULT_DIAGNOSTIC_SETTINGS,
  });
  const [diagnosticReport, setDiagnosticReport] = useState<DiagnosticSessionReport | null>(null);
  const [activePilotId, setActivePilotId] = useState<PilotCharacterId | null>(null);
  const [focusSectionRequest, setFocusSectionRequest] = useState<InspectorFocusRequest | null>(null);
  const { notice, showNotice } = useNotice();
  const {
    width: inspectorWidth,
    separatorProps,
  } = useInspectorResize(initial.inspectorWidth);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const viewportAreaRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudioViewportEngine | null>(null);
  const randomizeRevisionRef = useRef(0);

  const config = history.present;
  const configRef = useRef(config);
  const viewportRef = useRef(viewport);
  configRef.current = config;
  viewportRef.current = viewport;

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Mount Three.js StudioViewportEngine ONCE inside the isolated ref container.
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new StudioViewportEngine(
      mount,
      initial.character,
      initial.viewport,
      (nextStats) => setStats(nextStats)
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // The engine owns the initial config; later changes flow through updateCharacter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push character and viewport changes into the engine incrementally.
  useEffect(() => {
    engineRef.current?.updateCharacter(config);
  }, [config]);

  // Decal images are decoded asynchronously. Rebuild once they are ready so a
  // persisted print appears without asking the user to touch a control.
  const garmentDecals = [...config.top.decals, ...config.bottom.decals];
  const decalKey = garmentDecals
    .filter((decal) => decal.enabled)
    .map((decal) => decal.src)
    .join('|');
  useEffect(() => {
    if (!decalKey) return undefined;
    let cancelled = false;
    void preloadGarmentDecals(garmentDecals).then(() => {
      if (!cancelled) engineRef.current?.refreshCharacter();
    });
    return () => {
      cancelled = true;
    };
    // `decalKey` already summarizes every image used by the character.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decalKey]);

  useEffect(() => {
    engineRef.current?.applyViewportSettings(viewport);
  }, [viewport]);

  useStudioTestHarness({
    getEngine: () => engineRef.current,
    getConfig: () => configRef.current,
    getViewport: () => viewportRef.current,
    commitConfig: (next) => setHistory((prev) => pushHistory(prev, next)),
  });

  usePersistedStudioState({
    version: SCHEMA_VERSION,
    theme,
    inspectorWidth,
    inspectorOpen,
    openAccordions,
    character: config,
    viewport,
    locks,
    customPresets,
    shortcuts,
  });

  const updateConfig = useCallback((updater: (prev: CharacterConfig) => CharacterConfig) => {
    setHistory((prev) => {
      const next = enforceCompatibility(updater(prev.present));
      return pushHistory(prev, next);
    });
  }, []);

  const handleSelectArtStyle = useCallback((style: ArtStyleId) => {
    setHistory((prev) => pushHistory(prev, applyArtStyleIdentity(prev.present, style)));
  }, []);

  const handleRandomizeAll = useCallback(() => {
    const newSeed = generateSeedCode();
    setHistory((prev) => pushHistory(prev, randomizeCharacter(prev.present, newSeed, locks)));
    showNotice(`Personagem gerado (${newSeed})`);
  }, [locks, showNotice]);

  const handleResetCharacter = useCallback(() => {
    setHistory((prev) => pushHistory(prev, structuredClone(DEFAULT_CHARACTER_CONFIG)));
    showNotice('Personagem restaurado para o padrão.');
  }, [showNotice]);

  const handleRandomizeSection = useCallback(
    (section: LockableSection) => {
      const revision = randomizeRevisionRef.current++;
      const salt = `${config.seed}:section:${section}:${revision}`;
      setHistory((prev) =>
        pushHistory(prev, randomizeCharacter(prev.present, salt, locks, section))
      );
    },
    [config.seed, locks]
  );

  const handleApplySeed = useCallback(
    (seedStr: string) => {
      setHistory((prev) => pushHistory(prev, randomizeCharacter(prev.present, seedStr, locks)));
      showNotice(`Seed aplicada: ${seedStr}`);
    },
    [locks, showNotice]
  );

  const handleApplyPreset = useCallback(
    (preset: CharacterPreset) => {
      const validated = parseCharacterPreset(preset);
      if (!validated) {
        showNotice('Preset inválido: configuração ausente ou incompatível.');
        return;
      }
      setHistory((prev) => pushHistory(prev, validated.config));
      showNotice(`Preset carregado: ${validated.name}`);
    },
    [showNotice]
  );

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const item: CharacterPreset = {
        id: createPresetId(),
        name,
        description: `Seed ${config.seed}`,
        artStyle: config.artStyle,
        isCustom: true,
        createdAt: Date.now(),
        config: structuredClone(config),
      };
      setCustomPresets((prev) => [item, ...prev]);
      showNotice(`Preset "${name}" salvo localmente.`);
    },
    [config, showNotice]
  );

  const handleDeleteCustomPreset = useCallback((id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleImportJson = useCallback(
    (jsonText: string) => {
      const loaded = parseCharacterJson(jsonText);
      if (!loaded) {
        showNotice('Arquivo JSON inválido para personagem PolyForge.');
        return;
      }
      setHistory((prev) => pushHistory(prev, loaded));
      showNotice(`Personagem importado (${loaded.seed}).`);
    },
    [showNotice]
  );

  const handleToggleTheme = useCallback(() => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    setViewport((vp) => {
      if (vp.backgroundColor === '#EAECEF' && nextTheme === 'dark') {
        return { ...vp, backgroundColor: '#191D24' };
      }
      if (vp.backgroundColor === '#191D24' && nextTheme === 'light') {
        return { ...vp, backgroundColor: '#EAECEF' };
      }
      return vp;
    });
  }, [theme]);

  const handleToggleAccordion = useCallback((id: AccordionId) => {
    setOpenAccordions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleExpandCollapseAll = useCallback((expand: boolean) => {
    setOpenAccordions(expand ? [...ACCORDION_IDS] : []);
  }, []);

  const handleToggleLock = useCallback((key: string) => {
    setLocks((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleUpdateViewport = useCallback((patch: Partial<ViewportSettings>) => {
    setViewport((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeShader = useCallback(
    (shader: ShaderId) => {
      updateConfig((prev) => ({ ...prev, ...resolveShaderSelection(prev, shader) }));
    },
    [updateConfig]
  );

  const handleCustomizeShader = useCallback(() => {
    setUiHidden(false);
    setInspectorOpen(true);
    setFocusSectionRequest({ tab: 'studio', card: 'shader', nonce: Date.now() });
  }, []);

  const handleApplyPalette = useCallback(
    (palette: ColorPalette) => {
      updateConfig((prev) => applyColorPalette(prev, palette));
    },
    [updateConfig]
  );

  const handleCameraPreset = useCallback((preset: CameraPresetId) => {
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleFrame = useCallback(() => {
    engineRef.current?.frameCharacter(true);
  }, []);

  const handleExport = useCallback(
    async (options: ExportOptions) => {
      const engine = engineRef.current;
      if (!engine) return;
      const result = await exportCharacterAsset({
        rig: engine.character.rig,
        metrics: engine.character.metrics,
        config,
        options,
        capturePng: (transparent, res) => engine.captureScreenshotPng(transparent, res),
      });
      showNotice(result.message);
    },
    [config, showNotice]
  );

  const handleQuickExport = useCallback(
    (format: QuickExportFormat) => {
      void handleExport(
        createQuickExportOptions(format, resolveExportFileName(undefined, config.seed))
      ).catch((error: unknown) => {
        showNotice(error instanceof Error ? error.message : 'Falha inesperada na exportação.');
      });
    },
    [config.seed, handleExport, showNotice]
  );

  const handleUpdateDiagnosticSettings = useCallback(
    (patch: Partial<DiagnosticDisplaySettings>) => {
      setDiagnosticSettings((prev) => {
        const next = { ...prev, ...patch };
        engineRef.current?.setDiagnosticSettings(next);
        return next;
      });
    },
    []
  );

  const handleToggleClayMode = useCallback(() => {
    setDiagnosticSettings((prev) => {
      const next = { ...prev, clayMode: !prev.clayMode };
      engineRef.current?.setDiagnosticSettings(next);
      return next;
    });
  }, []);

  const handleSelectPilot = useCallback(
    (pilotId: PilotCharacterId) => {
      const pilot = getPilotCharacterById(pilotId);
      const nextConfig = clonePilotConfig(pilotId);
      setActivePilotId(pilotId);
      setDiagnosticReport(null);
      setHistory((prev) => pushHistory(prev, nextConfig));
      showNotice(`Piloto ${pilot.id} carregado: ${pilot.name}`);
    },
    [showNotice]
  );

  const handleRunDiagnosticScan = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const report = engine.runDiagnosticScan(activePilotId ?? undefined);
    setDiagnosticReport(report);
    if (report.totalCritical > 0 || report.totalWarnings > 0) {
      setDiagnosticSettings((prev) => {
        const next = { ...prev, showContacts: true };
        engine.setDiagnosticSettings(next);
        return next;
      });
    }
    showNotice(
      `Auditoria concluída: máx ${report.worstPenetrationMm.toFixed(1)} mm (${report.totalCritical} críticos, ${report.totalWarnings} avisos).`
    );
  }, [activePilotId, showNotice]);

  const handleExportDiagnosticJson = useCallback(() => {
    if (!diagnosticReport) return;
    const blob = new Blob([JSON.stringify(diagnosticReport, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diagnostico-${diagnosticReport.pilotId ?? diagnosticReport.seed}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showNotice('Relatório de diagnóstico JSON exportado.');
  }, [diagnosticReport, showNotice]);

  const handleFocusDiagnostic = useCallback((diag: ContactDiagnostic) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (diag.clipId && typeof diag.timeSec === 'number') {
      updateConfig((prev) => ({
        ...prev,
        rig: { ...prev.rig, animation: diag.clipId!, isPlaying: true },
      }));
      engine.setAnimTimeImmediate(diag.timeSec);
    }
    engine.focusWorldPoint(diag.point, 0.72);
  }, [updateConfig]);

  const handleToggleFullscreen = useCallback(() => {
    const el = viewportAreaRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useKeyboardShortcuts(shortcuts, {
    closeOverlays: () => {
      setExportModalOpen(false);
      setShortcutsModalOpen(false);
    },
    undo: () => setHistory((prev) => undoHistory(prev)),
    redo: () => setHistory((prev) => redoHistory(prev)),
    savePreset: () => handleSaveCustomPreset(`Preset ${config.seed}`),
    openExport: () => setExportModalOpen(true),
    frame: handleFrame,
    randomize: handleRandomizeAll,
    toggleWireframe: () => setViewport((vp) => ({ ...vp, wireframe: !vp.wireframe })),
    toggleGrid: () => setViewport((vp) => ({ ...vp, showGrid: !vp.showGrid })),
    toggleUi: () => setUiHidden((prev) => !prev),
  });

  return (
    <div
      data-art-style={config.artStyle}
      data-seed={config.seed}
      className="h-screen w-screen flex flex-col overflow-hidden bg-[#ECEFF3] dark:bg-[#101318] text-[#0F172A] dark:text-[#F1F5F9]"
    >
      <main className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Dominant Full-Bleed 3D Viewport Area */}
        <div
          ref={viewportAreaRef}
          className={`relative flex-1 min-w-0 h-full overflow-hidden ${
            viewport.transparentBg ? 'bg-checker-light' : ''
          }`}
        >
          {/* Isolated empty ref container strictly for the Three.js WebGL canvas */}
          <div
            ref={canvasMountRef}
            data-testid="three-viewport"
            className="w-full h-full"
          />

          <ViewportOverlay
            viewport={viewport}
            onUpdateViewport={handleUpdateViewport}
            activeShader={config.shader.activeShader}
            onChangeShader={handleChangeShader}
            onCustomizeShader={handleCustomizeShader}
            onCameraPreset={handleCameraPreset}
            onFrame={handleFrame}
            onScreenshot={() => handleQuickExport('png')}
            onToggleFullscreen={handleToggleFullscreen}
            stats={stats}
            isPlaying={config.rig.isPlaying}
            animation={config.rig.animation}
            onTogglePlay={() =>
              updateConfig((prev) => ({
                ...prev,
                rig: {
                  ...prev.rig,
                  isPlaying: !prev.rig.isPlaying,
                  animation: prev.rig.animation === 'none' ? 'idle' : prev.rig.animation,
                },
              }))
            }
            showSkeleton={config.rig.showSkeleton}
            onToggleSkeleton={() =>
              updateConfig((prev) => ({
                ...prev,
                rig: {
                  ...prev.rig,
                  showSkeleton: !prev.rig.showSkeleton,
                },
              }))
            }
            canUndo={canUndo(history)}
            canRedo={canRedo(history)}
            onUndo={() => setHistory((prev) => undoHistory(prev))}
            onRedo={() => setHistory((prev) => redoHistory(prev))}
            onRandomizeAll={handleRandomizeAll}
            onOpenExport={() => setExportModalOpen(true)}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            inspectorOpen={inspectorOpen}
            onToggleInspector={() => setInspectorOpen((v) => !v)}
            onOpenShortcuts={() => setShortcutsModalOpen(true)}
            clayMode={diagnosticSettings.clayMode}
            onToggleClay={handleToggleClayMode}
            diagnosticOpen={diagnosticDrawerOpen}
            onToggleDiagnostic={() => setDiagnosticDrawerOpen((v) => !v)}
            uiHidden={uiHidden}
          />

          {!uiHidden && (
            <DiagnosticDrawer
              isOpen={diagnosticDrawerOpen}
              onClose={() => setDiagnosticDrawerOpen(false)}
              settings={diagnosticSettings}
              onUpdateSettings={handleUpdateDiagnosticSettings}
              activePilotId={activePilotId}
              onSelectPilot={handleSelectPilot}
              report={diagnosticReport}
              onRunScan={handleRunDiagnosticScan}
              onExportReportJson={handleExportDiagnosticJson}
              onFocusDiagnostic={handleFocusDiagnostic}
            />
          )}

          {/* Discrete restore UI button in Zen mode */}
          {uiHidden && (
            <button
              type="button"
              onClick={() => setUiHidden(false)}
              className="absolute top-3.5 right-3.5 z-20 px-3 py-1.5 text-[11.5px] font-semibold rounded-xl border border-[#E2E8F0] dark:border-[#2A3140] bg-white dark:bg-[#161920] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm"
            >
              Exibir interface (H)
            </button>
          )}

          {/* Discreet transient feedback toast */}
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#2A3140] bg-white dark:bg-[#161920] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] shadow-md whitespace-nowrap"
            >
              {notice}
            </div>
          )}
        </div>

        {/* Resizable Split Handle + Right Inspector Panel */}
        {!uiHidden && inspectorOpen && (
          <>
            <div
              {...separatorProps}
              className="w-1.5 shrink-0 cursor-col-resize bg-transparent hover:bg-[#0F766E]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] transition-colors z-10"
            />
            <div
              style={{ width: `${inspectorWidth}px` }}
              className="shrink-0 h-full max-w-[85vw]"
            >
              <InspectorPanel
                config={config}
                viewport={viewport}
                locks={locks}
                openAccordions={openAccordions}
                customPresets={customPresets}
                onToggleAccordion={handleToggleAccordion}
                onExpandCollapseAll={handleExpandCollapseAll}
                onToggleLock={handleToggleLock}
                onUpdateConfig={updateConfig}
                onSelectArtStyle={handleSelectArtStyle}
                onRandomizeSection={handleRandomizeSection}
                onApplySeed={handleApplySeed}
                onResetCharacter={handleResetCharacter}
                onApplyPreset={handleApplyPreset}
                onSaveCustomPreset={handleSaveCustomPreset}
                onDeleteCustomPreset={handleDeleteCustomPreset}
                onImportJson={handleImportJson}
                onApplyPalette={handleApplyPalette}
                onUpdateViewport={handleUpdateViewport}
                onChangeShader={handleChangeShader}
                onOpenExportModal={() => setExportModalOpen(true)}
                onQuickExportFormat={handleQuickExport}
                focusSectionRequest={focusSectionRequest}
              />
            </div>
          </>
        )}
      </main>

      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        defaultFileName={config.seed || 'polyforge-character'}
        activeShader={config.shader.activeShader}
        onConfirmExport={handleExport}
      />

      <ShortcutsModal
        isOpen={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
        shortcuts={shortcuts}
        onUpdateShortcuts={setShortcuts}
      />
    </div>
  );
}
