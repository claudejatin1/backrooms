// Mixer, positional playback, occlusion, room reverb and the generative score.
import { render, impulse, SR, VARIANTS } from './Synth.js';
import { clamp, lerp } from '../core/util.js';

export class AudioManager {
  constructor(settings) { this.s = settings; this.ctx = null; this.cache = new Map(); this.live = new Set(); this.loops = new Set(); this.map = null; this.lx = this.ly = this.lz = 0; this.fear = 0; this.san = 1; this.hrtf = true; }
  // must be called from a tap or key press
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { this.ctx = new C({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx, g = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 5; this.comp.attack.value = 0.004; this.comp.release.value = 0.2; this.comp.connect(c.destination);
    this.master = g(1, this.comp); this.warp = c.createBiquadFilter(); this.warp.type = 'lowpass'; this.warp.frequency.value = 18000; this.warp.connect(this.master);
    this.bus = { music: g(1, this.master), env: g(1, this.warp), sfx: g(1, this.warp) }; this.conv = c.createConvolver(); this.wet = g(0.4, this.warp); this.conv.connect(this.wet); this.send = g(1, this.conv);
    this.setReverb(...(this._rv || [0.8, 0.4])); this.volumes(); this._score(); c.resume?.().catch(() => {});
  }
  suspend(v) { if (this.ctx) (v ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
  volumes() { if (!this.ctx) return; const v = this.s.audio, t = this.ctx.currentTime; this.master.gain.setTargetAtTime(v.master * v.master, t, 0.05); this.bus.music.gain.setTargetAtTime(v.music ** 2 * 1.2, t, 0.05); this.bus.env.gain.setTargetAtTime(v.env ** 2 * 1.2, t, 0.05); this.bus.sfx.gain.setTargetAtTime(v.sfx ** 2 * 1.3, t, 0.05); }
  setReverb(sec, wet, damp = 0.45) { this._rv = [sec, wet, damp]; if (!this.ctx) return; const rate = this.ctx.sampleRate, k = SR / rate, ch = impulse(sec, damp), n = Math.floor((ch[0].length - 1) / k), b = this.ctx.createBuffer(2, n, rate); ch.forEach((d, c) => { const o = b.getChannelData(c); for (let i = 0; i < n; i++) { const q = i * k, j = q | 0; o[i] = d[j] + (d[j + 1] - d[j]) * (q - j); } }); this.conv.buffer = b; this.wet.gain.value = wet; }
  buffer(name, v) { const k = name + v; let b = this.cache.get(k); if (!b) { const d = render(name, v); b = this.ctx.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); this.cache.set(k, b); } return b; }
  // Pre-renders a few sounds per call so nothing hitches the first time it plays.
  warm(names) { if (!this.ctx) return; this._w = names.flatMap((n) => Array.from({ length: VARIANTS[n] || 1 }, (_, i) => [n, i])); }
  // o: {x,y,z, vol, rate, bus, loop, ref, max, wet, delay}
  play(name, o = {}) {
    if (!this.ctx || this.ctx.state === 'closed') return null; if (!o.loop && this.live.size > 30) return null; const c = this.ctx, d = o.x !== undefined ? Math.hypot(o.x - this.lx, o.z - this.lz) : 0, max = o.max || 38; if (!o.loop && d > max) return null;
    const src = c.createBufferSource(); src.buffer = this.buffer(name, o.v ?? Math.floor(Math.random() * (VARIANTS[name] || 1))); src.loop = !!o.loop; src.playbackRate.value = (o.rate || 1) * (o.loop ? 1 : 0.96 + Math.random() * 0.08) * lerp(0.9, 1, this.san);
    const gain = c.createGain(); gain.gain.value = o.fade ? 0.0001 : o.vol ?? 1; const h = { src, gain, vol: o.vol ?? 1, ...o, name, dead: false }; const lp = (h.lp = c.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 20000; src.connect(lp).connect(gain); let out = gain;
    if (o.x !== undefined) { const p = (h.pan = c.createPanner()); p.panningModel = this.hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'exponential'; p.refDistance = o.ref || 1.6; p.rolloffFactor = o.roll || 1.25; this._pos(p, o.x, o.y ?? 1.2, o.z); gain.connect(p); out = p; this._occ(h, true); }
    out.connect(this.bus[o.bus || 'sfx']); const w = c.createGain(); w.gain.value = (o.wet ?? 0.5) * (o.x !== undefined ? clamp(0.35 + d / 20, 0, 1) : 0.5); gain.connect(w).connect(this.send); h.w = w;
    const end = () => { h.dead = true; this.live.delete(h); this.loops.delete(h); try { gain.disconnect(); w.disconnect(); h.pan?.disconnect(); } catch { /* already gone */ } }; src.onended = end; src.start(c.currentTime + (o.delay || 0), o.loop ? Math.random() * src.buffer.duration : 0); if (o.fade) gain.gain.setTargetAtTime(h.vol, c.currentTime, o.fade); (o.loop ? this.loops : this.live).add(h);
    h.stop = (f = 0.15) => { if (h.dead) return; gain.gain.setTargetAtTime(0, c.currentTime, f / 3); try { src.stop(c.currentTime + f + 0.05); } catch { /* not started */ } }; h.move = (x, y, z) => { h.x = x; h.y = y; h.z = z; if (h.pan) this._pos(h.pan, x, y, z); }; h.setVol = (v, k = 0.12) => { h.vol = v; gain.gain.setTargetAtTime(v, c.currentTime, k); }; h.setRate = (r, k = 0.1) => src.playbackRate.setTargetAtTime(r, c.currentTime, k); return h;
  }
  _pos(p, x, y, z) { if (p.positionX) { const t = this.ctx.currentTime; p.positionX.setTargetAtTime(x, t, 0.02); p.positionY.setTargetAtTime(y, t, 0.02); p.positionZ.setTargetAtTime(z, t, 0.02); if (!p._i) { p._i = 1; p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } } else p.setPosition(x, y, z); }
  // walls muffle what is behind them
  _occ(h, now) { if (!this.map || h.x === undefined) return; const m = this.map, blocked = !m.los(this.lx, this.lz, h.x, h.z, 9, 9, this.doorClosed); const f = blocked ? 900 : 16000, t = this.ctx.currentTime; if (now) h.lp.frequency.value = f; else h.lp.frequency.setTargetAtTime(f, t, 0.18); }
  listener(cam, dt) {
    if (!this.ctx) return; const L = this.ctx.listener, e = cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14]; this.lx = x; this.ly = y; this.lz = z;
    if (L.positionX) { L.positionX.value = x; L.positionY.value = y; L.positionZ.value = z; L.forwardX.value = -e[8]; L.forwardY.value = -e[9]; L.forwardZ.value = -e[10]; L.upX.value = e[4]; L.upY.value = e[5]; L.upZ.value = e[6]; } else { L.setPosition(x, y, z); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
    if (this._w?.length) { const [n, v] = this._w.shift(); this.buffer(n, v); }
    this._ot = (this._ot || 0) - dt; if (this._ot < 0) { this._ot = 0.16; for (const h of this.loops) this._occ(h); for (const h of this.live) this._occ(h); this._mix(); }
  }
  stopAll(f = 0.4) { for (const h of [...this.loops, ...this.live]) h.stop(f); }
  // ---- score: slow beating drones; a second layer of close intervals rises with danger ----
  _score() {
    const c = this.ctx, out = (this.mus = c.createGain()); out.gain.value = 0; const lp = (this.mlp = c.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 1.2; lp.connect(out); out.connect(this.bus.music); const w = c.createGain(); w.gain.value = 0.5; out.connect(w).connect(this.send);
    const mk = (type, g0, to) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = g0; o.connect(g).connect(to); o.start(); return { o, g }; }; this.pad = [0, 1, 2, 3].map((i) => mk(i < 2 ? 'sawtooth' : 'triangle', 0.07, lp)); this.dgain = c.createGain(); this.dgain.gain.value = 0; const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 900; hp.Q.value = 0.5; this.dgain.connect(hp).connect(out); this.dread = [0, 1, 2, 3, 4].map(() => mk('sawtooth', 0.05, this.dgain)); this.key(41, [0, 7, 12, 15]);
    const pulse = c.createOscillator(), pg = (this.pulse = c.createGain()), d = c.createGain(); pulse.frequency.value = 1.6; d.gain.value = 0; pulse.connect(d.gain); const sub = c.createOscillator(); sub.frequency.value = 43; sub.connect(d).connect(pg); pg.gain.value = 0; pg.connect(out); sub.start(); pulse.start(); this.pulseO = pulse;
  }
  key(root, iv) { this._k = [root, iv]; if (!this.ctx) return; const t = this.ctx.currentTime; this.pad.forEach((p, i) => p.o.frequency.setTargetAtTime(root * 2 ** ((iv[i] + (i === 1 ? 0.06 : 0)) / 12), t, 1.5)); [24, 25, 30, 31, 37].forEach((n, i) => this.dread[i].o.frequency.setTargetAtTime(root * 2 ** ((n + i * 0.04) / 12), t, 1)); }
  _mix() { if (!this.pulse) return; const t = this.ctx.currentTime, f = this.fear, a = this.musicOn ?? 0; this._sil = this._sil ?? 0; this.mus.gain.setTargetAtTime(a * (0.5 + 0.5 * Math.sin(t * 0.05) ** 2) * (1 - this._sil), t, 1.2); this.mlp.frequency.setTargetAtTime(260 + 900 * f + 140 * Math.sin(t * 0.13), t, 0.8); this.dgain.gain.setTargetAtTime(clamp((f - 0.25) * 1.3) * 0.9, t, 0.5); this.pulse.gain.setTargetAtTime(clamp((f - 0.5) * 2) * 1.6, t, 0.4); this.pulseO.frequency.setTargetAtTime(1.3 + f * 1.5, t, 0.6); this.warp.frequency.setTargetAtTime(lerp(2600, 18000, clamp(this.san * 1.5)), t, 0.6); this.wet.gain.setTargetAtTime((this._rv?.[1] || 0.4) * lerp(1.9, 1, this.san), t, 0.8); }
  silence(sec) { this._sil = 1; for (const h of this.loops) if (h.bed) h.setVol(h.base * 0.08, 0.5); clearTimeout(this._st); this._st = setTimeout(() => { this._sil = 0; for (const h of this.loops) if (h.bed && !h.dead) h.setVol(h.base, 1.5); }, sec * 1000); }
  bed(name, vol, o = {}) { const h = this.play(name, { loop: true, vol, bus: 'env', fade: 1.2, wet: 0.15, ...o }); if (h) { h.bed = true; h.base = vol; } return h; }
}
