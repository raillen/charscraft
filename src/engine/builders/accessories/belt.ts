import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { getRadialSegments, createBeveledBox, createHairLockGeometry } from '../../geometryHelpers';
import { BONE_INDEX } from '../../anatomy/skinWeights';
import { applyTorsoSkinning, skinRigidGroup } from '../../riggedGeometry';
import { createTorsoRadialProfile, sampleTorsoSurfaceZ } from '../../garments/bodyFit';
import { resolveAccessorySockets } from '../../accessories/sockets';
import { shiftHex } from '../../colorUtils';

/**
 * Builds a closed radial belt geometry sampled directly around the real sculpted
 * TorsoRadialProfile + outermost garment layer offset, so belts NEVER clip into
 * fat bellies, high-waisted dresses, hoodies, or jackets.
 */
function createConformedBeltGeometry(
  profile: ReturnType<typeof createTorsoRadialProfile>,
  referenceRadiusAtAngle: (theta: number) => number,
  hipY: number,
  beltBottomLocalY: number,
  beltHeight: number,
  layerClearance: number,
  thickness: number,
  radialSegments: number
): THREE.BufferGeometry {
  const rows = 4;
  const cols = radialSegments;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const localY = beltBottomLocalY + v * beltHeight;
    const worldY = hipY + localY;
    const bulge = Math.sin(v * Math.PI) * thickness;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const theta = u * Math.PI * 2;
      const clampedY = THREE.MathUtils.clamp(worldY, profile.yMin, profile.yMax);
      const baseR = Math.max(profile.radiusAt(clampedY, theta), referenceRadiusAtAngle(theta));
      const surfaceR = baseR + layerClearance + bulge;
      positions.push(Math.sin(theta) * surfaceR, localY, Math.cos(theta) * surfaceR);
      uvs.push(u, v);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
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

export function buildBelt(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const m = ctx.metrics;
  const style = ctx.style;
  const poly = ctx.poly;
  const acc = config.accessories;
  const goldMetalMat = ctx.goldMetalMat;

  if (acc.belt === 'none') return;

  const beltSockets = resolveAccessorySockets(config, ctx.referenceSurface).belt;
  const beltGrp = new THREE.Group();
  beltGrp.name = 'Belt';
  beltGrp.userData.accessoryPart = 'belt';
  beltGrp.userData.socketId = beltSockets.waistFront.id;

  const profile = ctx.referenceSurface.torsoProfile;
  const waistLayer = beltSockets.layerClearance;
  const segs = getRadialSegments(style, poly, 22);
  const wScale = m.widthScale;
  const hScale = m.heightScale;

  const isChainBelt = acc.belt === 'chain_belt';
  const beltMat = ctx.makeMat(
    {
      color: acc.beltColor,
      roughness: acc.belt === 'sash' ? 0.78 : isChainBelt ? 0.42 : 0.54,
      metalness: acc.belt === 'sash' ? 0.02 : isChainBelt ? 0.25 : 0.08,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );
  const beltTrim = ctx.makeMat(
    {
      color: shiftHex(acc.beltColor, -0.18),
      roughness: 0.6,
      metalness: 0.08,
    },
    config,
    wireframe
  );
  const silverMetalMat = ctx.makeMat(
    { color: '#D8DEE9', roughness: 0.2, metalness: 0.88 },
    config,
    wireframe
  );

  const beltH = (acc.belt === 'sash' ? 0.105 : 0.078) * hScale;
  const beltY = m.torsoHeight * 0.14;
  const midY = beltSockets.waistYLocal;
  const beltThickness = (acc.belt === 'sash' ? 0.013 : 0.010) * wScale;

  const beltGeo = createConformedBeltGeometry(
    profile,
    beltSockets.radiusAtAngle,
    m.hipY,
    beltY,
    beltH,
    waistLayer,
    beltThickness,
    segs
  );
  const belt = new THREE.Mesh(beltGeo, beltMat);
  belt.castShadow = true;
  beltGrp.add(belt);

  const frontZ = Math.max(
    beltSockets.waistFront.position.z + beltThickness + 0.002,
    sampleTorsoSurfaceZ(profile, m.hipY + midY, 0, waistLayer + beltThickness + 0.002, 'front')
  );

  if (acc.belt === 'sash') {
    const knot = new THREE.Mesh(
      createBeveledBox(0.084 * wScale, 0.076 * hScale, 0.048 * wScale, 0.016 * wScale, style),
      beltTrim
    );
    knot.position.set(m.hipW * 0.28, midY, sampleTorsoSurfaceZ(profile, m.hipY + midY, m.hipW * 0.28, waistLayer + 0.02, 'front'));
    knot.rotation.y = 0.28;
    beltGrp.add(knot);

    for (const [idx, xMul, endY] of [
      [0, 0.34, -0.22 * hScale],
      [1, 0.52, -0.13 * hScale],
    ] as const) {
      const x0 = m.hipW * xMul;
      const x1 = m.hipW * (xMul + 0.14);
      const x2 = m.hipW * (xMul + 0.22);
      const tail = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(x0, midY, sampleTorsoSurfaceZ(profile, m.hipY + midY, x0, waistLayer + 0.018, 'front')),
            new THREE.Vector3(x1, -0.02 * hScale, sampleTorsoSurfaceZ(profile, m.hipY - 0.02 * hScale, x1, waistLayer + 0.026, 'front')),
            new THREE.Vector3(x2, endY, sampleTorsoSurfaceZ(profile, m.hipY + endY, x2, waistLayer + 0.032, 'front')),
          ],
          (idx === 0 ? 0.044 : 0.036) * wScale,
          (idx === 0 ? 0.038 : 0.03) * wScale,
          style,
          poly,
          0.28
        ),
        idx === 0 ? beltMat : beltTrim
      );
      tail.castShadow = true;
      beltGrp.add(tail);
    }
  } else {
    // Framed metallic buckle (4 separate bars + prong pin + keeper loop)
    const buckleMetal = isChainBelt ? silverMetalMat : goldMetalMat;
    const bw = 0.076 * wScale;
    const bh = 0.064 * hScale;
    const bt = 0.013 * wScale;
    const buckleGrp = new THREE.Group();
    buckleGrp.position.set(0, midY, frontZ + 0.004 * wScale);

    const topBar = new THREE.Mesh(createBeveledBox(bw, bt, bt * 1.1, bt * 0.2, style), buckleMetal);
    topBar.position.set(0, bh * 0.42, 0);
    buckleGrp.add(topBar);

    const botBar = new THREE.Mesh(createBeveledBox(bw, bt, bt * 1.1, bt * 0.2, style), buckleMetal);
    botBar.position.set(0, -bh * 0.42, 0);
    buckleGrp.add(botBar);

    for (const sx of [-1, 1] as const) {
      const sideBar = new THREE.Mesh(createBeveledBox(bt, bh, bt * 1.1, bt * 0.2, style), buckleMetal);
      sideBar.position.set(sx * bw * 0.44, 0, 0);
      buckleGrp.add(sideBar);
    }

    const prong = new THREE.Mesh(createBeveledBox(bw * 0.48, bt * 0.46, bt * 0.9, 0.002, style), buckleMetal);
    prong.position.set(-bw * 0.14, 0, bt * 0.15);
    prong.userData.noOutline = true;
    buckleGrp.add(prong);

    beltGrp.add(buckleGrp);

    const keeperX = bw * 0.74;
    const keeper = new THREE.Mesh(
      createBeveledBox(0.022 * wScale, beltH * 1.08, 0.018 * wScale, 0.004, style),
      beltTrim
    );
    keeper.position.set(
      keeperX,
      midY,
      sampleTorsoSurfaceZ(profile, m.hipY + midY, keeperX, waistLayer + beltThickness + 0.002, 'front')
    );
    keeper.rotation.y = 0.18;
    beltGrp.add(keeper);
  }

  if (acc.belt === 'utility') {
    for (const side of [-1, 1] as const) {
      const angle = side * 0.88;
      const pR = profile.radiusAt(m.hipY + midY, angle) + waistLayer + beltThickness + 0.008 * wScale;
      const pGrp = new THREE.Group();
      pGrp.position.set(Math.sin(angle) * pR, midY - 0.01 * hScale, Math.cos(angle) * pR);
      pGrp.rotation.y = angle;

      const pouchBody = new THREE.Mesh(
        createBeveledBox(0.072 * wScale, 0.088 * hScale, 0.044 * wScale, 0.008 * wScale, style),
        beltMat
      );
      pouchBody.castShadow = true;
      pGrp.add(pouchBody);

      const flap = new THREE.Mesh(
        createBeveledBox(0.076 * wScale, 0.036 * hScale, 0.048 * wScale, 0.006 * wScale, style),
        beltTrim
      );
      flap.position.set(0, 0.028 * hScale, 0.002 * wScale);
      pGrp.add(flap);

      const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * wScale, 0.009 * wScale, 0.01 * wScale, 8), goldMetalMat);
      snap.rotation.x = Math.PI / 2;
      snap.position.set(0, 0.018 * hScale, 0.026 * wScale);
      snap.userData.noOutline = true;
      pGrp.add(snap);

      beltGrp.add(pGrp);
    }

    const rearAngle = -2.25;
    const rR = profile.radiusAt(m.hipY + midY, rearAngle) + waistLayer + beltThickness + 0.008 * wScale;
    const canister = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026 * wScale, 0.026 * wScale, 0.075 * hScale, 10),
      beltTrim
    );
    canister.position.set(Math.sin(rearAngle) * rR, midY - 0.018 * hScale, Math.cos(rearAngle) * rR);
    beltGrp.add(canister);
  } else if (acc.belt === 'chain_belt') {
    // Punk/streetwear metal grommet studs around belt + twin draped silver wallet chains along the hips
    const studCount = 12;
    for (let i = 0; i < studCount; i++) {
      const a = (i / studCount) * Math.PI * 2;
      // Skip directly over the front buckle
      if (Math.abs(Math.sin(a)) < 0.24 && Math.cos(a) > 0) continue;
      const sr = profile.radiusAt(m.hipY + midY, a) + waistLayer + beltThickness + 0.004 * wScale;
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * wScale, 0.011 * wScale, 0.007 * wScale, 6), silverMetalMat);
      stud.rotation.x = Math.PI / 2;
      stud.rotation.z = -a;
      stud.position.set(Math.sin(a) * sr, midY, Math.cos(a) * sr);
      stud.userData.noOutline = true;
      beltGrp.add(stud);
    }

    // Two layered draped catenary wallet chains looping smoothly from front-left hip to rear-left hip
    const linkGeo = new THREE.TorusGeometry(0.011 * wScale, 0.0038 * wScale, 5, 8);
    const up = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    const chainSpecs = [
      { startAngle: 0.42, endAngle: 1.98, droop: 0.095 * hScale, links: 15, extraR: 0.016 * wScale },
      { startAngle: 0.56, endAngle: 1.84, droop: 0.145 * hScale, links: 17, extraR: 0.02 * wScale },
    ];
    for (const spec of chainSpecs) {
      const pts: THREE.Vector3[] = [];
      const samples = 7;
      for (let s = 0; s <= samples; s++) {
        const t = s / samples;
        const a = THREE.MathUtils.lerp(spec.startAngle, spec.endAngle, t);
        const dropY = midY - Math.sin(t * Math.PI) * spec.droop;
        const rHere = profile.radiusAt(m.hipY + dropY, a) + waistLayer + beltThickness + spec.extraR;
        pts.push(new THREE.Vector3(Math.sin(a) * rHere, dropY, Math.cos(a) * rHere));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      for (let l = 0; l < spec.links; l++) {
        const t = (l + 0.5) / spec.links;
        const pos = curve.getPointAt(t);
        curve.getTangentAt(t, tangent).normalize();
        const link = new THREE.Mesh(linkGeo, silverMetalMat);
        link.position.copy(pos);
        quat.setFromUnitVectors(up, tangent);
        link.quaternion.copy(quat);
        link.rotateY(l % 2 === 0 ? 0.5 : -0.5);
        link.userData.noOutline = true;
        beltGrp.add(link);
      }

      // Clasp rings at chain anchor points
      for (const anchorA of [spec.startAngle, spec.endAngle]) {
        const ar = profile.radiusAt(m.hipY + midY, anchorA) + waistLayer + beltThickness + 0.01 * wScale;
        const clasp = new THREE.Mesh(new THREE.TorusGeometry(0.013 * wScale, 0.0038 * wScale, 5, 10), silverMetalMat);
        clasp.position.set(Math.sin(anchorA) * ar, midY - 0.01 * hScale, Math.cos(anchorA) * ar);
        clasp.rotation.y = anchorA;
        clasp.userData.noOutline = true;
        beltGrp.add(clasp);
      }
    }
  } else if (acc.belt === 'holster_belt') {
    // Rugged western/tactical holster belt: brass ammo loops on left hip + angled leather holster on right hip
    for (let i = 0; i < 6; i++) {
      const a = 0.52 + i * 0.16;
      const lr = profile.radiusAt(m.hipY + midY, a) + waistLayer + beltThickness + 0.008 * wScale;
      const cartridge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0065 * wScale, 0.0065 * wScale, 0.044 * hScale, 6),
        goldMetalMat
      );
      cartridge.position.set(Math.sin(a) * lr, midY + 0.004 * hScale, Math.cos(a) * lr);
      cartridge.userData.noOutline = true;
      beltGrp.add(cartridge);
    }

    // Sculpted drop holster seated snugly on right front-side hip (clear of hanging arms & thigh)
    const holsterAngle = -1.08;
    const hY = midY - 0.085 * hScale;
    const hR = profile.radiusAt(m.hipY + hY, holsterAngle) + waistLayer + beltThickness + 0.02 * wScale;
    const hGrp = new THREE.Group();
    hGrp.position.set(Math.sin(holsterAngle) * hR, hY, Math.cos(holsterAngle) * hR);
    hGrp.rotation.y = holsterAngle;

    // Suspension hanger tab connecting holster directly up to belt band
    const hanger = new THREE.Mesh(
      createBeveledBox(0.056 * wScale, 0.095 * hScale, 0.014 * wScale, 0.004, style),
      beltTrim
    );
    hanger.position.set(0, 0.068 * hScale, -0.012 * wScale);
    hGrp.add(hanger);

    // Tapered molded leather holster sheath
    const sheath = new THREE.Mesh(
      createBeveledBox(0.064 * wScale, 0.135 * hScale, 0.044 * wScale, 0.01 * wScale, style),
      beltMat
    );
    sheath.rotation.z = 0.14;
    sheath.castShadow = true;
    hGrp.add(sheath);

    // Retention strap + brass snap across top of holster
    const retStrap = new THREE.Mesh(
      createBeveledBox(0.07 * wScale, 0.022 * hScale, 0.048 * wScale, 0.004, style),
      beltTrim
    );
    retStrap.position.set(0.005 * wScale, 0.036 * hScale, 0.002 * wScale);
    retStrap.rotation.z = 0.14;
    hGrp.add(retStrap);

    const hSnap = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * wScale, 0.008 * wScale, 0.01 * wScale, 8), goldMetalMat);
    hSnap.rotation.x = Math.PI / 2;
    hSnap.position.set(0.005 * wScale, 0.036 * hScale, 0.026 * wScale);
    hSnap.userData.noOutline = true;
    hGrp.add(hSnap);

    // Stylized metallic/wood grip handle peeking cleanly out of top of holster
    const gripMat = ctx.makeMat({ color: '#262C36', roughness: 0.36, metalness: 0.68 }, config, wireframe);
    const grip = new THREE.Mesh(
      createBeveledBox(0.048 * wScale, 0.056 * hScale, 0.028 * wScale, 0.006 * wScale, style),
      gripMat
    );
    grip.position.set(-0.02 * wScale, 0.08 * hScale, 0.004 * wScale);
    grip.rotation.z = 0.56;
    grip.castShadow = true;
    hGrp.add(grip);

    beltGrp.add(hGrp);
  }

  if (style === 'voxel') {
    ctx.addOutline(beltGrp, config);
    ctx.register(ctx.rig.hips, beltGrp);
  } else {
    const skinned = skinRigidGroup(beltGrp, ctx.rig, BONE_INDEX.chest, ctx.rig.hips);
    for (const child of skinned.children) {
      if (child instanceof THREE.SkinnedMesh) {
        applyTorsoSkinning(child.geometry, m.hipY, m.torsoHeight);
      }
    }
    ctx.addOutline(skinned, config);
    ctx.register(ctx.rig.root, skinned);
  }
}
