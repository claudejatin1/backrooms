// Every sound in the game is computed here, sample by sample. Nothing is downloaded.
const SR = 24000, TAU = Math.PI * 2;
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const nz = () => rnd() * 2 - 1; const rf = (a, b) => a + rnd() * (b - a);
const buf = (s) => new Float32Array(Math.floor(s * SR));
const fill = (s, f) => { const b = buf(s); for (let i = 0; i < b.length; i++) b[i] = f(i / SR, i); return b; };
const ex = (t, d) => (t < 0 ? 0 : Math.exp(-t / d)); const atk = (t, a) => Math.min(1, Math.max(0, t / a));
function bq(b, type, f, q = 0.7) { // biquad; f may be a function of time
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2; const set = (fr) => { const w = (TAU * Math.min(fr, SR * 0.45)) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); } else { b0 = al; b1 = 0; b2 = -al; } b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * c) / a0; a2 = (1 - al) / a0; };
  const dyn = typeof f === 'function'; if (!dyn) set(f); for (let i = 0; i < b.length; i++) { if (dyn && i % 32 === 0) set(f(i / SR)); const x = b[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; b[i] = y; } return b;
}
const add = (a, b, g = 1, at = 0) => { const o = Math.floor(at * SR); for (let i = 0; i < b.length && i + o < a.length; i++) a[i + o] += b[i] * g; return a; };
const norm = (b, p = 0.9) => { let m = 1e-6; for (const v of b) m = Math.max(m, Math.abs(v)); for (let i = 0; i < b.length; i++) b[i] *= p / m; return b; };
const drive = (b, k) => { for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return b; };
const loopify = (b, x = 0.25) => { const n = Math.floor(x * SR), L = b.length - n, o = new Float32Array(L); o.set(b.subarray(0, L)); for (let i = 0; i < n; i++) { const k = i / n; o[i] = b[i] * Math.sqrt(k) + b[L + i] * Math.sqrt(1 - k); } return o; };
const burst = (s, d, type, f, q) => bq(fill(s, (t) => nz() * ex(t, d) * atk(t, 0.001)), type, f, q);
const tone = (s, f, d, a = 0.002, h = [1]) => { const p = h.map(() => rnd() * TAU); return fill(s, (t) => { let v = 0; for (let i = 0; i < h.length; i++) v += h[i] * Math.sin(TAU * f * (Array.isArray(h[i]) ? 1 : i + 1) * t + p[i]); return v * ex(t, d) * atk(t, a); }); };
const modal = (s, modes) => { const b = buf(s); for (const [f, d, g] of modes) { const p = rnd() * 6; for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] += g * Math.sin(TAU * f * t + p) * Math.exp(-t / d); } } return b; };
// stick-slip friction: hinges, cables, stressed metal
const creak = (s, f0, f1, res, rough = 1) => { const b = buf(s); let ph = 0; const w = [rf(1, 3), rf(3, 6), rnd() * 6]; for (let i = 0; i < b.length; i++) { const t = i / b.length, f = (f0 + (f1 - f0) * t) * (1 + 0.25 * Math.sin(t * TAU * w[0]) + 0.12 * Math.sin(t * TAU * w[1] + w[2])); ph += f / SR; if (ph >= 1) { ph -= 1 + rnd() * 0.25 * rough; b[i] = 1; } b[i] *= Math.sin(Math.PI * t) ** 0.6; } const o = buf(s); for (const [f, q, g] of res) add(o, bq(b.slice(), 'bp', f, q), g); return norm(o); };
// glottal source through moving formants: voices with no words in them
const VOW = { a: [730, 1090, 2440], e: [530, 1840, 2480], i: [280, 2250, 2900], o: [500, 850, 2400], u: [320, 800, 2200], m: [250, 900, 1900] };
function voice(s, pitch, seq, breath = 0.3, trem = 0) {
  const src = buf(s); let ph = 0; for (let i = 0; i < src.length; i++) { const t = i / SR, f = pitch(t); ph += f / SR; if (ph > 1) ph -= 1; const g = ph < 0.6 ? Math.sin((ph / 0.6) * Math.PI) ** 2 : 0; src[i] = (g - 0.3) * (1 - breath) + nz() * breath * (0.4 + g); src[i] *= 1 + trem * Math.sin(t * 38); }
  const o = buf(s); const at = (t, k) => { const x = (t / s) * (seq.length - 1), i = Math.min(seq.length - 2, Math.floor(x)), u = x - i, e = u * u * (3 - 2 * u); return VOW[seq[i]][k] * (1 - e) + VOW[seq[i + 1]][k] * e; }; for (let k = 0; k < 3; k++) add(o, bq(src.slice(), 'bp', (t) => at(t, k), [7, 9, 10][k]), [1, 0.6, 0.25][k]); return o;
}
const phrase = (n, base, spread, br) => { const s = n * 0.24 + 0.3, p = Array.from({ length: n + 3 }, () => base * (1 + rf(-spread, spread))), v = voice(s, (t) => { const x = (t / s) * (p.length - 2), i = Math.floor(x); return p[i] + (p[i + 1] - p[i]) * (x - i); }, Array.from({ length: n * 2 + 2 }, () => 'aeioum'[Math.floor(rnd() * 6)]), br); for (let i = 0; i < v.length; i++) { const t = i / SR; v[i] *= (0.35 + 0.65 * Math.abs(Math.sin((t / 0.24) * Math.PI * 0.98 + 0.3)) ** 0.7) * atk(t, 0.05) * atk(s - t, 0.15); } return norm(v, 0.8); };

const steps = {
  carpet: () => { const b = burst(0.22, 0.035, 'lp', rf(260, 380), 0.8); add(b, burst(0.2, 0.05, 'bp', rf(900, 1500), 0.7), 0.35, 0.01); return norm(b, 0.55); },
  concrete: () => { const b = burst(0.25, 0.012, 'bp', rf(1500, 2300), 0.8); add(b, burst(0.22, 0.03, 'lp', 220, 1), 1.6); add(b, burst(0.18, 0.05, 'hp', 3500), 0.18, 0.025); return norm(b, 0.7); },
  metal: () => { const b = burst(0.6, 0.012, 'bp', rf(1200, 1800), 1); add(b, modal(0.6, [[rf(180, 215), 0.14, 0.5], [rf(410, 460), 0.1, 0.35], [rf(890, 990), 0.07, 0.2], [rf(1900, 2300), 0.04, 0.12]])); return norm(b, 0.7); },
  tile: () => { const b = burst(0.25, 0.006, 'bp', rf(2400, 3300), 1.2); add(b, burst(0.2, 0.02, 'lp', 320, 1), 1.1); return norm(b, 0.65); },
  wood: () => { const b = burst(0.3, 0.02, 'lp', 420, 2); add(b, modal(0.3, [[rf(110, 140), 0.05, 0.6], [rf(260, 320), 0.035, 0.3]])); return norm(b, 0.65); },
  water: () => { const b = buf(0.7); add(b, bq(fill(0.7, (t) => nz() * atk(t, 0.03) * ex(t, 0.16)), 'bp', (t) => 700 + 900 * ex(t, 0.1), 0.9), 1); for (let i = 0; i < 7; i++) { const f = rf(500, 1400), d = rf(0.02, 0.05); add(b, fill(0.12, (t) => Math.sin(TAU * f * (1 + t * 5) * t) * ex(t, d) * atk(t, 0.004)), rf(0.1, 0.3), rf(0.03, 0.4)); } return norm(b, 0.7); }
};
export const RECIPE = {
  hum: () => loopify(norm(bq(fill(4.25, (t) => { let v = 0; for (const [h, g] of [[1, 0.35], [2, 1], [3, 0.12], [4, 0.45], [6, 0.24], [8, 0.13], [12, 0.07], [18, 0.04]]) v += g * Math.sin(TAU * 60 * h * t + h); return v * (0.93 + 0.07 * Math.sin(TAU * 0.5 * t)) + nz() * 0.09; }), 'lp', 2600), 0.6)),
  lampbuzz: () => loopify(norm(fill(2.25, (t) => { const s = Math.sin(TAU * 120 * t); return (Math.sign(s) * Math.abs(s) ** 0.3 * 0.3 + nz() * 0.3 * Math.abs(s) ** 8) * (0.7 + 0.3 * Math.sin(TAU * 4 * t)); }), 0.5)),
  wind: () => loopify(norm(bq(fill(8.25, () => nz()), 'bp', (t) => 260 + 120 * Math.sin((t / 8) * TAU) + 60 * Math.sin((t / 8) * TAU * 3), 1.6), 0.6)),
  rumble: () => loopify(norm(bq(bq(fill(6.25, () => nz()), 'lp', 70, 0.8), 'lp', 90), 0.7)),
  machine: () => loopify(norm(fill(4.25, (t) => { const p = (t * 2) % 1; return Math.sin(TAU * 49 * t) * 0.5 + Math.sin(TAU * 98 * t + 1) * 0.3 + Math.sin(TAU * 147 * t) * 0.16 + nz() * 0.16 * ex(p, 0.12) + nz() * 0.03; }), 0.6)),
  generator: () => loopify(norm(drive(fill(2.25, (t) => { const p = (t * 24) % 1; return ex(p, 0.22) * Math.sin(TAU * 72 * t) + 0.35 * nz() * ex(p, 0.1) + 0.25 * Math.sin(TAU * 144 * t); }), 1.6), 0.6)),
  steam: () => loopify(norm(bq(bq(fill(2.25, () => nz()), 'hp', 1700), 'lp', 7000), 0.55)),
  arc: () => loopify(norm(bq(fill(2.25, (t) => { const s = Math.sin(TAU * 100 * t); return nz() * (rnd() < 0.02 ? 3 : Math.abs(s) ** 6); }), 'hp', 900), 0.6)),
  static: () => loopify(norm(bq(fill(3.25, (t) => nz() * (0.5 + 0.5 * Math.abs(Math.sin(t * 13) * Math.sin(t * 5.3))) + 0.3 * Math.sin(TAU * 1220 * t * (1 + 0.002 * Math.sin(t * 40)))), 'bp', 1900, 0.5), 0.55)),
  waterbed: () => loopify(norm(bq(fill(6.25, (t) => nz() * (0.6 + 0.4 * Math.sin((t / 6) * TAU * 3))), 'bp', (t) => 420 + 160 * Math.sin((t / 6) * TAU * 5), 0.8), 0.5)),
  liftmotor: () => loopify(norm(fill(3.25, (t) => Math.sin(TAU * 58 * t) * 0.6 + Math.sin(TAU * 116.4 * t) * 0.3 + Math.sin(TAU * 290 * t) * 0.07 + nz() * 0.06 + 0.2 * nz() * ex((t * 3) % 1, 0.03)), 0.6)),
  whisper: () => { const b = buf(6.4); for (let i = 0; i < 7; i++) add(b, phrase(4 + Math.floor(rnd() * 4), 130, 0.2, 0.985), rf(0.4, 1), i * 0.78 + rf(0, 0.3)); return loopify(norm(bq(b, 'hp', 700), 0.6), 0.4); },
  drip: () => { const f = rf(900, 1500); const b = fill(0.35, (t) => Math.sin(TAU * f * t * (1 + t * 3.5)) * ex(t, 0.035) * atk(t, 0.002)); add(b, burst(0.1, 0.004, 'hp', 3000), 0.2); return norm(b, 0.6); },
  creak: () => creak(rf(1.2, 2.4), rf(30, 60), rf(50, 110), [[rf(280, 420), 9, 1], [rf(700, 1000), 12, 0.6], [rf(1500, 2100), 14, 0.3]]),
  metalgroan: () => creak(rf(2.5, 4), rf(16, 26), rf(22, 45), [[rf(120, 170), 14, 1], [rf(310, 390), 22, 0.8], [rf(640, 760), 30, 0.5], [rf(1210, 1400), 34, 0.2]]),
  clang: () => norm(modal(2.5, [[rf(170, 230), 0.9, 1], [rf(420, 520), 0.7, 0.7], [rf(880, 1090), 0.45, 0.5], [rf(1600, 2100), 0.25, 0.4], [rf(3000, 3600), 0.12, 0.3]])),
  knock: () => { const b = buf(1.5); let t = 0.02; for (let i = 0; i < 3; i++) { add(b, burst(0.2, 0.016, 'lp', 380, 2), 1, t); add(b, modal(0.2, [[rf(95, 130), 0.05, 0.9]]), 1, t); t += rf(0.28, 0.5); } return norm(b, 0.75); },
  door_wood: () => { const b = buf(1.0); add(b, burst(0.1, 0.006, 'bp', 1900, 2), 0.7); add(b, creak(0.75, 45, 95, [[430, 10, 1], [980, 13, 0.6]]), 0.35, 0.08); return norm(b, 0.7); },
  door_close: () => { const b = buf(0.8); add(b, burst(0.4, 0.035, 'lp', 260, 1.4), 1.4); add(b, modal(0.5, [[86, 0.09, 0.9], [170, 0.06, 0.4]])); add(b, burst(0.06, 0.004, 'bp', 2200, 2), 0.7, 0.045); return norm(b, 0.8); },
  door_metal: () => { const b = buf(1.5); add(b, burst(0.1, 0.01, 'bp', 1500, 1.5), 1); add(b, modal(1.4, [[142, 0.3, 0.7], [377, 0.2, 0.4], [810, 0.12, 0.25]]), 1, 0.02); add(b, creak(0.9, 26, 60, [[310, 16, 1], [880, 22, 0.5]]), 0.35, 0.12); return norm(b, 0.75); },
  door_heavy: () => { const b = buf(2.6); add(b, bq(fill(2.2, (t) => nz() * atk(t, 0.1) * atk(2.2 - t, 0.3)), 'lp', 240), 1.4); add(b, creak(2, 14, 24, [[160, 12, 1], [420, 20, 0.6]]), 0.6, 0.1); add(b, modal(1, [[58, 0.3, 1], [133, 0.2, 0.6]]), 1, 2.0); return norm(b, 0.85); },
  door_stone: () => norm(bq(fill(1.7, (t) => nz() * (0.6 + 0.4 * Math.sin(t * 63)) * atk(t, 0.08) * atk(1.7 - t, 0.25)), 'bp', (t) => 300 + 200 * t, 0.7), 0.7),
  door_shutter: () => { const b = buf(1.9); for (let i = 0; i < 26; i++) add(b, modal(0.12, [[rf(700, 900), 0.02, 0.6], [rf(1700, 2300), 0.014, 0.5]]), rf(0.4, 1), i * 0.065); add(b, bq(fill(1.7, () => nz()), 'bp', 900, 0.5), 0.25); return norm(b, 0.7); },
  locker: () => { const b = buf(0.9); add(b, burst(0.05, 0.005, 'bp', 2600, 2), 0.6); add(b, modal(0.8, [[213, 0.14, 0.8], [468, 0.1, 0.5], [1120, 0.06, 0.3]]), 0.8, 0.05); return norm(b, 0.6); },
  drawer: () => { const b = bq(fill(0.6, (t) => nz() * atk(t, 0.05) * atk(0.5 - t, 0.1)), 'bp', (t) => 700 + 900 * t, 1); add(b, modal(0.2, [[190, 0.05, 0.6], [520, 0.03, 0.4]]), 0.4, 0.42); return norm(b, 0.6); },
  rummage: () => { const b = buf(1.3); for (let i = 0; i < 9; i++) add(b, burst(0.18, rf(0.02, 0.06), 'bp', rf(900, 3200), 0.8), rf(0.3, 1), rf(0, 1.05)); return norm(b, 0.55); },
  click: () => { const b = burst(0.09, 0.003, 'bp', 2900, 2); add(b, burst(0.06, 0.004, 'bp', 1500, 2), 0.8, 0.028); return norm(b, 0.6); },
  breaker: () => { const b = buf(1.2); add(b, burst(0.2, 0.012, 'bp', 900, 1), 1); add(b, modal(1.1, [[118, 0.16, 1], [240, 0.12, 0.5], [655, 0.06, 0.3]]), 1, 0.01); add(b, fill(1, (t) => Math.sin(TAU * 120 * t * (1 - t * 0.35)) * ex(t, 0.25)), 0.4, 0.03); return norm(b, 0.85); },
  pickup: () => { const b = burst(0.18, 0.02, 'bp', 1700, 1); add(b, burst(0.1, 0.01, 'bp', 3300, 1.5), 0.6, 0.06); return norm(b, 0.45); },
  paper: () => { const b = buf(0.6); for (let i = 0; i < 7; i++) add(b, burst(0.14, rf(0.01, 0.04), 'hp', rf(2200, 4200)), rf(0.3, 1), rf(0, 0.4)); return norm(b, 0.4); },
  battery: () => { const b = burst(0.06, 0.004, 'bp', 2100, 2); add(b, burst(0.09, 0.006, 'bp', 1300, 2), 1, 0.16); add(b, burst(0.05, 0.003, 'bp', 3000, 2), 0.8, 0.33); const o = buf(0.5); add(o, b); add(o, burst(0.08, 0.004, 'bp', 2700, 2), 0.9, 0.36); return norm(o, 0.55); },
  drink: () => { const b = buf(1.2); for (const t of [0.05, 0.42, 0.8]) add(b, fill(0.25, (x) => Math.sin(TAU * (170 + 260 * x) * x) * ex(x, 0.05)), 0.9, t); return norm(b, 0.45); },
  bandage: () => norm(bq(fill(1.1, (t) => nz() * Math.abs(Math.sin(t * 8.5)) ** 3), 'bp', 2100, 0.8), 0.4),
  glass: () => { const b = burst(1.1, 0.03, 'hp', 2500); for (let i = 0; i < 22; i++) add(b, modal(0.3, [[rf(2600, 7800), rf(0.02, 0.09), 1]]), rf(0.1, 0.5), rf(0, 0.45) ** 1.5); return norm(b, 0.8); },
  thud: () => { const b = burst(0.5, 0.04, 'lp', 190, 1.3); add(b, burst(0.3, 0.05, 'bp', 700, 0.7), 0.3); return norm(b, 0.8); },
  objfall: () => { const b = buf(1.1); let t = 0; for (let i = 0; i < 5; i++) { add(b, burst(0.2, 0.02, 'bp', rf(350, 1100), 1.4), 1 / (i + 1), t); t += 0.24 / (i * 0.6 + 1); } return norm(b, 0.8); },
  valve: () => creak(1.4, 60, 150, [[620, 14, 1], [1340, 18, 0.8], [2500, 20, 0.4]], 0.5),
  zap: () => norm(bq(fill(0.7, (t) => nz() * (rnd() < 0.2 ? 2 : 0.3) * ex(t, 0.13) + 0.6 * Math.sign(Math.sin(TAU * 100 * t)) * ex(t, 0.1)), 'hp', 500), 0.8),
  spark: () => { const b = buf(0.5); for (let i = 0; i < 12; i++) add(b, burst(0.05, 0.002, 'hp', 2500), rf(0.2, 1), rf(0, 0.4)); return norm(b, 0.5); },
  beep: () => norm(tone(0.12, 1180, 0.2, 0.004, [1, 0, 0.25]), 0.3), deny: () => { const b = buf(0.5); add(b, tone(0.16, 196, 0.3, 0.004, [1, 0.5, 0.4, 0.2])); add(b, tone(0.22, 185, 0.3, 0.004, [1, 0.5, 0.4, 0.2]), 1, 0.2); return norm(b, 0.4); },
  ok: () => { const b = buf(1.4); [392, 523, 659].forEach((f, i) => add(b, tone(1, f, 0.35, 0.01, [1, 0.2, 0.1]), 0.7, i * 0.11)); return norm(b, 0.4); },
  ding: () => norm(modal(2.4, [[1046, 0.7, 1], [2093, 0.4, 0.3], [2637, 0.25, 0.2]]), 0.5), chime: () => { const b = buf(3.6); [[784, 0], [659, 0.55], [523, 1.1], [587, 1.65]].forEach(([f, t]) => add(b, modal(1.9, [[f, 0.6, 1], [f * 2.01, 0.3, 0.3], [f * 2.99, 0.15, 0.12]]), 0.7, t)); return norm(bq(bq(b, 'hp', 420), 'lp', 3200), 0.6); },
  bell: () => norm(modal(2.6, [[2217, 0.75, 1], [2231, 0.7, 0.6], [4680, 0.35, 0.4], [7100, 0.12, 0.25]]), 0.6),
  ring: () => { const b = buf(4); for (const o of [0, 2]) for (let i = 0; i < 24; i++) add(b, modal(0.12, [[1310, 0.06, 1], [1620, 0.05, 0.8], [3300, 0.03, 0.3]]), 0.6, o + i * 0.045); return norm(b, 0.55); },
  heart: () => { const b = buf(0.62); add(b, fill(0.22, (t) => Math.sin(TAU * (58 - 60 * t) * t) * ex(t, 0.055) * atk(t, 0.006))); add(b, fill(0.2, (t) => Math.sin(TAU * (50 - 50 * t) * t) * ex(t, 0.045) * atk(t, 0.006)), 0.65, 0.23); return norm(b, 0.9); },
  breath_in: () => norm(bq(fill(0.75, (t) => nz() * Math.sin((t / 0.75) * Math.PI) ** 1.4), 'bp', (t) => 900 + 900 * t, 1.1), 0.35), breath_out: () => norm(bq(fill(0.9, (t) => nz() * Math.sin((t / 0.9) ** 0.6 * Math.PI) ** 1.4), 'bp', (t) => 1100 - 600 * t, 1), 0.35),
  gasp: () => norm(voice(0.55, (t) => 210 + 120 * t, ['a', 'a', 'e'], 0.86).map((v, i) => v * Math.sin((i / SR / 0.55) * Math.PI)), 0.6), hurt: () => { const b = voice(0.45, (t) => 170 - 110 * t, ['a', 'o', 'u'], 0.35); return norm(b.map((v, i) => v * atk(i / SR, 0.01) * ex(i / SR, 0.16)), 0.7); },
  // creatures
  hark_click: () => { const b = buf(0.9), n = 5 + Math.floor(rnd() * 5); let t = 0; for (let i = 0; i < n; i++) { add(b, modal(0.09, [[rf(620, 760), 0.012, 1], [rf(1500, 1900), 0.008, 0.6], [rf(2900, 3500), 0.005, 0.4]]), 1, t); t += 0.11 - i * 0.008 + rf(0, 0.02); } return norm(b, 0.7); },
  hark_growl: () => { const b = voice(2.2, (t) => 38 + 9 * Math.sin(t * 5) + 8 * t, ['o', 'u', 'o', 'a', 'o'], 0.42, 0.7); return norm(drive(b.map((v, i) => v * 6 * Math.sin((i / b.length) * Math.PI) ** 0.7), 1.4), 0.85); },
  hark_scream: () => { const b = buf(1.9); for (const d of [1, 1.19, 1.44, 0.51]) add(b, voice(1.9, (t) => d * (330 + 420 * Math.min(1, t * 3) - 190 * t + 26 * Math.sin(t * 90)), ['o', 'a', 'e', 'a', 'o'], 0.4, 0.5), 0.7); return norm(drive(b.map((v, i) => v * 4 * atk(i / SR, 0.03) * atk(1.9 - i / SR, 0.5)), 1.8), 0.95); },
  hark_step: () => { const b = burst(0.2, 0.02, 'lp', 330, 1.4); add(b, burst(0.08, 0.004, 'bp', rf(2600, 3600), 1.5), 0.55, 0.012); return norm(b, 0.75); },
  vigil_hum: () => loopify(norm(fill(5.25, (t) => { let v = 0; for (const f of [97, 103.5, 145, 217.5, 306]) v += Math.sin(TAU * f * t + 2 * Math.sin(t * 0.8 + f)); return v * 0.2 * (0.7 + 0.3 * Math.sin(TAU * 0.4 * t)) + nz() * 0.03; }), 0.5)),
  vigil_rush: () => { const b = bq(fill(1.6, (t) => nz() * (t / 1.6) ** 2), 'bp', (t) => 250 + 2200 * (t / 1.6) ** 2, 1.2); for (const f of [622, 659, 698, 1318]) add(b, fill(1.6, (t) => Math.sin(TAU * f * t) * (t / 1.6) ** 3), 0.28); return norm(b, 0.95); },
  tenant_murmur: () => phrase(6 + Math.floor(rnd() * 4), 92, 0.14, 0.4), tenant_neck: () => { const b = buf(1); for (let i = 0; i < 11; i++) add(b, modal(0.05, [[rf(500, 1500), 0.006, 1], [rf(2000, 3800), 0.004, 0.6]]), rf(0.3, 1), rf(0, 0.8)); return norm(b, 0.8); },
  tenant_scream: () => { const b = buf(1.7); for (const d of [1, 0.985, 1.33]) add(b, voice(1.7, (t) => d * (410 - 170 * t) * (1 + 0.05 * Math.sin(t * 55)), ['a', 'a', 'e', 'a'], 0.3, 0.3), 1); return norm(drive(b.map((v, i) => v * 4 * atk(i / SR, 0.02) * atk(1.7 - i / SR, 0.4)), 1.5), 0.95); },
  concierge_laugh: () => { const b = buf(2.4); for (let i = 0; i < 7; i++) add(b, voice(0.24, (t) => 128 - i * 7 - 90 * t, ['m', 'o', 'm'], 0.4).map((v, j) => v * Math.sin((j / SR / 0.24) * Math.PI)), 1 - i * 0.09, i * 0.3 + rf(0, 0.03)); return norm(b, 0.7); },
  concierge_drag: () => norm(bq(fill(1.0, (t) => nz() * Math.sin(t * Math.PI) ** 0.7 * (0.7 + 0.3 * Math.sin(t * 90))), 'bp', 540, 0.8), 0.6),
  helpme: () => phrase(3, 245, 0.16, 0.22), childhum: () => { const b = buf(4.4); [0, 3, 5, 3, 0, -2].forEach((n, i) => add(b, voice(0.75, (t) => 392 * 2 ** (n / 12) * (1 + 0.012 * Math.sin(t * 34)), ['m', 'u', 'm'], 0.18).map((v, j) => v * Math.sin((j / SR / 0.75) * Math.PI) ** 0.6), 1, i * 0.68)); return norm(b, 0.5); },
  sting: () => { const b = buf(3.2); for (const f of [233, 247, 262, 494, 523, 988]) add(b, fill(3.2, (t) => (((t * f) % 1) - 0.5) * atk(t, 0.01) * ex(t, 0.8) * (1 + 0.3 * Math.sin(t * 40))), 0.5); add(b, burst(1.2, 0.2, 'lp', 90, 1), 3); return norm(bq(b, 'lp', 4200), 0.85); },
  swell: () => { const b = buf(5); for (const f of [110, 116.5, 164.8, 233]) add(b, fill(5, (t) => Math.sin(TAU * f * t + Math.sin(t * 3)) * Math.sin((t / 5) * Math.PI) ** 2), 0.5); add(b, bq(fill(5, (t) => nz() * Math.sin((t / 5) * Math.PI) ** 3), 'bp', 600, 0.8), 0.4); return norm(b, 0.6); },
  boom: () => { const b = burst(2.4, 0.5, 'lp', 75, 1.2); add(b, fill(2, (t) => Math.sin(TAU * (48 - 9 * t) * t) * ex(t, 0.6)), 1.2); return norm(b, 0.95); },
  powerdown: () => norm(fill(2.6, (t) => { const f = 120 * Math.exp(-t * 0.9); return (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * 2 * f * t) + 0.2 * nz() * ex(t, 0.4)) * ex(t, 0.9); }), 0.8), powerup: () => norm(fill(2.4, (t) => (Math.sin(TAU * (30 + 45 * Math.min(1, t)) * t) + 0.5 * Math.sin(TAU * (60 + 90 * Math.min(1, t)) * t)) * atk(t, 0.8) * atk(2.4 - t, 0.5)), 0.8),
  crowbar: () => { const b = creak(1.1, 30, 90, [[340, 10, 1], [900, 14, 0.7]]); const o = buf(1.6); add(o, b, 0.7); add(o, burst(0.4, 0.03, 'bp', 700, 1), 1.3, 1.05); add(o, modal(0.5, [[160, 0.12, 1], [390, 0.08, 0.6]]), 0.8, 1.05); return norm(o, 0.85); },
  splash: () => { const b = bq(fill(1.5, (t) => nz() * atk(t, 0.02) * ex(t, 0.35)), 'bp', (t) => 1300 * ex(t, 0.6) + 350, 0.7); return norm(b, 0.8); }, flare: () => loopify(norm(bq(fill(2.25, (t) => nz() * (0.6 + 0.4 * rnd())), 'bp', 3300, 0.6), 0.4))
};
for (const s in steps) RECIPE['step_' + s] = steps[s];
export const VARIANTS = { creak: 3, metalgroan: 2, drip: 4, tenant_murmur: 3, hark_click: 3, hark_step: 3, clang: 2, spark: 2, helpme: 2 }; for (const s in steps) VARIANTS['step_' + s] = 5;
export function render(name, v = 0) { seed = 1 + ((name.length * 7919 + name.charCodeAt(0) * 131 + name.charCodeAt(name.length - 1) * 977 + v * 104729) % 2147480000); return RECIPE[name](); }
export function impulse(sec, dampK) { const n = Math.floor(sec * SR * 1.4), L = new Float32Array(n), R = new Float32Array(n); let l = 0, r = 0; for (let i = 0; i < n; i++) { const t = i / SR, e = Math.exp((-6.9 * t) / sec), k = Math.min(0.95, dampK + t * 0.25); l = l * k + nz() * (1 - k); r = r * k + nz() * (1 - k); L[i] = l * e; R[i] = r * e; } for (const [t, g] of [[0.007, 0.6], [0.013, 0.45], [0.021, 0.4], [0.034, 0.3]]) { L[Math.floor(t * SR)] += g; R[Math.floor(t * SR * 1.17)] += g; } return [L, R]; }
export { SR };
