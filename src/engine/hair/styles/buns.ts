import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createLoftGeometry, LoftRing } from '../../geometryHelpers';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { getHairTextureProfile } from '../textureProfile';
import { resolveStrandColors } from '../palette';
import { addMergedCards } from './cardUtils';

export function addBuns(ctx: HairStyleContext): void {
  const { config, hs, style, poly, r, vol, fit, hatScale, hairGroup, segs, hairVertMat, hairSolidMat, tieMat, skullPt } = ctx;
  if (fit.suppressTopLocks) return;
  const isPuff = hs === 'afro_puffs';
  const isMessy = hs === 'messy_bun';
  const profile = getHairTextureProfile(ctx.hTex, config.hair);

  const anchors =
    hs === 'space_buns' || hs === 'twin_buns' || isPuff
      ? [
          { pos: skullPt(-0.66, 1.0, -0.1, r * 0.18 * vol * hatScale), rotY: 0.6, sideX: -0.75 },
          { pos: skullPt(0.66, 1.0, -0.1, r * 0.18 * vol * hatScale), rotY: -0.6, sideX: 0.75 },
        ]
      : hs === 'high_bun' || hs === 'half_updo' || isMessy
      ? [
          {
            pos: skullPt(0, 0.94, -0.34, r * (hs === 'half_updo' ? 0.12 : 0.15) * vol * hatScale),
            rotY: 0,
            sideX: 0,
          },
        ]
      : [
          {
            pos: skullPt(-0.74, 0.66, -0.16, r * 0.16 * vol * hatScale),
            rotY: 0.55,
            sideX: -0.75,
          },
          {
            pos: skullPt(0.74, 0.66, -0.16, r * 0.16 * vol * hatScale),
            rotY: -0.55,
            sideX: 0.75,
          },
        ];

  const wrapLockGeos: THREE.BufferGeometry[] = [];

  // Sleek sculpted pulled-back scalp locks for space_buns & twin_buns (~18 bold locks instead of 40 alpha cards!)
  if (hs === 'space_buns' || hs === 'twin_buns') {
    const sweepGeos: THREE.BufferGeometry[] = [];
    const N = 18;
    for (let i = 0; i < N; i++) {
      const az = -Math.PI + (i / N) * Math.PI * 2;
      const root = ctx.sampleSkull(az, 0.28);
      const sideIdx = root.position.x >= 0 ? 1 : 0;
      const target = anchors[sideIdx].pos;
      const start = root.position.clone().addScaledVector(root.normal, r * 0.036);
      const end = target.clone().add(new THREE.Vector3(0, -r * 0.08, 0));
      const mid = start.clone().lerp(end, 0.5).addScaledVector(root.normal, r * 0.068);
      const colors = resolveStrandColors(config.hair, {
        zone: root.position.x >= 0 ? 'left_side' : 'right_side',
        sideX: Math.sin(az),
        layer: 'outer',
        lockIndex: i,
        highlightWeight: i % 3 === 0 ? 0.45 : 0.18,
        depthShade: i % 2 === 0 ? 0.96 : 0.88,
        isFront: Math.cos(az) > 0.4,
      });
      sweepGeos.push(createParallelTransportHairLockGeometry({
        points: [start, mid, end],
        baseWidth: r * 0.34,
        tipWidth: r * 0.12,
        style,
        polyDensity: poly * 0.72,
        thicknessRatio: 0.36,
        initialNormal: root.normal,
        rootTaper: 0.28,
        hairTexture: ctx.hTex,
        waveAmount: 0.02,
        curlAmount: 0,
        strandScale: config.hair.strandThickness,
        ...colors,
      }));
    }
    addMergedCards(ctx, sweepGeos, hairVertMat, 'Bun_Scalp_Sweep');
  }

  for (let ai = 0; ai < anchors.length; ai++) {
    const a = anchors[ai];
    if (style === 'voxel') {
      const bun = new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.62 * vol, r * 0.58 * vol, r * 0.62 * vol),
        hairSolidMat
      );
      bun.position.copy(a.pos).add(new THREE.Vector3(0, r * 0.16 * vol, 0));
      bun.castShadow = true;
      hairGroup.add(bun);
    } else {
      const br = r * 0.38 * vol * (hs === 'half_updo' ? 0.78 : hs === 'space_buns' || hs === 'twin_buns' ? 1.2 : isPuff ? 1.15 : isMessy ? 1.08 : 1);
      const bunRings: LoftRing[] = [
        { y: -br * 0.42, rx: br * 0.66, rz: br * 0.66 },
        { y: -br * 0.06, rx: br * 0.96, rz: br * 0.94, pleats: 6, pleatAmp: 0.055 },
        { y: br * 0.34, rx: br * 0.84, rz: br * 0.82, pleats: 6, pleatAmp: 0.05 },
        { y: br * 0.64, rx: br * 0.32, rz: br * 0.32 },
      ];
      const bunGeo = createLoftGeometry(bunRings, Math.max(12, segs - 6), true, true, {
        axialSubdivisions: 1,
        smoothProfile: true,
      });
      const bp = bunGeo.attributes.position;
      const bCols = new Float32Array(bp.count * 3);
      const bunColors = resolveStrandColors(config.hair, {
        zone: 'accents',
        sideX: a.sideX,
        layer: 'inner',
        lockIndex: ai,
        highlightWeight: 0.35,
        depthShade: 0.78,
      });
      const cR = new THREE.Color(bunColors.rootColor);
      const cT = new THREE.Color(bunColors.tipColor);
      const cTmp = new THREE.Color();
      for (let k = 0; k < bp.count; k++) {
        const kt = THREE.MathUtils.clamp((bp.getY(k) + br * 0.42) / (br * 1.06), 0, 1);
        cTmp.copy(cR).lerp(cT, kt);
        bCols[k * 3] = cTmp.r;
        bCols[k * 3 + 1] = cTmp.g;
        bCols[k * 3 + 2] = cTmp.b;
      }
      bunGeo.setAttribute('color', new THREE.BufferAttribute(bCols, 3));
      const bunCenter = a.pos.clone().add(new THREE.Vector3(0, br * 0.34, 0));
      const bun = new THREE.Mesh(bunGeo, hairVertMat);
      bun.position.copy(bunCenter);
      bun.castShadow = true;
      bun.userData.noOutline = true;
      bun.userData.normalTransferCenter = bunCenter.clone();
      hairGroup.add(bun);

      // Coiled sculpted locks wrapped smoothly around each bun
      if (isPuff) {
        const GOLDEN = Math.PI * (3 - Math.sqrt(5));
        const puffCount = 14;
        for (let p = 0; p < puffCount; p++) {
          const y = 0.92 - ((p + 0.5) / puffCount) * 1.65;
          const rad = Math.sqrt(Math.max(0.04, 1 - y * y));
          const theta = p * GOLDEN;
          const out = new THREE.Vector3(Math.sin(theta) * rad, y, Math.cos(theta) * rad).normalize();
          const tangent = new THREE.Vector3().crossVectors(out, new THREE.Vector3(0, 1, 0));
          if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0);
          else tangent.normalize();
          if (p % 2 === 1) tangent.negate();
          const start = bunCenter.clone().addScaledVector(out, br * 0.88);
          const span = br * 0.52;
          const pts = [
            start.clone().addScaledVector(tangent, -span * 0.25),
            start.clone().addScaledVector(out, span * 0.42).addScaledVector(tangent, span * 0.25),
            start.clone().addScaledVector(out, span * 0.14).addScaledVector(tangent, span * 0.65),
          ];
          const colors = resolveStrandColors(config.hair, {
            zone: 'accents',
            sideX: a.sideX,
            layer: 'outer',
            lockIndex: p + ai * 14,
            highlightWeight: p % 3 === 0 ? 0.55 : 0.2,
            depthShade: p % 2 === 0 ? 1.02 : 0.88,
          });
          wrapLockGeos.push(createParallelTransportHairLockGeometry({
            points: pts,
            baseWidth: br * 0.42,
            tipWidth: br * 0.14,
            style,
            polyDensity: poly * 0.65,
            thicknessRatio: 0.72,
            sectionOverride: 'crimped',
            initialNormal: out,
            rootTaper: 0.35,
            hairTexture: 'coily',
            waveAmount: 0.06,
            curlAmount: 0.45,
            strandScale: config.hair.strandThickness,
            ...colors,
          }));
        }
      } else {
        const petals = 6;
        for (let p = 0; p < petals; p++) {
          const baseA = (p / petals) * Math.PI * 2;
          const pts: THREE.Vector3[] = [];
          for (let s = 0; s <= 3; s++) {
            const t = s / 3;
            const theta = baseA + t * 1.75;
            const elev = THREE.MathUtils.lerp(-0.26, 0.54, t) * br;
            const rad = br * (0.96 + Math.sin(t * Math.PI) * 0.1);
            pts.push(new THREE.Vector3(
              bunCenter.x + Math.cos(theta) * rad,
              bunCenter.y + elev,
              bunCenter.z + Math.sin(theta) * rad
            ));
          }
          const out = new THREE.Vector3(Math.cos(baseA + 0.8), 0.32, Math.sin(baseA + 0.8)).normalize();
          const colors = resolveStrandColors(config.hair, {
            zone: 'accents',
            sideX: a.sideX,
            layer: 'outer',
            lockIndex: p + ai * 6,
            highlightWeight: p % 2 === 0 ? 0.65 : 0.22,
            depthShade: p % 2 === 0 ? 1.02 : 0.9,
          });
          wrapLockGeos.push(createParallelTransportHairLockGeometry({
            points: pts,
            baseWidth: br * 0.42,
            tipWidth: br * 0.14,
            style,
            polyDensity: poly * 0.72,
            thicknessRatio: 0.5,
            initialNormal: out,
            rootTaper: 0.32,
            hairTexture: ctx.hTex,
            waveAmount: isMessy ? 0.22 : profile.wave * 0.25,
            curlAmount: profile.curl * 0.4,
            strandScale: config.hair.strandThickness,
            ...colors,
          }));
        }
      }
    }

    const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.31 * vol, r * 0.055, 8, 16), tieMat);
    band.position.copy(a.pos).add(new THREE.Vector3(0, r * 0.02, 0));
    band.rotation.x = Math.PI / 2;
    band.rotation.y = a.rotY;
    band.userData.skipNormalTransfer = true;
    hairGroup.add(band);
  }

  addMergedCards(ctx, wrapLockGeos, hairVertMat, 'Bun_Wrap_Cards');
}
