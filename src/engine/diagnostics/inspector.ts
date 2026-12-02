import { AnimationId, CharacterConfig } from '../../types/character';
import { PilotCharacterId } from '../../core/pilotCharacters';
import { ModularCharacterAssembly } from '../characterBuilder';
import {
  captureRigPose,
  evaluateRigPose,
  getExtraArmOutward,
  restoreRigPose,
} from '../rigSystem';
import { getPoseCollisionSettings } from '../anatomy/poseCollision';
import { detectStaticCollisions } from '../collision/staticSolver';
import { measureDynamicClothPenetration } from '../collision/dynamicSolver';
import { updateRegisteredClothCollisions } from '../garments/clothCollision';
import { DiagnosticSessionReport, TemporalScanFrame } from './types';

const TEMPORAL_SCAN_SAMPLES: ReadonlyArray<{ clipId: AnimationId; times: readonly number[] }> = [
  { clipId: 'idle', times: [0.0, 0.7] },
  { clipId: 'walk', times: [0.0, 0.25, 0.58, 0.88] },
  { clipId: 'run', times: [0.0, 0.18, 0.34, 0.52] },
  { clipId: 'wave', times: [0.25, 0.65] },
  { clipId: 'jump', times: [0.2, 0.5] },
];

/**
 * Executes a full static + temporal collision & socket audit without leaving the
 * character pose mutated afterward. Static checks run against the complete unmasked
 * AnatomicalReferenceSurface (R2/R4); temporal frames run the canonical CPU dynamic
 * cloth solver (R5) across key stride/action timestamps.
 */
export function runFullDiagnosticScan(
  character: ModularCharacterAssembly,
  config: CharacterConfig,
  pilotId?: PilotCharacterId
): DiagnosticSessionReport {
  const staticReport = detectStaticCollisions(
    character.rig,
    config,
    character.referenceSurface,
    { maxSamplesPerMesh: 200 }
  );

  const poseSnapshot = captureRigPose(character.rig);
  const dynamicFrames: TemporalScanFrame[] = [];
  let worstPenetrationMm = staticReport.maxPenetrationMm;

  try {
    const extraArmOutward = getExtraArmOutward(config);
    const poseCollision = getPoseCollisionSettings(config, character.rig);

    for (const clipSample of TEMPORAL_SCAN_SAMPLES) {
      for (const timeSec of clipSample.times) {
        evaluateRigPose(
          character.rig,
          character.metrics,
          'neutral',
          clipSample.clipId,
          true,
          timeSec,
          config.body.posture,
          config.rig.customJoints,
          extraArmOutward,
          {
            gripLeft: config.rig.gripLeft,
            gripRight: config.rig.gripRight,
            collision: poseCollision,
          }
        );
        updateRegisteredClothCollisions(
          character.rig.root,
          character.rig,
          character.metrics
        );
        character.rig.root.updateMatrixWorld(true);

        const dyn = measureDynamicClothPenetration(character.rig.root, character.metrics, {
          clipId: clipSample.clipId,
          timeSec,
        });
        if (dyn.maxPenetrationMm > worstPenetrationMm) {
          worstPenetrationMm = dyn.maxPenetrationMm;
        }
        dynamicFrames.push({
          clipId: clipSample.clipId,
          timeSec,
          maxPenetrationMm: dyn.maxPenetrationMm,
          contactCount: dyn.diagnostics.length,
          diagnostics: dyn.diagnostics,
        });
      }
    }
  } finally {
    restoreRigPose(character.rig, poseSnapshot);
    updateRegisteredClothCollisions(character.rig.root, character.rig, character.metrics);
    character.rig.root.updateMatrixWorld(true);
  }

  const dynamicCritical = dynamicFrames.reduce(
    (sum, frame) => sum + frame.diagnostics.filter((d) => d.severity === 'critical').length,
    0
  );
  const dynamicWarnings = dynamicFrames.reduce(
    (sum, frame) => sum + frame.diagnostics.filter((d) => d.severity === 'warning').length,
    0
  );

  return {
    generatedAt: new Date().toISOString(),
    seed: config.seed,
    pilotId,
    staticReport,
    dynamicFrames,
    worstPenetrationMm: Math.round(worstPenetrationMm * 10) / 10,
    totalCritical: staticReport.criticalCount + dynamicCritical,
    totalWarnings: staticReport.warningCount + dynamicWarnings,
  };
}
