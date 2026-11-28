import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { InspectorPanel } from './components/InspectorPanel';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TopToolbar } from './components/TopToolbar';
import { ViewportOverlay } from './components/ViewportOverlay';
import {
  BUILTIN_PRESETS,
  DEFAULT_CHARACTER_CONFIG,
  DEFAULT_CUSTOM_JOINTS,
} from './core/catalog';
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
import {
  PersistedStudioState,
  loadPersistedState,
  savePersistedState,
} from './core/storage';
import { exportCharacterAsset } from './engine/exporters';
import { StudioViewportEngine } from './engine/viewportEngine';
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

const ALL_ACCORDIONS = [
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

export default function App() {
  const initialStateRef = useRef<PersistedStudioState | null>(null);
  if (!initialStateRef.current) {
    initialStateRef.current = loadPersistedState();
  }
  const initial = initialStateRef.current;

  const [history, setHistory] = useState(() => createHistory<CharacterConfig>(initial.character));
  const [theme, setTheme] = useState<'light' | 'dark'>(initial.theme);
  const [inspectorWidth, setInspectorWidth] = useState<number>(initial.inspectorWidth);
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
  const [notice, setNotice] = useState<string | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const viewportAreaRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudioViewportEngine | null>(null);
  const resizingRef = useRef<boolean>(false);
  const noticeTimerRef = useRef<number | null>(null);

  const config = history.present;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3200);
  }, []);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Mount Three.js StudioViewportEngine ONCE inside isolated ref container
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push character changes into engine incrementally
  useEffect(() => {
    engineRef.current?.updateCharacter(config);
  }, [config]);

  // Push viewport settings into engine
  useEffect(() => {
    engineRef.current?.applyViewportSettings(viewport);
  }, [viewport]);

  // Phase 0 Deterministic Visual & Metrics Browser Test Harness
  useEffect(() => {
    const getLiveConfig = () => engineRef.current?.getCurrentConfig() ?? config;
    const api = {
      getConfig: () => getLiveConfig(),
      getViewport: () => viewport,
      getRendererInfo: () => engineRef.current?.getRendererInfo() ?? null,
      loadConfig: (nextConfig: CharacterConfig, camPreset: CameraPresetId = 'threeQuarter') => {
        const clean = enforceCompatibility(structuredClone(nextConfig));
        const eng = engineRef.current;
        if (!eng) return null;
        const bench = eng.benchmarkBuildAndRender(clean);
        eng.setCameraPresetImmediate(camPreset);
        setHistory((prev) => pushHistory(prev, clean));
        return {
          seed: clean.seed,
          artStyle: clean.artStyle,
          shader: clean.shader.activeShader,
          camera: camPreset,
          pose: clean.rig.pose,
          renderer: eng.getRendererInfo(),
          ...bench,
          config: clean,
        };
      },
      loadSeed: (seed: string, camPreset: CameraPresetId = 'threeQuarter') => {
        const generated = randomizeCharacter(structuredClone(DEFAULT_CHARACTER_CONFIG), seed, {});
        return api.loadConfig(generated, camPreset);
      },
      loadPreset: (presetId: string, camPreset: CameraPresetId = 'threeQuarter') => {
        const found = BUILTIN_PRESETS.find((p) => p.id === presetId || p.name === presetId);
        if (!found) return null;
        return api.loadConfig(found.config, camPreset);
      },
      setView: (camPreset: CameraPresetId) => {
        engineRef.current?.setCameraPresetImmediate(camPreset);
        return camPreset;
      },
      setShader: (
        shaderId: ShaderId,
        shaderOverrides: Partial<CharacterConfig['shader']> = {},
        materialOverrides: Partial<CharacterConfig['materials']> = {}
      ) => {
        const live = getLiveConfig();
        const next: CharacterConfig = {
          ...live,
          materials: {
            ...live.materials,
            ...materialOverrides,
          },
          shader: {
            ...live.shader,
            activeShader: shaderId,
            ...shaderOverrides,
          },
        };
        const eng = engineRef.current;
        if (!eng) return null;
        const res = eng.benchmarkBuildAndRender(next);
        setHistory((prev) => pushHistory(prev, next));
        return res;
      },
      setPoseCase: (caseId: 'neutral' | 'walk' | 'run' | 'elbow_flex' | 'knee_flex') => {
        const next = structuredClone(getLiveConfig());
        next.rig.customJoints = structuredClone(DEFAULT_CUSTOM_JOINTS);
        let animTime = 0;
        if (caseId === 'neutral') {
          next.rig.pose = 'neutral';
          next.rig.animation = 'none';
          next.rig.isPlaying = false;
        } else if (caseId === 'walk') {
          next.rig.pose = 'neutral';
          next.rig.animation = 'walk';
          next.rig.isPlaying = true;
          animTime = 0.25;
        } else if (caseId === 'run') {
          next.rig.pose = 'neutral';
          next.rig.animation = 'run';
          next.rig.isPlaying = true;
          animTime = 0.18;
        } else if (caseId === 'elbow_flex') {
          next.rig.pose = 'custom';
          next.rig.animation = 'none';
          next.rig.isPlaying = false;
          next.rig.customJoints.upperArmL = { x: -18, y: 0, z: 14 };
          next.rig.customJoints.upperArmR = { x: -18, y: 0, z: -14 };
          next.rig.customJoints.forearmL = { x: -82, y: 0, z: 0 };
          next.rig.customJoints.forearmR = { x: -82, y: 0, z: 0 };
        } else if (caseId === 'knee_flex') {
          next.rig.pose = 'custom';
          next.rig.animation = 'none';
          next.rig.isPlaying = false;
          next.rig.customJoints.thighL = { x: -32, y: 0, z: 2 };
          next.rig.customJoints.thighR = { x: 18, y: 0, z: -2 };
          next.rig.customJoints.shinL = { x: 78, y: 0, z: 0 };
          next.rig.customJoints.shinR = { x: 52, y: 0, z: 0 };
        }
        const eng = engineRef.current;
        if (eng) {
          eng.updateCharacter(next);
          eng.setAnimTimeImmediate(animTime);
        }
        setHistory((prev) => pushHistory(prev, next));
        return { caseId, animTime };
      },
    };
    (window as unknown as Record<string, unknown>).__POLYFORGE_TEST__ = api;
  }, [config, viewport]);

  // Persist state cleanly with debounce
  useEffect(() => {
    const timer = window.setTimeout(() => {
      savePersistedState({
        version: 1,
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
    }, 180);
    return () => window.clearTimeout(timer);
  }, [
    theme,
    inspectorWidth,
    inspectorOpen,
    openAccordions,
    config,
    viewport,
    locks,
    customPresets,
    shortcuts,
  ]);

  // Resizable right panel drag handlers
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizingRef.current) return;
      const nextW = Math.min(520, Math.max(290, window.innerWidth - e.clientX));
      setInspectorWidth(nextW);
    };
    const onUp = () => {
      resizingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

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

  const handleRandomizeSection = useCallback(
    (section: LockableSection) => {
      const salt = `${config.seed}-${Date.now() % 100000}`;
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
      setHistory((prev) => pushHistory(prev, structuredClone(preset.config)));
      showNotice(`Preset carregado: ${preset.name}`);
    },
    [showNotice]
  );

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const item: CharacterPreset = {
        id: `custom_${Date.now()}`,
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
      try {
        const parsed = JSON.parse(jsonText) as { config?: CharacterConfig } | CharacterConfig;
        const loaded = 'config' in parsed && parsed.config ? parsed.config : (parsed as CharacterConfig);
        if (!loaded || !loaded.body || !loaded.head) {
          showNotice('Arquivo JSON inválido para personagem PolyForge.');
          return;
        }
        setHistory((prev) => pushHistory(prev, enforceCompatibility(loaded)));
        showNotice(`Personagem importado (${loaded.seed || 'JSON'}).`);
      } catch {
        showNotice('Não foi possível ler o arquivo JSON.');
      }
    },
    [showNotice]
  );

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      // Gently align default neutral studio backdrop if user hasn't picked a custom color
      setViewport((vp) => {
        if (vp.backgroundColor === '#EAECEF' && next === 'dark') {
          return { ...vp, backgroundColor: '#191D24' };
        }
        if (vp.backgroundColor === '#191D24' && next === 'light') {
          return { ...vp, backgroundColor: '#EAECEF' };
        }
        return vp;
      });
      return next;
    });
  }, []);

  const handleToggleAccordion = useCallback((id: string) => {
    setOpenAccordions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleExpandCollapseAll = useCallback((expand: boolean) => {
    setOpenAccordions(expand ? ALL_ACCORDIONS : []);
  }, []);

  const handleToggleLock = useCallback((key: string) => {
    setLocks((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleUpdateViewport = useCallback((patch: Partial<ViewportSettings>) => {
    setViewport((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeShader = useCallback(
    (shader: ShaderId) => {
      updateConfig((prev) => ({
        ...prev,
        materials:
          shader === 'retro_ps1'
            ? { ...prev.materials, textureResolution: 128, textureFilter: 'nearest' }
            : shader === 'retro_n64'
            ? { ...prev.materials, textureResolution: 128, textureFilter: 'linear' }
            : prev.artStyle === 'highpoly' && (prev.shader.activeShader === 'retro_ps1' || prev.shader.activeShader === 'retro_n64')
            ? { ...prev.materials, textureResolution: 512, textureFilter: 'linear' }
            : prev.materials,
        shader: {
          ...prev.shader,
          activeShader: shader,
          outlineEnabled: shader === 'outline' ? true : shader === 'retro_ps1' || shader === 'retro_n64' ? false : prev.shader.outlineEnabled,
          ps1VertexSnap: shader === 'retro_ps1' ? Math.max(0.45, prev.shader.ps1VertexSnap) : prev.shader.ps1VertexSnap,
          ps1AffineWarp: shader === 'retro_ps1' ? Math.max(0.32, prev.shader.ps1AffineWarp) : prev.shader.ps1AffineWarp,
          dithering: shader === 'retro_ps1' ? Math.max(0.5, prev.shader.dithering) : shader === 'pixelart' ? Math.max(0.35, prev.shader.dithering) : 0,
          posterize: shader === 'retro_ps1' ? (prev.shader.posterize > 0 ? prev.shader.posterize : 12) : 0,
        },
      }));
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
    (format: 'glb' | 'obj' | 'json' | 'png' | 'atlas') => {
      void handleExport({
        format,
        targetEngine: 'blender',
        includeRig: format === 'glb',
        includeAnimations: format === 'glb',
        includeTextures: true,
        mergeMeshes: false,
        consolidateMaterials: true,
        scale: 1,
        lodLevel: 'high',
        optimizeGeometry: true,
        pngTransparent: true,
        pngResolution: 1024,
        fileName: config.seed || 'polyforge-character',
      });
    },
    [config.seed, handleExport]
  );

  const handleToggleFullscreen = useCallback(() => {
    const el = viewportAreaRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Global Keyboard Shortcuts (safely ignores inputs/textareas/selects)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setExportModalOpen(false);
        setShortcutsModalOpen(false);
        return;
      }

      if (isEditable) return;

      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          setHistory((prev) => redoHistory(prev));
        } else {
          setHistory((prev) => undoHistory(prev));
        }
        return;
      }

      if (mod && key === shortcuts.savePreset) {
        e.preventDefault();
        handleSaveCustomPreset(`Preset ${config.seed}`);
        return;
      }

      if (mod && key === shortcuts.exportAsset) {
        e.preventDefault();
        setExportModalOpen(true);
        return;
      }

      if (mod || e.altKey) return;

      if (key === shortcuts.frame) {
        e.preventDefault();
        handleFrame();
      } else if (key === shortcuts.randomize) {
        e.preventDefault();
        handleRandomizeAll();
      } else if (key === shortcuts.wireframe) {
        e.preventDefault();
        setViewport((vp) => ({ ...vp, wireframe: !vp.wireframe }));
      } else if (key === shortcuts.grid) {
        e.preventDefault();
        setViewport((vp) => ({ ...vp, showGrid: !vp.showGrid }));
      } else if (key === shortcuts.toggleUi) {
        e.preventDefault();
        setUiHidden((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config.seed, handleFrame, handleRandomizeAll, handleSaveCustomPreset, shortcuts]);

  return (
    <div
      data-art-style={config.artStyle}
      data-seed={config.seed}
      className="h-screen w-screen flex flex-col overflow-hidden bg-[#F4F5F7] dark:bg-[#111317] text-[#181A1F] dark:text-[#F1F3F5]"
    >
      {!uiHidden && (
        <TopToolbar
          seed={config.seed}
          onApplySeed={handleApplySeed}
          onRandomizeAll={handleRandomizeAll}
          canUndo={canUndo(history)}
          canRedo={canRedo(history)}
          onUndo={() => setHistory((prev) => undoHistory(prev))}
          onRedo={() => setHistory((prev) => redoHistory(prev))}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen((v) => !v)}
          onOpenShortcuts={() => setShortcutsModalOpen(true)}
          onOpenExport={() => setExportModalOpen(true)}
        />
      )}

      <main className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Left: Dominant 3D Viewport Area */}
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
            uiHidden={uiHidden}
          />

          {/* Discrete restore UI button in Zen mode */}
          {uiHidden && (
            <button
              type="button"
              onClick={() => setUiHidden(false)}
              className="absolute top-3 right-3 z-20 px-3 py-1.5 text-[11.5px] font-medium rounded border border-[#DCE0E6] dark:border-[#2C323F] bg-white/95 dark:bg-[#171A21]/95 text-[#181A1F] dark:text-[#F1F3F5] shadow-xs"
            >
              Exibir interface (H)
            </button>
          )}

          {/* Discreet transient feedback toast */}
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="absolute bottom-12 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded border border-[#DCE0E6] dark:border-[#2C323F] bg-white dark:bg-[#1A1E26] text-[12px] font-medium text-[#181A1F] dark:text-[#F1F3F5] shadow-md whitespace-nowrap"
            >
              {notice}
            </div>
          )}
        </div>

        {/* Resizable Split Handle + Right Inspector Panel */}
        {!uiHidden && inspectorOpen && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Redimensionar painel de propriedades"
              onMouseDown={() => {
                resizingRef.current = true;
                document.body.style.cursor = 'col-resize';
              }}
              className="w-1.5 shrink-0 cursor-col-resize bg-transparent hover:bg-[#2563EB]/30 transition-colors z-10"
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
                onApplyPreset={handleApplyPreset}
                onSaveCustomPreset={handleSaveCustomPreset}
                onDeleteCustomPreset={handleDeleteCustomPreset}
                onImportJson={handleImportJson}
                onUpdateViewport={handleUpdateViewport}
                onOpenExportModal={() => setExportModalOpen(true)}
                onQuickExportFormat={handleQuickExport}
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
