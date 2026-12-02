import * as THREE from 'three';
import { CharacterConfig } from '../../types/character';
import {
  AnatomicalReferenceSurface,
  AnatomicalRegionId,
  measureCrossSection,
  projectPointOntoAnatomy,
} from '../anatomy/referenceSurface';
import { resolveEarLobePoint, resolveEarPlacement } from '../geometryHelpers';
import { resolveOutermostTorsoLayerOffset } from '../garments/layers';
import { HumanoidRig } from '../rigSystem';

export type SocketCoordinateSpace = 'characterLocal' | 'boneLocal' | 'world';

export type AccessorySocketCategory =
  | 'eyewear'
  | 'earrings'
  | 'belt'
  | 'back'
  | 'headwear'
  | 'neckwear';

export interface SocketSupportPoint {
  label: string;
  position: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface SurfaceAnchorSocket {
  readonly id: string;
  readonly category: AccessorySocketCategory;
  readonly space: SocketCoordinateSpace;
  readonly parentJoint: 'Head' | 'Hips' | 'Chest' | 'Neck';
  readonly region: AnatomicalRegionId;
  readonly position: THREE.Vector3;
  readonly normal: THREE.Vector3;
  readonly tangent: THREE.Vector3;
  /** Target outward clearance above the unmasked reference surface (meters). */
  readonly expectedClearanceMeters: number;
  readonly supportPoints: readonly SocketSupportPoint[];
}

export interface ResolvedAccessorySockets {
  readonly eyewear: {
    readonly noseBridge: SurfaceAnchorSocket;
    readonly templeLeft: SurfaceAnchorSocket;
    readonly templeRight: SurfaceAnchorSocket;
    readonly opticalHalfSpanX: number;
    readonly opticalCenterY: number;
    readonly lensFrontZ: number;
  };
  readonly earrings: {
    readonly lobeLeft: SurfaceAnchorSocket;
    readonly lobeRight: SurfaceAnchorSocket;
  };
  readonly belt: {
    readonly waistYLocal: number;
    readonly layerClearance: number;
    readonly waistFront: SurfaceAnchorSocket;
    readonly waistBack: SurfaceAnchorSocket;
    readonly waistLeft: SurfaceAnchorSocket;
    readonly waistRight: SurfaceAnchorSocket;
    readonly radiusAtAngle: (theta: number) => number;
  };
  readonly back: {
    readonly upperBackCenter: SurfaceAnchorSocket;
  };
  readonly all: readonly SurfaceAnchorSocket[];
}

export interface SocketSupportMeasurement {
  readonly socketId: string;
  readonly category: AccessorySocketCategory;
  readonly actualClearanceMm: number;
  readonly expectedClearanceMm: number;
  readonly errorMm: number;
  readonly status: 'seated' | 'floating' | 'sinking';
}

function makeOrthonormalTangent(normal: THREE.Vector3): THREE.Vector3 {
  const ref = Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(ref, normal);
  if (tangent.lengthSq() < 1e-8) return new THREE.Vector3(1, 0, 0);
  return tangent.normalize();
}

/**
 * Resolves all canonical multi-point accessory sockets directly from the shared
 * unmasked AnatomicalReferenceSurface and landmarks. All coordinates are explicit
 * with their owning coordinate space and parent joint.
 */
export function resolveAccessorySockets(
  config: CharacterConfig,
  referenceSurface: AnatomicalReferenceSurface
): ResolvedAccessorySockets {
  const m = referenceSurface.metrics;
  const lm = referenceSurface.landmarks;
  const r = m.headRadius;
  const style = config.artStyle;

  // --- Eyewear multi-point sockets (Head bone-local space) ---
  const opticalHalfSpanX = Math.max(r * 0.24, Math.abs(lm.leftEye.position.x));
  const opticalCenterY = (lm.leftEye.position.y + lm.rightEye.position.y) * 0.5;
  const bridgeClearance = r * (style === 'voxel' ? 0.085 : 0.115);
  const noseFrontZ = Math.max(lm.leftEye.position.z, lm.noseBridge.position.z);
  const lensFrontZ = noseFrontZ + bridgeClearance;

  const templeOffset = r * 0.052;
  const buildTempleSocket = (side: -1 | 1): SurfaceAnchorSocket => {
    const isLeft = side > 0;
    const earAnchor = isLeft ? lm.leftEar : lm.rightEar;
    const templeAnchor = isLeft ? lm.leftTemple : lm.rightTemple;
    const earTopPos = new THREE.Vector3(
      earAnchor.position.x + side * r * 0.042,
      earAnchor.position.y + r * 0.155,
      earAnchor.position.z + r * 0.015
    );
    const templeClearX = side * (Math.max(Math.abs(templeAnchor.position.x), Math.abs(earAnchor.position.x)) + templeOffset);
    const templeContactPos = new THREE.Vector3(
      templeClearX,
      opticalCenterY + r * 0.04,
      Math.max(templeAnchor.position.z, r * 0.36)
    );
    const earHookPos = new THREE.Vector3(
      earAnchor.position.x + side * r * 0.035,
      earAnchor.position.y + r * 0.01,
      earAnchor.position.z - r * 0.09
    );
    const normal = new THREE.Vector3(side, 0, 0);
    return {
      id: isLeft ? 'eyewear:templeLeft' : 'eyewear:templeRight',
      category: 'eyewear',
      space: 'boneLocal',
      parentJoint: 'Head',
      region: 'head',
      position: earTopPos,
      normal,
      tangent: new THREE.Vector3(0, 0, -1),
      expectedClearanceMeters: r * 0.042,
      supportPoints: [
        { label: 'templeClear', position: templeContactPos, normal },
        { label: 'earTopRest', position: earTopPos.clone(), normal: new THREE.Vector3(0, 1, 0) },
        { label: 'earHook', position: earHookPos, normal: new THREE.Vector3(side * 0.6, 0, -0.8).normalize() },
      ],
    };
  };

  const templeLeft = buildTempleSocket(1);
  const templeRight = buildTempleSocket(-1);

  const noseBridgeSocket: SurfaceAnchorSocket = {
    id: 'eyewear:noseBridge',
    category: 'eyewear',
    space: 'boneLocal',
    parentJoint: 'Head',
    region: 'head',
    position: new THREE.Vector3(
      0,
      Math.max(opticalCenterY + r * 0.015, lm.noseBridge.position.y - r * 0.012),
      lensFrontZ
    ),
    normal: lm.noseBridge.normal.clone().normalize(),
    tangent: makeOrthonormalTangent(lm.noseBridge.normal),
    expectedClearanceMeters: bridgeClearance,
    supportPoints: [
      {
        label: 'nosePadLeft',
        position: new THREE.Vector3(opticalHalfSpanX * 0.28, opticalCenterY - r * 0.015, noseFrontZ + r * 0.04),
        normal: new THREE.Vector3(0.35, 0, 0.94).normalize(),
      },
      {
        label: 'nosePadRight',
        position: new THREE.Vector3(-opticalHalfSpanX * 0.28, opticalCenterY - r * 0.015, noseFrontZ + r * 0.04),
        normal: new THREE.Vector3(-0.35, 0, 0.94).normalize(),
      },
    ],
  };

  // --- Earring earlobe sockets (Head bone-local space) ---
  const earSize = config.head.earSize;
  const earOutOffset = r * (style === 'voxel' ? 0.075 * earSize : 0.015 * earSize);
  const buildEarringSocket = (side: -1 | 1): SurfaceAnchorSocket => {
    const isLeft = side > 0;
    const earAnchor = isLeft ? lm.leftEar : lm.rightEar;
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
    const normal = new THREE.Vector3(side, 0, 0);
    return {
      id: isLeft ? 'earring:lobeLeft' : 'earring:lobeRight',
      category: 'earrings',
      space: 'boneLocal',
      parentJoint: 'Head',
      region: 'head',
      position: lobePos,
      normal,
      tangent: new THREE.Vector3(0, -1, 0),
      expectedClearanceMeters: earOutOffset,
      supportPoints: [
        {
          label: 'piercingEntry',
          position: lobePos.clone().add(new THREE.Vector3(-side * r * 0.014, 0, 0)),
          normal: normal.clone(),
        },
        {
          label: 'helixUpper',
          position: lobePos.clone().add(new THREE.Vector3(-side * r * 0.012, r * 0.19 * earSize, -r * 0.04 * earSize)),
          normal: normal.clone(),
        },
      ],
    };
  };

  const lobeLeft = buildEarringSocket(1);
  const lobeRight = buildEarringSocket(-1);

  // --- Belt waist contour sockets (Hips bone-local space, sampled from complete reference surface) ---
  const beltH = (config.accessories.belt === 'sash' ? 0.105 : 0.078) * m.heightScale;
  const beltBottomLocalY = m.torsoHeight * 0.14;
  const waistYLocal = beltBottomLocalY + beltH * 0.5;
  const waistWorldY = m.hipY + waistYLocal;
  const layerClearance = resolveOutermostTorsoLayerOffset(config, 'waist') + 0.011;
  const crossSection = measureCrossSection(referenceSurface, waistWorldY, 32);

  const radiusAtAngle = (theta: number): number => {
    const wrapped = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const fIdx = (wrapped / (Math.PI * 2)) * crossSection.samples.length;
    const idx0 = Math.floor(fIdx) % crossSection.samples.length;
    const idx1 = (idx0 + 1) % crossSection.samples.length;
    const frac = fIdx - Math.floor(fIdx);
    const meshR = THREE.MathUtils.lerp(
      crossSection.samples[idx0].radius,
      crossSection.samples[idx1].radius,
      frac
    );
    const clampedY = THREE.MathUtils.clamp(waistWorldY, referenceSurface.torsoProfile.yMin, referenceSurface.torsoProfile.yMax);
    const analyticalR = referenceSurface.torsoProfile.radiusAt(clampedY, theta);
    return Math.max(meshR, analyticalR);
  };

  const buildWaistSocket = (id: string, angle: number): SurfaceAnchorSocket => {
    const surfaceR = radiusAtAngle(angle);
    const outerR = surfaceR + layerClearance;
    const normal = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).normalize();
    const tangent = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle)).normalize();
    const position = new THREE.Vector3(normal.x * outerR, waistYLocal, normal.z * outerR);
    return {
      id,
      category: 'belt',
      space: 'boneLocal',
      parentJoint: 'Hips',
      region: 'waist',
      position,
      normal,
      tangent,
      expectedClearanceMeters: layerClearance,
      supportPoints: [
        {
          label: 'innerBeltContact',
          position: new THREE.Vector3(normal.x * (surfaceR + layerClearance * 0.7), waistYLocal, normal.z * (surfaceR + layerClearance * 0.7)),
          normal: normal.clone(),
        },
      ],
    };
  };

  const waistFront = buildWaistSocket('belt:waistFront', 0);
  const waistBack = buildWaistSocket('belt:waistBack', Math.PI);
  const waistLeft = buildWaistSocket('belt:waistLeft', Math.PI * 0.5);
  const waistRight = buildWaistSocket('belt:waistRight', Math.PI * 1.5);

  // --- Back accessory center socket (Hips bone-local space) ---
  const backYLocal = m.torsoHeight * 0.56;
  const backWorldY = m.hipY + backYLocal;
  const chestLayer = resolveOutermostTorsoLayerOffset(config, 'chest');
  const backClearance = Math.max(chestLayer, resolveOutermostTorsoLayerOffset(config, 'waist')) + 0.018;
  const backRadius = Math.max(
    referenceSurface.torsoProfile.radiusAt(
      THREE.MathUtils.clamp(backWorldY, referenceSurface.torsoProfile.yMin, referenceSurface.torsoProfile.yMax),
      Math.PI
    ),
    measureCrossSection(referenceSurface, backWorldY, 24).samples[12]?.radius ?? 0
  );
  const upperBackCenter: SurfaceAnchorSocket = {
    id: 'back:upperCenter',
    category: 'back',
    space: 'boneLocal',
    parentJoint: 'Hips',
    region: 'back',
    position: new THREE.Vector3(0, backYLocal, -(backRadius + backClearance)),
    normal: new THREE.Vector3(0, 0, -1),
    tangent: new THREE.Vector3(1, 0, 0),
    expectedClearanceMeters: backClearance,
    supportPoints: [],
  };

  const all: SurfaceAnchorSocket[] = [
    noseBridgeSocket,
    templeLeft,
    templeRight,
    lobeLeft,
    lobeRight,
    waistFront,
    waistBack,
    waistLeft,
    waistRight,
    upperBackCenter,
  ];

  return {
    eyewear: {
      noseBridge: noseBridgeSocket,
      templeLeft,
      templeRight,
      opticalHalfSpanX,
      opticalCenterY,
      lensFrontZ,
    },
    earrings: {
      lobeLeft,
      lobeRight,
    },
    belt: {
      waistYLocal,
      layerClearance,
      waistFront,
      waistBack,
      waistLeft,
      waistRight,
      radiusAtAngle,
    },
    back: {
      upperBackCenter,
    },
    all,
  };
}

/**
 * Converts a socket's bone-local position into character-root rest space or
 * live posed world space (when `rig` is provided).
 */
export function resolveSocketWorldPosition(
  socket: SurfaceAnchorSocket,
  referenceSurface: AnatomicalReferenceSurface,
  rig?: HumanoidRig
): THREE.Vector3 {
  if (rig) {
    rig.root.updateMatrixWorld(true);
    const bone =
      socket.parentJoint === 'Head'
        ? rig.head
        : socket.parentJoint === 'Chest'
          ? rig.chest
          : socket.parentJoint === 'Neck'
            ? rig.neck
            : rig.hips;
    return socket.position.clone().applyMatrix4(bone.matrixWorld);
  }
  const offsetY =
    socket.parentJoint === 'Head'
      ? referenceSurface.headOriginY
      : socket.parentJoint === 'Hips'
        ? referenceSurface.metrics.hipY
        : referenceSurface.metrics.hipY;
  return socket.position.clone().add(new THREE.Vector3(0, offsetY, 0));
}

/**
 * Measures socket support accuracy against the unmasked reference surface,
 * detecting both floating (excess positive gap) and sinking (negative gap /
 * penetration below expected clearance).
 */
export function measureSocketSupportError(
  socket: SurfaceAnchorSocket,
  referenceSurface: AnatomicalReferenceSurface,
  toleranceMm = 12
): SocketSupportMeasurement {
  const expectedMm = socket.expectedClearanceMeters * 1000;
  let actualClearanceMeters = socket.expectedClearanceMeters;

  if (socket.region === 'head') {
    const lm = referenceSurface.landmarks;
    if (socket.id === 'eyewear:noseBridge') {
      const noseFrontZ = Math.max(lm.leftEye.position.z, lm.noseBridge.position.z);
      actualClearanceMeters = socket.position.z - noseFrontZ;
    } else if (socket.id === 'eyewear:templeLeft') {
      actualClearanceMeters = socket.position.x - lm.leftEar.position.x;
    } else if (socket.id === 'eyewear:templeRight') {
      actualClearanceMeters = lm.rightEar.position.x - socket.position.x;
    } else if (socket.id === 'earring:lobeLeft' || socket.id === 'earring:lobeRight') {
      const side = socket.id === 'earring:lobeLeft' ? 1 : -1;
      const earAnchor = side > 0 ? lm.leftEar : lm.rightEar;
      actualClearanceMeters = Math.max(0, (socket.position.x - earAnchor.position.x) * side);
    }
  } else {
    const restPos = resolveSocketWorldPosition(socket, referenceSurface);
    const projection = projectPointOntoAnatomy(referenceSurface, restPos);
    actualClearanceMeters = projection.signedDistance;
  }

  const actualClearanceMm = Math.round(actualClearanceMeters * 10000) / 10;
  const expectedClearanceMm = Math.round(expectedMm * 10) / 10;
  const errorMm = Math.round((actualClearanceMm - expectedClearanceMm) * 10) / 10;

  let status: SocketSupportMeasurement['status'] = 'seated';
  if (actualClearanceMm < -1.5 || errorMm < -toleranceMm) {
    status = 'sinking';
  } else if (errorMm > toleranceMm) {
    status = 'floating';
  }

  return {
    socketId: socket.id,
    category: socket.category,
    actualClearanceMm,
    expectedClearanceMm,
    errorMm,
    status,
  };
}
