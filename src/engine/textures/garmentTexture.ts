import * as THREE from 'three';
import {
  ArtStyleId,
  BottomClothingParams,
  TopClothingParams,
} from '../../types/character';
import { createFabricTexture } from './fabric';

/**
 * Garment fabric texture entry point.
 *
 * The builders hand over the whole garment section instead of a loose bag of
 * fields so the texture pipeline can own pattern scale and decal layers without
 * every call site growing new parameters. `createFabricTexture` stays the
 * low-level painter; this module is the contract the clothing builders use.
 */
export type GarmentClothParams = TopClothingParams | BottomClothingParams;

export function isTopGarment(params: GarmentClothParams): params is TopClothingParams {
  return 'accentColor' in params;
}

export interface GarmentTextureParams {
  garment: GarmentClothParams;
  artStyle: ArtStyleId;
  resolution: 64 | 128 | 256 | 512;
  filter: 'nearest' | 'linear';
  seamDetail: boolean;
  handPainted: number;
}

/** Fabric colour used as the second pattern tone; bottoms reuse their bar colour. */
function resolveSecondary(garment: GarmentClothParams): string {
  return garment.secondaryColor;
}

/** Fabric colour used as the pattern accent; bottoms have no accent of their own. */
function resolveAccent(garment: GarmentClothParams): string {
  return isTopGarment(garment) ? garment.accentColor : garment.primaryColor;
}

export function createGarmentTexture(params: GarmentTextureParams): THREE.Texture {
  const { garment, artStyle, resolution, filter, seamDetail, handPainted } = params;

  return createFabricTexture({
    pattern: garment.pattern,
    primaryColor: garment.primaryColor,
    secondaryColor: resolveSecondary(garment),
    accentColor: resolveAccent(garment),
    patternScale: garment.patternScale,
    decals: garment.decals,
    artStyle,
    resolution,
    filter,
    seamDetail,
    handPainted,
  });
}
