// Things in the building that hurt without wanting to: steam, live floors, heat.
import { clamp } from '../core/util.js';
// gen.hazards entries:
//  steam {x,y,z,dx,dz,len,on,off,phase}   pulsing jet along a direction
//  arc   {x,z,r,on,off,phase}             electricity crawling over a patch of floor
//  heat  {x,z,r,k}                        drains stamina, then health
export class Hazards {
  constructor(g) { this.g = g; this.list = []; }
  clear() { for (const h of this.list) h.s?.stop(0.3); this.list = []; }
  build(gen) { this.clear(); this.list = gen.hazards.map((h) => ({ dead: false, live: false, ...h })); this.heat = 0; }
  update(dt) {
    const g = this.g, p = g.player, t = g.time; let heat = 0;
    for (const h of this.list) {
      const d = Math.hypot(h.x - p.x, h.z - p.z); if (h.dead || d > 22) { if (h.s) { h.s.stop(0.3); h.s = null; } h.live = false; continue; }
      if (h.kind === 'heat') { heat = Math.max(heat, clamp(1.25 - d / h.r) * (h.k || 1)); continue; }
      const T = h.on + h.off, c = (t + h.phase) % T, live = c < h.on, warn = c > T - 0.75;
      if (live !== h.live) { h.live = live; if (live) { h.s = g.audio.play(h.kind === 'steam' ? 'steam' : 'arc', { x: h.x, y: h.y ?? 0.3, z: h.z, loop: true, vol: h.kind === 'steam' ? 0.7 : 0.55, bus: 'env', fade: 0.04 }); } else { h.s?.stop(0.35); h.s = null; } }
      if (warn && (h.tk = (h.tk || 0) - dt) < 0) { h.tk = 0.16; g.audio.play('click', { x: h.x, y: h.y ?? 0.3, z: h.z, vol: 0.5, rate: 1.9, bus: 'env' }); }
      if (h.kind === 'steam') {
        if (live) { h.acc = (h.acc || 0) + dt * 46 * (0.35 + g.q.particles); while (h.acc > 1) { h.acc--; g.fx.steam(h.x, h.y, h.z, h.dx, -0.12, h.dz); } const lx = p.x - h.x, lz = p.z - h.z, f = lx * h.dx + lz * h.dz, s = Math.abs(lx * h.dz - lz * h.dx); if (f > 0 && f < h.len && s < 0.3 + f * 0.16 && c > 0.12 && !(p.crouch && h.y > 1.25)) g.surv.damage(17, 'steam', h); }
      } else if (h.kind === 'arc') {
        if (live) { if ((h.ft = (h.ft || 0) - dt) < 0) { h.ft = 0.05 + Math.random() * 0.1; const a = Math.random() * 6.28, r = Math.random() * h.r; g.fx.arc?.(h.x, h.z, h.x + Math.cos(a) * r, h.z + Math.sin(a) * r); if (Math.random() < 0.3) g.fx.sparks(h.x + Math.cos(a) * r, 0.1, h.z + Math.sin(a) * r, 5); else g.light.add({ x: h.x, y: 0.5, z: h.z, color: [0.5, 0.7, 1], I: 2.6, r: 6, life: 0.09, decay: 1 }); } if (d < h.r && p.y < 0.25) g.surv.damage(24, 'shock', h); }
      }
    }
    this.heat += (heat - this.heat) * Math.min(1, dt * 1.5); if (this.heat > 0.3) { g.surv.stamina = Math.max(0, g.surv.stamina - dt * 9 * this.heat); if (g.surv.stamina < 1 && this.heat > 0.6) { this.burn = (this.burn || 0) + dt; if (this.burn > 2) { this.burn = 0; g.surv.damage(6.5, 'heat'); g.ui.toast('Too hot. Find somewhere cooler.'); } } }
  }
}
