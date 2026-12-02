import { AnimationId } from '../../types/character';
import { PilotCharacterId } from '../../core/pilotCharacters';
import { ContactDiagnostic, StaticCollisionReport } from '../collision/staticSolver';

export interface DiagnosticDisplaySettings {
  clayMode: boolean;
  showReferenceSurface: boolean;
  showWireframe: boolean;
  showSockets: boolean;
  showColliders: boolean;
  showContacts: boolean;
}

export const DEFAULT_DIAGNOSTIC_SETTINGS: DiagnosticDisplaySettings = {
  clayMode: false,
  showReferenceSurface: false,
  showWireframe: false,
  showSockets: false,
  showColliders: false,
  showContacts: false,
};

export interface TemporalScanFrame {
  readonly clipId: AnimationId;
  readonly timeSec: number;
  readonly maxPenetrationMm: number;
  readonly contactCount: number;
  readonly diagnostics: readonly ContactDiagnostic[];
}

export interface DiagnosticSessionReport {
  readonly generatedAt: string;
  readonly seed: string;
  readonly pilotId?: PilotCharacterId;
  readonly staticReport: StaticCollisionReport;
  readonly dynamicFrames: readonly TemporalScanFrame[];
  readonly worstPenetrationMm: number;
  readonly totalCritical: number;
  readonly totalWarnings: number;
}
