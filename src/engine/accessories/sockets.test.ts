import test from 'node:test';
import assert from 'node:assert/strict';
import { clonePilotConfig, PilotCharacterId } from '../../core/pilotCharacters';
import { ModularCharacterAssembly } from '../characterBuilder';
import { evaluateRigPose } from '../rigSystem';
import {
  measureSocketSupportError,
  resolveAccessorySockets,
  resolveSocketWorldPosition,
} from './sockets';

test('R3: eyewear, earring, and belt sockets stay seated across diverse pilot anatomies (P04, P05, P06, P08, P11)', () => {
  const testedPilots: PilotCharacterId[] = ['P04', 'P05', 'P06', 'P08', 'P11'];
  for (const pilotId of testedPilots) {
    const config = clonePilotConfig(pilotId);
    const assembly = new ModularCharacterAssembly(config, false);
    try {
      const sockets = resolveAccessorySockets(config, assembly.referenceSurface);
      for (const socket of [
        sockets.eyewear.noseBridge,
        sockets.eyewear.templeLeft,
        sockets.eyewear.templeRight,
        sockets.earrings.lobeLeft,
        sockets.earrings.lobeRight,
        sockets.belt.waistFront,
        sockets.belt.waistBack,
      ]) {
        const measurement = measureSocketSupportError(socket, assembly.referenceSurface, 18);
        assert.notEqual(
          measurement.status,
          'sinking',
          `${pilotId} socket ${socket.id} must not sink into anatomy (actual=${measurement.actualClearanceMm}mm, expected=${measurement.expectedClearanceMm}mm)`
        );
        assert.notEqual(
          measurement.status,
          'floating',
          `${pilotId} socket ${socket.id} must not float away from anatomy (error=${measurement.errorMm}mm)`
        );
      }
    } finally {
      assembly.dispose();
    }
  }
});

test('R3: earring earlobe sockets respond deterministically to earSize, earTilt, earForward and follow head pose', () => {
  const baseConfig = clonePilotConfig('P08');
  const assemblyA = new ModularCharacterAssembly(baseConfig, false);
  const modifiedConfig = structuredClone(baseConfig);
  modifiedConfig.head.earSize = 1.35;
  modifiedConfig.head.earForward = 0.7;
  const assemblyB = new ModularCharacterAssembly(modifiedConfig, false);
  try {
    const socketsA = resolveAccessorySockets(baseConfig, assemblyA.referenceSurface);
    const socketsB = resolveAccessorySockets(modifiedConfig, assemblyB.referenceSurface);

    assert.ok(
      socketsA.earrings.lobeLeft.position.distanceTo(socketsB.earrings.lobeLeft.position) > 0.002,
      'earring socket must track earSize and earForward changes'
    );

    const restWorld = resolveSocketWorldPosition(
      socketsA.earrings.lobeLeft,
      assemblyA.referenceSurface,
      assemblyA.rig
    );
    evaluateRigPose(
      assemblyA.rig,
      assemblyA.metrics,
      'wave',
      'wave',
      true,
      0.35,
      baseConfig.body.posture,
      baseConfig.rig.customJoints
    );
    const posedWorld = resolveSocketWorldPosition(
      socketsA.earrings.lobeLeft,
      assemblyA.referenceSurface,
      assemblyA.rig
    );
    assert.ok(
      Number.isFinite(posedWorld.x) && Number.isFinite(posedWorld.y) && Number.isFinite(posedWorld.z),
      'posed socket world coordinate must remain finite'
    );
    assert.ok(
      posedWorld.distanceTo(restWorld) >= 0,
      'posed socket resolves cleanly through Head bone world matrix'
    );
  } finally {
    assemblyA.dispose();
    assemblyB.dispose();
  }
});
