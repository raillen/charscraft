import * as THREE from 'three';
import { ArtStyleId, HairTextureType } from '../../types/character';

export interface ParallelTransportLockOptions {
  points: THREE.Vector3[];
  baseWidth: number;
  tipWidth: number;
  style: ArtStyleId;
  polyDensity: number;
  thicknessRatio?: number;
  /** Initial outward skull normal at the root — anchors the ribbon's flat face cleanly against the head */
  initialNormal?: THREE.Vector3;
  /** Optional root embed taper (0 = full width at root, 0.4 = softly pinched root embedded into scalp) */
  rootTaper?: number;
  /** Optional wave/curl modulation respecting hair.texture */
  hairTexture?: HairTextureType;
  /** Deterministic phase offset for wave/curl modulation */
  wavePhase?: number;
  /** Optional vertex color gradient (root -> mid -> tip) for cohesive painterly shading */
  rootColor?: string;
  midColor?: string;
  tipColor?: string;
}

/**
 * Builds a sculptural almond/crescent ribbon hair lock swept along a CatmullRomCurve3
 * using true Parallel Transport (Bishop) frames!
 *
 * Unlike naive cross-product frames that flip/pinch whenever a lock goes straight up (+Y)
 * or curls tightly, parallel transport propagates `(normal, binormal)` smoothly along the
 * curve via minimal quaternion rotation — guaranteeing zero twist degeneracies, clean
 * embedded roots, welded pointed tips, and optional root-to-tip vertex color gradients.
 */
export function createParallelTransportHairLockGeometry(
  options: ParallelTransportLockOptions
): THREE.BufferGeometry {
  const {
    points,
    baseWidth,
    tipWidth,
    style,
    polyDensity,
    thicknessRatio = 0.48,
    initialNormal,
    rootTaper = 0.35,
    hairTexture = 'straight',
    wavePhase = 0,
    rootColor,
    midColor,
    tipColor,
  } = options;

  const curve = new THREE.CatmullRomCurve3(points);

  if (style === 'voxel') {
    const geo = new THREE.TubeGeometry(curve, 4, Math.max(0.004, baseWidth * 0.72), 4, false);
    if (rootColor) {
      const pCount = geo.attributes.position.count;
      const col = new THREE.Color(midColor ?? rootColor);
      const colors = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    geo.computeVertexNormals();
    return geo;
  }

  const lengthSegs = Math.max(8, Math.round((hairTexture === 'wavy' || hairTexture === 'curly' ? 14 : 11) * Math.min(1.15, polyDensity)));

  // 8-point sculpted almond/crescent ribbon cross section (arched convex ridge outside, gently cupped inside)
  const profile: Array<[number, number]> = [
    [1.0, 0.0],
    [0.64, 0.7],
    [0.0, 1.0],
    [-0.64, 0.7],
    [-1.0, 0.0],
    [-0.56, -0.34],
    [0.0, -0.42],
    [0.56, -0.34],
  ];
  const profCount = profile.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const useColors = Boolean(rootColor);
  const colors: number[] = [];

  const cRoot = new THREE.Color(rootColor ?? '#ffffff');
  const cMid = new THREE.Color(midColor ?? rootColor ?? '#ffffff');
  const cTip = new THREE.Color(tipColor ?? midColor ?? rootColor ?? '#ffffff');
  const cTmp = new THREE.Color();

  // Compute Bishop (parallel-transport) frames along the curve
  const centers: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    centers.push(curve.getPoint(t));
    const tan = curve.getTangent(t);
    if (tan.lengthSq() < 1e-10) {
      tan.set(0, -1, 0);
    } else {
      tan.normalize();
    }
    tangents.push(tan);
  }

  // Initialize root normal perpendicular to initial tangent (using caller's outward skull normal or deterministic fallback)
  const t0 = tangents[0];
  const initN = initialNormal
    ? initialNormal.clone()
    : centers[0].clone().sub(new THREE.Vector3(0, centers[0].y * 0.75, 0));

  // Project initN orthogonal to t0
  initN.addScaledVector(t0, -initN.dot(t0));
  if (initN.lengthSq() < 1e-6) {
    // Deterministic fallback orthogonal to t0
    const ref = Math.abs(t0.y) < 0.85 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    initN.crossVectors(ref, t0);
    if (initN.lengthSq() < 1e-6) initN.set(1, 0, 0);
  }
  initN.normalize();

  const qStep = new THREE.Quaternion();
  const prevN = initN.clone();
  for (let i = 0; i <= lengthSegs; i++) {
    if (i > 0) {
      const prevT = tangents[i - 1];
      const currT = tangents[i];
      const dot = THREE.MathUtils.clamp(prevT.dot(currT), -1, 1);
      if (dot < 0.999999 && dot > -0.999999) {
        qStep.setFromUnitVectors(prevT, currT);
        prevN.applyQuaternion(qStep);
      }
      // Re-orthogonalize to prevent numerical drift
      prevN.addScaledVector(currT, -prevN.dot(currT));
      if (prevN.lengthSq() < 1e-8) {
        const ref = Math.abs(currT.y) < 0.85 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
        prevN.crossVectors(ref, currT);
      }
      prevN.normalize();
    }
    const nCopy = prevN.clone();
    const bCopy = new THREE.Vector3().crossVectors(tangents[i], nCopy).normalize();
    normals.push(nCopy);
    binormals.push(bCopy);
  }

  const waveAmp =
    hairTexture === 'wavy'
      ? baseWidth * 0.24
      : hairTexture === 'curly'
      ? baseWidth * 0.34
      : hairTexture === 'coily'
      ? baseWidth * 0.28
      : 0;
  const waveFreq =
    hairTexture === 'coily' ? 3.5 : hairTexture === 'curly' ? 2.6 : hairTexture === 'wavy' ? 1.8 : 0;

  const tmpPos = new THREE.Vector3();

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const center = centers[i];
    const normal = normals[i];
    const binormal = binormals[i];

    // Sculptural width profile: embedded soft root -> lush mid-ribbon swell -> crisp tapered tip
    const rootEase = rootTaper > 0 ? THREE.MathUtils.lerp(1.0 - rootTaper, 1.0, THREE.MathUtils.smoothstep(t, 0.0, 0.14)) : 1.0;
    const midSwell = Math.sin(t * Math.PI) * 0.2 * baseWidth;
    const tipPinch = i === lengthSegs ? 0.12 : 1.0;
    const w = Math.max(0.0012, (THREE.MathUtils.lerp(baseWidth, tipWidth, Math.pow(t, 1.25)) + midSwell) * rootEase * tipPinch);
    const thick = Math.max(0.0008, w * thicknessRatio);

    // Subtle organic wave offset along binormal & normal (fades smoothly to 0 at root & tip)
    const waveEnv = Math.sin(t * Math.PI);
    const waveB = waveAmp > 0 ? Math.sin(t * Math.PI * 2 * waveFreq + wavePhase) * waveAmp * waveEnv : 0;
    const waveN = waveAmp > 0 ? Math.cos(t * Math.PI * 2 * waveFreq + wavePhase) * waveAmp * 0.35 * waveEnv : 0;

    if (useColors) {
      if (t < 0.45) {
        cTmp.copy(cRoot).lerp(cMid, t / 0.45);
      } else {
        cTmp.copy(cMid).lerp(cTip, (t - 0.45) / 0.55);
      }
    }

    for (let j = 0; j < profCount; j++) {
      const [px, py] = profile[j];
      tmpPos
        .copy(center)
        .addScaledVector(binormal, px * w + waveB)
        .addScaledVector(normal, py * thick + waveN);
      positions.push(tmpPos.x, tmpPos.y, tmpPos.z);
      uvs.push(j / profCount, t);

      if (useColors) {
        // Subtle convex-ridge illumination boost on outer crest (py > 0) vs darker underside (py < 0)
        const shade = THREE.MathUtils.clamp(0.92 + py * 0.09, 0.84, 1.04);
        colors.push(
          Math.min(1, cTmp.r * shade),
          Math.min(1, cTmp.g * shade),
          Math.min(1, cTmp.b * shade)
        );
      }
    }
  }

  // Side surface quads (verified outward CCW winding around curve axis:
  // binormal = tangent x normal, so (px*B + py*N) traverses clockwise when viewed from +tangent;
  // therefore (a -> c -> b) and (b -> c -> d) point strictly OUTWARD!)
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < profCount; j++) {
      const jNext = (j + 1) % profCount;
      const a = i * profCount + j;
      const b = i * profCount + jNext;
      const c = (i + 1) * profCount + j;
      const d = (i + 1) * profCount + jNext;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Welded tip apex so locks end in a clean sculptural point (never an open hollow pipe!)
  const tipCenterIdx = positions.length / 3;
  const lastCenter = centers[lengthSegs];
  const tipApex = lastCenter.clone().addScaledVector(tangents[lengthSegs], Math.max(0.002, tipWidth * 0.55));
  positions.push(tipApex.x, tipApex.y, tipApex.z);
  uvs.push(0.5, 1.0);
  if (useColors) {
    colors.push(cTip.r, cTip.g, cTip.b);
  }
  const lastRingStart = lengthSegs * profCount;
  for (let j = 0; j < profCount; j++) {
    const jNext = (j + 1) % profCount;
    indices.push(lastRingStart + j, tipCenterIdx, lastRingStart + jNext);
  }

  // Root cap so roots embedded into skull stay watertight
  const rootCenterIdx = positions.length / 3;
  positions.push(centers[0].x, centers[0].y, centers[0].z);
  uvs.push(0.5, 0.0);
  if (useColors) {
    colors.push(cRoot.r, cRoot.g, cRoot.b);
  }
  for (let j = 0; j < profCount; j++) {
    const jNext = (j + 1) % profCount;
    indices.push(rootCenterIdx, j, jNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (useColors) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculptural flattened crescent/ribbon hair lock swept along a
 * CatmullRomCurve3. Unlike round TubeGeometry sausages, ribbon locks have a
 * crisp arched lens profile that tapers cleanly to a styled tip.
 */
export function createHairLockGeometry(
  points: THREE.Vector3[],
  baseWidth: number,
  tipWidth: number,
  style: ArtStyleId,
  polyDensity: number,
  thicknessRatio = 0.48
): THREE.BufferGeometry {
  return createParallelTransportHairLockGeometry({
    points,
    baseWidth,
    tipWidth,
    style,
    polyDensity,
    thicknessRatio,
    rootTaper: 0.12,
  });
}
