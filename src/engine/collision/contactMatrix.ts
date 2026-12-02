import * as THREE from 'three';

export type ContactPolicy =
  | 'forbidden'
  | 'touch'
  | 'embedded-anchor'
  | 'covered'
  | 'ignored';

export type DeformationPolicy =
  | 'rigid'
  | 'conform-static'
  | 'dynamic-cloth'
  | 'dynamic-strand';

export type CollisionParticipantCategory =
  | 'anatomy'
  | 'head'
  | 'hair'
  | 'top'
  | 'bottom'
  | 'dress'
  | 'footwear'
  | 'eyewear'
  | 'earrings'
  | 'belt'
  | 'back'
  | 'cape'
  | 'headwear'
  | 'neckwear'
  | 'facewear'
  | 'hands';

export interface ContactRule {
  readonly pair: readonly [CollisionParticipantCategory, CollisionParticipantCategory];
  readonly policy: ContactPolicy;
  readonly minClearanceMm: number;
  readonly maxAllowedPenetrationMm: number;
  readonly deformationPolicy: DeformationPolicy;
  readonly description: string;
}

/**
 * Canonical Contact Policy Matrix (Spec Phase R4).
 * Separates contact semantics (data) from collision solver behavior:
 * - `forbidden`: penetration is always a defect (e.g. skin through shirt/skirt/dress/cape)
 * - `touch`: flush seating expected within millimeter clearance tolerance (e.g. belt, eyewear bridge)
 * - `embedded-anchor`: intentional shallow piercing/insertion at socket anchor (e.g. earring post)
 * - `covered`: covered interior layer allowed underneath outer garment
 * - `ignored`: non-interacting pair
 */
export const CONTACT_POLICY_MATRIX: readonly ContactRule[] = [
  {
    pair: ['anatomy', 'top'],
    policy: 'forbidden',
    minClearanceMm: 3.0,
    maxAllowedPenetrationMm: 1.5,
    deformationPolicy: 'conform-static',
    description: 'Tronco e braços não devem atravessar vestuário superior.',
  },
  {
    pair: ['anatomy', 'bottom'],
    policy: 'forbidden',
    minClearanceMm: 3.0,
    maxAllowedPenetrationMm: 1.5,
    deformationPolicy: 'conform-static',
    description: 'Pelve e pernas não devem atravessar calças, shorts ou saias.',
  },
  {
    pair: ['anatomy', 'dress'],
    policy: 'forbidden',
    minClearanceMm: 4.0,
    maxAllowedPenetrationMm: 1.5,
    deformationPolicy: 'dynamic-cloth',
    description: 'Vestido inteiro deve manter folga no tronco e em movimento nas pernas.',
  },
  {
    pair: ['anatomy', 'cape'],
    policy: 'forbidden',
    minClearanceMm: 5.0,
    maxAllowedPenetrationMm: 1.5,
    deformationPolicy: 'dynamic-cloth',
    description: 'Capa não deve atravessar costas, ombros ou pernas em animação.',
  },
  {
    pair: ['anatomy', 'belt'],
    policy: 'touch',
    minClearanceMm: 2.0,
    maxAllowedPenetrationMm: 1.2,
    deformationPolicy: 'conform-static',
    description: 'Cinto deve apoiar-se sobre a camada mais externa da cintura sem afundar ou flutuar.',
  },
  {
    pair: ['anatomy', 'eyewear'],
    policy: 'touch',
    minClearanceMm: 1.5,
    maxAllowedPenetrationMm: 1.0,
    deformationPolicy: 'rigid',
    description: 'Óculos devem manter lentes rígidas apoiadas na ponte nasal e hastes sobre as orelhas.',
  },
  {
    pair: ['anatomy', 'earrings'],
    policy: 'embedded-anchor',
    minClearanceMm: 0.0,
    maxAllowedPenetrationMm: 4.0,
    deformationPolicy: 'rigid',
    description: 'Pino de brinco ancora-se no lóbulo sem deslocamento artificial.',
  },
  {
    pair: ['anatomy', 'back'],
    policy: 'touch',
    minClearanceMm: 2.0,
    maxAllowedPenetrationMm: 2.0,
    deformationPolicy: 'rigid',
    description: 'Mochila, aljava, katana e asas apoiam-se nas costas e alças sem penetrar o torso.',
  },
  {
    pair: ['anatomy', 'hair'],
    policy: 'forbidden',
    minClearanceMm: 1.5,
    maxAllowedPenetrationMm: 2.5,
    deformationPolicy: 'dynamic-strand',
    description: 'Mechas de cabelo devem respeitar a folga do crânio, rosto, pescoço e ombros.',
  },
  {
    pair: ['anatomy', 'footwear'],
    policy: 'covered',
    minClearanceMm: 1.0,
    maxAllowedPenetrationMm: 2.0,
    deformationPolicy: 'rigid',
    description: 'Calçados envolvem tornozelo e pé com folga limpa.',
  },
  {
    pair: ['anatomy', 'hands'],
    policy: 'covered',
    minClearanceMm: 1.0,
    maxAllowedPenetrationMm: 2.0,
    deformationPolicy: 'conform-static',
    description: 'Luvas, braceletes e braçadeiras acompanham antebraço e mão.',
  },
  {
    pair: ['anatomy', 'headwear'],
    policy: 'touch',
    minClearanceMm: 2.0,
    maxAllowedPenetrationMm: 2.0,
    deformationPolicy: 'rigid',
    description: 'Chapéus, capacetes e fones encaixam no crânio/orelhas sem atravessar.',
  },
  {
    pair: ['anatomy', 'neckwear'],
    policy: 'touch',
    minClearanceMm: 2.0,
    maxAllowedPenetrationMm: 2.0,
    deformationPolicy: 'conform-static',
    description: 'Cachecóis, colares e gravatas envolvem pescoço e peito sem penetração.',
  },
  {
    pair: ['anatomy', 'facewear'],
    policy: 'touch',
    minClearanceMm: 1.5,
    maxAllowedPenetrationMm: 1.5,
    deformationPolicy: 'rigid',
    description: 'Máscaras acompanham o rosto sem enterrar nariz ou queixo.',
  },
];

const DEFAULT_IGNORED_RULE: ContactRule = {
  pair: ['anatomy', 'anatomy'],
  policy: 'ignored',
  minClearanceMm: 0,
  maxAllowedPenetrationMm: 999,
  deformationPolicy: 'rigid',
  description: 'Par sem regra de contato ativa.',
};

export function resolveContactRule(
  a: CollisionParticipantCategory,
  b: CollisionParticipantCategory
): ContactRule {
  for (const rule of CONTACT_POLICY_MATRIX) {
    if (
      (rule.pair[0] === a && rule.pair[1] === b) ||
      (rule.pair[0] === b && rule.pair[1] === a)
    ) {
      return rule;
    }
  }
  return DEFAULT_IGNORED_RULE;
}

export function classifyMeshParticipantCategory(
  object: THREE.Object3D
): CollisionParticipantCategory {
  let slot: string | undefined;
  let accessoryPart: string | undefined;
  let current: THREE.Object3D | null = object;
  while (current) {
    if (!slot && typeof current.userData.moduleSlot === 'string') {
      slot = current.userData.moduleSlot;
    }
    if (!accessoryPart && typeof current.userData.accessoryPart === 'string') {
      accessoryPart = current.userData.accessoryPart;
    }
    current = current.parent;
  }

  const name = object.name || '';
  if (name.includes('Cape')) return 'cape';
  if (name.includes('Dress')) return 'dress';

  if (slot === 'body') return 'anatomy';
  if (slot === 'head') return 'head';
  if (slot === 'hair') return 'hair';
  if (slot === 'top') return 'top';
  if (slot === 'bottom') return 'bottom';
  if (slot === 'footwear') return 'footwear';

  if (slot === 'accessories') {
    if (accessoryPart === 'eyewear') return 'eyewear';
    if (accessoryPart === 'earrings') return 'earrings';
    if (accessoryPart === 'belt') return 'belt';
    if (accessoryPart === 'back' || accessoryPart === 'satchel-bag') return 'back';
    if (accessoryPart === 'headwear') return 'headwear';
    if (accessoryPart === 'neckwear') return 'neckwear';
    if (accessoryPart === 'facewear') return 'facewear';
    if (accessoryPart === 'hands') return 'hands';
  }
  return 'anatomy';
}
