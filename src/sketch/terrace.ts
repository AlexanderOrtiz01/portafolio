import * as THREE from 'three';
import { hardEdges } from './merge';
import type { MeetingKit } from './meeting';
import { PAL, PAPER, colourPencil, granulate, hatch, makeCanvas, paper, pencilLine, rgbStr, seeded, sketchEllipse, sketchRect, toTexture, tone, washPath, type Ctx } from './textures';

/* ------------------------------------------------------------------ textures */

const HAND = 'Caveat, "Segoe Print", cursive';
const INK = '#2c3a55';

export interface AboutScreen {
  name: string;
  role: string;
  lines: string[];
}

/** Breaks `text` into lines no wider than `width` in the context's current font. */
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...out, line] : out;
}

/** The laptop's display: a small page with a drawn avatar, the name, the role and a few facts. 1024x640. */
export function aboutScreenTexture(info: AboutScreen, seed = 419): THREE.CanvasTexture {
  const W = 1024;
  const H = 640;
  const BAR = 54;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng, '#fdf8ea', 0.5);

  // title bar
  ctx.fillStyle = '#e9e3d3';
  ctx.fillRect(0, 0, W, BAR);
  hatch(ctx, rng, 0, 0, W, BAR, Math.PI / 4, 10, 0.12);
  [PAL.red, PAL.butter, PAL.green].forEach((hex, i) => {
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(36 + i * 36, BAR / 2, 11, 0, Math.PI * 2);
    ctx.fill();
    sketchEllipse(ctx, rng, 36 + i * 36, BAR / 2, 11, 11, { alpha: 0.8, width: 2, passes: 1 });
  });
  ctx.fillStyle = '#fffdf6';
  ctx.fillRect(170, 12, W - 210, 30);
  sketchRect(ctx, rng, 170, 12, W - 210, 30, { alpha: 0.6, width: 2, passes: 1 });
  pencilLine(ctx, rng, 0, BAR, W, BAR, { alpha: 0.8, width: 3 });

  // the avatar: anybody, in pencil
  const ax = 142;
  const ay = 172;
  const R = 88;
  const circle = () => {
    ctx.beginPath();
    ctx.arc(ax, ay, R, 0, Math.PI * 2);
  };
  ctx.save();
  circle();
  ctx.clip();
  washPath(ctx, rng, circle, ax - R, ay - R, R * 2, R * 2, PAL.sky, 0.9);
  const blob = (x: number, y: number, rx: number, ry: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const pen = { alpha: 0.85, width: 3, passes: 1 };
  blob(ax, ay + 92, 66, 48, PAL.blue);
  sketchEllipse(ctx, rng, ax, ay + 92, 66, 48, pen);
  ctx.fillStyle = '#e9b98f';
  ctx.fillRect(ax - 13, ay + 26, 26, 28);
  blob(ax, ay - 14, 42, 44, '#4a3a30');
  blob(ax, ay + 2, 35, 40, '#f0c7a0');
  sketchEllipse(ctx, rng, ax, ay + 2, 35, 40, pen);
  // the fringe
  ctx.fillStyle = '#4a3a30';
  ctx.beginPath();
  ctx.moveTo(ax - 38, ay - 8);
  ctx.quadraticCurveTo(ax - 10, ay - 14, ax + 8, ay - 32);
  ctx.quadraticCurveTo(ax + 20, ay - 16, ax + 38, ay - 8);
  ctx.quadraticCurveTo(ax + 34, ay - 56, ax, ay - 56);
  ctx.quadraticCurveTo(ax - 34, ay - 56, ax - 38, ay - 8);
  ctx.fill();
  for (const s of [-1, 1]) blob(ax + s * 13, ay + 4, 3.6, 4.6, INK);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(ax, ay + 14, 13, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.restore();
  sketchEllipse(ctx, rng, ax, ay, R, R, { alpha: 0.9, width: 4 });

  // name and role
  const x = 262;
  const room = W - x - 40;
  const fit = (text: string, max: number) => {
    ctx.font = `700 ${max}px ${HAND}`;
    ctx.font = `700 ${Math.min(max, (max * room) / Math.max(1, ctx.measureText(text).width))}px ${HAND}`;
  };
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  fit(info.name, 104);
  ctx.fillText(info.name, x, 132);
  const nameW = ctx.measureText(info.name).width;
  pencilLine(ctx, rng, x, 180, x + nameW, 177, { alpha: 0.9, width: 6, color: rgbStr(PAL.red) });
  fit(info.role, 56);
  ctx.fillStyle = '#2f6690';
  ctx.fillText(info.role, x, 222);

  // the facts, as large as they fit
  const top = 284;
  const area = H - top - 24;
  let size = 52;
  let blocks: string[][] = [];
  let step = 0;
  let gap = 0;
  for (; size > 20; size -= 2) {
    ctx.font = `700 ${size}px ${HAND}`;
    blocks = info.lines.map((l) => wrap(ctx, l, W - 156));
    step = size * 0.92;
    gap = size * 0.3;
    if (blocks.reduce((n, b) => n + b.length * step + gap, -gap) <= area) break;
  }
  ctx.font = `700 ${size}px ${HAND}`;
  const used = blocks.reduce((n, b) => n + b.length * step + gap, -gap);
  gap += Math.min(18, (area - used) / Math.max(1, blocks.length));
  const hues = [PAL.red, PAL.blue, PAL.green, PAL.honey, PAL.lilac];
  let y = top + step / 2;
  blocks.forEach((b, i) => {
    ctx.fillStyle = hues[i % hues.length];
    ctx.beginPath();
    ctx.arc(76, y, 11, 0, Math.PI * 2);
    ctx.fill();
    sketchEllipse(ctx, rng, 76, y, 12, 12, { alpha: 0.8, width: 2, passes: 1 });
    ctx.fillStyle = INK;
    for (const l of b) {
      ctx.fillText(l, 108, y);
      y += step;
    }
    y += gap;
  });
  return toTexture(c);
}

/** Long dark slate bricks in running bond. 512x512, tiles both ways. */
export function slateBrickTexture(seed = 421): THREE.CanvasTexture {
  const S = 512;
  const ROWS = 8;
  const COLS = 3;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#a9a6a2');
  const h = S / ROWS;
  const w = S / COLS;
  const hues = ['#5d6067', '#666970', '#575b63', '#6e6c6c', '#61666f'];
  for (let r = 0; r < ROWS; r++) {
    const off = r % 2 ? w / 2 : 0;
    for (let k = 0; k < COLS; k++) {
      const hex = hues[Math.floor(rng() * hues.length)];
      const s = Math.floor(rng() * 1e6);
      const x0 = k * w + off;
      // the brick over the right edge is drawn again at the left
      for (const x of x0 + w > S + 1 ? [x0, x0 - S] : [x0]) {
        const q = seeded(s);
        ctx.fillStyle = hex;
        ctx.fillRect(x + 3, r * h + 3, w - 6, h - 6);
        hatch(ctx, q, x + 3, r * h + 3, w - 6, h - 6, -0.6, 9, 0.2);
        tone(ctx, x + 3, r * h + h - 18, w - 6, 15, 'bottom', 0.3);
        pencilLine(ctx, q, x + 6, r * h + 6, x + w - 6, r * h + 6, { alpha: 0.35, width: 2, passes: 1, color: '235,238,242', overshoot: 0 });
        sketchRect(ctx, q, x + 3, r * h + 3, w - 6, h - 6, { alpha: 0.7, width: 2, passes: 1, overshoot: 0 });
      }
    }
  }
  granulate(ctx, 0, 0, S, S, 0.7);
  colourPencil(ctx, rng, 0, 0, S, S, '#3c4048', 0.12, 11, 0.1);
  return toTexture(c, true);
}

/* ------------------------------------------------------------------ the terrace */

const HALF = 3.5;
const RAIL_Z = -1.2;
const DOOR_Z = 3.2;
const WALL_H = 3.4;
const DOOR_W = 1.15;
const DOOR_H = 2.25;
const RAIL_H = 1.1;
const TOP = 0.775;
/** The laptop's lit area; the camera stops in front of it. */
const SCREEN = { w: 0.48, h: 0.3, y: 0.95, z: 0.6, bezel: 0.012 };

const PENCIL = 0x2a2826;

/** Coloured boxes and pencil lines gathered into one mesh and one line set. */
class Batch {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly linePos: number[] = [];
  private readonly lineCol: number[] = [];

  line(m: THREE.Matrix4 | null, color: number, ...p: number[]): void {
    const c = new THREE.Color(color);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]);
      if (m) v.applyMatrix4(m);
      this.linePos.push(v.x, v.y, v.z);
      this.lineCol.push(c.r, c.g, c.b);
    }
  }

  /** Any geometry, shaded by its face normals; `edges` draws its outline in that colour. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number, edges: number | null = PENCIL): void {
    const c = new THREE.Color(color);
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    g.computeVertexNormals();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const s = 0.8 + 0.2 * n.getY(i) + 0.09 * n.getZ(i) - 0.07 * n.getX(i);
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.col.push(c.r * s, c.g * s, c.b * s);
    }
    g.dispose();
    if (edges !== null) {
      this.line(m, edges, ...hardEdges(geo));
    }
    geo.dispose();
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: number, base?: THREE.Matrix4, edges: number | null = PENCIL): void {
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (base) m.premultiply(base);
    this.add(new THREE.BoxGeometry(w, h, d), m, color, edges);
  }

  addTo(scene: THREE.Scene): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    // pushed back a little so the pencil lines on its edges stay visible
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })));
    const l = new THREE.BufferGeometry();
    l.setAttribute('position', new THREE.Float32BufferAttribute(this.linePos, 3));
    l.setAttribute('color', new THREE.Float32BufferAttribute(this.lineCol, 3));
    scene.add(new THREE.LineSegments(l, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.65 })));
  }
}

/** A dark woven armchair; at turn 0 whoever sits in it looks at -z. */
function wovenChair(s: Batch, x: number, z: number, turn: number): void {
  const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
  const wicker = 0x4b4643;
  const frame = 0x35332f;
  const strand = 0x9a8f86;
  for (const sx of [-1, 1]) {
    s.box(0.035, 0.64, 0.035, sx * 0.26, 0.32, -0.22, frame, m);
    s.box(0.035, 0.42, 0.035, sx * 0.26, 0.21, 0.23, frame, m);
    s.box(0.05, 0.035, 0.5, sx * 0.26, 0.655, 0.01, frame, m);
  }
  s.box(0.54, 0.06, 0.5, 0, 0.43, 0, wicker, m);
  const back = m.clone().multiply(new THREE.Matrix4().makeRotationX(0.14).setPosition(0, 0.44, 0.24));
  s.box(0.54, 0.48, 0.04, 0, 0.24, 0, wicker, back);
  // the weave: crossing strands on the seat and on both faces of the back
  const weave = (at: THREE.Matrix4, w: number, h: number) => {
    const n = 18;
    const step = (w + h) / n;
    for (let i = 1; i < n; i++) {
      const t = i * step;
      const x0 = Math.min(t, w);
      const y0 = t - x0;
      const y1 = Math.min(t, h);
      const x1 = t - y1;
      for (const k of [-1, 1]) s.line(at, strand, k * (x0 - w / 2), y0, 0, k * (x1 - w / 2), y1, 0);
    }
  };
  for (const f of [-1, 1]) weave(back.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.02, f * 0.0215)), 0.5, 0.44);
  weave(m.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.4615, 0.23)), 0.5, 0.46);
}

/** The glass balcony behind the "about" door, built in steps so no single task runs long. `screen` can be given a new map on a language change. */
export function* buildTerrace(scene: THREE.Scene, kit: MeetingKit, info: AboutScreen): Generator<void, { screen: THREE.MeshBasicMaterial }> {
  const SKY = 0xe8eff0;
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(PAPER, 22, 90);
  const s = new Batch();
  const depth = DOOR_Z - RAIL_Z;
  const cz = (DOOR_Z + RAIL_Z) / 2;
  const add = (m: THREE.Object3D, x: number, y: number, z: number) => {
    m.position.set(x, y, z);
    scene.add(m);
  };

  const floor = kit.tiled(kit.tex('paver'), HALF * 2, depth, 2, 2);
  floor.rotation.x = -Math.PI / 2;
  add(floor, 0, 0, cz);
  const stucco = kit.tex('stucco');
  const left = kit.tiled(stucco, depth, WALL_H, WALL_H, WALL_H);
  left.rotation.y = Math.PI / 2;
  add(left, -HALF, WALL_H / 2, cz);
  const right = kit.tiled(kit.tex('slateBrick'), depth, WALL_H, 1.1, 1.1);
  right.rotation.y = -Math.PI / 2;
  add(right, HALF, WALL_H / 2, cz);

  // the wall behind, in one piece; ShapeGeometry's uvs are metres, as the 1 m tile expects
  const rect = (a: number, b: number, c: number, e: number) => [new THREE.Vector2(a, c), new THREE.Vector2(b, c), new THREE.Vector2(b, e), new THREE.Vector2(a, e)];
  const shape = new THREE.Shape(rect(-HALF, HALF, 0, WALL_H));
  shape.holes.push(new THREE.Path(rect(-DOOR_W / 2, DOOR_W / 2, 0.001, DOOR_H).reverse()));
  const wall = kit.tiled(stucco, 1, 1, WALL_H, WALL_H);
  wall.geometry.dispose();
  wall.geometry = new THREE.ShapeGeometry(shape);
  add(wall, 0, 0, DOOR_Z);

  yield;
  // beam overhead, kerb below the glass
  s.box(HALF * 2, 0.24, 0.3, 0, 3.28, RAIL_Z + 0.15, 0xf6f2e8);
  s.box(HALF * 2, 0.08, 0.16, 0, 0.04, RAIL_Z, 0xd8d4ca);

  // the railing: grey metal with clear panes; panes and glints share one mesh, their alpha is in the vertices
  const metal = 0x9aa1a8;
  const PANES = 5;
  const pw = (HALF * 2) / PANES;
  s.box(HALF * 2, 0.05, 0.08, 0, RAIL_H, RAIL_Z, metal);
  s.box(HALF * 2, 0.025, 0.04, 0, 0.13, RAIL_Z, metal);
  for (let i = 0; i <= PANES; i++) {
    const x = Math.max(-HALF + 0.03, Math.min(HALF - 0.03, -HALF + i * pw));
    s.box(0.05, RAIL_H - 0.08, 0.05, x, (RAIL_H + 0.06) / 2, RAIL_Z, metal);
  }
  const gp: number[] = [];
  const gc: number[] = [];
  const quad = (p: number[], z: number, hex: number, alpha: number) => {
    const c = new THREE.Color(hex);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      gp.push(p[k * 2], p[k * 2 + 1], z);
      gc.push(c.r, c.g, c.b, alpha);
    }
  };
  const y0 = 0.15;
  const y1 = RAIL_H - 0.03;
  for (let i = 0; i < PANES; i++) {
    const a = -HALF + i * pw + 0.03;
    const b = a + pw - 0.06;
    quad([a, y0, b, y0, b, y1, a, y1], RAIL_Z, 0x8cc4c4, 0.18);
  }
  for (let i = 0; i < PANES; i++) {
    const a = -HALF + i * pw + 0.2 + (i % 2) * 0.35;
    for (const [dx, y, l, t] of [[0, 0.5, 0.42, 0.022], [0.09, 0.46, 0.5, 0.01], [0.42, 0.24, 0.26, 0.014]]) {
      quad([a + dx, y, a + dx + t, y, a + dx + t + l * 0.7, y + l, a + dx + l * 0.7, y + l], RAIL_Z + 0.004, 0xffffff, 0.6);
    }
  }
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  gg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 4));
  const glass = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  glass.renderOrder = 1;
  scene.add(glass);

  yield;
  // the city, its trees and the sky
  const cut = { transparent: true, alphaTest: 0.02 };
  const near = kit.tiled(kit.tex('skyline', 89, 1), 90, 11.25, 45, 11.25, cut);
  const far = kit.tiled(kit.tex('skyline', 131, 0.55), 180, 22, 90, 22, { ...cut, opacity: 0.8 });
  for (const m of [near, far]) {
    // stop short of the tile's top, or the buildings' feet bleed in there as a thin line
    const uv = m.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.98 + 0.005);
  }
  add(near, 0, 0, -30);
  add(far, 6, 4, -58);
  const trees = kit.basic(kit.tex('shrubs'), { transparent: true });
  const row = (n: number, y: number, z: number, shift: number, tall: number) => {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 5.25), trees);
      m.scale.set(i % 2 ? -1 : 1, tall, 1);
      add(m, (i - (n - 1) / 2) * 12.6 + shift, y, z - (i % 2) * 0.4);
    }
  };
  row(6, -5.5, -24, 0, 1);
  row(5, -5.9, -17, 3, 1.33);
  // the sun and the clouds stand where they show around the laptop too, once the camera is close to it
  add(new THREE.Mesh(new THREE.PlaneGeometry(13, 13), kit.basic(kit.tex('sun'), { ...cut, fog: false })), 49, 23, -60);
  [[-37, 15, 15], [-20, 20, 13], [2, 19.5, 14], [21, 19, 11], [30, 8.5, 11], [-9, 10, 10]].forEach(([x, y, w], i) => {
    add(new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), kit.basic(kit.tex('cloud', 600 + (i % 3)), { ...cut, fog: false })), x, y, -40 - i * 0.3);
  });

  yield;
  // the table: dark slats on a metal frame
  const T = { w: 1.5, d: 0.8, z: 0.65 };
  const dark = 0x4a4441;
  const SLATS = 9;
  const sd = T.d / SLATS;
  for (let i = 0; i < SLATS; i++) s.box(T.w - 0.08, 0.025, sd - 0.012, 0, TOP - 0.0125, T.z - T.d / 2 + (i + 0.5) * sd, dark, undefined, 0x1d1b1a);
  s.box(T.w - 0.08, 0.01, T.d - 0.02, 0, TOP - 0.035, T.z, 0x24211f, undefined, null);
  for (const sx of [-1, 1]) {
    s.box(0.04, 0.05, T.d, sx * (T.w / 2 - 0.02), TOP - 0.025, T.z, dark);
    for (const sz of [-1, 1]) s.box(0.045, TOP - 0.05, 0.045, sx * (T.w / 2 - 0.025), (TOP - 0.05) / 2, T.z + sz * (T.d / 2 - 0.025), dark);
  }

  yield;
  // the laptop: silver, its display upright and facing the camera
  const D = SCREEN;
  const silver = 0xc9cdd1;
  const lw = D.w + D.bezel * 2;
  s.box(lw, D.h + D.bezel * 2, 0.01, 0, D.y, D.z - 0.007, 0x3a3e44);
  s.box(lw, 0.011, 0.3, 0, TOP + 0.0055, D.z + 0.15, silver);
  const deck = TOP + 0.011;
  s.box(0.45, 0.001, 0.135, 0, deck + 0.0005, D.z + 0.095, 0x8f959b, undefined, null);
  for (let r = 0; r < 5; r++) {
    for (let k = 0; k < 14; k++) {
      if (r === 4 && k > 3 && k < 10) continue;
      s.box(0.027, 0.002, 0.021, (k - 6.5) * 0.0315, deck + 0.002, D.z + 0.042 + r * 0.0262, 0x3f444b, undefined, null);
    }
  }
  s.box(0.183, 0.002, 0.021, 0, deck + 0.002, D.z + 0.042 + 4 * 0.0262, 0x3f444b, undefined, null);
  s.line(null, 0x6d7379, ...[[-0.07, 0.185, 0.07, 0.185], [0.07, 0.185, 0.07, 0.28], [0.07, 0.28, -0.07, 0.28], [-0.07, 0.28, -0.07, 0.185]].flatMap(([a, b, c, d]) => [a, deck + 0.001, D.z + b, c, deck + 0.001, D.z + d]));
  const screen = kit.basic(kit.tex('aboutScreen', info), { fog: false });
  add(new THREE.Mesh(new THREE.PlaneGeometry(D.w, D.h), screen), 0, D.y, D.z);

  yield;
  // mouse and mug, beside it
  s.add(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Matrix4().makeScale(0.65, 0.6, 1.1).setPosition(0.4, TOP, 0.8), 0x3a3c41, null);
  s.line(null, 0x9aa1a8, 0.4, TOP + 0.031, 0.79, 0.4, TOP + 0.022, 0.758);
  const mug = { x: 0.52, z: 0.36 };
  s.add(new THREE.CylinderGeometry(0.042, 0.033, 0.095, 14), new THREE.Matrix4().makeTranslation(mug.x, TOP + 0.0475, mug.z), 0xffffff);
  s.add(new THREE.CylinderGeometry(0.034, 0.034, 0.002, 14), new THREE.Matrix4().makeTranslation(mug.x, TOP + 0.096, mug.z), 0x6b4630);
  s.add(new THREE.TorusGeometry(0.026, 0.006, 5, 10), new THREE.Matrix4().makeTranslation(mug.x + 0.046, TOP + 0.05, mug.z), 0xf4f1ea, null);

  yield;
  wovenChair(s, -1.12, 0.55, -Math.PI / 2 - 0.3);
  yield;
  wovenChair(s, 1.12, 0.5, Math.PI / 2 + 0.3);

  yield;
  // a low planter in the left corner
  s.box(1.5, 0.36, 0.42, -2.65, 0.18, RAIL_Z + 0.36, 0xcfcac0);
  s.box(1.42, 0.01, 0.34, -2.65, 0.362, RAIL_Z + 0.36, 0x7a5a40, undefined, null);
  const plants = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), kit.basic(kit.tex('flowers'), { transparent: true }));
  plants.renderOrder = 2;
  add(plants, -2.65, 0.59, RAIL_Z + 0.42);

  // soft shadows, one flat mesh
  const sh: number[] = [];
  const flat = (x: number, z: number, w: number, d: number) => {
    const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    sh.push(a, 0.006, c, a, 0.006, e, b, 0.006, e, a, 0.006, c, b, 0.006, e, b, 0.006, c);
  };
  flat(0, T.z, T.w, T.d);
  flat(-1.14, 0.56, 0.6, 0.6);
  flat(1.14, 0.51, 0.6, 0.6);
  flat(-2.65, RAIL_Z + 0.42, 1.6, 0.56);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sh, 3));
  scene.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: PENCIL, transparent: true, opacity: 0.18, depthWrite: false })));

  // pencil lines along the corners and the doorway
  for (const x of [-HALF + 0.01, HALF - 0.01]) s.line(null, PENCIL, x, 0.006, RAIL_Z, x, 0.006, DOOR_Z, x, 0, DOOR_Z - 0.01, x, WALL_H, DOOR_Z - 0.01, x, 0, RAIL_Z, x, WALL_H, RAIL_Z, x, WALL_H, RAIL_Z, x, WALL_H, DOOR_Z);
  const fz = DOOR_Z - 0.012;
  for (const o of [0, 0.03]) {
    const hw = DOOR_W / 2 + o;
    s.line(null, PENCIL, -hw, 0, fz, -hw, DOOR_H + o, fz, hw, 0, fz, hw, DOOR_H + o, fz, -hw, DOOR_H + o, fz, hw, DOOR_H + o, fz);
  }
  s.addTo(scene);
  return { screen };
}
