import { AnimationId, CameraPresetId, CharacterConfig } from '../types/character';
import { mergeCharacterConfig } from './schema';

/**
 * Architectural modeling profile targets prepared for R9 separation
 * (geometry profile vs design identity vs shader representation).
 * Priority order confirmed for the first refactoring cycle:
 * high-quality-stylized, rounded-low-poly, and anime-3d.
 */
export type TargetModelingProfileId =
  | 'high-quality-stylized'
  | 'rounded-low-poly'
  | 'anime-3d'
  | 'voxel-legacy';

export type PilotCharacterId =
  | 'P01'
  | 'P02'
  | 'P03'
  | 'P04'
  | 'P05'
  | 'P06'
  | 'P07'
  | 'P08'
  | 'P09'
  | 'P10'
  | 'P11'
  | 'P12';

export interface PilotCharacterSpec {
  readonly id: PilotCharacterId;
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly targetModelingProfile: TargetModelingProfileId;
  readonly exercisedRisks: readonly string[];
  readonly inspectionViews: readonly CameraPresetId[];
  readonly inspectionClips: readonly AnimationId[];
  readonly config: CharacterConfig;
}

function buildPilotConfig(seed: string, patch: Record<string, unknown>): CharacterConfig {
  return mergeCharacterConfig({
    seed,
    artStyle: 'highpoly',
    ...patch,
  });
}

/**
 * Canonical 12-character validation matrix (Spec Chapter 10).
 * Every pilot uses a deterministic seed and covers a specific geometric,
 * anatomical, garment-layer, accessory-socket, expression, or dynamic-collision
 * stress case so regressions can be measured objectively before and after edits.
 */
export const PILOT_CHARACTERS: readonly PilotCharacterSpec[] = [
  {
    id: 'P01',
    name: 'P01 — Adulto Neutro Base',
    shortLabel: 'Base Neutro',
    description: 'Anatomia neutra de referência com camiseta, calça reta, tênis e cabelo curto.',
    targetModelingProfile: 'high-quality-stylized',
    exercisedRisks: ['proporção base', 'costura torso/cintura', 'silhueta Clay'],
    inspectionViews: ['threeQuarter', 'front', 'side', 'back'],
    inspectionClips: ['idle', 'walk'],
    config: buildPilotConfig('pilot-p01-neutral-base', {
      body: {
        gender: 'neutral',
        age: 'adult',
        height: 1.0,
        weight: 1.0,
        musculature: 0.35,
        bodyFat: 0.25,
        build: 0.45,
        torsoShape: 'balanced',
        posture: 'upright',
        skinColor: '#E5B89B',
      },
      head: { headShape: 'oval', noseStyle: 'straight', earStyle: 'normal' },
      eyes: { eyeStyle: 'expressive', expression: 'neutral', mouthStyle: 'smile' },
      hair: { style: 'short_crop', texture: 'straight', bangs: 'side_swept', primaryColor: '#3B2B22' },
      top: { style: 'tshirt', fit: 0.45, sleeveLength: 0.35, primaryColor: '#2B6CB0', secondaryColor: '#1E4E8C', pattern: 'solid' },
      bottom: { style: 'pants', length: 0.96, volume: 1.0, primaryColor: '#374151', secondaryColor: '#1F2937' },
      footwear: { style: 'sneakers', primaryColor: '#F3F4F6', secondaryColor: '#2B6CB0', soleColor: '#D1D5DB' },
      accessories: { eyewear: 'none', headwear: 'none', neckwear: 'none', back: 'none', belt: 'none', earrings: 'none', hands: 'none', facewear: 'none' },
      shader: { activeShader: 'hand_painted', outlineEnabled: true },
    }),
  },
  {
    id: 'P02',
    name: 'P02 — Feminina Vestido Longo + Capa',
    shortLabel: 'Vestido + Capa',
    description: 'Vestido longo com capa nas costas e cabelo longo em walk/run/jump para validar colisão dinâmica e bake GLB.',
    targetModelingProfile: 'high-quality-stylized',
    exercisedRisks: ['colisão perna-saia em walk/run', 'colisão capa-ombro/costas', 'bake dinâmico no GLB'],
    inspectionViews: ['threeQuarter', 'side', 'back', 'front'],
    inspectionClips: ['walk', 'run', 'jump'],
    config: buildPilotConfig('pilot-p02-dress-cape', {
      body: {
        gender: 'feminine',
        age: 'adult',
        height: 1.02,
        weight: 0.95,
        musculature: 0.25,
        bodyFat: 0.28,
        build: 0.4,
        hipWidth: 1.08,
        shoulderWidth: 0.94,
        torsoShape: 'balanced',
        posture: 'upright',
        skinColor: '#E9C2A8',
      },
      head: { headShape: 'heart', noseStyle: 'button', earStyle: 'normal' },
      eyes: { eyeStyle: 'expressive', expression: 'confident', eyeColor: '#2E6F6D', mouthStyle: 'smile' },
      hair: { style: 'long_straight', texture: 'wavy', bangs: 'curtain', length: 1.2, primaryColor: '#2A1E24', secondaryColor: '#5B3A49' },
      top: { style: 'dress_long', fit: 0.45, sleeveLength: 0.4, primaryColor: '#7C2D42', secondaryColor: '#F4D9B0', accentColor: '#D4A359' },
      bottom: { style: 'skirt_long', length: 0.95, volume: 1.18, primaryColor: '#7C2D42', secondaryColor: '#5A1F30' },
      footwear: { style: 'boots', primaryColor: '#4A2C22', secondaryColor: '#2E1A14', soleColor: '#1E1512' },
      accessories: { back: 'cape', backColor: '#1E3A5F', belt: 'classic', beltColor: '#4A2C22', earrings: 'drops', earringsColor: '#E2B857' },
      rig: { animation: 'walk', isPlaying: true },
      shader: { activeShader: 'hand_painted', outlineEnabled: true },
    }),
  },
  {
    id: 'P03',
    name: 'P03 — Masculino Robusto Jaqueta + Mochila',
    shortLabel: 'Robusto + Mochila',
    description: 'Tronco largo e musculoso com jaqueta volumosa, cinto utilitário, calça cargo, botas e mochila.',
    targetModelingProfile: 'high-quality-stylized',
    exercisedRisks: ['encolhimento de ombro/braço', 'alças da mochila no torso largo', 'cinto sem afundar/flutuar'],
    inspectionViews: ['threeQuarter', 'front', 'back', 'side'],
    inspectionClips: ['idle', 'walk', 'run'],
    config: buildPilotConfig('pilot-p03-broad-backpack', {
      body: {
        gender: 'masculine',
        age: 'adult',
        height: 1.12,
        weight: 1.22,
        musculature: 0.85,
        bodyFat: 0.35,
        build: 0.88,
        shoulderWidth: 1.28,
        hipWidth: 1.06,
        torsoShape: 'broad',
        posture: 'heroic',
        skinColor: '#C9906B',
      },
      head: { headShape: 'square', jawWidth: 1.16, noseStyle: 'wide', earStyle: 'normal' },
      face: { facialHair: 'full_beard', facialHairColor: '#2D211B', scar: 'cheek_cross', scarIntensity: 0.6 },
      eyes: { eyeStyle: 'determined', eyebrowStyle: 'thick', expression: 'confident' },
      hair: { style: 'undercut', texture: 'straight', primaryColor: '#2D211B' },
      top: { style: 'jacket', fit: 0.72, sleeveLength: 0.92, collarDetail: true, pocketDetail: true, primaryColor: '#3E5641', secondaryColor: '#243326', accentColor: '#D99B38' },
      bottom: { style: 'cargo_pants', length: 0.96, volume: 1.12, primaryColor: '#4A433B', secondaryColor: '#2E2924' },
      footwear: { style: 'combat_boots', soleHeight: 1.2, primaryColor: '#26211F', secondaryColor: '#171412', soleColor: '#111010' },
      accessories: { back: 'backpack', backColor: '#7B5434', belt: 'utility', beltColor: '#3B281B', hands: 'fingerless', handsColor: '#2B211C' },
      shader: { activeShader: 'standard', outlineEnabled: false },
    }),
  },
  {
    id: 'P04',
    name: 'P04 — Plus-Size Alto Volume',
    shortLabel: 'Plus-Size',
    description: 'Corpo plus-size com bodyFat alto, quadril largo, moletom ajustado, saia longa e cinto para testar contorno anatômico.',
    targetModelingProfile: 'high-quality-stylized',
    exercisedRisks: ['barriga/quadril atravessando top ou saia', 'cinto sem penetração na cintura', 'braços sem atravessar tronco'],
    inspectionViews: ['threeQuarter', 'front', 'side', 'back'],
    inspectionClips: ['idle', 'walk', 'wave'],
    config: buildPilotConfig('pilot-p04-plus-size', {
      body: {
        gender: 'feminine',
        age: 'adult',
        height: 0.98,
        weight: 1.32,
        musculature: 0.2,
        bodyFat: 0.92,
        build: 0.85,
        shoulderWidth: 1.06,
        hipWidth: 1.32,
        torsoShape: 'pear',
        posture: 'relaxed',
        skinColor: '#A97155',
      },
      head: { headShape: 'round', cheekFullness: 0.8, noseStyle: 'button', earStyle: 'round' },
      eyes: { eyeStyle: 'expressive', expression: 'happy', mouthStyle: 'smile' },
      hair: { style: 'bob_curly', texture: 'curly', volume: 1.2, primaryColor: '#211815' },
      top: { style: 'hoodie', fit: 0.55, sleeveLength: 0.88, primaryColor: '#6D3B5E', secondaryColor: '#4E2943', accentColor: '#F2C572' },
      bottom: { style: 'skirt_long', length: 0.88, volume: 1.24, primaryColor: '#2A3548', secondaryColor: '#1C2432' },
      footwear: { style: 'loafers', primaryColor: '#5B3A29', secondaryColor: '#3E261A', soleColor: '#221510' },
      accessories: { belt: 'classic', beltColor: '#2B1F1A', earrings: 'hoops', earringsColor: '#E5B857', eyewear: 'round_glasses', eyewearColor: '#2B2623' },
      shader: { activeShader: 'hand_painted', outlineEnabled: true },
    }),
  },
  {
    id: 'P05',
    name: 'P05 — Criança Estilizada',
    shortLabel: 'Criança',
    description: 'Proporção infantil com cabeça grande, boné, óculos redondos, macacão/shorts e mochila.',
    targetModelingProfile: 'rounded-low-poly',
    exercisedRisks: ['proporção cabeça-corpo infantil', 'encaixe de óculos e boné', 'alças da mochila em torso compacto'],
    inspectionViews: ['threeQuarter', 'front', 'face', 'side'],
    inspectionClips: ['idle', 'jump', 'wave'],
    config: buildPilotConfig('pilot-p05-child-stylized', {
      body: {
        gender: 'neutral',
        age: 'child',
        height: 0.76,
        weight: 0.96,
        musculature: 0.1,
        bodyFat: 0.45,
        build: 0.4,
        headRatio: 1.32,
        torsoShape: 'compact',
        posture: 'upright',
        skinColor: '#F0C7AE',
      },
      head: { headShape: 'round', cheekFullness: 0.65, earSize: 1.1, earStyle: 'round' },
      eyes: { eyeStyle: 'large_cartoon', expression: 'playful', mouthStyle: 'open_happy' },
      hair: { style: 'short_curly', texture: 'curly', bangs: 'wispy', primaryColor: '#6B3E26' },
      top: { style: 'tshirt', fit: 0.55, sleeveLength: 0.32, pattern: 'stripes_h', primaryColor: '#E07A5F', secondaryColor: '#F4F1DE' },
      bottom: { style: 'shorts', length: 0.45, volume: 1.05, primaryColor: '#3D5A80', secondaryColor: '#293D57' },
      footwear: { style: 'sneakers', primaryColor: '#EE6C4D', secondaryColor: '#FFFFFF', soleColor: '#E5E7EB' },
      accessories: { headwear: 'cap', headwearColor: '#2A9D8F', eyewear: 'round_glasses', eyewearColor: '#374151', back: 'backpack', backColor: '#E9C46A' },
      shader: { activeShader: 'cel', outlineEnabled: true },
    }),
  },
  {
    id: 'P06',
    name: 'P06 — Idoso Postura Curvada',
    shortLabel: 'Idoso',
    description: 'Postura encurvada, suéter e casaco, óculos, cachecol e barba longa para validar colarinho e cabeça inclinada.',
    targetModelingProfile: 'high-quality-stylized',
    exercisedRisks: ['colisão barba/cachecol/gola', 'óculos em rosto estreito', 'postura slouched sem quebra no pescoço'],
    inspectionViews: ['threeQuarter', 'face', 'side', 'front'],
    inspectionClips: ['idle', 'walk'],
    config: buildPilotConfig('pilot-p06-elder-slouched', {
      body: {
        gender: 'masculine',
        age: 'elder',
        height: 0.92,
        weight: 0.94,
        musculature: 0.18,
        bodyFat: 0.38,
        build: 0.48,
        torsoShape: 'balanced',
        posture: 'slouched',
        skinColor: '#DFB69D',
      },
      head: { headShape: 'oblong', faceWidth: 0.92, jawWidth: 0.88, noseStyle: 'pointed', earSize: 1.15 },
      face: { facialHair: 'long_beard', facialHairColor: '#D1D5DB' },
      eyes: { eyeStyle: 'half_closed', eyebrowStyle: 'thick', eyebrowColor: '#D1D5DB', expression: 'neutral' },
      hair: { style: 'side_part', texture: 'straight', primaryColor: '#D8DCE2' },
      top: { style: 'coat', fit: 0.65, sleeveLength: 0.95, collarDetail: true, primaryColor: '#5C4F43', secondaryColor: '#3C322A', pattern: 'herringbone' },
      bottom: { style: 'pants', length: 0.96, volume: 1.0, primaryColor: '#3F424A', secondaryColor: '#2B2D33' },
      footwear: { style: 'loafers', primaryColor: '#3B2820', secondaryColor: '#241813', soleColor: '#19120F' },
      accessories: { eyewear: 'square_glasses', eyewearColor: '#8B6F47', neckwear: 'scarf', neckwearColor: '#9B2C2C', headwear: 'beret', headwearColor: '#3F424A' },
      shader: { activeShader: 'hand_painted', outlineEnabled: true },
    }),
  },
  {
    id: 'P07',
    name: 'P07 — Anime 3D Estilizado',
    shortLabel: 'Anime 3D',
    description: 'Personagem estilo anime 3D com cabelo wolf_cut/franja, olhos expressivos, saia curta, jaqueta e fones.',
    targetModelingProfile: 'anime-3d',
    exercisedRisks: ['normal transfer e outline do cabelo', 'alinhamento de fones nas orelhas', 'saia curta em jump/run'],
    inspectionViews: ['threeQuarter', 'face', 'front', 'side'],
    inspectionClips: ['idle', 'run', 'jump'],
    config: buildPilotConfig('pilot-p07-anime-3d', {
      body: {
        gender: 'feminine',
        age: 'teen',
        height: 0.96,
        weight: 0.84,
        musculature: 0.18,
        bodyFat: 0.15,
        build: 0.28,
        headRatio: 1.08,
        legLength: 1.1,
        torsoShape: 'balanced',
        posture: 'upright',
        skinColor: '#F5D6C3',
      },
      head: { headShape: 'heart', chinLength: 0.88, noseStyle: 'button', earStyle: 'normal' },
      eyes: { eyeStyle: 'anime', eyeScale: 1.25, eyeColor: '#38BDF8', expression: 'happy', mouthStyle: 'smile' },
      hair: {
        style: 'wolf_cut',
        texture: 'wavy',
        bangs: 'wispy',
        length: 1.12,
        primaryColor: '#1E293B',
        secondaryColor: '#38BDF8',
        colorPattern: 'ombre',
        gradient: 0.72,
      },
      top: { style: 'jacket', fit: 0.52, sleeveLength: 0.88, primaryColor: '#F8FAFC', secondaryColor: '#1E293B', accentColor: '#0EA5E9' },
      bottom: { style: 'skirt_short', length: 0.55, volume: 1.16, pattern: 'plaid', primaryColor: '#1E3A5F', secondaryColor: '#38BDF8' },
      footwear: { style: 'high_tops', primaryColor: '#0F172A', secondaryColor: '#38BDF8', soleColor: '#F8FAFC' },
      accessories: { headwear: 'headphones', headwearColor: '#0EA5E9', neckwear: 'choker', neckwearColor: '#0F172A', earrings: 'studs', earringsColor: '#38BDF8' },
      shader: { activeShader: 'cel', outlineEnabled: true, shadowSteps: 3, shadowSoftness: 0.08 },
    }),
  },
  {
    id: 'P08',
    name: 'P08 — Cabelo Afro / Coily + Brincos',
    shortLabel: 'Afro + Brincos',
    description: 'Cabelo afro volumoso, brincos argola grandes, óculos de sol e túnica estampada.',
    targetModelingProfile: 'high-quality-stylized',
    exercisedRisks: ['ancoragem de brincos no lóbulo', 'óculos sem atravessar rosto/cabelo', 'volume afro e silhueta'],
    inspectionViews: ['threeQuarter', 'face', 'side', 'back'],
    inspectionClips: ['idle', 'wave', 'walk'],
    config: buildPilotConfig('pilot-p08-afro-earrings', {
      body: {
        gender: 'feminine',
        age: 'adult',
        height: 1.04,
        weight: 0.98,
        musculature: 0.35,
        bodyFat: 0.32,
        build: 0.45,
        hipWidth: 1.12,
        torsoShape: 'balanced',
        posture: 'heroic',
        skinColor: '#6F442E',
      },
      head: { headShape: 'diamond', cheekbone: 0.75, noseStyle: 'wide', earSize: 1.05, earTilt: 6 },
      eyes: { eyeStyle: 'expressive', expression: 'confident', mouthStyle: 'smirk', lipFullness: 0.78 },
      hair: { style: 'curly_afro', texture: 'coily', volume: 1.32, primaryColor: '#191414' },
      top: { style: 'tunic', fit: 0.56, sleeveLength: 0.55, pattern: 'chevron', primaryColor: '#D97706', secondaryColor: '#7C2D12', accentColor: '#FDE68A' },
      bottom: { style: 'joggers', length: 0.92, volume: 1.04, primaryColor: '#1F2937', secondaryColor: '#111827' },
      footwear: { style: 'sneakers', primaryColor: '#F59E0B', secondaryColor: '#1F2937', soleColor: '#F9FAFB' },
      accessories: { earrings: 'hoops', earringsColor: '#F5C451', eyewear: 'sunglasses', eyewearColor: '#18181B', neckwear: 'necklace', neckwearColor: '#F5C451', belt: 'sash', beltColor: '#991B1B' },
      shader: { activeShader: 'hand_painted', outlineEnabled: true },
    }),
  },
  {
    id: 'P09',
    name: 'P09 — Aventura Armadura + Katana + Asas',
    shortLabel: 'Armadura + Katana',
    description: 'Armadura torácica, cinto com coldre, luvas/braçadeiras, katana nas costas e chapéu/capacete.',
    targetModelingProfile: 'high-quality-stylized',
    exercisedRisks: ['acessórios rígidos nas costas', 'cinto sobre armadura', 'colisão ombro/braço em wave/run'],
    inspectionViews: ['threeQuarter', 'front', 'back', 'side'],
    inspectionClips: ['idle', 'run', 'wave'],
    config: buildPilotConfig('pilot-p09-armor-katana', {
      body: {
        gender: 'masculine',
        age: 'adult',
        height: 1.08,
        weight: 1.06,
        musculature: 0.72,
        bodyFat: 0.18,
        build: 0.68,
        shoulderWidth: 1.18,
        torsoShape: 'athletic',
        posture: 'heroic',
        skinColor: '#D8A784',
      },
      head: { headShape: 'diamond', jawAngle: 0.72, earStyle: 'pointed', earSize: 1.18 },
      eyes: { eyeStyle: 'determined', expression: 'angry', eyebrowStyle: 'angry' },
      hair: { style: 'ponytail', texture: 'straight', length: 1.22, primaryColor: '#2B2D42', tieColor: '#DC2626' },
      top: { style: 'armor_chest', fit: 0.58, sleeveLength: 0.72, primaryColor: '#475569', secondaryColor: '#1E293B', accentColor: '#D97706', materialMetalness: 0.7, materialRoughness: 0.35 },
      bottom: { style: 'pants', length: 0.96, volume: 1.02, primaryColor: '#1E293B', secondaryColor: '#0F172A' },
      footwear: { style: 'combat_boots', soleHeight: 1.15, primaryColor: '#1E293B', secondaryColor: '#475569', soleColor: '#0F172A' },
      accessories: { back: 'katana', backColor: '#991B1B', belt: 'holster_belt', beltColor: '#451A03', hands: 'bracers', handsColor: '#64748B', headwear: 'headband', headwearColor: '#B91C1C' },
      shader: { activeShader: 'standard', outlineEnabled: false },
    }),
  },
  {
    id: 'P10',
    name: 'P10 — Retro PS1 Rounded Low Poly',
    shortLabel: 'Retro PS1',
    description: 'Perfil rounded-low-poly com shader PS1, chapéu fedora, visor/óculos e trench coat.',
    targetModelingProfile: 'rounded-low-poly',
    exercisedRisks: ['leitura de silhueta em low-poly', 'distinção entre modo Clay e shader PS1', 'acessórios faciais'],
    inspectionViews: ['threeQuarter', 'front', 'side', 'face'],
    inspectionClips: ['idle', 'walk'],
    config: buildPilotConfig('pilot-p10-retro-ps1', {
      body: {
        gender: 'neutral',
        age: 'adult',
        height: 1.02,
        weight: 0.96,
        musculature: 0.38,
        bodyFat: 0.22,
        build: 0.45,
        torsoShape: 'balanced',
        posture: 'upright',
        skinColor: '#DFB195',
      },
      head: { headShape: 'square', noseStyle: 'pointed', earStyle: 'normal' },
      eyes: { eyeStyle: 'minimal', expression: 'confident', mouthStyle: 'smirk' },
      hair: { style: 'bob', texture: 'straight', bangs: 'blunt', primaryColor: '#1E1B24' },
      top: { style: 'coat', fit: 0.6, sleeveLength: 0.94, primaryColor: '#3B4252', secondaryColor: '#2E3440', accentColor: '#88C0D0' },
      bottom: { style: 'pants', length: 0.96, volume: 1.0, primaryColor: '#2E3440', secondaryColor: '#1F242D' },
      footwear: { style: 'boots', primaryColor: '#22262E', secondaryColor: '#14171D', soleColor: '#0E1014' },
      accessories: { headwear: 'fedora', headwearColor: '#2E3440', eyewear: 'visor', eyewearColor: '#38BDF8', neckwear: 'tie', neckwearColor: '#BF616A', belt: 'classic', beltColor: '#1F242D' },
      materials: { polyDensity: 0.72, textureResolution: 128, textureFilter: 'nearest' },
      shader: { activeShader: 'retro_ps1', outlineEnabled: false, ps1VertexSnap: 0.55, ps1Jitter: 0.0 },
    }),
  },
  {
    id: 'P11',
    name: 'P11 — Assimetria & Acessórios Complexos',
    shortLabel: 'Acessórios Complexos',
    description: 'Combinação exigente de monóculo, brincos ear_cuff, máscara facial, chapéu de mago e asas demoníacas.',
    targetModelingProfile: 'high-quality-stylized',
    exercisedRisks: ['sockets faciais assimétricos', 'sobreposição máscara + óculos/monóculo', 'orelha pontuda + ear_cuff'],
    inspectionViews: ['threeQuarter', 'face', 'side', 'back'],
    inspectionClips: ['idle', 'wave', 'jump'],
    config: buildPilotConfig('pilot-p11-complex-accessories', {
      body: {
        gender: 'neutral',
        age: 'adult',
        height: 1.05,
        weight: 0.92,
        musculature: 0.3,
        bodyFat: 0.2,
        build: 0.38,
        torsoShape: 'balanced',
        posture: 'heroic',
        skinColor: '#E2C3B3',
      },
      head: { headShape: 'diamond', faceWidth: 0.96, earStyle: 'pointed', earSize: 1.24, earTilt: 10, earForward: 0.35 },
      eyes: { eyeStyle: 'expressive', eyeColor: '#A855F7', expression: 'surprised' },
      hair: { style: 'long_curly', texture: 'curly', bangs: 'parted', length: 1.18, primaryColor: '#312E81', secondaryColor: '#A855F7', colorPattern: 'streaks', streakAmount: 0.45 },
      top: { style: 'vest', fit: 0.48, sleeveLength: 0.85, primaryColor: '#3B0764', secondaryColor: '#F3E8FF', accentColor: '#EAB308' },
      bottom: { style: 'pants', length: 0.96, volume: 1.02, primaryColor: '#1E1B4B', secondaryColor: '#0F172A' },
      footwear: { style: 'boots', primaryColor: '#2E1065', secondaryColor: '#1E1B4B', soleColor: '#09090B' },
      accessories: {
        headwear: 'wizard_hat',
        headwearColor: '#3B0764',
        eyewear: 'monocle',
        eyewearColor: '#EAB308',
        earrings: 'ear_cuff',
        earringsColor: '#FACC15',
        facewear: 'cyber_mask',
        facewearColor: '#1F2937',
        back: 'demon_wings',
        backColor: '#4C1D95',
        belt: 'chain_belt',
        beltColor: '#EAB308',
      },
      shader: { activeShader: 'hand_painted', outlineEnabled: true },
    }),
  },
  {
    id: 'P12',
    name: 'P12 — Compatibilidade Voxel Legado',
    shortLabel: 'Voxel Legado',
    description: 'Piloto de regressão do modo Voxel legado para garantir compatibilidade de receitas, rig e exportação.',
    targetModelingProfile: 'voxel-legacy',
    exercisedRisks: ['compatibilidade de receitas voxel', 'rig e exportação sem regressão', 'ausência de NaN'],
    inspectionViews: ['threeQuarter', 'front', 'back'],
    inspectionClips: ['idle', 'walk'],
    config: buildPilotConfig('pilot-p12-voxel-legacy', {
      artStyle: 'voxel',
      body: {
        gender: 'neutral',
        age: 'adult',
        height: 1.0,
        weight: 1.0,
        torsoShape: 'balanced',
        posture: 'upright',
        skinColor: '#E3B594',
      },
      head: { headShape: 'blocky', earStyle: 'normal' },
      eyes: { eyeStyle: 'pixel', expression: 'happy' },
      hair: { style: 'spiky', texture: 'straight', primaryColor: '#3B2820' },
      top: { style: 'hoodie', primaryColor: '#0F766E', secondaryColor: '#115E59', accentColor: '#5EEAD4' },
      bottom: { style: 'jeans', primaryColor: '#1E3A8A', secondaryColor: '#1E40AF' },
      footwear: { style: 'sneakers', primaryColor: '#F8FAFC', secondaryColor: '#0F766E', soleColor: '#CBD5E1' },
      accessories: { eyewear: 'square_glasses', eyewearColor: '#1E293B', back: 'backpack', backColor: '#B45309', belt: 'classic', beltColor: '#451A03' },
      shader: { activeShader: 'flat', outlineEnabled: false },
    }),
  },
];

export function getPilotCharacterById(id: PilotCharacterId): PilotCharacterSpec {
  const found = PILOT_CHARACTERS.find((pilot) => pilot.id === id);
  if (!found) {
    throw new Error(`Unknown pilot character id: ${id}`);
  }
  return found;
}

export function clonePilotConfig(id: PilotCharacterId): CharacterConfig {
  return structuredClone(getPilotCharacterById(id).config);
}
