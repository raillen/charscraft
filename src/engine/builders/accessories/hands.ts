import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { createLoftGeometry, createHandGroup, createBeveledBox } from '../../geometryHelpers';
import { createArticulatedGlove } from '../../geometry/articulatedHand';
import { isOnePieceOverall, isOuterwearTop, resolveTopLayerOffset } from '../../garments/layers';
import { shiftHex } from '../../colorUtils';
import { CharacterConfig } from '../../../types/character';
import { BodyMetrics } from '../../anatomy/bodyMetrics';

interface ForearmSleeveEnvelope {
  hasForearmSleeve: boolean;
  /** Lowest forearm-local Y reached by the sleeve cuff (negative). */
  cuffBottomY: number;
  /** Outer radius of the sleeve cuff on the forearm. */
  cuffOuterR: number;
  /** Outer radius of the mid-forearm sleeve. */
  midSleeveR: number;
}

/**
 * Mirrors top.ts sleeve math so wrist/forearm accessories (watch, bracelets,
 * bracers) never get buried inside long sleeves or jacket cuffs.
 */
function resolveForearmSleeveEnvelope(config: CharacterConfig, m: BodyMetrics): ForearmSleeveEnvelope {
  const top = config.top;
  const sleeveless = config.rig.showBaseMesh || top.style === 'tank' || top.style === 'vest';
  const sleeveFactor = sleeveless ? 0 : top.sleeveLength;

  if (sleeveFactor <= 0.52) {
    return {
      hasForearmSleeve: false,
      cuffBottomY: 0,
      cuffOuterR: m.armRadius * 0.66,
      midSleeveR: m.armRadius * 0.8,
    };
  }

  const isOuterwear = isOuterwearTop(top.style);
  const onePieceOverall = isOnePieceOverall(config);
  const topLayerOffset = resolveTopLayerOffset(config);
  const fatTighten = 1 - THREE.MathUtils.clamp(config.body.bodyFat ?? 0.25, 0, 1) * 0.28;
  const baseSleevePad = isOuterwear
    ? 0.015 * fatTighten
    : onePieceOverall
      ? 0.012 * fatTighten
      : Math.min(0.016, Math.max(0.012, topLayerOffset * 0.5)) * fatTighten;
  const sPad = baseSleevePad + top.fit * (isOuterwear ? 0.007 : 0.01);
  const forearmFrac = Math.min(0.95, (sleeveFactor - 0.5) * 1.98);
  const fLen = m.forearmLen * forearmFrac;
  const cuffOuterR = m.armRadius * 0.82 + sPad * 0.76 + 0.007;
  const midSleeveR = m.armRadius * 0.88 + sPad * 0.85 + 0.007;

  return {
    hasForearmSleeve: true,
    cuffBottomY: -fLen - 0.005,
    cuffOuterR,
    midSleeveR,
  };
}

export function buildHands(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const m = ctx.metrics;
  const style = ctx.style;
  const acc = config.accessories;
  const goldMetalMat = ctx.goldMetalMat;

  if (acc.hands === 'none') return;

  const wristR = m.armRadius * 0.66;
  const wScale = m.widthScale;
  const hScale = m.heightScale;
  const isMetallic = acc.hands === 'bracelets';
  const isBracers = acc.hands === 'bracers';
  const sleeveEnv = resolveForearmSleeveEnvelope(config, m);

  const handMat = ctx.makeMat(
    {
      color: acc.handsColor,
      roughness: isMetallic ? 0.24 : isBracers ? 0.44 : 0.6,
      metalness: isMetallic ? 0.82 : isBracers ? 0.38 : 0.08,
    },
    config,
    wireframe
  );
  const handTrim = ctx.makeMat(
    {
      color: shiftHex(acc.handsColor, -0.18),
      roughness: isBracers ? 0.34 : 0.56,
      metalness: isBracers ? 0.62 : 0.12,
    },
    config,
    wireframe
  );
  const handAccent = ctx.makeMat(
    { color: shiftHex(acc.handsColor, 0.22), roughness: 0.34, metalness: 0.4 },
    config,
    wireframe
  );

  if (acc.hands === 'gloves' || acc.hands === 'fingerless') {
    const isFingerless = acc.hands === 'fingerless';

    for (const side of [-1, 1] as const) {
      const handBone = side > 0 ? ctx.rig.handL : ctx.rig.handR;

      if (style === 'voxel') {
        const voxelGrp = isFingerless
          ? new THREE.Group()
          : createHandGroup(m.handSize * 1.07, wristR * 1.08, side, style, handMat);
        if (isFingerless) {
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
          voxelGrp.add(wrap);
        }
        ctx.addOutline(voxelGrp, config, 0.7);
        ctx.register(handBone, voxelGrp);
        continue;
      }

      // Articulated skinned glove conforming cleanly to articulated fingers & palm
      const gloveGrp = new THREE.Group();
      gloveGrp.name = isFingerless ? `FingerlessGlove_${side > 0 ? 'L' : 'R'}` : `Glove_${side > 0 ? 'L' : 'R'}`;
      const mesh = new THREE.SkinnedMesh(createArticulatedGlove(m, side, isFingerless), handMat);
      mesh.name = `${gloveGrp.name}_Skinned`;
      mesh.bind(ctx.rig.skeleton, new THREE.Matrix4());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      gloveGrp.add(mesh);
      ctx.addOutline(gloveGrp, config, 0.65);
      ctx.register(ctx.rig.root, gloveGrp);

      // Tailored sculpted wrist cuff + strap clasp
      const cuffGrp = new THREE.Group();
      const cuffH = (isFingerless ? 0.032 : 0.044) * wScale;
      const cuffTopExpand =
        sleeveEnv.hasForearmSleeve && sleeveEnv.cuffBottomY <= -m.forearmLen * 0.85
          ? Math.max(wristR * 1.18, sleeveEnv.cuffOuterR + 0.003)
          : wristR * (isFingerless ? 1.12 : 1.19);
      const cuffGeo = createLoftGeometry(
        [
          { y: -0.004, rx: wristR * 1.09, rz: wristR * 1.02 },
          { y: cuffH * 0.55, rx: Math.max(wristR * 1.15, cuffTopExpand * 0.98), rz: Math.max(wristR * 1.08, cuffTopExpand * 0.94) },
          { y: cuffH, rx: cuffTopExpand, rz: cuffTopExpand * 0.96 },
        ],
        14,
        true,
        true
      );
      const cuff = new THREE.Mesh(cuffGeo, handTrim);
      cuff.position.set(0, 0.008 * wScale, 0);
      cuffGrp.add(cuff);

      const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * wScale, 0.008 * wScale, 0.008 * wScale, 8), goldMetalMat);
      snap.rotation.z = Math.PI / 2;
      snap.position.set(side * Math.max(wristR * 1.16, cuffTopExpand * 0.99), cuffH * 0.58, 0);
      snap.userData.noOutline = true;
      cuffGrp.add(snap);

      ctx.addOutline(cuffGrp, config, 0.72);
      ctx.register(handBone, cuffGrp);
    }
  } else if (acc.hands === 'watch') {
    const wGrp = new THREE.Group();
    wGrp.name = 'WristWatch';
    // Sit neatly on wrist; if a long sleeve covers the wrist, fit outside cuff radius so watch is never buried
    const defaultWatchY = -m.forearmLen + 0.04 * hScale;
    const sleeveCoversWatch = sleeveEnv.hasForearmSleeve && sleeveEnv.cuffBottomY <= defaultWatchY + 0.012 * hScale;
    const watchY = sleeveCoversWatch ? -m.forearmLen + 0.032 * hScale : defaultWatchY;
    const effWristR = sleeveCoversWatch
      ? Math.max(wristR, sleeveEnv.cuffOuterR + 0.003)
      : wristR;

    const strap = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -0.013 * wScale, rx: effWristR * 1.06, rz: effWristR * 1.02 },
          { y: 0, rx: effWristR * 1.09, rz: effWristR * 1.05 },
          { y: 0.013 * wScale, rx: effWristR * 1.06, rz: effWristR * 1.02 },
        ],
        16,
        true,
        true
      ),
      handMat
    );
    strap.position.set(0, watchY, 0);
    wGrp.add(strap);

    // Sculpted watch case housing on outer dorsal wrist (+X on left arm in anatomical neutral)
    const caseGrp = new THREE.Group();
    caseGrp.position.set(effWristR * 1.09, watchY, 0);
    caseGrp.rotation.y = Math.PI / 2;

    const caseBody = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * wScale, 0.023 * wScale, 0.013 * wScale, 16), goldMetalMat);
    caseBody.rotation.x = Math.PI / 2;
    caseGrp.add(caseBody);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.022 * wScale, 0.0038 * wScale, 6, 16), handTrim);
    bezel.position.set(0, 0, 0.006 * wScale);
    caseGrp.add(bezel);

    const dial = new THREE.Mesh(
      new THREE.CircleGeometry(0.019 * wScale, 16),
      ctx.makeMat({ color: '#F8FAFC', roughness: 0.2 }, config, wireframe)
    );
    dial.position.set(0, 0, 0.0072 * wScale);
    dial.userData.noOutline = true;
    caseGrp.add(dial);

    const handMatDark = ctx.makeMat({ color: '#0F172A', roughness: 0.3 }, config, wireframe);
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.0024 * wScale, 0.013 * wScale, 0.002 * wScale), handMatDark);
    minHand.position.set(0.002 * wScale, 0.004 * wScale, 0.0085 * wScale);
    minHand.rotation.z = -0.5;
    minHand.userData.noOutline = true;
    caseGrp.add(minHand);

    const hrHand = new THREE.Mesh(new THREE.BoxGeometry(0.0028 * wScale, 0.009 * wScale, 0.002 * wScale), handMatDark);
    hrHand.position.set(-0.002 * wScale, 0.001 * wScale, 0.0085 * wScale);
    hrHand.rotation.z = 1.1;
    hrHand.userData.noOutline = true;
    caseGrp.add(hrHand);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.004 * wScale, 0.004 * wScale, 0.007 * wScale, 8), goldMetalMat);
    crown.rotation.z = Math.PI / 2;
    crown.position.set(0.026 * wScale, 0, 0);
    crown.userData.noOutline = true;
    caseGrp.add(crown);

    wGrp.add(caseGrp);
    ctx.addOutline(wGrp, config, 0.7);
    ctx.register(ctx.rig.forearmL, wGrp);
  } else if (acc.hands === 'bracelets') {
    const baseY = -m.forearmLen + 0.032 * hScale;
    const sleeveCoversWrist = sleeveEnv.hasForearmSleeve && sleeveEnv.cuffBottomY <= baseY + 0.038 * hScale;
    const effWristR = sleeveCoversWrist
      ? Math.max(wristR, sleeveEnv.cuffOuterR + 0.004)
      : wristR;

    for (const side of [-1, 1] as const) {
      const foreBone = side > 0 ? ctx.rig.forearmL : ctx.rig.forearmR;
      const bGrp = new THREE.Group();
      bGrp.name = `Bracelets_${side > 0 ? 'L' : 'R'}`;

      // 1. Wide sculpted metallic cuff bangle
      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(effWristR * 1.1, 0.0085 * wScale, 8, 18),
        handMat
      );
      cuff.rotation.x = Math.PI / 2 + 0.08;
      cuff.position.set(0, baseY, 0);
      bGrp.add(cuff);

      // 2. Slim gold accent ring tilted slightly
      const goldRing = new THREE.Mesh(
        new THREE.TorusGeometry(effWristR * 1.13, 0.0055 * wScale, 8, 18),
        goldMetalMat
      );
      goldRing.rotation.x = Math.PI / 2 - 0.1;
      goldRing.position.set(0, baseY + 0.019 * hScale, 0);
      bGrp.add(goldRing);

      // 3. Beaded accent bracelet (10 crisp beads encircling wrist)
      const beadCount = 10;
      const beadOrbit = effWristR * 1.12;
      for (let b = 0; b < beadCount; b++) {
        const a = (b / beadCount) * Math.PI * 2;
        const bead = new THREE.Mesh(
          new THREE.SphereGeometry(0.0075 * wScale, 6, 6),
          b % 2 === 0 ? handAccent : handTrim
        );
        bead.position.set(
          Math.cos(a) * beadOrbit,
          baseY + 0.034 * hScale,
          Math.sin(a) * beadOrbit
        );
        bead.userData.noOutline = true;
        bGrp.add(bead);
      }

      ctx.addOutline(bGrp, config, 0.68);
      ctx.register(foreBone, bGrp);
    }
  } else if (acc.hands === 'bracers') {
    // Sculpted armored leather/metal forearm bracers wrapping cleanly over skin OR long sleeves
    const botY = -m.forearmLen * 0.88;
    const midY = -m.forearmLen * 0.56;
    const topY = -m.forearmLen * 0.24;

    const botR = sleeveEnv.hasForearmSleeve
      ? Math.max(wristR * 1.14, sleeveEnv.cuffOuterR + 0.005)
      : wristR * 1.12;
    const midR = sleeveEnv.hasForearmSleeve
      ? Math.max(m.armRadius * 0.86, sleeveEnv.midSleeveR + 0.005)
      : m.armRadius * 0.84;
    const topR = sleeveEnv.hasForearmSleeve
      ? Math.max(m.armRadius * 0.96, sleeveEnv.midSleeveR + 0.008)
      : m.armRadius * 0.94;

    for (const side of [-1, 1] as const) {
      const foreBone = side > 0 ? ctx.rig.forearmL : ctx.rig.forearmR;
      const brGrp = new THREE.Group();
      brGrp.name = `Bracers_${side > 0 ? 'L' : 'R'}`;

      // Main tapered sculpted forearm gauntlet shell
      const shell = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: botY, rx: botR, rz: botR * 0.96, squareness: 0.14 },
            { y: midY, rx: midR, rz: midR * 0.96, squareness: 0.18 },
            { y: topY, rx: topR, rz: topR * 0.96, squareness: 0.16 },
          ],
          16,
          true,
          true,
          { axialSubdivisions: 1, smoothProfile: true }
        ),
        handMat
      );
      shell.castShadow = true;
      brGrp.add(shell);

      // Upper and lower metallic trim collars
      for (const [ry, rr] of [
        [botY + 0.008 * hScale, botR * 1.02],
        [topY - 0.008 * hScale, topR * 1.01],
      ] as const) {
        const trimRing = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.0065 * wScale, 6, 16), goldMetalMat);
        trimRing.rotation.x = Math.PI / 2;
        trimRing.scale.set(1, 0.96, 1);
        trimRing.position.set(0, ry, 0);
        brGrp.add(trimRing);
      }

      // Outer dorsal armored guard plate + twin buckled leather straps
      const guardH = (topY - botY) * 0.78;
      const guard = new THREE.Mesh(
        createBeveledBox(0.018 * wScale, guardH, botR * 1.15, 0.005 * wScale, style),
        handTrim
      );
      guard.position.set(side * midR * 0.96, midY, 0);
      guard.rotation.z = side * -0.08;
      guard.castShadow = true;
      brGrp.add(guard);

      for (const frac of [0.34, 0.68]) {
        const sy = THREE.MathUtils.lerp(botY, topY, frac);
        const sr = THREE.MathUtils.lerp(botR, topR, frac) * 1.03;
        const strapBand = new THREE.Mesh(
          new THREE.TorusGeometry(sr, 0.006 * wScale, 6, 16),
          handTrim
        );
        strapBand.rotation.x = Math.PI / 2;
        strapBand.scale.set(1, 0.96, 1);
        strapBand.position.set(0, sy, 0);
        brGrp.add(strapBand);

        // Brass buckle on outer edge
        const buckle = new THREE.Mesh(
          createBeveledBox(0.012 * wScale, 0.018 * hScale, 0.022 * wScale, 0.003, style),
          goldMetalMat
        );
        buckle.position.set(side * (sr + 0.005 * wScale), sy, 0);
        buckle.userData.noOutline = true;
        brGrp.add(buckle);
      }

      ctx.addOutline(brGrp, config, 0.7);
      ctx.register(foreBone, brGrp);
    }
  }
}
