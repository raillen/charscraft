import { performance } from 'node:perf_hooks';
import { PILOT_CHARACTERS, clonePilotConfig } from '../src/core/pilotCharacters';
import { ModularCharacterAssembly } from '../src/engine/characterBuilder';
import { computeMeshStats } from '../src/engine/sceneStats';

interface PilotBaselineRow {
  id: string;
  name: string;
  artStyle: string;
  targetModelingProfile: string;
  buildTimeMs: number;
  triangles: number;
  vertices: number;
  meshes: number;
  materials: number;
  drawCalls: number;
}

const rows: PilotBaselineRow[] = [];

for (const pilot of PILOT_CHARACTERS) {
  const config = clonePilotConfig(pilot.id);
  const startedAt = performance.now();
  const assembly = new ModularCharacterAssembly(config, false);
  const buildTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
  const stats = computeMeshStats(assembly.rig.root, config.shader.outlineEnabled);
  rows.push({
    id: pilot.id,
    name: pilot.shortLabel,
    artStyle: config.artStyle,
    targetModelingProfile: pilot.targetModelingProfile,
    buildTimeMs,
    triangles: stats.triangles,
    vertices: stats.vertices,
    meshes: stats.meshes,
    materials: stats.materials,
    drawCalls: stats.drawCalls,
  });
  assembly.dispose();
}

console.log(JSON.stringify({ generatedAt: new Date().toISOString(), pilots: rows }, null, 2));
