import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { getRadialSegments, createBeveledBox, createHairLockGeometry } from '../../geometryHelpers';
import { BONE_INDEX } from '../../anatomy/skinWeights';
import { applyTorsoSkinning, skinRigidGroup } from '../../riggedGeometry';
import { createTorsoRadialProfile, sampleTorsoSurfaceZ } from '../../garments/bodyFit';
import { resolveOutermostTorsoLayerOffset } from '../../garments/layers';
import { shiftHex } from '../../colorUtils';

/**
 * Builds a closed radial belt geometry sampled directly around the real sculpted
 * TorsoRadialProfile + outermost garment layer offset, so belts NEVER clip into
 * fat bellies, high-waisted dresses, hoodies, or jackets.
 */
function createConformedBeltGeometry(
  profile: ReturnType<typeof createTorsoRadialProfile>,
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
    // Slight pillow convexity at belt center so edges read crisply
    const bulge = Math.sin(v * Math.PI) * thickness;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const theta = u * Math.PI * 2;
      const surfaceR = profile.radiusAt(worldY, theta) + layerClearance + bulge;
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

  const beltGrp = new THREE.Group();
  beltGrp.name = 'Belt';
  beltGrp.userData.accessoryPart = 'belt';

  const profile = createTorsoRadialProfile(config, m);
  const waistLayer = resolveOutermostTorsoLayerOffset(config, 'waist') + 0.011;
  const segs = getRadialSegments(style, poly, 22);
  const wScale = m.widthScale;
  const hScale = m.heightScale;

  const beltMat = ctx.makeMat(
    {
      color: acc.beltColor,
      roughness: acc.belt === 'sash' ? 0.78 : 0.54,
      metalness: acc.belt === 'sash' ? 0.02 : 0.08,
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

  const beltH = (acc.belt === 'sash' ? 0.105 : 0.078) * hScale;
  const beltY = m.torsoHeight * 0.14;
  const midY = beltY + beltH * 0.5;
  const beltThickness = (acc.belt === 'sash' ? 0.012 : 0.008) * wScale;

  const beltGeo = createConformedBeltGeometry(
    profile,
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

  const frontZ = sampleTorsoSurfaceZ(profile, m.hipY + midY, 0, waistLayer + beltThickness + 0.006, 'front');

  if (acc.belt === 'sash') {
    // Layered central sash wrap knot + twin asymmetrical draped tails clearing hip profile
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
    const bw = 0.076 * wScale;
    const bh = 0.064 * hScale;
    const bt = 0.013 * wScale;
    const buckleGrp = new THREE.Group();
    buckleGrp.position.set(0, midY, frontZ + 0.004 * wScale);

    const topBar = new THREE.Mesh(createBeveledBox(bw, bt, bt * 1.1, bt * 0.2, style), goldMetalMat);
    topBar.position.set(0, bh * 0.42, 0);
    buckleGrp.add(topBar);

    const botBar = new THREE.Mesh(createBeveledBox(bw, bt, bt * 1.1, bt * 0.2, style), goldMetalMat);
    botBar.position.set(0, -bh * 0.42, 0);
    buckleGrp.add(botBar);

    for (const sx of [-1, 1] as const) {
      const sideBar = new THREE.Mesh(createBeveledBox(bt, bh, bt * 1.1, bt * 0.2, style), goldMetalMat);
      sideBar.position.set(sx * bw * 0.44, 0, 0);
      buckleGrp.add(sideBar);
    }

    // Center prong pin
    const prong = new THREE.Mesh(createBeveledBox(bw * 0.48, bt * 0.46, bt * 0.9, 0.002, style), goldMetalMat);
    prong.position.set(-bw * 0.14, 0, bt * 0.15);
    prong.userData.noOutline = true;
    buckleGrp.add(prong);

    beltGrp.add(buckleGrp);

    // Stitched leather keeper loop right next to the buckle
    const keeperX = bw * 0.74;
    const keeper = new THREE.Mesh(
      createBeveledBox(0.022 * wScale, beltH * 1.08, 0.018 * wScale, 0.004, style),
      beltTrim
    );
    keeper.position.set(
      keeperX,
      midY,
      sampleTorsoSurfaceZ(profile, m.hipY + midY, keeperX, waistLayer + beltThickness + 0.004, 'front')
    );
    keeper.rotation.y = 0.18;
    beltGrp.add(keeper);
  }

  if (acc.belt === 'utility') {
    // 2 sculpted tactical hip pouches with fold-over flaps & brass snap buttons
    for (const side of [-1, 1] as const) {
      const angle = side * 0.88;
      const pR = profile.radiusAt(m.hipY + midY, angle) + waistLayer + 0.024 * wScale;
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

    // Small rear utility D-ring + cylindrical canteen canister on right rear hip
    const rearAngle = -2.25;
    const rR = profile.radiusAt(m.hipY + midY, rearAngle) + waistLayer + 0.026 * wScale;
    const canister = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026 * wScale, 0.026 * wScale, 0.075 * hScale, 10),
      beltTrim
    );
    canister.position.set(Math.sin(rearAngle) * rR, midY - 0.018 * hScale, Math.cos(rearAngle) * rR);
    beltGrp.add(canister);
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
