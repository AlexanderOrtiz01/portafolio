import {
  doodleTexture,
  framedSketchTexture,
  glowTexture,
  signTexture,
} from './textures';
import {
  cloudTexture,
  groundTexture,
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
  mailboxTexture,
  stuccoTexture,
} from './building';
import { concreteTexture, flowersTexture, paverTexture, potTexture, shrubsTexture } from './garden';
import { ceilingTexture, doorFrameTexture, doorLeafTexture, floorTileTexture, runnerTexture } from './interior';
import { whiteboardTexture } from './meeting';
import { terminalTexture } from './office';
import { contactBookTexture } from './reception';
import { slideTexture } from './studio';
import { aboutScreenTexture, slateBrickTexture } from './terrace';
import { plaqueTexture, trophyBannerTexture } from './trophies';
import { codeScreenTexture, postitTexture } from './void';

/** Every texture the sketch world draws, by name, so the worker and the page can ask for them alike. */
export const GENERATORS = {
  floorTile: floorTileTexture,
  runner: runnerTexture,
  ceiling: ceilingTexture,
  doorLeaf: doorLeafTexture,
  doorFrame: doorFrameTexture,
  sign: signTexture,
  doodle: doodleTexture,
  framed: framedSketchTexture,
  glow: glowTexture,
  ground: groundTexture,
  tree: treeTexture,
  skyline: skylineTexture,
  cloud: cloudTexture,
  sun: sunTexture,
  terminal: terminalTexture,
  stucco: stuccoTexture,
  cladding: claddingTexture,
  glassDoor: glassDoorTexture,
  flatWindow: flatWindowTexture,
  ironRail: ironRailTexture,
  intercom: intercomTexture,
  mailbox: mailboxTexture,
  pot: potTexture,
  flowers: flowersTexture,
  shrubs: shrubsTexture,
  paver: paverTexture,
  concrete: concreteTexture,
  whiteboard: whiteboardTexture,
  contactBook: contactBookTexture,
  aboutScreen: aboutScreenTexture,
  slateBrick: slateBrickTexture,
  plaque: plaqueTexture,
  trophyBanner: trophyBannerTexture,
  slide: slideTexture,
  postit: postitTexture,
  codeScreen: codeScreenTexture,
} as const;

export type GenName = keyof typeof GENERATORS;
export type GenArgs<N extends GenName> = Parameters<(typeof GENERATORS)[N]>;
