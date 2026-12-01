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

/**
 * Builds a sculpted curved airfoil feather blade oriented along +X from root (x=0)
 * to tapered tip (x=length) with subtle upward camber and tapered vane silhouette.
 */
function createAirfoilFeatherGeometry(length: number, width: number, thickness: number): THREE.BufferGeometry {
  const geo = createLoftGeometry(
    [
      { y: 0, rx: width * 0.24, rz: thickness * 0.7 },
      { y: length * 0.24, rx: width * 0.52, rz: thickness },
      { y: length * 0.62, rx: width * 0.48, rz: thickness * 0.85, zOffset: -thickness * 0.6 },
      { y: length * 0.88, rx: width * 0.26, rz: thickness * 0.55, zOffset: -thickness * 1.4 },
      { y: length, rx: width * 0.05, rz: thickness * 0.25, zOffset: -thickness * 2.0 },
    ],
    8,
    true,
    true,
    { axialSubdivisions: 1, smoothProfile: true }
  );
  // Rotate so feather axis (+Y) aligns along +X, width along Y, thin profile along Z
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

/**
 * Builds a scalloped demon-wing membrane mesh spanning cleanly between two 3D bone curves
 * with an organic concave curved trailing edge.
 */
function createWingMembranePanel(
  root: THREE.Vector3,
  sparA: THREE.Vector3,
  sparB: THREE.Vector3,
  scallopDepth: number,
  segs = 8
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rows = 5;

  for (let r = 0; r <= rows; r++) {
    const vr = r / rows; // 0 = root, 1 = outer scalloped trailing edge
    for (let c = 0; c <= segs; c++) {
      const uc = c / segs; // 0 = sparA, 1 = sparB
      const edgePt = new THREE.Vector3().lerpVectors(sparA, sparB, uc);
      // Pull midpoint of trailing edge inward toward root for classic bat-wing scallop arch
      const arch = Math.sin(uc * Math.PI) * scallopDepth;
      const toRoot = root.clone().sub(edgePt).normalize();
      edgePt.addScaledVector(toRoot, arch);
      // Subtle billowing backward camber in the middle of the membrane
      const p = new THREE.Vector3().lerpVectors(root, edgePt, vr);
      p.z -= Math.sin(uc * Math.PI) * Math.sin(vr * Math.PI) * scallopDepth * 0.28;
      positions.push(p.x, p.y, p.z);
      uvs.push(uc, vr);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < segs; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const cIdx = (r + 1) * stride + c;
      const d = cIdx + 1;
      indices.push(a, cIdx, b, b, cIdx, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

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

  const isJet = acc.back === 'jetpack';
  const isKatana = acc.back === 'katana';
  const bkMain = ctx.makeMat(
    {
      color: acc.backColor,
      roughness: isJet ? 0.28 : isKatana ? 0.26 : 0.68,
      metalness: isJet ? 0.76 : isKatana ? 0.35 : 0.06,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );
  const bkTrim = ctx.makeMat(
    {
      color: shiftHex(acc.backColor, -0.2),
      roughness: isJet ? 0.34 : 0.64,
      metalness: isJet ? 0.62 : 0.1,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );
  const bkAccent = ctx.makeMat(
    {
      color: config.top.accentColor || '#E9C46A',
      roughness: 0.36,
      metalness: isJet ? 0.45 : 0.12,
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

    // Top webbing carry handle loop
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.036 * wScale, 0.008 * wScale, 6, 12, Math.PI),
      darkLeatherMat
    );
    handle.position.set(0, m.torsoHeight * 0.87, packZ + 0.048 * wScale);
    handle.rotation.x = 0.25;
    bkGrp.add(handle);

    // Rolled sleeping bag / bedroll strapped atop the pack
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044 * wScale, 0.044 * wScale, packW * 1.76, 12),
      bkAccent
    );
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, m.torsoHeight * 0.92, packZ + 0.006 * wScale);
    roll.castShadow = true;
    bkGrp.add(roll);

    // Front zippered utility pocket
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

    const sternumY = m.torsoHeight * 0.72;
    const sternumHalfX = m.chestW * 0.62;
    for (const side of [-1, 1] as const) {
      const sidePocket = new THREE.Mesh(
        createBeveledBox(0.048 * wScale, m.torsoHeight * 0.28, 0.088 * wScale, 0.014 * wScale, style),
        bkTrim
      );
      sidePocket.position.set(side * (packW + 0.014 * wScale), m.torsoHeight * 0.36, packZ);
      bkGrp.add(sidePocket);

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

      // Shoulder harness straps contoured flush over trapezius, front chest, and outer waist
      const sxTop = side * m.chestW * 0.58;
      const sxUpper = side * m.chestW * 0.62;
      const sxMid = side * m.chestW * 0.64;
      const sxWaist = side * (m.waistW + chestLayer + 0.016 * wScale);
      const strap = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(side * packW * 0.70, m.torsoHeight * 0.80, sampleBackZ(m.torsoHeight * 0.80, side * packW * 0.70, 0.014)),
            new THREE.Vector3(sxTop, m.torsoHeight * 1.02, 0.012),
            new THREE.Vector3(sxUpper, m.torsoHeight * 0.86, sampleFrontZ(m.torsoHeight * 0.86, sxUpper, 0.020)),
            new THREE.Vector3(sxMid, sternumY, sampleFrontZ(sternumY, sxMid, 0.024)),
            new THREE.Vector3(sxMid, m.torsoHeight * 0.56, sampleFrontZ(m.torsoHeight * 0.56, sxMid, 0.022)),
            new THREE.Vector3(sxWaist, m.torsoHeight * 0.40, 0.018),
            new THREE.Vector3(side * packW * 0.74, m.torsoHeight * 0.34, sampleBackZ(m.torsoHeight * 0.34, side * packW * 0.74, 0.014)),
          ],
          0.018 * wScale,
          0.015 * wScale,
          style,
          poly,
          0.32
        ),
        darkLeatherMat
      );
      strap.userData.noOutline = true;
      bkGrp.add(strap);
    }

    // Chest sternum cross-strap + metallic clasp joining both shoulder straps
    const sternumStrap = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(-sternumHalfX, sternumY, sampleFrontZ(sternumY, -sternumHalfX, 0.024)),
          new THREE.Vector3(0, sternumY, sampleFrontZ(sternumY, 0, 0.025)),
          new THREE.Vector3(sternumHalfX, sternumY, sampleFrontZ(sternumY, sternumHalfX, 0.024)),
        ],
        0.01 * wScale,
        0.01 * wScale,
        style,
        poly,
        0.4
      ),
      darkLeatherMat
    );
    sternumStrap.userData.noOutline = true;
    bkGrp.add(sternumStrap);

    const sternumClasp = new THREE.Mesh(
      createBeveledBox(0.032 * wScale, 0.024 * hScale, 0.014 * wScale, 0.004, style),
      goldMetalMat
    );
    sternumClasp.position.set(0, sternumY, sampleFrontZ(sternumY, 0, 0.027));
    sternumClasp.userData.noOutline = true;
    bkGrp.add(sternumClasp);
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

    // Double-sided standing regal collar mantle framing the neck
    const collarR = Math.max(m.neckRadius * 1.48, m.chestW * 0.44);
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(collarR * 1.24, collarR * 0.98, 0.085 * hScale, 16, 1, true, Math.PI * 0.35, Math.PI * 1.3),
      bkTrim
    );
    collar.position.set(0, m.torsoHeight * 0.99, -0.008);
    bkGrp.add(collar);

    // Ornate dual gold shoulder brooches + draped chest chain + shoulder mantle straps anchoring cape to brooches
    const claspY = m.torsoHeight * 0.88;
    const claspX = m.chestW * 0.44;
    const claspZ = sampleFrontZ(claspY, claspX, 0.004);
    for (const side of [-1, 1] as const) {
      const brooch = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * wScale, 0.029 * wScale, 0.014 * wScale, 10), goldMetalMat);
      brooch.rotation.x = Math.PI / 2;
      brooch.position.set(side * claspX, claspY, claspZ);
      brooch.userData.noOutline = true;
      bkGrp.add(brooch);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.013 * wScale, 0), bkAccent);
      gem.scale.set(1, 1, 0.55);
      gem.position.set(side * claspX, claspY, claspZ + 0.008 * wScale);
      gem.userData.noOutline = true;
      bkGrp.add(gem);

      // Fabric shoulder bridge linking front brooch over collarbone back to cape mantle
      const shoulderTie = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(side * claspX, claspY, claspZ - 0.004),
            new THREE.Vector3(side * m.chestW * 0.58, m.torsoHeight * 1.0, 0.008),
            new THREE.Vector3(side * m.chestW * 0.72, capeTopY, sampleBackZ(capeTopY, side * m.chestW * 0.72, 0.014)),
          ],
          0.02 * wScale,
          0.026 * wScale,
          style,
          poly,
          0.35
        ),
        bkTrim
      );
      shoulderTie.userData.noOutline = true;
      bkGrp.add(shoulderTie);
    }

    const midChainY = claspY - 0.042 * hScale;
    const chain = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(-claspX, claspY, claspZ),
          new THREE.Vector3(0, midChainY, sampleFrontZ(midChainY, 0, 0.006)),
          new THREE.Vector3(claspX, claspY, claspZ),
        ],
        0.007 * wScale,
        0.007 * wScale,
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
    const backClearAtBag = sampleBackZ(bagPos.y, bagPos.x, 0.068 * wScale);
    if (bagPos.z > backClearAtBag) bagPos.z = backClearAtBag;

    const strapLift = acc.neckwear === 'scarf' ? 0.022 : 0;

    // Crossbody leather strap conforming cleanly around chest, hip, and back
    const strap = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(m.chestW * 0.52, m.torsoHeight * 0.98, 0.0),
          new THREE.Vector3(m.chestW * 0.34, m.torsoHeight * 0.8, sampleFrontZ(m.torsoHeight * 0.8, m.chestW * 0.34, 0.008 + strapLift)),
          new THREE.Vector3(-0.04 * wScale, m.torsoHeight * 0.5, sampleFrontZ(m.torsoHeight * 0.5, -0.04 * wScale, 0.010 + strapLift)),
          new THREE.Vector3(-(m.hipW + waistLayer + 0.018), m.torsoHeight * 0.14, 0.02),
          new THREE.Vector3(-(m.hipW + waistLayer + 0.014), m.torsoHeight * 0.05, -0.05),
          new THREE.Vector3(bagPos.x - 0.02, bagPos.y + 0.1 * hScale, bagPos.z + 0.02),
          new THREE.Vector3(-0.04, m.torsoHeight * 0.48, sampleBackZ(m.torsoHeight * 0.48, -0.04, 0.010)),
          new THREE.Vector3(m.chestW * 0.46, m.torsoHeight * 0.84, sampleBackZ(m.torsoHeight * 0.84, m.chestW * 0.46, 0.010)),
          new THREE.Vector3(m.chestW * 0.52, m.torsoHeight * 0.98, 0.0),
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
    const qPos = new THREE.Vector3(-0.03 * wScale, m.torsoHeight * 0.58, zBackMid - 0.068 * wScale);
    const qGrp = new THREE.Group();
    qGrp.position.copy(qPos);
    qGrp.rotation.z = -0.36;

    // Open-mouthed hollow leather quiver tube (DoubleSide) + dark interior base disc
    const quiv = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068 * wScale, 0.044 * wScale, 0.46 * hScale, 14, 1, true),
      bkMain
    );
    quiv.castShadow = true;
    qGrp.add(quiv);

    const quivBottomCap = new THREE.Mesh(
      new THREE.CircleGeometry(0.044 * wScale, 14),
      bkTrim
    );
    quivBottomCap.rotation.x = Math.PI / 2;
    quivBottomCap.position.set(0, -0.23 * hScale, 0);
    qGrp.add(quivBottomCap);

    const darkInnerMat = ctx.makeMat({ color: '#14100D', roughness: 0.92, metalness: 0.02 }, config, wireframe);
    const innerDepth = new THREE.Mesh(new THREE.CircleGeometry(0.061 * wScale, 14), darkInnerMat);
    innerDepth.rotation.x = -Math.PI / 2;
    innerDepth.position.set(0, 0.17 * hScale, 0);
    innerDepth.userData.noOutline = true;
    qGrp.add(innerDepth);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.068 * wScale, 0.012 * wScale, 8, 14), bkTrim);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.225 * hScale, 0);
    qGrp.add(rim);

    for (const bandY of [-0.1 * hScale, 0.08 * hScale]) {
      const rBand = THREE.MathUtils.lerp(0.046, 0.065, (bandY / hScale + 0.23) / 0.46) * wScale;
      const mBand = new THREE.Mesh(new THREE.TorusGeometry(rBand, 0.007 * wScale, 6, 14), goldMetalMat);
      mBand.rotation.x = Math.PI / 2;
      mBand.position.set(0, bandY, 0);
      qGrp.add(mBand);
    }

    // 5 distinct fletched wooden arrows seated inside the open quiver mouth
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

    // Complete closed crossbody archer harness looping smoothly from upper quiver over chest, under left ribs, and back into lower quiver
    const strap = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(qPos.x + 0.06 * wScale, m.torsoHeight * 0.76, qPos.z + 0.02 * wScale),
          new THREE.Vector3(m.chestW * 0.52, m.torsoHeight * 0.99, 0.006),
          new THREE.Vector3(m.chestW * 0.22, m.torsoHeight * 0.74, sampleFrontZ(m.torsoHeight * 0.74, m.chestW * 0.22, 0.012)),
          new THREE.Vector3(-m.chestW * 0.34, m.torsoHeight * 0.38, sampleFrontZ(m.torsoHeight * 0.38, -m.chestW * 0.34, 0.014)),
          new THREE.Vector3(-(m.waistW + chestLayer + 0.018 * wScale), m.torsoHeight * 0.30, 0.0),
          new THREE.Vector3(qPos.x - 0.07 * wScale, m.torsoHeight * 0.36, qPos.z + 0.02 * wScale),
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
  } else if (acc.back === 'katana') {
    // Classic Samurai Katana in lacquered curved scabbard slung diagonally across upper back
    const kGrp = new THREE.Group();
    const kPos = new THREE.Vector3(0.01 * wScale, m.torsoHeight * 0.56, zBackMid - 0.048 * wScale);
    kGrp.position.copy(kPos);
    kGrp.rotation.z = -0.62;

    const handleWrapMat = ctx.makeMat(
      { color: shiftHex(acc.backColor, 0.14), roughness: 0.78, metalness: 0.04 },
      config,
      wireframe
    );
    const darkMetal = ctx.makeMat({ color: '#1E242E', roughness: 0.26, metalness: 0.84 }, config, wireframe);

    // Gently curved lacquered scabbard (saya)
    const sayaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.44 * hScale, 0.018 * wScale),
      new THREE.Vector3(0, -0.14 * hScale, 0.0),
      new THREE.Vector3(0, 0.16 * hScale, 0.0),
      new THREE.Vector3(0, 0.38 * hScale, 0.022 * wScale),
    ]);
    const sayaGeo = new THREE.TubeGeometry(sayaCurve, 18, 0.022 * wScale, 8, false);
    sayaGeo.scale(0.68, 1.0, 1.35);
    const saya = new THREE.Mesh(sayaGeo, bkMain);
    saya.castShadow = true;
    kGrp.add(saya);

    // Metallic kojiri tip cap at bottom of scabbard + koiguchi collar at mouth
    const kojiri = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * wScale, 0.015 * wScale, 0.045 * hScale, 8), goldMetalMat);
    kojiri.scale.set(0.75, 1, 1.3);
    kojiri.position.set(0, -0.44 * hScale, 0.024 * wScale);
    kGrp.add(kojiri);

    const koiguchi = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * wScale, 0.024 * wScale, 0.03 * hScale, 10), goldMetalMat);
    koiguchi.scale.set(0.72, 1, 1.3);
    koiguchi.position.set(0, 0.37 * hScale, 0.028 * wScale);
    kGrp.add(koiguchi);

    // Decorative braided sageo cord wrap around upper scabbard
    for (let s = 0; s < 4; s++) {
      const cordRing = new THREE.Mesh(new THREE.TorusGeometry(0.024 * wScale, 0.0055 * wScale, 6, 12), bkAccent);
      cordRing.rotation.x = Math.PI / 2;
      cordRing.scale.set(0.74, 1.32, 1);
      cordRing.position.set(0, (0.14 + s * 0.022) * hScale, 0.004 * wScale);
      kGrp.add(cordRing);
    }

    // Ornate circular metallic handguard (tsuba)
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * wScale, 0.048 * wScale, 0.012 * hScale, 14), goldMetalMat);
    tsuba.position.set(0, 0.405 * hScale, 0.032 * wScale);
    tsuba.castShadow = true;
    kGrp.add(tsuba);

    const tsubaCore = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * wScale, 0.036 * wScale, 0.014 * hScale, 12), darkMetal);
    tsubaCore.position.set(0, 0.405 * hScale, 0.032 * wScale);
    tsubaCore.userData.noOutline = true;
    kGrp.add(tsubaCore);

    // Diamond-wrapped katana hilt (tsuka) + pommel (kashira)
    const hiltLen = 0.24 * hScale;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.017 * wScale, 0.019 * wScale, hiltLen, 8), darkMetal);
    hilt.scale.set(0.78, 1, 1.25);
    hilt.position.set(0, 0.41 * hScale + hiltLen * 0.5, 0.044 * wScale);
    hilt.rotation.x = 0.1;
    hilt.castShadow = true;
    kGrp.add(hilt);

    // Alternating tsuka-ito wrap diamonds along hilt
    for (let d = 0; d < 6; d++) {
      const dy = 0.44 * hScale + d * 0.034 * hScale;
      const diamond = new THREE.Mesh(
        new THREE.TorusGeometry(0.019 * wScale, 0.005 * wScale, 5, 8),
        d % 2 === 0 ? handleWrapMat : bkAccent
      );
      diamond.rotation.x = Math.PI / 2 + 0.1;
      diamond.scale.set(0.8, 1.24, 1);
      diamond.position.set(0, dy, 0.036 * wScale + d * 0.003 * wScale);
      diamond.userData.noOutline = true;
      kGrp.add(diamond);
    }

    const kashira = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * wScale, 0.018 * wScale, 0.022 * hScale, 8), goldMetalMat);
    kashira.scale.set(0.8, 1, 1.25);
    kashira.position.set(0, 0.41 * hScale + hiltLen + 0.008 * hScale, 0.056 * wScale);
    kGrp.add(kashira);

    bkGrp.add(kGrp);

    // Full diagonal baldric leather strap holding the katana across the torso
    const baldric = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(kPos.x + 0.12 * wScale, m.torsoHeight * 0.74, kPos.z + 0.01 * wScale),
          new THREE.Vector3(m.chestW * 0.52, m.torsoHeight * 0.99, 0.008),
          new THREE.Vector3(m.chestW * 0.2, m.torsoHeight * 0.74, sampleFrontZ(m.torsoHeight * 0.74, m.chestW * 0.2, 0.012)),
          new THREE.Vector3(-m.chestW * 0.34, m.torsoHeight * 0.38, sampleFrontZ(m.torsoHeight * 0.38, -m.chestW * 0.34, 0.014)),
          new THREE.Vector3(-(m.waistW + chestLayer + 0.018 * wScale), m.torsoHeight * 0.3, 0.0),
          new THREE.Vector3(kPos.x - 0.1 * wScale, m.torsoHeight * 0.38, kPos.z + 0.01 * wScale),
        ],
        0.018 * wScale,
        0.016 * wScale,
        style,
        poly,
        0.34
      ),
      darkLeatherMat
    );
    baldric.userData.noOutline = true;
    bkGrp.add(baldric);
  } else if (acc.back === 'jetpack') {
    const jpZ = zBackMid - 0.088 * wScale;
    const glowMat = ctx.makeMat({ color: '#38BDF8', roughness: 0.16, metalness: 0.25 }, config, wireframe);

    // Central armored chassis bridge + reactor core dial
    const chassis = new THREE.Mesh(
      createBeveledBox(0.24 * wScale, 0.22 * hScale, 0.086 * wScale, 0.016 * wScale, style),
      bkTrim
    );
    chassis.position.set(0, m.torsoHeight * 0.60, jpZ + 0.024 * wScale);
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

    const sternumY = m.torsoHeight * 0.72;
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

      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038 * wScale, 0.062 * wScale, 0.088 * hScale, 14),
        bkTrim
      );
      nozzle.position.set(tx, m.torsoHeight * 0.37, jpZ);
      nozzle.castShadow = true;
      bkGrp.add(nozzle);

      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * wScale, 0.034 * wScale, 0.016 * hScale, 12), glowMat);
      burner.position.set(tx, m.torsoHeight * 0.326, jpZ);
      burner.userData.noOutline = true;
      bkGrp.add(burner);

      const fin = new THREE.Mesh(
        createBeveledBox(0.056 * wScale, 0.12 * hScale, 0.016 * wScale, 0.004, style),
        bkAccent
      );
      fin.position.set(tx + side * 0.065 * wScale, m.torsoHeight * 0.56, jpZ);
      fin.rotation.z = side * -0.22;
      bkGrp.add(fin);

      // Complete harness strap loop from upper chassis over shoulder, down chest, around ribs, and back into lower chassis
      const sx = side * m.chestW * 0.58;
      const harness = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(tx, m.torsoHeight * 0.80, sampleBackZ(m.torsoHeight * 0.80, tx, 0.014)),
            new THREE.Vector3(sx, m.torsoHeight * 1.02, 0.012),
            new THREE.Vector3(sx * 1.04, m.torsoHeight * 0.86, sampleFrontZ(m.torsoHeight * 0.86, sx * 1.04, 0.020)),
            new THREE.Vector3(sx * 1.06, sternumY, sampleFrontZ(sternumY, sx * 1.06, 0.024)),
            new THREE.Vector3(sx * 1.06, m.torsoHeight * 0.56, sampleFrontZ(m.torsoHeight * 0.56, sx * 1.06, 0.022)),
            new THREE.Vector3(side * (m.waistW + chestLayer + 0.020 * wScale), m.torsoHeight * 0.44, 0.012),
            new THREE.Vector3(tx, m.torsoHeight * 0.46, jpZ + 0.04 * wScale),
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

    // Chest harness buckle linking left & right jetpack straps
    const jChestX = m.chestW * 0.6;
    const jSternum = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(-jChestX, sternumY, sampleFrontZ(sternumY, -jChestX, 0.024)),
          new THREE.Vector3(0, sternumY, sampleFrontZ(sternumY, 0, 0.026)),
          new THREE.Vector3(jChestX, sternumY, sampleFrontZ(sternumY, jChestX, 0.024)),
        ],
        0.011 * wScale,
        0.011 * wScale,
        style,
        poly,
        0.4
      ),
      bkTrim
    );
    jSternum.userData.noOutline = true;
    bkGrp.add(jSternum);

    const jClasp = new THREE.Mesh(
      createBeveledBox(0.036 * wScale, 0.028 * hScale, 0.016 * wScale, 0.004, style),
      goldMetalMat
    );
    jClasp.position.set(0, sternumY, sampleFrontZ(sternumY, 0, 0.029));
    jClasp.userData.noOutline = true;
    bkGrp.add(jClasp);
  } else if (acc.back === 'wings_mini') {
    const wingBaseZ = sampleBackZ(m.torsoHeight * 0.74, 0.055 * wScale, 0.018);
    const brightFeather = ctx.makeMat(
      { color: shiftHex(acc.backColor, 0.16), roughness: 0.52, metalness: 0.04 },
      config,
      wireframe
    );

    for (const side of [-1, 1] as const) {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.052 * wScale, m.torsoHeight * 0.76, wingBaseZ);
      wingGroup.rotation.y = -side * 0.28;

      // Sculpted plush curved wing-shoulder mantle arching cleanly from spine
      const mantle = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(0, 0.01 * hScale, 0.01 * wScale),
            new THREE.Vector3(side * 0.12 * wScale, 0.085 * hScale, -0.018 * wScale),
            new THREE.Vector3(side * 0.24 * wScale, 0.05 * hScale, -0.04 * wScale),
          ],
          0.044 * wScale,
          0.028 * wScale,
          style,
          poly,
          0.5
        ),
        brightFeather
      );
      mantle.castShadow = true;
      wingGroup.add(mantle);

      // Tier 1: 6 sculpted airfoil primary pinion feathers fanned gracefully outward & downward
      const primaries = 6;
      for (let f = 0; f < primaries; f++) {
        const t = f / (primaries - 1);
        const fLen = (0.45 - t * 0.16) * wScale;
        const fWid = (0.095 - t * 0.018) * hScale;
        const blade = new THREE.Mesh(
          createAirfoilFeatherGeometry(fLen, fWid, 0.018 * wScale),
          f % 2 === 0 ? brightFeather : bkMain
        );
        blade.scale.x = side;
        blade.position.set(
          side * (0.075 + t * 0.03) * wScale,
          (0.075 - t * 0.145) * hScale,
          (-0.016 - f * 0.005) * wScale
        );
        blade.rotation.z = side * (0.36 - t * 0.94);
        blade.rotation.y = -side * (0.1 + t * 0.08);
        blade.castShadow = true;
        wingGroup.add(blade);
      }

      // Tier 2: 5 sculpted shorter overlapping covert feathers along the upper mantle
      const coverts = 5;
      for (let c = 0; c < coverts; c++) {
        const t = c / (coverts - 1);
        const cLen = (0.28 - t * 0.09) * wScale;
        const cWid = (0.086 - t * 0.016) * hScale;
        const covert = new THREE.Mesh(
          createAirfoilFeatherGeometry(cLen, cWid, 0.02 * wScale),
          bkTrim
        );
        covert.scale.x = side;
        covert.position.set(
          side * (0.05 + t * 0.02) * wScale,
          (0.085 - t * 0.105) * hScale,
          (0.006 - c * 0.004) * wScale
        );
        covert.rotation.z = side * (0.4 - t * 0.8);
        covert.rotation.y = -side * 0.06;
        covert.castShadow = true;
        wingGroup.add(covert);
      }

      bkGrp.add(wingGroup);
    }
  } else if (acc.back === 'demon_wings') {
    // Dramatic bat/dragon-style sculpted demon wings: articulated bone spars, wing-thumb claw & scalloped membranes
    const wingBaseZ = sampleBackZ(m.torsoHeight * 0.74, 0.05 * wScale, 0.016);
    const boneMat = ctx.makeMat(
      { color: shiftHex(acc.backColor, -0.26), roughness: 0.42, metalness: 0.24 },
      config,
      wireframe
    );
    const membraneMat = ctx.makeMat(
      {
        color: acc.backColor,
        roughness: 0.62,
        metalness: 0.08,
        side: THREE.DoubleSide,
      },
      config,
      wireframe
    );
    const clawMat = ctx.makeMat({ color: '#E5DCC8', roughness: 0.32, metalness: 0.12 }, config, wireframe);

    for (const side of [-1, 1] as const) {
      const wingGrp = new THREE.Group();
      wingGrp.position.set(side * 0.055 * wScale, m.torsoHeight * 0.74, wingBaseZ);
      wingGrp.rotation.y = -side * 0.34;

      const root = new THREE.Vector3(0, 0, 0);
      const elbow = new THREE.Vector3(side * 0.14 * wScale, 0.12 * hScale, -0.04 * wScale);
      const wrist = new THREE.Vector3(side * 0.34 * wScale, 0.24 * hScale, -0.09 * wScale);

      // Primary upper wing arm (shoulder -> elbow -> wrist apex)
      const mainArm = new THREE.Mesh(
        createHairLockGeometry(
          [root, elbow, wrist],
          0.026 * wScale,
          0.018 * wScale,
          style,
          poly,
          0.85
        ),
        boneMat
      );
      mainArm.castShadow = true;
      wingGrp.add(mainArm);

      // Sharp curved bone claw spur at wrist apex
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.016 * wScale, 0.075 * hScale, 6), clawMat);
      claw.position.set(wrist.x + side * 0.012 * wScale, wrist.y + 0.036 * hScale, wrist.z + 0.01 * wScale);
      claw.rotation.z = -side * 0.32;
      claw.rotation.x = 0.22;
      wingGrp.add(claw);

      // 4 radiating wing finger tips fanning dramatically from the wrist apex
      const tip1 = new THREE.Vector3(side * 0.64 * wScale, 0.31 * hScale, -0.17 * wScale);
      const tip2 = new THREE.Vector3(side * 0.56 * wScale, 0.02 * hScale, -0.15 * wScale);
      const tip3 = new THREE.Vector3(side * 0.36 * wScale, -0.18 * hScale, -0.11 * wScale);
      const tip4 = new THREE.Vector3(side * 0.14 * wScale, -0.24 * hScale, -0.05 * wScale);
      const lowerAnchor = new THREE.Vector3(side * 0.01 * wScale, -0.14 * hScale, 0.005 * wScale);

      const fingerTips = [tip1, tip2, tip3, tip4];
      for (const tip of fingerTips) {
        const mid = new THREE.Vector3().lerpVectors(wrist, tip, 0.5);
        mid.y += 0.03 * hScale;
        const spar = new THREE.Mesh(
          createHairLockGeometry(
            [wrist, mid, tip],
            0.014 * wScale,
            0.006 * wScale,
            style,
            poly,
            0.85
          ),
          boneMat
        );
        spar.castShadow = true;
        wingGrp.add(spar);
      }

      // Scalloped bat-wing membranes stretched smoothly between adjacent spars
      const panels: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, number]> = [
        [wrist, tip1, tip2, 0.06 * wScale],
        [wrist, tip2, tip3, 0.07 * wScale],
        [elbow, tip3, tip4, 0.065 * wScale],
        [root, tip4, lowerAnchor, 0.04 * wScale],
      ];
      for (const [pRoot, pA, pB, depth] of panels) {
        const panel = new THREE.Mesh(
          createWingMembranePanel(pRoot, pA, pB, depth, 7),
          membraneMat
        );
        panel.castShadow = true;
        wingGrp.add(panel);
      }

      bkGrp.add(wingGrp);
    }
  }

  ctx.addOutline(bkGrp, config);
  ctx.register(ctx.rig.hips, bkGrp);
}
