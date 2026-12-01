import * as THREE from 'three';

export interface MaterialSpec {
  color: string;
  map?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  roughness?: number;
  metalness?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flatShading?: boolean;
  isGlass?: boolean;
  isSkin?: boolean;
  isHair?: boolean;
  vertexColors?: boolean;
  alphaTest?: number;
}

export interface SceneLightState {
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  fillSkyColor: THREE.Color;
  fillGroundColor: THREE.Color;
  rimColor: THREE.Color;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  keyIntensity: number;
  ambientIntensity: number;
}

export const DEFAULT_SCENE_LIGHT_STATE: SceneLightState = {
  keyDir: new THREE.Vector3(2.8, 4.6, 3.4).normalize(),
  keyColor: new THREE.Color(0xfff4e4),
  fillSkyColor: new THREE.Color(0xdce8ff),
  fillGroundColor: new THREE.Color(0x7c746b),
  rimColor: new THREE.Color(0xc2dcff),
  fogColor: new THREE.Color(0xeef1f5),
  fogNear: 4.5,
  fogFar: 13.0,
  keyIntensity: 1.55,
  ambientIntensity: 0.72,
};
