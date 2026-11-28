import * as THREE from 'three';
import { ModuleBuildContext } from './context';
import { getRadialSegments, createLoftGeometry, createSculptedHeadGeometry, createSculptedNoseGeometry, createSculptedEarGeometry, createStylizedEyeGroup, createLocalEyebrowGeometry, createLocalMouthGeometry, createHairLockGeometry } from '../geometryHelpers';
import type { LoftRing } from '../geometryHelpers';
import { createFaceTexture } from '../textureGenerator';
import { resolveFaceRenderPlan, computeExpressionRigState } from '../anatomy/landmarks';
import { createSurfaceFrameQuaternion } from '../anatomy/faceSurface';
import { shiftHex } from '../colorUtils';
export function buildHead(ctx: ModuleBuildContext): void {
  const { config, wireframe } = ctx;
    ctx.clear('head');
    const m = ctx.metrics;
    const lm = ctx.landmarks;
    const style = config.artStyle;
    const poly = config.materials.polyDensity;
    const r = m.headRadius;
    const renderPlan = resolveFaceRenderPlan(config);
    const exprState = computeExpressionRigState(config.eyes);

    const headGroup = new THREE.Group();
    const faceTex = createFaceTexture(config);

    const skinPlainMat = ctx.makeMat(
      {
        color: config.body.skinColor,
        roughness: config.materials.skinRoughness,
        metalness: 0.02,
        isSkin: true,
      },
      config,
      wireframe
    );

    const headFaceMat = ctx.makeMat(
      {
        color: config.body.skinColor,
        map: faceTex,
        roughness: config.materials.skinRoughness,
        metalness: 0.02,
        isSkin: true,
      },
      config,
      wireframe
    );

    const headGeo = createSculptedHeadGeometry({
      style,
      polyDensity: poly,
      radius: r,
      head: config.head,
      gender: config.body.gender,
      eyes: config.eyes,
    });

    const headMesh =
      style === 'voxel'
        ? new THREE.Mesh(headGeo, [
            skinPlainMat,
            skinPlainMat,
            skinPlainMat,
            skinPlainMat,
            headFaceMat,
            skinPlainMat,
          ])
        : new THREE.Mesh(headGeo, headFaceMat);

    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headGroup.add(headMesh);

    // 1. Landmark-fitted integrated sculpted nose (embedded cleanly along nasal slope!)
    if (config.head.noseStyle !== 'none') {
      const noseGeo = createSculptedNoseGeometry(config.head.noseStyle, config.head.noseSize, r, style);
      const noseMesh = new THREE.Mesh(noseGeo, skinPlainMat);
      const noseAnchorPos = lm.noseBridge.position.clone().lerp(lm.noseTip.position, 0.56);
      const noseNormal = lm.noseTip.normal.clone().lerp(lm.noseBridge.normal, 0.35).normalize();
      const embedDepth = style === 'voxel' ? r * 0.02 : -r * 0.025;
      noseMesh.position.copy(noseAnchorPos).addScaledVector(noseNormal, embedDepth);
      if (style !== 'voxel') {
        const slopeTilt = Math.atan2(
          lm.noseTip.position.z - lm.noseBridge.position.z,
          Math.max(0.01, lm.noseBridge.position.y - lm.noseTip.position.y)
        );
        noseMesh.rotation.x = THREE.MathUtils.clamp(-slopeTilt * 0.35, -0.22, 0.22);
      }
      noseMesh.castShadow = true;
      noseMesh.userData.noOutline = true;
      headGroup.add(noseMesh);
    }

    // 2. Landmark-fitted ears following the exact side skull contour for any headShape/faceWidth
    const earAnchors: Array<[-1 | 1, typeof lm.rightEar]> = [
      [-1, lm.rightEar],
      [1, lm.leftEar],
    ];
    for (const [side, earAnchor] of earAnchors) {
      const earGeo = createSculptedEarGeometry(config.head.earStyle, config.head.earSize, r, side, style);
      const ear = new THREE.Mesh(earGeo, skinPlainMat);
      const earOffset = style === 'voxel' ? r * 0.04 : r * 0.022;
      ear.position.copy(earAnchor.position).addScaledVector(earAnchor.normal, earOffset);
      ear.rotation.y = -side * (style === 'voxel' ? 0.0 : 0.26);
      ear.castShadow = true;
      headGroup.add(ear);
    }

    // 3. Fitted stylized 3D eyes + curved eyelids seated in sculpted orbital sockets (zero texture duplication!)
    if (renderPlan.build3DEyes) {
      const scleraMat = ctx.makeMat({ color: '#F8FAFC', roughness: 0.18, metalness: 0.0 }, config, wireframe);
      const irisMat = ctx.makeMat({ color: config.eyes.eyeColor, roughness: 0.14, metalness: 0.04 }, config, wireframe);
      const limbalMat = ctx.makeMat(
        { color: shiftHex(config.eyes.eyeColor, -0.24), roughness: 0.18, metalness: 0.02 },
        config,
        wireframe
      );
      const pupilMat = ctx.makeMat({ color: '#11141B', roughness: 0.12, metalness: 0.05 }, config, wireframe);
      const highlightMat = ctx.makeMat({ color: '#FFFFFF', roughness: 0.08, metalness: 0.0 }, config, wireframe);
      const lashMat = ctx.makeMat({ color: '#161820', roughness: 0.58, metalness: 0.02 }, config, wireframe);
      const lidSkinMat = ctx.makeMat(
        {
          color: shiftHex(config.body.skinColor, -0.04),
          roughness: config.materials.skinRoughness,
          metalness: 0.02,
          isSkin: true,
        },
        config,
        wireframe
      );

      const eyeRadius = r * 0.145 * config.eyes.eyeScale;
      const eyeRotRad = (config.eyes.eyeRotation * Math.PI) / 180;
      const feminineLashes = config.body.gender === 'feminine' || config.face.makeup === 'eyeliner';

      const eyeSpecs: Array<[-1 | 1, typeof lm.rightEye, number, number]> = [
        [-1, lm.rightEye, exprState.upperLidDropR, exprState.upperLidTiltR],
        [1, lm.leftEye, exprState.upperLidDropL, exprState.upperLidTiltL],
      ];

      for (const [side, anchor, lidDrop, lidTilt] of eyeSpecs) {
        const eyePivot = new THREE.Group();
        // Seat the eye dome smoothly inside the sculpted orbital recess along the local normal
        eyePivot.position.copy(anchor.position).addScaledVector(anchor.normal, -eyeRadius * 0.06);
        eyePivot.quaternion.copy(createSurfaceFrameQuaternion(anchor));

        const eyeContent = createStylizedEyeGroup({
          eyeStyle: config.eyes.eyeStyle,
          eyeRadius,
          side,
          feminineLashes,
          upperLidDrop: lidDrop,
          upperLidTilt: lidTilt,
          lowerLidLift: exprState.lowerLidLift,
          scleraMat,
          irisMat,
          limbalMat,
          pupilMat,
          highlightMat,
          lashMat,
          lidSkinMat,
        });
        // Rotate around local Z pivot (never head origin!)
        eyeContent.rotation.z = side * eyeRotRad;
        eyePivot.add(eyeContent);
        headGroup.add(eyePivot);
      }
    }

    // 4. Sculpted 3D eyebrows positioned on brow landmarks & rotated around each brow's LOCAL pivot!
    if (renderPlan.build3DBrows) {
      const browMat = ctx.makeMat(
        { color: config.eyes.eyebrowColor, roughness: 0.72, isHair: true },
        config,
        wireframe
      );
      const browWidth = r * 0.3 * THREE.MathUtils.lerp(1.0, config.eyes.eyeScale, 0.55);
      const browSpecs: Array<[-1 | 1, typeof lm.rightBrow, number, number]> = [
        [-1, lm.rightBrow, exprState.rightBrowTilt, exprState.browLiftR],
        [1, lm.leftBrow, exprState.leftBrowTilt, exprState.browLiftL],
      ];

      for (const [side, anchor, browTilt, browLift] of browSpecs) {
        const browPivot = new THREE.Group();
        browPivot.position
          .copy(anchor.position)
          .addScaledVector(anchor.normal, r * 0.018);
        browPivot.quaternion.copy(createSurfaceFrameQuaternion(anchor));
        // Apply expression lift along local +Y and tilt around local Z pivot!
        browPivot.translateY(browLift * r);

        const browGeo = createLocalEyebrowGeometry({
          eyebrowStyle: config.eyes.eyebrowStyle,
          width: browWidth,
          thickness: config.eyes.eyebrowThickness,
          side,
          style,
          polyDensity: poly,
        });
        const browMesh = new THREE.Mesh(browGeo, browMat);
        browMesh.rotation.z = browTilt;
        browMesh.userData.noOutline = true;
        browPivot.add(browMesh);
        headGroup.add(browPivot);
      }
    }

    // 5. Low-relief sculpted 3D mouth in pure 'geometry' technique mode (zero texture duplication!)
    if (renderPlan.build3DMouth) {
      const lipHex = config.face.makeup === 'lipstick' ? config.face.makeupColor : config.eyes.lipColor;
      const lipMat = ctx.makeMat({ color: lipHex, roughness: 0.42, isSkin: true }, config, wireframe);
      const cavityMat = ctx.makeMat({ color: '#4E1C22', roughness: 0.85 }, config, wireframe);
      const teethMat = ctx.makeMat({ color: '#F8FAFC', roughness: 0.25 }, config, wireframe);

      const mouthW = Math.max(
        r * 0.24,
        lm.leftMouthCorner.position.distanceTo(lm.rightMouthCorner.position) * 1.05
      );
      const mouthPivot = new THREE.Group();
      mouthPivot.position.copy(lm.mouthCenter.position).addScaledVector(lm.mouthCenter.normal, r * 0.006);
      mouthPivot.quaternion.copy(createSurfaceFrameQuaternion(lm.mouthCenter));
      mouthPivot.add(
        createLocalMouthGeometry({
          width: mouthW,
          smileCurve: exprState.mouthSmileCurve,
          openness: exprState.mouthOpenness,
          fullLips: config.body.gender === 'feminine' || config.face.makeup === 'lipstick',
          lipMat,
          cavityMat,
          teethMat,
        })
      );
      headGroup.add(mouthPivot);
    }

    // 6. Landmark-anchored Jawline-Hugging Facial Hair (Masculine/Neutral only)
    if (
      config.body.gender !== 'feminine' &&
      config.face.facialHair !== 'none' &&
      config.face.facialHair !== 'stubble' &&
      config.accessories.facewear === 'none'
    ) {
      const beardMat = ctx.makeMat(
        { color: config.face.facialHairColor, roughness: 0.8, isHair: true },
        config,
        wireframe
      );
      const fh = config.face.facialHair;
      const upperLipPos = lm.noseTip.position.clone().lerp(lm.mouthCenter.position, 0.56);
      const zFront = upperLipPos.z + (style === 'voxel' ? r * 0.04 : r * 0.024);
      const jawHalfX = Math.max(r * 0.45, Math.abs(lm.jawLeft.position.x));
      const earHalfX = Math.max(jawHalfX, Math.abs(lm.leftEar.position.x) * 0.94);

      if (fh === 'mustache' || fh === 'handlebar' || fh === 'full_beard' || fh === 'long_beard') {
        for (const side of [-1, 1] as const) {
          const corner = side > 0 ? lm.leftMouthCorner.position : lm.rightMouthCorner.position;
          const pts =
            fh === 'handlebar'
              ? [
                  new THREE.Vector3(0, upperLipPos.y, zFront + r * 0.02),
                  new THREE.Vector3(corner.x * 0.95, upperLipPos.y - r * 0.04, corner.z + r * 0.03),
                  new THREE.Vector3(side * Math.max(Math.abs(corner.x) * 1.48, r * 0.44), corner.y - r * 0.02, corner.z - r * 0.06),
                  new THREE.Vector3(side * Math.max(Math.abs(corner.x) * 1.72, r * 0.52), corner.y + r * 0.1, corner.z - r * 0.08),
                ]
              : [
                  new THREE.Vector3(0, upperLipPos.y, zFront + r * 0.018),
                  new THREE.Vector3(corner.x * 0.9, upperLipPos.y - r * 0.035, corner.z + r * 0.028),
                  new THREE.Vector3(side * Math.max(Math.abs(corner.x) * 1.32, r * 0.36), corner.y - r * 0.07, corner.z - r * 0.07),
                ];
          const mHalf = new THREE.Mesh(
            createHairLockGeometry(pts, r * 0.095, r * 0.03, style, poly, 0.62),
            beardMat
          );
          mHalf.castShadow = true;
          headGroup.add(mHalf);
        }
      }

      if (fh === 'goatee') {
        const chinPos = lm.chinTip.position;
        const gRings: LoftRing[] = [
          { y: chinPos.y - r * 0.07, rx: r * 0.13, rz: r * 0.11, zOffset: chinPos.z - r * 0.04 },
          { y: THREE.MathUtils.lerp(chinPos.y, lm.mouthCenter.position.y, 0.34), rx: r * 0.24, rz: r * 0.19, zOffset: chinPos.z + r * 0.01 },
          { y: THREE.MathUtils.lerp(chinPos.y, lm.mouthCenter.position.y, 0.68), rx: r * 0.19, rz: r * 0.13, zOffset: lm.mouthCenter.position.z - r * 0.05 },
          { y: lm.mouthCenter.position.y - r * 0.08, rx: r * 0.1, rz: r * 0.06, zOffset: lm.mouthCenter.position.z - r * 0.1 },
        ];
        const goateeMesh = new THREE.Mesh(
          createLoftGeometry(gRings, 12, true, true, { axialSubdivisions: 1, smoothProfile: true }),
          beardMat
        );
        goateeMesh.castShadow = true;
        headGroup.add(goateeMesh);
      } else if (fh === 'full_beard' || fh === 'long_beard') {
        const isLong = fh === 'long_beard';
        const chinY = lm.chinTip.position.y;
        const chinZ = lm.chinTip.position.z;
        const jawRings: LoftRing[] = [
          {
            y: chinY - r * (isLong ? 0.62 : 0.18),
            rx: jawHalfX * (isLong ? 0.32 : 0.44),
            rz: r * (isLong ? 0.24 : 0.34),
            zOffset: chinZ * 0.72,
          },
          {
            y: chinY - r * (isLong ? 0.2 : -0.04),
            rx: jawHalfX * 0.86,
            rz: r * 0.6,
            zOffset: chinZ * 0.56,
          },
          {
            y: lm.jawLeft.position.y,
            rx: jawHalfX * 1.07,
            rz: r * 0.76,
            zOffset: chinZ * 0.34,
          },
          {
            y: lm.leftEarLobe.position.y + r * 0.04,
            rx: earHalfX * 1.02,
            rz: r * 0.64,
            zOffset: chinZ * 0.12,
          },
        ];
        const beard = new THREE.Mesh(
          createLoftGeometry(jawRings, getRadialSegments(style, poly, 14), true, true, {
            axialSubdivisions: 1,
            smoothProfile: true,
          }),
          beardMat
        );
        beard.castShadow = true;
        headGroup.add(beard);
      }
    }

    ctx.addOutline(headGroup, config);
    ctx.register('head', ctx.rig.head, headGroup);
}
