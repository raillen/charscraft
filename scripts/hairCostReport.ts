import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../src/core/catalog';
import { ModularCharacterAssembly } from '../src/engine/characterBuilder';
import {
  applySecondaryMotion,
  createMotionState,
} from '../src/engine/secondaryMotion';

/**
 * Reports hair mesh cost per style x texture.
 *
 * Measures what can be measured headless: triangle/vertex/mesh counts, shadow
 * casters, and the CPU cost of one secondary-motion frame. GPU frame time is
 * not measurable here; use the viewport with a real GPU for that.
 *
 * Usage: bun run measure:hair > docs/baseline/phase15-cabelo-performance/after.json
 */

const STYLES = [
  'long_straight',
  'bob_curly',
  'curly_afro',
  'ponytail',
  'wolf_cut',
  'pixie',
] as const;

const TEXTURES = ['straight', 'wavy', 'curly', 'coily'] as const;

interface Counts {
  triangles: number;
  vertices: number;
  meshes: number;
  shadowCasters: number;
}

function countTree(root: THREE.Object3D, filter?: (object: THREE.Mesh) => boolean): Counts {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;
  let shadowCasters = 0;
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.isOutline) return;
    if (filter && !filter(object)) return;
    meshes++;
    if (object.castShadow) shadowCasters++;
    const geometry = object.geometry;
    triangles += geometry.index
      ? Math.floor(geometry.index.count / 3)
      : Math.floor(geometry.attributes.position.count / 3);
    vertices += geometry.attributes.position.count;
  });
  return { triangles, vertices, meshes, shadowCasters };
}

function measureMotionMs(
  assembly: ModularCharacterAssembly,
  config: typeof DEFAULT_CHARACTER_CONFIG
): { msPerFrame: number; flexTriangles: number; flexVertices: number } {
  const state = createMotionState();
  const root = assembly.rig.root;
  let flexTriangles = 0;
  let flexVertices = 0;
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.isOutline) return;
    if (!object.userData.secondaryFlex) return;
    const geometry = object.geometry;
    flexTriangles += geometry.index
      ? Math.floor(geometry.index.count / 3)
      : Math.floor(geometry.attributes.position.count / 3);
    flexVertices += geometry.attributes.position.count;
  });

  // Median of per-frame samples across three passes: a single mean is dominated
  // by GC and scheduler jitter on meshes with few flex vertices.
  const frames = 60;
  const passes = 3;
  for (let i = 0; i < 10; i++) {
    applySecondaryMotion(assembly.rig, config, assembly.metrics, state, i / 60, 1 / 60);
  }
  let best = Infinity;
  for (let pass = 0; pass < passes; pass++) {
    const samples: number[] = [];
    for (let i = 0; i < frames; i++) {
      const start = performance.now();
      applySecondaryMotion(assembly.rig, config, assembly.metrics, state, (i + pass * frames) / 60, 1 / 60);
      samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);
    best = Math.min(best, samples[Math.floor(samples.length / 2)]);
  }
  return { msPerFrame: best, flexTriangles, flexVertices };
}

const results: unknown[] = [];

for (const style of STYLES) {
  for (const texture of TEXTURES) {
    const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
    config.hair.style = style;
    config.hair.texture = texture;
    config.hair.bangs = 'none';
    config.accessories.headwear = 'none';
    config.rig.animation = 'idle';
    config.rig.isPlaying = true;
    config.seed = 'PF-HAIR-COST';

    const assembly = new ModularCharacterAssembly(config);
    try {
      assembly.syncConfig(config, false);
      const hair = assembly.rig.root.getObjectByName('Hair');
      if (!hair) throw new Error(`missing hair group for ${style}/${texture}`);

      const hairCounts = countTree(hair);
      const characterCounts = countTree(assembly.rig.root);
      const motion = measureMotionMs(assembly, config);

      results.push({
        style,
        texture,
        hair: hairCounts,
        character: characterCounts,
        motion: {
          msPerFrame: Number(motion.msPerFrame.toFixed(3)),
          flexTriangles: motion.flexTriangles,
          flexVertices: motion.flexVertices,
        },
      });
      console.error(
        `${style}/${texture}: hair ${hairCounts.triangles} tris, ${hairCounts.shadowCasters} shadow caster(s), motion ${motion.msPerFrame.toFixed(2)} ms/frame`
      );
    } finally {
      assembly.dispose();
    }
  }
}

const report = {
  schema: 'polyforge-hair-cost/1',
  focus: 'hair triangle budget, shadow casters and CPU cost of secondary motion',
  environment: {
    runtime: `node ${process.version}`,
    note: 'CPU timings are indicative; GPU frame time requires a real WebGL device.',
  },
  cases: results,
};

console.log(JSON.stringify(report, null, 2));