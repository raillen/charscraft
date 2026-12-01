import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { createBeveledBox, createHairLockGeometry } from '../../geometryHelpers';
import { areEyewearVisible } from '../../accessories/placement';
import { shiftHex } from '../../colorUtils';

function createFrontTorusArc(
  radius: number,
  tube: number,
  radialSegments: number,
  tubularSegments: number,
  arc: number
): THREE.BufferGeometry {
  const geo = new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments, arc);
  geo.rotateZ(Math.PI * 0.5 - arc * 0.5);
  geo.rotateX(Math.PI * 0.5);
  return geo;
}

/**
 * Builds a closed teardrop aviator rim & lens shape centered around (0, 0)
 * where `side` (-1 right, +1 left) tilts the wider outer lobe slightly away from the nose.
 */
function createAviatorShape(w: number, h: number, side: -1 | 1): THREE.Shape {
  const s = side;
  const shape = new THREE.Shape();
  // Start top-inner near nose bridge, sweep across flat top brow, curve down outer lobe, droop lower-outer teardrop, tuck back up inner nose
  shape.moveTo(-s * w * 0.44, h * 0.44);
  shape.bezierCurveTo(
    -s * w * 0.1, h * 0.5,
    s * w * 0.28, h * 0.48,
    s * w * 0.48, h * 0.34
  );
  shape.bezierCurveTo(
    s * w * 0.58, h * 0.1,
    s * w * 0.48, -h * 0.38,
    s * w * 0.14, -h * 0.54
  );
  shape.bezierCurveTo(
    -s * w * 0.2, -h * 0.58,
    -s * w * 0.5, -h * 0.24,
    -s * w * 0.48, h * 0.14
  );
  shape.bezierCurveTo(
    -s * w * 0.48, h * 0.3,
    -s * w * 0.47, h * 0.4,
    -s * w * 0.44, h * 0.44
  );
  return shape;
}

export function buildEyewear(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const style = ctx.style;
  const poly = ctx.poly;
  const acc = config.accessories;
  const r = ctx.radius;
  const lm = ctx.landmarks;
  const goldMetalMat = ctx.goldMetalMat;

  if (acc.eyewear === 'none' || !areEyewearVisible(acc.headwear)) return;

  const ewGrp = new THREE.Group();
  ewGrp.name = 'Eyewear';
  ewGrp.userData.accessoryPart = 'eyewear';

  const ex = Math.max(r * 0.24, Math.abs(lm.leftEye.position.x));
  const ey = (lm.leftEye.position.y + lm.rightEye.position.y) * 0.5;
  const frontClearZ =
    Math.max(lm.leftEye.position.z, lm.noseBridge.position.z) +
    r * (style === 'voxel' ? 0.085 : 0.12);
  const ez = frontClearZ;
  const lensR = Math.min(ex * 0.74, r * 0.22 * THREE.MathUtils.lerp(1.0, config.eyes.eyeScale, 0.35));

  const isMetalFrame =
    acc.eyewear === 'round_glasses' ||
    acc.eyewear === 'monocle' ||
    acc.eyewear === 'goggles' ||
    acc.eyewear === 'aviators';

  const frameMat = ctx.makeMat(
    {
      color: acc.eyewearColor,
      roughness: acc.eyewear === 'eyepatch' ? 0.68 : isMetalFrame ? 0.24 : 0.38,
      metalness: acc.eyewear === 'eyepatch' ? 0.08 : isMetalFrame ? 0.8 : 0.18,
    },
    config,
    wireframe
  );
  const frameMatDouble = ctx.makeMat(
    {
      color: acc.eyewearColor,
      roughness: isMetalFrame ? 0.24 : 0.55,
      metalness: isMetalFrame ? 0.8 : 0.15,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );
  const trimMat = ctx.makeMat(
    {
      color: shiftHex(acc.eyewearColor, -0.22),
      roughness: 0.46,
      metalness: isMetalFrame ? 0.65 : 0.28,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );

  const isDarkLens =
    acc.eyewear === 'sunglasses' || acc.eyewear === 'visor' || acc.eyewear === 'aviators';
  const glassMat = ctx.makeMat(
    {
      color:
        acc.eyewear === 'visor'
          ? acc.eyewearColor
          : acc.eyewear === 'goggles'
            ? '#38BDF8'
            : acc.eyewear === 'aviators'
              ? '#11221C'
              : isDarkLens
                ? '#0F172A'
                : '#E0F2FE',
      isGlass: true,
      side: THREE.DoubleSide,
      opacity:
        acc.eyewear === 'visor'
          ? 0.78
          : acc.eyewear === 'goggles'
            ? 0.56
            : acc.eyewear === 'aviators'
              ? 0.82
              : isDarkLens
                ? 0.86
                : 0.24,
    },
    config,
    wireframe
  );

  if (acc.eyewear === 'visor') {
    // Elliptical wraparound visor fitted to actual temple width & front face depth
    const visorRx = Math.max(Math.abs(lm.leftTemple.position.x) + r * 0.08, r * 1.02);
    const visorRz = frontClearZ + r * 0.025;
    const visorH = r * 0.35;
    const visorArc = 1.76;

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(visorRx, visorRx * 0.985, visorH, 24, 1, true, -visorArc * 0.5, visorArc),
      glassMat
    );
    visor.scale.set(1, 1, visorRz / visorRx);
    visor.position.set(0, ey, 0);
    visor.userData.noOutline = true;
    ewGrp.add(visor);

    // Top & bottom beveled cyber frame rims (properly centered around +Z)
    const darkArmorMat = ctx.makeMat({ color: '#1E293B', roughness: 0.3, metalness: 0.72 }, config, wireframe);
    const topRimGeo = createFrontTorusArc(visorRx * 1.005, r * 0.036, 8, 24, visorArc + 0.08);
    const topRim = new THREE.Mesh(topRimGeo, darkArmorMat);
    topRim.scale.set(1, 1, visorRz / visorRx);
    topRim.position.set(0, ey + visorH * 0.5, 0);
    ewGrp.add(topRim);

    const botRimGeo = createFrontTorusArc(visorRx * 0.99, r * 0.022, 6, 22, visorArc - 0.1);
    const botRim = new THREE.Mesh(botRimGeo, darkArmorMat);
    botRim.scale.set(1, 1, visorRz / visorRx);
    botRim.position.set(0, ey - visorH * 0.5, 0);
    ewGrp.add(botRim);

    // Side temple emitter pods + ear anchor struts seated on elliptical visor edges
    const edgeAngle = visorArc * 0.5;
    const edgeX = Math.sin(edgeAngle) * visorRx;
    const edgeZ = Math.cos(edgeAngle) * visorRz;

    for (const side of [-1, 1] as const) {
      const earPos = side > 0 ? lm.leftEar.position : lm.rightEar.position;
      const pod = new THREE.Mesh(
        createBeveledBox(r * 0.09, r * 0.22, r * 0.24, r * 0.02, style),
        darkArmorMat
      );
      pod.position.set(side * edgeX, ey, edgeZ - r * 0.02);
      ewGrp.add(pod);

      const led = new THREE.Mesh(createBeveledBox(r * 0.03, r * 0.12, r * 0.13, r * 0.008, style), frameMat);
      led.position.set(side * (edgeX + r * 0.042), ey, edgeZ - r * 0.02);
      led.userData.noOutline = true;
      ewGrp.add(led);

      // Rear temple strut connecting pod to ear top
      const strut = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(side * edgeX, ey, edgeZ - r * 0.1),
            new THREE.Vector3(earPos.x + side * r * 0.045, earPos.y + r * 0.14, earPos.z + r * 0.02),
            new THREE.Vector3(earPos.x + side * r * 0.035, earPos.y + r * 0.01, earPos.z - r * 0.08),
          ],
          r * 0.026,
          r * 0.018,
          style,
          poly,
          0.75
        ),
        darkArmorMat
      );
      strut.userData.noOutline = true;
      ewGrp.add(strut);
    }
  } else if (acc.eyewear === 'eyepatch') {
    // Classic contoured leather eyepatch over right eye (side = -1) with continuous diagonal head strap
    const patchSide = -1;
    const patchX = patchSide * ex;
    const patchW = lensR * 1.18;
    const patchH = lensR * 1.06;

    const patchGrp = new THREE.Group();
    patchGrp.position.set(patchX, ey - r * 0.01, ez - r * 0.025);
    patchGrp.rotation.y = -0.18;

    // Molded convex leather shell
    const domeGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
    domeGeo.rotateX(Math.PI / 2);
    const dome = new THREE.Mesh(domeGeo, frameMatDouble);
    dome.scale.set(patchW, patchH, r * 0.075);
    dome.castShadow = true;
    patchGrp.add(dome);

    // Stitched outer leather rim bevel
    const rim = new THREE.Mesh(new THREE.TorusGeometry(patchW * 0.96, r * 0.024, 6, 18), trimMat);
    rim.scale.set(1, patchH / patchW, 0.7);
    patchGrp.add(rim);

    // Small brass corner rivets where strap joins patch
    for (const [rx, ry] of [
      [-patchW * 0.85, patchH * 0.45],
      [patchW * 0.72, patchH * 0.62],
    ] as const) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.024, 6, 6), goldMetalMat);
      stud.position.set(rx, ry, r * 0.035);
      stud.userData.noOutline = true;
      patchGrp.add(stud);
    }
    ewGrp.add(patchGrp);

    // Continuous diagonal leather strap clearing forehead, right temple, and back of head
    const headRx = Math.max(Math.abs(lm.leftTemple.position.x), Math.abs(lm.rightTemple.position.x), r * 0.98) + r * 0.075;
    const backZ = -(r * 1.04);
    const frontForeheadZ = Math.max(lm.foreheadCenter.position.z + r * 0.075, ez - r * 0.01);
    const strap = new THREE.Mesh(
      createHairLockGeometry(
        [
          new THREE.Vector3(patchX - patchW * 0.78, ey + patchH * 0.42, ez - r * 0.03),
          new THREE.Vector3(-headRx, ey + r * 0.14, lm.rightEar.position.z + r * 0.14),
          new THREE.Vector3(-headRx * 0.78, ey + r * 0.24, backZ * 0.72),
          new THREE.Vector3(0, ey + r * 0.3, backZ),
          new THREE.Vector3(headRx * 0.82, ey + r * 0.34, backZ * 0.62),
          new THREE.Vector3(headRx * 0.98, ey + r * 0.36, lm.leftTemple.position.z + r * 0.08),
          new THREE.Vector3(r * 0.24, ey + r * 0.32, frontForeheadZ),
          new THREE.Vector3(patchX + patchW * 0.65, ey + patchH * 0.56, ez - r * 0.02),
        ],
        r * 0.026,
        r * 0.024,
        style,
        poly,
        0.38
      ),
      trimMat
    );
    strap.userData.noOutline = true;
    ewGrp.add(strap);
  } else {
    const sides = acc.eyewear === 'monocle' ? ([1] as const) : ([-1, 1] as const);
    const isRound =
      acc.eyewear === 'round_glasses' || acc.eyewear === 'monocle' || acc.eyewear === 'goggles';
    const isAviator = acc.eyewear === 'aviators';

    let innerEdgeX = ex - lensR * 0.96;
    let outerEdgeX = ex + lensR * 1.0;
    let hingeY = ey + r * 0.04;

    if (acc.eyewear === 'square_glasses' || acc.eyewear === 'sunglasses') {
      const isSun = acc.eyewear === 'sunglasses';
      const lw = lensR * (isSun ? 2.22 : 2.1);
      const lh = lensR * (isSun ? 1.54 : 1.46);
      innerEdgeX = ex - lw * 0.46;
      outerEdgeX = ex + lw * 0.48;
      hingeY = ey + lh * 0.42;
    } else if (isAviator) {
      const avW = lensR * 2.18;
      const avH = lensR * 1.78;
      innerEdgeX = ex - avW * 0.45;
      outerEdgeX = ex + avW * 0.48;
      hingeY = ey + avH * 0.3;
    } else if (acc.eyewear === 'goggles') {
      innerEdgeX = ex - lensR * 1.05;
      outerEdgeX = ex + lensR * 1.1;
      hingeY = ey;
    }

    for (const side of sides) {
      if (acc.eyewear === 'goggles') {
        // Double-sided metallic goggle lens housing cup + outer gold bezel + leather cushion
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(lensR * 1.08, lensR * 1.12, r * 0.14, 18, 1, true),
          frameMatDouble
        );
        cup.rotation.x = Math.PI / 2;
        cup.position.set(side * ex, ey, ez - r * 0.04);
        ewGrp.add(cup);

        const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(lensR * 1.06, r * 0.042, 8, 20), goldMetalMat);
        outerBezel.position.set(side * ex, ey, ez + r * 0.025);
        ewGrp.add(outerBezel);

        const cushion = new THREE.Mesh(new THREE.TorusGeometry(lensR * 1.1, r * 0.036, 8, 18), trimMat);
        cushion.position.set(side * ex, ey, ez - r * 0.09);
        ewGrp.add(cushion);

        const lens = new THREE.Mesh(new THREE.CircleGeometry(lensR * 1.0, 18), glassMat);
        lens.position.set(side * ex, ey, ez + r * 0.015);
        lens.userData.noOutline = true;
        ewGrp.add(lens);

        // Side tension knob where strap attaches
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.048, r * 0.048, r * 0.055, 8), goldMetalMat);
        knob.rotation.z = Math.PI / 2;
        knob.position.set(side * (ex + lensR * 1.12), ey, ez - r * 0.03);
        knob.userData.noOutline = true;
        ewGrp.add(knob);
      } else if (isAviator) {
        const avW = lensR * 2.18;
        const avH = lensR * 1.78;
        const shape = createAviatorShape(avW, avH, side);

        // Sculpted teardrop tinted lens
        const lensGeo = new THREE.ShapeGeometry(shape, 16);
        const lens = new THREE.Mesh(lensGeo, glassMat);
        lens.position.set(side * ex, ey - r * 0.02, ez - 0.002);
        lens.userData.noOutline = true;
        ewGrp.add(lens);

        // Thin metallic wire rim following the exact teardrop contour
        const pts2d = shape.getPoints(24);
        const pts3d = pts2d.map((p) => new THREE.Vector3(side * ex + p.x, ey - r * 0.02 + p.y, ez));
        const rimCurve = new THREE.CatmullRomCurve3(pts3d, true);
        const rimGeo = new THREE.TubeGeometry(rimCurve, 32, r * 0.02, 6, true);
        const rim = new THREE.Mesh(rimGeo, frameMat);
        ewGrp.add(rim);

        // Delicate silicone nose pad
        const pad = new THREE.Mesh(new THREE.SphereGeometry(r * 0.024, 6, 6), goldMetalMat);
        pad.scale.set(0.6, 1.3, 0.5);
        pad.position.set(side * (innerEdgeX + r * 0.015), ey - r * 0.01, ez - r * 0.042);
        pad.userData.noOutline = true;
        ewGrp.add(pad);
      } else if (isRound) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(lensR, r * 0.024, 8, 22), frameMat);
        rim.position.set(side * ex, ey, ez);
        ewGrp.add(rim);

        const lens = new THREE.Mesh(new THREE.CircleGeometry(lensR * 0.94, 18), glassMat);
        lens.position.set(side * ex, ey, ez - 0.002);
        lens.userData.noOutline = true;
        ewGrp.add(lens);

        if (acc.eyewear === 'round_glasses') {
          const pad = new THREE.Mesh(new THREE.SphereGeometry(r * 0.026, 6, 6), goldMetalMat);
          pad.scale.set(0.6, 1.3, 0.5);
          pad.position.set(side * (ex - lensR * 0.85), ey - r * 0.02, ez - r * 0.045);
          pad.userData.noOutline = true;
          ewGrp.add(pad);
        }
      } else {
        // Wayfarer / sculpted square glasses & sunglasses with bold browline + corner rivets
        const isSun = acc.eyewear === 'sunglasses';
        const lw = lensR * (isSun ? 2.22 : 2.1);
        const lh = lensR * (isSun ? 1.54 : 1.46);
        const t = r * (isSun ? 0.042 : 0.03);

        const topBar = new THREE.Mesh(createBeveledBox(lw * 1.04, t * 1.25, t * 1.15, t * 0.25, style), frameMat);
        topBar.position.set(side * ex + side * r * 0.01, ey + lh * 0.5, ez);
        ewGrp.add(topBar);

        const botBar = new THREE.Mesh(createBeveledBox(lw * 0.9, t * 0.86, t, t * 0.2, style), frameMat);
        botBar.position.set(side * ex, ey - lh * 0.5, ez);
        ewGrp.add(botBar);

        for (const bx of [-1, 1] as const) {
          const sBar = new THREE.Mesh(createBeveledBox(t * 0.92, lh, t, t * 0.2, style), frameMat);
          sBar.position.set(side * ex + bx * lw * 0.46, ey, ez);
          sBar.rotation.z = bx * -0.05;
          ewGrp.add(sBar);
        }

        const rivet = new THREE.Mesh(createBeveledBox(r * 0.042, r * 0.022, r * 0.02, r * 0.004, style), goldMetalMat);
        rivet.position.set(side * (ex + lw * 0.46), ey + lh * 0.46, ez + t * 0.52);
        rivet.userData.noOutline = true;
        ewGrp.add(rivet);

        const lens = new THREE.Mesh(new THREE.PlaneGeometry(lw * 0.9, lh * 0.9), glassMat);
        lens.position.set(side * ex, ey, ez - 0.002);
        lens.userData.noOutline = true;
        ewGrp.add(lens);
      }

      // Temple arms (glasses/sunglasses/aviators) or monocle ear-hooked chain
      if (acc.eyewear === 'monocle') {
        const earPos = lm.leftEar.position;
        const templePos = lm.leftTemple.position;
        const templeX = Math.max(Math.abs(templePos.x), Math.abs(earPos.x)) + r * 0.05;
        const chain = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(ex + lensR * 0.98, ey - r * 0.02, ez),
              new THREE.Vector3(templeX, ey - r * 0.14, ez * 0.56),
              new THREE.Vector3(earPos.x + r * 0.05, earPos.y - r * 0.12, earPos.z + r * 0.06),
              new THREE.Vector3(earPos.x + r * 0.04, earPos.y + r * 0.06, earPos.z - r * 0.06),
            ],
            r * 0.013,
            r * 0.011,
            style,
            poly,
            0.9
          ),
          goldMetalMat
        );
        chain.userData.noOutline = true;
        ewGrp.add(chain);
      } else if (acc.eyewear !== 'goggles') {
        const earPos = side > 0 ? lm.leftEar.position : lm.rightEar.position;
        const templePos = side > 0 ? lm.leftTemple.position : lm.rightTemple.position;
        const templeClearX = side * (Math.max(Math.abs(templePos.x), Math.abs(earPos.x)) + r * 0.055);
        const startX = side * outerEdgeX;
        const arm = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(startX, hingeY, ez),
              new THREE.Vector3(templeClearX, hingeY, Math.max(templePos.z, r * 0.38)),
              new THREE.Vector3(earPos.x + side * r * 0.045, earPos.y + r * 0.16, earPos.z + r * 0.02),
              new THREE.Vector3(earPos.x + side * r * 0.035, earPos.y + r * 0.01, earPos.z - r * 0.095),
            ],
            r * (isAviator ? 0.019 : 0.024),
            r * 0.016,
            style,
            poly,
            0.75
          ),
          frameMat
        );
        arm.userData.noOutline = true;
        ewGrp.add(arm);
      }
    }

    // Continuous elliptical goggle head strap connecting both side tension knobs around the head
    if (acc.eyewear === 'goggles') {
      const strapRx = Math.max(Math.abs(lm.leftTemple.position.x), r * 1.05) + r * 0.085;
      const strapRz = Math.max(r * 1.08, ez - r * 0.05);
      const knobX = ex + lensR * 1.12;
      const knobZ = ez - r * 0.03;

      for (const side of [-1, 1] as const) {
        const sideStrap = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(side * knobX, ey, knobZ),
              new THREE.Vector3(side * strapRx, ey + r * 0.02, lm.leftTemple.position.z + r * 0.04),
              new THREE.Vector3(side * strapRx * 0.96, ey + r * 0.03, -r * 0.45),
              new THREE.Vector3(0, ey + r * 0.04, -strapRz),
            ],
            r * 0.058,
            r * 0.054,
            style,
            poly,
            0.3
          ),
          trimMat
        );
        sideStrap.userData.noOutline = true;
        ewGrp.add(sideStrap);
      }

      // Rear tension buckle at occiput
      const rearBuckle = new THREE.Mesh(
        createBeveledBox(r * 0.18, r * 0.15, r * 0.05, r * 0.012, style),
        goldMetalMat
      );
      rearBuckle.position.set(0, ey + r * 0.04, -strapRz - r * 0.01);
      ewGrp.add(rearBuckle);
    }

    // Exact-span bridge between inner lens rims (+ double brow bar for sunglasses & aviators)
    if (acc.eyewear !== 'monocle') {
      const bridgeSpan = Math.max(r * 0.055, innerEdgeX);
      const bridgeY = Math.max(ey + r * 0.02, lm.noseBridge.position.y - r * 0.01);
      const bridge = new THREE.Mesh(
        new THREE.TorusGeometry(bridgeSpan, r * (acc.eyewear === 'goggles' ? 0.034 : 0.021), 6, 12, Math.PI),
        acc.eyewear === 'goggles' ? trimMat : frameMat
      );
      bridge.scale.set(1.0, 0.36, 1.0);
      bridge.position.set(0, bridgeY, ez);
      ewGrp.add(bridge);

      if (acc.eyewear === 'sunglasses') {
        const lh = lensR * 1.54;
        const browBar = new THREE.Mesh(
          createBeveledBox(bridgeSpan * 2.12, r * 0.028, r * 0.028, r * 0.006, style),
          goldMetalMat
        );
        browBar.position.set(0, ey + lh * 0.48, ez + r * 0.005);
        ewGrp.add(browBar);
      } else if (isAviator) {
        const avH = lensR * 1.78;
        const browBar = new THREE.Mesh(
          createBeveledBox(bridgeSpan * 2.2, r * 0.022, r * 0.022, r * 0.005, style),
          frameMat
        );
        browBar.position.set(0, ey + avH * 0.41, ez);
        ewGrp.add(browBar);
      }
    }
  }

  ctx.addOutline(ewGrp, config, 0.65);
  ctx.register(ctx.rig.head, ewGrp);
}
