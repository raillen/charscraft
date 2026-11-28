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
import { createHairStrandTexture } from '../textureGenerator';
import { getHeadwearHairFit } from './scalp';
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
  const cy = r * 0.96;

  const fit = getHeadwearHairFit(config.accessories.headwear);
  const hatScale = fit.crownScale;
  const hairGroup = new THREE.Group();

  if (fit.suppressAllHair) {
    // Closed helmet completely encloses the cranium
    return hairGroup;
  }

  const rng = new SeededRandom(hashSeed(`${config.seed}|hair|${hs}`));
  const primary = config.hair.primaryColor;
  const secondary = config.hair.highlights > 0.05 ? config.hair.secondaryColor : primary;
  const hl = config.hair.highlights;
  const hTex = config.hair.texture;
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
    roughness: 0.58,
    metalness: 0.04,
    isHair: true,
    vertexColors: true,
  });

  const hairDoubleVertMat = makeMat({
    color: '#ffffff',
    map: strandTex,
    roughness: 0.58,
    metalness: 0.04,
    isHair: true,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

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
    segs,
    hairVertMat,
    hairDoubleVertMat,
    hairSolidMat,
    tieMat,
    sampleSkull,
    skullPt,
  };

  addScalpMass(styleCtx);

  // =========================================================================
  // 2. STYLE-SPECIFIC SECONDARY VOLUMES & FINISHING LOCKS
  // =========================================================================
  if (hs === 'short_crop' || hs === 'side_part' || hs === 'undercut') {
    addCropSidePartUndercut(styleCtx);
  } else if (hs === 'mohawk') {
    addMohawk(styleCtx);
  } else if (hs === 'curly_afro' && style === 'voxel') {
    addAfroVoxel(styleCtx);
  } else if (hs === 'spiky') {
    addSpiky(styleCtx);
  } else if (hs === 'bob' || hs === 'long_straight' || hs === 'wavy_shoulder') {
    addLongShell(styleCtx);
  } else if (hs === 'ponytail') {
    addPonytail(styleCtx);
  } else if (hs === 'high_bun' || hs === 'twin_buns') {
    addBuns(styleCtx);
  } else if (hs === 'braids') {
    addBraids(styleCtx);
  } else if (hs === 'pompadour') {
    addPompadour(styleCtx);
  }

  addBangs(styleCtx);

  // Secondary motion is vertex-weighted from the crown to the tips. The cap
  // remains rigid; long shells, ponytails and braids lag behind the head.
  const flexibleStyles = new Set(['bob', 'long_straight', 'wavy_shoulder', 'ponytail', 'braids']);
  if (flexibleStyles.has(hs) && style !== 'voxel' && config.accessories.headwear !== 'helmet') {
    for (const child of hairGroup.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      child.geometry.computeBoundingBox();
      const bounds = child.geometry.boundingBox;
      if (!bounds || bounds.min.y >= cy - r * 0.3) continue;
      const flex = hs === 'ponytail' || hs === 'braids'
        ? 1.1
        : hs === 'bob'
          ? 0.45
          : 0.75;
      child.userData.secondaryFlex = flex * THREE.MathUtils.clamp(len, 0.6, 1.5);
      child.name = `Hair_Dynamic_${hs}_${hairGroup.children.indexOf(child)}`;
      child.userData.secondaryPivotY = r * 0.72;
      child.userData.secondaryLength = Math.max(r * 0.4, bounds.max.y - bounds.min.y);
      child.userData.secondaryMinY = bounds.min.y;
    }
  }

  return hairGroup;
}
