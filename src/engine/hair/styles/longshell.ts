import * as THREE from 'three';
import { HairStyleContext } from './context';
import { createParallelTransportHairLockGeometry } from '../hairLocks';
import { getHairTextureProfile } from '../textureProfile';
import { resolveStrandColors } from '../palette';
import { addMergedCards } from './cardUtils';

export function addLongShell(ctx: HairStyleContext): void {
  const { config, landmarks, hs, style, poly, r, fw, vol, len, cy, hatScale, hairGroup, rng, hTex, hairSolidMat, sampleSkull, skullPt } = ctx;
  const profile = getHairTextureProfile(hTex, config.hair);
  const baseDrop =
    hs === 'long_straight'
      ? r * 1.85 * len
      : hs === 'long_curly'
      ? r * 1.55 * len
      : hs === 'wavy_shoulder'
      ? r * 1.38 * len
      : hs === 'lob'
      ? r * 1.35 * len
      : r * 0.84 * len;
  const drop = baseDrop * profile.lengthMul;
  const isCurly = hTex === 'curly' || hTex === 'coily';

  if (style !== 'voxel') {
    const density = THREE.MathUtils.clamp(config.hair.strandDensity, 0.65, 1.45) *
      (hs === 'long_straight' ? 0.88 : hs === 'bob' || hs === 'bob_curly' ? 0.92 : 0.96);
    const startAz = 0.74;
    const endAz = Math.PI * 2 - 0.74;

    // Clean 2-tier sculpted beveled curtain (no redundant 3rd & 4th overlapping curtain!)
    // Inner tier provides underlayer depth & peekaboo dye color; Mid tier defines bold sculpted locks.
    const tiers = [
      {
        count: Math.max(8, Math.round(11 * density)),
        pad: 0.064,
        width: 0.48,
        dropScale: 0.95,
        shade: 0.76,
        densityMul: 0.72,
        layer: 'inner' as const,
        name: 'Curtain_Cards_Inner',
      },
      {
        count: Math.max(10, Math.round(14 * density * Math.min(1.12, profile.lockCountMul))),
        pad: 0.098,
        width: 0.42,
        dropScale: 1.0,
        shade: 1.0,
        densityMul: 0.92,
        layer: 'outer' as const,
        name: 'Curtain_Cards_Mid',
      },
    ];

    for (let ti = 0; ti < tiers.length; ti++) {
      const tier = tiers[ti];
      const geos: THREE.BufferGeometry[] = [];
      for (let i = 0; i < tier.count; i++) {
        const frac = tier.count === 1 ? 0.5 : (i + ti * 0.37) / tier.count;
        const clampedFrac = THREE.MathUtils.clamp(frac, 0.02, 0.98);
        const az = THREE.MathUtils.lerp(startAz, endAz, clampedFrac) + rng.range(-0.025, 0.025);
        const rawRootEl = 0.62 + Math.sin(clampedFrac * Math.PI) * 0.18;
        const rootEl = ctx.fit.coverElevation !== null
          ? Math.min(rawRootEl, ctx.fit.coverElevation + 0.04)
          : rawRootEl;
        const root = sampleSkull(az, rootEl);
        const outward = root.normal.clone();
        const pad = r * tier.pad * THREE.MathUtils.lerp(0.88, vol, 0.46) * hatScale;
        const side = Math.sin(az);
        const backness = Math.max(0, -Math.cos(az));
        const tuck = hs === 'bob' || hs === 'bob_curly' ? -r * 0.065 : r * (0.035 + ti * 0.02);
        const curDrop = drop * tier.dropScale * (0.9 + Math.sin(clampedFrac * Math.PI) * 0.12) * rng.range(0.93, 1.06);

        const flare = profile.flareMul;
        const p0 = root.position.clone().addScaledVector(outward, pad * (ctx.fit.coverElevation !== null ? 0.62 : 0.85));
        const p1 = root.position.clone()
          .addScaledVector(outward, pad * 1.16)
          .add(new THREE.Vector3(side * r * 0.04 * vol * flare, -curDrop * 0.34, -backness * r * 0.04));
        const p2 = root.position.clone()
          .addScaledVector(outward, pad * 1.1)
          .add(new THREE.Vector3(side * r * 0.08 * vol * flare, -curDrop * 0.68, -backness * r * 0.05));
        const p3 = root.position.clone()
          .addScaledVector(outward, Math.max(r * 0.04, pad + tuck))
          .add(new THREE.Vector3(side * r * (hs === 'bob' ? 0.03 : 0.11) * vol * flare, -curDrop, r * 0.02));

        const zone = tier.layer === 'inner'
          ? 'underlayer'
          : backness > 0.5
            ? 'back'
            : side >= 0
              ? 'left_side'
              : 'right_side';

        const colors = resolveStrandColors(config.hair, {
          zone,
          sideX: side,
          layer: tier.layer,
          lockIndex: i + ti * 5,
          highlightWeight: ti === 1 && i % 2 === 0 ? 0.72 : 0.28,
          depthShade: tier.shade,
          isFront: backness < 0.2,
        });

        geos.push(createParallelTransportHairLockGeometry({
          points: [p0, p1, p2, p3],
          baseWidth: r * tier.width * THREE.MathUtils.lerp(0.9, vol, 0.42) * profile.lockWidthMul,
          tipWidth: r * (hs === 'long_straight' ? 0.12 : hs === 'lob' ? 0.11 : hs === 'bob' ? 0.1 : 0.055) * (isCurly ? 0.75 : 1),
          style,
          polyDensity: poly * tier.densityMul,
          thicknessRatio: isCurly ? 0.56 : 0.46,
          initialNormal: outward,
          rootTaper: 0.35,
          hairTexture: hTex,
          waveAmount: profile.wave * (hTex === 'wavy' ? 0.45 : 0.48),
          curlAmount: profile.curl,
          wavePhase: rng.range(0, Math.PI * 2),
          strandScale: config.hair.strandThickness,
          ...colors,
        }));
      }
      addMergedCards(ctx, geos, ctx.hairVertMat, tier.name);
    }

    // Crisp face-framing cheek locks (sweep cleanly past temples & jaw, never invading eyes!)
    const cheekGeos: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1] as const) {
      const temple = side > 0 ? landmarks.leftTemple : landmarks.rightTemple;
      const jaw = side > 0 ? landmarks.jawLeft : landmarks.jawRight;
      const wave = side * r * 0.035 * profile.wave;
      const cheekNy = ctx.fit.coverElevation !== null
        ? Math.min(0.65, Math.sin(ctx.fit.coverElevation - 0.08))
        : 0.72;

      const p0 = skullPt(side * 0.68, cheekNy, 0.42, r * (ctx.fit.coverElevation !== null ? 0.048 : 0.072) * hatScale);
      const p1 = temple.position.clone().add(new THREE.Vector3(side * r * (ctx.fit.coverElevation !== null ? 0.065 : 0.095) * vol + wave * 0.25, -r * 0.14, r * 0.02));
      const p2 = jaw.position.clone().add(new THREE.Vector3(side * r * 0.12 * vol - wave * 0.3, -drop * 0.32, r * 0.02));
      const p3 = new THREE.Vector3(
        side * Math.max(Math.abs(jaw.position.x) * (hs === 'bob' ? 0.98 : 1.12), r * 0.82 * fw),
        cy - drop * 0.92,
        r * 0.15
      );

      const colors = resolveStrandColors(config.hair, {
        zone: side > 0 ? 'front_left' : 'front_right',
        sideX: side * 0.75,
        layer: 'outer',
        lockIndex: side > 0 ? 1 : 2,
        highlightWeight: 0.65,
        isFront: true,
      });

      cheekGeos.push(createParallelTransportHairLockGeometry({
        points: [p0, p1, p2, p3],
        baseWidth: r * 0.22 * vol * Math.max(0.75, profile.lockWidthMul),
        tipWidth: r * 0.038,
        style,
        polyDensity: poly * 0.88,
        thicknessRatio: isCurly ? 0.52 : 0.46,
        initialNormal: new THREE.Vector3(side * 0.9, 0.08, 0.42).normalize(),
        rootTaper: 0.38,
        hairTexture: hTex,
        waveAmount: profile.wave * 0.24,
        curlAmount: profile.curl * 0.34,
        wavePhase: side * 0.8,
        strandScale: config.hair.strandThickness,
        ...colors,
      }));
    }
    addMergedCards(ctx, cheekGeos, ctx.hairVertMat, 'Cheek_Framing_Cards');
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
