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
  cloudTexture,
  groundTexture,
  railingTexture,
  skylineTexture,
  sunTexture,
  treeTexture,
} from './outdoor';
import {
  claddingTexture,
  flatWindowTexture,
  glassDoorTexture,
  intercomTexture,
  ironRailTexture,
  stuccoTexture,
} from './building';
import { concreteTexture, flowersTexture, paverTexture, potTexture, shrubsTexture } from './garden';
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
  tree: treeTexture,
  railing: railingTexture,
  skyline: skylineTexture,
  cloud: cloudTexture,
  sun: sunTexture,
  officeWall: officeWallTexture,
  terminal: terminalTexture,
  prop: officePropTexture,
  stucco: stuccoTexture,
  cladding: claddingTexture,
  glassDoor: glassDoorTexture,
  flatWindow: flatWindowTexture,
  ironRail: ironRailTexture,
  intercom: intercomTexture,
  pot: potTexture,
  flowers: flowersTexture,
  shrubs: shrubsTexture,
  paver: paverTexture,
  concrete: concreteTexture,
} as const;

export type GenName = keyof typeof GENERATORS;
export type GenArgs<N extends GenName> = Parameters<(typeof GENERATORS)[N]>;
