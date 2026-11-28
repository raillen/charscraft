import * as THREE from 'three';
import { CharacterConfig } from '../types/character';
import {
  LoftRing,
  createBeveledBox,
  createHairLockGeometry,
  createHandGroup,
  createLimbSegmentGeometry,
  createLocalEyebrowGeometry,
  createLocalMouthGeometry,
  createLoftGeometry,
  createSculptedEarGeometry,
  createSculptedHeadGeometry,
  createSculptedNeckGeometry,
  createSculptedNoseGeometry,
  createShoeSilhouette,
  createStylizedEyeGroup,
  createTorsoGeometry,
  getRadialSegments,
} from './geometryHelpers';
import {
  BodyMetrics,
  computeBodyMetrics,
} from './anatomy/bodyMetrics';
import { createSurfaceFrameQuaternion, HeadSurfaceParams } from './anatomy/faceSurface';
import {
  FaceLandmarks,
  computeExpressionRigState,
  computeFaceLandmarks,
  resolveFaceRenderPlan,
} from './anatomy/landmarks';
import { buildModularHairGroup } from './hair/hairstyles';
import { getHairCrownEnvelope } from './hair/scalp';
import {
  createContinuousArmGeometry,
  createContinuousLegGeometry,
} from './anatomy/skinWeights';
import {
  HumanoidRig,
  captureRigPose,
  createHumanoidRig,
  resetRigToRestPose,
  restoreRigPose,
} from './rigSystem';

export { computeBodyMetrics } from './anatomy/bodyMetrics';
export { computeFaceLandmarks } from './anatomy/landmarks';
import {
  DEFAULT_SCENE_LIGHT_STATE,
  MaterialSpec,
  SceneLightState,
  buildSmoothOutlineGeometry,
  createOutlineMaterial,
  createStyledMaterial,
  updateShaderUniformsOnTree,
} from './shaderSystem';
import {
  createClothBumpTexture,
  createFaceTexture,
  createFabricTexture,
} from './textureGenerator';

type ModuleSlot =
  | 'body'
  | 'head'
  | 'hair'
  | 'top'
  | 'bottom'
  | 'footwear'
  | 'accessories';

function shiftHex(hex: string, lightnessDelta: number): string {
  const c = new THREE.Color(hex || '#64748B');
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, Math.max(0, hsl.s)), Math.min(1, Math.max(0, hsl.l + lightnessDelta)));
  return '#' + c.getHexString();
}

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        m.dispose();
      }
    }
  });
}

function addOutlineCloneIfNeeded(
  targetGroup: THREE.Object3D,
  config: CharacterConfig,
  thicknessScale = 1.0
): void {
  const wantOutline =
    config.shader.outlineEnabled || config.shader.activeShader === 'outline';
  if (!wantOutline || config.shader.activeShader === 'wireframe') return;

  const outlineMat = createOutlineMaterial(
    config.shader.outlineThickness * thicknessScale,
    config.shader.outlineColor
  );

  const meshes: THREE.Mesh[] = [];
  targetGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.isOutline && !obj.userData.noOutline) {
      meshes.push(obj);
    }
  });

  for (const mesh of meshes) {
    const smoothGeo = buildSmoothOutlineGeometry(mesh.geometry);
    if (mesh instanceof THREE.SkinnedMesh) {
      const outline = new THREE.SkinnedMesh(smoothGeo, outlineMat);
      outline.bind(mesh.skeleton, mesh.bindMatrix.clone());
      outline.frustumCulled = false;
      outline.userData.isOutline = true;
      outline.castShadow = false;
      outline.receiveShadow = false;
      (mesh.parent ?? targetGroup).add(outline);
    } else {
      const outline = new THREE.Mesh(smoothGeo, outlineMat);
      outline.userData.isOutline = true;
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
    parent.add(group);
    const list = this.slotGroups.get(slot) ?? [];
    list.push(group);
    this.slotGroups.set(slot, list);
  }

  private makeMat(spec: MaterialSpec, config: CharacterConfig, wireframe: boolean): THREE.Material {
    return createStyledMaterial(spec, config.shader, wireframe, this.lightState);
  }

  public syncConfig(config: CharacterConfig, wireframe: boolean, elapsed = 0): boolean {
    const styleKey = `${config.artStyle}|${config.materials.polyDensity}|${config.materials.textureResolution}|${config.materials.textureFilter}|${config.materials.seamDetail}|${config.materials.handPaintedShading}|${config.shader.activeShader}|${config.shader.outlineEnabled}|${config.shader.outlineThickness}|${config.shader.outlineColor}|${wireframe}`;
    const bodyKey = `${styleKey}|${JSON.stringify(config.body)}|${config.footwear.style}|${config.footwear.soleHeight}|${config.materials.skinRoughness}`;
    const headKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.face)}|${JSON.stringify(config.eyes)}|${config.accessories.facewear}`;
    const hairKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.hair)}|${config.eyes.eyeHeight}|${config.accessories.headwear}|${config.seed}`;
    const topKey = `${bodyKey}|${JSON.stringify(config.top)}|${config.bottom.style}`;
    const bottomKey = `${bodyKey}|${JSON.stringify(config.bottom)}|${config.top.style}|${config.top.fit}`;
    const footKey = `${bodyKey}|${JSON.stringify(config.footwear)}`;
    const accKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.accessories)}|${config.eyes.eyeSpacing}|${config.eyes.eyeHeight}|${config.eyes.eyeScale}|${config.hair.style}|${config.hair.volume}|${config.hair.length}|${config.top.fit}|${config.top.style}`;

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

      if (bodyChanged) {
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
      }
      if (needHead) {
        this.buildHead(config, wireframe);
        anyRebuilt = true;
      }
      if (needHair) {
        this.buildHair(config, wireframe);
        anyRebuilt = true;
      }
      if (needTop) {
        this.buildTop(config, wireframe);
        anyRebuilt = true;
      }
      if (needBottom) {
        this.buildBottom(config, wireframe);
        anyRebuilt = true;
      }
      if (needFoot) {
        this.buildFootwear(config, wireframe);
        anyRebuilt = true;
      }
      if (needAcc) {
        this.buildAccessories(config, wireframe);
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
    this.clearSlot('body');
    const m = this.metrics;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const neckR = m.neckRadius;

    const skinMat = this.makeMat(
      {
        color: config.body.skinColor,
        roughness: config.materials.skinRoughness,
        metalness: 0.02,
        isSkin: true,
      },
      config,
      wireframe
    );

    const torsoGroup = new THREE.Group();
    const torsoGeo = createTorsoGeometry({
      style,
      polyDensity: poly,
      height: m.torsoHeight,
      chestW: m.chestW,
      waistW: m.waistW,
      hipW: m.hipW,
      depth: m.torsoDepth,
      neckRadius: neckR,
      musculature: config.body.musculature,
      torsoShape: config.body.torsoShape,
      gender: config.body.gender,
    });
    const torsoMesh = new THREE.Mesh(torsoGeo, skinMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    torsoGroup.add(torsoMesh);
    addOutlineCloneIfNeeded(torsoGroup, config);
    this.registerSlotGroup('body', this.rig.hips, torsoGroup);

    const neckGroup = new THREE.Group();
    const neckGeo = createSculptedNeckGeometry({
      style,
      polyDensity: poly,
      neckRadius: neckR,
      neckHeight: m.neckHeight,
    });
    const neckMesh = new THREE.Mesh(neckGeo, skinMat);
    neckMesh.castShadow = true;
    neckMesh.receiveShadow = true;
    neckGroup.add(neckMesh);
    addOutlineCloneIfNeeded(neckGroup, config);
    this.registerSlotGroup('body', this.rig.neck, neckGroup);

    for (const side of [-1, 1] as const) {
      const upperBone = side > 0 ? this.rig.upperArmL : this.rig.upperArmR;
      const foreBone = side > 0 ? this.rig.forearmL : this.rig.forearmR;
      const handBone = side > 0 ? this.rig.handL : this.rig.handR;
      const wristR = m.armRadius * 0.62;

      if (style === 'voxel') {
        const uGrp = new THREE.Group();
        const upperGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: m.upperArmLen,
          topRadius: m.armRadius * (1.06 + config.body.musculature * 0.14),
          midRadius: m.armRadius * (0.98 + config.body.musculature * 0.12),
          bottomRadius: m.armRadius * 0.84,
          muscleProfile: 'upperArm',
          capTopHemisphere: true,
          capBottomHemisphere: true,
        });
        const uMesh = new THREE.Mesh(upperGeo, skinMat);
        uMesh.castShadow = true;
        uMesh.receiveShadow = true;
        uGrp.add(uMesh);
        addOutlineCloneIfNeeded(uGrp, config);
        this.registerSlotGroup('body', upperBone, uGrp);

        const fGrp = new THREE.Group();
        const foreGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: m.forearmLen,
          topRadius: m.armRadius * 0.85,
          midRadius: m.armRadius * 0.78,
          bottomRadius: wristR,
          muscleProfile: 'forearm',
          capTopHemisphere: true,
          capBottomHemisphere: true,
        });
        const fMesh = new THREE.Mesh(foreGeo, skinMat);
        fMesh.castShadow = true;
        fMesh.receiveShadow = true;
        fGrp.add(fMesh);
        addOutlineCloneIfNeeded(fGrp, config);
        this.registerSlotGroup('body', foreBone, fGrp);
      } else {
        const armGrp = new THREE.Group();
        const armGeo = createContinuousArmGeometry({
          style,
          polyDensity: poly,
          side,
          shoulderX: m.shoulderX,
          shoulderY: m.shoulderY,
          upperArmLen: m.upperArmLen,
          forearmLen: m.forearmLen,
          armRadius: m.armRadius,
          musculature: config.body.musculature,
        });
        const armMesh = new THREE.SkinnedMesh(armGeo, skinMat);
        armMesh.name = side > 0 ? 'Arm_L_Skinned' : 'Arm_R_Skinned';
        armMesh.castShadow = true;
        armMesh.receiveShadow = true;
        armMesh.frustumCulled = false;
        armMesh.bind(this.rig.skeleton, new THREE.Matrix4());
        armGrp.add(armMesh);
        addOutlineCloneIfNeeded(armGrp, config);
        this.registerSlotGroup('body', this.rig.root, armGrp);
      }

      const hGrp = createHandGroup(m.handSize, wristR, side, style, skinMat);
      addOutlineCloneIfNeeded(hGrp, config, 0.75);
      this.registerSlotGroup('body', handBone, hGrp);
    }

    for (const side of [-1, 1] as const) {
      const thighBone = side > 0 ? this.rig.thighL : this.rig.thighR;
      const shinBone = side > 0 ? this.rig.shinL : this.rig.shinR;

      if (style === 'voxel') {
        const tGrp = new THREE.Group();
        const thighGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: m.thighLen,
          topRadius: m.legRadius * 1.14,
          midRadius: m.legRadius * 1.0,
          bottomRadius: m.legRadius * 0.8,
          muscleProfile: 'thigh',
          capTopHemisphere: true,
          capBottomHemisphere: true,
        });
        const tMesh = new THREE.Mesh(thighGeo, skinMat);
        tMesh.castShadow = true;
        tMesh.receiveShadow = true;
        tGrp.add(tMesh);
        addOutlineCloneIfNeeded(tGrp, config);
        this.registerSlotGroup('body', thighBone, tGrp);

        const sGrp = new THREE.Group();
        const shinGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: m.shinLen,
          topRadius: m.legRadius * 0.8,
          midRadius: m.legRadius * 0.82,
          bottomRadius: m.legRadius * 0.58,
          muscleProfile: 'shin',
          capTopHemisphere: true,
          capBottomHemisphere: true,
        });
        const sMesh = new THREE.Mesh(shinGeo, skinMat);
        sMesh.castShadow = true;
        sMesh.receiveShadow = true;
        sGrp.add(sMesh);
        addOutlineCloneIfNeeded(sGrp, config);
        this.registerSlotGroup('body', shinBone, sGrp);
      } else {
        const legGrp = new THREE.Group();
        const legGeo = createContinuousLegGeometry({
          style,
          polyDensity: poly,
          side,
          hipOffsetX: m.hipOffsetX,
          hipY: m.hipY,
          thighLen: m.thighLen,
          shinLen: m.shinLen,
          legRadius: m.legRadius,
        });
        const legMesh = new THREE.SkinnedMesh(legGeo, skinMat);
        legMesh.name = side > 0 ? 'Leg_L_Skinned' : 'Leg_R_Skinned';
        legMesh.castShadow = true;
        legMesh.receiveShadow = true;
        legMesh.frustumCulled = false;
        legMesh.bind(this.rig.skeleton, new THREE.Matrix4());
        legGrp.add(legMesh);
        addOutlineCloneIfNeeded(legGrp, config);
        this.registerSlotGroup('body', this.rig.root, legGrp);
      }
    }
  }

  private buildHead(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('head');
    const m = this.metrics;
    const lm = this.faceLandmarks;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const r = m.headRadius;
    const renderPlan = resolveFaceRenderPlan(config);
    const exprState = computeExpressionRigState(config.eyes);

    const headGroup = new THREE.Group();
    const faceTex = createFaceTexture(config);

    const skinPlainMat = this.makeMat(
      {
        color: config.body.skinColor,
        roughness: config.materials.skinRoughness,
        metalness: 0.02,
        isSkin: true,
      },
      config,
      wireframe
    );

    const headFaceMat = this.makeMat(
      {
        color: config.body.skinColor,
        map: faceTex,
        roughness: config.materials.skinRoughness,
        metalness: 0.02,
        isSkin: true,
      },
      config,
      wireframe
    );

    const headGeo = createSculptedHeadGeometry({
      style,
      polyDensity: poly,
      radius: r,
      head: config.head,
      gender: config.body.gender,
      eyes: config.eyes,
    });

    const headMesh =
      style === 'voxel'
        ? new THREE.Mesh(headGeo, [
            skinPlainMat,
            skinPlainMat,
            skinPlainMat,
            skinPlainMat,
            headFaceMat,
            skinPlainMat,
          ])
        : new THREE.Mesh(headGeo, headFaceMat);

    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headGroup.add(headMesh);

    // 1. Landmark-fitted integrated sculpted nose (embedded cleanly along nasal slope!)
    if (config.head.noseStyle !== 'none') {
      const noseGeo = createSculptedNoseGeometry(config.head.noseStyle, config.head.noseSize, r, style);
      const noseMesh = new THREE.Mesh(noseGeo, skinPlainMat);
      const noseAnchorPos = lm.noseBridge.position.clone().lerp(lm.noseTip.position, 0.56);
      const noseNormal = lm.noseTip.normal.clone().lerp(lm.noseBridge.normal, 0.35).normalize();
      const embedDepth = style === 'voxel' ? r * 0.02 : -r * 0.025;
      noseMesh.position.copy(noseAnchorPos).addScaledVector(noseNormal, embedDepth);
      if (style !== 'voxel') {
        const slopeTilt = Math.atan2(
          lm.noseTip.position.z - lm.noseBridge.position.z,
          Math.max(0.01, lm.noseBridge.position.y - lm.noseTip.position.y)
        );
        noseMesh.rotation.x = THREE.MathUtils.clamp(-slopeTilt * 0.35, -0.22, 0.22);
      }
      noseMesh.castShadow = true;
      noseMesh.userData.noOutline = true;
      headGroup.add(noseMesh);
    }

    // 2. Landmark-fitted ears following the exact side skull contour for any headShape/faceWidth
    const earAnchors: Array<[-1 | 1, typeof lm.rightEar]> = [
      [-1, lm.rightEar],
      [1, lm.leftEar],
    ];
    for (const [side, earAnchor] of earAnchors) {
      const earGeo = createSculptedEarGeometry(config.head.earStyle, config.head.earSize, r, side, style);
      const ear = new THREE.Mesh(earGeo, skinPlainMat);
      const earOffset = style === 'voxel' ? r * 0.04 : r * 0.022;
      ear.position.copy(earAnchor.position).addScaledVector(earAnchor.normal, earOffset);
      ear.rotation.y = -side * (style === 'voxel' ? 0.0 : 0.26);
      ear.castShadow = true;
      headGroup.add(ear);
    }

    // 3. Fitted stylized 3D eyes + curved eyelids seated in sculpted orbital sockets (zero texture duplication!)
    if (renderPlan.build3DEyes) {
      const scleraMat = this.makeMat({ color: '#F8FAFC', roughness: 0.18, metalness: 0.0 }, config, wireframe);
      const irisMat = this.makeMat({ color: config.eyes.eyeColor, roughness: 0.14, metalness: 0.04 }, config, wireframe);
      const limbalMat = this.makeMat(
        { color: shiftHex(config.eyes.eyeColor, -0.24), roughness: 0.18, metalness: 0.02 },
        config,
        wireframe
      );
      const pupilMat = this.makeMat({ color: '#11141B', roughness: 0.12, metalness: 0.05 }, config, wireframe);
      const highlightMat = this.makeMat({ color: '#FFFFFF', roughness: 0.08, metalness: 0.0 }, config, wireframe);
      const lashMat = this.makeMat({ color: '#161820', roughness: 0.58, metalness: 0.02 }, config, wireframe);
      const lidSkinMat = this.makeMat(
        {
          color: shiftHex(config.body.skinColor, -0.04),
          roughness: config.materials.skinRoughness,
          metalness: 0.02,
          isSkin: true,
        },
        config,
        wireframe
      );

      const eyeRadius = r * 0.145 * config.eyes.eyeScale;
      const eyeRotRad = (config.eyes.eyeRotation * Math.PI) / 180;
      const feminineLashes = config.body.gender === 'feminine' || config.face.makeup === 'eyeliner';

      const eyeSpecs: Array<[-1 | 1, typeof lm.rightEye, number, number]> = [
        [-1, lm.rightEye, exprState.upperLidDropR, exprState.upperLidTiltR],
        [1, lm.leftEye, exprState.upperLidDropL, exprState.upperLidTiltL],
      ];

      for (const [side, anchor, lidDrop, lidTilt] of eyeSpecs) {
        const eyePivot = new THREE.Group();
        // Seat the eye dome smoothly inside the sculpted orbital recess along the local normal
        eyePivot.position.copy(anchor.position).addScaledVector(anchor.normal, -eyeRadius * 0.06);
        eyePivot.quaternion.copy(createSurfaceFrameQuaternion(anchor));

        const eyeContent = createStylizedEyeGroup({
          eyeStyle: config.eyes.eyeStyle,
          eyeRadius,
          side,
          feminineLashes,
          upperLidDrop: lidDrop,
          upperLidTilt: lidTilt,
          lowerLidLift: exprState.lowerLidLift,
          scleraMat,
          irisMat,
          limbalMat,
          pupilMat,
          highlightMat,
          lashMat,
          lidSkinMat,
        });
        // Rotate around local Z pivot (never head origin!)
        eyeContent.rotation.z = side * eyeRotRad;
        eyePivot.add(eyeContent);
        headGroup.add(eyePivot);
      }
    }

    // 4. Sculpted 3D eyebrows positioned on brow landmarks & rotated around each brow's LOCAL pivot!
    if (renderPlan.build3DBrows) {
      const browMat = this.makeMat(
        { color: config.eyes.eyebrowColor, roughness: 0.72, isHair: true },
        config,
        wireframe
      );
      const browWidth = r * 0.3 * THREE.MathUtils.lerp(1.0, config.eyes.eyeScale, 0.55);
      const browSpecs: Array<[-1 | 1, typeof lm.rightBrow, number, number]> = [
        [-1, lm.rightBrow, exprState.rightBrowTilt, exprState.browLiftR],
        [1, lm.leftBrow, exprState.leftBrowTilt, exprState.browLiftL],
      ];

      for (const [side, anchor, browTilt, browLift] of browSpecs) {
        const browPivot = new THREE.Group();
        browPivot.position
          .copy(anchor.position)
          .addScaledVector(anchor.normal, r * 0.018);
        browPivot.quaternion.copy(createSurfaceFrameQuaternion(anchor));
        // Apply expression lift along local +Y and tilt around local Z pivot!
        browPivot.translateY(browLift * r);

        const browGeo = createLocalEyebrowGeometry({
          eyebrowStyle: config.eyes.eyebrowStyle,
          width: browWidth,
          thickness: config.eyes.eyebrowThickness,
          side,
          style,
          polyDensity: poly,
        });
        const browMesh = new THREE.Mesh(browGeo, browMat);
        browMesh.rotation.z = browTilt;
        browMesh.userData.noOutline = true;
        browPivot.add(browMesh);
        headGroup.add(browPivot);
      }
    }

    // 5. Low-relief sculpted 3D mouth in pure 'geometry' technique mode (zero texture duplication!)
    if (renderPlan.build3DMouth) {
      const lipHex = config.face.makeup === 'lipstick' ? config.face.makeupColor : config.eyes.lipColor;
      const lipMat = this.makeMat({ color: lipHex, roughness: 0.42, isSkin: true }, config, wireframe);
      const cavityMat = this.makeMat({ color: '#4E1C22', roughness: 0.85 }, config, wireframe);
      const teethMat = this.makeMat({ color: '#F8FAFC', roughness: 0.25 }, config, wireframe);

      const mouthW = Math.max(
        r * 0.24,
        lm.leftMouthCorner.position.distanceTo(lm.rightMouthCorner.position) * 1.05
      );
      const mouthPivot = new THREE.Group();
      mouthPivot.position.copy(lm.mouthCenter.position).addScaledVector(lm.mouthCenter.normal, r * 0.006);
      mouthPivot.quaternion.copy(createSurfaceFrameQuaternion(lm.mouthCenter));
      mouthPivot.add(
        createLocalMouthGeometry({
          width: mouthW,
          smileCurve: exprState.mouthSmileCurve,
          openness: exprState.mouthOpenness,
          fullLips: config.body.gender === 'feminine' || config.face.makeup === 'lipstick',
          lipMat,
          cavityMat,
          teethMat,
        })
      );
      headGroup.add(mouthPivot);
    }

    // 6. Landmark-anchored Jawline-Hugging Facial Hair (Masculine/Neutral only)
    if (
      config.body.gender !== 'feminine' &&
      config.face.facialHair !== 'none' &&
      config.face.facialHair !== 'stubble' &&
      config.accessories.facewear === 'none'
    ) {
      const beardMat = this.makeMat(
        { color: config.face.facialHairColor, roughness: 0.8, isHair: true },
        config,
        wireframe
      );
      const fh = config.face.facialHair;
      const upperLipPos = lm.noseTip.position.clone().lerp(lm.mouthCenter.position, 0.56);
      const zFront = upperLipPos.z + (style === 'voxel' ? r * 0.04 : r * 0.024);
      const jawHalfX = Math.max(r * 0.45, Math.abs(lm.jawLeft.position.x));
      const earHalfX = Math.max(jawHalfX, Math.abs(lm.leftEar.position.x) * 0.94);

      if (fh === 'mustache' || fh === 'handlebar' || fh === 'full_beard' || fh === 'long_beard') {
        for (const side of [-1, 1] as const) {
          const corner = side > 0 ? lm.leftMouthCorner.position : lm.rightMouthCorner.position;
          const pts =
            fh === 'handlebar'
              ? [
                  new THREE.Vector3(0, upperLipPos.y, zFront + r * 0.02),
                  new THREE.Vector3(corner.x * 0.95, upperLipPos.y - r * 0.04, corner.z + r * 0.03),
                  new THREE.Vector3(side * Math.max(Math.abs(corner.x) * 1.48, r * 0.44), corner.y - r * 0.02, corner.z - r * 0.06),
                  new THREE.Vector3(side * Math.max(Math.abs(corner.x) * 1.72, r * 0.52), corner.y + r * 0.1, corner.z - r * 0.08),
                ]
              : [
                  new THREE.Vector3(0, upperLipPos.y, zFront + r * 0.018),
                  new THREE.Vector3(corner.x * 0.9, upperLipPos.y - r * 0.035, corner.z + r * 0.028),
                  new THREE.Vector3(side * Math.max(Math.abs(corner.x) * 1.32, r * 0.36), corner.y - r * 0.07, corner.z - r * 0.07),
                ];
          const mHalf = new THREE.Mesh(
            createHairLockGeometry(pts, r * 0.095, r * 0.03, style, poly, 0.62),
            beardMat
          );
          mHalf.castShadow = true;
          headGroup.add(mHalf);
        }
      }

      if (fh === 'goatee') {
        const chinPos = lm.chinTip.position;
        const gRings: LoftRing[] = [
          { y: chinPos.y - r * 0.07, rx: r * 0.13, rz: r * 0.11, zOffset: chinPos.z - r * 0.04 },
          { y: THREE.MathUtils.lerp(chinPos.y, lm.mouthCenter.position.y, 0.34), rx: r * 0.24, rz: r * 0.19, zOffset: chinPos.z + r * 0.01 },
          { y: THREE.MathUtils.lerp(chinPos.y, lm.mouthCenter.position.y, 0.68), rx: r * 0.19, rz: r * 0.13, zOffset: lm.mouthCenter.position.z - r * 0.05 },
          { y: lm.mouthCenter.position.y - r * 0.08, rx: r * 0.1, rz: r * 0.06, zOffset: lm.mouthCenter.position.z - r * 0.1 },
        ];
        const goateeMesh = new THREE.Mesh(
          createLoftGeometry(gRings, 12, true, true, { axialSubdivisions: 1, smoothProfile: true }),
          beardMat
        );
        goateeMesh.castShadow = true;
        headGroup.add(goateeMesh);
      } else if (fh === 'full_beard' || fh === 'long_beard') {
        const isLong = fh === 'long_beard';
        const chinY = lm.chinTip.position.y;
        const chinZ = lm.chinTip.position.z;
        const jawRings: LoftRing[] = [
          {
            y: chinY - r * (isLong ? 0.62 : 0.18),
            rx: jawHalfX * (isLong ? 0.32 : 0.44),
            rz: r * (isLong ? 0.24 : 0.34),
            zOffset: chinZ * 0.72,
          },
          {
            y: chinY - r * (isLong ? 0.2 : -0.04),
            rx: jawHalfX * 0.86,
            rz: r * 0.6,
            zOffset: chinZ * 0.56,
          },
          {
            y: lm.jawLeft.position.y,
            rx: jawHalfX * 1.07,
            rz: r * 0.76,
            zOffset: chinZ * 0.34,
          },
          {
            y: lm.leftEarLobe.position.y + r * 0.04,
            rx: earHalfX * 1.02,
            rz: r * 0.64,
            zOffset: chinZ * 0.12,
          },
        ];
        const beard = new THREE.Mesh(
          createLoftGeometry(jawRings, getRadialSegments(style, poly, 14), true, true, {
            axialSubdivisions: 1,
            smoothProfile: true,
          }),
          beardMat
        );
        beard.castShadow = true;
        headGroup.add(beard);
      }
    }

    addOutlineCloneIfNeeded(headGroup, config);
    this.registerSlotGroup('head', this.rig.head, headGroup);
  }

  private buildHair(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('hair');
    if (config.hair.style === 'bald') return;

    const surfaceParams: HeadSurfaceParams = {
      style: config.artStyle,
      radius: this.metrics.headRadius,
      head: config.head,
      gender: config.body.gender,
      eyes: config.eyes,
    };

    const hairGroup = buildModularHairGroup({
      config,
      surfaceParams,
      landmarks: this.faceLandmarks,
      makeMat: (spec) => this.makeMat(spec, config, wireframe),
    });

    if (!hairGroup) return;
    addOutlineCloneIfNeeded(hairGroup, config, 0.78);
    this.registerSlotGroup('hair', this.rig.head, hairGroup);
  }

  private buildTop(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('top');
    const m = this.metrics;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const top = config.top;
    const neckR = m.neckRadius;

    const clothTex = createFabricTexture({
      pattern: top.pattern,
      primaryColor: top.primaryColor,
      secondaryColor: top.secondaryColor,
      accentColor: top.accentColor,
      artStyle: style,
      resolution: config.materials.textureResolution,
      filter: config.materials.textureFilter,
      seamDetail: config.materials.seamDetail,
      handPainted: config.materials.handPaintedShading,
    });
    const bumpTex =
      config.materials.clothDetailStrength > 0.1 && style !== 'voxel'
        ? createClothBumpTexture(top.pattern)
        : null;

    const mainMat = this.makeMat(
      {
        color: top.primaryColor,
        map: clothTex,
        bumpMap: bumpTex,
        bumpScale: 0.012 * config.materials.clothDetailStrength,
        roughness: top.materialRoughness,
        metalness: top.style === 'armor_chest' ? Math.max(0.55, top.materialMetalness) : top.materialMetalness,
      },
      config,
      wireframe
    );

    const secMat = this.makeMat(
      {
        color: top.secondaryColor,
        roughness: Math.min(1, top.materialRoughness + 0.06),
        metalness: 0.04,
      },
      config,
      wireframe
    );

    const accentMat = this.makeMat(
      {
        color: top.accentColor,
        roughness: top.style === 'armor_chest' ? 0.26 : 0.56,
        metalness: top.style === 'armor_chest' ? 0.78 : 0.22,
      },
      config,
      wireframe
    );

    const fitPad = 0.016 + top.fit * 0.02;
    const isOpenFront = top.style === 'jacket' || top.style === 'coat' || top.style === 'vest';
    const isLong = top.style === 'coat' || top.style === 'tunic';
    const isSkirtBottom =
      config.bottom.style === 'skirt_short' ||
      config.bottom.style === 'skirt_long' ||
      config.bottom.style === 'dress_skirt';

    const torsoClothGrp = new THREE.Group();

    const outerGeo = createTorsoGeometry({
      style,
      polyDensity: poly,
      height: m.torsoHeight,
      chestW: m.chestW + fitPad,
      waistW: m.waistW + fitPad * (isOpenFront ? 1.12 : 0.92),
      hipW: m.hipW + fitPad + (isLong && !isSkirtBottom ? 0.018 : 0.008),
      depth: m.torsoDepth + fitPad,
      neckRadius: neckR,
      musculature: config.body.musculature * (1 - top.fit * 0.5),
      torsoShape: config.body.torsoShape,
      gender: config.body.gender,
      isClothing: true,
      sleeveless: top.style === 'tank' || top.style === 'vest',
      // When paired with a skirt, keep tunic neatly tucked at waist so it flows smoothly into sash & skirt!
      hemFlare: isLong ? (isSkirtBottom ? 0.01 : 0.07) : top.style === 'hoodie' ? 0.015 : 0.02,
      bottomExtend: isLong ? (isSkirtBottom ? 0.01 : m.torsoHeight * 0.14) : isSkirtBottom ? 0.0 : 0.02,
    });
    const outerMesh = new THREE.Mesh(outerGeo, mainMat);
    outerMesh.castShadow = true;
    outerMesh.receiveShadow = true;
    torsoClothGrp.add(outerMesh);

    // Subtle ribbed hem welt on casual tops (hoodies, sweaters, jackets, jerseys)
    if (!isLong && !isSkirtBottom && style !== 'voxel') {
      const hemR = createLoftGeometry(
        [
          { y: -0.022, rx: m.hipW + fitPad + 0.011, rz: m.torsoDepth + fitPad + 0.006, squareness: 0.18 },
          { y: 0.032, rx: m.hipW + fitPad + 0.012, rz: m.torsoDepth + fitPad + 0.008, squareness: 0.18 },
        ],
        getRadialSegments(style, poly, 16),
        true,
        true
      );
      const hemMat = top.style === 'hoodie' || top.style === 'sweater' || top.style === 'sport_jersey' ? secMat : mainMat;
      const hem = new THREE.Mesh(hemR, hemMat);
      hem.castShadow = true;
      torsoClothGrp.add(hem);
    }

    // Tailored open-front jacket / coat / vest: clean waist-tucked shirt placket + crisp lapels!
    if (isOpenFront) {
      const bustClear = config.body.gender === 'feminine' ? m.torsoDepth * 0.15 : config.body.musculature * 0.02;
      const zChest = m.torsoDepth + fitPad + 0.008;
      const shirtBottomY = isSkirtBottom ? m.torsoHeight * 0.18 : m.torsoHeight * 0.04;
      const innerShirt = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: shirtBottomY, rx: m.chestW * 0.22, rz: 0.016, zOffset: zChest - 0.006, squareness: 0.35 },
            { y: m.torsoHeight * 0.44, rx: m.chestW * 0.19, rz: 0.018, zOffset: zChest - 0.004, squareness: 0.35 },
            { y: m.torsoHeight * 0.72, rx: m.chestW * 0.22, rz: 0.02, zOffset: zChest + 0.006 + bustClear * 0.65, squareness: 0.35 },
            { y: m.torsoHeight * 0.92, rx: m.chestW * 0.22, rz: 0.016, zOffset: zChest - 0.014, squareness: 0.3 },
          ],
          10,
          true,
          true
        ),
        secMat
      );
      innerShirt.userData.noOutline = true;
      torsoClothGrp.add(innerShirt);

      for (const side of [-1, 1] as const) {
        const trim = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(side * m.chestW * 0.22, m.torsoHeight * 0.92, zChest - 0.004),
              new THREE.Vector3(side * m.chestW * 0.23, m.torsoHeight * 0.72, zChest + 0.018 + bustClear * 0.75),
              new THREE.Vector3(side * m.chestW * 0.2, m.torsoHeight * 0.42, zChest + 0.008),
              new THREE.Vector3(side * m.chestW * 0.22, isLong && !isSkirtBottom ? -0.04 : shirtBottomY, zChest + 0.004),
            ],
            0.015,
            0.013,
            style,
            poly,
            0.55
          ),
          top.style === 'jacket' ? mainMat : accentMat
        );
        trim.userData.noOutline = true;
        torsoClothGrp.add(trim);
      }

      const btnCount = isLong ? 3 : 2;
      for (let b = 0; b < btnCount; b++) {
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 10), accentMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(m.chestW * 0.24, m.torsoHeight * (0.3 + b * 0.18), zChest + 0.018 + bustClear * 0.35);
        btn.userData.noOutline = true;
        torsoClothGrp.add(btn);
      }
    }

    // Overall bib & shoulder straps (crisp orthogonal bars in Voxel mode, contoured straps in HQ!)
    if (top.style === 'overall_top') {
      const zFront = (style === 'voxel' ? (m.torsoDepth + fitPad) * 0.96 : m.torsoDepth + fitPad) + 0.014;
      for (const side of [-1, 1] as const) {
        if (style === 'voxel') {
          const strapW = 0.046;
          const strapT = 0.022;
          const sx = side * m.chestW * 0.48;
          const frontBar = new THREE.Mesh(new THREE.BoxGeometry(strapW, m.torsoHeight * 0.42, strapT), secMat);
          frontBar.position.set(sx, m.torsoHeight * 0.79, zFront);
          torsoClothGrp.add(frontBar);

          const topBar = new THREE.Mesh(new THREE.BoxGeometry(strapW, strapT, zFront * 2 + strapT), secMat);
          topBar.position.set(sx, m.torsoHeight + 0.008, 0);
          torsoClothGrp.add(topBar);

          const backBar = new THREE.Mesh(new THREE.BoxGeometry(strapW, m.torsoHeight * 0.56, strapT), secMat);
          backBar.position.set(sx, m.torsoHeight * 0.72, -zFront);
          torsoClothGrp.add(backBar);
        } else {
          const strap = new THREE.Mesh(
            createHairLockGeometry(
              [
                new THREE.Vector3(side * m.chestW * 0.42, m.torsoHeight * 0.62, zFront + 0.006),
                new THREE.Vector3(side * m.chestW * 0.44, m.torsoHeight * 0.99, 0.01),
                new THREE.Vector3(side * m.chestW * 0.4, m.torsoHeight * 0.54, -zFront - 0.002),
              ],
              0.025,
              0.023,
              style,
              poly,
              0.32
            ),
            secMat
          );
          torsoClothGrp.add(strap);
        }

        const clasp = new THREE.Mesh(createBeveledBox(0.032, 0.026, 0.016, 0.004, style), accentMat);
        clasp.position.set(side * m.chestW * (style === 'voxel' ? 0.48 : 0.42), m.torsoHeight * 0.62, zFront + 0.014);
        clasp.userData.noOutline = true;
        torsoClothGrp.add(clasp);
      }
      const bib = new THREE.Mesh(
        createBeveledBox(m.chestW * 1.02, m.torsoHeight * 0.36, 0.024, 0.007, style),
        secMat
      );
      bib.position.set(0, m.torsoHeight * 0.46, zFront + 0.004);
      torsoClothGrp.add(bib);
    }

    // Sculpted Fantasy Cuirass Breastplate
    if (top.style === 'armor_chest') {
      const zFront = m.torsoDepth + fitPad + 0.014;
      const plateGeo = createLoftGeometry(
        [
          { y: m.torsoHeight * 0.34, rx: m.waistW * 0.85, rz: 0.045, zOffset: zFront - 0.01, squareness: 0.42 },
          { y: m.torsoHeight * 0.68, rx: m.chestW * 0.95, rz: 0.065, zOffset: zFront + 0.004, squareness: 0.48 },
          { y: m.torsoHeight * 0.9, rx: m.chestW * 0.72, rz: 0.04, zOffset: zFront - 0.02, squareness: 0.35 },
        ],
        12,
        true,
        true
      );
      const plate = new THREE.Mesh(plateGeo, accentMat);
      plate.castShadow = true;
      torsoClothGrp.add(plate);

      const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), secMat);
      emblem.scale.set(1, 1.35, 0.45);
      emblem.position.set(0, m.torsoHeight * 0.68, zFront + 0.052);
      emblem.userData.noOutline = true;
      torsoClothGrp.add(emblem);
    }

    // Hoodie draped hood, drawstrings & kangaroo pouch
    if (top.style === 'hoodie') {
      const hoodRing = new THREE.Mesh(new THREE.TorusGeometry(neckR * 1.48, 0.044, 10, 18), mainMat);
      hoodRing.rotation.x = Math.PI / 2 + 0.34;
      hoodRing.scale.set(1.14, 1.24, 0.95);
      hoodRing.position.set(0, m.torsoHeight * 0.97, -0.026);
      hoodRing.castShadow = true;
      torsoClothGrp.add(hoodRing);

      const hoodDrape = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: m.torsoHeight * 0.78, rx: m.chestW * 0.56, rz: 0.072, zOffset: -m.torsoDepth - fitPad - 0.032, squareness: 0.24 },
            { y: m.torsoHeight * 0.96, rx: m.chestW * 0.62, rz: 0.088, zOffset: -m.torsoDepth - fitPad - 0.026, squareness: 0.2 },
          ],
          12,
          true,
          true
        ),
        mainMat
      );
      hoodDrape.castShadow = true;
      torsoClothGrp.add(hoodDrape);

      for (const side of [-1, 1] as const) {
        const cord = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(side * 0.035, m.torsoHeight * 0.94, m.torsoDepth + fitPad - 0.008),
              new THREE.Vector3(side * 0.042, m.torsoHeight * 0.76, m.torsoDepth + fitPad + 0.022),
              new THREE.Vector3(side * 0.038, m.torsoHeight * 0.58, m.torsoDepth + fitPad + 0.018),
            ],
            0.008,
            0.0065,
            style,
            poly,
            0.9
          ),
          accentMat
        );
        cord.userData.noOutline = true;
        torsoClothGrp.add(cord);
      }

      const pocket = new THREE.Mesh(
        createBeveledBox(m.waistW * 1.3, m.torsoHeight * 0.23, 0.032, style === 'voxel' ? 0 : 0.014, style),
        secMat
      );
      pocket.position.set(0, m.torsoHeight * 0.21, m.torsoDepth + fitPad + 0.006);
      torsoClothGrp.add(pocket);
    }

    if (top.style === 'sport_jersey') {
      const band = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: m.torsoHeight * 0.56, rx: m.chestW + fitPad + 0.006, rz: m.torsoDepth + fitPad + 0.016, squareness: 0.22 },
            { y: m.torsoHeight * 0.7, rx: m.chestW + fitPad + 0.008, rz: m.torsoDepth + fitPad + 0.018, squareness: 0.22 },
          ],
          getRadialSegments(style, poly, 16),
          false,
          false
        ),
        accentMat
      );
      torsoClothGrp.add(band);
    }

    if (top.collarDetail && top.style !== 'tank') {
      const collarR = neckR * 1.36;
      const collarMat = top.style === 'shirt' || top.style === 'sweater' ? secMat : accentMat;
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(collarR, top.style === 'sweater' ? 0.028 : 0.019, 8, getRadialSegments(style, poly, 16)),
        collarMat
      );
      collar.rotation.x = Math.PI / 2 + 0.14;
      collar.position.set(0, m.torsoHeight * 0.99, 0.004);
      torsoClothGrp.add(collar);

      if (top.style === 'shirt') {
        for (const side of [-1, 1] as const) {
          const wing = new THREE.Mesh(createBeveledBox(0.066, 0.04, 0.015, 0.004, style), secMat);
          wing.position.set(side * collarR * 0.6, m.torsoHeight * 0.96, collarR * 0.85);
          wing.rotation.z = side * 0.34;
          wing.rotation.y = side * 0.42;
          torsoClothGrp.add(wing);
        }
      }
    }

    if (top.pocketDetail && top.style !== 'hoodie' && top.style !== 'armor_chest') {
      const pkt = new THREE.Mesh(
        createBeveledBox(0.056, 0.06, 0.014, 0.004, style),
        accentMat
      );
      pkt.position.set(m.chestW * 0.44, m.torsoHeight * 0.68, m.torsoDepth + fitPad + 0.014);
      pkt.rotation.y = 0.24;
      pkt.userData.noOutline = true;
      torsoClothGrp.add(pkt);
    }

    addOutlineCloneIfNeeded(torsoClothGrp, config);
    this.registerSlotGroup('top', this.rig.hips, torsoClothGrp);

    // Sleek shoulder-blended sleeves (continuous SkinnedMesh for HQ long sleeves)
    const sleeveFactor = top.style === 'tank' || top.style === 'vest' ? 0 : top.sleeveLength;
    if (sleeveFactor > 0.05) {
      const sPad = 0.015 + top.fit * 0.014;
      for (const side of [-1, 1] as const) {
        const upperBone = side > 0 ? this.rig.upperArmL : this.rig.upperArmR;
        const foreBone = side > 0 ? this.rig.forearmL : this.rig.forearmR;

        if (style !== 'voxel' && sleeveFactor > 0.52) {
          const forearmFrac = Math.min(0.95, (sleeveFactor - 0.5) * 1.98);
          const fLen = m.forearmLen * forearmFrac;
          const sleeveGrp = new THREE.Group();
          const sleeveGeo = createContinuousArmGeometry({
            style,
            polyDensity: poly,
            side,
            shoulderX: m.shoulderX,
            shoulderY: m.shoulderY,
            upperArmLen: m.upperArmLen,
            forearmLen: m.forearmLen,
            armRadius: m.armRadius,
            musculature: config.body.musculature * (1 - top.fit * 0.35),
            isSleeve: true,
            sleevePad: sPad,
            forearmFraction: forearmFrac,
          });
          const sleeveMesh = new THREE.SkinnedMesh(sleeveGeo, mainMat);
          sleeveMesh.name = side > 0 ? 'Sleeve_L_Skinned' : 'Sleeve_R_Skinned';
          sleeveMesh.castShadow = true;
          sleeveMesh.receiveShadow = true;
          sleeveMesh.frustumCulled = false;
          sleeveMesh.bind(this.rig.skeleton, new THREE.Matrix4());
          sleeveGrp.add(sleeveMesh);
          addOutlineCloneIfNeeded(sleeveGrp, config);
          this.registerSlotGroup('top', this.rig.root, sleeveGrp);

          if (top.style === 'armor_chest') {
            const pGrp = new THREE.Group();
            const pGeo = new THREE.SphereGeometry(
              m.armRadius * 1.44 + sPad,
              12,
              8,
              0,
              Math.PI * 2,
              0,
              Math.PI * 0.56
            );
            pGeo.scale(1.1, 0.88, 1.04);
            const pauldron = new THREE.Mesh(pGeo, accentMat);
            pauldron.position.set(side * 0.012, 0.012, 0);
            pauldron.rotation.z = -side * 0.34;
            pauldron.castShadow = true;
            pGrp.add(pauldron);
            addOutlineCloneIfNeeded(pGrp, config);
            this.registerSlotGroup('top', upperBone, pGrp);
          }

          const cuffGrp = new THREE.Group();
          const cuffBotR = m.armRadius * 0.76 + sPad * 0.68 + 0.005;
          const cuffTopR = m.armRadius * 0.8 + sPad * 0.72 + 0.006;
          const cuff = new THREE.Mesh(
            createLoftGeometry(
              [
                { y: -fLen - 0.005, rx: cuffBotR, rz: cuffBotR * 0.98 },
                { y: -fLen + 0.036, rx: cuffTopR, rz: cuffTopR * 0.98 },
              ],
              getRadialSegments(style, poly, 12),
              true,
              true
            ),
            secMat
          );
          cuff.castShadow = true;
          cuffGrp.add(cuff);
          addOutlineCloneIfNeeded(cuffGrp, config);
          this.registerSlotGroup('top', foreBone, cuffGrp);
        } else {
          const uGrp = new THREE.Group();
          const uLen = m.upperArmLen * Math.min(1.01, sleeveFactor * 1.9);
          const elbowR = m.armRadius * 0.92 + sPad * 0.92;
          const uGeo = createLimbSegmentGeometry({
            style,
            polyDensity: poly,
            length: uLen,
            topRadius: m.armRadius * (1.1 + config.body.musculature * 0.1) + sPad,
            midRadius: m.armRadius * 1.03 + sPad,
            bottomRadius: elbowR,
            muscleProfile: 'sleeve',
            capTopHemisphere: true,
            capBottomHemisphere: sleeveFactor > 0.52,
          });
          const uMesh = new THREE.Mesh(uGeo, mainMat);
          uMesh.castShadow = true;
          uMesh.receiveShadow = true;
          uGrp.add(uMesh);

          if (sleeveFactor <= 0.52 && style !== 'voxel') {
            const sHem = new THREE.Mesh(
              new THREE.TorusGeometry(elbowR, 0.01, 6, 14),
              top.style === 'sport_jersey' ? accentMat : mainMat
            );
            sHem.rotation.x = Math.PI / 2;
            sHem.position.set(0, -uLen + 0.004, 0);
            uGrp.add(sHem);
          }

          if (top.style === 'armor_chest') {
            const pGeo = new THREE.SphereGeometry(
              m.armRadius * 1.44 + sPad,
              12,
              8,
              0,
              Math.PI * 2,
              0,
              Math.PI * 0.56
            );
            pGeo.scale(1.1, 0.88, 1.04);
            const pauldron = new THREE.Mesh(pGeo, accentMat);
            pauldron.position.set(side * 0.012, 0.012, 0);
            pauldron.rotation.z = -side * 0.34;
            pauldron.castShadow = true;
            uGrp.add(pauldron);
          }

          addOutlineCloneIfNeeded(uGrp, config);
          this.registerSlotGroup('top', upperBone, uGrp);

          if (sleeveFactor > 0.52) {
            const fGrp = new THREE.Group();
            const fLen = m.forearmLen * Math.min(0.95, (sleeveFactor - 0.5) * 1.98);
            const fGeo = createLimbSegmentGeometry({
              style,
              polyDensity: poly,
              length: fLen,
              topRadius: elbowR * 0.992,
              midRadius: m.armRadius * 0.85 + sPad * 0.82,
              bottomRadius: m.armRadius * 0.74 + sPad * 0.66,
              muscleProfile: 'forearm',
              capTopHemisphere: true,
              capBottomHemisphere: false,
            });
            const fMesh = new THREE.Mesh(fGeo, mainMat);
            fMesh.castShadow = true;
            fMesh.receiveShadow = true;
            fGrp.add(fMesh);

            const cuff = new THREE.Mesh(
              createLoftGeometry(
                [
                  { y: -fLen - 0.004, rx: m.armRadius * 0.72 + sPad * 0.56, rz: m.armRadius * 0.72 + sPad * 0.56 },
                  { y: -fLen + 0.036, rx: m.armRadius * 0.77 + sPad * 0.66, rz: m.armRadius * 0.77 + sPad * 0.66 },
                ],
                getRadialSegments(style, poly, 12),
                true,
                true
              ),
              secMat
            );
            fGrp.add(cuff);

            addOutlineCloneIfNeeded(fGrp, config);
            this.registerSlotGroup('top', foreBone, fGrp);
          }
        }
      }
    }
  }

  private buildBottom(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('bottom');
    const m = this.metrics;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const bot = config.bottom;

    const fabricTex = createFabricTexture({
      pattern: bot.pattern,
      primaryColor: bot.primaryColor,
      secondaryColor: bot.secondaryColor,
      accentColor: bot.primaryColor,
      artStyle: style,
      resolution: config.materials.textureResolution,
      filter: config.materials.textureFilter,
      seamDetail: config.materials.seamDetail,
      handPainted: config.materials.handPaintedShading,
    });

    const mainMat = this.makeMat(
      {
        color: bot.primaryColor,
        map: fabricTex,
        roughness: bot.materialRoughness,
        metalness: 0.03,
      },
      config,
      wireframe
    );

    const secMat = this.makeMat(
      {
        color: bot.secondaryColor,
        roughness: Math.min(1, bot.materialRoughness + 0.05),
        metalness: 0.04,
      },
      config,
      wireframe
    );

    const pad = 0.016 + bot.volume * 0.02;
    const topFitPad = 0.016 + config.top.fit * 0.02;
    const isSkirt =
      bot.style === 'skirt_short' || bot.style === 'skirt_long' || bot.style === 'dress_skirt';

    // Keep upper trouser waistband strictly inside untucked top lower wall (prevents pelvis poke-through on front belly!)
    const sharedPad = Math.min(pad, topFitPad);
    const pelvisGrp = new THREE.Group();
    const pelvisRings: LoftRing[] = isSkirt
      ? [
          { y: -0.092, rx: m.hipW * 0.84 + pad * 0.78, rz: m.torsoDepth * 0.84 + pad * 0.78, zOffset: -0.002, squareness: 0.14 },
          { y: -0.042, rx: m.hipW * 0.98 + pad * 0.92, rz: m.torsoDepth * 0.94 + pad * 0.9, zOffset: -0.002, squareness: 0.18 },
          { y: m.torsoHeight * 0.12, rx: m.hipW * 1.0 + pad * 0.92, rz: m.torsoDepth * 0.94 + pad * 0.9, zOffset: -0.002, squareness: 0.18 },
          { y: m.torsoHeight * 0.22, rx: THREE.MathUtils.lerp(m.hipW, m.waistW, 0.48) + pad * 0.86, rz: m.torsoDepth * 0.9 + pad * 0.82, zOffset: -0.002, squareness: 0.16 },
        ]
      : [
          { y: -0.095, rx: m.hipW * 0.78 + pad * 0.68, rz: m.torsoDepth * 0.82 + pad * 0.68, zOffset: -0.003, squareness: 0.14 },
          { y: -0.038, rx: m.hipW * 0.95 + pad * 0.78, rz: m.torsoDepth * 0.9 + pad * 0.74, zOffset: -0.004, squareness: 0.18 },
          { y: m.torsoHeight * 0.02, rx: m.hipW * 0.93 + sharedPad * 0.32, rz: m.torsoDepth * 0.84 + sharedPad * 0.28, zOffset: -0.004, squareness: 0.16 },
          { y: m.torsoHeight * 0.14, rx: Math.min(m.hipW, m.waistW) * 0.92, rz: m.torsoDepth * 0.78, zOffset: -0.004, squareness: 0.14 },
        ];
    const pelvisGeo =
      style === 'voxel'
        ? new THREE.BoxGeometry((m.hipW + pad) * 2.04, m.torsoHeight * 0.28, (m.torsoDepth + pad) * 2.02)
        : createLoftGeometry(pelvisRings, getRadialSegments(style, poly, 16), true, true, {
            axialSubdivisions: 1,
            smoothProfile: true,
            smoothUvSeam: true,
          });
    if (style === 'voxel') pelvisGeo.translate(0, m.torsoHeight * 0.08, 0);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, mainMat);
    pelvisMesh.castShadow = true;
    pelvisMesh.receiveShadow = true;
    pelvisGrp.add(pelvisMesh);

    if (isSkirt) {
      const skirtLen =
        bot.style === 'skirt_long'
          ? (m.thighLen + m.shinLen * 0.6) * bot.length
          : bot.style === 'dress_skirt'
          ? (m.thighLen + m.shinLen * 0.34) * bot.length
          : m.thighLen * 0.84 * bot.length;

      const flare = bot.style === 'skirt_long' ? 1.44 : bot.style === 'dress_skirt' ? 1.5 : 1.34;
      const segs = style === 'voxel' ? 4 : getRadialSegments(style, poly, 20);
      const pleatCount = style === 'voxel' ? 0 : bot.style === 'skirt_short' ? 12 : 14;

      const skirtRings: LoftRing[] = [
        {
          y: -skirtLen,
          rx: (m.hipW + pad) * flare,
          rz: (m.torsoDepth + pad) * flare * 1.04,
          pleats: pleatCount,
          pleatAmp: 0.052,
          squareness: 0.06,
        },
        {
          y: -skirtLen * 0.56,
          rx: (m.hipW + pad) * THREE.MathUtils.lerp(1.06, flare, 0.6),
          rz: (m.torsoDepth + pad) * THREE.MathUtils.lerp(1.06, flare, 0.62),
          pleats: pleatCount,
          pleatAmp: 0.034,
          squareness: 0.08,
        },
        {
          y: -skirtLen * 0.16,
          rx: (m.hipW + pad) * 1.07,
          rz: (m.torsoDepth + pad) * 1.05,
          pleats: pleatCount,
          pleatAmp: 0.014,
          squareness: 0.12,
        },
        {
          y: m.torsoHeight * 0.24,
          rx: THREE.MathUtils.lerp(m.hipW, m.waistW, 0.48) + pad,
          rz: m.torsoDepth * 0.94 + pad,
          squareness: 0.14,
        },
      ];
      const skirtGeo = createLoftGeometry(skirtRings, segs, false, true);
      const skirtMat = this.makeMat(
        {
          color: bot.primaryColor,
          map: fabricTex,
          roughness: bot.materialRoughness,
          side: THREE.DoubleSide,
        },
        config,
        wireframe
      );
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      pelvisGrp.add(skirt);

      if (style !== 'voxel') {
        const trimGeo = createLoftGeometry(
          [
            {
              y: -skirtLen + 0.01,
              rx: (m.hipW + pad) * flare * 1.008,
              rz: (m.torsoDepth + pad) * flare * 1.048,
              pleats: pleatCount,
              pleatAmp: 0.052,
            },
            {
              y: -skirtLen + 0.038,
              rx: (m.hipW + pad) * flare * 0.992,
              rz: (m.torsoDepth + pad) * flare * 1.032,
              pleats: pleatCount,
              pleatAmp: 0.048,
            },
          ],
          segs,
          false,
          false
        );
        pelvisGrp.add(new THREE.Mesh(trimGeo, secMat));
      }

      addOutlineCloneIfNeeded(pelvisGrp, config);
      this.registerSlotGroup('bottom', this.rig.hips, pelvisGrp);
      return;
    }

    addOutlineCloneIfNeeded(pelvisGrp, config);
    this.registerSlotGroup('bottom', this.rig.hips, pelvisGrp);

    const isShorts = bot.style === 'shorts';
    const isBaggy = bot.style === 'joggers' || bot.style === 'cargo_pants';
    const legPad = pad * (isBaggy ? 1.18 : 0.9);
    const kneeR = m.legRadius * (isShorts ? 1.0 : 0.92) + legPad * 0.95;

    for (const side of [-1, 1] as const) {
      const thighBone = side > 0 ? this.rig.thighL : this.rig.thighR;
      const shinBone = side > 0 ? this.rig.shinL : this.rig.shinR;

      if (style !== 'voxel' && !isShorts) {
        const shinFrac = Math.min(0.97, 0.92 * bot.length);
        const sLen = m.shinLen * shinFrac;
        const trouserGrp = new THREE.Group();
        const trouserGeo = createContinuousLegGeometry({
          style,
          polyDensity: poly,
          side,
          hipOffsetX: m.hipOffsetX,
          hipY: m.hipY,
          thighLen: m.thighLen,
          shinLen: m.shinLen,
          legRadius: m.legRadius,
          isTrouser: true,
          trouserPad: legPad,
          isBaggy,
          isJoggers: bot.style === 'joggers',
          shinFraction: shinFrac,
        });
        const trouserMesh = new THREE.SkinnedMesh(trouserGeo, mainMat);
        trouserMesh.name = side > 0 ? 'Trouser_L_Skinned' : 'Trouser_R_Skinned';
        trouserMesh.castShadow = true;
        trouserMesh.receiveShadow = true;
        trouserMesh.frustumCulled = false;
        trouserMesh.bind(this.rig.skeleton, new THREE.Matrix4());
        trouserGrp.add(trouserMesh);
        addOutlineCloneIfNeeded(trouserGrp, config);
        this.registerSlotGroup('bottom', this.rig.root, trouserGrp);

        if (bot.style === 'cargo_pants') {
          const cGrp = new THREE.Group();
          const cargo = new THREE.Mesh(
            createBeveledBox(0.03, 0.11, 0.088, 0.008, style),
            secMat
          );
          cargo.position.set(side * (m.legRadius + legPad + 0.01), -m.thighLen * 0.5, 0.008);
          cargo.castShadow = true;
          cGrp.add(cargo);
          addOutlineCloneIfNeeded(cGrp, config);
          this.registerSlotGroup('bottom', thighBone, cGrp);
        }

        if (bot.cuffDetail) {
          const cuffGrp = new THREE.Group();
          const cuffR = m.legRadius * (bot.style === 'joggers' ? 0.7 : 0.78) + legPad * (bot.style === 'joggers' ? 0.6 : 0.68);
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(cuffR, 0.013, 8, 16), secMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.set(0, -sLen + 0.008, 0);
          cuffGrp.add(cuff);
          addOutlineCloneIfNeeded(cuffGrp, config);
          this.registerSlotGroup('bottom', shinBone, cuffGrp);
        }
      } else {
        const tGrp = new THREE.Group();
        const tLen = isShorts ? m.thighLen * (0.64 * bot.length) : m.thighLen * 1.01;
        const tGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: tLen,
          topRadius: m.legRadius * 1.12 + legPad,
          midRadius: m.legRadius * (isBaggy ? 1.08 : 1.02) + legPad,
          bottomRadius: kneeR,
          muscleProfile: 'thigh',
          capTopHemisphere: true,
          capBottomHemisphere: !isShorts,
        });
        const tMesh = new THREE.Mesh(tGeo, mainMat);
        tMesh.castShadow = true;
        tMesh.receiveShadow = true;
        tGrp.add(tMesh);

        if (bot.style === 'cargo_pants') {
          const cargo = new THREE.Mesh(
            createBeveledBox(0.03, 0.11, 0.088, style === 'voxel' ? 0 : 0.008, style),
            secMat
          );
          cargo.position.set(side * (m.legRadius + legPad + 0.01), -m.thighLen * 0.5, 0.008);
          cargo.castShadow = true;
          tGrp.add(cargo);
        }

        addOutlineCloneIfNeeded(tGrp, config);
        this.registerSlotGroup('bottom', thighBone, tGrp);

        if (!isShorts) {
          const sGrp = new THREE.Group();
          const sLen = m.shinLen * Math.min(0.97, 0.92 * bot.length);
          const sGeo = createLimbSegmentGeometry({
            style,
            polyDensity: poly,
            length: sLen,
            topRadius: kneeR * 0.992,
            midRadius: m.legRadius * (isBaggy ? 0.95 : 0.87) + legPad * 0.85,
            bottomRadius: m.legRadius * (bot.style === 'joggers' ? 0.72 : 0.8) + legPad * 0.68,
            muscleProfile: 'shin',
            capTopHemisphere: true,
            capBottomHemisphere: false,
          });
          const sMesh = new THREE.Mesh(sGeo, mainMat);
          sMesh.castShadow = true;
          sMesh.receiveShadow = true;
          sGrp.add(sMesh);

          if (bot.cuffDetail && style !== 'voxel') {
            const cuffR = m.legRadius * (bot.style === 'joggers' ? 0.72 : 0.82) + legPad * 0.68;
            const cuff = new THREE.Mesh(new THREE.TorusGeometry(cuffR, 0.013, 8, 16), secMat);
            cuff.rotation.x = Math.PI / 2;
            cuff.position.set(0, -sLen + 0.008, 0);
            sGrp.add(cuff);
          }

          addOutlineCloneIfNeeded(sGrp, config);
          this.registerSlotGroup('bottom', shinBone, sGrp);
        }
      }
    }
  }

  private buildFootwear(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('footwear');
    const m = this.metrics;
    const style = config.artStyle;
    const fw = config.footwear;

    const skinMat = this.makeMat(
      {
        color: config.body.skinColor,
        roughness: config.materials.skinRoughness,
        isSkin: true,
      },
      config,
      wireframe
    );

    const primaryMat = this.makeMat(
      { color: fw.primaryColor, roughness: 0.62, metalness: 0.05 },
      config,
      wireframe
    );
    const secMat = this.makeMat(
      { color: fw.secondaryColor, roughness: 0.56, metalness: 0.08 },
      config,
      wireframe
    );
    const soleMat = this.makeMat(
      { color: fw.soleColor, roughness: 0.82, metalness: 0.02 },
      config,
      wireframe
    );

    for (const side of [-1, 1] as const) {
      const footBone = side > 0 ? this.rig.footL : this.rig.footR;
      const { group } = createShoeSilhouette({
        style,
        shoeType: fw.style,
        footSize: m.footSize,
        soleHeight: fw.soleHeight,
        ankleRadius: m.legRadius * 0.62,
        laces: fw.laces,
        primaryMat,
        secondaryMat: secMat,
        soleMat,
        skinMat,
      });
      addOutlineCloneIfNeeded(group, config);
      this.registerSlotGroup('footwear', footBone, group);
    }
  }

  private buildAccessories(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('accessories');
    const m = this.metrics;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const acc = config.accessories;
    const r = m.headRadius;
    const fw = config.head.faceWidth * (config.body.gender === 'feminine' ? 0.96 : 1.0);
    const cy = r * 0.96;

    const goldMetalMat = this.makeMat(
      { color: '#E2B857', roughness: 0.24, metalness: 0.82 },
      config,
      wireframe
    );

    // 1. HEADWEAR (Landmark & HairCrownEnvelope-fitted across all head shapes & hairstyles!)
    const lm = this.faceLandmarks;
    const headSurfaceParams: HeadSurfaceParams = {
      style,
      radius: r,
      head: config.head,
      gender: config.body.gender,
      eyes: config.eyes,
    };
    const hairEnv = getHairCrownEnvelope(config, headSurfaceParams, lm);

    if (acc.headwear !== 'none') {
      const hwGrp = new THREE.Group();
      const segs = getRadialSegments(style, poly, 18);
      const hwMain = this.makeMat(
        {
          color: acc.headwearColor,
          roughness: acc.headwear === 'helmet' || acc.headwear === 'crown' ? 0.26 : 0.6,
          metalness: acc.headwear === 'helmet' || acc.headwear === 'crown' ? 0.78 : 0.06,
        },
        config,
        wireframe
      );
      const hwTrim = this.makeMat(
        { color: shiftHex(acc.headwearColor, -0.16), roughness: 0.56, metalness: 0.1 },
        config,
        wireframe
      );
      const hwAccent = this.makeMat(
        { color: config.top.accentColor || '#E9C46A', roughness: 0.35, metalness: 0.35 },
        config,
        wireframe
      );

      const envRx = Math.max(r * 1.03 * fw, hairEnv.rx * 1.02);
      const envRz = Math.max(r * 1.05, hairEnv.rz * 1.03);
      const browBandY = Math.max(cy + r * 0.32, hairEnv.browClearY + r * 0.07);
      const domeTopClearY = Math.max(cy + r * 1.2, hairEnv.topY + r * 0.1);

      if (acc.headwear === 'cap') {
        if (style === 'voxel') {
          const capW = Math.max(r * 2.24 * fw, envRx * 2.08);
          const capD = Math.max(r * 2.22, envRz * 2.06);
          const dome = new THREE.Mesh(new THREE.BoxGeometry(capW, r * 0.76, capD), hwMain);
          dome.position.set(0, Math.max(cy + r * 0.88, hairEnv.topY - r * 0.16), -r * 0.02);
          dome.castShadow = true;
          hwGrp.add(dome);

          const brim = new THREE.Mesh(new THREE.BoxGeometry(capW * 0.94, r * 0.14, r * 1.08), hwTrim);
          brim.position.set(0, Math.max(cy + r * 0.54, hairEnv.browClearY + r * 0.12), capD * 0.5 + r * 0.38);
          brim.rotation.x = 0.06;
          brim.castShadow = true;
          hwGrp.add(brim);
        } else {
          const domeBaseY = browBandY - r * 0.13;
          const domeH = Math.max(r * 1.04, domeTopClearY - domeBaseY);
          const capRings: LoftRing[] = [
            { y: 0, rx: envRx * 1.05, rz: envRz * 1.06 },
            { y: domeH * 0.28, rx: envRx * 1.04, rz: envRz * 1.05 },
            { y: domeH * 0.62, rx: envRx * 0.88, rz: envRz * 0.9 },
            { y: domeH * 0.88, rx: envRx * 0.52, rz: envRz * 0.54 },
            { y: domeH, rx: envRx * 0.14, rz: envRz * 0.14 },
          ];
          const dome = new THREE.Mesh(
            createLoftGeometry(capRings, segs, true, true, { axialSubdivisions: 1, smoothProfile: true }),
            hwMain
          );
          dome.position.set(0, domeBaseY, -r * 0.03);
          dome.rotation.x = -0.07;
          dome.castShadow = true;
          hwGrp.add(dome);

          const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.085, 8, 6), hwTrim);
          topBtn.scale.set(1, 0.52, 1);
          topBtn.position.set(0, domeBaseY + domeH * 0.99, -r * 0.03 - domeH * Math.sin(0.07));
          hwGrp.add(topBtn);

          const brimShape = new THREE.Shape();
          brimShape.absarc(0, 0, envRx * 0.99, 0, Math.PI, false);
          brimShape.lineTo(-envRx * 0.93, -r * 0.14);
          brimShape.lineTo(envRx * 0.93, -r * 0.14);
          brimShape.closePath();
          const brimGeo = new THREE.ExtrudeGeometry(brimShape, {
            depth: r * 0.052,
            bevelEnabled: true,
            bevelThickness: r * 0.016,
            bevelSize: r * 0.016,
            bevelSegments: 2,
            curveSegments: 14,
          });
          brimGeo.rotateX(Math.PI / 2);
          const bp = brimGeo.attributes.position;
          for (let i = 0; i < bp.count; i++) {
            const x = bp.getX(i);
            const y = bp.getY(i);
            bp.setY(i, y - (x * x) / (r * 3.8));
          }
          bp.needsUpdate = true;
          brimGeo.computeVertexNormals();
          const brim = new THREE.Mesh(brimGeo, hwTrim);
          brim.position.set(0, browBandY + r * 0.02, envRz * 0.62);
          brim.rotation.x = 0.08;
          brim.castShadow = true;
          hwGrp.add(brim);
        }
      } else if (acc.headwear === 'beanie') {
        if (style === 'voxel') {
          const capW = Math.max(r * 2.26 * fw, envRx * 2.1);
          const capD = Math.max(r * 2.26, envRz * 2.08);
          const dome = new THREE.Mesh(new THREE.BoxGeometry(capW, r * 0.96, capD), hwMain);
          dome.position.set(0, Math.max(cy + r * 0.88, hairEnv.topY - r * 0.1), -r * 0.03);
          dome.castShadow = true;
          hwGrp.add(dome);
          const pom = new THREE.Mesh(new THREE.BoxGeometry(r * 0.42, r * 0.42, r * 0.42), hwTrim);
          pom.position.set(0, dome.position.y + r * 0.64, -r * 0.18);
          hwGrp.add(pom);
        } else {
          // Seamless ribbed lofted knit dome starting cleanly INSIDE the folded torus cuff (zero stray lower skirt!)
          const cuffY = Math.max(cy + r * 0.34, hairEnv.browClearY + r * 0.08);
          const domeH = Math.max(r * 0.98, domeTopClearY + r * 0.12 - cuffY);
          const beanieRings: LoftRing[] = [
            { y: 0, rx: envRx * 1.03, rz: envRz * 1.05, pleats: 10, pleatAmp: 0.015 },
            { y: domeH * 0.32, rx: envRx * 1.04, rz: envRz * 1.07, pleats: 10, pleatAmp: 0.018 },
            { y: domeH * 0.68, rx: envRx * 0.84, rz: envRz * 0.9, zOffset: -r * 0.06, pleats: 10, pleatAmp: 0.015 },
            { y: domeH * 0.92, rx: envRx * 0.46, rz: envRz * 0.5, zOffset: -r * 0.14 },
            { y: domeH, rx: envRx * 0.16, rz: envRz * 0.16, zOffset: -r * 0.18 },
          ];
          const dome = new THREE.Mesh(
            createLoftGeometry(beanieRings, segs, true, true, { axialSubdivisions: 1, smoothProfile: true }),
            hwMain
          );
          dome.position.set(0, cuffY, -r * 0.03);
          dome.rotation.x = -0.18;
          dome.castShadow = true;
          hwGrp.add(dome);

          const cuff = new THREE.Mesh(
            new THREE.TorusGeometry(envRx * 1.02, r * 0.155, 10, segs),
            hwTrim
          );
          cuff.rotation.x = Math.PI / 2 - 0.18;
          cuff.scale.set(1.0, (envRz * 1.04) / (envRx * 1.02), 1.0);
          cuff.position.set(0, cuffY, -r * 0.03);
          cuff.castShadow = true;
          hwGrp.add(cuff);

          const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.24, 1), hwTrim);
          pom.position.set(
            0,
            cuffY + domeH * Math.cos(0.18) + r * 0.14,
            -r * 0.03 - domeH * Math.sin(0.18) - r * 0.16
          );
          pom.castShadow = true;
          hwGrp.add(pom);
        }
      } else if (acc.headwear === 'fedora') {
        const brimY = Math.max(cy + r * 0.62, hairEnv.browClearY + r * 0.18);
        const crownTopY = Math.max(brimY + r * 0.72, domeTopClearY + r * 0.2);
        const brim = new THREE.Mesh(
          new THREE.CylinderGeometry(envRx * 1.54, envRx * 1.6, r * 0.072, segs),
          hwMain
        );
        brim.scale.set(1.0, 1.0, (envRz / envRx) * 1.12);
        brim.position.set(0, brimY, -r * 0.02);
        brim.rotation.x = -0.08;
        brim.castShadow = true;
        hwGrp.add(brim);

        const crown = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: brimY, rx: envRx * 1.04, rz: envRz * 1.08, squareness: 0.14 },
              { y: THREE.MathUtils.lerp(brimY, crownTopY, 0.62), rx: envRx * 0.9, rz: envRz * 0.98, squareness: 0.28 },
              { y: crownTopY, rx: envRx * 0.68, rz: envRz * 0.82, squareness: 0.36 },
            ],
            segs,
            true,
            true,
            { axialSubdivisions: 1, smoothProfile: true }
          ),
          hwMain
        );
        crown.rotation.x = -0.08;
        crown.castShadow = true;
        hwGrp.add(crown);

        const ribbon = new THREE.Mesh(
          new THREE.CylinderGeometry(envRx * 1.01, envRx * 1.05, r * 0.18, segs),
          hwTrim
        );
        ribbon.scale.set(1.0, 1, (envRz / envRx) * 1.04);
        ribbon.position.set(0, brimY + r * 0.14, 0.005);
        ribbon.rotation.x = -0.08;
        hwGrp.add(ribbon);
      } else if (acc.headwear === 'beret') {
        const beretGroup = new THREE.Group();
        const beretY = Math.max(cy + r * 0.78, hairEnv.topY - r * 0.2);
        beretGroup.position.set(r * 0.1, beretY, -r * 0.05);
        beretGroup.rotation.z = -0.22;
        beretGroup.rotation.x = -0.14;

        const bandR = envRx * 0.95;
        const band = new THREE.Mesh(new THREE.TorusGeometry(bandR, r * 0.075, 8, segs), hwTrim);
        band.rotation.x = Math.PI / 2;
        band.scale.set(1.0, envRz / envRx, 1.0);
        band.position.set(0, -r * 0.1, 0);
        beretGroup.add(band);

        const puff = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: -r * 0.1, rx: envRx * 0.99, rz: envRz * 1.01 },
              { y: r * 0.16, rx: envRx * 1.32, rz: envRz * 1.3, xOffset: r * 0.11 },
              { y: r * 0.36, rx: envRx * 1.12, rz: envRz * 1.1, xOffset: r * 0.07 },
              { y: r * 0.45, rx: envRx * 0.38, rz: envRz * 0.38, xOffset: r * 0.03 },
            ],
            segs,
            true,
            true,
            { axialSubdivisions: 1, smoothProfile: true }
          ),
          hwMain
        );
        puff.castShadow = true;
        beretGroup.add(puff);

        const stem = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.038, r * 0.14, 4, 8), hwTrim);
        stem.position.set(r * 0.03, r * 0.5, 0);
        stem.rotation.z = -0.22;
        beretGroup.add(stem);

        hwGrp.add(beretGroup);
      } else if (acc.headwear === 'wizard_hat') {
        const brimY = Math.max(cy + r * 0.6, hairEnv.browClearY + r * 0.16);
        const brim = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: brimY, rx: envRx * 1.88, rz: envRz * 1.9, pleats: 5, pleatAmp: 0.04 },
              { y: brimY + r * 0.1, rx: envRx * 1.08, rz: envRz * 1.1 },
            ],
            segs,
            true,
            true
          ),
          hwMain
        );
        brim.castShadow = true;
        hwGrp.add(brim);

        const cone = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: brimY + r * 0.08, rx: envRx * 1.03, rz: envRz * 1.05, xOffset: 0, zOffset: 0 },
              { y: brimY + r * 0.68, rx: envRx * 0.7, rz: envRz * 0.72, xOffset: r * 0.08, zOffset: -r * 0.12 },
              { y: brimY + r * 1.32, rx: envRx * 0.35, rz: envRz * 0.37, xOffset: r * 0.24, zOffset: -r * 0.36 },
              { y: brimY + r * 1.8, rx: r * 0.07, rz: r * 0.07, xOffset: r * 0.48, zOffset: -r * 0.56 },
            ],
            segs,
            true,
            true,
            { axialSubdivisions: 1, smoothProfile: true }
          ),
          hwMain
        );
        cone.castShadow = true;
        hwGrp.add(cone);

        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(envRx * 0.95, envRx * 1.05, r * 0.22, segs),
          hwAccent
        );
        band.scale.set(1.0, 1, envRz / envRx);
        band.position.set(0, brimY + r * 0.22, 0);
        hwGrp.add(band);

        const buckle = new THREE.Mesh(createBeveledBox(r * 0.34, r * 0.28, r * 0.09, 0.01, style), goldMetalMat);
        buckle.position.set(0, brimY + r * 0.22, envRz * 1.04);
        hwGrp.add(buckle);
      } else if (acc.headwear === 'helmet') {
        const helmetRx = Math.max(r * 1.16 * fw, Math.abs(lm.leftTemple.position.x) + r * 0.16);
        const helmetRz = Math.max(r * 1.18, lm.foreheadCenter.position.z + r * 0.18);
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(1.0, segs, 12, 0, Math.PI * 2, 0, Math.PI * 0.66),
          hwMain
        );
        shell.scale.set(helmetRx, r * 1.2, helmetRz);
        shell.position.set(0, cy + r * 0.1, -r * 0.03);
        shell.castShadow = true;
        hwGrp.add(shell);

        const crest = new THREE.Mesh(createBeveledBox(r * 0.16, r * 0.42, helmetRz * 1.32, r * 0.04, style), hwAccent);
        crest.position.set(0, cy + r * 1.28, -r * 0.08);
        crest.castShadow = true;
        hwGrp.add(crest);

        const visorMat = this.makeMat({ color: '#0F172A', isGlass: true, opacity: 0.78 }, config, wireframe);
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(helmetRx * 0.99, helmetRx * 0.97, r * 0.42, segs, 1, true, -0.78, 1.56),
          visorMat
        );
        visor.scale.set(1.0, 1, helmetRz / helmetRx);
        visor.position.set(0, (lm.leftEye.position.y + lm.rightEye.position.y) * 0.5 + r * 0.02, 0.01);
        visor.userData.noOutline = true;
        hwGrp.add(visor);
      } else if (acc.headwear === 'crown') {
        // Sits proudly atop the hair crown envelope (including curly_afro & pompadour!) without sinking inside!
        const crownRad = THREE.MathUtils.clamp(envRx * 0.72, r * 0.72, r * 0.9);
        const crownBaseY =
          config.hair.style === 'curly_afro'
            ? hairEnv.topY + r * 0.04
            : Math.max(lm.crownTop.position.y - r * 0.05, hairEnv.topY - r * 0.12);
        const crownGrp = new THREE.Group();
        crownGrp.position.set(0, crownBaseY, -r * 0.05);
        crownGrp.rotation.x = -0.09;

        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(crownRad * 1.06, crownRad * 0.98, r * 0.28, segs, 1, false),
          hwMain
        );
        ring.position.set(0, r * 0.14, 0);
        ring.castShadow = true;
        crownGrp.add(ring);

        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const pt = new THREE.Mesh(new THREE.ConeGeometry(r * 0.15, r * 0.34, 4), hwMain);
          pt.position.set(Math.sin(a) * crownRad * 0.95, r * 0.4, Math.cos(a) * crownRad * 0.95);
          pt.castShadow = true;
          crownGrp.add(pt);
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.082, 0), hwAccent);
          gem.position.set(Math.sin(a) * crownRad * 1.03, r * 0.16, Math.cos(a) * crownRad * 1.03);
          gem.userData.noOutline = true;
          crownGrp.add(gem);
        }
        hwGrp.add(crownGrp);
      } else if (acc.headwear === 'headband') {
        const isAfro = config.hair.style === 'curly_afro';
        if (isAfro) {
          // Wrap-around athletic/cloth headband hugging the forehead cleanly between brows and afro brim
          const bandRx = Math.max(
            r * 1.09 * fw,
            (Math.abs(lm.leftTemple.position.x) + Math.abs(lm.rightTemple.position.x)) * 0.56
          );
          const bandRz = Math.max(hairEnv.foreheadZ * 1.11, r * 1.06);
          const bandH = r * 0.145;
          const bandY = hairEnv.browClearY + r * 0.015;
          const wrapBand = new THREE.Mesh(
            createLoftGeometry(
              [
                { y: -bandH * 0.5, rx: bandRx * 0.99, rz: bandRz * 0.99 },
                { y: 0, rx: bandRx * 1.025, rz: bandRz * 1.035 },
                { y: bandH * 0.5, rx: bandRx * 1.01, rz: bandRz * 1.015 },
              ],
              segs,
              true,
              true,
              { axialSubdivisions: 1, smoothProfile: true }
            ),
            hwMain
          );
          wrapBand.position.set(0, bandY, 0);
          wrapBand.rotation.x = -0.05;
          wrapBand.castShadow = true;
          hwGrp.add(wrapBand);

          const knot = new THREE.Mesh(
            createBeveledBox(r * 0.24, r * 0.135, r * 0.075, r * 0.03, style),
            hwTrim
          );
          knot.position.set(0, bandY + r * 0.008, bandRz * 1.035);
          knot.rotation.x = -0.05;
          hwGrp.add(knot);
        } else {
          // Classic arched hairband tilted slightly forward so the crown and knot sit flush over the hair
          const bandR = Math.max(envRx * 1.02, r * 1.04 * fw);
          const band = new THREE.Mesh(
            new THREE.TorusGeometry(bandR, r * 0.075, 10, 22, Math.PI * 1.04),
            hwMain
          );
          const bandOriginY = cy + r * 0.14;
          const bandOriginZ = r * 0.04;
          const targetTopY = hairEnv.topY + r * 0.025;
          const bandHeightScale = Math.max(1.0, (targetTopY - bandOriginY) / bandR);
          const tiltX = 0.18;
          band.scale.set(1.0, bandHeightScale, 1.0);
          band.position.set(0, bandOriginY, bandOriginZ);
          band.rotation.z = -Math.PI * 0.02;
          band.rotation.x = tiltX;
          band.castShadow = true;
          hwGrp.add(band);

          const crownLocalY = bandR * bandHeightScale;
          const knot = new THREE.Mesh(createBeveledBox(r * 0.28, r * 0.13, r * 0.15, r * 0.038, style), hwTrim);
          knot.position.set(
            0,
            bandOriginY + crownLocalY * Math.cos(tiltX) + r * 0.02,
            bandOriginZ + crownLocalY * Math.sin(tiltX)
          );
          knot.rotation.x = tiltX;
          hwGrp.add(knot);
        }
      }

      addOutlineCloneIfNeeded(hwGrp, config);
      this.registerSlotGroup('accessories', this.rig.head, hwGrp);
    }

    // 2. EYEWEAR (Landmark-anchored to leftEye, rightEye, noseBridge & leftEar/rightEar!)
    if (acc.eyewear !== 'none') {
      const ewGrp = new THREE.Group();
      const ex = Math.max(r * 0.24, Math.abs(lm.leftEye.position.x));
      const ey = (lm.leftEye.position.y + lm.rightEye.position.y) * 0.5;
      const frontClearZ =
        Math.max(lm.leftEye.position.z, lm.noseBridge.position.z) +
        r * (style === 'voxel' ? 0.08 : 0.115);
      const ez = frontClearZ;
      const lensR = Math.min(ex * 0.72, r * 0.215 * THREE.MathUtils.lerp(1.0, config.eyes.eyeScale, 0.35));
      const frameMat = this.makeMat(
        {
          color: acc.eyewearColor,
          roughness: acc.eyewear === 'round_glasses' || acc.eyewear === 'monocle' ? 0.24 : 0.44,
          metalness: acc.eyewear === 'round_glasses' || acc.eyewear === 'monocle' ? 0.78 : 0.2,
        },
        config,
        wireframe
      );
      const isDarkLens = acc.eyewear === 'sunglasses' || acc.eyewear === 'visor';
      const glassMat = this.makeMat(
        {
          color: acc.eyewear === 'visor' ? acc.eyewearColor : isDarkLens ? '#0F172A' : '#E0F2FE',
          isGlass: true,
          opacity: acc.eyewear === 'visor' ? 0.76 : isDarkLens ? 0.84 : 0.26,
        },
        config,
        wireframe
      );

      if (acc.eyewear === 'visor') {
        const visorR = Math.max(frontClearZ, Math.abs(lm.leftTemple.position.x) + r * 0.07);
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(visorR, visorR * 0.985, r * 0.34, 20, 1, true, -0.84, 1.68),
          glassMat
        );
        visor.position.set(0, ey, 0.0);
        visor.userData.noOutline = true;
        ewGrp.add(visor);
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(visorR * 0.995, r * 0.032, 8, 22, Math.PI * 0.86),
          this.makeMat({ color: '#1E293B', roughness: 0.35, metalness: 0.6 }, config, wireframe)
        );
        rim.rotation.x = Math.PI / 2;
        rim.rotation.z = Math.PI * 0.07;
        rim.position.set(0, ey + r * 0.17, 0);
        ewGrp.add(rim);
      } else {
        const sides = acc.eyewear === 'monocle' ? ([1] as const) : ([-1, 1] as const);
        const isRound =
          acc.eyewear === 'round_glasses' || acc.eyewear === 'monocle' || acc.eyewear === 'goggles';

        for (const side of sides) {
          if (isRound) {
            const rimThick = acc.eyewear === 'goggles' ? r * 0.05 : r * 0.025;
            const rim = new THREE.Mesh(new THREE.TorusGeometry(lensR, rimThick, 8, 20), frameMat);
            rim.position.set(side * ex, ey, ez);
            ewGrp.add(rim);
            const lens = new THREE.Mesh(new THREE.CircleGeometry(lensR * 0.94, 18), glassMat);
            lens.position.set(side * ex, ey, ez - 0.002);
            lens.userData.noOutline = true;
            ewGrp.add(lens);
          } else {
            const lw = lensR * 2.12;
            const lh = lensR * 1.48;
            const t = r * 0.03;
            const topBar = new THREE.Mesh(createBeveledBox(lw, t, t * 1.1, t * 0.25, style), frameMat);
            topBar.position.set(side * ex, ey + lh * 0.5, ez);
            ewGrp.add(topBar);
            const botBar = new THREE.Mesh(createBeveledBox(lw * 0.94, t * 0.85, t, t * 0.2, style), frameMat);
            botBar.position.set(side * ex, ey - lh * 0.5, ez);
            ewGrp.add(botBar);
            for (const bx of [-1, 1] as const) {
              const sBar = new THREE.Mesh(createBeveledBox(t * 0.9, lh, t, t * 0.2, style), frameMat);
              sBar.position.set(side * ex + bx * lw * 0.48, ey, ez);
              ewGrp.add(sBar);
            }
            const lens = new THREE.Mesh(new THREE.PlaneGeometry(lw * 0.92, lh * 0.9), glassMat);
            lens.position.set(side * ex, ey, ez - 0.002);
            lens.userData.noOutline = true;
            ewGrp.add(lens);
          }

          if (acc.eyewear !== 'monocle') {
            const earPos = side > 0 ? lm.leftEar.position : lm.rightEar.position;
            const templePos = side > 0 ? lm.leftTemple.position : lm.rightTemple.position;
            const templeClearX = side * (Math.max(Math.abs(templePos.x), Math.abs(earPos.x)) + r * 0.045);
            const arm = new THREE.Mesh(
              createHairLockGeometry(
                [
                  new THREE.Vector3(side * (ex + lensR * 1.02), ey + r * 0.035, ez),
                  new THREE.Vector3(templeClearX, ey + r * 0.035, Math.max(templePos.z, r * 0.4)),
                  new THREE.Vector3(earPos.x + side * r * 0.035, earPos.y + r * 0.14, earPos.z + r * 0.02),
                ],
                r * 0.022,
                r * 0.015,
                style,
                poly,
                0.8
              ),
              frameMat
            );
            arm.userData.noOutline = true;
            ewGrp.add(arm);
          }
        }

        if (acc.eyewear !== 'monocle') {
          const bridgeSpan = Math.max(r * 0.06, ex - lensR * 0.94);
          const bridge = new THREE.Mesh(
            new THREE.TorusGeometry(bridgeSpan, r * 0.02, 6, 12, Math.PI),
            frameMat
          );
          bridge.scale.set(1.0, 0.32, 1.0);
          bridge.position.set(0, Math.max(ey + r * 0.015, lm.noseBridge.position.y - r * 0.015), ez);
          ewGrp.add(bridge);
        }
      }

      addOutlineCloneIfNeeded(ewGrp, config, 0.65);
      this.registerSlotGroup('accessories', this.rig.head, ewGrp);
    }

    // 3. FACEWEAR (Landmark-fitted from noseBridge/noseTip down to chinTip & jaw corners!)
    if (acc.facewear !== 'none') {
      const fwGrp = new THREE.Group();
      const fwMat = this.makeMat(
        {
          color: acc.facewearColor,
          roughness: acc.facewear === 'cyber_mask' ? 0.3 : 0.72,
          metalness: acc.facewear === 'cyber_mask' ? 0.62 : 0.04,
          side: THREE.DoubleSide,
        },
        config,
        wireframe
      );
      const topY = lm.noseTip.position.y + r * 0.09;
      const botY = lm.chinTip.position.y - r * 0.04;
      const maskH = Math.max(r * 0.46, topY - botY);
      const maskRadTop = Math.max(lm.noseTip.position.z + r * 0.085, Math.abs(lm.jawLeft.position.x) + r * 0.08);
      const maskRadBot = Math.max(lm.chinTip.position.z + r * 0.075, Math.abs(lm.jawLeft.position.x) * 0.94 + r * 0.05);
      const mask = new THREE.Mesh(
        new THREE.CylinderGeometry(maskRadTop, maskRadBot, maskH, 20, 1, true, -0.92, 1.84),
        fwMat
      );
      mask.position.set(0, (topY + botY) * 0.5, 0.0);
      fwGrp.add(mask);
      addOutlineCloneIfNeeded(fwGrp, config);
      this.registerSlotGroup('accessories', this.rig.head, fwGrp);
    }

    // 4. EARRINGS (Anchored directly to leftEarLobe / rightEarLobe landmarks + earSize!)
    if (acc.earrings !== 'none') {
      const erGrp = new THREE.Group();
      const erMat = this.makeMat(
        { color: acc.earringsColor, roughness: 0.24, metalness: 0.82 },
        config,
        wireframe
      );
      const gemMat = this.makeMat(
        { color: shiftHex(acc.earringsColor, -0.18), roughness: 0.2, metalness: 0.45 },
        config,
        wireframe
      );
      const lobePairs: Array<[-1 | 1, typeof lm.rightEarLobe]> = [
        [-1, lm.rightEarLobe],
        [1, lm.leftEarLobe],
      ];
      const hasCurtainHair =
        config.hair.style === 'bob' ||
        config.hair.style === 'long_straight' ||
        config.hair.style === 'wavy_shoulder' ||
        config.hair.style === 'curly_afro';
      const earOutOffset =
        r *
        (style === 'voxel'
          ? 0.1
          : 0.075 * config.head.earSize + (hasCurtainHair ? 0.032 : 0));

      for (const [side, lobeAnchor] of lobePairs) {
        const lobePos = lobeAnchor.position.clone().addScaledVector(lobeAnchor.normal, earOutOffset);
        if (acc.earrings === 'studs') {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.068, 10, 8), erMat);
          stud.position.copy(lobePos);
          stud.userData.noOutline = true;
          erGrp.add(stud);
        } else if (acc.earrings === 'hoops') {
          const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * 0.135, r * 0.022, 8, 18), erMat);
          hoop.rotation.y = Math.PI / 2 - side * 0.22;
          hoop.position.set(lobePos.x + side * r * 0.028, lobePos.y - r * 0.09, lobePos.z);
          hoop.userData.noOutline = true;
          erGrp.add(hoop);
        } else {
          const topStud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.052, 8, 6), erMat);
          topStud.position.copy(lobePos);
          topStud.userData.noOutline = true;
          erGrp.add(topStud);
          const drop = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.088, 1), gemMat);
          drop.scale.set(0.75, 1.42, 0.75);
          drop.position.set(lobePos.x + side * r * 0.024, lobePos.y - r * 0.15, lobePos.z);
          drop.userData.noOutline = true;
          erGrp.add(drop);
        }
      }
      this.registerSlotGroup('accessories', this.rig.head, erGrp);
    }

    // 5. NECKWEAR (Properly colored with acc.neckwearColor!)
    if (acc.neckwear !== 'none') {
      const nwGrp = new THREE.Group();
      const neckR = m.headRadius * (config.body.gender === 'feminine' ? 0.31 : 0.35);
      const nwMain = this.makeMat(
        {
          color: acc.neckwearColor,
          roughness: acc.neckwear === 'necklace' ? 0.25 : 0.72,
          metalness: acc.neckwear === 'necklace' ? 0.78 : 0.05,
        },
        config,
        wireframe
      );
      const nwTrim = this.makeMat(
        { color: shiftHex(acc.neckwearColor, -0.14), roughness: 0.74, metalness: 0.04 },
        config,
        wireframe
      );

      if (acc.neckwear === 'scarf') {
        const chestSurfaceZ =
          m.torsoDepth +
          0.02 +
          config.top.fit * 0.02 +
          (config.body.gender === 'feminine' ? m.torsoDepth * 0.2 : config.body.musculature * 0.028);

        const loop1 = new THREE.Mesh(new THREE.TorusGeometry(neckR * 1.54, 0.044, 10, 20), nwMain);
        loop1.rotation.x = Math.PI / 2 + 0.1;
        loop1.position.set(0, 0.015, 0.005);
        loop1.castShadow = true;
        nwGrp.add(loop1);

        const loop2 = new THREE.Mesh(new THREE.TorusGeometry(neckR * 1.5, 0.036, 10, 20), nwTrim);
        loop2.rotation.x = Math.PI / 2 - 0.12;
        loop2.position.set(0, 0.044, 0.0);
        nwGrp.add(loop2);

        // Scarf tail drapes cleanly outside the jacket/bust surface on the right chest (ZERO clipping!)
        const tailGeo = createHairLockGeometry(
          [
            new THREE.Vector3(neckR * 0.78, 0.01, neckR * 1.44),
            new THREE.Vector3(neckR * 0.96, -0.11, chestSurfaceZ + 0.036),
            new THREE.Vector3(neckR * 0.9, -0.25, chestSurfaceZ + 0.032),
          ],
          0.048,
          0.042,
          style,
          poly,
          0.32
        );
        const tail = new THREE.Mesh(tailGeo, nwMain);
        tail.castShadow = true;
        nwGrp.add(tail);
      } else if (acc.neckwear === 'necklace' || acc.neckwear === 'choker') {
        const isChoker = acc.neckwear === 'choker';
        const chain = new THREE.Mesh(
          new THREE.TorusGeometry(neckR * (isChoker ? 1.18 : 1.44), isChoker ? 0.016 : 0.01, 8, 22),
          nwMain
        );
        chain.rotation.x = Math.PI / 2 + (isChoker ? 0.05 : 0.36);
        chain.position.set(0, isChoker ? m.neckHeight * 0.45 : -0.005, isChoker ? 0.002 : 0.025);
        nwGrp.add(chain);

        const pendant = new THREE.Mesh(
          new THREE.OctahedronGeometry(isChoker ? 0.022 : 0.032, 0),
          goldMetalMat
        );
        pendant.scale.set(1, 1.3, 0.55);
        pendant.position.set(0, isChoker ? m.neckHeight * 0.42 : -0.075, isChoker ? neckR * 1.24 : neckR * 1.65);
        pendant.userData.noOutline = true;
        nwGrp.add(pendant);
      } else if (acc.neckwear === 'tie') {
        const knot = new THREE.Mesh(createBeveledBox(0.042, 0.036, 0.032, 0.008, style), nwMain);
        knot.position.set(0, -0.01, neckR * 1.22);
        nwGrp.add(knot);

        const blade = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: -0.34, rx: 0.005, rz: 0.008, zOffset: m.torsoDepth + 0.042 },
              { y: -0.28, rx: 0.036, rz: 0.01, zOffset: m.torsoDepth + 0.048 },
              { y: -0.03, rx: 0.018, rz: 0.01, zOffset: neckR * 1.22 },
            ],
            8,
            true,
            true
          ),
          nwMain
        );
        nwGrp.add(blade);
      } else if (acc.neckwear === 'bandana') {
        const wrap = new THREE.Mesh(new THREE.TorusGeometry(neckR * 1.38, 0.032, 8, 18), nwMain);
        wrap.rotation.x = Math.PI / 2 + 0.2;
        wrap.position.set(0, 0.01, 0.006);
        nwGrp.add(wrap);

        const tri = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 4), nwMain);
        tri.scale.set(1.15, 1, 0.35);
        tri.rotation.x = Math.PI - 0.12;
        tri.position.set(0, -0.085, neckR * 1.48);
        nwGrp.add(tri);
      }

      addOutlineCloneIfNeeded(nwGrp, config);
      this.registerSlotGroup('accessories', this.rig.neck, nwGrp);
    }

    // 6. BACK ACCESSORIES (Properly colored with acc.backColor + exact BackAccessoryId!)
    if (acc.back !== 'none') {
      const bkGrp = new THREE.Group();
      const zBack = -(m.torsoDepth + 0.044);
      const bkMain = this.makeMat(
        {
          color: acc.backColor,
          roughness: acc.back === 'jetpack' ? 0.3 : 0.66,
          metalness: acc.back === 'jetpack' ? 0.72 : 0.08,
        },
        config,
        wireframe
      );
      const bkTrim = this.makeMat(
        { color: shiftHex(acc.backColor, -0.18), roughness: 0.62, metalness: 0.1 },
        config,
        wireframe
      );

      if (acc.back === 'backpack') {
        const packBody = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: m.torsoHeight * 0.2, rx: m.chestW * 0.72, rz: 0.08, zOffset: zBack - 0.082, squareness: 0.55 },
              { y: m.torsoHeight * 0.52, rx: m.chestW * 0.78, rz: 0.095, zOffset: zBack - 0.09, squareness: 0.55 },
              { y: m.torsoHeight * 0.84, rx: m.chestW * 0.64, rz: 0.075, zOffset: zBack - 0.076, squareness: 0.45 },
            ],
            14,
            true,
            true
          ),
          bkMain
        );
        packBody.castShadow = true;
        bkGrp.add(packBody);

        const flap = new THREE.Mesh(
          createBeveledBox(m.chestW * 1.34, m.torsoHeight * 0.24, 0.16, 0.032, style),
          bkTrim
        );
        flap.position.set(0, m.torsoHeight * 0.76, zBack - 0.098);
        flap.rotation.x = 0.14;
        bkGrp.add(flap);

        const pouch = new THREE.Mesh(
          createBeveledBox(m.chestW * 1.08, m.torsoHeight * 0.24, 0.065, 0.018, style),
          bkTrim
        );
        pouch.position.set(0, m.torsoHeight * 0.34, zBack - 0.185);
        bkGrp.add(pouch);

        const chestFrontZ =
          m.torsoDepth +
          0.02 +
          config.top.fit * 0.022 +
          (config.body.gender === 'feminine' ? m.torsoDepth * 0.2 : config.body.musculature * 0.028);

        for (const side of [-1, 1] as const) {
          const buckle = new THREE.Mesh(createBeveledBox(0.032, 0.036, 0.016, 0.004, style), goldMetalMat);
          buckle.position.set(side * m.chestW * 0.34, m.torsoHeight * 0.62, zBack - 0.185);
          buckle.userData.noOutline = true;
          bkGrp.add(buckle);

          if (style === 'voxel') {
            // Crisp orthogonal voxel backpack straps flush on the shoulders (zero angled tube pokes!)
            const vx = side * m.chestW * 0.76;
            const vzFront = (m.torsoDepth + 0.016 + config.top.fit * 0.02) * 0.96 + 0.012;
            const sFront = new THREE.Mesh(new THREE.BoxGeometry(0.036, m.torsoHeight * 0.56, 0.018), bkTrim);
            sFront.position.set(vx, m.torsoHeight * 0.72, vzFront);
            bkGrp.add(sFront);
            const sTop = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, vzFront * 2 + 0.03), bkTrim);
            sTop.position.set(vx, m.torsoHeight + 0.012, 0);
            bkGrp.add(sTop);
          } else {
            // Wide shoulder-hugging harness straps cleanly OUTSIDE jacket front (ZERO chest poke-through!)
            const strap = new THREE.Mesh(
              createHairLockGeometry(
                [
                  new THREE.Vector3(side * m.chestW * 0.6, m.torsoHeight * 0.78, zBack - 0.01),
                  new THREE.Vector3(side * m.chestW * 0.66, m.torsoHeight * 0.96, 0.01),
                  new THREE.Vector3(side * m.chestW * 0.72, m.torsoHeight * 0.72, chestFrontZ + 0.016),
                  new THREE.Vector3(side * m.chestW * 0.76, m.torsoHeight * 0.44, 0.02),
                  new THREE.Vector3(side * m.chestW * 0.72, m.torsoHeight * 0.36, zBack),
                ],
                0.019,
                0.017,
                style,
                poly,
                0.3
              ),
              bkTrim
            );
            strap.userData.noOutline = true;
            bkGrp.add(strap);
          }
        }
      } else if (acc.back === 'cape') {
        const capeW = m.chestW * 1.48;
        const capeH = m.torsoHeight + m.thighLen * 0.85;
        const capeGeo = new THREE.PlaneGeometry(capeW, capeH, 10, 8);
        const pos = capeGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const tDown = 0.5 - y / capeH;
          const uX = x / (capeW * 0.5);
          const flare = THREE.MathUtils.lerp(0.68, 1.38, tDown);
          const waveZ = -tDown * 0.22 + Math.cos(uX * Math.PI * 3.0) * (0.034 * tDown) - (1 - uX * uX) * 0.04;
          pos.setXYZ(i, x * flare, y, waveZ);
        }
        pos.needsUpdate = true;
        capeGeo.computeVertexNormals();
        const capeMat = this.makeMat(
          { color: acc.backColor, roughness: 0.72, side: THREE.DoubleSide },
          config,
          wireframe
        );
        const cape = new THREE.Mesh(capeGeo, capeMat);
        cape.position.set(0, m.torsoHeight * 0.94 - capeH * 0.5, zBack - 0.018);
        cape.castShadow = true;
        bkGrp.add(cape);

        for (const side of [-1, 1] as const) {
          const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 12), goldMetalMat);
          clasp.rotation.x = Math.PI / 2;
          clasp.position.set(side * m.chestW * 0.54, m.torsoHeight * 0.92, m.torsoDepth + 0.032);
          clasp.userData.noOutline = true;
          bkGrp.add(clasp);
        }
      } else if (acc.back === 'satchel') {
        const chestFrontZ =
          m.torsoDepth +
          0.02 +
          config.top.fit * 0.022 +
          (config.body.gender === 'feminine' ? m.torsoDepth * 0.2 : config.body.musculature * 0.028);

        // Full shoulder-to-hip crossbody satchel strap visibly draping over the left shoulder!
        const strap = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(-m.chestW * 0.54, m.torsoHeight * 0.97, 0.0),
              new THREE.Vector3(-m.chestW * 0.36, m.torsoHeight * 0.82, chestFrontZ + 0.022),
              new THREE.Vector3(0.06, m.torsoHeight * 0.5, chestFrontZ + 0.028),
              new THREE.Vector3(m.hipW + 0.066, m.torsoHeight * 0.14, 0.05),
              new THREE.Vector3(0.04, m.torsoHeight * 0.48, -(m.torsoDepth + 0.056)),
              new THREE.Vector3(-m.chestW * 0.48, m.torsoHeight * 0.84, -(m.torsoDepth + 0.048)),
              new THREE.Vector3(-m.chestW * 0.54, m.torsoHeight * 0.97, 0.0),
            ],
            0.02,
            0.02,
            style,
            poly,
            0.34
          ),
          bkTrim
        );
        strap.userData.noOutline = true;
        bkGrp.add(strap);

        const bag = new THREE.Mesh(createBeveledBox(0.11, 0.19, 0.21, 0.026, style), bkMain);
        bag.position.set(m.hipW + 0.088, m.torsoHeight * 0.05, 0.01);
        bag.rotation.z = 0.08;
        bag.castShadow = true;
        bkGrp.add(bag);

        const flap = new THREE.Mesh(createBeveledBox(0.118, 0.085, 0.214, 0.018, style), bkTrim);
        flap.position.set(m.hipW + 0.092, m.torsoHeight * 0.1, 0.01);
        flap.rotation.z = 0.08;
        bkGrp.add(flap);

        const clasp = new THREE.Mesh(createBeveledBox(0.02, 0.034, 0.038, 0.004, style), goldMetalMat);
        clasp.position.set(m.hipW + 0.148, m.torsoHeight * 0.05, 0.01);
        clasp.userData.noOutline = true;
        bkGrp.add(clasp);
      } else if (acc.back === 'quiver') {
        const quiv = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.046, 0.44, 12), bkMain);
        quiv.position.set(-0.04, m.torsoHeight * 0.6, zBack - 0.055);
        quiv.rotation.z = -0.36;
        quiv.castShadow = true;
        bkGrp.add(quiv);
        for (let a = -1; a <= 1; a++) {
          const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6), bkTrim);
          arrow.position.set(0.04 + a * 0.026, m.torsoHeight * 0.94, zBack - 0.06 + a * 0.015);
          arrow.rotation.z = -0.36;
          bkGrp.add(arrow);
        }
      } else if (acc.back === 'jetpack') {
        for (const side of [-1, 1] as const) {
          const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.26, 8, 14), bkMain);
          tank.position.set(side * 0.086, m.torsoHeight * 0.62, zBack - 0.075);
          tank.castShadow = true;
          bkGrp.add(tank);
          const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.056, 0.072, 12), bkTrim);
          nozzle.position.set(side * 0.086, m.torsoHeight * 0.38, zBack - 0.075);
          bkGrp.add(nozzle);
        }
        const bridge = new THREE.Mesh(createBeveledBox(0.22, 0.16, 0.07, 0.014, style), bkTrim);
        bridge.position.set(0, m.torsoHeight * 0.64, zBack - 0.055);
        bkGrp.add(bridge);
      } else if (acc.back === 'wings_mini') {
        for (const side of [-1, 1] as const) {
          const wingGroup = new THREE.Group();
          wingGroup.position.set(side * 0.07, m.torsoHeight * 0.74, zBack - 0.02);
          wingGroup.rotation.y = -side * 0.34;
          const feathers = 5;
          for (let f = 0; f < feathers; f++) {
            const t = f / (feathers - 1);
            const fLen = 0.44 - t * 0.18;
            const feather = new THREE.Mesh(
              createHairLockGeometry(
                [
                  new THREE.Vector3(0, 0.06 - t * 0.12, 0),
                  new THREE.Vector3(side * fLen * 0.58, 0.14 - t * 0.2, -0.04),
                  new THREE.Vector3(side * fLen, 0.06 - t * 0.34, -0.1),
                ],
                0.052,
                0.015,
                style,
                poly,
                0.28
              ),
              f % 2 === 0 ? bkMain : bkTrim
            );
            feather.castShadow = true;
            wingGroup.add(feather);
          }
          bkGrp.add(wingGroup);
        }
      }

      addOutlineCloneIfNeeded(bkGrp, config);
      this.registerSlotGroup('accessories', this.rig.hips, bkGrp);
    }

    // 7. BELT (Properly checks acc.belt !== 'none' + uses acc.beltColor & belt style!)
    if (acc.belt !== 'none') {
      const beltGrp = new THREE.Group();
      const beltMat = this.makeMat({ color: acc.beltColor, roughness: 0.58, metalness: 0.08 }, config, wireframe);
      const bPad = (acc.belt === 'sash' ? 0.032 : 0.026) + config.top.fit * 0.016;
      const beltH = acc.belt === 'sash' ? 0.105 : 0.085;
      const beltGeo = createLoftGeometry(
        [
          { y: m.torsoHeight * 0.14, rx: m.hipW + bPad, rz: m.torsoDepth * 1.0 + bPad, squareness: 0.2 },
          { y: m.torsoHeight * 0.14 + beltH, rx: THREE.MathUtils.lerp(m.hipW, m.waistW, 0.34) + bPad, rz: m.torsoDepth * 0.96 + bPad, squareness: 0.2 },
        ],
        getRadialSegments(style, poly, 16),
        true,
        true
      );
      const belt = new THREE.Mesh(beltGeo, beltMat);
      belt.castShadow = true;
      beltGrp.add(belt);

      if (acc.belt === 'sash') {
        // Stylized draped sash side ribbon tail for tunics/dresses
        const sashTail = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(m.hipW * 0.68, m.torsoHeight * 0.16, m.torsoDepth + bPad),
              new THREE.Vector3(m.hipW * 0.88, -0.02, m.torsoDepth + bPad + 0.026),
              new THREE.Vector3(m.hipW * 0.96, -0.18, m.torsoDepth + bPad + 0.034),
            ],
            0.042,
            0.036,
            style,
            poly,
            0.28
          ),
          beltMat
        );
        sashTail.castShadow = true;
        beltGrp.add(sashTail);
      } else {
        const buckleFrame = new THREE.Mesh(createBeveledBox(0.068, 0.054, 0.02, 0.006, style), goldMetalMat);
        buckleFrame.position.set(0, m.torsoHeight * 0.14 + beltH * 0.5, m.torsoDepth + bPad + 0.008);
        beltGrp.add(buckleFrame);

        const buckleCenter = new THREE.Mesh(createBeveledBox(0.034, 0.028, 0.024, 0.003, style), beltMat);
        buckleCenter.position.set(0, m.torsoHeight * 0.14 + beltH * 0.5, m.torsoDepth + bPad + 0.009);
        buckleCenter.userData.noOutline = true;
        beltGrp.add(buckleCenter);
      }

      if (acc.belt === 'utility') {
        for (const side of [-1, 1] as const) {
          const pouch = new THREE.Mesh(createBeveledBox(0.064, 0.072, 0.042, 0.008, style), beltMat);
          pouch.position.set(side * (m.hipW * 0.72), m.torsoHeight * 0.16, m.torsoDepth * 0.8 + bPad);
          pouch.rotation.y = side * 0.55;
          beltGrp.add(pouch);
        }
      }

      addOutlineCloneIfNeeded(beltGrp, config);
      this.registerSlotGroup('accessories', this.rig.hips, beltGrp);
    }

    // 8. HANDS / WRISTWEAR (Exact HandAccessoryId: gloves, fingerless, watch, bracelets + acc.handsColor!)
    if (acc.hands !== 'none') {
      const wristR = m.armRadius * 0.65;
      const handMat = this.makeMat(
        {
          color: acc.handsColor,
          roughness: acc.hands === 'bracelets' ? 0.26 : 0.62,
          metalness: acc.hands === 'bracelets' ? 0.78 : 0.1,
        },
        config,
        wireframe
      );
      const handTrim = this.makeMat(
        { color: shiftHex(acc.handsColor, -0.16), roughness: 0.58, metalness: 0.12 },
        config,
        wireframe
      );

      if (acc.hands === 'gloves') {
        for (const side of [-1, 1] as const) {
          const handBone = side > 0 ? this.rig.handL : this.rig.handR;
          const glove = createHandGroup(m.handSize * 1.07, wristR * 1.08, side, style, handMat);
          const gCuff = new THREE.Mesh(new THREE.TorusGeometry(wristR * 1.1, 0.012, 8, 14), handTrim);
          gCuff.rotation.x = Math.PI / 2;
          gCuff.position.set(0, 0.024, 0);
          glove.add(gCuff);
          addOutlineCloneIfNeeded(glove, config, 0.75);
          this.registerSlotGroup('accessories', handBone, glove);
        }
      } else if (acc.hands === 'fingerless') {
        for (const side of [-1, 1] as const) {
          const handBone = side > 0 ? this.rig.handL : this.rig.handR;
          const fGrp = new THREE.Group();
          const wrap = new THREE.Mesh(
            createLoftGeometry(
              [
                { y: -m.handSize * 0.78, rx: m.handSize * 0.45, rz: m.handSize * 0.22, squareness: 0.34 },
                { y: -m.handSize * 0.12, rx: wristR * 1.08, rz: wristR * 0.96, squareness: 0.15 },
                { y: 0.02, rx: wristR * 1.06, rz: wristR * 1.02, squareness: 0.1 },
              ],
              12,
              true,
              true
            ),
            handMat
          );
          fGrp.add(wrap);
          addOutlineCloneIfNeeded(fGrp, config, 0.75);
          this.registerSlotGroup('accessories', handBone, fGrp);
        }
      } else if (acc.hands === 'watch') {
        const wGrp = new THREE.Group();
        const strap = new THREE.Mesh(new THREE.TorusGeometry(wristR * 1.08, 0.011, 8, 16), handMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.set(0, -m.forearmLen + 0.044, 0);
        wGrp.add(strap);
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 14), goldMetalMat);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(0, -m.forearmLen + 0.044, wristR * 1.12);
        wGrp.add(bezel);
        const dial = new THREE.Mesh(
          new THREE.CircleGeometry(0.017, 14),
          this.makeMat({ color: '#F8FAFC', roughness: 0.2 }, config, wireframe)
        );
        dial.position.set(0, -m.forearmLen + 0.044, wristR * 1.12 + 0.008);
        dial.userData.noOutline = true;
        wGrp.add(dial);
        addOutlineCloneIfNeeded(wGrp, config, 0.7);
        this.registerSlotGroup('accessories', this.rig.forearmL, wGrp);
      } else if (acc.hands === 'bracelets') {
        for (const side of [-1, 1] as const) {
          const foreBone = side > 0 ? this.rig.forearmL : this.rig.forearmR;
          const bGrp = new THREE.Group();
          for (let i = 0; i < 2; i++) {
            const bangle = new THREE.Mesh(
              new THREE.TorusGeometry(wristR * 1.14, 0.009, 8, 16),
              i === 0 ? handMat : goldMetalMat
            );
            bangle.rotation.x = Math.PI / 2 + (i === 0 ? 0.1 : -0.08);
            bangle.position.set(0, -m.forearmLen + 0.036 + i * 0.022, 0);
            bGrp.add(bangle);
          }
          addOutlineCloneIfNeeded(bGrp, config, 0.7);
          this.registerSlotGroup('accessories', foreBone, bGrp);
        }
      }
    }
  }

  public dispose(): void {
    for (const list of this.slotGroups.values()) {
      for (const g of list) {
        g.parent?.remove(g);
        disposeGroup(g);
      }
    }
    this.slotGroups.clear();
    this.rig.skeletonHelper.dispose();
  }
}
