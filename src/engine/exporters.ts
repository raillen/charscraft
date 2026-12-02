import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CharacterConfig, ExportOptions } from '../types/character';
import { GENERATOR_VERSION } from '../core/prng';
import { BodyMetrics, HumanoidRig, buildExportAnimationClips, getExtraArmOutward } from './rigSystem';
import { getPoseCollisionSettings } from './anatomy/poseCollision';
import { MaterialSpec } from './shaderSystem';
import { generateFacialAtlasCanvas } from './textureGenerator';
import { disposeClonedMaterials } from './dispose';
import {
  DynamicBakeSummary,
  bakeDynamicClothIntoExportClips,
} from './collision/dynamicSolver';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Clones the character scene into an export-safe standard PBR representation,
 * stripping viewport-only outlines, diagnostic overlays, and helpers, unwrapping
 * any temporary Clay inspection materials, converting custom GLSL ShaderMaterials
 * into compatible MeshStandardMaterials (preserving textures/colors), preserving
 * SkinnedMesh bindings via SkeletonUtils.clone, and applying scale / mesh merging /
 * material consolidation.
 */
export function prepareExportScene(
  root: THREE.Group,
  options: ExportOptions
): { scene: THREE.Group; convertedCustomShaders: boolean } {
  root.updateMatrixWorld(true);

  // THREE.SkeletonHelper cannot be cloned via Object3D.clone() (new this.constructor() passes undefined).
  // Temporarily detach any SkeletonHelpers and diagnostic overlays before SkeletonUtils.clone()
  // and re-attach immediately after. Also temporarily restore pure rest vertices on dynamic cloth
  // SkinnedMeshes so exported base geometry never carries a single live viewport pose offset.
  const detachedHelpers: Array<{ helper: THREE.Object3D; parent: THREE.Object3D }> = [];
  const savedLiveClothPositions: Array<{ attr: THREE.BufferAttribute; liveCopy: Float32Array }> = [];
  const clothMetaByName = new Map<string, { hipY: number }>();

  root.traverse((obj) => {
    if ((obj instanceof THREE.SkeletonHelper || obj.userData.isDiagnosticOverlay) && obj.parent) {
      detachedHelpers.push({ helper: obj, parent: obj.parent });
      return;
    }
    if (obj instanceof THREE.SkinnedMesh && !obj.userData.isOutline) {
      const rest = obj.userData.dynamicClothRest as Float32Array | undefined;
      const posAttr = obj.geometry.attributes.position as THREE.BufferAttribute | undefined;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const clothMat = mats.find(
        (m) =>
          m?.userData?.clothLegCollision ||
          (m?.userData?.originalMaterial as THREE.Material | undefined)?.userData?.clothLegCollision
      );
      if (clothMat || obj.userData.clothLegCollision) {
        const realMat = (clothMat?.userData?.originalMaterial as THREE.Material | undefined) ?? clothMat;
        const hipY =
          typeof realMat?.userData?.clothCollisionHipY === 'number'
            ? realMat.userData.clothCollisionHipY
            : typeof obj.userData.clothCollisionHipY === 'number'
              ? obj.userData.clothCollisionHipY
              : NaN;
        if (obj.name) clothMetaByName.set(obj.name, { hipY });
      }
      if (rest && posAttr && rest.length === posAttr.array.length && options.format !== 'obj') {
        const liveCopy = new Float32Array(posAttr.array);
        (posAttr.array as Float32Array).set(rest);
        posAttr.needsUpdate = true;
        savedLiveClothPositions.push({ attr: posAttr, liveCopy });
      }
    }
  });
  for (const item of detachedHelpers) {
    item.parent.remove(item.helper);
  }

  let clone: THREE.Group;
  try {
    clone = SkeletonUtils.clone(root) as THREE.Group;
  } finally {
    for (const item of detachedHelpers) {
      item.parent.add(item.helper);
    }
    for (const saved of savedLiveClothPositions) {
      (saved.attr.array as Float32Array).set(saved.liveCopy);
      saved.attr.needsUpdate = true;
    }
  }
  clone.updateMatrixWorld(true);

  let convertedCustomShaders = false;
  const toRemove: THREE.Object3D[] = [];
  const consolidatedMaterialCache = new Map<string, THREE.MeshStandardMaterial>();

  clone.traverse((obj) => {
    if (
      obj instanceof THREE.SkeletonHelper ||
      obj.userData.isOutline ||
      obj.userData.isDiagnosticOverlay
    ) {
      toRemove.push(obj);
      return;
    }

    if (obj instanceof THREE.SkinnedMesh && obj.name && clothMetaByName.has(obj.name)) {
      obj.userData.clothLegCollision = true;
      obj.userData.clothCollisionHipY = clothMetaByName.get(obj.name)!.hipY;
    }

    if (obj instanceof THREE.Mesh) {
      const convertMat = (rawMaterial: THREE.Material): THREE.Material => {
        // Never leak temporary Clay diagnostic override materials into 3D exports
        const m =
          rawMaterial.userData?.isClayOverride && rawMaterial.userData?.originalMaterial
            ? (rawMaterial.userData.originalMaterial as THREE.Material)
            : rawMaterial;

        const spec = m.userData?.spec as MaterialSpec | undefined;
        const isCustom = Boolean(m.userData?.isCustomShader);
        if (isCustom) convertedCustomShaders = true;

        const colorHex = spec?.color ?? '#CCCCCC';
        const map = options.includeTextures ? spec?.map ?? null : null;
        const roughness = spec?.roughness ?? 0.68;
        const metalness = spec?.metalness ?? 0.05;

        const vertexColors = Boolean(spec?.vertexColors);
        const side = spec?.side ?? THREE.FrontSide;

        if (options.consolidateMaterials) {
          const key = `${colorHex}|${map ? map.uuid : 'nomap'}|${roughness}|${metalness}|${vertexColors ? 'vc' : 'novc'}|${side}`;
          const cached = consolidatedMaterialCache.get(key);
          if (cached) return cached;
          const std = new THREE.MeshStandardMaterial({
            color: map ? new THREE.Color('#ffffff') : new THREE.Color(colorHex),
            map,
            roughness,
            metalness,
            vertexColors,
            side,
            transparent: Boolean(spec?.transparent || spec?.isGlass),
            opacity: spec?.opacity ?? 1.0,
          });
          consolidatedMaterialCache.set(key, std);
          return std;
        }

        if (isCustom || !options.includeTextures) {
          return new THREE.MeshStandardMaterial({
            color: map ? new THREE.Color('#ffffff') : new THREE.Color(colorHex),
            map,
            roughness,
            metalness,
            vertexColors,
            side,
            transparent: Boolean(spec?.transparent || spec?.isGlass),
            opacity: spec?.opacity ?? 1.0,
          });
        }
        return m.clone();
      };

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(convertMat);
      } else {
        obj.material = convertMat(obj.material);
      }

      // Optional LOD vertex quantization / simplification for static low/medium LOD exports
      // Preserve skinIndex/skinWeight intact on SkinnedMesh exports
      if (options.optimizeGeometry && options.lodLevel !== 'high' && !(obj instanceof THREE.SkinnedMesh)) {
        const tolerance = options.lodLevel === 'low' ? 0.012 : 0.004;
        const nonIdx = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        const welded = BufferGeometryUtils.mergeVertices(nonIdx, tolerance);
        welded.computeVertexNormals();
        nonIdx.dispose();
        obj.geometry = welded;
      }
    }
  });

  for (const r of toRemove) {
    r.parent?.remove(r);
  }

  // Apply engine-friendly scale factor
  const engineScale =
    options.targetEngine === 'unreal' ? 100 : options.scale;
  clone.scale.setScalar(engineScale);
  clone.updateMatrixWorld(true);

  // If mergeMeshes is selected (and rig is not required), bake into a single static group/mesh
  if (options.mergeMeshes && !options.includeRig) {
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const vTmp = new THREE.Vector3();

    clone.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) {
        const g = obj.geometry.clone();
        if (obj instanceof THREE.SkinnedMesh) {
          obj.skeleton.update();
          const pos = g.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            vTmp.fromBufferAttribute(pos, i);
            obj.applyBoneTransform(i, vTmp);
            pos.setXYZ(i, vTmp.x, vTmp.y, vTmp.z);
          }
          pos.needsUpdate = true;
          g.computeVertexNormals();
        }
        g.applyMatrix4(obj.matrixWorld);
        const nonIndexed = g.index ? g.toNonIndexed() : g;
        if (nonIndexed !== g) {
          g.dispose();
        }
        if (!nonIndexed.attributes.uv) {
          const count = nonIndexed.attributes.position.count;
          nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        }
        // Strip extra attributes so mergeGeometries succeeds cleanly
        for (const attr of Object.keys(nonIndexed.attributes)) {
          if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
            nonIndexed.deleteAttribute(attr);
          }
        }
        geos.push(nonIndexed);
        mats.push(obj.material);
      }
    });
    if (geos.length > 0) {
      const merged = BufferGeometryUtils.mergeGeometries(geos, true);
      if (merged) {
        const container = new THREE.Group();
        container.name = options.fileName || 'PolyForgeCharacter';
        container.add(new THREE.Mesh(merged, mats));
        geos.forEach((g) => g.dispose());
        return { scene: container, convertedCustomShaders };
      }
    }
  }

  // OBJ has no skeleton support: bake any remaining SkinnedMesh into its posed geometry
  if (options.format === 'obj') {
    const vTmp = new THREE.Vector3();
    clone.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        obj.skeleton.update();
        const g = obj.geometry.clone();
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          vTmp.fromBufferAttribute(pos, i);
          obj.applyBoneTransform(i, vTmp);
          pos.setXYZ(i, vTmp.x, vTmp.y, vTmp.z);
        }
        pos.needsUpdate = true;
        g.computeVertexNormals();
        obj.geometry = g;
      }
    });
  }

  return { scene: clone, convertedCustomShaders };
}

export interface ExportResult {
  success: boolean;
  message: string;
  convertedShaders?: boolean;
  dynamicBake?: DynamicBakeSummary;
}

export interface ExportGlbPayload {
  readonly data: ArrayBuffer | Record<string, unknown>;
  readonly convertedCustomShaders: boolean;
  readonly dynamicBake: DynamicBakeSummary;
  readonly animationCount: number;
}

/**
 * Builds an export-ready GLB or glTF payload (including baked dynamic cloth morph
 * targets & synchronized animation tracks) without triggering browser downloads.
 * Reused directly by both exportCharacterAsset and automated GLB round-trip tests.
 */
export async function buildExportGlbPayload(params: {
  rig: HumanoidRig;
  metrics: BodyMetrics;
  config: CharacterConfig;
  options: ExportOptions;
}): Promise<ExportGlbPayload> {
  const { rig, metrics, config, options } = params;
  const { scene: exportScene, convertedCustomShaders } = prepareExportScene(rig.root, options);

  const animations =
    options.includeRig && options.includeAnimations
      ? buildExportAnimationClips(
          rig,
          metrics,
          {
            gripLeft: config.rig.gripLeft,
            gripRight: config.rig.gripRight,
            collision: getPoseCollisionSettings(config, rig),
          },
          config.body.posture,
          getExtraArmOutward(config)
        )
      : [];

  const dynamicBake =
    options.includeRig && options.includeAnimations
      ? bakeDynamicClothIntoExportClips(exportScene, metrics, animations, config)
      : { bakedMeshes: 0, totalMorphTargets: 0, updatedClips: 0 };

  const exporter = new GLTFExporter();
  const binary = options.format === 'glb';

  return new Promise<ExportGlbPayload>((resolve, reject) => {
    exporter.parse(
      exportScene,
      (result) => {
        disposeClonedMaterials(exportScene);
        resolve({
          data: result as ArrayBuffer | Record<string, unknown>,
          convertedCustomShaders,
          dynamicBake,
          animationCount: animations.length,
        });
      },
      (err) => {
        disposeClonedMaterials(exportScene);
        reject(err);
      },
      {
        binary,
        animations,
        onlyVisible: true,
      }
    );
  });
}

export async function exportCharacterAsset(params: {
  rig: HumanoidRig;
  metrics: BodyMetrics;
  config: CharacterConfig;
  options: ExportOptions;
  capturePng: (transparent: boolean, resolution: number) => Promise<Blob | null>;
}): Promise<ExportResult> {
  const { rig, metrics, config, options, capturePng } = params;
  const safeBase = (options.fileName || config.seed || 'polyforge-character')
    .replace(/[^a-zA-Z0-9_-]/g, '_');

  if (options.format === 'json') {
    const payload = {
      schema: 'polyforge-character-v1',
      generatorVersion: GENERATOR_VERSION,
      exportedAt: new Date().toISOString(),
      seed: config.seed,
      config,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${safeBase}.json`);
    return { success: true, message: `Parâmetros e seed exportados como ${safeBase}.json.` };
  }

  if (options.format === 'atlas') {
    const canvas = generateFacialAtlasCanvas(config.eyes.eyeColor, config.eyes.eyebrowColor);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return { success: false, message: 'Falha ao gerar textura PNG do atlas facial.' };
    triggerDownload(blob, `${safeBase}_facial_atlas.png`);
    return { success: true, message: `Atlas facial 1024×1024 exportado como ${safeBase}_facial_atlas.png.` };
  }

  if (options.format === 'png') {
    const blob = await capturePng(options.pngTransparent, options.pngResolution);
    if (!blob) return { success: false, message: 'Não foi possível capturar a imagem da viewport.' };
    triggerDownload(blob, `${safeBase}.png`);
    return { success: true, message: `Screenshot PNG exportado como ${safeBase}.png.` };
  }

  if (options.format === 'obj') {
    const { scene: exportScene, convertedCustomShaders } = prepareExportScene(rig.root, options);
    const exporter = new OBJExporter();
    const objText = exporter.parse(exportScene);
    disposeClonedMaterials(exportScene);
    const blob = new Blob([objText], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, `${safeBase}.obj`);
    return {
      success: true,
      convertedShaders: convertedCustomShaders,
      message: `Malha OBJ exportada como ${safeBase}.obj.`,
    };
  }

  // GLB or GLTF (with dynamic cloth collision morph bake)
  try {
    const payload = await buildExportGlbPayload({ rig, metrics, config, options });
    const binary = options.format === 'glb';
    if (binary && payload.data instanceof ArrayBuffer) {
      const blob = new Blob([payload.data], { type: 'model/gltf-binary' });
      triggerDownload(blob, `${safeBase}.glb`);
    } else {
      const json = JSON.stringify(payload.data, null, 2);
      const blob = new Blob([json], { type: 'model/gltf+json' });
      triggerDownload(blob, `${safeBase}.gltf`);
    }
    const bakeNote =
      payload.dynamicBake.totalMorphTargets > 0
        ? ` (${payload.dynamicBake.totalMorphTargets} alvos dinâmicos de tecido gravados)`
        : '';
    return {
      success: true,
      convertedShaders: payload.convertedCustomShaders,
      dynamicBake: payload.dynamicBake,
      message: `Asset 3D exportado como ${safeBase}.${options.format}${bakeNote}${
        payload.convertedCustomShaders
          ? ' (shaders customizados convertidos para PBR padrão compatível).'
          : '.'
      }`,
    };
  } catch (err) {
    return {
      success: false,
      message: `Erro na exportação ${options.format.toUpperCase()}: ${String(err)}`,
    };
  }
}
