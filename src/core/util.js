// Small shared helpers: seeded randomness, maths, events.
export const U = 0.3; // metres per grid cell

export class RNG {
  constructor(seed) { this.s = (seed >>> 0) || 1; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  f(a = 1, b) { return b === undefined ? this.next() * a : a + this.next() * (b - a); }
  i(a, b) { return Math.floor(this.f(a, b + 1)); }
  chance(p) { return this.next() < p; }
  pick(a) { return a[Math.floor(this.next() * a.length)]; }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // Picks a key from { key: weight }
  weighted(table) {
    let sum = 0; for (const k in table) sum += table[k];
    let r = this.next() * sum;
    for (const k in table) { r -= table[k]; if (r <= 0) return k; }
    return Object.keys(table)[0];
  }
  fork(n) { return new RNG((this.s ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0); }
}

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
export function dampAng(a, b, k, dt) { return a + angDiff(a, b) * (1 - Math.exp(-k * dt)); }
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const nextFrame = () => new Promise((r) => (document.hidden ? setTimeout(r, 0) : requestAnimationFrame(() => r())));

export class Emitter {
  constructor() { this.h = {}; }
  on(n, f) { (this.h[n] ||= []).push(f); return () => this.off(n, f); }
  off(n, f) { this.h[n] = (this.h[n] || []).filter((x) => x !== f); }
  emit(n, ...a) { for (const f of [...(this.h[n] || [])]) f(...a); }
}

// Smooth 2D value noise, used on the CPU for layout decisions.
export function vnoise(x, y, seed = 0) {
  const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b);
}
