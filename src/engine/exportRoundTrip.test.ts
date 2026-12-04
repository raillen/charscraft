import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DEFAULT_CHARACTER_CONFIG } from '../core/catalog';
import { createDefaultExportOptions } from '../core/exportDefaults';
import { clonePilotConfig } from '../core/pilotCharacters';
import { ModularCharacterAssembly } from './characterBuilder';
import { buildExportGlbPayload } from './exporters';
import { measureDynamicClothPenetration } from './collision/dynamicSolver';
import {
  applySecondaryMotion,
  computeDeterministicPhase,
  createMotionState,
} from './secondaryMotion';
import { evaluateRigPose, getExtraArmOutward } from './rigSystem';
import { getPoseCollisionSettings } from './anatomy/poseCollision';
import { updateRegisteredClothCollisions } from './garments/clothCollision';

// Polyfill FileReader in Node test environment for GLTFExporter binary ArrayBuffer reading if needed
if (typeof globalThis.FileReader === 'undefined') {
  class NodeFileReader {
    public result: ArrayBuffer | string | null = null;
    public onloadend: (() => void) | null = null;
    public onerror: ((err: unknown) => void) | null = null;

    public readAsArrayBuffer(blob: Blob): void {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }

    public readAsDataURL(blob: Blob): void {
      blob
        .arrayBuffer()
        .then((buf) => {
          const base64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${base64}`;
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
  }
  (globalThis as unknown as { FileReader: typeof NodeFileReader }).FileReader = NodeFileReader;
}

function parseGlbBuffer(buffer: ArrayBuffer): Promise<GLTF> {
  const loader = new GLTFLoader();
  return new Promise<GLTF>((resolve, reject) => {
    loader.parse(buffer, '', resolve, reject);
  });
}

test('R5/A09: secondary motion phase is strictly deterministic across different Object3D.id allocations', () => {
  const pA = computeDeterministicPhase('PILOT-02-DRESS', 'slot:hair');
  const pB = computeDeterministicPhase('PILOT-02-DRESS', 'slot:hair');
  const pDifferentSeed = computeDeterministicPhase('PILOT-07-ANIME', 'slot:hair');
  assert.equal(pA, pB);
  assert.notEqual(pA, pDifferentSeed);

  const cfgA = clonePilotConfig('P07');
  cfgA.rig.isPlaying = true;
  cfgA.rig.animation = 'walk';
  const assemblyA = new ModularCharacterAssembly(cfgA);

  // Allocate unrelated Three.js objects between builds to shift runtime Object3D.id values
  const decoys = Array.from({ length: 19 }, () => new THREE.Object3D());
  assert.equal(decoys.length, 19);

  const cfgB = clonePilotConfig('P07');
  cfgB.rig.isPlaying = true;
  cfgB.rig.animation = 'walk';
  const assemblyB = new ModularCharacterAssembly(cfgB);

  const stateA = createMotionState();
  const stateB = createMotionState();
  applySecondaryMotion(assemblyA.rig, cfgA, assemblyA.metrics, stateA, 0.42, 1 / 60);
  applySecondaryMotion(assemblyB.rig, cfgB, assemblyB.metrics, stateB, 0.42, 1 / 60);

  const sampleHairPositions = (root: THREE.Object3D): Float32Array => {
    let found: Float32Array | null = null;
    root.traverse((obj) => {
      if (!found && obj instanceof THREE.Mesh && obj.userData.secondaryFlex && !obj.userData.isOutline) {
        found = new Float32Array(obj.geometry.attributes.position.array);
      }
    });
    assert.ok(found, 'expected hair mesh with secondaryFlex');
    return found;
  };

  const posA = sampleHairPositions(assemblyA.rig.root);
  const posB = sampleHairPositions(assemblyB.rig.root);
  assert.equal(posA.length, posB.length);
  for (let i = 0; i < posA.length; i++) {
    assert.ok(
      Math.abs(posA[i] - posB[i]) < 1e-6,
      `secondary motion vertex mismatch at index ${i}: ${posA[i]} vs ${posB[i]}`
    );
  }

  assemblyA.dispose();
  assemblyB.dispose();
});

test('R5/G6: live CPU dynamic cloth collision resolves P02 dress + cape leg clipping during walk & run', () => {
  const config = clonePilotConfig('P02');
  config.rig.isPlaying = true;
  config.rig.animation = 'run';
  const assembly = new ModularCharacterAssembly(config);

  evaluateRigPose(
    assembly.rig,
    assembly.metrics,
    'neutral',
    'run',
    true,
    0.18,
    config.body.posture,
    config.rig.customJoints,
    getExtraArmOutward(config),
    { collision: getPoseCollisionSettings(config, assembly.rig) }
  );
  updateRegisteredClothCollisions(assembly.rig.root, assembly.rig, assembly.metrics);

  const report = measureDynamicClothPenetration(assembly.rig.root, assembly.metrics, {
    clipId: 'run',
    timeSec: 0.18,
  });

  assert.ok(report.evaluatedMeshes >= 2, 'expected both dress and cape skinned meshes to be evaluated');
  assert.ok(
    report.maxPenetrationMm <= 2.5,
    `live CPU dynamic solver should eliminate dress/cape leg clipping, got ${report.maxPenetrationMm} mm`
  );

  assembly.dispose();
});

test('R5/G6: GLB export + GLTFLoader reimport round-trip preserves dynamic cloth collision clearance', async () => {
  const config = clonePilotConfig('P02');
  const assembly = new ModularCharacterAssembly(config);

  const payload = await buildExportGlbPayload({
    rig: assembly.rig,
    metrics: assembly.metrics,
    config,
    options: {
      ...createDefaultExportOptions('p02-roundtrip'),
      format: 'glb',
      includeRig: true,
      includeAnimations: true,
      includeTextures: false,
      consolidateMaterials: false,
      mergeMeshes: false,
    },
  });

  assert.ok(payload.data instanceof ArrayBuffer, 'GLB export must produce a binary ArrayBuffer');
  assert.ok(payload.data.byteLength > 1024, 'GLB buffer must be non-trivial');
  assert.ok(payload.animationCount >= 3, 'GLB must export Idle, Walk, Run clips');
  assert.ok(
    payload.dynamicBake.bakedMeshes >= 1 && payload.dynamicBake.totalMorphTargets >= 1,
    'P02 dress/cape must bake dynamic cloth collision morph targets into GLB'
  );

  // Reimport the binary GLB using Three.js GLTFLoader (independent of any PolyForge runtime shaders)
  const reimported = await parseGlbBuffer(payload.data);
  assert.ok(reimported.animations.length >= 3, 'reimported GLB must preserve animation clips');

  // Verify zero outline or diagnostic helper meshes leaked into exported GLB
  let leakedHelpers = 0;
  let hasMorphTrack = false;
  reimported.scene.traverse((obj) => {
    if (obj.userData?.isOutline || obj.userData?.isDiagnosticOverlay) leakedHelpers++;
  });
  for (const clip of reimported.animations) {
    if (clip.tracks.some((t) => t.name.includes('morphTargetInfluences'))) {
      hasMorphTrack = true;
    }
  }
  assert.equal(leakedHelpers, 0, 'GLB must not contain outline or diagnostic overlay meshes');
  assert.ok(hasMorphTrack, 'reimported GLB clips must carry morphTargetInfluences tracks');

  // Play the reimported Walk and Run animations at peak stride times and measure real leg penetration!
  const mixer = new THREE.AnimationMixer(reimported.scene);
  const runClip = reimported.animations.find((c) => c.name === 'Run');
  assert.ok(runClip, 'reimported GLB must contain Run clip');

  const action = mixer.clipAction(runClip);
  action.reset();
  action.play();

  // Sample exact baked keyframe time near peak stride (step 3 of 10 -> 0.3 * duration)
  const strideTime = runClip.duration * 0.3;
  mixer.setTime(strideTime);
  reimported.scene.updateMatrixWorld(true);

  const reimportedReport = measureDynamicClothPenetration(reimported.scene, assembly.metrics, {
    clipId: 'run',
    timeSec: strideTime,
  });

  assert.ok(
    reimportedReport.evaluatedMeshes >= 1,
    'reimported GLB must retain named dynamic cloth SkinnedMeshes'
  );
  assert.ok(
    reimportedReport.maxPenetrationMm <= 2.5,
    `reimported GLB dynamic cloth clipping must remain resolved (<= 2.5 mm), got ${reimportedReport.maxPenetrationMm} mm`
  );

  // Also verify skirt_long round-trip cleanly
  const skirtConfig = structuredClone(DEFAULT_CHARACTER_CONFIG);
  skirtConfig.seed = 'R5-SKIRT-ROUNDTRIP';
  skirtConfig.bottom.style = 'skirt_long';
  const skirtAssembly = new ModularCharacterAssembly(skirtConfig);
  const skirtPayload = await buildExportGlbPayload({
    rig: skirtAssembly.rig,
    metrics: skirtAssembly.metrics,
    config: skirtConfig,
    options: {
      ...createDefaultExportOptions('skirt-roundtrip'),
      format: 'glb',
      includeRig: true,
      includeAnimations: true,
      includeTextures: false,
    },
  });
  assert.ok(skirtPayload.data instanceof ArrayBuffer);
  const skirtGlb = await parseGlbBuffer(skirtPayload.data);
  const skirtWalk = skirtGlb.animations.find((c) => c.name === 'Walk');
  assert.ok(skirtWalk, 'skirt GLB must contain Walk clip');
  const skirtMixer = new THREE.AnimationMixer(skirtGlb.scene);
  const skirtAction = skirtMixer.clipAction(skirtWalk);
  skirtAction.reset().play();
  skirtMixer.setTime(skirtWalk.duration * 0.2);
  skirtGlb.scene.updateMatrixWorld(true);

  const skirtReport = measureDynamicClothPenetration(skirtGlb.scene, skirtAssembly.metrics, {
    clipId: 'walk',
    timeSec: skirtWalk.duration * 0.2,
  });
  assert.ok(
    skirtReport.maxPenetrationMm <= 2.5,
    `reimported skirt_long GLB walk penetration should be <= 2.5 mm, got ${skirtReport.maxPenetrationMm} mm`
  );

  assembly.dispose();
  skirtAssembly.dispose();
});
