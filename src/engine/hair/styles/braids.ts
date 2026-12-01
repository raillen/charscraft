import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveStrandColors } from '../palette';

export function addBraids(ctx: HairStyleContext): void {
  const { config, landmarks, style, poly, r, vol, len, hairGroup, hairVertMat, hairSolidMat, tieMat } = ctx;
  for (const side of [-1, 1] as const) {
    const ear = side > 0 ? landmarks.leftEar : landmarks.rightEar;
    const startPos = ear.position.clone().add(new THREE.Vector3(side * r * 0.04, -r * 0.08, -r * 0.26));
    const dropLen = r * 1.52 * len;

    if (style === 'voxel') {
      for (let b = 0; b < 5; b++) {
        const t = b / 4;
        const br = r * (0.24 - t * 0.06) * vol;
        const box = new THREE.Mesh(new THREE.BoxGeometry(br, br * 1.35, br), hairSolidMat);
        box.position.set(
          startPos.x + side * t * r * 0.08,
          startPos.y - t * dropLen,
          startPos.z + t * r * 0.36
        );
        box.castShadow = true;
        hairGroup.add(box);
      }
    } else {
      for (const strand of [-1, 1] as const) {
        const pts: THREE.Vector3[] = [];
        const steps = 9;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const twist = t * Math.PI * 5.0 + (strand > 0 ? Math.PI : 0);
          const braidRad = r * (0.075 - t * 0.025) * vol;
          pts.push(
            new THREE.Vector3(
              startPos.x + side * t * r * 0.09 + Math.cos(twist) * braidRad,
              startPos.y - t * dropLen,
              startPos.z + t * r * 0.38 + Math.sin(twist) * braidRad * 0.8
            )
          );
        }
        const colors = resolveStrandColors(config.hair, {
          zone: 'accents',
          sideX: side * 0.8,
          layer: 'outer',
          lockIndex: (side > 0 ? 2 : 0) + (strand > 0 ? 1 : 0),
          highlightWeight: strand > 0 ? 0.6 : 0.2,
          depthShade: strand > 0 ? 1.02 : 0.9,
        });
        const braidMesh = new THREE.Mesh(
          createParallelTransportHairLockGeometry({
            points: pts,
            baseWidth: r * 0.115 * vol,
            tipWidth: r * 0.042,
            style,
            polyDensity: poly * 0.85,
            thicknessRatio: 0.78,
            initialNormal: new THREE.Vector3(side, 0, 0.3).normalize(),
            rootTaper: 0.3,
            lengthSegs: 12,
            ...colors,
          }),
          hairVertMat
        );
        braidMesh.castShadow = true;
        hairGroup.add(braidMesh);
      }
    }

    const tie = new THREE.Mesh(new THREE.TorusGeometry(r * 0.095, r * 0.032, 6, 12), tieMat);
    tie.position.set(startPos.x + side * r * 0.09, startPos.y - dropLen * 0.94, startPos.z + r * 0.36);
    tie.rotation.x = Math.PI / 2;
    tie.userData.skipNormalTransfer = true;
    hairGroup.add(tie);
  }
}
