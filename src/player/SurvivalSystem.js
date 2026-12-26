// Health, stamina and sanity, and what each does to sight and hearing.
import { clamp, damp } from '../core/util.js';
export class SurvivalSystem {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.health = 100; this.stamina = 100; this.sanity = 100; this.hurt = 0; this.rest = 0; this.hb = 0; this.br = 0; this.tilt = 0; this.since = 99; this.grace = 0; }
  exert(on, dt) { if (on) { this.stamina = Math.max(0, this.stamina - dt * (this.g.diff.stam || 11)); this.rest = this.stamina < 1 ? 2.2 : 0.8; } else if ((this.rest -= dt) < 0) this.stamina = Math.min(100, this.stamina + dt * (this.g.player.speed < 0.3 ? 21 : 13)); }
  damage(n, cause, from) {
    const g = this.g; if (g.state !== 'play' || this.grace > 0) return; n *= g.diff.dmg; this.health -= n; this.hurt = Math.min(1, this.hurt + n / 38); this.since = 0; if (n > 6) { g.player.shake(clamp(n / 28, 0.3, 1.4)); g.audio.play('hurt', { vol: 0.8 }); this.grace = 0.8; g.player.boost = 1.6; navigator.vibrate?.(n > 20 ? [60, 40, 90] : 40); }
    if (this.health <= 0) { this.health = 0; g.die(cause, from); }
  }
  sane(n) { this.sanity = clamp(this.sanity + n, 0, 100); }
  update(dt) {
    const g = this.g, p = g.player; this.since += dt; this.grace = Math.max(0, this.grace - dt); this.hurt = damp(this.hurt, this.health < 30 ? 0.35 : 0, 0.9, dt); if (this.health < 40 && this.since > 14) this.health = Math.min(40, this.health + dt * 0.9);
    const lit = p.lum + (g.light.on ? 0.35 : 0), room = g.gen.rooms[g.map.roomAt(p.x, p.z)]; this.inShelter = !!room?.shelter; let d = -0.05; if (lit < 0.1) d -= 0.75; else if (lit < 0.3) d -= 0.2; else d += 0.09; if (this.inShelter) d += 3.2; if (g.ents.fear > 0.6) d -= 0.6; this.sane(d * dt * (d < 0 ? g.diff.san : 1));
    // heart and breath
    const fear = Math.max(g.ents.fear, (100 - this.sanity) / 170, this.health < 30 ? 0.6 : 0); this.fearS = damp(this.fearS || 0, fear, 1.4, dt); this.hb -= dt; if (this.fearS > 0.32 && this.hb < 0) { this.hb = 1.05 - this.fearS * 0.55; g.audio.play('heart', { vol: clamp((this.fearS - 0.25) * 1.1), wet: 0.05 }); }
    this.br -= dt; const tired = 1 - this.stamina / 100; if (this.br < 0 && (tired > 0.45 || this.fearS > 0.6) && !p.holding) { this.bi = !this.bi; const k = Math.max(tired, this.fearS * 0.8); g.audio.play(this.bi ? 'breath_in' : 'breath_out', { vol: k * 0.6, rate: 0.85 + k * 0.35, wet: 0.05 }); this.br = 1.25 - k * 0.72; if (tired > 0.75) g.noise(p.x, p.z, 3.4, 'breath'); }
    g.audio.san = clamp(this.sanity / 55); const u = g.post.u; const w = clamp((55 - this.sanity) / 55); u.uSan.value = damp(u.uSan.value, w * 0.85, 1.2, dt); u.uHurt.value = clamp(this.hurt + (this.health < 25 ? 0.12 * Math.sin(g.time * 5) + 0.15 : 0));
    if (this.sanity <= 0) { this.voidT = (this.voidT || 0) + dt; if (this.voidT > 7) { this.voidT = 0; this.damage(12 / g.diff.dmg, 'mind'); } } else this.voidT = 0;
  }
}
