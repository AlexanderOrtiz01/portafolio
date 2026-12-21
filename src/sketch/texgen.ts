import {
  brickTexture,
  ceilingTexture,
  doodleTexture,
  doorFrameTexture,
  doorTexture,
  floorTexture,
  framedSketchTexture,
  glowTexture,
  signTexture,
} from './textures';
import {
  bushTexture,
  cloudTexture,
  groundTexture,
  pathTexture,
  railingTexture,
  skylineTexture,
  sunTexture,
  treeTexture,
  windowTexture,
} from './outdoor';
import { officePropTexture, officeWallTexture, terminalTexture } from './office';

/** Every texture the sketch world draws, by name, so the worker and the page can ask for them alike. */
export const GENERATORS = {
  brick: brickTexture,
  floor: floorTexture,
  ceiling: ceilingTexture,
  door: doorTexture,
  doorFrame: doorFrameTexture,
  sign: signTexture,
  doodle: doodleTexture,
  framed: framedSketchTexture,
  glow: glowTexture,
  ground: groundTexture,
  path: pathTexture,
  window: windowTexture,
  tree: treeTexture,
  bush: bushTexture,
  railing: railingTexture,
  skyline: skylineTexture,
  cloud: cloudTexture,
  sun: sunTexture,
  officeWall: officeWallTexture,
  terminal: terminalTexture,
  prop: officePropTexture,
} as const;

export type GenName = keyof typeof GENERATORS;
export type GenArgs<N extends GenName> = Parameters<(typeof GENERATORS)[N]>;
