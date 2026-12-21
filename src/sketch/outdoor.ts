import * as THREE from 'three';
import {
  GRAPHITE,
  PAL,
  colourPencil,
  crossHatch,
  granulate,
  hatch,
  makeCanvas,
  paper,
  pencilLine,
  pick,
  rgbStr,
  seeded,
  sketchEllipse,
  sketchRect,
  smudges,
  tint,
  toTexture,
  tone,
  wash,
  washPath,
  type Ctx,
  type Rng,
} from './textures';

/**
 * Outdoor pieces for the sketch world: the entrance facade (ground, path, tree, window, bush)
 * and the balcony behind each door (railing, skyline, clouds, sun). Graphite linework with
 * coloured pencil and watercolour on top, all drawn by code.
 */

/** Call `draw(dx, dy)` at the offsets where a feature near (x, y) with radius r shows on a tile. */
function wrapped(x: number, y: number, r: number, w: number, h: number, draw: (dx: number, dy: number) => void): void {
  for (const dx of [-w, 0, w]) {
    for (const dy of [-h, 0, h]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r < 0 || px - r > w || py + r < 0 || py - r > h) continue;
      draw(dx, dy);
    }
  }
}

/** Tileable lush ground: sage watercolour, grass tufts, pebbles and flower dots. 512², repeat. */
export function groundTexture(seed = 61): THREE.CanvasTexture {
  const S = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#e9eccd');
  ctx.fillStyle = `rgba(${rgbStr(PAL.sage)},0.6)`;
  ctx.fillRect(0, 0, S, S);
  smudges(ctx, rng, S, S, 8, 0.18, rgbStr(PAL.green));
  smudges(ctx, rng, S, S, 4, 0.14, rgbStr(PAL.lime));
  granulate(ctx, 0, 0, S, S, 0.8);
  colourPencil(ctx, rng, 0, 0, S, S, PAL.green, 0.2, 9, -Math.PI / 2.4);
  for (let i = 0; i < 90; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const blades = 3 + Math.floor(rng() * 4);
    const col = rng() < 0.6 ? rgbStr(PAL.green) : GRAPHITE;
    const bs: [number, number][] = [];
    for (let b = 0; b < blades; b++) bs.push([-Math.PI / 2 + (rng() - 0.5) * 1.1, 6 + rng() * 12]);
    wrapped(x, y, 24, S, S, (dx, dy) => {
      bs.forEach(([a, l], b) => {
        pencilLine(ctx, rng, x + dx + b * 2, y + dy, x + dx + b * 2 + Math.cos(a) * l, y + dy + Math.sin(a) * l, {
          alpha: col === GRAPHITE ? 0.4 : 0.75,
          width: col === GRAPHITE ? 1 : 1.6,
          passes: 1,
          overshoot: 0,
          color: col,
        });
      });
    });
  }
  for (let i = 0; i < 30; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const rx = 2 + rng() * 5;
    const ry = 1.5 + rng() * 3;
    wrapped(x, y, 8, S, S, (dx, dy) => {
      ctx.fillStyle = 'rgba(210,190,160,0.8)';
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      sketchEllipse(ctx, rng, x + dx, y + dy, rx, ry, { alpha: 0.4, width: 1, passes: 1 });
    });
  }
  // flower dots: yellow, pink and white
  for (let i = 0; i < 46; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const hex = pick(rng, [PAL.yellow, PAL.pink, PAL.yellow, '#fffaf0', PAL.lilac]);
    const r = 2.5 + rng() * 2.5;
    wrapped(x, y, 10, S, S, (dx, dy) => {
      ctx.fillStyle = `rgba(${rgbStr(hex)},0.95)`;
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + dx + Math.cos(a) * r * 0.8, y + dy + Math.sin(a) * r * 0.8, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = hex === PAL.yellow ? 'rgba(200,110,40,0.9)' : 'rgba(240,190,60,0.95)';
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  return toTexture(c, true);
}

/** Warm sandstone stepping-stone path, 512×1024, repeats along its length. */
export function pathTexture(seed = 67): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  paper(ctx, W, H, rng, '#ece0c8');
  // mossy gaps between stones
  ctx.fillStyle = `rgba(${rgbStr(PAL.sage)},0.35)`;
  ctx.fillRect(0, 0, W, H);
  let y = 0;
  const stones = [PAL.sand, PAL.sand, PAL.peach, PAL.ochre, '#d8c3a0'];
  while (y < H) {
    const h = Math.min(90 + rng() * 60, H - y);
    // the last row fills to the edge so the tile repeats cleanly
    const rowH = H - y - h < 60 ? H - y : h;
    let x = 20;
    while (x < W - 60) {
      const w = 110 + rng() * 120;
      const ww = Math.min(w, W - 20 - x);
      const sx = x + 5;
      const sy = y + 5;
      const sw = ww - 10;
      const sh = rowH - 10;
      tint(ctx, rng, sx, sy, sw, sh, pick(rng, stones), 0.6);
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, sw, sh);
      ctx.clip();
      granulate(ctx, sx, sy, sw, sh, 0.9);
      ctx.restore();
      tone(ctx, sx, sy, sw, sh, 'bottom', 0.2);
      if (rng() < 0.5) hatch(ctx, rng, sx + 2, sy + sh - 20, sw - 4, 18, 0.3, 6, 0.24);
      sketchRect(ctx, rng, sx, sy, sw, sh, { alpha: 0.7, width: 1.8, jitter: 2.5 });
      x += ww;
    }
    y += rowH;
  }
  // grassy edges
  for (const ex of [6, W - 6]) {
    for (let i = 0; i < 50; i++) {
      const yy = 12 + rng() * (H - 24);
      pencilLine(ctx, rng, ex, yy, ex + (rng() - 0.5) * 14, yy - 10 - rng() * 10, {
        alpha: 0.7,
        width: 1.6,
        passes: 1,
        overshoot: 0,
        color: rgbStr(PAL.green),
      });
    }
  }
  return toTexture(c, true);
}

/** A window with sky-blue glass, teal shutters and a flower box, transparent around it. 512². */
export function windowTexture(seed = 71): THREE.CanvasTexture {
  const S = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  const x = 96;
  const y = 40;
  const w = 320;
  const h = 360;
  ctx.fillStyle = '#f7f1e2';
  ctx.fillRect(x, y, w, h);
  // panes: sky-blue glass, lighter at the top, with reflections
  wash(ctx, rng, x + 14, y + 14, w - 28, h - 28, PAL.sky, 1.1);
  tone(ctx, x + 14, y + 14, w - 28, h - 28, 'bottom', 0.25, rgbStr(PAL.blue));
  for (const [ox, oy] of [
    [40, 40],
    [w / 2 + 30, h / 2 + 30],
  ]) {
    pencilLine(ctx, rng, x + ox, y + oy + 60, x + ox + 60, y + oy, { alpha: 0.85, width: 6, color: '255,255,250', passes: 1 });
    pencilLine(ctx, rng, x + ox + 20, y + oy + 70, x + ox + 70, y + oy + 20, { alpha: 0.7, width: 3, color: '255,255,250', passes: 1 });
  }
  hatch(ctx, rng, x + 14, y + 14, w - 28, h - 28, -0.9, 16, 0.12);
  wash(ctx, rng, x, y, w, 14, PAL.butter, 1);
  sketchRect(ctx, rng, x, y, w, h, { alpha: 0.9, width: 3 });
  sketchRect(ctx, rng, x + 14, y + 14, w - 28, h - 28, { alpha: 0.7, width: 2 });
  pencilLine(ctx, rng, x + w / 2, y + 14, x + w / 2, y + h - 14, { alpha: 0.85, width: 3 });
  pencilLine(ctx, rng, x + 14, y + h / 2, x + w - 14, y + h / 2, { alpha: 0.85, width: 3 });
  // shutters
  for (const sx of [x - 70, x + w + 4]) {
    ctx.fillStyle = '#efe8d8';
    ctx.fillRect(sx, y, 66, h);
    wash(ctx, rng, sx, y, 66, h, PAL.teal, 1.1);
    tone(ctx, sx, y, 66, h, sx < x ? 'right' : 'left', 0.22);
    sketchRect(ctx, rng, sx, y, 66, h, { alpha: 0.85, width: 2 });
    for (let yy = y + 18; yy < y + h - 10; yy += 18) {
      pencilLine(ctx, rng, sx + 6, yy, sx + 60, yy + 4, { alpha: 0.5, width: 1.3, passes: 1 });
    }
  }
  // sill and flower box
  pencilLine(ctx, rng, x - 20, y + h + 6, x + w + 20, y + h + 6, { alpha: 0.9, width: 3.2 });
  const by = y + h + 12;
  ctx.fillStyle = '#efe7d8';
  ctx.fillRect(x + 10, by, w - 20, 50);
  wash(ctx, rng, x + 10, by, w - 20, 50, PAL.terracotta, 1.1);
  tone(ctx, x + 10, by, w - 20, 50, 'bottom', 0.25);
  sketchRect(ctx, rng, x + 10, by, w - 20, 50, { alpha: 0.85, width: 2 });
  for (let i = 0; i < 11; i++) {
    const fx = x + 26 + i * ((w - 52) / 10);
    const fy = by - 10 - rng() * 20;
    pencilLine(ctx, rng, fx, by, fx + (rng() - 0.5) * 10, fy, { alpha: 0.8, width: 1.8, passes: 1, color: rgbStr(PAL.green) });
    // leaves
    ctx.fillStyle = `rgba(${rgbStr(PAL.green)},0.75)`;
    ctx.beginPath();
    ctx.ellipse(fx - 6, by - 6, 7, 4, -0.5, 0, Math.PI * 2);
    ctx.ellipse(fx + 6, by - 8, 7, 4, 0.5, 0, Math.PI * 2);
    ctx.fill();
    const hex = pick(rng, [PAL.lilac, PAL.pink, PAL.pink, PAL.lilac, PAL.red]);
    const r = 9 + rng() * 5;
    ctx.fillStyle = `rgba(${rgbStr(hex)},0.85)`;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + rng();
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * r * 0.55, fy + Math.sin(a) * r * 0.55, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(242,195,60,0.95)';
    ctx.beginPath();
    ctx.arc(fx, fy, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
    sketchEllipse(ctx, rng, fx, fy, r, r * 0.9, { alpha: 0.5, width: 1.2, passes: 1 });
  }
  return toTexture(c);
}

/** A foliage cluster: green wash, yellow-green highlight, darker shadow side, loopy outline. */
function scribbleBlob(ctx: Ctx, rng: Rng, cx: number, cy: number, r: number, alpha: number, base: string = PAL.green): void {
  const blob = () => {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
  };
  washPath(ctx, rng, blob, cx - r, cy - r, r * 2, r * 2, base, 1.2);
  ctx.save();
  blob();
  ctx.clip();
  // light from the top left, shadow bottom right
  const hl = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 0, cx - r * 0.35, cy - r * 0.4, r * 0.8);
  hl.addColorStop(0, `rgba(${rgbStr(PAL.lime)},0.75)`);
  hl.addColorStop(1, `rgba(${rgbStr(PAL.lime)},0)`);
  ctx.fillStyle = hl;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const sh = ctx.createRadialGradient(cx + r * 0.5, cy + r * 0.55, 0, cx + r * 0.5, cy + r * 0.55, r);
  sh.addColorStop(0, 'rgba(30,70,45,0.55)');
  sh.addColorStop(1, 'rgba(30,70,45,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  hatch(ctx, rng, cx, cy, r, r, Math.PI / 4, 6, 0.3, '40,80,50');
  ctx.restore();
  // loopy foliage outline
  const steps = 26;
  ctx.beginPath();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = `rgba(${GRAPHITE},${alpha})`;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (0.85 + rng() * 0.25);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.quadraticCurveTo(cx + Math.cos(a - 0.12) * rr * 1.15, cy + Math.sin(a - 0.12) * rr * 1.15, x, y);
  }
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * r * 0.7;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    ctx.beginPath();
    ctx.arc(x, y, 6 + rng() * 8, rng() * 3, rng() * 3 + 2.5);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = rng() < 0.5 ? `rgba(${GRAPHITE},${alpha * 0.45})` : 'rgba(30,80,40,0.55)';
    ctx.stroke();
  }
}

/** A leafy tree, transparent background, 1024². Trunk base at the bottom centre. */
export function treeTexture(seed = 73): THREE.CanvasTexture {
  const S = 1024;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  const bx = S / 2;
  const trunk = () => {
    ctx.beginPath();
    ctx.moveTo(bx - 46, S);
    ctx.quadraticCurveTo(bx - 30, 700, bx - 22, 480);
    ctx.lineTo(bx + 22, 480);
    ctx.quadraticCurveTo(bx + 30, 700, bx + 52, S);
    ctx.closePath();
  };
  ctx.fillStyle = '#efe4d0';
  trunk();
  ctx.fill();
  washPath(ctx, rng, trunk, bx - 52, 470, 108, S - 470, '#9a6a40', 1.2);
  ctx.save();
  trunk();
  ctx.clip();
  tone(ctx, bx - 52, 470, 108, S - 470, 'right', 0.35);
  ctx.restore();
  pencilLine(ctx, rng, bx - 46, S, bx - 22, 480, { alpha: 0.9, width: 3, jitter: 3 });
  pencilLine(ctx, rng, bx + 52, S, bx + 22, 480, { alpha: 0.9, width: 3, jitter: 3 });
  for (let i = 0; i < 14; i++) {
    const y = 520 + rng() * 460;
    pencilLine(ctx, rng, bx - 20 + rng() * 10, y, bx + 8 + rng() * 14, y + 20 + rng() * 30, { alpha: 0.4, width: 1.2, passes: 1 });
  }
  // branches
  for (const [dx, dy] of [[-160, -130], [170, -150], [-60, -230], [90, -250]] as const) {
    pencilLine(ctx, rng, bx, 520, bx + dx, 520 + dy, { alpha: 0.85, width: 4, jitter: 3, color: '110,72,40' });
    pencilLine(ctx, rng, bx, 520, bx + dx, 520 + dy, { alpha: 0.6, width: 2, jitter: 3, passes: 1 });
  }
  // foliage clusters, back to front
  const blobs: [number, number, number, string][] = [
    [bx - 110, 170, 150, PAL.green],
    [bx + 120, 160, 150, PAL.sage],
    [bx - 210, 380, 150, PAL.sage],
    [bx + 210, 370, 160, PAL.green],
    [bx, 300, 210, PAL.green],
  ];
  for (const [x, y, r, col] of blobs) scribbleBlob(ctx, rng, x, y, r, 0.85, col);
  return toTexture(c);
}

/** A rounded bush with red berries, transparent background, 512×256. */
export function bushTexture(seed = 79): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const blobs = [
    [140, 160, 90],
    [380, 165, 85],
    [260, 130, 110],
  ] as const;
  for (const [x, y, r] of blobs) scribbleBlob(ctx, rng, x, y, r, 0.8, PAL.green);
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = pick(rng, blobs);
    const a = rng() * Math.PI * 2;
    const d = rng() * r * 0.75;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    ctx.fillStyle = `rgba(${rgbStr(PAL.red)},0.95)`;
    ctx.beginPath();
    ctx.arc(px, py, 5 + rng() * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,230,0.85)';
    ctx.beginPath();
    ctx.arc(px - 1.8, py - 1.8, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${GRAPHITE},0.55)`;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  pencilLine(ctx, rng, 30, H - 6, W - 30, H - 6, { alpha: 0.6, width: 2 });
  return toTexture(c);
}

/** Warm-white balustrade with blue shadow hatching, transparent gaps. 1024×256, repeat x. */
export function railingTexture(seed = 83): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const blue = rgbStr(PAL.blue);
  const rail = (y: number, h: number) => {
    ctx.fillStyle = '#fbf4e4';
    ctx.fillRect(0, y, W, h);
    ctx.fillStyle = `rgba(${rgbStr(PAL.butter)},0.4)`;
    ctx.fillRect(0, y, W, h * 0.4);
    hatch(ctx, rng, 0, y + h * 0.5, W, h * 0.5, 0.2, 6, 0.4, blue);
    pencilLine(ctx, rng, -8, y, W + 8, y, { alpha: 0.9, width: 2.6, overshoot: 0 });
    pencilLine(ctx, rng, -8, y + h, W + 8, y + h, { alpha: 0.9, width: 2.6, overshoot: 0 });
  };
  rail(6, 26);
  rail(H - 30, 24);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * (W / n);
    const top = 32;
    const bot = H - 30;
    const baluster = () => {
      ctx.beginPath();
      ctx.moveTo(cx - 14, top);
      ctx.quadraticCurveTo(cx - 30, (top + bot) / 2, cx - 12, bot);
      ctx.lineTo(cx + 12, bot);
      ctx.quadraticCurveTo(cx + 30, (top + bot) / 2, cx + 14, top);
      ctx.closePath();
    };
    ctx.fillStyle = '#fbf4e4';
    baluster();
    ctx.fill();
    ctx.save();
    baluster();
    ctx.clip();
    tone(ctx, cx - 24, top, 48, bot - top, 'right', 0.45, blue);
    hatch(ctx, rng, cx + 2, top, 24, bot - top, 1.2, 5, 0.45, blue);
    ctx.restore();
    baluster();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = `rgba(${GRAPHITE},0.85)`;
    ctx.stroke();
    sketchEllipse(ctx, rng, cx, (top + bot) / 2, 22, 8, { alpha: 0.55, width: 1.2, passes: 1 });
  }
  return toTexture(c, true);
}

/** City skyline in soft blue, lilac and peach washes with lit yellow windows. 2048×512, repeat x. */
export function skylineTexture(seed = 89, strength = 1): THREE.CanvasTexture {
  const W = 2048;
  const H = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const a = (v: number) => v * strength;
  const hues = [PAL.sky, PAL.lilac, PAL.peach, PAL.sky, PAL.lilac, '#9cc3c9'];
  type B = { x: number; w: number; h: number; hex: string; roof: number; s: number };
  const bs: B[] = [];
  let x = 0;
  while (x < W - 60) {
    const w = Math.min(70 + rng() * 150, W - x);
    bs.push({ x, w, h: 120 + rng() * 300, hex: pick(rng, hues), roof: rng(), s: Math.floor(rng() * 1e6) });
    x += w - 4 + rng() * 10;
  }
  // draw each building, plus a copy shifted by W for the one crossing the right edge
  for (const b of bs) {
    for (const off of [0, -W]) {
      const bx = b.x + off;
      if (bx + b.w < 0 || bx > W) continue;
      const r = seeded(b.s);
      const top = H - b.h;
      ctx.fillStyle = 'rgba(246,240,228,0.97)';
      ctx.fillRect(bx, top, b.w, b.h);
      wash(ctx, r, bx, top, b.w, b.h, b.hex, 0.75 * strength + 0.25);
      tone(ctx, bx, top, b.w, b.h, 'right', a(0.18), rgbStr(PAL.blue));
      sketchRect(ctx, r, bx, top, b.w, b.h + 10, { alpha: a(0.75), width: 2, jitter: 1.5 });
      if (b.roof < 0.3) {
        pencilLine(ctx, r, bx + b.w * 0.3, top, bx + b.w * 0.3, top - 40, { alpha: a(0.7), width: 1.6 });
        ctx.fillStyle = `rgba(${rgbStr(PAL.red)},${a(0.9)})`;
        ctx.beginPath();
        ctx.arc(bx + b.w * 0.3, top - 42, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.roof < 0.55) {
        tint(ctx, r, bx + b.w * 0.2, top - 24, b.w * 0.35, 24, PAL.terracotta, 0.55);
        sketchRect(ctx, r, bx + b.w * 0.2, top - 24, b.w * 0.35, 24, { alpha: a(0.6), width: 1.4, passes: 1 });
      } else if (b.roof < 0.7) {
        const roof = () => {
          ctx.beginPath();
          ctx.moveTo(bx, top);
          ctx.lineTo(bx + b.w / 2, top - 46);
          ctx.lineTo(bx + b.w, top);
          ctx.closePath();
        };
        washPath(ctx, r, roof, bx, top - 46, b.w, 46, PAL.terracotta, 1);
        pencilLine(ctx, r, bx, top, bx + b.w / 2, top - 46, { alpha: a(0.7), width: 1.8 });
        pencilLine(ctx, r, bx + b.w / 2, top - 46, bx + b.w, top, { alpha: a(0.7), width: 1.8 });
      }
      // windows: some lit warm yellow
      const cols = Math.max(2, Math.floor(b.w / 26));
      const rows = Math.floor(b.h / 34);
      const cw = (b.w - 16) / cols - 8;
      for (let rr = 0; rr < rows; rr++) {
        for (let k = 0; k < cols; k++) {
          if (r() < 0.3) continue;
          const wx = bx + 8 + k * ((b.w - 16) / cols);
          const wy = top + 14 + rr * 34;
          const lit = r() < 0.45;
          ctx.fillStyle = lit ? `rgba(${rgbStr(PAL.yellow)},0.9)` : 'rgba(70,90,130,0.25)';
          ctx.fillRect(wx, wy, cw, 16);
          sketchRect(ctx, r, wx, wy, cw, 16, { alpha: a(0.35), width: 1, passes: 1, jitter: 0.6 });
        }
      }
      if (r() < 0.4) hatch(ctx, r, bx + b.w * 0.7, top, b.w * 0.3, b.h, 1.1, 8, a(0.3), rgbStr(PAL.blue));
    }
  }
  return toTexture(c, true);
}

/** A puffy white cloud with pale blue shadow, transparent background. 512×256. */
export function cloudTexture(seed = 97): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  const puffs: [number, number, number][] = [];
  const n = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    puffs.push([70 + t * (W - 140), 150 - Math.sin(t * Math.PI) * (40 + rng() * 30), 45 + rng() * 40]);
  }
  const shape = () => {
    ctx.beginPath();
    for (const [x, y, r] of puffs) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.rect(60, 150, W - 120, 50);
  };
  ctx.fillStyle = '#fffefa';
  shape();
  ctx.fill('nonzero');
  ctx.save();
  shape();
  ctx.clip('nonzero');
  // pale blue underside
  tone(ctx, 0, 90, W, 112, 'bottom', 0.5, rgbStr(PAL.sky));
  hatch(ctx, rng, 60, 160, W - 120, 42, 0.15, 6, 0.4, rgbStr(PAL.sky));
  ctx.restore();
  for (const [x, y, r] of puffs) {
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = `rgba(${GRAPHITE},0.7)`;
    ctx.stroke();
  }
  pencilLine(ctx, rng, 40, 200, W - 40, 200, { alpha: 0.7, width: 2.2, jitter: 2 });
  return toTexture(c);
}

/** A warm yellow-orange hand-drawn sun, transparent. 256². */
export function sunTexture(seed = 101): THREE.CanvasTexture {
  const S = 256;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2 - 12, S / 2 - 12, 4, S / 2, S / 2, 60);
  g.addColorStop(0, 'rgba(255,236,150,1)');
  g.addColorStop(0.6, `rgba(${rgbStr(PAL.yellow)},0.95)`);
  g.addColorStop(1, `rgba(${rgbStr(PAL.orange)},0.95)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 58, 0, Math.PI * 2);
  ctx.clip();
  granulate(ctx, S / 2 - 60, S / 2 - 60, 120, 120, 0.8);
  crossHatch(ctx, rng, S / 2, S / 2, 60, 60, 6, 0.35, rgbStr(PAL.orange));
  ctx.restore();
  sketchEllipse(ctx, rng, S / 2, S / 2, 60, 60, { alpha: 0.8, width: 2.4 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x1 = S / 2 + Math.cos(a) * 76;
    const y1 = S / 2 + Math.sin(a) * 76;
    const x2 = S / 2 + Math.cos(a) * 110;
    const y2 = S / 2 + Math.sin(a) * 110;
    pencilLine(ctx, rng, x1, y1, x2, y2, { alpha: 0.9, width: 6, color: rgbStr(i % 2 ? PAL.orange : PAL.yellow), passes: 1 });
    pencilLine(ctx, rng, x1, y1, x2, y2, { alpha: 0.6, width: 1.6, passes: 1 });
  }
  return toTexture(c);
}
