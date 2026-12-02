import * as THREE from 'three';
import { ShaderParams } from '../../types/character';
import { createMatCapTexture } from '../textureGenerator';
import { DEFAULT_SCENE_LIGHT_STATE, MaterialSpec, SceneLightState } from './types';
import { CUSTOM_FRAGMENT_SHADER, CUSTOM_VERTEX_SHADER } from './glsl';
import { shaderIdToMode } from './shaderMode';

const WHITE_PIXEL_TEX = (() => {
  const data = new Uint8Array([255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
})();

export function createStyledMaterial(
  spec: MaterialSpec,
  shader: ShaderParams,
  wireframeGlobal: boolean,
  lightState: SceneLightState = DEFAULT_SCENE_LIGHT_STATE
): THREE.Material {
  const active = shader.activeShader;

  // Optical glass / sunglasses visor handling:
  // Retro PS1 overrides glass into its RGB555 rasterization pipeline so the retro aesthetic stays uniform.
  if (spec.isGlass && active !== 'retro_ps1') {
    const glassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.color),
      roughness: 0.12,
      metalness: 0.32,
      transparent: true,
      opacity: spec.opacity ?? 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    glassMat.userData.spec = spec;
    return glassMat;
  }

  // Standard PBR uses Three's authentic MeshStandardMaterial with RoomEnvironment IBL
  if (active === 'standard') {
    const mat = new THREE.MeshStandardMaterial({
      color: spec.map ? new THREE.Color('#ffffff') : new THREE.Color(spec.color),
      map: spec.map ?? null,
      bumpMap: spec.bumpMap ?? null,
      bumpScale: spec.bumpScale ?? 0.015,
      roughness: spec.roughness ?? 0.64,
      metalness: spec.metalness ?? 0.05,
      envMapIntensity: (0.55 + shader.specularStrength * 0.9) * THREE.MathUtils.clamp(shader.lightIntensity / 1.12, 0.45, 1.8),
      flatShading: Boolean(spec.flatShading),
      transparent: Boolean(spec.transparent),
      opacity: spec.opacity ?? 1.0,
      side: spec.side ?? THREE.FrontSide,
      vertexColors: Boolean(spec.vertexColors),
      alphaTest: spec.alphaTest ?? 0,
      polygonOffset: wireframeGlobal,
      polygonOffsetFactor: wireframeGlobal ? 2 : 0,
      polygonOffsetUnits: wireframeGlobal ? 2 : 0,
    });
    if (spec.isHair) {
      const hairUniforms = {
        uHairLightDir: { value: lightState.keyDir.clone() },
        uHairKeyColor: { value: lightState.keyColor.clone() },
        uHairSpecGain: { value: shader.specularStrength * THREE.MathUtils.clamp(shader.lightIntensity / 1.12, 0.5, 1.8) },
      };
      mat.userData.pbrHairUniforms = hairUniforms;
      mat.customProgramCacheKey = () => 'pbr-hair-angel-ring-v2';
      mat.onBeforeCompile = (compiled) => {
        compiled.uniforms.uHairLightDir = hairUniforms.uHairLightDir;
        compiled.uniforms.uHairKeyColor = hairUniforms.uHairKeyColor;
        compiled.uniforms.uHairSpecGain = hairUniforms.uHairSpecGain;
        compiled.fragmentShader = compiled.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform vec3 uHairLightDir;
            uniform vec3 uHairKeyColor;
            uniform float uHairSpecGain;`
          )
          .replace(
            '#include <opaque_fragment>',
            `{
              vec3 hN = normalize(normal);
              vec3 hV = normalize(vViewPosition);
              vec3 hL = normalize((viewMatrix * vec4(uHairLightDir, 0.0)).xyz);
              vec3 hH = normalize(hL + hV);
              vec3 hWorldUpView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
              vec3 hUp = abs(dot(hN, hWorldUpView)) < 0.92 ? hWorldUpView : vec3(0.0, 0.0, 1.0);
              vec3 hSide = normalize(cross(hUp, hN));
              vec3 hT = normalize(cross(hN, hSide));
              vec3 hT1 = normalize(hT - hN * 0.06);
              vec3 hT2 = normalize(hT + hN * 0.14);
              float hSin1 = sqrt(max(0.0, 1.0 - dot(hT1, hH) * dot(hT1, hH)));
              float hSin2 = sqrt(max(0.0, 1.0 - dot(hT2, hH) * dot(hT2, hH)));
              float hGloss = clamp(1.0 - roughnessFactor * 0.85, 0.12, 1.0);
              float hGate = smoothstep(0.02, 0.52, dot(hN, hL));
              float hPrimary = pow(hSin1, mix(18.0, 40.0, hGloss));
              float hRing = pow(hSin2, mix(48.0, 118.0, hGloss));
              vec3 hBaseTint = diffuseColor.rgb * 1.9 + vec3(0.05);
              vec3 hSheen = (mix(uHairKeyColor, hBaseTint, 0.62) * hPrimary * 0.12
                + mix(uHairKeyColor * hBaseTint, uHairKeyColor, 0.45) * hRing * 0.24)
                * hGloss * hGate * uHairSpecGain;
              outgoingLight += hSheen;
            }
            #include <opaque_fragment>`
          );
      };
    }
    mat.userData.spec = spec;
    return mat;
  }

  const mode = shaderIdToMode(active);
  const hasMap = Boolean(spec.map);
  const hasBump = Boolean(spec.bumpMap);
  const isRetroPs1 = active === 'retro_ps1';

  const uniforms: Record<string, THREE.IUniform> = {
    uMode: { value: mode },
    uColor: { value: hasMap ? new THREE.Color('#ffffff') : new THREE.Color(spec.color) },
    uMap: { value: spec.map ?? WHITE_PIXEL_TEX },
    uHasMap: { value: hasMap ? 1.0 : 0.0 },
    uBumpMap: { value: spec.bumpMap ?? WHITE_PIXEL_TEX },
    uHasBump: { value: hasBump ? 1.0 : 0.0 },
    uBumpScale: { value: spec.bumpScale ?? 0.012 },
    uMatCap: { value: createMatCapTexture() },
    uLightDir: { value: lightState.keyDir.clone() },
    uKeyColor: { value: lightState.keyColor.clone() },
    uFillSkyColor: { value: lightState.fillSkyColor.clone() },
    uFillGroundColor: { value: lightState.fillGroundColor.clone() },
    uRimColor: { value: lightState.rimColor.clone() },
    uOutlineColor: { value: new THREE.Color(shader.outlineColor) },
    uLightIntensity: { value: shader.lightIntensity },
    uShadowSteps: { value: shader.shadowSteps },
    uShadowSoftness: { value: shader.shadowSoftness },
    uShadowTint: { value: new THREE.Color(shader.shadowTint) },
    uShadowTintStrength: { value: shader.shadowTintStrength },
    uRimStrength: { value: shader.rimStrength },
    uCustomRimColor: { value: new THREE.Color(shader.rimColor) },
    uBrushStrength: { value: shader.brushStrength },
    uSaturation: { value: shader.saturation },
    uContrast: { value: shader.contrast },
    uDithering: { value: shader.dithering },
    uGrain: { value: shader.grain },
    uPosterize: { value: shader.posterize },
    uSpecular: { value: shader.specularStrength },
    uRoughness: { value: spec.roughness ?? 0.65 },
    uMetalness: { value: spec.metalness ?? 0.05 },
    uIsSkin: { value: spec.isSkin ? 1.0 : 0.0 },
    uIsHair: { value: spec.isHair ? 1.0 : 0.0 },
    uVirtualRes: { value: shader.virtualResolution },
    uAoStrength: { value: shader.aoStrength },
    uVertexSnap: { value: isRetroPs1 ? Math.max(0.25, shader.ps1VertexSnap) : 0.0 },
    uAffineWarp: { value: isRetroPs1 ? shader.ps1AffineWarp : 0.0 },
    uJitter: { value: isRetroPs1 ? shader.ps1Jitter : 0.0 },
    uTime: { value: 0 },
    uOpacity: { value: spec.opacity ?? 1.0 },
    uAlphaTest: { value: spec.alphaTest ?? 0 },
    uFogColor: { value: lightState.fogColor.clone() },
    uFogNear: { value: lightState.fogNear },
    uFogFar: { value: lightState.fogFar },
  };

  const needsWireOffset = wireframeGlobal;
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: CUSTOM_VERTEX_SHADER,
    fragmentShader: CUSTOM_FRAGMENT_SHADER,
    transparent: Boolean(spec.transparent || (spec.isGlass && isRetroPs1)),
    side: spec.side ?? THREE.FrontSide,
    vertexColors: Boolean(spec.vertexColors),
    polygonOffset: needsWireOffset,
    polygonOffsetFactor: needsWireOffset ? 2 : 0,
    polygonOffsetUnits: needsWireOffset ? 2 : 0,
    // PropCraft PS1 outputs final RGB555 sRGB directly without Three.js ACES tone mapping
    toneMapped: !isRetroPs1,
    wireframe: false,
  });

  mat.userData.spec = spec;
  mat.userData.isCustomShader = true;
  return mat;
}
