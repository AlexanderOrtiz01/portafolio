import * as THREE from 'three';
import {
  PAL,
  colourPencil,
  granulate,
  hatch,
  makeCanvas,
  paper,
  pencilLine,
  rgbStr,
  seeded,
  sketchEllipse,
  sketchRect,
  smudges,
  tone,
  toTexture,
  wash,
} from './textures';

/** The apartment building seen from the street: render, slate cladding, glass doors, windows, railings. */

const SLATE = '#5d6b78';
const SLATE_DARK = '#46525e';

/** Pale grey render with faint panel joints. 512², repeat. */
export function stuccoTexture(seed = 151): THREE.CanvasTexture {
  const S = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#dcdcd8');
  smudges(ctx, rng, S, S, 7, 0.07, '110,125,145');
  smudges(ctx, rng, S, S, 4, 0.12, '255,250,238');
  granulate(ctx, 0, 0, S, S, 0.5);
  pencilLine(ctx, rng, 0, 2, S, 2, { alpha: 0.28, width: 1.4, passes: 1, overshoot: 0 });
  return toTexture(c, true);
}

/** Dark slate cladding in wide horizontal boards. 512², repeat. */
export function claddingTexture(seed = 157): THREE.CanvasTexture {
  const S = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#aab2ba');
  ctx.fillStyle = `rgba(${rgbStr(SLATE)},0.8)`;
  ctx.fillRect(0, 0, S, S);
  smudges(ctx, rng, S, S, 6, 0.14, '225,232,240');
  granulate(ctx, 0, 0, S, S, 0.8);
  colourPencil(ctx, rng, 0, 0, S, S, SLATE_DARK, 0.22, 9, 0.12);
  for (let y = 0; y < S; y += 128) {
    tone(ctx, 0, y, S, 26, 'top', 0.22);
    pencilLine(ctx, rng, 0, y + 2, S, y + 2, { alpha: 0.75, width: 2, overshoot: 0 });
  }
  return toTexture(c, true);
}

/** A glazed door leaf in a slate frame. `handle`: -1 left edge, 1 right edge. 512×1024. */
export function glassDoorTexture(handle: -1 | 1 = 1, seed = 163): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const rng = seeded(seed + handle);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng, '#cdd2d6');
  wash(ctx, rng, 0, 0, W, H, SLATE_DARK, 1.5);
  const m = 62;
  const gh = H - m - 120;
  ctx.fillStyle = '#eef3f2';
  ctx.fillRect(m, m, W - m * 2, gh);
  wash(ctx, rng, m, m, W - m * 2, gh, PAL.sky, 0.95);
  // the lit corridor glows through the lower half
  tone(ctx, m, m + gh * 0.35, W - m * 2, gh * 0.65, 'bottom', 0.6, rgbStr(PAL.butter));
  tone(ctx, m, m, W - m * 2, gh * 0.4, 'top', 0.3, rgbStr(PAL.blue));
  hatch(ctx, rng, m, m, W - m * 2, gh, -0.9, 18, 0.13);
  for (const [x, y, l] of [[110, 330, 170], [150, 350, 150], [250, 720, 130]]) {
    pencilLine(ctx, rng, x, y, x + l, y - l, { alpha: 0.8, width: 7, color: '255,255,250', passes: 1 });
  }
  sketchRect(ctx, rng, m, m, W - m * 2, gh, { alpha: 0.85, width: 3 });
  sketchRect(ctx, rng, 5, 5, W - 10, H - 10, { alpha: 0.85, width: 3.5 });
  const x = handle > 0 ? W - 40 : 24;
  ctx.fillStyle = '#f1efe8';
  ctx.fillRect(x, 400, 16, 300);
  tone(ctx, x, 400, 16, 300, 'right', 0.4);
  sketchRect(ctx, rng, x, 400, 16, 300, { alpha: 0.9, width: 2 });
  return toTexture(c);
}

/** A white-framed window; `tall` makes it a two-leaf balcony door. */
export function flatWindowTexture(tall = false, seed = 167): THREE.CanvasTexture {
  const W = 512;
  const H = tall ? 640 : 512;
  const rng = seeded(seed + (tall ? 1 : 0));
  const { c, ctx } = makeCanvas(W, H);
  ctx.fillStyle = '#faf7ee';
  ctx.fillRect(0, 0, W, H);
  const pane = (x: number, w: number, curtain: boolean) => {
    const y = 34;
    const h = H - 68;
    wash(ctx, rng, x, y, w, h, PAL.sky, 1.15);
    tone(ctx, x, y, w, h, 'top', 0.4, rgbStr(PAL.blue));
    if (curtain) {
      ctx.fillStyle = 'rgba(250,240,214,0.72)';
      ctx.fillRect(x, y, w * 0.5, h);
      for (let i = 1; i < 5; i++) pencilLine(ctx, rng, x + i * w * 0.1, y, x + i * w * 0.1, y + h, { alpha: 0.3, width: 1.3, passes: 1, overshoot: 0 });
    }
    pencilLine(ctx, rng, x + w * 0.35, y + h * 0.5, x + w * 0.85, y + h * 0.22, { alpha: 0.85, width: 6, color: '255,255,250', passes: 1 });
    hatch(ctx, rng, x, y, w, h, -0.9, 16, 0.12);
    sketchRect(ctx, rng, x, y, w, h, { alpha: 0.8, width: 2.6 });
  };
  pane(34, 206, true);
  pane(272, 206, false);
  sketchRect(ctx, rng, 5, 5, W - 10, H - 10, { alpha: 0.85, width: 3.5 });
  return toTexture(c);
}

/** Black iron railing with thin upright bars, transparent gaps. 512×256, repeat x. */
export function ironRailTexture(seed = 173): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const iron = '58,64,72';
  ctx.fillStyle = `rgb(${iron})`;
  for (let i = 0; i < 12; i++) {
    const x = ((i + 0.5) * W) / 12;
    ctx.fillRect(x - 4, 8, 8, H - 16);
    pencilLine(ctx, rng, x + 5, 12, x + 5, H - 12, { alpha: 0.5, width: 1.4, passes: 1, overshoot: 0 });
  }
  ctx.fillRect(0, 4, W, 18);
  ctx.fillRect(0, H - 24, W, 14);
  pencilLine(ctx, rng, 0, 8, W, 8, { alpha: 0.6, width: 2, color: '190,200,210', passes: 1, overshoot: 0 });
  return toTexture(c, true);
}

/** The entry phone: a steel plate with a screen and keypad. 256×512. */
export function intercomTexture(seed = 179): THREE.CanvasTexture {
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(256, 512);
  ctx.fillStyle = '#efeee9';
  ctx.fillRect(0, 0, 256, 512);
  tone(ctx, 0, 0, 256, 512, 'bottom', 0.2);
  wash(ctx, rng, 44, 44, 168, 110, PAL.blue, 1.2);
  sketchRect(ctx, rng, 44, 44, 168, 110, { alpha: 0.9, width: 4 });
  for (let i = 0; i < 12; i++) {
    sketchEllipse(ctx, rng, 68 + (i % 3) * 60, 215 + Math.floor(i / 3) * 68, 20, 20, { alpha: 0.9, width: 4 });
  }
  sketchRect(ctx, rng, 6, 6, 244, 500, { alpha: 0.9, width: 6 });
  return toTexture(c);
}

/** The residents' mailboxes: three by three in brushed light metal, each with a slot, a number and a lock. 512². */
export function mailboxTexture(seed = 181): THREE.CanvasTexture {
  const S = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  ctx.fillStyle = '#b9bdc0';
  ctx.fillRect(0, 0, S, S);
  // the underside of the casing, in shadow
  tone(ctx, 0, S - 34, S, 34, 'bottom', 0.65);
  const m = 22;
  const gap = 10;
  const w = (S - m * 2 - gap * 2) / 3;
  const h = (S - m - 36 - gap * 2) / 3;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 24px Arial, Helvetica, sans-serif';
  for (let i = 0; i < 9; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = m + col * (w + gap);
    const y = m + row * (h + gap);
    ctx.fillStyle = '#dfe1e1';
    ctx.fillRect(x, y, w, h);
    // brushed grain
    for (let k = 0; k < 16; k++) {
      const gy = y + 4 + rng() * (h - 8);
      pencilLine(ctx, rng, x + 3, gy, x + w - 3, gy, { alpha: 0.22, width: 1.2, color: k % 2 ? '255,255,255' : '120,128,136', passes: 1, overshoot: 0 });
    }
    tone(ctx, x, y + h - 26, w, 26, 'bottom', 0.3);
    // letter slot under its flap
    ctx.fillStyle = '#3f464d';
    ctx.fillRect(x + 20, y + 24, w - 40, 15);
    pencilLine(ctx, rng, x + 20, y + 42, x + w - 20, y + 42, { alpha: 0.9, width: 3, color: '255,255,255', passes: 1, overshoot: 0 });
    sketchRect(ctx, rng, x + 20, y + 24, w - 40, 15, { alpha: 0.9, width: 2 });
    // number plate
    ctx.fillStyle = '#fbf9f2';
    ctx.fillRect(x + 20, y + 72, 54, 34);
    sketchRect(ctx, rng, x + 20, y + 72, 54, 34, { alpha: 0.8, width: 2 });
    ctx.fillStyle = '#3a4048';
    ctx.fillText(`${row + 1}${'ABC'[col]}`, x + 47, y + 90);
    // keyhole
    const kx = x + w - 34;
    const ky = y + 89;
    sketchEllipse(ctx, rng, kx, ky, 11, 11, { alpha: 0.9, width: 2.4 });
    ctx.fillRect(kx - 1.5, ky - 6, 3, 12);
    sketchRect(ctx, rng, x, y, w, h, { alpha: 0.85, width: 2.8 });
  }
  sketchRect(ctx, rng, 5, 5, S - 10, S - 10, { alpha: 0.9, width: 4 });
  return toTexture(c);
}
