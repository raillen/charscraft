import { ShaderId } from '../../types/character';

export function shaderIdToMode(id: ShaderId): number {
  switch (id) {
    case 'cel':
      return 2;
    case 'pixelart':
      return 4;
    case 'retro_ps1':
      return 5;
    case 'hand_painted':
      return 7;
    case 'flat':
      return 11;
    default:
      return 0;
  }
}
