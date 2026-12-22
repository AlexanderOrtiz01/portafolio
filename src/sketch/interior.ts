import type * as THREE from 'three';
import {
  PAL,
  colourPencil,
  granulate,
  hatch,
  makeCanvas,
  paper,
  pencilLine,
  pick,
  rgbStr,
  seeded,
  sketchRect,
  smudges,
  tone,
  toTexture,
  wash,
} from './textures';

/** The inside of the apartment building: floor tiles, runner, ceiling lights, flat doors and their frames. */

const SLATE = '#5d6b78';
const SLATE_DARK = '#46525e';

/** Large warm-grey floor tiles with thin joints, two by two. 512², repeat. */
export function floorTileTexture(seed = 241): THREE.CanvasTexture {
  const S = 512;
  const T = S / 2;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#d9d3c7', 0.7);
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * T;
    const y = Math.floor(i / 2) * T;
    ctx.fillStyle = `rgba(${pick(rng, ['236,231,220', '205,198,185', '224,218,206'])},0.55)`;
    ctx.fillRect(x, y, T, T);
    // a soft diagonal sheen, like light on polished stone
    hatch(ctx, rng, x + 8, y + 8, T - 16, T - 16, -0.8, 26, 0.08);
    tone(ctx, x, y, T, 14, 'top', 0.08);
    tone(ctx, x, y, 14, T, 'left', 0.08);
  }
  granulate(ctx, 0, 0, S, S, 0.4);
  smudges(ctx, rng, S, S, 4, 0.04, '110,115,125');
  for (const k of [1, T]) {
    pencilLine(ctx, rng, -40, k, S + 40, k, { alpha: 0.6, width: 1.8, jitter: 0.5, passes: 1, overshoot: 0 });
    pencilLine(ctx, rng, k, -40, k, S + 40, { alpha: 0.6, width: 1.8, jitter: 0.5, passes: 1, overshoot: 0 });
  }
  return toTexture(c, true);
}

/** A slate-blue woven runner with a pale border on both sides. 256², repeats along its length. */
export function runnerTexture(seed = 251): THREE.CanvasTexture {
  const S = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#98a3ac');
  ctx.fillStyle = `rgba(${rgbStr(SLATE)},0.6)`;
  ctx.fillRect(0, 0, S, S);
  granulate(ctx, 0, 0, S, S, 0.7);
  for (let y = 4; y < S; y += 8) {
    pencilLine(ctx, rng, 0, y, S, y, { alpha: 0.16, width: 1.4, jitter: 0.6, passes: 1, overshoot: 0, color: rgbStr(SLATE_DARK) });
  }
  for (const x of [18, S - 26]) {
    ctx.fillStyle = 'rgba(240,237,228,0.75)';
    ctx.fillRect(x, 0, 8, S);
  }
  for (const x of [3, S - 3]) pencilLine(ctx, rng, x, -20, x, S + 20, { alpha: 0.85, width: 2.6, jitter: 0.5, overshoot: 0 });
  return toTexture(c, true);
}

/** White ceiling with one long recessed warm light across the middle of each tile. 1024×512, repeat. */
export function ceilingTexture(seed = 37): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng, '#f4f2ec', 0.6);
  hatch(ctx, rng, 0, 0, W, H, Math.PI / 5, 16, 0.05);
  for (const x of [0, W / 4, W / 2, (W * 3) / 4]) {
    pencilLine(ctx, rng, x + 1, -20, x + 1, H + 20, { alpha: 0.22, width: 1.2, jitter: 0.5, passes: 1, overshoot: 0 });
  }
  pencilLine(ctx, rng, -20, 1, W + 20, 1, { alpha: 0.3, width: 1.4, jitter: 0.5, passes: 1, overshoot: 0 });
  const pw = 360;
  const ph = 96;
  const px = (W - pw) / 2;
  const py = (H - ph) / 2;
  // warm light spilling over the plaster, squashed to the shape of the lamp
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(1.7, 1);
  const glow = ctx.createRadialGradient(0, 0, 20, 0, 0, 230);
  glow.addColorStop(0, 'rgba(255,216,115,0.55)');
  glow.addColorStop(1, 'rgba(255,216,115,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-240, -240, 480, 480);
  ctx.restore();
  ctx.fillStyle = '#fff6d6';
  ctx.fillRect(px, py, pw, ph);
  tone(ctx, px, py, pw, ph, 'top', 0.45, rgbStr(PAL.yellow));
  hatch(ctx, rng, px, py, pw, ph, 0.7, 14, 0.18, rgbStr(PAL.honey));
  sketchRect(ctx, rng, px, py, pw, ph, { alpha: 0.75, width: 2.4 });
  sketchRect(ctx, rng, px - 10, py - 10, pw + 20, ph + 20, { alpha: 0.4, width: 1.4, passes: 1 });
  return toTexture(c, true);
}

/**
 * A flush modern door leaf, 512×1024, drawn in pale greys: the material's colour gives each door
 * its own paint, and the steel handle is a separate piece so it stays grey.
 */
export function doorLeafTexture(seed = 257): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng, '#f3f1ec', 0.8);
  wash(ctx, rng, 0, 0, W, H, '#d3d3d0', 0.8);
  colourPencil(ctx, rng, 0, 0, W, H, '#9da1a5', 0.24, 8, Math.PI / 2.15);
  tone(ctx, 0, 0, W, H, 'left', 0.14);
  tone(ctx, 0, H * 0.65, W, H * 0.35, 'bottom', 0.16);
  // wide boards, parted by shadow gaps
  for (const y of [256, 512, 768]) {
    tone(ctx, 14, y, W - 28, 22, 'top', 0.2);
    pencilLine(ctx, rng, 14, y, W - 14, y, { alpha: 0.75, width: 2.6, overshoot: 0 });
    pencilLine(ctx, rng, 14, y + 5, W - 14, y + 5, { alpha: 0.7, width: 2, passes: 1, overshoot: 0, color: '255,255,252' });
  }
  sketchRect(ctx, rng, 6, 6, W - 12, H - 12, { alpha: 0.95, width: 3 });
  // spyhole
  ctx.fillStyle = `rgb(${rgbStr(SLATE_DARK)})`;
  ctx.beginPath();
  ctx.arc(W / 2, 330, 9, 0, Math.PI * 2);
  ctx.fill();
  hatch(ctx, rng, 10, H - 40, W - 20, 30, 0.7, 6, 0.25);
  return toTexture(c);
}

/**
 * Slate door trim with a see-through middle, 640×1152. The opening is 512×1024,
 * centred horizontally and touching the bottom edge, so it lines up with doorLeafTexture.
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
  paper(ctx, W, H, rng, '#8b96a0');
  wash(ctx, rng, 0, 0, W, H, SLATE_DARK, 1.3);
  colourPencil(ctx, rng, 0, 0, W, H, SLATE, 0.3, 8, Math.PI / 2.1);
  // the inner edge is in shadow
  tone(ctx, ox - 30, oy - 30, 30, H, 'right', 0.4);
  tone(ctx, W - ox, oy - 30, 30, H, 'left', 0.4);
  tone(ctx, ox, oy - 30, 512, 30, 'bottom', 0.4);
  ctx.restore();
  const edge = { alpha: 0.95, width: 2.8 };
  for (const [x, y] of [[4, 4], [ox, oy]]) {
    pencilLine(ctx, rng, x, H, x, y, edge);
    pencilLine(ctx, rng, x, y, W - x, y, edge);
    pencilLine(ctx, rng, W - x, y, W - x, H, edge);
  }
  // light caught along the outer edge
  const light = { alpha: 0.55, width: 2.4, passes: 1, color: '225,232,240' };
  pencilLine(ctx, rng, 14, H, 14, 16, light);
  pencilLine(ctx, rng, 14, 16, W - 14, 16, light);
  return toTexture(c);
}
