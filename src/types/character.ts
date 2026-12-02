export type AssetCategoryId =
  | 'human'
  | 'creature'
  | 'animal'
  | 'vegetation'
  | 'vehicle'
  | 'building'
  | 'weapon'
  | 'prop';

export type ArtStyleId = 'highpoly' | 'voxel';

export type GenderPresentation = 'feminine' | 'neutral' | 'masculine';
export type AgeGroup = 'child' | 'teen' | 'adult' | 'elder';
export type TorsoShape = 'balanced' | 'athletic' | 'pear' | 'broad' | 'compact';
export type PostureType = 'upright' | 'heroic' | 'relaxed' | 'slouched';

export type HeadShape = 'oval' | 'round' | 'square' | 'diamond' | 'heart' | 'blocky' | 'oblong' | 'rectangle' | 'triangle';
export type NoseStyle = 'button' | 'straight' | 'pointed' | 'wide' | 'flat' | 'none';
export type EarStyle = 'normal' | 'round' | 'pointed' | 'large' | 'minimal';
export type FacialHairStyle = 'none' | 'stubble' | 'mustache' | 'goatee' | 'full_beard' | 'long_beard' | 'handlebar' | 'soul_patch' | 'chinstrap' | 'van_dyke' | 'sideburns';
export type MakeupStyle = 'none' | 'blush' | 'eyeliner' | 'lipstick' | 'warrior_paint' | 'cyber_lines' | 'star_cheek' | 'glitter' | 'star_eye' | 'half_mask';
export type ScarStyle = 'none' | 'eye_slash' | 'cheek_cross' | 'nose_bridge' | 'chin_nick' | 'diagonal' | 'vertical' | 'lip_cut' | 'temple' | 'cleft';

export type EyeStyle = 'expressive' | 'minimal' | 'large_cartoon' | 'anime' | 'pixel' | 'half_closed' | 'button' | 'determined';
export type EyebrowStyle = 'natural' | 'arched' | 'thick' | 'thin' | 'angry' | 'worried' | 'pixel';
export type MouthStyle = 'smile' | 'grin' | 'neutral' | 'sad' | 'angry' | 'open_happy' | 'smirk' | 'surprised' | 'comic_o';
export type FaceExpression = 'neutral' | 'happy' | 'confident' | 'surprised' | 'angry' | 'sad' | 'playful';
export type FaceTechnique = 'auto' | 'texture' | 'decal' | 'geometry' | 'hybrid';

export type HairStyleId =
  | 'bald'
  | 'short_crop'
  | 'spiky'
  | 'side_part'
  | 'bob'
  | 'long_straight'
  | 'long_curly'
  | 'lob'
  | 'shag'
  | 'wolf_cut'
  | 'buzz_cut'
  | 'quiff'
  | 'fauxhawk'
  | 'cornrows'
  | 'locs'
  | 'space_buns'
  | 'half_updo'
  | 'short_curly'
  | 'single_braid'
  | 'pixie'
  | 'wavy_shoulder'
  | 'curly_afro'
  | 'ponytail'
  | 'twin_buns'
  | 'high_bun'
  | 'braids'
  | 'mohawk'
  | 'pompadour'
  | 'undercut'
  | 'mullet'
  | 'afro_puffs'
  | 'messy_bun'
  | 'twists'
  | 'bob_curly';

export type HairTextureType = 'straight' | 'wavy' | 'curly' | 'coily';
export type BangsStyle = 'none' | 'straight' | 'side_swept' | 'curtain' | 'spiky' | 'blunt' | 'micro' | 'parted' | 'wispy';

export type HairColorPattern =
  | 'solid'
  | 'ombre'
  | 'tri_tone'
  | 'split'
  | 'money_piece'
  | 'underlayer'
  | 'frosted_tips'
  | 'streaks'
  | 'custom_zones';

export type HairColorZoneId =
  | 'bangs'
  | 'front_left'
  | 'front_right'
  | 'crown'
  | 'left_side'
  | 'right_side'
  | 'back'
  | 'underlayer'
  | 'tips'
  | 'accents';

export type HairStreakPlacement = 'all' | 'front' | 'crown' | 'sides' | 'tips';
export type HairZoneColors = Partial<Record<HairColorZoneId, string>>;

export type TopStyleId =
  | 'tshirt'
  | 'shirt'
  | 'tank'
  | 'hoodie'
  | 'jacket'
  | 'coat'
  | 'vest'
  | 'sweater'
  | 'sport_jersey'
  | 'tunic'
  | 'armor_chest'
  | 'overall_top'
  | 'dress'
  | 'dress_long';

export type BottomStyleId =
  | 'pants'
  | 'jeans'
  | 'shorts'
  | 'skirt_short'
  | 'skirt_long'
  | 'dress_skirt'
  | 'joggers'
  | 'cargo_pants'
  | 'overalls';

export type ShoeStyleId =
  | 'sneakers'
  | 'boots'
  | 'loafers'
  | 'sandals'
  | 'high_tops'
  | 'combat_boots'
  | 'barefoot';

export type FabricPatternId =
  | 'solid'
  | 'stripes_h'
  | 'stripes_v'
  | 'plaid'
  | 'dots'
  | 'camo'
  | 'denim'
  | 'knit'
  | 'leather'
  | 'emblem'
  | 'handpainted'
  | 'herringbone'
  | 'houndstooth'
  | 'gingham'
  | 'chevron'
  | 'argyle'
  | 'floral'
  | 'stars'
  | 'marble'
  | 'tie_dye'
  | 'circuit'
  | 'pinstripe'
  | 'terrazzo';

/** Canvas composite operation used when a decal layer is drawn over the fabric. */
export type FabricBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'add';

/**
 * One user-supplied image layer printed on the garment fabric.
 *
 * `src` is an untrusted data URL (PNG/JPEG/WebP) that must be validated and
 * size-capped at the deserialization boundary before it reaches the renderer.
 * All numeric fields are normalized in texture space (0..1 offsets, tiles per
 * axis) so the same decal reads consistently on any garment size.
 */
export interface FabricDecal {
  id: string;
  name: string;
  src: string;
  enabled: boolean;
  blend: FabricBlendMode;
  opacity: number; // 0 - 1
  tileX: number; // 1 - 8
  tileY: number; // 1 - 8
  offsetX: number; // -1 - 1 (UV, 0 = centred)
  offsetY: number; // -1 - 1 (UV, 0 = centred)
  scale: number; // 0.1 - 2
  rotation: number; // degrees, -180 - 180
  tint: string; // hex colour multiplied into the image (white = original)
  mirrorX: boolean;
}

export type HeadwearId =
  | 'none'
  | 'cap'
  | 'beanie'
  | 'fedora'
  | 'cowboy_hat'
  | 'bucket_hat'
  | 'wizard_hat'
  | 'helmet'
  | 'crown'
  | 'headband'
  | 'beret'
  | 'headphones';
export type EyewearId =
  | 'none'
  | 'round_glasses'
  | 'square_glasses'
  | 'sunglasses'
  | 'aviators'
  | 'visor'
  | 'goggles'
  | 'monocle'
  | 'eyepatch';
export type NeckwearId =
  | 'none'
  | 'scarf'
  | 'necklace'
  | 'tie'
  | 'bowtie'
  | 'choker'
  | 'bandana'
  | 'chain_gold'
  | 'collar_spikes';
export type BackAccessoryId =
  | 'none'
  | 'backpack'
  | 'cape'
  | 'satchel'
  | 'quiver'
  | 'katana'
  | 'jetpack'
  | 'wings_mini'
  | 'demon_wings';
export type HandAccessoryId = 'none' | 'gloves' | 'fingerless' | 'watch' | 'bracelets' | 'bracers';
export type FacewearId = 'none' | 'mask_surgical' | 'bandana_mask' | 'cyber_mask' | 'gas_mask' | 'oni_mask';
export type EarringId = 'none' | 'studs' | 'hoops' | 'drops' | 'ear_cuff' | 'feather_earrings';
export type BeltStyleId = 'none' | 'classic' | 'utility' | 'sash' | 'chain_belt' | 'holster_belt';

export type ShaderId =
  | 'hand_painted'
  | 'standard'
  | 'cel'
  | 'flat'
  | 'retro_ps1'
  | 'pixelart';

export type PoseId = 'neutral' | 'tpose' | 'apose' | 'heroic' | 'relaxed' | 'wave' | 'custom';
export type AnimationId = 'none' | 'idle' | 'walk' | 'run' | 'wave' | 'jump';

export type CameraPresetId = 'threeQuarter' | 'front' | 'side' | 'back' | 'top' | 'face';
export type LightingPresetId = 'studio' | 'warm' | 'cool' | 'dramatic' | 'flat';

export interface JointRotation {
  x: number;
  y: number;
  z: number;
}

export interface CustomJointOverrides {
  hips: JointRotation;
  spine: JointRotation;
  head: JointRotation;
  upperArmL: JointRotation;
  upperArmR: JointRotation;
  forearmL: JointRotation;
  forearmR: JointRotation;
  thighL: JointRotation;
  thighR: JointRotation;
  shinL: JointRotation;
  shinR: JointRotation;
}

export interface BodyParams {
  gender: GenderPresentation;
  age: AgeGroup;
  height: number; // 0.72 - 1.25
  weight: number; // 0.7 - 1.35
  musculature: number; // 0 - 1
  bodyFat: number; // 0 - 1 (lean to plus-size: belly/softness)
  build: number; // 0 - 1 (slim to sturdy)
  headRatio: number; // 0.75 - 1.45
  armLength: number; // 0.8 - 1.2
  legLength: number; // 0.8 - 1.25
  shoulderWidth: number; // 0.75 - 1.35
  hipWidth: number; // 0.75 - 1.35
  neckLength: number;
  neckWidth: number;
  neckDefinition: number;
  fingerLength: number;
  palmWidth: number;
  fingerThickness: number;
  handSize: number; // 0.75 - 1.35
  footSize: number; // 0.8 - 1.3
  torsoShape: TorsoShape;
  posture: PostureType;
  skinColor: string;
}

export interface HeadParams {
  headShape: HeadShape;
  faceHeight: number;
  foreheadWidth: number;
  jawAngle: number;
  chinWidth: number;
  noseWidth: number;
  noseProjection: number;
  faceWidth: number; // 0.8 - 1.2
  jawWidth: number; // 0.7 - 1.25
  chinProjection: number;
  noseBridge: number;
  chinLength: number; // 0.75 - 1.25
  cheekFullness: number; // 0 - 1
  cheekbone: number; // 0 - 1
  faceDepth: number; // 0.85 - 1.15
  browProminence: number; // 0 - 1
  eyeSocketDepth: number; // 0 - 1
  philtrum: number; // 0 - 1
  noseStyle: NoseStyle;
  noseSize: number; // 0.6 - 1.4
  earStyle: EarStyle;
  earSize: number; // 0.6 - 1.4
  earTilt: number; // -15 - 15 deg
  earForward: number; // -1 - 1
}

export interface FaceDetailsParams {
  freckles: number; // 0 - 1
  freckleDensity: number; // 0.4 - 1.6
  scar: ScarStyle;
  scarIntensity: number; // 0 - 1
  makeup: MakeupStyle;
  makeupIntensity: number; // 0 - 1
  makeupColor: string;
  facialHair: FacialHairStyle;
  facialHairColor: string;
  technique: FaceTechnique;
}

export interface EyesAndExpressionParams {
  eyeStyle: EyeStyle;
  eyeColor: string;
  eyeScale: number; // 0.65 - 1.4
  eyeSpacing: number; // 0.75 - 1.3
  eyeHeight: number; // -0.15 - 0.15
  eyeRotation: number; // -20 - 20 deg
  irisSize: number; // 0.6 - 1.4
  pupilSize: number; // 0.6 - 1.3
  eyeRoundness: number; // 0.7 - 1.3
  lashLength: number; // 0 - 1
  blinkSpeed: number; // 0.5 - 2
  blinkAmount: number; // 0 - 1
  eyebrowStyle: EyebrowStyle;
  eyebrowColor: string;
  eyebrowThickness: number; // 0.6 - 1.5
  eyebrowArch: number; // 0 - 1
  eyebrowLength: number; // 0.8 - 1.2
  mouthStyle: MouthStyle;
  mouthScale: number; // 0.65 - 1.4
  mouthWidth: number; // 0.8 - 1.2
  mouthHeight: number; // -0.15 - 0.15
  lipFullness: number; // 0 - 1
  lipColor: string;
  expression: FaceExpression;
}

export interface HairParams {
  style: HairStyleId;
  texture: HairTextureType;
  bangs: BangsStyle;
  sidePart: number; // -1 to 1
  length: number; // 0.6 - 1.4
  volume: number; // 0.7 - 1.4
  waveAmount: number; // 0 - 1
  curlAmount: number; // 0 - 1
  strandThickness: number; // 0.6 - 1.5
  strandDensity: number; // 0.6 - 1.5
  bangsLength: number; // 0 - 1
  bangsSweep: number; // -1 - 1
  flyaways: number; // 0 - 1
  primaryColor: string;
  secondaryColor: string;
  /** Third color used by tri-tone gradients, split tips, and multi-tone streaks. */
  tertiaryColor: string;
  /** Root color blended into lock bases when rootShadow > 0. */
  rootColor: string;
  /** Root shadow depth (0 = off, 1 = full rootColor at roots). */
  rootShadow: number; // 0 - 1
  /** Multi-color hair dye pattern. */
  colorPattern: HairColorPattern;
  highlights: number; // 0 - 1
  /** Root→tip two-tone gradient strength (0 = solid, 1 = full secondary at tips). */
  gradient: number; // 0 - 1
  /** Transition position along each strand (0.15 = high ombré .. 0.85 = tip dip). */
  gradientBalance: number; // 0.15 - 0.85
  /** Split-dye center line offset (-0.5..0.5). */
  splitBalance: number; // -0.5 - 0.5
  /** Accent streak (mechas) color blended into a subset of locks. */
  streakColor: string;
  streakAmount: number; // 0 - 1
  /** Anatomical placement focus for reflection streaks. */
  streakPlacement: HairStreakPlacement;
  /** Hair tie / scrunchie / ribbon accent color. */
  tieColor: string;
  /** Per-zone painted hair strands ("pintar mechas"). */
  zoneColors: HairZoneColors;
}

export interface TopClothingParams {
  style: TopStyleId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pattern: FabricPatternId;
  /** Repeats the procedural fabric pattern across the garment UVs (1 = once). */
  patternScale: number; // 0.5 - 4
  /** Image layers printed over the fabric, drawn in array order. */
  decals: FabricDecal[];
  /** Tucked into the bottom garment (bottom sits outside) instead of hanging over it. */
  tucked: boolean;
  sleeveLength: number; // 0 - 1
  fit: number; // 0 - 1 (slim to oversized)
  collarDetail: boolean;
  pocketDetail: boolean;
  materialRoughness: number; // 0.1 - 1
  materialMetalness: number; // 0 - 1
}

export interface BottomClothingParams {
  style: BottomStyleId;
  primaryColor: string;
  secondaryColor: string;
  pattern: FabricPatternId;
  /** Repeats the procedural fabric pattern across the garment UVs (1 = once). */
  patternScale: number; // 0.5 - 4
  /** Image layers printed over the fabric, drawn in array order. */
  decals: FabricDecal[];
  length: number; // 0.3 - 1
  volume: number; // 0.8 - 1.35
  cuffDetail: boolean;
  materialRoughness: number;
}

export interface FootwearParams {
  style: ShoeStyleId;
  primaryColor: string;
  secondaryColor: string;
  soleColor: string;
  soleHeight: number; // 0.7 - 1.4
  laces: boolean;
}

export interface AccessoriesParams {
  headwear: HeadwearId;
  headwearColor: string;
  eyewear: EyewearId;
  eyewearColor: string;
  neckwear: NeckwearId;
  neckwearColor: string;
  back: BackAccessoryId;
  backColor: string;
  hands: HandAccessoryId;
  handsColor: string;
  facewear: FacewearId;
  facewearColor: string;
  earrings: EarringId;
  earringsColor: string;
  belt: BeltStyleId;
  beltColor: string;
}

export interface MaterialSettings {
  polyDensity: number; // 0.5 - 1.5
  textureResolution: 64 | 128 | 256 | 512;
  textureFilter: 'nearest' | 'linear';
  skinRoughness: number;
  clothDetailStrength: number;
  seamDetail: boolean;
  handPaintedShading: number; // 0 - 1
}

export interface ShaderParams {
  activeShader: ShaderId;
  lightIntensity: number; // 0.3 - 2.2
  shadowSteps: number; // 2 - 6
  /** Band transition softness (0 = razor-sharp anime cel, 1 = soft cartoon toon). */
  shadowSoftness: number; // 0 - 1
  /** Custom tint color applied to shadow regions. */
  shadowTint: string;
  /** Blend strength of custom shadow tint (0 = neutral dark, 1 = full chromatic tint). */
  shadowTintStrength: number; // 0 - 1
  /** Silhouette rim light intensity. */
  rimStrength: number; // 0 - 1.5
  /** Custom silhouette rim light color. */
  rimColor: string;
  /** Painterly directional brushstroke intensity (Hand Painted). */
  brushStrength: number; // 0 - 1
  outlineEnabled: boolean;
  outlineThickness: number; // 0.005 - 0.045
  outlineColor: string;
  saturation: number; // 0 - 2
  contrast: number; // 0.5 - 1.8
  dithering: number; // 0 - 1
  grain: number; // 0 - 1
  posterize: number; // 0 - 16 (0 = off)
  specularStrength: number; // 0 - 1
  virtualResolution: number; // 64 - 512
  aoStrength: number; // 0 - 1
  ps1VertexSnap: number; // 0 - 1
  ps1AffineWarp: number; // 0 - 1
  ps1Jitter: number; // 0 - 1
}

export interface RigParams {
  pose: PoseId;
  animation: AnimationId;
  animationSpeed: number; // 0.25 - 2.5
  isPlaying: boolean;
  showSkeleton: boolean;
  showBaseMesh: boolean;
  preventIntersections: boolean;
  gripLeft: number;
  gripRight: number;
  customJoints: CustomJointOverrides;
}

export interface CharacterConfig {
  assetCategory: AssetCategoryId;
  artStyle: ArtStyleId;
  seed: string;
  body: BodyParams;
  head: HeadParams;
  face: FaceDetailsParams;
  eyes: EyesAndExpressionParams;
  hair: HairParams;
  top: TopClothingParams;
  bottom: BottomClothingParams;
  footwear: FootwearParams;
  accessories: AccessoriesParams;
  materials: MaterialSettings;
  shader: ShaderParams;
  rig: RigParams;
}

export interface ViewportSettings {
  projection: 'perspective' | 'orthographic';
  showGrid: boolean;
  gridSize: number;
  showAxes: boolean;
  backgroundColor: string;
  transparentBg: boolean;
  autoRotate: boolean;
  wireframe: boolean;
  lightingPreset: LightingPresetId;
  keyLightIntensity: number;
  ambientIntensity: number;
  environmentIntensity: number;
  shadowsEnabled: boolean;
}

export interface ModelStats {
  triangles: number;
  vertices: number;
  materials: number;
  meshes: number;
  drawCalls: number;
}

export type LockableSection =
  | 'artStyle'
  | 'body'
  | 'head'
  | 'face'
  | 'eyes'
  | 'hair'
  | 'top'
  | 'bottom'
  | 'footwear'
  | 'accessories'
  | 'materials'
  | 'shader';

export type LocksMap = Record<string, boolean>;

export interface CharacterPreset {
  id: string;
  name: string;
  description: string;
  artStyle: ArtStyleId;
  isCustom?: boolean;
  createdAt?: number;
  config: CharacterConfig;
}

export interface ShortcutMap {
  frame: string;
  randomize: string;
  wireframe: string;
  grid: string;
  toggleUi: string;
  savePreset: string;
  exportAsset: string;
}

export type ExportFormat = 'glb' | 'gltf' | 'obj' | 'json' | 'png' | 'atlas';
export type TargetEngine = 'generic' | 'blender' | 'unity' | 'unreal' | 'godot';

export interface ExportOptions {
  format: ExportFormat;
  targetEngine: TargetEngine;
  includeRig: boolean;
  includeAnimations: boolean;
  includeTextures: boolean;
  mergeMeshes: boolean;
  consolidateMaterials: boolean;
  scale: number;
  lodLevel: 'high' | 'medium' | 'low';
  optimizeGeometry: boolean;
  pngTransparent: boolean;
  pngResolution: 1024 | 2048;
  fileName: string;
}
