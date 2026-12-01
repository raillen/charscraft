import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { createBeveledBox, createLoftGeometry, createHairLockGeometry } from '../../geometryHelpers';
import { shiftHex } from '../../colorUtils';
import { createTorsoRadialProfile, sampleTorsoSurfaceZ } from '../../garments/bodyFit';
import { resolveOutermostTorsoLayerOffset } from '../../garments/layers';

export function buildNeckwear(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const m = ctx.metrics;
  const style = ctx.style;
  const poly = ctx.poly;
  const acc = config.accessories;
  const goldMetalMat = ctx.goldMetalMat;

  if (acc.neckwear === 'none') return;

  const nwGrp = new THREE.Group();
  nwGrp.name = 'Neckwear';
  nwGrp.userData.accessoryPart = 'neckwear';

  const profile = createTorsoRadialProfile(config, m);
  const chestLayer = resolveOutermostTorsoLayerOffset(config, 'chest');
  // Neck bone origin sits at world Y = m.hipY + m.torsoHeight
  const neckOriginY = m.hipY + m.torsoHeight;
  const sampleChestZ = (localY: number, x: number, extraMargin: number) =>
    sampleTorsoSurfaceZ(profile, neckOriginY + localY, x, chestLayer + extraMargin, 'front');

  // Anchor directly to actual sculpted neck radius so chokers/ties never float on large-head characters
  const neckR = m.neckRadius * 1.04;
  const collarClearR = neckR + chestLayer * 0.55;
  const isMetal = acc.neckwear === 'necklace' || acc.neckwear === 'chain_gold';

  const nwMain = ctx.makeMat(
    {
      color: acc.neckwearColor,
      roughness: isMetal ? 0.22 : acc.neckwear === 'collar_spikes' ? 0.44 : 0.72,
      metalness: isMetal ? 0.86 : acc.neckwear === 'collar_spikes' ? 0.12 : 0.04,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );
  const nwTrim = ctx.makeMat(
    {
      color: shiftHex(acc.neckwearColor, -0.18),
      roughness: 0.74,
      metalness: 0.04,
    },
    config,
    wireframe
  );
  const nwAccent = ctx.makeMat(
    {
      color: shiftHex(acc.neckwearColor, 0.2),
      roughness: 0.56,
      metalness: 0.14,
    },
    config,
    wireframe
  );
  const silverMetalMat = ctx.makeMat(
    { color: '#D8DEE9', roughness: 0.2, metalness: 0.9 },
    config,
    wireframe
  );

  if (acc.neckwear === 'scarf') {
    const scarfScale = m.widthScale;
    const collarR = collarClearR * 1.38;

    // Chunky knit double-coil collar wrap
    const loop1 = new THREE.Mesh(new THREE.TorusGeometry(collarR, 0.038 * scarfScale, 10, 22), nwMain);
    loop1.rotation.x = Math.PI / 2 + 0.1;
    loop1.position.set(0, 0.012, 0.006);
    loop1.castShadow = true;
    nwGrp.add(loop1);

    const loop2 = new THREE.Mesh(new THREE.TorusGeometry(collarR * 0.96, 0.034 * scarfScale, 10, 22), nwTrim);
    loop2.rotation.x = Math.PI / 2 - 0.12;
    loop2.position.set(0, 0.044 * scarfScale, 0.002);
    loop2.castShadow = true;
    nwGrp.add(loop2);

    // Sculpted draped knot seated snugly on right upper chest
    const knotX = neckR * 0.68;
    const knotZ = Math.max(collarR * 1.04, sampleChestZ(-0.015, knotX, 0.018));
    const knot = new THREE.Mesh(
      createBeveledBox(0.078 * scarfScale, 0.066 * scarfScale, 0.052 * scarfScale, 0.016 * scarfScale, style),
      nwTrim
    );
    knot.position.set(knotX, -0.005, knotZ);
    knot.rotation.z = -0.18;
    nwGrp.add(knot);

    // Primary long front draped tail hugging chest & outerwear cleanly
    const t1Y0 = -0.06 * m.heightScale;
    const t1Y1 = -0.14 * m.heightScale;
    const t1Y2 = -0.25 * m.heightScale;
    const z1_0 = Math.max(knotZ * 0.96, sampleChestZ(t1Y0, knotX * 1.08, 0.02));
    const z1_1 = sampleChestZ(t1Y1, knotX * 1.12, 0.022);
    const z1_2 = sampleChestZ(t1Y2, knotX * 1.02, 0.022);
    const tail1Geo = createHairLockGeometry(
      [
        new THREE.Vector3(knotX, -0.01, knotZ),
        new THREE.Vector3(knotX * 1.08, t1Y0, z1_0),
        new THREE.Vector3(knotX * 1.12, t1Y1, z1_1),
        new THREE.Vector3(knotX * 1.02, t1Y2, z1_2),
      ],
      0.046 * scarfScale,
      0.04 * scarfScale,
      style,
      poly,
      0.32
    );
    const tail1 = new THREE.Mesh(tail1Geo, nwMain);
    tail1.castShadow = true;
    nwGrp.add(tail1);

    // Secondary overlapping shorter tail
    const t2X = knotX * 0.42;
    const t2Y1 = -0.09 * m.heightScale;
    const t2Y2 = -0.18 * m.heightScale;
    const z2_1 = Math.max(knotZ * 0.92, sampleChestZ(t2Y1, t2X, 0.018));
    const z2_2 = sampleChestZ(t2Y2, t2X * 0.85, 0.019);
    const tail2Geo = createHairLockGeometry(
      [
        new THREE.Vector3(knotX * 0.72, -0.015, knotZ - 0.004),
        new THREE.Vector3(t2X, t2Y1, z2_1),
        new THREE.Vector3(t2X * 0.85, t2Y2, z2_2),
      ],
      0.038 * scarfScale,
      0.032 * scarfScale,
      style,
      poly,
      0.32
    );
    const tail2 = new THREE.Mesh(tail2Geo, nwAccent);
    tail2.castShadow = true;
    nwGrp.add(tail2);

    // Stylized fringed tassels on bottom of both tails
    for (let f = -1; f <= 1; f++) {
      const fringe1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005 * scarfScale, 0.003 * scarfScale, 0.034 * m.heightScale, 5),
        nwTrim
      );
      fringe1.position.set(knotX * 1.02 + f * 0.017 * scarfScale, t1Y2 - 0.018 * m.heightScale, z1_2);
      fringe1.userData.noOutline = true;
      nwGrp.add(fringe1);

      const fringe2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045 * scarfScale, 0.0028 * scarfScale, 0.028 * m.heightScale, 5),
        nwTrim
      );
      fringe2.position.set(t2X * 0.85 + f * 0.014 * scarfScale, t2Y2 - 0.015 * m.heightScale, z2_2);
      fringe2.userData.noOutline = true;
      nwGrp.add(fringe2);
    }
  } else if (acc.neckwear === 'choker' || acc.neckwear === 'collar_spikes') {
    const isSpiked = acc.neckwear === 'collar_spikes';
    const scale = m.widthScale;
    const bandR = neckR * (isSpiked ? 1.11 : 1.08);
    const bandH = m.neckHeight * (isSpiked ? 0.34 : 0.28);
    const bandY = m.neckHeight * 0.42;

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(bandR, bandR * 1.04, bandH, 20, 1, true),
      nwMain
    );
    band.position.set(0, bandY, 0.002);
    nwGrp.add(band);

    const trimMetal = isSpiked ? silverMetalMat : goldMetalMat;
    for (const dy of [-bandH * 0.48, bandH * 0.48]) {
      const pipe = new THREE.Mesh(new THREE.TorusGeometry(bandR * 1.02, 0.0045 * scale, 6, 20), trimMetal);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(0, bandY + dy, 0.002);
      pipe.userData.noOutline = true;
      nwGrp.add(pipe);
    }

    const oRing = new THREE.Mesh(new THREE.TorusGeometry(0.016 * scale, 0.0038 * scale, 6, 14), trimMetal);
    oRing.position.set(0, bandY - 0.005 * scale, bandR * 1.06);
    oRing.userData.noOutline = true;
    nwGrp.add(oRing);

    if (isSpiked) {
      // 8 radially oriented metallic spikes encircling the punk collar
      const spikeCount = 8;
      const spikeLen = 0.026 * scale;
      const spikeGeo = new THREE.ConeGeometry(0.0095 * scale, spikeLen, 6);
      spikeGeo.rotateX(Math.PI / 2);
      spikeGeo.translate(0, 0, spikeLen * 0.45);

      for (let i = 0; i < spikeCount; i++) {
        // Skip dead-center front where O-ring sits; offset evenly around the rest
        const angle = ((i + 0.5) / spikeCount) * Math.PI * 2;
        const spike = new THREE.Mesh(spikeGeo, silverMetalMat);
        spike.position.set(
          Math.sin(angle) * (bandR * 1.02),
          bandY,
          0.002 + Math.cos(angle) * (bandR * 1.02)
        );
        spike.rotation.y = angle;
        spike.userData.noOutline = true;
        nwGrp.add(spike);
      }
    }
  } else if (acc.neckwear === 'necklace') {
    const scale = m.widthScale;
    const dropY = -0.075 * m.heightScale;
    const pendZ = Math.max(collarClearR * 1.25, sampleChestZ(dropY, 0, 0.016));
    const sideR = collarClearR * 1.08;
    const backR = collarClearR * 1.12;

    const chainGeo = createHairLockGeometry(
      [
        new THREE.Vector3(0, 0.015, -backR),
        new THREE.Vector3(sideR, 0.005, 0),
        new THREE.Vector3(neckR * 0.65, dropY * 0.45, sampleChestZ(dropY * 0.45, neckR * 0.65, 0.015)),
        new THREE.Vector3(0, dropY, pendZ),
        new THREE.Vector3(-neckR * 0.65, dropY * 0.45, sampleChestZ(dropY * 0.45, -neckR * 0.65, 0.015)),
        new THREE.Vector3(-sideR, 0.005, 0),
        new THREE.Vector3(0, 0.015, -backR),
      ],
      0.0085 * scale,
      0.0085 * scale,
      style,
      poly,
      0.85
    );
    const chain = new THREE.Mesh(chainGeo, nwMain);
    chain.userData.noOutline = true;
    nwGrp.add(chain);

    // Framed metallic bezel medallion + gem center
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * scale, 0.028 * scale, 0.01 * scale, 10), goldMetalMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(0, dropY - 0.012 * scale, pendZ + 0.004);
    bezel.userData.noOutline = true;
    nwGrp.add(bezel);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.02 * scale, 0), nwAccent);
    gem.scale.set(0.95, 1.25, 0.55);
    gem.position.set(0, dropY - 0.012 * scale, pendZ + 0.01);
    gem.userData.noOutline = true;
    nwGrp.add(gem);
  } else if (acc.neckwear === 'chain_gold') {
    // Heavy chunky Cuban-link gold chain draped across collarbone & upper chest
    const scale = m.widthScale;
    const dropY = -0.115 * m.heightScale;
    const sideR = collarClearR * 1.16;
    const backR = collarClearR * 1.16;
    const frontZ = Math.max(collarClearR * 1.28, sampleChestZ(dropY, 0, 0.018));

    const curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0.012, -backR),
        new THREE.Vector3(sideR * 0.85, 0.008, -backR * 0.42),
        new THREE.Vector3(sideR, -0.008, 0.01),
        new THREE.Vector3(neckR * 0.92, dropY * 0.52, sampleChestZ(dropY * 0.52, neckR * 0.92, 0.017)),
        new THREE.Vector3(0, dropY, frontZ),
        new THREE.Vector3(-neckR * 0.92, dropY * 0.52, sampleChestZ(dropY * 0.52, -neckR * 0.92, 0.017)),
        new THREE.Vector3(-sideR, -0.008, 0.01),
        new THREE.Vector3(-sideR * 0.85, 0.008, -backR * 0.42),
      ],
      true
    );

    const linkCount = 26;
    const linkGeo = new THREE.TorusGeometry(0.0135 * scale, 0.0056 * scale, 6, 10);
    linkGeo.scale(1.28, 0.85, 0.82);

    const up = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    for (let i = 0; i < linkCount; i++) {
      const t = i / linkCount;
      const pos = curve.getPointAt(t);
      curve.getTangentAt(t, tangent).normalize();
      const link = new THREE.Mesh(linkGeo, nwMain);
      link.position.copy(pos);
      quat.setFromUnitVectors(up, tangent);
      link.quaternion.copy(quat);
      link.rotateY(i % 2 === 0 ? 0.45 : -0.45);
      link.userData.noOutline = true;
      nwGrp.add(link);
    }

    // Embossed gold coin medallion hanging at the lowest chain point
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03 * scale, 0.03 * scale, 0.009 * scale, 14),
      nwMain
    );
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0, dropY - 0.022 * scale, frontZ + 0.005);
    coin.userData.noOutline = true;
    nwGrp.add(coin);

    const coinRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.029 * scale, 0.004 * scale, 6, 14),
      nwAccent
    );
    coinRim.position.set(0, dropY - 0.022 * scale, frontZ + 0.009);
    coinRim.userData.noOutline = true;
    nwGrp.add(coinRim);
  } else if (acc.neckwear === 'bowtie') {
    const scale = m.widthScale;
    const hScale = m.heightScale;

    // Crisp slim silk neckband
    const bandR = collarClearR * 1.07;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(bandR, 0.01 * scale, 6, 18),
      nwTrim
    );
    band.rotation.x = Math.PI / 2 + 0.08;
    band.position.set(0, 0.012 * hScale, 0.002);
    nwGrp.add(band);

    // Bow assembly positioned snugly at throat
    const bowY = 0.004 * hScale;
    const bowZ = Math.max(bandR * 1.05, sampleChestZ(bowY, 0, 0.014));
    const bowGrp = new THREE.Group();
    bowGrp.position.set(0, bowY, bowZ);

    // Central pinched knot
    const centerKnot = new THREE.Mesh(
      createBeveledBox(0.024 * scale, 0.026 * hScale, 0.024 * scale, 0.005 * scale, style),
      nwTrim
    );
    bowGrp.add(centerKnot);

    // Sculpted left & right flared butterfly wings
    for (const side of [-1, 1] as const) {
      const wingGeo = createLoftGeometry(
        [
          { y: 0, rx: 0.009 * scale, rz: 0.011 * scale, squareness: 0.35 },
          { y: 0.032 * scale, rx: 0.013 * scale, rz: 0.026 * hScale, squareness: 0.45 },
          { y: 0.062 * scale, rx: 0.01 * scale, rz: 0.034 * hScale, squareness: 0.5 },
        ],
        10,
        true,
        true
      );
      wingGeo.rotateZ(-side * (Math.PI / 2));
      const wing = new THREE.Mesh(wingGeo, nwMain);
      wing.position.set(side * 0.008 * scale, 0, 0);
      wing.rotation.y = -side * 0.22;
      wing.castShadow = true;
      bowGrp.add(wing);

      // Subtle central pleat shadow groove
      const pleat = new THREE.Mesh(
        createBeveledBox(0.044 * scale, 0.005 * hScale, 0.008 * scale, 0.001, style),
        nwTrim
      );
      pleat.position.set(side * 0.036 * scale, 0, 0.012 * scale);
      pleat.rotation.y = -side * 0.22;
      pleat.userData.noOutline = true;
      bowGrp.add(pleat);
    }

    nwGrp.add(bowGrp);
  } else if (acc.neckwear === 'tie') {
    const scale = m.widthScale;
    const hScale = m.heightScale;

    // Collar neckband loop hugging real neck + collar
    const collarLoop = new THREE.Mesh(
      new THREE.TorusGeometry(collarClearR * 1.1, 0.011 * scale, 6, 18),
      nwTrim
    );
    collarLoop.rotation.x = Math.PI / 2 + 0.12;
    collarLoop.position.set(0, 0.005, 0.002);
    nwGrp.add(collarLoop);

    // Sculpted Windsor triangular knot resting right outside collar
    const knotZ = Math.max(collarClearR * 1.14, sampleChestZ(-0.015, 0, 0.015));
    const knot = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: -0.042 * hScale, rx: 0.016 * scale, rz: 0.014 * scale, squareness: 0.4 },
          { y: 0.002, rx: 0.028 * scale, rz: 0.018 * scale, squareness: 0.45 },
        ],
        8,
        true,
        true
      ),
      nwTrim
    );
    knot.position.set(0, 0, knotZ);
    nwGrp.add(knot);

    // Tapered necktie blade conforming smoothly over the actual chest & sternum profile
    const yMid1 = -0.14 * hScale;
    const yMid2 = -0.28 * hScale;
    const yTip = -0.35 * hScale;
    const zTop = Math.max(knotZ, sampleChestZ(-0.036 * hScale, 0, 0.015));
    const zMid1 = sampleChestZ(yMid1, 0, 0.019);
    const zMid2 = sampleChestZ(yMid2, 0, 0.02);
    const zTip = sampleChestZ(yTip, 0, 0.019);

    const blade = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: yTip, rx: 0.004 * scale, rz: 0.007 * scale, zOffset: zTip, squareness: 0.5 },
          { y: yMid2, rx: 0.036 * scale, rz: 0.009 * scale, zOffset: zMid2, squareness: 0.55 },
          { y: yMid1, rx: 0.027 * scale, rz: 0.009 * scale, zOffset: zMid1, squareness: 0.55 },
          { y: -0.036 * hScale, rx: 0.016 * scale, rz: 0.01 * scale, zOffset: zTop, squareness: 0.45 },
        ],
        8,
        true,
        true
      ),
      nwMain
    );
    blade.castShadow = true;
    nwGrp.add(blade);

    // Crisp metallic tie bar clip across mid-blade
    const tieClip = new THREE.Mesh(
      createBeveledBox(0.044 * scale, 0.009 * hScale, 0.012 * scale, 0.002, style),
      goldMetalMat
    );
    tieClip.position.set(0.006 * scale, yMid1 - 0.02 * hScale, zMid1 + 0.008 * scale);
    tieClip.userData.noOutline = true;
    nwGrp.add(tieClip);
  } else if (acc.neckwear === 'bandana') {
    const scale = m.widthScale;
    const collarR = collarClearR * 1.24;

    // Rolled cloth neck wrap
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(collarR, 0.028 * scale, 8, 20), nwMain);
    wrap.rotation.x = Math.PI / 2 + 0.22;
    wrap.position.set(0, 0.01, 0.004);
    wrap.castShadow = true;
    nwGrp.add(wrap);

    // Sculpted draped triangular western neckerchief wrapped organically across both collarbones
    const bibBotY = -0.17 * m.heightScale;
    const bibGeo = createLoftGeometry(
      [
        { y: bibBotY, rx: 0.008 * scale, rz: 0.008 * scale },
        { y: bibBotY * 0.5, rx: 0.072 * scale, rz: 0.013 * scale, pleats: 3, pleatAmp: 0.04 },
        { y: -0.015, rx: 0.115 * scale, rz: 0.016 * scale },
      ],
      14,
      true,
      true,
      { axialSubdivisions: 2, smoothProfile: true }
    );
    // Project each vertex's Z onto the real chest/collarbone curve so side corners wrap neatly instead of jutting into air
    const bPos = bibGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bPos.count; i++) {
      const x = bPos.getX(i);
      const y = bPos.getY(i);
      const localThicknessZ = bPos.getZ(i);
      const surfZ = sampleChestZ(y, x, 0.015);
      bPos.setZ(i, surfZ + localThicknessZ);
    }
    bPos.needsUpdate = true;
    bibGeo.computeVertexNormals();

    const bib = new THREE.Mesh(bibGeo, nwMain);
    bib.castShadow = true;
    nwGrp.add(bib);

    // Metallic slide clasp / bolo toggle at throat
    const claspZ = sampleChestZ(-0.025 * m.heightScale, 0, 0.028);
    const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * scale, 0.02 * scale, 0.016 * scale, 8), goldMetalMat);
    clasp.rotation.x = Math.PI / 2;
    clasp.position.set(0, -0.025 * m.heightScale, claspZ);
    clasp.userData.noOutline = true;
    nwGrp.add(clasp);
  }

  ctx.addOutline(nwGrp, config);
  ctx.register(ctx.rig.neck, nwGrp);
}
