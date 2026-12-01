import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { createFabricTexture } from '../../textureGenerator';
import { createBeveledBox, createHairLockGeometry } from '../../geometryHelpers';
import { shiftHex } from '../../colorUtils';
import { resolveMaskTopY } from '../../accessories/placement';

/**
 * Recreated multi-part landmark-fitted facewear:
 * - mask_surgical: 3D pleated surgical mask + nose bridge wire + stitched hems + ear loops
 * - bandana_mask: draped V-front cowboy/street bandana + back knot & flowing tails
 * - cyber_mask: sculpted armored respirator + dual filter canisters + glowing vents + cheek straps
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

  const maskTex = !isCyber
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
      roughness: isCyber ? 0.28 : 0.78,
      metalness: isCyber ? 0.62 : 0.02,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );

  const trimMat = ctx.makeMat(
    {
      color: shiftHex(acc.facewearColor, isCyber ? -0.22 : 0.18),
      roughness: isCyber ? 0.24 : 0.7,
      metalness: isCyber ? 0.74 : 0.04,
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

  const topY = resolveMaskTopY(
    acc.eyewear,
    lm.noseBridge.position.y,
    lm.noseTip.position.y,
    r
  );
  const botY = lm.chinTip.position.y - r * (isBandana ? 0.22 : 0.045);
  const maskH = Math.max(r * 0.36, topY - botY);
  const maskCenterY = topY - maskH * 0.5;
  const maskBotY = topY - maskH;
  const jawHalfX = Math.abs(lm.jawLeft.position.x);
  const coversNose = acc.eyewear === 'none';
  const arc = isBandana ? 2.18 : 1.98;

  const rxTop = Math.max(jawHalfX + r * 0.09, r * 0.91);
  const rxBot = Math.max(jawHalfX * (isBandana ? 0.82 : 0.9) + r * 0.065, r * 0.72);
  const rzTop = coversNose
    ? Math.max(lm.noseTip.position.z + r * 0.145, lm.mouthCenter.position.z + r * 0.13)
    : Math.max(lm.mouthCenter.position.z + r * 0.125, lm.chinTip.position.z + r * 0.125);
  const rzBot = Math.max(lm.chinTip.position.z + r * 0.11, lm.mouthCenter.position.z * 0.92);

  // Main contoured elliptical face shell (with 3D horizontal pleats for surgical, V-drape for bandana, angular facet for cyber)
  const mask = new THREE.Mesh(
    createMaskBand(rxTop, rxBot, rzTop, rzBot, maskH, arc, {
      pleats: isSurgical ? 3 : 0,
      vDrape: isBandana ? r * 0.24 : 0,
      angular: isCyber,
    }),
    maskMat
  );
  mask.position.set(0, maskCenterY, 0);
  mask.castShadow = true;
  mask.userData.accessoryPart = 'face-mask';
  fwGrp.add(mask);

  // Stitched top and bottom hems
  const hemHeight = r * 0.032;
  const topHem = new THREE.Mesh(
    createMaskBand(rxTop * 1.006, rxTop * 1.006, rzTop * 1.006, rzTop * 1.006, hemHeight, arc, {
      pleats: 0,
      vDrape: 0,
      angular: isCyber,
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
        angular: isCyber,
      }),
      trimMat
    );
    botHem.position.set(0, maskBotY + hemHeight * 0.5, 0);
    botHem.userData.accessoryPart = 'face-mask';
    fwGrp.add(botHem);
  }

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
    // Back knot & twin fluttering cloth tails behind the neck
    const backZ = -Math.max(r * 0.96, rzTop * 0.78);
    const knot = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.08, 0), trimMat);
    knot.position.set(0, topY - r * 0.06, backZ);
    knot.scale.set(1.25, 0.85, 0.8);
    fwGrp.add(knot);

    for (const s of [-1, 1] as const) {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(r * 0.052, r * 0.24, 4), maskMat);
      tail.position.set(s * r * 0.09, topY - r * 0.17, backZ - r * 0.08);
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
    ventBox.position.set(0, maskCenterY - r * 0.01, rzTop * 0.98);
    ventBox.userData.accessoryPart = 'face-mask';
    fwGrp.add(ventBox);

    // 3 horizontal glowing/accent intake louvers
    for (let i = -1; i <= 1; i++) {
      const slit = new THREE.Mesh(
        createBeveledBox(r * 0.24, r * 0.028, r * 0.04, r * 0.006, style),
        accentMat
      );
      slit.position.set(0, maskCenterY + i * r * 0.075, rzTop * 1.055);
      slit.userData.noOutline = true;
      fwGrp.add(slit);
    }

    // Dual angled cylindrical filter pods on cheeks
    for (const side of [-1, 1] as const) {
      const podGroup = new THREE.Group();
      podGroup.position.set(side * (rxBot * 0.56), maskCenterY - r * 0.03, rzTop * 0.72);
      podGroup.rotation.y = side * 0.62;
      podGroup.rotation.x = 0.12;

      const canister = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.135, r * 0.15, r * 0.16, 12), trimMat);
      canister.rotation.x = Math.PI / 2;
      podGroup.add(canister);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.125, r * 0.02, 6, 12), accentMat);
      ring.position.set(0, 0, r * 0.08);
      ring.userData.noOutline = true;
      podGroup.add(ring);

      fwGrp.add(podGroup);
    }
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
  const segs = opts.angular ? 10 : radialSegments;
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

    // Subtle prow nose contour on cyber mask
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
