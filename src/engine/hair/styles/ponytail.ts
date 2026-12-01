import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { createHairCardGeometry } from '../hairCardGeometry';
import { getHairTextureProfile } from '../textureProfile';
import { resolveStrandColors } from '../palette';
import { addMergedCards } from './cardUtils';

export function addPonytail(ctx: HairStyleContext): void {
  const { config, style, poly, r, vol, len, hatScale, hairGroup, hTex, hairVertMat, hairSolidMat, tieMat, skullPt } = ctx;
  const profile = getHairTextureProfile(hTex, config.hair);
  const tLen = len * profile.lengthMul;
  const tieAnchor = skullPt(0, 0.38, -0.92, r * 0.088 * hatScale);

  // Sculpted hair tie + subtle wrap band
  const tie = new THREE.Mesh(new THREE.TorusGeometry(r * 0.185, r * 0.068, 8, 16), tieMat);
  tie.position.copy(tieAnchor);
  tie.rotation.x = 0.28;
  tie.castShadow = true;
  tie.userData.skipNormalTransfer = true;
  hairGroup.add(tie);

  const tailSpecs = [
    { dx: 0, dz: 0, w: r * 0.3, dropMul: 1.0, hlStr: 0.25 },
    { dx: -r * 0.14, dz: r * 0.03, w: r * 0.2, dropMul: 0.9, hlStr: 0.55 },
    { dx: r * 0.14, dz: r * 0.03, w: r * 0.2, dropMul: 0.92, hlStr: 0.4 },
    { dx: 0, dz: -r * 0.08, w: r * 0.23, dropMul: 0.96, hlStr: 0.3 },
  ];

  if (style === 'voxel') {
    for (let ti = 0; ti < tailSpecs.length; ti++) {
      const ts = tailSpecs[ti];
      const colors = resolveStrandColors(config.hair, {
        zone: 'accents',
        sideX: ts.dx > 0 ? 0.5 : ts.dx < 0 ? -0.5 : 0,
        lockIndex: ti,
        highlightWeight: ts.hlStr,
      });
      const tailGeo = createParallelTransportHairLockGeometry({
        points: [
          tieAnchor.clone().add(new THREE.Vector3(ts.dx * 0.25, 0, r * 0.04)),
          tieAnchor.clone().add(new THREE.Vector3(ts.dx * 1.15, -r * 0.14, -r * 0.44 * vol + ts.dz)),
          tieAnchor.clone().add(new THREE.Vector3(ts.dx * 1.38, -r * 0.92 * len * ts.dropMul, -r * 0.56 * vol + ts.dz)),
          tieAnchor.clone().add(new THREE.Vector3(ts.dx * 0.82, -r * 1.66 * len * ts.dropMul, -r * 0.28 + ts.dz)),
        ],
        baseWidth: ts.w * vol,
        tipWidth: r * 0.045,
        style,
        polyDensity: poly,
        thicknessRatio: 0.52,
        initialNormal: new THREE.Vector3(0, 0.3, -1).normalize(),
        rootTaper: 0.45,
        ...colors,
      });
      const tail = new THREE.Mesh(tailGeo, hairSolidMat);
      tail.castShadow = true;
      hairGroup.add(tail);
    }
    return;
  }

  // Sculpted inner ponytail core for cohesive 3D volume
  const coreColors = resolveStrandColors(config.hair, {
    zone: 'accents',
    sideX: 0,
    layer: 'inner',
    lockIndex: 0,
    highlightWeight: 0.15,
    depthShade: 0.84,
  });
  const coreGeo = createParallelTransportHairLockGeometry({
    points: [
      tieAnchor.clone().add(new THREE.Vector3(0, 0, r * 0.02)),
      tieAnchor.clone().add(new THREE.Vector3(0, -r * 0.14, -r * 0.42 * vol)),
      tieAnchor.clone().add(new THREE.Vector3(0, -r * 0.88 * tLen, -r * 0.52 * vol)),
      tieAnchor.clone().add(new THREE.Vector3(0, -r * 1.54 * tLen, -r * 0.28)),
    ],
    baseWidth: r * 0.2 * vol * profile.lockWidthMul,
    tipWidth: r * 0.032,
    style,
    polyDensity: poly * 0.72,
    thicknessRatio: 0.55,
    initialNormal: new THREE.Vector3(0, 0.3, -1).normalize(),
    rootTaper: 0.42,
    hairTexture: hTex,
    waveAmount: profile.wave * 0.45,
    curlAmount: profile.curl * 0.55,
    strandScale: config.hair.strandThickness,
    ...coreColors,
  });
  const coreMesh = new THREE.Mesh(coreGeo, hairVertMat);
  coreMesh.name = 'Ponytail_Core';
  coreMesh.castShadow = true;
  coreMesh.userData.noOutline = true;
  hairGroup.add(coreMesh);

  // Cascading sculpted beveled ponytail locks wrapping cleanly around the tail
  const lockCount = 7;
  const lockGeos: THREE.BufferGeometry[] = [];
  const tipWispGeos: THREE.BufferGeometry[] = [];
  const wispMat = hTex === 'curly' || hTex === 'coily' ? ctx.hairCardCurlMat : ctx.hairCardLockMat;
  const flare = profile.flareMul;
  for (let i = 0; i < lockCount; i++) {
    const angle = (i / lockCount) * Math.PI * 2;
    const ox = Math.cos(angle) * r * 0.11 * vol * flare;
    const oz = Math.sin(angle) * r * 0.09 * vol * flare;
    const dropMul = 0.84 + (i % 3) * 0.1;
    const normal = new THREE.Vector3(Math.cos(angle) * 0.7, 0.25, Math.sin(angle) * 0.7 - 0.6).normalize();
    const colors = resolveStrandColors(config.hair, {
      zone: 'accents',
      sideX: Math.cos(angle),
      layer: 'outer',
      lockIndex: i + 1,
      highlightWeight: i % 2 === 0 ? 0.68 : 0.24,
      depthShade: i % 2 === 0 ? 1.02 : 0.9,
    });
    const p0 = tieAnchor.clone().add(new THREE.Vector3(ox * 0.26, 0, oz * 0.26));
    const p1 = tieAnchor.clone().add(new THREE.Vector3(ox * 1.25, -r * 0.16, -r * 0.46 * vol + oz));
    const p2 = tieAnchor.clone().add(new THREE.Vector3(ox * 1.55, -r * 0.94 * tLen * dropMul, -r * 0.58 * vol + oz * 1.15));
    const p3 = tieAnchor.clone().add(new THREE.Vector3(ox * 1.0, -r * 1.68 * tLen * dropMul, -r * 0.3 + oz));

    lockGeos.push(createParallelTransportHairLockGeometry({
      points: [p0, p1, p2, p3],
      baseWidth: r * 0.22 * vol * profile.lockWidthMul,
      tipWidth: r * 0.04,
      style,
      polyDensity: poly * 0.88,
      thicknessRatio: hTex === 'coily' ? 0.62 : 0.48,
      initialNormal: normal,
      rootTaper: 0.42,
      hairTexture: hTex,
      wavePhase: i * 0.95,
      waveAmount: config.hair.waveAmount * 0.7,
      curlAmount: config.hair.curlAmount,
      strandScale: config.hair.strandThickness,
      ...colors,
    }));

    // Tier 3 Hybrid 1-bit alpha wispy tips fanning softly past the solid tail ends
    if (i % 2 === 0) {
      const wStart = p1.clone().lerp(p2, 0.45).addScaledVector(normal, r * 0.018);
      const wMid = p2.clone().lerp(p3, 0.45).addScaledVector(normal, r * 0.022);
      const wEnd = p3.clone().add(new THREE.Vector3(ox * 0.25, -r * 0.16 * tLen, -r * 0.04));
      tipWispGeos.push(createHairCardGeometry({
        points: [wStart, wMid, wEnd],
        baseWidth: r * 0.2 * vol * profile.lockWidthMul,
        tipWidth: r * 0.14 * vol,
        initialNormal: normal,
        camber: 0.3,
        polyDensity: poly * 0.75,
        hairTexture: hTex,
        wavePhase: i * 1.15,
        waveAmount: config.hair.waveAmount * 0.55,
        curlAmount: config.hair.curlAmount * 0.65,
        strandScale: config.hair.strandThickness,
        widthSegs: 3,
        lengthSegs: 6,
        ...colors,
      }));
    }
  }
  addMergedCards(ctx, lockGeos, hairVertMat, 'Ponytail_Cards');
  addMergedCards(ctx, tipWispGeos, wispMat, 'Ponytail_Tip_Wisps', false);
}
