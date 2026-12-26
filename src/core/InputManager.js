// One set of intents (move, look, actions) fed by keyboard, mouse, gamepad and touch.
import { Emitter, clamp } from './util.js';
export class InputManager extends Emitter {
  constructor(el, settings) {
    super(); this.el = el; this.s = settings; this.keys = new Set(); this.mx = 0; this.my = 0; this.tx = 0; this.tz = 0; this.touchSprint = false; this.touch = false; this.active = false; this.locked = false; this.hold = false; this.sprint = false; this.crouchHeld = false; this.lookX = this.lookY = 0; this.gp = {};
    addEventListener('keydown', (e) => { if (e.target.closest?.('input,select,textarea')) return; const k = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(k) || (this.active && (e.ctrlKey || k === 'ControlLeft'))) e.preventDefault(); if (e.repeat) return; this.keys.add(k); this.touch = false; this.emit('key', k); if (!this.active) return; const m = { KeyE: 'interact', KeyF: 'light', KeyG: 'use', KeyI: 'inventory', Tab: 'inventory', Space: 'jump', KeyR: 'reload', KeyQ: 'dim', KeyC: 'crouch', ControlLeft: 'crouch', KeyM: 'journal', KeyJ: 'journal' }[k]; if (m) this.emit(m, true); if (/^Digit[1-5]$/.test(k)) this.emit('slot', +k[5] - 1); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'KeyE') this.emit('interactEnd'); if (e.code === 'ControlLeft' || e.code === 'KeyC') this.emit('crouchEnd'); });
    addEventListener('blur', () => { this.keys.clear(); this.emit('interactEnd'); });
    addEventListener('mousemove', (e) => { if (!this.active || !(this.locked || this.drag)) return; if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; const k = 0.0021 * this.s.ctrl.sens; this.mx += e.movementX * k; this.my += e.movementY * k; });
    el.addEventListener('mousedown', (e) => { if (!this.active) return; if (!this.locked && !this.touch) { this.lock(); this.drag = true; } if (this.locked) { if (e.button === 0) this.emit('interact', true); if (e.button === 2) this.emit('light'); } }); addEventListener('mouseup', (e) => { this.drag = false; if (e.button === 0) this.emit('interactEnd'); });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); }); addEventListener('wheel', (e) => { if (this.active) this.emit('cycle', e.deltaY > 0 ? 1 : -1); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked) this.emit('unlock'); });
    document.addEventListener('pointerlockerror', () => { this.nolock = true; });
  }
  // Pointer lock can be refused (embedded pages, some browsers); dragging still works then.
  lock() { if (this.touch || !this.el.requestPointerLock) return; try { const p = this.el.requestPointerLock(); p?.catch?.(() => { this.nolock = true; }); } catch { this.nolock = true; } }
  release() { this.drag = false; if (document.pointerLockElement) document.exitPointerLock(); }
  _pad(dt) {
    const p = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected) : null; this.gx = this.gz = 0; this.gs = false; if (!p) return; const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v); this.gx = dz(p.axes[0]); this.gz = dz(p.axes[1]); this.mx += dz(p.axes[2]) * dt * 2.8; this.my += dz(p.axes[3]) * dt * 2.1; this.gs = p.buttons[10]?.pressed || p.buttons[6]?.pressed;
    const map = { 0: 'interact', 1: 'crouch', 2: 'light', 3: 'inventory', 4: 'dim', 5: 'use', 9: 'pause' }; for (const b in map) { const d = p.buttons[b]?.pressed; if (d && !this.gp[b]) this.emit(map[b], true); if (!d && this.gp[b] && b === '0') this.emit('interactEnd'); this.gp[b] = d; }
  }
  poll(dt) {
    this._pad(dt); const K = this.keys, d = (a, b) => (K.has(a) || K.has(b) ? 1 : 0); let x = d('KeyD', 'ArrowRight') - d('KeyA', 'ArrowLeft') + this.tx + this.gx, z = d('KeyS', 'ArrowDown') - d('KeyW', 'ArrowUp') + this.tz + this.gz; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    const o = { x: clamp(x, -1, 1), z: clamp(z, -1, 1), dx: this.mx, dy: this.my * (this.s.ctrl.invert ? -1 : 1), sprint: d('ShiftLeft', 'ShiftRight') === 1 || this.touchSprint || this.gs }; this.mx = this.my = 0; return o;
  }
}
