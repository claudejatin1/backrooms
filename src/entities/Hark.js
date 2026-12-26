// THE HARK is blind. It patrols, stops, listens, and goes to where a sound was made.
import { Entity, S, clamp, damp } from './Entity.js';
export class Hark extends Entity {
  constructor(g, m) { super(g, 'hark', m); this.radius = 0.45; this.clickT = 2; this.stepA = 0; }
  enter(s) { const g = this.g; if (s === S.CHASE) { this.sound('hark_scream', { vol: 1, max: 80, ref: 3 }); g.dir.scare(0.9); g.ui.hint('hark'); this.lost = 0; this.pause = 0.75; } if (s === S.LISTEN) { this.lt = 1.6 + Math.random() * 2.2; this.sound('hark_click', { vol: 0.75, ref: 2.4 }); } if (s === S.SEARCH) this.legs = 3; if (s === S.INVESTIGATE) this.sound('hark_growl', { vol: 0.6 }); }
  hear(n) {
    if (this.state === S.ATTACK || n.by === this || n.kind === 'edoor') return; const d = Math.hypot(n.x - this.x, n.z - this.z), clear = this.g.map.los(this.x, this.z, n.x, n.z, 9, 9, this.g.world.doorClosed), r = n.r * (clear ? 1 : 0.62) * this.g.diff.ear; if (d > r) return; const loud = 1 - d / r; this.last = { x: n.x, z: n.z }; const own = n.kind === 'step' || n.kind === 'breath' || n.kind === 'locker';
    if (this.state === S.CHASE) { this.lost = 0; if (!own) this.decoy = 1.6; return; } this.aware += 0.22 + loud * 0.75; if (own && (this.aware > 1.25 || (loud > 0.62 && d < 7)) && !this.g.dir.calm) this.go(S.CHASE); else if (this.state !== S.INVESTIGATE || loud > 0.4) { this.go(S.INVESTIGATE); this.path = null; }
  }
  update(dt) {
    this.base(dt); const g = this.g, p = g.player, d = this.dist; this.aware = Math.max(0, this.aware - dt * 0.1); this.fear = 0; if (d < 14) this.fear = clamp(0.5 - d / 32); if ((this.clickT -= dt) < 0) { this.clickT = 3 + Math.random() * 5; if (this.state !== S.CHASE) this.sound('hark_click', { vol: 0.5, ref: 2.2 }); }
    // it can feel a body within arm's reach, and does not like fire
    if (d < 1.5 && !p.hidden && this.state !== S.ATTACK && this.state !== S.RETREAT && this.cool <= 0 && this.los(0.8)) { this.last = { x: p.x, z: p.z }; if (this.state !== S.CHASE) this.go(S.CHASE), (this.pause = 0.35); } if (this.state !== S.RETREAT && g.fx.flareNear(this.x, this.z, 2.6)) this.go(S.RETREAT);
    switch (this.state) {
      case S.IDLE: case S.RETURN: this.go(S.PATROL); break;
      case S.PATROL: if (!this.path && !this.roam(6, 34, Math.random() < 0.5 ? p : null)) { this.go(S.LISTEN); break; } if (this.walk(dt, 1.45)) this.go(S.LISTEN); break;
      case S.LISTEN: this.v = damp(this.v, 0, 8, dt); if (this.st > this.lt) this.go(S.PATROL); break;
      case S.INVESTIGATE: if (!this.path && !this.pathTo(this.last.x, this.last.z)) { this.go(S.LISTEN); break; } if (this.walk(dt, 2.9 * g.diff.spd)) this.go(S.SEARCH); this.fear = Math.max(this.fear, clamp(0.75 - d / 30)); break;
      case S.SEARCH: this.fear = Math.max(this.fear, clamp(0.6 - d / 26)); if (this.wait > 0) { this.wait -= dt; this.v = damp(this.v, 0, 8, dt); break; } if (!this.path && !this.roam(1.5, 7, this.last || this)) { this.legs--; this.wait = 0.4; } if (this.walk(dt, 1.9)) { this.path = null; this.wait = 0.9 + Math.random(); this.sound('hark_click', { vol: 0.6 }); if (--this.legs <= 0) this.go(S.PATROL); } break;
      case S.CHASE: {
        this.fear = 1; if (this.pause > 0) { this.pause -= dt; this.v = damp(this.v, 0, 10, dt); this.face(this.last.x, this.last.z, 9, dt); break; } this.lost += dt; this.decoy = Math.max(0, (this.decoy || 0) - dt); if (!this.last || (d < 3.2 && !p.hidden && !this.decoy && p.speed > 0.4)) this.last = { x: p.x, z: p.z }; const at = this.pursue(dt, 5.25 * g.diff.spd, this.last.x, this.last.z); if (d < 1.55 && !p.hidden && this.cool <= 0) { this.go(S.ATTACK); break; }
        if (p.hidden && d < 2 && p.hideT < 1.6 && this.lost < 1.8) { this.sound('hark_scream', { vol: 0.8 }); this.dragOut(28); this.cool = 2.5; this.go(S.RETREAT); break; } if (at && this.lost > 0.9) { this.aware = 0.4; this.go(S.SEARCH); } if (this.lost > 5) this.go(S.SEARCH); break; }
      case S.ATTACK: this.fear = 1; this.face(p.x, p.z, 12, dt); this.v = damp(this.v, 1.5, 6, dt); if (this.st > 0.32 && !this.hit) { this.hit = true; this.sound('hark_growl', { vol: 1, rate: 1.5 }); if (this.strike(32, 1.95)) this.got = true; } if (this.st > 0.95) { this.hit = false; this.cool = 1.6; if (this.got) { this.got = false; this.last = { x: p.x, z: p.z }; this.go(S.RETREAT); } else this.go(S.CHASE), (this.pause = 0.2); } break;
      case S.RETREAT: if (!this.path) { this.roam(9, 26); if (!this.path) { this.go(S.LISTEN); break; } } if (this.walk(dt, 3.6) || this.st > 7) { this.aware = 0; this.go(S.LISTEN); } break;
    }
    if (p.hidden && d < 3.4 && (this.state === S.SEARCH || this.state === S.INVESTIGATE) && !p.holding && Math.random() < dt * 0.2 * g.diff.aggr) { this.dragOut(26); this.go(S.RETREAT); } this.anim(dt);
  }
  anim(dt) {
    const b = this.b, v = this.v, t = this.g.time, run = clamp((v - 2) / 3), am = clamp(v / 1.3) * (0.34 + run * 0.42); this.phase += dt * (v * (2.7 - run * 0.9) + 0.001); const ph = this.phase, leg = (a, k, o, f) => { const s = Math.sin(ph + o), c = Math.max(0, Math.cos(ph + o)); b[k + '1'].rotation.x = -s * am * (f ? 1 : 0.95); b[k + '2'].rotation.x = (f ? 1 : -1) * c * am * 1.1 + (f ? 0.05 : 0); b[k + '3'].rotation.x = (f ? -1 : 1) * c * am * 0.8; }; const g1 = run > 0.5 ? 0.5 : Math.PI; leg(0, 'fL', 0, true); leg(0, 'fR', g1, true); leg(0, 'hL', run > 0.5 ? Math.PI : Math.PI, false); leg(0, 'hR', run > 0.5 ? Math.PI + 0.6 : 0, false);
    const cr = this.state === S.LISTEN ? 1 : 0, at = this.state === S.ATTACK ? Math.sin(clamp(this.st / 0.6) * Math.PI) : 0; this.op = damp(this.op || 0, this.state === S.CHASE || at ? 0.85 : cr ? 0.55 + 0.2 * Math.sin(t * 9) : 0.12, 8, dt); b.petL.rotation.set(-this.op * 0.55, this.op * 0.5, this.op * 0.5); b.petR.rotation.set(this.op * 0.55, -this.op * 0.5, this.op * 0.5); b.spine.position.y = b.spine.userData.rest.y + Math.abs(Math.sin(ph)) * 0.04 * am * 2 - 0.07 * run + Math.sin(t * 2) * 0.006; b.spine.rotation.x = Math.sin(ph) * 0.12 * run - at * 0.4; b.chest.rotation.x = -Math.sin(ph) * 0.1 * run; b.chest.rotation.z = Math.sin(ph) * 0.07 * am; b.neck.rotation.y = damp(b.neck.rotation.y, cr ? Math.sin(t * 1.7 + this.id * 9) * 0.8 : Math.sin(t * 0.9) * 0.2, 4, dt); b.neck.rotation.x = 0.12 - at * 0.7 + (cr ? -0.35 : 0) + run * 0.1; b.head.rotation.z = Math.sin(t * 1.3) * 0.25 * (1 - run); this.root.position.y = this.y + at * 0.22;
    const sg = Math.floor((ph / Math.PI) * (run > 0.5 ? 1.5 : 2)); if (sg !== this.stepA && v > 0.3) { this.stepA = sg; this.sound('hark_step', { vol: 0.4 + run * 0.55, y: 0.1, ref: 2.2, bus: 'sfx' }); }
  }
}
