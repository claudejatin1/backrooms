// THE CONCIERGE follows, always a little behind. It stops while you look at it. It rings,
// it calls from rooms where nobody is, and it would like to take something from you.
import { Entity, S, clamp, damp } from './Entity.js';
import { QUICK, ITEMS } from '../player/Inventory.js';
export class Concierge extends Entity {
  constructor(g, m) { super(g, 'concierge', m); this.entrance = S.STALK; this.bell = 8; this.luT = 20; this.pat = 0; this.reach = 0; }
  enter(s) { if (s === S.CHASE) { this.sound('concierge_laugh', { vol: 1, ref: 3, max: 60 }); this.g.dir.scare(0.7); } }
  hear(n) { if (n.kind === 'glass') this.pat = Math.max(0, this.pat - 6); }
  update(dt) {
    this.base(dt); const g = this.g, p = g.player, d = this.dist, seen = this.seen; this.fear = 0; const ok = !g.dir.calm; if ((this.bell -= dt) < 0) { this.bell = 11 + Math.random() * 14; if (d < 30) this.sound('bell', { vol: 0.7, ref: 3 }); }
    // lures: a voice, a telephone or a tune from somewhere it is not
    if ((this.luT -= dt) < 0) { this.luT = 38 + Math.random() * 40; if (this.state === S.STALK && !seen) { const k = g.ents.cellNear(p.x, p.z, 9, 17); if (k) { const n = ['helpme', 'ring', 'childhum'][Math.floor(Math.random() * 3)]; g.audio.play(n, { x: k.x, y: 1.3, z: k.z, vol: 0.75, ref: 2.4, bus: 'env' }); this.lure = { ...k, t: 26 }; } } }
    if (this.lure) { this.lure.t -= dt; if (this.lure.t < 0) this.lure = null; else if (Math.hypot(p.x - this.lure.x, p.z - this.lure.z) < 2.6 && !seen && d > 6 && ok) { const c = g.ents.cellNear(p.x, p.z, 4.5, 8, true); if (c) { this.x = c.x; this.z = c.z; this.path = null; this.lure = null; this.sound('bell', { vol: 1 }); g.dir.scare(0.5); } } }
    switch (this.state) {
      case S.IDLE: this.go(S.STALK); break;
      case S.STALK: {
        this.fear = clamp(0.55 - d / 24); if (seen) { this.v = damp(this.v, 0, 14, dt); this.face(p.x, p.z, 4, dt); this.pat = Math.max(0, this.pat - dt * 0.5); if (d < 3 && this.seenT > 2.2) { this.go(S.RETREAT); break; } g.surv.sane(-dt * 0.5); } else { this.pat += dt * (ok ? 1 : 0.3) * g.diff.aggr; const want = Math.max(1, 11 - this.pat * 0.34); if (d > want) this.pursue(dt, d > 16 ? 3 : 2.15 * g.diff.spd, p.x, p.z); else { this.v = damp(this.v, 0, 8, dt); this.face(p.x, p.z, 5, dt); } }
        if (d < 1.5 && !seen && !p.hidden && ok && this.cool <= 0) { this.go(S.ATTACK); break; } if (this.pat > 48 && ok) { this.pat = 0; this.go(S.CHASE); } break; }
      case S.CHASE: this.fear = 0.95; this.pursue(dt, (seen ? 3.1 : 4.6) * g.diff.spd, p.x, p.z); if (d < 1.5 && !p.hidden && this.cool <= 0) { this.go(S.ATTACK); break; } if (this.st > 13 || (p.hidden && d > 3)) this.go(S.RETREAT); else if (p.hidden && d < 1.9 && p.hideT < 1.5) { this.dragOut(24); this.go(S.RETREAT); } break;
      case S.ATTACK: this.fear = 1; this.face(p.x, p.z, 12, dt); if (this.st > 0.3 && !this.hit) { this.hit = true; if (this.strike(24, 2)) { g.surv.sane(-14); const c = QUICK.filter((k) => g.inv.has(k)); if (c.length) { const k = c[Math.floor(Math.random() * c.length)]; g.inv.take(k); g.ui.toast('It took your ' + ITEMS[k].n.toLowerCase() + '.', 3); } this.sound('concierge_laugh', { vol: 0.8 }); } } if (this.st > 1) { this.hit = false; this.cool = 6; this.go(S.RETREAT); } break;
      case S.RETREAT: if (!this.path) this.roam(12, 32); if (!this.path || this.walk(dt, 3.1) || this.st > 11) { this.pat = 0; if (!seen) this.go(S.STALK); } break;
    }
    this.anim(dt);
  }
  anim(dt) {
    const b = this.b, t = this.g.time, d = this.dist; this.reach = damp(this.reach, this.state === S.ATTACK ? 1.3 : this.state === S.CHASE ? 0.9 : clamp(1 - (d - 1.5) / 5) * 0.8, 5, dt); for (let i = 0; i < 3; i++) for (const s of ['L', 'R']) { const q = s === 'L' ? 1 : -1, o = i * 1.3 + (q > 0 ? 0 : 2); b['a' + s + i].rotation.set(0.35 - this.reach * 0.6 + Math.sin(t * 1.2 + o) * 0.07, q * (-0.1 + this.reach * -0.25), q * (-0.25 + 0.25 * this.reach)); b['a' + s + i + 'e'].rotation.set(0.5 - this.reach * 0.75 + Math.sin(t * 1.7 + o) * 0.09, q * -0.2, 0); b['a' + s + i + 'h'].rotation.set(0.4 - this.reach * 0.5 + Math.sin(t * 2.3 + o) * 0.12, 0, 0); } if (this.bell > 10.4 || this.bell < 0.3) b.aL0h.rotation.x += Math.sin(t * 42) * 0.3;
    b.head.rotation.set(0.06 + this.reach * 0.12, Math.sin(t * 0.6) * 0.1, 0.28 * Math.sin(t * 0.37)); b.chest.rotation.x = 0.04 + clamp(this.v / 4) * 0.24; b.body.rotation.x = clamp(this.v / 4) * 0.07; b.body.rotation.z = Math.sin(t * 1.9) * 0.02 * (1 + this.v); this.root.position.y = this.y + Math.sin(t * 1.4) * 0.012; this.dg = (this.dg || 0) + this.v * dt; if (this.dg > 1.7) { this.dg = 0; this.sound('concierge_drag', { vol: 0.5, y: 0.1, ref: 2 }); }
  }
}
