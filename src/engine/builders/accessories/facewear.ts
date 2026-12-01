import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { createFabricTexture } from '../../textureGenerator';
import { createBeveledBox, createHairLockGeometry } from '../../geometryHelpers';
import { shiftHex } from '../../colorUtils';
import { resolveMaskTopY } from '../../accessories/placement';

/**
 * Multi-part landmark-fitted facewear:
 * - mask_surgical: 3D pleated surgical mask + nose bridge wire + stitched hems + ear loops
 * - bandana_mask: draped V-front bandana + continuous wrap-around band + back knot & tails
 * - cyber_mask: sculpted armored respirator + dual filter canisters + glowing vents + head straps
 * - gas_mask: tactical half-face respirator + central valve + dual ribbed side filter drums + straps
 * - oni_mask: traditional Japanese Menpo demon half-mask + carved tusks/fangs + braided ear cords
 */
export function buildFacewear(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const acc = config.accessories;
  const style = ctx.style;
  const poly = ctx.poly;
  const r = ctx.radius;
  const lm = ctx.landmarks;

  if (acc.facewear === 'none') return;

  const fwGrp = new THREE.Group();
  fwGrp.name = 'Facewear';
  fwGrp.userData.accessoryPart = 'facewear';
  const isCyber = acc.facewear === 'cyber_mask';
  const isSurgical = acc.facewear === 'mask_surgical';
  const isBandana = acc.facewear === 'bandana_mask';
  const isGas = acc.facewear === 'gas_mask';
  const isOni = acc.facewear === 'oni_mask';

  const maskTex =
    isSurgical || isBandana
      ? createFabricTexture({
          pattern: isSurgical ? 'stripes_h' : 'dots',
          primaryColor: acc.facewearColor,
          secondaryColor: shiftHex(acc.facewearColor, isBandana ? 0.24 : 0.14),
          accentColor: config.top.accentColor,
          artStyle: config.artStyle,
          resolution: config.materials.textureResolution,
          filter: config.materials.textureFilter,
          seamDetail: config.materials.seamDetail,
          handPainted: Math.max(0.35, config.materials.handPaintedShading),
        })
      : null;

  const maskMat = ctx.makeMat(
    {
      color: acc.facewearColor,
      map: maskTex,
      roughness: isCyber ? 0.28 : isGas ? 0.52 : isOni ? 0.34 : 0.78,
      metalness: isCyber ? 0.62 : isGas ? 0.22 : isOni ? 0.18 : 0.02,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );

  const trimMat = ctx.makeMat(
    {
      color: shiftHex(acc.facewearColor, isCyber || isGas ? -0.22 : isOni ? -0.26 : 0.18),
      roughness: isCyber || isGas ? 0.28 : 0.66,
      metalness: isCyber ? 0.74 : isGas ? 0.48 : 0.08,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );

  const accentMat = ctx.makeMat(
    {
      color: config.top.accentColor || '#38BDF8',
      roughness: 0.22,
      metalness: 0.45,
    },
    config,
    wireframe
  );

  const strapMat = ctx.makeMat(
    { color: '#1E242E', roughness: 0.68, metalness: 0.08 },
    config,
    wireframe
  );

  const topY = resolveMaskTopY(
    acc.eyewear,
    lm.noseBridge.position.y,
    lm.noseTip.position.y,
    r
  );
  const botY = lm.chinTip.position.y - r * (isBandana ? 0.22 : isOni ? 0.07 : 0.045);
  const maskH = Math.max(r * 0.36, topY - botY);
  const maskCenterY = topY - maskH * 0.5;
  const maskBotY = topY - maskH;
  const jawHalfX = Math.abs(lm.jawLeft.position.x);
  const coversNose = acc.eyewear === 'none';
  const arc = isBandana ? 2.18 : isOni ? 2.08 : 1.98;

  const rxTop = Math.max(jawHalfX + r * 0.09, r * 0.91);
  const rxBot = Math.max(jawHalfX * (isBandana ? 0.82 : 0.9) + r * 0.065, r * 0.72);
  const rzTop = coversNose
    ? Math.max(lm.noseTip.position.z + r * 0.145, lm.mouthCenter.position.z + r * 0.13)
    : Math.max(lm.mouthCenter.position.z + r * 0.125, lm.chinTip.position.z + r * 0.125);
  const rzBot = Math.max(lm.chinTip.position.z + r * 0.11, lm.mouthCenter.position.z * 0.92);

  // Main contoured elliptical face shell (always marked 'face-mask' for raycast verification)
  const mask = new THREE.Mesh(
    createMaskBand(rxTop, rxBot, rzTop, rzBot, maskH, arc, {
      pleats: isSurgical ? 3 : 0,
      vDrape: isBandana ? r * 0.24 : 0,
      angular: isCyber || isGas || isOni,
    }),
    maskMat
  );
  mask.position.set(0, maskCenterY, 0);
  mask.castShadow = true;
  mask.userData.accessoryPart = 'face-mask';
  fwGrp.add(mask);

  // Stitched / armored top and bottom hems
  const hemHeight = r * 0.032;
  const topHem = new THREE.Mesh(
    createMaskBand(rxTop * 1.006, rxTop * 1.006, rzTop * 1.006, rzTop * 1.006, hemHeight, arc, {
      pleats: 0,
      vDrape: 0,
      angular: isCyber || isGas || isOni,
    }),
    trimMat
  );
  topHem.position.set(0, topY - hemHeight * 0.5, 0);
  topHem.userData.accessoryPart = 'face-mask';
  fwGrp.add(topHem);

  if (!isBandana) {
    const botHem = new THREE.Mesh(
      createMaskBand(rxBot * 1.006, rxBot * 1.006, rzBot * 1.006, rzBot * 1.006, hemHeight, arc, {
        pleats: 0,
        vDrape: 0,
        angular: isCyber || isGas || isOni,
      }),
      trimMat
    );
    botHem.position.set(0, maskBotY + hemHeight * 0.5, 0);
    botHem.userData.accessoryPart = 'face-mask';
    fwGrp.add(botHem);
  }

  // Helper for wrap-around tactical head straps connecting front shell edges behind the cranium
  const addHeadStraps = (mat: THREE.Material, thickness: number, yOffsets: number[]) => {
    const headBackZ = -Math.max(r * 0.98, rzTop * 0.82);
    const sideRx = Math.max(rxTop, Math.abs(lm.leftEar.position.x)) + r * 0.035;
    for (const yOff of yOffsets) {
      const strapY = maskCenterY + yOff;
      const edgeX = Math.sin(arc * 0.48) * THREE.MathUtils.lerp(rxBot, rxTop, 0.55);
      const edgeZ = Math.cos(arc * 0.48) * THREE.MathUtils.lerp(rzBot, rzTop, 0.55);
      const strapCurve = createHairLockGeometry(
        [
          new THREE.Vector3(-edgeX, strapY, edgeZ),
          new THREE.Vector3(-sideRx, strapY + r * 0.02, lm.rightEar.position.z - r * 0.05),
          new THREE.Vector3(-sideRx * 0.72, strapY + r * 0.04, headBackZ * 0.78),
          new THREE.Vector3(0, strapY + r * 0.05, headBackZ),
          new THREE.Vector3(sideRx * 0.72, strapY + r * 0.04, headBackZ * 0.78),
          new THREE.Vector3(sideRx, strapY + r * 0.02, lm.leftEar.position.z - r * 0.05),
          new THREE.Vector3(edgeX, strapY, edgeZ),
        ],
        thickness,
        thickness,
        style,
        poly,
        0.38
      );
      const strapMesh = new THREE.Mesh(strapCurve, mat);
      strapMesh.userData.noOutline = true;
      fwGrp.add(strapMesh);
    }
  };

  if (isSurgical) {
    // Metallic nose bridge clip + curved elastic ear loops reaching leftEar / rightEar
    const noseClip = new THREE.Mesh(
      createBeveledBox(r * 0.22, r * 0.026, r * 0.026, r * 0.006, style),
      ctx.goldMetalMat
    );
    noseClip.position.set(0, topY - r * 0.02, rzTop * 1.015);
    noseClip.userData.noOutline = true;
    fwGrp.add(noseClip);

    const elasticMat = ctx.makeMat({ color: '#E2E8F0', roughness: 0.72, metalness: 0.02 }, config, wireframe);
    for (const side of [-1, 1] as const) {
      const earPos = side > 0 ? lm.leftEar.position : lm.rightEar.position;
      const edgeX = side * Math.sin(arc * 0.5) * rxTop;
      const edgeZ = Math.cos(arc * 0.5) * rzTop;
      const loop = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(edgeX, topY - r * 0.05, edgeZ),
            new THREE.Vector3(earPos.x + side * r * 0.035, earPos.y + r * 0.1, earPos.z - r * 0.02),
            new THREE.Vector3(earPos.x + side * r * 0.03, earPos.y - r * 0.12, earPos.z - r * 0.03),
            new THREE.Vector3(edgeX * 0.94, maskBotY + r * 0.06, edgeZ),
          ],
          r * 0.014,
          r * 0.014,
          style,
          poly,
          0.9
        ),
        elasticMat
      );
      loop.userData.noOutline = true;
      fwGrp.add(loop);
    }
  } else if (isBandana) {
    // Continuous cloth wrap-around band connecting front bandana seamlessly to back knot
    const backZ = -Math.max(r * 0.96, rzTop * 0.8);
    const knotY = topY - r * 0.07;
    const edgeX = Math.sin(arc * 0.48) * rxTop;
    const edgeZ = Math.cos(arc * 0.48) * rzTop;
    const sideRx = Math.max(rxTop, Math.abs(lm.leftEar.position.x)) + r * 0.03;

    const wrapBand = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(-edgeX, topY - r * 0.06, edgeZ),
          new THREE.Vector3(-sideRx, knotY + r * 0.01, lm.rightEar.position.z - r * 0.04),
          new THREE.Vector3(-sideRx * 0.72, knotY, backZ * 0.78),
          new THREE.Vector3(0, knotY, backZ),
          new THREE.Vector3(sideRx * 0.72, knotY, backZ * 0.78),
          new THREE.Vector3(sideRx, knotY + r * 0.01, lm.leftEar.position.z - r * 0.04),
          new THREE.Vector3(edgeX, topY - r * 0.06, edgeZ),
        ],
        r * 0.058,
        r * 0.052,
        style,
        poly,
        0.34
      ),
      maskMat
    );
    wrapBand.userData.noOutline = true;
    fwGrp.add(wrapBand);

    // Back knot & twin fluttering cloth tails attached directly to the wrap band
    const knot = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.085, 0), trimMat);
    knot.position.set(0, knotY, backZ - r * 0.015);
    knot.scale.set(1.25, 0.85, 0.8);
    fwGrp.add(knot);

    for (const s of [-1, 1] as const) {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(r * 0.055, r * 0.25, 4), maskMat);
      tail.position.set(s * r * 0.09, knotY - r * 0.11, backZ - r * 0.08);
      tail.rotation.z = s * 0.44;
      tail.rotation.x = -0.34;
      fwGrp.add(tail);
    }
  } else if (isCyber) {
    // Sculpted central respirator vent grille
    const ventBox = new THREE.Mesh(
      createBeveledBox(r * 0.34, maskH * 0.62, r * 0.14, r * 0.025, style),
      trimMat
    );
    ventBox.position.set(0, maskCenterY - r * 0.01, rzTop * 1.02);
    ventBox.userData.accessoryPart = 'face-mask';
    fwGrp.add(ventBox);

    // 3 horizontal glowing/accent intake louvers
    for (let i = -1; i <= 1; i++) {
      const slit = new THREE.Mesh(
        createBeveledBox(r * 0.24, r * 0.028, r * 0.04, r * 0.006, style),
        accentMat
      );
      slit.position.set(0, maskCenterY + i * r * 0.075, rzTop * 1.09);
      slit.userData.noOutline = true;
      fwGrp.add(slit);
    }

    // Dual angled cylindrical filter pods seated cleanly into cheek armor
    for (const side of [-1, 1] as const) {
      const podGroup = new THREE.Group();
      podGroup.position.set(side * (rxBot * 0.56), maskCenterY - r * 0.02, rzTop * 0.76);
      podGroup.rotation.y = side * 0.62;
      podGroup.rotation.x = 0.1;

      const canister = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.135, r * 0.15, r * 0.16, 12), trimMat);
      canister.rotation.x = Math.PI / 2;
      podGroup.add(canister);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.125, r * 0.02, 6, 12), accentMat);
      ring.position.set(0, 0, r * 0.08);
      ring.userData.noOutline = true;
      podGroup.add(ring);

      fwGrp.add(podGroup);
    }

    // Dual wrap-around tactical head straps anchoring the respirator
    addHeadStraps(strapMat, r * 0.026, [maskH * 0.2, -maskH * 0.22]);
  } else if (isGas) {
    // Tactical half-face gas mask respirator: central circular exhalation valve + dual heavy side filter drums
    const snoutZ = rzTop * 1.06;

    // Molded central breathing snout
    const snout = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.16, r * 0.22, r * 0.16, 14),
      trimMat
    );
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, maskCenterY - r * 0.02, snoutZ);
    snout.userData.accessoryPart = 'face-mask';
    fwGrp.add(snout);

    // Circular valve grille + crosshair bars
    const valveRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.15, r * 0.024, 6, 14), accentMat);
    valveRing.position.set(0, maskCenterY - r * 0.02, snoutZ + r * 0.08);
    valveRing.userData.noOutline = true;
    fwGrp.add(valveRing);

    for (const rotZ of [0, Math.PI / 2]) {
      const bar = new THREE.Mesh(
        createBeveledBox(r * 0.26, r * 0.024, r * 0.024, r * 0.005, style),
        strapMat
      );
      bar.position.set(0, maskCenterY - r * 0.02, snoutZ + r * 0.085);
      bar.rotation.z = rotZ;
      bar.userData.noOutline = true;
      fwGrp.add(bar);
    }

    // Dual heavy ribbed chemical filter drums angled outward & downward
    for (const side of [-1, 1] as const) {
      const drumGrp = new THREE.Group();
      drumGrp.position.set(side * (rxBot * 0.64), maskCenterY - r * 0.07, rzTop * 0.72);
      drumGrp.rotation.y = side * 0.78;
      drumGrp.rotation.x = 0.2;

      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.185, r * 0.195, r * 0.22, 14),
        trimMat
      );
      drum.rotation.x = Math.PI / 2;
      drum.castShadow = true;
      drumGrp.add(drum);

      // Ribbed hazard band around drum
      const hazardBand = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.19, r * 0.024, 6, 14),
        accentMat
      );
      hazardBand.position.set(0, 0, r * 0.04);
      hazardBand.userData.noOutline = true;
      drumGrp.add(hazardBand);

      const capMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.13, r * 0.15, r * 0.04, 12),
        strapMat
      );
      capMesh.rotation.x = Math.PI / 2;
      capMesh.position.set(0, 0, r * 0.12);
      capMesh.userData.noOutline = true;
      drumGrp.add(capMesh);

      fwGrp.add(drumGrp);
    }

    // Heavy rubber double head-harness straps
    addHeadStraps(strapMat, r * 0.032, [maskH * 0.24, -maskH * 0.24]);
  } else if (isOni) {
    // Traditional Japanese Oni / Samurai Menpo half-mask with carved brow/nose ridge, grimace, tusks & fangs
    const ivoryMat = ctx.makeMat({ color: '#F5EFE0', roughness: 0.34, metalness: 0.06 }, config, wireframe);
    const mouthDarkMat = ctx.makeMat({ color: '#1A0B0E', roughness: 0.82, metalness: 0.02 }, config, wireframe);
    const cordMat = ctx.makeMat({ color: shiftHex(acc.facewearColor, -0.35), roughness: 0.75, metalness: 0.05 }, config, wireframe);

    // Sculpted fierce nose prow ridge
    const noseRidge = new THREE.Mesh(
      createBeveledBox(r * 0.18, maskH * 0.36, r * 0.12, r * 0.025, style),
      trimMat
    );
    noseRidge.position.set(0, topY - maskH * 0.22, rzTop * 1.03);
    noseRidge.rotation.x = -0.2;
    noseRidge.userData.accessoryPart = 'face-mask';
    fwGrp.add(noseRidge);

    // Dark recessed grimacing mouth cavity + gold lip border
    const mouthY = maskCenterY - maskH * 0.12;
    const mouthZ = rzTop * 1.02;
    const mouthBox = new THREE.Mesh(
      createBeveledBox(r * 0.56, maskH * 0.26, r * 0.06, r * 0.015, style),
      mouthDarkMat
    );
    mouthBox.position.set(0, mouthY, mouthZ);
    mouthBox.userData.accessoryPart = 'face-mask';
    fwGrp.add(mouthBox);

    // Lower curved ivory Oni tusks jutting upward from jaw corners + upper fangs
    for (const side of [-1, 1] as const) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(r * 0.055, r * 0.24, 7), ivoryMat);
      tusk.position.set(side * r * 0.24, mouthY + r * 0.04, mouthZ + r * 0.055);
      tusk.rotation.z = -side * 0.28;
      tusk.rotation.x = 0.26;
      tusk.castShadow = true;
      fwGrp.add(tusk);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(r * 0.036, r * 0.13, 6), ivoryMat);
      fang.position.set(side * r * 0.11, mouthY + r * 0.02, mouthZ + r * 0.035);
      fang.rotation.x = Math.PI - 0.12;
      fang.userData.noOutline = true;
      fwGrp.add(fang);

      // Ornate gold cheek armor flange
      const flange = new THREE.Mesh(
        createBeveledBox(r * 0.14, r * 0.05, r * 0.05, r * 0.01, style),
        ctx.goldMetalMat
      );
      flange.position.set(side * (rxTop * 0.56), maskCenterY + maskH * 0.14, rzTop * 0.86);
      flange.rotation.y = side * 0.52;
      flange.rotation.z = side * 0.22;
      flange.userData.noOutline = true;
      fwGrp.add(flange);
    }

    // Center teeth ridge inside grimace
    for (let t = -1; t <= 1; t++) {
      const tooth = new THREE.Mesh(
        createBeveledBox(r * 0.045, r * 0.05, r * 0.03, r * 0.006, style),
        ivoryMat
      );
      tooth.position.set(t * r * 0.065, mouthY - r * 0.015, mouthZ + r * 0.025);
      tooth.userData.noOutline = true;
      fwGrp.add(tooth);
    }

    // Braided tie cords securing Menpo around the back of the head
    addHeadStraps(cordMat, r * 0.022, [maskH * 0.16, -maskH * 0.18]);
  }

  ctx.addOutline(fwGrp, config);
  ctx.register(ctx.rig.head, fwGrp);
}

interface MaskBandOptions {
  pleats: number;
  vDrape: number;
  angular: boolean;
}

function createMaskBand(
  rxTop: number,
  rxBot: number,
  rzTop: number,
  rzBot: number,
  height: number,
  arc: number,
  opts: MaskBandOptions,
  radialSegments = 24
): THREE.BufferGeometry {
  const heightSegments = opts.pleats > 0 ? 10 : 4;
  const segs = opts.angular ? 12 : radialSegments;
  const geometry = new THREE.CylinderGeometry(
    1,
    1,
    height,
    segs,
    heightSegments,
    true,
    -arc / 2,
    arc
  );
  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const theta = Math.atan2(x, z);
    const t = height > 1e-6 ? (y + height * 0.5) / height : 1; // 0 = bottom, 1 = top
    let rx = THREE.MathUtils.lerp(rxBot, rxTop, t);
    let rz = THREE.MathUtils.lerp(rzBot, rzTop, t);

    // 3D horizontal surgical mask pleats
    if (opts.pleats > 0) {
      const pleatWave = Math.sin(t * Math.PI * opts.pleats * 2) * (height * 0.042);
      const frontMask = Math.max(0, Math.cos(theta));
      rz += pleatWave * frontMask;
    }

    // Center V-point drape on lower edge for bandana
    let finalY = y;
    if (opts.vDrape > 0) {
      const frontPeak = Math.pow(Math.max(0, Math.cos(theta)), 2.2);
      finalY -= (1 - t) * frontPeak * opts.vDrape;
    }

    // Subtle prow nose contour on cyber / gas / oni mask
    if (opts.angular) {
      const prow = Math.pow(Math.max(0, Math.cos(theta)), 3.0);
      rz += prow * (height * 0.14);
      rx *= 1.02;
    }

    position.setXYZ(i, Math.sin(theta) * rx, finalY, Math.cos(theta) * rz);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}
