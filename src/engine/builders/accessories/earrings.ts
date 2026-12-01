import * as THREE from 'three';
import { AccessoryBuildContext } from './context';
import { shiftHex } from '../../colorUtils';
import { areEarringsVisible } from '../../accessories/placement';
import { resolveEarLobePoint, resolveEarPlacement } from '../../geometryHelpers';

export function buildEarrings(ctx: AccessoryBuildContext): void {
  const { config, wireframe } = ctx;
  const style = ctx.style;
  const acc = config.accessories;
  const r = ctx.radius;
  const lm = ctx.landmarks;

  if (acc.earrings === 'none' || !areEarringsVisible(acc.headwear)) return;

  const erGrp = new THREE.Group();
  erGrp.name = 'Earrings';
  erGrp.userData.accessoryPart = 'earrings';

  const metalMat = ctx.makeMat(
    { color: acc.earringsColor, roughness: 0.22, metalness: 0.86 },
    config,
    wireframe
  );
  const gemMat = ctx.makeMat(
    { color: shiftHex(acc.earringsColor, -0.18), roughness: 0.16, metalness: 0.35 },
    config,
    wireframe
  );
  const brightAccentMat = ctx.makeMat(
    { color: shiftHex(acc.earringsColor, 0.26), roughness: 0.14, metalness: 0.6 },
    config,
    wireframe
  );

  const earPairs: Array<[-1 | 1, typeof lm.rightEar]> = [
    [-1, lm.rightEar],
    [1, lm.leftEar],
  ];
  const hasCurtainHair =
    config.hair.style === 'bob' ||
    config.hair.style === 'long_straight' ||
    config.hair.style === 'wavy_shoulder' ||
    config.hair.style === 'curly_afro';
  const hairPad = hasCurtainHair ? 0.032 : 0;
  const earOutOffset =
    r *
    (style === 'voxel'
      ? 0.1 * config.head.earSize
      : 0.048 * config.head.earSize + hairPad);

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
      earSize: config.head.earSize,
      radius: r,
      side,
      style,
      outward: earOutOffset,
    });

    const sideGrp = new THREE.Group();
    sideGrp.position.copy(lobePos);

    if (acc.earrings === 'studs') {
      // Metallic bezel cup + faceted gemstone center
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.068, r * 0.056, r * 0.032, 10), metalMat);
      bezel.rotation.z = Math.PI / 2;
      bezel.userData.noOutline = true;
      sideGrp.add(bezel);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.056, 1), brightAccentMat);
      gem.scale.set(0.65, 1, 1);
      gem.position.set(side * r * 0.018, 0, 0);
      gem.userData.noOutline = true;
      sideGrp.add(gem);
    } else if (acc.earrings === 'hoops') {
      // Sleek metallic hoop + clasp bead + lower charm accent
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * 0.145, r * 0.023, 8, 20), metalMat);
      hoop.rotation.y = Math.PI / 2 - side * 0.22;
      hoop.position.set(side * r * 0.026, -r * 0.1, 0);
      hoop.userData.noOutline = true;
      sideGrp.add(hoop);

      const clasp = new THREE.Mesh(new THREE.SphereGeometry(r * 0.036, 8, 6), brightAccentMat);
      clasp.position.set(0, r * 0.015, 0);
      clasp.userData.noOutline = true;
      sideGrp.add(clasp);

      const lowerBead = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.044, 0), gemMat);
      lowerBead.position.set(side * r * 0.026, -r * 0.245, 0);
      lowerBead.userData.noOutline = true;
      sideGrp.add(lowerBead);
    } else {
      // Articulated gemstone drop: bezel stud + tiny jump ring + faceted crystal pendant + pearl finial
      const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.05, 8, 6), metalMat);
      stud.userData.noOutline = true;
      sideGrp.add(stud);

      const link = new THREE.Mesh(new THREE.TorusGeometry(r * 0.034, r * 0.01, 6, 10), metalMat);
      link.rotation.y = Math.PI / 2;
      link.position.set(side * r * 0.016, -r * 0.06, 0);
      link.userData.noOutline = true;
      sideGrp.add(link);

      const drop = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.095, 1), gemMat);
      drop.scale.set(0.72, 1.5, 0.72);
      drop.position.set(side * r * 0.024, -r * 0.19, 0);
      drop.userData.noOutline = true;
      sideGrp.add(drop);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(r * 0.032, 8, 6), brightAccentMat);
      finial.position.set(side * r * 0.024, -r * 0.34, 0);
      finial.userData.noOutline = true;
      sideGrp.add(finial);
    }

    erGrp.add(sideGrp);
  }

  ctx.register(ctx.rig.head, erGrp);
}
