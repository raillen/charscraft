import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { createBeveledBox, createHairLockGeometry } from '../../geometryHelpers';
import { areEyewearVisible } from '../../accessories/placement';
import { shiftHex } from '../../colorUtils';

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
    acc.eyewear === 'round_glasses' || acc.eyewear === 'monocle' || acc.eyewear === 'goggles';

  const frameMat = ctx.makeMat(
    {
      color: acc.eyewearColor,
      roughness: isMetalFrame ? 0.24 : 0.38,
      metalness: isMetalFrame ? 0.8 : 0.18,
    },
    config,
    wireframe
  );
  const trimMat = ctx.makeMat(
    {
      color: shiftHex(acc.eyewearColor, -0.22),
      roughness: 0.42,
      metalness: isMetalFrame ? 0.65 : 0.35,
    },
    config,
    wireframe
  );

  const isDarkLens = acc.eyewear === 'sunglasses' || acc.eyewear === 'visor';
  const glassMat = ctx.makeMat(
    {
      color:
        acc.eyewear === 'visor'
          ? acc.eyewearColor
          : acc.eyewear === 'goggles'
            ? '#38BDF8'
            : isDarkLens
              ? '#0F172A'
              : '#E0F2FE',
      isGlass: true,
      opacity:
        acc.eyewear === 'visor'
          ? 0.78
          : acc.eyewear === 'goggles'
            ? 0.56
            : isDarkLens
              ? 0.86
              : 0.24,
    },
    config,
    wireframe
  );

  if (acc.eyewear === 'visor') {
    const visorR = Math.max(frontClearZ + r * 0.02, Math.abs(lm.leftTemple.position.x) + r * 0.09);

    // Sleek wraparound curved sci-fi visor shield
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(visorR, visorR * 0.985, r * 0.35, 22, 1, true, -0.88, 1.76),
      glassMat
    );
    visor.position.set(0, ey, 0.0);
    visor.userData.noOutline = true;
    ewGrp.add(visor);

    // Top & bottom beveled cyber frame rims
    const darkArmorMat = ctx.makeMat({ color: '#1E293B', roughness: 0.3, metalness: 0.72 }, config, wireframe);
    const topRim = new THREE.Mesh(
      new THREE.TorusGeometry(visorR * 1.004, r * 0.036, 8, 24, Math.PI * 0.9),
      darkArmorMat
    );
    topRim.rotation.x = Math.PI / 2;
    topRim.rotation.z = Math.PI * 0.05;
    topRim.position.set(0, ey + r * 0.175, 0);
    ewGrp.add(topRim);

    const botRim = new THREE.Mesh(
      new THREE.TorusGeometry(visorR * 0.99, r * 0.02, 6, 22, Math.PI * 0.76),
      darkArmorMat
    );
    botRim.rotation.x = Math.PI / 2;
    botRim.rotation.z = Math.PI * 0.12;
    botRim.position.set(0, ey - r * 0.175, 0);
    ewGrp.add(botRim);

    // Side temple emitter pods + ear anchor struts
    for (const side of [-1, 1] as const) {
      const pod = new THREE.Mesh(
        createBeveledBox(r * 0.09, r * 0.22, r * 0.26, r * 0.02, style),
        darkArmorMat
      );
      pod.position.set(side * (visorR * 0.98), ey, r * 0.12);
      ewGrp.add(pod);

      const led = new THREE.Mesh(createBeveledBox(r * 0.03, r * 0.12, r * 0.14, r * 0.008, style), frameMat);
      led.position.set(side * (visorR * 1.02), ey, r * 0.12);
      led.userData.noOutline = true;
      ewGrp.add(led);
    }
  } else {
    const sides = acc.eyewear === 'monocle' ? ([1] as const) : ([-1, 1] as const);
    const isRound =
      acc.eyewear === 'round_glasses' || acc.eyewear === 'monocle' || acc.eyewear === 'goggles';

    for (const side of sides) {
      if (acc.eyewear === 'goggles') {
        // Deep metallic goggle lens housing cup + outer bezel + leather cushion ring
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(lensR * 1.08, lensR * 1.12, r * 0.14, 18, 1, true),
          frameMat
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

        // Side tension knob
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.045, r * 0.045, r * 0.05, 8), goldMetalMat);
        knob.rotation.z = Math.PI / 2;
        knob.position.set(side * (ex + lensR * 1.14), ey, ez - r * 0.02);
        knob.userData.noOutline = true;
        ewGrp.add(knob);
      } else if (isRound) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(lensR, r * 0.024, 8, 22), frameMat);
        rim.position.set(side * ex, ey, ez);
        ewGrp.add(rim);

        // Subtle inner metal bevel for monocle/round glasses
        const lens = new THREE.Mesh(new THREE.CircleGeometry(lensR * 0.94, 18), glassMat);
        lens.position.set(side * ex, ey, ez - 0.002);
        lens.userData.noOutline = true;
        ewGrp.add(lens);

        // Delicate nose pad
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
        const lw = lensR * (isSun ? 2.26 : 2.12);
        const lh = lensR * (isSun ? 1.56 : 1.46);
        const t = r * (isSun ? 0.042 : 0.03);

        const topBar = new THREE.Mesh(createBeveledBox(lw * 1.06, t * 1.25, t * 1.15, t * 0.25, style), frameMat);
        topBar.position.set(side * ex + side * r * 0.012, ey + lh * 0.5, ez);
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

        // Corner hinge metallic rivet
        const rivet = new THREE.Mesh(createBeveledBox(r * 0.042, r * 0.022, r * 0.02, r * 0.004, style), goldMetalMat);
        rivet.position.set(side * (ex + lw * 0.46), ey + lh * 0.46, ez + t * 0.52);
        rivet.userData.noOutline = true;
        ewGrp.add(rivet);

        const lens = new THREE.Mesh(new THREE.PlaneGeometry(lw * 0.9, lh * 0.9), glassMat);
        lens.position.set(side * ex, ey, ez - 0.002);
        lens.userData.noOutline = true;
        ewGrp.add(lens);
      }

      // Temple arms (glasses/sunglasses) or elastic strap (goggles) or monocle chain
      if (acc.eyewear === 'monocle') {
        const chain = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(ex + lensR * 0.98, ey - r * 0.02, ez),
              new THREE.Vector3(ex + lensR * 1.18, ey - r * 0.34, ez - r * 0.08),
              new THREE.Vector3(ex + lensR * 0.92, ey - r * 0.72, ez - r * 0.14),
            ],
            r * 0.012,
            r * 0.01,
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
        const startX = side * (ex + lensR * 1.04);
        const arm = new THREE.Mesh(
          createHairLockGeometry(
            [
              new THREE.Vector3(startX, ey + r * 0.04, ez),
              new THREE.Vector3(templeClearX, ey + r * 0.04, Math.max(templePos.z, r * 0.38)),
              new THREE.Vector3(earPos.x + side * r * 0.04, earPos.y + r * 0.14, earPos.z + r * 0.03),
              new THREE.Vector3(earPos.x + side * r * 0.035, earPos.y + r * 0.01, earPos.z - r * 0.09),
            ],
            r * 0.024,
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

    // Goggle wraparound head strap
    if (acc.eyewear === 'goggles') {
      const strapRx = Math.max(Math.abs(lm.leftTemple.position.x), r * 1.06) + r * 0.08;
      const strapRz = Math.max(ez - r * 0.06, r * 1.08);
      const strap = new THREE.Mesh(
        new THREE.CylinderGeometry(strapRx, strapRx, r * 0.16, 22, 1, true, Math.PI * 0.36, Math.PI * 1.28),
        trimMat
      );
      strap.scale.set(1, 1, strapRz / strapRx);
      strap.position.set(0, ey + r * 0.02, -r * 0.02);
      ewGrp.add(strap);
    }

    // Bridge between lenses (and double brow bar for sunglasses)
    if (acc.eyewear !== 'monocle') {
      const bridgeSpan = Math.max(r * 0.065, ex - lensR * 0.92);
      const bridge = new THREE.Mesh(
        new THREE.TorusGeometry(bridgeSpan, r * (acc.eyewear === 'goggles' ? 0.034 : 0.022), 6, 12, Math.PI),
        acc.eyewear === 'goggles' ? trimMat : frameMat
      );
      bridge.scale.set(1.0, 0.34, 1.0);
      bridge.position.set(0, Math.max(ey + r * 0.02, lm.noseBridge.position.y - r * 0.01), ez);
      ewGrp.add(bridge);

      if (acc.eyewear === 'sunglasses') {
        const browBar = new THREE.Mesh(
          createBeveledBox(bridgeSpan * 2.1, r * 0.028, r * 0.028, r * 0.006, style),
          goldMetalMat
        );
        browBar.position.set(0, ey + lensR * 0.72, ez + r * 0.006);
        ewGrp.add(browBar);
      }
    }
  }

  ctx.addOutline(ewGrp, config, 0.65);
  ctx.register(ctx.rig.head, ewGrp);
}
