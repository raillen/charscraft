import * as THREE from 'three';
import { ShaderParams } from '../../types/character';
import { SceneLightState } from './types';
import { shaderIdToMode } from './shaderMode';

export function updateShaderUniformsOnTree(
  root: THREE.Object3D,
  shader: ShaderParams,
  elapsedSeconds: number,
  lightState?: SceneLightState
): void {
  const mode = shaderIdToMode(shader.activeShader);
  const isRetroPs1 = shader.activeShader === 'retro_ps1';
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat instanceof THREE.ShaderMaterial && mat.userData.isCustomShader) {
        const u = mat.uniforms;
        u.uMode.value = mode;
        u.uLightIntensity.value = shader.lightIntensity;
        u.uShadowSteps.value = shader.shadowSteps;
        if (u.uShadowSoftness) u.uShadowSoftness.value = shader.shadowSoftness;
        if (u.uShadowTint) (u.uShadowTint.value as THREE.Color).set(shader.shadowTint);
        if (u.uShadowTintStrength) u.uShadowTintStrength.value = shader.shadowTintStrength;
        if (u.uRimStrength) u.uRimStrength.value = shader.rimStrength;
        if (u.uCustomRimColor) (u.uCustomRimColor.value as THREE.Color).set(shader.rimColor);
        if (u.uBrushStrength) u.uBrushStrength.value = shader.brushStrength;
        u.uSaturation.value = shader.saturation;
        u.uContrast.value = shader.contrast;
        u.uDithering.value = shader.dithering;
        u.uGrain.value = shader.grain;
        u.uPosterize.value = shader.posterize;
        u.uSpecular.value = shader.specularStrength;
        u.uVirtualRes.value = shader.virtualResolution;
        u.uAoStrength.value = shader.aoStrength;
        u.uVertexSnap.value = isRetroPs1 ? Math.max(0.25, shader.ps1VertexSnap) : 0.0;
        u.uAffineWarp.value = isRetroPs1 ? shader.ps1AffineWarp : 0.0;
        u.uJitter.value = isRetroPs1 ? shader.ps1Jitter : 0.0;
        u.uTime.value = elapsedSeconds;
        if (u.uOutlineColor) {
          (u.uOutlineColor.value as THREE.Color).set(shader.outlineColor);
        }
        mat.toneMapped = !isRetroPs1;
        if (lightState) {
          (u.uLightDir.value as THREE.Vector3).copy(lightState.keyDir);
          (u.uKeyColor.value as THREE.Color).copy(lightState.keyColor);
          (u.uFillSkyColor.value as THREE.Color).copy(lightState.fillSkyColor);
          (u.uFillGroundColor.value as THREE.Color).copy(lightState.fillGroundColor);
          (u.uRimColor.value as THREE.Color).copy(lightState.rimColor);
          if (u.uFogColor) (u.uFogColor.value as THREE.Color).copy(lightState.fogColor);
          if (u.uFogNear) u.uFogNear.value = lightState.fogNear;
          if (u.uFogFar) u.uFogFar.value = lightState.fogFar;
        }
      } else if (mat instanceof THREE.MeshStandardMaterial) {
        mat.envMapIntensity = 0.55 + shader.specularStrength * 0.9 * Math.max(0.4, shader.lightIntensity * 0.85);
        if (mat.userData.pbrHairUniforms) {
          const hu = mat.userData.pbrHairUniforms as {
            uHairLightDir: { value: THREE.Vector3 };
            uHairKeyColor: { value: THREE.Color };
            uHairSpecGain: { value: number };
          };
          hu.uHairSpecGain.value = shader.specularStrength;
          if (lightState) {
            hu.uHairLightDir.value.copy(lightState.keyDir);
            hu.uHairKeyColor.value.copy(lightState.keyColor);
          }
        }
      }
    }
  });
}
