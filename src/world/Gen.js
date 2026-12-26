// Seeded level-building toolkit. Floors use it to carve rooms, place furniture so that
// it never blocks a route, hang lights, and hide things where they can be reached.
import { U, RNG, clamp } from '../core/util.js';
import { GridMap } from './GridMap.js';
import { PROPS } from './Props.js';

export class Gen {
  constructor(seed, w, h, ceil = 2.7) {
    this.seed = seed; this.rng = new RNG(seed); this.map = new GridMap(w, h, ceil);
    this.props = []; this.lights = []; this.doors = []; this.items = []; this.inter = []; this.signs = []; this.rooms = []; this.decals = []; this.hazards = []; this.spots = []; this.sounds = []; this.creatures = []; this.data = {};
    this.spawn = { x: 5, z: 5, yaw: 0 }; this.n = 0;
  }
  id(p) { return p + this.n++; }
  // ---- rooms ----
  // carve a rectangle in cells; o: ceil, wall, floor, top, name, border(walls around it), dark
  room(x, z, w, h, o = {}) {
    const id = this.rooms.length, m = this.map; const t = o.border || 0;
    if (t) { m.fill(x - t, z - t, w + 2 * t, h + 2 * t); if (o.seal) for (let j = z - t; j < z + h + t; j++) for (let i = x - t; i < x + w + t; i++) if (m.in(i, j)) m.resv[m.i(i, j)] = 1; }
    m.carve(x, z, w, h, { ...o, room: id });
    const r = { id, x, z, w, h, cx: (x + w / 2) * U, cz: (z + h / 2) * U, ...o }; this.rooms.push(r); return r;
  }
  overlaps(x, z, w, h, pad = 2) { return this.rooms.some((r) => x < r.x + r.w + pad && x + w > r.x - pad && z < r.z + r.h + pad && z + h > r.z - pad); }
  // opening through a wall of a room. side n/s/w/e, at: offset in cells along that side
  gap(r, side, at, width = 4, depth = 3, o = {}) {
    const m = this.map, v = side === 'n' || side === 's', x = v ? r.x + at : side === 'w' ? r.x - depth : r.x + r.w, z = v ? (side === 'n' ? r.z - depth : r.z + r.h) : r.z + at;
    for (let j = 0; j < (v ? depth : width); j++) for (let i = 0; i < (v ? width : depth); i++) { const X = x + i, Z = z + j; if (!m.in(X, Z)) continue; if (m.solid[m.i(X, Z)]) m.carve(X, Z, 1, 1, { ceil: o.ceil ?? r.ceil, wall: r.wall, floor: o.floor ?? r.floor, top: r.top, keep: true }); else m.keep[m.i(X, Z)] = 1; }
    return { x: (x + (v ? width : depth) / 2) * U, z: (z + (v ? depth : width) / 2) * U };
  }
  // hinged door in a one-cell wall. cx,cz: first cell; along: 'x' or 'z'
  door(cx, cz, along, o = {}) {
    const m = this.map, w = o.w || 4, h = o.h || 2.1, id = this.id('d'), idx = this.doors.length;
    for (let i = 0; i < w; i++) { const X = along === 'x' ? cx + i : cx, Z = along === 'x' ? cz : cz + i; const s = along === 'x' ? [X, Z + 1] : [X + 1, Z]; let ref = m.i(...s); if (m.solid[ref]) ref = along === 'x' ? m.i(X, Z - 1) : m.i(X - 1, Z); m.carve(X, Z, 1, 1, { ceil: h, wall: o.wall ?? m.wallM[ref], floor: o.floor ?? m.floorM[ref], top: o.top ?? m.ceilM[ref], keep: true }); m.doorAt[m.i(X, Z)] = idx; }
    for (let j = -4; j <= 4; j++) for (let i = 0; i < w; i++) { const X = along === 'x' ? cx + i : cx + j, Z = along === 'x' ? cz + j : cz + i; if (m.in(X, Z)) m.keep[m.i(X, Z)] = 1; }
    const d = { id, idx, along, w: w * U, h, x: (along === 'x' ? cx + w / 2 : cx + 0.5) * U, z: (along === 'x' ? cz + 0.5 : cz + w / 2) * U, style: 'office', open: 0, ...o }; d.w = w * U; this.doors.push(d); return d;
  }
  // ---- furniture ----
  cells(type, x, z, rot, pad = 0) {
    const s = PROPS[type].s, c = Math.abs(Math.cos(rot)), sn = Math.abs(Math.sin(rot)), hw = (s[0] * c + s[2] * sn) / 2 + pad, hd = (s[0] * sn + s[2] * c) / 2 + pad;
    return [Math.floor((x - hw + 0.02) / U), Math.floor((z - hd + 0.02) / U), Math.floor((x + hw - 0.02) / U), Math.floor((z + hd - 0.02) / U)];
  }
  free(type, x, z, rot, o = {}) {
    const m = this.map, [x0, z0, x1, z1] = this.cells(type, x, z, rot, o.pad || 0), R = m.at(x, z); if (R < 0) return false;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { if (!m.in(i, j)) return false; const k = m.i(i, j); if (m.solid[k] || m.obst[k] > 0 || (m.keep[k] && !o.force) || m.ceil[k] < PROPS[type].s[1] * 0.9) return false; }
    if (PROPS[type].solid && !o.force) return this.ringOk(x0, z0, x1, z1);
    return true;
  }
  // The walkable ring around a footprint must stay in one piece, so no route is ever cut.
  ringOk(x0, z0, x1, z1) {
    const m = this.map, g = 4, X0 = x0 - g, Z0 = z0 - g, W = x1 - x0 + 1 + 2 * g, H = z1 - z0 + 1 + 2 * g, a = new Uint8Array(W * H);
    const blocked = (i, j) => !m.in(i, j) || m.solid[m.i(i, j)] || m.obst[m.i(i, j)] > 0.35 || (i >= x0 && i <= x1 && j >= z0 && j <= z1);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let ok = 1; for (let q = -1; q <= 1 && ok; q++) for (let p = -1; p <= 1; p++) if (blocked(X0 + i + p, Z0 + j + q)) { ok = 0; break; } a[j * W + i] = ok; }
    let seen = false; const q = [];
    for (let s = 0; s < a.length; s++) { if (a[s] !== 1) continue; if (seen) return false; seen = true; q.push(s); a[s] = 2; while (q.length) { const c = q.pop(), x = c % W; if (x > 0 && a[c - 1] === 1) { a[c - 1] = 2; q.push(c - 1); } if (x < W - 1 && a[c + 1] === 1) { a[c + 1] = 2; q.push(c + 1); } if (c >= W && a[c - W] === 1) { a[c - W] = 2; q.push(c - W); } if (c + W < a.length && a[c + W] === 1) { a[c + W] = 2; q.push(c + W); } } }
    return seen;
  }
  prop(type, x, z, rot = 0, o = {}) {
    const d = PROPS[type]; if (!d) throw new Error('unknown prop ' + type); const v = o.v ?? this.rng.i(0, (d.v || 1) - 1);
    const p = { id: this.id('p'), type, x, y: o.y || 0, z, rot, v, scale: o.scale || 1, solid: o.solid ?? d.solid, ...o }; p.v = v; this.props.push(p);
    if (p.solid && !(p.y > 1.2)) { const [x0, z0, x1, z1] = this.cells(type, x, z, rot); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) if (this.map.in(i, j)) { const k = this.map.i(i, j); this.map.obst[k] = Math.max(this.map.obst[k], (d.s[1] + p.y) * p.scale); } }
    if (d.top && d.solid) this.spots.push({ x, y: (typeof d.top === 'number' ? d.top : d.s[1]) + p.y, z, rot, w: d.s[0], d: d.s[2], on: p });
    return p;
  }
  tryProp(type, x, z, rot = 0, o = {}) { return this.free(type, x, z, rot, o) ? this.prop(type, x, z, rot, o) : null; }
  // stand a prop against a wall. filter(run) limits which walls qualify
  wallProp(type, filter, o = {}) {
    const m = this.map, d = PROPS[type], runs = (this._runs ||= m.wallRuns()), need = Math.ceil(d.s[0] / U) + (o.margin ?? 1), list = filter ? runs.filter((r) => r.len >= need && filter(r)) : runs.filter((r) => r.len >= need); if (!list.length) return null;
    for (let t = 0; t < (o.tries || 14); t++) {
      const r = this.rng.pick(list), off = o.center ? r.len / 2 : this.rng.f(need / 2, r.len - need / 2), dep = d.s[2] / 2 + (o.gap ?? 0.02) + 0.015;
      const x = (r.nx ? (r.nx > 0 ? r.x : r.x + 1) : r.x + off) * U + r.nx * dep, z = (r.nz ? (r.nz > 0 ? r.z : r.z + 1) : r.z + off) * U + r.nz * dep, rot = Math.atan2(r.nx, r.nz);
      if (this.free(type, x, z, rot, o)) { const p = this.prop(type, x, z, rot, o); p.run = r; return p; }
    }
    return null;
  }
  // a fitting fixed on the wall at a height (no floor footprint)
  wallMount(type, filter, y, o = {}) {
    const runs = (this._runs ||= this.map.wallRuns()), need = Math.ceil((PROPS[type]?.s[0] || 0.6) / U) + (o.margin ?? 1), list = runs.filter((r) => r.len >= need && r.ceil > y + 0.3 && (!filter || filter(r))); if (!list.length) return null;
    for (let t = 0; t < 12; t++) {
      const r = this.rng.pick(list), off = o.center ? r.len / 2 : this.rng.f(need / 2, r.len - need / 2), g = o.gap ?? 0.012, x = (r.nx ? (r.nx > 0 ? r.x : r.x + 1) : r.x + off) * U + r.nx * g, z = (r.nz ? (r.nz > 0 ? r.z : r.z + 1) : r.z + off) * U + r.nz * g, k = this.map.at(x + r.nx * 0.2, z + r.nz * 0.2);
      if (k < 0 || this.map.obst[k] > y || this.taken?.some((q) => Math.hypot(q[0] - x, q[1] - z) < (o.sep ?? 0.9))) continue; (this.taken ||= []).push([x, z]); const rot = Math.atan2(r.nx, r.nz);
      return o.only ? { x, y, z, rot, run: r } : Object.assign(this.prop(type, x, z, rot, { ...o, y, solid: false }), { run: r });
    }
    return null;
  }
  light(x, z, o = {}) { const l = { id: this.id('l'), x, z, y: 2.6, color: [1, 0.86, 0.48], I: 1.15, radius: 9, w: 1.2, d: 0.6, on: true, flicker: 0, ...o }; this.lights.push(l); return l; }
  item(kind, x, y, z, o = {}) { const it = { id: this.id('i'), kind, x, y, z, rot: this.rng.f(6.28), ...o }; this.items.push(it); return it; }
  use(kind, x, y, z, o = {}) { const u = { id: this.id('u'), kind, x, y, z, r: 0.45, ...o }; this.inter.push(u); return u; }
  sign(o) { this.signs.push(o); return o; }
  // sign on a wall: returns its placement
  wallSign(filter, y, w, h, draw, o = {}) { const p = this.wallMount('_', filter, y, { only: true, margin: Math.ceil(w / U) + 1, gap: 0.006, ...o }); if (!p) return null; this.sign({ x: p.x, y: y + h / 2, z: p.z, ry: p.rot, w, h, draw, ...o }); return p; }
  stain(x, z, r, kind = 'wet', a = 1) { this.decals.push({ x, z, r, kind, a }); }

  // ---- finishing ----
  // distance field from the spawn, used to spread objectives fairly
  measure() { this.map.buildNav(); this.D = this.map.flood(this.spawn.x, this.spawn.z, true); this._runs = null; let mx = 0; for (const d of this.D) if (d > mx) mx = d; this.maxD = mx; return mx; }
  reach(x, z, pad = 5) { const k = this.map.nearestNav(x, z, pad, true); return k >= 0 && this.D[k] >= 0 ? this.D[k] : -1; }
  // n places far from each other. cand: [{x,z,...}]
  spread(cand, n, min = 0.15, from = []) {
    const c = cand.map((p) => ({ p, d: this.reach(p.x, p.z) })).filter((q) => q.d >= min * this.maxD), out = [...from]; const res = [];
    while (res.length < n && c.length) { let b = 0, bs = -1; c.forEach((q, i) => { let s = Math.min(q.d * U * 0.7, 60) + this.rng.f(6); for (const o of out) s = Math.min(s, Math.hypot(o.x - q.p.x, o.z - q.p.z) + this.rng.f(3)); if (s > bs) { bs = s; b = i; } }); const [q] = c.splice(b, 1); out.push(q.p); res.push(q.p); }
    return res;
  }
  floorSpots(n = 300, filter = null) {
    const m = this.map, out = []; for (let t = 0; t < n * 6 && out.length < n; t++) { const k = this.rng.i(0, m.n - 1); if (!m.nav[k] || m.low[k] || this.D[k] < 0 || m.doorAt[k] >= 0) continue; const p = { x: ((k % m.w) + 0.5) * U, z: (((k / m.w) | 0) + 0.5) * U, y: 0, k, room: m.room[k] }; if (!filter || filter(p)) out.push(p); } return out;
  }
  // resting places for items: table tops first, then the floor beside walls
  itemSpots(filter) { const a = this.spots.filter((s) => !s.used && this.reach(s.x, s.z) > 0 && (!filter || filter(s))).map((s) => { const a = this.rng.f(-s.w * 0.28, s.w * 0.28), b = this.rng.f(0, s.d * 0.22), c = Math.cos(s.rot), n = Math.sin(s.rot); return { x: s.x + a * c + b * n, z: s.z - a * n + b * c, y: s.y, src: s }; }); return a; }
  placeItems(kind, n, o = {}) {
    const res = []; let sp = this.itemSpots(o.filter); if (sp.length < n * 2) sp = sp.concat(this.floorSpots(60, o.filter)); const pick = o.spread ? this.spread(sp, n, o.min ?? 0.15, o.from) : this.rng.shuffle(sp).slice(0, n);
    for (const p of pick) { if (p.src) p.src.used = true; res.push(this.item(kind, p.x, p.y, p.z, typeof o.data === 'function' ? o.data(res.length) : o.data)); } return res;
  }
  // fill searchable furniture
  loot(table, chance = 0.6) { const r = this.rng; for (const p of this.props) { const s = PROPS[p.type].search; if (s && p.loot === undefined && this.reach(p.x, p.z, 6) > 0) p.loot = r.chance(chance) ? r.weighted(table) : ''; } }
  // crawl duct from a sealed room to the nearest open floor
  ventTo(r, sides = ['n', 's', 'w', 'e'], o = {}) {
    const m = this.map; let best = null;
    for (const s of sides) { const v = s === 'n' || s === 's', L = v ? r.w : r.h; for (let at = 1; at <= L - 5; at++) { let l = 1, ok = false; for (; l < (o.max || 40); l++) { let open = 0, bad = false; for (let i = 0; i < 4; i++) { const X = v ? r.x + at + i : s === 'w' ? r.x - l : r.x + r.w - 1 + l, Z = v ? (s === 'n' ? r.z - l : r.z + r.h - 1 + l) : r.z + at + i; if (!m.in(X, Z) || X < 2 || Z < 2 || X > m.w - 3 || Z > m.h - 3) { bad = true; break; } if (!m.solid[m.i(X, Z)]) { if (m.obst[m.i(X, Z)] > 0 || m.ceil[m.i(X, Z)] < 1.6) { bad = true; break; } open++; } } if (bad) break; if (open === 4) { if (o.reach) { const q = (d) => (v ? m.i(r.x + at + 2, s === 'n' ? r.z - l - d : r.z + r.h - 1 + l + d) : m.i(s === 'w' ? r.x - l - d : r.x + r.w - 1 + l + d, r.z + at + 2)); ok = [1, 2, 3].every((d) => m.nav[q(d)] && this.D[q(d)] >= 0); } else ok = true; break; } if (open) break; } const sc = Math.abs(l - (o.want || 4)) + this.rng.f(1.5); if (ok && l > 1 && (!best || sc < best.sc)) best = { s, at, l, sc, v }; } }
    if (!best) return null; const { s, at, l, v } = best, mk = (j) => (v ? [r.x + at, s === 'n' ? r.z - j : r.z + r.h - 1 + j, 4, 1] : [s === 'w' ? r.x - j : r.x + r.w - 1 + j, r.z + at, 1, 4]);
    for (let j = 1; j < l; j++) m.carve(...mk(j), { ceil: o.ceil ?? 1.05, wall: o.wall ?? r.wall, floor: o.floor ?? r.floor, top: o.top ?? r.top, keep: true });
    for (let j = l; j < l + 4; j++) { const [x, z, w, h] = mk(j); for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) if (m.in(x + a, z + b)) m.keep[m.i(x + a, z + b)] = 1; }
    const e = mk(l), dir = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[s]; const face = v ? { x: (e[0] + 2) * U, z: (s === 'n' ? e[1] + 1 : e[1]) * U } : { x: (s === 'w' ? e[0] + 1 : e[0]) * U, z: (e[1] + 2) * U };
    return { ...face, dir, rot: Math.atan2(dir[0], dir[1]), len: l };
  }
}
export { U, clamp };
