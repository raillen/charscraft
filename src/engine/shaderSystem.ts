import * as THREE from 'three';
import { ShaderId, ShaderParams } from '../types/character';
import { createMatCapTexture } from './textureGenerator';

export interface MaterialSpec {
  color: string;
  map?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  roughness?: number;
  metalness?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flatShading?: boolean;
  isGlass?: boolean;
  isSkin?: boolean;
  isHair?: boolean;
  vertexColors?: boolean;
}

export interface SceneLightState {
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  fillSkyColor: THREE.Color;
  fillGroundColor: THREE.Color;
  rimColor: THREE.Color;
  keyIntensity: number;
  ambientIntensity: number;
}

export const DEFAULT_SCENE_LIGHT_STATE: SceneLightState = {
  keyDir: new THREE.Vector3(2.8, 4.6, 3.4).normalize(),
  keyColor: new THREE.Color(0xfff4e4),
  fillSkyColor: new THREE.Color(0xdce8ff),
  fillGroundColor: new THREE.Color(0x7c746b),
  rimColor: new THREE.Color(0xc2dcff),
  keyIntensity: 1.55,
  ambientIntensity: 0.72,
};

const WHITE_PIXEL_TEX = (() => {
  const data = new Uint8Array([255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
})();

const CUSTOM_VERTEX_SHADER = /* glsl */ `
  #include <skinning_pars_vertex>
  uniform float uVertexSnap;
  uniform float uAffineWarp;
  uniform float uJitter;
  uniform float uTime;
  uniform vec3 uLightDir;
  uniform vec3 uKeyColor;
  uniform vec3 uFillSkyColor;
  uniform vec3 uFillGroundColor;
  uniform float uLightIntensity;

  varying vec3 vNormalView;
  varying vec3 vNormalWorld;
  varying vec3 vViewPos;
  varying vec2 vUv;
  varying vec2 vAffineUv;
  varying float vClipW;
  varying vec3 vWorldPos;
  varying vec3 vVertexLight;
  varying vec3 vVertColor;

  void main() {
    #ifdef USE_COLOR
      vVertColor = color;
    #else
      vVertColor = vec3(1.0);
    #endif
    vec3 objectNormal = vec3(normal);
    vec3 transformed = vec3(position);
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>

    vec4 worldPos = modelMatrix * vec4(transformed, 1.0);
    vWorldPos = worldPos.xyz;
    vec4 mvPos = viewMatrix * worldPos;
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * objectNormal);
    vNormalWorld = normalize(mat3(modelMatrix) * objectNormal);

    // Authentic per-vertex Gouraud illumination (used by Retro PS1 & Retro N64)
    vec3 L = normalize(uLightDir);
    float ndl = max(dot(vNormalWorld, L), 0.0);
    float hemi = vNormalWorld.y * 0.5 + 0.5;
    vec3 amb = mix(uFillGroundColor, uFillSkyColor, hemi) * 0.55;
    vVertexLight = (uKeyColor * (ndl * 0.92 + 0.14) + amb) * uLightIntensity;

    vec4 clipPos = projectionMatrix * mvPos;

    // Authentic Retro PS1 clip-space vertex snapping + optional geometric jitter
    if (uVertexSnap > 0.001) {
      float grid = mix(240.0, 52.0, clamp(uVertexSnap, 0.0, 1.0));
      vec2 ndc = clipPos.xy / max(0.0001, clipPos.w);
      vec2 snapped = floor(ndc * grid + 0.5) / grid;
      if (uJitter > 0.001) {
        float j = sin(uTime * 15.0 + worldPos.x * 29.0 + worldPos.y * 23.0) * (uJitter * 0.0045);
        snapped += vec2(j, -j * 0.7);
      }
      clipPos.xy = snapped * clipPos.w;
    }

    vUv = uv;
    vClipW = max(0.001, clipPos.w);
    // Perspective-uncorrected UV simulation for PS1 affine texture warping
    vAffineUv = uv * mix(1.0, vClipW, clamp(uAffineWarp, 0.0, 1.0));

    gl_Position = clipPos;
  }
`;

const CUSTOM_FRAGMENT_SHADER = /* glsl */ `
  uniform int uMode; // 1=toon, 2=cel, 3=unlit, 4=pixelart, 5=ps1, 6=n64, 7=handpainted, 8=clay, 9=matcap, 10=outline
  uniform vec3 uColor;
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform sampler2D uBumpMap;
  uniform float uHasBump;
  uniform float uBumpScale;
  uniform sampler2D uMatCap;
  uniform vec3 uLightDir;
  uniform vec3 uKeyColor;
  uniform vec3 uFillSkyColor;
  uniform vec3 uFillGroundColor;
  uniform vec3 uRimColor;
  uniform float uLightIntensity;
  uniform float uShadowSteps;
  uniform float uSaturation;
  uniform float uContrast;
  uniform float uDithering;
  uniform float uGrain;
  uniform float uPosterize;
  uniform float uSpecular;
  uniform float uRoughness;
  uniform float uMetalness;
  uniform float uIsSkin;
  uniform float uIsHair;
  uniform float uVirtualRes;
  uniform float uAoStrength;
  uniform float uAffineWarp;
  uniform float uOpacity;

  varying vec3 vNormalView;
  varying vec3 vNormalWorld;
  varying vec3 vViewPos;
  varying vec2 vUv;
  varying vec2 vAffineUv;
  varying float vClipW;
  varying vec3 vWorldPos;
  varying vec3 vVertexLight;
  varying vec3 vVertColor;

  float bayer4(vec2 pos) {
    vec2 p = mod(floor(pos), 4.0);
    int idx = int(p.y) * 4 + int(p.x);
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  // Smooth bilinear 2D value noise (continuous across UV space, zero rectangular cell steps)
  float valueNoise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  vec3 acesToneMap(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  vec3 adjustSrgbColor(vec3 col) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, uSaturation);
    col = (col - 0.5) * uContrast + 0.5;
    return clamp(col, 0.0, 1.0);
  }

  void main() {
    vec2 sampleUv = vUv;
    if (uMode == 5 && uAffineWarp > 0.001) {
      sampleUv = mix(vUv, vAffineUv / vClipW, clamp(uAffineWarp, 0.0, 1.0));
    }
    if (uMode == 4) {
      float vr = max(32.0, uVirtualRes);
      sampleUv = floor(sampleUv * vr) / vr;
    }

    vec4 tex = texture2D(uMap, sampleUv);
    // In WebGL2 with SRGBColorSpace, both uColor and tex.rgb are linear RGB!
    vec3 albedo = mix(uColor, uColor * tex.rgb, uHasMap) * vVertColor;

    vec3 N = normalize(vNormalWorld);
    vec3 Nv = normalize(vNormalView);

    // Subtle procedural bump relief for non-skin cloth/leather in custom shaders
    // Uses UV-offset bilinear sampling instead of dFdx(hCenter) to avoid 2x2 pixel quad stepping
    if (uHasBump > 0.5 && uIsSkin < 0.5 && uMode != 3 && uMode != 4 && uMode != 5) {
      const float eps = 1.0 / 256.0;
      float hCenter = texture2D(uBumpMap, sampleUv).r;
      float dHdU = texture2D(uBumpMap, sampleUv + vec2(eps, 0.0)).r - hCenter;
      float dHdV = texture2D(uBumpMap, sampleUv + vec2(0.0, eps)).r - hCenter;
      vec3 tangentU = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-4, 0.0, 0.0));
      vec3 tangentV = normalize(cross(N, tangentU));
      N = normalize(N - (tangentU * dHdU + tangentV * dHdV) * (uBumpScale * 18.0));
    }

    vec3 L = normalize(uLightDir);
    vec3 V = normalize(vViewPos);
    vec3 Vw = normalize(cameraPosition - vWorldPos);
    vec3 H = normalize(L + Vw);

    float ndlRaw = dot(N, L);
    float halfLambert = ndlRaw * 0.5 + 0.5;
    float hemiT = N.y * 0.5 + 0.5;
    vec3 hemiEnv = mix(uFillGroundColor, uFillSkyColor, hemiT);

    // Sculpted hemisphere + height ambient occlusion (keeps lower creases grounded)
    float heightAO = smoothstep(-0.15, 0.85, vWorldPos.y) * 0.18 + 0.82;
    float normAO = clamp(N.y * 0.28 + 0.78, 0.42, 1.0);
    float ao = mix(1.0, normAO * heightAO, uAoStrength);

    float fresnel = pow(1.0 - max(dot(Nv, V), 0.0), 3.0);
    float specExp = mix(48.0, 10.0, clamp(uRoughness, 0.0, 1.0));
    float specRaw = pow(max(dot(N, H), 0.0), specExp);
    float metalBoost = 1.0 + uMetalness * 1.4;

    vec3 linearCol = albedo;

    if (uMode == 3) {
      // Unlit (clean color + subtle studio light multiplier)
      linearCol = albedo * mix(0.85, 1.15, clamp(uLightIntensity * 0.5, 0.0, 1.0));
    } else if (uMode == 1 || uMode == 2 || uMode == 10) {
      // Toon (mode 1) / Cel Shading (mode 2) / Outline Ink (mode 10)
      float steps = max(2.0, floor(uShadowSteps + 0.5));
      float scaled = clamp(halfLambert * steps, 0.0, steps - 0.001);
      float bandIdx = floor(scaled);
      float bandFrac = fract(scaled);
      float edgeW = uMode == 1 ? 0.24 : 0.095;
      float band = (bandIdx + smoothstep(1.0 - edgeW, 1.0, bandFrac)) / (steps - 1.0);

      // Rich chroma-shifted shadow (warm skin shadows, cool blue-violet cloth shadows)
      vec3 shadowShift = mix(vec3(0.46, 0.48, 0.64), vec3(0.66, 0.45, 0.42), uIsSkin);
      vec3 shadowCol = albedo * shadowShift * (0.65 + hemiEnv * 0.55);
      vec3 litCol = albedo * (uKeyColor * (0.88 + 0.28 * uLightIntensity) + hemiEnv * 0.18);

      // Crisp graphic specular highlight (and stylized hair sheen band)
      float specThresh = uIsHair > 0.5 ? 0.42 : 0.62;
      float specSoft = uMode == 1 ? 0.12 : 0.04;
      float specAtten = uIsSkin > 0.5 ? 0.45 : 1.0;
      float specMask = smoothstep(specThresh - specSoft, specThresh + specSoft, specRaw) * uSpecular * metalBoost * (1.0 - uRoughness * 0.55) * specAtten;
      vec3 specCol = mix(uKeyColor, albedo * 1.4 + vec3(0.35), uMetalness) * specMask * 0.65;

      // Clean key-gated rim light
      float rimGate = smoothstep(-0.2, 0.6, ndlRaw + 0.35);
      vec3 rimCol = uRimColor * smoothstep(0.42, 0.72, fresnel) * rimGate * (uIsSkin > 0.5 ? 0.16 : 0.22);

      linearCol = mix(shadowCol, litCol, clamp(band, 0.0, 1.0)) * ao + specCol + rimCol;
    } else if (uMode == 4) {
      // Pixel Art Shader (halftone Bayer stepped lighting + rich palette)
      float steps = max(2.0, floor(uShadowSteps + 0.5));
      float d = bayer4(gl_FragCoord.xy * 0.5) - 0.5;
      float q = floor(clamp(halfLambert + d * max(0.2, uDithering) * 0.34, 0.0, 0.999) * steps) / (steps - 1.0);
      vec3 shadowTint = albedo * mix(vec3(0.38, 0.42, 0.56), vec3(0.58, 0.38, 0.36), uIsSkin);
      vec3 litCol = albedo * uKeyColor * (0.95 + 0.24 * uLightIntensity);
      linearCol = mix(shadowTint, litCol, q) * ao;
    } else if (uMode == 5) {
      // Authentic Retro PS1 Shader (faceted/Gouraud hybrid + punchy shadow contrast)
      vec3 faceN = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
      float faceNdl = max(dot(faceN, L), 0.0);
      vec3 facetLight = (uKeyColor * (faceNdl * 0.96 + 0.12) + hemiEnv * 0.36) * uLightIntensity;
      vec3 retroLight = mix(vVertexLight, facetLight, 0.58);
      linearCol = albedo * retroLight * ao;
    } else if (uMode == 6) {
      // Authentic Retro N64 Shader (soft Gouraud vertex lighting + warm tri-color fill)
      vec3 gouraud = albedo * mix(vVertexLight, vec3(0.95) * uLightIntensity, 0.14) * ao;
      linearCol = gouraud * vec3(1.03, 1.01, 0.98);
    } else if (uMode == 7) {
      // Hand Painted Indie Shader (wrapped diffuse + warm SSS terminator + continuous filtered brushstroke + rim)
      float wrapDiff = clamp((ndlRaw + 0.38) / 1.38, 0.0, 1.0);
      float smoothDiff = smoothstep(0.06, 0.94, wrapDiff);

      // Continuous bilinear painterly brush variation, filtered by screen-space UV derivatives (zero blocky cells!)
      vec2 brushCoord = vec2(vUv.x * 22.0, vUv.y * 34.0);
      float fw = max(fwidth(brushCoord.x), fwidth(brushCoord.y));
      float filterFade = 1.0 - smoothstep(0.25, 1.1, fw);
      float n1 = valueNoise2D(brushCoord);
      float n2 = valueNoise2D(brushCoord * 2.1 + vec2(5.7, 3.1));
      float brushVal = ((n1 * 0.68 + n2 * 0.32) - 0.5) * filterFade;
      float strokeAmp = uIsSkin > 0.5 ? 0.008 : (uIsHair > 0.5 ? 0.024 : 0.018 * clamp(uRoughness, 0.25, 1.0));
      float t = clamp(smoothDiff + brushVal * strokeAmp, 0.0, 1.0);

      // Warm subsurface glow along shadow terminator (brings skin and cloth alive!)
      float sssBand = exp(-pow((ndlRaw - 0.08) * 3.8, 2.0));
      vec3 sssTint = mix(vec3(0.18, 0.08, 0.05), vec3(0.38, 0.12, 0.08), uIsSkin);
      vec3 sssCol = albedo * sssTint * sssBand * 0.72;

      vec3 coolShadow = albedo * mix(vec3(0.42, 0.46, 0.62), vec3(0.62, 0.42, 0.40), uIsSkin) * (0.7 + hemiEnv * 0.5);
      vec3 warmLight = albedo * uKeyColor * (0.92 + 0.26 * uLightIntensity);

      // Category-tuned painterly specular & rim (soft matte skin/cotton, richer sheen on hair & metals)
      float catSpecScale = uIsSkin > 0.5 ? 0.28 : (uIsHair > 0.5 ? 0.72 : mix(0.42, 0.85, uMetalness));
      float softSpec = pow(max(dot(N, H), 0.0), mix(36.0, 10.0, uRoughness)) * uSpecular * metalBoost * (1.0 - uRoughness * 0.65) * catSpecScale;
      float catRimScale = uIsSkin > 0.5 ? 0.68 : 1.0;
      vec3 rimCol = uRimColor * fresnel * (0.12 + 0.11 * clamp(ndlRaw * 0.5 + 0.5, 0.0, 1.0)) * catRimScale;

      linearCol = mix(coolShadow, warmLight, t) * ao + sssCol + uKeyColor * softSpec + rimCol;
    } else if (uMode == 8) {
      // Clay Render (studio sculptor matte clay with cavity depth and soft sheen)
      vec3 clayBase = vec3(0.56, 0.49, 0.44);
      float wrap = clamp((ndlRaw + 0.3) / 1.3, 0.0, 1.0);
      vec3 lit = clayBase * (uKeyColor * wrap * 0.95 * uLightIntensity + hemiEnv * 0.42);
      float sheen = pow(max(dot(N, H), 0.0), 18.0) * 0.12;
      float rim = fresnel * 0.16;
      linearCol = lit * mix(1.0, ao, 0.75) + vec3(sheen + rim);
    } else if (uMode == 9) {
      // MatCap (view-space normal lookup blended cleanly with albedo)
      vec2 mUv = Nv.xy * 0.48 + 0.5;
      vec3 mc = texture2D(uMatCap, mUv).rgb;
      linearCol = mix(mc * 0.85, mc * (albedo * 1.45 + vec3(0.06)), 0.68) * uLightIntensity * ao;
    }

    // Tone map linear -> sRGB BEFORE artistic sRGB grading, dithering & posterization
    vec3 srgbCol = linearToSrgb(acesToneMap(linearCol));
    srgbCol = adjustSrgbColor(srgbCol);

    // Authentic Bayer dithering & color quantization (PS1 / Pixel Art / custom)
    if (uMode == 5) {
      float ditherAmt = max(0.45, uDithering);
      float d = (bayer4(gl_FragCoord.xy * 0.5) - 0.5) * (0.16 * ditherAmt);
      float levels = max(5.0, uPosterize > 1.0 ? min(uPosterize, 10.0) : 9.0);
      srgbCol = floor(clamp(srgbCol + d, 0.0, 1.0) * levels + 0.5) / levels;
    } else if (uPosterize >= 2.0) {
      float d = (bayer4(gl_FragCoord.xy) - 0.5) * uDithering * 0.1;
      srgbCol = floor(clamp(srgbCol + d, 0.0, 1.0) * uPosterize + 0.5) / uPosterize;
    } else if (uDithering > 0.01 && uMode != 4) {
      float d = (bayer4(gl_FragCoord.xy) - 0.5) * uDithering * 0.08;
      srgbCol = clamp(srgbCol + d, 0.0, 1.0);
    }

    if (uGrain > 0.005) {
      float g = (hash12(gl_FragCoord.xy) - 0.5) * uGrain * 0.09;
      srgbCol = clamp(srgbCol + g, 0.0, 1.0);
    }

    gl_FragColor = vec4(srgbCol, uOpacity * tex.a);
  }
`;

function shaderIdToMode(id: ShaderId): number {
  switch (id) {
    case 'toon':
      return 1;
    case 'cel':
      return 2;
    case 'unlit':
      return 3;
    case 'pixelart':
      return 4;
    case 'retro_ps1':
      return 5;
    case 'retro_n64':
      return 6;
    case 'hand_painted':
      return 7;
    case 'clay':
      return 8;
    case 'matcap':
      return 9;
    case 'outline':
      return 10;
    default:
      return 0;
  }
}

export function createStyledMaterial(
  spec: MaterialSpec,
  shader: ShaderParams,
  wireframeGlobal: boolean,
  lightState: SceneLightState = DEFAULT_SCENE_LIGHT_STATE
): THREE.Material {
  const active = shader.activeShader;
  const wireframe = wireframeGlobal || active === 'wireframe';

  // Optical glass / sunglasses visor handling
  if (spec.isGlass) {
    const glassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.color),
      roughness: 0.14,
      metalness: 0.28,
      transparent: true,
      opacity: spec.opacity ?? 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      wireframe,
    });
    glassMat.userData.spec = spec;
    return glassMat;
  }

  // Standard PBR, Flat Shading, or Wireframe use Three's PBR pipeline
  if (active === 'standard' || active === 'flat' || active === 'wireframe') {
    const mat = new THREE.MeshStandardMaterial({
      color: spec.map ? new THREE.Color('#ffffff') : new THREE.Color(spec.color),
      map: spec.map ?? null,
      bumpMap: spec.bumpMap ?? null,
      bumpScale: spec.bumpScale ?? 0.015,
      roughness: spec.roughness ?? 0.66,
      metalness: spec.metalness ?? 0.05,
      flatShading: active === 'flat' || Boolean(spec.flatShading),
      transparent: Boolean(spec.transparent),
      opacity: spec.opacity ?? 1.0,
      side: spec.side ?? THREE.FrontSide,
      vertexColors: Boolean(spec.vertexColors),
      wireframe,
    });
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
    uLightIntensity: { value: shader.lightIntensity },
    uShadowSteps: { value: shader.shadowSteps },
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
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: CUSTOM_VERTEX_SHADER,
    fragmentShader: CUSTOM_FRAGMENT_SHADER,
    transparent: Boolean(spec.transparent),
    side: spec.side ?? THREE.FrontSide,
    vertexColors: Boolean(spec.vertexColors),
    wireframe,
  });

  mat.userData.spec = spec;
  mat.userData.isCustomShader = true;
  return mat;
}

/**
 * Updates shader uniforms AND active scene lighting presets in place without rebuilding geometry.
 */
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
        if (lightState) {
          (u.uLightDir.value as THREE.Vector3).copy(lightState.keyDir);
          (u.uKeyColor.value as THREE.Color).copy(lightState.keyColor);
          (u.uFillSkyColor.value as THREE.Color).copy(lightState.fillSkyColor);
          (u.uFillGroundColor.value as THREE.Color).copy(lightState.fillGroundColor);
          (u.uRimColor.value as THREE.Color).copy(lightState.rimColor);
        }
      }
    }
  });
}

/**
 * Computes averaged smooth normals per shared spatial vertex position so inverted-hull
 * outlines extrude cleanly without tearing apart along hard edges or UV seams!
 */
export function buildSmoothOutlineGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = source.clone();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!pos || !norm) return geo;

  const accum = new Map<string, [number, number, number]>();
  const keyOf = (i: number) =>
    `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;

  for (let i = 0; i < pos.count; i++) {
    const k = keyOf(i);
    const cur = accum.get(k);
    if (cur) {
      cur[0] += norm.getX(i);
      cur[1] += norm.getY(i);
      cur[2] += norm.getZ(i);
    } else {
      accum.set(k, [norm.getX(i), norm.getY(i), norm.getZ(i)]);
    }
  }

  const smoothNorms = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = accum.get(keyOf(i))!;
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    smoothNorms[i * 3] = v[0] / len;
    smoothNorms[i * 3 + 1] = v[1] / len;
    smoothNorms[i * 3 + 2] = v[2] / len;
  }
  geo.setAttribute('aSmoothNormal', new THREE.BufferAttribute(smoothNorms, 3));
  return geo;
}

/**
 * Creates a smooth inverted-hull ink outline material with subtle distance-aware width clamping.
 */
export function createOutlineMaterial(thickness: number, colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: /* glsl */ `
      #include <skinning_pars_vertex>
      attribute vec3 aSmoothNormal;
      uniform float uThickness;
      void main() {
        vec3 objectNormal = length(aSmoothNormal) > 0.01 ? aSmoothNormal : normal;
        vec3 transformed = vec3(position);
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>

        vec4 mvPos = modelViewMatrix * vec4(transformed, 1.0);
        float distScale = clamp(length(mvPos.xyz) * 0.28, 0.55, 1.35);
        vec3 n = normalize(objectNormal);
        vec3 pos = transformed + n * (uThickness * distScale);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
}
