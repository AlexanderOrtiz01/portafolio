import type * as THREE from 'three';
import { PAL, hatch, makeCanvas, seeded, toTexture } from './textures';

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
