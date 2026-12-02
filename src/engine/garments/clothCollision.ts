import * as THREE from 'three';
import { BodyMetrics } from '../anatomy/bodyMetrics';
import { HumanoidRig } from '../rigSystem';
import { updateDynamicClothCollisions } from '../collision/dynamicSolver';

export interface ClothCollisionState {
  starts: THREE.Vector4[];
  ends: THREE.Vector4[];
  radii: number[];
}

/** Four capsules: left/right thigh and left/right shin. */
export function createClothCollisionState(): ClothCollisionState {
  return {
    starts: Array.from({ length: 4 }, () => new THREE.Vector4()),
    ends: Array.from({ length: 4 }, () => new THREE.Vector4()),
    radii: [0, 0, 0, 0],
  };
}

/**
 * Registers a cloth material/mesh for canonical CPU dynamic leg & torso collision
 * resolution (R5). No viewport-only GLSL shader pushout is injected because all
 * dynamic corrections now run on real vertex geometry and bake cleanly into
 * standard glTF 2.0 morph targets on export (Fixes A06 & A07).
 */
export function attachClothLegCollision(
  material: THREE.Material,
  state: ClothCollisionState,
  hipY: number
): void {
  if (material.userData.clothLegCollision) return;
  material.userData.clothLegCollision = true;
  material.userData.clothCollisionState = state;
  material.userData.clothCollisionHipY = hipY;
}

const worldA = new THREE.Vector3();
const worldB = new THREE.Vector3();

/** Refreshes capsules in the rig root's rest/world space after every pose update. */
export function updateClothLegCollision(
  state: ClothCollisionState,
  rig: HumanoidRig,
  metrics: BodyMetrics
): void {
  rig.root.updateMatrixWorld(true);
  const capsules = [
    [rig.thighL, rig.shinL, metrics.legRadius * 1.28],
    [rig.shinL, rig.footL, metrics.legRadius * 1.08],
    [rig.thighR, rig.shinR, metrics.legRadius * 1.28],
    [rig.shinR, rig.footR, metrics.legRadius * 1.08],
  ] as const;
  for (let i = 0; i < capsules.length; i++) {
    const [from, to, radius] = capsules[i];
    from.getWorldPosition(worldA);
    to.getWorldPosition(worldB);
    rig.root.worldToLocal(worldA);
    rig.root.worldToLocal(worldB);
    state.starts[i].set(worldA.x, worldA.y, worldA.z, 1);
    state.ends[i].set(worldB.x, worldB.y, worldB.z, 1);
    state.radii[i] = radius;
  }
}

/**
 * Refreshes each registered collision state once per frame and invokes the
 * canonical CPU dynamic cloth collision solver so viewport geometry matches
 * exported GLB morph-baked geometry 1:1.
 */
export function updateRegisteredClothCollisions(
  root: THREE.Object3D,
  rig: HumanoidRig,
  metrics: BodyMetrics
): void {
  const visited = new Set<ClothCollisionState>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      const state = material.userData.clothCollisionState as ClothCollisionState | undefined;
      if (!state || visited.has(state)) continue;
      visited.add(state);
      updateClothLegCollision(state, rig, metrics);
    }
  });
  updateDynamicClothCollisions(root, rig, metrics);
}
