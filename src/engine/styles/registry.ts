import { ArtStyleId } from '../../types/character';
import { highpolyStyle } from './highpoly';
import { StyleModule } from './types';
import { voxelStyle } from './voxel';

/**
 * Exhaustive over ArtStyleId: adding a style id to the type forces a module
 * entry here at compile time.
 */
const STYLE_MODULES: Record<ArtStyleId, StyleModule> = {
  highpoly: highpolyStyle,
  voxel: voxelStyle,
};

export function getStyleModule(id: ArtStyleId): StyleModule {
  return STYLE_MODULES[id];
}

export function listStyleModules(): StyleModule[] {
  return Object.values(STYLE_MODULES);
}
