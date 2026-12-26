// Owns living creatures: model cache, spawning out of sight, noise delivery, fear level.
import * as THREE from 'three';
import { U, clamp } from '../core/util.js';
import { G } from '../render/Uniforms.js';
import { sculpt, rig } from './Sculpt.js';
import * as M from './models.js';
import { Vigil } from './Vigil.js'; import { Hark } from './Hark.js'; import { Tenant } from './Tenant.js'; import { Concierge } from './Concierge.js'; import { Unlisted, unlistedMaterial } from './Unlisted.js'; import { Wake } from './Wake.js';
const KIND = { vigil: [Vigil, M.VIGIL], hark: [Hark, M.HARK], tenant: [Tenant, M.TENANT], concierge: [Concierge, M.CONCIERGE], unlisted: [Unlisted, M.UNLISTED], wake: [Wake, M.WAKE] };
const geo = new Map();
export class EntityManager {
  constructor(g) { this.g = g; this.list = []; this.fear = 0; this.glitch = 0; this.queue = []; }
  model(kind) { const k = kind + '@' + this.g.q.sdf; if (!geo.has(k)) { const s = KIND[kind][1](); geo.set(k, { spec: s, geo: sculpt(s, this.g.q.sdf) }); } return geo.get(k); }
  prepare(level) { this.clear(); this.mat = this.g.kit.mats.prop(this.g.world.atlas, { skin: 1, ns: 1.4 }); this.umat ||= unlistedMaterial(G.uTime); this.queue = []; for (const c of level.creatures || []) for (let i = 0; i < (this.g.diff.name === 'hard' ? c.n + (c.kind === 'vigil' ? 0 : 1) : c.n); i++) this.queue.push({ kind: c.kind, t: (c.delay + i * (c.gap || 70)) * this.g.diff.delay }); for (const k of new Set(this.queue.map((q) => q.kind))) this.model(k); this.model('unlisted'); }
  clear() { for (const e of this.list) e.vanish(); this.list = []; this.fear = 0; this.glitch = 0; }
  create(kind, x, z, yaw = 0) { const { spec, geo } = this.model(kind), m = rig(spec, geo, kind === 'unlisted' ? this.umat : this.mat), e = new KIND[kind][0](this.g, { ...m, spec }); this.g.world.group.add(e.root); e.place(x, z, yaw); this.list.push(e); return e; }
  // open cell anywhere (cached list)
  randomCell() { const m = this.g.map; if (this._m !== m) { this._m = m; this.cells = []; const D = this.g.gen.D; for (let k = 0; k < m.n; k++) if (m.nav[k] && !m.low[k] && D[k] >= 0 && m.doorAt[k] < 0) this.cells.push(k); } return this.cells.length ? this.cells[Math.floor(Math.random() * this.cells.length)] : -1; }
  cellNear(x, z, min, max, unseen) { const g = this.g, m = g.map, p = g.player; for (let i = 0; i < 160; i++) { const a = Math.random() * 6.283, r = min + Math.random() * (max - min), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, k = m.at(X, Z); if (k < 0 || !m.nav[k] || m.low[k] || g.gen.D[k] < 0) continue; if (unseen && m.los(X, Z, p.x, p.z, 1.8, 1.6, g.world.doorClosed)) { const c = (-Math.sin(p.yaw) * (X - p.x) - Math.cos(p.yaw) * (Z - p.z)) / r; if (c > 0.3) continue; } return { x: X, z: Z, k }; } return null; }
  spawn(kind) { const g = this.g, p = g.player; let c = null; for (let i = 0; i < 40 && !c; i++) { const q = this.cellNear(p.x, p.z, 16, 44, true); if (q && !g.map.los(q.x, q.z, p.x, p.z, 1.8, 1.6, g.world.doorClosed) && !g.gen.rooms[g.map.room[q.k]]?.shelter && !g.gen.rooms[g.map.room[q.k]]?.vault) c = q; } if (!c) return null; const e = this.create(kind, c.x, c.z, Math.random() * 6.28); if (kind === 'vigil') { e.wait = 2; e.root.visible = false; } return e; }
  noise(n) { for (const e of this.list) e.hear(n); }
  update(dt) {
    const g = this.g; this.glitch = 0; for (const q of [...this.queue]) { q.t -= dt; if (q.t < 0 && !g.dir.calm) { if (this.spawn(q.kind)) this.queue.splice(this.queue.indexOf(q), 1); else q.t = 5; } }
    let f = 0; for (const e of [...this.list]) { const d = e.dist; e.acc = (e.acc || 0) + dt; if (d > 32 && e.acc < 0.09 && e.state !== 'chase') continue; const s = Math.min(0.12, e.acc); e.acc = 0; e.update(s); f = Math.max(f, e.fear || 0); if (e.root.visible) e.mesh.visible = e.mesh.visible && d < g.q.far * 0.95; else e.mesh.visible = true; } this.list = this.list.filter((e) => !e.gone); this.fear = f; g.audio.fear = f; g.post.u.uGlitch.value = clamp(this.glitch) * (g.settings.game.flashes ? 1 : 0.35);
  }
}
export { U, THREE };
