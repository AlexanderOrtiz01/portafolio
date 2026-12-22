import * as THREE from 'three';
import type { MeetingKit } from './meeting';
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

/* ------------------------------------------------------------------ solids */

const { PI } = Math;
const PENCIL = 0x2a2826;
const DARK = 0x33373d;
const BLACK = 0x24272c;
const SLATE = 0x565e69;
const CHROME = 0xc9ced2;
const OAK = 0xd99a5b;
const PALE = 0xfffdf5;

const place = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);

const shade = (x: number, y: number, z: number) => 0.8 + 0.2 * y + 0.09 * z - 0.07 * x;

/** A box's faces: four corners (bits: x, y, z) and the way it looks. */
const FACES = [
  [1, 3, 7, 5, 1, 0, 0],
  [0, 4, 6, 2, -1, 0, 0],
  [2, 6, 7, 3, 0, 1, 0],
  [0, 1, 5, 4, 0, -1, 0],
  [4, 5, 7, 6, 0, 0, 1],
  [0, 2, 3, 1, 0, 0, -1],
];

/** Coloured solids and pencil lines gathered into one mesh and one line set. */
class Batch {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly lines: number[] = [];

  line(m: THREE.Matrix4, ...p: number[]): void {
    const v = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m);
      this.lines.push(v.x, v.y, v.z);
    }
  }

  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number, lit = false): void {
    const c = new THREE.Color(color);
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    g.computeVertexNormals();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const s = lit ? 1 : shade(n.getX(i), n.getY(i), n.getZ(i));
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.col.push(c.r * s, c.g * s, c.b * s);
    }
    g.dispose();
    geo.dispose();
  }

  box(w: number, h: number, d: number, m: THREE.Matrix4, color: number, edges = true, lit = false): void {
    // by hand rather than through a geometry each: there are a great many of them
    const at = (i: number) => new THREE.Vector3(i & 1 ? w / 2 : -w / 2, i & 2 ? h / 2 : -h / 2, i & 4 ? d / 2 : -d / 2).applyMatrix4(m);
    const p = [0, 1, 2, 3, 4, 5, 6, 7].map(at);
    const c = new THREE.Color(color);
    const n = new THREE.Vector3();
    for (const [i, j, k, l, x, y, z] of FACES) {
      n.set(x, y, z).transformDirection(m);
      const f = lit ? 1 : shade(n.x, n.y, n.z);
      for (const q of [i, j, k, i, k, l]) {
        this.pos.push(p[q].x, p[q].y, p[q].z);
        this.col.push(c.r * f, c.g * f, c.b * f);
      }
    }
    if (edges) for (let a = 0; a < 8; a++) for (const o of [1, 2, 4]) if (!(a & o)) this.lines.push(p[a].x, p[a].y, p[a].z, p[a | o].x, p[a | o].y, p[a | o].z);
  }

  rod(r: number, h: number, m: THREE.Matrix4, color: number, edges = true, sides = 14): void {
    this.add(new THREE.CylinderGeometry(r, r, h, sides), m, color);
    if (!edges) return;
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * PI * 2, ((i + 1) / sides) * PI * 2];
      const [x, z, u, v] = [Math.sin(a) * r, Math.cos(a) * r, Math.sin(b) * r, Math.cos(b) * r];
      this.line(m, x, h / 2, z, u, h / 2, v, x, -h / 2, z, u, -h / 2, v);
      if (sides < 9) this.line(m, x, h / 2, z, x, -h / 2, z);
    }
  }

  /** A round bar between two points. */
  bar(r: number, a: [number, number, number], b: [number, number, number], color: number, base?: THREE.Matrix4): void {
    const p = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(p);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const m = new THREE.Matrix4().makeRotationFromQuaternion(q).setPosition(p.addScaledVector(d, 0.5));
    if (base) m.premultiply(base);
    this.rod(r, len, m, color, true, 10);
  }

  /** A slab with rounded corners in its xy plane, `t` thick along z. */
  slab(w: number, h: number, t: number, r: number, m: THREE.Matrix4, color: number): void {
    const ring: [number, number][] = [];
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
      for (let i = 0; i < 5; i++) {
        const a = ((q + i / 4) * PI) / 2;
        ring.push([sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r]);
      }
    });
    const n = ring.length;
    const pos: number[] = [];
    for (let i = 0; i < n; i++) {
      const [x, y] = ring[i];
      const [u, v] = ring[(i + 1) % n];
      pos.push(x, y, 0, u, v, 0, u, v, t, x, y, 0, u, v, t, x, y, t);
      if (i > 0 && i < n - 1) pos.push(...ring[0], t, x, y, t, u, v, t, ...ring[0], 0, u, v, 0, x, y, 0);
      this.line(m, x, y, 0, u, v, 0, x, y, t, u, v, t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.add(g, m, color);
  }

  addTo(parent: THREE.Object3D, solid: THREE.Material, pencil: THREE.Material): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    parent.add(new THREE.Mesh(g, solid));
    const l = new THREE.BufferGeometry();
    l.setAttribute('position', new THREE.Float32BufferAttribute(this.lines, 3));
    const lines = new THREE.LineSegments(l, pencil);
    lines.renderOrder = 2;
    parent.add(lines);
  }
}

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

/** Where the light at the end glows from, seen from the desk. */
const HAZE = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uPale;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  vec3 haze(vec3 d) {
    float a = acos(clamp(dot(d, vec3(0.0, 0.035, -0.9994)), -1.0, 1.0));
    vec3 c = mix(uCore, uPale, smoothstep(0.0, 0.42, a));
    c = mix(c, uMid, smoothstep(0.3, 0.85, a));
    return mix(c, uDeep, smoothstep(0.75, 1.7, a));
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

const SLAB_VERTEX = /* glsl */ `
  #include <clipping_planes_pars_vertex>
  uniform float uTime;
  attribute vec3 aCentre;
  attribute vec3 aSize;
  attribute vec3 aDrift;
  /** speed, phase, tone, strength */
  attribute vec4 aLife;
  varying vec2 vUv;
  varying vec3 vRay;
  varying float vTone;
  varying float vAlpha;
  void main() {
    vUv = uv;
    float t = uTime * aLife.x + aLife.y;
    vec3 p = position * aSize;
    float turn = 0.05 * sin(t * 0.7 + aLife.y);
    float cs = cos(turn);
    float sn = sin(turn);
    p.xz = mat2(cs, sn, -sn, cs) * p.xz;
    p += aCentre + aDrift * vec3(sin(t), sin(t * 0.83 + 1.7), sin(t * 0.71 + 4.1));
    vRay = p - cameraPosition;
    float d = length(vRay);
    vTone = aLife.z + 0.22 * normal.y - 0.12 * abs(normal.x);
    vAlpha = aLife.w * smoothstep(1.6, 4.5, d) * exp(-d * 0.032);
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;

const SLAB_FRAGMENT = /* glsl */ `
  #include <clipping_planes_pars_fragment>
  ${HAZE}
  uniform vec3 uShade;
  varying vec2 vUv;
  varying vec3 vRay;
  varying float vTone;
  varying float vAlpha;
  void main() {
    #include <clipping_planes_fragment>
    vec3 air = haze(normalize(vRay));
    // darker plates lean to blue violet, pale ones to the light
    vec3 c = vTone < 0.5 ? mix(air * uShade, air, vTone * 1.2) : mix(air, uCore, (vTone - 0.5) * 1.1);
    vec2 e = min(vUv, 1.0 - vUv) / max(fwidth(vUv), vec2(1e-5));
    float rim = 1.0 - smoothstep(0.4, 1.8, min(e.x, e.y));
    c = mix(c, air * uShade, rim * 0.28);
    gl_FragColor = vec4(c, vAlpha * (1.0 + rim * 0.2));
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

const SLABS = 400;
const SPARKS = 34;

/** The plates: most of them a tunnel towards the light, the rest all round for when the visitor turns. */
function slabGeometry(): THREE.InstancedBufferGeometry {
  const rng = seeded(983);
  const between = (a: number, b: number) => a + rng() * (b - a);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = box.index;
  for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, box.getAttribute(k));
  const centre = new Float32Array(SLABS * 3);
  const size = new Float32Array(SLABS * 3);
  const drift = new Float32Array(SLABS * 3);
  const life = new Float32Array(SLABS * 4);
  for (let i = 0; i < SLABS; ) {
    const ahead = i < SLABS * 0.8;
    const z = ahead ? -3 - 42 * rng() ** 1.3 : between(-4, 16);
    const far = Math.abs(z);
    const a = rng() * PI * 2;
    const r = ahead ? between(0.8 + 9 / (1 + far * 0.2), 9 + far * 0.55) : between(5, 15);
    const x = Math.cos(a) * r * 1.35;
    const y = 1.2 + Math.sin(a) * r * 0.85;
    const grow = 0.55 + Math.hypot(x, y, z) / 13;
    const long = between(0.8, 4.6) * grow;
    const wide = between(0.35, 2.3) * grow;
    const thin = between(0.03, 0.12) * grow;
    const kind = rng();
    const s = kind < 0.42 ? [long, thin, wide * 1.4] : kind < 0.7 ? [thin, long * 0.8, wide * 1.4] : rng() < 0.5 ? [long * 0.8, wide * 0.7, thin] : [wide * 0.6, long * 0.8, thin];
    const main = kind < 0.42 ? 0 : kind < 0.7 ? 1 : 0;
    const amp = between(0.3, 0.8) * grow;
    const d = [amp * 0.25, amp * 0.25, amp * 0.3];
    d[main] = amp;
    // clear of the way in, the desk and its floor
    const gap = (v: number, k: number, half: number) => Math.abs(v) - s[k] / 2 - d[k] - half;
    if (Math.max(gap(x, 0, 2.6), gap(y - 1.2, 1, 2.4), gap(z - 1.2, 2, 3.4)) < 0) continue;
    centre.set([x, y, z], i * 3);
    size.set(s, i * 3);
    drift.set(d, i * 3);
    life.set([between(0.22, 0.5), rng() * 100, rng() < 0.72 ? between(0, 0.45) : between(0.6, 1), between(0.3, 0.72)], i * 4);
    i++;
  }
  g.setAttribute('aCentre', new THREE.InstancedBufferAttribute(centre, 3));
  g.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 3));
  g.setAttribute('aDrift', new THREE.InstancedBufferAttribute(drift, 3));
  g.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 4));
  g.instanceCount = SLABS;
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
  for (let i = 0; i < SPARKS; i++) {
    const z = -5 - rng() * 22;
    centre.push((rng() - 0.5) * -z * 2, 1.2 + (rng() - 0.5) * -z * 1.1, z);
    life.push((0.12 + rng() * 0.3) * (1 - z * 0.05), rng() * 60, rng());
  }
  g.setAttribute('aCentre', new THREE.InstancedBufferAttribute(new Float32Array(centre), 3));
  g.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(life), 3));
  g.instanceCount = SPARKS;
  return g;
}

/** Where the visitor ends up, looking down at the desk. */
export const VOID_STOP = { x: 0, y: 1.7, z: 0.9, pitch: (-21 * PI) / 180 };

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
  };
  const everywhere = (m: THREE.Mesh, order: number) => {
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
  };
  everywhere(
    new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.ShaderMaterial({ uniforms: hues, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false, depthTest: false }),
    ),
    -10,
  );
  const airy = { transparent: true, depthWrite: false, clipping: true };
  everywhere(
    new THREE.Mesh(
      slabGeometry(),
      new THREE.ShaderMaterial({ uniforms: { ...hues, uTime: time, uShade: { value: new THREE.Color(0.3, 0.29, 0.52) } }, vertexShader: SLAB_VERTEX, fragmentShader: SLAB_FRAGMENT, ...airy }),
    ),
    -2,
  );
  everywhere(new THREE.Mesh(sparkGeometry(), new THREE.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, ...airy })), -1);

  // pushed back a little so the pencil lines on its edges stay visible
  const solid = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const pencil = new THREE.LineBasicMaterial({ color: PENCIL, transparent: true, opacity: 0.6 });

  // the doorway stands on its own
  const frame = new Batch();
  for (const x of [-1, 1]) frame.box(0.12, 2.37, 0.12, place(x * 0.635, 1.185, 3.26), SLATE);
  frame.box(1.15, 0.12, 0.12, place(0, 2.31, 3.26), SLATE);
  frame.box(1.39, 0.06, 0.16, place(0, -0.031, 3.26), SLATE);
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

  const update = (t: number) => {
    time.value = t;
    desk.position.y = 0.012 * Math.sin(t * 0.55);
    for (const a of adrift) {
      const k = t * a.speed + a.phase;
      a.o.position.set(a.x + 0.09 * Math.sin(k), a.y + 0.08 * Math.sin(k * 1.31), a.z + 0.06 * Math.cos(k * 0.8));
      a.o.rotation.set(0.35 * Math.sin(k * 0.7), 0.5 * Math.sin(k * 0.53), 0.5 * Math.sin(k * 0.61 + 1));
    }
  };
  update(0);
  return { note, update };
}
