import * as THREE from 'three';
import {
  ArtStyleId,
  CharacterConfig,
  EyebrowStyle,
  EyeStyle,
  FabricPatternId,
  MouthStyle,
} from '../types/character';
import {
  computeExpressionRigState,
  computeFaceLandmarks,
  resolveFaceRenderPlan,
} from './anatomy/landmarks';

const textureCache = new Map<string, THREE.CanvasTexture>();
const MAX_CACHE_SIZE = 72;

function getOrCreateTexture(
  key: string,
  size: number,
  filter: 'nearest' | 'linear',
  isColor: boolean,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void
): THREE.CanvasTexture {
  const fullKey = `${key}|${size}|${filter}|${isColor ? 'c' : 'd'}`;
  const cached = textureCache.get(fullKey);
  if (cached) return cached;

  if (textureCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = textureCache.keys().next().value;
    if (oldestKey) {
      textureCache.get(oldestKey)?.dispose();
      textureCache.delete(oldestKey);
    }
  }

  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat) as unknown as THREE.CanvasTexture;
    fallback.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    fallback.needsUpdate = true;
    textureCache.set(fullKey, fallback);
    return fallback;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = filter !== 'nearest';
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = filter === 'nearest' ? 1 : 4;
  if (filter === 'nearest') {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
  } else {
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
  }
  tex.needsUpdate = true;
  textureCache.set(fullKey, tex);
  return tex;
}

export function disposeTextureCache(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}

function adjustHex(hex: string, amount: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, Math.max(0, hsl.s)), Math.min(1, Math.max(0, hsl.l + amount)));
  return '#' + c.getHexString();
}

/**
 * Draws a studio-quality stylized eye centered at (cx, cy) with radius r.
 */
export function drawEyeFeature(
  ctx: CanvasRenderingContext2D,
  style: EyeStyle,
  cx: number,
  cy: number,
  r: number,
  irisColor: string,
  side: -1 | 1,
  pixelMode: boolean,
  feminineLashes = false
): void {
  ctx.save();
  ctx.translate(cx, cy);

  if (style === 'pixel' || pixelMode) {
    const unit = Math.max(2, Math.round(r * 0.42));
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-unit * 1.5, -unit * 1.1, unit * 3, unit * 2.2);
    ctx.fillStyle = irisColor;
    ctx.fillRect(-unit * 0.55 + side * unit * 0.12, -unit * 1.1, unit * 1.65, unit * 2.2);
    ctx.fillStyle = '#12151C';
    ctx.fillRect(-unit * 0.15 + side * unit * 0.12, -unit * 0.72, unit * 0.9, unit * 1.45);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-unit * 0.55, -unit * 0.85, unit * 0.65, unit * 0.65);
    ctx.restore();
    return;
  }

  if (style === 'minimal') {
    ctx.fillStyle = '#171A21';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.54, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-r * 0.16, -r * 0.24, r * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (style === 'button') {
    ctx.fillStyle = '#1D2028';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3B4250';
    ctx.lineWidth = Math.max(1.5, r * 0.12);
    ctx.stroke();
    ctx.fillStyle = '#E2E6EE';
    const d = r * 0.24;
    for (const [dx, dy] of [[-d, -d], [d, -d], [-d, d], [d, d]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const rx = style === 'large_cartoon' ? r * 1.1 : style === 'anime' ? r * 1.06 : r * 0.96;
  const ry =
    style === 'large_cartoon'
      ? r * 1.2
      : style === 'anime'
      ? r * 1.22
      : style === 'half_closed'
      ? r * 0.64
      : style === 'determined'
      ? r * 0.8
      : r * 1.0;

  // Soft socket ambient shadow around sclera
  ctx.save();
  ctx.fillStyle = 'rgba(72, 36, 28, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, -ry * 0.08, rx * 1.15, ry * 1.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Sclera with subtle top-to-bottom shading
  const scleraGrad = ctx.createLinearGradient(0, -ry, 0, ry);
  scleraGrad.addColorStop(0, '#DFE4EC');
  scleraGrad.addColorStop(0.28, '#FFFFFF');
  scleraGrad.addColorStop(1, '#F6F7FA');
  ctx.fillStyle = scleraGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Clip inside sclera for detailed iris, limbal ring, pupil, and catchlights
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  const irisR = style === 'anime' ? r * 0.78 : r * 0.66;
  // Dark outer limbal ring
  ctx.fillStyle = adjustHex(irisColor, -0.32);
  ctx.beginPath();
  ctx.ellipse(0, r * 0.05, irisR * 0.98, irisR * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();

  // Luminous radial iris gradient
  const grad = ctx.createRadialGradient(0, r * 0.22, irisR * 0.08, 0, 0, irisR);
  grad.addColorStop(0, adjustHex(irisColor, 0.24));
  grad.addColorStop(0.55, irisColor);
  grad.addColorStop(1, adjustHex(irisColor, -0.26));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.05, irisR * 0.88, irisR * 0.97, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lower bounce light crescent inside iris
  ctx.fillStyle = adjustHex(irisColor, 0.34);
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.ellipse(0, irisR * 0.48, irisR * 0.46, irisR * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Pupil
  ctx.fillStyle = '#11141B';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.05, irisR * 0.46, irisR * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();

  // Upper eyelid soft cast shadow inside eye
  ctx.fillStyle = 'rgba(20, 24, 36, 0.22)';
  ctx.fillRect(-rx * 1.2, -ry * 1.15, rx * 2.4, ry * (style === 'half_closed' ? 0.85 : 0.42));

  // Crisp dual specular catchlights
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(-irisR * 0.34, -irisR * 0.3, irisR * 0.27, irisR * 0.23, -0.3, 0, Math.PI * 2);
  ctx.fill();
  if (style === 'anime' || style === 'large_cartoon' || style === 'expressive') {
    ctx.beginPath();
    ctx.arc(irisR * 0.28, irisR * 0.32, irisR * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Tapered upper lash line + optional feminine winged lashes
  ctx.strokeStyle = '#161820';
  ctx.lineWidth = Math.max(2.2, r * (style === 'anime' || feminineLashes ? 0.24 : 0.17));
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (style === 'determined') {
    ctx.moveTo(-rx * 1.06, -ry * (side < 0 ? 0.56 : 0.2));
    ctx.quadraticCurveTo(0, -ry * 0.96, rx * 1.06, -ry * (side < 0 ? 0.2 : 0.56));
  } else {
    ctx.ellipse(0, 0, rx * 1.02, ry * 1.02, 0, Math.PI * 1.08, Math.PI * 1.92);
  }
  ctx.stroke();

  if (feminineLashes) {
    ctx.strokeStyle = '#161820';
    ctx.lineWidth = Math.max(1.8, r * 0.15);
    ctx.beginPath();
    const ox = side * rx * 0.95;
    ctx.moveTo(ox * 0.86, -ry * 0.34);
    ctx.quadraticCurveTo(ox * 1.15, -ry * 0.45, ox * 1.32, -ry * 0.72);
    ctx.moveTo(ox * 0.92, -ry * 0.14);
    ctx.quadraticCurveTo(ox * 1.14, -ry * 0.2, ox * 1.26, -ry * 0.38);
    ctx.stroke();
  }

  // Subtle upper eyelid crease arc
  ctx.strokeStyle = 'rgba(65, 34, 24, 0.32)';
  ctx.lineWidth = Math.max(1.1, r * 0.07);
  ctx.beginPath();
  ctx.ellipse(0, -ry * 0.18, rx * 0.96, ry * 1.05, 0, Math.PI * 1.2, Math.PI * 1.8);
  ctx.stroke();

  ctx.restore();
}

export function drawEyebrowFeature(
  ctx: CanvasRenderingContext2D,
  style: EyebrowStyle,
  cx: number,
  cy: number,
  w: number,
  thickness: number,
  color: string,
  side: -1 | 1,
  pixelMode: boolean
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';

  if (style === 'pixel' || pixelMode) {
    const h = Math.max(3, Math.round(w * 0.24 * thickness));
    ctx.fillRect(-w * 0.55, -h * 0.5, w * 1.1, h);
    ctx.restore();
    return;
  }

  // Tapered calligraphic brow polygon (thicker at inner brow, gracefully pointed at outer tail)
  const baseH =
    w *
    0.115 *
    thickness *
    (style === 'thick' ? 1.45 : style === 'thin' ? 0.6 : 1.0);

  const innerX = -side * w * 0.52;
  const outerX = side * w * 0.56;
  const midX = side * w * 0.06;

  let innerY = w * 0.04;
  let midY = -w * 0.1;
  let outerY = w * 0.05;

  if (style === 'arched') {
    innerY = w * 0.06;
    midY = -w * 0.22;
    outerY = w * 0.04;
  } else if (style === 'angry') {
    innerY = w * 0.18;
    midY = 0;
    outerY = -w * 0.14;
  } else if (style === 'worried') {
    innerY = -w * 0.14;
    midY = -w * 0.05;
    outerY = w * 0.16;
  }

  ctx.beginPath();
  ctx.moveTo(innerX, innerY - baseH * 0.85);
  ctx.quadraticCurveTo(midX, midY - baseH * 0.9, outerX, outerY - baseH * 0.2);
  ctx.lineTo(outerX, outerY + baseH * 0.22);
  ctx.quadraticCurveTo(midX, midY + baseH * 0.55, innerX, innerY + baseH * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawMouthFeature(
  ctx: CanvasRenderingContext2D,
  style: MouthStyle,
  cx: number,
  cy: number,
  w: number,
  lipColor: string,
  pixelMode: boolean,
  fullLips = false
): void {
  ctx.save();
  ctx.translate(cx, cy);

  if (pixelMode) {
    const u = Math.max(2, Math.round(w * 0.16));
    ctx.fillStyle = '#4A2520';
    if (style === 'open_happy' || style === 'grin' || style === 'surprised') {
      ctx.fillRect(-u * 2.5, -u, u * 5, u * 2.2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-u * 2, -u, u * 4, u * 0.9);
    } else if (style === 'sad' || style === 'angry') {
      ctx.fillRect(-u * 2.5, 0, u * 5, u);
      ctx.fillRect(-u * 2.5, u, u, u * 0.8);
      ctx.fillRect(u * 1.5, u, u, u * 0.8);
    } else {
      ctx.fillRect(-u * 2.5, 0, u * 5, u);
      if (style === 'smile') {
        ctx.fillRect(-u * 3, -u * 0.7, u, u);
        ctx.fillRect(u * 2, -u * 0.7, u, u);
      }
    }
    ctx.restore();
    return;
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft lower-lip shadow / fullness for refined cartoon mouths
  if (fullLips && (style === 'smile' || style === 'neutral' || style === 'smirk')) {
    ctx.fillStyle = lipColor;
    ctx.globalAlpha = 0.88;
    // Upper cupid's bow lip
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.quadraticCurveTo(-w * 0.18, -w * 0.22, 0, -w * 0.12);
    ctx.quadraticCurveTo(w * 0.18, -w * 0.22, w * 0.5, 0);
    ctx.quadraticCurveTo(0, w * (style === 'smile' ? 0.34 : 0.22), -w * 0.5, 0);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Subtle lip gloss highlight
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, w * (style === 'smile' ? 0.15 : 0.09), w * 0.16, w * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (style === 'smile') {
    ctx.strokeStyle = '#3B1E1A';
    ctx.lineWidth = Math.max(2, w * 0.085);
    ctx.beginPath();
    ctx.moveTo(-w * 0.54, -w * 0.04);
    ctx.quadraticCurveTo(0, w * 0.32, w * 0.54, -w * 0.04);
    ctx.stroke();
    if (!fullLips) {
      // Subtle lower lip crease shadow
      ctx.strokeStyle = 'rgba(90, 42, 34, 0.26)';
      ctx.lineWidth = Math.max(1.5, w * 0.06);
      ctx.beginPath();
      ctx.moveTo(-w * 0.22, w * 0.28);
      ctx.quadraticCurveTo(0, w * 0.36, w * 0.22, w * 0.28);
      ctx.stroke();
    }
  } else if (style === 'grin' || style === 'open_happy') {
    ctx.fillStyle = '#571D25';
    ctx.beginPath();
    ctx.moveTo(-w * 0.6, -w * 0.08);
    ctx.quadraticCurveTo(0, -w * 0.02, w * 0.6, -w * 0.08);
    ctx.quadraticCurveTo(0, w * (style === 'open_happy' ? 0.64 : 0.42), -w * 0.6, -w * 0.08);
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-w * 0.5, -w * 0.12, w * 1.0, w * 0.22);
    if (style === 'open_happy') {
      ctx.fillStyle = '#E06B74';
      ctx.beginPath();
      ctx.ellipse(0, w * 0.32, w * 0.32, w * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#3B1E1A';
    ctx.lineWidth = Math.max(1.8, w * 0.068);
    ctx.beginPath();
    ctx.moveTo(-w * 0.6, -w * 0.08);
    ctx.quadraticCurveTo(0, -w * 0.02, w * 0.6, -w * 0.08);
    ctx.quadraticCurveTo(0, w * (style === 'open_happy' ? 0.64 : 0.42), -w * 0.6, -w * 0.08);
    ctx.stroke();
  } else if (style === 'smirk') {
    ctx.strokeStyle = '#3B1E1A';
    ctx.lineWidth = Math.max(2, w * 0.09);
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, w * 0.08);
    ctx.quadraticCurveTo(w * 0.12, w * 0.16, w * 0.56, -w * 0.15);
    ctx.stroke();
  } else if (style === 'sad') {
    ctx.strokeStyle = '#3B1E1A';
    ctx.lineWidth = Math.max(2, w * 0.09);
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, w * 0.18);
    ctx.quadraticCurveTo(0, -w * 0.16, w * 0.48, w * 0.18);
    ctx.stroke();
  } else if (style === 'angry') {
    ctx.fillStyle = '#521E24';
    ctx.beginPath();
    ctx.moveTo(-w * 0.54, w * 0.16);
    ctx.quadraticCurveTo(0, -w * 0.16, w * 0.54, w * 0.16);
    ctx.quadraticCurveTo(0, w * 0.26, -w * 0.54, w * 0.16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-w * 0.34, 0, w * 0.68, w * 0.1);
  } else if (style === 'surprised' || style === 'comic_o') {
    ctx.fillStyle = '#521E24';
    ctx.beginPath();
    ctx.ellipse(0, w * 0.06, w * 0.24, w * (style === 'comic_o' ? 0.34 : 0.26), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3B1E1A';
    ctx.lineWidth = Math.max(1.8, w * 0.075);
    ctx.stroke();
  } else {
    ctx.strokeStyle = fullLips ? '#522424' : lipColor;
    ctx.lineWidth = Math.max(1.8, w * 0.075);
    ctx.beginPath();
    ctx.moveTo(-w * 0.44, 0);
    ctx.quadraticCurveTo(0, w * 0.05, w * 0.44, 0);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Generates the complete composite head/face texture tailored to artStyle, skin tone,
 * facial features, gender lash/lip polish, makeup, freckles, scars, and expression settings.
 */
export function createFaceTexture(config: CharacterConfig): THREE.CanvasTexture {
  const { artStyle, body, head, face, eyes, materials, shader } = config;
  const isRetroShader = shader.activeShader === 'retro_ps1' || shader.activeShader === 'retro_n64';
  const pixelMode = artStyle === 'voxel' || materials.textureResolution === 64;
  const size =
    artStyle === 'voxel'
      ? 64
      : isRetroShader
      ? Math.min(128, materials.textureResolution)
      : materials.textureResolution;
  const filter = artStyle === 'voxel' ? 'nearest' : materials.textureFilter;
  const renderPlan = resolveFaceRenderPlan(config);
  const exprState = computeExpressionRigState(eyes);
  const landmarks = computeFaceLandmarks(config, 1.0);

  const key = JSON.stringify({
    artStyle,
    gender: body.gender,
    skin: body.skinColor,
    headShape: head.headShape,
    faceWidth: head.faceWidth,
    noseStyle: head.noseStyle,
    face,
    eyes,
    hp: materials.handPaintedShading,
    renderPlan,
    isRetroShader,
  });

  const tex = getOrCreateTexture(`face:${key}`, size, filter, true, (ctx, s) => {
    // Base skin tone (matches body skinColor identically!)
    ctx.fillStyle = body.skinColor;
    ctx.fillRect(0, 0, s, s);

    // Map a FaceLandmark UV (u, v) to canvas pixel coords (flipY = true in Three.js CanvasTexture)
    const uvToPx = (uv: THREE.Vector2): [number, number] => [uv.x * s, (1 - uv.y) * s];

    const isVoxel = artStyle === 'voxel';
    const faceWidthSpan = isVoxel ? s * 0.84 : s * 0.42;
    const faceHeightSpan = isVoxel ? s * 0.84 : s * 0.5;

    // Landmark-anchored pixel coordinates (HQ uses exact spherical UVs; Voxel uses crisp front-face layout)
    const [leftEyeX, leftEyeY] = isVoxel
      ? [s * 0.5 + faceWidthSpan * 0.195 * eyes.eyeSpacing, s * 0.51 - faceHeightSpan * (0.07 + eyes.eyeHeight)]
      : uvToPx(landmarks.leftEye.uv);
    const [rightEyeX, rightEyeY] = isVoxel
      ? [s * 0.5 - faceWidthSpan * 0.195 * eyes.eyeSpacing, s * 0.51 - faceHeightSpan * (0.07 + eyes.eyeHeight)]
      : uvToPx(landmarks.rightEye.uv);
    const [leftBrowX, leftBrowY] = isVoxel
      ? [leftEyeX, leftEyeY - faceWidthSpan * 0.086 * eyes.eyeScale * 1.48]
      : uvToPx(landmarks.leftBrow.uv);
    const [rightBrowX, rightBrowY] = isVoxel
      ? [rightEyeX, rightEyeY - faceWidthSpan * 0.086 * eyes.eyeScale * 1.48]
      : uvToPx(landmarks.rightBrow.uv);
    const [mouthX, mouthY] = isVoxel
      ? [s * 0.5, s * 0.51 + faceHeightSpan * (0.195 - eyes.mouthHeight)]
      : uvToPx(landmarks.mouthCenter.uv);
    const [noseBridgeX, noseBridgeY] = isVoxel
      ? [s * 0.5, s * 0.51 - faceHeightSpan * 0.02]
      : uvToPx(landmarks.noseBridge.uv);
    const [noseTipX, noseTipY] = isVoxel
      ? [s * 0.5, s * 0.51 + faceHeightSpan * 0.06]
      : uvToPx(landmarks.noseTip.uv);
    const [chinX, chinY] = isVoxel
      ? [s * 0.5, s * 0.51 + faceHeightSpan * 0.31]
      : uvToPx(landmarks.chinTip.uv);

    const cx = mouthX;
    const eyeMidY = (leftEyeY + rightEyeY) * 0.5;
    const eyeSpanPx = Math.max(s * 0.05, Math.abs(leftEyeX - rightEyeX));
    const eyeR = isVoxel
      ? faceWidthSpan * 0.086 * eyes.eyeScale
      : Math.min(eyeSpanPx * 0.27, faceWidthSpan * 0.095) * eyes.eyeScale;

    // Subtle painterly facial warmth (soft rosy midface, soft orbital socket AO, chin/hairline AO)
    if (!isVoxel) {
      const midWarm = ctx.createRadialGradient(noseTipX, noseTipY, s * 0.02, noseTipX, noseTipY, s * 0.2);
      midWarm.addColorStop(0, 'rgba(235, 118, 96, 0.11)');
      midWarm.addColorStop(1, 'rgba(235, 118, 96, 0.0)');
      ctx.fillStyle = midWarm;
      ctx.fillRect(0, 0, s, s);

      // Soft ambient orbital shadow inside eye sockets (enhances both 3D & 2D eyes without duplicating features)
      for (const [ex, ey] of [
        [rightEyeX, rightEyeY],
        [leftEyeX, leftEyeY],
      ]) {
        const sockGrad = ctx.createRadialGradient(ex, ey, eyeR * 0.2, ex, ey, eyeR * 1.48);
        sockGrad.addColorStop(0, 'rgba(72, 34, 26, 0.17)');
        sockGrad.addColorStop(0.65, 'rgba(72, 34, 26, 0.07)');
        sockGrad.addColorStop(1, 'rgba(72, 34, 26, 0.0)');
        ctx.fillStyle = sockGrad;
        ctx.beginPath();
        ctx.ellipse(ex, ey, eyeR * 1.48, eyeR * 1.24, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft warm shadow directly under nose tip & upper philtrum integration
      if (head.noseStyle !== 'none') {
        const noseShadow = ctx.createRadialGradient(
          noseTipX,
          noseTipY + eyeR * 0.25,
          1,
          noseTipX,
          noseTipY + eyeR * 0.25,
          eyeR * 0.9
        );
        noseShadow.addColorStop(0, 'rgba(76, 36, 26, 0.16)');
        noseShadow.addColorStop(1, 'rgba(76, 36, 26, 0.0)');
        ctx.fillStyle = noseShadow;
        ctx.beginPath();
        ctx.ellipse(noseTipX, noseTipY + eyeR * 0.22, eyeR * 0.82, eyeR * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft ambient darkening under chin/jaw & at very top hairline
      const vertGrad = ctx.createLinearGradient(0, 0, 0, s);
      vertGrad.addColorStop(0, 'rgba(30, 22, 34, 0.11)');
      vertGrad.addColorStop(0.22, 'rgba(0, 0, 0, 0)');
      vertGrad.addColorStop(0.76, 'rgba(0, 0, 0, 0)');
      vertGrad.addColorStop(1, 'rgba(42, 24, 20, 0.14)');
      ctx.fillStyle = vertGrad;
      ctx.fillRect(0, 0, s, s);
    } else {
      // Voxel crisp pixel skin dithering
      const step = Math.max(2, s / 16);
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          const n = ((x * 37 + y * 17) % 7) - 3;
          if (n === 0) continue;
          ctx.fillStyle = n > 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
          ctx.fillRect(x, y, step, step);
        }
      }
    }

    const cheekY = isVoxel ? s * 0.51 + faceHeightSpan * 0.07 : THREE.MathUtils.lerp(eyeMidY, mouthY, 0.46);
    const cheekOffsetX = isVoxel ? faceWidthSpan * 0.28 : eyeSpanPx * 0.64;

    // Blush / makeup
    if (face.makeup === 'blush' || body.gender === 'feminine') {
      ctx.save();
      ctx.globalAlpha = face.makeup === 'blush' ? 0.34 : 0.15;
      const blushColor = face.makeup === 'blush' ? face.makeupColor : '#E58A7E';
      for (const side of [-1, 1] as const) {
        const bx = cx + side * cheekOffsetX;
        const g = ctx.createRadialGradient(bx, cheekY, 1, bx, cheekY, cheekOffsetX * 0.48);
        g.addColorStop(0, blushColor);
        g.addColorStop(1, 'rgba(229, 138, 126, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(bx, cheekY, cheekOffsetX * 0.48, cheekOffsetX * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (face.makeup === 'warrior_paint') {
      ctx.fillStyle = face.makeupColor;
      const bw = cheekOffsetX * 0.62;
      const bh = Math.max(2, s * 0.018);
      ctx.fillRect(cx - cheekOffsetX - bw * 0.35, cheekY - bh * 0.6, bw, bh);
      ctx.fillRect(cx + cheekOffsetX - bw * 0.65, cheekY - bh * 0.6, bw, bh);
      ctx.fillRect(cx - cheekOffsetX - bw * 0.25, cheekY + bh * 0.9, bw * 0.78, bh * 0.68);
      ctx.fillRect(cx + cheekOffsetX - bw * 0.52, cheekY + bh * 0.9, bw * 0.78, bh * 0.68);
    } else if (face.makeup === 'cyber_lines') {
      ctx.strokeStyle = face.makeupColor;
      ctx.lineWidth = Math.max(1.5, s * 0.006);
      ctx.beginPath();
      ctx.moveTo(cx - cheekOffsetX * 1.15, cheekY - s * 0.01);
      ctx.lineTo(cx - cheekOffsetX * 0.62, cheekY + s * 0.04);
      ctx.moveTo(cx + cheekOffsetX * 1.15, cheekY - s * 0.01);
      ctx.lineTo(cx + cheekOffsetX * 0.62, cheekY + s * 0.04);
      ctx.stroke();
    } else if (face.makeup === 'star_cheek') {
      ctx.fillStyle = face.makeupColor;
      ctx.beginPath();
      ctx.arc(cx + cheekOffsetX * 0.92, cheekY + s * 0.01, Math.max(2, s * 0.015), 0, Math.PI * 2);
      ctx.fill();
    }

    // Freckles anchored across cheek & nasal bridge landmarks
    if (face.freckles > 0.05) {
      ctx.save();
      ctx.fillStyle = adjustHex(body.skinColor, -0.26);
      ctx.globalAlpha = 0.24 + face.freckles * 0.48;
      const dotR = Math.max(1, s * 0.0048);
      const offsets = [
        [-0.85, -0.02],
        [-0.64, 0.012],
        [-0.98, 0.018],
        [-0.48, -0.012],
        [0.85, -0.02],
        [0.64, 0.012],
        [0.98, 0.018],
        [0.48, -0.012],
      ];
      for (const [ox, oy] of offsets) {
        ctx.beginPath();
        ctx.arc(cx + ox * cheekOffsetX, cheekY + oy * s, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Stubble shading anchored around mouth & chin landmarks
    if (face.facialHair === 'stubble') {
      ctx.save();
      ctx.fillStyle = face.facialHairColor;
      ctx.globalAlpha = 0.22;
      const stubbleY = THREE.MathUtils.lerp(mouthY, chinY, 0.28);
      ctx.beginPath();
      ctx.ellipse(
        cx,
        stubbleY,
        cheekOffsetX * 1.04,
        Math.max(s * 0.055, Math.abs(chinY - mouthY) * 0.72),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    }

    // Scars anchored to eye / cheek / noseBridge / chin landmarks
    if (face.scar !== 'none') {
      ctx.save();
      ctx.strokeStyle = adjustHex(body.skinColor, -0.26);
      ctx.lineWidth = Math.max(1.5, s * 0.007);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (face.scar === 'eye_slash') {
        ctx.moveTo(leftEyeX - eyeR * 0.35, leftBrowY - eyeR * 0.45);
        ctx.lineTo(leftEyeX + eyeR * 0.45, cheekY + eyeR * 0.55);
      } else if (face.scar === 'cheek_cross') {
        const sx = cx - cheekOffsetX * 0.85;
        ctx.moveTo(sx - eyeR * 0.55, cheekY - eyeR * 0.4);
        ctx.lineTo(sx + eyeR * 0.55, cheekY + eyeR * 0.45);
        ctx.moveTo(sx + eyeR * 0.55, cheekY - eyeR * 0.4);
        ctx.lineTo(sx - eyeR * 0.55, cheekY + eyeR * 0.45);
      } else if (face.scar === 'nose_bridge') {
        ctx.moveTo(noseBridgeX - eyeR * 0.65, noseBridgeY - eyeR * 0.18);
        ctx.lineTo(noseBridgeX + eyeR * 0.68, noseBridgeY + eyeR * 0.22);
      } else if (face.scar === 'chin_nick') {
        ctx.moveTo(chinX - eyeR * 0.42, chinY - eyeR * 0.55);
        ctx.lineTo(chinX + eyeR * 0.46, chinY - eyeR * 0.15);
      }
      ctx.stroke();
      ctx.restore();
    }

    const rotRad = (eyes.eyeRotation * Math.PI) / 180;
    const feminineLashes = body.gender === 'feminine' || face.makeup === 'eyeliner';

    // Eyes on texture ONLY when renderPlan enables them (zero duplication with 3D eyes!)
    if (renderPlan.drawEyesOnTexture) {
      const eyePairs: Array<[-1 | 1, number, number]> = [
        [-1, rightEyeX, rightEyeY],
        [1, leftEyeX, leftEyeY],
      ];
      for (const [side, ex, ey] of eyePairs) {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(side * rotRad);
        drawEyeFeature(ctx, eyes.eyeStyle, 0, 0, eyeR, eyes.eyeColor, side, pixelMode, feminineLashes);
        ctx.restore();
      }
    }

    // Eyebrows on texture ONLY when renderPlan enables them (zero duplication with 3D brows!)
    if (renderPlan.drawBrowsOnTexture) {
      const browPairs: Array<[-1 | 1, number, number, number, number]> = [
        [-1, rightBrowX, rightBrowY, exprState.rightBrowTilt, exprState.browLiftR],
        [1, leftBrowX, leftBrowY, exprState.leftBrowTilt, exprState.browLiftL],
      ];
      for (const [side, bx, by, tilt, lift] of browPairs) {
        ctx.save();
        ctx.translate(bx, by - lift * s * 0.22);
        // Apply subtle expression tilt around the brow's local pivot
        ctx.rotate(-tilt * 0.45);
        drawEyebrowFeature(
          ctx,
          eyes.eyebrowStyle,
          0,
          0,
          eyeR * 1.92,
          eyes.eyebrowThickness,
          eyes.eyebrowColor,
          side,
          pixelMode
        );
        ctx.restore();
      }
    }

    // Mouth on texture ONLY when renderPlan enables it (zero duplication with 3D mouth!)
    if (renderPlan.drawMouthOnTexture) {
      const [lmx] = isVoxel ? [mouthX + faceWidthSpan * 0.11 * eyes.mouthScale] : uvToPx(landmarks.leftMouthCorner.uv);
      const [rmx] = isVoxel ? [mouthX - faceWidthSpan * 0.11 * eyes.mouthScale] : uvToPx(landmarks.rightMouthCorner.uv);
      const mouthW = isVoxel
        ? faceWidthSpan * 0.215 * eyes.mouthScale
        : Math.max(s * 0.045, Math.abs(lmx - rmx) * 1.05);

      drawMouthFeature(
        ctx,
        exprState.effectiveMouthStyle,
        mouthX,
        mouthY,
        mouthW,
        face.makeup === 'lipstick' ? face.makeupColor : eyes.lipColor,
        pixelMode,
        body.gender === 'feminine' || face.makeup === 'lipstick'
      );
    }
  });

  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Generates an exportable 1024x1024 Facial Feature Sprite Atlas containing the full library
 * of eyes, eyebrows, and mouths with transparent background.
 */
export function generateFacialAtlasCanvas(primaryColor = '#2E6F95', browColor = '#3B2314'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 1024);

  const eyeStyles: EyeStyle[] = [
    'expressive', 'large_cartoon', 'anime', 'minimal', 'pixel', 'half_closed', 'determined', 'button',
  ];
  const browStyles: EyebrowStyle[] = [
    'natural', 'arched', 'thick', 'thin', 'angry', 'worried', 'pixel',
  ];
  const mouthStyles: MouthStyle[] = [
    'smile', 'grin', 'neutral', 'smirk', 'open_happy', 'sad', 'angry', 'surprised', 'comic_o',
  ];

  eyeStyles.forEach((st, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = col * 256 + 128;
    const y = row * 220 + 110;
    drawEyeFeature(ctx, st, x - 48, y, 36, primaryColor, -1, st === 'pixel');
    drawEyeFeature(ctx, st, x + 48, y, 36, primaryColor, 1, st === 'pixel');
  });

  browStyles.forEach((st, i) => {
    const x = (i % 4) * 256 + 128;
    const y = 500 + Math.floor(i / 4) * 110;
    drawEyebrowFeature(ctx, st, x - 44, y, 64, 1.1, browColor, -1, st === 'pixel');
    drawEyebrowFeature(ctx, st, x + 44, y, 64, 1.1, browColor, 1, st === 'pixel');
  });

  mouthStyles.forEach((st, i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = col * 204 + 102;
    const y = 760 + row * 130;
    drawMouthFeature(ctx, st, x, y, 92, '#C96F63', false);
  });

  return canvas;
}

/**
 * Generates high-craft procedural fabric, weave, denim, knit, leather, tartan plaid,
 * and hand-painted cloth textures with crisp stitching seams and vertical shading depth.
 */
export function createFabricTexture(params: {
  pattern: FabricPatternId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  artStyle: ArtStyleId;
  resolution: 64 | 128 | 256 | 512;
  filter: 'nearest' | 'linear';
  seamDetail: boolean;
  handPainted: number;
}): THREE.CanvasTexture {
  const {
    pattern,
    primaryColor,
    secondaryColor,
    accentColor,
    artStyle,
    resolution,
    filter,
    seamDetail,
    handPainted,
  } = params;

  const size = artStyle === 'voxel' ? 64 : Math.min(256, resolution);
  const key = JSON.stringify({
    pattern,
    primaryColor,
    secondaryColor,
    accentColor,
    artStyle,
    seamDetail,
    handPainted,
  });

  return getOrCreateTexture(`fabric:${key}`, size, filter, true, (ctx, s) => {
    // Subtle vertical tonal shift (gentle enough that connected thigh/shin & sleeve joints match seamlessly!)
    const baseGrad = ctx.createLinearGradient(0, 0, 0, s);
    baseGrad.addColorStop(0, adjustHex(primaryColor, 0.024 * (0.4 + handPainted)));
    baseGrad.addColorStop(0.5, primaryColor);
    baseGrad.addColorStop(1, adjustHex(primaryColor, -0.028 * (0.4 + handPainted)));
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, s, s);

    // Note: automatic horizontal/vertical weave grid was removed in Phase 1 (5.1)
    // so solid, handpainted, emblem, camo, dots, and leather garments stay free of grid rings/stripes.

    if (pattern === 'stripes_h') {
      ctx.fillStyle = secondaryColor;
      const step = s / 8;
      for (let y = 0; y < s; y += step * 2) {
        ctx.fillRect(0, y, s, step * 0.72);
      }
    } else if (pattern === 'stripes_v') {
      ctx.fillStyle = secondaryColor;
      const step = s / 10;
      for (let x = 0; x < s; x += step * 2) {
        ctx.fillRect(x, 0, step * 0.58, s);
      }
    } else if (pattern === 'plaid') {
      const step = s / 6;
      ctx.fillStyle = secondaryColor;
      ctx.globalAlpha = 0.44;
      for (let i = 0; i < s; i += step * 2) {
        ctx.fillRect(i, 0, step * 0.68, s);
        ctx.fillRect(0, i, s, step * 0.68);
      }
      ctx.globalAlpha = 0.68;
      ctx.fillStyle = accentColor;
      for (let i = step * 0.28; i < s; i += step * 2) {
        ctx.fillRect(i, 0, Math.max(2, step * 0.14), s);
        ctx.fillRect(0, i, s, Math.max(2, step * 0.14));
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'dots') {
      ctx.fillStyle = secondaryColor;
      const step = s / 7;
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const ox = (row % 2) * step * 0.5;
          ctx.beginPath();
          ctx.arc(col * step + ox, row * step + step * 0.4, step * 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (pattern === 'denim') {
      // Soft woven indigo/twill diagonal grain (subtle, tactile, zero vertical zebra striping)
      ctx.globalAlpha = 0.045;
      ctx.strokeStyle = adjustHex(primaryColor, 0.12);
      ctx.lineWidth = Math.max(1, s / 112);
      const step = Math.max(4, s / 32);
      for (let i = -s; i < s * 2; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s * 0.45, s);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'knit') {
      const step = Math.max(6, s / 18);
      ctx.globalAlpha = 0.11;
      ctx.strokeStyle = adjustHex(primaryColor, 0.11);
      ctx.lineWidth = Math.max(1, step * 0.18);
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          ctx.beginPath();
          ctx.moveTo(x + step * 0.2, y + step * 0.2);
          ctx.lineTo(x + step * 0.5, y + step * 0.78);
          ctx.lineTo(x + step * 0.8, y + step * 0.2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 0.045;
      ctx.strokeStyle = adjustHex(primaryColor, -0.1);
      for (let x = 0; x < s; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'leather') {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, 'rgba(255,255,255,0.05)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.06)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      ctx.globalAlpha = 0.035;
      for (let i = 0; i < 14; i++) {
        const x = ((i * 53 + 11) % 100) * 0.01 * s;
        const y = ((i * 37 + 19) % 100) * 0.01 * s;
        ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#000000';
        ctx.beginPath();
        ctx.ellipse(x, y, s * 0.14, s * 0.09, 0.65 * (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'camo') {
      const blobs = [
        [0.2, 0.25, 0.22, secondaryColor],
        [0.72, 0.3, 0.26, accentColor],
        [0.45, 0.72, 0.28, secondaryColor],
        [0.82, 0.8, 0.2, adjustHex(primaryColor, -0.18)],
        [0.18, 0.78, 0.22, accentColor],
      ] as const;
      for (const [bx, by, br, col] of blobs) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(bx * s, by * s, br * s, br * s * 0.68, bx * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pattern === 'emblem') {
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(0, s * 0.4, s, s * 0.18);
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s * 0.32);
      ctx.lineTo(s * 0.62, s * 0.49);
      ctx.lineTo(s * 0.5, s * 0.66);
      ctx.lineTo(s * 0.38, s * 0.49);
      ctx.closePath();
      ctx.fill();
    } else if (pattern === 'handpainted' || handPainted > 0.2) {
      // Soft omnidirectional painterly dabs (organic stylized warmth, ZERO horizontal streaking!)
      ctx.globalAlpha = 0.025 + handPainted * 0.028;
      for (let i = 0; i < 18; i++) {
        const y = ((i * 47 + 13) % 92) * 0.01 * s;
        const x = ((i * 31 + 17) % 92) * 0.01 * s;
        const rad = s * (0.1 + (i % 3) * 0.04);
        ctx.fillStyle = i % 2 === 0 ? '#FFF8EE' : '#1A1C2C';
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * 0.72, (i * 0.85) % Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Tailored subtle vertical side-seam stitching (zero top/bottom cap rings!)
    if (seamDetail && artStyle !== 'voxel') {
      ctx.strokeStyle = pattern === 'denim' ? '#D6A45B' : adjustHex(primaryColor, -0.18);
      ctx.globalAlpha = pattern === 'denim' ? 0.32 : 0.22;
      ctx.lineWidth = Math.max(1, s / 128);
      ctx.setLineDash([Math.max(2, s / 42), Math.max(2, s / 42)]);
      ctx.beginPath();
      ctx.moveTo(s * 0.015, s * 0.12);
      ctx.lineTo(s * 0.015, s * 0.92);
      ctx.moveTo(s * 0.5, s * 0.12);
      ctx.lineTo(s * 0.5, s * 0.92);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Voxel crisp pixel bevel border
    if (artStyle === 'voxel') {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, 0, s, Math.max(2, s / 16));
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, s - Math.max(2, s / 16), s, Math.max(2, s / 16));
    }
  });
}

/**
 * Generates a smooth, non-grid procedural grayscale micro-bump map for cloth weave / knit / leather.
 * Avoids bordered square tiles (which caused 32x32 square checkerboard artifacts in Standard PBR).
 */
export function createClothBumpTexture(pattern: FabricPatternId): THREE.CanvasTexture {
  return getOrCreateTexture(`bump:v2:${pattern}`, 256, 'linear', false, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);

    if (pattern === 'knit') {
      // Soft knit stitch waves without sharp tile borders
      const step = 12;
      ctx.strokeStyle = '#8A8A8A';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          ctx.beginPath();
          ctx.moveTo(x + step * 0.22, y + step * 0.25);
          ctx.lineTo(x + step * 0.5, y + step * 0.75);
          ctx.lineTo(x + step * 0.78, y + step * 0.25);
          ctx.stroke();
        }
      }
    } else if (pattern === 'denim') {
      // Subtle diagonal twill micro-ridges
      ctx.strokeStyle = '#868686';
      ctx.lineWidth = 1.5;
      for (let i = -s; i < s * 2; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s * 0.5, s);
        ctx.stroke();
      }
    } else if (pattern === 'leather') {
      // Organic soft pebble ellipses
      for (let i = 0; i < 48; i++) {
        const x = ((i * 53 + 17) % 97) * 0.01 * s;
        const y = ((i * 41 + 29) % 97) * 0.01 * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(136,136,136,0.35)' : 'rgba(120,120,120,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y, s * 0.05, s * 0.035, (i * 0.7) % Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Soft painterly cotton micro-dabs (zero rectangular grid lines!)
      for (let i = 0; i < 36; i++) {
        const x = ((i * 61 + 13) % 96) * 0.01 * s;
        const y = ((i * 37 + 23) % 96) * 0.01 * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(133,133,133,0.28)' : 'rgba(123,123,123,0.28)';
        ctx.beginPath();
        ctx.arc(x, y, s * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/**
 * Generates a smooth studio sculpted MatCap ceramic/clay reflection sphere.
 */
export function createMatCapTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('matcap:studio_ceramic_v2', 256, 'linear', true, (ctx, s) => {
    ctx.fillStyle = '#252A34';
    ctx.fillRect(0, 0, s, s);

    const base = ctx.createRadialGradient(s * 0.35, s * 0.3, s * 0.03, s * 0.5, s * 0.5, s * 0.5);
    base.addColorStop(0, '#FFFFFF');
    base.addColorStop(0.22, '#E4EAF2');
    base.addColorStop(0.54, '#8A98AE');
    base.addColorStop(0.84, '#3F495C');
    base.addColorStop(1, '#1B202A');
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Warm rim bounce on bottom-right
    const rim = ctx.createRadialGradient(s * 0.74, s * 0.76, s * 0.02, s * 0.7, s * 0.72, s * 0.3);
    rim.addColorStop(0, 'rgba(255, 224, 184, 0.58)');
    rim.addColorStop(1, 'rgba(255, 224, 184, 0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * Soft radial contact shadow texture placed beneath the character's feet.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const tex = getOrCreateTexture('contact_shadow', 256, 'linear', true, (ctx, s) => {
    const grad = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.04, s * 0.5, s * 0.5, s * 0.48);
    grad.addColorStop(0, 'rgba(15, 20, 30, 0.54)');
    grad.addColorStop(0.5, 'rgba(15, 20, 30, 0.22)');
    grad.addColorStop(1, 'rgba(15, 20, 30, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
