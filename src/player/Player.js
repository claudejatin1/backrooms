// First-person body: acceleration, stairs of furniture, crouch and crawl, jump, breath,
// head motion and the noise it all makes.
import { U, clamp, damp, lerp } from '../core/util.js';

const R = 0.27, STAND = 1.72, CROUCH = 0.94;
export class Player {
  constructor(game) { this.g = game; this.reset(0, 0, 0); }
  reset(x, z, yaw) {
    Object.assign(this, { x, z, y: 0, vx: 0, vz: 0, vy: 0, yaw, pitch: 0, h: STAND, crouch: false, ground: true, stride: 0, bob: 0, dip: 0, roll: 0, sway: 0, speed: 0, sprinting: false, hidden: null, hideT: 0, stepSide: 1, quiet: 0, frozen: 0, kick: 0, boost: 0, shakeA: 0, lookIdle: 0, lum: 1, fovK: 0 });
  }
  get eye() { return this.y + this.h - 0.1; }
  shake(a) { this.shakeA = Math.max(this.shakeA, a); }
  // ---- collision against the plan and against furniture ----
  solidFor(k, tall) { const m = this.g.map; return m.solid[k] || m.ceil[k] < tall; }
  resolve(tall) {
    const m = this.g.map, w = this.g.world; for (let it = 0; it < 3; it++) {
      let hit = false; const x0 = Math.floor((this.x - R) / U), x1 = Math.floor((this.x + R) / U), z0 = Math.floor((this.z - R) / U), z1 = Math.floor((this.z + R) / U);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { if (m.in(x, z) && !this.solidFor(m.i(x, z), tall)) continue; const cx = clamp(this.x, x * U, (x + 1) * U), cz = clamp(this.z, z * U, (z + 1) * U); let dx = this.x - cx, dz = this.z - cz, d = Math.hypot(dx, dz); if (d >= R) continue; if (d < 1e-5) { dx = this.x - (x + 0.5) * U; dz = this.z - (z + 0.5) * U; d = Math.hypot(dx, dz) || 1; this.x += (dx / d) * R; this.z += (dz / d) * R; } else { this.x += (dx / d) * (R - d); this.z += (dz / d) * (R - d); } hit = true; }
      for (const c of w.near(this.x, this.z)) { if (!c.on || c.y1 <= this.y + 0.3 || c.y0 >= this.y + this.h) continue; const r = this._obb(c); if (r) { this.x += r[0]; this.z += r[1]; hit = true; } }
      if (!hit) break;
    }
  }
  _obb(c) {
    const dx = this.x - c.x, dz = this.z - c.z; if (c.round) { const d = Math.hypot(dx, dz), q = c.hw * 0.96 + R; return d < q && d > 1e-4 ? [(dx / d) * (q - d), (dz / d) * (q - d)] : null; }
    const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos, qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd); let ex = lx - qx, ez = lz - qz; const d = Math.hypot(ex, ez); if (d >= R) return null;
    if (d > 1e-5) { ex *= (R - d) / d; ez *= (R - d) / d; } else { const px = c.hw - Math.abs(lx) + R, pz = c.hd - Math.abs(lz) + R; if (px < pz) { ex = Math.sign(lx || 1) * px; ez = 0; } else { ez = Math.sign(lz || 1) * pz; ex = 0; } } return [ex * c.cos + ez * c.sin, -ex * c.sin + ez * c.cos];
  }
  floorAt() { let y = 0; for (const c of this.g.world.near(this.x, this.z)) { if (!c.on || c.door || c.y1 > this.y + 0.32) continue; const dx = this.x - c.x, dz = this.z - c.z, lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos; if (Math.abs(lx) < c.hw + 0.12 && Math.abs(lz) < c.hd + 0.12) y = Math.max(y, c.y1); } return y; }

  update(dt, inp) {
    const g = this.g, s = g.surv, cs = g.settings.ctrl, k = g.input.touch ? cs.touchSens : 1; this.frozen = Math.max(0, this.frozen - dt); this.boost = Math.max(0, this.boost - dt);
    const ty = inp.dx * k * (1 - this.fovK * 0.3), tp = inp.dy * k; this.yaw -= ty; this.pitch = clamp(this.pitch - tp, -1.48, 1.48); this.sway = damp(this.sway, clamp(-ty * 5, -0.2, 0.2), 9, dt);
    if (this.hidden) return this._hiding(dt, inp);
    let ix = inp.x, iz = inp.z; if (this.frozen > 0) ix = iz = 0; const mag = Math.min(1, Math.hypot(ix, iz)); const m = g.map, here = m.ceilAt(this.x, this.z);
    // stand only where there is headroom
    const lowAhead = this.crouch || this._lowNear(); const wantH = this.crouch || (here && here < STAND + 0.02) ? CROUCH : STAND; this.h = damp(this.h, wantH, 11, dt); const tall = this.crouch || this.h < 1.2 ? CROUCH : 1.55;
    const wet = g.world.theme.water > -5 ? clamp((g.waterY - this.y) / 0.7) : 0; this.wade = wet; const canSprint = inp.sprint && mag > 0.6 && iz < 0.35 && !this.crouch && this.h > 1.4 && s.stamina > (this.sprinting ? 0.5 : 14) && wet < 0.75; this.sprinting = canSprint;
    let top = this.crouch || this.h < 1.3 ? 1.35 : canSprint ? 4.75 : 2.45; top *= (1 - 0.42 * wet) * (this.boost > 0 ? 1.25 : 1) * (s.health < 25 ? 0.93 : 1); const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), wx = (ix * cy + iz * sy) * top, wz = (-ix * sy + iz * cy) * top, acc = this.ground ? (mag > 0.05 ? 10 : 12) : 2; this.vx = damp(this.vx, wx, acc, dt); this.vz = damp(this.vz, wz, acc, dt);
    const n = Math.ceil((Math.hypot(this.vx, this.vz) * dt) / 0.12) || 1, ox = this.x, oz = this.z; for (let i = 0; i < n; i++) { this.x += (this.vx * dt) / n; this.z += (this.vz * dt) / n; this.resolve(tall); }
    const mx = (this.x - ox) / dt, mz = (this.z - oz) / dt; this.speed = damp(this.speed, Math.hypot(mx, mz), 14, dt); if (Math.hypot(mx, mz) < Math.hypot(this.vx, this.vz) * 0.5) { this.vx = lerp(this.vx, mx, 0.5); this.vz = lerp(this.vz, mz, 0.5); }
    // gravity, landing
    const fl = this.floorAt(); this.vy -= 11.5 * dt; this.y += this.vy * dt; if (this.y <= fl) { if (!this.ground && this.vy < -2.2) { this.dip = clamp(-this.vy * 0.035, 0, 0.2); this.step(1.3); } if (this.y < fl - 0.001 && fl - this.y < 0.35) this.y = damp(this.y, fl, 24, dt); this.y = Math.max(this.y, fl - 0.02); if (Math.abs(this.y - fl) < 0.03) this.y = fl; this.vy = 0; this.ground = true; } else if (this.y > fl + 0.05) this.ground = false; if (here && this.y + this.h > here - 0.04 && this.vy > 0) this.vy = 0;
    // steps
    if (this.ground) { const st = this.sprinting ? 1.42 : this.crouch ? 0.82 : 1.06; this.stride += this.speed * dt; this.bob += (this.speed * dt * Math.PI) / st; if (this.stride > st) { this.stride = 0; this.step(1); } } if (this.speed < 0.2) this.stride = Math.min(this.stride, 0.5);
    s.exert(this.sprinting && this.speed > 2, dt); this.quiet = this.speed < 0.3 ? this.quiet + dt : 0; this.fovK = damp(this.fovK, this.sprinting && this.speed > 3 ? 1 : 0, 5, dt); this.roll = damp(this.roll, -ix * 0.012, 6, dt);
  }
  _lowNear() { return false; }
  jump() { if (!this.ground || this.crouch || this.hidden || this.frozen > 0 || this.g.surv.stamina < 9 || this.wade > 0.6) return; this.vy = 3.75; this.ground = false; this.g.surv.stamina -= 8; this.g.noise(this.x, this.z, 3, 'step'); }
  toggleCrouch(v) { this.crouch = v; }
  step(k) {
    const g = this.g, wet = this.wade > 0.12; const on = this.y > 0.2; let sf = wet ? 'water' : on ? 'wood' : g.surfaceAt(this.x, this.z); const loud = this.sprinting ? 1 : this.crouch ? 0.16 : 0.45; this.stepSide *= -1; g.audio.play('step_' + sf, { vol: loud * 0.8 * k, wet: 0.35, rate: this.crouch ? 0.9 : 1 }); if (wet) g.ripple(this.x, this.z, loud);
    const rad = (this.sprinting ? 13 : this.crouch ? 1.4 : 4.6) * ({ metal: 1.35, water: 1.45, carpet: 0.75, wood: 1.1 }[sf] || 1) * k; g.noise(this.x, this.z, rad, 'step'); g.trail(this.x, this.z);
  }
  // ---- hiding ----
  hide(h) { this.hidden = h; this.hideT = 0; this.vx = this.vz = 0; this.ret = { x: this.x, z: this.z }; this.baseYaw = h.rot + Math.PI; this.yaw = this.baseYaw; this.pitch = 0; this.speed = 0; this.g.audio.play('locker', { vol: 0.55 }); this.g.noise(this.x, this.z, 4, 'locker'); }
  leave() { const h = this.hidden; if (!h) return; this.hidden = null; const d = h.depth + 0.35; this.x = h.x + Math.sin(h.rot) * d; this.z = h.z + Math.cos(h.rot) * d; this.resolve(1.55); if (this.g.map.solid[this.g.map.at(this.x, this.z)]) { this.x = this.ret.x; this.z = this.ret.z; } this.g.audio.play('locker', { vol: 0.5 }); this.g.noise(this.x, this.z, 4, 'locker'); }
  _hiding(dt, inp) {
    const h = this.hidden; this.hideT += dt; let d = this.yaw - this.baseYaw; d = clamp(((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI, -0.65, 0.65); this.yaw = this.baseYaw + d; this.pitch = clamp(this.pitch, -0.4, 0.35); this.x = damp(this.x, h.x, 9, dt); this.z = damp(this.z, h.z, 9, dt); this.h = damp(this.h, 1.62, 8, dt); this.speed = 0; this.sprinting = false;
    this.holding = inp.sprint && this.g.surv.stamina > 2; if (this.holding) this.g.surv.stamina -= dt * 9; else this.g.surv.exert(false, dt); if (this.hideT > 0.7 && Math.hypot(inp.x, inp.z) > 0.7) this.pushOut = (this.pushOut || 0) + dt; else this.pushOut = 0; if (this.pushOut > 0.45) { this.pushOut = 0; this.leave(); }
  }
  // ---- view ----
  camera(cam, dt, t) {
    const b = this.g.settings.gfx.bob, amp = clamp(this.speed / 4.7) * (this.ground ? 1 : 0.1) * b * (this.crouch ? 0.7 : 1); this.dip = damp(this.dip, 0, 7, dt); this.shakeA = damp(this.shakeA, 0, 4.5, dt); this.kick = damp(this.kick, 0, 6, dt); const br = Math.sin(t * 1.5) * 0.0045 * (1 + 2 * (1 - this.g.surv.stamina / 100)), sh = this.shakeA, n = (a) => Math.sin(t * a) * Math.sin(t * a * 0.63 + 1.7);
    const bx = Math.cos(this.bob) * 0.026 * amp, by = -Math.abs(Math.sin(this.bob)) * 0.055 * amp + 0.02 * amp, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); cam.position.set(this.x + bx * cy, this.eye + by - this.dip + br, this.z - bx * sy);
    cam.rotation.set(this.pitch + n(31) * sh * 0.05 + this.kick, this.yaw + n(27) * sh * 0.05, this.roll + Math.cos(this.bob) * 0.0045 * amp + n(23) * sh * 0.04 + (this.g.surv.tilt || 0), 'YXZ'); const f = this.g.settings.gfx.fov + this.fovK * 6 * b; if (Math.abs(cam.fov - f) > 0.05) { cam.fov = f; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(true);
  }
}
