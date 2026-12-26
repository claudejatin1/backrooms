// THE VIGIL waits where the lamps are dead. Its lights show long before the rest of it.
// Stare too long, come too close, or light it up at short range and it comes. Lit rooms stop it.
import { Entity, S, clamp, damp, THREE } from './Entity.js';
export class Vigil extends Entity {
  constructor(g, m) {
    super(g, 'vigil', m); this.gaze = 0; this.fear = 0; const L = m.spec.lights, geo = new THREE.SphereGeometry(1, 6, 5); this.lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.4), fog: false }); this.eyes = L.map(([x, y, z, r]) => { const e = new THREE.Mesh(geo, this.lm); e.position.set(x, y, z); e.scale.setScalar(r); e.userData = { r, q: Math.random() * 9 }; m.b.head.add(e); return e; }); this.lvl = 0;
  }
  enter(s) { if (s === S.WATCH) { this.lvl = 0; this.gaze = 0; this.unseen = 0; if (!this.hum) this.hum = this.loop('vigil_hum', 0.0, { y: 2, ref: 2.5 }); } if (s === S.CHASE) { this.sound('vigil_rush', { vol: 1, max: 60 }); this.g.dir.scare(0.8); } if (s === S.RETREAT) this.sound('vigil_rush', { vol: 0.35, rate: 0.6 }); }
  stage() { super.stage(); this.lvl = 0.3; this.st = 0; this.had = false; }
  // a dark place with a view of the player
  findDark(min, max) { const g = this.g, p = g.player, m = g.map; let best = null, bs = -1; for (let i = 0; i < 70; i++) { const k = g.ents.randomCell(); if (k < 0) break; const x = ((k % m.w) + 0.5) * 0.3, z = (((k / m.w) | 0) + 0.5) * 0.3, d = Math.hypot(x - p.x, z - p.z); if (d < min || d > max || g.world.rad.S[k] > 0.3 || m.ceil[k] < 2.35 || g.gen.rooms[m.room[k]]?.shelter) continue; const see = m.los(x, z, p.x, p.z, 2.2, 1.5, g.world.doorClosed), s = (see ? 2 : 0) + Math.random() - g.world.rad.S[k] * 2; if (s > bs) { bs = s; best = { x, z, see }; } } return best; }
  update(dt) {
    this.base(dt); const g = this.g, p = g.player, d = this.dist, lum = g.world.rad.lum(this.x, this.z), beam = g.light.beam(this.x, 1.9, this.z), fl = g.fx.flareNear(this.x, this.z); this.fear = 0;
    switch (this.state) {
      case S.IDLE: this.lvl = 0; this.root.visible = false; if (this.st > (this.wait ?? 8)) { const s = this.findDark(9, 24); if (s) { this.place(s.x, s.z); this.root.visible = true; this.go(S.WATCH); } else this.st = this.wait - 4; } break;
      case S.WATCH: case S.STALK: {
        this.face(p.x, p.z, 3, dt); const seen = this.seen; this.unseen = seen ? 0 : (this.unseen || 0) + dt; this.lvl = damp(this.lvl, 1, 0.8, dt); if (seen) { this.had = true; const k = clamp(1.4 - d / 22, 0.3, 1.2); this.gaze += dt * k; g.surv.sane(-dt * 1.7 * k); this.fear = clamp(0.25 + this.gaze / 9 + (1 - d / 20) * 0.4); }
        if (fl || (beam > 0.35 && d > 7.5)) { if ((this.lit = (this.lit || 0) + dt) > 0.5) { this.go(S.RETREAT); break; } } else this.lit = 0;
        if ((beam > 0.3 && d < 7) || (seen && d < 5.2) || this.gaze > 7.5 / g.diff.aggr) { if (!g.dir.calm) { this.go(S.CHASE); break; } }
        // unwatched, it either closes the distance or is simply elsewhere
        if (this.had && this.unseen > 1.4) { this.had = false; const r = Math.random(); if (r < 0.45) { this.go(S.RETREAT); this.quick = true; } else { const s = this.findDark(Math.max(5.5, d * 0.45), Math.max(8, d * 0.85)); if (s) { this.x = s.x; this.z = s.z; this.lvl = 0; } } } if (!this.had && this.st > 45) this.go(S.RETREAT); break; }
      case S.CHASE: {
        this.lvl = 1.7; this.fear = 1; if (fl || lum > 0.62 || g.gen.rooms[g.map.roomAt(this.x, this.z)]?.shelter) { this.burn = (this.burn || 0) + dt * (fl ? 4 : 1); if (this.burn > 0.5) { this.go(S.RETREAT); break; } } else this.burn = Math.max(0, (this.burn || 0) - dt); if (p.hidden) { if (this.st > 1.2 && d < 2.2) { this.dragOut(30); this.go(S.RETREAT); break; } if (d > 5 || p.hideT > 3) { this.go(S.RETREAT); break; } }
        this.pursue(dt, (this.st < 0.7 ? 1.5 : 4.9) * g.diff.spd, p.x, p.z); if (d < 1.35 && this.cool <= 0) { if (this.strike(38, 1.6)) { g.surv.sane(-18); this.go(S.RETREAT); break; } } if (this.st > 13) this.go(S.RETREAT); break; }
      case S.RETREAT: this.lvl = damp(this.lvl, 0, this.quick ? 14 : 4, dt); this.y = damp(this.y, -0.05, 2, dt); if (this.lvl < 0.03) { this.quick = false; this.burn = 0; this.y = 0; this.wait = (28 + Math.random() * 45) / g.diff.aggr; this.hum?.stop(0.5); this.loops = []; this.hum = null; this.root.visible = false; this.go(S.IDLE); } break;
    }
    this.hum?.setVol(clamp(this.lvl) * 0.5); this.anim(dt);
  }
  anim(dt) {
    const t = this.g.time, b = this.b, ch = this.state === S.CHASE, sc = this.state === S.RETREAT ? 0.4 + 0.6 * clamp(this.lvl) : 1; this.mesh.visible = this.lvl > 0.04; this.lm.color.setRGB(5 * this.lvl, 4.6 * this.lvl, (ch ? 2.2 : 3.4) * this.lvl); for (const e of this.eyes) { const k = Math.sin(t * 0.9 + e.userData.q) > 0.96 ? 0.1 : 1; e.scale.setScalar(e.userData.r * k * (0.4 + 0.6 * clamp(this.lvl)) * (ch ? 1.35 : 1)); }
    b.head.rotation.z = Math.sin(t * 0.5) * 0.12 + (ch ? Math.sin(t * 27) * 0.08 : clamp(this.gaze * 0.06, 0, 0.5)); b.head.rotation.x = ch ? 0.3 : 0.08; b.chest.rotation.x = ch ? 0.55 : 0.05 + Math.sin(t * 0.7) * 0.02; for (let i = 0; i < 3; i++) { b['veil' + i].rotation.x = Math.sin(t * (ch ? 11 : 1.1) + i * 2) * (ch ? 0.32 : 0.05) - (ch ? 0.45 : 0); b['veil' + i].rotation.z = Math.cos(t * (ch ? 9 : 0.9) + i * 2) * (ch ? 0.22 : 0.04); } this.mesh.scale.set(sc, 1, sc);
  }
}
