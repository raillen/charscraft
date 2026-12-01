import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { createLoftGeometry, createHandGroup } from '../../geometryHelpers';
import { createArticulatedGlove } from '../../geometry/articulatedHand';
import { shiftHex } from '../../colorUtils';

export function buildHands(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const m = ctx.metrics;
  const style = ctx.style;
  const acc = config.accessories;
  const goldMetalMat = ctx.goldMetalMat;

  if (acc.hands === 'none') return;

  const wristR = m.armRadius * 0.66;
  const wScale = m.widthScale;
  const isMetallic = acc.hands === 'bracelets';

  const handMat = ctx.makeMat(
    {
      color: acc.handsColor,
      roughness: isMetallic ? 0.24 : 0.6,
      metalness: isMetallic ? 0.82 : 0.08,
    },
    config,
    wireframe
  );
  const handTrim = ctx.makeMat(
    { color: shiftHex(acc.handsColor, -0.18), roughness: 0.56, metalness: 0.12 },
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

      // Tailored sculpted wrist cuff + strap clasp + subtle dorsal knuckle trim
      const cuffGrp = new THREE.Group();
      const cuffH = (isFingerless ? 0.032 : 0.044) * wScale;
      const cuffGeo = createLoftGeometry(
        [
          { y: -0.004, rx: wristR * 1.09, rz: wristR * 1.02 },
          { y: cuffH * 0.55, rx: wristR * 1.15, rz: wristR * 1.08 },
          { y: cuffH, rx: wristR * (isFingerless ? 1.12 : 1.19), rz: wristR * (isFingerless ? 1.05 : 1.12) },
        ],
        14,
        true,
        true
      );
      const cuff = new THREE.Mesh(cuffGeo, handTrim);
      cuff.position.set(0, 0.008 * wScale, 0);
      cuffGrp.add(cuff);

      // Metallic wrist snap stud on outer dorsal wrist
      const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * wScale, 0.008 * wScale, 0.008 * wScale, 8), goldMetalMat);
      snap.rotation.z = Math.PI / 2;
      snap.position.set(side * wristR * 1.16, cuffH * 0.58, 0);
      snap.userData.noOutline = true;
      cuffGrp.add(snap);

      ctx.addOutline(cuffGrp, config, 0.72);
      ctx.register(handBone, cuffGrp);
    }
  } else if (acc.hands === 'watch') {
    const wGrp = new THREE.Group();
    wGrp.name = 'WristWatch';
    const watchY = -m.forearmLen + 0.044 * m.heightScale;

    // Contoured leather/metal watch band hugging forearm wrist cleanly
    const strap = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -0.013 * wScale, rx: wristR * 1.07, rz: wristR * 1.02 },
          { y: 0, rx: wristR * 1.1, rz: wristR * 1.05 },
          { y: 0.013 * wScale, rx: wristR * 1.07, rz: wristR * 1.02 },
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
    caseGrp.position.set(wristR * 1.1, watchY, 0);
    caseGrp.rotation.y = Math.PI / 2;

    const caseBody = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * wScale, 0.023 * wScale, 0.013 * wScale, 16), goldMetalMat);
    caseBody.rotation.x = Math.PI / 2;
    caseGrp.add(caseBody);

    // Raised metallic bezel ring
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.022 * wScale, 0.0038 * wScale, 6, 16), handTrim);
    bezel.position.set(0, 0, 0.006 * wScale);
    caseGrp.add(bezel);

    // Crisp dial face + minute/hour hands + side winding crown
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
    for (const side of [-1, 1] as const) {
      const foreBone = side > 0 ? ctx.rig.forearmL : ctx.rig.forearmR;
      const bGrp = new THREE.Group();
      bGrp.name = `Bracelets_${side > 0 ? 'L' : 'R'}`;
      const baseY = -m.forearmLen + 0.036 * m.heightScale;

      // 1. Wide sculpted metallic cuff bangle
      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(wristR * 1.14, 0.0085 * wScale, 8, 18),
        handMat
      );
      cuff.rotation.x = Math.PI / 2 + 0.08;
      cuff.position.set(0, baseY, 0);
      bGrp.add(cuff);

      // 2. Slim gold accent ring tilted slightly
      const goldRing = new THREE.Mesh(
        new THREE.TorusGeometry(wristR * 1.17, 0.0055 * wScale, 8, 18),
        goldMetalMat
      );
      goldRing.rotation.x = Math.PI / 2 - 0.1;
      goldRing.position.set(0, baseY + 0.02 * m.heightScale, 0);
      bGrp.add(goldRing);

      // 3. Beaded accent bracelet (10 crisp beads encircling wrist)
      const beadCount = 10;
      const beadOrbit = wristR * 1.15;
      for (let b = 0; b < beadCount; b++) {
        const a = (b / beadCount) * Math.PI * 2;
        const bead = new THREE.Mesh(
          new THREE.SphereGeometry(0.0075 * wScale, 6, 6),
          b % 2 === 0 ? handAccent : handTrim
        );
        bead.position.set(
          Math.cos(a) * beadOrbit,
          baseY + 0.036 * m.heightScale,
          Math.sin(a) * beadOrbit
        );
        bead.userData.noOutline = true;
        bGrp.add(bead);
      }

      ctx.addOutline(bGrp, config, 0.68);
      ctx.register(foreBone, bGrp);
    }
  }
}
