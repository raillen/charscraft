import { getOrCreateTexture } from './textureCache';
import * as THREE from 'three';

/**
 * Generates a high-contrast studio sculptor MatCap sphere (warm ivory-ceramic
 * key light, crisp studio softbox catchlight, slate core shadow, and warm
 * bottom-right bounce rim) cached once per session.
 */
export function createMatCapTexture(): THREE.Texture {
  return getOrCreateTexture('matcap:studio_sculptor_v3', 256, 'linear', true, (ctx, s) => {
    const half = s * 0.5;
    ctx.fillStyle = '#1E232B';
    ctx.fillRect(0, 0, s, s);

    // Base studio sculptor ceramic-clay sphere
    const base = ctx.createRadialGradient(
      s * 0.36,
      s * 0.30,
      s * 0.04,
      half,
      half,
      half
    );
    base.addColorStop(0.0, '#FFFBF5');
    base.addColorStop(0.18, '#EFE6DA');
    base.addColorStop(0.42, '#C7B8A8');
    base.addColorStop(0.68, '#7A6F67');
    base.addColorStop(0.88, '#3B3637');
    base.addColorStop(1.0, '#201F23');

    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();

    // Crisp top-left softbox studio specular reflection
    const softbox = ctx.createRadialGradient(
      s * 0.33,
      s * 0.25,
      s * 0.01,
      s * 0.34,
      s * 0.27,
      s * 0.17
    );
    softbox.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    softbox.addColorStop(0.48, 'rgba(255, 251, 245, 0.42)');
    softbox.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = softbox;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();

    // Cool overhead sky sheen along the upper silhouette rim
    const topRim = ctx.createRadialGradient(
      half,
      s * 0.08,
      s * 0.02,
      half,
      s * 0.14,
      s * 0.38
    );
    topRim.addColorStop(0.0, 'rgba(216, 236, 255, 0.42)');
    topRim.addColorStop(1.0, 'rgba(216, 236, 255, 0.0)');
    ctx.fillStyle = topRim;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();

    // Warm golden rim bounce on bottom-right edge for dramatic silhouette read
    const warmRim = ctx.createRadialGradient(
      s * 0.78,
      s * 0.78,
      s * 0.02,
      s * 0.73,
      s * 0.73,
      s * 0.32
    );
    warmRim.addColorStop(0.0, 'rgba(255, 212, 162, 0.65)');
    warmRim.addColorStop(0.55, 'rgba(232, 168, 118, 0.25)');
    warmRim.addColorStop(1.0, 'rgba(232, 168, 118, 0.0)');
    ctx.fillStyle = warmRim;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * Soft radial contact shadow texture placed beneath the character's feet.
 */
export function createContactShadowTexture(): THREE.Texture {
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
