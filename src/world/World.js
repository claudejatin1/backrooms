// Turns a generated floor plan into something you can see: chunked architecture,
// trims, instanced furniture, doors, signs, floor wear, and visibility culling.
import * as THREE from 'three';
import { U, RNG, clamp, TAU, nextFrame } from '../core/util.js';
import { Geo, T } from '../render/Geo.js';
import { PROPS, propGeometry } from './Props.js';
import { Radiance } from './Radiance.js';
import { G } from '../render/Uniforms.js';

const CH = 32; // cells per chunk
class Quads {
  constructor() { this.p = []; this.n = []; this.i = []; }
  add(a, b, c, d, n) { const s = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) this.n.push(...n); this.i.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

export class World {
  constructor(gen, theme, kit) {
    this.gen = gen; this.map = gen.map; this.theme = theme; this.kit = kit; this.group = new THREE.Group(); this.chunks = new Map(); this.colliders = []; this.hash = new Map(); this.disposables = []; this.doors = gen.doors; this.t = 0;
    this.cw = Math.ceil(this.map.w / CH); this.chh = Math.ceil(this.map.h / CH); this.seen = new Float32Array(this.cw * this.chh).fill(-9);
  }
  async build(progress = () => {}) {
    const { kit, theme } = this, used = new Set();
    const mk = (l) => l.map((s) => { const set = kit.baker.get(s.tex, s.c, s.seed || 1); used.add(set); return kit.mats.arch(set, s); });
    this.mW = mk(theme.walls); this.mF = mk(theme.floors); this.mC = mk(theme.ceils); this.atlas = kit.baker.atlas(); used.add(this.atlas); kit.baker.prune(used);
    this.mP = kit.mats.prop(this.atlas); progress(0.25); await nextFrame();
    this._arch(); progress(0.4); await nextFrame();
    this._trims(); this._props(); progress(0.55); await nextFrame();
    this._decal(); this._signs(); this._doors(); progress(0.65); await nextFrame();
    this.rad = new Radiance(this.map); this.rad.renderer = kit.baker.r; let i = 0; for (const l of this.gen.lights) { this.rad.add(l); this.rad.set(l, l.on ? 1 : 0); if (++i % 24 === 0) { progress(0.65 + (0.33 * i) / this.gen.lights.length); await nextFrame(); } }
    this.rad.flush(); this.rad.bind(); this.applyTheme(); progress(1);
  }
  applyTheme() { const t = this.theme; G.uAmb.value.set(...(t.ambient || [0.012, 0.011, 0.009])); G.uBounce.value.set(...(t.bounce || [0.5, 0.45, 0.3])); G.uFogD.value = t.fog ?? 0.03; G.uFogC.value.set(...(t.fogColor || [1, 1, 1])); G.uGrime.value.set(t.grime ?? 1, t.dust ?? 1, t.runGloss ?? 0.6, t.wet ?? 0.5); G.uDecal.value = this.decalTex; G.uWater.value = t.water ?? -10; }

  // ---- architecture ----
  _chunk(cx, cz) { const k = cz * this.cw + cx; let c = this.chunks.get(k); if (!c) { c = { k, g: new THREE.Group(), q: {}, trim: null }; this.chunks.set(k, c); this.group.add(c.g); } return c; }
  _q(x, z, slot) { const c = this._chunk((x / CH) | 0, (z / CH) | 0); return (c.q[slot] ||= new Quads()); }
  _arch() {
    const m = this.map, w = m.w, h = m.h;
    for (const r of m.runs || m.wallRuns()) {
      let s = 0; while (s < r.len) {
        const x = r.nx ? r.x : r.x + s, z = r.nz ? r.z : r.z + s, a = r.nx ? z : x, e = Math.min(r.len - s, CH - (a % CH)), q = this._q(x, z, 'W' + r.m), H = r.ceil;
        if (r.nz) { const Z = (r.nz > 0 ? z : z + 1) * U, x0 = x * U, x1 = (x + e) * U; r.nz > 0 ? q.add([x0, 0, Z], [x1, 0, Z], [x1, H, Z], [x0, H, Z], [0, 0, 1]) : q.add([x1, 0, Z], [x0, 0, Z], [x0, H, Z], [x1, H, Z], [0, 0, -1]); }
        else { const X = (r.nx > 0 ? x : x + 1) * U, z0 = z * U, z1 = (z + e) * U; r.nx > 0 ? q.add([X, 0, z1], [X, 0, z0], [X, H, z0], [X, H, z1], [1, 0, 0]) : q.add([X, 0, z0], [X, 0, z1], [X, H, z1], [X, H, z0], [-1, 0, 0]); }
        s += e;
      }
    }
    // soffits between areas of different height
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let a = 1; a < (nx ? w : h) - 1; a++) {
      let s = -1, key = null; const L = nx ? h : w;
      for (let b = 1; b < L; b++) {
        const x = nx ? a : b, z = nx ? b : a, k = m.i(x, z), j = k - nx - nz * w, ok = b < L - 1 && !m.solid[k] && !m.solid[j] && m.ceil[k] > m.ceil[j] + 0.01, c = ok ? m.ceil[k] + ':' + m.ceil[j] + ':' + m.wallM[k] + ':' + ((b / CH) | 0) : null;
        if (s >= 0 && c !== key) { const X = nx ? a : s, Z = nx ? s : a, i = m.i(X, Z), lo = m.ceil[i - nx - nz * w], hi = m.ceil[i], q = this._q(X, Z, 'W' + m.wallM[i]), e = b - s;
          if (nz) { const P = (nz > 0 ? Z : Z + 1) * U, x0 = X * U, x1 = (X + e) * U; nz > 0 ? q.add([x0, lo, P], [x1, lo, P], [x1, hi, P], [x0, hi, P], [0, 0, 1]) : q.add([x1, lo, P], [x0, lo, P], [x0, hi, P], [x1, hi, P], [0, 0, -1]); }
          else { const P = (nx > 0 ? X : X + 1) * U, z0 = Z * U, z1 = (Z + e) * U; nx > 0 ? q.add([P, lo, z1], [P, lo, z0], [P, hi, z0], [P, hi, z1], [1, 0, 0]) : q.add([P, lo, z0], [P, lo, z1], [P, hi, z1], [P, hi, z0], [-1, 0, 0]); }
          s = -1; }
        if (s < 0 && c) { s = b; key = c; }
      }
    }
    // floors and ceilings as merged rectangles
    const rects = (get, emit) => { const done = new Uint8Array(m.n); for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { const k = m.i(x, z); if (done[k] || m.solid[k]) continue; const v = get(k), xe = Math.min(w, (((x / CH) | 0) + 1) * CH), ze = Math.min(h, (((z / CH) | 0) + 1) * CH); let a = x + 1; while (a < xe && !done[m.i(a, z)] && !m.solid[m.i(a, z)] && get(m.i(a, z)) === v) a++; let b = z + 1; for (; b < ze; b++) { let ok = true; for (let i = x; i < a; i++) { const j = m.i(i, b); if (done[j] || m.solid[j] || get(j) !== v) { ok = false; break; } } if (!ok) break; } for (let j = z; j < b; j++) done.fill(1, m.i(x, j), m.i(a - 1, j) + 1); emit(x, z, a, b, k); } };
    rects((k) => m.floorM[k], (x, z, a, b, k) => this._q(x, z, 'F' + m.floorM[k]).add([x * U, 0, b * U], [a * U, 0, b * U], [a * U, 0, z * U], [x * U, 0, z * U], [0, 1, 0]));
    rects((k) => m.ceilM[k] * 100 + m.ceil[k], (x, z, a, b, k) => { const y = m.ceil[k]; this._q(x, z, 'C' + m.ceilM[k]).add([x * U, y, z * U], [a * U, y, z * U], [a * U, y, b * U], [x * U, y, b * U], [0, -1, 0]); });
    for (const c of this.chunks.values()) { for (const s in c.q) { const mesh = new THREE.Mesh(c.q[s].build(), { W: this.mW, F: this.mF, C: this.mC }[s[0]][+s.slice(1)]); mesh.receiveShadow = true; mesh.castShadow = s[0] === 'W'; mesh.matrixAutoUpdate = false; c.g.add(mesh); } c.q = null; }
  }
  // baseboards, chair rails and cornices follow every wall
  _trims() {
    const t = this.theme.trims || [], m = this.map, by = new Map();
    for (const r of m.runs) { for (const d of t) {
      if (d.wall !== undefined && ![].concat(d.wall).includes(r.m)) continue; if (r.ceil < 1.8 && !d.low) continue; const y = d.top ? r.ceil - d.h : d.y || 0; if (y + d.h > r.ceil + 0.01) continue;
      let s = 0; while (s < r.len) { const x = r.nx ? r.x : r.x + s, z = r.nz ? r.z : r.z + s, a = r.nx ? z : x, e = Math.min(r.len - s, CH - (a % CH)), key = ((z / CH) | 0) * this.cw + ((x / CH) | 0); let g = by.get(key); if (!g) by.set(key, (g = new Geo()));
        g.mat(d.color, d.tile ?? T.WOOD, d.rough ?? 0.9, d.metal || 0); const tx = r.nz ? 1 : 0, tz = r.nx ? 1 : 0; const ext = (end) => { const q = end ? s + e : s - 1; if ((end && s + e < r.len) || (!end && s > 0)) return 0; const X = r.nx ? r.x : r.x + q, Z = r.nz ? r.z : r.z + q; return !m.isSolid(X, Z) && !m.isSolid(X - r.nx, Z - r.nz) ? d.d : 0; };
        const l0 = -ext(false), l1 = e * U + ext(true), ox = (r.nx > 0 ? r.x : r.nx < 0 ? r.x + 1 : x) * U, oz = (r.nz > 0 ? r.z : r.nz < 0 ? r.z + 1 : z) * U;
        const prof = d.prof || [[0, 0], [1, 0], [1, 0.62], [0.72, 0.78], [0.5, 0.86], [0.42, 1], [0, 1]]; const P = (l, q) => [ox + tx * l + r.nx * q[0] * d.d, y + q[1] * d.h, oz + tz * l + r.nz * q[0] * d.d]; const flip = (tx * r.nz - tz * r.nx) > 0;
        for (let i = 0; i < prof.length - 1; i++) { const a0 = prof[i], b0 = prof[i + 1], dq = (b0[1] - a0[1]) * d.h, dh = -(b0[0] - a0[0]) * d.d, L = Math.hypot(dq, dh) || 1, n = [(r.nx * dq) / L, dh / L, (r.nz * dq) / L]; const v = [P(l0, a0), P(l1, a0), P(l1, b0), P(l0, b0)].map((p) => g.vert(...p, ...n)); flip ? g.quad(...v) : g.quad(v[3], v[2], v[1], v[0]); }
        for (const [l, sg] of [[l0, -1], [l1, 1]]) { const v = prof.map((q) => g.vert(...P(l, q), tx * sg, 0, tz * sg)); for (let i = 1; i < v.length - 1; i++) (sg > 0) === flip ? g.tri(v[0], v[i], v[i + 1]) : g.tri(v[0], v[i + 1], v[i]); }
        s += e; } } }
    for (const [k, g] of by) { const mesh = new THREE.Mesh(g.build(), this.mP); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this._chunk(k % this.cw, (k / this.cw) | 0).g.add(mesh); }
  }
  // ---- furniture ----
  _props() {
    const groups = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), r = new RNG(this.gen.seed ^ 77);
    for (const p of this.gen.props) {
      const k = p.type + '#' + p.v; let g = groups.get(k); if (!g) groups.set(k, (g = { type: p.type, v: p.v, list: [] }));
      p.m = M.clone().compose(new THREE.Vector3(p.x, p.y, p.z), q.clone().setFromEuler(e.set(p.rx || 0, p.rot, p.rz || 0, 'YXZ')), new THREE.Vector3(p.scale, p.scale, p.scale)); p.seed = r.f(1); p.lit = p.lit ?? 1; p.chunk = clamp((p.z / (CH * U)) | 0, 0, this.chh - 1) * this.cw + clamp((p.x / (CH * U)) | 0, 0, this.cw - 1); p.set = g; g.list.push(p);
      if (p.solid) this._propCollider(p);
    }
    // every kind of object is one instanced draw close up and one simplified draw further away
    const mk = (g, lo) => { const geo = propGeometry(g.type, g.v, lo).clone(), n = g.list.length, seed = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('aSeed', seed); const im = new THREE.InstancedMesh(geo, this.mP, n); im.frustumCulled = false; im.receiveShadow = true; im.castShadow = !lo && g.size > 0.4 && !PROPS[g.type].wall; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; this.group.add(im); return { im, seed, n: 0 }; };
    this.sets = []; for (const g of groups.values()) { g.size = Math.hypot(...PROPS[g.type].s); g.near = mk(g, false); g.far = g.near.im.geometry.index.count > 900 ? mk(g, true) : null; this.sets.push(g); }
  }
  _propCollider(p) { const s = PROPS[p.type].s; p.col = this.addCollider({ x: p.x, z: p.z, hw: (s[0] / 2) * p.scale, hd: (s[2] / 2) * p.scale, rot: p.rot, y0: p.y, y1: p.y + s[1] * p.scale, prop: p, round: ['barrel', 'boiler', 'fountain', 'planter', 'clockColumn', 'deadPlant', 'trash'].includes(p.type) }); }
  addCollider(c) {
    c.cos = Math.cos(c.rot || 0); c.sin = Math.sin(c.rot || 0); c.on = true; const R = Math.hypot(c.hw, c.hd) + 0.4; c.cells = [];
    for (let z = Math.floor((c.z - R) / 1.5); z <= Math.floor((c.z + R) / 1.5); z++) for (let x = Math.floor((c.x - R) / 1.5); x <= Math.floor((c.x + R) / 1.5); x++) { const k = z * 4096 + x; let a = this.hash.get(k); if (!a) this.hash.set(k, (a = [])); a.push(c); c.cells.push(k); }
    this.colliders.push(c); return c;
  }
  near(x, z) { return this.hash.get(Math.floor(z / 1.5) * 4096 + Math.floor(x / 1.5)) || []; }
  moveProp(p, x, z, rot) { // used when a room rearranges itself while nobody is looking
    p.x = x; p.z = z; p.rot = rot; p.m.compose(new THREE.Vector3(x, p.y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx || 0, rot, p.rz || 0, 'YXZ')), new THREE.Vector3(p.scale, p.scale, p.scale)); if (p.col) { p.col.on = false; for (const k of p.col.cells) this.hash.set(k, this.hash.get(k).filter((c) => c !== p.col)); this._propCollider(p); } this.dirty = true;
  }
  hideProp(p) { p.hidden = true; if (p.col) p.col.on = false; this.dirty = true; }
  // ---- floor wear: contact shadows, damp, stains ----
  _decal() {
    const m = this.map, S = this.kit.q.decal || 1024, W = m.w * U, H = m.h * U, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: false }), sx = S / W, sz = S / H; g.fillStyle = 'rgb(255,0,0)'; g.fillRect(0, 0, S, S);
    const soft = (n, f) => { const k = document.createElement('canvas'); k.width = k.height = n; const x = k.getContext('2d'), d = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d.data.set(f((i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1), (j * n + i) * 4); x.putImageData(d, 0, 0); return k; };
    const st = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
    const sh = soft(48, (x, y) => { const v = (1 - st(0.55, 1, Math.abs(x))) * (1 - st(0.55, 1, Math.abs(y))); return [255 - v * 175, 255, 255, 255]; });
    const strip = soft(32, (x, y) => { const v = Math.exp(-(y + 1) * 2.4) * 0.6; return [255 - v * 255, 255, 255, 255]; });
    const rr = new RNG(9), blobs = [0, 1, 2, 3].map(() => { const a = [0, 1, 2, 3, 4].map(() => [rr.f(-0.4, 0.4), rr.f(-0.4, 0.4), rr.f(0.3, 0.6)]); return (ch) => soft(64, (x, y) => { let v = 0; for (const [p, q, r] of a) v = Math.max(v, 1 - Math.hypot(x - p, y - q) / r); v = st(0, 0.45, v) * (1 - st(0.8, 1, Math.hypot(x, y))); const o = [0, 0, 0, 255]; o[ch] = v * 255; return o; }); });
    const wet = blobs.map((b) => b(1)), blood = blobs.map((b) => b(2));
    g.globalCompositeOperation = 'multiply'; for (const r of m.runs) { if (r.ceil < 1.5) continue; g.save(); const x = (r.nx ? (r.nx > 0 ? r.x : r.x + 1) : r.x) * U * sx, z = (r.nz ? (r.nz > 0 ? r.z : r.z + 1) : r.z) * U * sz; g.translate(x, z); if (r.nz) g.scale(1, r.nz); else { g.transform(0, 1, r.nx, 0, 0, 0); } g.drawImage(strip, 2, 0, 28, 32, 0, 0, r.len * U * sx, 0.6 * sz); g.restore(); }
    for (const p of this.gen.props) { const d = PROPS[p.type]; if (p.y > 0.1 || d.wall || p.type === 'paperScatter') continue; g.save(); g.translate(p.x * sx, p.z * sz); g.rotate(-p.rot); const w = (d.s[0] * p.scale + 0.34) * sx, h = (d.s[2] * p.scale + 0.34) * sz; g.drawImage(sh, -w / 2, -h / 2, w, h); g.restore(); }
    g.globalCompositeOperation = 'lighter'; for (const d of this.gen.decals) { g.save(); g.globalAlpha = d.a; g.translate(d.x * sx, d.z * sz); g.rotate(d.x * 7.1); const w = d.r * 2 * sx; g.drawImage((d.kind === 'wet' ? wet : blood)[Math.floor(Math.abs(d.x * 13.7 + d.z * 5.1)) % 4], -w / 2, -w / 2, w, w * (0.7 + 0.3 * Math.sin(d.z * 9))); g.restore(); }
    const t = (this.decalTex = new THREE.CanvasTexture(c)); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; this.disposables.push(t);
  }
  // ---- printed and hand-written things ----
  _signs() {
    const S = this.gen.signs; if (!S.length) return; const size = this.kit.q.sign || 1024, c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); let ppm = size / 7; const lay = () => { let x = 2, y = 2, row = 0; for (const s of S) { const w = Math.min(size - 4, Math.ceil(s.w * ppm * (s.res || 1))), h = Math.min(size - 4, Math.ceil(s.h * ppm * (s.res || 1))); if (x + w + 2 > size) { x = 2; y += row + 4; row = 0; } if (y + h + 2 > size) return false; s.r = [x, y, w, h]; x += w + 4; row = Math.max(row, h); } return true; }; while (!lay()) ppm *= 0.88;
    const P = [], N = [], UV = [], I = [], P2 = [], N2 = [], UV2 = [], I2 = [];
    for (const s of S) { const [x, y, w, h] = s.r; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.scale(w / (s.w * 1000), h / (s.h * 1000)); s.draw(g, s.w * 1000, s.h * 1000); g.restore();
      const [p, n, uv, ix] = s.glow ? [P2, N2, UV2, I2] : [P, N, UV, I], b = p.length / 3, cs = Math.cos(s.ry), sn = Math.sin(s.ry); for (const [a, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = (a * s.w) / 2, ly = (q * s.h) / 2; if (s.flat) { p.push(s.x + lx * cs + ly * sn, s.y, s.z - lx * sn + ly * cs); n.push(0, 1, 0); } else { p.push(s.x + lx * cs, s.y + ly, s.z - lx * sn); n.push(sn, 0, cs); } uv.push((x + ((a + 1) / 2) * w) / size, 1 - (y + ((s.flat ? q + 1 : 1 - q) / 2) * h) / size); } s.flat ? ix.push(b, b + 3, b + 2, b, b + 2, b + 1) : ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.disposables.push(t);
    for (const [p, n, uv, ix, em] of [[P, N, UV, I, 0], [P2, N2, UV2, I2, 0.45]]) { if (!ix.length) continue; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); const mat = this.kit.mats.sign(t, { em }); const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.renderOrder = 2; this.group.add(mesh); (this.signMats ||= []).push(mat); if (em) this.glowSign = mat; }
  }
  // ---- doors ----
  _doors() {
    const frame = new Geo(); this.doorGroup = new THREE.Group(); this.group.add(this.doorGroup);
    for (const d of this.doors) {
      const st = DOORS[d.style] || DOORS.office, w = d.w - 0.1, h = d.h - 0.05; if (!st.noFrame) { frame.push(d.x, 0, d.z, 0, d.along === 'x' ? 0 : Math.PI / 2, 0).mat(st.frame, st.ft ?? T.WOOD, 0.8); for (const s of [-1, 1]) frame.box(s * (d.w / 2 - 0.02), 0, 0, 0.06, d.h, U + 0.05, 0.008); frame.box(0, d.h - 0.05, 0, d.w, 0.05, U + 0.05, 0.008); for (const s of [-1, 1]) { for (const e of [-1, 1]) frame.box(e * (d.w / 2 + 0.03), 0, s * (U / 2 + 0.012), 0.09, d.h + 0.07, 0.024, 0.008); frame.box(0, d.h - 0.01, s * (U / 2 + 0.012), d.w + 0.1, 0.085, 0.024, 0.008); } frame.pop(); }
      const g = new Geo(); st.leaf(g, w, h, d); const mesh = new THREE.Mesh(g.build(), this.mP); mesh.castShadow = mesh.receiveShadow = true; d.pivot = new THREE.Group(); d.pivot.add(mesh); mesh.position.x = w / 2; d.pivot.position.set(d.along === 'x' ? d.x - w / 2 : d.x, 0, d.along === 'x' ? d.z : d.z + w / 2); d.base = d.along === 'x' ? 0 : Math.PI / 2; d.pivot.rotation.y = d.base; d.sw = 1; d.a = 0; d.st = st; this.doorGroup.add(d.pivot);
      d.col = this.addCollider({ x: d.x, z: d.z, hw: d.along === 'x' ? d.w / 2 : 0.05, hd: d.along === 'x' ? 0.05 : d.w / 2, rot: 0, y0: 0, y1: d.h, door: d }); if (d.open) { d.a = d.open; this._setDoor(d); }
    }
    if (frame.p.length) { const m = new THREE.Mesh(frame.build(), this.mP); m.castShadow = m.receiveShadow = true; this.group.add(m); }
  }
  _setDoor(d) { if (d.st.slide) d.pivot.position[d.along === 'x' ? 'x' : 'z'] = (d.along === 'x' ? d.x - (d.w - 0.1) / 2 : d.z + (d.w - 0.1) / 2) + (d.along === 'x' ? -1 : 1) * d.a * d.w * 0.96; else if (d.st.lift) d.pivot.position.y = d.a * (d.h - 0.02); else d.pivot.rotation.y = d.base + d.sw * d.a * 1.75; d.col.on = d.a < 0.25; }
  doorClosed = (i) => this.doors[i].a < 0.35 && !this.doors[i].st.see;

  // ---- per frame ----
  setLight(l, v) { this.rad.set(l, v); if (l.fix) { l.fix.lit = v; this.dirty = true; } }
  // Marks chunks reached by rays from the camera so hidden rooms are never drawn.
  cull(cam, t) {
    this.t = t; const m = this.map, p = cam.position, n = this.kit.q.rays || 140, seen = this.seen, far = this.kit.q.far || 60, off = (this._ro = ((this._ro || 0) + 0.618) % 1);
    const px = clamp(p.x, U, (m.w - 1) * U), pz = clamp(p.z, U, (m.h - 1) * U);
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * TAU, dx = Math.cos(a), dz = Math.sin(a); let x = Math.floor(px / U), z = Math.floor(pz / U); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = Math.abs(U / dx), iz = Math.abs(U / dz); let tx = (dx > 0 ? (x + 1) * U - px : px - x * U) / Math.abs(dx), tz = (dz > 0 ? (z + 1) * U - pz : pz - z * U) / Math.abs(dz), last = -1;
      for (let g = 0; g < 400; g++) { const c = ((z / CH) | 0) * this.cw + ((x / CH) | 0); if (c !== last) { seen[c] = t; last = c; } if (tx < tz) { if (tx > far) break; tx += ix; x += sx; } else { if (tz > far) break; tz += iz; z += sz; } if (x < 0 || z < 0 || x >= m.w || z >= m.h) break; if (m.solid[z * m.w + x]) { seen[((z / CH) | 0) * this.cw + ((x / CH) | 0)] = t; break; } }
    }
    let sig = 0; for (const [k, c] of this.chunks) { const v = t - seen[k] < 1.2; if (v !== c.g.visible) { c.g.visible = v; this.dirty = true; } }
    this._pc = (this._pc || 0) - 1; const cell = Math.floor(px / 2) * 999 + Math.floor(pz / 2) + Math.floor(Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10]) * 5) * 1e6; if (cell !== this._cell) { this._cell = cell; this.dirty = true; }
    if (this.dirty) this._compact(cam);
  }
  _compact(cam) {
    this.dirty = false; const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1, X = cam.position.x, Z = cam.position.z, k = (this.kit.q.propDist || 26);
    const lod = this.kit.q.lod || 12; for (const g of this.sets) { const N = g.near, F = g.far; N.n = 0; if (F) F.n = 0; const max = Math.min(this.kit.q.far, 6 + g.size * k), sw = lod * clamp(g.size * 0.7, 0.45, 1.6); for (const p of g.list) { if (p.hidden || this.t - this.seen[p.chunk] > 1.2) continue; const dx = p.x - X, dz = p.z - Z, d = Math.hypot(dx, dz); if (d > max) continue; if (d > 5 + g.size && (dx * fx + dz * fz) / fl < d * 0.18 - g.size) continue; const o = F && d > sw ? F : N, n = o.n++; p.m.toArray(o.im.instanceMatrix.array, n * 16); o.seed.array[n * 2] = p.seed; o.seed.array[n * 2 + 1] = p.lit; }
      for (const o of F ? [N, F] : [N]) { o.im.count = o.n; o.im.visible = o.n > 0; if (o.n) { o.im.instanceMatrix.needsUpdate = true; o.seed.needsUpdate = true; } } }
  }
  dispose() { this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); }); [...this.mW, ...this.mF, ...this.mC, this.mP, ...(this.signMats || [])].forEach((m) => m.dispose()); this.disposables.forEach((d) => d.dispose()); this.rad?.dispose(); this.group.removeFromParent(); }
}

const knob = (g, w, y = 0.98, c = '#8f7c4a') => { for (const s of [-1, 1]) g.mat(c, T.METAL, 0.7, 0.9).push(w / 2 - 0.08, y, s * 0.02, (s * Math.PI) / 2, 0, 0).cyl(0, 0, 0, 0.032, 0.008, 16).cyl(0, 0, 0, 0.011, 0.05, 10).sphere(0, 0.062, 0, 0.028, 12, 0.8).pop(); };
export const DOORS = {
  office: { frame: '#5c4322', sound: 'wood', leaf: (g, w, h) => { g.mat('#7a5a30', T.WOOD, 0.75).box(0, 0.01, 0, w, h, 0.045, 0.004); for (const s of [-1, 1]) for (const [y, H] of [[0.18, 0.72], [1.06, 0.84]]) g.mat('#6d4f29', T.WOOD, 0.75).box(0, y, s * 0.022, w - 0.3, H, 0.012, 0.01); knob(g, w); } },
  glass: { frame: '#3b3d3e', ft: T.METAL, sound: 'wood', leaf: (g, w, h) => { g.mat('#5a5046', T.WOOD, 0.7).box(0, 0.01, 0, w, h, 0.045, 0.004); for (const s of [-1, 1]) g.mat('#20292a', T.GLASS, 1).box(0.12, 1.0, s * 0.02, 0.22, 0.85, 0.012, 0.003).mat('#b9b4a4', T.PAPER).box(-0.2, 1.5, s * 0.024, 0.3, 0.09, 0.004, 0.001); knob(g, w, 0.98, '#8a8880'); } },
  metal: { frame: '#3f3d38', ft: T.PAINT, sound: 'metal', leaf: (g, w, h, d) => { g.mat(d.color || '#4b5250', T.PAINT).box(0, 0.01, 0, w, h, 0.055, 0.006); for (const s of [-1, 1]) { g.mat(d.color || '#4b5250', T.PAINT).box(0, 0.14, s * 0.028, w - 0.2, 0.75, 0.01, 0.006).box(0, 1.2, s * 0.028, w - 0.2, 0.7, 0.01, 0.006); g.mat('#77746a', T.METAL, 0.8, 0.9).box(0, 1.0, s * 0.055, w - 0.16, 0.05, 0.04, 0.01); g.mat('#a5861c', T.PAPER).box(0, 0.03, s * 0.03, w - 0.06, 0.09, 0.004, 0.001); } } },
  blast: { frame: '#5b4f22', ft: T.PAINT, sound: 'heavy', lift: true, leaf: (g, w, h) => { g.mat('#41474a', T.RUST).box(0, 0, 0, w + 0.06, h, 0.1, 0.01); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.mat(i % 2 ? '#8a6d16' : '#1d1c1a', T.PAINT).box(0, 0.04 + i * 0.09, s * 0.05, w, 0.09, 0.012, 0.002); for (const s of [-1, 1]) for (const y of [0.75, 1.3, 1.8]) g.mat('#4e5558', T.RUST).box(0, y, s * 0.06, w, 0.12, 0.05, 0.012); } },
  hotel: { frame: '#3a2110', sound: 'wood', leaf: (g, w, h) => { g.mat('#4a2a14', T.WOOD, 0.6).box(0, 0.01, 0, w, h, 0.05, 0.004); for (const s of [-1, 1]) { for (const x of [-1, 1]) for (const [y, H] of [[0.16, 0.6], [0.9, 0.98]]) g.mat('#54311a', T.WOOD, 0.6).box(x * w * 0.225, y, s * 0.024, w * 0.34, H, 0.014, 0.012); g.mat('#a08038', T.METAL, 0.7, 0.9).box(0, 1.66, s * 0.034, 0.12, 0.07, 0.008, 0.003).sphere(0, 1.52, s * 0.028, 0.012, 8); } knob(g, w, 0.98, '#a08038'); } },
  secret: { noFrame: true, sound: 'stone', slide: true, leaf: (g, w, h, d) => { g.mat(d.color || '#a98f3f', T.STONE, 0.95).box(0, 0, 0, w + 0.12, h + 0.02, 0.27, 0.004); } },
  bars: { frame: '#2f2e2b', ft: T.RUST, sound: 'metal', see: true, leaf: (g, w, h) => { g.mat('#4d4a43', T.RUST); for (let i = 0; i < 8; i++) g.cyl(-w / 2 + 0.05 + (i * (w - 0.1)) / 7, 0.02, 0, 0.013, h - 0.03, 8); for (const y of [0.05, 1, h - 0.1]) g.box(0, y, 0, w, 0.05, 0.03, 0.004); } },
  shutter: { frame: '#43413b', ft: T.METAL, sound: 'shutter', lift: true, leaf: (g, w, h) => { for (let i = 0; i < Math.floor(h / 0.09); i++) g.mat('#6f6d66', T.METAL, 1.3, 0.6).box(0, i * 0.09, 0, w + 0.06, 0.086, 0.03, 0.012); g.mat('#4b4943', T.METAL, 1, 0.7).box(0, 0, 0, w + 0.06, 0.07, 0.05, 0.01); } }
};
