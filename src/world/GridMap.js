// The fine occupancy grid that everything shares: geometry, collision,
// pathfinding, line of sight, sound occlusion and baked light.
import { U, clamp } from '../core/util.js';

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

export class GridMap {
  constructor(w, h, ceil = 2.7) {
    this.w = w; this.h = h; this.n = w * h;
    this.solid = new Uint8Array(this.n).fill(1);
    this.ceil = new Float32Array(this.n).fill(ceil);
    this.wallM = new Uint8Array(this.n);   // material slot of walls facing this open cell
    this.floorM = new Uint8Array(this.n);
    this.ceilM = new Uint8Array(this.n);
    this.room = new Int16Array(this.n).fill(-1);
    this.obst = new Float32Array(this.n);  // height of furniture in the cell
    this.keep = new Uint8Array(this.n);    // keep-clear cells (doorways, paths)
    this.doorAt = new Int16Array(this.n).fill(-1);
    this.dark = new Uint8Array(this.n);    // 1: no ceiling lights here
    this.resv = new Uint8Array(this.n);    // reserved for rooms that must stay sealed
    this.nav = null;
  }
  i(x, z) { return z * this.w + x; }
  in(x, z) { return x >= 0 && z >= 0 && x < this.w && z < this.h; }
  cx(wx) { return Math.floor(wx / U); }
  at(wx, wz) { const x = this.cx(wx), z = this.cx(wz); return this.in(x, z) ? z * this.w + x : -1; }
  isSolid(x, z) { return !this.in(x, z) || this.solid[z * this.w + x] === 1; }
  ceilAt(wx, wz) { const i = this.at(wx, wz); return i < 0 || this.solid[i] ? 0 : this.ceil[i]; }
  roomAt(wx, wz) { const i = this.at(wx, wz); return i < 0 ? -1 : this.room[i]; }

  carve(x, z, w, h, o = {}) {
    for (let j = z; j < z + h; j++) for (let i = x; i < x + w; i++) {
      if (i < 1 || j < 1 || i >= this.w - 1 || j >= this.h - 1) continue;
      const k = this.i(i, j);
      this.solid[k] = 0;
      if (o.ceil !== undefined) this.ceil[k] = o.ceil;
      if (o.wall !== undefined) this.wallM[k] = o.wall;
      if (o.floor !== undefined) this.floorM[k] = o.floor;
      if (o.top !== undefined) this.ceilM[k] = o.top;
      if (o.room !== undefined) this.room[k] = o.room;
      if (o.keep) this.keep[k] = 1;
      if (o.dark) this.dark[k] = 1;
    }
  }
  fill(x, z, w, h) {
    for (let j = z; j < z + h; j++) for (let i = x; i < x + w; i++) if (this.in(i, j)) this.solid[this.i(i, j)] = 1;
  }

  // Labels 4-connected open regions. pass(k) decides which cells count as open.
  regions(pass = (k) => !this.solid[k]) {
    const lab = new Int32Array(this.n).fill(-1), sizes = [], q = new Int32Array(this.n);
    for (let s = 0; s < this.n; s++) {
      if (lab[s] >= 0 || !pass(s)) continue;
      const id = sizes.length; let a = 0, b = 0; q[b++] = s; lab[s] = id;
      while (a < b) {
        const c = q[a++], x = c % this.w;
        if (x + 1 < this.w && lab[c + 1] < 0 && pass(c + 1)) { lab[c + 1] = id; q[b++] = c + 1; }
        if (x > 0 && lab[c - 1] < 0 && pass(c - 1)) { lab[c - 1] = id; q[b++] = c - 1; }
        if (c + this.w < this.n && lab[c + this.w] < 0 && pass(c + this.w)) { lab[c + this.w] = id; q[b++] = c + this.w; }
        if (c >= this.w && lab[c - this.w] < 0 && pass(c - this.w)) { lab[c - this.w] = id; q[b++] = c - this.w; }
      }
      sizes.push(b);
    }
    return { lab, sizes };
  }

  // Opens gaps until a person can walk from every part of the floor plan to every other.
  connect(rng, width = 5, opts = {}) {
    const clear = new Uint8Array(this.n), w = this.w, skip = new Set();
    for (let guard = 0; guard < 160; guard++) {
      for (let z = 1; z < this.h - 1; z++) for (let x = 1; x < w - 1; x++) { const k = z * w + x; clear[k] = !this.solid[k] && !this.solid[k - 1] && !this.solid[k + 1] && !this.solid[k - w] && !this.solid[k + w] && !this.solid[k - w - 1] && !this.solid[k - w + 1] && !this.solid[k + w - 1] && !this.solid[k + w + 1] ? 1 : 0; }
      const { lab, sizes } = this.regions((k) => clear[k] === 1), first = new Int32Array(sizes.length).fill(-1);
      let big = 0; sizes.forEach((s, i) => { if (s > sizes[big]) big = i; });
      for (let k = 0; k < this.n; k++) if (lab[k] >= 0 && first[lab[k]] < 0) first[lab[k]] = k;
      const small = sizes.findIndex((s, i) => i !== big && s >= 12 && !skip.has(first[i])); if (small < 0) return;
      let best = null;
      for (let k = 0; k < this.n; k++) {
        if (lab[k] !== small) continue; const x = k % w, z = (k / w) | 0;
        for (let d = 0; d < 4; d++) { let l = 1;
          for (; l < 60; l++) { const X = x + DX[d] * l, Z = z + DZ[d] * l; if (X < 3 || Z < 3 || X >= w - 3 || Z >= this.h - 3 || this.resv[Z * w + X]) { l = 99; break; } const L = lab[Z * w + X]; if (L === small) { l = 99; break; } if (L >= 0) break; }
          if (l < 60) { const c = l + rng.next() * 3 + (lab[(z + DZ[d] * l) * w + x + DX[d] * l] === big ? 0 : 1.5); if (!best || c < best.c) best = { c, l, x, z, d, k }; } }
      }
      if (!best) { skip.add(first[small]); continue; }
      const h = width >> 1, k = best.k;
      const o = { wall: this.wallM[k], floor: this.floorM[k], top: this.ceilM[k], ceil: opts.ceil ?? this.ceil[k], keep: true };
      for (let l = 0; l <= best.l; l++) {
        const X = best.x + DX[best.d] * l, Z = best.z + DZ[best.d] * l;
        for (let s = -h; s < width - h; s++) {
          const a = DX[best.d] ? X : X + s, b = DX[best.d] ? Z + s : Z;
          if (this.in(a, b) && this.resv[this.i(a, b)]) continue; if (this.isSolid(a, b)) this.carve(a, b, 1, 1, o); else if (this.in(a, b)) this.keep[this.i(a, b)] = 1;
        }
      }
    }
  }

  // Straight stretches of wall, for trims and for standing furniture against.
  wallRuns() {
    const R = [], w = this.w, h = this.h;
    const scan = (outer, inner, get, nx, nz) => {
      for (let a = 1; a < outer - 1; a++) { let s = -1, key = 0;
        for (let b = 1; b < inner; b++) { const [x, z] = get(a, b), k = this.i(x, z), open = b < inner - 1 && !this.solid[k] && this.solid[this.i(x - nx, z - nz)], c = open ? this.wallM[k] * 1000 + Math.round(this.ceil[k] * 100) : -1;
          if (s >= 0 && c !== key) { const [X, Z] = get(a, s); R.push({ x: X, z: Z, len: b - s, nx, nz, m: this.wallM[this.i(X, Z)], ceil: this.ceil[this.i(X, Z)], room: this.room[this.i(X, Z)] }); s = -1; }
          if (s < 0 && open) { s = b; key = c; } } } };
    scan(h, w, (a, b) => [b, a], 0, 1); scan(h, w, (a, b) => [b, a], 0, -1); scan(w, h, (a, b) => [a, b], 1, 0); scan(w, h, (a, b) => [a, b], -1, 0);
    return (this.runs = R);
  }

  // Walkable = a body of radius ~0.3 m fits. crawl spaces stay walkable for the player only.
  buildNav() {
    const nav = (this.nav = new Uint8Array(this.n)), low = (this.low = new Uint8Array(this.n));
    for (let z = 1; z < this.h - 1; z++) for (let x = 1; x < this.w - 1; x++) {
      const k = this.i(x, z); let ok = 1;
      for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1; b++) {
        const j = k + a * this.w + b;
        if (this.solid[j] || this.obst[j] > 0.35) { ok = 0; break; }
      }
      if (ok) { nav[k] = 1; if (this.ceil[k] < 1.7) low[k] = 1; }
    }
    // penalty near walls keeps creatures from scraping along them
    this.cost = new Float32Array(this.n).fill(1);
    for (let z = 2; z < this.h - 2; z++) for (let x = 2; x < this.w - 2; x++) {
      const k = this.i(x, z); if (!nav[k]) continue;
      if (!nav[k + 1] || !nav[k - 1] || !nav[k + this.w] || !nav[k - this.w]) this.cost[k] = 2.2;
      else if (!nav[k + 2] || !nav[k - 2] || !nav[k + 2 * this.w] || !nav[k - 2 * this.w]) this.cost[k] = 1.4;
    }
    this._g = new Float32Array(this.n); this._from = new Int32Array(this.n); this._st = new Uint32Array(this.n); this._gen = 0;
  }

  nearestNav(wx, wz, max = 14, allowLow = false) {
    const x0 = clamp(this.cx(wx), 0, this.w - 1), z0 = clamp(this.cx(wz), 0, this.h - 1);
    let best = -1, bd = 1e9;
    for (let r = 0; r <= max; r++) {
      for (let z = z0 - r; z <= z0 + r; z++) for (let x = x0 - r; x <= x0 + r; x++) {
        if (Math.max(Math.abs(x - x0), Math.abs(z - z0)) !== r || !this.in(x, z)) continue;
        const k = this.i(x, z);
        if (this.nav[k] && (allowLow || !this.low[k])) { const d = (x - x0) ** 2 + (z - z0) ** 2; if (d < bd) { bd = d; best = k; } }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  // A* with a binary heap; returns smoothed world-space waypoints or null.
  path(ax, az, bx, bz, o = {}) {
    const s = this.nearestNav(ax, az, 14, o.low), t = this.nearestNav(bx, bz, 14, o.low);
    if (s < 0 || t < 0) return null;
    const gen = ++this._gen, g = this._g, st = this._st, from = this._from, w = this.w, tx = t % w, tz = (t / w) | 0;
    const heapK = [s], heapF = [0]; g[s] = 0; st[s] = gen; from[s] = -1;
    const push = (k, f) => { let i = heapK.length; heapK.push(k); heapF.push(f); while (i > 0) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapK[i] = heapK[p]; heapF[i] = heapF[p]; i = p; } heapK[i] = k; heapF[i] = f; };
    const pop = () => { const r = heapK[0], k = heapK.pop(), f = heapF.pop(), n = heapK.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapK[i] = heapK[c]; heapF[i] = heapF[c]; i = c; } heapK[i] = k; heapF[i] = f; } return r; };
    let found = false, it = 0; const lim = o.limit || 60000;
    while (heapK.length && it++ < lim) {
      const c = pop(); if (c === t) { found = true; break; }
      const x = c % w, z = (c / w) | 0;
      for (let d = 0; d < 8; d++) {
        const X = x + DX[d], Z = z + DZ[d], k = Z * w + X;
        if (!this.nav[k] || (this.low[k] && !o.low)) continue;
        if (this.doorAt[k] >= 0 && o.doorBlocked && o.doorBlocked(this.doorAt[k])) continue;
        if (d > 3 && (!this.nav[z * w + X] || !this.nav[Z * w + x])) continue;
        const ng = g[c] + (d > 3 ? 1.414 : 1) * this.cost[k];
        if (st[k] === gen && ng >= g[k]) continue;
        st[k] = gen; g[k] = ng; from[k] = c;
        push(k, ng + Math.hypot(X - tx, Z - tz));
      }
    }
    if (!found) return null;
    const cells = []; for (let c = t; c >= 0; c = from[c]) cells.push(c); cells.reverse();
    const out = []; let i = 0;
    while (i < cells.length - 1) { // string pulling
      let j = Math.min(cells.length - 1, i + 26);
      while (j > i + 1 && !this.walkLine(cells[i], cells[j], o.low)) j--;
      out.push({ x: ((cells[j] % w) + 0.5) * U, z: (((cells[j] / w) | 0) + 0.5) * U, k: cells[j] }); i = j;
    }
    out.len = g[t] * U;
    return out;
  }
  walkLine(a, b, low) {
    const x0 = a % this.w, z0 = (a / this.w) | 0, x1 = b % this.w, z1 = (b / this.w) | 0, n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 2;
    for (let i = 1; i < n; i++) { const k = Math.round(z0 + ((z1 - z0) * i) / n) * this.w + Math.round(x0 + ((x1 - x0) * i) / n); if (!this.nav[k] || (this.low[k] && !low) || this.doorAt[k] >= 0) return false; }
    return true;
  }

  // Grid ray. Returns distance to the first blocker (or max). y0,y1: heights along the ray.
  ray(ax, az, bx, bz, y0 = 9, y1 = 9, doorClosed = null) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1e-4) return L;
    let x = Math.floor(ax / U), z = Math.floor(az / U);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = Math.abs(U / dx), iz = Math.abs(U / dz);
    let tx = dx ? ((dx > 0 ? (x + 1) * U - ax : ax - x * U) / Math.abs(dx)) : 9, tz = dz ? ((dz > 0 ? (z + 1) * U - az : az - z * U) / Math.abs(dz)) : 9, t = 0;
    for (let g = 0; g < 900; g++) {
      if (!this.in(x, z)) return t * L;
      const k = z * this.w + x;
      if (this.solid[k]) return t * L;
      if (t > 0 && this.obst[k] > y0 + (y1 - y0) * t) return t * L;
      if (doorClosed && this.doorAt[k] >= 0 && doorClosed(this.doorAt[k])) return t * L;
      if (tx < tz) { t = tx; tx += ix; x += sx; } else { t = tz; tz += iz; z += sz; }
      if (t >= 1) return L;
    }
    return L;
  }
  los(ax, az, bx, bz, y0 = 9, y1 = 9, dc = null) { return this.ray(ax, az, bx, bz, y0, y1, dc) >= Math.hypot(bx - ax, bz - az) - 0.02; }

  // Flood distance (in cells) from a world point through walkable cells.
  flood(wx, wz, low = true) {
    const D = new Int32Array(this.n).fill(-1), q = new Int32Array(this.n), s = this.nearestNav(wx, wz, 14, true);
    if (s < 0) return D; let a = 0, b = 0; q[b++] = s; D[s] = 0;
    while (a < b) { const c = q[a++]; for (const o of [1, -1, this.w, -this.w]) { const k = c + o; if (D[k] < 0 && this.nav[k] && (low || !this.low[k])) { D[k] = D[c] + 1; q[b++] = k; } } }
    return D;
  }
}
