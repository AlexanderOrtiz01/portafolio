import type * as THREE from 'three';
import {
  PAL,
  GRAPHITE,
  colourPencil,
  crossHatch,
  hatch,
  makeCanvas,
  paper,
  pencilLine,
  rgbStr,
  seeded,
  sketchEllipse,
  sketchRect,
  tint,
  toTexture,
  tone,
  type Ctx,
  type Rng,
} from './textures';

/** Tileable office wall: pale sage paper with faint pencilled wallpaper stripes. */
export function officeWallTexture(seed = 71): THREE.CanvasTexture {
  const S = 512;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  paper(ctx, S, S, rng, '#e7e6d6');
  ctx.fillStyle = `rgba(${rgbStr(PAL.sage)},0.12)`;
  ctx.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 64) {
    pencilLine(ctx, rng, x + 32, -4, x + 32, S + 4, { alpha: 0.12, width: 1, jitter: 0.5, passes: 1 });
    colourPencil(ctx, rng, x + 4, 0, 18, S, PAL.sage, 0.1, 7, Math.PI / 2.2);
  }
  return toTexture(c, true);
}

/** The monitor's screen: a dark terminal with a prompt and a few lines of output. */
export function terminalTexture(seed = 72): THREE.CanvasTexture {
  const Wd = 512;
  const Ht = 320;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(Wd, Ht);
  ctx.fillStyle = '#24302b';
  ctx.fillRect(0, 0, Wd, Ht);
  hatch(ctx, rng, 0, 0, Wd, Ht, Math.PI / 4, 9, 0.08, '255,255,255');
  // title bar
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 0, Wd, 28);
  [PAL.red, PAL.yellow, PAL.green].forEach((hex, i) => {
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(18 + i * 20, 14, 6, 0, Math.PI * 2);
    ctx.fill();
  });
  const lines: [string, string][] = [
    ['#9fe3a0', '~/portfolio $ npm run dev'],
    ['#d8d4c4', '  VITE ready in 312 ms'],
    ['#d8d4c4', '  ➜ Local: http://localhost:5173'],
    ['#9fe3a0', '~/portfolio $ git commit -m "feat: hello"'],
    ['#f2c33c', '  [main] 1 file changed'],
    ['#9fe3a0', '~/portfolio $ whoami'],
    ['#d8d4c4', '  systems engineer · web & cloud'],
    ['#9fe3a0', '~/portfolio $ _'],
  ];
  ctx.font = '19px "JetBrains Mono", ui-monospace, monospace';
  ctx.textBaseline = 'top';
  lines.forEach(([col, txt], i) => {
    ctx.fillStyle = col;
    ctx.fillText(txt, 16, 42 + i * 33);
  });
  // a soft glare in the corner
  const g = ctx.createLinearGradient(0, 0, Wd, Ht);
  g.addColorStop(0, 'rgba(255,255,255,0.1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, Wd, Ht);
  return toTexture(c);
}

export type PropKind = 'mug' | 'plant' | 'lamp' | 'keyboard' | 'poster' | 'window';

/** Small transparent pencil drawings that stand on or around the desk. */
export function officePropTexture(kind: PropKind, seed = 73): THREE.CanvasTexture {
  const S = 256;
  const rng = seeded(seed + kind.length * 17);
  const { c, ctx } = makeCanvas(S, kind === 'keyboard' ? S / 4 : S);
  DRAW[kind](ctx, rng, S);
  return toTexture(c);
}

const line = { alpha: 0.8, width: 2.2, jitter: 0.7 };

const DRAW: Record<PropKind, (ctx: Ctx, rng: Rng, S: number) => void> = {
  mug(ctx, rng) {
    tint(ctx, rng, 70, 80, 100, 140, PAL.terracotta, 0.7);
    tone(ctx, 70, 80, 100, 140, 'right', 0.2);
    sketchRect(ctx, rng, 70, 80, 100, 140, line);
    sketchEllipse(ctx, rng, 200, 145, 28, 36, line);
    for (let i = 0; i < 3; i++) {
      const x = 95 + i * 25;
      pencilLine(ctx, rng, x, 68, x + 8, 30, { alpha: 0.35, width: 1.4, jitter: 2 });
    }
  },
  plant(ctx, rng) {
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (rng() - 0.5) * 2.2;
      const len = 60 + rng() * 60;
      const ex = 128 + Math.cos(a) * len;
      const ey = 150 + Math.sin(a) * len;
      ctx.fillStyle = `rgba(${rgbStr(i % 2 ? PAL.green : PAL.sage)},0.75)`;
      ctx.beginPath();
      ctx.ellipse((128 + ex) / 2, (150 + ey) / 2, len / 2, 13, a, 0, Math.PI * 2);
      ctx.fill();
      pencilLine(ctx, rng, 128, 150, ex, ey, { alpha: 0.5, width: 1.4 });
    }
    tint(ctx, rng, 88, 150, 80, 90, PAL.ochre, 0.75);
    tone(ctx, 88, 150, 80, 90, 'bottom', 0.25);
    sketchRect(ctx, rng, 88, 150, 80, 90, line);
  },
  lamp(ctx, rng) {
    pencilLine(ctx, rng, 90, 240, 170, 240, { ...line, width: 3 });
    pencilLine(ctx, rng, 130, 238, 100, 130, line);
    pencilLine(ctx, rng, 100, 130, 160, 70, line);
    ctx.fillStyle = `rgba(${rgbStr(PAL.yellow)},0.85)`;
    ctx.beginPath();
    ctx.moveTo(140, 40);
    ctx.lineTo(205, 70);
    ctx.lineTo(175, 120);
    ctx.closePath();
    ctx.fill();
    crossHatch(ctx, rng, 150, 50, 40, 50, 7, 0.15);
    pencilLine(ctx, rng, 140, 40, 205, 70, line);
    pencilLine(ctx, rng, 205, 70, 175, 120, line);
    pencilLine(ctx, rng, 175, 120, 140, 40, line);
  },
  keyboard(ctx, rng, S) {
    tint(ctx, rng, 4, 6, S - 8, S / 4 - 12, '#d9d4c6', 0.9);
    sketchRect(ctx, rng, 4, 6, S - 8, S / 4 - 12, { ...line, width: 1.8 });
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 14; k++) {
        ctx.strokeStyle = `rgba(${GRAPHITE},0.45)`;
        ctx.lineWidth = 1;
        ctx.strokeRect(12 + k * 17, 12 + r * 13, 13, 10);
      }
  },
  poster(ctx, rng, S) {
    paper(ctx, S, S, rng, '#f6f0e2');
    tint(ctx, rng, 30, 40, S - 60, 110, PAL.sky, 0.55);
    ctx.fillStyle = `rgba(${rgbStr(PAL.green)},0.6)`;
    ctx.beginPath();
    ctx.moveTo(30, 150);
    ctx.lineTo(100, 80);
    ctx.lineTo(150, 125);
    ctx.lineTo(190, 95);
    ctx.lineTo(S - 30, 150);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(${GRAPHITE},0.75)`;
    ctx.font = '700 34px Caveat, cursive';
    ctx.textAlign = 'center';
    ctx.fillText('ship it!', S / 2, 205);
    sketchRect(ctx, rng, 8, 8, S - 16, S - 16, line);
  },
  window(ctx, rng, S) {
    tint(ctx, rng, 20, 20, S - 40, S - 40, PAL.sky, 0.5);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(90, 90, 40, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    sketchRect(ctx, rng, 20, 20, S - 40, S - 40, { ...line, width: 3 });
    pencilLine(ctx, rng, S / 2, 20, S / 2, S - 20, line);
    pencilLine(ctx, rng, 20, S / 2, S - 20, S / 2, line);
  },
};
