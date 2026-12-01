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

  const neckR = Math.max(m.neckRadius * 1.04, m.headRadius * (config.body.gender === 'feminine' ? 0.3 : 0.34));
  const isMetal = acc.neckwear === 'necklace';

  const nwMain = ctx.makeMat(
    {
      color: acc.neckwearColor,
      roughness: isMetal ? 0.24 : 0.72,
      metalness: isMetal ? 0.82 : 0.04,
    },
    config,
    wireframe
  );
  const nwTrim = ctx.makeMat(
    {
      color: shiftHex(acc.neckwearColor, -0.16),
      roughness: 0.74,
      metalness: 0.04,
    },
    config,
    wireframe
  );
  const nwAccent = ctx.makeMat(
    {
      color: shiftHex(acc.neckwearColor, 0.18),
      roughness: 0.62,
      metalness: 0.08,
    },
    config,
    wireframe
  );

  if (acc.neckwear === 'scarf') {
    const scarfScale = m.widthScale;
    const collarR = neckR * 1.48 + chestLayer * 0.6;

    // Chunky knit double-coil collar wrap
    const loop1 = new THREE.Mesh(new THREE.TorusGeometry(collarR, 0.042 * scarfScale, 10, 22), nwMain);
    loop1.rotation.x = Math.PI / 2 + 0.1;
    loop1.position.set(0, 0.012, 0.008);
    loop1.castShadow = true;
    nwGrp.add(loop1);

    const loop2 = new THREE.Mesh(new THREE.TorusGeometry(collarR * 0.96, 0.036 * scarfScale, 10, 22), nwTrim);
    loop2.rotation.x = Math.PI / 2 - 0.12;
    loop2.position.set(0, 0.045 * scarfScale, 0.002);
    loop2.castShadow = true;
    nwGrp.add(loop2);

    // Sculpted draped knot on right chest
    const knotX = neckR * 0.66;
    const knotZ = Math.max(collarR * 1.12, sampleChestZ(-0.02, knotX, 0.044));
    const knot = new THREE.Mesh(createBeveledBox(0.08 * scarfScale, 0.068 * scarfScale, 0.056 * scarfScale, 0.018 * scarfScale, style), nwTrim);
    knot.position.set(knotX, -0.005, knotZ);
    knot.rotation.z = -0.18;
    nwGrp.add(knot);

    // Primary long front draped tail + secondary tucked short tail clearing real torso surface + outerwear
    const t1Y0 = -0.06 * m.heightScale;
    const t1Y1 = -0.14 * m.heightScale;
    const t1Y2 = -0.25 * m.heightScale;
    const z1_0 = Math.max(knotZ, sampleChestZ(t1Y0, knotX * 1.08, 0.052));
    const z1_1 = Math.max(z1_0 * 0.96, sampleChestZ(t1Y1, knotX * 1.14, 0.056));
    const z1_2 = Math.max(z1_1 * 0.96, sampleChestZ(t1Y2, knotX * 1.04, 0.058));
    const tail1Geo = createHairLockGeometry(
      [
        new THREE.Vector3(knotX, -0.01, knotZ),
        new THREE.Vector3(knotX * 1.08, t1Y0, z1_0),
        new THREE.Vector3(knotX * 1.14, t1Y1, z1_1),
        new THREE.Vector3(knotX * 1.04, t1Y2, z1_2),
      ],
      0.048 * scarfScale,
      0.042 * scarfScale,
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
    const z2_1 = Math.max(knotZ * 0.94, sampleChestZ(t2Y1, t2X, 0.046));
    const z2_2 = Math.max(z2_1 * 0.96, sampleChestZ(t2Y2, t2X * 0.85, 0.048));
    const tail2Geo = createHairLockGeometry(
      [
        new THREE.Vector3(knotX * 0.72, -0.015, knotZ - 0.004),
        new THREE.Vector3(t2X, t2Y1, z2_1),
        new THREE.Vector3(t2X * 0.85, t2Y2, z2_2),
      ],
      0.04 * scarfScale,
      0.034 * scarfScale,
      style,
      poly,
      0.32
    );
    const tail2 = new THREE.Mesh(tail2Geo, nwAccent);
    tail2.castShadow = true;
    nwGrp.add(tail2);

    // Stylized fringed tassels on bottom of primary tail
    for (let f = -1; f <= 1; f++) {
      const fringe = new THREE.Mesh(new THREE.CylinderGeometry(0.005 * scarfScale, 0.003 * scarfScale, 0.036 * m.heightScale, 5), nwTrim);
      fringe.position.set(knotX * 1.04 + f * 0.018 * scarfScale, t1Y2 - 0.02 * m.heightScale, z1_2);
      fringe.userData.noOutline = true;
      nwGrp.add(fringe);
    }
  } else if (acc.neckwear === 'necklace' || acc.neckwear === 'choker') {
    const isChoker = acc.neckwear === 'choker';
    const scale = m.widthScale;

    if (isChoker) {
      // Snug velvet/leather choker collar with top/bottom metallic piping + central medallion ring
      const bandR = neckR * 1.15;
      const bandY = m.neckHeight * 0.42;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(bandR, bandR * 1.03, m.neckHeight * 0.28, 18, 1, true),
        nwMain
      );
      band.position.set(0, bandY, 0.002);
      nwGrp.add(band);

      for (const dy of [-m.neckHeight * 0.14, m.neckHeight * 0.14]) {
        const pipe = new THREE.Mesh(new THREE.TorusGeometry(bandR * 1.02, 0.005 * scale, 6, 18), goldMetalMat);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(0, bandY + dy, 0.002);
        pipe.userData.noOutline = true;
        nwGrp.add(pipe);
      }

      const oRing = new THREE.Mesh(new THREE.TorusGeometry(0.017 * scale, 0.004 * scale, 6, 14), goldMetalMat);
      oRing.position.set(0, bandY - 0.006 * scale, bandR * 1.05);
      oRing.userData.noOutline = true;
      nwGrp.add(oRing);
    } else {
      // Draped metallic necklace chain resting cleanly over clavicle + framed gem pendant
      const dropY = -0.075 * m.heightScale;
      const pendZ = Math.max(neckR * 1.48, sampleChestZ(dropY, 0, 0.018));
      const chainGeo = createHairLockGeometry(
        [
          new THREE.Vector3(0, 0.015, -neckR * 1.14),
          new THREE.Vector3(neckR * 1.08, 0.005, 0),
          new THREE.Vector3(neckR * 0.65, dropY * 0.45, sampleChestZ(dropY * 0.45, neckR * 0.65, 0.016)),
          new THREE.Vector3(0, dropY, pendZ),
          new THREE.Vector3(-neckR * 0.65, dropY * 0.45, sampleChestZ(dropY * 0.45, -neckR * 0.65, 0.016)),
          new THREE.Vector3(-neckR * 1.08, 0.005, 0),
          new THREE.Vector3(0, 0.015, -neckR * 1.14),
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
    }
  } else if (acc.neckwear === 'tie') {
    const scale = m.widthScale;
    const hScale = m.heightScale;

    // Collar neckband loop
    const collarLoop = new THREE.Mesh(
      new THREE.TorusGeometry(neckR * 1.16, 0.012 * scale, 6, 16),
      nwTrim
    );
    collarLoop.rotation.x = Math.PI / 2 + 0.12;
    collarLoop.position.set(0, 0.005, 0.002);
    nwGrp.add(collarLoop);

    // Sculpted Windsor triangular knot resting right outside collar
    const knotZ = Math.max(neckR * 1.22, sampleChestZ(-0.015, 0, 0.018));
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
    const zTop = Math.max(knotZ, sampleChestZ(-0.036 * hScale, 0, 0.016));
    const zMid1 = sampleChestZ(yMid1, 0, 0.022);
    const zMid2 = sampleChestZ(yMid2, 0, 0.024);
    const zTip = sampleChestZ(yTip, 0, 0.022);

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
    const collarR = neckR * 1.36 + chestLayer * 0.4;

    // Rolled cloth neck wrap
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(collarR, 0.03 * scale, 8, 20), nwMain);
    wrap.rotation.x = Math.PI / 2 + 0.22;
    wrap.position.set(0, 0.01, 0.006);
    wrap.castShadow = true;
    nwGrp.add(wrap);

    // Sculpted draped triangular western neckerchief resting cleanly over chest
    const bibTopZ = Math.max(collarR * 1.02, sampleChestZ(-0.02, 0, 0.022));
    const bibBotY = -0.17 * m.heightScale;
    const bibBotZ = sampleChestZ(bibBotY, 0, 0.028);
    const bib = new THREE.Mesh(
      createLoftGeometry(
        [
          { y: bibBotY, rx: 0.008 * scale, rz: 0.009 * scale, zOffset: bibBotZ },
          { y: bibBotY * 0.5, rx: 0.072 * scale, rz: 0.016 * scale, zOffset: (bibTopZ + bibBotZ) * 0.52, pleats: 3, pleatAmp: 0.05 },
          { y: -0.015, rx: 0.115 * scale, rz: 0.022 * scale, zOffset: bibTopZ },
        ],
        10,
        true,
        true
      ),
      nwMain
    );
    bib.castShadow = true;
    nwGrp.add(bib);

    // Metallic slide clasp / bolo toggle at throat
    const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * scale, 0.02 * scale, 0.016 * scale, 8), goldMetalMat);
    clasp.rotation.x = Math.PI / 2;
    clasp.position.set(0, -0.025 * m.heightScale, bibTopZ + 0.014 * scale);
    clasp.userData.noOutline = true;
    nwGrp.add(clasp);
  }

  ctx.addOutline(nwGrp, config);
  ctx.register(ctx.rig.neck, nwGrp);
}
