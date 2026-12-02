import { resolveHeadCenterY } from '../core/headProfiles';
import * as THREE from 'three';
import { CharacterConfig } from '../types/character';
import { BodyMetrics, computeBodyMetrics } from './anatomy/bodyMetrics';
import { FaceLandmarks, computeFaceLandmarks } from './anatomy/landmarks';
import {
  AnatomicalReferenceSurface,
  buildAnatomicalReferenceSurface,
} from './anatomy/referenceSurface';
import {
  HumanoidRig,
  captureRigPose,
  createHumanoidRig,
  resetRigToRestPose,
  restoreRigPose,
} from './rigSystem';
import {
  DEFAULT_SCENE_LIGHT_STATE,
  MaterialSpec,
  SceneLightState,
  buildSmoothOutlineGeometry,
  createOutlineMaterial,
  createStyledMaterial,
  createWireframeOverlayMaterial,
  updateShaderUniformsOnTree,
} from './shaderSystem';
import { disposeObject3D } from './dispose';
import { attachClothLegCollision } from './garments/clothCollision';
import { ModuleBuildContext, ModuleSlot } from './builders/context';
import { buildBody } from './builders/body';
import { buildHead } from './builders/head';
import { buildHair } from './builders/hair';
import { buildTop } from './builders/top';
import { buildBottom } from './builders/bottom';
import { buildFootwear } from './builders/footwear';
import { AccessoryBuildContext } from './builders/accessories/context';
import { buildHeadwear } from './builders/accessories/headwear';
import { buildEyewear } from './builders/accessories/eyewear';
import { buildFacewear } from './builders/accessories/facewear';
import { buildEarrings } from './builders/accessories/earrings';
import { buildNeckwear } from './builders/accessories/neckwear';
import { buildBack } from './builders/accessories/back';
import { buildBelt } from './builders/accessories/belt';
import { buildHands } from './builders/accessories/hands';

export { computeBodyMetrics } from './anatomy/bodyMetrics';
export { computeFaceLandmarks } from './anatomy/landmarks';
function disposeGroup(group: THREE.Object3D): void {
  disposeObject3D(group);
}

function addOutlineCloneIfNeeded(
  targetGroup: THREE.Object3D,
  config: CharacterConfig,
  thicknessScale = 1.0,
  wireframeGlobal = false
): void {
  const wantWireframeOverlay = wireframeGlobal;

  if (wantWireframeOverlay) {
    const wireColor = '#1E293B';
    const wireMat = createWireframeOverlayMaterial(wireColor);
    const meshes: THREE.Mesh[] = [];
    const parents = new Map<THREE.Mesh, THREE.Object3D>();
    targetGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.userData.isOutline && !obj.userData.isWireframeOverlay) {
        meshes.push(obj);
        parents.set(obj, obj.parent ?? targetGroup);
      }
    });

    for (const mesh of meshes) {
      if (mesh instanceof THREE.SkinnedMesh) {
        const collisionMaterial = (Array.isArray(mesh.material) ? mesh.material : [mesh.material])
          .find((material) => material.userData.clothCollisionState);
        const collisionState = collisionMaterial?.userData.clothCollisionState;
        const hipY = collisionMaterial?.userData.clothCollisionHipY;
        const matForMesh = collisionState ? wireMat.clone() : wireMat;
        if (collisionState) {
          attachClothLegCollision(matForMesh, collisionState, hipY);
        }
        const overlay = new THREE.SkinnedMesh(mesh.geometry, matForMesh);
        overlay.bind(mesh.skeleton, mesh.bindMatrix.clone());
        overlay.frustumCulled = false;
        overlay.userData.isWireframeOverlay = true;
        overlay.userData.isOutline = true;
        overlay.castShadow = false;
        overlay.receiveShadow = false;
        parents.get(mesh)?.add(overlay);
      } else {
        const overlay = new THREE.Mesh(mesh.geometry, wireMat);
        overlay.userData.isWireframeOverlay = true;
        overlay.userData.isOutline = true;
        overlay.castShadow = false;
        overlay.receiveShadow = false;
        mesh.add(overlay);
      }
    }
  }

  const wantOutline = config.shader.outlineEnabled;
  if (!wantOutline) return;

  const outlineMat = createOutlineMaterial(
    config.shader.outlineThickness * thicknessScale,
    config.shader.outlineColor
  );

  const meshes: THREE.Mesh[] = [];
  const parents = new Map<THREE.Mesh, THREE.Object3D>();
  targetGroup.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh &&
      !obj.userData.isOutline &&
      !obj.userData.isWireframeOverlay &&
      !obj.userData.noOutline
    ) {
      meshes.push(obj);
      parents.set(obj, obj.parent ?? targetGroup);
    }
  });

  for (const mesh of meshes) {
    const smoothGeo = buildSmoothOutlineGeometry(mesh.geometry);
    if (mesh instanceof THREE.SkinnedMesh) {
      const collisionMaterial = (Array.isArray(mesh.material) ? mesh.material : [mesh.material])
        .find((material) => material.userData.clothCollisionState);
      const collisionState = collisionMaterial?.userData.clothCollisionState;
      const hipY = collisionMaterial?.userData.clothCollisionHipY;
      if (collisionState) {
        attachClothLegCollision(outlineMat, collisionState, hipY);
      }
      const outline = new THREE.SkinnedMesh(smoothGeo, outlineMat);
      outline.bind(mesh.skeleton, mesh.bindMatrix.clone());
      outline.frustumCulled = false;
      outline.userData.isOutline = true;
      outline.userData.outlineSource = mesh.uuid;
      outline.castShadow = false;
      outline.receiveShadow = false;
      parents.get(mesh)?.add(outline);
    } else {
      const outline = new THREE.Mesh(smoothGeo, outlineMat);
      outline.userData.isOutline = true;
      outline.userData.outlineSource = mesh.uuid;
      outline.castShadow = false;
      outline.receiveShadow = false;
      mesh.add(outline);
    }
  }
}

export class ModularCharacterAssembly {
  public readonly rig: HumanoidRig;
  public metrics: BodyMetrics;
  public faceLandmarks: FaceLandmarks;
  public referenceSurface: AnatomicalReferenceSurface;
  private slotGroups: Map<ModuleSlot, THREE.Group[]> = new Map();
  private lastSignature: Record<string, string> = {};
  private lastWireframe = false;
  private lightState: SceneLightState = DEFAULT_SCENE_LIGHT_STATE;

  constructor(
    initialConfig: CharacterConfig,
    wireframe = false,
    lightState: SceneLightState = DEFAULT_SCENE_LIGHT_STATE
  ) {
    this.rig = createHumanoidRig();
    this.lightState = lightState;
    this.metrics = computeBodyMetrics(initialConfig);
    this.faceLandmarks = computeFaceLandmarks(initialConfig, this.metrics.headRadius);
    this.referenceSurface = buildAnatomicalReferenceSurface(
      initialConfig,
      this.metrics,
      this.faceLandmarks
    );
    this.lastWireframe = wireframe;
    resetRigToRestPose(this.rig, this.metrics);
    this.rebuildAll(initialConfig, wireframe);
  }

  public setLightState(lightState: SceneLightState, config: CharacterConfig, elapsed = 0): void {
    this.lightState = lightState;
    updateShaderUniformsOnTree(this.rig.root, config.shader, elapsed, lightState);
  }

  private clearSlot(slot: ModuleSlot): void {
    const existing = this.slotGroups.get(slot);
    if (!existing) return;
    for (const grp of existing) {
      grp.parent?.remove(grp);
      disposeGroup(grp);
    }
    this.slotGroups.set(slot, []);
  }

  private registerSlotGroup(slot: ModuleSlot, parent: THREE.Object3D, group: THREE.Group): void {
    const list = this.slotGroups.get(slot) ?? [];
    const groupIndex = list.length;
    group.userData.moduleSlot = slot;
    const basePart =
      typeof group.userData.accessoryPart === 'string'
        ? `accessory:${group.userData.accessoryPart}`
        : group.name || `${slot}_${groupIndex}`;
    let meshIndex = 0;
    group.traverse((object) => {
      if (!object.userData.moduleSlot) {
        object.userData.moduleSlot = slot;
      }
      if (object instanceof THREE.Mesh && !object.userData.participantId) {
        const meshTag = object.name || `mesh_${meshIndex}`;
        object.userData.participantId = `${slot}:${basePart}:${meshTag}:${meshIndex}`;
        meshIndex++;
      }
    });
    parent.add(group);
    list.push(group);
    this.slotGroups.set(slot, list);
  }

  private makeMat(spec: MaterialSpec, config: CharacterConfig, wireframe: boolean): THREE.Material {
    return createStyledMaterial(spec, config.shader, wireframe, this.lightState);
  }

  public syncConfig(config: CharacterConfig, wireframe: boolean, elapsed = 0): boolean {
    const styleKey = `${config.artStyle}|${config.materials.polyDensity}|${config.materials.textureResolution}|${config.materials.textureFilter}|${config.materials.seamDetail}|${config.materials.handPaintedShading}|${config.shader.activeShader}|${config.shader.outlineEnabled}|${config.shader.outlineThickness}|${config.shader.outlineColor}|${wireframe}`;
    const baseMesh = config.artStyle !== 'voxel' && config.rig.showBaseMesh;
    const headConfig = baseMesh ? {
      ...config,
      accessories: { ...config.accessories, back: 'none' as const, headwear: 'none' as const, facewear: 'none' as const },
    } : config;
    const bodyKey = `${styleKey}|${baseMesh}|${JSON.stringify(config.body)}|${config.footwear.style}|${config.footwear.soleHeight}|${config.materials.skinRoughness}|${config.bottom.style}|${config.bottom.length}|${config.top.style}|${config.top.sleeveLength}|${config.accessories.hands}`;
    const headKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.face)}|${JSON.stringify(config.eyes)}|${config.accessories.facewear}`;
    // Fix A10: hair clearance depends on config.top.fit and config.accessories.back as well as headwear
    const hairKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.hair)}|${config.eyes.eyeHeight}|${config.accessories.headwear}|${config.accessories.back}|${config.top.fit}|${config.seed}`;
    const topKey = `${bodyKey}|${JSON.stringify(config.top)}|${config.bottom.style}`;
    const bottomKey = `${bodyKey}|${JSON.stringify(config.bottom)}|${config.top.style}|${config.top.fit}`;
    const footKey = `${bodyKey}|${JSON.stringify(config.footwear)}`;
    const accKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.accessories)}|${config.eyes.eyeSpacing}|${config.eyes.eyeHeight}|${config.eyes.eyeScale}|${config.hair.style}|${config.hair.volume}|${config.hair.length}|${config.top.fit}|${config.top.style}|${config.top.sleeveLength}|${config.top.accentColor}`;

    const globalChanged = this.lastSignature.style !== styleKey || this.lastWireframe !== wireframe;
    const bodyChanged = globalChanged || this.lastSignature.body !== bodyKey;

    const needBody = bodyChanged;
    const needHead = bodyChanged || this.lastSignature.head !== headKey;
    const needHair = bodyChanged || this.lastSignature.hair !== hairKey;
    const needTop = bodyChanged || this.lastSignature.top !== topKey;
    const needBottom = bodyChanged || this.lastSignature.bottom !== bottomKey;
    const needFoot = bodyChanged || this.lastSignature.foot !== footKey;
    const needAcc = bodyChanged || this.lastSignature.acc !== accKey;

    const anyNeedsRebuild =
      needBody || needHead || needHair || needTop || needBottom || needFoot || needAcc;

    let anyRebuilt = false;

    if (anyNeedsRebuild) {
      const oldHipY = this.metrics.hipY;
      const poseSnapshot = captureRigPose(this.rig);

      if (bodyChanged || needHead) {
        this.metrics = computeBodyMetrics(config);
      }
      if (needBody || needHead || needHair || needAcc) {
        this.faceLandmarks = computeFaceLandmarks(config, this.metrics.headRadius);
      }

      // Bind all new/updated SkinnedMeshes in canonical rest pose with fresh boneInverses
      resetRigToRestPose(this.rig, this.metrics);

      if (needBody) {
        this.buildBody(config, wireframe);
        anyRebuilt = true;
      } else if (needHead) {
        const previousGeo = this.referenceSurface.bodyGeometry.clone();
        this.referenceSurface.dispose();
        this.referenceSurface = buildAnatomicalReferenceSurface(
          config,
          this.metrics,
          this.faceLandmarks,
          previousGeo
        );
        previousGeo.dispose();
      }
      if (needHead) {
        this.buildHead(headConfig, wireframe);
        anyRebuilt = true;
      }
      if (needHair) {
        this.buildHair(headConfig, wireframe);
        anyRebuilt = true;
      }
      if (needTop) {
        if (baseMesh) this.clearSlot('top');
        else this.buildTop(config, wireframe);
        anyRebuilt = true;
      }
      if (needBottom) {
        if (baseMesh) this.clearSlot('bottom');
        else this.buildBottom(config, wireframe);
        anyRebuilt = true;
      }
      if (needFoot) {
        if (baseMesh) this.clearSlot('footwear');
        else this.buildFootwear(config, wireframe);
        anyRebuilt = true;
      }
      if (needAcc) {
        if (baseMesh) this.clearSlot('accessories');
        else this.buildAccessories(config, wireframe);
        anyRebuilt = true;
      }

      // Restore active pose while keeping updated hipY ground clearance
      poseSnapshot.hipsPosition.y = this.metrics.hipY + (poseSnapshot.hipsPosition.y - oldHipY);
      restoreRigPose(this.rig, poseSnapshot);
    }

    this.lastSignature = {
      style: styleKey,
      body: bodyKey,
      head: headKey,
      hair: hairKey,
      top: topKey,
      bottom: bottomKey,
      foot: footKey,
      acc: accKey,
    };
    this.lastWireframe = wireframe;

    updateShaderUniformsOnTree(this.rig.root, config.shader, elapsed, this.lightState);
    this.rig.skeletonHelper.visible = config.rig.showSkeleton;
    return anyRebuilt;
  }

  public rebuildAll(config: CharacterConfig, wireframe: boolean): void {
    this.lastSignature = {};
    this.syncConfig(config, wireframe);
  }

  private buildBody(config: CharacterConfig, wireframe: boolean): void {
    buildBody(this.createBuildContext(config, wireframe));
  }
  private buildHead(config: CharacterConfig, wireframe: boolean): void {
    buildHead(this.createBuildContext(config, wireframe));
  }
  private buildHair(config: CharacterConfig, wireframe: boolean): void {
    buildHair(this.createBuildContext(config, wireframe));
  }
  private buildTop(config: CharacterConfig, wireframe: boolean): void {
    buildTop(this.createBuildContext(config, wireframe));
  }
  private buildBottom(config: CharacterConfig, wireframe: boolean): void {
    buildBottom(this.createBuildContext(config, wireframe));
  }
  private buildFootwear(config: CharacterConfig, wireframe: boolean): void {
    buildFootwear(this.createBuildContext(config, wireframe));
  }
  private buildAccessories(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('accessories');

    const metrics = this.metrics;
    const context: AccessoryBuildContext = {
      config,
      rig: this.rig,
      metrics,
      landmarks: this.faceLandmarks,
      referenceSurface: this.referenceSurface,
      style: config.artStyle,
      poly: config.materials.polyDensity,
      radius: metrics.headRadius,
      faceWidth: config.head.faceWidth * (config.body.gender === 'feminine' ? 0.96 : 1),
      crownY: metrics.voxel ? metrics.headRadius * 0.96 : resolveHeadCenterY(config.head, metrics.headRadius),
      wireframe,
      goldMetalMat: this.makeMat(
        { color: '#E2B857', roughness: 0.24, metalness: 0.82 },
        config,
        wireframe
      ),
      makeMat: (spec, materialConfig, materialWireframe) =>
        this.makeMat(spec, materialConfig, materialWireframe),
      addOutline: (group, outlineConfig, scale) =>
        addOutlineCloneIfNeeded(group, outlineConfig, scale, wireframe),
      register: (parent, group) => this.registerSlotGroup('accessories', parent, group),
    };

    buildHeadwear(context);
    buildEyewear(context);
    buildFacewear(context);
    buildEarrings(context);
    buildNeckwear(context);
    buildBack(context);
    buildBelt(context);
    buildHands(context);
  }

  private createBuildContext(config: CharacterConfig, wireframe: boolean): ModuleBuildContext {
    return {
      config,
      wireframe,
      rig: this.rig,
      metrics: this.metrics,
      landmarks: this.faceLandmarks,
      referenceSurface: this.referenceSurface,
      setReferenceBodyGeometry: (geometry) => {
        this.referenceSurface.dispose();
        this.referenceSurface = buildAnatomicalReferenceSurface(
          config,
          this.metrics,
          this.faceLandmarks,
          geometry
        );
        geometry.dispose();
      },
      makeMat: (spec, materialConfig, materialWireframe) =>
        this.makeMat(spec, materialConfig, materialWireframe),
      addOutline: (group, outlineConfig, scale) =>
        addOutlineCloneIfNeeded(group, outlineConfig, scale, wireframe),
      register: (slot, parent, group) => this.registerSlotGroup(slot, parent, group),
      clear: (slot) => this.clearSlot(slot),
    };
  }

  public dispose(): void {
    for (const list of this.slotGroups.values()) {
      for (const g of list) {
        g.parent?.remove(g);
        disposeGroup(g);
      }
    }
    this.slotGroups.clear();
    this.referenceSurface.dispose();
    this.rig.skeletonHelper.dispose();
  }
}
