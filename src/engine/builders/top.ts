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
import { createContinuousArmGeometry, createContinuousLegGeometry, applyLimbSkinWeights, BONE_INDEX } from '../anatomy/skinWeights';
import { applySkinWeights, applyTorsoSkinning, skinRigidGroup } from '../riggedGeometry';
import { attachClothLegCollision, createClothCollisionState } from '../garments/clothCollision';
import { captureSecondaryMotion } from '../secondaryMotion';
import {
  resolveTopSilhouette,
  resolveSkirtLength,
  openFrontTorso,
} from '../garments/fitting';
import {
  applyBodyFit,
  createRadialProfileFromGeometry,
  createTorsoRadialProfile,
  sampleTorsoSurfaceZ,
} from '../garments/bodyFit';
import {
  GARMENT_LAYER_OFFSETS,
  isOnePieceDress,
  isOnePieceOverall,
  isOuterwearTop,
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
  isLongDress: boolean,
  isSleeveless: boolean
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
      rx: chestRx * (isSleeveless ? 0.89 : 1.01),
      rz: chestRz,
      zOffset: 0.010,
      frontBulge: bustAmt * 0.52,
      bustSplit: bustAmt * 0.52,
      squareness: 0.10,
    },
    {
      y: m.torsoHeight * 0.85,
      rx: chestRx * (isSleeveless ? 0.74 : 0.89),
      rz: chestRz * (isSleeveless ? 0.81 : 0.84),
      zOffset: 0.003,
      squareness: 0.06,
    },
    {
      y: m.torsoHeight * 0.93,
      rx: THREE.MathUtils.lerp(chestRx * (isSleeveless ? 0.58 : 0.72), neckCollarRx, 0.38),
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
  const onePieceOverall = isOnePieceOverall(config);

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
  const silhouette = resolveTopSilhouette(config, m);
  const outerDepthOffset = Math.max(silhouette.depth, topLayerOffset);
  const torsoProfile = createTorsoRadialProfile(config, m);
  const surfaceZFront = (localY: number, x: number, extra = 0) =>
    sampleTorsoSurfaceZ(torsoProfile, m.hipY + localY, x, outerDepthOffset + extra, 'front');
  const surfaceZBack = (localY: number, x: number, extra = 0) =>
    sampleTorsoSurfaceZ(torsoProfile, m.hipY + localY, x, outerDepthOffset + extra, 'back');

  const fitPad = topLayerOffset + top.fit * 0.016;
  const isOpenFront = !onePieceDress && !onePieceOverall && (top.style === 'jacket' || top.style === 'coat' || top.style === 'vest');
  const isLong = !onePieceDress && !onePieceOverall && (top.style === 'coat' || top.style === 'tunic');
  const isSkirtBottom =
    !onePieceDress && !onePieceOverall && (config.bottom.style === 'skirt_short' || config.bottom.style === 'skirt_long');
  const sleeveFactor =
    top.style === 'tank' || top.style === 'vest'
      ? 0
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

    const dressGeo = createUnifiedDressGeometry(ctx, skirtLen, topLayerOffset, isLongDress, isSleeveless);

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

    if (style !== 'voxel') {
      applyBodyFit(dressGrp, m, {
        config,
        torso: true,
        shoulders: !isSleeveless,
        legs: true,
        margin: topLayerOffset,
      });
    }

    // Subtle integrated dress waist ribbon / seam accent (placed after bodyFit so it stays proudly outside the bodice!)
    if (config.accessories.belt === 'none' && style !== 'voxel') {
      const ribbonY = m.torsoHeight * 0.38;
      const ribbonRx = m.waistW + fitPad + 0.011;
      const ribbonRz = m.torsoDepth * (0.88 + (config.body.bodyFat ?? 0.25) * 0.16) + fitPad + 0.011;
      const ribbonGeo = createLoftGeometry(
        [
          { y: ribbonY - 0.016, rx: ribbonRx * 1.01, rz: ribbonRz * 1.01, squareness: 0.10 },
          { y: ribbonY + 0.016, rx: ribbonRx, rz: ribbonRz, squareness: 0.10 },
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

    ctx.addOutline(dressGrp, config);
    captureSecondaryMotion(dressGrp);
    ctx.register('top', ctx.rig.root, dressGrp);
  } else if (onePieceOverall) {
    // === UNIFIED ONE-PIECE OVERALLS BRANCH (Inner Shirt + Seamless Bib, Straps, Pelvis & Trouser Legs) ===
    const overallDenimMat = mainMat;
    const innerShirtMat = secMat;
    const overallTorsoGrp = new THREE.Group();
    overallTorsoGrp.name = 'Top_OnePieceOverall';

    // 1. Fitted inner shirt sitting cleanly on inner layer (tucked under denim bib & waist)
    const innerShirtOffset = GARMENT_LAYER_OFFSETS.topTucked + 0.004;
    const innerShirtGeo = createTorsoGeometry({
      style,
      polyDensity: poly,
      height: m.torsoHeight,
      chestW: m.chestW + innerShirtOffset,
      waistW: m.waistW + innerShirtOffset,
      hipW: m.hipW + innerShirtOffset,
      depth: m.torsoDepth + innerShirtOffset,
      neckRadius: neckR,
      musculature: config.body.musculature * 0.72,
      bodyFat: config.body.bodyFat,
      torsoShape: config.body.torsoShape,
      gender: config.body.gender,
      age: config.body.age,
      isClothing: true,
      sleeveless: isSleeveless,
      bottomExtend: 0,
    });
    const innerShirtMesh = new THREE.Mesh(innerShirtGeo, innerShirtMat);
    innerShirtMesh.name = 'Overall_InnerShirt';
    innerShirtMesh.userData.innerLayer = true;
    innerShirtMesh.castShadow = true;
    innerShirtMesh.receiveShadow = true;
    overallTorsoGrp.add(innerShirtMesh);

    if (top.collarDetail) {
      const collarRx = Math.max(neckR * 1.28, (m.chestW + innerShirtOffset) * 0.31);
      const collarRz = Math.max(neckR * 1.20, (m.torsoDepth + innerShirtOffset) * 0.48);
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(collarRx, 0.008 * m.widthScale, 8, getRadialSegments(style, poly, 16)),
        innerShirtMat
      );
      collar.scale.set(1, collarRz / collarRx, 1);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, m.torsoHeight * 1.004, 0.002);
      collar.userData.innerLayer = true;
      collar.userData.noOutline = true;
      overallTorsoGrp.add(collar);
    }

    // 2. Seamless denim waist/pelvis wrap rising smoothly to mid-waist (cleanly OUTSIDE inner shirt!)
    const denimPad = GARMENT_LAYER_OFFSETS.top + top.fit * 0.010;
    const pelvisRings: LoftRing[] = [
      { y: -0.072, rx: m.hipW * 0.94 + denimPad * 0.85, rz: m.torsoDepth * 0.78 + denimPad * 0.78, zOffset: -0.008, squareness: 0.20 },
      { y: -0.025, rx: m.hipW * 0.99 + denimPad * 0.92, rz: m.torsoDepth * 0.92 + denimPad * 0.86, zOffset: -0.004, squareness: 0.18 },
      { y: m.torsoHeight * 0.12, rx: m.hipW * 0.98 + denimPad * 0.88, rz: m.torsoDepth * 0.92 + denimPad * 0.84, zOffset: 0.002, squareness: 0.16 },
      { y: m.torsoHeight * 0.34, rx: m.waistW * 1.01 + denimPad * 0.88, rz: m.torsoDepth * 0.90 + denimPad * 0.84, zOffset: 0.003, squareness: 0.16 },
    ];
    const pelvisGeo =
      style === 'voxel'
        ? new THREE.BoxGeometry((m.hipW + denimPad) * 2.04, m.torsoHeight * 0.42, (m.torsoDepth + denimPad) * 2.02)
        : createLoftGeometry(pelvisRings, getRadialSegments(style, poly, 18), true, true, {
            axialSubdivisions: 1,
            smoothProfile: true,
            smoothUvSeam: true,
          });
    if (style === 'voxel') pelvisGeo.translate(0, m.torsoHeight * 0.15, 0);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, overallDenimMat);
    pelvisMesh.name = 'Overall_Unified_Pelvis';
    pelvisMesh.castShadow = true;
    pelvisMesh.receiveShadow = true;
    overallTorsoGrp.add(pelvisMesh);

    // 3. Sculpted front denim bib rising directly out of the waist into the chest + pocket + side brass buttons
    const bibBotY = m.torsoHeight * 0.32;
    const bibTopY = m.torsoHeight * 0.70;
    const bibMidY = (bibBotY + bibTopY) * 0.5;
    const bibZBot = surfaceZFront(bibBotY, 0, 0.006);
    const bibZTop = surfaceZFront(bibTopY, 0, 0.008);
    const bibZMid = Math.max(bibZBot, bibZTop, surfaceZFront(bibMidY, 0, 0.008));
    const bibGeo = createBeveledBox(
      m.chestW * 1.06,
      bibTopY - bibBotY + 0.025,
      0.024,
      style === 'voxel' ? 0 : 0.008,
      style
    );
    const bibMesh = new THREE.Mesh(bibGeo, overallDenimMat);
    bibMesh.name = 'Overall_Unified_Bib';
    bibMesh.position.set(0, bibMidY, bibZMid);
    bibMesh.rotation.x = Math.atan2(bibZBot - bibZTop, bibTopY - bibBotY) * 0.55;
    bibMesh.castShadow = true;
    overallTorsoGrp.add(bibMesh);

    // Front chest kangaroo pocket on bib
    if (top.pocketDetail) {
      const bibPocket = new THREE.Mesh(
        createBeveledBox(m.chestW * 0.58, (bibTopY - bibBotY) * 0.46, 0.014, style === 'voxel' ? 0 : 0.004, style),
        overallDenimMat
      );
      bibPocket.position.set(0, bibMidY + 0.005, bibZMid + 0.013);
      bibPocket.userData.noOutline = true;
      overallTorsoGrp.add(bibPocket);
    }

    // Contoured denim shoulder straps + brass clasps + hip side buttons
    for (const side of [-1, 1] as const) {
      const sx = side * m.chestW * (style === 'voxel' ? 0.48 : 0.42);
      if (style === 'voxel') {
        const strapW = 0.046;
        const strapT = 0.022;
        const zFront = (m.torsoDepth + denimPad) * 0.98 + 0.014;
        const frontBar = new THREE.Mesh(new THREE.BoxGeometry(strapW, m.torsoHeight * 0.36, strapT), overallDenimMat);
        frontBar.position.set(sx, m.torsoHeight * 0.84, zFront);
        overallTorsoGrp.add(frontBar);
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(strapW, strapT, zFront * 2 + strapT), overallDenimMat);
        topBar.position.set(sx, m.torsoHeight + 0.008, 0);
        overallTorsoGrp.add(topBar);
        const backBar = new THREE.Mesh(new THREE.BoxGeometry(strapW, m.torsoHeight * 0.68, strapT), overallDenimMat);
        backBar.position.set(sx, m.torsoHeight * 0.66, -zFront);
        overallTorsoGrp.add(backBar);
      } else {
        const strap = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(sx, bibTopY - 0.01, surfaceZFront(bibTopY, sx, 0.012)),
              new THREE.Vector3(sx * 1.02, m.torsoHeight * 0.85, surfaceZFront(m.torsoHeight * 0.85, sx, 0.012)),
              new THREE.Vector3(sx * 1.01, m.torsoHeight * 0.995, 0.006),
              new THREE.Vector3(sx * 0.94, m.torsoHeight * 0.76, surfaceZBack(m.torsoHeight * 0.76, sx, 0.012)),
              new THREE.Vector3(sx * 0.88, m.torsoHeight * 0.34, surfaceZBack(m.torsoHeight * 0.34, sx, 0.010)),
            ],
            0.025 * m.widthScale,
            0.022 * m.widthScale,
            style,
            poly,
            0.32
          ),
          overallDenimMat
        );
        strap.castShadow = true;
        overallTorsoGrp.add(strap);
      }

      // Brass overall strap buckle clasp
      const clasp = new THREE.Mesh(createBeveledBox(0.028, 0.022, 0.014, 0.004, style), accentMat);
      clasp.position.set(sx, bibTopY - 0.008, surfaceZFront(bibTopY, sx, 0.018));
      clasp.userData.noOutline = true;
      overallTorsoGrp.add(clasp);

      // Hip side brass button
      const hipBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10), accentMat);
      hipBtn.rotation.z = Math.PI / 2;
      hipBtn.position.set(side * (m.waistW + denimPad + 0.005), m.torsoHeight * 0.31, 0.015);
      hipBtn.userData.noOutline = true;
      overallTorsoGrp.add(hipBtn);
    }

    if (style === 'voxel') {
      ctx.addOutline(overallTorsoGrp, config);
      ctx.register('top', ctx.rig.hips, overallTorsoGrp);
    } else {
      const skinnedOverall = skinRigidGroup(overallTorsoGrp, ctx.rig, BONE_INDEX.chest, ctx.rig.hips);
      const innerGroup = new THREE.Group();
      const outerGroup = new THREE.Group();
      for (const mesh of [...skinnedOverall.children]) {
        if (!(mesh instanceof THREE.SkinnedMesh)) continue;
        if (mesh.name === 'Overall_Unified_Pelvis') {
          applySkinWeights(mesh.geometry, (point) => {
            const localY = point.y - m.hipY;
            if (localY > m.torsoHeight * 0.14) {
              const t = THREE.MathUtils.clamp(localY / Math.max(0.01, m.torsoHeight), 0, 1);
              const spine = THREE.MathUtils.smoothstep(t, 0.12, 0.45);
              return { indices: [BONE_INDEX.hips, BONE_INDEX.spine, 0, 0], weights: [1 - spine, spine, 0, 0] };
            }
            const side = point.x < 0 ? -1 : 1;
            const lower = 1 - THREE.MathUtils.smoothstep(localY, -0.02, 0.13);
            const lateral = THREE.MathUtils.smoothstep(Math.abs(point.x), 0.02, 0.12);
            const leg = lower * lateral * 0.76;
            return {
              indices: [BONE_INDEX.hips, side > 0 ? BONE_INDEX.thighL : BONE_INDEX.thighR, 0, 0],
              weights: [1 - leg, leg, 0, 0],
            };
          });
        } else {
          applyTorsoSkinning(mesh.geometry, m.hipY, m.torsoHeight);
        }
        if (mesh.userData.innerLayer) innerGroup.add(mesh);
        else outerGroup.add(mesh);
      }
      if (innerGroup.children.length > 0) {
        applyBodyFit(innerGroup, m, { config, torso: true, shoulders: true, margin: innerShirtOffset });
        for (const child of [...innerGroup.children]) skinnedOverall.add(child);
      }
      if (outerGroup.children.length > 0) {
        applyBodyFit(outerGroup, m, { config, torso: true, shoulders: true, margin: GARMENT_LAYER_OFFSETS.top });
        for (const child of [...outerGroup.children]) skinnedOverall.add(child);
      }
      ctx.addOutline(skinnedOverall, config);
      ctx.register('top', ctx.rig.root, skinnedOverall);
    }

    // 4. Unified continuous denim trouser legs matching overallDenimMat 100% seamlessly
    const legPad = Math.max(GARMENT_LAYER_OFFSETS.bottom, 0.018 + config.bottom.volume * 0.015);
    const shinFrac = Math.min(0.97, 0.92 * config.bottom.length);
    const sLen = m.shinLen * shinFrac;
    for (const side of [-1, 1] as const) {
      const shinBone = side > 0 ? ctx.rig.shinL : ctx.rig.shinR;
      if (style !== 'voxel') {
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
          musculature: config.body.musculature,
          bodyFat: config.body.bodyFat,
          isTrouser: true,
          trouserPad: legPad,
          isBaggy: false,
          isJoggers: false,
          shinFraction: shinFrac,
        });
        const legMesh = new THREE.SkinnedMesh(legGeo, overallDenimMat);
        legMesh.name = side > 0 ? 'Overall_Leg_L_Skinned' : 'Overall_Leg_R_Skinned';
        legMesh.castShadow = true;
        legMesh.receiveShadow = true;
        legMesh.frustumCulled = false;
        legMesh.bind(ctx.rig.skeleton, new THREE.Matrix4());
        legGrp.add(legMesh);
        applyBodyFit(legGrp, m, { config, legs: true, margin: GARMENT_LAYER_OFFSETS.bottom * 0.9 });
        ctx.addOutline(legGrp, config);
        ctx.register('top', ctx.rig.root, legGrp);

        if (config.bottom.cuffDetail) {
          const cuffGrp = new THREE.Group();
          const cuffR = m.legRadius * 0.80 + legPad * 0.70;
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(cuffR, 0.012 * m.widthScale, 8, 16), innerShirtMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.set(0, -sLen + 0.008, 0);
          cuffGrp.add(cuff);
          ctx.addOutline(cuffGrp, config);
          ctx.register('top', shinBone, cuffGrp);
        }
      } else {
        const thighBone = side > 0 ? ctx.rig.thighL : ctx.rig.thighR;
        const tGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: m.thighLen * 1.01,
          topRadius: m.legRadius * 1.14 + legPad,
          midRadius: m.legRadius * 1.06 + legPad,
          bottomRadius: m.legRadius * 0.92 + legPad * 0.95,
          muscleProfile: 'thigh',
          capTopHemisphere: true,
          capBottomHemisphere: true,
        });
        const tGrp = new THREE.Group();
        tGrp.add(new THREE.Mesh(tGeo, overallDenimMat));
        ctx.addOutline(tGrp, config);
        ctx.register('top', thighBone, tGrp);

        const sGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: sLen,
          topRadius: m.legRadius * 0.92 + legPad * 0.94,
          midRadius: m.legRadius * 0.88 + legPad * 0.85,
          bottomRadius: m.legRadius * 0.80 + legPad * 0.68,
          muscleProfile: 'shin',
          capTopHemisphere: true,
          capBottomHemisphere: false,
        });
        const sGrp = new THREE.Group();
        sGrp.add(new THREE.Mesh(sGeo, overallDenimMat));
        ctx.addOutline(sGrp, config);
        ctx.register('top', shinBone, sGrp);
      }
    }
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

    // Sample the EXACT sculpted outer garment shell so bands, pockets, ribbed hems,
    // lapels, and buttons sit millimeter-flush on every torsoShape, bodyFat, and bust!
    const outerProfile = createRadialProfileFromGeometry(outerGeo);
    const outerZFront = (localY: number, x: number, extra = 0) =>
      sampleTorsoSurfaceZ(outerProfile, localY, x, extra, 'front');
    const outerZBack = (localY: number, x: number, extra = 0) =>
      sampleTorsoSurfaceZ(outerProfile, localY, x, extra, 'back');

    let outerMeshGeo = outerGeo;

    if (isSleeveless && style !== 'voxel') {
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

    // Subtle conformed ribbed hem welt ONLY on knitwear/jerseys (never stiff hoops on t-shirts/tanks!)
    if (
      !isLong &&
      !isSkirtBottom &&
      !isOpenFront &&
      !top.tucked &&
      style !== 'voxel' &&
      (top.style === 'hoodie' || top.style === 'sweater' || top.style === 'sport_jersey')
    ) {
      const hemCols = Math.max(20, getRadialSegments(style, poly, 20));
      const hemRows = 2;
      const hemPos: number[] = [];
      const hemUvs: number[] = [];
      const hemIdx: number[] = [];
      const hemMinY = -0.012;
      const hemMaxY = 0.032;
      for (let r = 0; r <= hemRows; r++) {
        const v = r / hemRows;
        const ly = THREE.MathUtils.lerp(hemMinY, hemMaxY, v);
        const sampleY = Math.max(outerProfile.yMin, ly);
        for (let c = 0; c <= hemCols; c++) {
          const u = c / hemCols;
          const theta = u * Math.PI * 2;
          const surfR = outerProfile.radiusAt(sampleY, theta) + 0.006;
          hemPos.push(Math.sin(theta) * surfR, ly, Math.cos(theta) * surfR);
          hemUvs.push(u, v);
        }
      }
      const hStride = hemCols + 1;
      for (let r = 0; r < hemRows; r++) {
        for (let c = 0; c < hemCols; c++) {
          const a = r * hStride + c;
          const b = a + 1;
          const cIdx = (r + 1) * hStride + c;
          const d = cIdx + 1;
          hemIdx.push(a, cIdx, b, b, cIdx, d);
        }
      }
      const hemR = new THREE.BufferGeometry();
      hemR.setAttribute('position', new THREE.Float32BufferAttribute(hemPos, 3));
      hemR.setAttribute('uv', new THREE.Float32BufferAttribute(hemUvs, 2));
      hemR.setIndex(hemIdx);
      hemR.computeVertexNormals();
      const hemMat = secMat.clone();
      hemMat.side = THREE.DoubleSide;
      const hem = new THREE.Mesh(hemR, hemMat);
      hem.name = 'Top_RibbedHem';
      hem.userData.noOutline = true;
      hem.userData.trimOverlay = true;
      hem.castShadow = true;
      torsoClothGrp.add(hem);
    }

    // Tailored open-front jacket / coat / vest: inner shirt sits strictly on the `inner` layer
    // (16 mm INSIDE the outerwear shell, 20 mm OUTSIDE skin), while lapels/buttons ride the outer shell!
    if (isOpenFront) {
      const innerOffset = GARMENT_LAYER_OFFSETS.bottom + 0.002; // 0.020 -> cleanly above skin, inside outerwear (0.036)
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
      const hemCutY = -0.02;
      const neckCutY = m.torsoHeight * 1.012;
      const cutSpan = Math.max(0.001, neckCutY - hemCutY);
      const openingHalfAt = (ly: number) => {
        const ny = THREE.MathUtils.clamp((ly - hemCutY) / cutSpan, 0, 1);
        return m.chestW * openingScale * (0.78 + 0.36 * ny);
      };
      const lapelBotY = isLong && !isSkirtBottom ? -0.02 : shirtBottomY;
      for (const side of [-1, 1] as const) {
        const yStops = [0.95, 0.80, 0.65, 0.50, 0.34, 0.18];
        const pts: THREE.Vector3[] = yStops.map((fy) => {
          const ly = m.torsoHeight * fy;
          const lx = side * openingHalfAt(ly);
          return new THREE.Vector3(lx, ly, outerZFront(ly, lx, 0.004));
        });
        const botLx = side * openingHalfAt(Math.max(0.01, lapelBotY));
        pts.push(
          new THREE.Vector3(
            botLx,
            lapelBotY,
            outerZFront(Math.max(0.01, lapelBotY), botLx, 0.004)
          )
        );
        const trim = new THREE.Mesh(
          createHairLockGeometry(
            pts,
            0.020 * m.widthScale,
            0.017 * m.widthScale,
            style,
            poly,
            0.40
          ),
          top.style === 'jacket' ? mainMat : accentMat
        );
        trim.userData.noOutline = true;
        torsoClothGrp.add(trim);
      }

      const btnCount = isLong ? 3 : 2;
      for (let b = 0; b < btnCount; b++) {
        const by = m.torsoHeight * (0.28 + b * 0.18);
        const bx = openingHalfAt(by) + 0.018 * m.widthScale;
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 10), accentMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(bx, by, outerZFront(by, bx, 0.005));
        btn.userData.noOutline = true;
        torsoClothGrp.add(btn);
      }
    }

    // Sculpted Fantasy Cuirass Breastplate anchored outside TorsoRadialProfile
    if (top.style === 'armor_chest') {
      const zMid = outerZFront(m.torsoHeight * 0.68, 0, 0.014);
      const zLow = outerZFront(m.torsoHeight * 0.34, 0, 0.010);
      const zTop = outerZFront(m.torsoHeight * 0.90, 0, 0.008);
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
            { y: backY1, rx: m.chestW * 0.56, rz: 0.068 * m.widthScale, zOffset: outerZBack(backY1, 0, 0.024), squareness: 0.24 },
            { y: backY2, rx: m.chestW * 0.62, rz: 0.082 * m.widthScale, zOffset: outerZBack(backY2, 0, 0.026), squareness: 0.20 },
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
              new THREE.Vector3(cx, m.torsoHeight * 0.94, outerZFront(m.torsoHeight * 0.94, cx, 0.006)),
              new THREE.Vector3(cx * 1.15, m.torsoHeight * 0.76, outerZFront(m.torsoHeight * 0.76, cx, 0.008)),
              new THREE.Vector3(cx * 1.05, m.torsoHeight * 0.58, outerZFront(m.torsoHeight * 0.58, cx, 0.008)),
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
      const pouchZ = outerZFront(pouchY, 0, 0.005);
      const pouchZBot = outerZFront(pouchY - 0.04, 0, 0.005);
      const pouchZTop = outerZFront(pouchY + 0.04, 0, 0.005);
      const pocket = new THREE.Mesh(
        createBeveledBox(
          m.waistW * 1.20,
          m.torsoHeight * 0.21,
          0.022 * m.widthScale,
          style === 'voxel' ? 0 : 0.010,
          style
        ),
        secMat
      );
      pocket.position.set(0, pouchY, pouchZ);
      pocket.rotation.x = Math.atan2(pouchZTop - pouchZBot, 0.08) * 0.85;
      pocket.userData.noOutline = true;
      torsoClothGrp.add(pocket);
    }

    if (top.style === 'sport_jersey') {
      const bandCols = Math.max(24, getRadialSegments(style, poly, 24));
      const bandRows = 4;
      const bandPos: number[] = [];
      const bandUvs: number[] = [];
      const bandIdx: number[] = [];
      for (let r = 0; r <= bandRows; r++) {
        const v = r / bandRows;
        const localY = m.torsoHeight * THREE.MathUtils.lerp(0.54, 0.68, v);
        for (let c = 0; c <= bandCols; c++) {
          const u = c / bandCols;
          const theta = u * Math.PI * 2;
          const surfR = outerProfile.radiusAt(localY, theta) + 0.009;
          bandPos.push(Math.sin(theta) * surfR, localY, Math.cos(theta) * surfR);
          bandUvs.push(u, v);
        }
      }
      const bStride = bandCols + 1;
      for (let r = 0; r < bandRows; r++) {
        for (let c = 0; c < bandCols; c++) {
          const a = r * bStride + c;
          const b = a + 1;
          const cIdx = (r + 1) * bStride + c;
          const d = cIdx + 1;
          bandIdx.push(a, cIdx, b, b, cIdx, d);
        }
      }
      const bandGeo = new THREE.BufferGeometry();
      bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(bandPos, 3));
      bandGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bandUvs, 2));
      bandGeo.setIndex(bandIdx);
      bandGeo.computeVertexNormals();
      const bandMat = accentMat.clone();
      bandMat.side = THREE.DoubleSide;
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.name = 'SportJersey_Band';
      band.userData.noOutline = true;
      band.userData.trimOverlay = true;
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
      const px = m.chestW * 0.42;
      const pz = outerZFront(py, px, 0.0055);
      const pzLeft = outerZFront(py, px - 0.022, 0.0055);
      const pzRight = outerZFront(py, px + 0.022, 0.0055);
      const pzBot = outerZFront(py - 0.025, px, 0.0055);
      const pzTop = outerZFront(py + 0.025, px, 0.0055);
      const pkt = new THREE.Mesh(
        createBeveledBox(0.048 * m.widthScale, 0.050 * m.widthScale, 0.012, 0.003, style),
        secMat
      );
      pkt.position.set(px, py, pz);
      pkt.rotation.y = Math.atan2(pzLeft - pzRight, 0.044);
      pkt.rotation.x = Math.atan2(pzTop - pzBot, 0.050);
      pkt.userData.noOutline = true;
      pkt.userData.trimOverlay = true;
      torsoClothGrp.add(pkt);
    }

    if (style === 'voxel') {
      ctx.addOutline(torsoClothGrp, config);
      ctx.register('top', ctx.rig.hips, torsoClothGrp);
    } else {
      const skinnedTorso = skinRigidGroup(torsoClothGrp, ctx.rig, BONE_INDEX.chest, ctx.rig.hips);
      const innerGroup = new THREE.Group();
      const outerGroup = new THREE.Group();
      const trimGroup = new THREE.Group();
      for (const mesh of [...skinnedTorso.children]) {
        if (!(mesh instanceof THREE.SkinnedMesh)) continue;
        applyTorsoSkinning(mesh.geometry, m.hipY, m.torsoHeight);
        if (mesh.userData.innerLayer) innerGroup.add(mesh);
        else if (mesh.userData.trimOverlay) trimGroup.add(mesh);
        else outerGroup.add(mesh);
      }
      // Fit inner shirt strictly to the inner layer (0.021) and outerwear to outerwear layer
      // so the two layers NEVER interpenetrate across any body shape!
      if (innerGroup.children.length > 0) {
        applyBodyFit(innerGroup, m, {
          config,
          torso: true,
          shoulders: false,
          margin: GARMENT_LAYER_OFFSETS.bottom + 0.002,
        });
        for (const child of [...innerGroup.children]) skinnedTorso.add(child);
      }
      if (outerGroup.children.length > 0) {
        applyBodyFit(outerGroup, m, {
          config,
          torso: true,
          shoulders: !isSleeveless,
          margin: topLayerOffset,
        });
        for (const child of [...outerGroup.children]) skinnedTorso.add(child);
      }
      if (trimGroup.children.length > 0) {
        applyBodyFit(trimGroup, m, {
          config,
          torso: true,
          shoulders: false,
          margin: outerDepthOffset + 0.008,
          relax: false,
        });
        for (const child of [...trimGroup.children]) skinnedTorso.add(child);
      }
      ctx.addOutline(skinnedTorso, config);
      captureSecondaryMotion(skinnedTorso);
      ctx.register('top', ctx.rig.root, skinnedTorso);
    }
  }

  // === SLEEVES (Shared by Standard Tops, Unified Dresses & Inner Shirt of Overalls!) ===
  if (sleeveFactor > 0.05) {
    const isOuterwear = isOuterwearTop(top.style);
    const fatTighten = 1 - THREE.MathUtils.clamp(config.body.bodyFat ?? 0.25, 0, 1) * 0.28;
    // Tailored sleeve cap volume: prevents puffy/inflated shoulders on jackets & coats while keeping full clearance
    const baseSleevePad = isOuterwear
      ? 0.015 * fatTighten
      : onePieceOverall
      ? 0.012 * fatTighten
      : Math.min(0.016, Math.max(0.012, topLayerOffset * 0.50)) * fatTighten;
    const sPad = baseSleevePad + top.fit * (isOuterwear ? 0.007 : 0.010);
    const sleeveFitMargin = isOuterwear ? 0.011 : Math.max(0.010, topLayerOffset * 0.42);
    const sleeveMat = onePieceOverall ? secMat : mainMat;
    const sleeveCuffMat = onePieceOverall ? secMat : secMat;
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
        const sleeveMesh = new THREE.SkinnedMesh(sleeveGeo, sleeveMat);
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
        const uMesh = new THREE.SkinnedMesh(uGeo, sleeveMat);
        uMesh.frustumCulled = false;
        uMesh.bind(ctx.rig.skeleton, new THREE.Matrix4());
        uMesh.castShadow = true;
        uMesh.receiveShadow = true;
        uGrp.add(uMesh);

        if (style !== 'voxel') {
          applyBodyFit(uGrp, m, {
            config,
            arms: true,
            shoulders: true,
            margin: sleeveFitMargin,
          });
        }

        if (sleeveFactor <= 0.52 && style !== 'voxel') {
          const fatArm = THREE.MathUtils.clamp(config.body.bodyFat ?? 0.25, 0, 1);
          const hemRadius = (m.armRadius * (0.98 + fatArm * 0.14) + sPad * 0.96) * 1.03;
          const sHemGeo = new THREE.TorusGeometry(hemRadius, 0.009 * m.widthScale, 6, 16);
          sHemGeo.rotateX(Math.PI / 2);
          sHemGeo.translate(side * m.shoulderX, m.shoulderY - uLen - 0.001, 0);
          applySleeveShoulderBlend(sHemGeo, m, side);
          const sHem = new THREE.SkinnedMesh(
            sHemGeo,
            top.style === 'sport_jersey' ? accentMat : sleeveCuffMat
          );
          sHem.userData.noOutline = true;
          sHem.frustumCulled = false;
          sHem.bind(ctx.rig.skeleton, new THREE.Matrix4());
          uGrp.add(sHem);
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
          const fMesh = new THREE.Mesh(fGeo, sleeveMat);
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
