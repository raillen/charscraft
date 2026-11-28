import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createLoftGeometry, LoftRing } from '../../geometryHelpers';
import { resolveLockGradient } from '../palette';

export function addBuns(ctx: HairStyleContext): void {
  const { hs, style, r, vol, fit, hatScale, hairGroup, primary, secondary, hl, segs, hairVertMat, hairSolidMat, tieMat, skullPt } = ctx;
    if (!fit.suppressTopLocks) {
      const anchors =
        hs === 'high_bun'
          ? [
              {
                pos: skullPt(0, 0.94, -0.34, r * 0.16 * vol * hatScale),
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
          // Sculpted fluted chignon loft instead of a bare sphere
          const br = r * 0.41 * vol;
          const bunRings: LoftRing[] = [
            { y: -br * 0.45, rx: br * 0.72, rz: br * 0.72 },
            { y: -br * 0.08, rx: br * 1.06, rz: br * 1.04, pleats: 6, pleatAmp: 0.045 },
            { y: br * 0.34, rx: br * 0.92, rz: br * 0.9, pleats: 6, pleatAmp: 0.04 },
            { y: br * 0.64, rx: br * 0.36, rz: br * 0.36 },
          ];
          const bunGeo = createLoftGeometry(bunRings, Math.max(14, segs - 4), true, true, {
            axialSubdivisions: 1,
            smoothProfile: true,
          });
          // Apply subtle root-to-top vertex color shading
          const bp = bunGeo.attributes.position;
          const bCols = new Float32Array(bp.count * 3);
          const grad = resolveLockGradient(primary, secondary, hl, 0.25);
          const cR = new THREE.Color(grad.rootColor);
          const cT = new THREE.Color(grad.tipColor);
          const cTmp = new THREE.Color();
          for (let k = 0; k < bp.count; k++) {
            const kt = THREE.MathUtils.clamp((bp.getY(k) + br * 0.45) / (br * 1.1), 0, 1);
            cTmp.copy(cR).lerp(cT, kt);
            bCols[k * 3] = cTmp.r;
            bCols[k * 3 + 1] = cTmp.g;
            bCols[k * 3 + 2] = cTmp.b;
          }
          bunGeo.setAttribute('color', new THREE.BufferAttribute(bCols, 3));
          const bun = new THREE.Mesh(bunGeo, hairVertMat);
          bun.position.copy(a.pos).add(new THREE.Vector3(0, br * 0.35, 0));
          bun.castShadow = true;
          hairGroup.add(bun);
        }

        const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.31 * vol, r * 0.052, 8, 16), tieMat);
        band.position.copy(a.pos).add(new THREE.Vector3(0, r * 0.02, 0));
        band.rotation.x = Math.PI / 2;
        band.rotation.y = a.rotY;
        hairGroup.add(band);
      }
    }
}
