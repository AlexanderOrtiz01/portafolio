import * as THREE from 'three';
import { hardEdges } from './merge';
import type { MeetingKit } from './meeting';
import { PAL, PAPER, colourPencil, makeCanvas, paper, pencilLine, rgbStr, seeded, sketchEllipse, sketchRect, toTexture, type Ctx } from './textures';

/* ------------------------------------------------------------------ the book */

const HAND = 'Caveat, "Segoe Print", cursive';
const INK = '#2c3a55';

export interface BookInfo {
  title: string;
  lines: string[];
}

/** Breaks `text` where `at` allows it into lines no wider than `width`, in the context's current font. */
function wrap(ctx: Ctx, text: string, width: number, at: RegExp): string[] {
  const out: string[] = [];
  let line = '';
  for (const piece of text.split(at)) {
    if (line && ctx.measureText((line + piece).trimEnd()).width > width) {
      out.push(line.trimEnd());
      line = piece;
    } else line += piece;
  }
  return line ? [...out, line.trimEnd()] : out;
}

/** The open contact book seen flat: the title on the left page, how to get in touch on the right one. 1024x683. */
export function contactBookTexture(info: BookInfo, seed = 449): THREE.CanvasTexture {
  const W = 1024;
  const H = 683;
  const MID = W / 2;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng, '#fbf3dc', 0.5);
  const green = rgbStr(PAL.green);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // the right page's text, as large as it fits; addresses are only broken when they would get too small
  const X = MID + 62;
  const room = W - 48 - X;
  const area = H - 150;
  const TOP = 92;
  let size = 66;
  let blocks: string[][] = [];
  for (const [from, to, at] of [[66, 38, /(?<=\s)/], [58, 16, /(?<=[\s/@])/]] as [number, number, RegExp][]) {
    let fits = false;
    for (size = from; size >= to && !fits; size -= 2) {
      ctx.font = `700 ${size}px ${HAND}`;
      blocks = info.lines.map((l) => wrap(ctx, l, room, at));
      const rows = blocks.reduce((n, b) => n + b.length, 0) + (blocks.length - 1) * 0.6;
      fits = rows * size <= area && blocks.every((b) => b.every((l) => ctx.measureText(l).width <= room));
    }
    size += 2;
    if (fits) break;
  }

  // ruled lines
  for (let y = TOP; y < H - 40; y += 54) {
    pencilLine(ctx, rng, 44, y, MID - 34, y, { alpha: 0.2, width: 2, passes: 1, color: rgbStr(PAL.blue) });
    pencilLine(ctx, rng, MID + 34, y, W - 44, y, { alpha: 0.2, width: 2, passes: 1, color: rgbStr(PAL.blue) });
  }

  // the title and its green underline
  const TX = 62;
  const max = 150;
  ctx.font = `700 ${max}px ${HAND}`;
  ctx.font = `700 ${Math.min(max, (max * (MID - TX - 56)) / Math.max(1, ctx.measureText(info.title).width))}px ${HAND}`;
  ctx.fillStyle = INK;
  ctx.fillText(info.title, TX, 236);
  const tw = ctx.measureText(info.title).width;
  pencilLine(ctx, rng, TX, 274, TX + tw, 267, { alpha: 0.95, width: 9, color: green });
  pencilLine(ctx, rng, TX + 18, 288, TX + tw * 0.72, 283, { alpha: 0.65, width: 5, color: green });

  // an envelope on its way
  const [ex, ey, ew, eh] = [150, 400, 212, 136];
  ctx.save();
  ctx.translate(ex + ew / 2, ey + eh / 2);
  ctx.rotate(-0.08);
  ctx.translate(-ew / 2, -eh / 2);
  ctx.fillStyle = '#fffdf6';
  ctx.fillRect(0, 0, ew, eh);
  ctx.fillStyle = `rgba(${green},0.3)`;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(ew / 2, eh * 0.58);
  ctx.lineTo(ew, 0);
  ctx.fill();
  const pen = { alpha: 0.9, width: 4 };
  sketchRect(ctx, rng, 0, 0, ew, eh, pen);
  pencilLine(ctx, rng, 0, 0, ew / 2, eh * 0.58, pen);
  pencilLine(ctx, rng, ew, 0, ew / 2, eh * 0.58, pen);
  pencilLine(ctx, rng, 0, eh, ew * 0.37, eh * 0.45, { ...pen, alpha: 0.5 });
  pencilLine(ctx, rng, ew, eh, ew * 0.63, eh * 0.45, { ...pen, alpha: 0.5 });
  ctx.fillStyle = PAL.red;
  ctx.beginPath();
  ctx.arc(ew / 2, eh * 0.58, 14, 0, Math.PI * 2);
  ctx.fill();
  sketchEllipse(ctx, rng, ew / 2, eh * 0.58, 14, 14, { alpha: 0.8, width: 2.5, passes: 1 });
  for (let i = 0; i < 3; i++) pencilLine(ctx, rng, -66 + i * 12, 34 + i * 32, -16, 34 + i * 32, { alpha: 0.7, width: 4, passes: 1, color: green });
  ctx.restore();

  // the right page, spread over its height
  ctx.font = `700 ${size}px ${HAND}`;
  const rows = blocks.reduce((n, b) => n + b.length, 0);
  const gap = Math.min(size * 1.5, (area - rows * size) / Math.max(1, blocks.length - 1));
  let y = TOP + (area - rows * size - gap * (blocks.length - 1)) / 2 + size * 0.76;
  const hues = [PAL.red, PAL.blue, PAL.green, PAL.honey, PAL.lilac];
  blocks.forEach((b, i) => {
    const hex = hues[i % hues.length];
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(X - 22, y - size * 0.26, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    for (const l of b) {
      ctx.fillText(l, X, y);
      y += size;
    }
    const last = y - size * 0.78;
    pencilLine(ctx, rng, X, last, X + Math.min(room, ctx.measureText(b[b.length - 1] ?? '').width), last - 2, { alpha: 0.6, width: 4, passes: 1, color: rgbStr(hex) });
    y += gap;
  });

  // the fold, and the pages' edges
  const fold = ctx.createLinearGradient(MID - 76, 0, MID + 76, 0);
  fold.addColorStop(0, 'rgba(92,70,48,0)');
  fold.addColorStop(0.5, 'rgba(92,70,48,0.42)');
  fold.addColorStop(1, 'rgba(92,70,48,0)');
  ctx.fillStyle = fold;
  ctx.fillRect(MID - 76, 0, 152, H);
  pencilLine(ctx, rng, MID, 0, MID, H, { alpha: 0.7, width: 3 });
  colourPencil(ctx, rng, 0, 0, 18, H, '#b99a6b', 0.3, 7, 0.1);
  colourPencil(ctx, rng, W - 18, 0, 18, H, '#b99a6b', 0.3, 7, 0.1);
  for (const o of [6, 12, 18]) for (const x of [o, W - o]) pencilLine(ctx, rng, x, 0, x, H, { alpha: 0.4, width: 2, passes: 1 });
  sketchRect(ctx, rng, 2, 2, W - 4, H - 4, { alpha: 0.8, width: 3 });
  return toTexture(c);
}

/* ------------------------------------------------------------------ the room */

const HALF = 3;
const Z0 = -2.4;
const Z1 = 3.2;
const RH = 3;
const DOOR_W = 1.15;
const DOOR_H = 2.25;
const WAIN = 1;
/** The open book on its stand; the camera ends up looking straight at it. */
const BOOK = { w: 0.6, h: 0.4, y: 1.18, z: -0.6, tilt: (35 * Math.PI) / 180 };
/** The counter: its top's height, and its body along z. */
const DESK = { w: 2.4, top: 0.98, back: -1.12, front: -0.44 };

const PENCIL = 0x2a2826;
const GREEN = 0x6fa866;
const DEEP = 0x3f7a45;
const SLATE = 0x565e69;
const DARK = 0x33373d;
const CHROME = 0xc9ced2;
const BRASS = 0xe0b04c;
const WOODEN = 0xd2a472;
const RAIL = 0xf0ede4;
const PALE = 0xf6f1e6;
const GLOW = 0xffefbf;

const { PI } = Math;
const place = (x: number, y: number, z: number, ry = 0, rx = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z);

/** Coloured solids and pencil lines gathered into one mesh and one line set. */
class Batch {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly lines: number[] = [];

  line(m: THREE.Matrix4 | null, ...p: number[]): void {
    const v = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]);
      if (m) v.applyMatrix4(m);
      this.lines.push(v.x, v.y, v.z);
    }
  }

  /** Any geometry, shaded by its face normals unless it is `lit`. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number, edges = true, lit = false): void {
    const c = new THREE.Color(color);
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    g.computeVertexNormals();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const s = lit ? 1 : 0.8 + 0.2 * n.getY(i) + 0.09 * n.getZ(i) - 0.07 * n.getX(i);
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.col.push(c.r * s, c.g * s, c.b * s);
    }
    g.dispose();
    if (edges) {
      this.line(m, ...hardEdges(geo));
    }
    geo.dispose();
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: number, base?: THREE.Matrix4 | null, edges = true, lit = false): void {
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (base) m.premultiply(base);
    this.add(new THREE.BoxGeometry(w, h, d), m, color, edges, lit);
  }

  rod(r: number, h: number, x: number, y: number, z: number, color: number, base?: THREE.Matrix4 | null, edges = true, sides = 14): void {
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (base) m.premultiply(base);
    this.add(new THREE.CylinderGeometry(r, r, h, sides), m, color, edges);
  }

  /** A slab with rounded corners in its xy plane, `t` thick along z; `soft` rounds its edges, growing it that much all round. */
  slab(w: number, h: number, t: number, r: number, m: THREE.Matrix4, color: number, soft = 0): void {
    const s = new THREE.Shape();
    const [a, b] = [w / 2, h / 2];
    s.moveTo(-a + r, -b);
    s.lineTo(a - r, -b).absarc(a - r, -b + r, r, -PI / 2, 0, false);
    s.lineTo(a, b - r).absarc(a - r, b - r, r, 0, PI / 2, false);
    s.lineTo(-a + r, b).absarc(-a + r, b - r, r, PI / 2, PI, false);
    s.lineTo(-a, -b + r).absarc(-a + r, -b + r, r, PI, PI * 1.5, false);
    this.add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: soft > 0, bevelSize: soft, bevelThickness: soft, bevelSegments: 2, curveSegments: 3 }), m, color);
  }

  addTo(scene: THREE.Scene): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    // pushed back a little so the pencil lines on its edges stay visible
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })));
    const l = new THREE.BufferGeometry();
    l.setAttribute('position', new THREE.Float32BufferAttribute(this.lines, 3));
    scene.add(new THREE.LineSegments(l, new THREE.LineBasicMaterial({ color: PENCIL, transparent: true, opacity: 0.6 })));
  }
}

/** A sofa of `n` seats, `w` wide, its back on the plane z=0 of `m` and facing +z. */
function sofa(s: Batch, m: THREE.Matrix4, w: number, n: number): void {
  const at = (x: number, y: number, z: number, ry = 0, rx = 0) => m.clone().multiply(place(x, y, z, ry, rx));
  for (const x of [-1, 1]) for (const z of [0.1, 0.74]) s.box(0.05, 0.12, 0.05, x * (w / 2 - 0.1), 0.06, z, 0x8a5a34, m);
  s.box(w - 0.1, 0.2, 0.76, 0, 0.22, 0.42, DEEP, m);
  s.slab(w - 0.16, 0.52, 0.12, 0.08, at(0, 0.53, 0.06), DEEP, 0.03);
  for (const x of [-1, 1]) s.slab(0.64, 0.36, 0.1, 0.1, at(x * (w / 2 - 0.09) - 0.05, 0.4, 0.44, PI / 2), GREEN, 0.04);
  const cw = (w - 0.32) / n;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * cw;
    s.slab(cw - 0.08, 0.5, 0.09, 0.06, at(x, 0.45, 0.54, 0, PI / 2), GREEN, 0.038);
    s.slab(cw - 0.08, 0.3, 0.07, 0.08, at(x, 0.67, 0.24, 0, -0.18), GREEN, 0.038);
  }
}

/** The small reception behind the "contact" door, built in steps so no single task runs long. `book` can be given a new map for another language. */
export function* buildReception(scene: THREE.Scene, kit: MeetingKit, info: BookInfo): Generator<void, { book: THREE.MeshBasicMaterial }> {
  scene.background = new THREE.Color(PAPER);
  const s = new Batch();
  const w = HALF * 2;
  const d = Z1 - Z0;
  const cz = (Z0 + Z1) / 2;
  const add = (m: THREE.Object3D, x: number, y: number, z: number) => {
    m.position.set(x, y, z);
    scene.add(m);
  };

  const floor = kit.tiled(kit.tex('floorTile'), w, d, 1.6, 1.6);
  floor.rotation.x = -PI / 2;
  add(floor, 0, 0, cz);
  const runner = kit.tiled(kit.tex('runner'), 1.2, 3.2, 1.2, 1.2);
  runner.rotation.x = -PI / 2;
  add(runner, 0, 0.004, 1.6);
  s.line(null, -0.6, 0.006, 3.2, -0.6, 0.006, 0, -0.6, 0.006, 0, 0.6, 0.006, 0, 0.6, 0.006, 0, 0.6, 0.006, 3.2);
  const ceil = kit.tiled(kit.tex('ceiling'), w, d, 4, 2);
  ceil.rotation.x = PI / 2;
  add(ceil, 0, RH, cz);

  // walls: other rooms lie behind both side ones, so neither has a window; the front one is pierced by the door
  const stucco = kit.tex('stucco');
  const PLASTER = 0xfffdf8;
  for (const sx of [-1, 1]) {
    const side = kit.tiled(stucco, d, RH, RH, RH, { color: PLASTER });
    side.rotation.y = (-sx * PI) / 2;
    add(side, sx * HALF, RH / 2, cz);
  }
  const rect = (x0: number, x1: number, y0: number, y1: number) => [new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)];
  const shape = new THREE.Shape(rect(-HALF, HALF, 0, RH));
  shape.holes.push(new THREE.Path(rect(-DOOR_W / 2, DOOR_W / 2, 0.001, DOOR_H).reverse()));
  const front = kit.tiled(stucco, 1, 1, RH, RH, { color: PLASTER });
  front.geometry.dispose();
  // its uvs are metres
  front.geometry = new THREE.ShapeGeometry(shape);
  add(front, 0, 0, Z1);
  // the wall behind the counter is the accent: soft green plaster
  add(kit.tiled(stucco, w, RH, RH, RH, { color: 0xa9c9a0 }), 0, RH / 2, Z0);

  // slate wainscot with its pale rail on the sides
  for (const sx of [-1, 1]) {
    const m = kit.tiled(kit.tex('cladding'), d, WAIN, 1.8, (WAIN * 4) / 3);
    m.rotation.y = (-sx * PI) / 2;
    add(m, sx * (HALF - 0.007), WAIN / 2, cz);
    s.box(0.03, 0.05, d, sx * (HALF - 0.015), WAIN + 0.025, cz, RAIL);
  }

  yield;
  // behind the counter: a panel of wooden slats, a low cabinet, the key pigeonholes and the clock
  s.box(3.2, RH, 0.012, 0, RH / 2, Z0 + 0.007, 0x9a7047, null, false);
  for (let i = 0; i < 27; i++) s.box(0.075, RH, 0.03, (i - 13) * 0.12, RH / 2, Z0 + 0.028, WOODEN);
  s.box(3, 0.74, 0.34, 0, 0.37, Z0 + 0.21, PALE);
  s.box(3.06, 0.04, 0.38, 0, 0.76, Z0 + 0.21, WOODEN);
  for (const x of [-0.75, 0, 0.75]) s.line(null, x, 0.04, Z0 + 0.384, x, 0.72, Z0 + 0.384);

  yield;
  const kz = Z0 + 0.045;
  const K = { w: 1.62, y0: 1.36, cols: 6, rows: 3, cw: 0.265, ch: 0.215 };
  const kh = K.rows * K.ch;
  s.box(K.w, kh + 0.03, 0.01, 0, K.y0 + kh / 2, kz + 0.005, 0x7d5a38, null, false);
  for (let r = 0; r <= K.rows; r++) s.box(K.w, 0.025, 0.14, 0, K.y0 + r * K.ch, kz + 0.07, PALE);
  for (let i = 0; i <= K.cols; i++) s.box(0.025, kh, 0.138, (i - K.cols / 2) * K.cw, K.y0 + kh / 2, kz + 0.069, PALE);
  const tags = [0xd4473b, 0x3f72b8, 0xf2c33c, DEEP];
  for (let r = 0; r < K.rows; r++) {
    for (let i = 0; i < K.cols; i++) {
      const x = (i - (K.cols - 1) / 2) * K.cw;
      const y = K.y0 + r * K.ch;
      const k = (i * 5 + r * 7) % 4;
      if (k < 2) {
        // a key on its hook with a coloured tag
        s.box(0.012, 0.05, 0.006, x, y + 0.15, kz + 0.05, BRASS, null, false);
        s.box(0.045, 0.07, 0.008, x, y + 0.09, kz + 0.05, tags[(i + r) % 4]);
      } else if (k === 2) {
        // letters waiting
        for (let j = 0; j < 3; j++) s.box(0.012, 0.13 - j * 0.015, 0.1, x - 0.05 + j * 0.03, y + 0.08 - j * 0.007, kz + 0.06, [0xfffdf5, 0xf4dc8e, 0xc8dcea][j]);
      }
    }
  }
  yield;
  const clock = place(0, 2.42, kz, 0, PI / 2);
  s.rod(0.2, 0.05, 0, 0.025, 0, DARK, clock, true, 28);
  s.rod(0.175, 0.004, 0, 0.052, 0, 0xfffdf5, clock, true, 28);
  const face = place(0, 2.42, kz + 0.057);
  for (let i = 0; i < 12; i++) {
    const [x, y] = [Math.sin((i / 6) * PI), Math.cos((i / 6) * PI)];
    s.line(face, x * 0.14, y * 0.14, 0, x * 0.162, y * 0.162, 0);
  }
  for (const [a, l, t] of [[-PI / 3, 0.09, 0.016], [PI / 3, 0.13, 0.011]]) {
    const hand = face.clone().multiply(new THREE.Matrix4().makeRotationZ(-a));
    s.box(t, l, 0.003, 0, l / 2 - 0.01, 0.002, DARK, hand, false, true);
  }
  s.rod(0.012, 0.008, 0, 0.058, 0, 0xd4473b, clock, false, 10);

  yield;
  // the counter: slats on slate, a pale top with a line of warm light under it
  const dz = (DESK.back + DESK.front) / 2;
  const dd = DESK.front - DESK.back;
  s.box(DESK.w, DESK.top - 0.04, dd - 0.03, 0, (DESK.top - 0.04) / 2, dz - 0.015, SLATE);
  s.box(DESK.w, 0.08, 0.02, 0, 0.04, DESK.front - 0.02, DARK, null, false);
  for (let i = 0; i < 30; i++) s.box(0.05, 0.79, 0.03, (i - 14.5) * 0.08, 0.485, DESK.front - 0.015, WOODEN);
  s.box(DESK.w, 0.035, 0.018, 0, 0.91, DESK.front - 0.018, GLOW, null, false, true);
  s.box(DESK.w + 0.1, 0.045, dd + 0.06, 0, DESK.top - 0.0225, dz, PALE);

  yield;
  // the book on its little stand
  const lean = place(0, BOOK.y, BOOK.z, 0, -BOOK.tilt);
  const book = kit.basic(kit.tex('contactBook', info));
  const spread = new THREE.Mesh(new THREE.PlaneGeometry(BOOK.w, BOOK.h), book);
  spread.rotation.x = -BOOK.tilt;
  add(spread, 0, BOOK.y, BOOK.z);
  s.box(BOOK.w, BOOK.h, 0.016, 0, 0, -0.01, 0xefe3c4, lean);
  s.box(BOOK.w + 0.04, BOOK.h + 0.04, 0.01, 0, 0, -0.024, DEEP, lean);
  s.box(0.46, 0.34, 0.014, 0, -0.03, -0.037, 0xb98652, lean);
  s.box(0.5, 0.014, 0.075, 0, -0.228, -0.012, 0xb98652, lean);
  for (const x of [-0.16, 0.16]) s.box(0.03, 0.3, 0.02, x, 1.115, -0.8, 0xb98652);

  // on the counter: a bell, pens, cards, a lamp and a plant, all clear of the book
  const T = DESK.top;
  s.rod(0.055, 0.014, 0.5, T + 0.007, -0.62, DARK, null, true, 20);
  s.add(new THREE.SphereGeometry(0.047, 16, 6, 0, PI * 2, 0, PI / 2), place(0.5, T + 0.018, -0.62), BRASS, false);
  s.rod(0.048, 0.006, 0.5, T + 0.018, -0.62, BRASS, null, true, 20);
  s.rod(0.008, 0.016, 0.5, T + 0.07, -0.62, CHROME, null, true, 8);
  s.rod(0.036, 0.1, -0.5, T + 0.05, -0.68, DEEP, null, true, 16);
  s.rod(0.031, 0.002, -0.5, T + 0.101, -0.68, DARK, null, false, 16);
  [[0.14, 0.08, 0x3f72b8], [-0.12, 0.12, 0xd4473b], [0.05, -0.2, BRASS]].forEach(([rz, rx, col], i) => {
    const m = place(-0.51 + i * 0.012, T + 0.02, -0.68).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
    s.rod(0.0055, 0.17, 0, 0.085, 0, col, m, true, 6);
  });
  for (let i = 0; i < 3; i++) s.box(0.1, 0.006, 0.06, 0.74, T + 0.003 + i * 0.006, -0.56, 0xfffdf5);
  s.box(0.06, 0.001, 0.012, 0.735, T + 0.0186, -0.565, DEEP, null, false);
  s.rod(0.075, 0.02, -0.92, T + 0.01, -0.84, BRASS, null, true, 20);
  s.rod(0.01, 0.26, -0.92, T + 0.14, -0.84, BRASS, null, false, 8);
  s.add(new THREE.CylinderGeometry(0.08, 0.14, 0.17, 20, 1, true), place(-0.92, T + 0.33, -0.84), GLOW, true, true);
  const potMat = kit.basic(kit.tex('pot'), { transparent: true });
  for (const [x, y, z, h] of [[0.96, T, -0.84, 0.42], [2.5, 0, -2.05, 1.4], [2.62, 0, 0.62, 1.15]]) {
    const plant = new THREE.Mesh(new THREE.PlaneGeometry(h / 2, h), potMat);
    // after the pencil lines, or its clear corners would hide the ones behind
    plant.renderOrder = 1;
    add(plant, x, y + h / 2, z);
  }

  yield;
  // two warm pendants over the counter's ends
  for (const x of [-0.95, 0.95]) {
    s.rod(0.006, 0.5, x, RH - 0.25, -0.8, DARK, null, false, 6);
    s.add(new THREE.CylinderGeometry(0.04, 0.17, 0.19, 20, 1, true), place(x, RH - 0.58, -0.8), DEEP);
    s.rod(0.15, 0.006, x, RH - 0.67, -0.8, GLOW, null, false, 20);
  }

  const flat: number[] = [];
  const shadow = (x: number, z: number, a: number, b: number) => {
    for (let i = 0; i < 16; i++) {
      const [p, q] = [(i / 16) * PI * 2, ((i + 1) / 16) * PI * 2];
      flat.push(x, 0.014, z, x + Math.cos(q) * a, 0.014, z + Math.sin(q) * b, x + Math.cos(p) * a, 0.014, z + Math.sin(p) * b);
    }
  };

  yield;
  // the waiting corner: rug, sofa with two cushions, coffee table, lamp and a drawing
  const SZ = -0.72;
  s.box(1.3, 0.01, 2.2, -1.95, 0.005, SZ, 0xf1dfb4);
  s.box(1.14, 0.002, 2.04, -1.95, 0.011, SZ, 0xbfd6a8);
  s.box(1.02, 0.002, 1.92, -1.95, 0.0125, SZ, 0xf6ead0);
  yield;
  sofa(s, place(-HALF + 0.05, 0, SZ, PI / 2), 1.9, 2);
  s.slab(0.26, 0.26, 0.04, 0.05, place(-2.52, 0.72, SZ - 0.56, PI / 2 - 0.25, -0.3), 0xf2c33c, 0.035);
  s.slab(0.26, 0.26, 0.04, 0.05, place(-2.52, 0.72, SZ + 0.56, PI / 2 + 0.25, -0.3), 0xf0a878, 0.035);
  shadow(-2.5, SZ, 0.56, 1.05);
  yield;
  const tx = -1.68;
  s.slab(0.4, 0.92, 0.035, 0.12, place(tx, 0.4, SZ, 0, PI / 2), WOODEN);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(0.035, 0.365, 0.035, tx + x * 0.13, 0.183, SZ + z * 0.34, 0x8a5a34);
  shadow(tx, SZ, 0.26, 0.52);
  [[0.3, 0x3f72b8], [0.1, 0xf4dc8e], [-0.15, 0xd4473b]].forEach(([turn, col], i) => {
    const m = place(tx, 0.4 + i * 0.013, SZ + 0.2, turn);
    s.box(0.2, 0.012, 0.27, 0, 0.006, 0, col, m);
    if (i === 2) {
      s.box(0.15, 0.001, 0.05, 0, 0.0126, -0.08, 0xfffdf5, m, false);
      s.line(m, -0.07, 0.014, 0.03, 0.07, 0.014, 0.03, -0.07, 0.014, 0.06, 0.03, 0.014, 0.06);
    }
  });
  s.rod(0.038, 0.085, tx, 0.443, SZ - 0.2, 0xfffdf5);
  s.rod(0.031, 0.002, tx, 0.486, SZ - 0.2, 0x5b3d2a, null, false);

  const [lx, lz] = [-2.6, -1.98];
  s.rod(0.15, 0.025, lx, 0.013, lz, DARK, null, true, 20);
  s.rod(0.013, 1.5, lx, 0.77, lz, DARK, null, false, 8);
  s.add(new THREE.CylinderGeometry(0.14, 0.23, 0.3, 20, 1, true), place(lx, 1.62, lz), GLOW, true, true);
  shadow(lx, lz, 0.24, 0.22);

  const art = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), kit.basic(kit.tex('framed', 'mountains'), { transparent: true }));
  art.rotation.y = PI / 2;
  add(art, -HALF + 0.02, 1.8, SZ);

  yield;
  // an armchair, and over it a round mirror
  sofa(s, place(HALF - 0.05, 0, -0.75, -PI / 2), 0.98, 1);
  shadow(2.5, -0.75, 0.52, 0.56);
  yield;
  // on the wall: x runs along it towards the door, y up and z into the room
  const onWall = (y: number, z: number) => place(HALF, y, z, -PI / 2);
  const mirror = onWall(1.8, -0.75);
  const disc = mirror.clone().multiply(place(0, 0, 0, 0, PI / 2));
  s.rod(0.45, 0.045, 0, 0.0225, 0, WOODEN, disc, true, 36);
  s.add(new THREE.CylinderGeometry(0.375, 0.375, 0.006, 36), disc.clone().multiply(place(0, 0.049, 0)), 0xd3e2e6, true, true);
  // pale strokes of reflected light, each with a pencil line beside it
  for (const [x, y, l, t] of [[-0.13, 0.08, 0.4, 0.05], [-0.04, 0.05, 0.5, 0.018], [0.17, -0.12, 0.26, 0.032]]) {
    const m = mirror.clone().multiply(place(x, y, 0.056)).multiply(new THREE.Matrix4().makeRotationZ(-0.7));
    s.box(t, l, 0.002, 0, 0, 0, 0xf4fafa, m, false, true);
    s.line(m, t / 2 + 0.012, -l * 0.42, 0.002, t / 2 + 0.012, l * 0.36, 0.002);
  }

  // a warm wall lamp between the mirror and the coats
  const lamp = onWall(1.78, 0.12);
  s.box(0.09, 0.16, 0.02, 0, 0, 0.01, BRASS, lamp);
  s.box(0.018, 0.018, 0.13, 0, 0, 0.085, BRASS, lamp, false);
  s.rod(0.01, 0.12, 0, 0.055, 0.15, BRASS, lamp, false, 8);
  s.add(new THREE.CylinderGeometry(0.07, 0.125, 0.19, 18, 1, true), lamp.clone().multiply(place(0, 0.17, 0.15)), GLOW, true, true);

  // the coat rail: a straw hat, a striped scarf and an umbrella hung by its crook
  const rail = onWall(1.86, 1.22);
  s.box(1.16, 0.1, 0.025, 0, 0, 0.0125, WOODEN, rail);
  for (let i = 0; i < 5; i++) s.rod(0.013, 0.1, (i - 2) * 0.25, 0.075, 0, BRASS, rail.clone().multiply(place(0, 0, 0, 0, PI / 2)), true, 8);
  const hat = rail.clone().multiply(place(-0.42, -0.05, 0.05, 0, PI / 2 - 0.16));
  s.rod(0.17, 0.012, 0, 0, 0, 0xe9cf8c, hat, true, 24);
  s.rod(0.1, 0.03, 0, 0.02, 0, 0xd4473b, hat, true, 20);
  s.add(new THREE.CylinderGeometry(0.085, 0.1, 0.07, 20), hat.clone().multiply(place(0, 0.07, 0)), 0xe9cf8c);
  s.box(0.13, 0.03, 0.09, 0, 0.022, 0.075, 0x4f9a94, rail);
  for (const [x, z, rows] of [[-0.035, 0.05, 6], [0.03, 0.1, 8]]) {
    for (let i = 0; i < rows; i++) s.box(0.12, 0.085, 0.022, x, -0.035 - i * 0.085, z, i % 2 ? PALE : 0x4f9a94, rail);
    const end = 0.0075 - rows * 0.085;
    for (let i = 0; i < 7; i++) s.line(rail, x - 0.054 + i * 0.018, end, z, x - 0.057 + i * 0.019, end - 0.045, z);
  }
  const brolly = rail.clone().multiply(place(0.5, 0, 0.085));
  s.add(new THREE.TorusGeometry(0.04, 0.011, 6, 12, PI), brolly.clone().multiply(place(0.04, -0.026, 0)), 0x8a5a34, false);
  s.rod(0.011, 0.16, 0.08, -0.106, 0, 0x8a5a34, brolly, false, 8);
  s.add(new THREE.CylinderGeometry(0.022, 0.05, 0.1, 8), brolly.clone().multiply(place(0.08, -0.23, 0)), 0x3f72b8);
  s.add(new THREE.CylinderGeometry(0.05, 0.012, 0.46, 8), brolly.clone().multiply(place(0.08, -0.51, 0)), 0x3f72b8);
  s.rod(0.007, 0.06, 0.08, -0.77, 0, DARK, brolly, false, 6);

  yield;
  shadow(2.5, -2.05, 0.26, 0.2);
  shadow(2.62, 0.62, 0.22, 0.18);
  shadow(0, dz, 1.36, 0.52);
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
  scene.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: PENCIL, transparent: true, opacity: 0.16, depthWrite: false })));

  // pencil lines along the corners, the skirting and the doorway
  for (const x of [-HALF + 0.01, HALF - 0.01]) s.line(null, x, 0, Z0 + 0.01, x, RH, Z0 + 0.01, x, 0.006, Z0, x, 0.006, Z1, x, RH - 0.006, Z0, x, RH - 0.006, Z1);
  s.line(null, -HALF, 0.006, Z0 + 0.012, HALF, 0.006, Z0 + 0.012, -HALF, RH - 0.006, Z0 + 0.01, HALF, RH - 0.006, Z0 + 0.01);
  const fz = Z1 - 0.012;
  for (const o of [0, 0.03]) {
    const hw = DOOR_W / 2 + o;
    s.line(null, -hw, 0, fz, -hw, DOOR_H + o, fz, hw, 0, fz, hw, DOOR_H + o, fz, -hw, DOOR_H + o, fz, hw, DOOR_H + o, fz);
  }
  s.addTo(scene);
  return { book };
}
