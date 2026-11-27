import * as THREE from 'three';
import { CharacterConfig } from '../types/character';
import {
  LoftRing,
  createBeveledBox,
  createHairLockGeometry,
  createHandGroup,
  createLimbSegmentGeometry,
  createLoftGeometry,
  createSculptedEarGeometry,
  createSculptedHeadGeometry,
  createSculptedNeckGeometry,
  createSculptedNoseGeometry,
  createShoeSilhouette,
  createTorsoGeometry,
  getRadialSegments,
} from './geometryHelpers';
import { BodyMetrics, HumanoidRig, createHumanoidRig, updateRigProportions } from './rigSystem';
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

export function computeBodyMetrics(config: CharacterConfig): BodyMetrics {
  const { body, footwear, artStyle } = config;
  const ageScale = body.age === 'child' ? 0.78 : body.age === 'teen' ? 0.92 : 1.0;
  const h = body.height * ageScale;
  const styleBlocky = artStyle === 'voxel' ? 1.04 : 1.0;

  const footSize = 0.96 * body.footSize * Math.sqrt(h);
  // Matches createShoeSilhouette exact totalHeight so feet rest 100% flush on y = 0
  const footHeight =
    footwear.style === 'barefoot'
      ? 0.056 * footSize
      : 0.068 * footSize + 0.036 * footwear.soleHeight;

  const legTotal = 0.78 * h * body.legLength;
  const thighLen = legTotal * 0.52;
  const shinLen = legTotal * 0.48;
  // thighL.position.y is +0.005 so ankle is at hipY + 0.005 - thighLen - shinLen;
  // sole bottom is at ankle - footHeight -> set hipY so sole bottom == 0.0!
  const hipY = thighLen + shinLen + footHeight - 0.005;

  const torsoHeight = 0.56 * h;
  const neckHeight = (artStyle === 'voxel' ? 0.036 : 0.066) * h;
  const baseHeadR =
    (artStyle === 'voxel' ? 0.198 : 0.192) *
    body.headRatio *
    (body.age === 'child' ? 1.14 : 1.0);

  const weightMul = body.weight;
  const buildMul = 0.85 + body.build * 0.32;
  const genderChest = body.gender === 'masculine' ? 1.09 : body.gender === 'feminine' ? 0.91 : 1.0;
  const genderWaist = body.gender === 'feminine' ? 0.88 : body.gender === 'masculine' ? 1.02 : 0.96;
  const genderHip = body.gender === 'feminine' ? 1.08 : body.gender === 'masculine' ? 0.94 : 1.0;

  const chestW = 0.2 * body.shoulderWidth * weightMul * buildMul * genderChest * styleBlocky;
  const waistW = 0.152 * weightMul * buildMul * genderWaist * (1 - body.musculature * 0.07);
  const hipW = 0.184 * body.hipWidth * weightMul * buildMul * genderHip * styleBlocky;
  const torsoDepth = 0.124 * weightMul * buildMul;

  const armTotal = 0.54 * h * body.armLength;
  const upperArmLen = armTotal * 0.52;
  const forearmLen = armTotal * 0.48;
  const genderLimb = body.gender === 'feminine' ? 0.9 : body.gender === 'masculine' ? 1.04 : 0.97;
  const armRadius = (0.049 + body.musculature * 0.015) * Math.sqrt(weightMul) * genderLimb;
  const legRadius = (0.07 + body.musculature * 0.014) * Math.sqrt(weightMul) * (body.gender === 'feminine' ? 0.97 : 1.0);

  // Embed upper arm socket smoothly into the sculpted upper chest/deltoid slope!
  const shoulderX =
    artStyle === 'voxel'
      ? chestW * 0.98 + armRadius * 0.92
      : chestW * 0.92 + armRadius * 0.24;
  const hipOffsetX = Math.max(legRadius * 1.04, hipW * 0.5);

  return {
    totalHeight: hipY + torsoHeight + neckHeight + baseHeadR * 2,
    hipY,
    torsoHeight,
    neckHeight,
    headRadius: baseHeadR,
    chestW,
    waistW,
    hipW,
    torsoDepth,
    shoulderX,
    shoulderY: hipY + torsoHeight * 0.875,
    upperArmLen,
    forearmLen,
    armRadius,
    hipOffsetX,
    thighLen,
    shinLen,
    legRadius,
    footHeight,
    handSize: 0.08 * body.handSize * Math.sqrt(h) * (body.gender === 'feminine' ? 0.92 : 1.0),
    footSize,
  };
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
  config: CharacterConfig
): void {
  const wantOutline =
    config.shader.outlineEnabled || config.shader.activeShader === 'outline';
  if (!wantOutline || config.shader.activeShader === 'wireframe') return;

  const outlineMat = createOutlineMaterial(
    config.shader.outlineThickness,
    config.shader.outlineColor
  );

  const meshes: THREE.Mesh[] = [];
  targetGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.isOutline && !obj.userData.noOutline) {
      meshes.push(obj);
    }
  });

  for (const mesh of meshes) {
    // Use averaged smooth normals so inverted-hull outlines never tear on hard edges or UV seams!
    const smoothGeo = buildSmoothOutlineGeometry(mesh.geometry);
    const outline = new THREE.Mesh(smoothGeo, outlineMat);
    outline.userData.isOutline = true;
    outline.castShadow = false;
    outline.receiveShadow = false;
    mesh.add(outline);
  }
}

export class ModularCharacterAssembly {
  public readonly rig: HumanoidRig;
  public metrics: BodyMetrics;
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
    this.lastWireframe = wireframe;
    updateRigProportions(this.rig, this.metrics);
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
    const headKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.face)}|${JSON.stringify(config.eyes)}`;
    const hairKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.hair)}|${config.accessories.headwear}`;
    const topKey = `${bodyKey}|${JSON.stringify(config.top)}`;
    const bottomKey = `${bodyKey}|${JSON.stringify(config.bottom)}|${config.top.style}`;
    const footKey = `${bodyKey}|${JSON.stringify(config.footwear)}`;
    const accKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.accessories)}`;

    const globalChanged = this.lastSignature.style !== styleKey || this.lastWireframe !== wireframe;
    const bodyChanged = globalChanged || this.lastSignature.body !== bodyKey;

    if (bodyChanged) {
      this.metrics = computeBodyMetrics(config);
      updateRigProportions(this.rig, this.metrics);
    }

    let anyRebuilt = false;

    if (bodyChanged) {
      this.buildBody(config, wireframe);
      anyRebuilt = true;
    }
    if (bodyChanged || this.lastSignature.head !== headKey) {
      this.buildHead(config, wireframe);
      anyRebuilt = true;
    }
    if (bodyChanged || this.lastSignature.hair !== hairKey) {
      this.buildHair(config, wireframe);
      anyRebuilt = true;
    }
    if (bodyChanged || this.lastSignature.top !== topKey) {
      this.buildTop(config, wireframe);
      anyRebuilt = true;
    }
    if (bodyChanged || this.lastSignature.bottom !== bottomKey) {
      this.buildBottom(config, wireframe);
      anyRebuilt = true;
    }
    if (bodyChanged || this.lastSignature.foot !== footKey) {
      this.buildFootwear(config, wireframe);
      anyRebuilt = true;
    }
    if (bodyChanged || this.lastSignature.acc !== accKey) {
      this.buildAccessories(config, wireframe);
      anyRebuilt = true;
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
    const neckR = m.headRadius * (config.body.gender === 'feminine' ? 0.31 : 0.35);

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

    // Seamless anatomical torso (pelvis saddle -> hips -> waist -> chest/bust -> trapezius -> neck collar)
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

    // Overlapping sculpted neck loft blending trapezius seamlessly into jaw/skull base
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

    // Arms (continuous hemisphere-capped anatomical muscle limbs + 4-finger sculpted hands)
    for (const side of [-1, 1] as const) {
      const upperBone = side > 0 ? this.rig.upperArmL : this.rig.upperArmR;
      const foreBone = side > 0 ? this.rig.forearmL : this.rig.forearmR;
      const handBone = side > 0 ? this.rig.handL : this.rig.handR;

      const uGrp = new THREE.Group();
      const upperGeo = createLimbSegmentGeometry({
        style,
        polyDensity: poly,
        length: m.upperArmLen,
        topRadius: m.armRadius * (1.08 + config.body.musculature * 0.14),
        midRadius: m.armRadius * (1.0 + config.body.musculature * 0.12),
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

      const wristR = m.armRadius * 0.62;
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

      const hGrp = createHandGroup(m.handSize, wristR, side, style, skinMat);
      addOutlineCloneIfNeeded(hGrp, config);
      this.registerSlotGroup('body', handBone, hGrp);
    }

    // Legs (hemisphere-capped sculpted thighs & tapered calves/ankles)
    for (const side of [-1, 1] as const) {
      const thighBone = side > 0 ? this.rig.thighL : this.rig.thighR;
      const shinBone = side > 0 ? this.rig.shinL : this.rig.shinR;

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
    }
  }

  private buildHead(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('head');
    const m = this.metrics;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const r = m.headRadius;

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

    const headCenterY = r * 0.96;

    // Sculpted 3D Nose smoothly embedded into the front face surface
    if (config.head.noseStyle !== 'none') {
      const noseGeo = createSculptedNoseGeometry(config.head.noseStyle, config.head.noseSize, r, style);
      const noseMesh = new THREE.Mesh(noseGeo, skinPlainMat);
      noseMesh.position.set(0, headCenterY - r * 0.05, r * (style === 'voxel' ? 1.0 : 0.96));
      noseMesh.castShadow = true;
      noseMesh.userData.noOutline = true; // keeps face clean in ink-outline mode
      headGroup.add(noseMesh);
    }

    // Sculpted Curved 3D Ears hugging the side temples with natural outward cant
    const earX = r * config.head.faceWidth * (config.body.gender === 'feminine' ? 0.96 : 1.0) * (style === 'voxel' ? 1.03 : 0.94);
    for (const side of [-1, 1] as const) {
      const earGeo = createSculptedEarGeometry(config.head.earStyle, config.head.earSize, r, side, style);
      const ear = new THREE.Mesh(earGeo, skinPlainMat);
      ear.position.set(side * earX, headCenterY - r * 0.05, -r * 0.04);
      ear.rotation.y = -side * 0.28;
      ear.castShadow = true;
      headGroup.add(ear);
    }

    // Optional 3D Geometry / Hybrid Eyes & Tapered Brows
    if (config.face.technique === 'geometry' || config.face.technique === 'hybrid') {
      const eyeWhiteMat = this.makeMat({ color: '#FFFFFF', roughness: 0.2 }, config, wireframe);
      const irisMat = this.makeMat({ color: config.eyes.eyeColor, roughness: 0.16 }, config, wireframe);
      const browMat = this.makeMat({ color: config.eyes.eyebrowColor, roughness: 0.78, isHair: true }, config, wireframe);
      const ex = r * 0.31 * config.eyes.eyeSpacing;
      const ey = headCenterY + r * (0.09 + config.eyes.eyeHeight);
      const ez = r * (style === 'voxel' ? 1.01 : 0.94);
      const er = r * 0.135 * config.eyes.eyeScale;

      for (const side of [-1, 1] as const) {
        if (config.face.technique === 'geometry') {
          const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(er, 12, 10), eyeWhiteMat);
          eyeBall.scale.set(1, 1.08, 0.45);
          eyeBall.position.set(side * ex, ey, ez);
          eyeBall.userData.noOutline = true;
          headGroup.add(eyeBall);

          const pupil = new THREE.Mesh(new THREE.SphereGeometry(er * 0.58, 10, 8), irisMat);
          pupil.scale.set(1, 1.06, 0.48);
          pupil.position.set(side * ex, ey, ez + er * 0.34);
          pupil.userData.noOutline = true;
          headGroup.add(pupil);
        }

        const browGeo = createHairLockGeometry(
          [
            new THREE.Vector3(side * (ex - er * 0.9), ey + er * 1.28, ez + r * 0.02),
            new THREE.Vector3(side * ex, ey + er * 1.44, ez + r * 0.05),
            new THREE.Vector3(side * (ex + er * 0.95), ey + er * 1.24, ez - r * 0.02),
          ],
          er * 0.28 * config.eyes.eyebrowThickness,
          er * 0.12 * config.eyes.eyebrowThickness,
          style,
          poly,
          0.55
        );
        const brow = new THREE.Mesh(browGeo, browMat);
        brow.rotation.z =
          config.eyes.eyebrowStyle === 'angry'
            ? -side * 0.22
            : config.eyes.eyebrowStyle === 'worried'
            ? side * 0.18
            : 0;
        brow.userData.noOutline = true;
        headGroup.add(brow);
      }
    }

    // Sculpted Jawline-Hugging 3D Facial Hair (Masculine/Neutral only)
    if (
      config.body.gender !== 'feminine' &&
      config.face.facialHair !== 'none' &&
      config.face.facialHair !== 'stubble' &&
      config.accessories.facewear === 'none'
    ) {
      const beardMat = this.makeMat(
        { color: config.face.facialHairColor, roughness: 0.82, isHair: true },
        config,
        wireframe
      );
      const fh = config.face.facialHair;
      const fw = config.head.faceWidth;
      const zFront = r * (style === 'voxel' ? 1.01 : 0.97);

      if (fh === 'mustache' || fh === 'handlebar' || fh === 'full_beard' || fh === 'long_beard') {
        for (const side of [-1, 1] as const) {
          const pts =
            fh === 'handlebar'
              ? [
                  new THREE.Vector3(0, headCenterY - r * 0.21, zFront + r * 0.03),
                  new THREE.Vector3(side * r * 0.26, headCenterY - r * 0.26, zFront - r * 0.01),
                  new THREE.Vector3(side * r * 0.48, headCenterY - r * 0.25, zFront - r * 0.12),
                  new THREE.Vector3(side * r * 0.56, headCenterY - r * 0.14, zFront - r * 0.14),
                ]
              : [
                  new THREE.Vector3(0, headCenterY - r * 0.21, zFront + r * 0.03),
                  new THREE.Vector3(side * r * 0.24, headCenterY - r * 0.25, zFront - r * 0.02),
                  new THREE.Vector3(side * r * 0.4, headCenterY - r * 0.31, zFront - r * 0.14),
                ];
          const mHalf = new THREE.Mesh(
            createHairLockGeometry(pts, r * 0.11, r * 0.035, style, poly, 0.65),
            beardMat
          );
          mHalf.castShadow = true;
          headGroup.add(mHalf);
        }
      }

      if (fh === 'goatee') {
        const gRings: LoftRing[] = [
          { y: headCenterY - r * 0.96, rx: r * 0.16, rz: r * 0.14, zOffset: r * 0.68 },
          { y: headCenterY - r * 0.72, rx: r * 0.28, rz: r * 0.26, zOffset: r * 0.74 },
          { y: headCenterY - r * 0.48, rx: r * 0.24, rz: r * 0.18, zOffset: r * 0.78 },
        ];
        const g = new THREE.Mesh(createLoftGeometry(gRings, 10, true, true), beardMat);
        headGroup.add(g);
      } else if (fh === 'full_beard' || fh === 'long_beard') {
        const isLong = fh === 'long_beard';
        const jawRings: LoftRing[] = [
          { y: headCenterY - r * (isLong ? 1.48 : 1.06), rx: r * (isLong ? 0.24 : 0.34) * fw, rz: r * (isLong ? 0.22 : 0.32), zOffset: r * 0.48 },
          { y: headCenterY - r * (isLong ? 1.05 : 0.82), rx: r * 0.68 * fw, rz: r * 0.62, zOffset: r * 0.42 },
          { y: headCenterY - r * 0.5, rx: r * 0.92 * fw, rz: r * 0.78, zOffset: r * 0.26 },
          { y: headCenterY - r * 0.18, rx: r * 0.96 * fw, rz: r * 0.66, zOffset: r * 0.1 },
        ];
        const beard = new THREE.Mesh(createLoftGeometry(jawRings, getRadialSegments(style, poly, 14), true, true), beardMat);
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

    const m = this.metrics;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const r = m.headRadius;
    const vol = config.hair.volume;
    const len = config.hair.length;
    const fw = config.head.faceWidth * (config.body.gender === 'feminine' ? 0.96 : 1.0);
    const cy = r * 0.96;

    const hatScale =
      config.accessories.headwear === 'helmet'
        ? 0.87
        : config.accessories.headwear !== 'none' && config.accessories.headwear !== 'headband'
        ? 0.96
        : 1.0;

    const hairGroup = new THREE.Group();
    const hairMat = this.makeMat(
      {
        color: config.hair.primaryColor,
        roughness: 0.62,
        metalness: 0.04,
        isHair: true,
      },
      config,
      wireframe
    );
    const highlightMat = this.makeMat(
      {
        color: config.hair.highlights > 0.05 ? config.hair.secondaryColor : config.hair.primaryColor,
        roughness: 0.56,
        metalness: 0.06,
        isHair: true,
      },
      config,
      wireframe
    );

    const hs = config.hair.style;
    const segs = getRadialSegments(style, poly, 16);

    // 1. Form-fitting cranial scalp base & nape (hugs head radius snugly, NEVER blocks eyes/face!)
    if (hs !== 'mohawk') {
      if (style === 'voxel') {
        const capGeo = new THREE.BoxGeometry(
          r * 2.16 * fw * vol * hatScale,
          r * 0.72 * vol * hatScale,
          r * 2.16 * vol * hatScale
        );
        capGeo.translate(0, cy + r * 0.76, -r * 0.04);
        const capMesh = new THREE.Mesh(capGeo, hairMat);
        capMesh.castShadow = true;
        hairGroup.add(capMesh);

        const backGeo = new THREE.BoxGeometry(
          r * 2.14 * fw * vol * hatScale,
          r * 1.38,
          r * 0.54
        );
        const backMesh = new THREE.Mesh(backGeo, hairMat);
        backMesh.position.set(0, cy + r * 0.0, -r * 0.85 * vol * hatScale);
        backMesh.castShadow = true;
        hairGroup.add(backMesh);
      } else {
        // Snug upper-scalp dome angled cleanly back so forehead hairline sits naturally above brows
        const scalpR = r * 1.045 * THREE.MathUtils.lerp(1.0, vol, 0.55) * hatScale;
        const capGeo = new THREE.SphereGeometry(
          scalpR,
          segs,
          Math.max(10, Math.round(segs * 0.75)),
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.49
        );
        capGeo.scale(fw * 1.02, 1.05, 1.04);
        const capMesh = new THREE.Mesh(capGeo, hairMat);
        capMesh.position.set(0, cy + r * 0.03, -r * 0.04);
        capMesh.rotation.x = -0.26;
        capMesh.castShadow = true;
        capMesh.receiveShadow = true;
        hairGroup.add(capMesh);

        // Full back-of-cranium hair shell strictly wrapping the -Z hemisphere down to the nape
        const backGeo = new THREE.SphereGeometry(
          scalpR * 1.01,
          segs,
          10,
          Math.PI * 0.96,
          Math.PI * 1.08,
          Math.PI * 0.16,
          Math.PI * 0.68
        );
        backGeo.scale(fw * 1.03, 1.02, 1.06);
        const backMesh = new THREE.Mesh(backGeo, hairMat);
        backMesh.position.set(0, cy + r * 0.01, -r * 0.05);
        backMesh.castShadow = true;
        hairGroup.add(backMesh);

        // Subtle sculpted temple sideburns framing the front of the ears
        for (const side of [-1, 1] as const) {
          const burn = new THREE.Mesh(
            createHairLockGeometry(
              [
                new THREE.Vector3(side * r * 0.86 * fw, cy + r * 0.42, r * 0.22),
                new THREE.Vector3(side * r * 0.94 * fw, cy + r * 0.12, r * 0.18),
                new THREE.Vector3(side * r * 0.89 * fw, cy - r * 0.18, r * 0.1),
              ],
              r * 0.15 * vol,
              r * 0.04,
              style,
              poly,
              0.42
            ),
            hairMat
          );
          hairGroup.add(burn);
        }
      }
    }

    // 2. Sculptural layered ribbon locks tailored to each of the 15 hairstyles
    if (hs === 'spiky') {
      const layers = [
        { count: 8, ringR: r * 0.64 * vol, yBase: cy + r * 0.78 * hatScale, hMul: 0.72, tilt: 1.55 },
        { count: 5, ringR: r * 0.28 * vol, yBase: cy + r * 0.98 * hatScale, hMul: 0.82, tilt: 0.8 },
      ];
      for (const layer of layers) {
        for (let i = 0; i < layer.count; i++) {
          const a = (i / layer.count) * Math.PI * 2 + (layer.count === 5 ? 0.3 : 0);
          const sx = Math.cos(a) * layer.ringR * fw;
          const sz = Math.sin(a) * layer.ringR - r * 0.08;
          const sh = r * (layer.hMul + (i % 3) * 0.12) * len * hatScale;
          const lock = new THREE.Mesh(
            createHairLockGeometry(
              [
                new THREE.Vector3(sx * 0.65, layer.yBase - r * 0.14, sz * 0.65),
                new THREE.Vector3(sx * 1.15, layer.yBase + sh * 0.48, sz * 1.1),
                new THREE.Vector3(sx * 1.52, layer.yBase + sh * 0.95, sz * 1.38),
              ],
              r * 0.22 * vol,
              r * 0.025,
              style,
              poly,
              0.55
            ),
            i % 3 === 0 ? highlightMat : hairMat
          );
          lock.castShadow = true;
          hairGroup.add(lock);
        }
      }
    } else if (hs === 'side_part' || hs === 'short_crop' || hs === 'undercut') {
      const partSign = config.hair.sidePart >= 0 ? 1 : -1;
      const sweepCount = hs === 'undercut' ? 7 : 6;
      for (let i = 0; i < sweepCount; i++) {
        const t = i / (sweepCount - 1);
        const zBand = r * (0.52 - t * 1.05);
        const lift = hs === 'undercut' ? 1.24 : hs === 'side_part' ? 1.16 : 1.09;
        const lock = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(-partSign * r * 0.42 * fw, cy + r * 0.96 * hatScale, zBand),
              new THREE.Vector3(partSign * r * 0.14 * fw, cy + r * lift * vol * hatScale, zBand + r * 0.08),
              new THREE.Vector3(partSign * r * 0.88 * fw, cy + r * (0.56 - t * 0.18) * hatScale, zBand - r * 0.04),
            ],
            r * 0.24 * vol,
            r * 0.055,
            style,
            poly,
            0.46
          ),
          i === 1 || i === 3 ? highlightMat : hairMat
        );
        lock.castShadow = true;
        hairGroup.add(lock);
      }
      // Subtle sculpted front quiff tuft on side_part / undercut
      if (hs !== 'short_crop') {
        const quiff = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(-partSign * r * 0.28 * fw, cy + r * 0.88 * hatScale, r * 0.64),
              new THREE.Vector3(partSign * r * 0.12 * fw, cy + r * 1.08 * vol * hatScale, r * 0.84),
              new THREE.Vector3(partSign * r * 0.56 * fw, cy + r * 0.72 * hatScale, r * 0.76),
            ],
            r * 0.22 * vol,
            r * 0.04,
            style,
            poly,
            0.48
          ),
          highlightMat
        );
        quiff.castShadow = true;
        hairGroup.add(quiff);
      }
    } else if (hs === 'bob' || hs === 'long_straight' || hs === 'wavy_shoulder') {
      const drop =
        hs === 'long_straight'
          ? r * 2.15 * len
          : hs === 'wavy_shoulder'
          ? r * 1.48 * len
          : r * 0.95 * len;
      const strands = style === 'voxel' ? 7 : 13;
      for (let i = 0; i < strands; i++) {
        const frac = i / (strands - 1);
        // Wrap smoothly around back & sides (-128 deg to +128 deg centered on -Z = PI)
        const angle = Math.PI + (frac - 0.5) * Math.PI * 1.42;
        const rad = r * 1.04 * THREE.MathUtils.lerp(1.0, vol, 0.5);
        const x = Math.sin(angle) * rad * fw;
        const z = Math.cos(angle) * rad;
        // Bob curls softly inward under the chin; wavy ripples gently outward
        const isWavy = hs === 'wavy_shoulder' || config.hair.texture === 'wavy';
        const wave1 = isWavy ? Math.sin(i * 1.7) * r * 0.14 : 0;
        const wave2 = isWavy ? Math.cos(i * 1.5) * r * 0.16 : 0;
        const bobTuck = hs === 'bob' ? 0.88 : 1.08;
        const shoulderPush = z < 0 ? 1.12 : 1.04;

        const lockGeo = createHairLockGeometry(
          [
            new THREE.Vector3(x * 0.84, cy + r * 0.62 * hatScale, z * 0.84),
            new THREE.Vector3(x * 1.06 + wave1, cy + r * 0.05, z * 1.06),
            new THREE.Vector3(x * shoulderPush - wave2, cy - drop * 0.55, z * shoulderPush - r * 0.06),
            new THREE.Vector3(x * bobTuck + wave1 * 0.7, cy - drop, z * bobTuck - r * 0.04),
          ],
          r * 0.29 * vol,
          r * 0.075,
          style,
          poly,
          0.42
        );
        const strand = new THREE.Mesh(lockGeo, i % 4 === 1 ? highlightMat : hairMat);
        strand.castShadow = true;
        hairGroup.add(strand);
      }
    } else if (hs === 'curly_afro') {
      const puffs = style === 'voxel' ? 14 : 26;
      for (let i = 0; i < puffs; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / puffs);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const dist = r * 1.05 * vol * hatScale;
        const px = Math.sin(phi) * Math.sin(theta) * dist * fw;
        const py = cy + Math.cos(phi) * dist * 0.94 + r * 0.22;
        const pz = Math.sin(phi) * Math.cos(theta) * dist - r * 0.12;
        // Strictly keep front face region completely clear
        if (pz > r * 0.36 && py < cy + r * 0.58) continue;

        const puffGeo =
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 0.54 * vol, r * 0.54 * vol, r * 0.54 * vol)
            : new THREE.IcosahedronGeometry(r * 0.33 * vol, 1);
        const puff = new THREE.Mesh(puffGeo, i % 5 === 0 ? highlightMat : hairMat);
        puff.position.set(px, py, pz);
        puff.castShadow = true;
        hairGroup.add(puff);
      }
    } else if (hs === 'ponytail') {
      // Sculpted fabric hair scrunchy / band
      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.2, r * 0.075, 10, 18),
        highlightMat
      );
      tie.position.set(0, cy + r * 0.42, -r * 1.06);
      tie.rotation.x = 0.28;
      hairGroup.add(tie);

      // Multi-ribbon layered flowing ponytail (center main + 2 outer cascading ribbons!)
      const tailOffsets = [
        { dx: 0, w: r * 0.34, dropMul: 1.0, mat: hairMat },
        { dx: -r * 0.15, w: r * 0.22, dropMul: 0.88, mat: highlightMat },
        { dx: r * 0.15, w: r * 0.22, dropMul: 0.92, mat: hairMat },
      ];
      for (const to of tailOffsets) {
        const tailGeo = createHairLockGeometry(
          [
            new THREE.Vector3(to.dx * 0.3, cy + r * 0.42, -r * 1.06),
            new THREE.Vector3(to.dx * 1.1, cy + r * 0.25, -r * 1.54 * vol),
            new THREE.Vector3(to.dx * 1.35, cy - r * 0.55 * len * to.dropMul, -r * 1.64 * vol),
            new THREE.Vector3(to.dx * 0.9, cy - r * 1.38 * len * to.dropMul, -r * 1.34),
          ],
          to.w * vol,
          r * 0.045,
          style,
          poly,
          0.52
        );
        const tail = new THREE.Mesh(tailGeo, to.mat);
        tail.castShadow = true;
        hairGroup.add(tail);
      }
    } else if (hs === 'high_bun' || hs === 'twin_buns') {
      const positions =
        hs === 'high_bun'
          ? [[0, cy + r * 1.2 * hatScale, -r * 0.22]]
          : [
              [-r * 0.82 * fw, cy + r * 0.96 * hatScale, -r * 0.16],
              [r * 0.82 * fw, cy + r * 0.96 * hatScale, -r * 0.16],
            ];
      for (const [bx, by, bz] of positions) {
        const bunGeo =
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 0.64 * vol, r * 0.6 * vol, r * 0.64 * vol)
            : new THREE.SphereGeometry(r * 0.42 * vol, segs, 10);
        if (style !== 'voxel') bunGeo.scale(1.06, 0.86, 1.04);
        const bun = new THREE.Mesh(bunGeo, hairMat);
        bun.position.set(bx, by, bz);
        bun.castShadow = true;
        hairGroup.add(bun);

        // Decorative hair tie ring at base of bun
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.34 * vol, r * 0.055, 8, 16),
          highlightMat
        );
        band.position.set(bx * 0.92, by - r * 0.22 * vol, bz);
        band.rotation.x = Math.PI / 2;
        if (hs === 'twin_buns') band.rotation.y = bx > 0 ? -0.55 : 0.55;
        hairGroup.add(band);
      }
    } else if (hs === 'braids') {
      for (const side of [-1, 1] as const) {
        const links = 7;
        for (let b = 0; b < links; b++) {
          const t = b / (links - 1);
          const br = r * (0.19 - t * 0.06) * vol;
          const xBase = side * (r * 0.94 * fw + t * r * 0.1);
          const yBase = cy + r * 0.02 - t * r * 1.55 * len;
          const zBase = -r * 0.28 + t * r * 0.42;

          for (const sub of [-1, 1] as const) {
            const plait = new THREE.Mesh(
              style === 'voxel'
                ? new THREE.BoxGeometry(br * 1.4, br * 1.5, br * 1.4)
                : new THREE.SphereGeometry(br, 10, 8),
              b % 2 === 0 ? hairMat : highlightMat
            );
            plait.scale.set(0.82, 1.15, 0.88);
            plait.position.set(xBase + sub * br * 0.32, yBase - (sub > 0 ? br * 0.28 : 0), zBase);
            plait.rotation.z = sub * 0.38;
            plait.castShadow = true;
            hairGroup.add(plait);
          }
        }
        // Ribbon bow & tapered brush tip at bottom of braid
        const bowY = cy + r * 0.02 - r * 1.62 * len;
        const bow = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.11, r * 0.035, 6, 12),
          highlightMat
        );
        bow.position.set(side * (r * 1.04 * fw), bowY, r * 0.14);
        bow.rotation.x = Math.PI / 2;
        hairGroup.add(bow);
      }
    } else if (hs === 'mohawk') {
      const finCount = 8;
      for (let i = 0; i < finCount; i++) {
        const t = i / (finCount - 1);
        const a = -0.68 + t * 2.15;
        const fh = r * (0.55 + Math.sin(t * Math.PI) * 0.38) * len * hatScale;
        const sx = 0;
        const sy = cy + Math.cos(a) * r * 0.98;
        const sz = -Math.sin(a) * r * 0.98;
        const fin = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(sx, sy - Math.cos(a) * r * 0.1, sz + Math.sin(a) * r * 0.1),
              new THREE.Vector3(sx, sy + Math.cos(a) * fh * 0.55, sz - Math.sin(a) * fh * 0.55),
              new THREE.Vector3(sx, sy + Math.cos(a) * fh, sz - Math.sin(a) * fh),
            ],
            r * 0.21 * vol,
            r * 0.04,
            style,
            poly,
            0.55
          ),
          i % 2 === 0 ? hairMat : highlightMat
        );
        fin.castShadow = true;
        hairGroup.add(fin);
      }
    } else if (hs === 'pompadour') {
      // Sculpted curved pompadour crest built from 3 layered wave ribbons
      for (let i = -1; i <= 1; i++) {
        const wOff = i * r * 0.28 * fw;
        const hMul = i === 0 ? 1.0 : 0.86;
        const wave = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(wOff * 0.8, cy + r * 0.72 * hatScale, -r * 0.78),
              new THREE.Vector3(wOff, cy + r * 1.24 * vol * hMul * hatScale, r * 0.15),
              new THREE.Vector3(wOff * 0.85, cy + r * 1.12 * vol * hMul * hatScale, r * 0.96 * len),
              new THREE.Vector3(wOff * 0.65, cy + r * 0.76 * hatScale, r * 0.88 * len),
            ],
            r * 0.34 * vol,
            r * 0.12,
            style,
            poly,
            0.65
          ),
          i === 0 ? hairMat : highlightMat
        );
        wave.castShadow = true;
        hairGroup.add(wave);
      }
    }

    // 3. Sculpted Layered Bangs / Franjas (framed gracefully above the eyebrows!)
    if (config.hair.bangs !== 'none' && hs !== 'mohawk' && hs !== 'pompadour') {
      const bangCount = config.hair.bangs === 'curtain' ? 4 : 5;
      for (let i = 0; i < bangCount; i++) {
        let frac: number;
        if (config.hair.bangs === 'curtain') {
          frac = i < 2 ? -0.35 - i * 0.42 : 0.35 + (i - 2) * 0.42;
        } else {
          frac = (i / (bangCount - 1) - 0.5) * 1.4;
        }
        const bx = frac * r * 0.66 * fw;
        const sway =
          config.hair.bangs === 'side_swept'
            ? r * 0.36 * (config.hair.sidePart >= 0 ? 1 : -1)
            : config.hair.bangs === 'curtain'
            ? Math.sign(frac) * r * 0.28
            : 0;
        const tipY =
          config.hair.bangs === 'curtain'
            ? cy + r * (0.26 - Math.abs(frac) * 0.18)
            : config.hair.bangs === 'spiky'
            ? cy + r * (0.48 + (i % 2) * 0.1)
            : cy + r * 0.46;

        const bangGeo = createHairLockGeometry(
          [
            new THREE.Vector3(bx * 0.55, cy + r * 0.98 * hatScale, r * 0.36),
            new THREE.Vector3(bx + sway * 0.45, cy + r * 0.82 * hatScale, r * 0.92),
            new THREE.Vector3(bx + sway, tipY, r * (0.98 - Math.abs(frac) * 0.18)),
          ],
          r * 0.2 * vol,
          r * 0.04,
          style,
          poly,
          0.4
        );
        const bangMesh = new THREE.Mesh(bangGeo, i === 1 ? highlightMat : hairMat);
        bangMesh.castShadow = true;
        hairGroup.add(bangMesh);
      }
    }

    addOutlineCloneIfNeeded(hairGroup, config);
    this.registerSlotGroup('hair', this.rig.head, hairGroup);
  }

  private buildTop(config: CharacterConfig, wireframe: boolean): void {
    this.clearSlot('top');
    const m = this.metrics;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const top = config.top;
    const neckR = m.headRadius * (config.body.gender === 'feminine' ? 0.31 : 0.35);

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
        bumpScale: 0.014 * config.materials.clothDetailStrength,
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
        roughness: top.style === 'armor_chest' ? 0.26 : 0.58,
        metalness: top.style === 'armor_chest' ? 0.78 : 0.22,
      },
      config,
      wireframe
    );

    const fitPad = 0.017 + top.fit * 0.022;
    const isOpenFront = top.style === 'jacket' || top.style === 'coat' || top.style === 'vest';
    const isLong = top.style === 'coat' || top.style === 'tunic';
    const isDress = config.bottom.style === 'dress_skirt';

    const torsoClothGrp = new THREE.Group();

    // Tailored torso garment loft following exact anatomical contours with clean offset
    const outerGeo = createTorsoGeometry({
      style,
      polyDensity: poly,
      height: m.torsoHeight,
      chestW: m.chestW + fitPad,
      waistW: m.waistW + fitPad * (isOpenFront ? 1.15 : 0.92),
      hipW: m.hipW + fitPad + (isLong ? 0.032 : 0.01),
      depth: m.torsoDepth + fitPad,
      neckRadius: neckR,
      musculature: config.body.musculature * (1 - top.fit * 0.5),
      torsoShape: config.body.torsoShape,
      gender: config.body.gender,
      isClothing: true,
      hemFlare: isLong ? 0.14 : top.style === 'hoodie' ? 0.02 : 0.04,
      bottomExtend: isLong ? m.torsoHeight * 0.24 : isDress ? 0.01 : 0.025,
    });
    const outerMesh = new THREE.Mesh(outerGeo, mainMat);
    outerMesh.castShadow = true;
    outerMesh.receiveShadow = true;
    torsoClothGrp.add(outerMesh);

    // Ribbed bottom hem welt for hoodies, sweaters, jackets & tees (adds pro garment finish!)
    if (!isLong && !isDress && style !== 'voxel') {
      const hemR = createLoftGeometry(
        [
          { y: -0.028, rx: m.hipW + fitPad + 0.014, rz: m.torsoDepth + fitPad + 0.008, squareness: 0.18 },
          { y: 0.038, rx: m.hipW + fitPad + 0.016, rz: m.torsoDepth + fitPad + 0.01, squareness: 0.18 },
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

    // Open-front tailored jacket / coat / vest: contoured inner tee + sculpted folding lapels + metallic buttons!
    if (isOpenFront) {
      const zFront = m.torsoDepth + fitPad + 0.012;
      const panelH = m.torsoHeight * (isLong ? 1.06 : 0.9);
      const innerTee = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: isLong ? -m.torsoHeight * 0.16 : 0.01, rx: m.chestW * 0.26, rz: 0.022, zOffset: zFront - 0.008, squareness: 0.4 },
            { y: m.torsoHeight * 0.46, rx: m.chestW * 0.22, rz: 0.022, zOffset: zFront - 0.004, squareness: 0.4 },
            { y: m.torsoHeight * 0.92, rx: m.chestW * 0.28, rz: 0.02, zOffset: zFront - 0.016, squareness: 0.35 },
          ],
          10,
          true,
          true
        ),
        secMat
      );
      torsoClothGrp.add(innerTee);

      for (const side of [-1, 1] as const) {
        // Sculpted curved jacket front edge & folded notched lapel collar
        const edge = new THREE.Mesh(
          createBeveledBox(m.chestW * 0.12, panelH, 0.026, 0.006, style),
          top.style === 'jacket' ? mainMat : accentMat
        );
        edge.position.set(side * m.chestW * 0.22, isLong ? m.torsoHeight * 0.38 : m.torsoHeight * 0.46, zFront + 0.006);
        edge.rotation.y = side * 0.18;
        torsoClothGrp.add(edge);

        const lapelWing = new THREE.Mesh(
          createBeveledBox(m.chestW * 0.22, m.torsoHeight * 0.28, 0.024, 0.006, style),
          accentMat
        );
        lapelWing.position.set(side * m.chestW * 0.34, m.torsoHeight * 0.8, zFront + 0.01);
        lapelWing.rotation.z = side * 0.28;
        lapelWing.rotation.y = side * 0.26;
        torsoClothGrp.add(lapelWing);
      }
      // Subtle brass/metal buttons along coat/vest front
      const btnCount = isLong ? 3 : 2;
      for (let b = 0; b < btnCount; b++) {
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), accentMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(m.chestW * 0.24, m.torsoHeight * (0.28 + b * 0.18), zFront + 0.02);
        btn.userData.noOutline = true;
        torsoClothGrp.add(btn);
      }
    }

    // Overall bib & contoured shoulder straps with metallic suspender clasps
    if (top.style === 'overall_top') {
      const zFront = m.torsoDepth + fitPad + 0.012;
      for (const side of [-1, 1] as const) {
        const strapCurve = createHairLockGeometry(
          [
            new THREE.Vector3(side * m.chestW * 0.42, m.torsoHeight * 0.64, zFront + 0.004),
            new THREE.Vector3(side * m.chestW * 0.44, m.torsoHeight * 0.97, 0.01),
            new THREE.Vector3(side * m.chestW * 0.4, m.torsoHeight * 0.56, -zFront + 0.01),
          ],
          0.026,
          0.024,
          style,
          poly,
          0.32
        );
        const strap = new THREE.Mesh(strapCurve, secMat);
        torsoClothGrp.add(strap);

        const clasp = new THREE.Mesh(createBeveledBox(0.032, 0.026, 0.016, 0.004, style), accentMat);
        clasp.position.set(side * m.chestW * 0.42, m.torsoHeight * 0.66, zFront + 0.012);
        clasp.userData.noOutline = true;
        torsoClothGrp.add(clasp);
      }
      const bib = new THREE.Mesh(
        createBeveledBox(m.chestW * 0.92, m.torsoHeight * 0.36, 0.026, 0.008, style),
        secMat
      );
      bib.position.set(0, m.torsoHeight * 0.48, zFront + 0.006);
      torsoClothGrp.add(bib);
    }

    // Sculpted Fantasy Cuirass Breastplate with gold bevel emblem
    if (top.style === 'armor_chest') {
      const zFront = m.torsoDepth + fitPad + 0.016;
      const plateGeo = createLoftGeometry(
        [
          { y: m.torsoHeight * 0.34, rx: m.waistW * 0.85, rz: 0.045, zOffset: zFront - 0.01, squareness: 0.42 },
          { y: m.torsoHeight * 0.68, rx: m.chestW * 0.96, rz: 0.068, zOffset: zFront + 0.004, squareness: 0.48 },
          { y: m.torsoHeight * 0.9, rx: m.chestW * 0.74, rz: 0.04, zOffset: zFront - 0.02, squareness: 0.35 },
        ],
        12,
        true,
        true
      );
      const plate = new THREE.Mesh(plateGeo, accentMat);
      plate.castShadow = true;
      torsoClothGrp.add(plate);

      const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), secMat);
      emblem.scale.set(1, 1.35, 0.45);
      emblem.position.set(0, m.torsoHeight * 0.68, zFront + 0.055);
      emblem.userData.noOutline = true;
      torsoClothGrp.add(emblem);
    }

    // Hoodie draped sculpted hood, dual drawstrings with aglets, and sloped kangaroo pouch
    if (top.style === 'hoodie') {
      const hoodRing = new THREE.Mesh(
        new THREE.TorusGeometry(neckR * 1.48, 0.046, 10, 18),
        mainMat
      );
      hoodRing.rotation.x = Math.PI / 2 + 0.35;
      hoodRing.scale.set(1.16, 1.28, 0.95);
      hoodRing.position.set(0, m.torsoHeight * 0.97, -0.028);
      hoodRing.castShadow = true;
      torsoClothGrp.add(hoodRing);

      const hoodDrape = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: m.torsoHeight * 0.78, rx: m.chestW * 0.56, rz: 0.075, zOffset: -m.torsoDepth - fitPad - 0.035, squareness: 0.25 },
            { y: m.torsoHeight * 0.96, rx: m.chestW * 0.62, rz: 0.092, zOffset: -m.torsoDepth - fitPad - 0.028, squareness: 0.2 },
          ],
          12,
          true,
          true
        ),
        mainMat
      );
      hoodDrape.castShadow = true;
      torsoClothGrp.add(hoodDrape);

      // Dual hoodie drawstrings
      for (const side of [-1, 1] as const) {
        const stringGeo = createHairLockGeometry(
          [
            new THREE.Vector3(side * 0.035, m.torsoHeight * 0.95, m.torsoDepth + fitPad - 0.01),
            new THREE.Vector3(side * 0.042, m.torsoHeight * 0.76, m.torsoDepth + fitPad + 0.024),
            new THREE.Vector3(side * 0.038, m.torsoHeight * 0.58, m.torsoDepth + fitPad + 0.02),
          ],
          0.0085,
          0.007,
          style,
          poly,
          0.9
        );
        const cord = new THREE.Mesh(stringGeo, accentMat);
        cord.userData.noOutline = true;
        torsoClothGrp.add(cord);
      }

      const pocket = new THREE.Mesh(
        createBeveledBox(m.waistW * 1.32, m.torsoHeight * 0.23, 0.034, style === 'voxel' ? 0 : 0.014, style),
        secMat
      );
      pocket.position.set(0, m.torsoHeight * 0.21, m.torsoDepth + fitPad + 0.006);
      torsoClothGrp.add(pocket);
    }

    // Sport jersey chest stripe
    if (top.style === 'sport_jersey') {
      const band = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: m.torsoHeight * 0.56, rx: m.chestW + fitPad + 0.006, rz: m.torsoDepth + fitPad + 0.018, squareness: 0.22 },
            { y: m.torsoHeight * 0.7, rx: m.chestW + fitPad + 0.008, rz: m.torsoDepth + fitPad + 0.02, squareness: 0.22 },
          ],
          getRadialSegments(style, poly, 16),
          false,
          false
        ),
        accentMat
      );
      torsoClothGrp.add(band);
    }

    // Sculpted Neckline Collar (ribbed crewneck, folded shirt collar, or turtleneck)
    if (top.collarDetail && top.style !== 'tank') {
      const collarR = neckR * 1.38;
      const collarMat = top.style === 'shirt' || top.style === 'sweater' ? secMat : accentMat;
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(collarR, top.style === 'sweater' ? 0.03 : 0.02, 8, getRadialSegments(style, poly, 16)),
        collarMat
      );
      collar.rotation.x = Math.PI / 2 + 0.14;
      collar.position.set(0, m.torsoHeight * 0.99, 0.004);
      torsoClothGrp.add(collar);

      if (top.style === 'shirt') {
        // Crisp folded dress-shirt collar wings
        for (const side of [-1, 1] as const) {
          const wing = new THREE.Mesh(createBeveledBox(0.068, 0.042, 0.016, 0.004, style), secMat);
          wing.position.set(side * collarR * 0.62, m.torsoHeight * 0.96, collarR * 0.85);
          wing.rotation.z = side * 0.34;
          wing.rotation.y = side * 0.42;
          torsoClothGrp.add(wing);
        }
      }
    }

    // Chest pocket with subtle top stitch flap
    if (top.pocketDetail && top.style !== 'hoodie' && top.style !== 'armor_chest') {
      const pkt = new THREE.Mesh(
        createBeveledBox(0.062, 0.066, 0.016, 0.004, style),
        accentMat
      );
      pkt.position.set(m.chestW * 0.42, m.torsoHeight * 0.68, m.torsoDepth + fitPad + 0.015);
      pkt.rotation.y = 0.22;
      pkt.userData.noOutline = true;
      torsoClothGrp.add(pkt);
    }

    addOutlineCloneIfNeeded(torsoClothGrp, config);
    this.registerSlotGroup('top', this.rig.hips, torsoClothGrp);

    // Seamless shoulder-capped sleeves (integrated top hemisphere cleanly covers shoulder socket!)
    const sleeveFactor = top.style === 'tank' || top.style === 'vest' ? 0 : top.sleeveLength;
    if (sleeveFactor > 0.05) {
      for (const side of [-1, 1] as const) {
        const upperBone = side > 0 ? this.rig.upperArmL : this.rig.upperArmR;
        const foreBone = side > 0 ? this.rig.forearmL : this.rig.forearmR;

        const uGrp = new THREE.Group();
        const uLen = m.upperArmLen * Math.min(1.02, sleeveFactor * 1.9);
        const sPad = 0.016 + top.fit * 0.016;
        const uGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: uLen,
          topRadius: m.armRadius * (1.16 + config.body.musculature * 0.12) + sPad,
          midRadius: m.armRadius * 1.08 + sPad,
          bottomRadius: m.armRadius * 0.94 + sPad,
          muscleProfile: 'sleeve',
          capTopHemisphere: true,
          capBottomHemisphere: sleeveFactor > 0.52,
        });
        const uMesh = new THREE.Mesh(uGeo, mainMat);
        uMesh.castShadow = true;
        uMesh.receiveShadow = true;
        uGrp.add(uMesh);

        // Clean short-sleeve hem band
        if (sleeveFactor <= 0.52 && style !== 'voxel') {
          const sHem = new THREE.Mesh(
            new THREE.TorusGeometry(m.armRadius * 0.94 + sPad, 0.01, 6, 14),
            top.style === 'sport_jersey' ? accentMat : mainMat
          );
          sHem.rotation.x = Math.PI / 2;
          sHem.position.set(0, -uLen + 0.004, 0);
          uGrp.add(sHem);
        }

        // Layered sculpted medieval/sci-fi armor pauldrons
        if (top.style === 'armor_chest') {
          const pGeo = new THREE.SphereGeometry(
            m.armRadius * 1.48 + sPad,
            12,
            8,
            0,
            Math.PI * 2,
            0,
            Math.PI * 0.58
          );
          pGeo.scale(1.12, 0.92, 1.05);
          const pauldron = new THREE.Mesh(pGeo, accentMat);
          pauldron.position.set(side * 0.012, 0.016, 0);
          pauldron.rotation.z = -side * 0.32;
          pauldron.castShadow = true;
          uGrp.add(pauldron);
        }

        addOutlineCloneIfNeeded(uGrp, config);
        this.registerSlotGroup('top', upperBone, uGrp);

        // Long forearm sleeve + ribbed cuff
        if (sleeveFactor > 0.52) {
          const fGrp = new THREE.Group();
          const fLen = m.forearmLen * Math.min(0.95, (sleeveFactor - 0.5) * 1.98);
          const fGeo = createLimbSegmentGeometry({
            style,
            polyDensity: poly,
            length: fLen,
            topRadius: m.armRadius * 0.94 + sPad * 0.9,
            midRadius: m.armRadius * 0.87 + sPad * 0.82,
            bottomRadius: m.armRadius * 0.74 + sPad * 0.68,
            muscleProfile: 'sleeve',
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
                { y: -fLen - 0.004, rx: m.armRadius * 0.72 + sPad * 0.58, rz: m.armRadius * 0.72 + sPad * 0.58 },
                { y: -fLen + 0.036, rx: m.armRadius * 0.78 + sPad * 0.68, rz: m.armRadius * 0.78 + sPad * 0.68 },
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

    const pad = 0.018 + bot.volume * 0.022;
    const isSkirt =
      bot.style === 'skirt_short' || bot.style === 'skirt_long' || bot.style === 'dress_skirt';

    // Seamless contoured pelvis & waistband wrap (completely eliminates waist/hip step!)
    const pelvisGrp = new THREE.Group();
    const pelvisRings: LoftRing[] = [
      { y: -0.068, rx: m.hipW * 0.78 + pad, rz: m.torsoDepth * 0.76 + pad, squareness: 0.16 },
      { y: 0.015, rx: m.hipW * 1.03 + pad, rz: m.torsoDepth * 0.96 + pad, squareness: 0.2 },
      { y: m.torsoHeight * 0.15, rx: m.hipW * 1.04 + pad, rz: m.torsoDepth * 0.99 + pad, squareness: 0.2 },
      { y: m.torsoHeight * 0.24, rx: THREE.MathUtils.lerp(m.hipW, m.waistW, 0.45) + pad * 0.95, rz: m.torsoDepth * 0.92 + pad * 0.9, squareness: 0.18 },
    ];
    const pelvisGeo =
      style === 'voxel'
        ? new THREE.BoxGeometry((m.hipW + pad) * 2.04, m.torsoHeight * 0.28, (m.torsoDepth + pad) * 2.02)
        : createLoftGeometry(pelvisRings, getRadialSegments(style, poly, 16), true, true);
    if (style === 'voxel') pelvisGeo.translate(0, m.torsoHeight * 0.08, 0);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, mainMat);
    pelvisMesh.castShadow = true;
    pelvisMesh.receiveShadow = true;
    pelvisGrp.add(pelvisMesh);

    // Genuinely pleated & flared A-line skirts / dresses!
    if (isSkirt) {
      const skirtLen =
        bot.style === 'skirt_long'
          ? (m.thighLen + m.shinLen * 0.62) * bot.length
          : bot.style === 'dress_skirt'
          ? (m.thighLen + m.shinLen * 0.34) * bot.length
          : m.thighLen * 0.86 * bot.length;

      const flare = bot.style === 'skirt_long' ? 1.48 : bot.style === 'dress_skirt' ? 1.54 : 1.36;
      const segs = style === 'voxel' ? 4 : getRadialSegments(style, poly, 20);
      const pleatCount = style === 'voxel' ? 0 : bot.style === 'skirt_short' ? 12 : 14;

      const skirtRings: LoftRing[] = [
        {
          y: -skirtLen,
          rx: (m.hipW + pad) * flare,
          rz: (m.torsoDepth + pad) * flare * 1.04,
          pleats: pleatCount,
          pleatAmp: 0.055,
          squareness: 0.06,
        },
        {
          y: -skirtLen * 0.56,
          rx: (m.hipW + pad) * THREE.MathUtils.lerp(1.06, flare, 0.62),
          rz: (m.torsoDepth + pad) * THREE.MathUtils.lerp(1.06, flare, 0.64),
          pleats: pleatCount,
          pleatAmp: 0.036,
          squareness: 0.08,
        },
        {
          y: -skirtLen * 0.16,
          rx: (m.hipW + pad) * 1.08,
          rz: (m.torsoDepth + pad) * 1.06,
          pleats: pleatCount,
          pleatAmp: 0.015,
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

      // Decorative contrast hem stripe near bottom of skirt/dress
      if (style !== 'voxel') {
        const trimGeo = createLoftGeometry(
          [
            {
              y: -skirtLen + 0.01,
              rx: (m.hipW + pad) * flare * 1.008,
              rz: (m.torsoDepth + pad) * flare * 1.048,
              pleats: pleatCount,
              pleatAmp: 0.055,
            },
            {
              y: -skirtLen + 0.038,
              rx: (m.hipW + pad) * flare * 0.992,
              rz: (m.torsoDepth + pad) * flare * 1.032,
              pleats: pleatCount,
              pleatAmp: 0.05,
            },
          ],
          segs,
          false,
          false
        );
        const trim = new THREE.Mesh(trimGeo, secMat);
        pelvisGrp.add(trim);
      }

      addOutlineCloneIfNeeded(pelvisGrp, config);
      this.registerSlotGroup('bottom', this.rig.hips, pelvisGrp);
      return;
    }

    addOutlineCloneIfNeeded(pelvisGrp, config);
    this.registerSlotGroup('bottom', this.rig.hips, pelvisGrp);

    // Tailored Pants / Shorts / Joggers / Cargo Legs
    const isShorts = bot.style === 'shorts';
    const isBaggy = bot.style === 'joggers' || bot.style === 'cargo';
    const legPad = pad * (isBaggy ? 1.25 : 0.92);

    for (const side of [-1, 1] as const) {
      const thighBone = side > 0 ? this.rig.thighL : this.rig.thighR;
      const shinBone = side > 0 ? this.rig.shinL : this.rig.shinR;

      const tGrp = new THREE.Group();
      const tLen = isShorts ? m.thighLen * (0.64 * bot.length) : m.thighLen * 1.02;
      const tGeo = createLimbSegmentGeometry({
        style,
        polyDensity: poly,
        length: tLen,
        topRadius: m.legRadius * 1.18 + legPad,
        midRadius: m.legRadius * (isBaggy ? 1.12 : 1.04) + legPad,
        bottomRadius: m.legRadius * (isShorts ? 1.0 : 0.9) + legPad,
        muscleProfile: 'thigh',
        capTopHemisphere: true,
        capBottomHemisphere: !isShorts,
      });
      const tMesh = new THREE.Mesh(tGeo, mainMat);
      tMesh.castShadow = true;
      tMesh.receiveShadow = true;
      tGrp.add(tMesh);

      // Sculpted cargo pockets with flap & button on outer thighs
      if (bot.style === 'cargo') {
        const cargo = new THREE.Mesh(
          createBeveledBox(0.032, 0.115, 0.092, style === 'voxel' ? 0 : 0.008, style),
          secMat
        );
        cargo.position.set(side * (m.legRadius + legPad + 0.012), -m.thighLen * 0.5, 0.008);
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
          topRadius: m.legRadius * 0.92 + legPad * 0.92,
          midRadius: m.legRadius * (isBaggy ? 0.96 : 0.85) + legPad * 0.85,
          bottomRadius: m.legRadius * (bot.style === 'joggers' ? 0.7 : 0.78) + legPad * 0.65,
          muscleProfile: 'shin',
          capTopHemisphere: true,
          capBottomHemisphere: false,
        });
        const sMesh = new THREE.Mesh(sGeo, mainMat);
        sMesh.castShadow = true;
        sMesh.receiveShadow = true;
        sGrp.add(sMesh);

        // Rolled trouser cuff or jogger ankle rib
        if (style !== 'voxel') {
          const cuffR = m.legRadius * (bot.style === 'joggers' ? 0.72 : 0.82) + legPad * 0.68;
          const cuff = new THREE.Mesh(
            new THREE.TorusGeometry(cuffR, 0.014, 8, 16),
            secMat
          );
          cuff.rotation.x = Math.PI / 2;
          cuff.position.set(0, -sLen + 0.008, 0);
          sGrp.add(cuff);
        }

        addOutlineCloneIfNeeded(sGrp, config);
        this.registerSlotGroup('bottom', shinBone, sGrp);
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

    const mainMat = this.makeMat(
      { color: acc.primaryColor, roughness: 0.54, metalness: 0.1 },
      config,
      wireframe
    );
    const secMat = this.makeMat(
      { color: acc.secondaryColor, roughness: 0.44, metalness: 0.18 },
      config,
      wireframe
    );
    const metalMat = this.makeMat(
      { color: acc.metalColor, roughness: 0.24, metalness: 0.82 },
      config,
      wireframe
    );

    // 1. HEADWEAR (High-craft multi-part sculpted hats)
    if (acc.headwear !== 'none') {
      const hwGrp = new THREE.Group();
      const segs = getRadialSegments(style, poly, 18);

      if (acc.headwear === 'cap') {
        // 6-panel baseball cap dome + top button + curved front brim
        const dome = new THREE.Mesh(
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 2.22 * fw, r * 0.78, r * 2.2)
            : new THREE.SphereGeometry(r * 1.11, segs, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
          mainMat
        );
        if (style !== 'voxel') dome.scale.set(fw * 1.02, 0.96, 1.05);
        dome.position.set(0, cy + r * (style === 'voxel' ? 0.86 : 0.24), -r * 0.02);
        dome.rotation.x = -0.14;
        dome.castShadow = true;
        hwGrp.add(dome);

        // Top crown button
        const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.09, 8, 6), secMat);
        topBtn.scale.set(1, 0.55, 1);
        topBtn.position.set(0, cy + r * 1.32, -r * 0.14);
        hwGrp.add(topBtn);

        // Curved sculpted visor brim
        const brimShape = new THREE.Shape();
        brimShape.absarc(0, 0, r * 1.04 * fw, 0, Math.PI, false);
        brimShape.lineTo(-r * 0.96 * fw, -r * 0.1);
        brimShape.lineTo(r * 0.96 * fw, -r * 0.1);
        brimShape.closePath();
        const brimGeo =
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 1.98 * fw, r * 0.12, r * 1.1)
            : new THREE.ExtrudeGeometry(brimShape, {
                depth: r * 0.055,
                bevelEnabled: true,
                bevelThickness: r * 0.018,
                bevelSize: r * 0.018,
                bevelSegments: 2,
                curveSegments: 14,
              });
        if (style !== 'voxel') {
          brimGeo.rotateX(Math.PI / 2);
          // Slight classic curved baseball bill arch along X
          const bp = brimGeo.attributes.position;
          for (let i = 0; i < bp.count; i++) {
            const x = bp.getX(i);
            const y = bp.getY(i);
            bp.setY(i, y - (x * x) / (r * 3.8));
          }
          bp.needsUpdate = true;
          brimGeo.computeVertexNormals();
        }
        const brim = new THREE.Mesh(brimGeo, secMat);
        brim.position.set(0, cy + r * 0.44, r * 0.66);
        brim.rotation.x = 0.08;
        brim.castShadow = true;
        hwGrp.add(brim);
      } else if (acc.headwear === 'beanie') {
        const dome = new THREE.Mesh(
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 2.24 * fw, r * 0.95, r * 2.24)
            : new THREE.SphereGeometry(r * 1.12, segs, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          mainMat
        );
        if (style !== 'voxel') dome.scale.set(fw * 1.02, 1.08, 1.06);
        dome.position.set(0, cy + r * (style === 'voxel' ? 0.85 : 0.2), -r * 0.04);
        dome.rotation.x = -0.22;
        dome.castShadow = true;
        hwGrp.add(dome);

        // Chunky ribbed fold-over cuff
        const cuff = new THREE.Mesh(
          new THREE.TorusGeometry(r * 1.08 * fw, r * 0.16, 10, segs),
          secMat
        );
        cuff.rotation.x = Math.PI / 2 - 0.22;
        cuff.scale.set(1.0, 1.04 / fw, 1.0);
        cuff.position.set(0, cy + r * 0.36, -r * 0.04);
        cuff.castShadow = true;
        hwGrp.add(cuff);

        const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.24, 1), secMat);
        pom.position.set(0, cy + r * 1.44, -r * 0.32);
        pom.castShadow = true;
        hwGrp.add(pom);
      } else if (acc.headwear === 'fedora') {
        const brim = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.66, r * 1.72, r * 0.075, segs),
          mainMat
        );
        brim.scale.set(1.0, 1.0, 1.14);
        brim.position.set(0, cy + r * 0.68, 0);
        brim.rotation.x = -0.08;
        brim.castShadow = true;
        hwGrp.add(brim);

        const crownGeo = createLoftGeometry(
          [
            { y: cy + r * 0.68, rx: r * 1.08 * fw, rz: r * 1.14, squareness: 0.14 },
            { y: cy + r * 1.12, rx: r * 0.94 * fw, rz: r * 1.04, squareness: 0.28 },
            { y: cy + r * 1.38, rx: r * 0.72 * fw, rz: r * 0.88, squareness: 0.36 },
          ],
          segs,
          true,
          true
        );
        const crown = new THREE.Mesh(crownGeo, mainMat);
        crown.rotation.x = -0.08;
        crown.castShadow = true;
        hwGrp.add(crown);

        const ribbon = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.06, r * 1.1, r * 0.18, segs),
          secMat
        );
        ribbon.scale.set(fw, 1, 1.06);
        ribbon.position.set(0, cy + r * 0.82, 0.01);
        ribbon.rotation.x = -0.08;
        hwGrp.add(ribbon);
      } else if (acc.headwear === 'beret') {
        // Chic tilted French beret with sculpted puffed crown + headband + top stem
        const beretGroup = new THREE.Group();
        beretGroup.position.set(r * 0.12, cy + r * 0.82, -r * 0.06);
        beretGroup.rotation.z = -0.26;
        beretGroup.rotation.x = -0.14;

        const band = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.98 * fw, r * 0.08, 8, segs),
          secMat
        );
        band.rotation.x = Math.PI / 2;
        band.position.set(0, -r * 0.1, 0);
        beretGroup.add(band);

        const puff = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: -r * 0.1, rx: r * 1.02 * fw, rz: r * 1.04 },
              { y: r * 0.16, rx: r * 1.38 * fw, rz: r * 1.36, xOffset: r * 0.14 },
              { y: r * 0.36, rx: r * 1.18 * fw, rz: r * 1.16, xOffset: r * 0.1 },
              { y: r * 0.44, rx: r * 0.4, rz: r * 0.4, xOffset: r * 0.05 },
            ],
            segs,
            true,
            true
          ),
          mainMat
        );
        puff.castShadow = true;
        beretGroup.add(puff);

        const stem = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.04, r * 0.16, 4, 8), secMat);
        stem.position.set(r * 0.05, r * 0.5, 0);
        stem.rotation.z = -0.22;
        beretGroup.add(stem);

        hwGrp.add(beretGroup);
      } else if (acc.headwear === 'wizard_hat') {
        // Curved crooked fantasy wizard hat with sculpted wavy brim, hatband & brass buckle!
        const brimGeo = createLoftGeometry(
          [
            { y: cy + r * 0.62, rx: r * 2.02, rz: r * 2.04, pleats: 5, pleatAmp: 0.04 },
            { y: cy + r * 0.72, rx: r * 1.12 * fw, rz: r * 1.14 },
          ],
          segs,
          true,
          true
        );
        const brim = new THREE.Mesh(brimGeo, mainMat);
        brim.castShadow = true;
        hwGrp.add(brim);

        const coneGeo = createLoftGeometry(
          [
            { y: cy + r * 0.7, rx: r * 1.06 * fw, rz: r * 1.08, xOffset: 0, zOffset: 0 },
            { y: cy + r * 1.32, rx: r * 0.72 * fw, rz: r * 0.74, xOffset: r * 0.08, zOffset: -r * 0.12 },
            { y: cy + r * 1.98, rx: r * 0.36 * fw, rz: r * 0.38, xOffset: r * 0.24, zOffset: -r * 0.38 },
            { y: cy + r * 2.48, rx: r * 0.07, rz: r * 0.07, xOffset: r * 0.52, zOffset: -r * 0.62 },
          ],
          segs,
          true,
          true
        );
        const cone = new THREE.Mesh(coneGeo, mainMat);
        cone.castShadow = true;
        hwGrp.add(cone);

        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.98, r * 1.08, r * 0.22, segs),
          secMat
        );
        band.scale.set(fw, 1, 1.02);
        band.position.set(0, cy + r * 0.84, 0);
        hwGrp.add(band);

        const buckle = new THREE.Mesh(createBeveledBox(r * 0.34, r * 0.28, r * 0.09, 0.01, style), metalMat);
        buckle.position.set(0, cy + r * 0.84, r * 1.08);
        hwGrp.add(buckle);
      } else if (acc.headwear === 'helmet') {
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(r * 1.18, segs, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
          metalMat
        );
        shell.scale.set(fw * 1.02, 1.05, 1.06);
        shell.position.set(0, cy + r * 0.1, -r * 0.03);
        shell.castShadow = true;
        hwGrp.add(shell);

        const crest = new THREE.Mesh(
          createBeveledBox(r * 0.16, r * 0.42, r * 1.56, r * 0.04, style),
          secMat
        );
        crest.position.set(0, cy + r * 1.24, -r * 0.08);
        crest.castShadow = true;
        hwGrp.add(crest);

        const visorMat = this.makeMat({ color: '#0F172A', isGlass: true, opacity: 0.72 }, config, wireframe);
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.16, r * 1.14, r * 0.42, segs, 1, true, -0.78, 1.56),
          visorMat
        );
        visor.scale.set(fw, 1, 1.04);
        visor.position.set(0, cy + r * 0.14, 0.01);
        visor.userData.noOutline = true;
        hwGrp.add(visor);
      } else if (acc.headwear === 'crown') {
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.86, r * 0.8, r * 0.28, segs, 1, false),
          metalMat
        );
        ring.position.set(0, cy + r * 0.94, -r * 0.04);
        ring.rotation.x = -0.12;
        ring.castShadow = true;
        hwGrp.add(ring);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const pt = new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, r * 0.34, 4), metalMat);
          pt.position.set(Math.sin(a) * r * 0.78, cy + r * 1.2, Math.cos(a) * r * 0.78 - r * 0.06);
          hwGrp.add(pt);
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.085, 0), secMat);
          gem.position.set(Math.sin(a) * r * 0.84, cy + r * 0.96, Math.cos(a) * r * 0.84 - r * 0.04);
          gem.userData.noOutline = true;
          hwGrp.add(gem);
        }
      } else if (acc.headwear === 'headband') {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(r * 1.04 * fw, r * 0.095, 10, 22, Math.PI * 1.18),
          mainMat
        );
        band.position.set(0, cy + r * 0.16, r * 0.06);
        band.rotation.z = -Math.PI * 0.09;
        band.rotation.x = -0.28;
        band.castShadow = true;
        hwGrp.add(band);

        // Decorative knot / bow accent at top of headband
        const knot = new THREE.Mesh(
          createBeveledBox(r * 0.34, r * 0.16, r * 0.2, r * 0.05, style),
          secMat
        );
        knot.position.set(0, cy + r * 1.1, r * 0.34);
        hwGrp.add(knot);
      }

      addOutlineCloneIfNeeded(hwGrp, config);
      this.registerSlotGroup('accessories', this.rig.head, hwGrp);
    }

    // 2. EYEWEAR (Refined thin frames, sculpted nose bridge, optical lenses & ear temples!)
    if (acc.eyewear !== 'none') {
      const ewGrp = new THREE.Group();
      const ex = r * 0.32 * config.eyes.eyeSpacing;
      const ey = cy + r * (0.09 + config.eyes.eyeHeight);
      const ez = r * (style === 'voxel' ? 1.06 : 1.03);
      const lensR = r * 0.21;
      const frameMat = acc.eyewear === 'round' || acc.eyewear === 'monocle' ? metalMat : mainMat;
      const glassMat = this.makeMat(
        {
          color: acc.eyewear === 'sunglasses' || acc.eyewear === 'visor' ? '#0F172A' : '#E0F2FE',
          isGlass: true,
          opacity: acc.eyewear === 'sunglasses' || acc.eyewear === 'visor' ? 0.82 : 0.3,
        },
        config,
        wireframe
      );

      if (acc.eyewear === 'visor') {
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.09, r * 1.07, r * 0.36, 18, 1, true, -0.78, 1.56),
          glassMat
        );
        visor.scale.set(fw, 1, 1.02);
        visor.position.set(0, ey, 0.0);
        visor.userData.noOutline = true;
        ewGrp.add(visor);
      } else {
        const sides = acc.eyewear === 'monocle' ? ([1] as const) : ([-1, 1] as const);
        for (const side of sides) {
          if (acc.eyewear === 'round' || acc.eyewear === 'monocle') {
            const rim = new THREE.Mesh(new THREE.TorusGeometry(lensR, r * 0.026, 8, 20), frameMat);
            rim.position.set(side * ex, ey, ez);
            ewGrp.add(rim);
            const lens = new THREE.Mesh(new THREE.CircleGeometry(lensR * 0.94, 18), glassMat);
            lens.position.set(side * ex, ey, ez - 0.002);
            lens.userData.noOutline = true;
            ewGrp.add(lens);
          } else {
            // Sleek thin rectangular / sunglasses frame (4 thin border bars + optical glass!)
            const lw = lensR * 2.18;
            const lh = lensR * 1.54;
            const t = r * 0.032;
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

          // Slender curved temple arm extending smoothly back to ear top!
          if (acc.eyewear !== 'monocle') {
            const arm = new THREE.Mesh(
              createHairLockGeometry(
                [
                  new THREE.Vector3(side * (ex + lensR * 1.04), ey + r * 0.04, ez),
                  new THREE.Vector3(side * (r * 0.96 * fw), ey + r * 0.04, r * 0.45),
                  new THREE.Vector3(side * (r * 0.95 * fw), ey - r * 0.02, -r * 0.04),
                ],
                r * 0.024,
                r * 0.018,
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
          const bridge = new THREE.Mesh(
            new THREE.TorusGeometry(r * 0.12, r * 0.022, 6, 12, Math.PI),
            frameMat
          );
          bridge.position.set(0, ey + r * 0.02, ez);
          ewGrp.add(bridge);
        }
      }

      addOutlineCloneIfNeeded(ewGrp, config);
      this.registerSlotGroup('accessories', this.rig.head, ewGrp);
    }

    // 3. FACEWEAR
    if (acc.facewear !== 'none') {
      const fwGrp = new THREE.Group();
      if (acc.facewear === 'domino_mask') {
        const mask = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.03, r * 1.03, r * 0.34, 18, 1, true, -0.78, 1.56),
          mainMat
        );
        mask.scale.set(fw, 1, 1.01);
        mask.position.set(0, cy + r * 0.08, 0.0);
        fwGrp.add(mask);
      } else {
        const mask = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.02, r * 0.94, r * 0.56, 18, 1, true, -0.88, 1.76),
          acc.facewear === 'surgical_mask' ? secMat : mainMat
        );
        mask.scale.set(fw, 1, 1.02);
        mask.position.set(0, cy - r * 0.34, 0.01);
        fwGrp.add(mask);
      }
      addOutlineCloneIfNeeded(fwGrp, config);
      this.registerSlotGroup('accessories', this.rig.head, fwGrp);
    }

    // 4. EARRINGS (Lobe-fitted studs, hoops, and teardrop gems!)
    if (acc.earrings !== 'none') {
      const erGrp = new THREE.Group();
      const earX = r * fw * (style === 'voxel' ? 1.08 : 0.99);
      const lobeY = cy - r * 0.2;
      for (const side of [-1, 1] as const) {
        if (acc.earrings === 'studs') {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.075, 10, 8), metalMat);
          stud.position.set(side * earX, lobeY, -r * 0.02);
          stud.userData.noOutline = true;
          erGrp.add(stud);
        } else if (acc.earrings === 'hoops') {
          const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * 0.145, r * 0.024, 8, 18), metalMat);
          hoop.rotation.y = Math.PI / 2 - side * 0.25;
          hoop.position.set(side * (earX + r * 0.04), lobeY - r * 0.09, -r * 0.02);
          hoop.userData.noOutline = true;
          erGrp.add(hoop);
        } else {
          // Sculpted drop earrings (stud + metallic link + faceted teardrop gemstone)
          const topStud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.055, 8, 6), metalMat);
          topStud.position.set(side * earX, lobeY, -r * 0.02);
          topStud.userData.noOutline = true;
          erGrp.add(topStud);
          const drop = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.095, 1), secMat);
          drop.scale.set(0.75, 1.45, 0.75);
          drop.position.set(side * (earX + r * 0.03), lobeY - r * 0.16, -r * 0.02);
          drop.userData.noOutline = true;
          erGrp.add(drop);
        }
      }
      this.registerSlotGroup('accessories', this.rig.head, erGrp);
    }

    // 5. NECKWEAR (Draped cozy scarf, pendant necklace, choker, knotted necktie, folded bandana)
    if (acc.neckwear !== 'none') {
      const nwGrp = new THREE.Group();
      const neckR = m.headRadius * (config.body.gender === 'feminine' ? 0.31 : 0.35);

      if (acc.neckwear === 'scarf') {
        // Two overlapping soft chunky knit coils + naturally draped curved front tail!
        const loop1 = new THREE.Mesh(new THREE.TorusGeometry(neckR * 1.56, 0.046, 10, 20), mainMat);
        loop1.rotation.x = Math.PI / 2 + 0.1;
        loop1.position.set(0, 0.015, 0.005);
        loop1.castShadow = true;
        nwGrp.add(loop1);

        const loop2 = new THREE.Mesh(new THREE.TorusGeometry(neckR * 1.52, 0.038, 10, 20), secMat);
        loop2.rotation.x = Math.PI / 2 - 0.12;
        loop2.position.set(0, 0.045, 0.0);
        nwGrp.add(loop2);

        const tailGeo = createHairLockGeometry(
          [
            new THREE.Vector3(neckR * 0.65, 0.01, neckR * 1.42),
            new THREE.Vector3(neckR * 0.85, -0.14, m.torsoDepth + 0.06),
            new THREE.Vector3(neckR * 0.72, -0.32, m.torsoDepth + 0.055),
          ],
          0.055,
          0.048,
          style,
          poly,
          0.32
        );
        const tail = new THREE.Mesh(tailGeo, mainMat);
        tail.castShadow = true;
        nwGrp.add(tail);
      } else if (acc.neckwear === 'necklace' || acc.neckwear === 'choker') {
        const isChoker = acc.neckwear === 'choker';
        const chain = new THREE.Mesh(
          new THREE.TorusGeometry(neckR * (isChoker ? 1.18 : 1.44), isChoker ? 0.016 : 0.01, 8, 22),
          isChoker ? mainMat : metalMat
        );
        chain.rotation.x = Math.PI / 2 + (isChoker ? 0.05 : 0.36);
        chain.position.set(0, isChoker ? m.neckHeight * 0.45 : -0.005, isChoker ? 0.002 : 0.025);
        nwGrp.add(chain);

        const pendant = new THREE.Mesh(
          new THREE.OctahedronGeometry(isChoker ? 0.022 : 0.032, 0),
          isChoker ? metalMat : secMat
        );
        pendant.scale.set(1, 1.3, 0.55);
        pendant.position.set(0, isChoker ? m.neckHeight * 0.42 : -0.075, isChoker ? neckR * 1.24 : neckR * 1.65);
        pendant.userData.noOutline = true;
        nwGrp.add(pendant);
      } else if (acc.neckwear === 'tie') {
        const knot = new THREE.Mesh(createBeveledBox(0.042, 0.036, 0.032, 0.008, style), mainMat);
        knot.position.set(0, -0.01, neckR * 1.22);
        nwGrp.add(knot);

        const bladeGeo = createLoftGeometry(
          [
            { y: -0.34, rx: 0.005, rz: 0.008, zOffset: m.torsoDepth + 0.042 },
            { y: -0.28, rx: 0.036, rz: 0.01, zOffset: m.torsoDepth + 0.048 },
            { y: -0.03, rx: 0.018, rz: 0.01, zOffset: neckR * 1.22 },
          ],
          8,
          true,
          true
        );
        const blade = new THREE.Mesh(bladeGeo, mainMat);
        nwGrp.add(blade);
      } else if (acc.neckwear === 'bandana') {
        const wrap = new THREE.Mesh(new THREE.TorusGeometry(neckR * 1.38, 0.032, 8, 18), mainMat);
        wrap.rotation.x = Math.PI / 2 + 0.2;
        wrap.position.set(0, 0.01, 0.006);
        nwGrp.add(wrap);

        const tri = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 4), mainMat);
        tri.scale.set(1.15, 1, 0.35);
        tri.rotation.x = Math.PI - 0.12;
        tri.position.set(0, -0.085, neckR * 1.48);
        nwGrp.add(tri);
      }

      addOutlineCloneIfNeeded(nwGrp, config);
      this.registerSlotGroup('accessories', this.rig.neck, nwGrp);
    }

    // 6. BACK ACCESSORIES (Backpack, Pleated Cape, Crossbody Satchel, Quiver, Jetpack, Wings)
    if (acc.back !== 'none') {
      const bkGrp = new THREE.Group();
      const zBack = -(m.torsoDepth + 0.045);

      if (acc.back === 'backpack') {
        const packBody = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: m.torsoHeight * 0.2, rx: m.chestW * 0.72, rz: 0.08, zOffset: zBack - 0.085, squareness: 0.55 },
              { y: m.torsoHeight * 0.52, rx: m.chestW * 0.78, rz: 0.095, zOffset: zBack - 0.092, squareness: 0.55 },
              { y: m.torsoHeight * 0.84, rx: m.chestW * 0.64, rz: 0.075, zOffset: zBack - 0.078, squareness: 0.45 },
            ],
            14,
            true,
            true
          ),
          mainMat
        );
        packBody.castShadow = true;
        bkGrp.add(packBody);

        // Top fold-over flap + lower zip pocket + twin brass buckles
        const flap = new THREE.Mesh(
          createBeveledBox(m.chestW * 1.34, m.torsoHeight * 0.24, 0.16, 0.032, style),
          secMat
        );
        flap.position.set(0, m.torsoHeight * 0.76, zBack - 0.1);
        flap.rotation.x = 0.14;
        bkGrp.add(flap);

        const pouch = new THREE.Mesh(
          createBeveledBox(m.chestW * 1.08, m.torsoHeight * 0.24, 0.065, 0.018, style),
          secMat
        );
        pouch.position.set(0, m.torsoHeight * 0.34, zBack - 0.19);
        bkGrp.add(pouch);

        for (const side of [-1, 1] as const) {
          const buckle = new THREE.Mesh(createBeveledBox(0.032, 0.036, 0.016, 0.004, style), metalMat);
          buckle.position.set(side * m.chestW * 0.34, m.torsoHeight * 0.62, zBack - 0.19);
          buckle.userData.noOutline = true;
          bkGrp.add(buckle);

          // Curved shoulder harness straps wrapping over the shoulders!
          const strap = new THREE.Mesh(
            createHairLockGeometry(
              [
                new THREE.Vector3(side * m.chestW * 0.52, m.torsoHeight * 0.78, zBack - 0.02),
                new THREE.Vector3(side * m.chestW * 0.6, m.torsoHeight * 0.96, 0.01),
                new THREE.Vector3(side * m.chestW * 0.58, m.torsoHeight * 0.68, m.torsoDepth + 0.044),
                new THREE.Vector3(side * m.chestW * 0.54, m.torsoHeight * 0.32, m.torsoDepth + 0.036),
              ],
              0.024,
              0.022,
              style,
              poly,
              0.32
            ),
            secMat
          );
          bkGrp.add(strap);
        }
      } else if (acc.back === 'cape') {
        // Multi-fold sculptural flowing hero cape + metallic shoulder clasps
        const capeW = m.chestW * 1.5;
        const capeH = m.torsoHeight + m.thighLen * 0.85;
        const capeGeo = new THREE.PlaneGeometry(capeW, capeH, 10, 8);
        const pos = capeGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const tDown = 0.5 - y / capeH; // 0 at shoulders, 1 at hem
          const uX = x / (capeW * 0.5);
          const flare = THREE.MathUtils.lerp(0.68, 1.38, tDown);
          const waveZ = -tDown * 0.2 + Math.cos(uX * Math.PI * 3.0) * (0.034 * tDown) - (1 - uX * uX) * 0.04;
          pos.setXYZ(i, x * flare, y, waveZ);
        }
        pos.needsUpdate = true;
        capeGeo.computeVertexNormals();
        const capeMat = this.makeMat(
          { color: acc.primaryColor, roughness: 0.72, side: THREE.DoubleSide },
          config,
          wireframe
        );
        const cape = new THREE.Mesh(capeGeo, capeMat);
        cape.position.set(0, m.torsoHeight * 0.94 - capeH * 0.5, zBack - 0.015);
        cape.castShadow = true;
        bkGrp.add(cape);

        for (const side of [-1, 1] as const) {
          const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.018, 12), metalMat);
          clasp.rotation.x = Math.PI / 2;
          clasp.position.set(side * m.chestW * 0.54, m.torsoHeight * 0.92, m.torsoDepth + 0.032);
          clasp.userData.noOutline = true;
          bkGrp.add(clasp);
        }
      } else if (acc.back === 'satchel') {
        // Crossbody curved leather strap + sculpted buckled messenger bag resting neatly at hip!
        const strap = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(-m.chestW * 0.62, m.torsoHeight * 0.95, 0.02),
              new THREE.Vector3(0.02, m.torsoHeight * 0.54, m.torsoDepth + 0.056),
              new THREE.Vector3(m.hipW + 0.068, m.torsoHeight * 0.14, 0.04),
              new THREE.Vector3(0.0, m.torsoHeight * 0.52, -(m.torsoDepth + 0.052)),
              new THREE.Vector3(-m.chestW * 0.62, m.torsoHeight * 0.95, 0.02),
            ],
            0.024,
            0.024,
            style,
            poly,
            0.28
          ),
          secMat
        );
        bkGrp.add(strap);

        const bag = new THREE.Mesh(createBeveledBox(0.11, 0.19, 0.21, 0.026, style), mainMat);
        bag.position.set(m.hipW + 0.088, m.torsoHeight * 0.05, 0.01);
        bag.rotation.z = 0.08;
        bag.castShadow = true;
        bkGrp.add(bag);

        const flap = new THREE.Mesh(createBeveledBox(0.118, 0.085, 0.214, 0.018, style), secMat);
        flap.position.set(m.hipW + 0.092, m.torsoHeight * 0.1, 0.01);
        flap.rotation.z = 0.08;
        bkGrp.add(flap);

        const clasp = new THREE.Mesh(createBeveledBox(0.02, 0.034, 0.038, 0.004, style), metalMat);
        clasp.position.set(m.hipW + 0.148, m.torsoHeight * 0.05, 0.01);
        clasp.userData.noOutline = true;
        bkGrp.add(clasp);
      } else if (acc.back === 'quiver') {
        const quiv = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.046, 0.44, 12), mainMat);
        quiv.position.set(-0.04, m.torsoHeight * 0.6, zBack - 0.055);
        quiv.rotation.z = -0.36;
        quiv.castShadow = true;
        bkGrp.add(quiv);
        for (let a = -1; a <= 1; a++) {
          const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6), secMat);
          arrow.position.set(0.04 + a * 0.026, m.torsoHeight * 0.94, zBack - 0.06 + a * 0.015);
          arrow.rotation.z = -0.36;
          bkGrp.add(arrow);
        }
      } else if (acc.back === 'jetpack') {
        for (const side of [-1, 1] as const) {
          const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.26, 8, 14), metalMat);
          tank.position.set(side * 0.086, m.torsoHeight * 0.62, zBack - 0.075);
          tank.castShadow = true;
          bkGrp.add(tank);
          const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.056, 0.072, 12), secMat);
          nozzle.position.set(side * 0.086, m.torsoHeight * 0.38, zBack - 0.075);
          bkGrp.add(nozzle);
        }
        const bridge = new THREE.Mesh(createBeveledBox(0.22, 0.16, 0.07, 0.014, style), mainMat);
        bridge.position.set(0, m.torsoHeight * 0.64, zBack - 0.055);
        bkGrp.add(bridge);
      } else if (acc.back === 'wings') {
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
              f % 2 === 0 ? secMat : mainMat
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

    // 7. BELT (Snug contoured waist belt + hollow metallic frame buckle + prong!)
    if (acc.belt) {
      const beltGrp = new THREE.Group();
      const bPad = 0.026 + config.top.fit * 0.018;
      const beltGeo = createLoftGeometry(
        [
          { y: m.torsoHeight * 0.15, rx: m.hipW + bPad, rz: m.torsoDepth * 0.99 + bPad, squareness: 0.2 },
          { y: m.torsoHeight * 0.245, rx: THREE.MathUtils.lerp(m.hipW, m.waistW, 0.32) + bPad, rz: m.torsoDepth * 0.96 + bPad, squareness: 0.2 },
        ],
        getRadialSegments(style, poly, 16),
        true,
        true
      );
      const belt = new THREE.Mesh(beltGeo, mainMat);
      belt.castShadow = true;
      beltGrp.add(belt);

      const buckleFrame = new THREE.Mesh(
        createBeveledBox(0.072, 0.056, 0.02, 0.006, style),
        metalMat
      );
      buckleFrame.position.set(0, m.torsoHeight * 0.195, m.torsoDepth + bPad + 0.006);
      beltGrp.add(buckleFrame);

      const buckleCenter = new THREE.Mesh(
        createBeveledBox(0.036, 0.03, 0.024, 0.003, style),
        mainMat
      );
      buckleCenter.position.set(0, m.torsoHeight * 0.195, m.torsoDepth + bPad + 0.007);
      buckleCenter.userData.noOutline = true;
      beltGrp.add(buckleCenter);

      addOutlineCloneIfNeeded(beltGrp, config);
      this.registerSlotGroup('accessories', this.rig.hips, beltGrp);
    }

    // 8. WRISTWEAR & SCULPTED FITTED GLOVES
    if (acc.wristwear !== 'none') {
      const wristR = m.armRadius * 0.65;
      if (acc.wristwear === 'gloves') {
        for (const side of [-1, 1] as const) {
          const handBone = side > 0 ? this.rig.handL : this.rig.handR;
          const glove = createHandGroup(m.handSize * 1.07, wristR * 1.08, side, style, mainMat);
          // Glove wrist cuff
          const gCuff = new THREE.Mesh(
            new THREE.TorusGeometry(wristR * 1.1, 0.012, 8, 14),
            secMat
          );
          gCuff.rotation.x = Math.PI / 2;
          gCuff.position.set(0, 0.024, 0);
          glove.add(gCuff);
          addOutlineCloneIfNeeded(glove, config);
          this.registerSlotGroup('accessories', handBone, glove);
        }
      } else if (acc.wristwear === 'watch') {
        const wGrp = new THREE.Group();
        const strap = new THREE.Mesh(new THREE.TorusGeometry(wristR * 1.08, 0.011, 8, 16), mainMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.set(0, -m.forearmLen + 0.044, 0);
        wGrp.add(strap);
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 14), metalMat);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(0, -m.forearmLen + 0.044, wristR * 1.12);
        wGrp.add(bezel);
        const dial = new THREE.Mesh(new THREE.CircleGeometry(0.017, 14), secMat);
        dial.position.set(0, -m.forearmLen + 0.044, wristR * 1.12 + 0.008);
        dial.userData.noOutline = true;
        wGrp.add(dial);
        addOutlineCloneIfNeeded(wGrp, config);
        this.registerSlotGroup('accessories', this.rig.forearmL, wGrp);
      } else if (acc.wristwear === 'bracelets') {
        for (const side of [-1, 1] as const) {
          const foreBone = side > 0 ? this.rig.forearmL : this.rig.forearmR;
          const bGrp = new THREE.Group();
          for (let i = 0; i < 2; i++) {
            const bangle = new THREE.Mesh(
              new THREE.TorusGeometry(wristR * 1.14, 0.009, 8, 16),
              i === 0 ? metalMat : secMat
            );
            bangle.rotation.x = Math.PI / 2 + (i === 0 ? 0.1 : -0.08);
            bangle.position.set(0, -m.forearmLen + 0.036 + i * 0.022, 0);
            bGrp.add(bangle);
          }
          addOutlineCloneIfNeeded(bGrp, config);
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
