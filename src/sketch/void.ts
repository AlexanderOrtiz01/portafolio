import * as THREE from 'three';
import { buildHost, HOST_AT } from './host';
import type { MeetingKit } from './meeting';
import { Batch, place } from './solids';
import { PAL, hatch, makeCanvas, paper, pencilLine, rgbStr, seeded, toTexture, type Ctx } from './textures';

const HAND = 'Caveat, "Segoe Print", cursive';
const INK = '#2c3a55';

export interface NoteInfo {
  text: string;
}

/* ------------------------------------------------------------------ drawings */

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
  if (line) out.push(line);
  return out;
}

/** A yellow sticky note with its lower right corner curling up, its text as large as it fits. 512x512. */
export function postitTexture(note: NoteInfo, seed = 467): THREE.CanvasTexture {
  const S = 512;
  const CURL = 66;
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(S, S);
  const [a, b] = [5, S - 5];
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a, a);
  ctx.lineTo(b, a);
  ctx.lineTo(b, b - CURL);
  ctx.lineTo(b - CURL, b);
  ctx.lineTo(a, b);
  ctx.closePath();
  ctx.clip();
  paper(ctx, S, S, rng, '#ffe169', 0.4);
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, 'rgba(196,142,20,0.26)');
  g.addColorStop(0.17, 'rgba(196,142,20,0.05)');
  g.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  hatch(ctx, rng, b - 150, b - 150, 150, 150, Math.PI / 4, 9, 0.16);
  ctx.restore();

  // the curled corner shows the paler back
  ctx.beginPath();
  ctx.moveTo(b, b - CURL);
  ctx.quadraticCurveTo(b - CURL * 0.75, b - CURL * 1.1, b - CURL * 0.95, b - CURL * 0.95);
  ctx.quadraticCurveTo(b - CURL * 1.1, b - CURL * 0.75, b - CURL, b);
  ctx.closePath();
  ctx.fillStyle = '#fff2b0';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(40,38,36,0.7)';
  ctx.stroke();
  const pen = { alpha: 0.75, width: 3 };
  pencilLine(ctx, rng, a, a, b, a, pen);
  pencilLine(ctx, rng, a, a, a, b, pen);
  pencilLine(ctx, rng, b, a, b, b - CURL, pen);
  pencilLine(ctx, rng, a, b, b - CURL, b, pen);
  pencilLine(ctx, rng, b - CURL, b, b, b - CURL, pen);

  const room = S - 70;
  const area = S - 76;
  let size = 120;
  let lines: string[] = [];
  for (; size > 24; size -= 2) {
    ctx.font = `700 ${size}px ${HAND}`;
    lines = wrap(ctx, note.text, room);
    const last = ctx.measureText(lines[lines.length - 1] ?? '').width;
    // the last line stays clear of the curl
    if (lines.length * size * 0.88 <= area && lines.every((l) => ctx.measureText(l).width <= room) && last <= room - 20) break;
  }
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const lh = Math.min(size * 1.02, area / Math.max(1, lines.length));
  let y = (S - lh * lines.length) / 2 + lh * 0.76;
  for (const l of lines) {
    ctx.fillText(l, 30, y);
    y += lh;
  }
  return toTexture(c);
}

const CODE = `import { Router } from './router';
import type { Env, User } from './types';

export async function handle(req: Request, env: Env) {
  const url = new URL(req.url);
  const user = await session(req, env);
  if (!user) return redirect('/login');

  // cached for a minute
  const hit = await env.CACHE.get(url.pathname);
  if (hit) return json(JSON.parse(hit));

  const rows = await env.DB
    .prepare('SELECT id, name FROM rooms')
    .all<Room>();
  const body = rows.results.map((r) => ({
    ...r,
    open: r.id !== 'void',
  }));
  await env.CACHE.put(url.pathname, body);
  return json(body, { status: 200 });
}

function redirect(to: string) {
  return new Response(null, { status: 302 });
}`.split('\n');

const HUES: [RegExp, string][] = [
  [/^\/\/.*/, '#7f8f86'],
  [/^'[^']*'/, '#f0b37a'],
  [/^(import|from|type|export|async|function|const|await|if|return|new)\b/, '#b9a4f0'],
  [/^\d+/, '#f2c33c'],
  [/^[A-Z]\w*/, '#7fd0c8'],
  [/^\w+(?=\()/, '#8fc3f2'],
  [/^\w+/, '#e4e0d2'],
  [/^\s+/, ''],
  [/^./, '#a9b3ad'],
];

function code(ctx: Ctx, x: number, y: number, w: number, h: number, size: number, from: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.font = `${size}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const em = ctx.measureText('m').width;
  for (let i = 0; (i + 1) * size * 1.35 < h; i++) {
    const ty = y + i * size * 1.35 + 4;
    ctx.fillStyle = '#5f6f68';
    ctx.fillText(String(from + i + 1).padStart(2), x, ty);
    let rest = CODE[(from + i) % CODE.length];
    let tx = x + em * 3.5;
    while (rest) {
      const [re, hue] = HUES.find(([r]) => r.test(rest))!;
      const word = re.exec(rest)![0];
      if (hue) {
        ctx.fillStyle = hue;
        ctx.fillText(word, tx, ty);
      }
      tx += em * word.length;
      rest = rest.slice(word.length);
    }
  }
  ctx.restore();
}

/** An editor on a screen: 'wide' 1280x512 with two files and a page, 'tall' 448x576 with a browser over code. */
export function codeScreenTexture(kind: 'wide' | 'tall', seed = 479): THREE.CanvasTexture {
  const [W, H] = kind === 'wide' ? [1280, 512] : [448, 576];
  const rng = seeded(seed);
  const { c, ctx } = makeCanvas(W, H);
  ctx.fillStyle = '#1f2b2e';
  ctx.fillRect(0, 0, W, H);
  hatch(ctx, rng, 0, 0, W, H, Math.PI / 4, 10, 0.06, '255,255,255');
  const bar = (x: number, y: number, w: number) => {
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(x, y, w, 24);
    [PAL.red, PAL.yellow, PAL.green].forEach((hex, i) => {
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.arc(x + 14 + i * 16, y + 12, 5, 0, Math.PI * 2);
      ctx.fill();
    });
  };
  const page = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = '#f6f0e0';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PAL.lilac;
    ctx.fillRect(x + w * 0.1, y + h * 0.08, w * 0.55, h * 0.07);
    for (let ly = y + h * 0.24; ly < y + h * 0.93; ly += 17) pencilLine(ctx, rng, x + w * 0.1, ly, x + w * (0.6 + rng() * 0.3), ly, { alpha: 0.5, width: 3, passes: 1 });
  };
  if (kind === 'wide') {
    // files, two editors, a page
    bar(0, 0, W);
    for (let i = 0; i < 17; i++) {
      ctx.fillStyle = i === 4 ? '#8fc3f2' : 'rgba(228,224,210,0.45)';
      ctx.fillRect(18 + (i % 4 ? 16 : 0), 44 + i * 26, 50 + rng() * 48, 8);
    }
    code(ctx, 160, 34, 430, H - 40, 15, 0);
    code(ctx, 616, 34, 330, H - 40, 15, 11);
    page(972, 48, 282, H - 76);
    for (const x of [146, 602, 958]) pencilLine(ctx, rng, x, 26, x, H, { alpha: 0.35, width: 2, passes: 1, color: '255,255,255' });
  } else {
    bar(0, 0, W);
    page(16, 40, W - 32, 190);
    [PAL.green, PAL.blue, PAL.honey].forEach((hex, i) => {
      ctx.fillStyle = `rgba(${rgbStr(hex)},0.85)`;
      ctx.fillRect(250 + i * 58, 150, 50, 62);
    });
    bar(0, 252, W);
    code(ctx, 12, 284, W - 20, H - 290, 15, 3);
  }
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, 'rgba(255,255,255,0.12)');
  g.addColorStop(0.4, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  return toTexture(c);
}

/* ------------------------------------------------------------------ the desk's parts */

const { PI } = Math;
const PENCIL = 0x2a2826;
const DARK = 0x33373d;
const BLACK = 0x24272c;
const SLATE = 0x565e69;
const CHROME = 0xc9ced2;
const OAK = 0xd99a5b;
const PALE = 0xfffdf5;

/** Bends a flat screen's geometry so its sides come towards whoever looks at it. */
function bend(g: THREE.BufferGeometry, k: number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + k * p.getX(i) ** 2);
  return g;
}

function mug(s: Batch, m: THREE.Matrix4, color: number): void {
  s.rod(0.042, 0.09, m.clone().multiply(place(0, 0.045, 0)), color);
  s.rod(0.035, 0.002, m.clone().multiply(place(0, 0.0905, 0)), 0x5b3d2a, false);
  s.add(new THREE.TorusGeometry(0.024, 0.006, 5, 10, PI), m.clone().multiply(place(0.042, 0.045, 0, 0, 0, -PI / 2)), color);
}

/** The black mesh office chair; at turn 0 whoever sits in it looks at -z. */
function chair(s: Batch, base: THREE.Matrix4): void {
  const at = (x: number, y: number, z: number, ry = 0, rx = 0) => base.clone().multiply(place(x, y, z, ry, rx));
  for (let i = 0; i < 5; i++) {
    const leg = at(0, 0, 0, (i / 5) * PI * 2 + 0.3);
    s.box(0.3, 0.035, 0.045, leg.clone().multiply(place(0.16, 0.08, 0)), CHROME);
    s.box(0.05, 0.06, 0.035, leg.multiply(place(0.3, 0.03, 0)), DARK, false);
  }
  s.rod(0.028, 0.3, at(0, 0.24, 0), CHROME);
  s.slab(0.5, 0.48, 0.07, 0.1, at(0, 0.49, 0, 0, PI / 2), DARK);
  s.box(0.06, 0.34, 0.03, at(0, 0.55, 0.27), BLACK);
  // the back's frame, its mesh, and the headrest
  const back = at(0, 0.83, 0.26, 0, 0.12);
  s.slab(0.46, 0.5, 0.035, 0.11, back, BLACK);
  s.slab(0.38, 0.42, 0.004, 0.08, back.clone().multiply(place(0, 0, -0.005)), 0x59626d);
  for (let i = 1; i < 9; i++) s.line(back, -0.18, -0.21 + i * 0.047, -0.007, 0.18, -0.21 + i * 0.047, -0.007);
  s.box(0.04, 0.12, 0.02, back.clone().multiply(place(0, 0.29, 0.02)), DARK);
  s.slab(0.28, 0.13, 0.04, 0.05, back.clone().multiply(place(0, 0.38, -0.02)), DARK);
  for (const x of [-1, 1]) {
    s.box(0.03, 0.2, 0.04, at(x * 0.27, 0.58, 0.06), BLACK);
    s.box(0.07, 0.03, 0.27, at(x * 0.27, 0.69, 0), DARK);
  }
}

/* ------------------------------------------------------------------ the void */

/** The air's colour in a direction: a light ahead, a softer and warmer one behind, brighter above than below. */
const HAZE = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uPale;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  uniform vec3 uBack;
  vec3 haze(vec3 d) {
    float a = acos(clamp(dot(d, vec3(0.0, 0.035, -0.9994)), -1.0, 1.0));
    vec3 c = mix(uCore, uPale, smoothstep(0.0, 0.42, a));
    c = mix(c, uMid, smoothstep(0.3, 0.85, a));
    c = mix(c, uDeep, smoothstep(0.75, 1.7, a));
    float k = max(0.0, dot(d, vec3(0.35, 0.22, 0.91)));
    c = mix(c, uBack, 0.75 * k * k * k);
    return mix(c, uPale, 0.3 * smoothstep(0.1, 1.0, d.y));
  }`;

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = p.xyww;
  }`;

const SKY_FRAGMENT = /* glsl */ `
  ${HAZE}
  varying vec3 vDir;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }
  void main() {
    vec3 c = haze(normalize(vDir));
    // the paper's grain
    gl_FragColor = vec4(c * (0.985 + 0.03 * hash(floor(gl_FragCoord.xy))), 1.0);
    #include <colorspace_fragment>
  }`;

const SHEET_VERTEX = /* glsl */ `
  #include <clipping_planes_pars_vertex>
  ${HAZE}
  uniform float uTime;
  attribute vec3 aCentre;
  attribute vec3 aSize;
  attribute vec3 aDrift;
  attribute vec4 aTurn;
  /** colour, and how much it curls */
  attribute vec4 aPaint;
  /** speed, phase, strength */
  attribute vec3 aLife;
  varying vec2 vUv;
  varying vec3 vFill;
  varying vec3 vEdge;
  vec3 turned(vec3 p) {
    return p + 2.0 * cross(aTurn.xyz, cross(aTurn.xyz, p) + aTurn.w * p);
  }
  void main() {
    vUv = uv;
    float t = uTime * aLife.x + aLife.y;
    vec3 p = position * aSize;
    p.z += 4.0 * aPaint.w * aSize.x * position.x * position.x;
    vec3 n = normalize(normal - vec3(8.0 * aPaint.w * position.x * normal.z, 0.0, 0.0));
    float rock = 0.07 * sin(t * 0.7 + aLife.y);
    mat2 r = mat2(cos(rock), sin(rock), -sin(rock), cos(rock));
    p.yz = r * p.yz;
    n.yz = r * n.yz;
    p = turned(p) + aCentre + aDrift * vec3(sin(t), sin(t * 0.83 + 1.7), sin(t * 0.71 + 4.1));
    n = turned(n);
    vec3 ray = p - cameraPosition;
    float d = length(ray);
    // the sheets are opaque: what melts them into the distance is taking on the colour of the sky behind
    vec3 air = haze(ray / d);
    float near = aLife.z * exp(-d * 0.028);
    vec3 paint = aPaint.rgb * (0.9 + 0.2 * n.y - 0.08 * n.x) * mix(vec3(1.0), air, 0.12);
    vFill = mix(air, paint, near);
    vEdge = mix(air, mix(paint, vec3(0.09, 0.07, 0.24), 0.6), near);
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;

const SHEET_FRAGMENT = /* glsl */ `
  #include <clipping_planes_pars_fragment>
  varying vec2 vUv;
  varying vec3 vFill;
  varying vec3 vEdge;
  void main() {
    #include <clipping_planes_fragment>
    vec2 e = min(vUv, 1.0 - vUv) / max(fwidth(vUv), vec2(1e-5));
    gl_FragColor = vec4(mix(vEdge, vFill, smoothstep(0.4, 1.8, min(e.x, e.y))), 1.0);
    #include <colorspace_fragment>
  }`;

const SPARK_VERTEX = /* glsl */ `
  #include <clipping_planes_pars_vertex>
  uniform float uTime;
  attribute vec3 aCentre;
  /** size, phase, pinkness */
  attribute vec3 aLife;
  varying vec2 vAt;
  varying float vPink;
  varying float vAlpha;
  void main() {
    vAt = position.xy * 2.0;
    vPink = aLife.z;
    float t = uTime * 0.25 + aLife.y;
    vAlpha = 0.45 + 0.4 * sin(t * 3.0);
    vec4 mvPosition = viewMatrix * vec4(aCentre + 0.5 * vec3(sin(t), cos(t * 0.8), sin(t * 0.6)), 1.0);
    mvPosition.xy += position.xy * aLife.x;
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;

const SPARK_FRAGMENT = /* glsl */ `
  #include <clipping_planes_pars_fragment>
  varying vec2 vAt;
  varying float vPink;
  varying float vAlpha;
  void main() {
    #include <clipping_planes_fragment>
    float r = max(0.0, 1.0 - length(vAt));
    gl_FragColor = vec4(mix(vec3(1.0), vec3(1.0, 0.62, 0.84), vPink * (1.0 - r)), vAlpha * r * r);
    #include <colorspace_fragment>
  }`;

const SHEETS = 240;
const SPARKS = 48;

/** Where the visitor ends up, looking down at the desk. */
export const VOID_STOP = { x: 0, y: 1.7, z: 0.9, pitch: (-21 * PI) / 180 };
const EYES = new THREE.Vector3(VOID_STOP.x, VOID_STOP.y, VOID_STOP.z);

const PAPERS = ['#efeafb', '#d9d0f4', '#c3b7ee', '#a99be2', '#8a7dd0', '#d8bfe8', '#e9d3ee'].map((c) => new THREE.Color(c));
const WARM = ['#fbf0d8', '#f6dfb8', '#f3cdb9'].map((c) => new THREE.Color(c));

/** The `i`th of `n` directions spread evenly over the part of the sphere where -z runs from `lo` to `hi`. */
function direction(out: THREE.Vector3, i: number, n: number, lo: number, hi: number, turn: number): THREE.Vector3 {
  const ahead = lo + ((hi - lo) * (i + 0.5)) / n;
  const r = Math.sqrt(1 - ahead * ahead);
  const a = i * PI * (3 - Math.sqrt(5)) + turn;
  return out.set(Math.cos(a) * r, Math.sin(a) * r, -ahead);
}

/** Sheets of paper adrift all round the desk, more of them towards the light. */
function sheetGeometry(): THREE.InstancedBufferGeometry {
  const rng = seeded(983);
  const between = (a: number, b: number) => a + rng() * (b - a);
  const ahead = Math.round(SHEETS * 0.45);
  const toHost = new THREE.Line3(EYES, HOST_AT);
  const near = new THREE.Vector3();
  const e = new THREE.Matrix4();
  const made: { c: THREE.Vector3; r: number; far: number; size: number[]; drift: number[]; turn: number[]; paint: number[]; life: number[] }[] = [];
  for (let i = 0; i < SHEETS; i++) {
    const front = i < ahead;
    for (let tries = 0; tries < 60; tries++) {
      const c = front ? direction(new THREE.Vector3(), i, ahead, 0.5, 1, 0) : direction(new THREE.Vector3(), i - ahead, SHEETS - ahead, -1, 0.5, 1);
      const loose = 0.12 + tries * 0.012;
      c.x += between(-loose, loose);
      c.y += between(-loose, loose);
      c.z += between(-loose, loose);
      const far = front ? 7 + 36 * rng() ** 1.2 : 5.5 + 19 * rng() ** 1.1;
      c.setLength(far).add(EYES);
      const grow = (0.5 + far / 13) * (1 - tries * 0.008);
      const size = [between(1.2, 3.6) * grow, between(0.8, 2.2) * grow, between(0.015, 0.04) * grow];
      const amp = between(0.15, 0.45) * grow;
      const drift = [amp * between(0.3, 1), amp * between(0.3, 1), amp * between(0.3, 1)];
      const curl = between(0.02, 0.13) * (rng() < 0.5 ? -1 : 1);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(between(-1.3, 1.3), between(-PI, PI), between(-0.7, 0.7), 'YXZ'));
      const deep = size[2] + Math.abs(curl) * size[0] * 2 + size[1] * 0.07;
      const r = Math.hypot(size[0], size[1], deep) / 2 + amp;
      // clear of the way in, the doorway, the desk and its floor
      const m = e.makeRotationFromQuaternion(q).elements;
      const reach = (k: number) => (Math.abs(m[k]) * size[0] + Math.abs(m[k + 4]) * size[1] + Math.abs(m[k + 8]) * deep) / 2 + drift[k];
      if (Math.max(Math.abs(c.x) - reach(0) - 2.6, Math.abs(c.y - 1.2) - reach(1) - 2.4, Math.abs(c.z - 1.2) - reach(2) - 3.4) < 0) continue;
      // and of the host, seen from the desk
      const k = toHost.closestPointToPointParameter(c, true);
      if (toHost.at(k, near).distanceTo(c) < r + 0.7 + 2.5 * k) continue;
      if (made.some((o) => o.c.distanceTo(c) < (o.r + r) * 0.62)) continue;
      const hue = rng() < 0.17 ? WARM[Math.floor(rng() * WARM.length)] : PAPERS[Math.floor(rng() * PAPERS.length)];
      made.push({ c, r, far, size, drift, turn: q.toArray(), paint: [hue.r, hue.g, hue.b, curl], life: [between(0.22, 0.5), rng() * 100, between(0.72, 1)] });
      break;
    }
  }
  // the nearest are drawn first, so that nothing is painted twice
  made.sort((a, b) => a.far - a.r - (b.far - b.r));
  const sheet = new THREE.BoxGeometry(1, 1, 1, 6, 2, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = sheet.index;
  for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, sheet.getAttribute(k));
  const per = (name: string, n: number, of: (o: (typeof made)[number]) => number[]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(made.flatMap(of)), n));
  per('aCentre', 3, (o) => o.c.toArray());
  per('aSize', 3, (o) => o.size);
  per('aDrift', 3, (o) => o.drift);
  per('aTurn', 4, (o) => o.turn);
  per('aPaint', 4, (o) => o.paint);
  per('aLife', 3, (o) => o.life);
  g.instanceCount = made.length;
  return g;
}

function sparkGeometry(): THREE.InstancedBufferGeometry {
  const rng = seeded(991);
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  const centre: number[] = [];
  const life: number[] = [];
  const c = new THREE.Vector3();
  for (let i = 0; i < SPARKS; i++) {
    const far = 6 + rng() * 20;
    direction(c, i, SPARKS, -1, 1, 2).multiplyScalar(far).add(EYES);
    centre.push(c.x, c.y, c.z);
    life.push((0.12 + rng() * 0.3) * (1 + far * 0.05), rng() * 60, rng());
  }
  g.setAttribute('aCentre', new THREE.InstancedBufferAttribute(new Float32Array(centre), 3));
  g.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(life), 3));
  g.instanceCount = SPARKS;
  return g;
}

const TOP = 0.75;
const NOTE = { size: 0.34, x: 0.13, z: -0.36, tilt: (36 * PI) / 180 };

/**
 * The endless violet space behind the last door, with a desk adrift in it. `note` can be given a new
 * map for another language; `update` takes the seconds since any moment.
 */
export function buildVoid(scene: THREE.Scene, kit: MeetingKit, info: NoteInfo): { note: THREE.MeshBasicMaterial; update(t: number): void } {
  scene.background = new THREE.Color('#8f88dc');
  const time = { value: 0 };
  const hues = {
    uCore: { value: new THREE.Color('#f6f3fd') },
    uPale: { value: new THREE.Color('#cbc4ea') },
    uMid: { value: new THREE.Color('#978fe0') },
    uDeep: { value: new THREE.Color('#6a5fc4') },
    uBack: { value: new THREE.Color('#d9c3e6') },
  };
  const everywhere = (m: THREE.Mesh, order: number) => {
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
  };
  // the solid things come first, then the sheets, and the sky only where nothing covers it
  everywhere(new THREE.Mesh(sheetGeometry(), new THREE.ShaderMaterial({ uniforms: { ...hues, uTime: time }, vertexShader: SHEET_VERTEX, fragmentShader: SHEET_FRAGMENT, clipping: true })), 5);
  everywhere(
    new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.ShaderMaterial({ uniforms: hues, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }),
    ),
    10,
  );
  everywhere(
    new THREE.Mesh(sparkGeometry(), new THREE.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, transparent: true, depthWrite: false, clipping: true })),
    -1,
  );

  // pushed back a little so the pencil lines on its edges stay visible
  const solid = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const pencil = new THREE.LineBasicMaterial({ color: PENCIL, transparent: true, opacity: 0.6 });

  // the doorway stands on its own, its door closed behind whoever came in: all of the leaf is past z = 3.21,
  // where the engine clips it while the camera is still coming through
  const frame = new Batch();
  for (const x of [-1, 1]) frame.box(0.12, 2.37, 0.12, place(x * 0.635, 1.185, 3.26), SLATE);
  frame.box(1.15, 0.12, 0.12, place(0, 2.31, 3.26), SLATE);
  frame.box(1.39, 0.06, 0.16, place(0, -0.031, 3.26), SLATE);
  // only its near side exists: from behind it would fill the screen with pixels to throw away
  const board = (w: number, h: number, y: number, z: number, color: number) => {
    const m = place(0, y, z, PI);
    frame.add(new THREE.PlaneGeometry(w, h), m, color, true);
    const [a, b] = [w / 2, h / 2];
    frame.line(m, -a, -b, 0, a, -b, 0, a, -b, 0, a, b, 0, a, b, 0, -a, b, 0, -a, b, 0, -a, -b, 0);
  };
  board(1.15, 2.25, 1.125, 3.265, 0xf7dfae);
  for (const [y, h] of [[0.56, 0.72], [1.58, 0.98]]) {
    board(0.86, h, y, 3.257, 0xe9c98e);
    board(0.76, h - 0.1, y, 3.25, 0xfbe8c0);
  }
  frame.rod(0.036, 0.008, place(0.49, 1.04, 3.26, 0, PI / 2), 0xb98a4c);
  frame.add(new THREE.SphereGeometry(0.03, 12, 8), place(0.49, 1.04, 3.243), 0xf0c878);
  frame.addTo(scene, solid, pencil);

  /* the desk, on its own piece of floor */
  const desk = new THREE.Group();
  scene.add(desk);
  const s = new Batch();
  s.box(3.7, 0.1, 2.1, place(0, -0.05, -0.55), 0xcfc8ea);
  s.box(3.3, 0.1, 1.7, place(0, -0.15, -0.55), 0x9d95cf);
  s.slab(2.9, 1.6, 0.012, 0.2, place(0, 0.014, -0.55, 0, PI / 2), 0x4c4a63);

  const at = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => place(x, TOP + y, z, ry, rx, rz);
  s.slab(2, 0.9, 0.04, 0.04, at(0, 0, -0.6, 0, PI / 2), OAK);
  const rng = seeded(37);
  const flat = at(0, 0.001, 0);
  for (let i = 0; i < 12; i++) {
    const z = -0.98 + i * 0.069;
    const x = -0.95 + rng() * 0.7;
    s.line(flat, x, 0, z, x + 0.5 + rng() * 0.6, 0, z + (rng() - 0.5) * 0.02);
  }
  for (const x of [-0.88, 0.88]) {
    for (const z of [-0.95, -0.25]) s.box(0.06, 0.7, 0.06, place(x, 0.36, z), DARK);
    s.box(0.05, 0.05, 0.64, place(x, 0.06, -0.6), DARK);
  }
  s.box(1.7, 0.06, 0.03, place(0, 0.64, -0.95), DARK);

  // screens
  const screen = (g: THREE.BufferGeometry, name: 'wide' | 'tall' | 'terminal', m: THREE.Matrix4) => {
    const mesh = new THREE.Mesh(g, kit.basic(name === 'terminal' ? kit.tex('terminal') : kit.tex('codeScreen', name)));
    mesh.applyMatrix4(m);
    desk.add(mesh);
  };
  const K = 0.16;
  const wide = at(0.12, 0.4, -0.88);
  s.add(bend(new THREE.BoxGeometry(1.18, 0.5, 0.03, 14), K), wide, BLACK);
  for (let i = 0; i < 14; i++) {
    const [x, u] = [(i / 14 - 0.5) * 1.18, ((i + 1) / 14 - 0.5) * 1.18];
    for (const y of [-0.25, 0.25]) for (const z of [-0.015, 0.015]) s.line(wide, x, y, z + K * x * x, u, y, z + K * u * u);
  }
  for (const x of [-0.59, 0.59]) s.line(wide, x, -0.25, 0.015 + K * x * x, x, 0.25, 0.015 + K * x * x);
  screen(bend(new THREE.PlaneGeometry(1.145, 0.458, 14, 1), K), 'wide', wide.clone().multiply(place(0, 0, 0.019)));
  s.box(0.06, 0.3, 0.04, at(0.12, 0.17, -0.93), DARK);
  s.box(0.3, 0.015, 0.2, at(0.12, 0.008, -0.9), DARK);
  // light bar and webcam
  s.bar(0.012, [-0.13, TOP + 0.675, -0.86], [0.37, TOP + 0.675, -0.86], DARK);
  s.box(0.46, 0.006, 0.012, at(0.12, 0.662, -0.855), 0xffefbf, false, true);
  s.box(0.075, 0.04, 0.04, at(0.12, 0.7, -0.86), BLACK);
  s.rod(0.012, 0.006, at(0.12, 0.7, -0.838, 0, PI / 2), 0x8fc3f2);
  const tall = at(-0.73, 0.42, -0.78, 0.42);
  s.box(0.45, 0.57, 0.03, tall, BLACK);
  screen(new THREE.PlaneGeometry(0.42, 0.54), 'tall', tall.clone().multiply(place(0, 0, 0.017)));
  s.box(0.05, 0.2, 0.03, at(-0.745, 0.1, -0.82, 0.42), DARK);
  s.box(0.24, 0.015, 0.18, at(-0.74, 0.008, -0.8, 0.42), DARK);
  // the tablet and the phone lean on their stands
  const tablet = at(-0.24, 0.105, -0.62, 0.06, -0.38);
  s.slab(0.3, 0.2, 0.01, 0.014, tablet, BLACK);
  screen(new THREE.PlaneGeometry(0.276, 0.176), 'terminal', tablet.clone().multiply(place(0, 0, 0.012)));
  s.box(0.16, 0.012, 0.1, at(-0.24, 0.006, -0.63), CHROME);
  const phone = at(-0.49, 0.1, -0.62, 0.2, -0.25);
  s.slab(0.08, 0.16, 0.009, 0.012, phone, BLACK);
  s.slab(0.07, 0.148, 0.001, 0.009, phone.clone().multiply(place(0, 0, 0.0095)), 0x9d8fe6);
  for (let i = 0; i < 6; i++) s.box(0.013, 0.013, 0.001, phone.clone().multiply(place(-0.02 + (i % 3) * 0.02, -0.02 - Math.floor(i / 3) * 0.022, 0.0115)), [0xf2c33c, 0xfffdf5, 0x6fa866][i % 3], false, true);
  s.rod(0.035, 0.012, at(-0.49, 0.006, -0.62), CHROME);

  // the mat, keyboard and mouse
  s.slab(0.86, 0.35, 0.004, 0.02, at(-0.4, 0.005, -0.36, 0, PI / 2), 0x3d414a);
  const keys = at(-0.5, 0.012, -0.35, 0.03, 0.05);
  s.box(0.4, 0.016, 0.14, keys, BLACK);
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 13; i++) {
      if (r === 3 && i > 3 && i < 9) continue;
      const hue = (i === 0 && r === 0) || (i === 12 && r === 2) ? 0xf0a878 : 0x6d7683;
      s.box(0.024, 0.008, 0.025, keys.clone().multiply(place(-0.174 + i * 0.029, 0.012, -0.047 + r * 0.031)), hue, false);
    }
  }
  s.box(0.14, 0.008, 0.025, keys.clone().multiply(place(0, 0.012, 0.046)), 0x6d7683, false);
  s.add(new THREE.SphereGeometry(0.05, 12, 6, 0, PI * 2, 0, PI / 2).scale(0.64, 0.6, 1), at(-0.17, 0.006, -0.33, 0.1), BLACK);
  s.bar(0.005, [-0.17, TOP + 0.034, -0.352], [-0.17, TOP + 0.036, -0.338], CHROME);

  // coffee, mixer, notebook, and the microphone on its arm
  s.rod(0.06, 0.008, at(0.45, 0.004, -0.42), DARK);
  mug(s, at(0.45, 0.008, -0.42, -0.6), 0x3f454f);
  const mixer = at(0.7, 0.03, -0.42, -0.15, 0.12);
  s.box(0.24, 0.04, 0.2, mixer, 0xf0ede4);
  s.box(0.09, 0.002, 0.05, mixer.clone().multiply(place(-0.055, 0.021, -0.06)), 0x4a6f9c);
  for (let i = 0; i < 8; i++) {
    const m = mixer.clone().multiply(place(-0.08 + (i % 4) * 0.035, 0.023, Math.floor(i / 4) * 0.034));
    s.box(0.024, 0.006, 0.024, m, [0xd4473b, 0xf2c33c, 0x6fa866, 0x9d8fe6][(i * 3 + (i >> 2)) % 4]);
  }
  for (let i = 0; i < 4; i++) s.box(0.012, 0.01, 0.022, mixer.clone().multiply(place(-0.08 + i * 0.035, 0.025, 0.07 - (i % 2) * 0.012)), DARK, false);
  for (let i = 0; i < 3; i++) s.rod(0.012, 0.014, mixer.clone().multiply(place(0.085, 0.027, -0.06 + i * 0.045)), DARK, true, 8);
  s.rod(0.045, 0.03, at(0.92, 0.015, -0.85), DARK);
  s.bar(0.011, [0.92, TOP, -0.85], [0.95, TOP + 0.42, -0.88], CHROME);
  s.bar(0.011, [0.95, TOP + 0.42, -0.88], [0.87, TOP + 0.36, -0.52], CHROME);
  const mic = at(0.84, 0.33, -0.5, -0.5, 0, 0.5);
  s.rod(0.03, 0.1, mic, BLACK);
  s.rod(0.033, 0.055, mic.clone().multiply(place(0, -0.078, 0)), 0x7c8591);
  s.rod(0.034, 0.012, mic.clone().multiply(place(0, -0.046, 0)), CHROME);

  // the sticky note, big, on a little wooden rest and turned to the visitor's eyes
  const lean = place(NOTE.x, TOP + 0.022 + (Math.cos(NOTE.tilt) * NOTE.size) / 2, NOTE.z, 0, -NOTE.tilt);
  s.box(NOTE.size - 0.05, NOTE.size - 0.05, 0.012, lean.clone().multiply(place(0, 0.01, -0.012)), OAK);
  s.box(NOTE.size - 0.04, 0.02, 0.07, at(NOTE.x, 0.011, NOTE.z + 0.09), OAK);
  const note = kit.basic(kit.tex('postit', info), { transparent: true });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(NOTE.size, NOTE.size), note);
  sheet.applyMatrix4(lean);
  sheet.renderOrder = 3;
  desk.add(sheet);

  chair(s, place(-1.34, 0.014, -0.3, -0.95));
  s.addTo(desk, solid, pencil);

  /* what has drifted off the desk */
  const adrift: { o: THREE.Group; x: number; y: number; z: number; speed: number; phase: number }[] = [];
  const loose = (x: number, y: number, z: number, speed: number, make: (b: Batch) => void) => {
    const b = new Batch();
    make(b);
    const o = new THREE.Group();
    b.addTo(o, solid, pencil);
    scene.add(o);
    adrift.push({ o, x, y, z, speed, phase: adrift.length * 2.3 });
  };
  const letter = (b: Batch, m: THREE.Matrix4) => {
    b.box(0.21, 0.297, 0.003, m, PALE);
    for (const f of [0.003, -0.003]) for (let i = 0; i < 7; i++) b.line(m, -0.075, 0.1 - i * 0.03, f, i % 3 === 2 ? 0.02 : 0.075, 0.1 - i * 0.03, f);
  };
  loose(-1.25, 1.75, -1.5, 0.33, (b) => {
    letter(b, place(0, 0, 0, 0.3, -0.3));
    letter(b, place(-0.42, 0.3, -0.5, -0.5, 0.4, 0.5));
  });
  loose(1.45, 1.35, -1.25, 0.27, (b) => letter(b, place(0, 0, 0, -0.4, -0.5, -0.3)));
  loose(1.2, 1.85, -1.6, 0.38, (b) => mug(b, place(0, 0, 0, 0.4, 0.3, 0.5), 0xe98a78));
  loose(-0.5, 1.82, -1.7, 0.3, (b) => {
    b.rod(0.011, 0.2, place(0, 0, 0), 0xf2c33c, true, 6);
    b.add(new THREE.ConeGeometry(0.011, 0.035, 6), place(0, 0.1175, 0), 0xf0d6ac);
    b.rod(0.011, 0.025, place(0, -0.1125, 0), 0xe58f9f, true, 6);
  });

  const host = buildHost(solid, pencil);
  host.object.position.copy(HOST_AT);
  scene.add(host.object);

  const update = (t: number) => {
    time.value = t;
    host.update(t);
    desk.position.y = 0.012 * Math.sin(t * 0.55);
    for (let i = 0; i < adrift.length; i++) {
      const a = adrift[i];
      const k = t * a.speed + a.phase;
      a.o.position.set(a.x + 0.09 * Math.sin(k), a.y + 0.08 * Math.sin(k * 1.31), a.z + 0.06 * Math.cos(k * 0.8));
      a.o.rotation.set(0.35 * Math.sin(k * 0.7), 0.5 * Math.sin(k * 0.53), 0.5 * Math.sin(k * 0.61 + 1));
    }
  };
  update(0);
  return { note, update };
}
