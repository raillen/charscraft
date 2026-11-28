import * as THREE from 'three';
import { CharacterConfig } from '../../types/character';
import { computeFaceLandmarks, resolveFaceRenderPlan, computeExpressionRigState } from '../anatomy/landmarks';
import { getOrCreateTexture } from './textureCache';
import { drawEyeFeature, drawEyebrowFeature, drawMouthFeature } from './faceFeatures';
import { shiftHex } from '../colorUtils';

/**
 * Generates the complete composite head/face texture tailored to artStyle, skin tone,
 * facial features, gender lash/lip polish, makeup, freckles, scars, and expression settings.
 */
export function createFaceTexture(config: CharacterConfig): THREE.Texture {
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
      ctx.fillStyle = shiftHex(body.skinColor, -0.26);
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
      ctx.strokeStyle = shiftHex(body.skinColor, -0.26);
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
