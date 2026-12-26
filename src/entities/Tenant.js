// THE TENANT stands in distant rooms facing the wall. It copies how you walk. Get within
// four steps, or study it for too long, and it stops pretending.
import { Entity, S, clamp, damp, dampAng } from './Entity.js';
export class Tenant extends Entity {
  constructor(g, m) { super(g, 'tenant', m); this.stare = 0; this.headY = 0; this.mur = 6; this.decoy = false; }
  enter(s) { if (s === S.CHASE) { this.sound('tenant_scream', { vol: 1, max: 70, ref: 3 }); this.g.dir.scare(0.9); this.lost = 0; } if (s === S.WATCH) { this.stare = 0; this.wt = 18 + Math.random() * 25; } if (s === S.LISTEN) this.sound('tenant_neck', { vol: 0.8 }); }
  stage() { super.stage(); this.wt = 2.5; }
  hear(n) { if (this.decoy || this.state === S.CHASE || this.state === S.ATTACK) return; const d = Math.hypot(n.x - this.x, n.z - this.z); if (d < n.r * 0.75) { this.last = { x: n.x, z: n.z }; if (n.kind === 'glass' || n.kind === 'metal') { this.go(S.INVESTIGATE); } else if (d < 5) this.twitch = 0.5; } }
  update(dt) {
    this.base(dt); const g = this.g, p = g.player, d = this.dist; this.fear = 0; if ((this.mur -= dt) < 0) { this.mur = 7 + Math.random() * 12; if (d < 18 && this.state !== S.CHASE) this.sound('tenant_murmur', { vol: 0.35, ref: 1.4 }); } this.twitch = Math.max(0, (this.twitch || 0) - dt); if (this.decoy) { this.anim(dt); return; }
    const near = 3.3 * g.diff.aggr, ok = !g.dir.calm, vis = this.los(1.6) && !p.hidden;
    switch (this.state) {
      case S.IDLE: this.go(S.WATCH); break;
      case S.WATCH: { // motionless, back turned
        this.v = damp(this.v, 0, 9, dt); if (this.seen && d < 16) { this.stare += dt * (g.light.beam(this.x, 1.5, this.z) > 0.3 ? 1.8 : 1); this.fear = clamp(0.2 + this.stare / 12); g.surv.sane(-dt * 0.7); } if (vis && ((d < near && (p.speed > 0.2 || d < 2)) || this.stare > 9 / g.diff.aggr) && ok) { this.go(S.LISTEN); break; } if (this.st > this.wt && !this.seen) this.go(Math.random() < 0.6 ? S.STALK : S.PATROL); break; }
      case S.LISTEN: // the head comes round first
        this.v = damp(this.v, 0, 12, dt); this.fear = 0.85; if (this.st > 1.0) this.face(p.x, p.z, 5, dt); if (this.st > 1.5) this.go(vis || d < 6 ? S.CHASE : S.INVESTIGATE); break;
      case S.STALK: { // follows at a distance, moving only as you move
        this.fear = clamp(0.35 - d / 60); const mv = p.speed > 0.5; if (!mv && this.seen) { this.v = damp(this.v, 0, 14, dt); this.face(p.x, p.z, 4, dt); this.stare += dt; } else if (d > 8.5) this.pursue(dt, Math.min(2.4, p.speed * 0.95 + 0.4), p.x, p.z); else { this.v = damp(this.v, 0, 9, dt); this.face(p.x, p.z, 5, dt); } if (d < near && vis && ok) this.go(S.LISTEN); else if (this.stare > 6 / g.diff.aggr && ok) this.go(S.LISTEN); else if (this.st > 50) this.go(S.PATROL); break; }
      case S.PATROL: if (!this.path && !this.roam(7, 32)) { this.go(S.WATCH); break; } if (this.walk(dt, 1.15, 4)) this.go(S.WATCH); if (vis && this.sees(9) > 0.45) { this.aware += dt; if (this.aware > 1.2) { this.aware = 0; this.go(d < 5 && ok ? S.LISTEN : S.STALK); } } break;
      case S.INVESTIGATE: this.fear = 0.35; if (!this.path && !this.pathTo(this.last?.x ?? p.x, this.last?.z ?? p.z)) { this.go(S.WATCH); break; } if (this.walk(dt, 1.9)) this.go(S.SEARCH); if (vis && d < 6 && ok && this.sees(8) > 0.3) this.go(S.LISTEN); break;
      case S.SEARCH: this.fear = clamp(0.6 - d / 25); if (!this.path && !this.roam(2, 8, this.last || this)) { if (this.st > 4) this.go(S.WATCH); break; } if (this.walk(dt, 2.1)) this.path = null; if (vis && this.sees(10) > 0.3 && ok) this.go(S.CHASE); else if (this.st > 14) this.go(S.WATCH); if (p.hidden && d < 2.2 && !p.holding && Math.random() < dt * 0.3 * g.diff.aggr) { this.dragOut(28); this.go(S.RETREAT); } break;
      case S.CHASE: this.fear = 1; if (vis) { this.lost = 0; this.last = { x: p.x, z: p.z }; } else this.lost += dt; this.pursue(dt, (this.st < 0.5 ? 2 : 4.35) * g.diff.spd, this.last?.x ?? p.x, this.last?.z ?? p.z); if (d < 1.45 && vis && this.cool <= 0) { this.go(S.ATTACK); break; } if (p.hidden && d < 2.2 && this.lost < 1.5 && p.hideT < 1.4) { this.dragOut(30); this.go(S.RETREAT); break; } if (this.lost > 3.2 || this.st > 22) this.go(S.SEARCH); break;
      case S.ATTACK: this.fear = 1; this.face(p.x, p.z, 12, dt); this.v = damp(this.v, 0.8, 8, dt); if (this.st > 0.36 && !this.hit) { this.hit = true; if (this.strike(34, 1.85)) this.got = true; } if (this.st > 0.9) { this.hit = false; this.cool = 1.4; const a = this.got; this.got = false; this.go(a ? S.RETREAT : S.CHASE); } break;
      case S.RETREAT: if (!this.path) this.roam(10, 30); if (!this.path || this.walk(dt, 2.6) || this.st > 9) { this.stare = 0; this.go(S.WATCH); } break;
    }
    this.anim(dt);
  }
  anim(dt) {
    const b = this.b, v = this.v, t = this.g.time, run = clamp((v - 2) / 2.2), am = clamp(v / 1.1) * (0.42 + run * 0.35); this.phase += dt * v * (2.9 - run * 0.7); const ph = this.phase, s = Math.sin(ph), at = this.state === S.ATTACK ? Math.sin(clamp(this.st / 0.7) * Math.PI) : 0, ch = this.state === S.CHASE ? 1 : 0; this.ch = damp(this.ch || 0, ch, 6, dt);
    for (const [k, q] of [['L', 1], ['R', -1]]) { const sw = s * q; b['l' + k + '1'].rotation.x = -sw * am; b['l' + k + '2'].rotation.x = Math.max(0, Math.cos(ph) * q) * am * 1.5 + 0.04; b['l' + k + '3'].rotation.x = -0.15 * am * sw; b['a' + k + '1'].rotation.set(sw * am * (0.75 - this.ch) - this.ch * 1.15 - at * 0.7, 0, q * (0.05 + this.ch * 0.18)); b['a' + k + '2'].rotation.x = -0.12 - am * 0.25 - this.ch * 0.35 + at * 0.5; b['a' + k + '3'].rotation.x = -this.ch * 0.5 + Math.sin(t * 23 + q) * 0.09 * this.ch; }
    b.hip.position.y = b.hip.userData.rest.y - 0.035 * am + Math.abs(Math.cos(ph)) * 0.03 * am; b.hip.rotation.set(this.ch * 0.18, s * 0.1 * am, 0); b.chest.rotation.set(0.03 + this.ch * 0.2 + at * 0.25, -s * 0.14 * am, Math.sin(t * 0.8) * 0.008); const p = this.g.player, rel = Math.atan2(p.x - this.x, p.z - this.z) - this.yaw, tw = this.state === S.LISTEN || this.twitch > 0 ? Math.atan2(Math.sin(rel), Math.cos(rel)) : 0; this.headY = this.state === S.LISTEN ? damp(this.headY, tw * 0.93, 5, dt) : damp(this.headY, tw * 0.4, 3, dt); b.neck.rotation.y = this.headY * 0.35; b.head.rotation.set(0.05 - this.ch * 0.15, this.headY * 0.65, (this.state === S.WATCH || this.state === S.STALK ? 0.16 : 0) + Math.sin(t * 31) * 0.05 * this.ch);
    const sg = Math.floor(ph / Math.PI + 0.5); if (sg !== this.stepA && v > 0.35) { this.stepA = sg; this.sound('step_' + this.g.surfaceAt(this.x, this.z), { vol: 0.35 + run * 0.5, y: 0.1, rate: 0.85, ref: 2 }); }
  }
}
