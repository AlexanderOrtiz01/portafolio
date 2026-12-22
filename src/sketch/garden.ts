import * as THREE from 'three';
import {
  GRAPHITE,
  PAL,
  granulate,
  hatch,
  makeCanvas,
  paper,
  pencilLine,
  pick,
  rgbStr,
  seeded,
  smudges,
  toTexture,
  tone,
  washPath,
  type Ctx,
  type Rng,
} from './textures';

/**
 * The garden at the apartment building's entrance: clipped boxwood in slate pots, yellow
 * flower shrubs and greenery for the concrete planters, and the pavers and concrete around them.
 */

const DEEP = '#3f7a45';
const SLATE = '#6f7a82';

/** Opaque foliage mass: green wash, leaf dabs lit from the top left, and a loopy pencil edge. */
function foliage(ctx: Ctx, rng: Rng, cx: number, cy: number, rx: number, ry: number, base: string, leaf: number, wobble: number): void {
  const steps = Math.max(18, Math.round((rx + ry) / 7));
  const pts: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const k = 1 - wobble * rng();
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  const path = () => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % steps];
      if (i === 0) ctx.moveTo(x, y);
      // each scallop bulges outwards from the centre
      ctx.quadraticCurveTo(cx + ((x + nx) / 2 - cx) * 1.06, cy + ((y + ny) / 2 - cy) * 1.06, nx, ny);
    });
    ctx.closePath();
  };
  ctx.fillStyle = '#c3d3a4';
  path();
  ctx.fill();
  washPath(ctx, rng, path, cx - rx * 1.1, cy - ry * 1.1, rx * 2.2, ry * 2.2, base, 1.2);

  ctx.save();
  path();
  ctx.clip();
  const r = Math.max(rx, ry);
  const shade = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.45, r * 0.2, cx - rx * 0.1, cy - ry * 0.1, r * 1.25);
  shade.addColorStop(0, `rgba(${rgbStr(PAL.lime)},0.5)`);
  shade.addColorStop(0.5, 'rgba(60,105,60,0.1)');
  shade.addColorStop(1, 'rgba(28,62,44,0.6)');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - rx * 1.1, cy - ry * 1.1, rx * 2.2, ry * 2.2);
  hatch(ctx, rng, cx, cy, rx, ry, Math.PI / 4, 7, 0.25, '35,70,48');
  const n = Math.min(620, Math.round((rx * ry * 2.2) / (leaf * leaf)));
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng());
    const ux = Math.cos(a) * d;
    const uy = Math.sin(a) * d;
    const lit = -ux * 0.5 - uy * 0.7 + (rng() - 0.5) * 0.9;
    const col = lit > 0.35 ? rgbStr(PAL.lime) : lit > -0.1 ? rgbStr(PAL.sage) : '38,82,50';
    ctx.fillStyle = `rgba(${col},${0.4 + rng() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(cx + ux * rx, cy + uy * ry, leaf * (0.6 + rng() * 0.5), leaf * 0.42, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    if (i % 4 === 0) {
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = `rgba(${GRAPHITE},0.32)`;
      ctx.stroke();
    }
  }
  ctx.restore();

  path();
  ctx.lineWidth = 2;
  ctx.strokeStyle = `rgba(${GRAPHITE},0.7)`;
  ctx.stroke();
}

/** Clipped round boxwood in a tall tapered slate pot, transparent around it. 512×1024. */
export function potTexture(seed = 211): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const top = H - 560;
  const rim = 34;
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(158, top + rim);
    ctx.lineTo(354, top + rim);
    ctx.lineTo(324, H);
    ctx.lineTo(188, H);
    ctx.closePath();
  };
  const lip = () => {
    ctx.beginPath();
    ctx.rect(150, top, 212, rim);
  };
  for (const part of [body, lip]) {
    ctx.fillStyle = '#c9cccb';
    part();
    ctx.fill();
    washPath(ctx, rng, part, 150, top, 212, 560, SLATE, 1.25);
  }
  ctx.save();
  body();
  ctx.clip();
  tone(ctx, 150, top + rim, 212, 560 - rim, 'right', 0.4);
  tone(ctx, 150, top + rim, 212, 70, 'top', 0.35);
  tone(ctx, 150, H - 90, 212, 90, 'bottom', 0.25);
  hatch(ctx, rng, 262, top + rim, 100, 560 - rim, Math.PI / 3, 9, 0.22);
  ctx.restore();
  tone(ctx, 150, top, 212, rim, 'right', 0.25);
  pencilLine(ctx, rng, 158, top + rim, 188, H, { alpha: 0.85, width: 2.6 });
  pencilLine(ctx, rng, 354, top + rim, 324, H, { alpha: 0.9, width: 3 });
  pencilLine(ctx, rng, 188, H - 3, 324, H - 3, { alpha: 0.85, width: 2.6 });
  pencilLine(ctx, rng, 150, top, 150, top + rim, { alpha: 0.85, width: 2.4 });
  pencilLine(ctx, rng, 362, top, 362, top + rim, { alpha: 0.85, width: 2.4 });
  pencilLine(ctx, rng, 150, top + rim, 362, top + rim, { alpha: 0.85, width: 2.4 });
  pencilLine(ctx, rng, 182, top + 60, 204, H - 40, { alpha: 0.4, width: 4, passes: 1, color: '240,244,244' });
  foliage(ctx, rng, W / 2, 300, 190, 190, DEEP, 9, 0.035);
  return toTexture(c);
}

/** Loose grass blades fanning up from the bottom edge. */
function blades(ctx: Ctx, rng: Rng, x: number, h: number, bottom: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const bx = x + (rng() - 0.5) * 26;
    const lean = (rng() - 0.5) * 70;
    const bh = h * (0.6 + rng() * 0.4);
    const col = pick(rng, [rgbStr(PAL.green), rgbStr(PAL.sage), rgbStr(PAL.olive), '45,90,55']);
    ctx.beginPath();
    ctx.moveTo(bx, bottom);
    ctx.quadraticCurveTo(bx + lean * 0.15, bottom - bh * 0.65, bx + lean, bottom - bh);
    ctx.lineWidth = 2.4 + rng() * 2;
    ctx.strokeStyle = `rgba(${col},0.95)`;
    ctx.stroke();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = `rgba(${GRAPHITE},0.4)`;
    ctx.stroke();
  }
}

/** A dense low row of shrubs covered in golden flowers, transparent above. 1024×384. */
export function flowersTexture(seed = 223): THREE.CanvasTexture {
  const W = 1024;
  const H = 384;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const flower = (x: number, y: number, r: number) => {
    ctx.beginPath();
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + r;
      const px = x + Math.cos(a) * r * 0.6;
      const py = y + Math.sin(a) * r * 0.6;
      ctx.moveTo(px + r * 0.52, py);
      ctx.arc(px, py, r * 0.52, 0, Math.PI * 2);
    }
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(120,80,25,0.6)';
    ctx.stroke();
    ctx.fillStyle = rng() < 0.8 ? PAL.yellow : PAL.butter;
    ctx.fill();
    ctx.fillStyle = rng() < 0.6 ? PAL.orange : PAL.ochre;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  };
  // back row taller, front row lower and overlapping it
  for (const [count, height, spread] of [
    [7, 235, 70],
    [8, 150, 50],
  ]) {
    for (let i = 0; i < count; i++) {
      const rx = 88 + rng() * 18;
      const cx = rx + 12 + ((W - 2 * rx - 24) * i) / (count - 1);
      const ry = height + rng() * spread;
      foliage(ctx, rng, cx, H + 10, rx, ry, pick(rng, [PAL.green, DEEP, PAL.sage]), 9, 0.1);
      for (let f = 0; f < 58; f++) {
        // upper half of the ellipse only: the rest is below the canvas
        const a = Math.PI + rng() * Math.PI;
        const d = Math.sqrt(rng()) * 0.94;
        flower(cx + Math.cos(a) * rx * d, H + 10 + Math.sin(a) * ry * d, 6 + rng() * 5);
      }
    }
  }
  return toTexture(c);
}

/** Low green shrubs of mixed heights with grass blades, transparent above. 1024×384. */
export function shrubsTexture(seed = 227): THREE.CanvasTexture {
  const W = 1024;
  const H = 384;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const greens = [PAL.green, DEEP, PAL.sage, PAL.olive];
  for (let i = 0; i < 10; i++) blades(ctx, rng, 60 + i * 100, 260 + rng() * 90, H, 9);
  for (const [count, height, spread] of [
    [7, 150, 150],
    [9, 85, 80],
  ]) {
    for (let i = 0; i < count; i++) {
      const rx = 78 + rng() * 26;
      const cx = rx + 10 + ((W - 2 * rx - 20) * i) / (count - 1);
      foliage(ctx, rng, cx, H + 10, rx, height + rng() * spread, greens[(i + count) % greens.length], 10, 0.12);
    }
  }
  for (let i = 0; i < 7; i++) blades(ctx, rng, 70 + i * 146 + rng() * 20, 110 + rng() * 70, H, 8);
  return toTexture(c);
}

/** Calm warm-grey pavers in running bond, tileable both ways. 512². */
export function paverTexture(seed = 229): THREE.CanvasTexture {
  const S = 512;
  const BW = 128;
  const BH = 64;
  const G = 2;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#b9b2a6', 0.6);
  const line = { alpha: 0.38, width: 1.2, jitter: 0.6, passes: 1, overshoot: 0 };
  for (let r = 0; r < S / BH; r++) {
    const y = r * BH + G;
    const h = BH - G * 2;
    for (let k = 0; k < S / BW; k++) {
      const x0 = k * BW + (r % 2) * (BW / 2) + G;
      const w = BW - G * 2;
      const fill = pick(rng, ['#d8d2c7', '#d3cdc2', '#dcd7cd', '#cfcac0']);
      // a paver crossing the right edge is drawn again on the left
      for (const x of x0 + w > S ? [x0, x0 - S] : [x0]) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, w, h);
        tone(ctx, x, y, w, h, 'bottom', 0.06);
        pencilLine(ctx, rng, x, y, x + w, y, line);
        pencilLine(ctx, rng, x, y + h, x + w, y + h, { ...line, alpha: 0.5 });
        pencilLine(ctx, rng, x, y, x, y + h, line);
        pencilLine(ctx, rng, x + w, y, x + w, y + h, { ...line, alpha: 0.5 });
      }
    }
  }
  granulate(ctx, 0, 0, S, S, 0.45);
  smudges(ctx, rng, S, S, 4, 0.03);
  return toTexture(c, true);
}

/** Light concrete planter wall with a pale top lip, repeats along its length. 512×128. */
export function concreteTexture(seed = 233): THREE.CanvasTexture {
  const W = 512;
  const H = 128;
  const LIP = 18;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng, '#cfcdc7', 0.8);
  granulate(ctx, 0, 0, W, H, 0.5);
  smudges(ctx, rng, W, H, 5, 0.04);
  tone(ctx, 0, LIP, W, H - LIP, 'bottom', 0.14);
  ctx.fillStyle = 'rgba(246,243,236,0.75)';
  ctx.fillRect(0, 0, W, LIP);
  tone(ctx, 0, LIP, W, 12, 'top', 0.22);
  // the strokes run past both ends, so their lift-off never shows at the seam
  for (const [y, alpha, width] of [
    [3, 0.75, 2.2],
    [LIP, 0.5, 1.5],
    [H - 3, 0.75, 2.2],
  ]) {
    pencilLine(ctx, rng, -40, y, W + 40, y, { alpha, width, jitter: 0.6 });
  }
  return toTexture(c, true);
}
