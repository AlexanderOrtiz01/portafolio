import * as THREE from 'three';
import { Batch, place } from './solids';

/** Where the host floats, far off to the right of the desk's screens. */
export const HOST_AT = new THREE.Vector3(5, 1.7, -13);

const { PI, sin, cos } = Math;
/** The turn that brings his face round to the visitor, who stands at (0, 1.7, 0.9). */
const FACING = Math.atan2(-HOST_AT.x, 0.9 - HOST_AT.z);

const INK = 0x263a9c;
const LIMB = 0x22307d;
const DARK = 0x161c4a;
const GLASS = 0xc4e6f2;
const PAPER = 0xfff6e2;
const CREAM = 0xfff0cf;
const MUSTARD = 0xf0b32c;
const OCHRE = 0xd08f1c;
const TEAL = 0x17918f;
const CORAL = 0xff6f5b;
const CORK = 0xc98f58;
const BOOT = 0x8a4b35;

type P3 = [number, number, number];
type P2 = [number, number];
const HERE = new THREE.Matrix4();

/** A sheet of nu by nv quads; it looks towards du x dv, or away from it when flipped. */
function sheet(nu: number, nv: number, f: (u: number, v: number) => P3, flip = false): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const [b, c, d] = [a + 1, a + nu + 2, a + nu + 1];
      if (flip) index.push(a, c, b, a, d, c);
      else index.push(a, b, c, a, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** A pencil stroke through points. */
function stroke(b: Batch, m: THREE.Matrix4, n: number, f: (s: number) => P3): void {
  for (let i = 0; i < n; i++) b.line(m, ...f(i / n), ...f((i + 1) / n));
}

/** A thin sheet seen from both sides. */
function cloth(b: Batch, nu: number, nv: number, f: (u: number, v: number) => P3, color: number, inside = color): void {
  b.add(sheet(nu, nv, f), HERE, color);
  b.add(sheet(nu, nv, f, true), HERE, inside);
}

/** A profile of [radius, height] turned round the y axis, with its outline drawn as seen from the front. */
function turned(b: Batch, pts: P2[], m: THREE.Matrix4, color: number, sides = 32): void {
  const n = pts.length - 1;
  b.add(sheet(sides, n, (u, v) => {
    const [r, y] = pts[Math.round(v * n)];
    return [sin(u * PI * 2) * r, y, cos(u * PI * 2) * r];
  }), m, color);
  for (const s of [-1.008, 1.008]) stroke(b, m, n, (v) => [pts[Math.round(v * n)][0] * s, pts[Math.round(v * n)][1], 0]);
}

const ring = (b: Batch, r: number, y: number, m = HERE) => stroke(b, m, 32, (s) => [sin(s * PI * 2) * r, y, cos(s * PI * 2) * r]);

/** A ball, squashed to taste, with only its outline drawn. */
function ball(b: Batch, r: number, m: THREE.Matrix4, color: number, sx = 1, sy = 1, sz = 1): void {
  b.add(new THREE.SphereGeometry(r, 14, 9), m.clone().scale(new THREE.Vector3(sx, sy, sz)), color);
  stroke(b, m, 24, (s) => [cos(s * PI * 2) * r * sx * 1.01, sin(s * PI * 2) * r * sy * 1.01, 0]);
}

/** A soft limb through points, drawn along both sides. */
function limb(b: Batch, r: number, pts: P3[], color: number): void {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  b.add(new THREE.TubeGeometry(curve, 14, r, 9), HERE, color);
  for (const s of [-r, r])
    stroke(b, HERE, 14, (q) => {
      const p = curve.getPoint(q);
      const d = curve.getTangent(q);
      const l = Math.hypot(d.x, d.y) || 1;
      return [p.x - (d.y / l) * s, p.y + (d.x / l) * s, p.z];
    });
}

/* -------------------------------------------------------------------- head */

/** The bottle, bottom to lip. */
const BOTTLE: P2[] = [
  [0, 0], [0.5, 0], [0.67, 0.05], [0.77, 0.16], [0.81, 0.32], [0.81, 0.5], [0.77, 0.67], [0.75, 0.72],
  [0.68, 0.82], [0.54, 0.92], [0.38, 0.98], [0.31, 1.01], [0.3, 1.07], [0.39, 1.08], [0.4, 1.17], [0.3, 1.18], [0, 1.18],
];
const LEVEL = 7;

/** A spot on the front of the glass, `x` along it and `y` up, lifted off by `off`. */
function onGlass(x: number, y: number, off: number): P3 {
  let i = 1;
  while (i < BOTTLE.length - 2 && BOTTLE[i + 1][1] < y) i++;
  const [[r0, y0], [r1, y1]] = [BOTTLE[i], BOTTLE[i + 1]];
  const r = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0) + off;
  return [sin(x / 0.8) * r, y, cos(x / 0.8) * r];
}

function buildHead(b: Batch): void {
  turned(b, BOTTLE.slice(0, LEVEL + 1), HERE, INK, 40);
  turned(b, BOTTLE.slice(LEVEL), HERE, GLASS, 40);
  ring(b, 0.757, 0.72);
  ring(b, 0.405, 1.17);

  /** A brush mark on the glass along a path, tapering at its ends. */
  const mark = (n: number, w: number, path: (s: number) => P2, color: number, off = 0.036) =>
    b.add(sheet(n, 1, (s, v) => {
      const [x, y] = path(s);
      const [u, z] = path(s + 0.001);
      const l = Math.hypot(u - x, z - y);
      const h = (v - 0.5) * w * (0.35 + 0.65 * Math.sqrt(sin(PI * Math.min(1, Math.max(0, s)))));
      return onGlass(x - ((z - y) / l) * h, y + ((u - x) / l) * h, off);
    }), HERE, color, true);
  const dot = (x: number, y: number, rx: number, ry: number, color: number, off: number) =>
    b.add(sheet(18, 1, (u, v) => onGlass(x + cos(u * PI * 2) * rx * (1 - v), y + sin(u * PI * 2) * ry * (1 - v), off)), HERE, color, true);

  // the paper label, a little rounded at its corners
  const label = (u: number, v: number): P3 => {
    const e = Math.max(0, Math.abs(v - 0.5) * 2 - 0.86) / 0.14;
    return onGlass((u - 0.5) * 2 * (0.49 - 0.05 * (1 - Math.sqrt(1 - e * e))), 0.09 + v * 0.6, 0.022);
  };
  b.add(sheet(16, 14, label), HERE, PAPER, true);
  for (const e of [0, 1]) {
    stroke(b, HERE, 16, (s) => label(s, e));
    stroke(b, HERE, 14, (s) => label(e, s));
  }

  for (const s of [-1, 1]) {
    dot(s * 0.21, 0.43, 0.062, 0.088, DARK, 0.036);
    dot(s * 0.21 + 0.02, 0.465, 0.02, 0.026, PAPER, 0.046);
    dot(s * 0.36, 0.285, 0.07, 0.045, 0xffa796, 0.034);
    // one brow a touch higher: he is about to tell you something
    mark(8, 0.045, (q) => [s * 0.21 + (q - 0.5) * 0.19, 0.578 + (s > 0 ? 0.03 : 0) + sin(q * PI) * 0.03], DARK);
  }
  mark(16, 0.052, (q) => [(q - 0.5) * 0.36, 0.27 - sin(q * PI) * 0.095], DARK);

  // light sliding down the glass
  mark(10, 0.07, (q) => [-0.76 + q * 0.03, 0.6 - q * 0.36], 0x8fa6ff, 0.01);
  mark(6, 0.06, (q) => [-0.42 + q * 0.2, 0.79 + q * 0.09], 0xffffff, 0.012);

  // cork
  turned(b, [[0.27, 1.1], [0.29, 1.33], [0.26, 1.36], [0, 1.36]], HERE, CORK, 20);
  ring(b, 0.29, 1.33);

  // the quill, leaning out of the cork in one long curve
  const spine = (s: number): P3 => [0.06 + s * 0.42 + s * s * 0.58, 1.3 + s * 1.12 - s * s * 0.2, -0.04 - s * 0.12];
  const vane = (u: number, v: number): P3 => {
    const s = 0.2 + v * 0.8;
    const [x, y, z] = spine(s);
    const k = u * 2 - 1;
    const fray = 1 - 0.16 * ((v * 6 + (k > 0 ? 0.4 : 0)) % 1) * Math.abs(k);
    const w = 0.31 * Math.pow(sin(PI * Math.pow(v, 0.75)), 0.6) * fray * k;
    const dx = 0.42 + s;
    const dy = 1 - 0.4 * s;
    const l = Math.hypot(dx, dy);
    return [x + (dy / l) * w - (dx / l) * Math.abs(w) * 0.25, y - (dx / l) * w - (dy / l) * Math.abs(w) * 0.25, z + Math.abs(w) * 0.35];
  };
  cloth(b, 4, 36, vane, CREAM, 0xf0dcb4);
  for (const e of [0, 1]) stroke(b, HERE, 36, (s) => vane(e, s));
  limb(b, 0.02, [spine(0), spine(0.35), spine(0.7), spine(0.97)], 0xc9a878);
}

/* -------------------------------------------------------------------- body */

const SHOULDER: P3 = [-0.33, -0.36, 0.02];

function buildBody(b: Batch): void {
  // jumper: a bean, with ribbing at the hem
  const bean: P2[] = [[0.2, -0.1], [0.33, -0.2], [0.39, -0.35], [0.41, -0.52], [0.44, -0.7], [0.45, -0.85], [0.42, -0.98]].reverse() as P2[];
  turned(b, bean, HERE, MUSTARD);
  turned(b, [[0, -1.13], [0.25, -1.13], [0.4, -1.09], [0.44, -1.03], [0.43, -0.96]], HERE, OCHRE);
  ring(b, 0.44, -0.965);
  // a few rows of stitches across the front
  for (const [y, r] of [[-0.5, 0.42], [-0.66, 0.445], [-0.82, 0.46]])
    for (let i = -4; i <= 4; i++) {
      const at = (o: number, h: number): P3 => [sin((i + o) * 0.23) * r, y + h, cos((i + o) * 0.23) * r];
      b.line(HERE, ...at(-0.28, 0.035), ...at(0, -0.035), ...at(0, -0.035), ...at(0.28, 0.035));
    }

  // cape: from the shoulders round the back, with a scalloped hem
  const cape = (u: number, v: number): P3 => {
    const a = PI / 2 - 0.12 + u * (PI + 0.24);
    const hem = v * (0.86 + 0.09 * Math.abs(sin(u * PI * 7)));
    const r = 0.29 + 0.62 * Math.pow(v, 0.8) + 0.035 * v * cos(u * PI * 14);
    return [sin(a) * r, -0.14 - hem, cos(a) * r * 0.75 - 0.05];
  };
  cloth(b, 42, 5, cape, TEAL, 0x0f7476);
  stroke(b, HERE, 42, (s) => cape(s, 1));
  for (const e of [0, 1]) stroke(b, HERE, 5, (s) => cape(e, s));

  // scarf: a loose loop and two tails
  const loop = place(0, -0.13, 0.02, 0, PI / 2 + 0.1).scale(new THREE.Vector3(1, 1, 1.05));
  b.add(new THREE.TorusGeometry(0.33, 0.13, 10, 28), loop, CORAL);
  const tail = (x: number, y: number, z: number, dx: number, dy: number, wave: number) => {
    const f = (u: number, v: number): P3 => {
      const l = Math.hypot(dx, dy);
      const w = (u - 0.5) * (0.2 + 0.06 * v);
      return [x + dx * v - (dy / l) * w, y + dy * v + (dx / l) * w + sin(v * 5) * wave, z + sin(v * 4) * 0.05 + 0.04 * v];
    };
    cloth(b, 2, 12, f, CORAL, 0xe2553f);
    for (const e of [0, 1]) stroke(b, HERE, 12, (s) => f(e, s));
    stroke(b, HERE, 1, (s) => f(s, 1));
    for (const r of [0.78, 0.88]) b.add(sheet(2, 1, (u, v) => {
      const p = f(u, r + v * 0.05);
      return [p[0], p[1], p[2] + 0.012];
    }, true), HERE, CREAM);
  };
  tail(0.14, -0.2, 0.44, 0.07, -0.55, 0);
  tail(0.3, -0.16, 0.2, 0.92, 0.02, 0.06);
  ball(b, 0.11, place(0.14, -0.18, 0.42), CORAL, 1.1, 1, 0.8);

  // the arm that carries a rolled drawing
  limb(b, 0.12, [[0.3, -0.36, 0.04], [0.42, -0.45, 0.08], [0.52, -0.57, 0.13]], MUSTARD);
  limb(b, 0.07, [[0.42, -0.45, 0.08], [0.6, -0.68, 0.16], [0.66, -0.83, 0.3], [0.6, -0.86, 0.46]], LIMB);
  const roll = place(0.62, -0.78, 0.52, 0.15, 0.1, -0.5);
  b.rod(0.095, 0.95, roll, PAPER, true, 18);
  for (const y of [-0.477, 0.477]) b.rod(0.05, 0.004, roll.clone().multiply(place(0, y, 0)), 0xd9c9a4, true, 12);
  b.rod(0.102, 0.07, roll.clone().multiply(place(0, 0.22, 0)), TEAL, true, 18);
  ball(b, 0.15, place(0.6, -0.85, 0.55), CORAL, 1.1, 0.95, 0.85);
  ball(b, 0.062, place(0.52, -0.72, 0.63), CORAL);

  // legs hang loose, one knee a little up
  const leg = (s: number, foot: P3, knee: P3, turn: number) => {
    limb(b, 0.075, [[s * 0.18, -1.05, 0], knee, foot], LIMB);
    const m = place(foot[0], foot[1], foot[2], turn, 0.35);
    b.rod(0.125, 0.16, m.clone().multiply(place(0, -0.02, 0)), BOOT, false, 16);
    b.rod(0.145, 0.07, m.clone().multiply(place(0, 0.07, 0)), CREAM, true, 16);
    ball(b, 0.16, m.clone().multiply(place(0, -0.14, 0.09)), BOOT, 0.98, 0.78, 1.45);
  };
  leg(-1, [-0.27, -1.5, -0.02], [-0.25, -1.27, 0.05], -0.45);
  leg(1, [0.33, -1.38, 0.06], [0.3, -1.18, 0.16], 0.5);
}

/** The waving arm, about its shoulder. */
function buildArm(b: Batch): void {
  limb(b, 0.12, [[0.04, 0, 0], [-0.12, -0.05, 0.02], [-0.27, -0.04, 0.05]], MUSTARD);
  limb(b, 0.07, [[-0.15, -0.05, 0.02], [-0.48, -0.02, 0.07], [-0.77, 0.17, 0.12], [-0.92, 0.5, 0.16]], LIMB);
  const palm = place(-0.99, 0.69, 0.17, 0, 0, 0.24);
  b.rod(0.1, 0.07, palm.clone().multiply(place(0.01, -0.17, 0)), CREAM, true, 16);
  ball(b, 0.19, palm, CORAL, 0.95, 1.08, 0.6);
  ball(b, 0.08, palm.clone().multiply(place(0.19, -0.02, 0.03, 0, 0, -0.7)), CORAL, 0.85, 1.35, 0.8);
}

/** Three folded paper planes on one ring, each nose along its way. */
function buildPlanes(b: Batch): void {
  const TIP: P3 = [0.36, 0, 0];
  [0.75, 2.75, 4.75].forEach((a, i) => {
    const m = place(sin(a) * 1.75, [0.05, 0.2, -0.12][i], cos(a) * 1.75, a, -0.45, 0.1);
    for (const s of [-1, 1]) {
      const [fold, wing, keel]: P3[] = [[-0.28, 0.03, s * 0.035], [-0.3, 0.09, s * 0.29], [-0.24, -0.15, 0]];
      const faces: [P3, number][] = [[wing, CREAM], [keel, 0xe6d3ab]];
      for (const [p, color] of faces)
        for (const tri of [[TIP, fold, p], [TIP, p, fold]]) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
          b.add(g, m, color);
        }
      b.line(m, ...TIP, ...wing, ...wing, ...fold, ...fold, ...TIP, ...fold, ...keel, ...TIP, ...keel);
    }
  });
}

/** Don Tintero, the ink-bottle host of the void. */
export function buildHost(solid: THREE.Material, pencil: THREE.Material): { object: THREE.Group; update(t: number): void } {
  const object = new THREE.Group();
  const figure = new THREE.Group();
  figure.rotation.y = FACING;
  figure.scale.setScalar(0.86);
  object.add(figure);

  const part = (parent: THREE.Object3D, draw: (b: Batch) => void): THREE.Group => {
    const g = new THREE.Group();
    const b = new Batch();
    draw(b);
    b.addTo(g, solid, pencil);
    parent.add(g);
    return g;
  };
  const body = part(figure, buildBody);
  const head = part(body, buildHead);
  head.position.set(0, -0.08, 0.02);
  const arm = part(body, buildArm);
  arm.position.set(...SHOULDER);
  // the ring leans so that the planes pass low in front of him and high behind
  const tilt = new THREE.Group();
  tilt.position.y = -0.1;
  tilt.rotation.set(0.42, 0, 0.1);
  figure.add(tilt);
  const planes = part(tilt, buildPlanes);

  const update = (t: number) => {
    figure.position.y = sin(t * 0.9) * 0.09;
    body.rotation.z = sin(t * 0.6) * 0.035;
    body.rotation.y = sin(t * 0.37) * 0.08;
    head.rotation.z = 0.05 + sin(t * 0.6 + 0.9) * 0.045;
    arm.rotation.z = sin(t * 2.1) * 0.17;
    planes.rotation.y = t * 0.22;
  };
  update(0);
  return { object, update };
}
