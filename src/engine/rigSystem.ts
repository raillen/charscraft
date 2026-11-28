import * as THREE from 'three';
import { AnimationId, CustomJointOverrides, PoseId, PostureType } from '../types/character';
import type { BodyMetrics } from './anatomy/bodyMetrics';

export type { BodyMetrics, BodyLandmarks } from './anatomy/bodyMetrics';
export { computeBodyMetrics, computeBodyLandmarks } from './anatomy/bodyMetrics';

export interface HumanoidRig {
  root: THREE.Group;
  hips: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  shoulderL: THREE.Bone;
  upperArmL: THREE.Bone;
  forearmL: THREE.Bone;
  handL: THREE.Bone;
  shoulderR: THREE.Bone;
  upperArmR: THREE.Bone;
  forearmR: THREE.Bone;
  handR: THREE.Bone;
  thighL: THREE.Bone;
  shinL: THREE.Bone;
  footL: THREE.Bone;
  thighR: THREE.Bone;
  shinR: THREE.Bone;
  footR: THREE.Bone;
  allBones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  skeletonHelper: THREE.SkeletonHelper;
}

export interface RigPoseSnapshot {
  hipsPosition: THREE.Vector3;
  rotations: THREE.Euler[];
}

const DEG = Math.PI / 180;

export function createHumanoidRig(): HumanoidRig {
  const root = new THREE.Group();
  root.name = 'CharacterRoot';

  const makeBone = (name: string) => {
    const b = new THREE.Bone();
    b.name = name;
    return b;
  };

  const hips = makeBone('Hips');
  const spine = makeBone('Spine');
  const chest = makeBone('Chest');
  const neck = makeBone('Neck');
  const head = makeBone('Head');

  const shoulderL = makeBone('Shoulder_L');
  const upperArmL = makeBone('UpperArm_L');
  const forearmL = makeBone('Forearm_L');
  const handL = makeBone('Hand_L');

  const shoulderR = makeBone('Shoulder_R');
  const upperArmR = makeBone('UpperArm_R');
  const forearmR = makeBone('Forearm_R');
  const handR = makeBone('Hand_R');

  const thighL = makeBone('Thigh_L');
  const shinL = makeBone('Shin_L');
  const footL = makeBone('Foot_L');

  const thighR = makeBone('Thigh_R');
  const shinR = makeBone('Shin_R');
  const footR = makeBone('Foot_R');

  root.add(hips);
  hips.add(spine);
  spine.add(chest);
  chest.add(neck);
  neck.add(head);

  chest.add(shoulderL);
  shoulderL.add(upperArmL);
  upperArmL.add(forearmL);
  forearmL.add(handL);

  chest.add(shoulderR);
  shoulderR.add(upperArmR);
  upperArmR.add(forearmR);
  forearmR.add(handR);

  hips.add(thighL);
  thighL.add(shinL);
  shinL.add(footL);

  hips.add(thighR);
  thighR.add(shinR);
  shinR.add(footR);

  const allBones = [
    hips,
    spine,
    chest,
    neck,
    head,
    shoulderL,
    upperArmL,
    forearmL,
    handL,
    shoulderR,
    upperArmR,
    forearmR,
    handR,
    thighL,
    shinL,
    footL,
    thighR,
    shinR,
    footR,
  ];

  const skeleton = new THREE.Skeleton(allBones);

  const skeletonHelper = new THREE.SkeletonHelper(hips);
  skeletonHelper.visible = false;
  root.add(skeletonHelper);

  return {
    root,
    hips,
    spine,
    chest,
    neck,
    head,
    shoulderL,
    upperArmL,
    forearmL,
    handL,
    shoulderR,
    upperArmR,
    forearmR,
    handR,
    thighL,
    shinL,
    footL,
    thighR,
    shinR,
    footR,
    allBones,
    skeleton,
    skeletonHelper,
  };
}

/**
 * Updates bone rest offsets to match the current procedural body metrics so that
 * all attached meshes (body, clothes, hair, accessories) and SkinnedMeshes pivot at true anatomical joints.
 */
export function updateRigProportions(rig: HumanoidRig, m: BodyMetrics): void {
  rig.hips.position.set(0, m.hipY, 0);
  rig.spine.position.set(0, m.torsoHeight * 0.26, 0);
  rig.chest.position.set(0, m.torsoHeight * 0.5, 0);
  // Neck sits right inside the top trapezius collar (0.26 + 0.50 + 0.24 = 1.00 * torsoHeight)
  rig.neck.position.set(0, m.torsoHeight * 0.24, 0);
  rig.head.position.set(0, m.neckHeight, 0);

  // Shoulders embed flush inside the rounded clavicle/deltoid slope (0.26 + 0.50 + 0.065 = 0.825 * torsoHeight)
  const armAttachY = m.torsoHeight * 0.065;
  rig.shoulderL.position.set(m.shoulderX, armAttachY, 0);
  rig.upperArmL.position.set(0, 0, 0);
  rig.forearmL.position.set(0, -m.upperArmLen, 0);
  rig.handL.position.set(0, -m.forearmLen, 0);

  rig.shoulderR.position.set(-m.shoulderX, armAttachY, 0);
  rig.upperArmR.position.set(0, 0, 0);
  rig.forearmR.position.set(0, -m.upperArmLen, 0);
  rig.handR.position.set(0, -m.forearmLen, 0);

  // Hip sockets sit cleanly inside the pelvis saddle so thighs blend smoothly with hips
  rig.thighL.position.set(m.hipOffsetX, -0.01, 0);
  rig.shinL.position.set(0, -m.thighLen, 0);
  rig.footL.position.set(0, -m.shinLen, 0);

  rig.thighR.position.set(-m.hipOffsetX, -0.01, 0);
  rig.shinR.position.set(0, -m.thighLen, 0);
  rig.footR.position.set(0, -m.shinLen, 0);
}

export function captureRigPose(rig: HumanoidRig): RigPoseSnapshot {
  return {
    hipsPosition: rig.hips.position.clone(),
    rotations: rig.allBones.map((b) => b.rotation.clone()),
  };
}

export function resetRigToRestPose(rig: HumanoidRig, m: BodyMetrics): void {
  for (const b of rig.allBones) {
    b.rotation.set(0, 0, 0);
  }
  updateRigProportions(rig, m);
  rig.root.updateMatrixWorld(true);
  rig.skeleton.calculateInverses();
}

export function restoreRigPose(rig: HumanoidRig, snapshot: RigPoseSnapshot): void {
  rig.hips.position.copy(snapshot.hipsPosition);
  for (let i = 0; i < rig.allBones.length; i++) {
    if (snapshot.rotations[i]) {
      rig.allBones[i].rotation.copy(snapshot.rotations[i]);
    }
  }
  rig.root.updateMatrixWorld(true);
}

function resetBoneRotations(rig: HumanoidRig): void {
  for (const b of rig.allBones) {
    b.rotation.set(0, 0, 0);
  }
}

function applyPostureOffset(rig: HumanoidRig, posture: PostureType): void {
  if (posture === 'heroic') {
    rig.spine.rotation.x -= 0.06;
    rig.chest.rotation.x -= 0.05;
    rig.head.rotation.x += 0.04;
  } else if (posture === 'relaxed') {
    rig.spine.rotation.x += 0.05;
    rig.head.rotation.z += 0.03;
  } else if (posture === 'slouched') {
    rig.spine.rotation.x += 0.12;
    rig.chest.rotation.x += 0.08;
    rig.neck.rotation.x -= 0.08;
  }
}

/**
 * Applies either a static pose or an animated procedural frame onto the humanoid rig.
 */
export function evaluateRigPose(
  rig: HumanoidRig,
  metrics: BodyMetrics,
  pose: PoseId,
  animation: AnimationId,
  isPlaying: boolean,
  time: number,
  posture: PostureType,
  customJoints: CustomJointOverrides,
  extraArmOutward = 0
): void {
  resetBoneRotations(rig);
  rig.hips.position.set(0, metrics.hipY, 0);

  if (isPlaying && animation !== 'none') {
    applyPostureOffset(rig, posture);
    const t = time;

    if (animation === 'idle') {
      const breath = Math.sin(t * 2.2);
      const sway = Math.sin(t * 1.1);
      rig.hips.position.y = metrics.hipY + breath * 0.012;
      rig.hips.rotation.y = sway * 0.04;
      rig.spine.rotation.x += breath * 0.025;
      rig.head.rotation.y = Math.sin(t * 0.75) * 0.09;
      rig.head.rotation.x += Math.sin(t * 1.4) * 0.03;

      rig.upperArmL.rotation.z = 0.17 + extraArmOutward + breath * 0.03;
      rig.upperArmR.rotation.z = -0.17 - extraArmOutward - breath * 0.03;
      rig.upperArmL.rotation.x = 0.05 + sway * 0.04;
      rig.upperArmR.rotation.x = 0.05 - sway * 0.04;
      rig.forearmL.rotation.x = -0.18;
      rig.forearmR.rotation.x = -0.18;

      rig.thighL.rotation.z = 0.03;
      rig.thighR.rotation.z = -0.03;
    } else if (animation === 'walk') {
      const w = t * 5.4;
      const s = Math.sin(w);
      const c = Math.cos(w);
      const bounce = Math.abs(Math.sin(w)) * 0.038;

      rig.hips.position.y = metrics.hipY - 0.015 + bounce;
      rig.hips.rotation.y = s * 0.14;
      rig.hips.rotation.z = c * 0.04;
      rig.spine.rotation.y = -s * 0.12;
      rig.spine.rotation.x += 0.06;
      rig.head.rotation.y = s * 0.05;

      // Legs
      rig.thighL.rotation.x = s * 0.56;
      rig.thighR.rotation.x = -s * 0.56;
      rig.shinL.rotation.x = Math.max(0, -c * 0.65 + 0.1);
      rig.shinR.rotation.x = Math.max(0, c * 0.65 + 0.1);
      rig.footL.rotation.x = -rig.thighL.rotation.x * 0.3;
      rig.footR.rotation.x = -rig.thighR.rotation.x * 0.3;

      // Opposite arm swing
      rig.upperArmL.rotation.x = -s * 0.48;
      rig.upperArmR.rotation.x = s * 0.48;
      rig.upperArmL.rotation.z = 0.12;
      rig.upperArmR.rotation.z = -0.12;
      rig.forearmL.rotation.x = -0.25 - Math.max(0, s) * 0.32;
      rig.forearmR.rotation.x = -0.25 - Math.max(0, -s) * 0.32;
    } else if (animation === 'run') {
      const w = t * 9.2;
      const s = Math.sin(w);
      const c = Math.cos(w);
      const bounce = Math.abs(Math.sin(w)) * 0.07;

      rig.hips.position.y = metrics.hipY - 0.03 + bounce;
      rig.hips.rotation.y = s * 0.22;
      rig.spine.rotation.x += 0.22;
      rig.spine.rotation.y = -s * 0.24;
      rig.head.rotation.x -= 0.14;

      rig.thighL.rotation.x = s * 0.92;
      rig.thighR.rotation.x = -s * 0.92;
      rig.shinL.rotation.x = Math.max(0.08, -c * 1.15 + 0.3);
      rig.shinR.rotation.x = Math.max(0.08, c * 1.15 + 0.3);

      rig.upperArmL.rotation.x = -s * 0.85;
      rig.upperArmR.rotation.x = s * 0.85;
      rig.upperArmL.rotation.z = 0.16;
      rig.upperArmR.rotation.z = -0.16;
      rig.forearmL.rotation.x = -1.15;
      rig.forearmR.rotation.x = -1.15;
    } else if (animation === 'wave') {
      const w = Math.sin(t * 7.5);
      rig.hips.position.y = metrics.hipY + Math.sin(t * 2.5) * 0.015;
      rig.spine.rotation.z = -0.06;
      rig.head.rotation.z = 0.08;
      rig.head.rotation.y = -0.08;

      rig.upperArmL.rotation.z = 0.18;
      rig.forearmL.rotation.x = -0.2;

      rig.upperArmR.rotation.z = -2.35;
      rig.upperArmR.rotation.x = -0.25;
      rig.forearmR.rotation.z = -0.45 + w * 0.35;
      rig.forearmR.rotation.x = -0.3;
    } else if (animation === 'jump') {
      const phase = (t * 2.2) % (Math.PI * 2);
      const air = Math.max(0, Math.sin(phase));
      rig.hips.position.y = metrics.hipY + air * 0.26 - (1 - air) * 0.04;
      rig.spine.rotation.x += (1 - air) * 0.12 - air * 0.06;
      rig.upperArmL.rotation.z = 0.2 + air * 1.5;
      rig.upperArmR.rotation.z = -0.2 - air * 1.5;
      rig.thighL.rotation.x = -air * 0.45;
      rig.thighR.rotation.x = -air * 0.3;
      rig.shinL.rotation.x = air * 0.75;
      rig.shinR.rotation.x = air * 0.55;
    }
    return;
  }

  // Static Poses
  if (pose === 'tpose') {
    rig.upperArmL.rotation.z = Math.PI / 2;
    rig.upperArmR.rotation.z = -Math.PI / 2;
    return;
  }

  if (pose === 'apose') {
    rig.upperArmL.rotation.z = 0.62;
    rig.upperArmR.rotation.z = -0.62;
    rig.thighL.rotation.z = 0.06;
    rig.thighR.rotation.z = -0.06;
    return;
  }

  applyPostureOffset(rig, posture);

  if (pose === 'neutral') {
    rig.upperArmL.rotation.z = 0.16 + extraArmOutward;
    rig.upperArmR.rotation.z = -0.16 - extraArmOutward;
    rig.upperArmL.rotation.x = 0.04;
    rig.upperArmR.rotation.x = 0.04;
    rig.forearmL.rotation.x = -0.14;
    rig.forearmR.rotation.x = -0.14;
    rig.thighL.rotation.z = 0.02;
    rig.thighR.rotation.z = -0.02;
  } else if (pose === 'heroic') {
    rig.hips.rotation.y = 0.14;
    rig.spine.rotation.y = -0.1;
    rig.spine.rotation.x -= 0.06;
    rig.head.rotation.y = -0.08;
    rig.upperArmL.rotation.z = 0.35;
    rig.upperArmR.rotation.z = -0.35;
    rig.forearmL.rotation.x = -0.42;
    rig.forearmR.rotation.x = -0.35;
    rig.thighL.rotation.z = 0.11;
    rig.thighR.rotation.z = -0.09;
    rig.thighL.rotation.x = -0.08;
    rig.thighR.rotation.x = 0.06;
  } else if (pose === 'relaxed') {
    rig.hips.rotation.z = 0.04;
    rig.spine.rotation.z = -0.05;
    rig.head.rotation.z = 0.07;
    rig.head.rotation.y = 0.1;
    rig.upperArmL.rotation.z = 0.14;
    rig.upperArmR.rotation.z = -0.22;
    rig.forearmL.rotation.x = -0.2;
    rig.forearmR.rotation.x = -0.32;
    rig.thighL.rotation.z = 0.06;
    rig.thighR.rotation.z = -0.04;
  } else if (pose === 'wave') {
    rig.spine.rotation.z = -0.05;
    rig.head.rotation.z = 0.08;
    rig.upperArmL.rotation.z = 0.18;
    rig.forearmL.rotation.x = -0.18;
    rig.upperArmR.rotation.z = -2.35;
    rig.upperArmR.rotation.x = -0.2;
    rig.forearmR.rotation.z = -0.45;
  } else if (pose === 'custom') {
    const applyJ = (bone: THREE.Bone, j: { x: number; y: number; z: number }) => {
      bone.rotation.set(j.x * DEG, j.y * DEG, j.z * DEG);
    };
    applyJ(rig.hips, customJoints.hips);
    applyJ(rig.spine, customJoints.spine);
    applyJ(rig.head, customJoints.head);
    applyJ(rig.upperArmL, customJoints.upperArmL);
    applyJ(rig.upperArmR, customJoints.upperArmR);
    applyJ(rig.forearmL, customJoints.forearmL);
    applyJ(rig.forearmR, customJoints.forearmR);
    applyJ(rig.thighL, customJoints.thighL);
    applyJ(rig.thighR, customJoints.thighR);
    applyJ(rig.shinL, customJoints.shinL);
    applyJ(rig.shinR, customJoints.shinR);
  }
}

/**
 * Generates exportable THREE.AnimationClips (Idle, Walk, Run) targeting the shared humanoid bone names
 * for Blender, Unity, Unreal Engine, and Godot compatibility.
 */
export function buildExportAnimationClips(rig: HumanoidRig, metrics: BodyMetrics): THREE.AnimationClip[] {
  const sampleClip = (name: string, animId: AnimationId, duration: number, fps = 15): THREE.AnimationClip => {
    const steps = Math.max(8, Math.round(duration * fps));
    const times: number[] = [];
    const trackMap = new Map<string, number[]>();
    const hipsPosValues: number[] = [];

    const trackedBones = [
      rig.hips,
      rig.spine,
      rig.chest,
      rig.head,
      rig.upperArmL,
      rig.upperArmR,
      rig.forearmL,
      rig.forearmR,
      rig.thighL,
      rig.thighR,
      rig.shinL,
      rig.shinR,
    ];
    for (const b of trackedBones) trackMap.set(b.name, []);

    const q = new THREE.Quaternion();
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * duration;
      times.push(t);
      evaluateRigPose(rig, metrics, 'neutral', animId, true, t, 'upright', {
        hips: { x: 0, y: 0, z: 0 },
        spine: { x: 0, y: 0, z: 0 },
        head: { x: 0, y: 0, z: 0 },
        upperArmL: { x: 0, y: 0, z: 0 },
        upperArmR: { x: 0, y: 0, z: 0 },
        forearmL: { x: 0, y: 0, z: 0 },
        forearmR: { x: 0, y: 0, z: 0 },
        thighL: { x: 0, y: 0, z: 0 },
        thighR: { x: 0, y: 0, z: 0 },
        shinL: { x: 0, y: 0, z: 0 },
        shinR: { x: 0, y: 0, z: 0 },
      });

      hipsPosValues.push(rig.hips.position.x, rig.hips.position.y, rig.hips.position.z);
      for (const b of trackedBones) {
        q.setFromEuler(b.rotation);
        trackMap.get(b.name)!.push(q.x, q.y, q.z, q.w);
      }
    }

    const tracks: THREE.KeyframeTrack[] = [
      new THREE.VectorKeyframeTrack(`${rig.hips.name}.position`, times, hipsPosValues),
    ];
    for (const b of trackedBones) {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, trackMap.get(b.name)!));
    }

    return new THREE.AnimationClip(name, duration, tracks);
  };

  return [
    sampleClip('Idle', 'idle', 2.85),
    sampleClip('Walk', 'walk', 1.16),
    sampleClip('Run', 'run', 0.68),
  ];
}
