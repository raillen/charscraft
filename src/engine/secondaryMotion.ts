import * as THREE from 'three';
import { CharacterConfig } from '../types/character';
import { HumanoidRig } from './rigSystem';
import { BodyMetrics } from './anatomy/bodyMetrics';

export interface MotionState {
  hairX: number;
  hairZ: number;
  hairVX: number;
  hairVZ: number;
}

export function createMotionState(): MotionState {
  return { hairX: 0, hairZ: 0, hairVX: 0, hairVZ: 0 };
}

/** Captures rest vertices after outlines exist, keeping the large buffer out of exported userData. */
export function captureSecondaryMotion(root: THREE.Object3D): void {
  let source: THREE.Mesh | undefined;
  root.traverse((object) => {
    if (!source && object instanceof THREE.Mesh && object.userData.secondaryFlex && !object.userData.isOutline) {
      source = object;
    }
  });
  if (!source) return;
  const metadata = source;
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object !== metadata && (!object.userData.isOutline || object.userData.outlineSource !== metadata.uuid)) return;
    object.userData.secondaryFlex = metadata.userData.secondaryFlex;
    object.userData.secondaryPivotY = metadata.userData.secondaryPivotY;
    object.userData.secondaryLength = metadata.userData.secondaryLength;
    object.userData.secondaryMinY = metadata.userData.secondaryMinY;
    Object.defineProperty(object.userData, 'secondaryRest', {
      value: new Float32Array(object.geometry.attributes.position.array),
      enumerable: false,
      configurable: true,
    });
  });
}

/** Damped secondary motion, with a stable substep and a bounded tip displacement. */
export function stepHairMotion(state: MotionState, targetX: number, targetZ: number, dt: number): void {
  const total = Math.min(0.1, Math.max(0, dt));
  const steps = Math.max(1, Math.ceil(total * 60));
  const step = total / steps;
  const stiffness = 34;
  const damping = 10;
  for (let i = 0; i < steps; i++) {
    state.hairVX += ((targetX - state.hairX) * stiffness - state.hairVX * damping) * step;
    state.hairVZ += ((targetZ - state.hairZ) * stiffness - state.hairVZ * damping) * step;
    state.hairX = THREE.MathUtils.clamp(state.hairX + state.hairVX * step, -0.22, 0.22);
    state.hairZ = THREE.MathUtils.clamp(state.hairZ + state.hairVZ * step, -0.16, 0.16);
  }
}

/** Deterministic pose target for the damped follow-through simulation. */
export function hairMotionTarget(config: CharacterConfig, time: number): { x: number; z: number } {
  const animation = config.rig.isPlaying ? config.rig.animation : 'none';
  const speed = animation === 'run' ? 9.2 : animation === 'walk' ? 5.4 : 2.2;
  const amplitude = animation === 'run' ? 0.18 : animation === 'walk' ? 0.1 : animation === 'idle' ? 0.025 : 0;
  return {
    x: Math.sin(time * speed - 0.5) * amplitude,
    z: Math.cos(time * speed * 0.5) * amplitude * 0.45,
  };
}

export function applySecondaryMotion(
  rig: HumanoidRig,
  config: CharacterConfig,
  metrics: BodyMetrics,
  state: MotionState,
  time: number,
  dt: number
): void {
  const isAnimated = config.rig.isPlaying && config.rig.animation !== 'none';
  if (!isAnimated) {
    state.hairX = 0;
    state.hairZ = 0;
    state.hairVX = 0;
    state.hairVZ = 0;
  }
  const target = hairMotionTarget(config, time);
  stepHairMotion(state, target.x, target.z, dt);
  rig.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const flex = object.userData.secondaryFlex as number | undefined;
    const rest = object.userData.secondaryRest as Float32Array | undefined;
    const pivotY = object.userData.secondaryPivotY as number | undefined;
    const length = object.userData.secondaryLength as number | undefined;
    const minY = object.userData.secondaryMinY as number | undefined;
    const position = object.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!flex || !rest || pivotY === undefined || !length || minY === undefined || !position) return;
    if (rest.length !== position.array.length) return;

    const span = Math.max(metrics.headRadius * 0.2, pivotY - minY);
    for (let i = 0; i < position.count; i++) {
      const offset = i * 3;
      const restY = rest[offset + 1];
      const t = THREE.MathUtils.clamp((pivotY - restY) / span, 0, 1);
      const bend = t * t * flex;
      position.array[offset] = rest[offset] + state.hairZ * length * bend;
      position.array[offset + 1] = restY + Math.abs(state.hairX) * length * 0.08 * bend;
      position.array[offset + 2] = rest[offset + 2] - state.hairX * length * bend;
    }
    position.needsUpdate = true;
    object.geometry.computeVertexNormals();
  });
}
