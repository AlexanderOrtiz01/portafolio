import * as THREE from 'three';
import type { TextureFactory } from './texfactory';
import { PAL, PAPER, crossHatch, hatch, makeCanvas, pencilLine, rgbStr, seeded, sketchEllipse, sketchRect, toTexture, wash, type Ctx, type Rng } from './textures';

/* ------------------------------------------------------------------ whiteboard */

const HAND = 'Caveat, "Segoe Print", cursive';
const INK = '#2c3a55';
const NOTES = [PAL.butter, PAL.sky, PAL.pink, PAL.lime, PAL.peach, PAL.lilac, PAL.honey, PAL.sage];

/** A small marker doodle hinting at what the project is; a star when nothing matches. */
function noteIcon(ctx: Ctx, rng: Rng, name: string, x: number, y: number, s: number): void {
  const o = { alpha: 0.9, width: 5, jitter: 1, passes: 1, color: '44,58,85', overshoot: 2 };
  const line = (...p: number[]) => {
    for (let i = 0; i + 3 < p.length; i += 2) pencilLine(ctx, rng, x + p[i] * s, y + p[i + 1] * s, x + p[i + 2] * s, y + p[i + 3] * s, o);
  };
  const ring = (cx: number, cy: number, rx: number, ry = rx) => sketchEllipse(ctx, rng, x + cx * s, y + cy * s, rx * s, ry * s, o);
  if (/qr/i.test(name)) {
    for (const [a, b] of [[-0.9, -0.9], [0.2, -0.9], [-0.9, 0.2]]) line(a, b, a + 0.7, b, a + 0.7, b + 0.7, a, b + 0.7, a, b);
    line(0.3, 0.3, 0.3, 0.9, 0.6, 0.9);
    line(0.6, 0.35, 0.9, 0.35, 0.9, 0.7);
  } else if (/kubo/i.test(name)) {
    line(0, -1, 0.9, -0.5, 0.9, 0.5, 0, 1, -0.9, 0.5, -0.9, -0.5, 0, -1);
    line(-0.9, -0.5, 0, 0, 0.9, -0.5);
    line(0, 0, 0, 1);
  } else if (/dte/i.test(name)) {
    line(-0.65, -1, 0.65, -1, 0.65, 0.9, 0.3, 0.65, 0, 0.9, -0.3, 0.65, -0.65, 0.9, -0.65, -1);
    line(-0.35, -0.55, 0.35, -0.55);
    line(-0.35, -0.15, 0.35, -0.15);
    line(-0.35, 0.25, 0.1, 0.25);
  } else if (/english/i.test(name)) {
    line(-1, -0.8, 1, -0.8, 1, 0.4, -0.1, 0.4, -0.5, 0.95, -0.5, 0.4, -1, 0.4, -1, -0.8);
    line(-0.55, -0.4, 0.55, -0.4);
    line(-0.55, 0, 0.2, 0);
  } else if (/hr/i.test(name)) {
    ring(0, -0.5, 0.42);
    line(-0.85, 0.95, -0.7, 0.35, -0.3, 0.1, 0.3, 0.1, 0.7, 0.35, 0.85, 0.95);
  } else if (/eva/i.test(name)) {
    ring(0, 0.4, 0.5, 0.42);
    for (const [a, b] of [[-0.75, -0.1], [-0.28, -0.6], [0.28, -0.6], [0.75, -0.1]]) ring(a, b, 0.17, 0.23);
  } else if (/calidad|quality|qa/i.test(name)) {
    line(-0.9, -0.9, 0.9, -0.9, 0.9, 0.9, -0.9, 0.9, -0.9, -0.9);
    line(-0.5, 0, -0.1, 0.45, 0.6, -0.5);
  } else {
    const p: number[] = [];
    for (let i = 0; i <= 5; i++) p.push(Math.sin((i * 4 * Math.PI) / 5) * 0.95, -Math.cos((i * 4 * Math.PI) / 5) * 0.95);
    line(...p);
  }
}

/** The meeting room's whiteboard: the title in marker and a sticky note for every project. */
export function whiteboardTexture(title: string, projects: string[], seed = 401): THREE.CanvasTexture {
  const W = 2048;
  const H = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  ctx.fillStyle = '#c3c8cb';
  ctx.fillRect(0, 0, W, H);
  hatch(ctx, rng, 0, 0, W, H, Math.PI / 4, 12, 0.12);
  ctx.fillStyle = '#fdfdfa';
  ctx.fillRect(30, 30, W - 60, H - 90);
  wash(ctx, rng, 30, 30, W - 60, H - 90, PAL.sky, 0.05);
  sketchRect(ctx, rng, 6, 6, W - 12, H - 12, { alpha: 0.85, width: 4 });
  sketchRect(ctx, rng, 30, 30, W - 60, H - 90, { alpha: 0.7, width: 3 });

  // the tray, with markers and an eraser
  pencilLine(ctx, rng, 10, H - 26, W - 10, H - 26, { alpha: 0.6, width: 3 });
  [PAL.red, PAL.blue, PAL.green, '#33383f'].forEach((hex, i) => {
    const x = 1240 + i * 130;
    ctx.fillStyle = '#f7f5ee';
    ctx.fillRect(x, H - 50, 100, 22);
    ctx.fillStyle = hex;
    ctx.fillRect(x, H - 50, 36, 22);
    sketchRect(ctx, rng, x, H - 50, 100, 22, { alpha: 0.8, width: 2, passes: 1 });
  });
  ctx.fillStyle = '#4a4f57';
  ctx.fillRect(1780, H - 54, 130, 28);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  /** The largest size, up to `max`, at which every line fits. */
  const fit = (lines: string[], max: number, width: number) => {
    ctx.font = `700 100px ${HAND}`;
    const widest = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
    return Math.min(max, (width / widest) * 100);
  };
  const size = fit([title], 170, 1400);
  ctx.font = `700 ${size}px ${HAND}`;
  ctx.fillStyle = INK;
  ctx.fillText(title, W / 2, 128);
  const tw = ctx.measureText(title).width;
  pencilLine(ctx, rng, W / 2 - tw / 2, 204, W / 2 + tw / 2, 198, { alpha: 0.9, width: 8, color: rgbStr(PAL.red) });

  const n = projects.length;
  if (!n) return toTexture(c);
  const cols = n <= 3 ? n : Math.ceil(n / 2);
  const rows = Math.ceil(n / cols);
  const gap = 46;
  const top = 236;
  const cw = Math.min(560, (W - 150 - gap * (cols - 1)) / cols);
  const ch = Math.min(420, (H - 80 - top - gap * (rows - 1)) / rows);
  projects.forEach((name, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const x0 = W / 2 - (inRow * cw + (inRow - 1) * gap) / 2;
    const cx = x0 + (i - row * cols) * (cw + gap) + cw / 2;
    const cy = top + row * (ch + gap) + ch / 2;
    const hex = NOTES[i % NOTES.length];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i % 2 ? 1 : -1) * 0.014);
    crossHatch(ctx, rng, -cw / 2 + 12, ch / 2 - 6, cw - 6, 18, 6, 0.35);
    ctx.fillStyle = '#fffdf6';
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    ctx.fillStyle = `rgba(${rgbStr(hex)},0.6)`;
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    hatch(ctx, rng, -cw / 2, -ch / 2, cw, ch, -Math.PI / 4, 14, 0.18, rgbStr(hex));
    sketchRect(ctx, rng, -cw / 2, -ch / 2, cw, ch, { alpha: 0.85, width: 3.5 });
    // a magnet holds it
    ctx.fillStyle = i % 2 ? PAL.blue : PAL.red;
    ctx.beginPath();
    ctx.arc(0, -ch / 2 + 12, 15, 0, Math.PI * 2);
    ctx.fill();
    noteIcon(ctx, rng, name, 0, -ch / 2 + 86, 46);
    // long names go on two lines, split at the space nearest the middle
    let lines = [name];
    const spaces = [...name].flatMap((q, k) => (q === ' ' ? [k] : []));
    if (name.length > 10 && spaces.length) {
      const k = spaces.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
      lines = [name.slice(0, k), name.slice(k + 1)];
    }
    const fs = fit(lines, lines.length > 1 ? 96 : 122, cw - 44);
    ctx.font = `700 ${fs}px ${HAND}`;
    ctx.fillStyle = INK;
    const mid = (-ch / 2 + 140 + ch / 2 - 10) / 2;
    lines.forEach((l, k) => ctx.fillText(l, 0, mid + (k - (lines.length - 1) / 2) * fs * 0.8));
    ctx.restore();
    // a marker arrow on to the next one
    if (i - row * cols < inRow - 1) {
      const a = cx + cw / 2 + 4;
      const b = a + gap - 8;
      const o = { alpha: 0.95, width: 5, passes: 1, color: rgbStr(PAL.red), overshoot: 0 };
      pencilLine(ctx, rng, a, cy, b, cy, o);
      pencilLine(ctx, rng, b, cy, b - 14, cy - 13, o);
      pencilLine(ctx, rng, b, cy, b - 14, cy + 13, o);
    }
  });
  return toTexture(c);
}

/* ------------------------------------------------------------------ the room */

export interface MeetingKit {
  tex: TextureFactory['get'];
  basic(map: THREE.Texture, extra?: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial;
  tiled(tex: THREE.Texture, w: number, h: number, tileW: number, tileH: number, extra?: THREE.MeshBasicMaterialParameters): THREE.Mesh;
}

// The room reaches further to the left, so the board fits beside the page panel.
const X0 = -4.7;
const X1 = 3.5;
const Z0 = -3.4;
const Z1 = 3.2;
const RH = 3.1;
const DOOR_W = 1.15;
const DOOR_H = 2.25;
const WAIN = 1;
const PLASTER = 0xfffdf8;
const WIN = { x0: -0.5, x1: 3, y0: 1.12, y1: 2.65 };
const TABLE = { x: -0.9, z: -1.1, w: 3.5, d: 1.25, y: 0.75 };

type P2 = [number, number];

/** Gathers coloured solids and pencil lines so the whole furniture is one mesh and one line set. */
class Solids {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  readonly lines: number[] = [];
  private readonly c = new THREE.Color();

  private tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, shade: number): void {
    for (const v of [a, b, c]) {
      this.pos.push(v.x, v.y, v.z);
      this.col.push(this.c.r * shade, this.c.g * shade, this.c.b * shade);
    }
  }

  line(...p: number[]): void {
    this.lines.push(...p);
  }

  /** An outline in the matrix's xz plane raised by `h` along its y, shaded face by face. */
  prism(outline: P2[], h: number, m: THREE.Matrix4, color: THREE.ColorRepresentation, edges = true): void {
    this.c.set(color);
    const n = outline.length;
    const lo = outline.map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(m));
    const hi = outline.map(([x, z]) => new THREE.Vector3(x, h, z).applyMatrix4(m));
    const up = new THREE.Vector3(0, 1, 0).transformDirection(m);
    const shadeOf = (v: THREE.Vector3) => 0.8 + 0.2 * v.y + 0.09 * v.z - 0.07 * v.x;
    for (let i = 1; i < n - 1; i++) {
      this.tri(hi[0], hi[i], hi[i + 1], shadeOf(up));
      this.tri(lo[0], lo[i], lo[i + 1], shadeOf(up.clone().negate()));
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const mid = new THREE.Vector3((outline[i][0] + outline[j][0]) / 2, 0, (outline[i][1] + outline[j][1]) / 2);
      const dx = outline[j][0] - outline[i][0];
      const dz = outline[j][1] - outline[i][1];
      const nrm = new THREE.Vector3(dz, 0, -dx);
      if (nrm.dot(mid) < 0) nrm.negate();
      const s = shadeOf(nrm.transformDirection(m));
      this.tri(lo[i], lo[j], hi[j], s);
      this.tri(lo[i], hi[j], hi[i], s);
      if (!edges) continue;
      this.line(...lo[i].toArray(), ...lo[j].toArray(), ...hi[i].toArray(), ...hi[j].toArray());
      if (n <= 4) this.line(...lo[i].toArray(), ...hi[i].toArray());
    }
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, base?: THREE.Matrix4, edges = true): void {
    const m = new THREE.Matrix4().makeTranslation(x, y - h / 2, z);
    if (base) m.premultiply(base);
    this.prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], h, m, color, edges);
  }

  mesh(extra: THREE.MeshBasicMaterialParameters = {}): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    // pushed back a little so the pencil lines on its edges stay visible
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, ...extra });
    mat.forceSinglePass = true;
    return new THREE.Mesh(g, mat);
  }
}

function rounded(w: number, d: number, r: number, steps = 3): P2[] {
  const out: P2[] = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => {
    for (let i = 0; i <= steps; i++) {
      const a = (q + i / steps) * (Math.PI / 2);
      out.push([sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r]);
    }
  });
  return out;
}

const disc = (r: number, n = 8): P2[] => Array.from({ length: n }, (_, i): P2 => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);

/** A swivel chair at (x, z); at turn 0 whoever sits in it looks at -z. */
function chair(s: Solids, x: number, z: number, turn: number): void {
  const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
  const at = (px: number, py: number, pz: number, rx = 0, ry = 0) =>
    m.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(px, py, pz));
  const cloth = 0x4a525e;
  const chrome = 0xc9ced2;
  // star base on castors
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const leg = at(0, 0, 0, 0, a);
    s.box(0.3, 0.035, 0.045, 0.16, 0.085, 0, chrome, leg);
    s.box(0.05, 0.06, 0.035, 0.3, 0.032, 0, 0x33373d, leg, false);
  }
  s.prism(disc(0.028, 6), 0.32, at(0, 0.09, 0), chrome, false);
  s.box(0.24, 0.04, 0.24, 0, 0.415, 0, 0x33373d, m, false);
  s.prism(rounded(0.5, 0.48, 0.1), 0.075, at(0, 0.435, 0), cloth);
  // the back leans away; its outline lies in the prism's xz plane, stood upright
  s.box(0.06, 0.3, 0.03, 0, 0.55, 0.265, chrome, m, false);
  s.prism(rounded(0.46, 0.52, 0.11), 0.055, at(0, 0.8, 0.235, Math.PI / 2 + 0.12), cloth);
  for (const sx of [-1, 1]) {
    s.box(0.03, 0.2, 0.04, sx * 0.27, 0.57, 0.02, chrome, m);
    s.box(0.055, 0.03, 0.27, sx * 0.27, 0.685, 0.02, 0x33373d, m);
  }
}

/** The enclosed meeting room behind the "projects" door, built in steps so no single task runs long. `board` can be given a new map on a language change. */
export function* buildMeetingRoom(scene: THREE.Scene, kit: MeetingKit, projects: string[], title: string): Generator<void, { board: THREE.MeshBasicMaterial }> {
  scene.background = new THREE.Color(PAPER);
  const w = X1 - X0;
  const d = Z1 - Z0;
  const cx = (X0 + X1) / 2;
  const cz = (Z0 + Z1) / 2;
  const s = new Solids();
  const add = (m: THREE.Object3D, x: number, y: number, z: number) => {
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  const floor = kit.tiled(kit.tex('floorTile'), w, d, 1.6, 1.6);
  floor.rotation.x = -Math.PI / 2;
  add(floor, cx, 0, cz);
  const ceil = kit.tiled(kit.tex('ceiling'), w, d, 4, 2);
  ceil.rotation.x = Math.PI / 2;
  add(ceil, cx, RH, cz);

  const stucco = kit.tex('stucco');
  for (const x of [X0, X1]) {
    const wall = kit.tiled(stucco, d, RH, RH, RH, { color: PLASTER });
    wall.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    add(wall, x, RH / 2, cz);
  }
  // a wall in one piece with an opening; ShapeGeometry's uvs are metres, as the 1 m tile expects
  const pierced = (z: number, x0: number, x1: number, y0: number, y1: number) => {
    const rect = (a: number, b: number, c: number, e: number) => [new THREE.Vector2(a, c), new THREE.Vector2(b, c), new THREE.Vector2(b, e), new THREE.Vector2(a, e)];
    const shape = new THREE.Shape(rect(X0, X1, 0, RH));
    shape.holes.push(new THREE.Path(rect(x0, x1, y0, y1).reverse()));
    const wall = kit.tiled(stucco, 1, 1, RH, RH, { color: PLASTER });
    wall.geometry.dispose();
    wall.geometry = new THREE.ShapeGeometry(shape);
    add(wall, 0, 0, z);
  };
  pierced(Z0, WIN.x0, WIN.x1, WIN.y0, WIN.y1);
  pierced(Z1, -DOOR_W / 2, DOOR_W / 2, 0.001, DOOR_H);

  // slate wainscot with its pale rail
  const rail = 0xf0ede4;
  const clad = (len: number, x: number, z: number, rot: number) => {
    const m = kit.tiled(kit.tex('cladding'), len, WAIN, 1.8, (WAIN * 4) / 3);
    m.rotation.y = rot;
    add(m, x, WAIN / 2, z);
  };
  clad(w, cx, Z0 + 0.007, 0);
  clad(d, X0 + 0.007, cz, Math.PI / 2);
  clad(d, X1 - 0.007, cz, -Math.PI / 2);
  s.box(w, 0.05, 0.03, cx, WAIN + 0.025, Z0 + 0.015, rail);
  for (const x of [X0 + 0.015, X1 - 0.015]) s.box(0.03, 0.05, d, x, WAIN + 0.025, cz, rail);

  yield;
  // the window and the city behind it
  const ww = WIN.x1 - WIN.x0;
  const wx = (WIN.x0 + WIN.x1) / 2;
  const wy = (WIN.y0 + WIN.y1) / 2;
  add(new THREE.Mesh(new THREE.PlaneGeometry(26, 14), new THREE.MeshBasicMaterial({ color: 0xd9e8f0 })), 3, 3, -14.5);
  add(kit.tiled(kit.tex('skyline', 89, 1), 24, 6, 24, 6, { transparent: true, alphaTest: 0.02 }), 3, 2.2, -14);
  const frame = 0x4a525c;
  for (const y of [WIN.y0, WIN.y1]) s.box(ww + 0.12, 0.07, 0.1, wx, y, Z0 + 0.02, frame);
  for (let i = 0; i <= 3; i++) s.box(0.06, WIN.y1 - WIN.y0, 0.09, WIN.x0 + (ww * i) / 3, wy, Z0 + 0.02, frame);
  s.box(ww + 0.24, 0.04, 0.18, wx, WIN.y0 - 0.05, Z0 + 0.08, rail);
  for (let i = 0; i < 3; i++) {
    const x = WIN.x0 + (ww * i) / 3;
    for (const k of [0, 0.14]) s.line(x + 0.25 + k, WIN.y0 + 0.45, Z0 + 0.01, x + 0.6 + k, WIN.y0 + 1.05, Z0 + 0.01);
  }

  // the board, left of the page panel
  const board = kit.basic(kit.tex('whiteboard', title, projects));
  add(new THREE.Mesh(new THREE.PlaneGeometry(3.56, 1.78), board), -2.8, 1.94, Z0 + 0.06);
  s.box(3.56, 1.78, 0.04, -2.8, 1.94, Z0 + 0.035, 0xb4babd);
  s.box(3.2, 0.03, 0.1, -2.8, 1.05, Z0 + 0.1, 0xb4babd);

  yield;
  // the table: a wooden top on two slate legs
  const T = TABLE;
  const topAt = new THREE.Matrix4().makeTranslation(T.x, T.y - 0.05, T.z);
  s.prism(rounded(T.w, T.d, 0.14), 0.05, topAt, 0xd2a472);
  for (const sx of [-1, 1]) {
    s.box(0.12, 0.66, 0.6, T.x + sx * 1.1, 0.37, T.z, 0x565e69);
    s.box(0.36, 0.04, 0.8, T.x + sx * 1.1, 0.02, T.z, 0x565e69);
  }
  s.box(2.2, 0.1, 0.06, T.x, 0.6, T.z, 0x565e69);
  const rng = seeded(77);
  for (let i = 0; i < 26; i++) {
    const x = T.x + (rng() - 0.5) * (T.w - 1);
    const z = T.z + (rng() - 0.5) * (T.d - 0.12);
    const l = 0.15 + rng() * 0.3;
    s.line(x - l, T.y + 0.001, z, x + l, T.y + 0.001, z + (rng() - 0.5) * 0.02);
  }

  yield;
  // on the table: a laptop, papers, mugs
  const lap = new THREE.Matrix4().makeRotationY(0.25).setPosition(T.x - 0.75, T.y, T.z + 0.1);
  s.box(0.36, 0.02, 0.25, 0, 0.012, 0, 0xb4babd, lap);
  s.box(0.3, 0.004, 0.12, 0, 0.024, -0.03, 0x4a525c, lap, false);
  const lid = lap.clone().multiply(new THREE.Matrix4().makeRotationX(-0.25).setPosition(0, 0.02, -0.13));
  s.box(0.36, 0.24, 0.012, 0, 0.12, 0, 0x4a525c, lid);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.205), kit.basic(kit.tex('terminal')));
  screen.applyMatrix4(lid.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.122, 0.008)));
  scene.add(screen);
  for (const [x, z, r] of [[-0.15, 0.32, 0.2], [0.02, 0.28, -0.12], [0.75, -0.3, 0.3], [-1.35, 0.3, -0.2], [1, 0.3, 0.1]]) {
    const p = new THREE.Matrix4().makeRotationY(r).setPosition(T.x + x, T.y, T.z + z);
    s.box(0.21, 0.004, 0.297, 0, 0.004 + (x === 0.02 ? 0.005 : 0), 0, 0xfffdf5, p);
    for (let i = 0; i < 5; i++) s.line(...[-0.07, 0.07 - (i % 2) * 0.03].flatMap((q) => new THREE.Vector3(q, 0.013, -0.09 + i * 0.04).applyMatrix4(p).toArray()));
  }
  for (const [x, z, col] of [[-0.35, -0.2, 0xd4473b], [0.42, 0.25, 0x6fa8d6], [1.25, -0.1, 0xf2c33c]]) {
    s.prism(disc(0.04), 0.095, new THREE.Matrix4().makeTranslation(T.x + x, T.y, T.z + z), col);
    s.prism(disc(0.032), 0.002, new THREE.Matrix4().makeTranslation(T.x + x, T.y + 0.096, T.z + z), 0x5b3d2a, false);
    s.box(0.03, 0.05, 0.012, T.x + x + 0.052, T.y + 0.05, T.z + z, col);
  }

  yield;
  // eight chairs, not quite straight, with soft shadows below
  const shade = new Solids();
  const flat = (o: P2[], x: number, z: number) => shade.prism(o, 0, new THREE.Matrix4().makeTranslation(x, 0.006, z), 0x2a2826, false);
  flat(rounded(T.w, T.d, 0.2), T.x, T.z);
  const seat = (x: number, z: number, turn: number) => {
    chair(s, x, z, turn);
    flat(disc(0.32, 12), x, z);
  };
  for (const [i, x] of [-1.1, 0, 1.1].entries()) {
    seat(T.x + x, T.z + T.d / 2 + 0.3, [0.2, -0.12, 0.1][i]);
    seat(T.x + x, T.z - T.d / 2 - 0.3, Math.PI + [-0.1, 0.15, -0.2][i]);
    yield;
  }
  yield;
  seat(T.x - T.w / 2 - 0.35, T.z, -Math.PI / 2 + 0.15);
  seat(T.x + T.w / 2 + 0.35, T.z, Math.PI / 2 - 0.1);
  const shadow = shade.mesh({ vertexColors: false, color: 0x2a2826, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: false });
  scene.add(shadow);

  yield;
  // a long warm lamp over the table (the ceiling's own panels are in its texture); brightened to undo the shading below
  s.box(2.6, 0.05, 0.14, T.x, 2.62, T.z, 0x4a525c);
  s.box(2.5, 0.02, 0.1, T.x, 2.585, T.z, new THREE.Color(0xffefbf).multiplyScalar(1 / 0.6));
  for (const sx of [-1, 1]) s.line(T.x + sx, 2.645, T.z, T.x + sx, RH, T.z);

  // plants in the far corners, clear of the board
  const pot = kit.basic(kit.tex('pot'), { transparent: true });
  add(new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.32), pot), -4.36, 0.66, -2.55);
  add(new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.5), pot), 3.05, 0.75, -2.9);

  // pencil lines along the corners, the skirting and the doorway
  for (const x of [X0 + 0.01, X1 - 0.01]) s.line(x, 0, Z0 + 0.01, x, RH, Z0 + 0.01, x, 0.006, Z0, x, 0.006, Z1, x, RH - 0.006, Z0, x, RH - 0.006, Z1);
  s.line(X0, 0.006, Z0 + 0.012, X1, 0.006, Z0 + 0.012, X0, RH - 0.006, Z0 + 0.01, X1, RH - 0.006, Z0 + 0.01);
  const fz = Z1 - 0.012;
  for (const o of [0, 0.03]) {
    const hw = DOOR_W / 2 + o;
    s.line(-hw, 0, fz, -hw, DOOR_H + o, fz, hw, 0, fz, hw, DOOR_H + o, fz, -hw, DOOR_H + o, fz, hw, DOOR_H + o, fz);
  }
  scene.add(s.mesh());
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(s.lines, 3));
  scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2826, transparent: true, opacity: 0.6 })));
  return { board };
}
