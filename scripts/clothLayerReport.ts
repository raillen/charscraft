import * as THREE from 'three';
import { DEFAULT_CHARACTER_CONFIG } from '../src/core/catalog';
import { CharacterConfig } from '../src/types/character';
import { ModularCharacterAssembly } from '../src/engine/characterBuilder';
import { BONE_INDEX } from '../src/engine/anatomy/skinWeights';

/**
 * Headless layer report for garments.
 *
 * Compares radial height fields sampled from the real meshes instead of
 * raycasting every triangle: it answers the three questions that caused the
 * reported bugs — does skin sit in front of the cloth, does the waistband poke
 * through the top, and do two garment surfaces share the same offset (z-fight).
 *
 * Usage: bun run measure:cloth > docs/baseline/cloth-layers.json
 */

const TORSO_BONES = new Set<number>([BONE_INDEX.hips, BONE_INDEX.spine, BONE_INDEX.chest, BONE_INDEX.neck]);
const ROWS = 64;
const COLS = 96;

interface HeightField {
  yMin: number;
  yMax: number;
  radii: Float32Array;
  radiusAt(y: number, theta: number): number;
}

function buildHeightField(mesh: THREE.Mesh): HeightField {
  const position = mesh.geometry.getAttribute('position');
  const radii = new Float32Array(ROWS * COLS);
  const seen = new Uint8Array(ROWS * COLS);
  const box = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute);
  const yMin = box.min.y;
  const yMax = box.max.y;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const radius = Math.hypot(x, z);
    if (radius < 1e-5) continue;
    const row = Math.min(ROWS - 1, Math.max(0, Math.floor(((y - yMin) / Math.max(1e-5, yMax - yMin)) * ROWS)));
    const col = Math.min(COLS - 1, Math.max(0, Math.round(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * (COLS - 1))));
    const index = row * COLS + col;
    radii[index] = Math.max(radii[index], radius);
    seen[index] = 1;
  }
  // Fill empty bins from neighbours so missing samples do not read as "no cloth".
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const index = row * COLS + col;
      if (seen[index]) continue;
      let sum = 0;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const r = row + dr;
          const c = (col + dc + COLS) % COLS;
          if (r < 0 || r >= ROWS) continue;
          const value = radii[r * COLS + c];
          if (value > 1e-5) {
            sum += value;
            count++;
          }
        }
      }
      if (count > 0) radii[index] = sum / count;
    }
  }
  return {
    yMin,
    yMax,
    radii,
    radiusAt(y: number, theta: number): number {
      const rowF = THREE.MathUtils.clamp(((y - yMin) / Math.max(1e-5, yMax - yMin)) * (ROWS - 1), 0, ROWS - 1);
      const row0 = Math.floor(rowF);
      const row1 = Math.min(ROWS - 1, row0 + 1);
      const rowT = rowF - row0;
      const colF = ((theta + Math.PI) / (Math.PI * 2)) * (COLS - 1);
      const wrapped = ((colF % COLS) + COLS) % COLS;
      const col0 = Math.floor(wrapped);
      const col1 = (col0 + 1) % COLS;
      const colT = wrapped - col0;
      const a = radii[row0 * COLS + col0] * (1 - colT) + radii[row0 * COLS + col1] * colT;
      const b = radii[row1 * COLS + col0] * (1 - colT) + radii[row1 * COLS + col1] * colT;
      return a * (1 - rowT) + b * rowT;
    },
  };
}

function torsoVertexTouched(mesh: THREE.Mesh, vertex: number): boolean {
  const skinIndex = mesh.geometry.getAttribute('skinIndex');
  const skinWeight = mesh.geometry.getAttribute('skinWeight');
  if (!skinIndex || !skinWeight) return true;
  for (let k = 0; k < 4; k++) {
    const bone = skinIndex.getComponent(vertex, k);
    if (TORSO_BONES.has(bone) && skinWeight.getComponent(vertex, k) > 0.4) return true;
  }
  return false;
}

interface LayerReport {
  label: string;
  buildMs: number;
  bodyTorsoVertices: number;
  skinAhead: number;
  worstSkinMm: number;
  worstSkinAt: string;
  waistbandVertices: number;
  waistOutside: number;
  worstWaistMm: number;
  coincident: number;
  minGapMm: number;
  bandTopMm: number;
  bandWaistMm: number;
  bandGapMm: number;
}

function probe(label: string, config: CharacterConfig): LayerReport {
  const started = performance.now();
  const assembly = new ModularCharacterAssembly(config, false);
  const buildMs = performance.now() - started;
  assembly.rig.root.updateMatrixWorld(true);

  const body = assembly.rig.root.getObjectByName('Body_Skinned') as THREE.Mesh | undefined;
  const top = assembly.rig.root.getObjectByName('Top_OuterTorso') as THREE.Mesh | undefined;
  const waistband = assembly.rig.root.getObjectByName('Bottom_Waistband') as THREE.Mesh | undefined;

  const report: LayerReport = {
    label,
    buildMs: Math.round(buildMs),
    bodyTorsoVertices: 0,
    skinAhead: 0,
    worstSkinMm: 0,
    worstSkinAt: '',
    waistbandVertices: 0,
    waistOutside: 0,
    worstWaistMm: 0,
    coincident: 0,
    minGapMm: Number.POSITIVE_INFINITY,
    bandTopMm: 0,
    bandWaistMm: 0,
    bandGapMm: 0,
  };

  if (!body || !top) {
    assembly.dispose();
    return report;
  }

  const cloth = buildHeightField(top);
  const bodyPositions = body.geometry.getAttribute('position');
  for (let i = 0; i < bodyPositions.count; i++) {
    if (!torsoVertexTouched(body, i)) continue;
    const x = bodyPositions.getX(i);
    const y = bodyPositions.getY(i);
    const z = bodyPositions.getZ(i);
    const radius = Math.hypot(x, z);
    if (radius < 1e-4) continue;
    report.bodyTorsoVertices++;
    const clothRadius = cloth.radiusAt(y, Math.atan2(x, z));
    if (clothRadius < 1e-4) continue;
    const ahead = (radius - clothRadius) * 1000;
    if (ahead > 1) {
      report.skinAhead++;
      if (ahead > report.worstSkinMm) {
        report.worstSkinMm = Math.round(ahead * 10) / 10;
        report.worstSkinAt = `y=${(y - assembly.metrics.hipY).toFixed(3)} a=${Math.round((Math.atan2(x, z) * 180) / Math.PI)}`;
      }
    }
  }

  if (waistband) {
    const waistPositions = waistband.geometry.getAttribute('position');
    for (let i = 0; i < waistPositions.count; i++) {
      const x = waistPositions.getX(i);
      const y = waistPositions.getY(i);
      const z = waistPositions.getZ(i);
      const radius = Math.hypot(x, z);
      if (radius < 1e-5) continue;
      const clothRadius = cloth.radiusAt(y, Math.atan2(x, z));
      if (clothRadius < 1e-4) continue;
      report.waistbandVertices++;
      const gap = (radius - clothRadius) * 1000;
      if (gap > 1) {
        report.waistOutside++;
        report.worstWaistMm = Math.round(Math.max(report.worstWaistMm, gap) * 10) / 10;
      }
      const abs = Math.abs(gap);
      if (abs < 1) report.coincident++;
      report.minGapMm = Math.min(report.minGapMm, abs);
    }

    // Angle-agnostic check used as the acceptance gate: the widest point of the
    // waistband must be narrower than the widest point of the shirt in the same
    // height band (untucked) and wider (tucked).
    const band = 0.05;
    waistband.geometry.computeBoundingBox();
    const waistY = waistband.geometry.boundingBox
      ? (waistband.geometry.boundingBox.min.y + waistband.geometry.boundingBox.max.y) / 2
      : 0;
    const maxRadiusInBand = (mesh: THREE.Mesh): number => {
      const positions = mesh.geometry.getAttribute('position');
      let max = 0;
      for (let i = 0; i < positions.count; i++) {
        const y = positions.getY(i);
        if (Math.abs(y - waistY) > band) continue;
        max = Math.max(max, Math.hypot(positions.getX(i), positions.getZ(i)));
      }
      return max;
    };
    report.bandTopMm = Math.round(maxRadiusInBand(top) * 1000 * 10) / 10;
    report.bandWaistMm = Math.round(maxRadiusInBand(waistband) * 1000 * 10) / 10;
    report.bandGapMm = Math.round((report.bandTopMm - report.bandWaistMm) * 10) / 10;
  }

  report.minGapMm = Number.isFinite(report.minGapMm) ? Math.round(report.minGapMm * 10) / 10 : -1;
  assembly.dispose();
  return report;
}

const variants: Array<{ label: string; patch: (config: CharacterConfig) => void }> = [
  { label: 'default', patch: () => undefined },
  {
    label: 'tshirt/untucked',
    patch: (c) => {
      c.top.style = 'tshirt';
      c.top.tucked = false;
      c.top.fit = 0.25;
      c.bottom.style = 'jeans';
    },
  },
  {
    label: 'tshirt/tucked',
    patch: (c) => {
      c.top.style = 'tshirt';
      c.top.tucked = true;
      c.top.fit = 0.25;
      c.bottom.style = 'jeans';
    },
  },
  {
    label: 'hoodie/untucked',
    patch: (c) => {
      c.top.style = 'hoodie';
      c.top.tucked = false;
      c.bottom.style = 'joggers';
    },
  },
  {
    label: 'tank/untucked',
    patch: (c) => {
      c.top.style = 'tank';
      c.top.tucked = false;
      c.top.fit = 0;
      c.bottom.style = 'shorts';
    },
  },
  {
    label: 'pear+fat',
    patch: (c) => {
      c.body.torsoShape = 'pear';
      c.body.bodyFat = 1;
      c.body.gender = 'feminine';
      c.top.style = 'tshirt';
      c.top.fit = 0;
      c.bottom.style = 'pants';
    },
  },
  {
    label: 'tunic+skirt',
    patch: (c) => {
      c.top.style = 'tunic';
      c.top.tucked = false;
      c.bottom.style = 'skirt_long';
    },
  },
];

const reports = variants.map(({ label, patch }) => {
  const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
  patch(config);
  return probe(label, config);
});

process.stdout.write(`${JSON.stringify({ generatedAt: new Date().toISOString(), reports }, null, 2)}\n`);