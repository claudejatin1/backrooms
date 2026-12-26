// Shared senses, navigation and state machine for everything that hunts.
import * as THREE from 'three';
import { U, clamp, damp, dampAng, angDiff } from '../core/util.js';

export const S = { IDLE: 'idle', PATROL: 'patrol', LISTEN: 'listen', INVESTIGATE: 'investigate', SEARCH: 'search', CHASE: 'chase', ATTACK: 'attack', RETREAT: 'retreat', RETURN: 'return', WATCH: 'watch', STALK: 'stalk', LURE: 'lure' };
export class Entity {
  constructor(g, kind, model) { this.g = g; this.kind = kind; Object.assign(this, model); this.x = this.z = 0; this.y = 0; this.yaw = 0; this.v = 0; this.phase = 0; this.state = S.IDLE; this.st = 0; this.path = null; this.pi = 0; this.repath = 0; this.aware = 0; this.last = null; this.loops = []; this.cool = 0; this.gone = false; this.seenT = 0; this.stuck = 0; this.alpha = 1; this.radius = 0.34; this.id = Math.random(); }
  place(x, z, yaw = 0) { this.x = x; this.z = z; this.yaw = yaw; this.home = { x, z }; this.path = null; this.root.position.set(x, this.y, z); this.root.rotation.y = yaw; }
  go(s) { if (s === this.state) return; this.exit?.(this.state); this.prev = this.state; this.state = s; this.st = 0; this.path = null; this.repath = 0; this.enter?.(s); }
  get dist() { return Math.hypot(this.g.player.x - this.x, this.g.player.z - this.z); }
  sound(n, o = {}) { return this.g.audio.play(n, { x: this.x, y: 1.1, z: this.z, ...o }); }
  loop(n, vol, o = {}) { const h = this.sound(n, { loop: true, vol, fade: 0.4, ...o }); if (h) { h.base = vol; h.hy = o.y ?? 1.2; this.loops.push(h); } return h; }
  // ---- senses ----
  los(eye = 1.6) { const p = this.g.player; return this.g.map.los(this.x, this.z, p.x, p.z, eye, p.eye - 0.12, this.g.world.doorClosed); }
  // 0..1: how plainly the player can be seen from here
  sees(range = 16, fov = 1.05, eye = 1.6) {
    const g = this.g, p = g.player; if (p.hidden) return 0; const d = this.dist; if (d > range) return 0; const a = Math.abs(angDiff(this.yaw, Math.atan2(p.x - this.x, p.z - this.z))); if (a > fov && d > 1.6) return 0; if (!this.los(eye)) return 0;
    const li = clamp(p.lum * 1.3 + (g.light.on ? 0.45 : 0), 0.14, 1), po = p.crouch ? 0.55 : p.speed > 3 ? 1.25 : 1; return clamp((1.15 - d / range) * li * po * (a > fov * 0.6 ? 0.6 : 1) * 1.4) * g.diff.see;
  }
  // is the player's camera pointed at this creature with nothing in between?
  watched(cone = 0.72) { const p = this.g.player; if (p.hidden) return false; const dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz) || 1; return (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / d > cone && this.los(1.8); }
  hear(n) {} // override
  // ---- movement ----
  pathTo(x, z) { const w = this.g.world; this.path = this.g.map.path(this.x, this.z, x, z, { limit: 45000, doorBlocked: (i) => { const d = w.doors[i]; return (d.lock && !this.g.flag('d:' + d.id) && d.a < 0.5) || (d.secret && d.a < 0.5) || d.noAI; } }); this.pi = 0; this.goal = { x, z }; return !!this.path; }
  // follow the current path; returns true on arrival
  walk(dt, speed, turn = 7) {
    const g = this.g; if (!this.path || this.pi >= this.path.length) { this.v = damp(this.v, 0, 8, dt); return true; } const w = this.path[this.pi], dx = w.x - this.x, dz = w.z - this.z, d = Math.hypot(dx, dz); if (d < 0.22 + this.v * 0.03) { this.pi++; return this.pi >= this.path.length; }
    const cell = g.map.at(this.x + (dx / d) * 0.75, this.z + (dz / d) * 0.75), di = cell >= 0 ? g.map.doorAt[cell] : -1; if (di >= 0) { const dr = g.world.doors[di]; if (dr.a < 0.6) { this.v = damp(this.v, 0, 12, dt); if (!(dr.target > 0)) { this.doorT = (this.doorT || 0) + dt; if (this.doorT > (this.state === S.CHASE ? 0.7 : 0.5)) { this.doorT = 0; const s = dr.along === 'x' ? this.z - dr.z : this.x - dr.x; g.act.door(dr, false); dr.sw = s > 0 ? 1 : -1; } } this._face(dx, dz, turn, dt); return false; } }
    this._face(dx, dz, turn, dt); const al = clamp(Math.cos(angDiff(this.yaw, Math.atan2(dx, dz))) * 1.3, 0.15, 1); this.v = damp(this.v, speed * al, 5, dt); const ox = this.x, oz = this.z, st = Math.min(d, this.v * dt); this.x += (dx / d) * st; this.z += (dz / d) * st;
    for (const o of g.ents.list) if (o !== this && !o.ghost) { const ax = this.x - o.x, az = this.z - o.z, q = Math.hypot(ax, az); if (q < 0.8 && q > 0.01) { this.x += (ax / q) * dt; this.z += (az / q) * dt; } }
    if (Math.hypot(this.x - ox, this.z - oz) < speed * dt * 0.1) { this.stuck += dt; if (this.stuck > 1.2) { this.stuck = 0; this.path = null; } } else this.stuck = 0; return false;
  }
  _face(dx, dz, k, dt) { this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), k, dt); }
  face(x, z, k, dt) { this._face(x - this.x, z - this.z, k, dt); }
  // chase with periodic replanning; steers straight when the way is open
  pursue(dt, speed, x, z) { this.repath -= dt; const d = Math.hypot(x - this.x, z - this.z); if (this.repath < 0 || !this.path) { this.repath = clamp(d * 0.04, 0.22, 0.7); const o = this.path; if (!this.pathTo(x, z)) this.path = o && this.pi < o.length ? o : null; } return this.walk(dt, speed, 10); }
  roam(min = 8, max = 30, near) { const g = this.g; for (let i = 0; i < 14; i++) { const k = g.ents.randomCell(); if (k < 0) return false; const x = ((k % g.map.w) + 0.5) * U, z = (((k / g.map.w) | 0) + 0.5) * U, c = near || this, d = Math.hypot(x - c.x, z - c.z); if (d < min || d > max || g.gen.rooms[g.map.room[k]]?.shelter) continue; if (this.pathTo(x, z)) return true; } return false; }
  // put in the player's way by the director; each kind decides what that means
  stage() { this.aware = 0; const p = this.g.player; this.last = { x: p.x, z: p.z }; this.state = S.IDLE; this.go(this.entrance || S.WATCH); this.root.visible = true; }
  // ---- attack ----
  strike(dmg, reach = 1.5) { const p = this.g.player; if (this.dist < reach && this.los(1.4)) { this.g.surv.damage(dmg, this.kind, this); const d = this.dist || 1; p.vx += ((p.x - this.x) / d) * 3.5; p.vz += ((p.z - this.z) / d) * 3.5; p.kick = 0.12; return true; } return false; }
  // pull the player out of a hiding place it saw being used
  dragOut(dmg) { const p = this.g.player; p.leave(); p.frozen = 0.35; this.g.surv.damage(dmg, this.kind, this); }
  vanish() { this.gone = true; for (const h of this.loops) h.stop(0.5); this.root.removeFromParent(); }
  base(dt) { this.st += dt; this.cool = Math.max(0, this.cool - dt); this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.yaw; for (const h of this.loops) h.move(this.x, h.hy, this.z); this.seen = this.watched(); this.seenT = this.seen ? this.seenT + dt : 0; }
}
export { THREE, U, clamp, damp, dampAng, angDiff };
