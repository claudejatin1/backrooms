// Geometry builder: bevelled, tapered and lathed parts with per-vertex colour and
// surface type, merged into one mesh per object.
import * as THREE from 'three';
export const T = { PLASTIC: 0, PAINT: 1, WOOD: 2, FABRIC: 3, CARD: 4, RUST: 5, PAPER: 6, LEATHER: 7, FLESH: 8, METAL: 9, STONE: 10, LEAF: 11, GLASS: 12, DRAPE: 13, RUBBER: 14, MARBLE: 15 };
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3();

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.ix = []; this.st = [new THREE.Matrix4()]; this.mat('#888', T.PLASTIC); }
  mat(color, tile = T.PLASTIC, rough = 1, metal = 0, em = 0) { _c.set(color); this.col = [_c.r, _c.g, _c.b]; this.mm = [tile / 15.9375, Math.min(1, rough * 0.5), metal, em]; return this; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s)); this.st.push(this.st[this.st.length - 1].clone().multiply(_m)); return this; }
  pop() { this.st.pop(); return this; }
  vert(x, y, z, nx, ny, nz) {
    const M = this.st[this.st.length - 1]; _v.set(x, y, z).applyMatrix4(M); _n.set(nx, ny, nz).transformDirection(M);
    this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(...this.col); this.m.push(...this.mm); return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.ix.push(a, b, c); }
  quad(a, b, c, d) { this.ix.push(a, b, c, a, c, d); }
  // bevelled box centred on x,z with its base at y; tx,tz taper the top
  box(x, y, z, w, h, d, b = 0.008, tx = 1, tz = 1) {
    b = Geo.lo ? 0 : Math.min(b, w * 0.45, h * 0.45, d * 0.45); const X = w / 2, Y = h, Z = d / 2, id = {};
    const P = (sx, sy, sz, ax) => {
      const k = sx + 2 + (sy + 2) * 5 + (sz + 2) * 25 + ax * 125; if (id[k] !== undefined) return id[k];
      const px = sx * (ax === 0 ? X : X - b), py = sy > 0 ? (ax === 1 ? Y : Y - b) : ax === 1 ? 0 : b, pz = sz * (ax === 2 ? Z : Z - b), t = sy > 0 ? 1 : 0;
      return (id[k] = this.vert(x + px * (t ? tx : 1), y + py, z + pz * (t ? tz : 1), ax === 0 ? sx : 0, ax === 1 ? sy : 0, ax === 2 ? sz : 0));
    };
    for (const s of [1, -1]) {
      const f = (a, b2, c, e) => (s > 0 ? this.quad(a, b2, c, e) : this.quad(e, c, b2, a));
      f(P(s, -1, -1, 0), P(s, 1, -1, 0), P(s, 1, 1, 0), P(s, -1, 1, 0)); f(P(-1, s, -1, 1), P(-1, s, 1, 1), P(1, s, 1, 1), P(1, s, -1, 1)); f(P(-1, -1, s, 2), P(1, -1, s, 2), P(1, 1, s, 2), P(-1, 1, s, 2));
    }
    if (b > 0) {
      const e = (a, b2, c, d2, flip) => (flip ? this.quad(d2, c, b2, a) : this.quad(a, b2, c, d2));
      for (const a of [1, -1]) for (const c of [1, -1]) {
        e(P(a, c, -1, 0), P(a, c, -1, 1), P(a, c, 1, 1), P(a, c, 1, 0), a * c < 0); e(P(-1, a, c, 1), P(-1, a, c, 2), P(1, a, c, 2), P(1, a, c, 1), a * c < 0); e(P(a, -1, c, 2), P(a, -1, c, 0), P(a, 1, c, 0), P(a, 1, c, 2), a * c < 0);
        for (const s of [1, -1]) { const q = [P(a, s, c, 0), P(a, s, c, 1), P(a, s, c, 2)]; a * c * s > 0 ? this.tri(...q) : this.tri(q[2], q[1], q[0]); }
      }
    }
    return this;
  }
  // surface of revolution around y. prof: [[r,y],...]; sharp profile corners are split
  lathe(x, y, z, prof, seg = 16, a0 = 0, a1 = Math.PI * 2, smooth = false) {
    if (Geo.lo) { seg = Math.max(5, Math.round(seg * 0.4)); if (prof.length > 6) prof = prof.filter((_, i) => i % 2 === 0 || i === prof.length - 1); }
    const rows = [];
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l;
      rows.push([r0, y0, nr, ny], [r1, y1, nr, ny]);
    }
    if (smooth) for (let i = 1; i < rows.length - 1; i += 2) { const a = rows[i], b = rows[i + 1], nr = a[2] + b[2], ny = a[3] + b[3], l = Math.hypot(nr, ny) || 1; a[2] = b[2] = nr / l; a[3] = b[3] = ny / l; }
    const base = this.p.length / 3;
    for (const [r, h, nr, ny] of rows) for (let s = 0; s <= seg; s++) { const a = a0 + ((a1 - a0) * s) / seg, c = Math.cos(a), sn = Math.sin(a); this.vert(x + r * c, y + h, z + r * sn, nr * c, ny, nr * sn); }
    for (let i = 0; i < rows.length; i += 2) for (let s = 0; s < seg; s++) { const a = base + i * (seg + 1) + s; this.quad(a, a + seg + 1, a + seg + 2, a + 1); }
    return this;
  }
  cyl(x, y, z, r, h, seg = 14, r2 = r, bev = 0.004) { bev = Math.min(bev, r * 0.4, h * 0.4); return this.lathe(x, y, z, [[0, 0], [r - bev, 0], [r, bev], [r2, h - bev], [r2 - bev, h], [0, h]], seg); }
  sphere(x, y, z, r, seg = 12, sy = 1) { const p = []; for (let i = 0; i <= seg / 2; i++) { const a = -Math.PI / 2 + (Math.PI * i) / (seg / 2); p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * sy]); } return this.lathe(x, y, z, p, seg, 0, Math.PI * 2, true); }
  // swept tube along points
  tube(pts, r, seg = 8, closedCaps = true) {
    if (Geo.lo) { seg = Math.max(3, seg >> 1); if (pts.length > 6 && typeof r !== 'function') pts = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1); }
    const P = pts.map((p) => new THREE.Vector3(...p)), base = this.p.length / 3, N = new THREE.Vector3(), B = new THREE.Vector3(), t = new THREE.Vector3(), t0 = new THREE.Vector3(); 
    for (let i = 0; i < P.length; i++) {
      t.copy(P[Math.min(i + 1, P.length - 1)]).sub(P[Math.max(i - 1, 0)]).normalize();
      if (i === 0) { N.set(Math.abs(t.y) < 0.9 ? 0 : 1, Math.abs(t.y) < 0.9 ? 1 : 0, 0).cross(t).normalize(); } else { N.addScaledVector(t, -N.dot(t)).normalize(); }
      B.crossVectors(t, N); const R = typeof r === 'function' ? r(i / (P.length - 1)) : r;
      const a0 = P[Math.max(i - 1, 0)], a1 = P[i], a2 = P[Math.min(i + 1, P.length - 1)]; t0.copy(a1).sub(a0).normalize(); const cs = i > 0 && i < P.length - 1 ? 1 / Math.max(0.5, Math.sqrt((1 + t0.dot(B.clone().copy(a2).sub(a1).normalize())) / 2)) : 1; B.crossVectors(t, N);
      for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), nx = N.x * c + B.x * sn, ny = N.y * c + B.y * sn, nz = N.z * c + B.z * sn; this.vert(P[i].x + nx * R * cs, P[i].y + ny * R * cs, P[i].z + nz * R * cs, nx, ny, nz); }
    }
    for (let i = 0; i < P.length - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * (seg + 1) + s; this.quad(a, a + 1, a + seg + 2, a + seg + 1); }
    return this;
  }
  // bent rounded pipe through corner points
  pipe(pts, r, seg = 10, bend = r * 2.5) {
    const out = [pts[0]]; const V = (p) => new THREE.Vector3(...p);
    for (let i = 1; i < pts.length - 1; i++) {
      const p = V(pts[i]), a = V(pts[i - 1]).sub(p), b = V(pts[i + 1]).sub(p), la = a.length(), lb = b.length(), k = Math.min(bend, la * 0.45, lb * 0.45); a.multiplyScalar(k / la).add(p); b.multiplyScalar(k / lb).add(p);
      for (let j = 0; j <= 5; j++) { const t = j / 5, q = a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(b, t * t); out.push([q.x, q.y, q.z]); }
    }
    out.push(pts[pts.length - 1]); return this.tube(out, r, seg);
  }
  plane(x, y, z, w, h, n = 'z') { const v = n === 'z' ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.vert(x + (a * w) / 2, y + (b * h) / 2, z, 0, 0, 1)) : [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => this.vert(x + (a * w) / 2, y, z + (b * h) / 2, 0, 1, 0)); this.quad(...v); return this; }
  // sheet of paper / cloth with soft sag
  sheet(x, y, z, w, d, ry = 0, sag = 0.006, seg = 4) {
    if (Geo.lo) seg = 1;
    this.push(x, y, z, 0, ry, 0); const b = this.p.length / 3;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) { const u = i / seg - 0.5, v = j / seg - 0.5; this.vert(u * w, sag * (Math.sin(i * 2.1 + j * 1.3) * 0.5 + 0.6), v * d, Math.sin(i * 2.1) * 0.15, 1, Math.sin(j * 1.7) * 0.15); }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = b + j * (seg + 1) + i; this.quad(a, a + seg + 1, a + seg + 2, a + 1); }
    return this.pop();
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMat', new THREE.Uint8BufferAttribute(this.m.map((v) => Math.max(0, Math.min(255, Math.round(v * 255)))), 4, true));
    g.setIndex(this.ix); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
// set while building the distant version of a model: no bevels, coarse curves
Geo.lo = false;
