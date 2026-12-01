import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { shiftHex } from '../../colorUtils';
import { areEarringsVisible } from '../../accessories/placement';
import { resolveEarLobePoint, resolveEarPlacement, createLoftGeometry, createHairLockGeometry } from '../../geometryHelpers';

export function buildEarrings(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const style = ctx.style;
  const poly = ctx.poly;
  const acc = config.accessories;
  const r = ctx.radius;
  const lm = ctx.landmarks;

  if (acc.earrings === 'none' || !areEarringsVisible(acc.headwear)) return;

  const erGrp = new THREE.Group();
  erGrp.name = 'Earrings';
  erGrp.userData.accessoryPart = 'earrings';

  const isFeather = acc.earrings === 'feather_earrings';
  const metalMat = ctx.makeMat(
    {
      color: isFeather ? '#D8B25C' : acc.earringsColor,
      roughness: 0.22,
      metalness: 0.86,
    },
    config,
    wireframe
  );
  const gemMat = ctx.makeMat(
    {
      color: shiftHex(acc.earringsColor, -0.18),
      roughness: isFeather ? 0.62 : 0.16,
      metalness: isFeather ? 0.05 : 0.35,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );
  const brightAccentMat = ctx.makeMat(
    {
      color: shiftHex(acc.earringsColor, 0.24),
      roughness: isFeather ? 0.56 : 0.14,
      metalness: isFeather ? 0.08 : 0.6,
      side: THREE.DoubleSide,
    },
    config,
    wireframe
  );

  const earPairs: Array<[-1 | 1, typeof lm.rightEar]> = [
    [-1, lm.rightEar],
    [1, lm.leftEar],
  ];
  // Tight flush earlobe anchor (no artificial hair drift) so earrings genuinely pierce the lobe
  const earSize = config.head.earSize;
  const earOutOffset = r * (style === 'voxel' ? 0.075 * earSize : 0.015 * earSize);

  for (const [side, earAnchor] of earPairs) {
    const placement = resolveEarPlacement({
      anchor: earAnchor,
      radius: r,
      side,
      earForward: config.head.earForward,
      earTilt: config.head.earTilt,
      style,
    });
    const lobePos = resolveEarLobePoint({
      placement,
      earStyle: config.head.earStyle,
      earSize,
      radius: r,
      side,
      style,
      outward: earOutOffset,
    });

    const sideGrp = new THREE.Group();
    sideGrp.position.copy(lobePos);

    // Subtle piercing post entering slightly inward into the earlobe so nothing looks detached
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.012, r * 0.012, r * 0.045, 6),
      metalMat
    );
    post.rotation.z = Math.PI / 2;
    post.position.set(-side * r * 0.014, 0, 0);
    post.userData.noOutline = true;
    sideGrp.add(post);

    if (acc.earrings === 'studs') {
      // Metallic bezel cup + faceted gemstone center flush on earlobe
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.064, r * 0.054, r * 0.03, 10), metalMat);
      bezel.rotation.z = Math.PI / 2;
      bezel.position.set(side * r * 0.008, 0, 0);
      bezel.userData.noOutline = true;
      sideGrp.add(bezel);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.052, 1), brightAccentMat);
      gem.scale.set(0.62, 1, 1);
      gem.position.set(side * r * 0.024, 0, 0);
      gem.userData.noOutline = true;
      sideGrp.add(gem);
    } else if (acc.earrings === 'hoops') {
      // Metallic hoop hanging cleanly from earlobe clasp (top edge passes directly through lobe)
      const hoopR = r * 0.135;
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(hoopR, r * 0.022, 8, 20), metalMat);
      hoop.rotation.y = Math.PI / 2 - side * 0.18;
      hoop.position.set(side * r * 0.008, -hoopR * 0.92, 0);
      hoop.userData.noOutline = true;
      sideGrp.add(hoop);

      const clasp = new THREE.Mesh(new THREE.SphereGeometry(r * 0.034, 8, 6), brightAccentMat);
      clasp.position.set(side * r * 0.006, 0, 0);
      clasp.userData.noOutline = true;
      sideGrp.add(clasp);

      const lowerBead = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.042, 0), gemMat);
      lowerBead.position.set(side * r * 0.008, -hoopR * 1.92, 0);
      lowerBead.userData.noOutline = true;
      sideGrp.add(lowerBead);
    } else if (acc.earrings === 'drops') {
      // Vertically aligned articulated gemstone drop (no sideways drift)
      const hangX = side * r * 0.01;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.046, 8, 6), metalMat);
      stud.position.set(hangX * 0.6, 0, 0);
      stud.userData.noOutline = true;
      sideGrp.add(stud);

      const link = new THREE.Mesh(new THREE.TorusGeometry(r * 0.032, r * 0.009, 6, 10), metalMat);
      link.rotation.y = Math.PI / 2;
      link.position.set(hangX, -r * 0.055, 0);
      link.userData.noOutline = true;
      sideGrp.add(link);

      const drop = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.09, 1), gemMat);
      drop.scale.set(0.7, 1.5, 0.7);
      drop.position.set(hangX, -r * 0.185, 0);
      drop.userData.noOutline = true;
      sideGrp.add(drop);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(r * 0.03, 8, 6), brightAccentMat);
      finial.position.set(hangX, -r * 0.325, 0);
      finial.userData.noOutline = true;
      sideGrp.add(finial);
    } else if (acc.earrings === 'ear_cuff') {
      // Sculpted triple-band metallic helix ear cuff climbing the outer ear rim + delicate chain to lobe stud
      const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.042, 8, 6), metalMat);
      stud.position.set(side * r * 0.008, 0, 0);
      stud.userData.noOutline = true;
      sideGrp.add(stud);

      // Three stacked C-rings hugging the outer ear cartilage edge
      const cuffHeights = [0.13, 0.19, 0.25];
      const cuffBackZ = [-0.03, -0.045, -0.035];
      for (let i = 0; i < cuffHeights.length; i++) {
        const cy = cuffHeights[i] * r * earSize;
        const cz = cuffBackZ[i] * r * earSize;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.068 * earSize, r * (i === 1 ? 0.022 : 0.017), 8, 14, Math.PI * 1.45),
          i === 1 ? brightAccentMat : metalMat
        );
        ring.rotation.x = Math.PI / 2;
        ring.rotation.z = side > 0 ? -Math.PI * 0.25 : Math.PI * 0.8;
        ring.position.set(-side * r * 0.012, cy, cz);
        ring.userData.noOutline = true;
        sideGrp.add(ring);
      }

      // Delicate curved connector chain linking top cuff down to the lobe stud
      const topY = cuffHeights[2] * r * earSize;
      const chain = new THREE.Mesh(
        createHairLockGeometry(
          [
            new THREE.Vector3(side * r * 0.02, topY, cuffBackZ[2] * r * earSize),
            new THREE.Vector3(side * r * 0.055, topY * 0.45, r * 0.018),
            new THREE.Vector3(side * r * 0.012, 0, 0),
          ],
          r * 0.01,
          r * 0.01,
          style,
          poly,
          0.9
        ),
        metalMat
      );
      chain.userData.noOutline = true;
      sideGrp.add(chain);
    } else if (acc.earrings === 'feather_earrings') {
      // Boho feather drop earrings: gold stud + jump ring + twin accent beads + sculpted tapered feather vane
      const hangX = side * r * 0.012;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.038, 8, 6), metalMat);
      stud.position.set(hangX * 0.6, 0, 0);
      stud.userData.noOutline = true;
      sideGrp.add(stud);

      const link = new THREE.Mesh(new THREE.TorusGeometry(r * 0.028, r * 0.008, 6, 10), metalMat);
      link.rotation.y = Math.PI / 2;
      link.position.set(hangX, -r * 0.042, 0);
      link.userData.noOutline = true;
      sideGrp.add(link);

      // Decorative bead collar above feather
      const bead = new THREE.Mesh(new THREE.SphereGeometry(r * 0.032, 8, 6), brightAccentMat);
      bead.position.set(hangX, -r * 0.088, 0);
      bead.userData.noOutline = true;
      sideGrp.add(bead);

      // Central metallic quill shaft
      const quill = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.007, r * 0.004, r * 0.34, 6),
        metalMat
      );
      quill.position.set(hangX, -r * 0.25, 0);
      quill.userData.noOutline = true;
      sideGrp.add(quill);

      // Sculpted gently curved tapered feather blade
      const featherGeo = createLoftGeometry(
        [
          { y: -r * 0.44, rx: r * 0.006, rz: r * 0.012 },
          { y: -r * 0.34, rx: r * 0.014, rz: r * 0.064, xOffset: side * r * 0.008 },
          { y: -r * 0.22, rx: r * 0.016, rz: r * 0.072, xOffset: side * r * 0.012 },
          { y: -r * 0.11, rx: r * 0.01, rz: r * 0.032, xOffset: 0 },
        ],
        10,
        true,
        true,
        { axialSubdivisions: 1, smoothProfile: true }
      );
      const feather = new THREE.Mesh(featherGeo, gemMat);
      feather.position.set(hangX, 0, 0);
      feather.rotation.y = -side * 0.24;
      feather.userData.noOutline = true;
      sideGrp.add(feather);

      // Accent feather tip highlight overlay
      const tipGeo = createLoftGeometry(
        [
          { y: -r * 0.445, rx: r * 0.007, rz: r * 0.014 },
          { y: -r * 0.35, rx: r * 0.015, rz: r * 0.056, xOffset: side * r * 0.008 },
          { y: -r * 0.31, rx: r * 0.01, rz: r * 0.022, xOffset: side * r * 0.009 },
        ],
        8,
        true,
        true
      );
      const tip = new THREE.Mesh(tipGeo, brightAccentMat);
      tip.position.set(hangX, 0, 0);
      tip.rotation.y = -side * 0.24;
      tip.userData.noOutline = true;
      sideGrp.add(tip);
    }

    erGrp.add(sideGrp);
  }

  ctx.register(ctx.rig.head, erGrp);
}
