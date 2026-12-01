import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { getRadialSegments, createBeveledBox, createLoftGeometry } from '../../geometryHelpers';
import type { LoftRing } from '../../geometryHelpers';
import { getHairCrownEnvelope } from '../../hair/scalp';
import { HeadSurfaceParams } from '../../anatomy/faceSurface';
import { shiftHex } from '../../colorUtils';
import { helmetHasBuiltInVisor } from '../../accessories/placement';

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
  const hwMain = ctx.makeMat(
    {
      color: acc.headwearColor,
      roughness: isMetallic ? 0.24 : 0.64,
      metalness: isMetallic ? 0.82 : 0.05,
    },
    config,
    wireframe
  );
  const hwTrim = ctx.makeMat(
    {
      color: shiftHex(acc.headwearColor, isMetallic ? -0.22 : -0.16),
      roughness: isMetallic ? 0.34 : 0.62,
      metalness: isMetallic ? 0.65 : 0.08,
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
      brim.position.set(0, Math.max(cy + r * 0.54, hairEnv.browClearY + r * 0.12), capD * 0.5 + r * 0.38);
      brim.rotation.x = 0.06;
      brim.castShadow = true;
      hwGrp.add(brim);
    } else {
      const domeBaseY = browBandY - r * 0.2;
      const domeH = Math.max(r * 1.06, domeTopClearY - domeBaseY);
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
      dome.position.set(0, domeBaseY, -r * 0.03);
      dome.rotation.x = -0.07;
      dome.castShadow = true;
      hwGrp.add(dome);

      // Sweatband rim along base
      const rimBand = new THREE.Mesh(
        new THREE.TorusGeometry(envRx * 1.1, r * 0.036, 8, segs),
        hwTrim
      );
      rimBand.rotation.x = Math.PI / 2 - 0.07;
      rimBand.scale.set(1, envRz / envRx, 1);
      rimBand.position.set(0, domeBaseY + r * 0.03, -r * 0.03);
      hwGrp.add(rimBand);

      // Crown squatchee button
      const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.088, 10, 8), hwAccent);
      topBtn.scale.set(1, 0.48, 1);
      topBtn.position.set(0, domeBaseY + domeH * 0.99, -r * 0.03 - domeH * Math.sin(0.07));
      hwGrp.add(topBtn);

      // Front embroidered patch crest
      const patch = new THREE.Mesh(
        createBeveledBox(r * 0.34, r * 0.22, r * 0.045, r * 0.012, style),
        hwAccent
      );
      patch.position.set(0, domeBaseY + domeH * 0.44, envRz * 1.07);
      patch.rotation.x = -0.26;
      patch.userData.noOutline = true;
      hwGrp.add(patch);

      // Back snapback strap
      const strap = new THREE.Mesh(
        createBeveledBox(r * 0.44, r * 0.11, r * 0.06, r * 0.015, style),
        hwTrim
      );
      strap.position.set(0, domeBaseY + r * 0.11, -envRz * 1.11);
      hwGrp.add(strap);

      // Curved pre-bent athletic visor brim
      const brimShape = new THREE.Shape();
      brimShape.absarc(0, 0, envRx * 1.02, 0, Math.PI, false);
      brimShape.lineTo(-envRx * 0.95, -r * 0.16);
      brimShape.lineTo(envRx * 0.95, -r * 0.16);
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
      brim.position.set(0, browBandY + r * 0.03, envRz * 0.62);
      brim.rotation.x = 0.08;
      brim.castShadow = true;
      hwGrp.add(brim);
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
      dome.position.set(0, cuffY, -r * 0.03);
      dome.rotation.x = -0.18;
      dome.castShadow = true;
      hwGrp.add(dome);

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
      cuff.position.set(0, cuffY + r * 0.02, -r * 0.03);
      cuff.rotation.x = -0.18;
      cuff.castShadow = true;
      hwGrp.add(cuff);

      // Woven cuff tag patch on left brow
      const tag = new THREE.Mesh(
        createBeveledBox(r * 0.22, r * 0.16, r * 0.05, r * 0.01, style),
        hwAccent
      );
      tag.position.set(envRx * 0.42, cuffY + r * 0.04, envRz * 1.09);
      tag.rotation.y = 0.36;
      tag.rotation.x = -0.16;
      tag.userData.noOutline = true;
      hwGrp.add(tag);

      // Multi-faceted fluffy yarn pom-pom
      const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.26, 1), hwLight);
      pom.position.set(
        0,
        cuffY + domeH * Math.cos(0.18) + r * 0.14,
        -r * 0.03 - domeH * Math.sin(0.18) - r * 0.19
      );
      pom.castShadow = true;
      hwGrp.add(pom);
    }
  } else if (acc.headwear === 'fedora') {
    const brimY = Math.max(cy + r * 0.44, hairEnv.browClearY + r * 0.12);
    const crownTopY = Math.max(brimY + r * 0.78, domeTopClearY + r * 0.22);

    // Sculpted snap-brim (dipped front, rolled up rear)
    const brimGeo = createLoftGeometry(
      [
        { y: brimY - r * 0.03, rx: envRx * 1.62, rz: envRz * 1.72 },
        { y: brimY + r * 0.03, rx: envRx * 1.56, rz: envRz * 1.66 },
        { y: brimY + r * 0.05, rx: envRx * 1.02, rz: envRz * 1.06 },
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
      // Dip front edge down, curl back edge up
      bPos.setY(i, bPos.getY(i) - Math.sign(z) * Math.pow(Math.abs(z / (envRz * 1.7)), 1.5) * r * 0.14 * outer);
    }
    bPos.needsUpdate = true;
    brimGeo.computeVertexNormals();
    const brim = new THREE.Mesh(brimGeo, hwMain);
    brim.rotation.x = -0.07;
    brim.castShadow = true;
    hwGrp.add(brim);

    // Classic pinched teardrop crown with sculpted top crease
    const crownGeo = createLoftGeometry(
      [
        { y: brimY + r * 0.02, rx: envRx * 1.04, rz: envRz * 1.08, squareness: 0.12 },
        { y: THREE.MathUtils.lerp(brimY, crownTopY, 0.56), rx: envRx * 0.92, rz: envRz * 0.98, squareness: 0.24 },
        { y: crownTopY, rx: envRx * 0.72, rz: envRz * 0.84, squareness: 0.34 },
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
      // Center crown dent on top cap
      if (y > crownTopY - r * 0.08) {
        const dent = Math.exp(-Math.pow(x / (envRx * 0.32), 2)) * r * 0.14;
        cPos.setY(i, y - dent);
      }
      // Front side pinches
      if (z > envRz * 0.25 && y > brimY + r * 0.25) {
        const pinch = Math.exp(-Math.pow((Math.abs(x) - envRx * 0.45) / (envRx * 0.3), 2)) * 0.14;
        cPos.setX(i, x * (1 - pinch));
      }
    }
    cPos.needsUpdate = true;
    crownGeo.computeVertexNormals();
    const crown = new THREE.Mesh(crownGeo, hwMain);
    crown.rotation.x = -0.07;
    crown.castShadow = true;
    hwGrp.add(crown);

    // Grosgrain hatband ribbon
    const ribbon = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: brimY + r * 0.04, rx: envRx * 1.06, rz: envRz * 1.1, squareness: 0.12 },
          { y: brimY + r * 0.24, rx: envRx * 1.02, rz: envRz * 1.06, squareness: 0.14 },
        ],
        segs,
        true,
        true
      ),
      hwTrim
    );
    ribbon.rotation.x = -0.07;
    hwGrp.add(ribbon);

    // Side bow knot + tucked accent feather
    const bow = new THREE.Mesh(createBeveledBox(r * 0.06, r * 0.18, r * 0.22, r * 0.015, style), hwTrim);
    bow.position.set(envRx * 1.04, brimY + r * 0.16, r * 0.12);
    hwGrp.add(bow);

    const feather = new THREE.Mesh(new THREE.ConeGeometry(r * 0.07, r * 0.44, 5), hwAccent);
    feather.scale.set(0.32, 1, 1.05);
    feather.position.set(envRx * 1.04, brimY + r * 0.38, -r * 0.04);
    feather.rotation.x = -0.45;
    feather.rotation.z = -0.18;
    feather.userData.noOutline = true;
    hwGrp.add(feather);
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

    // Decorative gold lapel pin on front edge
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.075, 0), goldMetalMat);
    pin.scale.set(1, 1, 0.45);
    pin.position.set(-envRx * 0.45, r * 0.08, envRz * 1.06);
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

    // Stitched leather band + framed gold buckle + arcane crystal charm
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

    const buckleOuter = new THREE.Mesh(
      createBeveledBox(r * 0.36, r * 0.28, r * 0.09, r * 0.02, style),
      goldMetalMat
    );
    buckleOuter.position.set(0, brimY + r * 0.22, envRz * 1.05);
    hwGrp.add(buckleOuter);

    const buckleInner = new THREE.Mesh(
      createBeveledBox(r * 0.18, r * 0.14, r * 0.105, r * 0.01, style),
      hwTrim
    );
    buckleInner.position.set(0, brimY + r * 0.22, envRz * 1.06);
    buckleInner.userData.noOutline = true;
    hwGrp.add(buckleInner);

    // Star/crystal charm dangling near the curled tip
    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.11, 0), goldMetalMat);
    charm.position.set(r * 0.62, brimY + r * 1.82, -r * 0.62);
    charm.userData.noOutline = true;
    hwGrp.add(charm);
  } else if (acc.headwear === 'helmet') {
    const helmetRx = Math.max(r * 1.18 * fw, Math.abs(lm.leftTemple.position.x) + r * 0.18);
    const helmetRz = Math.max(r * 1.22, lm.foreheadCenter.position.z + r * 0.22);

    // Sculpted armored cranial shell
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, segs, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hwMain
    );
    shell.scale.set(helmetRx, r * 1.24, helmetRz);
    shell.position.set(0, cy + r * 0.12, -r * 0.03);
    shell.castShadow = true;
    hwGrp.add(shell);

    // Reinforced brow ridge arch
    const browRidge = new THREE.Mesh(
      new THREE.TorusGeometry(helmetRx * 0.99, r * 0.072, 8, segs, Math.PI * 1.15),
      hwTrim
    );
    browRidge.rotation.x = Math.PI / 2 + 0.08;
    browRidge.rotation.z = -Math.PI * 0.075;
    browRidge.scale.set(1.0, helmetRz / helmetRx, 1.0);
    browRidge.position.set(0, cy + r * 0.34, -r * 0.02);
    hwGrp.add(browRidge);

    // Sculpted cheek guards & chin bar flanking the visor
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(
        createBeveledBox(r * 0.24, r * 0.64, helmetRz * 0.86, r * 0.045, style),
        hwMain
      );
      cheek.position.set(side * (helmetRx * 0.94), cy - r * 0.24, -r * 0.08);
      cheek.rotation.z = -side * 0.14;
      cheek.castShadow = true;
      hwGrp.add(cheek);

      // Side ear comm-pod / hinge rivet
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

    // Center tactical/knight crest ridge
    const crest = new THREE.Mesh(
      createBeveledBox(r * 0.18, r * 0.34, helmetRz * 1.48, r * 0.045, style),
      hwAccent
    );
    crest.position.set(0, cy + r * 1.28, -r * 0.08);
    crest.rotation.x = -0.06;
    crest.castShadow = true;
    hwGrp.add(crest);

    // Rear neck guard plate
    const neckGuard = new THREE.Mesh(
      new THREE.CylinderGeometry(helmetRx * 0.96, helmetRx * 1.06, r * 0.44, 14, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      hwTrim
    );
    neckGuard.position.set(0, cy - r * 0.38, -r * 0.04);
    neckGuard.scale.set(1, 1, helmetRz / helmetRx);
    hwGrp.add(neckGuard);

    if (helmetHasBuiltInVisor(acc.headwear)) {
      const visorMat = ctx.makeMat({ color: '#0F172A', isGlass: true, opacity: 0.82 }, config, wireframe);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(helmetRx * 1.0, helmetRx * 0.97, r * 0.48, segs, 1, true, -0.82, 1.64),
        visorMat
      );
      visor.scale.set(1.0, 1, helmetRz / helmetRx);
      visor.position.set(0, (lm.leftEye.position.y + lm.rightEye.position.y) * 0.5 + r * 0.02, 0.015);
      visor.userData.noOutline = true;
      hwGrp.add(visor);

      // Chin guard bar below visor
      const chinBar = new THREE.Mesh(
        new THREE.CylinderGeometry(helmetRx * 0.96, helmetRx * 0.84, r * 0.24, 16, 1, true, -0.76, 1.52),
        hwTrim
      );
      chinBar.scale.set(1, 1, helmetRz / helmetRx);
      chinBar.position.set(0, lm.chinTip.position.y + r * 0.06, 0.01);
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

    // 6 royal spires with top pearl finials & bezel-set faceted gems
    const spireCount = 6;
    for (let i = 0; i < spireCount; i++) {
      const a = (i / spireCount) * Math.PI * 2;
      const isFront = i === 0;
      const spireH = isFront ? r * 0.44 : r * 0.34;
      const sx = Math.sin(a) * crownRad * 1.04;
      const sz = Math.cos(a) * crownRad * 1.06;

      const pt = new THREE.Mesh(new THREE.ConeGeometry(r * 0.15, spireH, 4), hwMain);
      pt.position.set(sx, r * 0.28 + spireH * 0.48, sz);
      pt.rotation.y = a;
      pt.castShadow = true;
      crownGrp.add(pt);

      // Top pearl/gold finial sphere
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(r * 0.052, 8, 6), hwLight);
      pearl.position.set(sx, r * 0.28 + spireH + r * 0.02, sz);
      pearl.userData.noOutline = true;
      crownGrp.add(pearl);

      // Bezel-set jewel on the band below each spire
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.092, r * 0.098, r * 0.04, 8), hwTrim);
      bezel.rotation.x = Math.PI / 2;
      bezel.rotation.z = -a;
      bezel.position.set(Math.sin(a) * crownRad * 1.05, r * 0.15, Math.cos(a) * crownRad * 1.07);
      bezel.userData.noOutline = true;
      crownGrp.add(bezel);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.072, 0), hwAccent);
      gem.scale.set(0.95, 1.15, 0.65);
      gem.position.set(Math.sin(a) * crownRad * 1.08, r * 0.15, Math.cos(a) * crownRad * 1.1);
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
      const bandR = Math.max(r * 0.92 * fw, envRx * 0.88);
      const bandOriginY = cy + r * 0.14;
      const bandOriginZ = r * 0.04;
      const targetTopY = hairEnv.topY + r * 0.035;
      const bandHeightScale = Math.max(1.0, (targetTopY - bandOriginY) / bandR);
      const tiltX = 0.18;

      // Sculpted padded arch band
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(bandR, r * 0.095, 10, 24, Math.PI * 1.04),
        hwMain
      );
      band.scale.set(1.0, bandHeightScale, 0.72);
      band.position.set(0, bandOriginY, bandOriginZ);
      band.rotation.z = -Math.PI * 0.02;
      band.rotation.x = tiltX;
      band.castShadow = true;
      hwGrp.add(band);

      // Decorative twin twisted knot pillows on the crown
      const crownLocalY = bandR * bandHeightScale;
      const topY = bandOriginY + crownLocalY * Math.cos(tiltX) + r * 0.025;
      const topZ = bandOriginZ + crownLocalY * Math.sin(tiltX);
      for (const s of [-1, 1] as const) {
        const lobe = new THREE.Mesh(
          createBeveledBox(r * 0.22, r * 0.13, r * 0.14, r * 0.04, style),
          s > 0 ? hwTrim : hwMain
        );
        lobe.position.set(s * r * 0.1, topY, topZ);
        lobe.rotation.x = tiltX;
        lobe.rotation.z = s * 0.24;
        hwGrp.add(lobe);
      }

      const clasp = new THREE.Mesh(createBeveledBox(r * 0.1, r * 0.14, r * 0.15, r * 0.02, style), goldMetalMat);
      clasp.position.set(0, topY + r * 0.005, topZ);
      clasp.rotation.x = tiltX;
      clasp.userData.noOutline = true;
      hwGrp.add(clasp);
    }
  }

  ctx.addOutline(hwGrp, config);
  ctx.register(ctx.rig.head, hwGrp);
}
