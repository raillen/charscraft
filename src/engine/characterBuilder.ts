import * as THREE from 'three';
import { CharacterConfig } from '../types/character';
import {
  LoftRing,
  createBeveledBox,
  createHairLockGeometry,
  createHandGroup,
  createLimbSegmentGeometry,
  createLoftGeometry,
  createSculptedBobShellGeometry,
  createSculptedEarGeometry,
  createSculptedHairCapGeometry,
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

function shiftHex(hex: string, lightnessDelta: number): string {
  const c = new THREE.Color(hex || '#64748B');
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, Math.max(0, hsl.s)), Math.min(1, Math.max(0, hsl.l + lightnessDelta)));
  return '#' + c.getHexString();
}

export function computeBodyMetrics(config: CharacterConfig): BodyMetrics {
  const { body, footwear, artStyle } = config;
  const ageScale = body.age === 'child' ? 0.78 : body.age === 'teen' ? 0.92 : 1.0;
  const h = body.height * ageScale;
  const styleBlocky = artStyle === 'voxel' ? 1.04 : 1.0;

  const footSize = 0.96 * body.footSize * Math.sqrt(h);
  const footHeight =
    footwear.style === 'barefoot'
      ? 0.056 * footSize
      : 0.068 * footSize + 0.036 * footwear.soleHeight;

  const legTotal = 0.78 * h * body.legLength;
  const thighLen = legTotal * 0.52;
  const shinLen = legTotal * 0.48;
  const hipY = thighLen + shinLen + footHeight - 0.005;

  const torsoHeight = 0.56 * h;
  const neckHeight = (artStyle === 'voxel' ? 0.036 : 0.066) * h;
  const baseHeadR =
    (artStyle === 'voxel' ? 0.198 : 0.192) *
    body.headRatio *
    (body.age === 'child' ? 1.14 : 1.0);

  const weightMul = body.weight;
  const buildMul = 0.85 + body.build * 0.32;
  const genderChest = body.gender === 'masculine' ? 1.08 : body.gender === 'feminine' ? 0.92 : 1.0;
  const genderWaist = body.gender === 'feminine' ? 0.88 : body.gender === 'masculine' ? 1.01 : 0.96;
  const genderHip = body.gender === 'feminine' ? 1.06 : body.gender === 'masculine' ? 0.94 : 1.0;

  const chestW = 0.2 * body.shoulderWidth * weightMul * buildMul * genderChest * styleBlocky;
  const waistW = 0.152 * weightMul * buildMul * genderWaist * (1 - body.musculature * 0.07);
  const hipW = 0.182 * body.hipWidth * weightMul * buildMul * genderHip * styleBlocky;
  const torsoDepth = 0.124 * weightMul * buildMul;

  const armTotal = 0.54 * h * body.armLength;
  const upperArmLen = armTotal * 0.52;
  const forearmLen = armTotal * 0.48;
  const genderLimb = body.gender === 'feminine' ? 0.9 : body.gender === 'masculine' ? 1.03 : 0.97;
  const armRadius = (0.048 + body.musculature * 0.014) * Math.sqrt(weightMul) * genderLimb;
  const legRadius = (0.07 + body.musculature * 0.014) * Math.sqrt(weightMul) * (body.gender === 'feminine' ? 0.97 : 1.0);

  // Pull upper arm joint snugly into rounded deltoid yoke (zero protruding shoulder step!)
  const shoulderX =
    artStyle === 'voxel'
      ? chestW * 0.98 + armRadius * 0.92
      : chestW * 0.84 + armRadius * 0.14;
  const hipOffsetX = Math.max(legRadius * 1.0, hipW * 0.48);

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
    shoulderY: hipY + torsoHeight * 0.848,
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
    const topKey = `${bodyKey}|${JSON.stringify(config.top)}|${config.bottom.style}`;
    const bottomKey = `${bodyKey}|${JSON.stringify(config.bottom)}|${config.top.style}`;
    const footKey = `${bodyKey}|${JSON.stringify(config.footwear)}`;
    const accKey = `${bodyKey}|${JSON.stringify(config.head)}|${JSON.stringify(config.accessories)}|${config.top.fit}|${config.top.style}`;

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
      addOutlineCloneIfNeeded(hGrp, config, 0.75);
      this.registerSlotGroup('body', handBone, hGrp);
    }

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

    if (config.head.noseStyle !== 'none') {
      const noseGeo = createSculptedNoseGeometry(config.head.noseStyle, config.head.noseSize, r, style);
      const noseMesh = new THREE.Mesh(noseGeo, skinPlainMat);
      noseMesh.position.set(0, headCenterY - r * 0.05, r * (style === 'voxel' ? 1.0 : 0.96));
      noseMesh.castShadow = true;
      noseMesh.userData.noOutline = true;
      headGroup.add(noseMesh);
    }

    const fw = config.head.faceWidth * (config.body.gender === 'feminine' ? 0.96 : 1.0);
    const earX = r * fw * (style === 'voxel' ? 1.03 : 0.94);
    for (const side of [-1, 1] as const) {
      const earGeo = createSculptedEarGeometry(config.head.earStyle, config.head.earSize, r, side, style);
      const ear = new THREE.Mesh(earGeo, skinPlainMat);
      ear.position.set(side * earX, headCenterY - r * 0.05, -r * 0.04);
      ear.rotation.y = -side * 0.28;
      ear.castShadow = true;
      headGroup.add(ear);
    }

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

    // Sculpted Jawline-Hugging Facial Hair (Masculine/Neutral only)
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
        headGroup.add(new THREE.Mesh(createLoftGeometry(gRings, 10, true, true), beardMat));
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

    const wearingHelmet = config.accessories.headwear === 'helmet';
    const wearingHat =
      config.accessories.headwear !== 'none' && config.accessories.headwear !== 'headband';
    const hatScale = wearingHelmet ? 0.92 : wearingHat ? 0.97 : 1.0;

    const hairGroup = new THREE.Group();
    const hairMat = this.makeMat(
      {
        color: config.hair.primaryColor,
        roughness: 0.6,
        metalness: 0.04,
        isHair: true,
      },
      config,
      wireframe
    );
    const highlightMat = this.makeMat(
      {
        color: config.hair.highlights > 0.05 ? config.hair.secondaryColor : config.hair.primaryColor,
        roughness: 0.54,
        metalness: 0.06,
        isHair: true,
      },
      config,
      wireframe
    );

    const hs = config.hair.style;
    const segs = getRadialSegments(style, poly, 18);

    // 1. Solid sculpted cranial hair volume with natural curved hairline & tucked rim
    if (hs !== 'mohawk' && !wearingHelmet) {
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
        const capGeo = createSculptedHairCapGeometry({
          radius: r,
          faceWidth: fw,
          volume: vol,
          hatScale,
          segments: segs,
          sidePart: config.hair.sidePart,
        });
        const capMesh = new THREE.Mesh(capGeo, hairMat);
        capMesh.castShadow = true;
        capMesh.receiveShadow = true;
        hairGroup.add(capMesh);

        // Soft temple sideburns neatly framing the ears
        for (const side of [-1, 1] as const) {
          const burn = new THREE.Mesh(
            createHairLockGeometry(
              [
                new THREE.Vector3(side * r * 0.86 * fw, cy + r * 0.44, r * 0.14),
                new THREE.Vector3(side * r * 0.93 * fw, cy + r * 0.14, r * 0.12),
                new THREE.Vector3(side * r * 0.88 * fw, cy - r * 0.16, r * 0.06),
              ],
              r * 0.16 * vol,
              r * 0.045,
              style,
              poly,
              0.45
            ),
            hairMat
          );
          burn.userData.noOutline = true;
          hairGroup.add(burn);
        }
      }
    }

    // Closed helmet hides top-protruding hair locks so nothing clips through metal shell!
    if (wearingHelmet) {
      addOutlineCloneIfNeeded(hairGroup, config, 0.8);
      this.registerSlotGroup('hair', this.rig.head, hairGroup);
      return;
    }

    // 2. Sculpted overlapping ribbon locks rooted cleanly inside the scalp volume
    if (hs === 'spiky') {
      const layers = [
        { count: 8, ringR: r * 0.62 * vol, yBase: cy + r * 0.74 * hatScale, hMul: 0.65 },
        { count: 5, ringR: r * 0.28 * vol, yBase: cy + r * 0.92 * hatScale, hMul: 0.72 },
      ];
      for (const layer of layers) {
        for (let i = 0; i < layer.count; i++) {
          const a = (i / layer.count) * Math.PI * 2 + (layer.count === 5 ? 0.35 : 0);
          const sx = Math.cos(a) * layer.ringR * fw;
          const sz = Math.sin(a) * layer.ringR - r * 0.06;
          const sh = r * (layer.hMul + (i % 3) * 0.12) * len * hatScale;
          const lock = new THREE.Mesh(
            createHairLockGeometry(
              [
                new THREE.Vector3(sx * 0.52, layer.yBase - r * 0.18, sz * 0.52),
                new THREE.Vector3(sx * 1.05, layer.yBase + sh * 0.45, sz * 1.02),
                new THREE.Vector3(sx * 1.38, layer.yBase + sh * 0.88, sz * 1.25),
              ],
              r * 0.24 * vol,
              r * 0.03,
              style,
              poly,
              0.58
            ),
            i % 3 === 0 ? highlightMat : hairMat
          );
          lock.castShadow = true;
          hairGroup.add(lock);
        }
      }
    } else if (hs === 'side_part' || hs === 'short_crop' || hs === 'undercut') {
      const partSign = config.hair.sidePart >= 0 ? 1 : -1;
      const sweepCount = hs === 'undercut' ? 6 : 5;
      for (let i = 0; i < sweepCount; i++) {
        const t = i / (sweepCount - 1);
        const zBand = r * (0.48 - t * 0.96);
        const lift = hs === 'undercut' ? 1.15 : hs === 'side_part' ? 1.09 : 1.04;
        const lock = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(-partSign * r * 0.38 * fw, cy + r * 0.86 * hatScale, zBand),
              new THREE.Vector3(partSign * r * 0.12 * fw, cy + r * lift * vol * hatScale, zBand + r * 0.06),
              new THREE.Vector3(partSign * r * 0.86 * fw, cy + r * (0.56 - t * 0.16) * hatScale, zBand - r * 0.04),
            ],
            r * 0.27 * vol,
            r * 0.07,
            style,
            poly,
            0.52
          ),
          i === 1 ? highlightMat : hairMat
        );
        lock.castShadow = true;
        if (i % 2 === 1) lock.userData.noOutline = true;
        hairGroup.add(lock);
      }
    } else if (hs === 'bob' || hs === 'long_straight' || hs === 'wavy_shoulder') {
      const drop =
        hs === 'long_straight'
          ? r * 2.02 * len
          : hs === 'wavy_shoulder'
          ? r * 1.38 * len
          : r * 0.94 * len;

      if (style !== 'voxel') {
        // Cohesive lush sculpted hair curtain wrapping sides & back (zero vertical slat gaps!)
        const shellMat = this.makeMat(
          {
            color: config.hair.primaryColor,
            roughness: 0.6,
            metalness: 0.04,
            isHair: true,
            side: THREE.DoubleSide,
          },
          config,
          wireframe
        );
        const bobShell = new THREE.Mesh(
          createSculptedBobShellGeometry({
            radius: r,
            faceWidth: fw,
            volume: vol,
            drop,
            hatScale,
            segments: segs,
            tuckTip: hs === 'bob',
          }),
          shellMat
        );
        bobShell.castShadow = true;
        bobShell.receiveShadow = true;
        hairGroup.add(bobShell);

        // Sculpted cheek-framing front locks & subtle dimensional highlight ribbons over the shell
        for (const side of [-1, 1] as const) {
          const isWavy = hs === 'wavy_shoulder' || config.hair.texture === 'wavy';
          const wave = isWavy ? side * r * 0.08 : 0;
          const cheekLock = new THREE.Mesh(
            createHairLockGeometry(
              [
                new THREE.Vector3(side * r * 0.72 * fw, cy + r * 0.56 * hatScale, r * 0.54),
                new THREE.Vector3(side * r * 1.06 * fw + wave, cy + r * 0.05, r * 0.52),
                new THREE.Vector3(side * r * 1.02 * fw - wave, cy - drop * 0.54, r * 0.46),
                new THREE.Vector3(side * r * (hs === 'bob' ? 0.84 : 0.98) * fw, cy - drop * 0.96, r * 0.36),
              ],
              r * 0.25 * vol,
              r * 0.06,
              style,
              poly,
              0.44
            ),
            highlightMat
          );
          cheekLock.castShadow = true;
          cheekLock.userData.noOutline = true;
          hairGroup.add(cheekLock);
        }
      } else {
        const strands = 7;
        for (let i = 0; i < strands; i++) {
          const frac = i / (strands - 1);
          const angle = Math.PI + (frac - 0.5) * Math.PI * 1.38;
          const rad = r * 1.02 * THREE.MathUtils.lerp(1.0, vol, 0.45);
          const x = Math.sin(angle) * rad * fw;
          const z = Math.cos(angle) * rad;
          const lockGeo = createHairLockGeometry(
            [
              new THREE.Vector3(x * 0.82, cy + r * 0.58 * hatScale, z * 0.82),
              new THREE.Vector3(x * 1.04, cy + r * 0.02, z * 1.04),
              new THREE.Vector3(x * 1.02, cy - drop, z * 1.02),
            ],
            r * 0.34 * vol,
            r * 0.14,
            style,
            poly,
            0.55
          );
          const strand = new THREE.Mesh(lockGeo, i % 3 === 1 ? highlightMat : hairMat);
          strand.castShadow = true;
          hairGroup.add(strand);
        }
      }
    } else if (hs === 'curly_afro') {
      const puffs = style === 'voxel' ? 14 : 24;
      for (let i = 0; i < puffs; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / puffs);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const dist = r * 1.02 * vol * hatScale;
        const px = Math.sin(phi) * Math.sin(theta) * dist * fw;
        const py = cy + Math.cos(phi) * dist * 0.94 + r * 0.2;
        const pz = Math.sin(phi) * Math.cos(theta) * dist - r * 0.12;
        if (pz > r * 0.38 && py < cy + r * 0.56) continue;

        const puffGeo =
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 0.54 * vol, r * 0.54 * vol, r * 0.54 * vol)
            : new THREE.IcosahedronGeometry(r * 0.34 * vol, 1);
        const puff = new THREE.Mesh(puffGeo, i % 5 === 0 ? highlightMat : hairMat);
        puff.position.set(px, py, pz);
        puff.castShadow = true;
        hairGroup.add(puff);
      }
    } else if (hs === 'ponytail') {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(r * 0.2, r * 0.075, 10, 18), highlightMat);
      tie.position.set(0, cy + r * 0.42, -r * 1.06);
      tie.rotation.x = 0.28;
      hairGroup.add(tie);

      const tailOffsets = [
        { dx: 0, w: r * 0.35, dropMul: 1.0, mat: hairMat },
        { dx: -r * 0.15, w: r * 0.23, dropMul: 0.88, mat: highlightMat },
        { dx: r * 0.15, w: r * 0.23, dropMul: 0.92, mat: hairMat },
      ];
      for (const to of tailOffsets) {
        const tailGeo = createHairLockGeometry(
          [
            new THREE.Vector3(to.dx * 0.3, cy + r * 0.42, -r * 1.06),
            new THREE.Vector3(to.dx * 1.1, cy + r * 0.25, -r * 1.52 * vol),
            new THREE.Vector3(to.dx * 1.32, cy - r * 0.55 * len * to.dropMul, -r * 1.62 * vol),
            new THREE.Vector3(to.dx * 0.88, cy - r * 1.36 * len * to.dropMul, -r * 1.32),
          ],
          to.w * vol,
          r * 0.05,
          style,
          poly,
          0.54
        );
        const tail = new THREE.Mesh(tailGeo, to.mat);
        tail.castShadow = true;
        hairGroup.add(tail);
      }
    } else if (hs === 'high_bun' || hs === 'twin_buns') {
      const positions =
        hs === 'high_bun'
          ? [[0, cy + r * 1.18 * hatScale, -r * 0.22]]
          : [
              [-r * 0.82 * fw, cy + r * 0.94 * hatScale, -r * 0.16],
              [r * 0.82 * fw, cy + r * 0.94 * hatScale, -r * 0.16],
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

        const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.34 * vol, r * 0.055, 8, 16), highlightMat);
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
          const br = r * (0.18 - t * 0.055) * vol;
          const xBase = side * (r * 0.94 * fw + t * r * 0.08);
          const yBase = cy + r * 0.02 - t * r * 1.5 * len;
          const zBase = -r * 0.26 + t * r * 0.38;

          for (const sub of [-1, 1] as const) {
            const plait = new THREE.Mesh(
              style === 'voxel'
                ? new THREE.BoxGeometry(br * 1.4, br * 1.5, br * 1.4)
                : new THREE.SphereGeometry(br, 10, 8),
              b % 2 === 0 ? hairMat : highlightMat
            );
            plait.scale.set(0.82, 1.15, 0.88);
            plait.position.set(xBase + sub * br * 0.3, yBase - (sub > 0 ? br * 0.26 : 0), zBase);
            plait.rotation.z = sub * 0.36;
            plait.castShadow = true;
            hairGroup.add(plait);
          }
        }
        const bowY = cy + r * 0.02 - r * 1.56 * len;
        const bow = new THREE.Mesh(new THREE.TorusGeometry(r * 0.1, r * 0.035, 6, 12), highlightMat);
        bow.position.set(side * (r * 1.02 * fw), bowY, r * 0.12);
        bow.rotation.x = Math.PI / 2;
        hairGroup.add(bow);
      }
    } else if (hs === 'mohawk') {
      const finCount = 8;
      for (let i = 0; i < finCount; i++) {
        const t = i / (finCount - 1);
        const a = -0.68 + t * 2.15;
        const fh = r * (0.55 + Math.sin(t * Math.PI) * 0.38) * len * hatScale;
        const sy = cy + Math.cos(a) * r * 0.96;
        const sz = -Math.sin(a) * r * 0.96;
        const fin = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(0, sy - Math.cos(a) * r * 0.12, sz + Math.sin(a) * r * 0.12),
              new THREE.Vector3(0, sy + Math.cos(a) * fh * 0.55, sz - Math.sin(a) * fh * 0.55),
              new THREE.Vector3(0, sy + Math.cos(a) * fh, sz - Math.sin(a) * fh),
            ],
            r * 0.22 * vol,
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
      for (let i = -1; i <= 1; i++) {
        const wOff = i * r * 0.26 * fw;
        const hMul = i === 0 ? 1.0 : 0.86;
        const wave = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(wOff * 0.8, cy + r * 0.7 * hatScale, -r * 0.72),
              new THREE.Vector3(wOff, cy + r * 1.18 * vol * hMul * hatScale, r * 0.14),
              new THREE.Vector3(wOff * 0.85, cy + r * 1.06 * vol * hMul * hatScale, r * 0.92 * len),
              new THREE.Vector3(wOff * 0.65, cy + r * 0.72 * hatScale, r * 0.86 * len),
            ],
            r * 0.34 * vol,
            r * 0.12,
            style,
            poly,
            0.64
          ),
          i === 0 ? hairMat : highlightMat
        );
        wave.castShadow = true;
        hairGroup.add(wave);
      }
    }

    // 3. Sculpted Forehead Bangs cleanly proud of the hair cap (ZERO forehead z-fighting!)
    if (config.hair.bangs !== 'none' && hs !== 'mohawk' && hs !== 'pompadour') {
      const bangCount = config.hair.bangs === 'curtain' ? 4 : 5;
      for (let i = 0; i < bangCount; i++) {
        let frac: number;
        if (config.hair.bangs === 'curtain') {
          frac = i < 2 ? -0.32 - i * 0.38 : 0.32 + (i - 2) * 0.38;
        } else {
          frac = (i / (bangCount - 1) - 0.5) * 1.28;
        }
        const bx = frac * r * 0.64 * fw;
        const sway =
          config.hair.bangs === 'side_swept'
            ? r * 0.3 * (config.hair.sidePart >= 0 ? 1 : -1)
            : config.hair.bangs === 'curtain'
            ? Math.sign(frac) * r * 0.22
            : 0;
        const tipY =
          config.hair.bangs === 'curtain'
            ? cy + r * (0.34 - Math.abs(frac) * 0.14)
            : config.hair.bangs === 'spiky'
            ? cy + r * (0.48 + (i % 2) * 0.08)
            : cy + r * 0.46;
        const zCurve = Math.sqrt(Math.max(0.25, 1 - Math.min(0.8, (bx / (r * fw)) ** 2)));
        const clearance = THREE.MathUtils.lerp(1.06, 1.11, Math.min(1, vol * 0.5)) * hatScale;

        const bangGeo = createHairLockGeometry(
          [
            new THREE.Vector3(bx * 0.46, cy + r * 0.94 * hatScale, r * 0.44 * zCurve * clearance),
            new THREE.Vector3(bx + sway * 0.45, cy + r * 0.74 * hatScale, r * 0.95 * zCurve * clearance),
            new THREE.Vector3(bx + sway, tipY, r * 1.0 * zCurve * clearance),
          ],
          r * 0.21 * vol,
          r * 0.045,
          style,
          poly,
          0.44
        );
        const bangMesh = new THREE.Mesh(bangGeo, i === 1 ? highlightMat : hairMat);
        bangMesh.castShadow = true;
        bangMesh.userData.noOutline = true;
        hairGroup.add(bangMesh);
      }
    }

    addOutlineCloneIfNeeded(hairGroup, config, 0.78);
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

    // Sleek shoulder-blended sleeves
    const sleeveFactor = top.style === 'tank' || top.style === 'vest' ? 0 : top.sleeveLength;
    if (sleeveFactor > 0.05) {
      for (const side of [-1, 1] as const) {
        const upperBone = side > 0 ? this.rig.upperArmL : this.rig.upperArmR;
        const foreBone = side > 0 ? this.rig.forearmL : this.rig.forearmR;

        const uGrp = new THREE.Group();
        const uLen = m.upperArmLen * Math.min(1.01, sleeveFactor * 1.9);
        const sPad = 0.015 + top.fit * 0.014;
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
    const isSkirt =
      bot.style === 'skirt_short' || bot.style === 'skirt_long' || bot.style === 'dress_skirt';

    // Full rounded trousers pelvis saddle (keeps front wall nearly vertical so ZERO dark crotch crescent!)
    const pelvisGrp = new THREE.Group();
    const pelvisRings: LoftRing[] = [
      { y: -0.092, rx: m.hipW * 0.86 + pad * 0.85, rz: m.torsoDepth * 0.88 + pad * 0.85, squareness: 0.16 },
      { y: -0.042, rx: m.hipW * 1.0 + pad * 0.98, rz: m.torsoDepth * 0.96 + pad * 0.98, squareness: 0.22 },
      { y: m.torsoHeight * 0.12, rx: m.hipW * 1.03 + pad, rz: m.torsoDepth * 0.99 + pad, squareness: 0.22 },
      { y: m.torsoHeight * 0.24, rx: THREE.MathUtils.lerp(m.hipW, m.waistW, 0.45) + pad * 0.94, rz: m.torsoDepth * 0.92 + pad * 0.88, squareness: 0.18 },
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

    // 1. HEADWEAR (Properly colored with acc.headwearColor + harmonized trim!)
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

      if (acc.headwear === 'cap') {
        const dome = new THREE.Mesh(
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 2.22 * fw, r * 0.74, r * 2.2)
            : new THREE.SphereGeometry(r * 1.1, segs, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
          hwMain
        );
        if (style !== 'voxel') dome.scale.set(fw * 1.02, 0.96, 1.05);
        dome.position.set(0, cy + r * (style === 'voxel' ? 0.86 : 0.24), -r * 0.02);
        dome.rotation.x = -0.14;
        dome.castShadow = true;
        hwGrp.add(dome);

        const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.085, 8, 6), hwTrim);
        topBtn.scale.set(1, 0.55, 1);
        topBtn.position.set(0, cy + r * 1.31, -r * 0.14);
        hwGrp.add(topBtn);

        const brimShape = new THREE.Shape();
        brimShape.absarc(0, 0, r * 1.04 * fw, 0, Math.PI, false);
        brimShape.lineTo(-r * 0.96 * fw, -r * 0.1);
        brimShape.lineTo(r * 0.96 * fw, -r * 0.1);
        brimShape.closePath();
        const brimGeo =
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 2.02 * fw, r * 0.14, r * 1.08)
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
          const bp = brimGeo.attributes.position;
          for (let i = 0; i < bp.count; i++) {
            const x = bp.getX(i);
            const y = bp.getY(i);
            bp.setY(i, y - (x * x) / (r * 3.8));
          }
          bp.needsUpdate = true;
          brimGeo.computeVertexNormals();
        }
        const brim = new THREE.Mesh(brimGeo, hwTrim);
        brim.position.set(0, cy + r * (style === 'voxel' ? 0.54 : 0.44), r * (style === 'voxel' ? 0.98 : 0.66));
        brim.rotation.x = 0.08;
        brim.castShadow = true;
        hwGrp.add(brim);
      } else if (acc.headwear === 'beanie') {
        const dome = new THREE.Mesh(
          style === 'voxel'
            ? new THREE.BoxGeometry(r * 2.24 * fw, r * 0.95, r * 2.24)
            : new THREE.SphereGeometry(r * 1.12, segs, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          hwMain
        );
        if (style !== 'voxel') dome.scale.set(fw * 1.02, 1.08, 1.06);
        dome.position.set(0, cy + r * (style === 'voxel' ? 0.85 : 0.2), -r * 0.04);
        dome.rotation.x = -0.22;
        dome.castShadow = true;
        hwGrp.add(dome);

        const cuff = new THREE.Mesh(new THREE.TorusGeometry(r * 1.08 * fw, r * 0.16, 10, segs), hwTrim);
        cuff.rotation.x = Math.PI / 2 - 0.22;
        cuff.scale.set(1.0, 1.04 / fw, 1.0);
        cuff.position.set(0, cy + r * 0.36, -r * 0.04);
        cuff.castShadow = true;
        hwGrp.add(cuff);

        const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.24, 1), hwTrim);
        pom.position.set(0, cy + r * 1.44, -r * 0.32);
        pom.castShadow = true;
        hwGrp.add(pom);
      } else if (acc.headwear === 'fedora') {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.64, r * 1.7, r * 0.075, segs), hwMain);
        brim.scale.set(1.0, 1.0, 1.14);
        brim.position.set(0, cy + r * 0.68, 0);
        brim.rotation.x = -0.08;
        brim.castShadow = true;
        hwGrp.add(brim);

        const crown = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: cy + r * 0.68, rx: r * 1.08 * fw, rz: r * 1.14, squareness: 0.14 },
              { y: cy + r * 1.12, rx: r * 0.94 * fw, rz: r * 1.04, squareness: 0.28 },
              { y: cy + r * 1.38, rx: r * 0.72 * fw, rz: r * 0.88, squareness: 0.36 },
            ],
            segs,
            true,
            true
          ),
          hwMain
        );
        crown.rotation.x = -0.08;
        crown.castShadow = true;
        hwGrp.add(crown);

        const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.1, r * 0.18, segs), hwTrim);
        ribbon.scale.set(fw, 1, 1.06);
        ribbon.position.set(0, cy + r * 0.82, 0.01);
        ribbon.rotation.x = -0.08;
        hwGrp.add(ribbon);
      } else if (acc.headwear === 'beret') {
        const beretGroup = new THREE.Group();
        beretGroup.position.set(r * 0.12, cy + r * 0.82, -r * 0.06);
        beretGroup.rotation.z = -0.24;
        beretGroup.rotation.x = -0.14;

        const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98 * fw, r * 0.08, 8, segs), hwTrim);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, -r * 0.1, 0);
        beretGroup.add(band);

        const puff = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: -r * 0.1, rx: r * 1.02 * fw, rz: r * 1.04 },
              { y: r * 0.16, rx: r * 1.36 * fw, rz: r * 1.34, xOffset: r * 0.12 },
              { y: r * 0.36, rx: r * 1.16 * fw, rz: r * 1.14, xOffset: r * 0.08 },
              { y: r * 0.44, rx: r * 0.4, rz: r * 0.4, xOffset: r * 0.04 },
            ],
            segs,
            true,
            true
          ),
          hwMain
        );
        puff.castShadow = true;
        beretGroup.add(puff);

        const stem = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.04, r * 0.15, 4, 8), hwTrim);
        stem.position.set(r * 0.04, r * 0.49, 0);
        stem.rotation.z = -0.22;
        beretGroup.add(stem);

        hwGrp.add(beretGroup);
      } else if (acc.headwear === 'wizard_hat') {
        const brim = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: cy + r * 0.62, rx: r * 1.98, rz: r * 2.0, pleats: 5, pleatAmp: 0.04 },
              { y: cy + r * 0.72, rx: r * 1.12 * fw, rz: r * 1.14 },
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
              { y: cy + r * 0.7, rx: r * 1.06 * fw, rz: r * 1.08, xOffset: 0, zOffset: 0 },
              { y: cy + r * 1.3, rx: r * 0.72 * fw, rz: r * 0.74, xOffset: r * 0.08, zOffset: -r * 0.12 },
              { y: cy + r * 1.94, rx: r * 0.36 * fw, rz: r * 0.38, xOffset: r * 0.24, zOffset: -r * 0.36 },
              { y: cy + r * 2.42, rx: r * 0.07, rz: r * 0.07, xOffset: r * 0.5, zOffset: -r * 0.58 },
            ],
            segs,
            true,
            true
          ),
          hwMain
        );
        cone.castShadow = true;
        hwGrp.add(cone);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 1.08, r * 0.22, segs), hwAccent);
        band.scale.set(fw, 1, 1.02);
        band.position.set(0, cy + r * 0.84, 0);
        hwGrp.add(band);

        const buckle = new THREE.Mesh(createBeveledBox(r * 0.34, r * 0.28, r * 0.09, 0.01, style), goldMetalMat);
        buckle.position.set(0, cy + r * 0.84, r * 1.08);
        hwGrp.add(buckle);
      } else if (acc.headwear === 'helmet') {
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(r * 1.18, segs, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
          hwMain
        );
        shell.scale.set(fw * 1.02, 1.05, 1.06);
        shell.position.set(0, cy + r * 0.1, -r * 0.03);
        shell.castShadow = true;
        hwGrp.add(shell);

        const crest = new THREE.Mesh(createBeveledBox(r * 0.16, r * 0.42, r * 1.54, r * 0.04, style), hwAccent);
        crest.position.set(0, cy + r * 1.24, -r * 0.08);
        crest.castShadow = true;
        hwGrp.add(crest);

        const visorMat = this.makeMat({ color: '#0F172A', isGlass: true, opacity: 0.78 }, config, wireframe);
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.16, r * 1.14, r * 0.42, segs, 1, true, -0.78, 1.56),
          visorMat
        );
        visor.scale.set(fw, 1, 1.04);
        visor.position.set(0, cy + r * 0.14, 0.01);
        visor.userData.noOutline = true;
        hwGrp.add(visor);
      } else if (acc.headwear === 'crown') {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.8, r * 0.28, segs, 1, false), hwMain);
        ring.position.set(0, cy + r * 0.94, -r * 0.04);
        ring.rotation.x = -0.12;
        ring.castShadow = true;
        hwGrp.add(ring);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const pt = new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, r * 0.34, 4), hwMain);
          pt.position.set(Math.sin(a) * r * 0.78, cy + r * 1.2, Math.cos(a) * r * 0.78 - r * 0.06);
          hwGrp.add(pt);
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.085, 0), hwAccent);
          gem.position.set(Math.sin(a) * r * 0.84, cy + r * 0.96, Math.cos(a) * r * 0.84 - r * 0.04);
          gem.userData.noOutline = true;
          hwGrp.add(gem);
        }
      } else if (acc.headwear === 'headband') {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(r * 1.04 * fw, r * 0.09, 10, 22, Math.PI * 1.18),
          hwMain
        );
        band.position.set(0, cy + r * 0.18, r * 0.06);
        band.rotation.z = -Math.PI * 0.09;
        band.rotation.x = -0.28;
        band.castShadow = true;
        hwGrp.add(band);

        const knot = new THREE.Mesh(createBeveledBox(r * 0.32, r * 0.15, r * 0.18, r * 0.04, style), hwTrim);
        knot.position.set(0, cy + r * 1.1, r * 0.34);
        hwGrp.add(knot);
      }

      addOutlineCloneIfNeeded(hwGrp, config);
      this.registerSlotGroup('accessories', this.rig.head, hwGrp);
    }

    // 2. EYEWEAR (Exact EyewearId matching + acc.eyewearColor!)
    if (acc.eyewear !== 'none') {
      const ewGrp = new THREE.Group();
      const ex = r * 0.32 * config.eyes.eyeSpacing;
      const ey = cy + r * (0.09 + config.eyes.eyeHeight);
      const ez = r * (style === 'voxel' ? 1.06 : 1.03);
      const lensR = r * 0.21;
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
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.09, r * 1.07, r * 0.35, 18, 1, true, -0.82, 1.64),
          glassMat
        );
        visor.scale.set(fw, 1, 1.02);
        visor.position.set(0, ey, 0.0);
        visor.userData.noOutline = true;
        ewGrp.add(visor);
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(r * 1.07 * fw, r * 0.032, 8, 22, Math.PI * 0.86),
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
            const rimThick = acc.eyewear === 'goggles' ? r * 0.052 : r * 0.025;
            const rim = new THREE.Mesh(new THREE.TorusGeometry(lensR, rimThick, 8, 20), frameMat);
            rim.position.set(side * ex, ey, ez);
            ewGrp.add(rim);
            const lens = new THREE.Mesh(new THREE.CircleGeometry(lensR * 0.94, 18), glassMat);
            lens.position.set(side * ex, ey, ez - 0.002);
            lens.userData.noOutline = true;
            ewGrp.add(lens);
          } else {
            const lw = lensR * 2.15;
            const lh = lensR * 1.5;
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
            const arm = new THREE.Mesh(
              createHairLockGeometry(
                [
                  new THREE.Vector3(side * (ex + lensR * 1.02), ey + r * 0.04, ez),
                  new THREE.Vector3(side * (r * 0.96 * fw), ey + r * 0.04, r * 0.44),
                  new THREE.Vector3(side * (r * 0.95 * fw), ey - r * 0.02, -r * 0.04),
                ],
                r * 0.022,
                r * 0.016,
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
          const bridge = new THREE.Mesh(new THREE.TorusGeometry(r * 0.12, r * 0.02, 6, 12, Math.PI), frameMat);
          bridge.position.set(0, ey + r * 0.02, ez);
          ewGrp.add(bridge);
        }
      }

      addOutlineCloneIfNeeded(ewGrp, config, 0.65);
      this.registerSlotGroup('accessories', this.rig.head, ewGrp);
    }

    // 3. FACEWEAR (Exact FacewearId + acc.facewearColor!)
    if (acc.facewear !== 'none') {
      const fwGrp = new THREE.Group();
      const fwMat = this.makeMat(
        {
          color: acc.facewearColor,
          roughness: acc.facewear === 'cyber_mask' ? 0.3 : 0.72,
          metalness: acc.facewear === 'cyber_mask' ? 0.62 : 0.04,
        },
        config,
        wireframe
      );
      const mask = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.03, r * 0.95, r * 0.56, 18, 1, true, -0.88, 1.76),
        fwMat
      );
      mask.scale.set(fw, 1, 1.02);
      mask.position.set(0, cy - r * 0.34, 0.01);
      fwGrp.add(mask);
      addOutlineCloneIfNeeded(fwGrp, config);
      this.registerSlotGroup('accessories', this.rig.head, fwGrp);
    }

    // 4. EARRINGS (Lobe-fitted with acc.earringsColor!)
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
      const earX = r * fw * (style === 'voxel' ? 1.08 : 0.99);
      const lobeY = cy - r * 0.2;
      for (const side of [-1, 1] as const) {
        if (acc.earrings === 'studs') {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.072, 10, 8), erMat);
          stud.position.set(side * earX, lobeY, -r * 0.02);
          stud.userData.noOutline = true;
          erGrp.add(stud);
        } else if (acc.earrings === 'hoops') {
          const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * 0.145, r * 0.024, 8, 18), erMat);
          hoop.rotation.y = Math.PI / 2 - side * 0.25;
          hoop.position.set(side * (earX + r * 0.04), lobeY - r * 0.09, -r * 0.02);
          hoop.userData.noOutline = true;
          erGrp.add(hoop);
        } else {
          const topStud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.055, 8, 6), erMat);
          topStud.position.set(side * earX, lobeY, -r * 0.02);
          topStud.userData.noOutline = true;
          erGrp.add(topStud);
          const drop = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.095, 1), gemMat);
          drop.scale.set(0.75, 1.45, 0.75);
          drop.position.set(side * (earX + r * 0.03), lobeY - r * 0.16, -r * 0.02);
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
