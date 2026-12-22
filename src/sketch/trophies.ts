import * as THREE from 'three';
import { hardEdges } from './merge';
import type { MeetingKit } from './meeting';
import { PAL, PAPER, hatch, makeCanvas, pencilLine, rgbStr, seeded, sketchRect, toTexture, wash, type Ctx, type SketchKind } from './textures';

export interface TrophyInfo {
  kind: 'degree' | 'certificate' | 'language';
  label: string;
  meta: string;
}

/** The row of trophies; the camera glides to each one, so these are shared with it. */
export const TROPHY_Z = -2.2;
export const trophyX = (i: number, n: number) => (i - (n - 1) / 2) * 1.2;

/* ------------------------------------------------------------------ textures */

const HAND = 'Caveat, "Segoe Print", cursive';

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

/** Writes `text` centred in a box, wrapped, at the largest size up to `max` that fits. */
function fitText(ctx: Ctx, text: string, cx: number, cy: number, w: number, h: number, max: number): void {
  let size = max;
  let lines: string[] = [];
  for (; size > 14; size -= 2) {
    ctx.font = `700 ${size}px ${HAND}`;
    lines = wrap(ctx, text, w);
    if (lines.length * size * 0.86 <= h && lines.every((l) => ctx.measureText(l).width <= w)) break;
  }
  lines.forEach((l, i) => ctx.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * size * 0.86));
}

/** The engraved brass plate on a pedestal. 512x256. */
export function plaqueTexture(label: string, meta: string, seed = 510): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#e9c974');
  g.addColorStop(0.45, '#fbeab4');
  g.addColorStop(1, '#d9ae52');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,250,228,0.72)';
  ctx.fillRect(20, 20, W - 40, H - 40);
  hatch(ctx, rng, 20, 20, W - 40, H - 40, -Math.PI / 4, 12, 0.14, rgbStr(PAL.honey));
  sketchRect(ctx, rng, 5, 5, W - 10, H - 10, { alpha: 0.85, width: 3.5 });
  sketchRect(ctx, rng, 20, 20, W - 40, H - 40, { alpha: 0.65, width: 2, color: '122,82,24' });
  for (const [x, y] of [[13, 13], [W - 13, 13], [13, H - 13], [W - 13, H - 13]]) {
    ctx.fillStyle = '#7a5218';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#33241a';
  fitText(ctx, label, W / 2, meta ? 94 : H / 2, W - 72, meta ? 122 : 190, 96);
  if (meta) {
    pencilLine(ctx, rng, 130, 164, W - 130, 163, { alpha: 0.8, width: 3, passes: 1, color: rgbStr('#7d5cae') });
    ctx.fillStyle = '#5d3f8c';
    fitText(ctx, meta, W / 2, 199, W - 72, 56, 44);
  }
  return toTexture(c);
}

/** A velvet banner with the room's name in gold. 1024x256. */
export function trophyBannerTexture(title: string, seed = 520): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  ctx.fillStyle = '#6b4f96';
  ctx.fillRect(0, 0, W, H);
  wash(ctx, rng, 0, 0, W, H, '#5b3f88', 0.8);
  hatch(ctx, rng, 0, 0, W, H, 1.2, 9, 0.22, '48,30,78');
  sketchRect(ctx, rng, 6, 6, W - 12, H - 12, { alpha: 0.9, width: 5 });
  sketchRect(ctx, rng, 24, 24, W - 48, H - 48, { alpha: 0.95, width: 5, color: '240,205,110' });
  ctx.fillStyle = '#f0cd6e';
  for (const x of [84, W - 84]) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 15 : 36;
      ctx.lineTo(x + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
    }
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff1c4';
  fitText(ctx, title, W / 2, H / 2, W - 280, 170, 150);
  return toTexture(c);
}

/* ------------------------------------------------------------------ solids */

const Z0 = -3;
const Z1 = 3.2;
const RH = 3.1;
const DOOR_W = 1.15;
const DOOR_H = 2.25;
const WAIN = 1;
const TOP = 0.95;
const PLASTER = 0xfffdf8;

/** Dark, middle and light of a metal. */
type Metal = readonly [number, number, number];
const GOLDS: Metal[] = [
  [0x8f5a14, 0xe5ad33, 0xfff2b0],
  [0x8a4a2a, 0xdc9560, 0xffe2c4],
  [0x86702a, 0xd9c164, 0xfffbd6],
  [0x5f6873, 0xb9c2ca, 0xffffff],
];

type Tint = (n: THREE.Vector3, p: THREE.Vector3, out: THREE.Color) => void;

/** Plain colour, lit from above and a little from the left. */
const matt = (hex: number): Tint => {
  const c = new THREE.Color(hex);
  return (n, _p, out) => out.copy(c).multiplyScalar(0.8 + 0.2 * n.y + 0.09 * n.z - 0.07 * n.x);
};

/** Polished metal: a bright band to the left, a dark one to the right, and light bounced on the far edge. */
const metal = ([d, m, l]: Metal): Tint => {
  const dark = new THREE.Color(d);
  const mid = new THREE.Color(m);
  const light = new THREE.Color(l);
  return (n, _p, out) => {
    const t = n.x * -0.5 + n.y * 0.42 + n.z * 0.75;
    if (t > 0.5) out.lerpColors(mid, light, THREE.MathUtils.smoothstep(t, 0.62, 0.97));
    else out.lerpColors(dark, mid, THREE.MathUtils.smoothstep(t, -0.15, 0.5));
    if (n.x > 0.75) out.lerp(mid, (n.x - 0.75) * 2.4);
  };
};

/** Gathers solids, their silhouettes and pencil lines, so everything is three draw calls. */
class Batch {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly index: number[] = [];
  private readonly hull: number[] = [];
  private readonly hullIndex: number[] = [];
  private readonly lines: number[] = [];

  line(m: THREE.Matrix4 | null, ...p: number[]): void {
    const v = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]);
      if (m) v.applyMatrix4(m);
      this.lines.push(v.x, v.y, v.z);
    }
  }

  /** `ink`: 'edges' draws the hard edges, 'hull' an outline around the silhouette. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, tint: Tint, ink: 'edges' | 'hull' | null = 'edges'): void {
    const p = geo.getAttribute('position');
    const nn = geo.getAttribute('normal');
    const turn = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const c = new THREE.Color();
    // each shared vertex is worked out and stored once; the faces only point at it
    const first = this.pos.length / 3;
    const hullFirst = this.hull.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      n.fromBufferAttribute(nn, i).applyMatrix3(turn).normalize();
      tint(n, v, c);
      this.pos.push(v.x, v.y, v.z);
      this.col.push(c.r, c.g, c.b);
      if (ink === 'hull') this.hull.push(v.x + n.x * 0.0028, v.y + n.y * 0.0028, v.z + n.z * 0.0028);
    }
    const count = geo.index ? geo.index.count : p.count;
    for (let i = 0; i < count; i++) {
      const k = geo.index ? geo.index.getX(i) : i;
      this.index.push(first + k);
      if (ink === 'hull') this.hullIndex.push(hullFirst + k);
    }
    if (ink === 'edges') {
      // kept on the geometry, as leaves and the like are added many times over
      geo.userData.edges ??= hardEdges(geo);
      this.line(m, ...(geo.userData.edges as number[]));
    }
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: number, base?: THREE.Matrix4, ink: 'edges' | null = 'edges'): void {
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (base) m.premultiply(base);
    this.add(new THREE.BoxGeometry(w, h, d), m, matt(color), ink);
  }

  addTo(scene: THREE.Scene): void {
    const geo = (p: number[]) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    // pushed back a little so the pencil lines on its edges stay visible
    const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 };
    const g = geo(this.pos);
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.index);
    const hull = geo(this.hull);
    hull.setIndex(this.hullIndex);
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, ...offset })));
    scene.add(new THREE.Mesh(hull, new THREE.MeshBasicMaterial({ color: 0x3a2f2a, side: THREE.BackSide })));
    scene.add(new THREE.LineSegments(geo(this.lines), new THREE.LineBasicMaterial({ color: 0x2a2826, transparent: true, opacity: 0.6 })));
  }
}

/* ------------------------------------------------------------------ trophies */

const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);

const lathe = (p: [number, number][], seg = 28) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** A flat shape given some thickness, its back at z=0. */
function plate(points: [number, number][], depth: number): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });
}

const star = (r: number, inner: number, n = 5): [number, number][] =>
  Array.from({ length: n * 2 }, (_, i): [number, number] => {
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2;
    const q = i % 2 ? inner : r;
    return [Math.cos(a) * q, Math.sin(a) * q];
  });

function ring(s: Batch, m: THREE.Matrix4, r: number, y: number, n = 28): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    s.line(m, Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(b) * r, y, Math.sin(b) * r);
  }
}

/** The dark wooden foot every trophy stands on. */
function foot(s: Batch, m: THREE.Matrix4, wood: number): void {
  s.add(lathe([[0.001, 0], [0.115, 0], [0.115, 0.022], [0.1, 0.032], [0.095, 0.062], [0.001, 0.062]]), m, matt(wood), 'hull');
  ring(s, m, 0.116, 0.022);
  ring(s, m, 0.096, 0.062);
}

/** A two-handled cup wearing a graduation cap. */
function cup(s: Batch, m: THREE.Matrix4, k: number): void {
  const gold = metal(GOLDS[k % 3]);
  const on = (q: THREE.Matrix4) => m.clone().multiply(q);
  foot(s, m, 0x5a3d2c);
  s.add(
    lathe([[0.075, 0.062], [0.072, 0.075], [0.032, 0.094], [0.018, 0.125], [0.02, 0.137], [0.034, 0.149], [0.02, 0.161], [0.022, 0.172], [0.062, 0.19], [0.098, 0.225], [0.116, 0.27], [0.124, 0.33], [0.134, 0.352], [0.134, 0.36], [0.12, 0.36], [0.108, 0.3], [0.001, 0.29]], 36),
    m,
    gold,
    'hull',
  );
  ring(s, m, 0.135, 0.36, 36);
  ring(s, m, 0.125, 0.332, 36);
  for (const sx of [-1, 1]) {
    // an ear-shaped handle, tucked into the bowl at both ends
    const p = [[0.118, 0.33], [0.165, 0.348], [0.196, 0.315], [0.18, 0.262], [0.135, 0.232], [0.1, 0.236]];
    const curve = new THREE.CatmullRomCurve3(p.map(([x, y]) => new THREE.Vector3(sx * x, y, 0)));
    s.add(new THREE.TubeGeometry(curve, 22, 0.0095, 8), m, gold, 'hull');
  }
  s.add(plate(star(0.043, 0.019), 0.012), on(at(0, 0.283, 0.115, 0.2)), metal(GOLDS[2]));
  // the cap, tipped towards the visitor
  const cap = on(at(0, 0.36, 0, 0.2, 0.16));
  const cloth = [0x3d4a6b, 0x5b3f88, 0x33383f][k % 3];
  s.add(lathe([[0.088, -0.02], [0.084, 0.045], [0.001, 0.045]]), cap, matt(cloth), 'hull');
  s.add(new THREE.BoxGeometry(0.215, 0.012, 0.215), cap.clone().multiply(at(0, 0.052, 0, 0, Math.PI / 4)), matt(cloth));
  s.add(new THREE.SphereGeometry(0.011, 10, 6), cap.clone().multiply(at(0, 0.062, 0)), gold, null);
  s.box(0.09, 0.004, 0.006, 0.045, 0.061, 0.045, 0xf2c33c, cap.clone().multiply(at(0, 0, 0, 0, -0.5)), null);
  const tassel = cap.clone().multiply(at(0.108, 0.03, 0.083));
  s.box(0.005, 0.07, 0.005, 0, 0, 0, 0xf2c33c, tassel, null);
  s.box(0.018, 0.036, 0.014, 0, -0.045, 0, 0xf2c33c, tassel);
}

/** A medal with ribbons inside a laurel wreath, held up on a stand. */
function medal(s: Batch, m: THREE.Matrix4, k: number): void {
  const gold = metal(GOLDS[k % 4]);
  const on = (q: THREE.Matrix4) => m.clone().multiply(q);
  const ribbon = [0x9676c8, 0xd4574b, 0x3f8f9a, 0x3f72b8][k % 4];
  foot(s, m, 0x4b3a4f);
  s.add(lathe([[0.04, 0.062], [0.016, 0.085], [0.014, 0.2]], 20), m, gold, 'hull');
  const cy = 0.3;
  for (const sx of [-1, 1]) {
    const tail: [number, number][] = [[-0.03, 0], [0.03, 0], [0.034, -0.175], [0, -0.15], [-0.034, -0.175]];
    s.add(plate(tail, 0.006), on(at(sx * 0.035, cy - 0.045, 0.014, 0.1, 0, sx * 0.34)), matt(ribbon));
  }
  // pleated rosette, medal, star
  s.add(plate(star(0.128, 0.112, 20), 0.014), on(at(0, cy, 0.014)), matt(ribbon));
  const face = on(at(0, cy, 0.028, Math.PI / 2));
  s.add(lathe([[0.1, 0], [0.1, 0.012], [0.094, 0.02], [0.084, 0.02], [0.078, 0.011], [0.001, 0.013]], 36), face, gold, 'hull');
  ring(s, face, 0.0785, 0.013, 36);
  s.add(plate(star(0.056, 0.025), 0.012), on(at(0, cy, 0.04)), metal(GOLDS[(k + 2) % 4]));
  // the laurel: pairs of leaves climbing each side
  const green = metal(k % 2 ? [0x3f6b3a, 0x7fae6a, 0xe2f0b8] : [0x8f5a14, 0xe5ad33, 0xfff2b0]);
  const outline = Array.from({ length: 10 }, (_, i): [number, number] => {
    const a = (i / 10) * Math.PI * 2;
    return [Math.sin(a) * 0.0135 * (1 - 0.35 * Math.cos(a)), 0.03 + Math.cos(a) * 0.032];
  });
  const leaf = plate(outline, 0.007);
  const R = 0.158;
  for (const sx of [-1, 1]) {
    const arc: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 2 + sx * (0.12 + (i / 8) * 2.45);
      const x = Math.cos(a) * R;
      const y = cy + Math.sin(a) * R;
      arc.push(new THREE.Vector3(x, y, 0.006));
      if (!i) continue;
      const along = a - Math.PI / 2 + (sx > 0 ? Math.PI : 0);
      for (const o of i === 8 ? [0] : [-0.55, 0.55]) s.add(leaf, on(at(x, y, 0.006 + (o > 0 ? 0.003 : 0), 0, 0, along + o)), green);
    }
    s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 20, 0.0045, 6), m, green, null);
  }
}

/** Land blobs as [longitude, latitude, radius] in degrees, seen with longitude 0 in front. */
const LANDS: [number, number, number][][] = [
  // the Americas
  [[-22, 48, 24], [-38, 58, 20], [-10, 60, 15], [-14, 30, 13], [-4, 15, 7], [16, -4, 17], [22, -16, 17], [12, -34, 10], [9, -48, 6], [32, 74, 13], [95, 10, 24], [100, -14, 18], [98, 45, 20], [160, 45, 35], [-140, -25, 17]],
  // Europe and Africa
  [[-20, 54, 6], [-22, 41, 7], [0, 48, 12], [14, 60, 15], [35, 56, 22], [-10, 14, 19], [8, 10, 18], [16, -10, 16], [16, -24, 11], [40, 24, 13], [-68, 72, 12], [65, 45, 28], [72, 20, 12], [-95, 45, 25], [-80, -12, 20], [110, -25, 18]],
];

/** A globe on its stand, with a speech bubble. */
function globe(s: Batch, m: THREE.Matrix4, k: number): void {
  const gold = metal(GOLDS[k % 3]);
  const on = (q: THREE.Matrix4) => m.clone().multiply(q);
  foot(s, m, 0x5a3d2c);
  s.add(lathe([[0.05, 0.062], [0.02, 0.08], [0.014, 0.1], [0.022, 0.115], [0.012, 0.136]], 20), m, gold, 'hull');
  const R = 0.122;
  const c = new THREE.Vector3(-0.015, 0.265, 0);
  const tilt = on(at(c.x, c.y, c.z, 0, 0, -0.35));
  const sea = new THREE.Color(k % 2 ? 0x3e9a95 : 0x4a8fcb);
  const land = new THREE.Color(k % 2 ? 0xe0ae55 : 0x86b85c);
  const blobs = LANDS[k % 2].map(([lon, lat, r]) => {
    const a = (lon * Math.PI) / 180;
    const b = (lat * Math.PI) / 180;
    return { v: new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)), r: (r * Math.PI) / 180 };
  });
  /** Above 0 on land. */
  const height = (p: THREE.Vector3) => {
    let best = -1;
    for (const q of blobs) best = Math.max(best, q.r - p.angleTo(q.v));
    return best + 0.035 * Math.sin(p.x * 17 + 1) * Math.cos(p.y * 19);
  };
  const lit = matt(0xffffff);
  const white = new THREE.Color();
  const sphere = new THREE.SphereGeometry(R, 56, 36);
  const grid = sphere.getAttribute('position');
  const spots = Array.from({ length: grid.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(grid, i).normalize());
  const heights = spots.map(height);
  let spot = 0;
  s.add(
    sphere,
    tilt,
    (n, p, out) => {
      out.copy(sea).lerp(land, THREE.MathUtils.smoothstep(heights[spot++], -0.012, 0.012));
      lit(n, p, white);
      const t = -0.5 * n.x + 0.42 * n.y + 0.75 * n.z;
      out.multiplyScalar(white.r * (0.72 + 0.36 * THREE.MathUtils.clamp(t, 0, 1)));
      if (t > 0.93) out.lerp(white.set(0xffffff), (t - 0.93) * 5);
    },
    'hull',
  );
  // the coastline in pencil: where each face crosses height 0
  const faces = sphere.index!;
  for (let i = 0; i < faces.count; i += 3) {
    const f = [faces.getX(i), faces.getX(i + 1), faces.getX(i + 2)];
    const cut: number[] = [];
    for (let j = 0; j < 3; j++) {
      const a = f[j];
      const b = f[(j + 1) % 3];
      if (heights[a] > 0 === heights[b] > 0) continue;
      cut.push(...spots[a].clone().lerp(spots[b], heights[a] / (heights[a] - heights[b])).normalize().multiplyScalar(R * 1.004).toArray());
    }
    if (cut.length === 6) s.line(tilt, ...cut);
  }
  // the brass meridian and its pins
  s.add(new THREE.TorusGeometry(R + 0.016, 0.006, 8, 40, Math.PI * 1.12), tilt.clone().multiply(at(0, 0, 0, 0, 0, Math.PI / 2 - 0.1)), gold, 'hull');
  for (const y of [-1, 1]) s.add(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 8), tilt.clone().multiply(at(0, y * (R + 0.01), 0)), gold, null);
  // the bubble
  const w = 0.078;
  const h = 0.05;
  const r = 0.026;
  const b: [number, number][] = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
    for (let i = 0; i <= 5; i++) {
      const a = (q + i / 5) * (Math.PI / 2);
      b.push([sx * (w - r) + Math.cos(a) * r, sy * (h - r) + Math.sin(a) * r]);
    }
    if (q === 2) b.push([-0.045, -h], [-0.062, -h - 0.036], [-0.012, -h]);
  });
  const bubble = on(at(0.135, 0.43, 0.05, 0, -0.08));
  s.add(plate(b, 0.018), bubble, matt(k % 2 ? 0xfff3cf : 0xffffff));
  for (let i = -1; i <= 1; i++) s.add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.004, 14), bubble.clone().multiply(at(i * 0.038, 0, 0.02, Math.PI / 2)), matt([0xd4473b, 0x7d5cae, 0x3f72b8][i + 1]), null);
}

/* ------------------------------------------------------------------ the room */

/** The corridor's own sketches, so nothing new has to be drawn. */
const FRAMES: [SketchKind, number][] = [['code', 300], ['bug', 301], ['mountains', 303], ['laptop', 302]];

export interface TrophyParts {
  plaques: THREE.MeshBasicMaterial[];
  heading: THREE.MeshBasicMaterial;
  targets: THREE.Mesh[];
}

/** The trophy room behind the "education" door, built one piece per step so no single task runs long. `plaques` and `heading` can be given new maps on a language change. */
export function* buildTrophies(
  scene: THREE.Scene,
  kit: MeetingKit,
  items: TrophyInfo[],
  title: string,
): Generator<void, TrophyParts> {
  scene.background = new THREE.Color(PAPER);
  const n = items.length;
  const end = trophyX(Math.max(0, n - 1), n);
  // wide enough for the camera to stand beside the last trophy
  const X = Math.max(4.5, end + 0.85);
  const depth = Z1 - Z0;
  const cz = (Z0 + Z1) / 2;
  const s = new Batch();
  const add = <T extends THREE.Object3D>(m: T, x: number, y: number, z: number): T => {
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  const floor = kit.tiled(kit.tex('floorTile'), X * 2, depth, 1.6, 1.6);
  floor.rotation.x = -Math.PI / 2;
  add(floor, 0, 0, cz);
  const ceil = kit.tiled(kit.tex('ceiling'), X * 2, depth, 4, 2);
  ceil.rotation.x = Math.PI / 2;
  add(ceil, 0, RH, cz);
  const stucco = kit.tex('stucco');
  add(kit.tiled(stucco, X * 2, RH, RH, RH, { color: PLASTER }), 0, RH / 2, Z0);
  for (const sx of [-1, 1]) {
    const wall = kit.tiled(stucco, depth, RH, RH, RH, { color: PLASTER });
    wall.rotation.y = (-sx * Math.PI) / 2;
    add(wall, sx * X, RH / 2, cz);
  }
  // the wall with the doorway, in one piece; ShapeGeometry's uvs are metres, as the 1 m tile expects
  const rect = (a: number, b: number, c: number, e: number) => [new THREE.Vector2(a, c), new THREE.Vector2(b, c), new THREE.Vector2(b, e), new THREE.Vector2(a, e)];
  const shape = new THREE.Shape(rect(-X, X, 0, RH));
  shape.holes.push(new THREE.Path(rect(-DOOR_W / 2, DOOR_W / 2, 0.001, DOOR_H).reverse()));
  const front = kit.tiled(stucco, 1, 1, RH, RH, { color: PLASTER });
  front.geometry.dispose();
  front.geometry = new THREE.ShapeGeometry(shape);
  add(front, 0, 0, Z1);

  // wainscot with its pale rail
  const rail = 0xf0ede4;
  const clad = (len: number, x: number, z: number, rot: number) => {
    const m = kit.tiled(kit.tex('cladding'), len, WAIN, 1.8, (WAIN * 4) / 3);
    m.rotation.y = rot;
    add(m, x, WAIN / 2, z);
  };
  clad(X * 2, 0, Z0 + 0.007, 0);
  s.box(X * 2, 0.05, 0.03, 0, WAIN + 0.025, Z0 + 0.015, rail);
  for (const sx of [-1, 1]) {
    clad(depth, sx * (X - 0.007), cz, (-sx * Math.PI) / 2);
    s.box(0.03, 0.05, depth, sx * (X - 0.015), WAIN + 0.025, cz, rail);
  }

  // a velvet drape behind the row, gathered in folds under a brass rod
  const dw = end + 0.62;
  const dTop = 2.08;
  const drape = new THREE.PlaneGeometry(dw * 2, dTop - 0.03, Math.round(dw * 70), 1);
  const dp = drape.getAttribute('position');
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i);
    dp.setZ(i, 0.028 * Math.sin(x * 34 + 1.4 * Math.sin(x * 5)) + 0.01 * Math.sin(x * 13));
  }
  drape.computeVertexNormals();
  const velvet = new THREE.Color(0x6d4f9c);
  s.add(drape, at(0, (dTop + 0.03) / 2, Z0 + 0.09), (v, p, out) => out.copy(velvet).multiplyScalar(0.62 + 0.3 * v.z - 0.24 * v.x + 0.08 * (p.y - 1)), null);
  s.line(null, -dw, 0.03, Z0 + 0.1, -dw, dTop, Z0 + 0.1, dw, 0.03, Z0 + 0.1, dw, dTop, Z0 + 0.1, -dw, 0.03, Z0 + 0.13, dw, 0.03, Z0 + 0.13);
  const brass = metal(GOLDS[0]);
  s.add(new THREE.CylinderGeometry(0.02, 0.02, dw * 2 + 0.16, 12), at(0, dTop, Z0 + 0.12, 0, 0, Math.PI / 2), brass, 'hull');
  for (const sx of [-1, 1]) s.add(new THREE.SphereGeometry(0.042, 16, 12), at(sx * (dw + 0.09), dTop, Z0 + 0.12), brass, 'hull');

  yield;

  const heading = kit.basic(kit.tex('trophyBanner', title));
  add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), heading), 0, 2.55, Z0 + 0.06);
  s.box(2.44, 0.64, 0.04, 0, 2.55, Z0 + 0.035, 0xd9ae52);

  // warm light behind each trophy, soft shadows and the rug: one see-through mesh, its alpha in the vertices
  const fp: number[] = [];
  const fc: number[] = [];
  const fan = (m: THREE.Matrix4, rx: number, ry: number, hex: number, alpha: number) => {
    const c = new THREE.Color(hex);
    const stops = [[0, 1], [0.4, 0.72], [0.72, 0.24], [1, 0]];
    const N = 28;
    const v = new THREE.Vector3();
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < N; i++) {
        for (const [a, q] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) {
          const t = (a / N) * Math.PI * 2;
          v.set(Math.cos(t) * rx * stops[q][0], Math.sin(t) * ry * stops[q][0], 0).applyMatrix4(m);
          fp.push(v.x, v.y, v.z);
          fc.push(c.r, c.g, c.b, alpha * stops[q][1]);
        }
      }
    }
  };

  // the rug along the row
  const rw = end + 0.75;
  const rz0 = -2.75;
  const rz1 = -0.95;
  const slab = (x: number, z0: number, z1: number, y: number, hex: number) => s.box(x * 2, 0.004, z1 - z0, 0, y, (z0 + z1) / 2, hex, undefined, null);
  slab(rw, rz0, rz1, 0.006, 0x7d5cae);
  slab(rw - 0.07, rz0 + 0.07, rz1 - 0.07, 0.009, 0xe6c677);
  slab(rw - 0.1, rz0 + 0.1, rz1 - 0.1, 0.012, 0xa98fd0);
  for (const o of [0, 0.07, 0.1]) {
    const a = rw - o;
    const y = 0.016;
    s.line(null, -a, y, rz0 + o, a, y, rz0 + o, a, y, rz0 + o, a, y, rz1 - o, a, y, rz1 - o, -a, y, rz1 - o, -a, y, rz1 - o, -a, y, rz0 + o);
  }
  const rng = seeded(531);
  for (let i = 0; i < 90; i++) {
    const x = (rng() * 2 - 1) * (rw - 0.3);
    const z = rz0 + 0.2 + rng() * (rz1 - rz0 - 0.4);
    s.line(null, x - 0.03, 0.016, z + 0.015, x + 0.03, 0.016, z - 0.015);
  }

  const count = { degree: 0, certificate: 0, language: 0 };
  const plaques: THREE.MeshBasicMaterial[] = [];
  const targets: THREE.Mesh[] = [];
  const unseen = new THREE.MeshBasicMaterial({ visible: false });
  for (const [i, it] of items.entries()) {
    const x = trophyX(i, n);
    const z = TROPHY_Z;
    fan(at(x, 1.28, Z0 + 0.135), 0.56, 0.72, 0xffe2a0, 0.8);
    fan(at(x + 0.05, 0.018, z + 0.03, -Math.PI / 2), 0.52, 0.5, 0x2a2040, 0.5);
    // the pedestal
    s.box(0.55, 0.09, 0.55, x, 0.045, z, 0xe9e3d6);
    s.box(0.5, 0.79, 0.5, x, 0.485, z, 0xfbf7ed);
    s.box(0.52, 0.018, 0.52, x, 0.103, z, 0xe0b04a);
    s.box(0.55, 0.055, 0.55, x, TOP - 0.0365, z, 0xf4eee0);
    s.box(0.42, 0.009, 0.42, x, TOP - 0.0045, z, 0x8a68bd);
    const pf = z + 0.252;
    const [a, b] = [x - 0.19, x + 0.19];
    s.line(null, a, 0.17, pf, b, 0.17, pf, b, 0.17, pf, b, 0.6, pf, b, 0.6, pf, a, 0.6, pf, a, 0.6, pf, a, 0.17, pf);
    const plaque = kit.basic(kit.tex('plaque', it.label, it.meta, 510 + i));
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.23), plaque), x, 0.755, z + 0.262);
    s.box(0.466, 0.236, 0.008, x, 0.755, z + 0.255, 0xb98a34);
    plaques.push(plaque);
    yield;
    // the trophy
    const m = at(x, TOP, z);
    ({ degree: cup, certificate: medal, language: globe })[it.kind](s, m, count[it.kind]++);
    const t = add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.52, 0.62), unseen), x, 0.76, z);
    t.userData.trophy = i;
    targets.push(t);
    yield;
  }

  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 4));
  scene.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })));

  const small = lathe([[0.05, 0], [0.05, 0.03], [0.014, 0.045], [0.014, 0.1], [0.05, 0.13], [0.066, 0.2], [0.07, 0.24], [0.06, 0.24], [0.001, 0.18]], 14);
  // drawings in frames and glass shelves with small cups along the side walls
  for (const sx of [-1, 1]) {
    [-1.75, 1.5].forEach((z, i) => {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), kit.basic(kit.tex('framed', ...FRAMES[i + (sx > 0 ? 2 : 0)]), { transparent: true, alphaTest: 0.02 }));
      f.rotation.y = (-sx * Math.PI) / 2;
      add(f, sx * (X - 0.02), 1.75, z);
    });
    for (const y of [1.32, 1.86]) {
      s.box(0.24, 0.018, 1.5, sx * (X - 0.12), y, -0.1, 0xc4dedd);
      for (let i = 0; i < 4; i++) {
        const q = at(sx * (X - 0.12), y + 0.009, -0.64 + i * 0.36);
        s.add(small, q, metal(GOLDS[(i + (y > 1.5 ? 1 : 0)) % 4]), 'hull');
        ring(s, q, 0.071, 0.24, 20);
      }
    }
  }

  const pot = kit.basic(kit.tex('pot'), { transparent: true, alphaTest: 0.02 });
  for (const sx of [-1, 1]) add(new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.4), pot), sx * (X - 0.4), 0.7, -2.62);

  // pencil lines along the corners, the skirting and the doorway
  for (const x of [-X + 0.01, X - 0.01]) s.line(null, x, 0, Z0 + 0.01, x, RH, Z0 + 0.01, x, 0.006, Z0, x, 0.006, Z1, x, RH - 0.006, Z0, x, RH - 0.006, Z1);
  s.line(null, -X, 0.006, Z0 + 0.012, X, 0.006, Z0 + 0.012, -X, RH - 0.006, Z0 + 0.01, X, RH - 0.006, Z0 + 0.01);
  const fz = Z1 - 0.012;
  for (const o of [0, 0.03]) {
    const hw = DOOR_W / 2 + o;
    s.line(null, -hw, 0, fz, -hw, DOOR_H + o, fz, hw, 0, fz, hw, DOOR_H + o, fz, -hw, DOOR_H + o, fz, hw, DOOR_H + o, fz);
  }
  yield;
  s.addTo(scene);
  return { plaques, heading, targets };
}
