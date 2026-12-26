// THE WAKE lives in the flooded hall. Mostly it is a travelling V of ripples; only the
// ridge of a back ever breaks the surface. It hears wading and cannot leave the water.
import { Entity, S, clamp, damp } from './Entity.js';
export class Wake extends Entity {
  constructor(g, m) { super(g, 'wake', m); this.entrance = S.INVESTIGATE; this.rt = 0; this.dep = 1; }
  enter(s) { if (s === S.CHASE) { this.sound('splash', { vol: 1, ref: 3 }); this.g.dir.scare(0.6); this.lost = 0; } }
  hear(n) { const d = Math.hypot(n.x - this.x, n.z - this.z); if (d > n.r * 1.25 * this.g.diff.ear) return; this.last = { x: n.x, z: n.z }; this.aware += 0.3 + (1 - d / n.r) * 0.4; if (n.kind === 'step' && this.g.player.wade > 0.2 && this.aware > 1.3 && !this.g.dir.calm) this.go(S.CHASE); else if (this.state !== S.CHASE) this.go(S.INVESTIGATE); }
  update(dt) {
    this.base(dt); const g = this.g, p = g.player, d = this.dist, dry = p.y > g.waterY - 0.12 || p.hidden; this.aware = Math.max(0, this.aware - dt * 0.12); this.fear = clamp(0.5 - d / 26); if (g.waterY < 0.3) { this.vanish(); return; }
    switch (this.state) { case S.IDLE: this.go(S.PATROL); break; case S.PATROL: if (!this.path) this.roam(5, 26, Math.random() < 0.55 ? p : null); if (!this.path || this.walk(dt, 1.7, 2.5)) this.path = null; break;
      case S.INVESTIGATE: if (!this.path && !this.pathTo(this.last.x, this.last.z)) { this.go(S.PATROL); break; } if (this.walk(dt, 2.7, 4)) this.go(S.PATROL); break;
      case S.CHASE: this.fear = 1; this.lost = dry ? this.lost + dt : p.speed > 0.4 ? 0 : this.lost + dt * 0.6; if (!dry && this.lost < 1) this.last = { x: p.x, z: p.z }; this.pursue(dt, 3.9 * g.diff.spd, this.last.x, this.last.z); if (d < 1.35 && !dry && this.cool <= 0) { this.cool = 3; this.sound('splash', { vol: 1 }); g.surv.damage(27, 'wake', this); p.shake(1); this.go(S.RETREAT); break; } if (this.lost > 3) this.go(S.PATROL); break;
      case S.RETREAT: if (!this.path) this.roam(9, 24); if (!this.path || this.walk(dt, 3.2, 4) || this.st > 6) this.go(S.PATROL); break; }
    const t = g.time, up = this.state === S.CHASE ? 0.04 : -0.03 + 0.06 * Math.sin(t * 0.6); this.dep = damp(this.dep, up, 2, dt); this.root.position.y = g.waterY - 0.2 + this.dep; for (let i = 0; i < 6; i++) this.b['s' + i].rotation.y = Math.sin(t * (2 + this.v) - i * 0.9) * 0.22; if ((this.rt -= dt * (0.5 + this.v)) < 0) { this.rt = 0.42; g.ripple(this.x, this.z, clamp(this.v / 4) * 0.8 + 0.15); if (this.v > 0.5 && d < 20) this.sound('step_water', { vol: 0.12 + this.v * 0.07, y: 0.4, rate: 0.7, ref: 2 }); }
  }
}
