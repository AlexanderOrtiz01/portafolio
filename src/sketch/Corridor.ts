import * as THREE from 'three';
import { buildMeetingRoom } from './meeting';
import { mergeStill } from './merge';
import { buildReception, type BookInfo } from './reception';
import { buildStudio, type SlideInfo } from './studio';
import { buildTrophies, trophyX, TROPHY_Z, type TrophyInfo, type TrophyParts } from './trophies';
import { buildVoid, VOID_STOP } from './void';
import { buildTerrace, type AboutScreen } from './terrace';
import { PAPER, type SketchKind } from './textures';
import { TextureFactory } from './texfactory';

export type RoomId = 'about' | 'projects' | 'skills' | 'education' | 'contact';
export interface DoorDef {
  id: RoomId;
  label: string;
}
export interface CorridorCallbacks {
  onEnter(id: RoomId): void;
  onHover?(id: RoomId | null): void;
  onProgress?(t: number): void;
  /** The camera went into (true) or came back out of (false) the office at the end of the corridor. */
  onOffice?(inside: boolean): void;
  /** The camera set off for a door. */
  onWalk?(): void;
  /** The next door ahead in the corridor changed; null outside and past the last one. */
  onNear?(id: RoomId | null): void;
  /** A trophy of the education room was clicked. */
  onTrophy?(index: number): void;
}
export interface CorridorOptions {
  /** Main line of the sign over the front door. */
  name?: string;
  /** Smaller line under the name. */
  entrance?: string;
  /** Names on the whiteboard of the projects room. */
  projects?: string[];
  /** What the laptop on the about room's balcony shows from afar. */
  about?: AboutScreen;
  /** The first slide on the TV of the skills room. */
  slide?: SlideInfo;
  /** The trophies of the education room, and the sign over them. */
  trophies?: TrophyInfo[];
  trophiesTitle?: string;
  /** The open book on the reception's counter. */
  book?: BookInfo;
  /** What the post-it on the desk in the void says. */
  note?: string;
  /** Never build the inside on its own (capturing the poster, which only shows the street). */
  streetOnly?: boolean;
}

/* corridor dimensions, in metres */
const W = 4;
const H = 3.2;
const EYE = 1.6;
const DOOR_W = 1.15;
const DOOR_H = 2.25;
const FIRST_DOOR = -4;
const SPACING = 4.5;
const START_Z = 2.5;
const BACK_Z = 4.5;
const OPEN_ANGLE = 1.3;
/** How far the end door's opening stands in front of the end wall. */
const END_GAP = 0.006;
const SKETCHES: SketchKind[] = ['code', 'bug', 'laptop', 'mountains'];

/* the street in front of the building */
const OUT_Z = 14.5;
const FACADE_W = 17;
/** Ground floor height, height of each floor above, and the whole front. */
const GROUND_H = 3.5;
const FLOOR_H = 2.8;
const FACADE_H = GROUND_H + FLOOR_H * 2 + 0.3;
const ENT_W = 2;
const ENT_H = 2.55;
/** The front doors swing open while the camera walks from ENT_FAR to ENT_NEAR. */
const ENT_FAR = 8.6;
const ENT_NEAR = 6;

/* the room behind every door */
const BAL_CAM_Z = 2.2;
/** The room's back wall, where every corridor doorway lands. */
const BAL_DOOR_Z = 3.2;
/** How close to the doorway plane the camera gets before it is moved into the other scene. */
const CROSS = 0.08;

/* the laptop on the about room's balcony: the camera ends in front of it and the page is laid over its
   display, so these numbers go with the size of .sk-page there (sketch.css) */
const LAPTOP_EYE = 0.95;
const LAPTOP_CAM_Z = 0.947;
/** Screens too narrow or low for that keep the page beside the view. */
const LAPTOP_VIEW = '(min-aspect-ratio: 7/5) and (min-height: 480px)';

/* the TV of the skills room, straight ahead: its 2.4 x 1.35 m display fills 72% of the view's height */
const TV_VIEW = LAPTOP_VIEW;
const TV_CAM_Z = -1.34;

/* the book on the reception's counter leans back 35°; its 0.60 x 0.40 m spread fills 74% of the view's height */
const BOOK_VIEW = LAPTOP_VIEW;
const BOOK_CAM = new THREE.Vector3(0, 1.438, -0.2315);
const BOOK_PITCH = (-35 * Math.PI) / 180;

/* the whiteboard of the projects room, the same way: the walk goes round the table's left end and stops
   where the board's white area fills 72% of the view's height */
const BOARD_VIEW = '(min-aspect-ratio: 8/5) and (min-height: 480px)';
const BOARD_X = -2.8;
const BOARD_Z = -3.34;
const BOARD_WALK = new THREE.CubicBezierCurve3(
  new THREE.Vector3(0, EYE, BAL_CAM_Z),
  new THREE.Vector3(-3.6, EYE, 1.5),
  new THREE.Vector3(-4.1, EYE, -0.6),
  new THREE.Vector3(BOARD_X, 1.966, -1.4635),
);

/** Height of the slate cladding along the foot of the inside walls. */
const WAINSCOT_H = 1;
/** Warms the facade's grey render under the inside lights. */
const PLASTER = 0xfffdf8;
/** Paint of each flat's door: softened versions of the colours the menu gives the sections. */
const DOOR_PAINT: Record<RoomId, number> = {
  about: 0x86a9d6,
  projects: 0xe39584,
  skills: 0x7cc0b4,
  education: 0xb39ad3,
  contact: 0x9fc494,
};
const OFFICE_PAINT = 0xf7dfae;
const doorSide = (index: number): -1 | 1 => (index % 2 === 0 ? -1 : 1);
const doorZ = (index: number) => FIRST_DOOR - index * SPACING;

/** Most pixels drawn per frame. */
const MAX_PIXELS = 5e6;
/** Background work per frame, in ms; a piece that has begun is finished. */
const SLICE_MS = 5;
/** How long the camera waits in front of a door for a room that is not ready yet, before it opens it anyway. */
const DOOR_WAIT = 4;

/** The page shows the scene after this many ms even if it is not complete (see SketchApp). */
const LOADER_WAIT = 7500;

/* fingers: how far a press may wander and still be a tap, how far around it a door is looked for, and
   how long a flick keeps going (all in px or ms) */
const TAP_SLOP = 12;
const TAP_REACH = 26;
const FLICK_MS = 280;
/** Metres walked by a swipe over the whole height of the screen, and the least per pixel. */
const SWIPE_WALK = 13;
const DRAG_WALK = 0.015;
/** How far a sideways swipe turns the head, on the street and in the corridor. */
const GLANCE_OUT = 0.3;
const GLANCE_IN = 1.25;
/** Most the camera turns by itself towards the next door on a narrow screen. */
const LEAN = 0.42;
/** Closer than this a door ahead is out of view at the side, and the next one counts. */
const DOOR_PAST = 1.5;

type Mode = 'idle' | 'walking' | 'opening' | 'inside' | 'exiting';

interface Door {
  def: DoorDef;
  index: number;
  side: -1 | 1;
  z: number;
  baseRot: number;
  pivot: THREE.Object3D;
  mat: THREE.MeshBasicMaterial;
  paint: THREE.Color;
  signMat: THREE.MeshBasicMaterial;
  signPivot: THREE.Object3D;
  hover: number;
  open: number;
  /** Corridor space → room space, through this doorway. */
  toRoom: THREE.Matrix4;
  fromRoom: THREE.Matrix4;
  /** x of the doorway plane in the corridor. */
  doorX: number;
}

/** A scene of its own, built and put on the GPU in the background before it is first shown. */
interface Room {
  id: RoomId | 'office';
  scene: THREE.Scene;
  /** Where in the corridor it is entered. */
  z: number;
  /** Drawn, uploaded and compiled: showing it costs nothing but drawing it. */
  warm: boolean;
  /** Set once it is being prepared. */
  warming: Promise<void> | null;
}

interface Tween {
  start: number;
  dur: number;
  fn: (k: number) => void;
  ease: (t: number) => number;
  resolve: () => void;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** From -1..1 to pixels, kept on screen. */
const onScreen = (v: number, size: number) => clamp((v * 0.5 + 0.5) * size, 0, size);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** A door's paint, warmed a little while the pointer is on it. */
const warm = (out: THREE.Color, paint: THREE.Color, hover: number) =>
  out.setRGB(paint.r, paint.g * (1 - 0.05 * hover), paint.b * (1 - 0.13 * hover));

/** A hand-drawn corridor of doors. Walk with wheel, drag or arrows; click a door to go in. */
export class Corridor {
  private readonly host: HTMLElement;
  private readonly cb: CorridorCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly textures = new TextureFactory((t) => this.queueUpload(t));
  /** Drawings waiting to be uploaded to the GPU, one per task. */
  private uploadQueue: THREE.Texture[] = [];
  private uploading = false;
  private readonly sent = new WeakSet<THREE.Source>();
  /** Every render uses one clipping plane, so every scene shares the same shader variants. */
  private readonly noClip = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e5)];
  private texTimer = 0;
  /** The steps that build the corridor, until all are done. */
  private interiorSteps: Generator<void> | null = null;
  private interior = false;
  /** Street and corridor are on the GPU: from here on the work goes in slices, one per frame. */
  private loaded = false;
  private readonly rooms: Room[] = [];
  /** Work waiting for its turn, one piece per frame once loaded. */
  private slices: (() => void)[] = [];
  private frameNo = 0;
  private working = false;
  private workUntil = 0;
  /** The room behind the door the camera is walking to. */
  private wanted: Room | null = null;
  /** Everything inside the front doors; not drawn while they are shut. */
  private readonly inside = new THREE.Group();
  /** A camera and a one-pixel target for drawing things once, unseen, so they are on the GPU. */
  private readonly warmCam = new THREE.PerspectiveCamera();
  private readonly warmRT = new THREE.WebGLRenderTarget(1, 1);
  private busy = false;
  private readonly maxRatio: number;
  private readonly streetOnly: boolean;
  private readonly born = performance.now();
  private readonly corner = new THREE.Vector4();
  private readonly step = new THREE.Vector3();
  private doorDefs: DoorDef[];
  private readonly endZ: number;
  /** Set when something changed and the next frame must be drawn. */
  private needsRender = true;
  /** Set when the pointer moved, so hover is picked again. */
  private pointerMoved = false;
  /** The reception behind the contact door. */
  private readonly reception = new THREE.Scene();
  private bookPages: THREE.MeshBasicMaterial | null = null;
  private book: BookInfo;
  /** The meeting room behind the projects door. */
  private readonly meeting = new THREE.Scene();
  private meetingBoard: THREE.MeshBasicMaterial | null = null;
  private projects: string[];
  /** The balcony with a laptop on a table behind the about door. */
  private readonly terrace = new THREE.Scene();
  private laptopScreen: THREE.MeshBasicMaterial | null = null;
  private about: AboutScreen;
  /** What the camera stands right in front of, with the page laid over it: there it must not sway. */
  private closeTo: 'laptop' | 'board' | 'tv' | 'trophy' | 'book' | null = null;
  /** The trophy room behind the education door. */
  private readonly trophyRoom = new THREE.Scene();
  private trophyParts: TrophyParts | null = null;
  private trophies: TrophyInfo[];
  private trophiesTitle: string;
  /** Changes whenever the camera is sent somewhere else, so an older glide between trophies stops. */
  private trophyMove = 0;
  /** The presentation room behind the skills door. */
  private readonly studio = new THREE.Scene();
  private tvScreen: THREE.MeshBasicMaterial | null = null;
  private slide: SlideInfo;
  /** A door asked for while the camera was still backing out of another room. */
  private nextDoor: RoomId | null = null;
  private active: THREE.Scene = this.scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly entranceLeaves: THREE.Object3D[] = [];
  private entranceSignMat: THREE.MeshBasicMaterial | null = null;
  private readonly entranceName: string;
  private entranceLabel: string;
  /** Resolves once street and corridor are drawn, on the GPU and rendered once (the street alone with streetOnly); the rooms follow in the background. */
  readonly ready: Promise<unknown>;
  private entranceOpen = 0;
  private hoverEntrance = false;

  /* the doorway portal: the room rendered from where the camera would stand behind the door */
  private readonly portalRT: THREE.WebGLRenderTarget;
  private readonly portalMat: THREE.ShaderMaterial;
  private readonly portalCam = new THREE.PerspectiveCamera();
  private readonly portalClip = [new THREE.Plane(new THREE.Vector3(0, 0, -1), BAL_DOOR_Z - 0.005)];
  /** Clips nothing, but keeps the number of planes, and with it the shaders, the same. */
  private readonly openClip = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e4)];
  private readonly bufSize = new THREE.Vector2(1, 1);
  private readonly canvas: HTMLCanvasElement;
  private readonly doors: Door[] = [];
  private readonly pickables: THREE.Object3D[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly flashMat: THREE.MeshBasicMaterial;
  private readonly flash: THREE.Mesh;
  private readonly reduced: boolean;
  private readonly ro: ResizeObserver;

  private mode: Mode = 'idle';
  private current: Door | null = null;
  private hovered: Door | null = null;
  /** The office behind the door at the end of the corridor, built on first visit. */
  private readonly office = new THREE.Scene();
  private officeIn = false;
  /** The void behind the end door: it never stops drifting while it can be seen. */
  private voidParts: ReturnType<typeof buildVoid> | null = null;
  /** Where the visitor has turned to in the void: all the way round, and most of the way up and down. */
  private readonly gaze = { yaw: 0, pitch: VOID_STOP.pitch };
  private note: string;
  /** Corridor space → void space, through the end door. */
  private readonly toVoid = new THREE.Matrix4();
  private hoverOffice = false;
  private endPivot: THREE.Object3D | null = null;
  private endMat: THREE.MeshBasicMaterial | null = null;
  private endOpen = 0;
  private endGlow: THREE.Object3D | null = null;
  private endHover = 0;
  private readonly officePaint = new THREE.Color(OFFICE_PAINT);
  /** Potted box trees in the corridor, flat drawings that turn with the camera. */
  private readonly pots: THREE.Mesh[] = [];
  private tweens: Tween[] = [];
  private seq = 0;
  private raf = 0;
  private last = 0;
  private disposed = false;

  private z = OUT_Z;
  private targetZ = OUT_Z;
  private readonly zMin: number;
  private readonly zMax = OUT_Z;
  private walked = 0;
  private yaw = 0;
  private pitch = 0;
  private lastProgress = -1;

  private readonly ndc = new THREE.Vector2(0, 0);
  private pointerInside = false;
  private dragging = false;
  private dragX = 0;
  private dragY = 0;
  private dragDist = 0;
  /** The finger or button being followed; others are ignored meanwhile. */
  private pointerId: number | null = null;
  /** The drag comes from a finger or a pen, not from a mouse. */
  private touching = false;
  /** This press only stops the glide, or has a second finger: letting go opens nothing. */
  private noTap = false;
  /** What was left of the glide the finger stopped; a swipe the same way takes it up again. */
  private rest = 0;
  /** What a finger's drag does, settled by its first few pixels. */
  private axis: 'walk' | 'look' | null = null;
  /** Speed of the finger up or down the screen, px/ms, and when it last moved. */
  private flick = 0;
  private flickAt = 0;
  /** How far the visitor has turned their head with a sideways swipe; walking on undoes it. */
  private glance = 0;
  private near: Door | null = null;
  private downX = 0;
  private downY = 0;

  constructor(host: HTMLElement, doors: DoorDef[], cb: CorridorCallbacks, opts: CorridorOptions = {}) {
    this.host = host;
    this.cb = cb;
    this.streetOnly = opts.streetOnly === true;
    this.entranceName = opts.name ?? 'Edwin Villalta';
    this.entranceLabel = opts.entrance ?? 'Portfolio';
    this.projects = opts.projects ?? [];
    this.trophies = opts.trophies ?? [];
    this.trophiesTitle = opts.trophiesTitle ?? '';
    this.note = opts.note ?? '';
    this.book = opts.book ?? { title: '', lines: [] };
    this.slide = opts.slide ?? { kicker: '', title: '', items: [] };
    this.about = opts.about ?? { name: this.entranceName, role: '', lines: [] };
    this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      // No powerPreference: 'high-performance' leaves the canvas blank under ANGLE on Linux (see scene/Stage.ts).
      // On dense screens MSAA buys little and costs a lot; skip it there.
      // Like the book (scene/Stage.ts): without real GPU acceleration the 3D would crawl, so the
      // context is refused and the page shows the flat doors instead. `?3d` forces it anyway.
      const force = new URLSearchParams(location.search).has('3d');
      renderer = new THREE.WebGLRenderer({
        antialias: (window.devicePixelRatio || 1) < 1.5,
        failIfMajorPerformanceCaveat: !force,
      });
    } catch {
      throw new Error('WebGL unavailable');
    }
    if (!renderer.getContext()) throw new Error('WebGL unavailable');
    this.renderer = renderer;
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    // A software renderer (no GPU) or a low-memory device gets half-size textures and fewer pixels.
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    const software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu);
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    // some browsers (Brave) report less memory than there is, at random, so only very little counts
    const lowPower = software || memory <= 2;
    this.textures.setScale(lowPower || coarse ? 0.5 : 1);
    this.maxRatio = Math.min(window.devicePixelRatio || 1, software ? 1 : coarse || lowPower ? 1.5 : 2);
    renderer.setClearColor(PAPER);
    this.textures.setAnisotropy(software ? 1 : renderer.capabilities.getMaxAnisotropy());

    this.canvas = renderer.domElement;
    this.canvas.className = 'sketch-canvas';
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    this.canvas.setAttribute('tabindex', '0');
    host.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.05, 80);
    this.camera.position.set(0, EYE, OUT_Z);
    this.scene.add(this.camera);
    this.scene.background = new THREE.Color(PAPER);

    const lastZ = FIRST_DOOR - (Math.max(1, doors.length) - 1) * SPACING;
    this.zMin = lastZ - 1.5;
    const endZ = lastZ - 5;
    this.scene.fog = new THREE.Fog(PAPER, 9, Math.abs(endZ - START_Z) + 2);

    this.portalRT = new THREE.WebGLRenderTarget(1, 1, { samples: 0, depthBuffer: true });
    this.portalRT.texture.colorSpace = THREE.SRGBColorSpace;
    this.portalRT.scissorTest = true;
    this.portalMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.portalRT.texture },
        uResolution: { value: this.bufSize },
        uReady: { value: 0 },
        uPaper: { value: new THREE.Color(PAPER) },
      },
      vertexShader: /* glsl */ `
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec2 uResolution;
        uniform float uReady;
        uniform vec3 uPaper;
        void main() {
          vec3 col = uReady > 0.5 ? texture2D(uMap, gl_FragCoord.xy / uResolution).rgb : uPaper;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
      fog: false,
    });
    this.portalCam.matrixAutoUpdate = false;
    this.portalCam.matrixWorldAutoUpdate = false;

    // Only the street is built now: it is all the first view shows.
    this.doorDefs = doors.slice();
    this.endZ = endZ;
    this.buildFacade();
    this.scene.add(this.inside);
    this.warmCam.layers.set(1);
    // the clipping state is part of every shader variant, and only a render sets it
    renderer.clippingPlanes = this.noClip;
    renderer.setRenderTarget(this.warmRT);
    renderer.render(new THREE.Scene(), this.warmCam);
    renderer.setRenderTarget(null);
    // the street's drawings are asked for first, the inside's right behind them
    this.ready = opts.streetOnly ? this.drawnIn(this.scene) : this.nextTurn().then(() => this.prepareInterior());

    // white flash glued to the camera
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xfffdf8,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.flashMat);
    this.flash.position.z = -0.2;
    this.flash.renderOrder = 999;
    this.flash.visible = false;
    this.camera.add(this.flash);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();

    this.canvas.addEventListener('wheel', this.onWheel, { passive: true });
    this.canvas.addEventListener('pointerdown', this.onDown);
    this.canvas.addEventListener('pointermove', this.onMove);
    this.canvas.addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('pointercancel', this.onCancel);
    this.canvas.addEventListener('pointerleave', this.onLeave);
    window.addEventListener('keydown', this.onKey);
    document.addEventListener('visibilitychange', this.onVisibility);

    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /* ------------------------------------------------------------- public API */

  setLabels(doors: DoorDef[], projects = this.projects, about = this.about, slide = this.slide, book = this.book): void {
    const label = (list: DoorDef[]) => list.find((d) => d.id === 'projects')?.label ?? '';
    const sameBoard = label(doors) === label(this.doorDefs) && projects.join() === this.projects.join();
    this.doorDefs = doors.slice();
    this.projects = projects;
    const sameScreen = JSON.stringify(about) === JSON.stringify(this.about);
    this.about = about;
    const sameSlide = JSON.stringify(slide) === JSON.stringify(this.slide);
    this.slide = slide;
    const sameBook = JSON.stringify(book) === JSON.stringify(this.book);
    this.book = book;
    if (this.bookPages && !sameBook) this.swapMap(this.bookPages, this.tex('contactBook', book));
    if (this.tvScreen && !sameSlide) this.swapMap(this.tvScreen, this.tex('slide', slide));
    if (this.laptopScreen && !sameScreen) this.swapMap(this.laptopScreen, this.tex('aboutScreen', about));
    if (this.meetingBoard && !sameBoard) this.swapMap(this.meetingBoard, this.tex('whiteboard', label(doors), projects));
    for (const def of doors) {
      const d = this.doors.find((x) => x.def.id === def.id);
      if (!d) continue;
      d.def = def;
      this.swapMap(d.signMat, this.tex('sign', def.label, 100 + d.index));
    }
    this.setEntranceLabel(this.entranceLabel);
  }

  /** The trophies in another language; there are as many as before. */
  setTrophies(items: TrophyInfo[], title: string): void {
    const old = this.trophies;
    const oldTitle = this.trophiesTitle;
    this.trophies = items;
    this.trophiesTitle = title;
    const parts = this.trophyParts;
    if (!parts) return;
    items.forEach((t, i) => {
      if (parts.plaques[i] && (t.label !== old[i]?.label || t.meta !== old[i]?.meta)) this.swapMap(parts.plaques[i], this.tex('plaque', t.label, t.meta, 510 + i));
    });
    if (title !== oldTitle) this.swapMap(parts.heading, this.tex('trophyBanner', title));
  }

  /** The post-it on the desk in the void, in another language. */
  setNote(text: string): void {
    if (text === this.note) return;
    this.note = text;
    if (this.voidParts) this.swapMap(this.voidParts.note, this.tex('postit', { text }));
  }

  /** Glide up to trophy `i`, or back to where the whole row is in view (null). */
  async focusTrophy(i: number | null): Promise<void> {
    if (this.mode !== 'inside' || this.active !== this.trophyRoom) return;
    if (i !== null && !matchMedia(LAPTOP_VIEW).matches) return;
    const move = ++this.trophyMove;
    const from = this.camera.position.clone();
    const to = i === null ? new THREE.Vector3(0, EYE, BAL_CAM_Z) : new THREE.Vector3(trophyX(i, this.trophies.length) + 0.42, 1.2, TROPHY_Z + 1.35);
    this.closeTo = 'trophy';
    await this.tween(i === null || from.z > 1 ? 1.3 : 0.8, (k) => {
      if (move === this.trophyMove) this.camera.position.lerpVectors(from, to, k);
    });
    if (move === this.trophyMove && i === null) this.closeTo = null;
  }

  private pickTrophy(): number | null {
    if (this.mode !== 'inside' || this.active !== this.trophyRoom || !this.trophyParts) return null;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.trophyParts.targets, false)[0];
    return hit ? (hit.object.userData.trophy as number) : null;
  }

  /** Redraw the sign over the front door (language switch). */
  setEntranceLabel(label: string): void {
    this.entranceLabel = label;
    if (!this.entranceSignMat) return;
    this.swapMap(this.entranceSignMat, this.tex('sign', this.entranceName, 400, label));
  }

  focusDoor(id: RoomId): void {
    this.ensureInterior();
    void this.walkTo(id);
  }

  exitRoom(): void {
    void this.leave();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.tweens = [];
    this.ro.disconnect();
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('keydown', this.onKey);
    document.removeEventListener('visibilitychange', this.onVisibility);

    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();
    const visit = (o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (m.geometry) geos.add(m.geometry);
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (!mat) return;
      for (const x of Array.isArray(mat) ? mat : [mat]) {
        mats.add(x);
        const map = (x as THREE.MeshBasicMaterial).map;
        if (map) texs.add(map);
      }
    };
    this.scene.traverse(visit);
    this.reception.traverse(visit);
    this.meeting.traverse(visit);
    this.terrace.traverse(visit);
    this.studio.traverse(visit);
    this.trophyRoom.traverse(visit);
    this.office.traverse(visit);
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
    clearTimeout(this.texTimer);
    this.portalRT.dispose();
    this.warmRT.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  /* ---------------------------------------------------------------- building */

  /**
   * A textured material, normalised so the whole world needs three shader variants:
   * opaque, blended, and blended without fog (sky pieces). Side, alpha test and single-pass
   * drawing are the same everywhere, since each of them is part of three's program key.
   */
  private basic(map: THREE.Texture, extra: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
    const blended = extra.transparent === true;
    const mat = new THREE.MeshBasicMaterial({ map, ...extra });
    mat.side = THREE.DoubleSide;
    mat.forceSinglePass = true;
    mat.transparent = blended;
    mat.alphaTest = blended ? 0.02 : 0;
    mat.fog = extra.fog !== false;
    if (!map.userData.uploaded) {
      mat.visible = false;
      void this.whenUploaded(map).then(() => {
        mat.visible = true;
      });
    }
    return mat;
  }

  /** Resolves once `tex` is on the GPU. */
  private whenUploaded(tex: THREE.Texture): Promise<void> {
    if (tex.userData.uploaded) return Promise.resolve();
    return new Promise((resolve) => {
      ((tex.userData.waiters ??= []) as (() => void)[]).push(resolve);
    });
  }

  private queueUpload(tex: THREE.Texture): void {
    if (this.disposed) return;
    this.uploadQueue.push(tex);
    if (this.uploading) return;
    this.uploading = true;
    this.turn(this.uploadStep);
  }

  /** Upload one drawing, then yield. */
  private uploadStep = (): void => {
    if (this.disposed) return;
    let tex: THREE.Texture | undefined;
    while ((tex = this.uploadQueue.shift())) {
      // a second texture over a drawing already on the GPU costs nothing: go on with the next
      const again = this.sent.has(tex.source);
      this.sent.add(tex.source);
      this.renderer.initTexture(tex);
      tex.userData.uploaded = true;
      const waiters = tex.userData.waiters as (() => void)[] | undefined;
      tex.userData.waiters = undefined;
      waiters?.forEach((f) => f());
      if (!again) break;
    }
    if (tex) return this.turn(this.uploadStep);
    this.uploading = false;
    this.texArrived();
  };

  /** Run `fn` in a task of its own, after input is handled where the browser can tell. */
  private nextTask(fn: () => void): void {
    const sched = (globalThis as { scheduler?: { postTask?: (f: () => void, o?: { priority: string }) => Promise<unknown> } }).scheduler;
    if (sched?.postTask) void sched.postTask(fn, { priority: 'user-visible' }).catch(() => undefined);
    else setTimeout(fn, 0);
  }

  /** Run `fn` when there is room for it: at once in its own task while loading, later one per frame and never while a door moves. */
  private turn(fn: () => void): void {
    if (this.loaded) this.slices.push(fn);
    else this.nextTask(fn);
  }

  private nextTurn(): Promise<void> {
    return new Promise((resolve) => this.turn(resolve));
  }

  /** A turn for work on room `r`, which lets the room the camera is walking to go first. */
  private async roomTurn(r: Room | null): Promise<void> {
    while (r && this.wanted && this.wanted !== r && !this.wanted.warm) await this.warm(this.wanted);
    await this.nextTurn();
  }

  /** Do waiting work, each piece in its own task, until this frame's share is used up. */
  private work = (): void => {
    if (this.disposed || !this.slices.length || this.onTheMove() || performance.now() > this.workUntil) {
      this.working = false;
      return;
    }
    this.slices.shift()!();
    this.nextTask(this.work);
  };

  /** Whether the camera is going through a door or gliding in a room that is complete; background work waits then. */
  private onTheMove(): boolean {
    if (this.mode === 'opening' || this.mode === 'exiting') {
      // a room opened before it was ready still has to fill in
      return this.rooms.every((r) => r.warm || !r.warming || !this.showing(r));
    }
    return this.mode === 'inside' && this.tweens.length > 0;
  }

  private showing(r: Room): boolean {
    return (r.id === 'office' && this.endOpen > 0) || this.active === r.scene || this.doors.some((d) => d.def.id === r.id && d.open > 0);
  }

  /** A texture from the worker-backed factory. */
  private tex: TextureFactory['get'] = (name, ...args) => this.textures.get(name, ...args);

  /** Replace a material's map once the new drawing is in (keeps the old one meanwhile). */
  private swapMap(mat: THREE.MeshBasicMaterial, tex: THREE.Texture): void {
    void this.whenUploaded(tex).then(() => {
      if (this.disposed) return;
      const old = mat.map;
      mat.map = tex;
      mat.visible = true;
      mat.needsUpdate = true;
      if (old && old !== tex) old.dispose();
      this.invalidate();
    });
  }

  /** Ask for one more frame to be drawn. */
  private invalidate(): void {
    this.needsRender = true;
  }

  private buildShell(endZ: number): void {
    const len = BACK_Z - endZ;
    const midZ = (BACK_Z + endZ) / 2;

    const wallTex = this.tex('stucco');
    for (const side of [-1, 1] as const) {
      const wall = this.tiled(wallTex, len, H, H, H, { color: PLASTER });
      wall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      wall.position.set((side * W) / 2, H / 2, midZ);
      this.inside.add(wall);
    }

    const floorMesh = this.tiled(this.tex('floorTile'), W, len, 1.6, 1.6);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0, midZ);
    this.inside.add(floorMesh);

    // the runner starts past the swing of the front doors
    const [runA, runB] = [BACK_Z - 1.3, endZ + 0.6];
    const runner = this.tiled(this.tex('runner'), 1.3, runA - runB, 1.3, 1.3);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.008, (runA + runB) / 2);
    this.inside.add(runner);

    const ceilMesh = this.tiled(this.tex('ceiling'), W, len, W, 2.5);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, H, midZ);
    this.inside.add(ceilMesh);

    const end = this.tiled(wallTex, W, H, H, H, { color: PLASTER });
    end.position.set(0, H / 2, endZ);
    this.inside.add(end);
    // the back of the corridor is the facade, built in buildFacade()

    this.buildEndDoor(endZ);

    // slate wainscot, parted where the doors are; its ends hide under the door frames
    for (const side of [-1, 1] as const) {
      const rot = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      let from = BACK_Z;
      const run = (to: number) => {
        this.wainscot(this.inside, from - to, (side * W) / 2, (from + to) / 2, rot);
      };
      this.doorDefs.forEach((_, i) => {
        if (doorSide(i) !== side) return;
        run(doorZ(i) + DOOR_W / 2 + 0.03);
        from = doorZ(i) - DOOR_W / 2 - 0.03;
      });
      run(endZ);
      const endGap = (DOOR_W * 1.1) / 2 + 0.03;
      this.wainscot(this.inside, W / 2 - endGap, (side * (W / 2 + endGap)) / 2, endZ, 0);
      const frontGap = ENT_W / 2 + 0.03;
      this.wainscot(this.inside, W / 2 - frontGap, (side * (W / 2 + frontGap)) / 2, BACK_Z - 0.01, Math.PI);
    }

    // pencil lines along the corners
    const pts: number[] = [];
    const seg = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) =>
      pts.push(x1, y1, z1, x2, y2, z2);
    for (const side of [-1, 1]) {
      const x = side * (W / 2 - 0.004);
      seg(x, H - 0.004, BACK_Z, x, H - 0.004, endZ);
      seg(x, WAINSCOT_H, endZ + 0.004, x, H, endZ + 0.004);
    }
    seg(-W / 2, H - 0.004, endZ + 0.004, W / 2, H - 0.004, endZ + 0.004);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0x2a2826, transparent: true, opacity: 0.6 }),
    );
    this.inside.add(lines);
  }

  /**
   * A run of slate cladding with a pale rail on top, centred at the foot of a wall at (x, z) that
   * faces +z turned by `rot`. It stays within 22 mm of the wall, behind the door frames (30 mm).
   */
  private wainscot(scene: THREE.Object3D, len: number, x: number, z: number, rot: number): void {
    const g = new THREE.Group();
    // three whole boards of the cladding's four
    const clad = this.tiled(this.tex('cladding'), len, WAINSCOT_H, 1.8, (WAINSCOT_H * 4) / 3);
    clad.position.set(0, WAINSCOT_H / 2, 0.007);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0xf0ede4 }));
    rail.position.set(0, WAINSCOT_H + 0.025, 0.011);
    const pts: number[] = [];
    for (const [y, d] of [[0.006, 0.012], [WAINSCOT_H, 0.022], [WAINSCOT_H + 0.05, 0.022]]) pts.push(-len / 2, y, d, len / 2, y, d);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x2a2826, transparent: true, opacity: 0.6 }));
    g.add(clad, rail, lines);
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    scene.add(g);
  }

  /** A plane of repeating texture `tex`, scaled so one tile covers tileW × tileH metres. */
  private tiled(tex: THREE.Texture, w: number, h: number, tileW: number, tileH: number, extra: THREE.MeshBasicMaterialParameters = {}): THREE.Mesh {
    const t = this.textures.copy(tex);
    t.repeat.set(w / tileW, h / tileH);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.basic(t, extra));
  }

  /** A box whose sides show repeating texture `tex` (one tile covers tileW × tileH metres), with a plain top and underside. */
  private cladBox(tex: THREE.Texture, w: number, h: number, d: number, tileW: number, tileH: number, top: number, under = top): THREE.Mesh {
    const face = (len: number) => {
      const t = this.textures.copy(tex);
      t.repeat.set(len / tileW, h / tileH);
      return this.basic(t);
    };
    const ends = face(d);
    const front = face(w);
    const plain = (color: number) => new THREE.MeshBasicMaterial({ color });
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [ends, ends, plain(top), plain(under), front, front]);
  }

  /** The outside: an apartment building with a canopied glass entrance, balconies and a planted forecourt. */
  private buildFacade(): void {
    const s = this.scene;
    const cut = { transparent: true, alphaTest: 0.02 };
    const pts: number[] = [];
    const seg = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => pts.push(x1, y1, z1, x2, y2, z2);
    const box = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      const [x0, x1, y0, y1, zf] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z + d / 2 + 0.006];
      seg(x0, y0, zf, x1, y0, zf);
      seg(x0, y1, zf, x1, y1, zf);
      seg(x0, y0, zf, x0, y1, zf);
      seg(x1, y0, zf, x1, y1, zf);
    };
    const put = (m: THREE.Mesh, x: number, y: number, z: number) => {
      m.position.set(x, y, z);
      s.add(m);
      return m;
    };
    /** A wall with the doorway cut out of it, from x = -w/2 to w/2. */
    const wallWithDoor = (tex: THREE.Texture, w: number, h: number, tileW: number, tileH: number, z: number, extra: THREE.MeshBasicMaterialParameters = {}) => {
      const side = (w - ENT_W) / 2;
      for (const sgn of [-1, 1]) put(this.tiled(tex, side, h, tileW, tileH, extra), sgn * (ENT_W / 2 + side / 2), h / 2, z);
      put(this.tiled(tex, ENT_W, h - ENT_H, tileW, tileH, extra), 0, ENT_H + (h - ENT_H) / 2, z);
    };

    // walls: render on both faces, slate cladding around the entrance
    const cladding = this.tex('cladding');
    const stucco = this.tex('stucco');
    wallWithDoor(stucco, FACADE_W, FACADE_H, FLOOR_H, FLOOR_H, BACK_Z);
    wallWithDoor(stucco, W, H, H, H, BACK_Z - 0.01, { color: PLASTER });
    wallWithDoor(cladding, 5, GROUND_H - 0.3, 1.8, 1.8, BACK_Z + 0.012);

    // floor bands, roof cornice and the outline of the building
    const pale = new THREE.MeshBasicMaterial({ color: 0xf0ede4 });
    for (const y of [GROUND_H, GROUND_H + FLOOR_H]) {
      put(new THREE.Mesh(new THREE.BoxGeometry(FACADE_W, 0.14, 0.12), pale), 0, y, BACK_Z + 0.06);
      box(0, y, BACK_Z + 0.06, FACADE_W, 0.14, 0.12);
    }
    put(new THREE.Mesh(new THREE.BoxGeometry(FACADE_W + 0.4, 0.3, 0.4), new THREE.MeshBasicMaterial({ color: 0x66737f })), 0, FACADE_H + 0.15, BACK_Z + 0.1);
    box(0, FACADE_H + 0.15, BACK_Z + 0.1, FACADE_W + 0.4, 0.3, 0.4);
    const fz = BACK_Z + 0.02;
    seg(-FACADE_W / 2, 0, fz, -FACADE_W / 2, FACADE_H, fz);
    seg(FACADE_W / 2, 0, fz, FACADE_W / 2, FACADE_H, fz);
    // door frame, drawn twice like a pencil line
    for (const o of [0, 0.03]) {
      seg(-ENT_W / 2 - o, 0, fz, -ENT_W / 2 - o, ENT_H + o, fz);
      seg(ENT_W / 2 + o, 0, fz, ENT_W / 2 + o, ENT_H + o, fz);
      seg(-ENT_W / 2 - o, ENT_H + o, fz, ENT_W / 2 + o, ENT_H + o, fz);
    }

    // canopy over the entrance, with spotlights underneath
    const canopy = { w: 5.6, h: 0.45, d: 1.9, y: 3.05 };
    put(this.cladBox(cladding, canopy.w, canopy.h, canopy.d, 1.8, 0.9, 0x7b8893, 0xf3ead6), 0, canopy.y, BACK_Z + canopy.d / 2);
    box(0, canopy.y, BACK_Z + canopy.d / 2, canopy.w, canopy.h, canopy.d);
    const lamp = new THREE.MeshBasicMaterial({ color: 0xffd873 });
    for (const x of [-1.8, -0.6, 0.6, 1.8]) {
      const l = put(new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), lamp), x, canopy.y - canopy.h / 2 - 0.004, BACK_Z + 1.2);
      l.rotation.x = Math.PI / 2;
    }

    // mailboxes on one side of the doors, entry phone on the other
    put(new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), this.basic(this.tex('mailbox'))), -1.55, 1.45, BACK_Z + 0.022);
    put(new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.48), this.basic(this.tex('intercom'))), 1.4, 1.5, BACK_Z + 0.022);

    // the sign on the wall above the canopy
    this.entranceSignMat = this.basic(this.tex('sign', this.entranceName, 400, this.entranceLabel), cut);
    put(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), this.entranceSignMat), 0, 4.9, BACK_Z + 0.14);

    // glass double doors, opening inwards
    for (const sgn of [-1, 1] as const) {
      const pivot = new THREE.Object3D();
      pivot.position.set(sgn * (ENT_W / 2), 0, BACK_Z + 0.02);
      const g = new THREE.PlaneGeometry(ENT_W / 2, ENT_H);
      g.translate((-sgn * ENT_W) / 4, ENT_H / 2, 0);
      const leaf = new THREE.Mesh(g, this.basic(this.tex('glassDoor', sgn < 0 ? 1 : -1)));
      leaf.userData.entrance = true;
      pivot.userData.sgn = sgn;
      pivot.add(leaf);
      s.add(pivot);
      this.entranceLeaves.push(pivot);
      this.pickables.push(leaf);
    }

    // windows, and balconies on the floors above
    const winMat = this.basic(this.tex('flatWindow', false));
    const tallMat = this.basic(this.tex('flatWindow', true));
    const win = (x: number, y: number, w: number, h: number, mat: THREE.Material) => {
      put(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), x, y, BACK_Z + 0.02);
      put(new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.08, 0.16), pale), x, y - h / 2 - 0.04, BACK_Z + 0.08);
      box(x, y - h / 2 - 0.04, BACK_Z + 0.08, w + 0.2, 0.08, 0.16);
    };
    for (const x of [-5.2, 5.2]) win(x, 1.95, 2, 1.6, winMat);
    const rail = this.tex('ironRail');
    for (const base of [GROUND_H, GROUND_H + FLOOR_H]) {
      for (const sgn of [-1, 1]) {
        win(sgn * 7.2, base + 1.5, 1.4, 1.4, winMat);
        const x = sgn * 4.3;
        const [bw, bd] = [2.7, 1];
        put(new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1), tallMat), x, base + 1.15, BACK_Z + 0.02);
        put(new THREE.Mesh(new THREE.BoxGeometry(bw, 0.18, bd), pale), x, base, BACK_Z + bd / 2);
        box(x, base, BACK_Z + bd / 2, bw, 0.18, bd);
        put(this.tiled(rail, bw, 0.95, 1.4, 0.95, cut), x, base + 0.56, BACK_Z + bd - 0.03);
        for (const e of [-1, 1]) {
          put(this.tiled(rail, bd, 0.95, 1.4, 0.95, cut), x + (e * bw) / 2, base + 0.56, BACK_Z + bd / 2).rotation.y = Math.PI / 2;
        }
      }
    }
    for (const x of [-1.2, 1.2]) win(x, GROUND_H + FLOOR_H + 1.5, 1.4, 1.4, winMat);

    // lawn, paved walk and forecourt
    const flat = (m: THREE.Mesh, x: number, y: number, z: number) => {
      m.rotation.x = -Math.PI / 2;
      return put(m, x, y, z);
    };
    flat(this.tiled(this.tex('ground'), 60, 40, 3, 3), 0, -0.01, BACK_Z + 20);
    const pavers = this.tex('paver');
    flat(this.tiled(pavers, 5.2, 20, 2, 2), 0, 0.004, BACK_Z + 10);
    const kerb = new THREE.MeshBasicMaterial({ color: 0xd6d3ca });
    for (const x of [-2.66, 2.66]) put(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 20), kerb), x, 0.04, BACK_Z + 10);

    // raised concrete beds: shrubs behind, yellow flowers in front
    const concrete = this.tex('concrete');
    const flowers = this.basic(this.tex('flowers'), cut);
    const shrubs = this.basic(this.tex('shrubs'), cut);
    const bed = (x: number, z: number, w: number, d: number, h: number) => {
      put(this.cladBox(concrete, w, h, d, h * 4, h, 0x7a5a40), x, h / 2, z);
      box(x, h / 2, z, w, h, d);
      const n = Math.max(1, Math.round(w / 2.3));
      for (let i = 0; i < n; i++) {
        const px = x - w / 2 + ((i + 0.5) * w) / n;
        const pw = (w / n) * 1.06;
        put(new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * 0.42), shrubs), px, h + pw * 0.2, z - d * 0.25).scale.x = i % 2 ? -1 : 1;
        put(new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * 0.3), flowers), px, h + pw * 0.14, z + d * 0.3).scale.x = i % 2 ? -1 : 1;
      }
    };
    for (const sgn of [-1, 1]) {
      bed(sgn * 5.7, BACK_Z + 0.9, 5.2, 1.1, 0.42);
      bed(sgn * 4.5, BACK_Z + 4.2, 2.8, 1, 0.34);
    }

    // clipped box trees in tall pots on both sides of the doors
    const potMat = this.basic(this.tex('pot'), cut);
    for (const x of [-2.15, 2.15]) put(new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.9), potMat), x, 0.95, BACK_Z + 1.75);

    // iron fence beside the building, trees in front of it and the city behind
    const treeMat = this.basic(this.tex('tree'), cut);
    for (const sgn of [-1, 1]) {
      put(this.tiled(rail, 9, 1.7, 2.6, 1.7, cut), sgn * (FACADE_W / 2 + 4.5), 0.85, BACK_Z);
      put(this.tiled(this.tex('skyline', 89, 1), 24, 8, 32, 8, { ...cut, opacity: 0.8 }), sgn * (FACADE_W / 2 + 12), 3.9, BACK_Z - 8);
      put(new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), treeMat), sgn * 9.3, 2.7, BACK_Z + 1.4).scale.x = sgn;
    }
    for (const [x, y, z, seed] of [[-13, 9.4, BACK_Z - 5, 1], [13.5, 8.6, BACK_Z - 6, 2]] as const) {
      put(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), this.basic(this.tex('cloud', 600 + seed), { ...cut, fog: false })), x, y, z);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    s.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x2a2826, transparent: true, opacity: 0.6 })));
  }

  /** Build one room, a step at a time; what it shows is brought up to date if the language changed on the way. */
  private *buildRoom(id: Room['id']): Generator<void> {
    const kit = { tex: this.tex, basic: this.basic.bind(this), tiled: this.tiled.bind(this) };
    if (id === 'projects') {
      const label = this.doorDefs.find((d) => d.id === 'projects')?.label ?? '';
      const projects = this.projects;
      this.meetingBoard = (yield* buildMeetingRoom(this.meeting, kit, projects, label)).board;
      const now = this.doorDefs.find((d) => d.id === 'projects')?.label ?? '';
      if (now !== label || this.projects !== projects) this.swapMap(this.meetingBoard, this.tex('whiteboard', now, this.projects));
    } else if (id === 'about') {
      const about = this.about;
      this.laptopScreen = (yield* buildTerrace(this.terrace, kit, about)).screen;
      if (this.about !== about) this.swapMap(this.laptopScreen, this.tex('aboutScreen', this.about));
    } else if (id === 'skills') {
      const slide = this.slide;
      this.tvScreen = (yield* buildStudio(this.studio, kit, slide)).tv;
      if (this.slide !== slide) this.swapMap(this.tvScreen, this.tex('slide', this.slide));
    } else if (id === 'education') {
      const [items, title] = [this.trophies, this.trophiesTitle];
      const parts = yield* buildTrophies(this.trophyRoom, kit, items, title);
      this.trophyParts = parts;
      const [now, nowTitle] = [this.trophies, this.trophiesTitle];
      if (now !== items) {
        this.trophies = items;
        this.trophiesTitle = title;
        this.setTrophies(now, nowTitle);
      }
    } else if (id === 'contact') {
      const book = this.book;
      this.bookPages = (yield* buildReception(this.reception, kit, book)).book;
      if (this.book !== book) this.swapMap(this.bookPages, this.tex('contactBook', this.book));
    } else {
      this.voidParts = buildVoid(this.office, kit, { text: this.note });
    }
  }

  /** What a door opens onto. */
  private roomBehind(d: Door): THREE.Scene {
    if (d.def.id === 'projects') return this.meeting;
    if (d.def.id === 'skills') return this.studio;
    if (d.def.id === 'education') return this.trophyRoom;
    return d.def.id === 'about' ? this.terrace : this.reception;
  }

  /** Move the camera (and the flash glued to it) into `scene`. */
  private show(scene: THREE.Scene): void {
    this.active = scene;
    scene.add(this.camera);
  }

  private buildDoor(def: DoorDef, index: number): void {
    const side = doorSide(index);
    const z = doorZ(index);
    const wallX = (side * W) / 2;
    const inward = -side;
    const faceRot = side < 0 ? Math.PI / 2 : -Math.PI / 2;

    // light behind the door, seen when it swings open
    const doorway = new THREE.Mesh(
      new THREE.PlaneGeometry(DOOR_W, DOOR_H),
      this.portalMat,
    );
    const doorX = wallX + inward * 0.006;
    doorway.rotation.y = faceRot;
    doorway.position.set(doorX, DOOR_H / 2, z);
    this.inside.add(doorway);

    // doorway frame C (local -z points through the wall) → room door frame B
    const c = new THREE.Matrix4().compose(
      new THREE.Vector3(doorX, 0, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -side * (Math.PI / 2)),
      new THREE.Vector3(1, 1, 1),
    );
    const toRoom = new THREE.Matrix4().makeTranslation(0, 0, BAL_DOOR_Z).multiply(c.clone().invert());
    const fromRoom = toRoom.clone().invert();

    const frameW = (DOOR_W * 640) / 512;
    const frameH = (DOOR_H * 1152) / 1024;
    const frame = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW, frameH),
      this.basic(this.tex('doorFrame'), { transparent: true, alphaTest: 0.02 }),
    );
    frame.rotation.y = faceRot;
    frame.position.set(wallX + inward * 0.03, frameH / 2, z);
    this.inside.add(frame);

    const pivot = new THREE.Object3D();
    const baseRot = faceRot;
    pivot.rotation.y = baseRot;
    pivot.position.set(wallX + inward * 0.016, 0, side < 0 ? z + DOOR_W / 2 : z - DOOR_W / 2);
    const geo = new THREE.PlaneGeometry(DOOR_W, DOOR_H);
    geo.translate(DOOR_W / 2, DOOR_H / 2, 0);
    const paint = new THREE.Color(DOOR_PAINT[def.id]);
    const mat = this.basic(this.tex('doorLeaf'), { color: paint });
    const door = new THREE.Mesh(geo, mat);
    door.userData.doorIndex = index;
    pivot.add(door, this.doorHandle(DOOR_W));
    this.inside.add(pivot);
    this.pickables.push(door);

    // projecting sign on a bracket, readable from down the corridor
    const signMat = this.basic(this.tex('sign', def.label, 100 + index), {
      transparent: true,
      alphaTest: 0.02,
      side: THREE.DoubleSide,
    });
    const bracketY = H - 0.18;
    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.035, 0.035),
      new THREE.MeshBasicMaterial({ color: 0x3a3632 }),
    );
    bracket.position.set(wallX + inward * 0.65, bracketY, z);
    this.inside.add(bracket);
    const signPivot = new THREE.Object3D();
    signPivot.position.set(wallX + inward * 0.72, bracketY, z);
    const signGeo = new THREE.PlaneGeometry(1.1, 0.55);
    signGeo.translate(0, -0.275, 0);
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.userData.doorIndex = index;
    signPivot.add(sign);
    this.inside.add(signPivot);
    this.pickables.push(sign);

    // the same board, flat on the wall above the door, readable when facing it
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.42), signMat);
    plaque.rotation.y = faceRot;
    plaque.position.set(wallX + inward * 0.035, DOOR_H + 0.4, z);
    this.inside.add(plaque);

    this.doors.push({ def, index, side, z, baseRot, pivot, mat, paint, signMat, signPivot, hover: 0, open: 0, toRoom, fromRoom, doorX });
  }

  /** A tall steel pull near the free edge of a leaf `width` wide, hinged at x = 0. */
  private doorHandle(width: number): THREE.Group {
    const g = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.62, 0.02), new THREE.MeshBasicMaterial({ color: 0xe9ebea }));
    bar.position.z = 0.05;
    const dark = new THREE.MeshBasicMaterial({ color: 0x59636c });
    for (const y of [-0.24, 0.24]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.04), dark);
      post.position.set(0, y, 0.022);
      g.add(post);
    }
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(bar.geometry),
      new THREE.LineBasicMaterial({ color: 0x2a2826, transparent: true, opacity: 0.6 }),
    );
    bar.add(edges);
    g.add(bar);
    g.position.set(width - 0.13, 1.08, 0);
    return g;
  }

  private buildDecor(): void {
    const arrowTex = this.tex('doodle', 'arrow', 201);
    const arrowMat = this.basic(arrowTex, { transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, depthWrite: false });
    const starMat = this.basic(this.tex('doodle', 'star', 202), { transparent: true, alphaTest: 0.02, depthWrite: false });
    const scribbleMat = this.basic(this.tex('doodle', 'scribble', 203), { transparent: true, alphaTest: 0.02, depthWrite: false });
    const spiralMat = this.basic(this.tex('doodle', 'spiral', 204), { transparent: true, alphaTest: 0.02, depthWrite: false });
    const plane = (w: number, h: number, mat: THREE.Material, side: -1 | 1, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      m.position.set((side * W) / 2 - side * 0.012, y, z);
      this.inside.add(m);
      return m;
    };

    this.doors.forEach((d, i) => {
      // arrow beside the door, pointing at it from the entrance side
      const arrow = plane(0.5, 0.5, arrowMat, d.side, 1.42, d.z + 1.05);
      if (d.side > 0) arrow.scale.x = -1;
      // framed sketch on the opposite wall
      const opp = (-d.side) as -1 | 1;
      plane(0.85, 0.85, this.basic(this.tex('framed', SKETCHES[i % SKETCHES.length], 300 + (i % SKETCHES.length))), opp, 1.7, d.z);
      if (i % 2 === 0) plane(0.45, 0.45, starMat, opp, 2.65, d.z + 1.4);
      else plane(0.5, 0.5, i % 4 === 1 ? scribbleMat : spiralMat, opp, 1.45, d.z - 1.3);
    });
    // a doodle near the entrance
    plane(0.55, 0.55, spiralMat, -1, 2.3, 1.2);
    plane(0.5, 0.5, starMat, 1, 2.5, 0.6);

    // the entrance's box trees again: past each door, by the front doors and beside the end door
    const potMat = this.basic(this.tex('pot'), { transparent: true });
    const pot = (x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.56), potMat);
      m.position.set(x, 0.78, z);
      this.inside.add(m);
      this.pots.push(m);
    };
    for (const d of this.doors) pot(d.side * (W / 2 - 0.35), d.z - 1.25);
    for (const sgn of [-1, 1]) {
      pot(sgn * (W / 2 - 0.35), BACK_Z - 1.5);
      pot(sgn * (W / 2 - 0.45), this.endZ + 0.5);
    }
  }

  /* --------------------------------------------------------------- animation */

  private tween(dur: number, fn: (k: number) => void, ease: (t: number) => number = easeInOut): Promise<void> {
    const ms = (this.reduced ? Math.min(dur, 0.15) : dur) * 1000;
    return new Promise((resolve) => {
      this.tweens.push({ start: performance.now(), dur: ms, fn, ease, resolve });
    });
  }

  private updateTweens(now: number): void {
    const list = this.tweens;
    const n = list.length;
    let kept = 0;
    for (let i = 0; i < n; i++) {
      const t = list[i];
      const k = t.dur <= 0 ? 1 : clamp((now - t.start) / t.dur, 0, 1);
      t.fn(t.ease(k));
      if (k >= 1) t.resolve();
      else list[kept++] = t;
    }
    list.length = kept;
  }

  private setFlash(v: number): void {
    this.flashMat.opacity = v;
    this.flash.visible = v > 0.001;
  }

  private async walkTo(id: RoomId): Promise<void> {
    if (this.mode === 'exiting') this.nextDoor = id;
    if (this.disposed || this.mode === 'walking' || this.mode === 'opening' || this.mode === 'exiting') return;
    this.nextDoor = null;
    const d = this.doors.find((x) => x.def.id === id);
    if (!d) return;
    this.glance = 0;
    this.cb.onWalk?.();
    const token = ++this.seq;

    if (this.mode === 'inside' && this.officeIn) {
      this.mode = 'exiting';
      const from = this.flashMat.opacity;
      await this.tween(0.35, (k) => this.setFlash(lerp(from, 1, k)));
      if (token !== this.seq || this.disposed) return;
      this.outOfOffice();
    } else if (this.mode === 'inside' && this.current) {
      // already in a room: fade to white and step back into the corridor first
      const prev = this.current;
      this.mode = 'exiting';
      this.closeTo = null;
      this.trophyMove++;
      const from = this.flashMat.opacity;
      await this.tween(0.35, (k) => this.setFlash(lerp(from, 1, k)));
      if (token !== this.seq || this.disposed) return;
      this.show(this.scene);
      prev.open = 0;
      this.current = null;
      this.camera.position.set(0, EYE, prev.z);
      this.yaw = 0;
      this.pitch = 0;
    }
    this.mode = 'walking';
    this.setHovered(null);
    const room = this.roomOf(id);
    this.wanted = room;
    void this.warm(room);

    const fromZ = this.camera.position.z;
    const fromX = this.camera.position.x;
    const fromYaw = this.yaw;
    const fromPitch = this.pitch;
    const fromFlash = this.flashMat.opacity;
    const toYaw = d.side < 0 ? Math.PI / 2 : -Math.PI / 2;
    const dist = Math.abs(fromZ - d.z);
    const walkDur = clamp(0.6 + dist * 0.12, 0.8, 2.8);
    const walkStart = this.walked;

    await this.tween(walkDur, (k) => {
      const z = lerp(fromZ, d.z, k);
      this.walked = walkStart + Math.abs(z - fromZ);
      this.camera.position.set(lerp(fromX, 0, k), EYE + this.bob(), z);
      const turn = easeInOut(clamp((k - 0.35) / 0.65, 0, 1));
      this.yaw = lerp(fromYaw, toYaw, turn);
      this.pitch = lerp(fromPitch, 0, k);
      this.setFlash(fromFlash * (1 - k));
      this.reportProgress(z);
    });
    if (token !== this.seq || this.disposed) return;
    await this.beforeOpening(room);
    if (token !== this.seq || this.disposed) return;

    this.mode = 'opening';
    this.z = this.targetZ = d.z;
    await this.tween(0.75, (k) => (d.open = k), easeOut);
    if (token !== this.seq || this.disposed) return;

    // through the doorway: the room is already visible in it, so the camera just walks on
    const crossX = d.doorX - d.side * CROSS; // CROSS in front of the doorway, corridor side
    const leg1 = Math.abs(crossX);
    const p = new THREE.Vector3(0, EYE, BAL_DOOR_Z + CROSS);
    const leg2 = Math.abs(p.z - BAL_CAM_Z);
    let crossed = false;
    await this.tween(1.5, (k) => {
      const dist = k * (leg1 + leg2);
      if (dist < leg1) {
        this.camera.position.set(lerp(0, crossX, dist / leg1), EYE, d.z);
        return;
      }
      if (!crossed) {
        crossed = true;
        this.current = d;
        this.show(this.roomBehind(d));
        this.yaw += d.side * (Math.PI / 2);
      }
      this.camera.position.set(0, EYE, lerp(p.z, BAL_CAM_Z, (dist - leg1) / leg2));
    });
    if (token !== this.seq || this.disposed) return;
    if (!crossed) {
      this.current = d;
      this.show(this.roomBehind(d));
      this.yaw = 0;
    }
    this.camera.position.set(0, EYE, BAL_CAM_Z);
    this.setFlash(0);
    if (this.active === this.terrace && matchMedia(LAPTOP_VIEW).matches) {
      // sit down at the laptop
      await this.tween(1.2, (k) => this.camera.position.set(0, lerp(EYE, LAPTOP_EYE, k), lerp(BAL_CAM_Z, LAPTOP_CAM_Z, k)));
      if (token !== this.seq || this.disposed) return;
      this.closeTo = 'laptop';
    } else if (this.active === this.studio && matchMedia(TV_VIEW).matches) {
      // down the aisle to the TV
      await this.tween(1.9, (k) => this.camera.position.set(0, EYE + Math.sin(k * Math.PI * 6) * 0.012 * Math.sin(k * Math.PI) * (this.reduced ? 0 : 1), lerp(BAL_CAM_Z, TV_CAM_Z, k)));
      if (token !== this.seq || this.disposed) return;
      this.closeTo = 'tv';
    } else if (this.active === this.reception && matchMedia(BOOK_VIEW).matches) {
      // up to the counter, bending over the book
      await this.tween(1.8, (k) => {
        this.camera.position.set(0, lerp(EYE, BOOK_CAM.y, k), lerp(BAL_CAM_Z, BOOK_CAM.z, k));
        this.pitch = BOOK_PITCH * easeInOut(clamp((k - 0.35) / 0.65, 0, 1));
      });
      if (token !== this.seq || this.disposed) return;
      this.closeTo = 'book';
    } else if (this.active === this.meeting && matchMedia(BOARD_VIEW).matches) {
      await this.tween(2.4, (k) => this.walkToBoard(k));
      if (token !== this.seq || this.disposed) return;
      this.closeTo = 'board';
    }
    this.mode = 'inside';
    this.cb.onEnter(d.def.id);
  }

  /** The camera at `k` (0 to 1) of the way from the meeting room's door to its whiteboard, eyes on the board. */
  private walkToBoard(k: number): void {
    const p = BOARD_WALK.getPoint(k, this.step);
    const step = this.reduced ? 0 : Math.sin(k * Math.PI * 8) * 0.012 * Math.sin(k * Math.PI);
    this.camera.position.set(p.x, p.y + step, p.z);
    this.yaw = Math.atan2(p.x - BOARD_X, p.z - BOARD_Z) * easeInOut(clamp(k / 0.35, 0, 1));
    this.pitch = 0;
  }

  private async leave(): Promise<void> {
    if (this.disposed || this.mode !== 'inside') return;
    if (this.officeIn) return this.leaveOffice();
    if (!this.current) return;
    const d = this.current;
    const token = ++this.seq;
    this.mode = 'exiting';
    const back = this.closeTo === 'tv' ? 2.3 : this.closeTo ? 1.8 : 1.3;
    this.trophyMove++;
    this.canvas.style.cursor = '';
    const fromBoard = this.closeTo === 'board';
    this.closeTo = null;
    if (fromBoard) {
      await this.tween(1.7, (k) => this.walkToBoard(1 - k));
      if (token !== this.seq || this.disposed) return;
    }

    // back up to the doorway, still facing the railing, then step into the corridor
    const from = this.camera.position.clone();
    const fromYaw = this.yaw;
    const fromPitch = this.pitch;
    const crossZ = BAL_DOOR_Z + CROSS;
    const leg1 = Math.hypot(from.x, crossZ - from.z);
    const crossX = d.doorX - d.side * CROSS;
    const leg2 = Math.abs(crossX);
    const toYaw = -d.side * (Math.PI / 2);
    let crossed = false;
    await this.tween(back, (k) => {
      const dist = k * (leg1 + leg2);
      if (dist < leg1) {
        const t = dist / leg1;
        this.camera.position.set(lerp(from.x, 0, t), lerp(from.y, EYE, t), lerp(from.z, crossZ, t));
        this.yaw = lerp(fromYaw, 0, Math.min(1, t * 2));
        this.pitch = lerp(fromPitch, 0, Math.min(1, t * 2));
        return;
      }
      if (!crossed) {
        crossed = true;
        this.show(this.scene);
        this.yaw = toYaw;
        this.pitch = 0;
      }
      this.camera.position.set(lerp(crossX, 0, (dist - leg1) / leg2), EYE, d.z);
    });
    if (token !== this.seq || this.disposed) return;
    if (!crossed) this.show(this.scene);
    this.camera.position.set(0, EYE, d.z);
    this.yaw = toYaw;
    this.pitch = 0;

    // close the door and turn back down the corridor
    await this.tween(0.8, (k) => {
      d.open = 1 - k;
      this.yaw = lerp(toYaw, 0, easeInOut(clamp((k - 0.2) / 0.8, 0, 1)));
    });
    if (token !== this.seq || this.disposed) return;
    d.open = 0;
    this.current = null;
    this.z = this.targetZ = d.z;
    this.mode = 'idle';
  }

  private bob(): number {
    return this.reduced ? 0 : Math.sin(this.walked * 3.2) * 0.025;
  }

  private reportProgress(z: number): void {
    const t = clamp((START_Z - z) / (START_Z - this.zMin), 0, 1);
    if (Math.abs(t - this.lastProgress) > 0.0005) {
      this.lastProgress = t;
      this.cb.onProgress?.(t);
    }
  }

  private setHovered(target: Door | 'entrance' | 'office' | null): void {
    const d = target === 'entrance' || target === 'office' ? null : target;
    const ent = target === 'entrance';
    const off = target === 'office';
    if (d === this.hovered && ent === this.hoverEntrance && off === this.hoverOffice) return;
    this.hoverEntrance = ent;
    this.hoverOffice = off;
    this.canvas.style.cursor = d || ent || off ? 'pointer' : this.dragging ? 'grabbing' : 'grab';
    if (d === this.hovered) return;
    this.hovered = d;
    this.cb.onHover?.(d ? d.def.id : null);
  }

  /** The same for a fingertip: when it lands just beside something, that is what it meant. */
  private pickNear(): Door | 'entrance' | 'office' | null {
    const x = this.ndc.x;
    const y = this.ndc.y;
    const dx = (TAP_REACH * 2) / Math.max(1, this.host.clientWidth);
    const dy = (TAP_REACH * 2) / Math.max(1, this.host.clientHeight);
    let hit = this.pick();
    for (const [i, j] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
      if (hit) break;
      this.ndc.set(x + i * dx, y + j * dy);
      hit = this.pick();
    }
    this.ndc.set(x, y);
    return hit;
  }

  /** The next door ahead of the camera, once inside. */
  private doorAhead(): Door | null {
    if (this.z > BACK_Z - 0.5) return null;
    let best: Door | null = null;
    for (const d of this.doors) if (this.z - d.z > DOOR_PAST && (!best || d.z > best.z)) best = d;
    return best;
  }

  /** On a narrow screen the doors slip out at the sides: turn a little towards the next one, and back once past it. */
  private lean(d: Door | null): number {
    if (!d || this.reduced || this.camera.aspect >= 1) return 0;
    const ahead = this.z - d.z;
    const k = clamp((4.6 - ahead) / 2, 0, 1) * clamp((ahead - DOOR_PAST) / 0.8, 0, 1);
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect);
    const over = clamp(Math.atan2(W / 2, ahead) - half * 0.55, 0, LEAN);
    return -d.side * over * easeInOut(k);
  }

  /** What is under the pointer: a corridor door, the front door, or nothing. */
  private pick(): Door | 'entrance' | 'office' | null {
    const outside = this.camera.position.z > BACK_Z;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    for (const hit of this.raycaster.intersectObjects(this.pickables, false)) {
      if (hit.distance > 14) return null;
      if (hit.object.userData.entrance) {
        if (outside && this.entranceOpen < 0.5) return 'entrance';
        continue;
      }
      // from the street the corridor doors sit behind the building's front
      if (outside) continue;
      if (hit.object.userData.office) return 'office';
      const i = hit.object.userData.doorIndex as number | undefined;
      return i === undefined ? null : (this.doors[i] ?? null);
    }
    return null;
  }

  /** A pale yellow door in the end wall, that opens onto the void. */
  private buildEndDoor(endZ: number): void {
    const dw = DOOR_W * 1.1;
    // the void, seen once the door swings open
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(dw, DOOR_H), this.portalMat);
    opening.position.set(0, DOOR_H / 2, endZ + END_GAP);
    this.toVoid.makeTranslation(0, 0, BAL_DOOR_Z - endZ - END_GAP);
    opening.visible = false;
    this.inside.add(opening);
    this.endGlow = opening;
    const pivot = new THREE.Object3D();
    pivot.position.set(-dw / 2, 0, endZ + 0.03);
    const g = new THREE.PlaneGeometry(dw, DOOR_H);
    g.translate(dw / 2, DOOR_H / 2, 0);
    this.endMat = this.basic(this.tex('doorLeaf'), { color: this.officePaint });
    const leaf = new THREE.Mesh(g, this.endMat);
    leaf.userData.office = true;
    pivot.add(leaf, this.doorHandle(dw));
    this.inside.add(pivot);
    const frameH = (DOOR_H * 1152) / 1024;
    const frame = new THREE.Mesh(new THREE.PlaneGeometry((dw * 640) / 512, frameH), this.basic(this.tex('doorFrame'), { transparent: true }));
    frame.position.set(0, frameH / 2, endZ + 0.034);
    this.inside.add(frame);
    this.pickables.push(leaf);
    this.endPivot = pivot;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.55),
      this.basic(this.tex('sign', '</>', 61), { transparent: true, alphaTest: 0.02 }),
    );
    sign.position.set(0, DOOR_H + 0.38, endZ + 0.04);
    this.inside.add(sign);
    const pts: number[] = [];
    for (const o of [0, 0.03]) {
      const x = dw / 2 + o;
      const z = endZ + 0.035;
      pts.push(-x, 0, z, -x, DOOR_H + o, z, x, 0, z, x, DOOR_H + o, z, -x, DOOR_H + o, z, x, DOOR_H + o, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.inside.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x2a2826, transparent: true, opacity: 0.6 })));
  }

  /** Walk to the end of the corridor, open its door and float in to the desk in the void. */
  private async goOffice(): Promise<void> {
    if (this.disposed || this.mode !== 'idle' || !this.interior) return;
    const room = this.roomOf('office');
    this.wanted = room;
    void this.warm(room);
    const token = ++this.seq;
    this.mode = 'walking';
    this.glance = 0;
    this.setHovered(null);
    const stopZ = this.endZ + 1.7;
    const fromZ = this.camera.position.z;
    const fromX = this.camera.position.x;
    const fromYaw = this.yaw;
    const fromPitch = this.pitch;
    const walkStart = this.walked;
    await this.tween(clamp(0.6 + Math.abs(fromZ - stopZ) * 0.12, 0.8, 2.8), (k) => {
      const z = lerp(fromZ, stopZ, k);
      this.walked = walkStart + Math.abs(z - fromZ);
      this.camera.position.set(lerp(fromX, 0, k), EYE + this.bob(), z);
      this.yaw = lerp(fromYaw, 0, k);
      this.pitch = lerp(fromPitch, 0, k);
      this.reportProgress(z);
    });
    if (token !== this.seq || this.disposed) return;
    await this.beforeOpening(room);
    if (token !== this.seq || this.disposed) return;
    this.mode = 'opening';
    await this.tween(0.75, (k) => (this.endOpen = k), easeOut);
    if (token !== this.seq || this.disposed) return;
    await this.tween(2.9, (k) => this.throughEndDoor(k));
    if (token !== this.seq || this.disposed) return;
    this.throughEndDoor(1);
    this.gaze.yaw = 0;
    this.gaze.pitch = VOID_STOP.pitch;
    this.mode = 'inside';
    this.canvas.style.cursor = 'grab';
    this.cb.onOffice?.(true);
  }

  /** The camera at `k` (0 to 1) of the way from in front of the end door to the desk in the void. */
  private throughEndDoor(k: number): void {
    const leg1 = 1.7 - END_GAP - CROSS;
    const from = BAL_DOOR_Z + CROSS;
    const leg2 = from - VOID_STOP.z;
    const dist = k * (leg1 + leg2);
    const inVoid = dist >= leg1;
    if (inVoid !== this.officeIn) {
      this.officeIn = inVoid;
      this.show(inVoid ? this.office : this.scene);
    }
    this.yaw = 0;
    if (!inVoid) {
      this.pitch = 0;
      this.camera.position.set(0, EYE, this.endZ + 1.7 - dist);
      return;
    }
    const t = (dist - leg1) / leg2;
    this.pitch = VOID_STOP.pitch * easeInOut(t);
    this.camera.position.set(VOID_STOP.x * t, lerp(EYE, VOID_STOP.y, t), lerp(from, VOID_STOP.z, t));
  }

  /** Back in the corridor in front of the end door; the screen is white (flash = 1). */
  private outOfOffice(): void {
    this.officeIn = false;
    this.show(this.scene);
    this.endOpen = 0;
    this.camera.position.set(0, EYE, this.endZ + 1.7);
    this.yaw = 0;
    this.pitch = 0;
    this.cb.onOffice?.(false);
  }

  private async leaveOffice(): Promise<void> {
    const token = ++this.seq;
    this.mode = 'exiting';
    this.cb.onOffice?.(false);
    // turn back to the desk the short way round, then go backwards through the door
    const yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    const pitch = this.pitch;
    const turn = Math.max(Math.abs(yaw), Math.abs(pitch - VOID_STOP.pitch));
    if (turn > 0.02) {
      await this.tween(clamp(turn * 0.45, 0.25, 1.2), (k) => {
        this.yaw = yaw * (1 - k);
        this.pitch = lerp(pitch, VOID_STOP.pitch, k);
      });
      if (token !== this.seq || this.disposed) return;
    }
    await this.tween(2.2, (k) => this.throughEndDoor(1 - k));
    if (token !== this.seq || this.disposed) return;
    this.throughEndDoor(0);
    await this.tween(0.7, (k) => (this.endOpen = 1 - k));
    if (token !== this.seq || this.disposed) return;
    this.endOpen = 0;
    this.z = this.camera.position.z;
    this.targetZ = this.zMin;
    this.mode = 'idle';
  }

  /** Resolves once every texture used in `scene` is on the GPU. */
  private drawnIn(scene: THREE.Scene): Promise<unknown> {
    const maps = new Set<THREE.Texture>();
    scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const m of mat ? [mat].flat() : []) {
        const map = (m as THREE.MeshBasicMaterial).map;
        if (map) maps.add(map);
      }
    });
    return Promise.all([...maps].map((t) => this.whenUploaded(t)));
  }

  /** Build the corridor and put it on the GPU with the street; then the rooms, one after another, in the background. */
  private async prepareInterior(): Promise<void> {
    const steps = this.interiorSteps ?? (this.interiorSteps = this.buildInterior());
    while (!this.disposed && !steps.next().done) await this.nextTurn();
    if (this.disposed) return;
    await Promise.all([this.drawnIn(this.scene), this.compile(this.scene, null)]);
    if (this.disposed) return;
    await this.drawUnseen(this.scene, null);
    if (this.disposed) return;
    this.renderer.clippingPlanes = this.noClip;
    this.renderer.render(this.active, this.camera);
    this.loaded = true;
    this.invalidate();
    void this.warmAll();
  }

  /** Build whatever is left of the corridor right now. */
  private ensureInterior(): void {
    if (this.interior || this.disposed) return;
    const steps = this.interiorSteps ?? (this.interiorSteps = this.buildInterior());
    while (!steps.next().done);
  }

  private *buildInterior(): Generator<void> {
    yield;
    this.buildShell(this.endZ);
    yield;
    for (const [i, d] of this.doorDefs.entries()) this.buildDoor(d, i);
    yield;
    this.buildDecor();
    yield;
    const moving = new Set<THREE.Object3D>(this.pickables);
    for (const d of this.doors) moving.add(d.pivot).add(d.signPivot);
    for (const p of [...this.pots, ...this.entranceLeaves, this.camera, this.inside, this.endGlow, this.endPivot]) if (p) moving.add(p);
    const moves = (o: THREE.Object3D) => moving.has(o);
    const plain = (m: THREE.MeshBasicMaterial) => this.basic(this.textures.copy(m.map!), { color: m.color, fog: m.fog });
    mergeStill(this.scene, moves, plain);
    mergeStill(this.inside, moves, plain);
    this.freeze(this.scene, moves);
    this.freeze(this.inside, moves);
    this.interior = true;
    this.invalidate();
  }

  /** Stop working out the place of things that never move, every frame. */
  private freeze(root: THREE.Object3D, moves: (o: THREE.Object3D) => boolean = () => false): void {
    root.traverse((o) => {
      if (o === this.camera || moves(o)) return;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
  }

  /* ------------------------------------------------------------ getting rooms ready */

  private roomOf(id: Room['id']): Room {
    let r = this.rooms.find((x) => x.id === id);
    if (!r) {
      const d = this.doors.find((x) => x.def.id === id);
      r = { id, scene: d ? this.roomBehind(d) : this.office, z: d ? d.z : this.endZ, warm: false, warming: null };
      this.rooms.push(r);
    }
    return r;
  }

  /** Every room in turn: the one behind the door under the pointer first, then the nearest. */
  private async warmAll(): Promise<void> {
    const left = new Set<Room['id']>([...this.doorDefs.map((d) => d.id), 'office']);
    while (left.size && !this.disposed) {
      let next: Room | null = null;
      let best = Infinity;
      for (const id of left) {
        const r = this.roomOf(id);
        // the office is the last thing down the corridor
        const far = id === this.hovered?.def.id ? -1 : Math.abs(this.camera.position.z - r.z);
        if (far < best) {
          best = far;
          next = r;
        }
      }
      if (!next) return;
      left.delete(next.id);
      await this.warm(next);
    }
  }

  /** Build a room, have it drawn, and put its drawings, shaders and geometry on the GPU, a little at a time. */
  private warm(r: Room): Promise<void> {
    return (r.warming ??= this.warmUp(r).catch((e: unknown) => console.warn('room', r.id, e)));
  }

  private async warmUp(r: Room): Promise<void> {
    const steps = this.buildRoom(r.id);
    do await this.roomTurn(r);
    while (!this.disposed && !steps.next().done);
    if (this.disposed) return;
    // fog far beyond the walls changes nothing to see, and lets the room share the corridor's shaders
    r.scene.fog ??= new THREE.Fog(PAPER, 500, 1000);
    // the void's desk and papers keep moving
    if (r.id !== 'office') this.freeze(r.scene);
    // the drawings go first: reading back from the driver later waits for them
    // through the doorway it is drawn into the portal's texture, afterwards on the page
    await this.drawnIn(r.scene);
    await this.compile(r.scene, this.warmRT, r);
    await this.compile(r.scene, null, r);
    if (this.disposed) return;
    await this.drawUnseen(r.scene, this.warmRT, r);
    if (this.disposed) return;
    r.warm = true;
    this.invalidate();
  }

  /** Resolves when `r` can be shown, or after a while anyway. */
  private async beforeOpening(r: Room): Promise<void> {
    if (r.warm) return;
    let timer = 0;
    await Promise.race([this.warm(r), new Promise<void>((resolve) => (timer = window.setTimeout(resolve, DOOR_WAIT * 1000)))]);
    clearTimeout(timer);
  }

  /** Compile the shaders `scene` needs when drawn to `target`, a few milliseconds at a time, and wait for them. */
  private async compile(scene: THREE.Scene, target: THREE.WebGLRenderTarget | null, room: Room | null = null): Promise<void> {
    const seen = new Set<THREE.Material | THREE.Material[]>();
    const objects: THREE.Object3D[] = [];
    scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material;
      if (!mat || seen.has(mat)) return;
      seen.add(mat);
      objects.push(o);
    });
    const r = this.renderer;
    const linking: Promise<unknown>[] = [];
    for (let i = 0; i < objects.length; ) {
      await this.roomTurn(room);
      if (this.disposed) return;
      const until = performance.now() + 5;
      r.setRenderTarget(target);
      while (i < objects.length && performance.now() < until) linking.push(r.compileAsync(objects[i++], this.camera, scene));
      r.setRenderTarget(null);
    }
    await Promise.all(linking);
    // reading a program's inputs makes the driver answer, so that is done here rather than at its first use
    for (const p of (r.info.programs ?? []) as unknown as { getUniforms(): unknown; getAttributes(): unknown; isReady(): boolean; read?: boolean }[]) {
      // one that is still being linked belongs to another room, which reads it itself
      if (p.read || !p.isReady()) continue;
      p.read = true;
      await this.roomTurn(room);
      if (this.disposed) return;
      p.getUniforms();
      p.getAttributes();
    }
  }

  /** Draw all of `scene` once where nobody sees it, a few objects at a time, so its geometry is on the GPU. */
  private async drawUnseen(scene: THREE.Scene, target: THREE.WebGLRenderTarget | null, room: Room | null = null): Promise<void> {
    const objects: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if ((o as THREE.Mesh).geometry) objects.push(o);
    });
    const r = this.renderer;
    for (let i = 0; i < objects.length; ) {
      await this.roomTurn(room);
      if (this.disposed) return;
      const until = performance.now() + 5;
      while (i < objects.length && performance.now() < until) {
        const some = objects.slice(i, (i += 12));
        const hidden: THREE.Object3D[] = [];
        const culled: THREE.Object3D[] = [];
        for (const o of some) {
          o.layers.enable(1);
          if (o.frustumCulled) culled.push(o);
          o.frustumCulled = false;
          for (let p: THREE.Object3D | null = o; p; p = p.parent) {
            if (p.visible) continue;
            p.visible = true;
            hidden.push(p);
          }
        }
        r.clippingPlanes = this.noClip;
        r.setRenderTarget(target);
        r.render(scene, this.warmCam);
        r.setRenderTarget(null);
        for (const o of some) o.layers.disable(1);
        for (const o of culled) o.frustumCulled = true;
        for (const o of hidden) o.visible = false;
      }
    }
  }

  /** Drawings arrive in bursts: draw one frame for the burst, not one per texture. */
  private texArrived(): void {
    // a room getting ready out of sight changes nothing on screen
    if (this.texTimer || this.disposed || (this.loaded && !this.rooms.some((r) => !r.warm && this.showing(r)))) return;
    this.texTimer = window.setTimeout(() => {
      this.texTimer = 0;
      this.invalidate();
    }, 120);
  }

  private enter(): void {
    this.ensureInterior();
    if (this.mode === 'idle') this.targetZ = Math.min(this.targetZ, START_Z);
  }

  /** Another frame is needed while a value is still on its way. */
  private settle(a: number, b: number): void {
    if (Math.abs(a - b) > 1e-4) this.busy = true;
  }

  private frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const gap = now - this.last;
    const dt = Math.min(gap / 1000, 0.05);
    // after a slow frame the movement carries on from where it was instead of jumping ahead
    if (gap > 50) for (const t of this.tweens) t.start += Math.min(gap - 50, Math.max(0, now - t.start));
    this.last = now;
    this.busy = this.needsRender || this.tweens.length > 0;
    this.needsRender = false;
    this.updateTweens(now);

    if (this.mode === 'idle' && this.nextDoor) void this.walkTo(this.nextDoor);
    if (this.mode === 'idle') {
      const prev = this.z;
      this.settle(this.targetZ, this.z);
      // under a finger the corridor sticks to it; let go, it glides to a stop
      const held = this.touching && this.dragging;
      this.z += (this.targetZ - this.z) * (1 - Math.exp(-dt * (held ? 14 : 6)));
      this.walked += Math.abs(this.z - prev);
      if (!held || this.axis === 'walk') this.glance *= Math.exp(-Math.abs(this.z - prev) * 1.2);
      const near = this.doorAhead();
      if (near !== this.near) {
        this.near = near;
        this.cb.onNear?.(near ? near.def.id : null);
      }
      this.camera.position.set(0, EYE + this.bob(), this.z);
      const look = this.reduced ? 0.4 : 1;
      const sway = this.pointerInside && !this.touching;
      const most = this.z > BACK_Z ? GLANCE_OUT : GLANCE_IN;
      this.glance = clamp(this.glance, -most, most);
      const turned = Math.min(1, Math.abs(this.glance) / 0.3);
      const yawT = (sway ? -this.ndc.x * 0.18 * look : 0) + this.glance + this.lean(near) * (1 - turned);
      const pitchT = sway ? this.ndc.y * 0.08 * look : 0;
      const k = 1 - Math.exp(-dt * (this.axis === 'look' ? 14 : 4));
      this.settle(yawT, this.yaw);
      this.settle(pitchT, this.pitch);
      this.yaw += (yawT - this.yaw) * k;
      this.pitch += (pitchT - this.pitch) * k;
      this.reportProgress(this.z);
      // raycast only when the pointer or the camera moved
      if (this.pointerMoved || this.busy) this.setHovered(this.pointerInside && !this.dragging && !this.touching ? this.pick() : null);
      this.pointerMoved = false;
    }

    // the front doors swing open as the camera walks up to them
    const ent = clamp((ENT_FAR - this.camera.position.z) / (ENT_FAR - ENT_NEAR), 0, 1);
    const entTarget = this.active === this.scene ? easeInOut(ent) : this.entranceOpen;
    this.settle(entTarget, this.entranceOpen);
    this.entranceOpen += (entTarget - this.entranceOpen) * (1 - Math.exp(-dt * 8));
    const entHover = this.hoverEntrance ? 0.08 : 0;
    for (const p of this.entranceLeaves) {
      const sgn = p.userData.sgn as number;
      p.rotation.y = -sgn * (this.entranceOpen * 1.35 + entHover);
    }

    if (this.mode === 'inside') {
      if (this.pointerMoved && this.active === this.trophyRoom) {
        this.canvas.style.cursor = this.pickTrophy() === null ? '' : 'pointer';
        this.pointerMoved = false;
      }
      // in a room: look around a little with the pointer
      const sway = this.pointerInside && !this.touching && !this.closeTo;
      const yawT = this.officeIn ? this.gaze.yaw : sway ? -this.ndc.x * 0.12 : 0;
      const pitchT = this.officeIn ? this.gaze.pitch : this.closeTo === 'book' ? BOOK_PITCH : sway ? this.ndc.y * 0.05 : 0;
      const k = 1 - Math.exp(-dt * (this.officeIn ? 12 : 3));
      this.settle(yawT, this.yaw);
      this.settle(pitchT, this.pitch);
      this.yaw += (yawT - this.yaw) * k;
      this.pitch += (pitchT - this.pitch) * k;
    }

    const hk = 1 - Math.exp(-dt * 10);
    const t = now / 1000;
    if (this.endPivot && this.endMat) {
      const target = this.hoverOffice ? 1 : 0;
      if (Math.abs(target - this.endHover) > 1e-3) this.busy = true;
      this.endHover += (target - this.endHover) * hk;
      // the leaf swings towards the corridor, so it never sinks into the end wall
      this.endPivot.rotation.y = -(this.endHover * 0.12 + this.endOpen * OPEN_ANGLE);
      if (this.endGlow) this.endGlow.visible = this.endOpen > 0.01;
      warm(this.endMat.color, this.officePaint, this.endHover);
    }
    for (const d of this.doors) {
      const target = d === this.hovered ? 1 : 0;
      if (Math.abs(target - d.hover) > 1e-3 || d.hover > 1e-3) this.busy = true;
      d.hover += (target - d.hover) * hk;
      // like the end door, the leaf swings into the corridor, towards whoever opens it
      d.pivot.rotation.y = d.baseRot - (d.hover * 0.12 + d.open * OPEN_ANGLE);
      warm(d.mat.color, d.paint, d.hover);
      d.signPivot.rotation.z = this.reduced ? 0 : Math.sin(t * 3 + d.index) * 0.05 * d.hover;
    }

    this.frameNo++;
    // a little background work per frame, less while the visitor strolls, none while a door moves
    if (this.slices.length && !this.working && !(this.busy && this.mode === 'idle' && this.frameNo % 3)) {
      this.working = true;
      this.workUntil = performance.now() + SLICE_MS;
      this.nextTask(this.work);
    }
    // the pieces of the void drift for as long as they can be seen
    if (this.voidParts && !this.reduced && (this.active === this.office || this.endOpen > 0)) {
      this.busy = true;
      this.voidParts.update(t);
    }
    if (!this.busy) return;
    // behind the loader there is nothing to see yet, and drawing would wait for every shader
    if (!this.loaded && !this.streetOnly && now - this.born < LOADER_WAIT) {
      this.invalidate();
      return;
    }
    // the front doors hide the corridor until they move
    this.inside.visible = this.entranceOpen > 1e-3 || this.hoverEntrance || this.camera.position.z < BACK_Z;
    this.setLens();
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (this.active === this.scene) {
      for (const p of this.pots) p.rotation.y = this.yaw;
      this.renderPortal();
    }
    // once past the doorway of the void there is something to see behind, too
    const past = this.officeIn && this.camera.position.z < BAL_DOOR_Z - 0.1;
    this.renderer.clippingPlanes = past ? this.openClip : this.active !== this.scene ? this.portalClip : this.noClip;
    this.renderer.render(this.active, this.camera);
  };

  /** The door whose doorway shows its room this frame, if any. */
  private portalDoor(): Door | null {
    if (this.current) return this.current;
    let best: Door | null = null;
    let score = 0.001;
    for (const d of this.doors) {
      const v = d.open + d.hover * 0.1;
      if (v > score) {
        score = v;
        best = d;
      }
    }
    return best;
  }

  /** Limit the portal's drawing to the doorway's rectangle on screen (null: the end door's); nothing outside it is ever shown. False when it is out of view. */
  private scissorToDoor(d: Door | null): boolean {
    const rt = this.portalRT;
    let x0 = 1;
    let y0 = 1;
    let x1 = -1;
    let y1 = -1;
    const p = this.corner;
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      for (let y = 0; y <= DOOR_H; y += DOOR_H) {
        if (d) p.set(d.doorX, y, d.z + (sgn * DOOR_W) / 2, 1);
        else p.set((sgn * DOOR_W * 1.1) / 2, y, this.endZ + END_GAP, 1);
        p.applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix);
        if (p.w < 0.05) {
          // a corner is behind the camera: the doorway may fill the screen
          rt.scissor.set(0, 0, rt.width, rt.height);
          return true;
        }
        x0 = Math.min(x0, p.x / p.w);
        x1 = Math.max(x1, p.x / p.w);
        y0 = Math.min(y0, p.y / p.w);
        y1 = Math.max(y1, p.y / p.w);
      }
    }
    if (x0 >= 1 || x1 <= -1 || y0 >= 1 || y1 <= -1) return false;
    const left = Math.max(0, Math.floor(onScreen(x0, rt.width)) - 2);
    const bottom = Math.max(0, Math.floor(onScreen(y0, rt.height)) - 2);
    rt.scissor.set(left, bottom, Math.max(1, Math.ceil(onScreen(x1, rt.width)) + 2 - left), Math.max(1, Math.ceil(onScreen(y1, rt.height)) + 2 - bottom));
    return true;
  }

  /** Render the room as seen through the open doorway into the portal texture. */
  private renderPortal(): void {
    const atEnd = this.endOpen > 0;
    const d = atEnd ? null : this.portalDoor();
    if (!d && !atEnd) return;
    // a door ajar under the pointer shows plain light until its room is ready
    if (d && d.open === 0 && !this.roomOf(d.def.id).warm) {
      this.portalMat.uniforms.uReady.value = 0;
      return;
    }
    const cam = this.camera;
    cam.updateMatrixWorld();
    const pc = this.portalCam;
    pc.projectionMatrix.copy(cam.projectionMatrix);
    pc.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    pc.matrixWorld.multiplyMatrices(d ? d.toRoom : this.toVoid, cam.matrixWorld);
    pc.matrixWorldInverse.copy(pc.matrixWorld).invert();
    const r = this.renderer;
    if (!this.scissorToDoor(d)) return;
    r.clippingPlanes = this.portalClip;
    r.setRenderTarget(this.portalRT);
    r.render(d ? this.roomBehind(d) : this.office, pc);
    r.setRenderTarget(null);
    r.clippingPlanes = this.noClip;
    this.portalMat.uniforms.uReady.value = 1;
  }

  private resize(): void {
    if (this.closeTo && !matchMedia(this.closeTo === 'board' ? BOARD_VIEW : LAPTOP_VIEW).matches) {
      // no longer room for the page there: step back, as the page moves aside
      this.closeTo = null;
      this.trophyMove++;
      this.yaw = 0;
      this.camera.position.set(0, EYE, BAL_CAM_Z);
    }
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    // a very large window is drawn a little coarser: past this many pixels a modest GPU cannot keep up
    this.renderer.setPixelRatio(Math.min(this.maxRatio, Math.sqrt(MAX_PIXELS / (w * h))));
    this.renderer.setSize(w, h, false);
    this.invalidate();
    this.renderer.getDrawingBufferSize(this.bufSize);
    this.portalRT.setSize(this.bufSize.x, this.bufSize.y);
    this.renderer.initRenderTarget(this.portalRT);
    this.camera.aspect = w / h;
    this.camera.fov = 0;
    this.setLens();
  }

  /**
   * The angle of view. The street keeps the one its poster was drawn with. Inside, tall screens see a
   * little less floor and ceiling and phones on their side come closer, or the doors would be tiny.
   * Where the page is laid over the scene (LAPTOP_VIEW, BOARD_VIEW) it must stay at 62.
   */
  private setLens(): void {
    const aspect = this.camera.aspect;
    const street = aspect < 0.8 ? 74 : 62;
    const inside = aspect < 0.8 ? 68 : aspect > 1 && this.host.clientHeight < 480 ? 46 : 62;
    const k = this.active === this.scene ? clamp((ENT_FAR - this.camera.position.z) / (ENT_FAR - START_Z), 0, 1) : 1;
    const fov = lerp(street, inside, k * k * (3 - 2 * k));
    if (Math.abs(fov - this.camera.fov) < 1e-3) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /* ------------------------------------------------------------------ input */

  private move(dz: number): void {
    this.targetZ = clamp(this.targetZ + dz, this.zMin, this.zMax);
  }

  /** Turn the visitor's head in the void. */
  private look(yaw: number, pitch: number): void {
    this.gaze.yaw += yaw;
    this.gaze.pitch = clamp(this.gaze.pitch + pitch, -1.35, 1.35);
    this.invalidate();
  }

  private setNdc(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  private onWheel = (e: WheelEvent): void => {
    this.ensureInterior();
    if (this.mode === 'inside' && this.officeIn && e.deltaY > 0) return void this.leave();
    if (this.mode !== 'idle') return;
    const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    this.move(-e.deltaY * scale * 0.006);
  };

  private onDown = (e: PointerEvent): void => {
    if (this.dragging && e.pointerId !== this.pointerId) {
      // a second finger: whatever this is, it is not a tap
      this.noTap = true;
      return;
    }
    this.ensureInterior();
    this.pointerId = e.pointerId;
    this.touching = e.pointerType !== 'mouse';
    this.axis = null;
    this.flick = 0;
    this.flickAt = e.timeStamp;
    // a finger on a gliding corridor stops it
    this.rest = this.touching && this.mode === 'idle' ? this.targetZ - this.z : 0;
    this.targetZ -= this.rest;
    this.noTap = Math.abs(this.rest) > 0.25;
    this.pointerInside = true;
    this.setNdc(e);
    this.dragging = true;
    this.dragX = e.clientX;
    this.dragY = e.clientY;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.dragDist = 0;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  private onMove = (e: PointerEvent): void => {
    if (this.dragging && e.pointerId !== this.pointerId) return;
    if (!this.dragging) this.touching = e.pointerType !== 'mouse';
    this.pointerInside = true;
    this.pointerMoved = true;
    if (e.pointerType === 'mouse' || !this.dragging) this.setNdc(e);
    if (!this.dragging) return;
    const dx = e.clientX - this.dragX;
    const dy = e.clientY - this.dragY;
    this.dragX = e.clientX;
    this.dragY = e.clientY;
    this.dragDist = Math.max(this.dragDist, Math.hypot(e.clientX - this.downX, e.clientY - this.downY));
    if (this.mode === 'idle' && !this.touching && this.dragDist > 6) this.move(dy * DRAG_WALK);
    if (this.mode === 'idle' && this.touching) this.swipe(e, dx, dy);
    if (this.mode === 'inside' && this.officeIn) {
      // the void follows the finger: a drag across a wide window turns about half way round
      const k = 3.2 / Math.max(600, this.canvas.clientWidth);
      this.look(dx * k, dy * k);
    }
  };

  /** A finger walks up and down, or turns the head sideways. */
  private swipe(e: PointerEvent, dx: number, dy: number): void {
    if (!this.axis) {
      if (this.dragDist < TAP_SLOP) return;
      this.axis = Math.abs(e.clientX - this.downX) > Math.abs(e.clientY - this.downY) * 1.2 ? 'look' : 'walk';
      if (this.axis === 'walk' && this.rest * dy > 0) this.move(this.rest);
    }
    if (this.axis === 'look') {
      this.glance += (dx * 2.2) / Math.max(360, this.canvas.clientWidth);
      this.invalidate();
      return;
    }
    const ms = Math.max(1, e.timeStamp - this.flickAt);
    this.flick = lerp(dy / ms, this.flick, Math.exp(-ms / 40));
    this.flickAt = e.timeStamp;
    this.move(dy * this.stride());
  }

  /** Metres per pixel of a finger's swipe. */
  private stride(): number {
    return Math.max(DRAG_WALK, SWIPE_WALK / Math.max(1, this.canvas.clientHeight));
  }

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const wasClick = this.dragging && !this.noTap && this.dragDist < (this.touching ? TAP_SLOP : 6);
    // a flick carries on, unless the finger had come to rest
    if (this.mode === 'idle' && this.axis === 'walk' && !this.reduced && e.timeStamp - this.flickAt < 60) {
      this.move(clamp(this.flick * FLICK_MS * this.stride(), -5, 5));
    }
    this.axis = null;
    this.pointerId = null;
    this.dragging = false;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (e.pointerType !== 'mouse') this.pointerInside = false;
    // in the office a click stands up and walks back out
    if (wasClick && this.mode === 'inside' && this.officeIn) return void this.leave();
    if (wasClick && this.mode === 'inside') {
      this.setNdc(e);
      const i = this.pickTrophy();
      if (i !== null) this.cb.onTrophy?.(i);
      return;
    }
    if (!wasClick || this.mode !== 'idle') return;
    this.setNdc(e);
    const d = this.touching ? this.pickNear() : this.pick();
    if (d === 'entrance') this.enter();
    else if (d === 'office') void this.goOffice();
    else if (d) this.focusDoor(d.def.id);
  };

  private onCancel = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.dragging = false;
    this.pointerId = null;
    this.axis = null;
    if (this.touching) this.pointerInside = false;
  };

  private onLeave = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      this.pointerInside = false;
      this.setHovered(null);
    }
  };

  private onKey = (e: KeyboardEvent): void => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Enter' || /^[wsWS]$/.test(e.key)) this.ensureInterior();
    if (e.key === 'Escape' && this.mode === 'inside' && this.officeIn) return void this.leave();
    const inVoid = this.mode === 'inside' && this.officeIn;
    if ((this.mode !== 'idle' && !inVoid) || e.defaultPrevented) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    if (inVoid) {
      const turn = { ArrowLeft: [0.3, 0], ArrowRight: [-0.3, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }[e.key];
      if (!turn) return;
      this.look(turn[0], turn[1]);
      e.preventDefault();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      this.move(-2);
      e.preventDefault();
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      this.move(2);
      e.preventDefault();
    } else if (e.key === 'Enter' && el === this.canvas) {
      if (this.hovered) this.focusDoor(this.hovered.def.id);
      else if (this.hoverOffice) void this.goOffice();
      else if (this.camera.position.z > BACK_Z) this.enter();
    }
  };

  private onVisibility = (): void => {
    if (this.disposed) return;
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
    } else {
      cancelAnimationFrame(this.raf);
      this.last = performance.now();
      this.invalidate();
      this.raf = requestAnimationFrame(this.frame);
    }
  };
}
