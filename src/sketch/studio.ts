import * as THREE from 'three';
import { hardEdges } from './merge';
import type { MeetingKit } from './meeting';
import { PAL, PAPER, colourPencil, crossHatch, hatch, makeCanvas, paper, pencilLine, rgbStr, seeded, sketchEllipse, sketchRect, toTexture } from './textures';

/* ------------------------------------------------------------------ the slide */

const HAND = 'Caveat, "Segoe Print", cursive';
const INK = '#2c3a55';
const DEEP_TEAL = '#24716d';

export interface SlideInfo {
  kicker: string;
  title: string;
  items: string[];
}

/** One slide of the presentation: kicker, title, the items as pencilled chips and a toolbox. 1024x576. */
export function slideTexture(info: SlideInfo, seed = 433): THREE.CanvasTexture {
  const W = 1024;
  const H = 576;
  const X = 84;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng, '#fdf8ea', 0.5);
  const teal = rgbStr(PAL.teal);

  // the coloured-pencil band and corner
  ctx.fillStyle = `rgba(${teal},0.75)`;
  ctx.fillRect(0, 0, 40, H);
  colourPencil(ctx, rng, 0, 0, 40, H, DEEP_TEAL, 0.5, 8, 0.2);
  pencilLine(ctx, rng, 41, 0, 41, H, { alpha: 0.8, width: 3 });

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const write = (text: string, x: number, y: number, max: number, room: number, color: string) => {
    ctx.font = `700 ${max}px ${HAND}`;
    const size = Math.min(max, (max * room) / Math.max(1, ctx.measureText(text).width));
    ctx.font = `700 ${size}px ${HAND}`;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    return ctx.measureText(text).width;
  };
  write(info.kicker, X, 50, 40, 600, DEEP_TEAL);
  const tw = write(info.title, X, 142, 118, 620, INK);
  pencilLine(ctx, rng, X, 197, X + tw, 192, { alpha: 0.9, width: 7, color: teal });
  pencilLine(ctx, rng, X + 14, 206, X + tw * 0.7, 203, { alpha: 0.6, width: 4, color: teal });

  // the toolbox, with a pencil, a spanner and a ruler showing
  const pen = { alpha: 0.9, width: 4, passes: 1 };
  const tx = 768;
  const ty = 116;
  const part = (cx: number, w: number, h: number, rot: number, hex: string) => {
    ctx.save();
    ctx.translate(tx + cx, ty + 10);
    ctx.rotate(rot);
    ctx.fillStyle = hex;
    ctx.fillRect(-w / 2, -h, w, h);
    sketchRect(ctx, rng, -w / 2, -h, w, h, { ...pen, width: 3 });
    ctx.restore();
  };
  part(30, 18, 78, -0.2, PAL.yellow);
  part(158, 26, 74, 0.16, PAL.peach);
  part(128, 14, 62, -0.05, '#b4babd');
  ctx.strokeStyle = '#7d868c';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(tx + 125, ty - 62, 14, -0.9, Math.PI * 1.25);
  ctx.stroke();
  sketchRect(ctx, rng, tx + 68, ty - 34, 50, 36, { ...pen, width: 6 });
  crossHatch(ctx, rng, tx + 8, ty + 84, 186, 14, 6, 0.35);
  ctx.fillStyle = PAL.teal;
  ctx.fillRect(tx, ty, 188, 86);
  hatch(ctx, rng, tx, ty, 188, 86, -Math.PI / 4, 9, 0.3);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(tx, ty, 188, 26);
  sketchRect(ctx, rng, tx, ty, 188, 86, pen);
  pencilLine(ctx, rng, tx, ty + 27, tx + 188, ty + 27, pen);
  ctx.fillStyle = PAL.butter;
  ctx.fillRect(tx + 80, ty + 17, 28, 24);
  sketchRect(ctx, rng, tx + 80, ty + 17, 28, 24, { ...pen, width: 3 });

  // the items, in two columns of chips once there are more than three
  const n = info.items.length;
  const cols = n > 3 ? 2 : 1;
  const rows = Math.max(1, Math.ceil(n / cols));
  const gap = 20;
  const top = 236;
  const area = 274;
  const cw = (W - X - 60 - gap * (cols - 1)) / cols;
  const ch = Math.min(82, (area - 14 * (rows - 1)) / rows);
  const step = ch + Math.min(18, rows > 1 ? (area - rows * ch) / (rows - 1) : 0);
  const y0 = top + (area - (rows - 1) * step - ch) / 2;
  const hues = [PAL.teal, PAL.butter, PAL.sky, PAL.peach, PAL.lime, PAL.lilac];
  info.items.forEach((item, i) => {
    const x = X + (i % cols) * (cw + gap);
    const y = y0 + Math.floor(i / cols) * step;
    const hex = hues[i % hues.length];
    ctx.fillStyle = `rgba(${rgbStr(hex)},0.24)`;
    ctx.fillRect(x, y, cw, ch);
    hatch(ctx, rng, x, y, cw, ch, -Math.PI / 4, 13, 0.16, rgbStr(hex));
    sketchRect(ctx, rng, x, y, cw, ch, { alpha: 0.8, width: 3 });
    const r = Math.min(15, ch * 0.24);
    const cy = y + ch / 2;
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(x + 32, cy, r, 0, Math.PI * 2);
    ctx.fill();
    sketchEllipse(ctx, rng, x + 32, cy, r, r, { alpha: 0.85, width: 2.5, passes: 1 });
    write(item, x + 60, cy, Math.min(48, ch * 0.72), cw - 78, INK);
  });

  // page dots
  for (let i = 0; i < info.items.length; i++) {
    const x = W / 2 + 20 + (i - (info.items.length - 1) / 2) * 28;
    if (!i) {
      ctx.fillStyle = PAL.teal;
      ctx.beginPath();
      ctx.arc(x, 544, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    sketchEllipse(ctx, rng, x, 544, 8, 8, { alpha: 0.75, width: 2, passes: 1 });
  }
  return toTexture(c);
}

/* ------------------------------------------------------------------ the room */

const HALF = 3.5;
const Z0 = -3;
const Z1 = 3.2;
const RH = 3.1;
const DOOR_W = 1.15;
const DOOR_H = 2.25;
const WAIN = 1;
/** The TV's lit area; the camera stops in front of it. */
const TV = { w: 2.4, h: 1.35, y: 1.6, z: -2.9, bezel: 0.03 };

const PENCIL = 0x2a2826;
const TEAL = 0x3e9a95;
const SLATE = 0x565e69;
const DARK = 0x33373d;
const CHROME = 0xc9ced2;
const WOODEN = 0xd2a472;
const RAIL = 0xf0ede4;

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

  /** A slab with rounded corners in its xy plane, `t` thick along z. */
  slab(w: number, h: number, t: number, r: number, m: THREE.Matrix4, color: number): void {
    const s = new THREE.Shape();
    const [a, b] = [w / 2, h / 2];
    s.moveTo(-a + r, -b);
    s.lineTo(a - r, -b).absarc(a - r, -b + r, r, -PI / 2, 0, false);
    s.lineTo(a, b - r).absarc(a - r, b - r, r, 0, PI / 2, false);
    s.lineTo(-a + r, b).absarc(-a + r, b - r, r, PI / 2, PI, false);
    s.lineTo(-a, -b + r).absarc(-a + r, -b + r, r, PI, PI * 1.5, false);
    this.add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 3 }), m, color);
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

/** A teal conference chair on a swivel base; at turn 0 whoever sits in it looks at -z. */
function chair(s: Batch, x: number, z: number, turn: number): void {
  const m = place(x, 0, z, turn);
  for (let i = 0; i < 5; i++) {
    const leg = m.clone().multiply(place(0, 0, 0, (i / 5) * PI * 2 + 0.3));
    s.box(0.28, 0.035, 0.045, 0.15, 0.075, 0, CHROME, leg);
    s.box(0.05, 0.055, 0.035, 0.27, 0.028, 0, DARK, leg, false);
  }
  s.rod(0.028, 0.33, 0, 0.25, 0, CHROME, m, false, 8);
  s.slab(0.5, 0.48, 0.075, 0.1, m.clone().multiply(place(0, 0.5, 0, 0, PI / 2)), TEAL);
  s.box(0.07, 0.26, 0.03, 0, 0.54, 0.262, CHROME, m);
  s.slab(0.46, 0.46, 0.055, 0.11, m.clone().multiply(place(0, 0.76, 0.215, 0, 0.12)), TEAL);
  for (const sx of [-1, 1]) {
    s.box(0.03, 0.2, 0.04, sx * 0.265, 0.57, 0.02, CHROME, m);
    s.box(0.05, 0.03, 0.27, sx * 0.265, 0.685, 0.02, DARK, m);
  }
}

/** The presentation room behind the "skills" door, built in steps so no single task runs long. `tv` can be given a new map for another slide or language. */
export function* buildStudio(scene: THREE.Scene, kit: MeetingKit, slide: SlideInfo): Generator<void, { tv: THREE.MeshBasicMaterial }> {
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
  const runner = kit.tiled(kit.tex('runner'), 1.2, 4.8, 1.2, 1.2);
  runner.rotation.x = -PI / 2;
  add(runner, 0, 0.004, 0.8);
  s.line(null, -0.6, 0.006, 3.2, -0.6, 0.006, -1.6, -0.6, 0.006, -1.6, 0.6, 0.006, -1.6, 0.6, 0.006, -1.6, 0.6, 0.006, 3.2);
  const ceil = kit.tiled(kit.tex('ceiling'), w, d, 4, 2);
  ceil.rotation.x = PI / 2;
  add(ceil, 0, RH, cz);

  // walls: plain ones, and the door's in one piece with its opening; ShapeGeometry's uvs are metres
  const stucco = kit.tex('stucco');
  const PLASTER = 0xfffdf8;
  // no windows at the sides: there are other rooms behind them
  for (const sx of [-1, 1]) {
    const side = kit.tiled(stucco, d, RH, RH, RH, { color: PLASTER });
    side.rotation.y = (-sx * PI) / 2;
    add(side, sx * HALF, RH / 2, cz);
  }
  const pierced = (a: number, b: number, hole: [number, number, number, number]) => {
    const rect = (x0: number, x1: number, y0: number, y1: number) => [new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)];
    const shape = new THREE.Shape(rect(a, b, 0, RH));
    shape.holes.push(new THREE.Path(rect(...hole).reverse()));
    const wall = kit.tiled(stucco, 1, 1, RH, RH, { color: PLASTER });
    wall.geometry.dispose();
    wall.geometry = new THREE.ShapeGeometry(shape);
    return wall;
  };
  add(pierced(-HALF, HALF, [-DOOR_W / 2, DOOR_W / 2, 0.001, DOOR_H]), 0, 0, Z1);
  // the far wall is the accent: teal plaster
  add(kit.tiled(stucco, w, RH, RH, RH, { color: 0x86bdb8 }), 0, RH / 2, Z0);

  // slate wainscot with its pale rail on the sides
  for (const sx of [-1, 1]) {
    const m = kit.tiled(kit.tex('cladding'), d, WAIN, 1.8, (WAIN * 4) / 3);
    m.rotation.y = (-sx * PI) / 2;
    add(m, sx * (HALF - 0.007), WAIN / 2, cz);
    s.box(0.03, 0.05, d, sx * (HALF - 0.015), WAIN + 0.025, cz, RAIL);
  }

  yield;
  // wooden slats at either side of the TV
  for (const sx of [-1, 1]) {
    s.box(0.72, RH, 0.012, sx * 1.76, RH / 2, Z0 + 0.007, SLATE, null, false);
    for (let i = 0; i < 7; i++) s.box(0.06, RH, 0.035, sx * (1.43 + i * 0.11), RH / 2, Z0 + 0.03, WOODEN);
  }

  // the TV on its bracket, the speaker bar under it
  const tv = kit.basic(kit.tex('slide', slide));
  add(new THREE.Mesh(new THREE.PlaneGeometry(TV.w, TV.h), tv), 0, TV.y, TV.z);
  s.box(TV.w + TV.bezel * 2, TV.h + TV.bezel * 2, 0.045, 0, TV.y, TV.z - 0.026, 0x2f3338);
  s.box(0.8, 0.5, 0.05, 0, TV.y, Z0 + 0.026, DARK, null, false);
  s.box(1.3, 0.07, 0.08, 0, 0.82, Z0 + 0.045, 0x3f444b);
  for (let i = 0; i < 40; i++) s.line(null, -0.6 + i * 0.0308, 0.795, Z0 + 0.087, -0.6 + i * 0.0308, 0.845, Z0 + 0.087);

  // the media console
  const cn = { w: 3.4, d: 0.36, z: Z0 + 0.24, top: 0.58 };
  s.box(cn.w, 0.04, cn.d + 0.02, 0, cn.top - 0.02, cn.z, WOODEN);
  s.box(cn.w - 0.04, 0.38, cn.d - 0.02, 0, 0.35, cn.z, 0xf3efe5);
  for (const x of [-1.5, 1.5]) s.box(0.05, 0.16, 0.28, x, 0.08, cn.z, SLATE);
  const cf = cn.z + cn.d / 2 - 0.008;
  for (const x of [-0.84, 0, 0.84]) s.line(null, x, 0.16, cf, x, 0.54, cf);
  for (const x of [-1.26, -0.42, 0.42, 1.26]) s.box(0.16, 0.018, 0.015, x, 0.48, cf, SLATE);
  [[0.3, 0.035, TEAL], [0.27, 0.03, 0xf2c33c], [0.24, 0.035, 0xd4473b]].reduce((y, [bw, bh, col]) => {
    s.box(bw, bh, 0.2, -1.45, y + bh / 2, cn.z, col, null);
    return y + bh;
  }, cn.top);
  const pot = kit.basic(kit.tex('pot'), { transparent: true });
  for (const [x, y, z, h] of [[1.5, cn.top, cn.z, 0.6], [2.95, 0, -2.55, 1.44], [-3.05, 0, -2.65, 1.32]]) {
    const plant = new THREE.Mesh(new THREE.PlaneGeometry(h / 2, h), pot);
    // after the pencil lines, or its clear corners would hide the ones behind
    plant.renderOrder = 1;
    add(plant, x, y + h / 2, z);
  }

  yield;
  // the right wall, in its own frame: x runs along z, z comes out into the room
  const wall = place(HALF, 0, 0, -PI / 2);
  const on = (x: number, y: number, out: number, tilt = 0) => wall.clone().multiply(place(x, y, out)).multiply(new THREE.Matrix4().makeRotationZ(tilt));

  // a planning board: columns of cards, some joined by a thread
  const pb = { x: -0.72, y: 1.9, w: 2.3, h: 1.24 };
  s.box(pb.w + 0.1, pb.h + 0.1, 0.03, pb.x, pb.y, 0.016, WOODEN, wall);
  s.box(pb.w, pb.h, 0.012, pb.x, pb.y, 0.034, 0xe6d3ae, wall);
  const TINTS = [0xf6d873, 0x9fd0cb, 0xf3b79a, 0xbfd98f, 0xc9b8e2, 0xa9cce6];
  const pins: [number, number][] = [];
  [3, 2, 3, 1, 2].forEach((n, i) => {
    const x = pb.x - 0.88 + i * 0.44;
    s.box(0.34, 0.07, 0.006, x, pb.y + 0.51, 0.043, i % 2 ? SLATE : TEAL, wall);
    for (let j = 0; j < n; j++) {
      const m = on(x + ((i + j) % 2 ? 0.015 : -0.015), pb.y + 0.28 - j * 0.33, 0.043, (((i * 3 + j * 5) % 5) - 2) * 0.03);
      s.box(0.29, 0.25, 0.005, 0, 0, 0, TINTS[(i * 2 + j) % TINTS.length], m);
      for (let k = 0; k < 3; k++) s.line(m, -0.1, 0.045 - k * 0.05, 0.005, 0.1 - ((i + j + k) % 3) * 0.045, 0.045 - k * 0.05, 0.005);
      s.box(0.026, 0.026, 0.02, 0, 0.095, 0.012, (i + j) % 2 ? 0xd4473b : 0x3f72b8, m);
      if (j === n - 1) pins.push([x, pb.y + 0.375 - j * 0.33]);
    }
  });
  pins.slice(1).forEach(([x, y], i) => s.line(wall, pins[i][0], pins[i][1], 0.068, x, y, 0.068));

  // felt panels that soften the sound, rising and falling like a wave
  const felt = (x: number, y: number, h: number, col: number) => {
    const m = on(x, y, 0.002);
    s.slab(0.36, h, 0.045, 0.09, m, col);
    s.line(m, -0.09, -h / 2 + 0.1, 0.048, -0.09, h / 2 - 0.1, 0.048, 0.09, -h / 2 + 0.1, 0.048, 0.09, h / 2 - 0.1, 0.048);
  };
  felt(-2.42, 1.9, 1.24, 0x86bdb8);
  [0.78, 1.02, 0.86, 0.6, 0.78].forEach((h, i) => felt(0.98 + i * 0.42, 2.24, h, [TEAL, 0xf0c98a, 0x86bdb8, 0xe9a583, SLATE][i]));

  // a shelf under them, with books and a little plant
  const sh = { x: 1.82, y: 1.4, w: 1.9 };
  s.box(sh.w, 0.04, 0.24, sh.x, sh.y, 0.12, WOODEN, wall);
  for (const k of [-1, 1]) s.box(0.04, 0.14, 0.18, sh.x + k * 0.7, sh.y - 0.09, 0.09, SLATE, wall);
  const st = sh.y + 0.02;
  [[0.05, 0.28, TEAL], [0.04, 0.24, 0xf2c33c], [0.06, 0.26, 0xf3efe5], [0.045, 0.3, 0xd4473b], [0.05, 0.23, 0x3f72b8], [0.04, 0.27, 0xa98fd0]].reduce((x, [bw, bh, col]) => {
    s.box(bw, bh, 0.17, x + bw / 2, st + bh / 2, 0.11, col, wall);
    return x + bw + 0.003;
  }, 1.02);
  s.box(0.28, 0.04, 0.18, 1.72, st + 0.02, 0.11, 0x4f9a4a, wall);
  s.box(0.24, 0.035, 0.16, 1.71, st + 0.0575, 0.11, 0xf3efe5, wall);
  s.rod(0.065, 0.11, 2.42, st + 0.055, 0.12, 0xe08a5f, wall);
  for (let i = 0; i < 9; i++) {
    const leaf = on(2.42, st + 0.1, 0.12).multiply(place(0, 0, 0, i * 2.4, i ? 0.35 + (i % 3) * 0.2 : 0)).multiply(place(0, 0.11, 0));
    s.add(new THREE.ConeGeometry(0.026, 0.22, 4), leaf, i % 2 ? 0x4f9a4a : 0x76b35c);
  }

  // drawings on the left wall
  (['code', 'laptop'] as const).forEach((k, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), kit.basic(kit.tex('framed', k), { transparent: true }));
    m.rotation.y = PI / 2;
    add(m, -HALF + 0.02, 1.85, -1.85 + i * 1.15);
  });

  yield;
  // a slim lectern with a microphone
  const lec = place(-2.4, 0, -2.05, 0.35);
  s.box(0.46, 0.04, 0.36, 0, 0.02, 0, SLATE, lec);
  s.box(0.12, 0.95, 0.1, 0, 0.51, 0, WOODEN, lec);
  const desk = lec.clone().multiply(place(0, 1, 0, 0, -0.22));
  s.box(0.54, 0.035, 0.4, 0, 0, 0, WOODEN, desk);
  s.box(0.21, 0.004, 0.28, 0, 0.021, 0, 0xfffdf5, desk);
  s.rod(0.006, 0.14, 0.2, 0.07, 0.12, DARK, desk, false, 6);
  s.rod(0.016, 0.04, 0.2, 0.15, 0.12, DARK, desk, false, 8);

  // the audience: two chairs at a short table in front, two chairs with a side table behind
  const flat: number[] = [];
  const shadow = (x: number, z: number, a: number, b: number) => {
    for (let i = 0; i < 12; i++) {
      const [p, q] = [(i / 12) * PI * 2, ((i + 1) / 12) * PI * 2];
      flat.push(x, 0.008, z, x + Math.cos(q) * a, 0.008, z + Math.sin(q) * b, x + Math.cos(p) * a, 0.008, z + Math.sin(p) * b);
    }
  };
  const seat = (x: number, z: number, turn: number) => {
    chair(s, x, z, turn);
    shadow(x, z, 0.33, 0.33);
  };
  const mug = (x: number, y: number, z: number, col: number) => {
    s.rod(0.038, 0.09, x, y + 0.045, z, col);
    s.rod(0.031, 0.002, x, y + 0.091, z, 0x5b3d2a, null, false);
    s.box(0.028, 0.05, 0.012, x + 0.05, y + 0.047, z, col);
  };
  const note = (x: number, y: number, z: number, turn: number, col: number) => {
    const m = place(x, y, z, turn);
    s.box(0.16, 0.014, 0.22, 0, 0.007, 0, col, m);
    s.box(0.15, 0.003, 0.21, 0.004, 0.0155, 0, 0xfffdf5, m);
    for (let i = 0; i < 5; i++) s.line(m, -0.05, 0.018, -0.07 + i * 0.033, 0.055 - (i % 2) * 0.03, 0.018, -0.07 + i * 0.033);
  };
  for (const sx of [-1, 1]) {
    const tx = sx * 1.62;
    const tz = -1.32;
    const y = 0.74;
    s.slab(1.7, 0.5, 0.04, 0.08, place(tx, y, tz, 0, PI / 2), WOODEN);
    for (const k of [-1, 1]) {
      s.box(0.05, 0.66, 0.05, tx + k * 0.72, 0.36, tz, SLATE);
      s.box(0.07, 0.03, 0.44, tx + k * 0.72, 0.015, tz, SLATE);
    }
    s.box(1.4, 0.24, 0.02, tx, 0.55, tz - 0.12, SLATE);
    shadow(tx, tz, 0.95, 0.34);
    // the laptop's lid is seen from its lit side
    const lap = place(sx * 1.24, y, tz + 0.03, sx * 0.08);
    s.box(0.34, 0.016, 0.23, 0, 0.009, 0.02, 0xb4babd, lap);
    s.box(0.28, 0.003, 0.1, 0, 0.0185, 0, 0x4a525c, lap, false);
    const lid = lap.clone().multiply(place(0, 0.016, -0.1, 0, -0.25));
    s.box(0.34, 0.22, 0.01, 0, 0.11, 0, 0x4a525c, lid);
    s.box(0.31, 0.19, 0.002, 0, 0.112, 0.006, 0xfdf8ea, lid, false, true);
    s.box(0.12, 0.02, 0.002, -0.07, 0.17, 0.008, TEAL, lid, false, true);
    for (let i = 0; i < 4; i++) s.line(lid, -0.13, 0.135 - i * 0.026, 0.008, 0.11 - (i % 2) * 0.07, 0.135 - i * 0.026, 0.008);
    note(sx * 1.95, y, tz + 0.06, sx * -0.2, sx < 0 ? 0xd4473b : 0xf2c33c);
    mug(sx * 1.64, y, tz - 0.06, sx < 0 ? 0x6fa8d6 : 0xd4473b);

    yield;
    seat(sx * 1.2, -0.72, sx * 0.12);
    yield;
    seat(sx * 2, -0.7, sx * 0.3);
    yield;
    seat(sx * 1.2, 0.72, sx * 0.1);
    yield;
    seat(sx * 2.42, 0.76, sx * 0.34);
    yield;
    // the side table
    s.rod(0.24, 0.03, sx * 1.8, 0.535, 0.62, WOODEN);
    s.rod(0.022, 0.5, sx * 1.8, 0.27, 0.62, SLATE, null, false, 8);
    s.rod(0.16, 0.02, sx * 1.8, 0.01, 0.62, SLATE);
    shadow(sx * 1.8, 0.62, 0.26, 0.26);
    mug(sx * 1.8 - 0.09, 0.55, 0.56, sx < 0 ? 0xf2c33c : 0x4f9a4a);
    note(sx * 1.8 + 0.07, 0.55, 0.65, 0.3, sx < 0 ? 0x3f72b8 : 0xa98fd0);

    // a warm line of light over each block of seats
    s.box(0.13, 0.05, 3.2, sx * 1.7, 2.72, -0.3, 0x4a525c);
    s.box(0.1, 0.02, 3.1, sx * 1.7, 2.688, -0.3, 0xffefbf, null, false, true);
    for (const z of [-1.6, 1]) s.line(null, sx * 1.7, 2.745, z, sx * 1.7, RH, z);
  }
  yield;
  shadow(-2.4, -2.05, 0.34, 0.26);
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
  return { tv };
}
