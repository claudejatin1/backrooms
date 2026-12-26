// Paces the dread: long quiet, small wrong things, a peak, then room to breathe.
import { clamp, U } from '../core/util.js';
import { PROPS } from '../world/Props.js';
const R = Math.random;
export class Director {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.menace = 0; this.calmT = 45; this.next = 12; this.big = 55 + R() * 30; this.peak = 0; this.steps = 0; this.rare = 150 + R() * 200; this.trailT = 0; this.last = ''; }
  get calm() { return this.calmT > 0; }
  scare(k) { this.menace = Math.max(this.menace, k); const g = this.g; if (k > 0.65 && (this.stT || 0) < g.time) { g.audio.play('sting', { vol: 0.55 * k, bus: 'music' }); this.stT = g.time + 14; } g.player.shake(k * 0.35); }
  update(dt) {
    const g = this.g, f = g.ents.fear; this.calmT -= dt * (g.surv.inShelter ? 0.3 : 1); this.menace = Math.max(f * 0.9, this.menace - dt * 0.05); if (f > 0.9) this.peak += dt; else if (this.peak > 0.8 && f < 0.7) { this.calmT = (26 + R() * 24) / g.diff.aggr; this.peak = 0; g.audio.play('swell', { vol: 0.25, bus: 'music', rate: 0.7 }); } else if (f < 0.5) this.peak = 0;
    if (g.surv.inShelter) return; if ((this.next -= dt) < 0) { this.next = (7 + R() * 15) * (1.3 - 0.5 * (1 - g.surv.sanity / 100)); if (f < 0.75) this.small(); } if ((this.big -= dt) < 0) { this.big = (60 + R() * 75) / g.diff.aggr; if (f < 0.6) this.large(); }
    if ((this.rare -= dt) < 0) { this.rare = 260 + R() * 320; const deep = g.level.id >= 2 || g.surv.sanity < 45; if (deep && R() < 0.55 && !g.ents.list.some((e) => e.kind === 'unlisted') && f < 0.5) { const c = g.ents.cellNear(g.player.x, g.player.z, 9, 20); if (c) g.ents.create('unlisted', c.x, c.z); } }
    // footsteps that are not yours: a beat behind, and one too many
    if (this.steps > 0 && (this.stt -= dt) < 0) { this.stt = 0.5 + R() * 0.1; this.steps--; const p = g.player, a = p.yaw + (R() - 0.5) * 0.5, d = 3 + this.steps * 0.35; g.audio.play('step_' + g.surfaceAt(p.x, p.z), { x: p.x + Math.sin(a) * d, y: 0.1, z: p.z + Math.cos(a) * d, vol: 0.5, rate: 0.88 }); }
  }
  at(min, max) { const p = this.g.player, a = R() * 6.283, d = min + R() * (max - min); return { x: p.x + Math.cos(a) * d, y: 1 + R(), z: p.z + Math.sin(a) * d }; }
  small() {
    const g = this.g, L = [...(g.level.ambience.events || [])]; if (g.surv.sanity < 60) L.push('steps', 'whisper', 'voice'); if (g.surv.sanity < 35) L.push('steps', 'whisper', 'knock'); let e = L[Math.floor(R() * L.length)]; if (e === this.last) e = L[Math.floor(R() * L.length)]; this.last = e; const q = (n, a, b, v, o) => g.audio.play(n, { ...this.at(a, b), vol: v, bus: 'env', max: 60, ...o });
    switch (e) { case 'door': q('door_close', 12, 26, 0.9); break; case 'steps': this.steps = 3 + Math.floor(R() * 4); this.stt = 0; break; case 'creak': q('creak', 6, 16, 0.5); break; case 'groan': q('metalgroan', 10, 28, 0.8); break; case 'clang': q('clang', 14, 34, 0.8); break; case 'knock': q('knock', 5, 12, 0.8); break; case 'drip': for (let i = 0; i < 4; i++) q('drip', 4, 9, 0.5, { delay: i * (0.7 + R()) }); break; case 'whisper': { const h = q('whisper', 3, 6, 0.45, { fade: 1.5 }); setTimeout(() => h?.stop(1.5), 4500); break; } case 'voice': q(R() < 0.5 ? 'tenant_murmur' : 'helpme', 14, 26, 0.5); break; case 'chime': g.audio.play('chime', { vol: 0.35, bus: 'env' }); break; case 'fall': q('objfall', 9, 20, 0.8); break; case 'machine': q('powerup', 16, 30, 0.6); break; case 'spark': q('spark', 6, 14, 0.7); break; case 'splash': q('step_water', 9, 20, 0.8, { rate: 0.7 }); break; case 'bell': q('bell', 12, 24, 0.5); break; case 'buzz': { const l = g.world.rad.lights.filter((l) => l.on && Math.hypot(l.x - g.player.x, l.z - g.player.z) < 10); if (l.length) { const k = l[Math.floor(R() * l.length)]; k.flicker = 2; g.audio.play('lampbuzz', { x: k.x, y: k.y, z: k.z, vol: 0.3, bus: 'env' }); } break; } case 'phone': { const p = g.gen.props.filter((p) => p.type === 'phone' && Math.hypot(p.x - g.player.x, p.z - g.player.z) < 24 && Math.hypot(p.x - g.player.x, p.z - g.player.z) > 6); if (p.length && !this.ringing) { const k = p[Math.floor(R() * p.length)]; this.ringing = k; g.audio.play('ring', { x: k.x, y: 0.9, z: k.z, vol: 0.7, bus: 'env' }); setTimeout(() => { this.ringing = null; }, 5000); } break; } }
  }
  large() {
    const g = this.g, p = g.player, o = ['outage', 'glimpse', 'shuffle', 'silence', 'glimpse', 'approach'].filter((x) => x !== this.lastBig), e = o[Math.floor(R() * o.length)]; this.lastBig = e;
    if (e === 'outage') { const n = g.light.outage(p.x, p.z, 13, 5 + R() * 7, { wave: true }); if (n) { g.audio.play('powerdown', { vol: 0.7, bus: 'env' }); this.menace = 0.4; } }
    else if (e === 'silence') { g.audio.silence(7); setTimeout(() => { if (g.state === 'play') { this.steps = 2; this.stt = 0; } }, 5200); }
    else if (e === 'shuffle') this.shuffle(); else if (e === 'glimpse') this.glimpse();
    else if (e === 'approach') { const a = p.yaw + 3.14 + (R() - 0.5); let d = 15; for (let i = 0; i < 8; i++) { d -= 1.6; g.audio.play('step_' + g.surfaceAt(p.x, p.z), { x: p.x - Math.sin(a) * d, y: 0.1, z: p.z - Math.cos(a) * d, vol: 0.8, delay: i * 0.42, rate: 0.8 }); } }
  }
  // a figure at the end of a sight-line, gone as soon as you are sure
  glimpse() {
    const g = this.g, p = g.player, m = g.map; if (g.ents.list.length > 5) return; let b = null; for (let i = 0; i < 120 && !b; i++) { const a = p.yaw + (R() - 0.5) * 1.3, d = 13 + R() * 14, x = p.x - Math.sin(a) * d, z = p.z - Math.cos(a) * d, k = m.at(x, z); if (k >= 0 && m.nav[k] && m.ceil[k] > 2.3 && m.los(x, z, p.x, p.z, 1.7, 1.6, g.world.doorClosed)) b = { x, z }; } if (!b) return; const e = g.ents.create('tenant', b.x, b.z, Math.atan2(p.x - b.x, p.z - b.z) + (R() < 0.4 ? Math.PI : 0)); e.decoy = true; let t = 0; const u = e.update.bind(e); e.update = (dt) => { u(dt); t += dt; const d = e.dist; if (e.seenT > 1.1 + R() || d < 9 || t > 14) { g.light.outage(e.x, e.z, 7, 0.5); g.audio.play('boom', { x: e.x, y: 1, z: e.z, vol: 0.35 }); g.surv.sane(-4); e.vanish(); } };
  }
  // furniture turns to face you while you are out of the room
  shuffle() { const g = this.g, p = g.player, L = g.gen.props.filter((q) => ['waitChair', 'officeChair', 'chairRow', 'armchair', 'mannequin'].includes(q.type) && !q.hidden && !q.y); let n = 0; for (const q of L) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < 5 || d > 26 || g.map.los(q.x, q.z, p.x, p.z)) continue; const s = PROPS[q.type].s; if (Math.abs(s[0] - s[2]) > 0.3) continue; g.world.moveProp(q, q.x, q.z, Math.atan2(p.x - q.x, p.z - q.z)); if (++n > 9) break; } if (n) g.audio.play('concierge_drag', { ...this.at(8, 14), vol: 0.6, bus: 'env' }); }
  phone(u) { const g = this.g; g.audio.play('click', { vol: 0.5 }); const n = (g.flags.phone = (g.flags.phone || 0) + 1); setTimeout(() => { if (g.state !== 'play') return; if (n === 1) { g.audio.play('whisper', { x: u.x, y: u.y, z: u.z, vol: 0.6 })?.src?.stop?.(g.audio.ctx.currentTime + 3.5); g.ui.sub('(breathing, in time with yours)'); } else if (n === 2) { g.audio.play('tenant_murmur', { x: u.x, y: u.y, z: u.z, vol: 0.8 }); g.ui.sub('"...are you still on this floor?"'); } else { g.ui.sub('(a dial tone, slightly too low)'); g.surv.sane(-3); } }, 500); }
}
export { clamp, U };
