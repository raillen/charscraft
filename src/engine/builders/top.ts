import * as THREE from 'three';
import { ModuleBuildContext } from './context';
import {
  getRadialSegments,
  createBeveledBox,
  createLoftGeometry,
  createLimbSegmentGeometry,
  createTorsoGeometry,
  createHairLockGeometry,
} from '../geometryHelpers';
import type { LoftRing } from '../geometryHelpers';
import { createContinuousArmGeometry, applyLimbSkinWeights, BONE_INDEX } from '../anatomy/skinWeights';
import { applySkinWeights, applyTorsoSkinning, skinRigidGroup } from '../riggedGeometry';
import { attachClothLegCollision, createClothCollisionState } from '../garments/clothCollision';
import { captureSecondaryMotion } from '../secondaryMotion';
import {
  resolveTopSilhouette,
  resolveSkirtLength,
  openFrontTorso,
  openSleevelessArmholes,
} from '../garments/fitting';
import { applyBodyFit, createTorsoRadialProfile, sampleTorsoSurfaceZ } from '../garments/bodyFit';
import {
  GARMENT_LAYER_OFFSETS,
  isOnePieceDress,
  resolveTopLayerOffset,
  resolveTopWaistLimit,
} from '../garments/layers';
import { createGarmentTexture, createClothBumpTexture } from '../textureGenerator';

/** Shoulder yoke follows chest at its root and arm below the deltoid. */
function applySleeveShoulderBlend(
  geometry: THREE.BufferGeometry,
  metrics: ModuleBuildContext['metrics'],
  side: -1 | 1
): void {
  const upper = side > 0 ? BONE_INDEX.upperArmL : BONE_INDEX.upperArmR;
  const lower = side > 0 ? BONE_INDEX.forearmL : BONE_INDEX.forearmR;
  applyLimbSkinWeights(geometry, {
    jointY: metrics.shoulderY - metrics.upperArmLen,
    jointBlendHalf: 0.048,
    upperBoneIdx: upper,
    lowerBoneIdx: lower,
    socketBoneIdx: BONE_INDEX.chest,
    socketY: metrics.shoulderY + metrics.armRadius * 0.7,
    socketBlendSpan: metrics.armRadius * 1.25,
    socketMaxWeight: 0.7,
  });
}

/**
 * Compresses the lower shell into the trousers for tucked shirts so the waistband sits cleanly outside.
 */
function taperTorsoBelow(
  geometry: THREE.BufferGeometry,
  yMax: number,
  maxRadius: number
): void {
  const position = geometry.attributes.position;
  if (!position || yMax <= 0) return;
  const hardBand = Math.min(yMax, 0.075);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y >= yMax) continue;
    const x = position.getX(i);
    const z = position.getZ(i);
    const radial = Math.hypot(x, z);
    if (radial <= 1e-5) continue;
    const t = y <= hardBand ? 0 : THREE.MathUtils.smoothstep(y, hardBand, yMax);
    const target = THREE.MathUtils.lerp(maxRadius, radial, t);
    if (target >= radial) continue;
    const scale = target / radial;
    position.setXYZ(i, x * scale, y, z * scale);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

/**
 * Builds a single seamless, continuous one-piece Dress geometry flowing from
 * neckline & sculpted bodice -> fitted waist -> flared pleated skirt hem with
 * continuous spine/hips/thigh/shin skinning (zero waist split!).
 */
function createUnifiedDressGeometry(
  ctx: ModuleBuildContext,
  skirtLen: number,
  layerOffset: number,
  isLongDress: boolean
): THREE.BufferGeometry {
  const { config, metrics: m } = ctx;
  const style = config.artStyle;
  const poly = config.materials.polyDensity;
  const top = config.top;
  const bot = config.bottom;

  const isFem = config.body.gender === 'feminine';
  const isChild = config.body.age === 'child';
  const isElder = config.body.age === 'elder';
  const fat = THREE.MathUtils.clamp(config.body.bodyFat ?? 0.25, 0, 1);
  const dimorphism = isChild ? 0 : config.body.age === 'teen' ? 0.58 : isElder ? 0.78 : 1.0;

  const fitPad = layerOffset + top.fit * 0.016;
  const bustAmt = isFem ? dimorphism * m.torsoDepth * 0.17 : 0;
  const bellyBulge = fat * m.torsoDepth * 0.32;
  const waistY = m.torsoHeight * 0.39;
  const flare = (isLongDress ? 1.82 : 1.56) * THREE.MathUtils.clamp(bot.volume, 0.85, 1.3);
  const pleatCount = style === 'voxel' ? 0 : isLongDress ? 16 : 12;
  const segs = style === 'voxel' ? 8 : Math.max(24, getRadialSegments(style, poly, 26));

  const neckCollarRx = Math.max(m.neckRadius * 1.32, m.chestW * 0.34);
  const neckCollarRz = Math.max(m.neckRadius * 1.24, m.torsoDepth * 0.50);

  const hipRx = m.hipW + fitPad;
  const hipRz = m.torsoDepth + fitPad;
  const waistRx = m.waistW + fitPad * 0.82;
  const waistRz = m.torsoDepth * (0.87 + fat * 0.15) + fitPad * 0.82;
  const chestRx = m.chestW + fitPad;
  const chestRz = m.torsoDepth + fitPad;

  const rings: LoftRing[] = [
    // Flared pleated hem
    {
      y: -skirtLen,
      rx: hipRx * flare,
      rz: hipRz * flare * 1.04,
      pleats: pleatCount,
      pleatAmp: isLongDress ? 0.068 : 0.056,
      squareness: 0.06,
    },
    {
      y: -skirtLen * 0.56,
      rx: hipRx * THREE.MathUtils.lerp(1.08, flare, 0.58),
      rz: hipRz * THREE.MathUtils.lerp(1.06, flare, 0.60),
      pleats: pleatCount,
      pleatAmp: isLongDress ? 0.044 : 0.036,
      squareness: 0.08,
    },
    {
      y: -skirtLen * 0.14,
      rx: hipRx * 1.08,
      rz: hipRz * 1.05,
      pleats: pleatCount,
      pleatAmp: 0.018,
      squareness: 0.11,
    },
    // Continuous hip -> waist -> bodice transition (ONE continuous mesh!)
    {
      y: m.torsoHeight * 0.12,
      rx: hipRx * 1.03,
      rz: hipRz * 1.01,
      zOffset: 0.002 + bellyBulge * 0.25,
      frontBulge: bellyBulge * 0.65,
      squareness: 0.10,
    },
    {
      y: waistY,
      rx: waistRx,
      rz: waistRz,
      zOffset: 0.002 + bellyBulge * 0.18,
      frontBulge: bellyBulge * 0.35,
      squareness: 0.09,
    },
    {
      y: m.torsoHeight * 0.56,
      rx: THREE.MathUtils.lerp(waistRx, chestRx, 0.64),
      rz: THREE.MathUtils.lerp(waistRz, chestRz, 0.68),
      zOffset: 0.006,
      frontBulge: bustAmt * 0.32,
      squareness: 0.10,
    },
    {
      y: m.torsoHeight * (isElder && isFem ? 0.68 : 0.72),
      rx: chestRx * 1.01,
      rz: chestRz,
      zOffset: 0.010,
      frontBulge: bustAmt * 0.52,
      bustSplit: bustAmt * 0.52,
      squareness: 0.10,
    },
    {
      y: m.torsoHeight * 0.85,
      rx: chestRx * 0.89,
      rz: chestRz * 0.84,
      zOffset: 0.003,
      squareness: 0.06,
    },
    {
      y: m.torsoHeight * 0.93,
      rx: THREE.MathUtils.lerp(chestRx * 0.72, neckCollarRx, 0.38),
      rz: THREE.MathUtils.lerp(chestRz * 0.68, neckCollarRz, 0.38),
      squareness: 0.05,
    },
    {
      y: m.torsoHeight * 0.995,
      rx: neckCollarRx,
      rz: neckCollarRz,
      squareness: 0.04,
    },
  ];

  const geo = createLoftGeometry(rings, segs, false, false, {
    axialSubdivisions: style === 'voxel' ? 0 : 2,
    smoothProfile: true,
    smoothUvSeam: true,
  });
  geo.translate(0, m.hipY, 0);

  // Continuous full-body skinning: upper bodice follows chest/spine/hips, lower skirt follows hips + thighs/shins!
  applySkinWeights(geo, (point) => {
    const localY = point.y - m.hipY;
    if (localY >= waistY * 0.65) {
      const t = THREE.MathUtils.clamp(localY / Math.max(0.01, m.torsoHeight), 0, 1);
      const chest = THREE.MathUtils.smoothstep(t, 0.35, 0.78);
      const hips = 1 - THREE.MathUtils.smoothstep(t, 0.08, 0.45);
      const spine = Math.max(0, 1 - hips - chest);
      const sum = hips + spine + chest || 1;
      return {
        indices: [BONE_INDEX.hips, BONE_INDEX.spine, BONE_INDEX.chest, 0],
        weights: [hips / sum, spine / sum, chest / sum, 0],
      };
    }
    const tDown = THREE.MathUtils.clamp((waistY * 0.65 - localY) / Math.max(0.01, waistY * 0.65 + skirtLen), 0, 1);
    const side = point.x < 0 ? -1 : 1;
    const angle = Math.atan2(point.x, point.z);
    const sideWeight = Math.pow(Math.abs(Math.sin(angle)), 2);
    const thigh = THREE.MathUtils.smoothstep(tDown, 0.10, 0.85) * (0.14 + sideWeight * 0.38);
    const shin = THREE.MathUtils.smoothstep(tDown, 0.55, 1.0) * 0.05;
    const hipsW = Math.max(0, 1 - thigh - shin);
    return {
      indices: [
        BONE_INDEX.hips,
        side > 0 ? BONE_INDEX.thighL : BONE_INDEX.thighR,
        side > 0 ? BONE_INDEX.shinL : BONE_INDEX.shinR,
        0,
      ],
      weights: [hipsW, thigh, shin, 0],
    };
  });

  return geo;
}

export function buildTop(ctx: ModuleBuildContext): void {
  const { config, wireframe } = ctx;
  ctx.clear('top');
  const m = ctx.metrics;
  const style = config.artStyle;
  const poly = config.materials.polyDensity;
  const top = config.top;
  const neckR = m.neckRadius;
  const onePieceDress = isOnePieceDress(config);

  const clothTex = createGarmentTexture({
    garment: top,
    artStyle: style,
    resolution: config.materials.textureResolution,
    filter: config.materials.textureFilter,
    seamDetail: config.materials.seamDetail,
    handPainted: config.materials.handPaintedShading,
  });
  const bumpTex =
    config.materials.clothDetailStrength > 0.1 && style !== 'voxel'
      ? createClothBumpTexture(top.pattern, top.patternScale)
      : null;

  const mainMat = ctx.makeMat(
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

  const secMat = ctx.makeMat(
    {
      color: top.secondaryColor,
      roughness: Math.min(1, top.materialRoughness + 0.06),
      metalness: 0.04,
    },
    config,
    wireframe
  );

  const accentMat = ctx.makeMat(
    {
      color: top.accentColor,
      roughness: top.style === 'armor_chest' ? 0.26 : 0.56,
      metalness: top.style === 'armor_chest' ? 0.78 : 0.22,
    },
    config,
    wireframe
  );

  const topLayerOffset = resolveTopLayerOffset(config);
  const torsoProfile = createTorsoRadialProfile(config, m);
  const surfaceZFront = (localY: number, x: number, extra = 0) =>
    sampleTorsoSurfaceZ(torsoProfile, m.hipY + localY, x, topLayerOffset + extra, 'front');
  const surfaceZBack = (localY: number, x: number, extra = 0) =>
    sampleTorsoSurfaceZ(torsoProfile, m.hipY + localY, x, topLayerOffset + extra, 'back');

  const fitPad = topLayerOffset + top.fit * 0.016;
  const silhouette = resolveTopSilhouette(config, m);
  const isOpenFront = !onePieceDress && (top.style === 'jacket' || top.style === 'coat' || top.style === 'vest');
  const isLong = !onePieceDress && (top.style === 'coat' || top.style === 'tunic');
  const isSkirtBottom =
    !onePieceDress && (config.bottom.style === 'skirt_short' || config.bottom.style === 'skirt_long');
  const sleeveFactor =
    top.style === 'tank' || top.style === 'vest'
      ? 0
      : onePieceDress
      ? top.sleeveLength
      : top.sleeveLength;
  const isSleeveless = sleeveFactor <= 0.05;

  // === UNIFIED ONE-PIECE DRESS BRANCH (Single Continuous Bodice + Waist + Flared Skirt) ===
  if (onePieceDress) {
    const isLongDress = top.style === 'dress_long';
    const skirtLen = Math.max(m.thighLen * 0.65, resolveSkirtLength(config, m));
    const dressGrp = new THREE.Group();
    dressGrp.name = 'Top_OnePieceDress';

    const dressMat = mainMat.clone();
    dressMat.side = THREE.DoubleSide;
    const dressCollision = createClothCollisionState();
    if (style !== 'voxel') {
      attachClothLegCollision(dressMat, dressCollision, m.hipY);
    }

    let dressGeo = createUnifiedDressGeometry(ctx, skirtLen, topLayerOffset, isLongDress);
    if (isSleeveless && style !== 'voxel') {
      const opened = openSleevelessArmholes(dressGeo, {
        shoulderX: m.shoulderX,
        shoulderY: m.shoulderY,
        armRadius: m.armRadius,
        hipY: 0,
        margin: 0.008,
      });
      if (opened !== dressGeo) {
        dressGeo.dispose();
        dressGeo = opened;
      }
    }

    const dressMesh = new THREE.SkinnedMesh(dressGeo, dressMat);
    dressMesh.name = 'Dress_Unified_Skinned';
    dressMesh.castShadow = true;
    dressMesh.receiveShadow = true;
    dressMesh.frustumCulled = false;
    dressMesh.bind(ctx.rig.skeleton, new THREE.Matrix4());
    dressMesh.userData.secondaryFlex = 0.48;
    dressMesh.userData.secondaryPivotY = m.hipY + m.torsoHeight * 0.36;
    dressMesh.userData.secondaryLength = m.torsoHeight * 0.36 + skirtLen;
    dressMesh.userData.secondaryMinY = m.hipY - skirtLen;
    dressGrp.add(dressMesh);

    // Subtle integrated dress waist ribbon / seam accent (only when no external belt is worn)
    if (config.accessories.belt === 'none' && style !== 'voxel') {
      const ribbonY = m.torsoHeight * 0.38;
      const ribbonRx = m.waistW + fitPad * 0.90 + 0.004;
      const ribbonRz = m.torsoDepth * (0.88 + (config.body.bodyFat ?? 0.25) * 0.16) + fitPad * 0.90 + 0.004;
      const ribbonGeo = createLoftGeometry(
        [
          { y: ribbonY - 0.018, rx: ribbonRx * 1.01, rz: ribbonRz * 1.01, squareness: 0.10 },
          { y: ribbonY + 0.018, rx: ribbonRx, rz: ribbonRz, squareness: 0.10 },
        ],
        getRadialSegments(style, poly, 20),
        true,
        true
      );
      ribbonGeo.translate(0, m.hipY, 0);
      applyTorsoSkinning(ribbonGeo, m.hipY, m.torsoHeight);
      const ribbonMesh = new THREE.SkinnedMesh(ribbonGeo, secMat);
      ribbonMesh.name = 'Dress_WaistRibbon';
      ribbonMesh.frustumCulled = false;
      ribbonMesh.bind(ctx.rig.skeleton, new THREE.Matrix4());
      ribbonMesh.userData.noOutline = true;
      dressGrp.add(ribbonMesh);
    }

    if (style !== 'voxel') {
      applyBodyFit(dressGrp, m, {
        config,
        torso: true,
        shoulders: isSleeveless,
        legs: true,
        margin: topLayerOffset,
      });
    }
    ctx.addOutline(dressGrp, config);
    captureSecondaryMotion(dressGrp);
    ctx.register('top', ctx.rig.root, dressGrp);
  } else {
    // === STANDARD TOP / OUTERWEAR / ARMOR / TUNIC BRANCH ===
    const torsoClothGrp = new THREE.Group();
    torsoClothGrp.name = 'Top_Torso';

    const outerGeo = createTorsoGeometry({
      style,
      polyDensity: poly,
      height: m.torsoHeight,
      chestW: m.chestW + Math.max(silhouette.chest, topLayerOffset),
      waistW: m.waistW + Math.max(silhouette.waist, topLayerOffset),
      hipW: m.hipW + Math.max(silhouette.hip, topLayerOffset),
      depth: m.torsoDepth + Math.max(silhouette.depth, topLayerOffset),
      neckRadius: neckR,
      musculature: config.body.musculature * (1 - top.fit * 0.45),
      bodyFat: config.body.bodyFat,
      torsoShape: config.body.torsoShape,
      gender: config.body.gender,
      age: config.body.age,
      isClothing: true,
      sleeveless: isSleeveless,
      hemFlare: isLong ? (isSkirtBottom ? 0.01 : silhouette.hemFlare) : silhouette.hemFlare,
      bottomExtend: isLong
        ? isSkirtBottom
          ? 0.01
          : silhouette.bottomExtend
        : isSkirtBottom
        ? 0
        : silhouette.bottomExtend,
    });

    let outerMeshGeo = outerGeo;

    if (isSleeveless && style !== 'voxel') {
      const opened = openSleevelessArmholes(outerMeshGeo, {
        shoulderX: m.shoulderX,
        shoulderY: m.shoulderY,
        armRadius: m.armRadius,
        hipY: m.hipY,
        margin: 0.008,
      });
      if (opened !== outerMeshGeo) {
        outerMeshGeo.dispose();
        outerMeshGeo = opened;
      }
      mainMat.side = THREE.DoubleSide;
    }

    if (top.tucked && style !== 'voxel') {
      const waistLimit = resolveTopWaistLimit(config, m);
      if (Number.isFinite(waistLimit)) {
        taperTorsoBelow(outerMeshGeo, m.torsoHeight * 0.18, waistLimit);
      }
    }

    if (isOpenFront && style !== 'voxel') {
      const openingScale =
        top.style === 'coat' ? 0.17 : top.style === 'vest' ? 0.13 : 0.15;
      const opened = openFrontTorso(outerMeshGeo, {
        height: m.torsoHeight,
        chestW: m.chestW,
        openingScale,
        neckY: m.torsoHeight * 1.012,
      });
      if (opened !== outerMeshGeo) {
        outerMeshGeo.dispose();
        outerMeshGeo = opened;
      }
      mainMat.side = THREE.DoubleSide;
    }

    const outerMat = isLong && style !== 'voxel' ? mainMat.clone() : mainMat;
    if (isLong && style !== 'voxel') {
      attachClothLegCollision(outerMat, createClothCollisionState(), m.hipY);
    }
    const outerMesh = new THREE.Mesh(outerMeshGeo, outerMat);
    outerMesh.name = 'Top_OuterTorso';
    if (isLong && style !== 'voxel') {
      outerMesh.userData.secondaryFlex = 0.55;
      outerMesh.userData.secondaryPivotY = m.hipY + m.torsoHeight * 0.45;
      outerMesh.userData.secondaryLength = m.torsoHeight * 0.55 + silhouette.bottomExtend;
      outerMesh.userData.secondaryMinY = m.hipY - silhouette.bottomExtend;
    }
    outerMesh.castShadow = true;
    outerMesh.receiveShadow = true;
    torsoClothGrp.add(outerMesh);

    // Subtle ribbed hem welt on casual tops (hoodies, sweaters, jerseys)
    if (!isLong && !isSkirtBottom && !isOpenFront && !top.tucked && style !== 'voxel') {
      const hemR = createLoftGeometry(
        [
          { y: -0.022, rx: m.hipW + fitPad + 0.008, rz: m.torsoDepth + fitPad + 0.005, squareness: 0.18 },
          { y: 0.030, rx: m.hipW + fitPad + 0.009, rz: m.torsoDepth + fitPad + 0.006, squareness: 0.18 },
        ],
        getRadialSegments(style, poly, 16),
        true,
        true
      );
      const hemMat =
        top.style === 'hoodie' || top.style === 'sweater' || top.style === 'sport_jersey'
          ? secMat
          : mainMat;
      const hem = new THREE.Mesh(hemR, hemMat);
      hem.castShadow = true;
      torsoClothGrp.add(hem);
    }

    // Tailored open-front jacket / coat / vest: inner shirt sits strictly on the `top` layer
    // (12 mm INSIDE the outerwear shell, 24 mm OUTSIDE skin), while lapels/buttons ride the outer shell!
    if (isOpenFront) {
      const innerOffset = GARMENT_LAYER_OFFSETS.top - 0.006; // 0.024 -> cleanly above skin, inside outerwear (0.042)
      const shirtBottomY = isSkirtBottom ? m.torsoHeight * 0.18 : m.torsoHeight * 0.04;
      const innerGeo = createTorsoGeometry({
        style,
        polyDensity: poly,
        height: m.torsoHeight,
        chestW: m.chestW + innerOffset,
        waistW: m.waistW + innerOffset,
        hipW: m.hipW + innerOffset,
        depth: m.torsoDepth + innerOffset,
        neckRadius: neckR,
        musculature: config.body.musculature * 0.7,
        bodyFat: config.body.bodyFat,
        torsoShape: config.body.torsoShape,
        gender: config.body.gender,
        age: config.body.age,
        isClothing: true,
        sleeveless: true,
        bottomExtend: 0,
      });
      const innerShirt = new THREE.Mesh(innerGeo, secMat);
      innerShirt.name = 'Top_InnerShirt';
      innerShirt.userData.noOutline = true;
      innerShirt.userData.innerLayer = true;
      innerShirt.castShadow = true;
      torsoClothGrp.add(innerShirt);

      const openingScale =
        top.style === 'coat' ? 0.17 : top.style === 'vest' ? 0.13 : 0.15;
      const lapelX = m.chestW * (openingScale + 0.03);
      for (const side of [-1, 1] as const) {
        const sx = side * lapelX;
        const trim = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(sx * 0.88, m.torsoHeight * 0.96, surfaceZFront(m.torsoHeight * 0.96, sx * 0.88, 0.012)),
              new THREE.Vector3(sx * 1.02, m.torsoHeight * 0.72, surfaceZFront(m.torsoHeight * 0.72, sx * 1.02, 0.016)),
              new THREE.Vector3(sx * 0.96, m.torsoHeight * 0.42, surfaceZFront(m.torsoHeight * 0.42, sx * 0.96, 0.014)),
              new THREE.Vector3(
                sx * 0.98,
                isLong && !isSkirtBottom ? -0.04 : shirtBottomY,
                surfaceZFront(Math.max(0.01, shirtBottomY), sx * 0.98, 0.014)
              ),
            ],
            0.024 * m.widthScale,
            0.020 * m.widthScale,
            style,
            poly,
            0.48
          ),
          top.style === 'jacket' ? mainMat : accentMat
        );
        trim.userData.noOutline = true;
        torsoClothGrp.add(trim);
      }

      const btnCount = isLong ? 3 : 2;
      for (let b = 0; b < btnCount; b++) {
        const by = m.torsoHeight * (0.28 + b * 0.18);
        const bx = lapelX * 1.15;
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 10), accentMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(bx, by, surfaceZFront(by, bx, 0.012));
        btn.userData.noOutline = true;
        torsoClothGrp.add(btn);
      }
    }

    // Overall bib & contoured shoulder straps sampled strictly outside TorsoRadialProfile
    if (top.style === 'overall_top') {
      const bibY = m.torsoHeight * 0.46;
      const bibZ = surfaceZFront(bibY, 0, 0.012);
      for (const side of [-1, 1] as const) {
        const sx = side * m.chestW * (style === 'voxel' ? 0.48 : 0.42);
        if (style === 'voxel') {
          const strapW = 0.046;
          const strapT = 0.022;
          const zFront = (m.torsoDepth + fitPad) * 0.98 + 0.014;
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
                new THREE.Vector3(sx, m.torsoHeight * 0.62, surfaceZFront(m.torsoHeight * 0.62, sx, 0.014)),
                new THREE.Vector3(sx * 1.02, m.torsoHeight * 0.82, surfaceZFront(m.torsoHeight * 0.82, sx, 0.014)),
                new THREE.Vector3(sx * 1.02, m.torsoHeight * 0.99, 0.008),
                new THREE.Vector3(sx * 0.95, m.torsoHeight * 0.78, surfaceZBack(m.torsoHeight * 0.78, sx, 0.014)),
                new THREE.Vector3(sx * 0.92, m.torsoHeight * 0.52, surfaceZBack(m.torsoHeight * 0.52, sx, 0.012)),
              ],
              0.024,
              0.022,
              style,
              poly,
              0.32
            ),
            secMat
          );
          torsoClothGrp.add(strap);
        }

        const clasp = new THREE.Mesh(createBeveledBox(0.030, 0.024, 0.014, 0.004, style), accentMat);
        clasp.position.set(sx, m.torsoHeight * 0.62, surfaceZFront(m.torsoHeight * 0.62, sx, 0.018));
        clasp.userData.noOutline = true;
        torsoClothGrp.add(clasp);
      }
      const bib = new THREE.Mesh(
        createBeveledBox(m.chestW * 0.96, m.torsoHeight * 0.34, 0.022, 0.007, style),
        secMat
      );
      bib.position.set(0, bibY, bibZ);
      torsoClothGrp.add(bib);
    }

    // Sculpted Fantasy Cuirass Breastplate anchored outside TorsoRadialProfile
    if (top.style === 'armor_chest') {
      const zMid = surfaceZFront(m.torsoHeight * 0.68, 0, 0.014);
      const zLow = surfaceZFront(m.torsoHeight * 0.34, 0, 0.010);
      const zTop = surfaceZFront(m.torsoHeight * 0.90, 0, 0.008);
      const plateGeo = createLoftGeometry(
        [
          { y: m.torsoHeight * 0.34, rx: m.waistW * 0.84, rz: 0.042, zOffset: zLow - 0.014, squareness: 0.42 },
          { y: m.torsoHeight * 0.68, rx: m.chestW * 0.94, rz: 0.058, zOffset: zMid - 0.012, squareness: 0.48 },
          { y: m.torsoHeight * 0.90, rx: m.chestW * 0.72, rz: 0.036, zOffset: zTop - 0.018, squareness: 0.35 },
        ],
        12,
        true,
        true
      );
      const plate = new THREE.Mesh(plateGeo, accentMat);
      plate.castShadow = true;
      torsoClothGrp.add(plate);

      const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), secMat);
      emblem.scale.set(1, 1.35, 0.42);
      emblem.position.set(0, m.torsoHeight * 0.68, zMid + 0.046);
      emblem.userData.noOutline = true;
      torsoClothGrp.add(emblem);
    }

    // Hoodie draped hood, drawstrings & kangaroo pouch anchored to real torso surface
    if (top.style === 'hoodie') {
      const hoodRing = new THREE.Mesh(new THREE.TorusGeometry(neckR * 1.48, 0.042 * m.widthScale, 10, 18), mainMat);
      hoodRing.rotation.x = Math.PI / 2 + 0.34;
      hoodRing.scale.set(1.14, 1.24, 0.95);
      hoodRing.position.set(0, m.torsoHeight * 0.97, -0.024 * m.widthScale);
      hoodRing.castShadow = true;
      torsoClothGrp.add(hoodRing);

      const backY1 = m.torsoHeight * 0.78;
      const backY2 = m.torsoHeight * 0.96;
      const hoodDrape = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: backY1, rx: m.chestW * 0.56, rz: 0.068 * m.widthScale, zOffset: surfaceZBack(backY1, 0, 0.030), squareness: 0.24 },
            { y: backY2, rx: m.chestW * 0.62, rz: 0.082 * m.widthScale, zOffset: surfaceZBack(backY2, 0, 0.032), squareness: 0.20 },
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
        const cx = side * 0.036 * m.widthScale;
        const cord = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(cx, m.torsoHeight * 0.94, surfaceZFront(m.torsoHeight * 0.94, cx, 0.008)),
              new THREE.Vector3(cx * 1.15, m.torsoHeight * 0.76, surfaceZFront(m.torsoHeight * 0.76, cx, 0.014)),
              new THREE.Vector3(cx * 1.05, m.torsoHeight * 0.58, surfaceZFront(m.torsoHeight * 0.58, cx, 0.014)),
            ],
            0.0075 * m.widthScale,
            0.006 * m.widthScale,
            style,
            poly,
            0.9
          ),
          accentMat
        );
        cord.userData.noOutline = true;
        torsoClothGrp.add(cord);
      }

      const pouchY = m.torsoHeight * 0.21;
      const pocket = new THREE.Mesh(
        createBeveledBox(
          m.waistW * 1.24,
          m.torsoHeight * 0.22,
          0.028 * m.widthScale,
          style === 'voxel' ? 0 : 0.012,
          style
        ),
        secMat
      );
      pocket.position.set(0, pouchY, surfaceZFront(pouchY, 0, 0.008));
      torsoClothGrp.add(pocket);
    }

    if (top.style === 'sport_jersey') {
      const band = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: m.torsoHeight * 0.56, rx: m.chestW + fitPad + 0.006, rz: m.torsoDepth + fitPad + 0.014, squareness: 0.22 },
            { y: m.torsoHeight * 0.70, rx: m.chestW + fitPad + 0.008, rz: m.torsoDepth + fitPad + 0.016, squareness: 0.22 },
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
      const garmentChestW = m.chestW + Math.max(silhouette.chest, topLayerOffset);
      const garmentDepth = m.torsoDepth + Math.max(silhouette.depth, topLayerOffset);
      const collarRx = Math.max(neckR * 1.28, garmentChestW * 0.31);
      const collarRz = Math.max(neckR * 1.20, garmentDepth * 0.48);
      const collarR = collarRx;
      const collarMat = top.style === 'shirt' || top.style === 'sweater' ? secMat : accentMat;
      const tube =
        style === 'voxel'
          ? top.style === 'sweater'
            ? 0.028
            : 0.019
          : (top.style === 'sweater' ? 0.014 : 0.008) * m.widthScale;
      const opening = style !== 'voxel' && isOpenFront ? Math.PI * 0.38 : 0;
      const collarGeometry = new THREE.TorusGeometry(
        collarR,
        tube,
        8,
        getRadialSegments(style, poly, 16),
        Math.PI * 2 - opening
      );
      if (opening > 0) collarGeometry.rotateZ(Math.PI / 2 + opening / 2);
      const collar = new THREE.Mesh(collarGeometry, collarMat);
      collar.name = 'Top_Collar';
      collar.scale.set(1, collarRz / collarRx, 1);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, m.torsoHeight * 1.005 + tube * 0.4, 0.002);
      torsoClothGrp.add(collar);

      if (top.style === 'shirt') {
        for (const side of [-1, 1] as const) {
          const wing = new THREE.Mesh(createBeveledBox(0.062 * m.widthScale, 0.038 * m.widthScale, 0.014, 0.004, style), secMat);
          wing.position.set(side * collarR * 0.6, m.torsoHeight * 0.96, collarRz * 0.88);
          wing.rotation.z = side * 0.34;
          wing.rotation.y = side * 0.42;
          torsoClothGrp.add(wing);
        }
      }
    }

    if (top.pocketDetail && top.style !== 'hoodie' && top.style !== 'armor_chest' && !isOpenFront) {
      const py = m.torsoHeight * 0.68;
      const px = m.chestW * 0.46;
      const pkt = new THREE.Mesh(
        createBeveledBox(0.050 * m.widthScale, 0.052 * m.widthScale, 0.012, 0.004, style),
        secMat
      );
      pkt.position.set(px, py, surfaceZFront(py, px, 0.012));
      pkt.rotation.y = 0.24;
      pkt.userData.noOutline = true;
      torsoClothGrp.add(pkt);
    }

    if (style === 'voxel') {
      ctx.addOutline(torsoClothGrp, config);
      ctx.register('top', ctx.rig.hips, torsoClothGrp);
    } else {
      const skinnedTorso = skinRigidGroup(torsoClothGrp, ctx.rig, BONE_INDEX.chest, ctx.rig.hips);
      const innerGroup = new THREE.Group();
      const outerGroup = new THREE.Group();
      for (const mesh of [...skinnedTorso.children]) {
        if (!(mesh instanceof THREE.SkinnedMesh)) continue;
        applyTorsoSkinning(mesh.geometry, m.hipY, m.torsoHeight);
        if (mesh.userData.innerLayer) innerGroup.add(mesh);
        else outerGroup.add(mesh);
      }
      // Fit inner shirt strictly to the inner layer (0.024) and outerwear to outerwear layer (0.042)
      // so the two layers NEVER interpenetrate across any body shape!
      if (innerGroup.children.length > 0) {
        applyBodyFit(innerGroup, m, {
          config,
          torso: true,
          shoulders: true,
          margin: GARMENT_LAYER_OFFSETS.top - 0.006,
        });
        for (const child of [...innerGroup.children]) skinnedTorso.add(child);
      }
      if (outerGroup.children.length > 0) {
        applyBodyFit(outerGroup, m, {
          config,
          torso: true,
          shoulders: true,
          margin: topLayerOffset,
        });
        for (const child of [...outerGroup.children]) skinnedTorso.add(child);
      }
      ctx.addOutline(skinnedTorso, config);
      captureSecondaryMotion(skinnedTorso);
      ctx.register('top', ctx.rig.root, skinnedTorso);
    }
  }

  // === SLEEVES (Shared by Standard Tops & Unified One-Piece Dresses!) ===
  if (sleeveFactor > 0.05) {
    const sPad = Math.max(0.014, topLayerOffset * 0.58) + top.fit * 0.012;
    const sleeveFitMargin = Math.max(0.010, topLayerOffset * 0.45);
    for (const side of [-1, 1] as const) {
      const upperBone = side > 0 ? ctx.rig.upperArmL : ctx.rig.upperArmR;
      const foreBone = side > 0 ? ctx.rig.forearmL : ctx.rig.forearmR;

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
          bodyFat: config.body.bodyFat,
          isSleeve: true,
          sleevePad: sPad,
          forearmFraction: forearmFrac,
        });
        applySleeveShoulderBlend(sleeveGeo, m, side);
        const sleeveMesh = new THREE.SkinnedMesh(sleeveGeo, mainMat);
        sleeveMesh.name = side > 0 ? 'Sleeve_L_Skinned' : 'Sleeve_R_Skinned';
        sleeveMesh.castShadow = true;
        sleeveMesh.receiveShadow = true;
        sleeveMesh.frustumCulled = false;
        sleeveMesh.bind(ctx.rig.skeleton, new THREE.Matrix4());
        sleeveGrp.add(sleeveMesh);
        applyBodyFit(sleeveGrp, m, {
          config,
          arms: true,
          shoulders: true,
          margin: sleeveFitMargin,
        });
        ctx.addOutline(sleeveGrp, config);
        ctx.register('top', ctx.rig.root, sleeveGrp);

        if (top.style === 'armor_chest') {
          const pGrp = new THREE.Group();
          const pGeo = new THREE.SphereGeometry(
            m.armRadius * 1.48 + sPad,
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
          ctx.addOutline(pGrp, config);
          ctx.register('top', upperBone, pGrp);
        }

        const cuffGrp = new THREE.Group();
        const cuffBotR = m.armRadius * 0.78 + sPad * 0.72 + 0.005;
        const cuffTopR = m.armRadius * 0.82 + sPad * 0.76 + 0.006;
        const cuff = new THREE.Mesh(
          createLoftGeometry(
            [
              { y: -fLen - 0.005, rx: cuffBotR, rz: cuffBotR * 0.98 },
              { y: -fLen + 0.034, rx: cuffTopR, rz: cuffTopR * 0.98 },
            ],
            getRadialSegments(style, poly, 12),
            true,
            true
          ),
          secMat
        );
        cuff.castShadow = true;
        cuffGrp.add(cuff);
        ctx.addOutline(cuffGrp, config);
        ctx.register('top', foreBone, cuffGrp);
      } else {
        const uGrp = new THREE.Group();
        const upperFrac = Math.min(0.96, Math.max(0.32, sleeveFactor * 1.85));
        const uLen = m.upperArmLen * upperFrac;
        const cuffR = m.armRadius * 0.96 + sPad * 0.94;
        const uGeo = createContinuousArmGeometry({
          style,
          polyDensity: poly,
          side,
          shoulderX: m.shoulderX,
          shoulderY: m.shoulderY,
          upperArmLen: m.upperArmLen,
          forearmLen: m.forearmLen,
          armRadius: m.armRadius,
          musculature: config.body.musculature * (1 - top.fit * 0.35),
          bodyFat: config.body.bodyFat,
          isSleeve: true,
          sleevePad: sPad,
          upperArmFraction: style === 'voxel' ? 1.0 : upperFrac,
          forearmFraction: 0.001,
        });
        applySleeveShoulderBlend(uGeo, m, side);
        const uMesh = new THREE.SkinnedMesh(uGeo, mainMat);
        uMesh.frustumCulled = false;
        uMesh.bind(ctx.rig.skeleton, new THREE.Matrix4());
        uMesh.castShadow = true;
        uMesh.receiveShadow = true;
        uGrp.add(uMesh);

        if (sleeveFactor <= 0.52 && style !== 'voxel') {
          const sHemGeo = new THREE.TorusGeometry(cuffR, 0.008 * m.widthScale, 6, 14);
          sHemGeo.rotateX(Math.PI / 2);
          sHemGeo.translate(side * m.shoulderX, m.shoulderY - uLen + 0.004, 0);
          applySleeveShoulderBlend(sHemGeo, m, side);
          const sHem = new THREE.SkinnedMesh(
            sHemGeo,
            top.style === 'sport_jersey' ? accentMat : mainMat
          );
          sHem.frustumCulled = false;
          sHem.bind(ctx.rig.skeleton, new THREE.Matrix4());
          uGrp.add(sHem);
        }

        if (style !== 'voxel') {
          applyBodyFit(uGrp, m, {
            config,
            arms: true,
            shoulders: true,
            margin: sleeveFitMargin,
          });
        }

        if (top.style === 'armor_chest') {
          const pGrp = new THREE.Group();
          const pGeo = new THREE.SphereGeometry(
            m.armRadius * 1.48 + sPad,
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
          ctx.addOutline(pGrp, config);
          ctx.register('top', upperBone, pGrp);
        }

        ctx.addOutline(uGrp, config);
        ctx.register('top', style === 'voxel' ? upperBone : ctx.rig.root, uGrp);

        if (sleeveFactor > 0.52) {
          const fGrp = new THREE.Group();
          const fLen = m.forearmLen * Math.min(0.95, (sleeveFactor - 0.5) * 1.98);
          const fGeo = createLimbSegmentGeometry({
            style,
            polyDensity: poly,
            length: fLen,
            topRadius: cuffR * 0.992,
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

          ctx.addOutline(fGrp, config);
          ctx.register('top', foreBone, fGrp);
        }
      }
    }
  }
}
