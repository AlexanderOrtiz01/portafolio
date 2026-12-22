import * as THREE from 'three';

interface Piece {
  mesh: THREE.Mesh | THREE.LineSegments;
  map: THREE.Texture | null;
}

/** Everything that makes two of these materials draw alike, their texture's repeat aside. */
function look(m: THREE.MeshBasicMaterial): string {
  const map = m.map ? JSON.stringify(m.map.userData.gen) : '';
  return [m.type, m.color.getHex(), map, m.transparent, m.opacity, m.side, m.fog, m.alphaTest, m.depthWrite, m.depthTest].join('|');
}

/**
 * Joins the still pieces under `root` that look the same into one mesh each, their place and the
 * texture's repeat worked into the geometry, so many small draw calls become a few. See-through
 * surfaces are left alone, as they are sorted one by one; so is anything `moves` says will move or change.
 * `textured` gives a material over the same drawing as the given one, without a repeat of its own.
 */
export function mergeStill(
  root: THREE.Object3D,
  moves: (o: THREE.Object3D) => boolean,
  textured: (mat: THREE.MeshBasicMaterial) => THREE.MeshBasicMaterial,
): void {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const groups = new Map<string, Piece[]>();
  const visit = (o: THREE.Object3D) => {
    if (moves(o) || !o.visible) return;
    const mesh = o as THREE.Mesh;
    const line = (o as THREE.LineSegments).isLineSegments === true;
    const mat = mesh.material as THREE.MeshBasicMaterial;
    const plain = mesh.isMesh === true && !Array.isArray(mat) && mat.type === 'MeshBasicMaterial' && !mat.transparent;
    if ((plain || line) && !mat.vertexColors && !o.children.length && o.matrixWorld.determinant() > 0) {
      const key = (line ? 'line|' : 'mesh|') + look(mat);
      const g = groups.get(key);
      const piece = { mesh, map: line ? null : mat.map };
      if (g) g.push(piece);
      else groups.set(key, [piece]);
    }
    o.children.forEach(visit);
  };
  root.children.forEach(visit);

  const v = new THREE.Vector3();
  const uv = new THREE.Vector2();
  const m = new THREE.Matrix4();
  for (const pieces of groups.values()) {
    if (pieces.length < 2) continue;
    const pos: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    const first = pieces[0];
    const line = !(first.mesh as THREE.Mesh).isMesh;
    for (const { mesh, map } of pieces) {
      const geo = mesh.geometry;
      const p = geo.getAttribute('position');
      const base = pos.length / 3;
      m.multiplyMatrices(toRoot, mesh.matrixWorld);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        if (!map) continue;
        uv.fromBufferAttribute(geo.getAttribute('uv') as THREE.BufferAttribute, i);
        uvs.push(uv.x * map.repeat.x + map.offset.x, uv.y * map.repeat.y + map.offset.y);
      }
      const n = geo.index ? geo.index.count : p.count;
      for (let i = 0; i < n; i++) index.push(base + (geo.index ? geo.index.getX(i) : i));
      mesh.removeFromParent();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (first.map) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(index);
    const mat = first.mesh.material as THREE.MeshBasicMaterial;
    root.add(line ? new THREE.LineSegments(geo, mat) : new THREE.Mesh(geo, first.map ? textured(mat) : mat));
  }
}

/** The hard edges of `geo` as pairs of points. A box's twelve are known, which spares the search. */
export function hardEdges(geo: THREE.BufferGeometry): ArrayLike<number> & Iterable<number> {
  if (!(geo instanceof THREE.BoxGeometry)) {
    const e = new THREE.EdgesGeometry(geo, 40);
    e.dispose();
    return e.getAttribute('position').array as Float32Array;
  }
  const { width, height, depth } = geo.parameters;
  const [x, y, z] = [width / 2, height / 2, depth / 2];
  const out: number[] = [];
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      out.push(-x, a * y, b * z, x, a * y, b * z);
      out.push(a * x, -y, b * z, a * x, y, b * z);
      out.push(a * x, b * y, -z, a * x, b * y, z);
    }
  }
  return out;
}
