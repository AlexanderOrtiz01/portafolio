import * as THREE from 'three';

/* ------------------------------------------------------------------ solids */

const { PI } = Math;

export const place = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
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
export class Batch {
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
