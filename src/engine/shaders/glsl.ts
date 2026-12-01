export const CUSTOM_VERTEX_SHADER = /* glsl */ `
  #include <skinning_pars_vertex>
  uniform float uVertexSnap;
  uniform float uAffineWarp;
  uniform float uJitter;
  uniform float uTime;
  uniform vec3 uLightDir;
  uniform vec3 uKeyColor;
  uniform vec3 uFillSkyColor;
  uniform vec3 uFillGroundColor;
  uniform vec3 uRimColor;
  uniform float uLightIntensity;
  uniform float uRoughness;
  uniform float uMetalness;
  uniform float uIsHair;

  varying vec3 vNormalView;
  varying vec3 vNormalWorld;
  varying vec3 vViewPos;
  varying vec2 vUv;
  varying vec2 vAffineUv;
  varying float vClipW;
  varying vec3 vWorldPos;
  varying vec3 vVertexLight;
  varying vec3 vGouraudLight;
  varying vec3 vGouraudSpec;
  varying float vFogDepth;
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
    vFogDepth = -mvPos.z;
    vNormalView = normalize(normalMatrix * objectNormal);
    vNormalWorld = normalize(mat3(modelMatrix) * objectNormal);

    // Per-vertex Gouraud illumination (exact PropCraft PS1 Half-Lambert + hemisphere + rim + specular)
    vec3 L = normalize(uLightDir);
    vec3 viewDir = normalize(cameraPosition - worldPos.xyz);
    vec3 rimDir = normalize(vec3(-3.2, 2.6, -3.4));
    float keyDot = max(dot(vNormalWorld, L), 0.0);
    float keyWrap = 0.24 + 0.76 * keyDot;
    float rimDot = max(dot(vNormalWorld, rimDir), 0.0);
    float hemi = clamp(vNormalWorld.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 hemiColor = mix(uFillGroundColor, uFillSkyColor, hemi);

    vec3 keyContrib = uKeyColor * keyWrap * uLightIntensity * 0.72;
    vec3 rimContrib = uRimColor * rimDot * 0.38;
    float diffuseScale = mix(1.0, 0.74, uMetalness);
    vGouraudLight = (hemiColor * 0.54 + keyContrib + rimContrib) * diffuseScale;

    vec3 halfVec = normalize(L + viewDir);
    float shininess = mix(6.0, 26.0, clamp(1.0 - uRoughness, 0.0, 1.0));
    float specPow = pow(max(dot(vNormalWorld, halfVec), 0.0), shininess);
    float specWeight = mix(0.08, 0.72, uMetalness) * mix(0.25, 1.0, clamp(1.0 - uRoughness, 0.0, 1.0));
    // Stylized PS1/Vagrant-Story crown hair sheen powered by smooth transferred normals
    float hairBand = 0.0;
    if (uIsHair > 0.5) {
      vec3 upFlow = abs(vNormalWorld.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
      vec3 sideFlow = normalize(cross(upFlow, vNormalWorld));
      vec3 T = normalize(cross(vNormalWorld, sideFlow));
      float tDotH = dot(normalize(T + vNormalWorld * 0.12), halfVec);
      float sinTH = sqrt(max(0.0, 1.0 - tDotH * tDotH));
      float hairGloss = clamp(1.0 - uRoughness, 0.0, 1.0);
      hairBand = pow(sinTH, mix(24.0, 54.0, hairGloss))
        * smoothstep(0.08, 0.55, keyDot) * mix(0.04, 0.11, hairGloss);
    }
    vGouraudSpec = vec3(1.0, 0.97, 0.92) * (specPow * specWeight + hairBand) * uLightIntensity;

    // Smooth vertex light for N64 mode
    vec3 amb = hemiColor * 0.52;
    vVertexLight = (uKeyColor * (keyDot * 0.96 + 0.14) + amb) * uLightIntensity;

    vec4 clipPos = projectionMatrix * mvPos;

    // Sony PS1 GTE fixed-point screen-space vertex snapping (~320x240 half-NDC ~170x128 at default)
    if (uVertexSnap > 0.001 && abs(clipPos.w) > 0.0001) {
      vec2 snapRes = mix(vec2(300.0, 225.0), vec2(96.0, 72.0), clamp(uVertexSnap, 0.0, 1.0));
      vec2 ndc = clipPos.xy / clipPos.w;
      ndc = floor(ndc * snapRes + 0.5) / snapRes;
      if (uJitter > 0.001) {
        float j = sin(uTime * 16.0 + worldPos.x * 31.0 + worldPos.y * 23.0) * (uJitter * 0.006);
        ndc += vec2(j, -j * 0.72);
      }
      clipPos.xy = ndc * clipPos.w;
    }

    // True affine UV pre-multiplication (cancels WebGL perspective-correct interpolation)
    float safeW = max(clipPos.w, 0.08);
    vUv = uv;
    vClipW = safeW;
    vAffineUv = uv * safeW;

    gl_Position = clipPos;
  }
`;

export const CUSTOM_FRAGMENT_SHADER = /* glsl */ `
  // Modes:
  // 1  = toon         (Soft-banded vibrant cartoon shading)
  // 2  = cel          (Razor-sharp fwidth-AA anime cel shading)
  // 3  = unlit        (Pure flat lighting-free albedo)
  // 4  = pixelart     (Screen-space pixel-block quantized shading + Bayer halftone + retro palette)
  // 5  = retro_ps1    (Clip-space vertex snap + affine UV warp + Gouraud/faceted + 4x4 Bayer + 5-bit RGB)
  // 6  = retro_n64    (Smooth Gouraud + 3-point soft low-res texture filtering + warm VI softening)
  // 7  = hand_painted (Directional painterly brushwork + warm sunlit/cool violet ramp + SSS terminator)
  // 8  = clay         (Monochrome warm sculptor clay + cavity curvature AO + studio softbox)
  // 9  = matcap       (View-space spherical MatCap studio ceramic reflection)
  // 10 = outline      (Comic-book ink illustration with angled crosshatching + halftone shadows)
  // 11 = flat         (Crisp low-poly faceted triangle shading)
  // 12 = wireframe    (Clean matte studio core backing technical wireframe overlay)
  uniform int uMode;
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
  uniform vec3 uOutlineColor;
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
  uniform float uAlphaTest;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vNormalView;
  varying vec3 vNormalWorld;
  varying vec3 vViewPos;
  varying vec2 vUv;
  varying vec2 vAffineUv;
  varying float vClipW;
  varying vec3 vWorldPos;
  varying vec3 vVertexLight;
  varying vec3 vGouraudLight;
  varying vec3 vGouraudSpec;
  varying float vFogDepth;
  varying vec3 vVertColor;

  // Exact Sony PS1 GPU 4x4 ordered dithering matrix (nocash PSX-SPX spec: values in [-4, +3])
  float getPs1DitherOffset(vec2 fragCoord) {
    int x = int(mod(floor(fragCoord.x), 4.0));
    int y = int(mod(floor(fragCoord.y), 4.0));
    int idx = y * 4 + x;
    if (idx == 0) return -4.0;
    if (idx == 1) return 0.0;
    if (idx == 2) return -3.0;
    if (idx == 3) return 1.0;
    if (idx == 4) return 2.0;
    if (idx == 5) return -2.0;
    if (idx == 6) return 3.0;
    if (idx == 7) return -1.0;
    if (idx == 8) return -3.0;
    if (idx == 9) return 1.0;
    if (idx == 10) return -4.0;
    if (idx == 11) return 0.0;
    if (idx == 12) return 3.0;
    if (idx == 13) return -1.0;
    if (idx == 14) return 2.0;
    return -2.0;
  }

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

  float fbmBrush(vec2 p) {
    float v = 0.0;
    float amp = 0.56;
    for (int i = 0; i < 3; i++) {
      v += valueNoise2D(p) * amp;
      p = vec2(p.x * 2.04 + 3.1, p.y * 1.92 - 2.4);
      amp *= 0.48;
    }
    return v;
  }

  // N64 RDP 3-point barycentric bilinear low-res texture filtering
  vec4 sampleN64ThreePoint(sampler2D texSampler, vec2 uv, float texRes) {
    vec2 tc = uv * texRes - 0.5;
    vec2 base = floor(tc);
    vec2 f = fract(tc);
    vec2 inv = vec2(1.0 / texRes);
    vec2 uv00 = (base + 0.5) * inv;
    vec2 uv10 = (base + vec2(1.5, 0.5)) * inv;
    vec2 uv01 = (base + vec2(0.5, 1.5)) * inv;
    vec2 uv11 = (base + vec2(1.5, 1.5)) * inv;
    if (f.x + f.y <= 1.0) {
      vec4 c0 = texture2D(texSampler, uv00);
      vec4 c1 = texture2D(texSampler, uv10);
      vec4 c2 = texture2D(texSampler, uv01);
      return c0 + (c1 - c0) * f.x + (c2 - c0) * f.y;
    } else {
      vec4 c0 = texture2D(texSampler, uv11);
      vec4 c1 = texture2D(texSampler, uv01);
      vec4 c2 = texture2D(texSampler, uv10);
      return c0 + (c1 - c0) * (1.0 - f.x) + (c2 - c0) * (1.0 - f.y);
    }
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

  // Stylized Dual-Lobe Kajiya-Kay / Scheuermann Angel-Ring anisotropic hair sheen
  vec3 computeHairSheen(
    vec3 N,
    vec3 H,
    vec2 uv,
    vec3 albedo,
    vec3 keyColor,
    float roughness,
    float specParam,
    float ndlRaw,
    bool hardCel
  ) {
    vec3 upFlow = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
    vec3 sideFlow = normalize(cross(upFlow, N));
    vec3 T = normalize(cross(N, sideFlow));
    float strandShift = (valueNoise2D(vec2(uv.x * 18.0, uv.y * 5.0)) - 0.5) * 0.24;

    // Dual-lobe shifted tangents: primary warm lobe + sharper crown angel-ring
    vec3 T1 = normalize(T + N * (-0.08 + strandShift * 0.85));
    vec3 T2 = normalize(T + N * (0.14 + strandShift * 1.15));
    float sinTH1 = sqrt(max(0.0, 1.0 - dot(T1, H) * dot(T1, H)));
    float sinTH2 = sqrt(max(0.0, 1.0 - dot(T2, H) * dot(T2, H)));

    float glossy = clamp(1.0 - roughness * 0.82, 0.14, 1.0);
    float lightGate = smoothstep(-0.08, 0.42, ndlRaw);
    float vertAoGate = smoothstep(0.08, 0.55, dot(vVertColor, vec3(0.3, 0.59, 0.11)));
    vec3 primaryTint = mix(keyColor, albedo * 1.45 + vec3(0.18), 0.52);
    vec3 ringTint = mix(keyColor, vec3(1.0, 0.98, 0.94), 0.42);

    if (hardCel) {
      float edge = max(0.008, fwidth(sinTH2) * 1.45);
      float thresh = 0.922 - glossy * 0.048;
      float band = smoothstep(thresh - edge, thresh + edge, sinTH2);
      float subBand = smoothstep(0.84 - edge, 0.84 + edge, sinTH1) * 0.22;
      float energy = specParam * glossy * lightGate * mix(0.45, 1.0, vertAoGate);
      return (ringTint * band * 0.58 + primaryTint * subBand) * energy;
    }

    float expPrimary = mix(12.0, 30.0, glossy);
    float expSecondary = mix(36.0, 96.0, glossy);
    float primaryBand = pow(sinTH1, expPrimary);
    float secondaryBand = pow(sinTH2, expSecondary);
    float energy = specParam * glossy * lightGate * mix(0.45, 1.0, vertAoGate);
    return (primaryTint * primaryBand * 0.28 + ringTint * secondaryBand * 0.44) * energy;
  }

  void main() {
    vec2 sampleUv = vUv;

    // Pixel Art screen-space pixel block coordinates
    float pxSize = max(2.0, floor(760.0 / max(48.0, uVirtualRes)));
    vec2 pixelBlock = floor(gl_FragCoord.xy / pxSize);
    vec2 pixelCenterOffset = (pixelBlock + 0.5) * pxSize - gl_FragCoord.xy;

    if (uMode == 5 && uAffineWarp > 0.001) {
      vec2 affineUv = vAffineUv / max(vClipW, 0.001);
      sampleUv = mix(vUv, affineUv, clamp(uAffineWarp, 0.0, 1.0));
    } else if (uMode == 4) {
      vec2 snappedUv = vUv + dFdx(vUv) * pixelCenterOffset.x + dFdy(vUv) * pixelCenterOffset.y;
      float vr = max(32.0, uVirtualRes * 0.65);
      sampleUv = floor(snappedUv * vr + 0.5) / vr;
    }

    vec4 tex = uMode == 6 && uHasMap > 0.5
      ? sampleN64ThreePoint(uMap, sampleUv, 64.0)
      : texture2D(uMap, sampleUv);

    // Edge-on grazing dissolve for alpha-tested hair cards
    float hairEdgeFade = 1.0;
    if (uIsHair > 0.5 && uAlphaTest > 0.001) {
      vec3 hairViewDir = normalize(cameraPosition - vWorldPos);
      hairEdgeFade = smoothstep(0.0, 0.24, abs(dot(normalize(vNormalWorld), hairViewDir)));
    }
    if (uAlphaTest > 0.001 && tex.a * hairEdgeFade < uAlphaTest) discard;

    vec3 albedo = mix(uColor, uColor * tex.rgb, uHasMap) * vVertColor;

    // =========================================================================
    // MODE 5: RETRO PS1 (Exact PropCraft pipeline: Gouraud + affine UVs +
    // depth-cueing fog + nocash PSX-SPX 4x4 dither matrix + 5-bit RGB555)
    // =========================================================================
    if (uMode == 5) {
      vec3 ps1Spec = uIsHair > 0.5
        ? vGouraudSpec * (albedo * 2.1 + vec3(0.14))
        : vGouraudSpec;
      vec3 litLinear = albedo * vGouraudLight + ps1Spec;
      float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
      vec3 foggedLinear = mix(litLinear, uFogColor, fogFactor);
      vec3 srgb = pow(clamp(foggedLinear, 0.0, 1.0), vec3(1.0 / 2.2));
      srgb = adjustSrgbColor(srgb);
      float ditherScale = clamp(uDithering / 0.85, 0.0, 1.5);
      float dither = getPs1DitherOffset(gl_FragCoord.xy) * ditherScale;
      vec3 dithered8 = clamp(srgb * 255.0 + vec3(dither), 0.0, 255.0);
      vec3 rgb555 = floor(dithered8 / 8.0) / 31.0;
      if (uGrain > 0.005) {
        float g = (hash12(gl_FragCoord.xy) - 0.5) * uGrain * 0.09;
        rgb555 = clamp(rgb555 + g, 0.0, 1.0);
      }
      gl_FragColor = vec4(rgb555, uOpacity * tex.a * hairEdgeFade);
      return;
    }

    float faceSign = gl_FrontFacing ? 1.0 : -1.0;
    vec3 N = normalize(vNormalWorld) * faceSign;
    vec3 Nv = normalize(vNormalView) * faceSign;

    // Optional procedural bump relief for smooth stylized modes
    if (
      uHasBump > 0.5 &&
      uIsSkin < 0.5 &&
      (uMode == 1 || uMode == 2 || uMode == 7 || uMode == 10)
    ) {
      const float eps = 1.0 / 256.0;
      float hCenter = texture2D(uBumpMap, sampleUv).r;
      float dHdU = texture2D(uBumpMap, sampleUv + vec2(eps, 0.0)).r - hCenter;
      float dHdV = texture2D(uBumpMap, sampleUv + vec2(0.0, eps)).r - hCenter;
      vec3 tangentU = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-4, 0.0, 0.0));
      vec3 tangentV = normalize(cross(N, tangentU));
      N = normalize(N - (tangentU * dHdU + tangentV * dHdV) * (uBumpScale * 16.0));
    }

    vec3 L = normalize(uLightDir);
    vec3 V = normalize(vViewPos);
    vec3 Vw = normalize(cameraPosition - vWorldPos);
    vec3 H = normalize(L + Vw);

    float ndlRaw = dot(N, L);
    float halfLambert = ndlRaw * 0.5 + 0.5;
    float hemiT = N.y * 0.5 + 0.5;
    vec3 hemiEnv = mix(uFillGroundColor, uFillSkyColor, hemiT);

    float heightAO = smoothstep(-0.12, 0.92, vWorldPos.y) * 0.20 + 0.80;
    float normAO = clamp(N.y * 0.30 + 0.76, 0.40, 1.0);
    float ao = mix(1.0, normAO * heightAO, uAoStrength);

    float fresnel = pow(1.0 - max(dot(Nv, V), 0.0), 3.0);
    float specExp = uIsHair > 0.5
      ? mix(64.0, 20.0, clamp(uRoughness, 0.0, 1.0))
      : mix(44.0, 10.0, clamp(uRoughness, 0.0, 1.0));
    float specRaw = pow(max(dot(N, H), 0.0), specExp);
    float metalBoost = 1.0 + uMetalness * 1.45;

    vec3 linearCol = albedo;
    bool skipToneMap = false;

    if (uMode == 3) {
      // =========================================================================
      // MODE 3: UNLIT / COR PURA (100% pure flat albedo, zero shading)
      // =========================================================================
      linearCol = albedo;
      skipToneMap = true;
    } else if (uMode == 1) {
      // =========================================================================
      // MODE 1: TOON ESTILIZADO (Soft-banded warm/cool cartoon look)
      // =========================================================================
      float steps = max(2.0, floor(uShadowSteps + 0.5));
      float scaled = clamp(halfLambert * steps, 0.0, steps - 0.001);
      float bandIdx = floor(scaled);
      float bandFrac = fract(scaled);
      float band = (bandIdx + smoothstep(0.68, 1.0, bandFrac)) / (steps - 1.0);

      vec3 shadowShift = mix(vec3(0.42, 0.48, 0.68), vec3(0.68, 0.44, 0.42), uIsSkin);
      vec3 shadowCol = albedo * shadowShift * (0.68 + hemiEnv * 0.46);
      vec3 litCol = albedo * (uKeyColor * (0.94 + 0.26 * uLightIntensity) + hemiEnv * 0.18);

      vec3 specCol = uIsHair > 0.5
        ? computeHairSheen(N, H, sampleUv, albedo, uKeyColor, uRoughness, uSpecular, ndlRaw, false)
        : mix(uKeyColor, albedo * 1.3 + vec3(0.32), uMetalness)
          * smoothstep(0.50, 0.68, specRaw) * uSpecular * metalBoost * (1.0 - uRoughness * 0.55)
          * (uIsSkin > 0.5 ? 0.35 : 0.72);

      float rimGate = smoothstep(-0.18, 0.55, ndlRaw + 0.35);
      vec3 rimCol = uRimColor * smoothstep(0.38, 0.72, fresnel) * rimGate * 0.26;

      linearCol = mix(shadowCol, litCol, clamp(band, 0.0, 1.0)) * ao + specCol + rimCol;
    } else if (uMode == 2) {
      // =========================================================================
      // MODE 2: CEL SHADING ANIME (Razor-sharp fwidth-AA anime shadow bands)
      // =========================================================================
      float steps = max(2.0, min(4.0, floor(uShadowSteps + 0.5)));
      float fw = max(0.004, fwidth(ndlRaw) * 1.4);

      // Primary sharp anime key cutoff + crisp deep-core shadow band
      float mainCut = smoothstep(0.06 - fw, 0.06 + fw, ndlRaw);
      float deepCut = smoothstep(-0.34 - fw, -0.34 + fw, ndlRaw);
      float highCut = steps >= 3.0 ? smoothstep(0.56 - fw, 0.56 + fw, ndlRaw) : 0.0;

      vec3 deepShadow = albedo * mix(vec3(0.28, 0.30, 0.50), vec3(0.54, 0.32, 0.35), uIsSkin);
      vec3 midShadow = albedo * mix(vec3(0.50, 0.50, 0.68), vec3(0.76, 0.50, 0.48), uIsSkin);
      vec3 baseLit = albedo * (uKeyColor * (0.98 + 0.22 * uLightIntensity));
      vec3 brightLit = baseLit * 1.16 + vec3(0.02);

      vec3 celBase = mix(deepShadow, midShadow, deepCut);
      celBase = mix(celBase, baseLit, mainCut);
      celBase = mix(celBase, brightLit, highCut * 0.7);

      // Razor-edged graphic specular cutout / anime angel-ring
      vec3 specCol;
      if (uIsHair > 0.5) {
        specCol = computeHairSheen(N, H, sampleUv, albedo, uKeyColor, uRoughness, uSpecular, ndlRaw, true);
      } else {
        float specFw = max(0.006, fwidth(specRaw) * 1.5);
        float specCut = smoothstep(0.64 - specFw, 0.64 + specFw, specRaw);
        float specGain = uSpecular * metalBoost * (1.0 - uRoughness * 0.5) * (uIsSkin > 0.5 ? 0.38 : 0.82);
        specCol = mix(vec3(1.0), albedo * 1.4 + vec3(0.35), uMetalness) * specCut * specGain;
      }

      // Sharp anime silhouette rim strip
      float rimFw = max(0.01, fwidth(fresnel) * 1.5);
      float rimStrip = smoothstep(0.54 - rimFw, 0.54 + rimFw, fresnel) * mainCut;
      vec3 rimCol = mix(uRimColor, vec3(1.0), 0.35) * rimStrip * 0.42;

      linearCol = celBase * mix(1.0, ao, 0.55) + specCol + rimCol;
    } else if (uMode == 4) {
      // =========================================================================
      // MODE 4: PIXEL ART (True screen-space chunky pixel blocks + Bayer halftone)
      // =========================================================================
      vec3 snapN = normalize(N + dFdx(N) * pixelCenterOffset.x + dFdy(N) * pixelCenterOffset.y);
      vec3 snapNv = normalize(Nv + dFdx(Nv) * pixelCenterOffset.x + dFdy(Nv) * pixelCenterOffset.y);
      float snapNdl = dot(snapN, L);
      float snapHL = snapNdl * 0.5 + 0.5;

      float steps = max(3.0, min(6.0, floor(uShadowSteps + 0.5)));
      float d = bayer4(pixelBlock) - 0.5;
      float ditherSpread = max(0.28, uDithering) * 0.46;
      float q = floor(clamp(snapHL + d * ditherSpread, 0.0, 0.999) * steps) / (steps - 1.0);

      vec3 shadowTint = albedo * mix(vec3(0.28, 0.32, 0.52), vec3(0.56, 0.34, 0.34), uIsSkin);
      vec3 litCol = albedo * uKeyColor * (1.04 + 0.24 * uLightIntensity);
      vec3 pxBase = mix(shadowTint, litCol, q);

      // Blocky pixel highlight & crisp 1-block rim accent
      float snapSpec = pow(max(dot(snapN, H), 0.0), 24.0);
      float pxSpec = step(0.68, snapSpec) * uSpecular * 0.45;
      float pxRim = step(0.62, pow(1.0 - max(dot(snapNv, V), 0.0), 2.8)) * step(0.05, snapNdl) * 0.28;

      linearCol = pxBase * mix(1.0, ao, 0.5) + uKeyColor * pxSpec + uRimColor * pxRim;
    } else if (uMode == 6) {
      // =========================================================================
      // MODE 6: RETRO N64 (Smooth Gouraud vertex lighting + soft VI blur warmth)
      // =========================================================================
      vec3 smoothGouraud = mix(vVertexLight, vec3(0.88, 0.87, 0.84) * uLightIntensity, 0.18);
      // Warm N64 VI slight contrast lift and atmospheric sky depth
      float depthFog = clamp((length(vViewPos) - 3.6) * 0.06, 0.0, 0.18);
      vec3 n64Col = albedo * smoothGouraud * vec3(1.04, 1.01, 0.95) * mix(1.0, ao, 0.42);
      linearCol = mix(n64Col, uFillSkyColor * 0.72, depthFog);
    } else if (uMode == 7) {
      // =========================================================================
      // MODE 7: HAND PAINTED (Visible painterly strokes + warm/cool color ramp + SSS)
      // =========================================================================
      // Anisotropic directional brushstroke noise across world/UV space
      vec2 strokeUv = vec2(vWorldPos.x * 16.0 + vWorldPos.z * 11.0, vWorldPos.y * 28.0);
      float brush1 = fbmBrush(strokeUv);
      float brush2 = fbmBrush(vec2(vUv.x * 18.0 + 4.2, vUv.y * 32.0));
      float painterNoise = ((brush1 * 0.62 + brush2 * 0.38) - 0.5);
      float strokeStrength = uIsSkin > 0.5 ? 0.12 : (uIsHair > 0.5 ? 0.20 : 0.24);

      // Top-down warm-to-cool artistic gradient (classic Arcane / stylized illustration)
      float verticalGrad = smoothstep(0.05, 1.68, vWorldPos.y);
      float wrapDiff = clamp((ndlRaw + 0.34) / 1.34 + painterNoise * strokeStrength, 0.0, 1.0);
      float paintedT = smoothstep(0.08, 0.92, wrapDiff);

      // Painterly chromatic hue shift: rich violet-teal shadows -> sunlit golden highlights
      vec3 coolShadow = albedo * mix(vec3(0.32, 0.38, 0.62), vec3(0.60, 0.36, 0.38), uIsSkin) * (0.68 + hemiEnv * 0.45);
      vec3 midTone = albedo * mix(vec3(0.88, 0.88, 0.94), vec3(1.03, 0.97, 0.94), verticalGrad);
      vec3 warmLight = albedo * (uKeyColor * vec3(1.08, 1.01, 0.90)) * (0.98 + 0.28 * uLightIntensity);

      // Warm subsurface scatter band along terminator
      float sssBand = exp(-pow((ndlRaw - 0.05) * 3.6, 2.0));
      vec3 sssTint = mix(vec3(0.30, 0.14, 0.08), vec3(0.55, 0.18, 0.10), uIsSkin);
      vec3 sssCol = albedo * sssTint * sssBand * 0.85;

      // Subtle dry-brush value modulation baked into albedo
      float pigmentVar = 1.0 + painterNoise * (uIsSkin > 0.5 ? 0.07 : 0.14);
      vec3 paintedBody = mix(coolShadow, midTone, smoothstep(0.0, 0.55, paintedT));
      paintedBody = mix(paintedBody, warmLight, smoothstep(0.42, 1.0, paintedT)) * pigmentVar;

      vec3 specTerm = uIsHair > 0.5
        ? computeHairSheen(N, H, sampleUv, albedo, uKeyColor, uRoughness, uSpecular, ndlRaw, false)
        : uKeyColor * pow(max(dot(N, H), 0.0), mix(28.0, 10.0, uRoughness))
          * uSpecular * metalBoost * (uIsSkin > 0.5 ? 0.26 : 0.52);

      vec3 rimCol = mix(uRimColor, vec3(1.0, 0.94, 0.82), 0.35) * fresnel * (0.16 + 0.18 * halfLambert);
      linearCol = paintedBody * ao + sssCol + specTerm + rimCol;
    } else if (uMode == 8) {
      // =========================================================================
      // MODE 8: CLAY / ESCULTURA (Monochrome warm alabaster sculptor clay + cavity)
      // =========================================================================
      // Pure warm studio clay overriding all surface colors so form/anatomy shine
      vec3 clayWarm = vec3(0.70, 0.63, 0.56);
      vec3 clayShadow = vec3(0.28, 0.25, 0.24);
      float wrap = clamp((ndlRaw + 0.28) / 1.28, 0.0, 1.0);
      // Screen-space normal curvature highlights crevices & sharp folds like real clay
      float curv = clamp(length(fwidth(N)) * 2.2, 0.0, 0.42);
      float clayAo = clamp(ao * (1.0 - curv * 0.45), 0.42, 1.0);
      vec3 studioLit = mix(clayShadow, clayWarm, wrap) * (uKeyColor * 0.86 * uLightIntensity + hemiEnv * 0.36);
      float matteSheen = pow(max(dot(N, H), 0.0), 16.0) * 0.11;
      float edgeRim = fresnel * 0.22;
      linearCol = studioLit * clayAo + vec3(matteSheen + edgeRim * 0.95);
    } else if (uMode == 9) {
      // =========================================================================
      // MODE 9: MATCAP ESCULTURA (Pure spherical view-space MatCap reflection)
      // =========================================================================
      vec2 mUv = clamp(Nv.xy * 0.49 + 0.5, vec2(0.01), vec2(0.99));
      vec3 mc = texture2D(uMatCap, mUv).rgb;
      // Subtle 18% tint from character albedo keeps identity while showcasing true MatCap luster
      vec3 subtleTint = mix(vec3(1.0), normalize(albedo + vec3(0.32)) * 1.48, 0.18);
      linearCol = mc * subtleTint * (0.76 + 0.26 * uLightIntensity) * mix(1.0, ao, 0.55);
    } else if (uMode == 10) {
      // =========================================================================
      // MODE 10: QUADRINHOS / INK (High-contrast comic shading + angled crosshatching)
      // =========================================================================
      float fw = max(0.005, fwidth(ndlRaw) * 1.4);
      float litBand = smoothstep(0.14 - fw, 0.14 + fw, ndlRaw);
      float midBand = smoothstep(-0.22 - fw, -0.22 + fw, ndlRaw);

      // Angled comic pen crosshatching in screen space
      vec2 sc = gl_FragCoord.xy;
      float diag1 = sin((sc.x + sc.y) * 1.08);
      float diag2 = sin((sc.x - sc.y) * 1.08);
      float hatch1 = smoothstep(0.38, 0.62, diag1);
      float hatch2 = smoothstep(0.46, 0.68, diag2);

      // Halftone dot screen right along the mid-shadow transition
      vec2 cell = fract(sc / 5.5) - 0.5;
      float dotMask = step(0.30, length(cell));

      vec3 paperLit = albedo * (uKeyColor * (1.04 + 0.22 * uLightIntensity));
      vec3 midToneCol = albedo * mix(vec3(0.62, 0.62, 0.72), vec3(0.80, 0.58, 0.54), uIsSkin);
      vec3 inkShadow = mix(albedo * 0.26, uOutlineColor, 0.52);

      // Apply single-hatch to mid shadow, cross-hatch to deep shadow
      vec3 hatchedMid = mix(inkShadow, midToneCol, mix(0.35, 1.0, hatch1 * dotMask));
      vec3 hatchedDeep = mix(uOutlineColor, inkShadow, hatch1 * hatch2 * 0.65);

      vec3 comicCol = mix(hatchedDeep, hatchedMid, midBand);
      comicCol = mix(comicCol, paperLit, litBand);

      // Sharp comic white highlight flash
      float specCut = smoothstep(0.68, 0.74, specRaw) * uSpecular * (uIsSkin > 0.5 ? 0.35 : 0.85);
      linearCol = comicCol * mix(1.0, ao, 0.45) + vec3(specCut);
    } else if (uMode == 11) {
      // =========================================================================
      // MODE 11: LOW POLY FACETADO (True crisp geometric triangle faces)
      // =========================================================================
      vec3 faceN = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
      float fNdl = dot(faceN, L);
      float fWrap = clamp((fNdl + 0.16) / 1.16, 0.0, 1.0);
      float fHemi = faceN.y * 0.5 + 0.5;
      vec3 fEnv = mix(uFillGroundColor, uFillSkyColor, fHemi);

      vec3 facetShadow = albedo * (0.34 + fEnv * 0.44);
      vec3 facetLit = albedo * (uKeyColor * (0.94 + 0.28 * uLightIntensity) + fEnv * 0.14);
      float facetSpec = pow(max(dot(faceN, H), 0.0), mix(34.0, 12.0, uRoughness))
        * uSpecular * metalBoost * (1.0 - uRoughness * 0.55) * 0.48;

      linearCol = mix(facetShadow, facetLit, fWrap) * ao + uKeyColor * facetSpec;
    } else if (uMode == 12) {
      // =========================================================================
      // MODE 12: MALHA / WIREFRAME CORE (Opaque matte studio core behind edges)
      // =========================================================================
      vec3 coreBase = mix(vec3(0.84, 0.87, 0.90), albedo, 0.16);
      float wrap = clamp((ndlRaw + 0.35) / 1.35, 0.0, 1.0);
      linearCol = coreBase * (0.48 + wrap * 0.52) * mix(1.0, ao, 0.45);
    }

    // Tone map linear -> sRGB (Unlit uses direct sRGB albedo for true color accuracy)
    vec3 srgbCol = skipToneMap
      ? linearToSrgb(clamp(linearCol, 0.0, 1.0))
      : linearToSrgb(acesToneMap(linearCol));
    srgbCol = adjustSrgbColor(srgbCol);

    // Authentic Bayer dithering & palette quantization (Pixel Art / N64 / custom)
    if (uMode == 4) {
      // Pixel Art crisp palette posterization aligned to pixel blocks
      float levels = uPosterize >= 2.0 ? clamp(uPosterize, 3.0, 16.0) : 10.0;
      srgbCol = floor(clamp(srgbCol, 0.0, 1.0) * levels + 0.5) / levels;
    } else if (uMode == 6) {
      // N64 gentle 16-bit precision quantization
      float levels = 24.0;
      float d = (bayer4(gl_FragCoord.xy) - 0.5) * 0.03;
      srgbCol = floor(clamp(srgbCol + d, 0.0, 1.0) * levels + 0.5) / levels;
    } else if (uPosterize >= 2.0) {
      float d = (bayer4(gl_FragCoord.xy) - 0.5) * uDithering * 0.1;
      srgbCol = floor(clamp(srgbCol + d, 0.0, 1.0) * uPosterize + 0.5) / uPosterize;
    } else if (uDithering > 0.01) {
      float d = (bayer4(gl_FragCoord.xy) - 0.5) * uDithering * 0.08;
      srgbCol = clamp(srgbCol + d, 0.0, 1.0);
    }

    if (uGrain > 0.005) {
      float g = (hash12(gl_FragCoord.xy) - 0.5) * uGrain * 0.09;
      srgbCol = clamp(srgbCol + g, 0.0, 1.0);
    }

    gl_FragColor = vec4(srgbCol, uOpacity * tex.a * hairEdgeFade);
  }
`;
