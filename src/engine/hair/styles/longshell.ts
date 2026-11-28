import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createConformingBobShellGeometry } from '../scalp';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { resolveLockGradient } from '../palette';

export function addLongShell(ctx: HairStyleContext): void {
  const { surfaceParams, landmarks, hs, style, poly, r, fw, vol, len, cy, hatScale, hairGroup, primary, secondary, hl, hTex, segs, hairVertMat, hairDoubleVertMat, hairSolidMat, skullPt } = ctx;
    const drop =
      hs === 'long_straight'
        ? r * 2.0 * len
        : hs === 'wavy_shoulder'
        ? r * 1.38 * len
        : r * 0.92 * len;
    const isWavy = hs === 'wavy_shoulder' || hTex === 'wavy' || hTex === 'curly';

    if (style !== 'voxel') {
      const bobShell = new THREE.Mesh(
        createConformingBobShellGeometry({
          surfaceParams,
          volume: vol,
          drop,
          hatScale,
          segments: segs,
          tuckTip: hs === 'bob',
          wavy: isWavy,
          primaryColor: primary,
          secondaryColor: secondary,
          highlights: hl,
        }),
        hairDoubleVertMat
      );
      bobShell.castShadow = true;
      bobShell.receiveShadow = true;
      hairGroup.add(bobShell);

      // Sculpted face-framing cheek locks rooted smoothly into the temples & hugging jaw silhouette
      for (const side of [-1, 1] as const) {
        const temple = side > 0 ? landmarks.leftTemple : landmarks.rightTemple;
        const jaw = side > 0 ? landmarks.jawLeft : landmarks.jawRight;
        const wave = isWavy ? side * r * 0.075 : 0;

        const p0 = skullPt(side * 0.58, 0.56, 0.58, r * 0.04 * hatScale);
        const p1 = temple.position.clone().add(new THREE.Vector3(side * r * 0.14 * vol + wave, -r * 0.18, r * 0.06));
        const p2 = jaw.position.clone().add(new THREE.Vector3(side * r * 0.22 * vol - wave, -drop * 0.28, r * 0.04));
        const p3 = new THREE.Vector3(
          side * Math.max(Math.abs(jaw.position.x) * (hs === 'bob' ? 0.92 : 1.08), r * 0.72 * fw),
          cy - drop * 0.95,
          r * 0.28
        );

        const grad = resolveLockGradient(primary, secondary, hl, 0.42);
        const cheekLock = new THREE.Mesh(
          createParallelTransportHairLockGeometry({
            points: [p0, p1, p2, p3],
            baseWidth: r * 0.21 * vol,
            tipWidth: r * 0.052,
            style,
            polyDensity: poly,
            thicknessRatio: 0.42,
            initialNormal: new THREE.Vector3(side * 0.85, 0.1, 0.52).normalize(),
            rootTaper: 0.42,
            hairTexture: isWavy ? 'wavy' : hTex,
            wavePhase: side * 0.8,
            ...grad,
          }),
          hairVertMat
        );
        cheekLock.castShadow = true;
        cheekLock.userData.noOutline = true;
        hairGroup.add(cheekLock);
      }
    } else {
      const strands = 7;
      for (let i = 0; i < strands; i++) {
        const frac = i / (strands - 1);
        const angle = Math.PI + (frac - 0.5) * Math.PI * 1.34;
        const rad = r * 1.02 * THREE.MathUtils.lerp(1.0, vol, 0.4);
        const x = Math.sin(angle) * rad * fw;
        const z = Math.cos(angle) * rad;
        const lockGeo = createParallelTransportHairLockGeometry({
          points: [
            new THREE.Vector3(x * 0.84, cy + r * 0.54 * hatScale, z * 0.84),
            new THREE.Vector3(x * 1.04, cy, z * 1.04),
            new THREE.Vector3(x * 1.02, cy - drop, z * 1.02),
          ],
          baseWidth: r * 0.32 * vol,
          tipWidth: r * 0.14,
          style,
          polyDensity: poly,
          thicknessRatio: 0.55,
        });
        const strand = new THREE.Mesh(lockGeo, hairSolidMat);
        strand.castShadow = true;
        hairGroup.add(strand);
      }
    }
}
