import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { getRadialSegments, createBeveledBox, createLoftGeometry } from '../../geometryHelpers';
import type { LoftRing } from '../../geometryHelpers';
import { getHairCrownEnvelope } from '../../hair/scalp';
import { HeadSurfaceParams } from '../../anatomy/faceSurface';
import { shiftHex } from '../../colorUtils';
import { helmetHasBuiltInVisor } from '../../accessories/placement';

/**
 * Helper to create a torus arc centered symmetrically around +Z in the XZ plane
 * without Euler Gimbal/XYZ tilt bugs.
 */
function createFrontTorusArc(
  radius: number,
  tube: number,
  radialSegments: number,
  tubularSegments: number,
  arc: number
): THREE.BufferGeometry {
  const geo = new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments, arc);
  // Center [0, arc] around +Y in XY plane, then rotate +PI/2 around X so +Y -> +Z
  geo.rotateZ(Math.PI * 0.5 - arc * 0.5);
  geo.rotateX(Math.PI * 0.5);
  return geo;
}

export function buildHeadwear(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const style = ctx.style;
  const poly = ctx.poly;
  const acc = config.accessories;
  const r = ctx.radius;
  const fw = ctx.faceWidth;
  const cy = ctx.crownY;
  const goldMetalMat = ctx.goldMetalMat;
  const lm = ctx.landmarks;

  if (acc.headwear === 'none') return;

  const headSurfaceParams: HeadSurfaceParams = {
    style,
    radius: r,
    head: config.head,
    gender: config.body.gender,
    eyes: config.eyes,
    age: config.body.age,
    bodyFat: config.body.bodyFat,
  };
  const hairEnv = getHairCrownEnvelope(config, headSurfaceParams, lm);

  const hwGrp = new THREE.Group();
  hwGrp.name = 'Headwear';
  hwGrp.userData.accessoryPart = 'headwear';
  const segs = getRadialSegments(style, poly, 20);

  const isMetallic = acc.headwear === 'helmet' || acc.headwear === 'crown';
  const isTech = acc.headwear === 'headphones';
  const hwMain = ctx.makeMat(
    {
      color: acc.headwearColor,
      roughness: isMetallic ? 0.24 : isTech ? 0.34 : 0.64,
      metalness: isMetallic ? 0.82 : isTech ? 0.45 : 0.05,
    },
    config,
    wireframe
  );
  const hwTrim = ctx.makeMat(
    {
      color: shiftHex(acc.headwearColor, isMetallic ? -0.22 : -0.16),
      roughness: isMetallic ? 0.34 : isTech ? 0.58 : 0.62,
      metalness: isMetallic ? 0.65 : isTech ? 0.2 : 0.08,
    },
    config,
    wireframe
  );
  const hwTrimDouble = ctx.makeMat(
    {
      color: shiftHex(acc.headwearColor, isMetallic ? -0.22 : -0.16),
      roughness: isMetallic ? 0.34 : 0.62,
      metalness: isMetallic ? 0.65 : 0.08,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );
  const hwLight = ctx.makeMat(
    {
      color: shiftHex(acc.headwearColor, 0.16),
      roughness: 0.56,
      metalness: 0.08,
    },
    config,
    wireframe
  );
  const hwAccent = ctx.makeMat(
    { color: config.top.accentColor || '#E9C46A', roughness: 0.3, metalness: 0.42 },
    config,
    wireframe
  );
  const darkMetalMat = ctx.makeMat(
    { color: '#262D38', roughness: 0.32, metalness: 0.72 },
    config,
    wireframe
  );
  const cushionMat = ctx.makeMat(
    { color: '#1E242E', roughness: 0.78, metalness: 0.04 },
    config,
    wireframe
  );

  const envRx = Math.max(r * 1.04 * fw, hairEnv.rx * 1.03);
  const envRz = Math.max(r * 1.06, hairEnv.rz * 1.04);
  const browBandY = Math.max(cy + r * 0.34, hairEnv.browClearY + r * 0.075);
  const domeTopClearY = Math.max(cy + r * 1.22, hairEnv.topY + r * 0.11);

  if (acc.headwear === 'cap') {
    if (style === 'voxel') {
      const capW = Math.max(r * 2.26 * fw, envRx * 2.08);
      const capD = Math.max(r * 2.24, envRz * 2.06);
      const dome = new THREE.Mesh(new THREE.BoxGeometry(capW, r * 0.76, capD), hwMain);
      dome.position.set(0, Math.max(cy + r * 0.88, hairEnv.topY - r * 0.16), -r * 0.02);
      dome.castShadow = true;
      hwGrp.add(dome);

      const brim = new THREE.Mesh(new THREE.BoxGeometry(capW * 0.94, r * 0.14, r * 1.08), hwTrim);
      brim.position.set(0, dome.position.y - r * 0.31, capD * 0.5 + r * 0.38);
      brim.rotation.x = 0.06;
      brim.castShadow = true;
      hwGrp.add(brim);
    } else {
      // Unified tilted cap frame so dome, rim, brim, patch, button, and strap never detach
      const domeBaseY = browBandY - r * 0.14;
      const domeH = Math.max(r * 1.02, domeTopClearY - domeBaseY);
      const capGrp = new THREE.Group();
      capGrp.position.set(0, domeBaseY, -r * 0.03);
      capGrp.rotation.x = -0.07;

      const capRings: LoftRing[] = [
        { y: 0, rx: envRx * 1.11, rz: envRz * 1.11, pleats: 6, pleatAmp: 0.006 },
        { y: domeH * 0.28, rx: envRx * 1.1, rz: envRz * 1.11, pleats: 6, pleatAmp: 0.008 },
        { y: domeH * 0.62, rx: envRx * 0.92, rz: envRz * 0.95, pleats: 6, pleatAmp: 0.006 },
        { y: domeH * 0.88, rx: envRx * 0.54, rz: envRz * 0.56 },
        { y: domeH, rx: envRx * 0.14, rz: envRz * 0.14 },
      ];
      const dome = new THREE.Mesh(
        createLoftGeometry(capRings, segs, true, true, { axialSubdivisions: 1, smoothProfile: true }),
        hwMain
      );
      dome.castShadow = true;
      capGrp.add(dome);

      // Sweatband rim flush at base of dome
      const rimBand = new THREE.Mesh(
        new THREE.TorusGeometry(envRx * 1.1, r * 0.036, 8, segs),
        hwTrim
      );
      rimBand.rotation.x = Math.PI / 2;
      rimBand.scale.set(1, envRz / envRx, 1);
      rimBand.position.set(0, r * 0.025, 0);
      capGrp.add(rimBand);

      // Crown squatchee button seated on apex
      const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.088, 10, 8), hwAccent);
      topBtn.scale.set(1, 0.48, 1);
      topBtn.position.set(0, domeH * 0.99, 0);
      capGrp.add(topBtn);

      // Front embroidered patch crest flush with front dome curve
      const patch = new THREE.Mesh(
        createBeveledBox(r * 0.34, r * 0.22, r * 0.045, r * 0.012, style),
        hwAccent
      );
      patch.position.set(0, domeH * 0.4, envRz * 1.075);
      patch.rotation.x = -0.22;
      patch.userData.noOutline = true;
      capGrp.add(patch);

      // Back snapback strap seated against rear rim
      const strap = new THREE.Mesh(
        createBeveledBox(r * 0.44, r * 0.11, r * 0.06, r * 0.015, style),
        hwTrim
      );
      strap.position.set(0, r * 0.095, -envRz * 1.09);
      capGrp.add(strap);

      // Curved pre-bent athletic visor brim joined seamlessly into base rim
      const brimShape = new THREE.Shape();
      brimShape.absarc(0, 0, envRx * 1.02, 0, Math.PI, false);
      brimShape.lineTo(-envRx * 0.96, -r * 0.24);
      brimShape.lineTo(envRx * 0.96, -r * 0.24);
      brimShape.closePath();
      const brimGeo = new THREE.ExtrudeGeometry(brimShape, {
        depth: r * 0.056,
        bevelEnabled: true,
        bevelThickness: r * 0.018,
        bevelSize: r * 0.018,
        bevelSegments: 2,
        curveSegments: 16,
      });
      brimGeo.rotateX(Math.PI / 2);
      const bp = brimGeo.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const x = bp.getX(i);
        const y = bp.getY(i);
        const z = bp.getZ(i);
        const arch = (x * x) / (r * 3.4);
        const tipDrop = Math.max(0, z) * 0.05;
        bp.setY(i, y - arch - tipDrop);
      }
      bp.needsUpdate = true;
      brimGeo.computeVertexNormals();
      const brim = new THREE.Mesh(brimGeo, hwTrim);
      brim.position.set(0, r * 0.055, envRz * 0.62);
      brim.rotation.x = 0.11;
      brim.castShadow = true;
      capGrp.add(brim);

      hwGrp.add(capGrp);
    }
  } else if (acc.headwear === 'beanie') {
    if (style === 'voxel') {
      const capW = Math.max(r * 2.26 * fw, envRx * 2.1);
      const capD = Math.max(r * 2.26, envRz * 2.08);
      const dome = new THREE.Mesh(new THREE.BoxGeometry(capW, r * 0.96, capD), hwMain);
      dome.position.set(0, Math.max(cy + r * 0.88, hairEnv.topY - r * 0.1), -r * 0.03);
      dome.castShadow = true;
      hwGrp.add(dome);
      const pom = new THREE.Mesh(new THREE.BoxGeometry(r * 0.42, r * 0.42, r * 0.42), hwTrim);
      pom.position.set(0, dome.position.y + r * 0.64, -r * 0.18);
      hwGrp.add(pom);
    } else {
      const cuffY = Math.max(cy + r * 0.44, hairEnv.browClearY + r * 0.14);
      const domeH = Math.max(r * 1.0, domeTopClearY + r * 0.14 - cuffY);

      const beanieGrp = new THREE.Group();
      beanieGrp.position.set(0, cuffY, -r * 0.03);
      beanieGrp.rotation.x = -0.18;

      // Ribbed slouch knit crown
      const beanieRings: LoftRing[] = [
        { y: 0, rx: envRx * 1.03, rz: envRz * 1.05, pleats: 14, pleatAmp: 0.02 },
        { y: domeH * 0.34, rx: envRx * 1.06, rz: envRz * 1.09, pleats: 14, pleatAmp: 0.022 },
        { y: domeH * 0.68, rx: envRx * 0.86, rz: envRz * 0.92, zOffset: -r * 0.07, pleats: 14, pleatAmp: 0.018 },
        { y: domeH * 0.92, rx: envRx * 0.46, rz: envRz * 0.5, zOffset: -r * 0.16 },
        { y: domeH, rx: envRx * 0.15, rz: envRz * 0.15, zOffset: -r * 0.2 },
      ];
      const dome = new THREE.Mesh(
        createLoftGeometry(beanieRings, segs, true, true, { axialSubdivisions: 1, smoothProfile: true }),
        hwMain
      );
      dome.castShadow = true;
      beanieGrp.add(dome);

      // Folded thick ribbed knit cuff
      const cuffH = r * 0.32;
      const cuffGeo = createLoftGeometry(
        [
          { y: -cuffH * 0.5, rx: envRx * 1.07, rz: envRz * 1.09, pleats: 14, pleatAmp: 0.024 },
          { y: 0, rx: envRx * 1.13, rz: envRz * 1.15, pleats: 14, pleatAmp: 0.028 },
          { y: cuffH * 0.5, rx: envRx * 1.09, rz: envRz * 1.11, pleats: 14, pleatAmp: 0.024 },
        ],
        segs,
        true,
        true
      );
      const cuff = new THREE.Mesh(cuffGeo, hwTrim);
      cuff.position.set(0, r * 0.02, 0);
      cuff.castShadow = true;
      beanieGrp.add(cuff);

      // Woven cuff tag patch flush on left brow of cuff
      const tagAngle = 0.38;
      const tag = new THREE.Mesh(
        createBeveledBox(r * 0.22, r * 0.16, r * 0.05, r * 0.01, style),
        hwAccent
      );
      tag.position.set(
        Math.sin(tagAngle) * envRx * 1.12,
        r * 0.02,
        Math.cos(tagAngle) * envRz * 1.14
      );
      tag.rotation.y = tagAngle;
      tag.userData.noOutline = true;
      beanieGrp.add(tag);

      // Multi-faceted fluffy yarn pom-pom seated right on the crown tip
      const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.26, 1), hwLight);
      pom.position.set(0, domeH + r * 0.14, -r * 0.2);
      pom.castShadow = true;
      beanieGrp.add(pom);

      hwGrp.add(beanieGrp);
    }
  } else if (acc.headwear === 'fedora') {
    const brimY = Math.max(cy + r * 0.44, hairEnv.browClearY + r * 0.12);
    const crownH = Math.max(r * 0.78, domeTopClearY + r * 0.22 - brimY);

    // Unified tilted fedora group so brim, crown, ribbon, bow, and feather never drift apart
    const fedoraGrp = new THREE.Group();
    fedoraGrp.position.set(0, brimY, -r * 0.02);
    fedoraGrp.rotation.x = -0.07;

    // Sculpted snap-brim (dipped front, rolled up rear)
    const brimGeo = createLoftGeometry(
      [
        { y: -r * 0.03, rx: envRx * 1.62, rz: envRz * 1.72 },
        { y: r * 0.03, rx: envRx * 1.56, rz: envRz * 1.66 },
        { y: r * 0.05, rx: envRx * 1.02, rz: envRz * 1.06 },
      ],
      segs,
      true,
      true
    );
    const bPos = brimGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bPos.count; i++) {
      const z = bPos.getZ(i);
      const dist = Math.hypot(bPos.getX(i), z);
      const outer = THREE.MathUtils.clamp((dist - envRx) / (envRx * 0.65), 0, 1);
      bPos.setY(i, bPos.getY(i) - Math.sign(z) * Math.pow(Math.abs(z / (envRz * 1.7)), 1.5) * r * 0.14 * outer);
    }
    bPos.needsUpdate = true;
    brimGeo.computeVertexNormals();
    const brim = new THREE.Mesh(brimGeo, hwMain);
    brim.castShadow = true;
    fedoraGrp.add(brim);

    // Classic pinched teardrop crown with sculpted top crease
    const crownGeo = createLoftGeometry(
      [
        { y: r * 0.02, rx: envRx * 1.04, rz: envRz * 1.08, squareness: 0.12 },
        { y: crownH * 0.56, rx: envRx * 0.92, rz: envRz * 0.98, squareness: 0.24 },
        { y: crownH, rx: envRx * 0.72, rz: envRz * 0.84, squareness: 0.34 },
      ],
      segs,
      true,
      true,
      { axialSubdivisions: 2, smoothProfile: true }
    );
    const cPos = crownGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const y = cPos.getY(i);
      const z = cPos.getZ(i);
      if (y > crownH - r * 0.08) {
        const dent = Math.exp(-Math.pow(x / (envRx * 0.32), 2)) * r * 0.14;
        cPos.setY(i, y - dent);
      }
      if (z > envRz * 0.25 && y > r * 0.25) {
        const pinch = Math.exp(-Math.pow((Math.abs(x) - envRx * 0.45) / (envRx * 0.3), 2)) * 0.14;
        cPos.setX(i, x * (1 - pinch));
      }
    }
    cPos.needsUpdate = true;
    crownGeo.computeVertexNormals();
    const crown = new THREE.Mesh(crownGeo, hwMain);
    crown.castShadow = true;
    fedoraGrp.add(crown);

    // Grosgrain hatband ribbon
    const ribbon = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: r * 0.04, rx: envRx * 1.06, rz: envRz * 1.1, squareness: 0.12 },
          { y: r * 0.24, rx: envRx * 1.02, rz: envRz * 1.06, squareness: 0.14 },
        ],
        segs,
        true,
        true
      ),
      hwTrim
    );
    fedoraGrp.add(ribbon);

    // Side bow knot + tucked accent feather seated flush on the left ribbon
    const bow = new THREE.Mesh(createBeveledBox(r * 0.06, r * 0.18, r * 0.22, r * 0.015, style), hwTrim);
    bow.position.set(envRx * 1.03, r * 0.15, r * 0.1);
    fedoraGrp.add(bow);

    const feather = new THREE.Mesh(new THREE.ConeGeometry(r * 0.07, r * 0.44, 5), hwAccent);
    feather.scale.set(0.32, 1, 1.05);
    feather.position.set(envRx * 1.02, r * 0.36, -r * 0.04);
    feather.rotation.x = -0.45;
    feather.rotation.z = -0.18;
    feather.userData.noOutline = true;
    fedoraGrp.add(feather);

    hwGrp.add(fedoraGrp);
  } else if (acc.headwear === 'cowboy_hat') {
    const brimY = Math.max(cy + r * 0.44, hairEnv.browClearY + r * 0.12);
    const crownH = Math.max(r * 0.88, domeTopClearY + r * 0.28 - brimY);

    if (style === 'voxel') {
      const brimW = Math.max(r * 3.4 * fw, envRx * 3.2);
      const brimD = Math.max(r * 3.5, envRz * 3.3);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(brimW, r * 0.14, brimD), hwMain);
      brim.position.set(0, brimY, -r * 0.02);
      brim.castShadow = true;
      hwGrp.add(brim);

      for (const s of [-1, 1] as const) {
        const curl = new THREE.Mesh(new THREE.BoxGeometry(r * 0.26, r * 0.32, brimD * 0.88), hwMain);
        curl.position.set(s * (brimW * 0.5 - r * 0.12), brimY + r * 0.16, -r * 0.02);
        curl.castShadow = true;
        hwGrp.add(curl);
      }

      const crown = new THREE.Mesh(new THREE.BoxGeometry(envRx * 2.02, crownH, envRz * 2.1), hwMain);
      crown.position.set(0, brimY + crownH * 0.5, -r * 0.02);
      crown.castShadow = true;
      hwGrp.add(crown);

      const band = new THREE.Mesh(new THREE.BoxGeometry(envRx * 2.08, r * 0.2, envRz * 2.16), hwTrim);
      band.position.set(0, brimY + r * 0.14, -r * 0.02);
      hwGrp.add(band);
    } else {
      const cowboyGrp = new THREE.Group();
      cowboyGrp.position.set(0, brimY, -r * 0.02);
      cowboyGrp.rotation.x = -0.05;

      // Iconic curved western brim: high rolled sides, dipped front & back
      const brimGeo = createLoftGeometry(
        [
          { y: -r * 0.035, rx: envRx * 1.92, rz: envRz * 2.05 },
          { y: r * 0.03, rx: envRx * 1.88, rz: envRz * 2.0 },
          { y: r * 0.06, rx: envRx * 1.03, rz: envRz * 1.08 },
        ],
        segs,
        true,
        true,
        { axialSubdivisions: 2, smoothProfile: false }
      );
      const bPos = brimGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < bPos.count; i++) {
        const x = bPos.getX(i);
        const z = bPos.getZ(i);
        const dist = Math.hypot(x, z);
        const outer = THREE.MathUtils.clamp((dist - envRx * 1.02) / (envRx * 0.88), 0, 1);
        const sideNorm = Math.abs(x) / (envRx * 1.9);
        const frontBackNorm = Math.abs(z) / (envRz * 2.05);
        // Dramatic upturned side roll + dipped front/rear brim
        const sideLift = Math.pow(sideNorm, 1.7) * r * 0.42 * outer;
        const fbDip = Math.pow(frontBackNorm, 1.6) * r * 0.15 * outer;
        bPos.setY(i, bPos.getY(i) + sideLift - fbDip);
      }
      bPos.needsUpdate = true;
      brimGeo.computeVertexNormals();
      const brim = new THREE.Mesh(brimGeo, hwMain);
      brim.castShadow = true;
      cowboyGrp.add(brim);

      // Tall cattleman-creased crown with deep center valley & dual side dents
      const crownGeo = createLoftGeometry(
        [
          { y: r * 0.03, rx: envRx * 1.04, rz: envRz * 1.1, squareness: 0.14 },
          { y: crownH * 0.52, rx: envRx * 0.96, rz: envRz * 1.04, squareness: 0.22 },
          { y: crownH * 0.88, rx: envRx * 0.84, rz: envRz * 0.94, squareness: 0.28 },
          { y: crownH, rx: envRx * 0.66, rz: envRz * 0.78, squareness: 0.3 },
        ],
        segs,
        true,
        true,
        { axialSubdivisions: 2, smoothProfile: true }
      );
      const cPos = crownGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < cPos.count; i++) {
        const x = cPos.getX(i);
        const y = cPos.getY(i);
        const z = cPos.getZ(i);
        // Cattleman longitudinal center crease
        if (y > crownH * 0.78) {
          const topT = THREE.MathUtils.clamp((y - crownH * 0.78) / (crownH * 0.22), 0, 1);
          const centerValley = Math.exp(-Math.pow(x / (envRx * 0.32), 2)) * r * 0.22 * topT;
          cPos.setY(i, y - centerValley);
        }
        // Subtle front side dimples
        if (y > crownH * 0.35 && z > -envRz * 0.2) {
          const sideIndent =
            Math.exp(-Math.pow((Math.abs(x) - envRx * 0.76) / (envRx * 0.28), 2)) *
            Math.exp(-Math.pow((y - crownH * 0.68) / (crownH * 0.26), 2)) *
            0.14;
          cPos.setX(i, x * (1 - sideIndent));
        }
      }
      cPos.needsUpdate = true;
      crownGeo.computeVertexNormals();
      const crown = new THREE.Mesh(crownGeo, hwMain);
      crown.castShadow = true;
      cowboyGrp.add(crown);

      // Braided leather hatband + decorative gold western concho medallion
      const band = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: r * 0.05, rx: envRx * 1.07, rz: envRz * 1.13, squareness: 0.14 },
            { y: r * 0.25, rx: envRx * 1.04, rz: envRz * 1.1, squareness: 0.16 },
          ],
          segs,
          true,
          true
        ),
        hwTrim
      );
      cowboyGrp.add(band);

      const cord = new THREE.Mesh(
        new THREE.TorusGeometry(envRx * 1.075, r * 0.026, 6, segs),
        hwAccent
      );
      cord.rotation.x = Math.PI / 2;
      cord.scale.set(1, envRz / envRx * 1.05, 1);
      cord.position.set(0, r * 0.15, 0);
      cowboyGrp.add(cord);

      // Western metallic concho buckle on front center-left
      const concho = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.11, r * 0.12, r * 0.04, 10), goldMetalMat);
      concho.rotation.x = Math.PI / 2;
      concho.position.set(0, r * 0.15, envRz * 1.13);
      concho.userData.noOutline = true;
      cowboyGrp.add(concho);

      const conchoGem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.055, 0), hwAccent);
      conchoGem.scale.set(1, 1, 0.5);
      conchoGem.position.set(0, r * 0.15, envRz * 1.155);
      conchoGem.userData.noOutline = true;
      cowboyGrp.add(conchoGem);

      hwGrp.add(cowboyGrp);
    }
  } else if (acc.headwear === 'bucket_hat') {
    const brimY = Math.max(cy + r * 0.42, hairEnv.browClearY + r * 0.11);
    const crownH = Math.max(r * 0.72, domeTopClearY + r * 0.08 - brimY);

    if (style === 'voxel') {
      const brim = new THREE.Mesh(new THREE.BoxGeometry(envRx * 2.86, r * 0.18, envRz * 2.86), hwMain);
      brim.position.set(0, brimY, -r * 0.02);
      brim.castShadow = true;
      hwGrp.add(brim);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(envRx * 2.08, crownH, envRz * 2.1), hwMain);
      crown.position.set(0, brimY + crownH * 0.5, -r * 0.02);
      crown.castShadow = true;
      hwGrp.add(crown);

      const band = new THREE.Mesh(new THREE.BoxGeometry(envRx * 2.14, r * 0.16, envRz * 2.16), hwTrim);
      band.position.set(0, brimY + r * 0.14, -r * 0.02);
      hwGrp.add(band);
    } else {
      const bucketGrp = new THREE.Group();
      bucketGrp.position.set(0, brimY, -r * 0.02);
      bucketGrp.rotation.x = -0.05;

      // Soft downward-sloping 360° stitched bell brim
      const brimGeo = createLoftGeometry(
        [
          { y: -r * 0.22, rx: envRx * 1.5, rz: envRz * 1.54, pleats: 6, pleatAmp: 0.012 },
          { y: -r * 0.16, rx: envRx * 1.46, rz: envRz * 1.5, pleats: 6, pleatAmp: 0.01 },
          { y: r * 0.04, rx: envRx * 1.07, rz: envRz * 1.09 },
        ],
        segs,
        true,
        true,
        { axialSubdivisions: 1, smoothProfile: true }
      );
      const brim = new THREE.Mesh(brimGeo, hwMain);
      brim.castShadow = true;
      bucketGrp.add(brim);

      // Tapered flat-top canvas crown
      const crown = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: r * 0.02, rx: envRx * 1.08, rz: envRz * 1.1 },
            { y: crownH * 0.55, rx: envRx * 1.0, rz: envRz * 1.02 },
            { y: crownH * 0.96, rx: envRx * 0.86, rz: envRz * 0.88 },
            { y: crownH, rx: envRx * 0.78, rz: envRz * 0.8 },
          ],
          segs,
          true,
          true,
          { axialSubdivisions: 1, smoothProfile: true }
        ),
        hwMain
      );
      crown.castShadow = true;
      bucketGrp.add(crown);

      // Contrast stitched seam ring at flat top edge
      const topSeam = new THREE.Mesh(
        new THREE.TorusGeometry(envRx * 0.85, r * 0.024, 6, segs),
        hwTrim
      );
      topSeam.rotation.x = Math.PI / 2;
      topSeam.scale.set(1, envRz / envRx, 1);
      topSeam.position.set(0, crownH * 0.96, 0);
      bucketGrp.add(topSeam);

      // Decorative contrast hatband + small embroidered badge
      const band = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: r * 0.04, rx: envRx * 1.1, rz: envRz * 1.12 },
            { y: r * 0.21, rx: envRx * 1.06, rz: envRz * 1.08 },
          ],
          segs,
          true,
          true
        ),
        hwTrim
      );
      bucketGrp.add(band);

      const badge = new THREE.Mesh(
        createBeveledBox(r * 0.24, r * 0.14, r * 0.04, r * 0.01, style),
        hwAccent
      );
      badge.position.set(0, r * 0.14, envRz * 1.1);
      badge.userData.noOutline = true;
      bucketGrp.add(badge);

      hwGrp.add(bucketGrp);
    }
  } else if (acc.headwear === 'headphones') {
    const earMidY = (lm.leftEar.position.y + lm.rightEar.position.y) * 0.5;
    const earMidZ = (lm.leftEar.position.z + lm.rightEar.position.z) * 0.5;
    const earHalfX = Math.max(
      Math.abs(lm.leftEar.position.x),
      Math.abs(lm.rightEar.position.x),
      envRx * 0.98
    );
    const bandR = earHalfX + r * 0.14;
    const topTargetY = Math.max(domeTopClearY + r * 0.07, hairEnv.topY + r * 0.11);
    const bandHeightScale = Math.max(1.0, (topTargetY - earMidY) / bandR);

    const hpGrp = new THREE.Group();
    hpGrp.position.set(0, earMidY, earMidZ);

    if (style === 'voxel') {
      const archH = topTargetY - earMidY;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(bandR * 2.1, r * 0.18, r * 0.26), hwMain);
      topBar.position.set(0, archH, 0);
      topBar.castShadow = true;
      hpGrp.add(topBar);

      for (const side of [-1, 1] as const) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(r * 0.14, archH, r * 0.22), darkMetalMat);
        strut.position.set(side * (bandR - r * 0.04), archH * 0.5, 0);
        hpGrp.add(strut);

        const cup = new THREE.Mesh(new THREE.BoxGeometry(r * 0.28, r * 0.52, r * 0.46), hwMain);
        cup.position.set(side * (earHalfX + r * 0.1), 0, 0);
        cup.castShadow = true;
        hpGrp.add(cup);
      }
    } else {
      // Sculpted over-head arch band clearing hair crown cleanly
      const archGeo = new THREE.TorusGeometry(bandR, r * 0.088, 10, 26, Math.PI);
      const arch = new THREE.Mesh(archGeo, hwMain);
      arch.scale.set(1.0, bandHeightScale, 1.35);
      arch.castShadow = true;
      hpGrp.add(arch);

      // Soft inner head cushion pad along top of arch
      const padGeo = new THREE.TorusGeometry(bandR * 0.96, r * 0.062, 8, 18, Math.PI * 0.52);
      padGeo.rotateZ(Math.PI * 0.24);
      const pad = new THREE.Mesh(padGeo, cushionMat);
      pad.scale.set(1.0, bandHeightScale, 1.2);
      hpGrp.add(pad);

      // Left & right over-ear studio cups, swivel yokes, metallic plates, and accent LED rings
      for (const side of [-1, 1] as const) {
        const cupX = side * (earHalfX + r * 0.09);

        // Telescoping metal slider yoke
        const slider = new THREE.Mesh(
          createBeveledBox(r * 0.06, r * 0.22, r * 0.1, r * 0.014, style),
          darkMetalMat
        );
        slider.position.set(side * bandR, r * 0.24, 0);
        hpGrp.add(slider);

        // Earcup assembly
        const cupGrp = new THREE.Group();
        cupGrp.position.set(cupX, 0, 0);
        cupGrp.rotation.z = side * 0.06;

        // Soft plush ear cushion torus sealing over the ear
        const earPad = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.22, r * 0.075, 10, 18),
          cushionMat
        );
        earPad.rotation.y = Math.PI / 2;
        earPad.scale.set(0.88, 1.18, 1.0);
        earPad.position.set(-side * r * 0.04, 0, 0);
        cupGrp.add(earPad);

        // Outer acoustic dome housing
        const housing = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.24, r * 0.28, r * 0.16, 18),
          hwMain
        );
        housing.rotation.z = side * (Math.PI / 2);
        housing.scale.set(1.14, 1.0, 0.9);
        housing.position.set(side * r * 0.045, 0, 0);
        housing.castShadow = true;
        cupGrp.add(housing);

        // Outer metallic trim plate + glowing/accent ring
        const plate = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.16, r * 0.18, r * 0.05, 16),
          darkMetalMat
        );
        plate.rotation.z = side * (Math.PI / 2);
        plate.scale.set(1.12, 1.0, 0.88);
        plate.position.set(side * r * 0.12, 0, 0);
        plate.userData.noOutline = true;
        cupGrp.add(plate);

        const accentRing = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.175, r * 0.022, 6, 18),
          hwAccent
        );
        accentRing.rotation.y = Math.PI / 2;
        accentRing.scale.set(0.88, 1.12, 1.0);
        accentRing.position.set(side * r * 0.115, 0, 0);
        accentRing.userData.noOutline = true;
        cupGrp.add(accentRing);

        hpGrp.add(cupGrp);
      }
    }

    hwGrp.add(hpGrp);
  } else if (acc.headwear === 'beret') {
    const beretGroup = new THREE.Group();
    const beretY = Math.max(cy + r * 0.78, hairEnv.topY - r * 0.18);
    beretGroup.position.set(r * 0.08, beretY, -r * 0.04);
    beretGroup.rotation.z = -0.24;
    beretGroup.rotation.x = -0.14;

    // Fitted leather trim headband
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(envRx * 0.96, r * 0.068, 8, segs),
      hwTrim
    );
    band.rotation.x = Math.PI / 2;
    band.scale.set(1.0, envRz / envRx, 1.0);
    band.position.set(0, -r * 0.1, 0);
    beretGroup.add(band);

    // Asymmetric plush draped beret disc
    const puff = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -r * 0.1, rx: envRx * 0.99, rz: envRz * 1.01 },
          { y: r * 0.06, rx: envRx * 1.28, rz: envRz * 1.24, xOffset: r * 0.12 },
          { y: r * 0.26, rx: envRx * 1.36, rz: envRz * 1.32, xOffset: r * 0.16, pleats: 4, pleatAmp: 0.02 },
          { y: r * 0.42, rx: envRx * 1.04, rz: envRz * 1.02, xOffset: r * 0.1 },
          { y: r * 0.49, rx: envRx * 0.32, rz: envRz * 0.32, xOffset: r * 0.05 },
        ],
        segs,
        true,
        true,
        { axialSubdivisions: 1, smoothProfile: true }
      ),
      hwMain
    );
    puff.castShadow = true;
    beretGroup.add(puff);

    // Classic curled beret stem
    const stem = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.036, r * 0.15, 4, 8), hwTrim);
    stem.position.set(r * 0.05, r * 0.54, 0);
    stem.rotation.z = -0.26;
    beretGroup.add(stem);

    // Decorative gold lapel pin seated flush on front-right puff edge
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.075, 0), goldMetalMat);
    pin.scale.set(1, 1, 0.45);
    pin.position.set(-envRx * 0.36, r * 0.1, envRz * 1.15);
    pin.rotation.y = -0.32;
    pin.userData.noOutline = true;
    beretGroup.add(pin);

    hwGrp.add(beretGroup);
  } else if (acc.headwear === 'wizard_hat') {
    const brimY = Math.max(cy + r * 0.44, hairEnv.browClearY + r * 0.12);

    // Organic sculpted wavy wide brim
    const brimGeo = createLoftGeometry(
      [
        { y: brimY - r * 0.04, rx: envRx * 1.98, rz: envRz * 2.02, pleats: 5, pleatAmp: 0.045 },
        { y: brimY + r * 0.04, rx: envRx * 1.92, rz: envRz * 1.96, pleats: 5, pleatAmp: 0.04 },
        { y: brimY + r * 0.12, rx: envRx * 1.06, rz: envRz * 1.08 },
      ],
      segs,
      true,
      true
    );
    const bPos = brimGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bPos.count; i++) {
      const x = bPos.getX(i);
      const z = bPos.getZ(i);
      const dist = Math.hypot(x, z);
      const outer = THREE.MathUtils.clamp((dist - envRx) / (envRx * 0.9), 0, 1);
      const wave = Math.sin(Math.atan2(x, z) * 3 + 0.6) * r * 0.12 * outer;
      bPos.setY(i, bPos.getY(i) + wave);
    }
    bPos.needsUpdate = true;
    brimGeo.computeVertexNormals();
    const brim = new THREE.Mesh(brimGeo, hwMain);
    brim.castShadow = true;
    hwGrp.add(brim);

    // Dramatic bent, crinkled spire cone
    const cone = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: brimY + r * 0.08, rx: envRx * 1.04, rz: envRz * 1.06, xOffset: 0, zOffset: 0 },
          { y: brimY + r * 0.56, rx: envRx * 0.78, rz: envRz * 0.8, xOffset: r * 0.05, zOffset: -r * 0.1, pleats: 4, pleatAmp: 0.028 },
          { y: brimY + r * 1.08, rx: envRx * 0.5, rz: envRz * 0.52, xOffset: r * 0.18, zOffset: -r * 0.28, pleats: 3, pleatAmp: 0.032 },
          { y: brimY + r * 1.56, rx: envRx * 0.24, rz: envRz * 0.25, xOffset: r * 0.36, zOffset: -r * 0.48 },
          { y: brimY + r * 1.94, rx: r * 0.06, rz: r * 0.06, xOffset: r * 0.62, zOffset: -r * 0.62 },
        ],
        segs,
        true,
        true,
        { axialSubdivisions: 1, smoothProfile: true }
      ),
      hwMain
    );
    cone.castShadow = true;
    hwGrp.add(cone);

    // Stitched leather band + framed gold buckle flush on front slope
    const band = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: brimY + r * 0.1, rx: envRx * 1.07, rz: envRz * 1.09 },
          { y: brimY + r * 0.34, rx: envRx * 0.96, rz: envRz * 0.98 },
        ],
        segs,
        true,
        true
      ),
      hwAccent
    );
    hwGrp.add(band);

    const buckleZ = envRz * 1.035;
    const buckleOuter = new THREE.Mesh(
      createBeveledBox(r * 0.36, r * 0.26, r * 0.085, r * 0.02, style),
      goldMetalMat
    );
    buckleOuter.position.set(0, brimY + r * 0.22, buckleZ);
    buckleOuter.rotation.x = -0.18;
    hwGrp.add(buckleOuter);

    const buckleInner = new THREE.Mesh(
      createBeveledBox(r * 0.18, r * 0.13, r * 0.1, r * 0.01, style),
      hwTrim
    );
    buckleInner.position.set(0, brimY + r * 0.22, buckleZ + r * 0.008);
    buckleInner.rotation.x = -0.18;
    buckleInner.userData.noOutline = true;
    hwGrp.add(buckleInner);

    // Connecting cord + hanging crystal charm anchored directly to spire tip
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.018, r * 0.018, r * 0.15, 6),
      goldMetalMat
    );
    cord.position.set(r * 0.62, brimY + r * 1.87, -r * 0.62);
    cord.userData.noOutline = true;
    hwGrp.add(cord);

    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.11, 0), goldMetalMat);
    charm.position.set(r * 0.62, brimY + r * 1.75, -r * 0.62);
    charm.userData.noOutline = true;
    hwGrp.add(charm);
  } else if (acc.headwear === 'helmet') {
    const helmetRx = Math.max(r * 1.18 * fw, Math.abs(lm.leftTemple.position.x) + r * 0.18);
    const helmetRz = Math.max(r * 1.22, lm.foreheadCenter.position.z + r * 0.22);
    const shellY = cy + r * 0.12;
    const shellZ = -r * 0.03;

    // Sculpted armored cranial shell (DoubleSide so lower rim never looks paper-thin)
    const shellMat = ctx.makeMat(
      { color: acc.headwearColor, roughness: 0.24, metalness: 0.82, side: THREE.DoubleSide },
      config,
      wireframe
    );
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, segs, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
      shellMat
    );
    shell.scale.set(helmetRx, r * 1.24, helmetRz);
    shell.position.set(0, shellY, shellZ);
    shell.castShadow = true;
    hwGrp.add(shell);

    // Reinforced brow ridge arch (centered cleanly around +Z without Euler side-tilt)
    const browGeo = createFrontTorusArc(helmetRx * 1.0, r * 0.068, 8, segs, Math.PI * 1.12);
    const browRidge = new THREE.Mesh(browGeo, hwTrim);
    browRidge.scale.set(1.0, 1.0, helmetRz / helmetRx);
    browRidge.position.set(0, cy + r * 0.33, shellZ + r * 0.01);
    browRidge.rotation.x = 0.07;
    hwGrp.add(browRidge);

    // Sculpted cheek guards & ear comm-pods flanking the visor
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(
        createBeveledBox(r * 0.24, r * 0.64, helmetRz * 0.86, r * 0.045, style),
        hwMain
      );
      cheek.position.set(side * (helmetRx * 0.94), cy - r * 0.24, -r * 0.08);
      cheek.rotation.z = -side * 0.14;
      cheek.castShadow = true;
      hwGrp.add(cheek);

      const earPod = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.22, r * 0.12, 12), darkMetalMat);
      earPod.rotation.z = Math.PI / 2;
      earPod.position.set(side * (helmetRx * 1.02), cy + r * 0.02, -r * 0.06);
      hwGrp.add(earPod);

      const earAccent = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.09, r * 0.09, r * 0.14, 10), hwAccent);
      earAccent.rotation.z = Math.PI / 2;
      earAccent.position.set(side * (helmetRx * 1.02), cy + r * 0.02, -r * 0.06);
      earAccent.userData.noOutline = true;
      hwGrp.add(earAccent);
    }

    // Curved dorsal tactical/knight crest ridge hugging the dome contour seamlessly
    const crestArc = Math.PI * 0.72;
    const crestGeo = new THREE.TorusGeometry(r * 1.25, r * 0.095, 8, 18, crestArc);
    crestGeo.rotateZ(Math.PI * 0.5 - crestArc * 0.5);
    crestGeo.rotateY(Math.PI * 0.5);
    const crest = new THREE.Mesh(crestGeo, hwAccent);
    crest.scale.set(0.65, 1.03, helmetRz / (r * 1.24));
    crest.position.set(0, shellY, shellZ);
    crest.castShadow = true;
    hwGrp.add(crest);

    // Double-sided rear neck guard plate
    const neckGuard = new THREE.Mesh(
      new THREE.CylinderGeometry(helmetRx * 0.96, helmetRx * 1.06, r * 0.44, 14, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      hwTrimDouble
    );
    neckGuard.position.set(0, cy - r * 0.38, -r * 0.04);
    neckGuard.scale.set(1, 1, helmetRz / helmetRx);
    hwGrp.add(neckGuard);

    if (helmetHasBuiltInVisor(acc.headwear)) {
      const visorMat = ctx.makeMat({ color: '#0F172A', isGlass: true, opacity: 0.84, side: THREE.DoubleSide }, config, wireframe);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(helmetRx * 1.0, helmetRx * 0.97, r * 0.48, segs, 1, true, -0.82, 1.64),
        visorMat
      );
      visor.scale.set(1.0, 1, helmetRz / helmetRx);
      visor.position.set(0, (lm.leftEye.position.y + lm.rightEye.position.y) * 0.5 + r * 0.02, shellZ + r * 0.03);
      visor.userData.noOutline = true;
      hwGrp.add(visor);

      // Double-sided chin guard bar below visor
      const chinBar = new THREE.Mesh(
        new THREE.CylinderGeometry(helmetRx * 0.96, helmetRx * 0.84, r * 0.24, 16, 1, true, -0.76, 1.52),
        hwTrimDouble
      );
      chinBar.scale.set(1, 1, helmetRz / helmetRx);
      chinBar.position.set(0, lm.chinTip.position.y + r * 0.06, shellZ + r * 0.02);
      hwGrp.add(chinBar);
    }
  } else if (acc.headwear === 'crown') {
    const crownRad = THREE.MathUtils.clamp(envRx * 0.74, r * 0.72, r * 0.92);
    const crownBaseY =
      config.hair.style === 'curly_afro'
        ? hairEnv.topY + r * 0.03
        : Math.max(lm.crownTop.position.y - r * 0.05, hairEnv.topY - r * 0.11);

    const crownGrp = new THREE.Group();
    crownGrp.position.set(0, crownBaseY, -r * 0.04);
    crownGrp.rotation.x = -0.09;

    // Inner royal velvet liner cap
    const velvetMat = ctx.makeMat(
      { color: shiftHex(config.top.accentColor || '#991B1B', -0.25), roughness: 0.86, metalness: 0.02 },
      config,
      wireframe
    );
    const velvet = new THREE.Mesh(
      new THREE.SphereGeometry(crownRad * 0.9, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      velvetMat
    );
    velvet.scale.set(1, 0.52, 1);
    velvet.position.set(0, r * 0.1, 0);
    crownGrp.add(velvet);

    // Sculpted flared royal circlet band with upper/lower beaded trim
    const band = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: 0, rx: crownRad * 0.98, rz: crownRad * 1.0 },
          { y: r * 0.16, rx: crownRad * 1.02, rz: crownRad * 1.04 },
          { y: r * 0.3, rx: crownRad * 1.1, rz: crownRad * 1.12 },
        ],
        segs,
        true,
        true
      ),
      hwMain
    );
    band.castShadow = true;
    crownGrp.add(band);

    for (const rimY of [0.02, r * 0.29]) {
      const trim = new THREE.Mesh(new THREE.TorusGeometry(crownRad * (rimY > 0.05 ? 1.09 : 0.99), r * 0.028, 6, segs), hwTrim);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, rimY, 0);
      crownGrp.add(trim);
    }

    // 6 royal spires with top pearl finials & properly radially-oriented bezel-set faceted gems
    const spireCount = 6;
    const bezelBaseGeo = new THREE.CylinderGeometry(r * 0.092, r * 0.098, r * 0.044, 8);
    bezelBaseGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < spireCount; i++) {
      const a = (i / spireCount) * Math.PI * 2;
      const isFront = i === 0;
      const spireH = isFront ? r * 0.44 : r * 0.34;
      const sx = Math.sin(a) * crownRad * 1.08;
      const sz = Math.cos(a) * crownRad * 1.1;

      const pt = new THREE.Mesh(new THREE.ConeGeometry(r * 0.145, spireH, 4), hwMain);
      pt.position.set(sx, r * 0.28 + spireH * 0.48, sz);
      pt.rotation.y = a;
      pt.castShadow = true;
      crownGrp.add(pt);

      // Top pearl/gold finial sphere
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(r * 0.052, 8, 6), hwLight);
      pearl.position.set(sx, r * 0.28 + spireH + r * 0.02, sz);
      pearl.userData.noOutline = true;
      crownGrp.add(pearl);

      // Radially oriented bezel-set jewel flush against the band
      const bezel = new THREE.Mesh(bezelBaseGeo, hwTrim);
      bezel.rotation.y = a;
      bezel.position.set(Math.sin(a) * crownRad * 1.045, r * 0.15, Math.cos(a) * crownRad * 1.065);
      bezel.userData.noOutline = true;
      crownGrp.add(bezel);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.072, 0), hwAccent);
      gem.scale.set(0.95, 1.15, 0.65);
      gem.position.set(Math.sin(a) * crownRad * 1.075, r * 0.15, Math.cos(a) * crownRad * 1.095);
      gem.rotation.y = a;
      gem.userData.noOutline = true;
      crownGrp.add(gem);
    }
    hwGrp.add(crownGrp);
  } else if (acc.headwear === 'headband') {
    const isAfro = config.hair.style === 'curly_afro';
    if (isAfro) {
      const bandRx = Math.max(
        r * 1.09 * fw,
        (Math.abs(lm.leftTemple.position.x) + Math.abs(lm.rightTemple.position.x)) * 0.56
      );
      const bandRz = Math.max(hairEnv.foreheadZ * 1.12, r * 1.07);
      const bandH = r * 0.16;
      const bandY = hairEnv.browClearY + r * 0.02;
      const wrapBand = new THREE.Mesh(
        createLoftGeometry(
          [
            { y: -bandH * 0.5, rx: bandRx * 0.99, rz: bandRz * 0.99 },
            { y: 0, rx: bandRx * 1.03, rz: bandRz * 1.04 },
            { y: bandH * 0.5, rx: bandRx * 1.01, rz: bandRz * 1.015 },
          ],
          segs,
          true,
          true,
          { axialSubdivisions: 1, smoothProfile: true }
        ),
        hwMain
      );
      wrapBand.position.set(0, bandY, 0);
      wrapBand.rotation.x = -0.05;
      wrapBand.castShadow = true;
      hwGrp.add(wrapBand);

      const knot = new THREE.Mesh(
        createBeveledBox(r * 0.26, r * 0.15, r * 0.085, r * 0.032, style),
        hwTrim
      );
      knot.position.set(0, bandY + r * 0.008, bandRz * 1.045);
      knot.rotation.x = -0.05;
      hwGrp.add(knot);
    } else {
      const bandR = Math.max(r * 1.02 * fw, envRx * 0.99);
      const bandOriginY = cy + r * 0.12;
      const bandOriginZ = r * 0.02;
      const targetTopY = hairEnv.topY + r * 0.04;
      const bandHeightScale = Math.max(1.0, (targetTopY - bandOriginY) / bandR);
      const tiltX = 0.16;

      const bandGrp = new THREE.Group();
      bandGrp.position.set(0, bandOriginY, bandOriginZ);
      bandGrp.rotation.x = tiltX;

      // Sculpted padded arch band clearing temples cleanly
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(bandR, r * 0.09, 10, 24, Math.PI * 1.02),
        hwMain
      );
      band.scale.set(1.0, bandHeightScale, 0.72);
      band.rotation.z = -Math.PI * 0.01;
      band.castShadow = true;
      bandGrp.add(band);

      // Decorative twin twisted knot pillows + gold clasp centered directly on arch crown
      const crownLocalY = bandR * bandHeightScale + r * 0.02;
      for (const s of [-1, 1] as const) {
        const lobe = new THREE.Mesh(
          createBeveledBox(r * 0.22, r * 0.13, r * 0.14, r * 0.04, style),
          s > 0 ? hwTrim : hwMain
        );
        lobe.position.set(s * r * 0.1, crownLocalY, 0);
        lobe.rotation.z = s * 0.24;
        bandGrp.add(lobe);
      }

      const clasp = new THREE.Mesh(createBeveledBox(r * 0.1, r * 0.14, r * 0.15, r * 0.02, style), goldMetalMat);
      clasp.position.set(0, crownLocalY + r * 0.005, 0);
      clasp.userData.noOutline = true;
      bandGrp.add(clasp);

      hwGrp.add(bandGrp);
    }
  }

  ctx.addOutline(hwGrp, config);
  ctx.register(ctx.rig.head, hwGrp);
}
