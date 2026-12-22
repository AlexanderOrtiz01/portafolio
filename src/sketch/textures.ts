import * as THREE from 'three';

/**
 * Procedural graphite, coloured-pencil and watercolour textures. Everything is drawn by code on
 * a 2D canvas: confident graphite outlines with varying pressure, lighter construction lines,
 * hatching and tonal smudges for form, then saturated watercolour washes and coloured-pencil
 * hatching on top, on warm cream paper that still shows through.
 */

export const PAPER = '#f3eee3';
export const GRAPHITE = '40,38,36';
export const WOOD = '#c98b4f';

/** The palette: watercolour pigments, as #rrggbb. */
export const PAL = {
  terracotta: '#c4643f',
  ochre: '#d39a3a',
  rose: '#cf6f7a',
  olive: '#8c9a4b',
  amber: '#d9953b',
  honey: '#e0ae55',
  butter: '#f4dc8e',
  sky: '#6fa8d6',
  blue: '#3f72b8',
  teal: '#3e9a95',
  sage: '#7fae6a',
  green: '#4f9a4a',
  lime: '#b6cf4e',
  red: '#d4473b',
  pink: '#e48aa8',
  lilac: '#a98fd0',
  peach: '#f0a878',
  sand: '#dcb27a',
  yellow: '#f2c33c',
  orange: '#ec8a33',
} as const;

const SIGN_FONT = `Caveat, "Segoe Print", cursive`;

let maxAniso = 4;
/** Called once the renderer knows the GPU's limit. */
export function setTextureAnisotropy(n: number): void {
  maxAniso = Math.max(1, Math.min(8, n));
}

export type Rng = () => number;

/** mulberry32: small, fast and stable, so every texture looks the same on every visit. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Ctx = CanvasRenderingContext2D;

/** A 2D canvas: a DOM canvas on the page, an OffscreenCanvas inside the texture worker. */
export type TexCanvas = HTMLCanvasElement | OffscreenCanvas;

export function makeCanvas(w: number, h: number): { c: TexCanvas; ctx: Ctx } {
  let c: TexCanvas;
  if (typeof document === 'undefined') {
    c = new OffscreenCanvas(w, h);
  } else {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
  }
  // The two contexts share every call used here.
  const ctx = c.getContext('2d') as Ctx | null;
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return { c, ctx };
}

export function toTexture(c: TexCanvas, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.needsUpdate = true;
  return t;
}

/** '#rrggbb' → 'r,g,b' for rgba() strings. */
export function rgbStr(hex: string): string {
  return `${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)}`;
}

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

export function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length) % list.length];
}

/* ------------------------------------------------------------------ strokes */

export interface Stroke {
  alpha?: number;
  width?: number;
  jitter?: number;
  passes?: number;
  /** 'r,g,b' */
  color?: string;
  overshoot?: number;
}

/**
 * A hand-drawn line with pencil pressure: it swells in the middle and lifts off at the ends,
 * wobbles a little, overshoots its ends, and the second pass is a lighter, offset ghost.
 */
export function pencilLine(ctx: Ctx, rng: Rng, x1: number, y1: number, x2: number, y2: number, o: Stroke = {}): void {
  const { alpha = 0.8, width = 1.7, jitter = 1.2, passes = 2, color = GRAPHITE, overshoot = 4 } = o;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const segs = Math.max(2, Math.ceil(len / 36));
  // short strokes are one path; longer ones are split into a few chunks with their own pressure
  const chunks = len < 40 ? 1 : Math.min(4, Math.ceil(len / 120));
  for (let p = 0; p < passes; p++) {
    const e0 = (rng() - 0.3) * overshoot;
    const e1 = (rng() - 0.3) * overshoot;
    const off = (rng() - 0.5) * jitter * 2;
    const bow = (rng() - 0.5) * jitter * 2.5;
    const passAlpha = alpha * (p === 0 ? 1 : 0.38);
    const passWidth = width * (p === 0 ? 1 : 0.6);
    const ph = rng() * 6;
    const pt = (t: number): [number, number] => {
      const along = -e0 + t * (len + e0 + e1);
      const w = off + Math.sin(t * Math.PI) * bow + (rng() - 0.5) * jitter * 0.6;
      return [x1 + ux * along + nx * w, y1 + uy * along + ny * w];
    };
    let prev = pt(0);
    const steps = Math.max(1, Math.round(segs / chunks));
    for (let k = 0; k < chunks; k++) {
      const t0 = k / chunks;
      const t1 = (k + 1) / chunks;
      const tm = (t0 + t1) / 2;
      // pressure: light at the ends, firm in the middle, with a little tremor
      const pressure = 0.45 + 0.55 * Math.sin(tm * Math.PI) + Math.sin(tm * 9 + ph) * 0.08;
      ctx.beginPath();
      ctx.lineWidth = Math.max(0.5, passWidth * pressure * (0.85 + rng() * 0.3));
      ctx.strokeStyle = `rgba(${color},${Math.min(1, passAlpha * (0.55 + 0.45 * pressure))})`;
      ctx.moveTo(prev[0], prev[1]);
      for (let s = 1; s <= steps; s++) {
        prev = pt(t0 + ((t1 - t0) * s) / steps);
        ctx.lineTo(prev[0], prev[1]);
      }
      ctx.stroke();
    }
  }
}

/** A light construction line: thin, faint and overshooting, like the first layout pass. */
export function guideLine(ctx: Ctx, rng: Rng, x1: number, y1: number, x2: number, y2: number, alpha = 0.18): void {
  pencilLine(ctx, rng, x1, y1, x2, y2, { alpha, width: 0.9, passes: 1, overshoot: 18, jitter: 0.6 });
}

export function sketchRect(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, o: Stroke = {}): void {
  pencilLine(ctx, rng, x, y, x + w, y, o);
  pencilLine(ctx, rng, x + w, y, x + w, y + h, o);
  pencilLine(ctx, rng, x + w, y + h, x, y + h, o);
  pencilLine(ctx, rng, x, y + h, x, y, o);
}

/** Closed wobbly ellipse, drawn twice, firmer on one side. */
export function sketchEllipse(ctx: Ctx, rng: Rng, cx: number, cy: number, rx: number, ry: number, o: Stroke = {}): void {
  const { alpha = 0.8, width = 1.7, color = GRAPHITE, passes = 2 } = o;
  for (let p = 0; p < passes; p++) {
    const start = rng() * Math.PI * 2;
    const extra = 0.15 + rng() * 0.25;
    const steps = Math.max(18, Math.ceil((rx + ry) / 4));
    const arcs = 3;
    const per = Math.ceil(steps / arcs);
    let s0 = 0;
    for (let a = 0; a < arcs; a++) {
      const pressure = 0.55 + 0.45 * Math.sin(((a + 0.5) / arcs) * Math.PI);
      ctx.beginPath();
      ctx.lineWidth = width * (p === 0 ? 1 : 0.6) * pressure * (0.8 + rng() * 0.4);
      ctx.strokeStyle = `rgba(${color},${alpha * (p === 0 ? 1 : 0.4) * (0.6 + 0.4 * pressure)})`;
      for (let s = s0; s <= Math.min(steps, s0 + per); s++) {
        const ang = start + (s / steps) * (Math.PI * 2 + extra);
        const k = 1 + (rng() - 0.5) * 0.04;
        const x = cx + Math.cos(ang) * rx * k;
        const y = cy + Math.sin(ang) * ry * k;
        if (s === s0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      s0 += per;
    }
  }
}

/** Parallel hatching clipped to a rectangle; `color` ('r,g,b') makes it coloured pencil. */
export function hatch(
  ctx: Ctx,
  rng: Rng,
  x: number,
  y: number,
  w: number,
  h: number,
  angle = Math.PI / 4,
  spacing = 8,
  alpha = 0.25,
  color = GRAPHITE,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.hypot(w, h) / 2 + 4;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  ctx.lineCap = 'round';
  const coloured = color !== GRAPHITE;
  for (let d = -r; d <= r; d += spacing * (0.8 + rng() * 0.4)) {
    const px = cx - sa * d;
    const py = cy + ca * d;
    const a = alpha * (0.6 + rng() * 0.6);
    const x0 = px - ca * r;
    const y0 = py - sa * r;
    const x1 = px + ca * r;
    const y1 = py + sa * r;
    ctx.beginPath();
    // coloured pencil is waxier and a little wider than graphite
    ctx.lineWidth = coloured ? 1.4 + rng() * 1.2 : 0.8 + rng() * 0.6;
    ctx.strokeStyle = `rgba(${color},${a})`;
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 + (rng() - 0.5) * 3, (y0 + y1) / 2 + (rng() - 0.5) * 3, x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}

/** Two layers of hatching at different angles: the darkest shading. */
export function crossHatch(
  ctx: Ctx,
  rng: Rng,
  x: number,
  y: number,
  w: number,
  h: number,
  spacing = 7,
  alpha = 0.28,
  color = GRAPHITE,
): void {
  hatch(ctx, rng, x, y, w, h, Math.PI / 4, spacing, alpha, color);
  hatch(ctx, rng, x, y, w, h, -Math.PI / 4.6, spacing * 1.3, alpha * 0.75, color);
}

/** Coloured-pencil fill: loose diagonal strokes of `hex` over an area. */
export function colourPencil(
  ctx: Ctx,
  rng: Rng,
  x: number,
  y: number,
  w: number,
  h: number,
  hex: string,
  alpha = 0.45,
  spacing = 5,
  angle = Math.PI / 3.4,
): void {
  hatch(ctx, rng, x, y, w, h, angle, spacing, alpha, rgbStr(hex));
}

/** A soft tone that fades from one side of a rectangle: rubbed pencil for form. */
export function tone(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  side: 'top' | 'bottom' | 'left' | 'right',
  alpha = 0.18,
  color = GRAPHITE,
): void {
  const g =
    side === 'top'
      ? ctx.createLinearGradient(0, y, 0, y + h)
      : side === 'bottom'
        ? ctx.createLinearGradient(0, y + h, 0, y)
        : side === 'left'
          ? ctx.createLinearGradient(x, 0, x + w, 0)
          : ctx.createLinearGradient(x + w, 0, x, 0);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** Faint rubbed smudges, wrapped so tileable textures stay seamless. */
export function smudges(ctx: Ctx, rng: Rng, w: number, h: number, n: number, alpha = 0.035, color = GRAPHITE): void {
  for (let i = 0; i < n; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    const r = 40 + rng() * 160;
    const a = alpha * (0.5 + rng());
    for (const ox of [-w, 0, w]) {
      for (const oy of [-h, 0, h]) {
        const x = cx + ox;
        const y = cy + oy;
        if (x + r < 0 || x - r > w || y + r < 0 || y - r > h) continue;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${color},${a})`);
        g.addColorStop(1, `rgba(${color},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  }
}

/* -------------------------------------------------------------------- paper */

let grainTile: TexCanvas | null = null;
let pigmentTile: TexCanvas | null = null;

/** 256² of paper tooth: graphite specks and tiny ticks, drawn once and laid down as a pattern. */
function grainPattern(ctx: Ctx): CanvasPattern | null {
  if (!grainTile) {
    const rng = seeded(4242);
    const { c, ctx: g } = makeCanvas(256, 256);
    const n = (256 * 256) / 110;
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(${GRAPHITE},${rng() * 0.06})`;
      g.fillRect(rng() * 256, rng() * 256, 1 + rng() * 1.3, 1 + rng() * 1.3);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const l = 2 + rng() * 4;
      g.beginPath();
      g.lineWidth = 0.7;
      g.strokeStyle = `rgba(${GRAPHITE},${0.03 + rng() * 0.05})`;
      g.moveTo(x, y);
      g.lineTo(x + l * 0.8, y - l * 0.6);
      g.stroke();
    }
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(255,252,244,${0.2 + rng() * 0.3})`;
      g.fillRect(rng() * 256, rng() * 256, 1, 1);
    }
    grainTile = c;
  }
  return ctx.createPattern(grainTile as CanvasImageSource, 'repeat');
}

/** 128² of pigment granules: dark and light specks that make a wash look like watercolour. */
function pigmentPattern(ctx: Ctx): CanvasPattern | null {
  if (!pigmentTile) {
    const rng = seeded(777);
    const { c, ctx: g } = makeCanvas(128, 128);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(30,20,10,${rng() * 0.14})`;
      g.beginPath();
      g.arc(rng() * 128, rng() * 128, 0.5 + rng() * 1.2, 0, Math.PI * 2);
      g.fill();
    }
    // paper showing through the wash
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(255,252,244,${0.25 + rng() * 0.35})`;
      g.beginPath();
      g.arc(rng() * 128, rng() * 128, 0.6 + rng() * 1.1, 0, Math.PI * 2);
      g.fill();
    }
    pigmentTile = c;
  }
  return ctx.createPattern(pigmentTile as CanvasImageSource, 'repeat');
}

/** Warm cream paper with visible tooth, a few fibres and faint smudges. Seamless. */
export function paper(ctx: Ctx, w: number, h: number, rng: Rng, color = PAPER, grain = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  const pat = grainPattern(ctx);
  if (pat && grain > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, grain);
    // whole-pixel offsets keep tileable textures (multiples of 256) seamless
    ctx.translate(-Math.floor(rng() * 256), -Math.floor(rng() * 256));
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w + 256, h + 256);
    ctx.restore();
  }
  smudges(ctx, rng, w, h, Math.max(2, Math.round(((w * h) / (1024 * 1024)) * 6 * grain)), 0.03 * grain);
  const fibres = ((w * h) / 30000) * grain;
  for (let i = 0; i < fibres; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const a = rng() * Math.PI;
    const l = 6 + rng() * 18;
    ctx.beginPath();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = `rgba(${GRAPHITE},${0.04 + rng() * 0.05})`;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 2, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
}

/** Lay the pigment granulation over an area (call inside a clip for shapes). */
export function granulate(ctx: Ctx, x: number, y: number, w: number, h: number, strength = 1): void {
  const pat = pigmentPattern(ctx);
  if (!pat) return;
  ctx.globalAlpha = Math.min(1, strength);
  ctx.fillStyle = pat;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
}

/** Watercolour wash: a saturated base, blooms, granulation, paper showing through and pooled edges. */
export function wash(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, hex = WOOD, strength = 1): void {
  const [r, g, b] = rgb(hex);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(1, 0.55 * strength)})`;
  ctx.fillRect(x, y, w, h);
  const blooms = Math.min(36, 8 + Math.round((w * h) / 14000));
  for (let i = 0; i < blooms; i++) {
    const cx = x + rng() * w;
    const cy = y + rng() * h;
    const rad = 30 + rng() * Math.min(160, Math.max(w, h) * 0.5);
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const a = (0.06 + rng() * 0.16) * strength;
    // some blooms push the pigment darker, some lift it back towards the paper
    const lift = rng() < 0.3;
    const col = lift ? '255,251,240' : `${Math.round(r * 0.85)},${Math.round(g * 0.85)},${Math.round(b * 0.85)}`;
    grad.addColorStop(0, `rgba(${col},${lift ? a * 1.4 : a})`);
    grad.addColorStop(0.75, `rgba(${col},${a * 0.5})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  granulate(ctx, x, y, w, h, 0.9 * strength);
  // pigment pooling along the edges
  ctx.strokeStyle = `rgba(${Math.round(r * 0.6)},${Math.round(g * 0.5)},${Math.round(b * 0.45)},${0.38 * strength})`;
  ctx.lineWidth = 4;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.restore();
}

/** Watercolour filling a path (the current path is used as a clip). */
export function washPath(ctx: Ctx, rng: Rng, path: () => void, bx: number, by: number, bw: number, bh: number, hex: string, strength = 1): void {
  ctx.save();
  path();
  ctx.clip();
  wash(ctx, rng, bx, by, bw, bh, hex, strength);
  ctx.restore();
}

/** A cheap flat tint for small areas (bricks, stones): base, one bloom, granules and an edge. */
export function tint(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, hex: string, alpha = 0.5): void {
  const [r, g, b] = rgb(hex);
  ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
  ctx.fillRect(x, y, w, h);
  const cx = x + rng() * w;
  const cy = y + rng() * h;
  const rad = Math.max(w, h) * 0.7;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
  grad.addColorStop(0, `rgba(255,251,240,${alpha * 0.45})`);
  grad.addColorStop(1, 'rgba(255,251,240,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = `rgba(${Math.round(r * 0.55)},${Math.round(g * 0.5)},${Math.round(b * 0.45)},${alpha * 0.7})`;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

/* ----------------------------------------------------------------- surfaces */

/** Tileable brick wall, 1024², 8 bricks per row, 16 rows. Light from the top left. */
export function brickTexture(seed = 11): THREE.CanvasTexture {
  const S = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  // warm mortar paper
  paper(ctx, S, S, rng, '#efe4d0');
  const BW = 128;
  const BH = 64;
  const G = 5; // mortar gap
  // one soft terracotta-beige; bricks differ only slightly in strength, so the wall stays calm
  const BRICK = '#d9a58a';
  for (let r = 0; r < S / BH; r++) {
    const y = r * BH;
    const off = (r % 2) * (BW / 2);
    for (let k = 0; k <= S / BW; k++) {
      const bx = off + k * BW;
      // decide the brick's look once, draw it at both wrap positions
      const hex = BRICK;
      const strength = 0.6 + rng() * 0.08;
      const dark = rng() < 0.05;
      const pencilled = rng() < 0.3;
      const chips = Math.floor(rng() * 4);
      const s1 = Math.floor(rng() * 100000);
      for (const sx of [bx, bx - S]) {
        if (sx < -BW || sx > S) continue;
        const r2 = seeded(s1);
        const x0 = sx + G / 2;
        const y0 = y + G / 2;
        const w = BW - G;
        const h = BH - G;
        tint(ctx, r2, x0, y0, w, h, hex, strength);
        // coloured-pencil strokes in a deeper shade, graphite tone for form
        if (pencilled) colourPencil(ctx, r2, x0 + 3, y0 + 3, w - 6, h - 6, hex, 0.18, 6);
        tone(ctx, x0, y0, w, h, 'bottom', 0.08);
        if (dark) crossHatch(ctx, r2, x0 + 3, y0 + 3, w - 6, h - 6, 7, 0.1);
        // outline: soft graphite, a little firmer on the shadow sides
        pencilLine(ctx, r2, x0, y0 + h, x0 + w, y0 + h, { alpha: 0.42, width: 1.6, jitter: 0.8, overshoot: 2 });
        pencilLine(ctx, r2, x0 + w, y0, x0 + w, y0 + h, { alpha: 0.34, width: 1.4, jitter: 0.6, overshoot: 2 });
        pencilLine(ctx, r2, x0, y0, x0 + w, y0, { alpha: 0.18, width: 1, jitter: 0.8, passes: 1 });
        pencilLine(ctx, r2, x0, y0, x0, y0 + h, { alpha: 0.15, width: 1, jitter: 0.6, passes: 1 });
        // cast shadow into the mortar below
        hatch(ctx, r2, x0 + 4, y0 + h, w, G + 1, 0.9, 3, 0.25);
        for (let d = 0; d < chips; d++) {
          ctx.fillStyle = `rgba(${GRAPHITE},${0.1 + r2() * 0.12})`;
          ctx.beginPath();
          ctx.arc(x0 + 8 + r2() * (w - 16), y0 + 8 + r2() * (h - 16), 0.8 + r2() * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  return toTexture(c, true);
}

/** Tileable honey-coloured floor planks running along the texture's vertical axis. */
export function floorTexture(seed = 23): THREE.CanvasTexture {
  const S = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#efe4cf');
  const PW = 128;
  const woods = [PAL.honey, PAL.amber, PAL.honey, PAL.ochre, PAL.sand];
  for (let k = 0; k < S / PW; k++) {
    const x = k * PW;
    const hex = pick(rng, woods);
    // the wash runs the full height, so the plank stays seamless top to bottom
    ctx.fillStyle = `rgba(${rgbStr(hex)},${0.42 + rng() * 0.2})`;
    ctx.fillRect(x, 0, PW, S);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, 0, PW, S);
    ctx.clip();
    granulate(ctx, x, 0, PW, S, 0.8);
    ctx.restore();
    colourPencil(ctx, rng, x + 4, 0, PW - 8, S, PAL.amber, 0.22, 9, Math.PI / 2.1);
    // shadow along the gap side
    tone(ctx, x, 0, 26, S, 'left', 0.2);
    hatch(ctx, rng, x + 2, 0, 12, S, Math.PI / 2.3, 5, 0.32);
    pencilLine(ctx, rng, x, -8, x, S + 8, { alpha: 0.85, width: 2.2, jitter: 1.4, overshoot: 0 });
    pencilLine(ctx, rng, x + 3, -8, x + 3, S + 8, { alpha: 0.25, width: 1, passes: 1, overshoot: 0 });
    // staggered butt joints, with a hatched shadow under each
    const j = rng() * S;
    for (const yy of [j, (j + S / 2 + rng() * 120) % S]) {
      pencilLine(ctx, rng, x + 2, yy, x + PW - 2, yy, { alpha: 0.7, width: 1.8, overshoot: 1 });
      hatch(ctx, rng, x + 4, yy + 1, PW - 8, 8, 0.15, 4, 0.28);
    }
    // grain, in a darker brown pencil
    const lines = 5 + Math.floor(rng() * 4);
    for (let g = 0; g < lines; g++) {
      const gx = x + 16 + rng() * (PW - 30);
      const amp = 2 + rng() * 6;
      const freq = (2 * Math.PI * (1 + Math.floor(rng() * 3))) / S; // whole waves: seamless
      const ph = rng() * 10;
      ctx.beginPath();
      ctx.lineWidth = 0.8 + rng() * 0.6;
      ctx.strokeStyle = rng() < 0.5 ? `rgba(120,70,30,${0.18 + rng() * 0.16})` : `rgba(${GRAPHITE},${0.1 + rng() * 0.12})`;
      for (let y = 0; y <= S; y += 16) {
        const px = gx + Math.sin(y * freq + ph) * amp;
        if (y === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }
    if (rng() < 0.5) {
      const kx = x + 30 + rng() * (PW - 60);
      const ky = 60 + rng() * (S - 120);
      ctx.fillStyle = 'rgba(140,80,35,0.35)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 6, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      sketchEllipse(ctx, rng, kx, ky, 6 + rng() * 5, 13 + rng() * 10, { alpha: 0.5, width: 1.3 });
      sketchEllipse(ctx, rng, kx, ky, 2.5, 6, { alpha: 0.45, width: 1, passes: 1 });
    }
  }
  return toTexture(c, true);
}

/** Tileable pale-butter ceiling with a recessed, sky-blue-glowing light panel per tile. */
export function ceilingTexture(seed = 37): THREE.CanvasTexture {
  const S = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#f6ecc9', 0.7);
  colourPencil(ctx, rng, 0, 0, S, S, PAL.butter, 0.18, 10, Math.PI / 5);
  for (let k = 0; k < 4; k++) {
    tone(ctx, k * 256, 0, 14, S, 'left', 0.1);
    tone(ctx, 0, k * 256, S, 14, 'top', 0.1);
    pencilLine(ctx, rng, k * 256, -6, k * 256, S + 6, { alpha: 0.35, width: 1.1, passes: 1, overshoot: 0 });
    pencilLine(ctx, rng, -6, k * 256, S + 6, k * 256, { alpha: 0.35, width: 1.1, passes: 1, overshoot: 0 });
  }
  const pw = 380;
  const ph = 150;
  const px = (S - pw) / 2;
  const py = (S - ph) / 2;
  const glow = ctx.createRadialGradient(S / 2, S / 2, 20, S / 2, S / 2, 320);
  glow.addColorStop(0, `rgba(${rgbStr(PAL.sky)},0.4)`);
  glow.addColorStop(1, `rgba(${rgbStr(PAL.sky)},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(px - 140, py - 140, pw + 280, ph + 280);
  ctx.fillStyle = '#fbfcf6';
  ctx.fillRect(px, py, pw, ph);
  wash(ctx, rng, px + 12, py + 12, pw - 24, ph - 24, PAL.sky, 0.3);
  sketchRect(ctx, rng, px, py, pw, ph, { alpha: 0.8, width: 2 });
  sketchRect(ctx, rng, px + 12, py + 12, pw - 24, ph - 24, { alpha: 0.35, width: 1.1, passes: 1 });
  for (let i = 1; i < 4; i++) {
    const lx = px + (pw / 4) * i;
    pencilLine(ctx, rng, lx, py + 14, lx, py + ph - 14, { alpha: 0.28, width: 1, passes: 1 });
  }
  hatch(ctx, rng, px - 18, py - 18, pw + 36, 16, 0.2, 5, 0.24);
  hatch(ctx, rng, px - 18, py, 16, ph, 1.3, 5, 0.24);
  guideLine(ctx, rng, px - 40, py - 18, px + pw + 40, py - 18, 0.14);
  return toTexture(c, true);
}

/* ------------------------------------------------------------------- props */

/**
 * A panelled door, 512×1024. Seed parity picks warm amber wood or teal-sage paint, with a red or
 * blue accent; `tinted=false` leaves it a pale butter.
 */
export function doorTexture(seed = 5, tinted = true): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng);
  const painted = seed % 2 === 1;
  const body = !tinted ? PAL.butter : painted ? PAL.teal : PAL.amber;
  const second = !tinted ? PAL.honey : painted ? PAL.sage : WOOD;
  const accent = Math.floor(seed / 2) % 2 === 0 ? PAL.red : PAL.blue;
  wash(ctx, rng, 0, 0, W, H, body, 1.15);
  colourPencil(ctx, rng, 0, 0, W, H, second, 0.3, 7, Math.PI / 2.15);
  // form: darker towards the hinge side and the floor
  tone(ctx, 0, 0, W, H, 'right', 0.16);
  tone(ctx, 0, H * 0.6, W, H * 0.4, 'bottom', 0.18);
  // vertical grain
  for (let i = 0; i < 30; i++) {
    const x = 14 + rng() * (W - 28);
    pencilLine(ctx, rng, x, 10, x + (rng() - 0.5) * 6, H - 10, { alpha: 0.08 + rng() * 0.1, width: 0.9, passes: 1 });
  }
  // accent band across the middle rail
  wash(ctx, rng, 30, 420, W - 60, 34, accent, 1);
  sketchRect(ctx, rng, 30, 420, W - 60, 34, { alpha: 0.7, width: 1.5, passes: 1 });
  sketchRect(ctx, rng, 6, 6, W - 12, H - 12, { alpha: 0.95, width: 3 });
  sketchRect(ctx, rng, 18, 18, W - 36, H - 36, { alpha: 0.4, width: 1.2, passes: 1 });
  const panels: [number, number, number, number][] = [
    [56, 70, 170, 330],
    [286, 70, 170, 330],
    [56, 480, 170, 460],
    [286, 480, 170, 460],
  ];
  for (const [x, y, w, h] of panels) {
    // recessed panel: a lighter lifted field, the bevels shaded on the shadow sides
    ctx.fillStyle = 'rgba(255,250,238,0.18)';
    ctx.fillRect(x + 18, y + 18, w - 36, h - 36);
    crossHatch(ctx, rng, x + w - 18, y + 18, 18, h - 18, 5, 0.32);
    crossHatch(ctx, rng, x + 18, y + h - 18, w - 36, 18, 5, 0.28);
    hatch(ctx, rng, x, y, w, 16, 0.2, 6, 0.14);
    sketchRect(ctx, rng, x, y, w, h, { alpha: 0.85, width: 2.2 });
    sketchRect(ctx, rng, x + 18, y + 18, w - 36, h - 36, { alpha: 0.6, width: 1.5 });
    pencilLine(ctx, rng, x, y, x + 18, y + 18, { alpha: 0.45, width: 1, passes: 1, overshoot: 0 });
    pencilLine(ctx, rng, x + w, y, x + w - 18, y + 18, { alpha: 0.45, width: 1, passes: 1, overshoot: 0 });
    pencilLine(ctx, rng, x, y + h, x + 18, y + h - 18, { alpha: 0.45, width: 1, passes: 1, overshoot: 0 });
    pencilLine(ctx, rng, x + w, y + h, x + w - 18, y + h - 18, { alpha: 0.45, width: 1, passes: 1, overshoot: 0 });
  }
  // brass knob, plate and their shadow
  ctx.fillStyle = `rgba(${GRAPHITE},0.14)`;
  ctx.fillRect(436, 506, 34, 110);
  wash(ctx, rng, 432, 500, 34, 110, PAL.yellow, 0.7);
  sketchRect(ctx, rng, 432, 500, 34, 110, { alpha: 0.8, width: 1.6 });
  const kg = ctx.createRadialGradient(444, 543, 2, 449, 548, 18);
  kg.addColorStop(0, 'rgba(255,240,190,1)');
  kg.addColorStop(0.6, `rgba(${rgbStr(PAL.yellow)},0.9)`);
  kg.addColorStop(1, 'rgba(150,100,30,0.9)');
  ctx.fillStyle = kg;
  ctx.beginPath();
  ctx.arc(449, 548, 17, 0, Math.PI * 2);
  ctx.fill();
  sketchEllipse(ctx, rng, 449, 548, 17, 17, { alpha: 0.95, width: 2.2 });
  hatch(ctx, rng, 452, 560, 22, 14, 0.6, 3, 0.4);
  sketchEllipse(ctx, rng, 449, 585, 4, 7, { alpha: 0.8, width: 1.4, passes: 1 });
  crossHatch(ctx, rng, 10, H - 42, W - 20, 32, 5, 0.32);
  return toTexture(c);
}

/**
 * Door trim with a see-through middle, 640×1152. The opening is 512×1024,
 * centred horizontally and touching the bottom edge, so it lines up with doorTexture.
 */
export function doorFrameTexture(seed = 7): THREE.CanvasTexture {
  const W = 640;
  const H = 1152;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const ox = 64;
  const oy = 128;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(ox, oy, 512, 1024);
  ctx.clip('evenodd');
  paper(ctx, W, H, rng, '#efe4cf');
  wash(ctx, rng, 0, 0, W, H, WOOD, 0.95);
  colourPencil(ctx, rng, 0, 0, W, H, PAL.amber, 0.25, 8, Math.PI / 2.1);
  // the trim's inner edge is in shadow; the outer edge catches light
  tone(ctx, ox - 40, oy - 40, 40, H, 'right', 0.32);
  tone(ctx, W - ox, oy - 40, 40, H, 'left', 0.32);
  tone(ctx, ox, oy - 40, 512, 40, 'bottom', 0.32);
  crossHatch(ctx, rng, ox - 22, oy - 22, 22, H, 5, 0.3);
  hatch(ctx, rng, ox, oy - 22, 512, 22, 0.25, 5, 0.3);
  hatch(ctx, rng, W - ox, oy - 22, 22, H, Math.PI / 2.6, 6, 0.22);
  ctx.restore();
  pencilLine(ctx, rng, 4, H, 4, 4, { alpha: 0.9, width: 2.6 });
  pencilLine(ctx, rng, 4, 4, W - 4, 4, { alpha: 0.9, width: 2.6 });
  pencilLine(ctx, rng, W - 4, 4, W - 4, H, { alpha: 0.9, width: 2.6 });
  pencilLine(ctx, rng, ox, H, ox, oy, { alpha: 0.95, width: 2.4 });
  pencilLine(ctx, rng, ox, oy, ox + 512, oy, { alpha: 0.95, width: 2.4 });
  pencilLine(ctx, rng, ox + 512, oy, ox + 512, H, { alpha: 0.95, width: 2.4 });
  pencilLine(ctx, rng, 26, H, 26, 30, { alpha: 0.45, width: 1.2, passes: 1 });
  pencilLine(ctx, rng, 26, 30, W - 26, 30, { alpha: 0.45, width: 1.2, passes: 1 });
  pencilLine(ctx, rng, W - 26, 30, W - 26, H, { alpha: 0.45, width: 1.2, passes: 1 });
  pencilLine(ctx, rng, 26, 30, ox, oy, { alpha: 0.5, width: 1, passes: 1, overshoot: 0 });
  pencilLine(ctx, rng, W - 26, 30, ox + 512, oy, { alpha: 0.5, width: 1, passes: 1, overshoot: 0 });
  return toTexture(c);
}

/** A hanging cream board with the label written on it, 1024×512 with transparent margins. */
export function signTexture(label: string, seed = 3, sub = ''): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const underline = [PAL.red, PAL.blue, PAL.green][Math.abs(seed) % 3];
  // chains to the bracket
  for (const sx of [250, 774]) {
    pencilLine(ctx, rng, sx, 0, sx, 150, { alpha: 0.85, width: 2.2, overshoot: 0 });
    for (let y = 10; y < 150; y += 18) sketchEllipse(ctx, rng, sx, y, 4, 8, { alpha: 0.5, width: 1, passes: 1 });
  }
  const bx = 60;
  const by = 140;
  const bw = W - 120;
  const bh = 300;
  const board = () => {
    ctx.beginPath();
    ctx.moveTo(bx + 8, by + 4);
    ctx.lineTo(bx + bw - 4, by);
    ctx.lineTo(bx + bw, by + bh - 6);
    ctx.lineTo(bx + 4, by + bh);
    ctx.closePath();
  };
  // hatched cast shadow below and to the right of the board
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(bx + 24, by + bh);
  ctx.lineTo(bx + bw + 6, by + bh - 8);
  ctx.lineTo(bx + bw + 14, by + 20);
  ctx.lineTo(bx + bw, by + 14);
  ctx.lineTo(bx + bw + 2, by + bh + 26);
  ctx.lineTo(bx + 30, by + bh + 30);
  ctx.closePath();
  ctx.clip();
  crossHatch(ctx, rng, bx, by, bw + 20, bh + 40, 5, 0.32);
  ctx.restore();
  ctx.fillStyle = '#f7efdc';
  board();
  ctx.fill();
  ctx.save();
  board();
  ctx.clip();
  wash(ctx, rng, bx, by, bw, bh, PAL.butter, 0.5);
  // a wood-coloured border band
  ctx.lineWidth = 26;
  ctx.strokeStyle = `rgba(${rgbStr(WOOD)},0.55)`;
  board();
  ctx.stroke();
  for (let i = 0; i < 16; i++) {
    const y = by + 14 + rng() * (bh - 28);
    pencilLine(ctx, rng, bx + 10, y, bx + bw - 10, y + (rng() - 0.5) * 8, { alpha: 0.08 + rng() * 0.08, width: 1, passes: 1 });
  }
  tone(ctx, bx, by, bw, bh, 'bottom', 0.14);
  hatch(ctx, rng, bx, by + bh - 28, bw, 28, 0.25, 5, 0.3);
  ctx.restore();
  pencilLine(ctx, rng, bx + 8, by + 4, bx + bw - 4, by, { alpha: 0.9, width: 2.6 });
  pencilLine(ctx, rng, bx + bw - 4, by, bx + bw, by + bh - 6, { alpha: 0.95, width: 3 });
  pencilLine(ctx, rng, bx + bw, by + bh - 6, bx + 4, by + bh, { alpha: 0.95, width: 3 });
  pencilLine(ctx, rng, bx + 4, by + bh, bx + 8, by + 4, { alpha: 0.85, width: 2.4 });
  sketchRect(ctx, rng, bx + 22, by + 20, bw - 44, bh - 40, { alpha: 0.28, width: 1.1, passes: 1 });
  for (const sx of [250, 774]) {
    ctx.fillStyle = `rgba(${GRAPHITE},0.75)`;
    ctx.beginPath();
    ctx.arc(sx, by + 22, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // the label, written twice like a pencil going over its own letters
  const text = label.toUpperCase();
  let size = 180;
  ctx.font = `700 ${size}px ${SIGN_FONT}`;
  while (size > 40 && ctx.measureText(text).width > bw - 130) {
    size -= 6;
    ctx.font = `700 ${size}px ${SIGN_FONT}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tx = W / 2;
  // with a second line, the label moves up and the smaller text sits under the underline
  const ty = by + bh / 2 - (sub ? 32 : 6);
  const tw = Math.min(ctx.measureText(text).width, bw - 130);
  // coloured-pencil underline, under the letters
  for (let i = 0; i < 3; i++) {
    pencilLine(ctx, rng, tx - tw / 2 - 10, ty + size * 0.46 + i * 5, tx + tw / 2 + 10, ty + size * 0.4 + i * 5, {
      alpha: 0.85,
      width: 5,
      jitter: 2.5,
      color: rgbStr(underline),
      passes: 1,
    });
  }
  ctx.fillStyle = `rgba(${GRAPHITE},0.28)`;
  ctx.fillText(text, tx + 3, ty + 2.5);
  ctx.fillStyle = `rgba(${GRAPHITE},0.95)`;
  ctx.fillText(text, tx, ty);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `rgba(${GRAPHITE},0.4)`;
  ctx.strokeText(text, tx - 1, ty - 1);
  if (sub) {
    ctx.font = `700 64px ${SIGN_FONT}`;
    ctx.fillStyle = `rgba(${GRAPHITE},0.72)`;
    ctx.fillText(sub, tx, by + bh - 66);
  }
  return toTexture(c);
}

export type DoodleKind = 'arrow' | 'star' | 'scribble' | 'spiral';

/** Small transparent doodle with a coloured-pencil fill, 256². The arrow points to +x. */
export function doodleTexture(kind: DoodleKind, seed = 1): THREE.CanvasTexture {
  const S = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  const o: Stroke = { alpha: 0.9, width: 3.2, jitter: 1.5 };
  if (kind === 'arrow') {
    // a coloured ribbon under the graphite line
    ctx.beginPath();
    ctx.lineWidth = 11;
    ctx.strokeStyle = `rgba(${rgbStr(PAL.red)},0.55)`;
    ctx.moveTo(30, 172);
    ctx.bezierCurveTo(72, 96, 150, 176, 214, 124);
    ctx.stroke();
    ctx.beginPath();
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = `rgba(${GRAPHITE},0.9)`;
    ctx.moveTo(26, 170);
    ctx.bezierCurveTo(70, 90, 150, 170, 220, 118);
    ctx.stroke();
    pencilLine(ctx, rng, 222, 118, 184, 98, o);
    pencilLine(ctx, rng, 222, 118, 196, 152, o);
  } else if (kind === 'star') {
    const pts: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 42 : 98;
      pts.push([128 + Math.cos(a) * rr, 134 + Math.sin(a) * rr]);
    }
    const star = () => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    };
    washPath(ctx, rng, star, 20, 30, 216, 210, PAL.yellow, 1.2);
    ctx.save();
    star();
    ctx.clip();
    colourPencil(ctx, rng, 20, 30, 216, 210, PAL.orange, 0.45, 6);
    ctx.restore();
    for (let i = 0; i < 10; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % 10];
      pencilLine(ctx, rng, x1, y1, x2, y2, { ...o, width: 2.6 });
    }
    for (const [dx, dy] of [
      [30, 40],
      [210, 50],
      [215, 215],
    ]) {
      pencilLine(ctx, rng, dx - 8, dy, dx + 8, dy, { alpha: 0.75, width: 2.4, color: rgbStr(PAL.blue) });
      pencilLine(ctx, rng, dx, dy - 8, dx, dy + 8, { alpha: 0.75, width: 2.4, color: rgbStr(PAL.blue) });
    }
  } else if (kind === 'scribble') {
    for (const [hex, w, a] of [
      [PAL.pink, 7, 0.55],
      [GRAPHITE, 2.2, 0.7],
    ] as const) {
      const r2 = seeded(seed * 7);
      ctx.beginPath();
      ctx.lineWidth = w;
      ctx.strokeStyle = `rgba(${hex === GRAPHITE ? GRAPHITE : rgbStr(hex)},${a})`;
      let x = 40;
      let y = 128;
      ctx.moveTo(x, y);
      for (let i = 0; i < 22; i++) {
        x = 40 + (i / 22) * 176 + (r2() - 0.5) * 30;
        y = 128 + (r2() - 0.5) * 110;
        ctx.quadraticCurveTo(x + (r2() - 0.5) * 50, y + (r2() - 0.5) * 50, x, y);
      }
      ctx.stroke();
    }
  } else {
    for (const [col, w, a] of [
      [rgbStr(PAL.teal), 8, 0.5],
      [GRAPHITE, 2.6, 0.8],
    ] as const) {
      ctx.beginPath();
      ctx.lineWidth = w;
      ctx.strokeStyle = `rgba(${col},${a})`;
      for (let t = 0; t < Math.PI * 7; t += 0.08) {
        const r = 4 + t * 5.4;
        const x = 128 + Math.cos(t) * r + (rng() - 0.5) * 1.5;
        const y = 128 + Math.sin(t) * r + (rng() - 0.5) * 1.5;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  return toTexture(c);
}

export type SketchKind = 'code' | 'bug' | 'mountains' | 'laptop';

/** A framed, coloured sketch for the walls, 512². */
export function framedSketchTexture(kind: SketchKind, seed = 9): THREE.CanvasTexture {
  const S = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#f8f2e4');
  // frame: wood wash, bevel shading
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, S, S);
  ctx.rect(44, 44, S - 88, S - 88);
  ctx.clip('evenodd');
  wash(ctx, rng, 0, 0, S, S, WOOD, 1);
  colourPencil(ctx, rng, 0, 0, S, S, PAL.amber, 0.3, 6);
  crossHatch(ctx, rng, S - 44, 8, 36, S - 16, 5, 0.32);
  crossHatch(ctx, rng, 8, S - 44, S - 16, 36, 5, 0.32);
  ctx.restore();
  tone(ctx, 44, 44, S - 88, 30, 'top', 0.18);
  tone(ctx, 44, 44, 30, S - 88, 'left', 0.18);
  sketchRect(ctx, rng, 8, 8, S - 16, S - 16, { alpha: 0.95, width: 3.2 });
  sketchRect(ctx, rng, 44, 44, S - 88, S - 88, { alpha: 0.8, width: 2 });
  const o: Stroke = { alpha: 0.9, width: 3, jitter: 1.6 };
  if (kind === 'code') {
    wash(ctx, rng, 60, 60, 392, 392, PAL.lilac, 0.55);
    pencilLine(ctx, rng, 190, 170, 120, 256, { ...o, width: 9, alpha: 0.6, color: rgbStr(PAL.yellow), passes: 1 });
    pencilLine(ctx, rng, 120, 256, 190, 342, { ...o, width: 9, alpha: 0.6, color: rgbStr(PAL.yellow), passes: 1 });
    pencilLine(ctx, rng, 322, 170, 392, 256, { ...o, width: 9, alpha: 0.6, color: rgbStr(PAL.yellow), passes: 1 });
    pencilLine(ctx, rng, 392, 256, 322, 342, { ...o, width: 9, alpha: 0.6, color: rgbStr(PAL.yellow), passes: 1 });
    pencilLine(ctx, rng, 190, 170, 120, 256, o);
    pencilLine(ctx, rng, 120, 256, 190, 342, o);
    pencilLine(ctx, rng, 290, 150, 222, 362, { ...o, color: rgbStr(PAL.red) });
    pencilLine(ctx, rng, 322, 170, 392, 256, o);
    pencilLine(ctx, rng, 392, 256, 322, 342, o);
    guideLine(ctx, rng, 100, 256, 412, 256);
    pencilLine(ctx, rng, 130, 400, 300, 400, { alpha: 0.6, width: 2.4, color: rgbStr(PAL.blue) });
    pencilLine(ctx, rng, 130, 420, 240, 420, { alpha: 0.6, width: 2.4, color: rgbStr(PAL.green) });
  } else if (kind === 'bug') {
    wash(ctx, rng, 60, 60, 392, 392, PAL.sage, 0.45);
    const body = () => {
      ctx.beginPath();
      ctx.ellipse(256, 290, 74, 98, 0, 0, Math.PI * 2);
    };
    washPath(ctx, rng, body, 180, 190, 152, 200, PAL.red, 1.1);
    ctx.fillStyle = `rgba(${GRAPHITE},0.75)`;
    for (const [dx, dy] of [
      [-30, -30],
      [30, -10],
      [-25, 40],
      [28, 55],
    ]) {
      ctx.beginPath();
      ctx.arc(256 + dx, 290 + dy, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    sketchEllipse(ctx, rng, 256, 290, 75, 100, { alpha: 0.9, width: 3 });
    ctx.fillStyle = `rgba(${GRAPHITE},0.55)`;
    ctx.beginPath();
    ctx.ellipse(256, 165, 40, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    sketchEllipse(ctx, rng, 256, 165, 42, 36, { alpha: 0.9, width: 3 });
    pencilLine(ctx, rng, 256, 195, 256, 388, { alpha: 0.7, width: 2 });
    for (const dy of [-40, 10, 60]) {
      pencilLine(ctx, rng, 186, 290 + dy, 120, 270 + dy + 20, o);
      pencilLine(ctx, rng, 326, 290 + dy, 392, 270 + dy + 20, o);
    }
    pencilLine(ctx, rng, 240, 132, 205, 85, { alpha: 0.85, width: 2.4 });
    pencilLine(ctx, rng, 272, 132, 307, 85, { alpha: 0.85, width: 2.4 });
    // a green check mark: found and fixed
    pencilLine(ctx, rng, 340, 420, 365, 445, { alpha: 0.95, width: 5, color: rgbStr(PAL.green) });
    pencilLine(ctx, rng, 365, 445, 420, 380, { alpha: 0.95, width: 5, color: rgbStr(PAL.green) });
  } else if (kind === 'mountains') {
    wash(ctx, rng, 60, 60, 392, 340, PAL.sky, 0.8);
    const far = () => {
      ctx.beginPath();
      ctx.moveTo(250, 400);
      ctx.lineTo(250, 270);
      ctx.lineTo(340, 150);
      ctx.lineTo(442, 400);
      ctx.closePath();
    };
    washPath(ctx, rng, far, 240, 140, 210, 270, PAL.lilac, 1);
    const near = () => {
      ctx.beginPath();
      ctx.moveTo(70, 400);
      ctx.lineTo(210, 190);
      ctx.lineTo(300, 330);
      ctx.lineTo(320, 400);
      ctx.closePath();
    };
    washPath(ctx, rng, near, 60, 180, 270, 230, PAL.green, 1);
    wash(ctx, rng, 60, 395, 392, 57, PAL.sage, 1);
    pencilLine(ctx, rng, 70, 400, 210, 190, o);
    pencilLine(ctx, rng, 210, 190, 300, 330, o);
    pencilLine(ctx, rng, 250, 270, 340, 150, o);
    pencilLine(ctx, rng, 340, 150, 442, 400, o);
    pencilLine(ctx, rng, 60, 400, 452, 400, o);
    crossHatch(ctx, rng, 360, 230, 70, 160, 7, 0.24);
    const sun = () => {
      ctx.beginPath();
      ctx.arc(140, 130, 30, 0, Math.PI * 2);
    };
    washPath(ctx, rng, sun, 108, 98, 64, 64, PAL.yellow, 1.3);
    sketchEllipse(ctx, rng, 140, 130, 32, 32, { alpha: 0.8, width: 2.4 });
  } else {
    wash(ctx, rng, 60, 60, 392, 392, PAL.peach, 0.5);
    wash(ctx, rng, 156, 156, 200, 128, PAL.blue, 0.9);
    pencilLine(ctx, rng, 176, 200, 250, 200, { alpha: 0.9, width: 3, color: '255,245,220', passes: 1 });
    pencilLine(ctx, rng, 176, 226, 300, 226, { alpha: 0.9, width: 3, color: '255,245,220', passes: 1 });
    pencilLine(ctx, rng, 176, 252, 230, 252, { alpha: 0.9, width: 3, color: '255,245,220', passes: 1 });
    const base = () => {
      ctx.beginPath();
      ctx.moveTo(140, 300);
      ctx.lineTo(372, 300);
      ctx.lineTo(412, 370);
      ctx.lineTo(100, 370);
      ctx.closePath();
    };
    washPath(ctx, rng, base, 100, 300, 312, 70, '#9a9a9a', 0.8);
    sketchRect(ctx, rng, 140, 140, 232, 160, { alpha: 0.9, width: 3 });
    sketchRect(ctx, rng, 156, 156, 200, 128, { alpha: 0.5, width: 1.6 });
    pencilLine(ctx, rng, 140, 300, 100, 370, o);
    pencilLine(ctx, rng, 372, 300, 412, 370, o);
    pencilLine(ctx, rng, 100, 370, 412, 370, o);
    crossHatch(ctx, rng, 120, 318, 272, 40, 6, 0.22);
  }
  return toTexture(c);
}

/** Warm glow for the far end of the corridor and the open doorways. */
export function glowTexture(): THREE.CanvasTexture {
  const S = 512;
  const { c, ctx } = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,252,238,1)');
  g.addColorStop(0.45, 'rgba(252,236,190,0.85)');
  g.addColorStop(1, 'rgba(243,230,200,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return toTexture(c);
}
