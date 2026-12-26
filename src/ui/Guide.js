// The guide arrow: points along the walkable route to the nearest current goal, so the
// building can stay huge without anyone wandering it blind. Can be switched off in settings.
import { U } from '../core/util.js';
export class Guide {
  constructor(g, el) { this.g = g; this.el = el; this.ar = el.querySelector('svg'); this.tx = el.querySelector('span'); this.reset(); }
  reset() { this.key = ''; this.D = null; this.t = 0; this.at = null; this.el.classList.remove('on'); }
  // distance to the nearest of several goals, for every walkable cell
  field(L) {
    const m = this.g.map, D = new Int32Array(m.n).fill(-1), q = new Int32Array(m.n); let a = 0, b = 0; for (const o of L) { const k = m.nearestNav(o.x, o.z, 9, true); if (k >= 0 && D[k] < 0) { D[k] = 0; q[b++] = k; } }
    while (a < b) { const c = q[a++]; for (const o of [1, -1, m.w, -m.w]) { const k = c + o; if (D[k] < 0 && m.nav[k]) { D[k] = D[c] + 1; q[b++] = k; } } } return D;
  }
  update(dt) {
    const g = this.g, p = g.player, m = g.map; if (g.state !== 'play' || !g.settings.game.guide || p.hidden) { this.el.classList.remove('on'); return; }
    if ((this.t -= dt) < 0) {
      this.t = 0.25; const L = g.logic?.targets?.() || [], key = L.map((o) => (o.x * 10 | 0) + ',' + (o.z * 10 | 0)).join(); if (key !== this.key || this.map !== m) { this.key = key; this.map = m; this.D = L.length ? this.field(L) : null; } this.at = null;
      if (this.D) { let k = m.nearestNav(p.x, p.z, 6, true); if (k >= 0 && this.D[k] >= 0) { const n = this.D[k]; let c = k; for (let i = 0; i < 40 && this.D[c] > 0; i++) { for (const o of i & 1 ? [1, m.w, -1, -m.w] : [m.w, 1, -m.w, -1]) if (this.D[c + o] >= 0 && this.D[c + o] < this.D[c]) { c += o; break; } if (i > 2 && !m.los(p.x, p.z, ((c % m.w) + 0.5) * U, (((c / m.w) | 0) + 0.5) * U, 0.4, 0.4)) break; k = c; } // as far along the route as can be seen
        this.at = { x: ((k % m.w) + 0.5) * U, z: (((k / m.w) | 0) + 0.5) * U }; this.tx.textContent = Math.max(1, Math.round(n * U * 0.85)) + ' m'; if (n < 9) this.at = null; } }
      this.el.classList.toggle('on', !!this.at);
    }
    if (this.at) this.ar.style.transform = `rotate(${(-Math.atan2(this.at.x - p.x, -(this.at.z - p.z)) - p.yaw) * -57.2958}deg)`;
  }
}
