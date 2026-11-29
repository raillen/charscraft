import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createLoftGeometry, LoftRing } from '../../geometryHelpers';
import { createHairCardGeometry } from '../hairCardGeometry';
import { resolveLockGradient } from '../palette';
import { addMergedCards } from './cardUtils';

export function addBuns(ctx: HairStyleContext): void {
  const { hs, style, poly, r, vol, fit, hatScale, hairGroup, primary, secondary, hl, segs, hairVertMat, hairCardCrownMat, hairCardCurlMat, hairSolidMat, tieMat, skullPt } = ctx;
  if (fit.suppressTopLocks) return;
  const isPuff = hs === 'afro_puffs';
  const isMessy = hs === 'messy_bun';

  const anchors =
    hs === 'space_buns' || isPuff
      ? [
          { pos: skullPt(-0.78, 0.9, -0.08, r * 0.18 * vol * hatScale), rotY: 0.6 },
          { pos: skullPt(0.78, 0.9, -0.08, r * 0.18 * vol * hatScale), rotY: -0.6 },
        ]
      : hs === 'high_bun' || hs === 'half_updo' || isMessy
      ? [
          {
            pos: skullPt(0, 0.94, -0.34, r * (hs === 'half_updo' ? 0.12 : 0.16) * vol * hatScale),
            rotY: 0,
          },
        ]
      : [
          {
            pos: skullPt(-0.74, 0.66, -0.16, r * 0.16 * vol * hatScale),
            rotY: 0.55,
          },
          {
            pos: skullPt(0.74, 0.66, -0.16, r * 0.16 * vol * hatScale),
            rotY: -0.55,
          },
        ];

  const wrapCardGeos: THREE.BufferGeometry[] = [];

  for (const a of anchors) {
    if (style === 'voxel') {
      const bun = new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.62 * vol, r * 0.58 * vol, r * 0.62 * vol),
        hairSolidMat
      );
      bun.position.copy(a.pos).add(new THREE.Vector3(0, r * 0.16 * vol, 0));
      bun.castShadow = true;
      hairGroup.add(bun);
    } else {
      const br = r * 0.39 * vol * (hs === 'half_updo' ? 0.78 : hs === 'space_buns' ? 1.06 : isPuff ? 1.16 : isMessy ? 1.08 : 1);
      const bunRings: LoftRing[] = [
        { y: -br * 0.45, rx: br * 0.68, rz: br * 0.68 },
        { y: -br * 0.08, rx: br * 0.96, rz: br * 0.94, pleats: 6, pleatAmp: 0.045 },
        { y: br * 0.34, rx: br * 0.84, rz: br * 0.82, pleats: 6, pleatAmp: 0.04 },
        { y: br * 0.64, rx: br * 0.32, rz: br * 0.32 },
      ];
      const bunGeo = createLoftGeometry(bunRings, Math.max(14, segs - 4), true, true, {
        axialSubdivisions: 1,
        smoothProfile: true,
      });
      const bp = bunGeo.attributes.position;
      const bCols = new Float32Array(bp.count * 3);
      const grad = resolveLockGradient(primary, secondary, hl, 0.18);
      const cR = new THREE.Color(grad.rootColor);
      const cT = new THREE.Color(grad.tipColor);
      const cTmp = new THREE.Color();
      for (let k = 0; k < bp.count; k++) {
        const kt = THREE.MathUtils.clamp((bp.getY(k) + br * 0.45) / (br * 1.1), 0, 1);
        cTmp.copy(cR).lerp(cT, kt).multiplyScalar(0.68);
        bCols[k * 3] = cTmp.r;
        bCols[k * 3 + 1] = cTmp.g;
        bCols[k * 3 + 2] = cTmp.b;
      }
      bunGeo.setAttribute('color', new THREE.BufferAttribute(bCols, 3));
      const bunCenter = a.pos.clone().add(new THREE.Vector3(0, br * 0.35, 0));
      const bun = new THREE.Mesh(bunGeo, hairVertMat);
      bun.position.copy(bunCenter);
      bun.castShadow = true;
      bun.userData.noOutline = true;
      hairGroup.add(bun);

      // Coiled overlapping hair-card petals wrapped around the bun core
      const petals = isPuff ? 11 : 8;
      for (let p = 0; p < petals; p++) {
        const baseA = (p / petals) * Math.PI * 2;
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 3; s++) {
          const t = s / 3;
          const theta = baseA + t * 1.45;
          const elev = THREE.MathUtils.lerp(-0.28, 0.48, t) * br;
          const rad = br * (0.98 + Math.sin(t * Math.PI) * 0.08);
          pts.push(new THREE.Vector3(
            bunCenter.x + Math.cos(theta) * rad,
            bunCenter.y + elev,
            bunCenter.z + Math.sin(theta) * rad
          ));
        }
        const out = new THREE.Vector3(Math.cos(baseA + 0.7), 0.28, Math.sin(baseA + 0.7)).normalize();
        const petalGrad = resolveLockGradient(primary, secondary, hl, p % 2 === 0 ? 0.28 : 0.1);
        wrapCardGeos.push(createHairCardGeometry({
          points: pts,
          baseWidth: br * 0.72,
          tipWidth: br * 0.26,
          initialNormal: out,
          camber: isPuff ? 0.44 : 0.36,
          polyDensity: poly * 0.85,
          hairTexture: isPuff ? 'coily' : ctx.hTex,
          waveAmount: isMessy ? 0.2 : 0.04,
          curlAmount: isPuff ? 0.5 : 0,
          strandScale: ctx.config.hair.strandThickness,
          depthShade: p % 2 === 0 ? 1.0 : 0.82,
          widthSegs: 4,
          lengthSegs: 6,
          ...petalGrad,
        }));
      }
    }

    const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.31 * vol, r * 0.052, 8, 16), tieMat);
    band.position.copy(a.pos).add(new THREE.Vector3(0, r * 0.02, 0));
    band.rotation.x = Math.PI / 2;
    band.rotation.y = a.rotY;
    hairGroup.add(band);
  }

  addMergedCards(ctx, wrapCardGeos, isPuff ? hairCardCurlMat : hairCardCrownMat, 'Bun_Wrap_Cards');
}
