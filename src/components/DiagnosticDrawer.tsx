import React, { useMemo, useState } from 'react';
import {
  CrosshairSimple,
  DownloadSimple,
  MagnifyingGlass,
  X,
} from '@phosphor-icons/react';
import { PILOT_CHARACTERS, PilotCharacterId } from '../core/pilotCharacters';
import { AnimationId } from '../types/character';
import {
  DiagnosticDisplaySettings,
  DiagnosticSessionReport,
} from '../engine/diagnostics/types';
import { ContactDiagnostic } from '../engine/collision/staticSolver';

interface DiagnosticDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DiagnosticDisplaySettings;
  onUpdateSettings: (patch: Partial<DiagnosticDisplaySettings>) => void;
  activePilotId: PilotCharacterId | null;
  onSelectPilot: (pilotId: PilotCharacterId) => void;
  report: DiagnosticSessionReport | null;
  onRunScan: () => void;
  onExportReportJson: () => void;
  onFocusDiagnostic: (diag: ContactDiagnostic) => void;
}

type FilterMode = 'all' | 'static' | AnimationId;

const OVERLAY_TOGGLES: ReadonlyArray<{
  key: keyof DiagnosticDisplaySettings;
  label: string;
  hint: string;
}> = [
  {
    key: 'clayMode',
    label: 'Modo Clay Neutro',
    hint: 'Sem texturas e sem outlines',
  },
  {
    key: 'showReferenceSurface',
    label: 'Superfície Anatômica Completa',
    hint: 'Malha de referência sem máscara',
  },
  {
    key: 'showWireframe',
    label: 'Wireframe Topológico',
    hint: 'Sobreposição de arestas',
  },
  {
    key: 'showSockets',
    label: 'Sockets e Âncoras',
    hint: 'Pontos de apoio e normais',
  },
  {
    key: 'showColliders',
    label: 'Colliders Dinâmicos',
    hint: 'Cápsulas de perna e tronco',
  },
  {
    key: 'showContacts',
    label: 'Pontos de Contato',
    hint: 'Marcadores 3D do relatório',
  },
];

const FILTER_OPTIONS: ReadonlyArray<{ id: FilterMode; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'static', label: 'Estático' },
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'wave', label: 'Wave' },
  { id: 'jump', label: 'Jump' },
];

export const DiagnosticDrawer: React.FC<DiagnosticDrawerProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  activePilotId,
  onSelectPilot,
  report,
  onRunScan,
  onExportReportJson,
  onFocusDiagnostic,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');

  const filteredDiagnostics = useMemo<readonly ContactDiagnostic[]>(() => {
    if (!report) return [];
    const staticItems = report.staticReport.diagnostics;
    const dynamicItems = report.dynamicFrames.flatMap((f) => f.diagnostics);
    if (filter === 'static') return staticItems;
    if (filter === 'all') return [...staticItems, ...dynamicItems];
    return dynamicItems.filter((item) => item.clipId === filter);
  }, [report, filter]);

  if (!isOpen) return null;

  return (
    <aside
      data-testid="diagnostic-drawer"
      aria-label="Painel de diagnóstico geométrico e colisões"
      className="absolute top-14 left-3.5 bottom-16 z-20 w-[312px] max-w-[calc(100vw-28px)] flex flex-col bg-white dark:bg-[#161920] border border-[#E2E8F0] dark:border-[#272E3B] rounded-xl shadow-lg overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#E2E8F0] dark:border-[#272E3B]">
        <div>
          <h2 className="text-[12px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Diagnóstico Geométrico
          </h2>
          <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
            Superfície R2 · Sockets R3 · Colisão R4/R5
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Recolher diagnóstico"
          aria-label="Recolher diagnóstico"
          className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#232936] transition-colors"
        >
          <X size={15} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
        {/* Section 1: Visual Overlays */}
        <section>
          <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-2">
            Camadas de Inspeção
          </h3>
          <div className="space-y-1">
            {OVERLAY_TOGGLES.map((item) => {
              const checked = settings[item.key];
              return (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E2430] cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="block text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] leading-tight">
                      {item.label}
                    </span>
                    <span className="block text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      {item.hint}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                    className="h-4 w-4 accent-[#0F766E] rounded cursor-pointer shrink-0"
                  />
                </label>
              );
            })}
          </div>
        </section>

        {/* Section 2: Pilot Characters P01–P12 */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Personagens-Piloto (P01–P12)
            </h3>
            {activePilotId && (
              <span className="text-[10px] font-mono-num font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
                {activePilotId}
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {PILOT_CHARACTERS.map((pilot) => {
              const active = activePilotId === pilot.id;
              return (
                <button
                  key={pilot.id}
                  type="button"
                  onClick={() => onSelectPilot(pilot.id)}
                  title={`${pilot.id}: ${pilot.name} — ${pilot.shortLabel}`}
                  className={`px-1.5 py-1.5 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-[#CCFBF1] dark:bg-[#0F766E]/35 border-[#0F766E] text-[#0F766E] dark:text-[#5EEAD4]'
                      : 'bg-[#F8FAFC] dark:bg-[#1B202A] border-[#E2E8F0] dark:border-[#272E3B] text-[#334155] dark:text-[#CBD5E1] hover:border-[#0F766E]'
                  }`}
                >
                  <span className="block text-[11px] font-bold font-mono-num leading-none">
                    {pilot.id}
                  </span>
                  <span className="block text-[9.5px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                    {pilot.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 3: Static & Temporal Collision Audit */}
        <section>
          <div className="flex items-center justify-between gap-1.5 mb-2">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Auditoria e Timeline
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onRunScan}
                data-testid="diagnostic-run-scan"
                className="px-2.5 py-1 rounded-lg bg-[#0F766E] hover:bg-[#0D665F] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <MagnifyingGlass size={12} weight="bold" />
                <span>Analisar</span>
              </button>
              <button
                type="button"
                onClick={onExportReportJson}
                disabled={!report}
                title="Exportar relatório JSON"
                aria-label="Exportar relatório JSON"
                className="p-1 rounded-lg border border-[#E2E8F0] dark:border-[#272E3B] text-[#475569] dark:text-[#CBD5E1] hover:border-[#0F766E] disabled:opacity-40 transition-colors"
              >
                <DownloadSimple size={13} />
              </button>
            </div>
          </div>

          {!report ? (
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] bg-[#F8FAFC] dark:bg-[#1B202A] border border-[#E2E8F0] dark:border-[#272E3B] rounded-lg p-2.5">
              Execute a análise para inspecionar penetrações na superfície anatômica completa, sockets ativos e quadros de animação.
            </p>
          ) : (
            <div className="space-y-2.5">
              {/* Summary Strip */}
              <div className="grid grid-cols-4 gap-1 bg-[#F8FAFC] dark:bg-[#1B202A] border border-[#E2E8F0] dark:border-[#272E3B] rounded-lg p-2 text-center">
                <div>
                  <span className="block text-[12px] font-bold font-mono-num text-[#0F172A] dark:text-[#F8FAFC]">
                    {report.worstPenetrationMm.toFixed(1)}
                  </span>
                  <span className="block text-[9.5px] text-[#64748B]">máx mm</span>
                </div>
                <div>
                  <span
                    className={`block text-[12px] font-bold font-mono-num ${
                      report.totalCritical > 0
                        ? 'text-[#DC2626] dark:text-[#F87171]'
                        : 'text-[#0F766E] dark:text-[#5EEAD4]'
                    }`}
                  >
                    {report.totalCritical}
                  </span>
                  <span className="block text-[9.5px] text-[#64748B]">críticos</span>
                </div>
                <div>
                  <span
                    className={`block text-[12px] font-bold font-mono-num ${
                      report.totalWarnings > 0
                        ? 'text-[#D97706] dark:text-[#FBBF24]'
                        : 'text-[#0F766E] dark:text-[#5EEAD4]'
                    }`}
                  >
                    {report.totalWarnings}
                  </span>
                  <span className="block text-[9.5px] text-[#64748B]">avisos</span>
                </div>
                <div>
                  <span className="block text-[12px] font-bold font-mono-num text-[#0F172A] dark:text-[#F8FAFC]">
                    {report.staticReport.socketMeasurements.length}
                  </span>
                  <span className="block text-[9.5px] text-[#64748B]">sockets</span>
                </div>
              </div>

              {/* Clip Filter Row */}
              <div className="flex flex-wrap gap-1">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium transition-colors ${
                      filter === opt.id
                        ? 'bg-[#CCFBF1] dark:bg-[#0F766E]/35 text-[#0F766E] dark:text-[#5EEAD4]'
                        : 'bg-[#F1F5F9] dark:bg-[#1E2430] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Contacts List */}
              {filteredDiagnostics.length === 0 ? (
                <div className="text-[11px] text-[#0F766E] dark:text-[#5EEAD4] bg-[#F0FDFA] dark:bg-[#0F766E]/15 border border-[#99F6E4] dark:border-[#0F766E]/40 rounded-lg p-2.5">
                  Nenhuma penetração ou flutuabilidade acima da tolerância neste filtro.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-0.5">
                  {filteredDiagnostics.slice(0, 30).map((diag) => (
                    <button
                      key={diag.id}
                      type="button"
                      onClick={() => onFocusDiagnostic(diag)}
                      className="w-full text-left p-2 rounded-lg border border-[#E2E8F0] dark:border-[#272E3B] hover:border-[#0F766E] bg-[#F8FAFC] dark:bg-[#1B202A] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`text-[10.5px] font-bold uppercase tracking-wide ${
                            diag.severity === 'critical'
                              ? 'text-[#DC2626] dark:text-[#F87171]'
                              : 'text-[#D97706] dark:text-[#FBBF24]'
                          }`}
                        >
                          {diag.region} · {diag.penetrationMm.toFixed(1)} mm
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-num text-[#64748B]">
                          <CrosshairSimple size={11} />
                          {diag.clipId ? `${diag.clipId} ${(diag.timeSec ?? 0).toFixed(2)}s` : diag.confidence}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-[#334155] dark:text-[#CBD5E1] mt-0.5 leading-snug">
                        {diag.message}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
