import { resolveHeadCenterY } from '../../core/headProfiles';
import * as THREE from 'three';
import { CharacterConfig } from '../../types/character';
import { hashSeed, SeededRandom } from '../../core/prng';
import {
  deformHeadPoint,
  HeadSurfaceParams,
  sampleHeadSurface,
  sphericalAnglesToUnitDir,
} from '../anatomy/faceSurface';
import { FaceLandmarks } from '../anatomy/landmarks';
import { getRadialSegments } from '../geometryHelpers';
import { MaterialSpec } from '../shaderSystem';
import { createHairCardTexture, createHairStrandTexture } from '../textureGenerator';
import { getHeadwearHairFit } from './scalp';
import { getHairTextureProfile } from './textureProfile';
import { HairStyleContext } from './styles/context';
import { blendHex } from './palette';
import { addScalpMass } from './styles/scalpMass';
import { addCropSidePartUndercut } from './styles/cropsidepartundercut';

import { addMohawk } from './styles/mohawk';
import { addAfroVoxel } from './styles/afrovoxel';
import { addSpiky } from './styles/spiky';
import { addLongShell } from './styles/longshell';
import { addPonytail } from './styles/ponytail';
import { addBuns } from './styles/buns';
import { addBraids } from './styles/braids';
import { addPompadour } from './styles/pompadour';
import { addBangs } from './styles/bangs';
import {
  addBuzzStubble,
  addCornrows,
  addFlyawayFibers,
  addFauxhawk,
  addLongStrands,
  addLocs,
  addMulletBack,
  addPartLine,
  addPixieLocks,
  addProtectiveBabyHairs,
  addQuiffClumps,
  addShortCurls,
  addSingleBraid,
  addTwists,
} from './styles/strands';

/**
 * Hair shadow budget: only the silhouette layers cast. Inner/mid layers sit
 * behind the outer one, and cheek/fiber/ringlet detail is too thin to read in
 * the shadow map, so drawing them there is wasted work.
 */
function limitHairShadowCasters(group: THREE.Group): void {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const name = object.name;
    const occludedDetail = /(_Inner|_Mid)$/.test(name)
      || /(Cheek|Fibers|Ringlets|Surface_Curls)/.test(name);
    if (occludedDetail) object.castShadow = false;
  });
}


export interface BuildHairContext {
  config: CharacterConfig;
  surfaceParams: HeadSurfaceParams;
  landmarks: FaceLandmarks;
  makeMat: (spec: MaterialSpec) => THREE.Material;
}

/**
 * Builds the complete modular hair group for a character using:
 * - Real deformed cranial scalp conformity (`deformHeadPoint`)
 * - Parallel-transport sculpted ribbon locks
 * - Single cohesive sculpted afro volume (zero floating icosahedron balls)
 * - Deterministic sub-seed placement (`hashSeed(seed|hair|style)`)
 * - Headwear compression & clearance (`getHeadwearHairFit`)
 * - Full Voxel/Blocky stylistic parity
 */
export function buildModularHairGroup(ctx: BuildHairContext): THREE.Group | null {
  const { config, surfaceParams, landmarks, makeMat } = ctx;
  const hs = config.hair.style;
  if (hs === 'bald') return null;

  const style = config.artStyle;
  const poly = config.materials.polyDensity;
  const r = surfaceParams.radius;
  const fw = surfaceParams.head.faceWidth * (config.body.gender === 'feminine' ? 0.96 : 1.0);
  const vol = config.hair.volume;
  const len = config.hair.length;
  const cy = style === 'voxel' ? r * 0.96 : resolveHeadCenterY(surfaceParams.head, r);

  const fit = getHeadwearHairFit(config.accessories.headwear);
  const hatScale = fit.crownScale;
  const hairGroup = new THREE.Group();
  hairGroup.name = 'Hair';

  if (fit.suppressAllHair) {
    // Closed helmet completely encloses the cranium
    return hairGroup;
  }

  const rng = new SeededRandom(hashSeed(`${config.seed}|hair|${hs}`));
  const primary = config.hair.primaryColor;
  const secondary = config.hair.highlights > 0.05 ? config.hair.secondaryColor : primary;
  const hl = config.hair.highlights;
  const hTex = config.hair.texture;
  const profile = getHairTextureProfile(hTex, config.hair);
  const strandTex = createHairStrandTexture({
    texture: hTex,
    artStyle: style,
    resolution: config.materials.textureResolution,
    filter: config.materials.textureFilter,
  });
  const segs = getRadialSegments(style, poly, 20);

  // Vertex-colored hair material (base #ffffff multiplied by per-vertex root-to-tip & highlight colors)
  const hairVertMat = makeMat({
    color: '#ffffff',
    map: strandTex,
    roughness: profile.roughness,
    metalness: 0.04,
    isHair: true,
    vertexColors: true,
  });

  const hairDoubleVertMat = makeMat({
    color: '#ffffff',
    map: strandTex,
    roughness: profile.roughness,
    metalness: 0.04,
    isHair: true,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const hairShadowMat = makeMat({
    color: '#ffffff',
    map: strandTex,
    roughness: 0.96,
    metalness: 0.0,
    isHair: false,
    vertexColors: true,
  });

  const makeCardMat = (variant: 'lock' | 'crown' | 'curl') =>
    makeMat({
      color: '#ffffff',
      map: createHairCardTexture({
        texture: hTex,
        artStyle: style,
        resolution: config.materials.textureResolution,
        filter: config.materials.textureFilter,
        variant,
      }),
      roughness: profile.roughness * 0.95,
      metalness: 0.04,
      isHair: true,
      vertexColors: true,
      side: THREE.DoubleSide,
      alphaTest: 0.42 - profile.frizz * 0.15,
    });

  const hairCardLockMat = makeCardMat('lock');
  const hairCardCrownMat = makeCardMat('crown');
  const hairCardCurlMat = makeCardMat('curl');

  // Flat hair material for Voxel cubes & simple accessories
  const hairSolidMat = makeMat({
    color: primary,
    map: strandTex,
    roughness: 0.62,
    metalness: 0.04,
    isHair: true,
  });

  // Cohesive tie/band accent material
  const tieColor = hl > 0.12 ? secondary : blendHex(primary, '#d97706', 0.35);
  const tieMat = makeMat({
    color: tieColor,
    roughness: 0.52,
    metalness: 0.12,
  });

  // Helper to sample the real deformed skull surface point + outward normal
  const sampleSkull = (az: number, el: number) =>
    sampleHeadSurface(sphericalAnglesToUnitDir(az, el), surfaceParams);

  const skullPt = (nx: number, ny: number, nz: number, outPad = 0) => {
    const p = deformHeadPoint(nx, ny, nz, surfaceParams);
    if (outPad !== 0) {
      const dir = p.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
      p.addScaledVector(dir, outPad);
    }
    return p;
  };

  const styleCtx: HairStyleContext = {
    config,
    surfaceParams,
    landmarks,
    hs,
    style,
    poly,
    r,
    fw,
    vol,
    len,
    cy,
    fit,
    hatScale,
    hairGroup,
    rng,
    primary,
    secondary,
    hl,
    hTex,
    profile,
    segs,
    hairVertMat,
    hairDoubleVertMat,
    hairShadowMat,
    hairCardLockMat,
    hairCardCrownMat,
    hairCardCurlMat,
    hairSolidMat,
    tieMat,
    sampleSkull,
    skullPt,
  };

  addScalpMass(styleCtx);

  // =========================================================================
  // 2. STYLE-SPECIFIC SECONDARY VOLUMES & FINISHING LOCKS
  // =========================================================================
  if (hs === 'short_crop' || hs === 'side_part' || hs === 'undercut' || hs === 'pixie' || hs === 'quiff') {
    addCropSidePartUndercut(styleCtx);
    if (hs === 'side_part') addPartLine(styleCtx);
  } else if (hs === 'mohawk') {
    addMohawk(styleCtx);
  } else if (hs === 'fauxhawk') {
    addFauxhawk(styleCtx);
  } else if (hs === 'curly_afro' && style === 'voxel') {
    addAfroVoxel(styleCtx);
  } else if (hs === 'spiky') {
    addSpiky(styleCtx);
  } else if (hs === 'bob' || hs === 'bob_curly' || hs === 'long_straight' || hs === 'lob' || hs === 'wavy_shoulder') {
    addLongShell(styleCtx);
  } else if (hs === 'ponytail') {
    addPonytail(styleCtx);
  } else if (hs === 'high_bun' || hs === 'twin_buns' || hs === 'space_buns' || hs === 'half_updo' || hs === 'messy_bun' || hs === 'afro_puffs') {
    addBuns(styleCtx);
  } else if (hs === 'mullet') {
    addMulletBack(styleCtx);
  } else if (hs === 'twists') {
    addTwists(styleCtx);
  } else if (hs === 'braids') {
    addBraids(styleCtx);
  } else if (hs === 'single_braid') {
    addSingleBraid(styleCtx);
  } else if (hs === 'cornrows') {
    addCornrows(styleCtx);
  } else if (hs === 'locs') {
    addLocs(styleCtx);
  } else if (hs === 'pompadour') {
    addPompadour(styleCtx);
  }

  // Contractual: protective styles keep their braid/loc structure but gain
  // profile-driven baby hairs / loose edges that respond to the chosen texture.
  if (hs === 'locs' || hs === 'cornrows' || hs === 'single_braid' || hs === 'twists' || hs === 'braids') {
    addProtectiveBabyHairs(styleCtx);
  }

  if (hs === 'long_straight' || hs === 'long_curly' || hs === 'lob' || hs === 'shag' || hs === 'wolf_cut' || hs === 'wavy_shoulder' || hs === 'half_updo') {
    addLongStrands(styleCtx);
    if (hs === 'wolf_cut') addPixieLocks(styleCtx);
  } else if (hs === 'short_curly') {
    addShortCurls(styleCtx);
  } else if (hs === 'curly_afro' && style !== 'voxel') {
    addShortCurls(styleCtx, true);
  } else if (hs === 'pixie') {
    addPixieLocks(styleCtx);
  } else if (hs === 'buzz_cut') {
    addBuzzStubble(styleCtx);
  } else if (hs === 'quiff') {
    addQuiffClumps(styleCtx);
  }

  addBangs(styleCtx);
  addFlyawayFibers(styleCtx);

  // Secondary motion is vertex-weighted from the crown to the tips. The cap
  // remains rigid; long shells, ponytails and braids lag behind the head.
  const flexibleStyles = new Set(['bob', 'bob_curly', 'long_straight', 'long_curly', 'lob', 'shag', 'wolf_cut', 'wavy_shoulder', 'ponytail', 'single_braid', 'braids', 'pixie', 'half_updo', 'locs', 'mullet', 'twists']);
  if (flexibleStyles.has(hs) && style !== 'voxel' && config.accessories.headwear !== 'helmet') {
    for (const child of hairGroup.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      if (child.name === 'Hair_Root_Shadow' || child.name.startsWith('Crown_Cards')) continue;
      child.geometry.computeBoundingBox();
      const bounds = child.geometry.boundingBox;
      if (!bounds || bounds.min.y >= cy - r * 0.3) continue;
      const flex = hs === 'ponytail' || hs === 'braids'
        ? 1.1
        : hs === 'bob'
          ? 0.45
          : 0.75;
      child.userData.secondaryFlex = flex * THREE.MathUtils.clamp(len, 0.6, 1.5);
      if (!child.name) child.name = `Hair_Dynamic_${hs}_${hairGroup.children.indexOf(child)}`;
      child.userData.secondaryPivotY = r * 0.72;
      child.userData.secondaryLength = Math.max(r * 0.4, bounds.max.y - bounds.min.y);
      child.userData.secondaryMinY = bounds.min.y;
    }
  }

  limitHairShadowCasters(hairGroup);
  return hairGroup;
}
