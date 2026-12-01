import * as THREE from 'three';
import { ModuleBuildContext } from './context';
import {
  getRadialSegments,
  createBeveledBox,
  createLoftGeometry,
  createLimbSegmentGeometry,
} from '../geometryHelpers';
import type { LoftRing } from '../geometryHelpers';
import { BONE_INDEX, createContinuousLegGeometry } from '../anatomy/skinWeights';
import { createGarmentTexture, createClothBumpTexture } from '../textureGenerator';
import { applySkinWeights, createRigidSkinnedMesh } from '../riggedGeometry';
import { attachClothLegCollision, createClothCollisionState } from '../garments/clothCollision';
import { resolveSkirtLength } from '../garments/fitting';
import { applyBodyFit, createTorsoRadialProfile, sampleTorsoSurfaceZ } from '../garments/bodyFit';
import {
  GARMENT_LAYER_OFFSETS,
  isOnePieceOutfit,
  resolveBottomLayerOffset,
  resolveTopLayerOffset,
  resolveWaistbandLimit,
} from '../garments/layers';

/** Pelvis cloth follows the thigh at its side walls, avoiding a floating hip shelf. */
function applyPelvisSkinning(geometry: THREE.BufferGeometry, hipY: number): void {
  applySkinWeights(geometry, (point) => {
    const side = point.x < 0 ? -1 : 1;
    const lower = 1 - THREE.MathUtils.smoothstep(point.y - hipY, -0.02, 0.13);
    const lateral = THREE.MathUtils.smoothstep(Math.abs(point.x), 0.02, 0.12);
    const leg = lower * lateral * 0.78;
    return {
      indices: [BONE_INDEX.hips, side > 0 ? BONE_INDEX.thighL : BONE_INDEX.thighR, 0, 0],
      weights: [1 - leg, leg, 0, 0],
    };
  });
}

export function buildBottom(ctx: ModuleBuildContext): void {
  const { config, wireframe } = ctx;
  ctx.clear('bottom');

  // When a unified one-piece outfit (dress or overalls) is active, top.ts builds
  // the complete seamless upper+lower mesh so there is ZERO waist seam split or colliding bottom!
  if (isOnePieceOutfit(config)) return;

  const m = ctx.metrics;
  const style = config.artStyle;
  const poly = config.materials.polyDensity;
  const bot = config.bottom;

  const fabricTex = createGarmentTexture({
    garment: bot,
    artStyle: style,
    resolution: config.materials.textureResolution,
    filter: config.materials.textureFilter,
    seamDetail: config.materials.seamDetail,
    handPainted: config.materials.handPaintedShading,
  });

  const mainMat = ctx.makeMat(
    {
      color: bot.primaryColor,
      map: fabricTex,
      bumpMap:
        config.materials.clothDetailStrength > 0.1 && style !== 'voxel'
          ? createClothBumpTexture(bot.pattern, bot.patternScale)
          : null,
      bumpScale: 0.01 * config.materials.clothDetailStrength,
      roughness: bot.materialRoughness,
      metalness: 0.03,
    },
    config,
    wireframe
  );

  const secMat = ctx.makeMat(
    {
      color: bot.secondaryColor,
      roughness: Math.min(1, bot.materialRoughness + 0.05),
      metalness: 0.04,
    },
    config,
    wireframe
  );

  const bottomLayerOffset = resolveBottomLayerOffset(config);
  const pad = Math.max(bottomLayerOffset, 0.016 + bot.volume * 0.018);
  const topFitPad = 0.016 + config.top.fit * 0.02;
  const isSkirt = bot.style === 'skirt_short' || bot.style === 'skirt_long';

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
        { y: -0.068, rx: m.hipW * 0.90 + pad * 0.68, rz: m.torsoDepth * 0.64 + pad * 0.52, zOffset: -0.004, squareness: 0.20 },
        { y: -0.03, rx: m.hipW * 0.98 + pad * 0.82, rz: m.torsoDepth * 0.90 + pad * 0.74, zOffset: -0.005, squareness: 0.18 },
        { y: m.torsoHeight * 0.03, rx: m.hipW * 0.95 + sharedPad * 0.45, rz: m.torsoDepth * 0.88 + sharedPad * 0.40, zOffset: -0.003, squareness: 0.16 },
        { y: m.torsoHeight * 0.14, rx: Math.min(m.hipW, m.waistW) * 0.94 + bottomLayerOffset * 0.5, rz: m.torsoDepth * 0.84 + bottomLayerOffset * 0.5, zOffset: -0.003, squareness: 0.14 },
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
  pelvisMesh.name = 'Bottom_Pelvis';
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvisGrp.add(pelvisMesh);

  // Waistband cleanly respects untucked top limit so it never pokes through an untucked shirt
  const waistSegs = getRadialSegments(style, poly, 16);
  const waistY = m.torsoHeight * 0.07;
  const waistLimit = resolveWaistbandLimit(config, m, m.hipY + waistY);
  const waistbaseR = (m.hipW + pad * 0.55) * 1.005;
  const waistbaseD = (m.torsoDepth + pad * 0.5) * 1.005;
  const waistScale = Math.min(1, waistLimit / Math.max(1e-5, waistbaseR));
  const waistR = waistbaseR * waistScale;
  const waistD = waistbaseD * waistScale;
  const waistband = new THREE.Mesh(
    createLoftGeometry(
      [
        { y: waistY - 0.032, rx: waistR, rz: waistD, squareness: 0.16 },
        { y: waistY + 0.032, rx: waistR * 0.995, rz: waistD * 0.995, squareness: 0.16 },
      ],
      waistSegs,
      true,
      true
    ),
    secMat
  );
  waistband.name = 'Bottom_Waistband';
  waistband.castShadow = true;
  pelvisGrp.add(waistband);

  // Add trouser fly placket & belt loops BEFORE skinning conversion (fixes dead-code bug!)
  if (!isSkirt && config.top.tucked) {
    const profile = createTorsoRadialProfile(config, m);
    const flyHeight = m.torsoHeight * 0.14;
    const flyY = waistY - flyHeight * 0.5;
    const fly = new THREE.Mesh(
      createBeveledBox(0.014 * m.widthScale, flyHeight, 0.010, 0.002, style),
      secMat
    );
    fly.position.set(0, flyY, sampleTorsoSurfaceZ(profile, m.hipY + flyY, 0, bottomLayerOffset + 0.004));
    fly.userData.noOutline = true;
    pelvisGrp.add(fly);

    for (const angle of [-0.55, 0.55, -2.15, 2.15] as const) {
      const rLoop = profile.radiusAt(m.hipY + waistY, angle) + bottomLayerOffset + 0.004;
      const loop = new THREE.Mesh(
        createBeveledBox(0.018 * m.widthScale, 0.062 * m.widthScale, 0.012, 0.002, style),
        secMat
      );
      loop.position.set(Math.sin(angle) * rLoop, waistY, Math.cos(angle) * rLoop);
      loop.rotation.y = angle;
      loop.userData.noOutline = true;
      pelvisGrp.add(loop);
    }
  }

  if (isSkirt) {
    const skirtLen = resolveSkirtLength(config, m);
    const flare = bot.style === 'skirt_long' ? 1.8 : 1.5;
    const segs = style === 'voxel' ? 4 : Math.max(24, getRadialSegments(style, poly, 24));
    const pleatCount = style === 'voxel' ? 0 : bot.style === 'skirt_short' ? 12 : 14;

    const skirtTopY = config.top.tucked ? m.torsoHeight * 0.22 : m.torsoHeight * 0.10;
    const skirtRings: LoftRing[] = [
      {
        y: -skirtLen,
        rx: (m.hipW + pad) * flare,
        rz: (m.torsoDepth + pad) * flare * 1.04,
        pleats: pleatCount,
        pleatAmp: 0.068,
        squareness: 0.06,
      },
      {
        y: -skirtLen * 0.56,
        rx: (m.hipW + pad) * THREE.MathUtils.lerp(1.06, flare, 0.58),
        rz: (m.torsoDepth + pad) * THREE.MathUtils.lerp(1.06, flare, 0.60),
        pleats: pleatCount,
        pleatAmp: 0.044,
        squareness: 0.08,
      },
      {
        y: -skirtLen * 0.16,
        rx: (m.hipW + pad) * (config.top.tucked ? 1.07 : 1.02),
        rz: (m.torsoDepth + pad) * (config.top.tucked ? 1.05 : 1.01),
        pleats: pleatCount,
        pleatAmp: config.top.tucked ? 0.022 : 0.012,
        squareness: 0.12,
      },
      {
        y: skirtTopY,
        rx: THREE.MathUtils.lerp(m.hipW, m.waistW, config.top.tucked ? 0.48 : 0.24) + pad * 0.85,
        rz: m.torsoDepth * 0.94 + pad * 0.85,
        squareness: 0.14,
      },
    ];
    if (!config.top.tucked) {
      const skipLimitY = m.torsoHeight * 0.04;
      for (const ring of skirtRings) {
        if (ring.y < skipLimitY) continue;
        const ringLimit = resolveWaistbandLimit(config, m, m.hipY + ring.y);
        const scale = Math.min(1, ringLimit / Math.max(1e-5, ring.rx));
        ring.rx *= scale;
        ring.rz *= scale;
      }
    }
    const skirtGeo = createLoftGeometry(skirtRings, segs, false, true, {
      axialSubdivisions: style === 'voxel' ? 0 : 2,
      smoothProfile: true,
    });
    const skirtMat = ctx.makeMat(
      {
        color: bot.primaryColor,
        map: fabricTex,
        roughness: bot.materialRoughness,
        side: THREE.DoubleSide,
      },
      config,
      wireframe
    );
    skirtGeo.translate(0, m.hipY, 0);
    applySkinWeights(skirtGeo, (point) => {
      const y = point.y - m.hipY;
      const topY = skirtTopY;
      const t = THREE.MathUtils.clamp((topY - y) / Math.max(0.01, topY + skirtLen), 0, 1);
      const side = point.x < 0 ? -1 : 1;
      const angle = Math.atan2(point.x, point.z);
      const sideWeight = Math.pow(Math.abs(Math.sin(angle)), 2);
      const thigh = THREE.MathUtils.smoothstep(t, 0.12, 0.86) * (0.12 + sideWeight * 0.38);
      const shin = THREE.MathUtils.smoothstep(t, 0.55, 1) * 0.04;
      return {
        indices: [BONE_INDEX.hips, side > 0 ? BONE_INDEX.thighL : BONE_INDEX.thighR, side > 0 ? BONE_INDEX.shinL : BONE_INDEX.shinR, 0],
        weights: [1 - thigh - shin, thigh, shin, 0],
      };
    });
    const skirtCollision = createClothCollisionState();
    attachClothLegCollision(skirtMat, skirtCollision, m.hipY);
    const skirt = new THREE.SkinnedMesh(skirtGeo, skirtMat);
    skirt.name = 'Skirt_Skinned';
    skirt.frustumCulled = false;
    skirt.bind(ctx.rig.skeleton, new THREE.Matrix4());
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    pelvisGrp.add(skirt);

    if (style !== 'voxel') {
      const trimRxBot = (m.hipW + pad) * flare * 1.012;
      const trimRzBot = (m.torsoDepth + pad) * flare * 1.052;
      const trimRxTop = (m.hipW + pad) * THREE.MathUtils.lerp(flare, THREE.MathUtils.lerp(1.06, flare, 0.58), 0.12) * 1.012;
      const trimRzTop = (m.torsoDepth + pad) * THREE.MathUtils.lerp(flare * 1.04, THREE.MathUtils.lerp(1.06, flare, 0.60), 0.12) * 1.012;
      const trimGeo = createLoftGeometry(
        [
          {
            y: -skirtLen + 0.004,
            rx: trimRxBot,
            rz: trimRzBot,
            pleats: pleatCount,
            pleatAmp: 0.068,
            squareness: 0.06,
          },
          {
            y: -skirtLen + 0.036,
            rx: trimRxTop,
            rz: trimRzTop,
            pleats: pleatCount,
            pleatAmp: 0.064,
            squareness: 0.06,
          },
        ],
        segs,
        false,
        false,
        { axialSubdivisions: 1, smoothProfile: true }
      );
      trimGeo.translate(0, m.hipY, 0);
      const trimMat = secMat.clone();
      trimMat.side = THREE.DoubleSide;
      attachClothLegCollision(trimMat, skirtCollision, m.hipY);
      applySkinWeights(trimGeo, (point) => {
        const y = point.y - m.hipY;
        const topY = skirtTopY;
        const t = THREE.MathUtils.clamp((topY - y) / Math.max(0.01, topY + skirtLen), 0, 1);
        const side = point.x < 0 ? -1 : 1;
        const angle = Math.atan2(point.x, point.z);
        const sideWeight = Math.pow(Math.abs(Math.sin(angle)), 2);
        const thigh = THREE.MathUtils.smoothstep(t, 0.12, 0.86) * (0.12 + sideWeight * 0.38);
        const shin = THREE.MathUtils.smoothstep(t, 0.55, 1) * 0.04;
        return {
          indices: [BONE_INDEX.hips, side > 0 ? BONE_INDEX.thighL : BONE_INDEX.thighR, side > 0 ? BONE_INDEX.shinL : BONE_INDEX.shinR, 0],
          weights: [1 - thigh - shin, thigh, shin, 0],
        };
      });
      const trim = new THREE.SkinnedMesh(trimGeo, trimMat);
      trim.name = 'Skirt_Trim';
      trim.userData.noOutline = true;
      trim.frustumCulled = false;
      trim.bind(ctx.rig.skeleton, new THREE.Matrix4());
      pelvisGrp.add(trim);
    }

    const pelvisSkin = new THREE.Group();
    pelvisSkin.name = 'Bottom_Skinned';
    for (const child of [...pelvisGrp.children]) {
      if (child instanceof THREE.SkinnedMesh) {
        pelvisSkin.add(child);
      } else if (child instanceof THREE.Mesh) {
        child.updateMatrix();
        const geometry = child.geometry.clone();
        geometry.applyMatrix4(child.matrix);
        geometry.translate(0, m.hipY, 0);
        applyPelvisSkinning(geometry, m.hipY);
        const skinned = createRigidSkinnedMesh(geometry, child.material, ctx.rig, ctx.rig.root, BONE_INDEX.hips);
        child.geometry.dispose();
        skinned.name = child.name;
        skinned.castShadow = child.castShadow;
        pelvisSkin.add(skinned);
      }
    }
    if (style !== 'voxel') {
      const torsoProfile = createTorsoRadialProfile(config, m);
      const maxInnerClearance = Math.max(0.008, Math.min(resolveTopLayerOffset(config) - 0.011, GARMENT_LAYER_OFFSETS.bottom - 0.003));
      for (const child of pelvisSkin.children) {
        const isSkirtPart = child.name === 'Skirt_Skinned' || !(child.name === 'Bottom_Waistband' || child.name === 'Bottom_Pelvis');
        applyBodyFit(child, m, {
          config,
          torso: true,
          legs: isSkirtPart,
          margin: child.name === 'Bottom_Waistband' && !config.top.tucked
            ? Math.min(bottomLayerOffset, 0.010)
            : bottomLayerOffset,
        });
        if (!config.top.tucked && child instanceof THREE.Mesh && (child.name === 'Bottom_Waistband' || child.name === 'Bottom_Pelvis' || child.name === 'Skirt_Skinned')) {
          const pos = child.geometry.attributes.position;
          let modified = false;
          for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            const clampStartY = child.name === 'Skirt_Skinned' ? m.hipY - 0.068 : m.hipY - 0.025;
            if (y < clampStartY) continue;
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const r = Math.hypot(x, z);
            if (r <= 1e-5) continue;
            const theta = Math.atan2(x, z);
            const clampedY = THREE.MathUtils.clamp(y, torsoProfile.yMin, torsoProfile.yMax);
            const perAngleLimit = torsoProfile.radiusAt(clampedY, theta) + maxInnerClearance;
            if (r > perAngleLimit) {
              const blend =
                child.name === 'Skirt_Skinned'
                  ? THREE.MathUtils.smoothstep(y, m.hipY - 0.068, m.hipY - 0.018)
                  : THREE.MathUtils.smoothstep(y, m.hipY - 0.030, m.hipY - 0.004);
              const targetR = THREE.MathUtils.lerp(r, perAngleLimit, blend);
              const s = targetR / r;
              pos.setX(i, x * s);
              pos.setZ(i, z * s);
              modified = true;
            }
          }
          if (modified) {
            pos.needsUpdate = true;
            child.geometry.computeVertexNormals();
          }
        }
      }
    }
    ctx.addOutline(pelvisSkin, config);
    ctx.register('bottom', style === 'voxel' ? ctx.rig.hips : ctx.rig.root, style === 'voxel' ? pelvisGrp : pelvisSkin);
    return;
  }

  if (style === 'voxel') {
    ctx.addOutline(pelvisGrp, config);
    ctx.register('bottom', ctx.rig.hips, pelvisGrp);
  } else {
    const pelvisSkin = new THREE.Group();
    pelvisSkin.name = 'Bottom_Skinned';
    for (const child of [...pelvisGrp.children]) {
      if (!(child instanceof THREE.Mesh)) continue;
      child.updateMatrix();
      const geometry = child.geometry.clone();
      geometry.applyMatrix4(child.matrix);
      geometry.translate(0, m.hipY, 0);
      applyPelvisSkinning(geometry, m.hipY);
      const skinned = createRigidSkinnedMesh(geometry, child.material, ctx.rig, ctx.rig.root, BONE_INDEX.hips);
      child.geometry.dispose();
      skinned.name = child.name;
      skinned.castShadow = child.castShadow;
      pelvisSkin.add(skinned);
    }
    const torsoProfile = createTorsoRadialProfile(config, m);
    const maxInnerClearance = Math.max(0.008, Math.min(resolveTopLayerOffset(config) - 0.011, GARMENT_LAYER_OFFSETS.bottom - 0.003));
    for (const child of pelvisSkin.children) {
      applyBodyFit(child, m, {
        config,
        torso: true,
        legs: false,
        margin: !config.top.tucked
          ? Math.min(bottomLayerOffset, 0.011)
          : bottomLayerOffset,
      });
      if (!config.top.tucked && child instanceof THREE.Mesh && (child.name === 'Bottom_Waistband' || child.name === 'Bottom_Pelvis')) {
        const pos = child.geometry.attributes.position;
        let modified = false;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          if (y < m.hipY - 0.030) continue;
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const r = Math.hypot(x, z);
          if (r <= 1e-5) continue;
          const theta = Math.atan2(x, z);
          const clampedY = THREE.MathUtils.clamp(y, torsoProfile.yMin, torsoProfile.yMax);
          const perAngleLimit = torsoProfile.radiusAt(clampedY, theta) + maxInnerClearance;
          if (r > perAngleLimit) {
            const blend = THREE.MathUtils.smoothstep(y, m.hipY - 0.030, m.hipY - 0.004);
            const targetR = THREE.MathUtils.lerp(r, perAngleLimit, blend);
            const s = targetR / r;
            pos.setX(i, x * s);
            pos.setZ(i, z * s);
            modified = true;
          }
        }
        if (modified) {
          pos.needsUpdate = true;
          child.geometry.computeVertexNormals();
        }
      }
    }
    ctx.addOutline(pelvisSkin, config);
    ctx.register('bottom', ctx.rig.root, pelvisSkin);
  }

  const isShorts = bot.style === 'shorts';
  const isBaggy = bot.style === 'joggers' || bot.style === 'cargo_pants';
  const legPad = pad * (isBaggy ? 1.18 : 0.94);
  const kneeR = m.legRadius * (isShorts ? 1.02 : 0.92) + legPad * 0.95;

  for (const side of [-1, 1] as const) {
    const thighBone = side > 0 ? ctx.rig.thighL : ctx.rig.thighR;
    const shinBone = side > 0 ? ctx.rig.shinL : ctx.rig.shinR;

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
        musculature: config.body.musculature,
        bodyFat: config.body.bodyFat,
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
      trouserMesh.bind(ctx.rig.skeleton, new THREE.Matrix4());
      trouserGrp.add(trouserMesh);
      applyBodyFit(trouserGrp, m, {
        config,
        legs: true,
        margin: bottomLayerOffset * 0.85,
      });
      ctx.addOutline(trouserGrp, config);
      ctx.register('bottom', ctx.rig.root, trouserGrp);

      if (bot.style === 'cargo_pants') {
        const cGrp = new THREE.Group();
        const cargoW = 0.026 * m.widthScale;
        const cargo = new THREE.Mesh(
          createBeveledBox(cargoW, 0.105 * m.heightScale, 0.082 * m.widthScale, 0.007, style),
          secMat
        );
        // Measure the EXACT outer thigh wall X from the fitted trouser geometry around mid-thigh
        // so cargo pockets NEVER float AND NEVER sink across any bodyFat/volume!
        const tPos = trouserGeo.attributes.position;
        const midYMin = m.hipY - m.thighLen * 0.56;
        const midYMax = m.hipY - m.thighLen * 0.40;
        let maxOuterX = m.hipOffsetX + m.legRadius * 1.04 + legPad * 0.85;
        for (let vi = 0; vi < tPos.count; vi++) {
          const vy = tPos.getY(vi);
          if (vy < midYMin || vy > midYMax) continue;
          const sx = tPos.getX(vi) * side;
          if (sx > maxOuterX) maxOuterX = sx;
        }
        const localOuterWallX = Math.max(m.legRadius * 0.85, maxOuterX - m.hipOffsetX);
        cargo.position.set(side * (localOuterWallX + cargoW * 0.26), -m.thighLen * 0.48, 0.004);
        cargo.castShadow = true;
        cGrp.add(cargo);
        ctx.addOutline(cGrp, config);
        ctx.register('bottom', thighBone, cGrp);
      }

      if (bot.cuffDetail) {
        const cuffGrp = new THREE.Group();
        const cuffR = m.legRadius * (bot.style === 'joggers' ? 0.72 : 0.80) + legPad * (bot.style === 'joggers' ? 0.62 : 0.70);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(cuffR, 0.012 * m.widthScale, 8, 16), secMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.set(0, -sLen + 0.008, 0);
        cuffGrp.add(cuff);
        ctx.addOutline(cuffGrp, config);
        ctx.register('bottom', shinBone, cuffGrp);
      }
    } else {
      const tGrp = new THREE.Group();
      const tLen = isShorts ? m.thighLen * (0.64 * bot.length) : m.thighLen * 1.01;
      const tGeo = createLimbSegmentGeometry({
        style,
        polyDensity: poly,
        length: tLen,
        topRadius: m.legRadius * 1.16 + legPad,
        midRadius: m.legRadius * (isBaggy ? 1.10 : 1.06) + legPad,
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
          createBeveledBox(0.026 * m.widthScale, 0.105 * m.heightScale, 0.082 * m.widthScale, style === 'voxel' ? 0 : 0.008, style),
          secMat
        );
        const thighWallX = m.legRadius * (0.98 + (config.body.bodyFat ?? 0.25) * 0.10) + legPad * 0.72;
        cargo.position.set(side * thighWallX, -m.thighLen * 0.48, 0.004);
        cargo.castShadow = true;
        tGrp.add(cargo);
      }

      ctx.addOutline(tGrp, config);
      ctx.register('bottom', thighBone, tGrp);

      if (!isShorts) {
        const sGrp = new THREE.Group();
        const sLen = m.shinLen * Math.min(0.97, 0.92 * bot.length);
        const sGeo = createLimbSegmentGeometry({
          style,
          polyDensity: poly,
          length: sLen,
          topRadius: kneeR * 0.992,
          midRadius: m.legRadius * (isBaggy ? 0.96 : 0.88) + legPad * 0.85,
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
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(cuffR, 0.012 * m.widthScale, 8, 16), secMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.set(0, -sLen + 0.008, 0);
          sGrp.add(cuff);
        }

        ctx.addOutline(sGrp, config);
        ctx.register('bottom', shinBone, sGrp);
      }
    }
  }
}
