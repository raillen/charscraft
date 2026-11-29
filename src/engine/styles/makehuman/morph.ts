import * as THREE from 'three';
import { CharacterConfig } from '../../../types/character';
import { clamp } from '../../../core/math';
import { AgeKey, GenderKey, getBaseMesh, getTarget, MuscleKey, WeightKey } from './data';

/**
 * Baked MakeHuman body in character world space (feet at y=0, height =
 * metrics.totalHeight), plus anatomical bands measured from the morphed mesh.
 * These bands feed metrics/rig/colliders so shared wardrobe & hair follow the
 * real mesh instead of the procedural silhouette.
 */
export interface BakedBody {
  positions: Float32Array;
  indices: Uint32Array;
  height: number;
  hipY: number;
  kneeY: number;
  ankleY: number;
  shoulderY: number;
  elbowY: number;
  wristY: number;
  neckY: number;
  headCenterY: number;
  headRadius: number;
  shoulderX: number;
  hipOffsetX: number;
  chestW: number;
  waistW: number;
  hipW: number;
  torsoDepth: number;
  armRadius: number;
  legRadius: number;
}

function ageBlend(age: CharacterConfig['body']['age']): Array<[AgeKey, AgeKey, number]> {
  if (age === 'child') return [['child', 'child', 0]];
  if (age === 'teen') return [['child', 'young', 0.4]];
  if (age === 'elder') return [['old', 'old', 0]];
  return [['young', 'young', 0]];
}

function cornerWeight(t: number, key: 'min' | 'max'): number {
  return key === 'min' ? 1 - t : t;
}

/** Bilinear macro phenotype blend: gender x age x muscle x weight grid. */
export function bakeBody(config: CharacterConfig, totalHeight: number): BakedBody {
  const base = getBaseMesh();
  const body = config.body;
  const g = body.gender === 'feminine' ? 0 : body.gender === 'masculine' ? 1 : 0.5;
  const muscle = clamp(body.musculature, 0, 1);
  const weight = clamp(((body.weight - 0.7) / 0.65) * 0.45 + clamp(body.bodyFat, 0, 1) * 0.55, 0, 1);
  const ages = ageBlend(body.age);

  const positions = new Float32Array(base.positions);
  const genders: Array<[GenderKey, number]> = [
    ['female', 1 - g],
    ['male', g],
  ];
  for (const [gender, gw] of genders) {
    if (gw <= 0) continue;
    for (const [a0, a1, ta] of ages) {
      const agePairs: Array<[AgeKey, number]> = [
        [a0, 1 - ta],
        [a1, ta],
      ];
      for (const [age, aw] of agePairs) {
        if (aw <= 0) continue;
        for (const mk of ['minmuscle', 'maxmuscle'] as MuscleKey[]) {
          for (const wk of ['minweight', 'maxweight'] as WeightKey[]) {
            const w =
              gw * aw * cornerWeight(muscle, mk === 'minmuscle' ? 'min' : 'max') *
              cornerWeight(weight, wk === 'minweight' ? 'min' : 'max');
            if (w <= 0.0001) continue;
            const deltas = getTarget(`${gender}-${age}-${mk}-${wk}`);
            for (const [idx, d] of deltas) {
              const li = base.map[idx];
              if (li < 0) continue;
              const o = li * 3;
              positions[o] += d[0] * w;
              positions[o + 1] += d[1] * w;
              positions[o + 2] += d[2] * w;
            }
          }
        }
      }
    }
  }

  // Normalize: feet on ground, centered, scaled to the semantic total height.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]); maxX = Math.max(maxX, positions[i]);
    minY = Math.min(minY, positions[i + 1]); maxY = Math.max(maxY, positions[i + 1]);
    minZ = Math.min(minZ, positions[i + 2]); maxZ = Math.max(maxZ, positions[i + 2]);
  }
  const scale = totalHeight / (maxY - minY);
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (positions[i] - cx) * scale;
    positions[i + 1] = (positions[i + 1] - minY) * scale;
    positions[i + 2] = (positions[i + 2] - cz) * scale;
  }
  const H = totalHeight;

  // Rest-pose correction: the hm08 base ships in an A-pose. Rotate the arm
  // columns down around the shoulder pivot so the mesh matches the canonical
  // down-arm rig, garments and animations.
  const shoulderY0 = 0.82 * H;
  let sx0 = 0;
  let handX = 0, handY = 0, handAx = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1];
    const ax = Math.abs(positions[i]);
    if (y > 0.8 * H && y < 0.85 * H) sx0 = Math.max(sx0, ax);
    if (ax > handAx) { handAx = ax; handX = ax; handY = y; }
  }
  if (handAx > sx0 && sx0 > 0) {
    const vx = handX - sx0 * 0.85;
    const vy = handY - shoulderY0;
    const theta = Math.atan2(Math.max(vx, 0), Math.max(-vy, 1e-6));
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1];
      const sign = x >= 0 ? 1 : -1;
      if (Math.abs(x) < sx0 * 0.75 || y > shoulderY0 + 0.03 * H) continue;
      const px = sign * sx0 * 0.85;
      const dx = x - px, dy = y - shoulderY0;
      // rotate toward the body midline (down-arm rest pose)
      const a = -sign * theta;
      const ca = Math.cos(a), sa = Math.sin(a);
      positions[i] = px + dx * ca - dy * sa;
      positions[i + 1] = shoulderY0 + dx * sa + dy * ca;
    }
  }

  const band = (y0: number, y1: number) => {
    let hx = 0, hz = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const y = positions[i + 1];
      if (y < y0 * H || y > y1 * H) continue;
      hx = Math.max(hx, Math.abs(positions[i]));
      hz = Math.max(hz, Math.abs(positions[i + 2]));
    }
    let torsoX = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const y = positions[i + 1];
      if (y < y0 * H || y > y1 * H) continue;
      if (Math.abs(positions[i + 2]) > hz * 0.55) torsoX = Math.max(torsoX, Math.abs(positions[i]));
    }
    return { hx, hz, torsoX };
  };

  // Re-ground after the rest-pose rotation (it can shift the extremal verts).
  let minY2 = Infinity, maxY2 = -Infinity, minX2 = Infinity, maxX2 = -Infinity, minZ2 = Infinity, maxZ2 = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX2 = Math.min(minX2, positions[i]); maxX2 = Math.max(maxX2, positions[i]);
    minY2 = Math.min(minY2, positions[i + 1]); maxY2 = Math.max(maxY2, positions[i + 1]);
    minZ2 = Math.min(minZ2, positions[i + 2]); maxZ2 = Math.max(maxZ2, positions[i + 2]);
  }
  const scale2 = totalHeight / (maxY2 - minY2);
  const cx2 = (minX2 + maxX2) / 2;
  const cz2 = (minZ2 + maxZ2) / 2;
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (positions[i] - cx2) * scale2;
    positions[i + 1] = (positions[i + 1] - minY2) * scale2;
    positions[i + 2] = (positions[i + 2] - cz2) * scale2;
  }

  const chest = band(0.7, 0.78);
  const waist = band(0.58, 0.64);
  const hip = band(0.48, 0.55);

  // Arm column x (now-vertical arms) for shoulder/sleeve alignment.
  let armColX = 0, armColN = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1];
    const ax = Math.abs(positions[i]);
    if (y > 0.66 * H && y < 0.74 * H && ax > chest.torsoX * 1.05 && Math.abs(positions[i + 2]) < chest.hz * 0.6) {
      armColX += ax; armColN++;
    }
  }
  if (armColN > 0) armColX /= armColN;

  const neckY = 0.87 * H;
  const headRadius = (H - neckY) / 2;
  return {
    positions,
    indices: base.indices,
    height: H,
    hipY: 0.52 * H,
    kneeY: 0.28 * H,
    ankleY: 0.05 * H,
    shoulderY: 0.82 * H,
    elbowY: 0.6 * H,
    wristY: 0.47 * H,
    neckY,
    headCenterY: neckY + headRadius,
    headRadius,
    shoulderX: Math.max(chest.torsoX * 1.12, armColX),
    hipOffsetX: hip.torsoX * 0.5,
    chestW: chest.torsoX,
    waistW: waist.torsoX,
    hipW: hip.torsoX,
    torsoDepth: chest.hz,
    armRadius: Math.max(armColX * 0.28, 0.02 * H),
    legRadius: Math.max(hip.torsoX * 0.42, 0.03 * H),
  };
}

const bakeCache = new Map<string, BakedBody>();

export function getBakedBody(config: CharacterConfig, totalHeight: number): BakedBody {
  const b = config.body;
  const key = `${b.gender}|${b.age}|${b.musculature}|${b.weight}|${b.bodyFat}|${totalHeight.toFixed(4)}`;
  const cached = bakeCache.get(key);
  if (cached) return cached;
  const baked = bakeBody(config, totalHeight);
  bakeCache.set(key, baked);
  return baked;
}

/** Smooth proximity skinning onto the canonical bone segments (rest pose). */
export function computeSkinWeights(
  positions: Float32Array,
  segments: Array<[THREE.Vector3, THREE.Vector3]>
): { skinIndex: Uint16Array; skinWeight: Float32Array } {
  const n = positions.length / 3;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  const p = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ap = new THREE.Vector3();
  const closest = new THREE.Vector3();
  const dists: Array<[number, number]> = [];
  for (let v = 0; v < n; v++) {
    p.set(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    dists.length = 0;
    for (let s = 0; s < segments.length; s++) {
      const [a, b] = segments[s];
      ab.subVectors(b, a);
      ap.subVectors(p, a);
      const t = clamp(ap.dot(ab) / Math.max(ab.lengthSq(), 1e-8), 0, 1);
      closest.copy(a).addScaledVector(ab, t);
      const d = closest.distanceTo(p);
      dists.push([1 / Math.pow(d * d + 1e-4, 2), s]);
    }
    dists.sort((x, y) => y[0] - x[0]);
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += dists[k]?.[0] ?? 0;
    for (let k = 0; k < 4; k++) {
      const entry = dists[k];
      skinIndex[v * 4 + k] = entry ? entry[1] : 0;
      skinWeight[v * 4 + k] = entry && sum > 0 ? entry[0] / sum : 0;
    }
  }
  return { skinIndex, skinWeight };
}
