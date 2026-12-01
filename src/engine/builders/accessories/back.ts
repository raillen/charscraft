import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { createBeveledBox, createLoftGeometry, createHairLockGeometry } from '../../geometryHelpers';
import { shiftHex } from '../../colorUtils';
import { resolveSatchelPlacement } from '../../accessories/placement';
import { applyTorsoSkinning } from '../../riggedGeometry';
import { attachClothLegCollision, createClothCollisionState } from '../../garments/clothCollision';
import { captureSecondaryMotion } from '../../secondaryMotion';
import { createTorsoRadialProfile, sampleTorsoSurfaceZ } from '../../garments/bodyFit';
import { resolveOutermostTorsoLayerOffset } from '../../garments/layers';

export function buildBack(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const m = ctx.metrics;
  const style = ctx.style;
  const poly = ctx.poly;
  const acc = config.accessories;
  const goldMetalMat = ctx.goldMetalMat;

  if (acc.back === 'none') return;

  const bkGrp = new THREE.Group();
  bkGrp.name = 'BackAccessory';
  bkGrp.userData.accessoryPart = 'back';

  const profile = createTorsoRadialProfile(config, m);
  const chestLayer = resolveOutermostTorsoLayerOffset(config, 'chest');
  const waistLayer = resolveOutermostTorsoLayerOffset(config, 'waist');
  const sampleFrontZ = (localY: number, x: number, extra = 0.02) =>
    sampleTorsoSurfaceZ(profile, m.hipY + localY, x, chestLayer + extra, 'front');
  const sampleBackZ = (localY: number, x: number, extra = 0.024) =>
    sampleTorsoSurfaceZ(profile, m.hipY + localY, x, Math.max(chestLayer, waistLayer) + extra, 'back');

  const zBackMid = sampleBackZ(m.torsoHeight * 0.56, 0, 0.018);
  const wScale = m.widthScale;
  const hScale = m.heightScale;

  const bkMain = ctx.makeMat(
    {
      color: acc.backColor,
      roughness: acc.back === 'jetpack' ? 0.28 : 0.68,
      metalness: acc.back === 'jetpack' ? 0.76 : 0.06,
    },
    config,
    wireframe
  );
  const bkTrim = ctx.makeMat(
    {
      color: shiftHex(acc.backColor, -0.2),
      roughness: acc.back === 'jetpack' ? 0.34 : 0.64,
      metalness: acc.back === 'jetpack' ? 0.62 : 0.1,
    },
    config,
    wireframe
  );
  const bkAccent = ctx.makeMat(
    {
      color: config.top.accentColor || '#E9C46A',
      roughness: 0.36,
      metalness: acc.back === 'jetpack' ? 0.45 : 0.12,
    },
    config,
    wireframe
  );
  const darkLeatherMat = ctx.makeMat(
    { color: '#3B2B23', roughness: 0.64, metalness: 0.08 },
    config,
    wireframe
  );

  if (acc.back === 'backpack') {
    const packW = m.chestW * 0.78;
    const packD = 0.095 * wScale;
    const packZ = zBackMid - packD * 0.88;

    // Main sculpted multi-compartment adventurer pack
    const packBody = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: m.torsoHeight * 0.18, rx: packW * 0.94, rz: packD * 0.88, zOffset: packZ, squareness: 0.58 },
          { y: m.torsoHeight * 0.52, rx: packW, rz: packD, zOffset: packZ - 0.008 * wScale, squareness: 0.56 },
          { y: m.torsoHeight * 0.84, rx: packW * 0.84, rz: packD * 0.78, zOffset: packZ + 0.008 * wScale, squareness: 0.48 },
        ],
        16,
        true,
        true
      ),
      bkMain
    );
    packBody.castShadow = true;
    bkGrp.add(packBody);

    // Top overhanging rain flap
    const flap = new THREE.Mesh(
      createBeveledBox(packW * 1.78, m.torsoHeight * 0.24, packD * 1.72, 0.028 * wScale, style),
      bkTrim
    );
    flap.position.set(0, m.torsoHeight * 0.77, packZ - 0.012 * wScale);
    flap.rotation.x = 0.15;
    flap.castShadow = true;
    bkGrp.add(flap);

    // Rolled sleeping bag / bedroll strapped atop the pack
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044 * wScale, 0.044 * wScale, packW * 1.76, 12),
      bkAccent
    );
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, m.torsoHeight * 0.92, packZ + 0.006 * wScale);
    roll.castShadow = true;
    bkGrp.add(roll);

    // Front zippered utility pocket + dual side bottle pockets
    const pouch = new THREE.Mesh(
      createBeveledBox(packW * 1.38, m.torsoHeight * 0.26, 0.068 * wScale, 0.016 * wScale, style),
      bkTrim
    );
    pouch.position.set(0, m.torsoHeight * 0.34, packZ - packD - 0.02 * wScale);
    pouch.castShadow = true;
    bkGrp.add(pouch);

    const zipBar = new THREE.Mesh(
      createBeveledBox(packW * 1.12, 0.01 * hScale, 0.012 * wScale, 0.002, style),
      goldMetalMat
    );
    zipBar.position.set(0, m.torsoHeight * 0.43, packZ - packD - 0.054 * wScale);
    zipBar.userData.noOutline = true;
    bkGrp.add(zipBar);

    for (const side of [-1, 1] as const) {
      // Side bottle pouch
      const sidePocket = new THREE.Mesh(
        createBeveledBox(0.048 * wScale, m.torsoHeight * 0.28, 0.088 * wScale, 0.014 * wScale, style),
        bkTrim
      );
      sidePocket.position.set(side * (packW + 0.014 * wScale), m.torsoHeight * 0.36, packZ);
      bkGrp.add(sidePocket);

      // Bedroll leather lashing strap + vertical flap belt + gold buckle
      const rollBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.046 * wScale, 0.007 * wScale, 6, 12),
        darkLeatherMat
      );
      rollBand.rotation.y = Math.PI / 2;
      rollBand.position.set(side * packW * 0.48, m.torsoHeight * 0.92, packZ + 0.006 * wScale);
      bkGrp.add(rollBand);

      const flapStrap = new THREE.Mesh(
        createBeveledBox(0.024 * wScale, m.torsoHeight * 0.32, 0.016 * wScale, 0.004, style),
        darkLeatherMat
      );
      flapStrap.position.set(side * packW * 0.46, m.torsoHeight * 0.66, packZ - packD - 0.004 * wScale);
      bkGrp.add(flapStrap);

      const buckle = new THREE.Mesh(
        createBeveledBox(0.032 * wScale, 0.034 * hScale, 0.02 * wScale, 0.004, style),
        goldMetalMat
      );
      buckle.position.set(side * packW * 0.46, m.torsoHeight * 0.56, packZ - packD - 0.008 * wScale);
      buckle.userData.noOutline = true;
      bkGrp.add(buckle);

      // Shoulder harness straps contoured strictly outside front chest, over trapezius, and around outer waist
      const sxTop = side * m.chestW * 0.62;
      const sxUpper = side * m.chestW * 0.70;
      const sxMid = side * m.chestW * 0.75;
      const sxWaist = side * (m.chestW + chestLayer + 0.038 * wScale);
      const strap = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(side * packW * 0.72, m.torsoHeight * 0.80, sampleBackZ(m.torsoHeight * 0.80, side * packW * 0.72, 0.022)),
            new THREE.Vector3(sxTop, m.torsoHeight * 1.04, 0.015),
            new THREE.Vector3(sxUpper, m.torsoHeight * 0.86, sampleFrontZ(m.torsoHeight * 0.86, sxUpper, 0.036)),
            new THREE.Vector3(sxMid, m.torsoHeight * 0.64, sampleFrontZ(m.torsoHeight * 0.64, sxMid, 0.038)),
            new THREE.Vector3(sxWaist, m.torsoHeight * 0.44, 0.025),
            new THREE.Vector3(side * packW * 0.76, m.torsoHeight * 0.34, sampleBackZ(m.torsoHeight * 0.34, side * packW * 0.76, 0.022)),
          ],
          0.020 * wScale,
          0.017 * wScale,
          style,
          poly,
          0.32
        ),
        darkLeatherMat
      );
      strap.userData.noOutline = true;
      bkGrp.add(strap);
    }
  } else if (acc.back === 'cape') {
    const capeW = m.chestW * 1.54;
    const capeH = m.torsoHeight + m.thighLen * 0.88;
    const capeCols = 20;
    const capeRows = 14;
    const capePositions: number[] = [];
    const capeUvs: number[] = [];
    const capeIndices: number[] = [];
    const capeTopY = m.torsoHeight * 0.95;
    const backClear = Math.abs(sampleBackZ(capeTopY, 0, 0.018));

    for (let row = 0; row <= capeRows; row++) {
      const t = row / capeRows;
      const rx = THREE.MathUtils.lerp(m.chestW * 1.08, capeW * 0.84, Math.pow(t, 0.9));
      const rz = THREE.MathUtils.lerp(backClear + 0.014, backClear + 0.44 * wScale, t);
      for (let col = 0; col <= capeCols; col++) {
        const u = col / capeCols;
        const theta = THREE.MathUtils.lerp(-1.48, 1.48, u);
        const fold = Math.cos(u * Math.PI * 6) * 0.044 * wScale * t;
        const x = Math.sin(theta) * (rx + fold);
        const y = capeTopY - capeH * t + Math.sin(u * Math.PI * 3) * 0.012 * hScale * t;
        const z = -Math.cos(theta) * (rz + fold) - 0.016;
        capePositions.push(x, y, z);
        capeUvs.push(u, 1 - t);
      }
    }
    const capeStride = capeCols + 1;
    for (let row = 0; row < capeRows; row++) {
      for (let col = 0; col < capeCols; col++) {
        const a = row * capeStride + col;
        const b = a + 1;
        const c = (row + 1) * capeStride + col;
        const d = c + 1;
        capeIndices.push(a, c, b, b, c, d);
      }
    }
    const capeGeo = new THREE.BufferGeometry();
    capeGeo.setAttribute('position', new THREE.Float32BufferAttribute(capePositions, 3));
    capeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(capeUvs, 2));
    capeGeo.setIndex(capeIndices);
    capeGeo.computeVertexNormals();

    const capeMat = ctx.makeMat(
      { color: acc.backColor, roughness: 0.72, side: THREE.DoubleSide },
      config,
      wireframe
    );
    capeGeo.translate(0, m.hipY, 0);
    applyTorsoSkinning(capeGeo, m.hipY, m.torsoHeight);
    const collision = createClothCollisionState();
    attachClothLegCollision(capeMat, collision, m.hipY);

    const cape = new THREE.SkinnedMesh(capeGeo, capeMat);
    cape.name = 'Cape_Skinned';
    cape.frustumCulled = false;
    cape.bind(ctx.rig.skeleton, new THREE.Matrix4());
    cape.castShadow = true;
    cape.userData.secondaryFlex = 0.9;
    cape.userData.secondaryPivotY = m.hipY + capeTopY;
    cape.userData.secondaryLength = capeH;
    cape.userData.secondaryMinY = m.hipY + capeTopY - capeH;

    const capeGrp = new THREE.Group();
    capeGrp.name = 'Cape';
    capeGrp.add(cape);
    ctx.addOutline(capeGrp, config, 0.82);
    captureSecondaryMotion(capeGrp);
    ctx.register(ctx.rig.root, capeGrp);

    // Standing regal collar mantle framing the neck
    const collarR = Math.max(m.neckRadius * 1.48, m.chestW * 0.44);
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(collarR * 1.24, collarR * 0.98, 0.085 * hScale, 16, 1, true, Math.PI * 0.35, Math.PI * 1.3),
      bkTrim
    );
    collar.position.set(0, m.torsoHeight * 0.99, -0.008);
    bkGrp.add(collar);

    // Ornate dual gold shoulder brooches + draped chest chain clearing chest surface
    const claspY = m.torsoHeight * 0.91;
    const claspX = m.chestW * 0.56;
    const claspZ = sampleFrontZ(claspY, claspX, 0.022);
    for (const side of [-1, 1] as const) {
      const brooch = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * wScale, 0.032 * wScale, 0.016 * wScale, 10), goldMetalMat);
      brooch.rotation.x = Math.PI / 2;
      brooch.position.set(side * claspX, claspY, claspZ);
      brooch.userData.noOutline = true;
      bkGrp.add(brooch);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.015 * wScale, 0), bkAccent);
      gem.scale.set(1, 1, 0.55);
      gem.position.set(side * claspX, claspY, claspZ + 0.01 * wScale);
      gem.userData.noOutline = true;
      bkGrp.add(gem);
    }

    const midChainY = claspY - 0.045 * hScale;
    const chain = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(-claspX, claspY, claspZ),
          new THREE.Vector3(0, midChainY, sampleFrontZ(midChainY, 0, 0.026)),
          new THREE.Vector3(claspX, claspY, claspZ),
        ],
        0.008 * wScale,
        0.008 * wScale,
        style,
        poly,
        0.85
      ),
      goldMetalMat
    );
    chain.userData.noOutline = true;
    bkGrp.add(chain);
  } else if (acc.back === 'satchel') {
    const bagPlacement = resolveSatchelPlacement(m, ctx.rig);
    const bagPos = bagPlacement.position.clone();
    // Ensure bag clears sculpted lower back & layered garments cleanly
    const backClearAtBag = sampleBackZ(bagPos.y, bagPos.x, 0.068 * wScale);
    if (bagPos.z > backClearAtBag) bagPos.z = backClearAtBag;

    const strapLift = acc.neckwear === 'scarf' ? 0.022 : 0;

    // Crossbody leather strap conforming cleanly around chest, hip, and back
    const strap = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(m.chestW * 0.56, m.torsoHeight * 0.98, 0.0),
          new THREE.Vector3(m.chestW * 0.36, m.torsoHeight * 0.8, sampleFrontZ(m.torsoHeight * 0.8, m.chestW * 0.36, 0.024 + strapLift)),
          new THREE.Vector3(-0.04 * wScale, m.torsoHeight * 0.5, sampleFrontZ(m.torsoHeight * 0.5, -0.04 * wScale, 0.028 + strapLift)),
          new THREE.Vector3(-(m.hipW + waistLayer + 0.036), m.torsoHeight * 0.14, 0.03),
          new THREE.Vector3(-(m.hipW + waistLayer + 0.026), m.torsoHeight * 0.05, -0.06),
          new THREE.Vector3(bagPos.x - 0.02, bagPos.y + 0.1 * hScale, bagPos.z + 0.02),
          new THREE.Vector3(-0.04, m.torsoHeight * 0.48, sampleBackZ(m.torsoHeight * 0.48, -0.04, 0.022)),
          new THREE.Vector3(m.chestW * 0.48, m.torsoHeight * 0.84, sampleBackZ(m.torsoHeight * 0.84, m.chestW * 0.48, 0.02)),
          new THREE.Vector3(m.chestW * 0.56, m.torsoHeight * 0.98, 0.0),
        ],
        0.021 * wScale,
        0.02 * wScale,
        style,
        poly,
        0.34
      ),
      darkLeatherMat
    );
    strap.userData.noOutline = true;
    bkGrp.add(strap);

    const bagW = 0.21 * wScale;
    const bagH = 0.2 * hScale;
    const bagD = 0.11 * wScale;
    const bag = new THREE.Mesh(createBeveledBox(bagW, bagH, bagD, 0.024 * wScale, style), bkMain);
    bag.position.copy(bagPos);
    bag.rotation.y = -0.06;
    bag.castShadow = true;
    bag.userData.accessoryPart = 'satchel-bag';
    bag.name = 'satchel-bag';
    bag.userData.clearance = bagPlacement.clear;
    bkGrp.add(bag);

    // Fold-over flap + dual leather straps + brass clasps
    const flap = new THREE.Mesh(createBeveledBox(bagW * 1.03, bagH * 0.48, bagD * 0.24, 0.01 * wScale, style), bkTrim);
    flap.position.set(bagPos.x, bagPos.y + bagH * 0.24, bagPos.z - bagD * 0.48);
    flap.rotation.y = -0.06;
    bkGrp.add(flap);

    for (const sx of [-1, 1] as const) {
      const fStrap = new THREE.Mesh(createBeveledBox(0.02 * wScale, bagH * 0.56, 0.014 * wScale, 0.003, style), darkLeatherMat);
      fStrap.position.set(bagPos.x + sx * bagW * 0.28, bagPos.y + bagH * 0.14, bagPos.z - bagD * 0.57);
      bkGrp.add(fStrap);

      const clasp = new THREE.Mesh(createBeveledBox(0.028 * wScale, 0.026 * hScale, 0.018 * wScale, 0.004, style), goldMetalMat);
      clasp.position.set(bagPos.x + sx * bagW * 0.28, bagPos.y - bagH * 0.04, bagPos.z - bagD * 0.58);
      clasp.userData.noOutline = true;
      bkGrp.add(clasp);
    }
  } else if (acc.back === 'quiver') {
    const qGrp = new THREE.Group();
    qGrp.position.set(-0.03 * wScale, m.torsoHeight * 0.58, zBackMid - 0.068 * wScale);
    qGrp.rotation.z = -0.36;

    // Tapered stitched leather quiver tube + reinforced collar + metal bands
    const quiv = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068 * wScale, 0.044 * wScale, 0.46 * hScale, 14),
      bkMain
    );
    quiv.castShadow = true;
    qGrp.add(quiv);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.068 * wScale, 0.012 * wScale, 8, 14), bkTrim);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.22 * hScale, 0);
    qGrp.add(rim);

    for (const bandY of [-0.1 * hScale, 0.08 * hScale]) {
      const rBand = THREE.MathUtils.lerp(0.046, 0.065, (bandY / hScale + 0.23) / 0.46) * wScale;
      const mBand = new THREE.Mesh(new THREE.TorusGeometry(rBand, 0.007 * wScale, 6, 14), goldMetalMat);
      mBand.rotation.x = Math.PI / 2;
      mBand.position.set(0, bandY, 0);
      qGrp.add(mBand);
    }

    // 5 distinct fletched wooden arrows with colored feather vanes
    const woodMat = ctx.makeMat({ color: '#9A6B3E', roughness: 0.72, metalness: 0.02 }, config, wireframe);
    const arrowOffsets: Array<[number, number, number]> = [
      [0, 0, 0],
      [-0.026, 0.022, 0.015],
      [0.026, -0.018, 0.01],
      [-0.018, -0.022, -0.016],
      [0.02, 0.024, -0.014],
    ];
    for (let i = 0; i < arrowOffsets.length; i++) {
      const [ax, az, dh] = arrowOffsets[i];
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006 * wScale, 0.006 * wScale, 0.24 * hScale, 6),
        woodMat
      );
      shaft.position.set(ax * wScale, (0.28 + dh) * hScale, az * wScale);
      qGrp.add(shaft);

      // 3 feather fletching vanes at top of each arrow
      for (let v = 0; v < 3; v++) {
        const a = (v / 3) * Math.PI * 2;
        const vane = new THREE.Mesh(
          createBeveledBox(0.004 * wScale, 0.068 * hScale, 0.02 * wScale, 0.001, style),
          i % 2 === 0 ? bkAccent : bkTrim
        );
        vane.position.set(
          ax * wScale + Math.sin(a) * 0.012 * wScale,
          (0.36 + dh) * hScale,
          az * wScale + Math.cos(a) * 0.012 * wScale
        );
        vane.rotation.y = a;
        vane.userData.noOutline = true;
        qGrp.add(vane);
      }
    }
    bkGrp.add(qGrp);

    // Diagonal archer chest strap clearing chest surface
    const strap = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(m.chestW * 0.56, m.torsoHeight * 0.96, 0.0),
          new THREE.Vector3(m.chestW * 0.22, m.torsoHeight * 0.72, sampleFrontZ(m.torsoHeight * 0.72, m.chestW * 0.22, 0.022)),
          new THREE.Vector3(-m.chestW * 0.34, m.torsoHeight * 0.36, sampleFrontZ(m.torsoHeight * 0.36, -m.chestW * 0.34, 0.024)),
          new THREE.Vector3(-m.chestW * 0.68, m.torsoHeight * 0.26, sampleBackZ(m.torsoHeight * 0.26, -m.chestW * 0.68, 0.02)),
        ],
        0.019 * wScale,
        0.017 * wScale,
        style,
        poly,
        0.34
      ),
      darkLeatherMat
    );
    strap.userData.noOutline = true;
    bkGrp.add(strap);
  } else if (acc.back === 'jetpack') {
    const jpZ = zBackMid - 0.088 * wScale;
    const glowMat = ctx.makeMat({ color: '#38BDF8', roughness: 0.16, metalness: 0.25 }, config, wireframe);

    // Central armored chassis bridge + reactor core dial
    const chassis = new THREE.Mesh(
      createBeveledBox(0.24 * wScale, 0.2 * hScale, 0.086 * wScale, 0.016 * wScale, style),
      bkTrim
    );
    chassis.position.set(0, m.torsoHeight * 0.62, jpZ + 0.024 * wScale);
    chassis.castShadow = true;
    bkGrp.add(chassis);

    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.036 * wScale, 0.008 * wScale, 8, 14), goldMetalMat);
    coreRing.position.set(0, m.torsoHeight * 0.64, jpZ - 0.022 * wScale);
    bkGrp.add(coreRing);

    const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * wScale, 0.028 * wScale, 0.014 * wScale, 12), glowMat);
    coreGlow.rotation.x = Math.PI / 2;
    coreGlow.position.set(0, m.torsoHeight * 0.64, jpZ - 0.02 * wScale);
    coreGlow.userData.noOutline = true;
    bkGrp.add(coreGlow);

    // Twin fuel thruster tanks + metallic collar bands + flared exhaust nozzles + glowing inner vents
    for (const side of [-1, 1] as const) {
      const tx = side * 0.095 * wScale;
      const tank = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.064 * wScale, 0.25 * hScale, 8, 14),
        bkMain
      );
      tank.position.set(tx, m.torsoHeight * 0.64, jpZ);
      tank.castShadow = true;
      bkGrp.add(tank);

      for (const ry of [0.54, 0.74]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066 * wScale, 0.009 * wScale, 6, 14), bkTrim);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(tx, m.torsoHeight * ry, jpZ);
        bkGrp.add(ring);
      }

      // Flared thruster bell
      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038 * wScale, 0.062 * wScale, 0.088 * hScale, 14),
        bkTrim
      );
      nozzle.position.set(tx, m.torsoHeight * 0.37, jpZ);
      nozzle.castShadow = true;
      bkGrp.add(nozzle);

      // Glowing inner thruster core
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * wScale, 0.034 * wScale, 0.016 * hScale, 12), glowMat);
      burner.position.set(tx, m.torsoHeight * 0.326, jpZ);
      burner.userData.noOutline = true;
      bkGrp.add(burner);

      // Side stabilizing mini-fin
      const fin = new THREE.Mesh(
        createBeveledBox(0.056 * wScale, 0.12 * hScale, 0.016 * wScale, 0.004, style),
        bkAccent
      );
      fin.position.set(tx + side * 0.065 * wScale, m.torsoHeight * 0.56, jpZ);
      fin.rotation.z = side * -0.22;
      bkGrp.add(fin);

      // Harness strap clearing front chest
      const sx = side * m.chestW * 0.64;
      const harness = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(tx, m.torsoHeight * 0.80, sampleBackZ(m.torsoHeight * 0.80, tx, 0.02)),
            new THREE.Vector3(sx, m.torsoHeight * 1.04, 0.015),
            new THREE.Vector3(sx * 1.04, m.torsoHeight * 0.84, sampleFrontZ(m.torsoHeight * 0.84, sx * 1.04, 0.036)),
            new THREE.Vector3(sx * 1.06, m.torsoHeight * 0.62, sampleFrontZ(m.torsoHeight * 0.62, sx * 1.06, 0.038)),
            new THREE.Vector3(side * (m.chestW + chestLayer + 0.038 * wScale), m.torsoHeight * 0.44, 0.02),
          ],
          0.019 * wScale,
          0.016 * wScale,
          style,
          poly,
          0.32
        ),
        bkTrim
      );
      harness.userData.noOutline = true;
      bkGrp.add(harness);
    }
  } else if (acc.back === 'wings_mini') {
    const wingBaseZ = sampleBackZ(m.torsoHeight * 0.74, 0.055 * wScale, 0.02);
    const brightFeather = ctx.makeMat(
      { color: shiftHex(acc.backColor, 0.16), roughness: 0.56, metalness: 0.03 },
      config,
      wireframe
    );

    const makeFeatherBlade = (length: number, width: number, thickness: number): THREE.BufferGeometry => {
      // Sculpted almond-shaped low-poly feather oriented along +X with broad face on +Z/-Z
      const geo = new THREE.SphereGeometry(0.5, 8, 6);
      geo.scale(length, width, thickness);
      geo.translate(length * 0.46, 0, 0);
      return geo;
    };

    for (const side of [-1, 1] as const) {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.055 * wScale, m.torsoHeight * 0.76, wingBaseZ);
      wingGroup.rotation.y = -side * 0.28;

      // Sculpted plush wing-shoulder arch & covert base
      const arch = new THREE.Mesh(
        new THREE.SphereGeometry(0.085 * wScale, 10, 8),
        brightFeather
      );
      arch.scale.set(1.55, 0.95, 0.42);
      arch.position.set(side * 0.095 * wScale, 0.05 * hScale, -0.014 * wScale);
      arch.rotation.z = side * 0.22;
      arch.castShadow = true;
      wingGroup.add(arch);

      // Tier 1: 6 wide overlapping primary pinion feathers fanned gracefully outward & downward
      const primaries = 6;
      for (let f = 0; f < primaries; f++) {
        const t = f / (primaries - 1);
        const fLen = (0.44 - t * 0.15) * wScale;
        const fWid = (0.098 - t * 0.016) * hScale;
        const blade = new THREE.Mesh(
          makeFeatherBlade(fLen, fWid, 0.022 * wScale),
          f % 2 === 0 ? brightFeather : bkMain
        );
        blade.scale.x = side;
        blade.position.set(
          side * (0.065 + t * 0.02) * wScale,
          (0.075 - t * 0.145) * hScale,
          (-0.018 - f * 0.006) * wScale
        );
        blade.rotation.z = side * (0.34 - t * 0.92);
        blade.rotation.y = -side * (0.12 + t * 0.08);
        blade.castShadow = true;
        wingGroup.add(blade);
      }

      // Tier 2: 5 plush shorter overlapping covert feathers along the upper wing mantle
      const coverts = 5;
      for (let c = 0; c < coverts; c++) {
        const t = c / (coverts - 1);
        const cLen = (0.27 - t * 0.08) * wScale;
        const cWid = (0.088 - t * 0.014) * hScale;
        const covert = new THREE.Mesh(
          makeFeatherBlade(cLen, cWid, 0.024 * wScale),
          bkTrim
        );
        covert.scale.x = side;
        covert.position.set(
          side * (0.045 + t * 0.015) * wScale,
          (0.082 - t * 0.105) * hScale,
          (0.008 - c * 0.004) * wScale
        );
        covert.rotation.z = side * (0.38 - t * 0.78);
        covert.rotation.y = -side * 0.08;
        covert.castShadow = true;
        wingGroup.add(covert);
      }

      bkGrp.add(wingGroup);
    }
  }

  ctx.addOutline(bkGrp, config);
  ctx.register(ctx.rig.hips, bkGrp);
}
