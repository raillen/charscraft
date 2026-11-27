import * as THREE from 'three';
import { ArtStyleId, GenderPresentation, HeadParams, TorsoShape } from '../types/character';

/**
 * Returns radial segment count adapted to art style and polyDensity slider.
 */
export function getRadialSegments(style: ArtStyleId, polyDensity: number, base = 14): number {
  if (style === 'voxel') return 4;
  return Math.max(12, Math.round(base * 1.45 * polyDensity));
}

/**
 * Creates a crisp beveled / chamfered box for stylized hard-surface & craft accessories.
 * In Voxel mode, produces a sharp cubic block.
 */
export function createBeveledBox(
  w: number,
  h: number,
  d: number,
  bevel: number,
  style: ArtStyleId
): THREE.BufferGeometry {
  if (style === 'voxel' || bevel <= 0.001) {
    return new THREE.BoxGeometry(w, h, d);
  }
  const b = Math.min(bevel, w * 0.28, h * 0.28, d * 0.28);
  const bw = Math.max(0.006, w - b * 2);
  const bh = Math.max(0.006, h - b * 2);
  const bd = Math.max(0.006, d - b * 2);

  const shape = new THREE.Shape();
  const hw = bw / 2;
  const hh = bh / 2;
  const r = Math.min(b * 0.85, hw * 0.45, hh * 0.45);
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bd,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  xOffset?: number;
  zOffset?: number;
  squareness?: number; // 0 = ellipse, 1 = rounded square
  pleats?: number;     // optional sinusoidal pleat count around circumference
  pleatAmp?: number;   // optional radial pleat amplitude
  frontBulge?: number; // optional extra forward (+Z) anatomical/bust swell
  bustSplit?: number;  // optional gentle feminine dual-contour shaping on +Z
  backIndent?: number; // optional spine groove on -Z
}

/**
 * Multi-ring sculpted lofted geometry supporting superellipse cross-sections,
 * pleated skirts, anatomical chest/bust contours, and clean UVs.
 */
export function createLoftGeometry(
  rings: LoftRing[],
  radialSegments: number,
  capBottom = true,
  capTop = true
): THREE.BufferGeometry {
  const segs = Math.max(4, radialSegments);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringCount = rings.length;
  const minY = rings[0].y;
  const maxY = rings[ringCount - 1].y;
  const spanY = Math.max(0.0001, maxY - minY);

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const v = (ring.y - minY) / spanY;
    const sq = ring.squareness ?? 0;
    const pleats = ring.pleats ?? 0;
    const pleatAmp = ring.pleatAmp ?? 0;
    const frontBulge = ring.frontBulge ?? 0;
    const bustSplit = ring.bustSplit ?? 0;
    const backIndent = ring.backIndent ?? 0;

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const exp = 1 - sq * 0.42;
      let sx = Math.sign(cosT) * Math.pow(Math.abs(cosT), exp);
      let sz = Math.sign(sinT) * Math.pow(Math.abs(sinT), exp);

      // Optional pleated cloth ripple (e.g. A-line skirts, capes, ruffled hems)
      let radialMul = 1.0;
      if (pleats > 0 && pleatAmp > 0) {
        radialMul += Math.sin(theta * pleats) * pleatAmp;
      }

      let x = sx * ring.rx * radialMul + (ring.xOffset ?? 0);
      let z = sz * ring.rz * radialMul + (ring.zOffset ?? 0);

      // Front anatomical contour (bust/pectoral swell when sinT > 0 -> +Z)
      if (sinT > 0) {
        if (frontBulge > 0) {
          const lobe = Math.pow(sinT, 1.35);
          z += frontBulge * lobe;
        }
        if (bustSplit > 0) {
          // Gentle dual-lobe feminine silhouette (fuller at |cosT| ~ 0.45, slightly softer at sternum)
          const dual = Math.sin(Math.min(1, Math.abs(cosT) * 1.45) * Math.PI);
          const centerDip = Math.exp(-Math.pow(cosT * 3.8, 2));
          z += sinT * (dual * bustSplit - centerDip * bustSplit * 0.34);
        }
      } else if (backIndent > 0) {
        // Subtle spinal furrow along the center back (-Z)
        const spineMask = Math.exp(-Math.pow(cosT * 4.2, 2)) * Math.abs(sinT);
        z += spineMask * backIndent;
      }

      positions.push(x, ring.y, z);
      uvs.push(u, v);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capBottom) {
    const first = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(first.xOffset ?? 0, first.y, first.zOffset ?? 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capTop) {
    const last = rings[ringCount - 1];
    const centerIdx = positions.length / 3;
    const base = (ringCount - 1) * stride;
    positions.push(last.xOffset ?? 0, last.y, last.zOffset ?? 0);
    uvs.push(0.5, 1);
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, base + s + 1, base + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a seamless sculpted anatomical torso flowing from pelvis saddle -> hips ->
 * tapered waist -> ribcage -> gender-aware chest/bust -> sloping trapezius -> neck base collar.
 */
export function createTorsoGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  height: number;
  chestW: number;
  waistW: number;
  hipW: number;
  depth: number;
  neckRadius: number;
  musculature: number;
  torsoShape: TorsoShape;
  gender: GenderPresentation;
  isClothing?: boolean;
  hemFlare?: number;
  bottomExtend?: number;
}): THREE.BufferGeometry {
  const {
    style,
    polyDensity,
    height,
    chestW,
    waistW,
    hipW,
    depth,
    neckRadius,
    musculature,
    torsoShape,
    gender,
    isClothing = false,
    hemFlare = 0,
    bottomExtend = 0,
  } = params;

  if (style === 'voxel') {
    const h = height + bottomExtend;
    const geo = new THREE.BoxGeometry(chestW * 1.94, h, depth * 1.9);
    geo.translate(0, height * 0.5 - bottomExtend * 0.5, 0);
    return geo;
  }

  const shapeMul =
    torsoShape === 'athletic'
      ? { chest: 1.06, waist: 0.9, hip: 0.96 }
      : torsoShape === 'broad'
      ? { chest: 1.09, waist: 1.04, hip: 1.02 }
      : torsoShape === 'pear'
      ? { chest: 0.95, waist: 0.92, hip: 1.05 }
      : torsoShape === 'compact'
      ? { chest: 1.02, waist: 1.04, hip: 1.03 }
      : { chest: 1.0, waist: 0.96, hip: 1.0 };

  const isFem = gender === 'feminine';
  const isMasc = gender === 'masculine';

  const sq = isMasc ? 0.24 : isFem ? 0.12 : 0.18;
  const pecBump = isMasc ? musculature * 0.022 : musculature * 0.01;
  const bustAmt = isFem ? (isClothing ? depth * 0.16 : depth * 0.2) : 0;
  // computeBodyMetrics already scales waistW & hipW by gender, so keep subtle refinement only
  const waistTaper = isFem ? 0.94 : isMasc ? 1.0 : 0.97;

  const neckCollarRx = Math.max(neckRadius * (isClothing ? 1.32 : 1.15), chestW * 0.34);
  const neckCollarRz = Math.max(neckRadius * (isClothing ? 1.24 : 1.1), depth * 0.5);

  const rings: LoftRing[] = [];
  const baseHipRx = hipW * shapeMul.hip;
  const baseHipRz = depth * (isFem ? 1.0 : 0.95);

  if (isClothing) {
    const clampedFlare = Math.min(0.1, hemFlare);
    const hemRx = baseHipRx * (1.0 + clampedFlare);
    const hemRz = baseHipRz * (1.0 + clampedFlare * 0.9);
    if (bottomExtend > 0.01) {
      rings.push(
        { y: -bottomExtend, rx: hemRx * 1.06, rz: hemRz * 1.05, zOffset: -0.002, squareness: sq * 0.6 },
        { y: -bottomExtend * 0.45, rx: hemRx * 1.02, rz: hemRz * 1.02, zOffset: -0.002, squareness: sq * 0.65 }
      );
    }
    rings.push({ y: 0.0, rx: baseHipRx * 1.01, rz: baseHipRz * 0.99, zOffset: -0.002, squareness: sq * 0.72 });
  } else {
    // Deep rounded pelvis saddle seamlessly bridging between upper thighs (zero crotch gap!)
    rings.push({
      y: -0.088,
      rx: baseHipRx * 0.46,
      rz: depth * 0.48,
      zOffset: -0.002,
      squareness: 0.06,
    });
    rings.push({
      y: -0.02,
      rx: baseHipRx * 0.92,
      rz: depth * 0.88,
      zOffset: -0.004,
      squareness: sq * 0.65,
    });
  }

  rings.push(
    // Full iliac hip contour
    {
      y: height * 0.16,
      rx: baseHipRx * 1.02,
      rz: baseHipRz,
      zOffset: isFem ? -0.006 : -0.002,
      squareness: sq * 0.75,
      backIndent: isClothing ? 0 : 0.006,
    },
    // Sculpted waist hollow
    {
      y: height * 0.4,
      rx: waistW * shapeMul.waist * waistTaper,
      rz: depth * (isFem ? 0.82 : 0.86),
      zOffset: 0.002,
      squareness: sq * 0.72,
      backIndent: isClothing ? 0.003 : 0.01,
    },
    // Lower ribcage expansion
    {
      y: height * 0.56,
      rx: THREE.MathUtils.lerp(waistW * waistTaper, chestW, 0.62) * shapeMul.chest,
      rz: depth * 0.94 + pecBump * 0.3,
      zOffset: 0.007,
      squareness: sq * 0.85,
      frontBulge: bustAmt * 0.3,
      backIndent: isClothing ? 0.002 : 0.007,
    },
    // Bust / Pectoral apex
    {
      y: height * 0.72,
      rx: chestW * 1.02 * shapeMul.chest,
      rz: depth * (isFem ? 0.98 : 1.03) + pecBump,
      zOffset: 0.012 + pecBump * 0.3,
      squareness: sq + (isMasc ? 0.08 : 0.02),
      frontBulge: isFem ? bustAmt * 0.5 : pecBump * 0.45,
      bustSplit: isFem ? bustAmt * 0.58 : 0,
      backIndent: isClothing ? 0.002 : 0.005,
    },
    // Upper clavicle & rounded shoulder yoke (smoothly embraces upper-arm deltoid!)
    {
      y: height * 0.85,
      rx: chestW * (isMasc ? 1.03 : 0.96) * shapeMul.chest,
      rz: depth * 0.88,
      zOffset: 0.005,
      squareness: sq * 0.72,
    },
    // Rounded deltoid-to-trapezius shoulder crest
    {
      y: height * 0.925,
      rx: chestW * (isMasc ? 0.86 : 0.8) * shapeMul.chest,
      rz: depth * 0.76,
      zOffset: 0.002,
      squareness: sq * 0.42,
    },
    // Sloping trapezius ramp
    {
      y: height * 0.97,
      rx: THREE.MathUtils.lerp(chestW * 0.56, neckCollarRx, 0.62),
      rz: THREE.MathUtils.lerp(depth * 0.62, neckCollarRz, 0.58),
      zOffset: 0.0,
      squareness: 0.1,
    },
    // Neck base collar seamlessly meeting the neck loft
    {
      y: height * (isClothing ? 1.005 : 1.04),
      rx: neckCollarRx,
      rz: neckCollarRz,
      zOffset: -0.002,
      squareness: 0.06,
    }
  );

  const segs = getRadialSegments(style, polyDensity, 16);
  return createLoftGeometry(rings, segs, true, true);
}

/**
 * Seamless anatomically tapered neck loft that embeds deep into the trapezius
 * at the base and into the skull base at the top — zero step or air gap at any head rotation!
 */
export function createSculptedNeckGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  neckRadius: number;
  neckHeight: number;
}): THREE.BufferGeometry {
  const { style, polyDensity, neckRadius, neckHeight } = params;

  if (style === 'voxel') {
    const geo = new THREE.BoxGeometry(neckRadius * 1.95, neckHeight + 0.05, neckRadius * 1.95);
    geo.translate(0, neckHeight * 0.45, 0);
    return geo;
  }

  const rings: LoftRing[] = [
    // Deep trapezius root flare
    { y: -0.055, rx: neckRadius * 1.48, rz: neckRadius * 1.32, zOffset: -0.005, squareness: 0.08 },
    // Clavicle collar transition
    { y: -0.01, rx: neckRadius * 1.14, rz: neckRadius * 1.06, zOffset: -0.002, squareness: 0.05 },
    // Graceful mid-neck cylinder
    { y: neckHeight * 0.52, rx: neckRadius * 0.94, rz: neckRadius * 0.96, zOffset: 0.002, squareness: 0.04 },
    // Jawline / skull-base socket embed
    { y: neckHeight + 0.062, rx: neckRadius * 1.06, rz: neckRadius * 1.08, zOffset: 0.006, squareness: 0.04 },
  ];

  return createLoftGeometry(rings, getRadialSegments(style, polyDensity, 12), true, true);
}

/**
 * Builds a single continuous anatomical limb segment with integrated hemispherical
 * joint caps at both ends and sculpted muscle tapering along the shaft — zero detached
 * glued spheres or sharp flat cuts at shoulders, elbows, hips, or knees!
 */
export function createLimbSegmentGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  length: number;
  topRadius: number;
  midRadius: number;
  bottomRadius: number;
  squareness?: number;
  capTopHemisphere?: boolean;
  capBottomHemisphere?: boolean;
  muscleProfile?: 'upperArm' | 'forearm' | 'thigh' | 'shin' | 'sleeve';
}): THREE.BufferGeometry {
  const {
    style,
    polyDensity,
    length,
    topRadius,
    midRadius,
    bottomRadius,
    squareness = 0.1,
    capTopHemisphere = true,
    capBottomHemisphere = true,
    muscleProfile = 'upperArm',
  } = params;

  if (style === 'voxel') {
    const w = (topRadius + bottomRadius) * 0.98;
    const geo = new THREE.BoxGeometry(w, length, w);
    geo.translate(0, -length * 0.5, 0);
    return geo;
  }

  const rings: LoftRing[] = [];
  const botCapR = bottomRadius * 0.86;

  // Tucked inner joint dome at bottom: stays flush with shaft wall at y=-length
  // and curves smoothly inside the mating shin/forearm so ZERO black horizontal seam band appears!
  if (capBottomHemisphere) {
    rings.push(
      { y: -length - botCapR * 0.52, rx: botCapR * 0.36, rz: botCapR * 0.36, squareness: 0 },
      { y: -length - botCapR * 0.26, rx: bottomRadius * 0.82, rz: bottomRadius * 0.82, squareness: squareness * 0.35 },
      { y: -length - 0.004, rx: bottomRadius * 0.985, rz: bottomRadius * 0.985, squareness: squareness * 0.8 },
      { y: -length + 0.012, rx: bottomRadius, rz: bottomRadius, squareness }
    );
  } else {
    rings.push({ y: -length, rx: bottomRadius, rz: bottomRadius, squareness });
  }

  // Sculpted anatomical muscle profile along shaft
  if (muscleProfile === 'shin') {
    rings.push(
      { y: -length * 0.78, rx: bottomRadius * 1.05, rz: bottomRadius * 1.08, zOffset: -bottomRadius * 0.04, squareness },
      { y: -length * 0.46, rx: midRadius * 1.02, rz: midRadius * 1.1, zOffset: -midRadius * 0.1, squareness },
      { y: -length * 0.16, rx: topRadius * 0.99, rz: topRadius * 1.02, zOffset: 0.003, squareness }
    );
  } else if (muscleProfile === 'thigh') {
    rings.push(
      { y: -length * 0.76, rx: THREE.MathUtils.lerp(bottomRadius, midRadius, 0.35), rz: THREE.MathUtils.lerp(bottomRadius, midRadius, 0.38), zOffset: 0.003, squareness },
      { y: -length * 0.42, rx: midRadius * 1.03, rz: midRadius * 1.06, zOffset: midRadius * 0.045, squareness },
      { y: -length * 0.12, rx: topRadius * 1.01, rz: topRadius * 1.04, zOffset: 0.002, squareness }
    );
  } else if (muscleProfile === 'forearm') {
    rings.push(
      { y: -length * 0.76, rx: bottomRadius * 1.08, rz: bottomRadius * 0.95, squareness },
      { y: -length * 0.38, rx: midRadius * 1.03, rz: midRadius * 1.0, zOffset: midRadius * 0.03, squareness },
      { y: -length * 0.12, rx: topRadius * 0.99, rz: topRadius * 0.99, squareness }
    );
  } else {
    // Upper arm / sleeve with organic deltoid fullness
    rings.push(
      { y: -length * 0.74, rx: THREE.MathUtils.lerp(bottomRadius, midRadius, 0.38), rz: THREE.MathUtils.lerp(bottomRadius, midRadius, 0.42), squareness },
      { y: -length * 0.38, rx: midRadius * 1.02, rz: midRadius * 1.04, zOffset: midRadius * 0.03, squareness },
      { y: -length * 0.1, rx: topRadius * 1.01, rz: topRadius * 1.03, squareness }
    );
  }

  // Smooth flush top joint cap: matches mating joint wall cleanly at y=0 and tucks inside parent bone!
  if (capTopHemisphere) {
    const isKneeOrElbowChild = muscleProfile === 'shin' || muscleProfile === 'forearm';
    const topCapR = topRadius * (isKneeOrElbowChild ? 0.84 : 0.82);
    rings.push(
      { y: -0.008, rx: topRadius, rz: topRadius, squareness: squareness * 0.7 },
      { y: 0.006, rx: topRadius * 0.98, rz: topRadius * 0.98, squareness: squareness * 0.5 },
      { y: topCapR * 0.28, rx: topCapR * 0.84, rz: topCapR * 0.84, squareness: squareness * 0.25 },
      { y: topCapR * 0.5, rx: topCapR * 0.42, rz: topCapR * 0.42, squareness: 0 }
    );
  } else {
    rings.push({ y: 0, rx: topRadius, rz: topRadius, squareness });
  }

  const segs = getRadialSegments(style, polyDensity, 12);
  return createLoftGeometry(rings, segs, true, true);
}

/**
 * Builds a monotonically parameterized, 100% fold-free sculpted cranial hair dome!
 * Each latitude row maps smoothly to an azimuth-dependent hairline (high across forehead,
 * dipping behind the ears, full down to the nape), with its lower margin curving smoothly
 * back INTO the skull so there is ZERO z-fighting and ZERO floating paper edge at temples!
 */
export function createSculptedHairCapGeometry(params: {
  radius: number;
  faceWidth: number;
  volume: number;
  hatScale: number;
  segments: number;
  sidePart: number;
}): THREE.BufferGeometry {
  const { radius, faceWidth, volume, hatScale, segments, sidePart } = params;
  const r = radius * 1.065 * THREE.MathUtils.lerp(1.0, volume, 0.42) * hatScale;
  const widthSegs = Math.max(24, segments);
  const heightSegs = Math.max(16, Math.round(segments * 0.85));

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let row = 0; row <= heightSegs; row++) {
    const phiNorm = row / heightSegs; // 0 = top crown, 1 = hairline tucked into skull

    for (let col = 0; col <= widthSegs; col++) {
      const u = col / widthSegs;
      const theta = u * Math.PI * 2; // 0 = +Z front? Let's use sin(theta) for X, cos(theta) for Z -> theta=0 is +Z front!
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Frontness: 1 at center forehead (+Z), 0 at sides/ears, negative at back (-Z)
      const frontMask = Math.max(0, cosT);
      const backMask = Math.max(0, -cosT);
      // Slight gentle part lift near sidePart on forehead
      const partArch = Math.exp(-Math.pow((sinT - sidePart * 0.42) * 2.5, 2)) * frontMask * 0.06;

      // Target max polar angle phi from crown (+Y):
      // Forehead (+Z): ~0.34*PI (clean natural hairline above eyebrows)
      // Temples (±X): ~0.52*PI (curves right above/behind ear)
      // Nape (-Z): ~0.74*PI (covers back of cranium cleanly to neck)
      const maxPhi =
        Math.PI * (0.52 - Math.pow(frontMask, 1.35) * (0.18 + partArch) + Math.pow(backMask, 1.1) * 0.22);

      // Strictly monotonic polar angle -> ZERO folded or self-intersecting triangles!
      const phi = phiNorm * maxPhi;

      // Smoothly round the bottom hairline rim inward into the skull (volumetric cushion!)
      let rScale = 1.0;
      if (phiNorm > 0.82) {
        const t = (phiNorm - 0.82) / 0.18;
        rScale = THREE.MathUtils.lerp(1.0, 0.905, t * t);
      } else {
        // Gentle stylized fullness around the crown/temples
        rScale = 1.0 + Math.sin(phiNorm * Math.PI) * 0.032;
      }

      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);

      let x = sinP * sinT * r * rScale * faceWidth * 1.01;
      let y = cosP * r * rScale * 1.045;
      let z = sinP * cosT * r * rScale * (cosT < 0 ? 1.06 : 1.01);

      positions.push(x, y + radius * 0.96, z - radius * 0.015);
      uvs.push(u, 1 - phiNorm);
    }
  }

  const stride = widthSegs + 1;
  for (let row = 0; row < heightSegs; row++) {
    for (let col = 0; col < widthSegs; col++) {
      const a = row * stride + col;
      const b = a + 1;
      const c = (row + 1) * stride + col;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a cohesive, lush sculpted bob / shoulder-length hair curtain shell wrapping
 * smoothly around the back and cheeks with a natural inward chin tuck (zero vertical slat gaps!).
 */
export function createSculptedBobShellGeometry(params: {
  radius: number;
  faceWidth: number;
  volume: number;
  drop: number;
  hatScale: number;
  segments: number;
  tuckTip: boolean;
}): THREE.BufferGeometry {
  const { radius, faceWidth, volume, drop, hatScale, segments, tuckTip } = params;
  const cols = Math.max(18, segments);
  const rows = 9;
  const cy = radius * 0.96;
  const baseR = radius * 1.09 * THREE.MathUtils.lerp(1.0, volume, 0.42) * hatScale;

  // Sweep from right temple (+0.34*PI from +Z) around back (PI) to left temple (-0.34*PI)
  const startTheta = Math.PI * 0.34;
  const endTheta = Math.PI * 1.66;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let rIdx = 0; rIdx <= rows; rIdx++) {
    const t = rIdx / rows; // 0 = crown blend, 1 = bottom tips
    const y = THREE.MathUtils.lerp(cy + radius * 0.54 * hatScale, cy - drop, t);

    // Outer hair silhouette flare & gentle inward bob curl at bottom
    const midSwell = Math.sin(t * Math.PI) * 0.14;
    const tipCurve = tuckTip ? -Math.pow(t, 2.2) * 0.15 : Math.pow(t, 1.5) * 0.08;
    const rFactor = 1.0 + midSwell + tipCurve;

    for (let cIdx = 0; cIdx <= cols; cIdx++) {
      const u = cIdx / cols;
      const theta = THREE.MathUtils.lerp(startTheta, endTheta, u);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Gently taper front face-framing edges inward into the temple so there's no harsh raw vertical wall
      const edgeT = Math.min(u, 1 - u);
      const edgeBlend = edgeT < 0.1 ? edgeT / 0.1 : 1.0;
      const edgeTuck = THREE.MathUtils.lerp(0.92, 1.0, edgeBlend);

      // Subtle scalloped lock waves along the bottom hem for painterly stylized richness
      const wave = Math.sin(u * Math.PI * 8) * radius * 0.03 * t;
      const hemScallop = Math.abs(Math.sin(u * Math.PI * 6)) * radius * 0.06 * t;

      const x = sinT * baseR * rFactor * edgeTuck * faceWidth + sinT * wave;
      const z = cosT * baseR * rFactor * edgeTuck * (cosT < 0 ? 1.06 : 1.0) - radius * 0.02 + cosT * wave;

      positions.push(x, y + hemScallop, z);
      uvs.push(u, 1 - t);
    }
  }

  const stride = cols + 1;
  for (let rIdx = 0; rIdx < rows; rIdx++) {
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const a = rIdx * stride + cIdx;
      const b = a + 1;
      const c = (rIdx + 1) * stride + cIdx;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an appealing stylized cartoon head with sculpted cranium, cheekbones,
 * brow arch, refined chin/jawline, and distortion-free front-centered UVs.
 */
export function createSculptedHeadGeometry(params: {
  style: ArtStyleId;
  polyDensity: number;
  radius: number;
  head: HeadParams;
  gender: GenderPresentation;
}): THREE.BufferGeometry {
  const { style, polyDensity, radius, head, gender } = params;

  if (style === 'voxel') {
    const w = radius * 2.02 * head.faceWidth;
    const h = radius * 2.04 * head.chinLength;
    const d = radius * 1.98;
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h * 0.48, 0);
    return geo;
  }

  const widthSegs = Math.max(24, Math.round(28 * polyDensity));
  const heightSegs = Math.max(18, Math.round(22 * polyDensity));

  const geo = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const isFem = gender === 'feminine';
  const isMasc = gender === 'masculine';

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / radius; // -1 (chin) to +1 (crown)
    const nx = x / radius;
    const nz = z / radius;

    // Overall face width & gentle back-of-head cranial depth
    x *= head.faceWidth * (isFem ? 0.96 : 1.0);
    if (nz < 0) {
      // Natural rounded occiput (cranium back slightly fuller at upper back, tucked at nape)
      const occiput = Math.max(0, 1 - Math.abs(ny - 0.15) / 0.85);
      z -= radius * 0.06 * occiput * Math.abs(nz);
      if (ny < -0.35) {
        // Tuck nape smoothly toward the neck
        z += radius * 0.14 * Math.abs(ny + 0.35) * Math.abs(nz);
      }
    }

    if (ny < 0) {
      // Sculpted lower face / jaw / chin taper
      const lowerT = Math.abs(ny);
      const baseJaw =
        head.headShape === 'square'
          ? 1.02
          : head.headShape === 'diamond'
          ? 0.76
          : head.headShape === 'heart'
          ? 0.74
          : head.headShape === 'round'
          ? 0.98
          : 0.86;
      const genderJaw = isFem ? 0.91 : isMasc ? 1.03 : 0.97;
      x *= THREE.MathUtils.lerp(1.0, baseJaw * head.jawWidth * genderJaw, Math.pow(lowerT, 1.05) * 0.86);
      y *= head.chinLength * (isFem ? 0.97 : 1.01);

      // Clean forward chin profile (soft V-point on feminine, firmer chin on masculine)
      if (nz > 0.15 && ny < -0.25) {
        const chinMask = Math.max(0, (nz - 0.15) / 0.85) * Math.max(0, (-ny - 0.25) / 0.75);
        z += radius * (isMasc ? 0.1 : 0.075) * chinMask;
      }
      // Subtle jaw corner definition for masculine/square heads
      if (isMasc && ny < -0.22 && ny > -0.68 && Math.abs(nx) > 0.42 && nz > -0.25 && nz < 0.55) {
        const corner = Math.sin(((ny + 0.68) / 0.46) * Math.PI);
        x += Math.sign(x) * radius * 0.032 * corner;
      }
    } else {
      // Appealing stylized upper cranium (balanced friendly dome)
      const crownScale = head.headShape === 'heart' ? 1.06 : head.headShape === 'square' ? 1.02 : 1.045;
      x *= THREE.MathUtils.lerp(1.0, crownScale, Math.sin(ny * Math.PI * 0.5) * 0.58);
      y *= 1.04;
    }

    // Soft cheekbone apple contour (subtle & appealing, never bottom-heavy!)
    if (nz > 0.08 && ny > -0.32 && ny < 0.14) {
      const cheekY = Math.max(0, 1 - Math.abs(ny + 0.09) / 0.25);
      const cheekX = Math.max(0, Math.sin(Math.min(1, Math.abs(nx) * 1.15) * Math.PI));
      const puff = cheekY * cheekX * (0.45 + head.cheekFullness * 0.72) * radius * 0.048;
      x += Math.sign(x) * puff * 0.55;
      z += puff * 0.55;
    }

    // Subtle sculpted eye-socket recess & brow arch (keeps face dimensional without denting!)
    if (nz > 0.55 && ny > 0.16 && ny < 0.38) {
      const browMask = Math.sin(((ny - 0.16) / 0.22) * Math.PI) * ((nz - 0.55) / 0.45);
      z += browMask * radius * (isMasc ? 0.038 : 0.022);
    }

    // Shift origin so skull base rests cleanly around neck top (y = 0)
    pos.setXYZ(i, x, y + radius * 0.96, z);

    // Front-centric cylindrical-spherical UV mapping: +Z maps cleanly to u = 0.5
    const angle = Math.atan2(x, z);
    const u = 0.5 + angle / (Math.PI * 2);
    const v = 0.5 + Math.asin(THREE.MathUtils.clamp(ny, -1, 1)) / Math.PI;
    uv.setXY(i, u, v);
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a genuinely sculpted stylized cartoon nose with bridge, rounded tip, and subtle base
 * that embeds smoothly into the front of the face (no stuck-on ball or sharp cone!).
 */
export function createSculptedNoseGeometry(
  noseStyle: string,
  noseSize: number,
  headRadius: number,
  style: ArtStyleId
): THREE.BufferGeometry {
  const s = noseSize * headRadius;
  if (style === 'voxel' || noseStyle === 'flat') {
    return new THREE.BoxGeometry(s * 0.17, s * 0.22, s * 0.14);
  }

  const width =
    noseStyle === 'wide' ? s * 0.155 : noseStyle === 'pointed' ? s * 0.092 : noseStyle === 'straight' ? s * 0.1 : s * 0.112;
  const proj =
    noseStyle === 'pointed' ? s * 0.23 : noseStyle === 'straight' ? s * 0.19 : noseStyle === 'wide' ? s * 0.16 : s * 0.155;
  const h = noseStyle === 'button' ? s * 0.24 : s * 0.32;

  // Lofted vertical nose profile from philtrum base up to nasal bridge
  const rings: LoftRing[] = [
    { y: -h * 0.52, rx: width * 0.55, rz: proj * 0.22, zOffset: -proj * 0.32, squareness: 0.1 },
    { y: -h * 0.24, rx: width * 1.05, rz: proj * 0.72, zOffset: proj * 0.12, squareness: 0.18 },
    { y: -h * 0.04, rx: width * 0.86, rz: proj * 0.85, zOffset: proj * 0.24, squareness: 0.12 },
    { y: h * 0.28, rx: width * 0.54, rz: proj * 0.56, zOffset: -proj * 0.04, squareness: 0.15 },
    { y: h * 0.58, rx: width * 0.34, rz: proj * 0.28, zOffset: -proj * 0.34, squareness: 0.1 },
  ];

  return createLoftGeometry(rings, 10, true, true);
}

/**
 * Builds a contoured curved outer-helix cartoon ear (extruded organic C-ear silhouette
 * with smooth bevels, not a flat rectangle!).
 */
export function createSculptedEarGeometry(
  earStyle: string,
  earSize: number,
  headRadius: number,
  side: -1 | 1,
  style: ArtStyleId
): THREE.BufferGeometry {
  const s = earSize * headRadius;
  if (style === 'voxel') {
    return new THREE.BoxGeometry(s * 0.16, s * 0.32, s * 0.2);
  }

  const h = earStyle === 'large' ? s * 0.44 : earStyle === 'minimal' ? s * 0.26 : s * 0.34;
  const w = earStyle === 'pointed' ? s * 0.36 : earStyle === 'large' ? s * 0.26 : s * 0.2;

  const shape = new THREE.Shape();
  if (earStyle === 'pointed') {
    // Stylized elf / fantasy pointed ear silhouette
    shape.moveTo(0, -h * 0.45);
    shape.quadraticCurveTo(w * 0.45, -h * 0.42, w * 1.15, h * 0.48);
    shape.quadraticCurveTo(w * 0.45, h * 0.55, 0, h * 0.32);
    shape.closePath();
  } else {
    // Organic rounded human ear with full upper helix & gentle lower lobe
    shape.moveTo(0, -h * 0.48);
    shape.bezierCurveTo(w * 0.72, -h * 0.54, w * 0.92, -h * 0.1, w * 0.98, h * 0.16);
    shape.bezierCurveTo(w * 1.02, h * 0.52, w * 0.45, h * 0.58, 0, h * 0.38);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: s * 0.06,
    bevelEnabled: true,
    bevelThickness: s * 0.032,
    bevelSize: s * 0.025,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  if (side < 0) {
    geo.scale(-1, 1, 1);
    // Flip winding after negative X scale so normals stay outward
    const idx = geo.index;
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const tmp = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, tmp);
      }
      idx.needsUpdate = true;
    } else {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = p.array[(i + 1) * 3 + k];
          (p.array as Float32Array)[(i + 1) * 3 + k] = p.array[(i + 2) * 3 + k];
          (p.array as Float32Array)[(i + 2) * 3 + k] = a;
        }
      }
      p.needsUpdate = true;
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a genuinely sculpted stylized cartoon hand that transitions cleanly from the wrist
 * into a contoured palm, 2-segment opposable thumb, and 4 softly curled tapered fingers!
 */
export function createHandGroup(
  size: number,
  wristRadius: number,
  side: -1 | 1,
  style: ArtStyleId,
  material: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  if (style === 'voxel') {
    const palm = new THREE.Mesh(
      new THREE.BoxGeometry(size * 0.78, size * 0.92, size * 0.56),
      material
    );
    palm.position.set(0, -size * 0.44, 0.005);
    palm.castShadow = true;
    palm.receiveShadow = true;
    group.add(palm);

    const thumb = new THREE.Mesh(
      new THREE.BoxGeometry(size * 0.28, size * 0.42, size * 0.28),
      material
    );
    thumb.position.set(-side * size * 0.44, -size * 0.42, size * 0.14);
    thumb.castShadow = true;
    group.add(thumb);
    return group;
  }

  // Sculpted wrist-to-knuckles palm loft (seamlessly matches forearm wristRadius!)
  const palmLen = size * 0.88;
  const palmRings: LoftRing[] = [
    { y: -palmLen, rx: size * 0.42, rz: size * 0.17, zOffset: size * 0.02, squareness: 0.35 },
    { y: -palmLen * 0.55, rx: size * 0.44, rz: size * 0.21, zOffset: size * 0.015, squareness: 0.28 },
    { y: -palmLen * 0.14, rx: Math.max(wristRadius * 0.96, size * 0.31), rz: Math.max(wristRadius * 0.84, size * 0.21), squareness: 0.14 },
    { y: wristRadius * 0.42, rx: wristRadius * 0.88, rz: wristRadius * 0.84, squareness: 0.05 },
  ];
  const palm = new THREE.Mesh(createLoftGeometry(palmRings, 12, true, true), material);
  palm.castShadow = true;
  palm.receiveShadow = true;
  group.add(palm);

  // 4 individually sculpted tapered fingers (index, middle, ring, pinky) in a graceful relaxed curl
  const fingerSpecs = [
    { xFrac: -0.66, len: size * 0.56, rad: size * 0.102, curl: 0.24, splay: -0.05 },
    { xFrac: -0.22, len: size * 0.62, rad: size * 0.105, curl: 0.3, splay: -0.01 },
    { xFrac: 0.22, len: size * 0.57, rad: size * 0.1, curl: 0.36, splay: 0.03 },
    { xFrac: 0.64, len: size * 0.45, rad: size * 0.088, curl: 0.42, splay: 0.07 },
  ];

  for (const f of fingerSpecs) {
    const fx = side * f.xFrac * size * 0.48;
    const fBase = new THREE.Group();
    fBase.position.set(fx, -palmLen * 0.92, size * 0.02);
    fBase.rotation.x = f.curl;
    fBase.rotation.z = side * f.splay;

    const fGeo = createLimbSegmentGeometry({
      style,
      polyDensity: 0.75,
      length: f.len,
      topRadius: f.rad,
      midRadius: f.rad * 0.92,
      bottomRadius: f.rad * 0.72,
      squareness: 0.08,
      capTopHemisphere: true,
      capBottomHemisphere: true,
    });
    const fMesh = new THREE.Mesh(fGeo, material);
    fMesh.castShadow = true;
    fBase.add(fMesh);
    group.add(fBase);
  }

  // Opposable sculpted thumb emerging smoothly from the thumb pad (thenar eminence)
  const thumbGroup = new THREE.Group();
  thumbGroup.position.set(-side * size * 0.34, -palmLen * 0.42, size * 0.1);
  thumbGroup.rotation.z = -side * 0.62;
  thumbGroup.rotation.x = 0.42;
  thumbGroup.rotation.y = side * 0.35;

  const thumbGeo = createLimbSegmentGeometry({
    style,
    polyDensity: 0.75,
    length: size * 0.52,
    topRadius: size * 0.125,
    midRadius: size * 0.112,
    bottomRadius: size * 0.088,
    squareness: 0.08,
    capTopHemisphere: true,
    capBottomHemisphere: true,
  });
  const thumbMesh = new THREE.Mesh(thumbGeo, material);
  thumbMesh.castShadow = true;
  thumbGroup.add(thumbMesh);
  group.add(thumbGroup);

  // Rotate hand into natural anatomical rest orientation (palms facing medially toward thighs, thumbs forward!)
  group.rotation.y = side * Math.PI * 0.42;

  return group;
}

/**
 * Builds a sculptural flattened crescent/ribbon hair lock swept along a CatmullRomCurve3!
 * Unlike round TubeGeometry sausages, ribbon locks have a crisp arched lens profile
 * (wide & softly ridged outside, slightly concave inside, tapering cleanly to a styled tip).
 */
export function createHairLockGeometry(
  points: THREE.Vector3[],
  baseWidth: number,
  tipWidth: number,
  style: ArtStyleId,
  polyDensity: number,
  thicknessRatio = 0.48
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  if (style === 'voxel') {
    const geo = new THREE.TubeGeometry(curve, 4, baseWidth * 0.75, 4, false);
    geo.computeVertexNormals();
    return geo;
  }

  const lengthSegs = Math.max(8, Math.round(12 * polyDensity));
  // 8-point flattened crescent/almond ribbon cross section
  const profile: Array<[number, number]> = [
    [1.0, 0.0],
    [0.62, 0.68],
    [0.0, 1.0],
    [-0.62, 0.68],
    [-1.0, 0.0],
    [-0.55, -0.36],
    [0.0, -0.44],
    [0.55, -0.36],
  ];
  const profCount = profile.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const radialOut = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const upVec = new THREE.Vector3();
  const center = new THREE.Vector3();
  const headPivot = new THREE.Vector3(0, points[0].y - 0.12, 0);

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    curve.getPointAt(t, center);
    curve.getTangentAt(t, tangent).normalize();

    // Orient ribbon face outward away from head center so locks lie flat against cranium
    radialOut.copy(center).sub(headPivot);
    if (radialOut.lengthSq() < 0.0001) radialOut.set(0, 0, 1);
    radialOut.normalize();

    sideVec.crossVectors(tangent, radialOut);
    if (sideVec.lengthSq() < 0.0001) {
      sideVec.set(1, 0, 0);
    } else {
      sideVec.normalize();
    }
    upVec.crossVectors(sideVec, tangent).normalize();

    // Sculptural width curve: slightly fuller at t=0.22, smoothly tapering to crisp tip
    const fullness = 1.0 + Math.sin(t * Math.PI) * 0.14;
    const taper = Math.pow(1 - t, 0.75);
    const w = THREE.MathUtils.lerp(tipWidth, baseWidth * fullness, taper);
    const th = w * thicknessRatio;

    for (let j = 0; j <= profCount; j++) {
      const [px, py] = profile[j % profCount];
      const vx = center.x + sideVec.x * px * w + upVec.x * py * th;
      const vy = center.y + sideVec.y * px * w + upVec.y * py * th;
      const vz = center.z + sideVec.z * px * w + upVec.z * py * th;
      positions.push(vx, vy, vz);
      uvs.push(j / profCount, t);
    }
  }

  const stride = profCount + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < profCount; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Cap root and tip cleanly
  const rootCenterIdx = positions.length / 3;
  curve.getPointAt(0, center);
  positions.push(center.x, center.y, center.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < profCount; j++) {
    indices.push(rootCenterIdx, j + 1, j);
  }

  const tipCenterIdx = positions.length / 3;
  const lastBase = lengthSegs * stride;
  curve.getPointAt(1, center);
  positions.push(center.x, center.y, center.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < profCount; j++) {
    indices.push(tipCenterIdx, lastBase + j, lastBase + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create an anatomical contoured shoe footprint shape (narrower heel, curved midfoot, rounded toe).
 */
function createFootprintShape(width: number, length: number): THREE.Shape {
  const hw = width * 0.5;
  const heelW = hw * 0.78;
  const toeW = hw * 1.04;
  const zBack = -length * 0.3;
  const zMid = length * 0.14;
  const zFront = length * 0.7;

  const s = new THREE.Shape();
  s.moveTo(0, zBack);
  s.bezierCurveTo(heelW, zBack, heelW * 1.06, zBack + length * 0.2, hw * 0.92, zMid);
  s.bezierCurveTo(toeW * 1.05, zMid + length * 0.25, toeW * 0.98, zFront - length * 0.04, 0, zFront);
  s.bezierCurveTo(-toeW * 0.98, zFront - length * 0.04, -toeW * 1.05, zMid + length * 0.25, -hw * 0.92, zMid);
  s.bezierCurveTo(-heelW * 1.06, zBack + length * 0.2, -heelW, zBack, 0, zBack);
  return s;
}

/**
 * Builds a high-craft sculpted shoe, boot, sandal, or anatomical barefoot mesh whose
 * bottom rests cleanly at `y = -totalHeight` relative to the ankle bone pivot.
 */
export function createShoeSilhouette(params: {
  style: ArtStyleId;
  shoeType: string;
  footSize: number;
  soleHeight: number;
  ankleRadius: number;
  laces: boolean;
  primaryMat: THREE.Material;
  secondaryMat: THREE.Material;
  soleMat: THREE.Material;
  skinMat?: THREE.Material;
}): { group: THREE.Group; totalHeight: number } {
  const {
    style,
    shoeType,
    footSize,
    soleHeight,
    ankleRadius,
    laces,
    primaryMat,
    secondaryMat,
    soleMat,
    skinMat,
  } = params;
  const group = new THREE.Group();
  const s = footSize;

  // Barefoot sculpted anatomical foot
  if (shoeType === 'barefoot') {
    const footH = 0.056 * s;
    const mat = skinMat ?? primaryMat;
    if (style === 'voxel') {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, footH, 0.21 * s), mat);
      f.position.set(0, -footH * 0.5, 0.045 * s);
      f.castShadow = true;
      group.add(f);
      return { group, totalHeight: footH };
    }
    const shape = createFootprintShape(0.1 * s, 0.22 * s);
    const footGeo = new THREE.ExtrudeGeometry(shape, {
      depth: footH * 0.52,
      bevelEnabled: true,
      bevelThickness: footH * 0.24,
      bevelSize: 0.012 * s,
      bevelSegments: 3,
      curveSegments: 10,
    });
    footGeo.rotateX(Math.PI / 2);
    footGeo.translate(0, -footH * 0.24, 0);
    footGeo.computeVertexNormals();
    const footMesh = new THREE.Mesh(footGeo, mat);
    footMesh.castShadow = true;
    footMesh.receiveShadow = true;
    group.add(footMesh);

    const ankleCap = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -footH * 0.55, rx: ankleRadius * 1.15, rz: ankleRadius * 1.25 },
          { y: 0.015, rx: ankleRadius * 0.98, rz: ankleRadius * 0.98 },
        ],
        10,
        true,
        true
      ),
      mat
    );
    group.add(ankleCap);
    return { group, totalHeight: footH };
  }

  const soleH = 0.036 * soleHeight;
  const collarTopY =
    shoeType === 'boots' || shoeType === 'combat_boots'
      ? 0.145
      : shoeType === 'high_tops'
      ? 0.085
      : shoeType === 'sandals'
      ? -0.008
      : 0.025;
  const upperDrop = 0.068 * s;
  const totalHeight = upperDrop + soleH;

  if (style === 'voxel') {
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.122 * s, soleH, 0.25 * s), soleMat);
    sole.position.set(0, -upperDrop - soleH * 0.5, 0.05 * s);
    sole.castShadow = true;
    group.add(sole);

    if (shoeType === 'sandals') {
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.022, 0.055 * s), primaryMat);
      s1.position.set(0, -upperDrop + 0.018, 0.095 * s);
      group.add(s1);
      const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.024, 0.045 * s), secondaryMat);
      s2.position.set(0, -upperDrop + 0.032, 0.01 * s);
      group.add(s2);
      return { group, totalHeight };
    }

    const shaftH = Math.max(upperDrop, upperDrop + collarTopY);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.114 * s, shaftH, 0.135 * s), primaryMat);
    shaft.position.set(0, -upperDrop + shaftH * 0.5, -0.005 * s);
    shaft.castShadow = true;
    group.add(shaft);

    const toe = new THREE.Mesh(new THREE.BoxGeometry(0.112 * s, upperDrop * 0.82, 0.13 * s), primaryMat);
    toe.position.set(0, -upperDrop + upperDrop * 0.41, 0.105 * s);
    toe.castShadow = true;
    group.add(toe);
    return { group, totalHeight };
  }

  // Contoured anatomical outsole (extruded curved shoe footprint!)
  const soleShape = createFootprintShape(0.116 * s, 0.252 * s);
  const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: Math.max(0.01, soleH * 0.64),
    bevelEnabled: true,
    bevelThickness: soleH * 0.18,
    bevelSize: 0.006 * s,
    bevelSegments: 2,
    curveSegments: 12,
  });
  soleGeo.rotateX(Math.PI / 2);
  soleGeo.translate(0, -upperDrop - soleH * 0.18, 0);
  soleGeo.computeVertexNormals();
  const soleMesh = new THREE.Mesh(soleGeo, soleMat);
  soleMesh.castShadow = true;
  soleMesh.receiveShadow = true;
  group.add(soleMesh);

  // Subtle midsole contrast welt / foxing band for sneakers & combat boots
  if (shoeType === 'sneakers' || shoeType === 'high_tops' || shoeType === 'combat_boots') {
    const weltGeo = new THREE.ExtrudeGeometry(createFootprintShape(0.118 * s, 0.254 * s), {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.002,
      bevelSegments: 1,
      curveSegments: 10,
    });
    weltGeo.rotateX(Math.PI / 2);
    weltGeo.translate(0, -upperDrop + 0.004, 0);
    const welt = new THREE.Mesh(weltGeo, shoeType === 'combat_boots' ? secondaryMat : soleMat);
    group.add(welt);
  }

  if (shoeType === 'sandals') {
    // Sculpted bare foot resting on sandal footbed + curved front & ankle straps!
    const mat = skinMat ?? primaryMat;
    const footShape = createFootprintShape(0.098 * s, 0.22 * s);
    const footGeo = new THREE.ExtrudeGeometry(footShape, {
      depth: upperDrop * 0.45,
      bevelEnabled: true,
      bevelThickness: upperDrop * 0.2,
      bevelSize: 0.01 * s,
      bevelSegments: 2,
      curveSegments: 10,
    });
    footGeo.rotateX(Math.PI / 2);
    footGeo.translate(0, -upperDrop * 0.34, 0);
    const footMesh = new THREE.Mesh(footGeo, mat);
    footMesh.castShadow = true;
    group.add(footMesh);

    const strapFront = new THREE.Mesh(
      new THREE.TorusGeometry(0.056 * s, 0.012 * s, 8, 16, Math.PI),
      primaryMat
    );
    strapFront.position.set(0, -upperDrop + 0.02, 0.095 * s);
    strapFront.scale.set(1.02, 0.72, 1.35);
    group.add(strapFront);

    const strapAnkle = new THREE.Mesh(
      new THREE.TorusGeometry(ankleRadius * 1.18, 0.011 * s, 8, 16),
      secondaryMat
    );
    strapAnkle.rotation.x = Math.PI / 2;
    strapAnkle.position.set(0, 0.006, 0);
    group.add(strapAnkle);
    return { group, totalHeight };
  }

  // Sculpted Upper / Vamp loft from footbed up to ankle collar (follows foot contour!)
  const vampShape = createFootprintShape(0.106 * s, 0.236 * s);
  const vampGeo = new THREE.ExtrudeGeometry(vampShape, {
    depth: upperDrop * 0.56,
    bevelEnabled: true,
    bevelThickness: upperDrop * 0.26,
    bevelSize: 0.014 * s,
    bevelSegments: 3,
    curveSegments: 12,
  });
  vampGeo.rotateX(Math.PI / 2);
  vampGeo.translate(0, -upperDrop * 0.22, 0);
  // Gently slope the toe vamp downward toward the front (+Z) for realistic shoe profile!
  const vPos = vampGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const vy = vPos.getY(i);
    const vz = vPos.getZ(i);
    if (vz > 0.04 * s && vy > -upperDrop * 0.72) {
      const slopeT = THREE.MathUtils.clamp((vz - 0.04 * s) / (0.14 * s), 0, 1);
      vPos.setY(i, vy - slopeT * upperDrop * 0.36);
    }
  }
  vPos.needsUpdate = true;
  vampGeo.computeVertexNormals();
  const vampMesh = new THREE.Mesh(vampGeo, primaryMat);
  vampMesh.castShadow = true;
  vampMesh.receiveShadow = true;
  group.add(vampMesh);

  // Sculpted ankle shaft / quarter cleanly hugging the lower shin (zero gap around ankle!)
  const shaftTopR = Math.max(ankleRadius * 1.18, 0.048 * s);
  const shaftBotR = Math.max(ankleRadius * 1.28, 0.056 * s);
  const shaftRings: LoftRing[] = [
    { y: -upperDrop * 0.65, rx: shaftBotR, rz: shaftBotR * 1.18, zOffset: 0.012 * s, squareness: 0.12 },
    { y: 0.0, rx: shaftTopR * 1.04, rz: shaftTopR * 1.1, zOffset: 0.004 * s, squareness: 0.08 },
    { y: collarTopY, rx: shaftTopR * (shoeType === 'boots' ? 1.1 : 1.02), rz: shaftTopR * (shoeType === 'boots' ? 1.12 : 1.04), squareness: 0.06 },
  ];
  const shaftMesh = new THREE.Mesh(createLoftGeometry(shaftRings, 14, true, true), primaryMat);
  shaftMesh.castShadow = true;
  shaftMesh.receiveShadow = true;
  group.add(shaftMesh);

  // Padded rolled ankle collar ring
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(shaftTopR * (shoeType === 'boots' ? 1.08 : 1.02), 0.013 * s, 8, 16),
    shoeType === 'loafers' ? primaryMat : secondaryMat
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, collarTopY - 0.004, 0.002 * s);
  group.add(collarRing);

  // Sculpted toe cap reinforcement (sneakers & high-tops)
  if (shoeType === 'sneakers' || shoeType === 'high_tops') {
    const capGeo = new THREE.SphereGeometry(0.054 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    capGeo.scale(0.96, 0.66, 1.05);
    const cap = new THREE.Mesh(capGeo, secondaryMat);
    cap.position.set(0, -upperDrop + 0.005, 0.118 * s);
    group.add(cap);
  }

  // Loafer penny strap detail
  if (shoeType === 'loafers') {
    const strap = new THREE.Mesh(
      createBeveledBox(0.092 * s, 0.014 * s, 0.032 * s, 0.004 * s, style),
      secondaryMat
    );
    strap.position.set(0, -upperDrop * 0.14, 0.068 * s);
    strap.rotation.x = 0.28;
    group.add(strap);
  }

  // Sculpted tongue + curved lace bars (hugging the instep slope!)
  if (laces && shoeType !== 'loafers') {
    const tongue = new THREE.Mesh(
      createBeveledBox(0.048 * s, 0.055 * s, 0.016 * s, 0.006 * s, style),
      secondaryMat
    );
    tongue.position.set(0, Math.max(-0.005, collarTopY * 0.55), 0.056 * s);
    tongue.rotation.x = -0.35;
    group.add(tongue);

    const count = shoeType === 'combat_boots' || shoeType === 'high_tops' ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const lace = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0055 * s, 0.042 * s, 4, 8),
        secondaryMat
      );
      lace.rotation.z = Math.PI / 2;
      lace.position.set(
        0,
        THREE.MathUtils.lerp(-upperDrop * 0.16, collarTopY * 0.68, t),
        THREE.MathUtils.lerp(0.095 * s, 0.054 * s, t)
      );
      group.add(lace);
    }
  }

  return { group, totalHeight };
}
