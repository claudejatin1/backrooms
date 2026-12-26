// Owns the frame loop, the state machine and the hand-over between floors.
import * as THREE from 'three';
import { clamp, damp, nextFrame } from './core/util.js';
import { Settings } from './core/Settings.js';
import { SaveManager } from './core/SaveManager.js';
import { InputManager } from './core/InputManager.js';
import { G } from './render/Uniforms.js';
import { TextureBaker } from './render/TextureBaker.js';
import { MaterialFactory } from './render/Materials.js';
import { PostFX } from './render/PostFX.js';
import { Water } from './render/Water.js';
import { PRESETS, ORDER, detect } from './render/Quality.js';
import { LightingSystem } from './render/LightingSystem.js';
import { World } from './world/World.js';
import './world/Fixtures.js';
import { AudioManager } from './audio/AudioManager.js';
import { Player } from './player/Player.js';
import { SurvivalSystem } from './player/SurvivalSystem.js';
import { Inventory } from './player/Inventory.js';
import { Interaction, Items } from './play/Interaction.js';
import { Effects } from './play/Effects.js';
import { Hazards } from './play/Hazards.js';
import { Director } from './play/Director.js';
import { EntityManager } from './entities/EntityManager.js';
import { UIManager } from './ui/UIManager.js';
import { LEVELS } from './levels/index.js';
import MENU from './levels/menu.js';

// dmg: damage taken; see/ear: senses; aggr: pressure; delay: first arrivals; bat/san: drain
const DIFF = {
  easy: { name: 'easy', dmg: 0.65, see: 0.7, ear: 0.75, aggr: 0.7, spd: 0.9, delay: 1.5, bat: 0.7, san: 0.65, stam: 9, supply: 1.5 },
  normal: { name: 'normal', dmg: 1, see: 1, ear: 1, aggr: 1, spd: 1, delay: 1, bat: 1, san: 1, stam: 11, supply: 1 },
  hard: { name: 'hard', dmg: 1.3, see: 1.25, ear: 1.25, aggr: 1.35, spd: 1.06, delay: 0.65, bat: 1.4, san: 1.35, stam: 13, supply: 0.6 }
};
const SOUNDS = ['step_carpet', 'step_concrete', 'step_metal', 'step_tile', 'step_wood', 'click', 'door_close', 'paper', 'pickup', 'locker', 'breath_in', 'breath_out', 'heart', 'hurt', 'glass', 'sting', 'boom', 'powerdown', 'creak', 'knock', 'clang', 'whisper', 'tenant_murmur', 'vigil_rush', 'vigil_hum'];

export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas; this.settings = new Settings(); this.save = new SaveManager(); this.input = new InputManager(canvas, this.settings);
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }));
    r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.debug.checkShaderErrors = false;
    if (!localStorageHas('unlet.settings.v1')) this.settings.gfx.auto = detect(r.getContext());
    this.baker = new TextureBaker(r); this.mats = new MaterialFactory(); this.post = new PostFX(r); this.audio = new AudioManager(this.settings);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(this.settings.gfx.fov, 1, 0.05, 130); this.scene.add(this.cam);
    this.time = 0; this.state = 'load'; this.dyn = 1; this.fps = 60; this.flags = {}; this.taken = new Set(); this.floor = 0; this.waterY = -10; this.stat = { t: 0 }; this.diff = DIFF.normal; this.trailPts = []; this.ripples = []; this.ft = [];
    this.surv = new SurvivalSystem(this); this.inv = new Inventory(this); this.light = new LightingSystem(this); this.player = new Player(this); this.items = new Items(this); this.act = new Interaction(this); this.fx = new Effects(this); this.haz = new Hazards(this); this.ents = new EntityManager(this); this.dir = new Director(this); this.cam.add(this.light.holder);
    this.q = {}; this.kit = { baker: this.baker, mats: this.mats, q: this.q }; this.applyQuality(); this.baker.size = this.q.tex; G.uNoise.value = this.baker.noise();
    this.ui = new UIManager(this, uiRoot); this._bind(); addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'play') this.pause(); this.audio.suspend(true); } else this.audio.suspend(false); });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.state = 'lost'; this.ui.error('The graphics driver stopped responding. Your progress is saved. If this keeps happening, choose a lower quality preset in Settings.'); });
  }
  async start() { await this.menuWorld(); this.ui.menu(); this.ui.orient(); this.last = performance.now(); const f = (t) => { requestAnimationFrame(f); this.frame(t); }; requestAnimationFrame(f); }

  // ---- quality ----
  get qName() { return this.settings.gfx.preset === 'auto' ? this.settings.gfx.auto : this.settings.gfx.preset; }
  // Cheap settings apply at once. Texture size and material model wait for the next world build.
  applyQuality(user) {
    const p = PRESETS[this.qName] || PRESETS.medium, keep = this.world ? { tex: this.q.tex, pbr: this.q.pbr, decal: this.q.decal, sign: this.q.sign } : {}; if (this.world && user && (p.tex !== keep.tex || p.pbr !== keep.pbr)) this.stale = true;
    Object.assign(this.q, p, keep); this.dyn = 1; this.post.setQuality(this.q); this.mats.setQuality({ pbr: this.q.pbr, detail: p.detail, lampref: p.lampref, atmos: p.steps > 0, dyn: p.dyn }); this.r.shadowMap.enabled = p.shadow > 0; this.light.quality(p); this.audio.hrtf = p.particles > 0.2; this.resize(); this.look();
  }
  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), d = Math.min(devicePixelRatio || 1, 2.5), q = this.q; let s = d * q.scale; const px = w * h * s * s; if (px > q.maxPix) s *= Math.sqrt(q.maxPix / px); s *= this.dyn; const W = Math.max(160, Math.round(w * s)), H = Math.max(90, Math.round(h * s));
    this.r.setPixelRatio(1); if (this.canvas.width !== W || this.canvas.height !== H) this.r.setSize(W, H, false); this.post.resize(W, H); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.water?.resize(W, H, q);
  }
  look() { const u = this.post.u, t = this.level?.theme || {}, g = this.settings.gfx; u.uExp.value = t.exposure || 1; u.uTint.value.set(...(t.tint || [1, 1, 1])); u.uLift.value.set(...(t.lift || [0, 0, 0])); u.uSat.value = t.sat ?? 1; u.uCon.value = t.con ?? 0.35; u.uBri.value = 1 / g.bright; u.uGrain.value = 0.055 * g.grain; u.uBloom.value = t.bloom ?? 0.5; }
  // Holds the frame rate by trading resolution first, then the preset when on automatic.
  _govern(ms) {
    this.fps = damp(this.fps, 1000 / Math.max(1, ms), 1.5, ms / 1000); if (this.state !== 'play' || ms > 250) return; this.ft.push(ms); if (this.ft.length < 45) return; const a = this.ft.sort((x, y) => x - y)[Math.floor(this.ft.length * 0.6)]; this.ft = []; if (!this.settings.gfx.adaptive) return; const goal = this.input.touch ? 30 : 23;
    if (a > goal) { this.good = 0; if (this.dyn > 0.62) { this.dyn = Math.max(0.6, this.dyn * clamp(Math.sqrt(goal / a), 0.8, 0.95)); this.resize(); } else if (this.settings.gfx.preset === 'auto' && a > goal * 1.35 && (this.bad = (this.bad || 0) + 1) > 2) { const i = ORDER.indexOf(this.settings.gfx.auto); this.bad = 0; if (i > 0) { this.settings.gfx.auto = ORDER[i - 1]; this.settings.save(); this.applyQuality(); } } } else { this.bad = 0; if (a < goal * 0.66 && this.dyn < 1 && ++this.good > 3) { this.good = 0; this.dyn = Math.min(1, this.dyn + 0.07); this.resize(); } }
  }

  // ---- runs ----
  key(id) { return this.floor + ':' + id; }
  flag(id) { return !!this.flags['@' + this.key(id)]; }
  setFlag(id) { this.flags['@' + this.key(id)] = 1; }
  levelSeed(l) { return ((this.seed * 2654435761 + l * 40503 + 17) >>> 0) || 1; }
  newRun(level, seed) {
    this.seed = seed || 1 + Math.floor(Math.random() * 899999999); this.diff = DIFF[this.settings.game.difficulty] || DIFF.normal; this.inv.clear(); this.surv.reset(); this.light.battery = 100; this.light.on = false; this.light.level = 1; this.stat = { t: 0 }; this.flags = {}; this.taken = new Set(); this.floor = 0;
    if (level > 0) { this.inv.c = { flashlight: 1, battery: 2, medkit: 1, bottle: 1 }; this.light.on = true; } this.loadLevel(level, null, true);
  }
  snapshot() { const p = this.player, s = this.surv; return { v: 1, level: this.level.id, seed: this.seed, diff: this.diff.name, floor: this.floor, flags: this.flags, taken: [...this.taken], inv: this.inv.dump(), s: [s.health, s.stamina, s.sanity], light: [this.light.battery, this.light.level, this.light.on], pos: p.hidden ? [p.ret.x, p.ret.z, p.yaw] : [p.x, p.z, p.yaw], stat: this.stat, entered: true }; }
  autosave() { if (this.state === 'dead' || this.state === 'win' || !this.level || this.level.id < 0) return; this.save.saveRun(this.snapshot()); }
  continueRun() { const r = this.save.run(); if (r) this.restore(r); else this.newRun(0); }
  restore(r, soft) {
    this.seed = r.seed; this.diff = DIFF[r.diff] || DIFF.normal; this.flags = { ...r.flags }; this.taken = new Set(r.taken || []); this.floor = r.floor || 0; this.inv.clear(); this.inv.load(r.inv); this.surv.reset(); [this.surv.health, this.surv.stamina, this.surv.sanity] = r.s || [100, 100, 100]; if (soft) { this.surv.health = Math.max(65, this.surv.health); this.surv.sanity = Math.max(55, this.surv.sanity); } const l = r.light || [100, 1, false]; this.light.battery = soft ? Math.max(35, l[0]) : l[0]; this.light.level = l[1]; this.light.on = l[2]; this.stat = r.stat || { t: 0 }; this.loadLevel(r.level, r.pos, !r.entered);
  }
  retry() { const r = this.save.run(); if (r) this.restore(r, true); else this.newRun(this.level.id); }
  next() { const r = this.save.run(); if (this.level.id >= LEVELS.length - 1 || !r) this.newRun(0); else this.restore(r); }

  async loadLevel(id, pos, fresh) {
    if (this.loading) return; this.loading = true; this.state = 'load'; this.input.active = false; this.audio.stopAll(0.5); const L = LEVELS[id];
    try {
      this.ui.loading(L, 0.02, true); await nextFrame(); await nextFrame(); this.level = L; await this._build(L, this.levelSeed(id), { supply: this.diff.supply, floor: this.floor, hard: this.diff.name === 'hard' });
      const s = pos ? { x: pos[0], z: pos[1], yaw: pos[2] } : this.gen.spawn; this.player.reset(s.x, s.z, s.yaw); this.surv.tilt = 0; this.items.build(this.gen, this.taken); this.act.build(this.gen); this.haz.build(this.gen); this.logic = L.setup ? L.setup(this) : {}; this.ents.prepare(L); if (pos) for (const q of this.ents.queue) q.t *= 0.45; this.dir.reset(); this.ui.guide.reset(); this.trailPts = [];
      this._sound(L); this.audio.warm(SOUNDS); this.ui.loading(L, 0.97); await nextFrame(); this._prime(); this.ui.hud(); if (fresh || !pos) this.autosave();
      await this.ui.fade(1, 0.25); this.loading = false; this.resume(); this.ui.fade(0, 1.6); if (fresh || !pos) { this.ui.title(L); if (L.intro) this.ui.sub(L.intro, 7); if (id === 0) { setTimeout(() => this.ui.hint('move'), 5000); } } this.dir.calmT = 30;
    } catch (e) { this.loading = false; console.error(e); this.ui.error('Something went wrong while building this floor. Reloading usually fixes it. Your progress is saved.'); }
  }
  // same floor again with new texture sizes, or another storey of the same building
  async rebuild(floor = this.floor, pos) { const s = this.snapshot(); s.floor = floor; if (pos) s.pos = pos; this.restore(s); }
  async _build(L, seed, o) {
    const p = PRESETS[this.qName]; Object.assign(this.q, p); this.stale = false; this.clearWorld(); this.baker.size = p.tex; this.mats.setQuality({ pbr: p.pbr, detail: p.detail, lampref: p.lampref, atmos: p.steps > 0, dyn: p.dyn });
    const gen = (this.gen = L.generate(seed, o)); this.map = gen.map; for (const l of gen.lights) if (l.fix) l.fix = gen.prop(l.fix, l.px ?? l.x, l.pz ?? l.z, l.rot || 0, { y: l.hang || (l.wallFix ? l.y : gen.map.ceil[gen.map.at(l.x, l.z)]), lit: l.on ? 1 : 0, solid: false }); else if (l.fixProp) l.fix = l.fixProp;
    gen.map.wallRuns(); gen.measure(); for (const d of gen.doors) { if (this.flag('sec:' + d.id)) d.open = 1; if (d.open) d.target = 1; }
    this.world = new World(gen, L.theme, this.kit); this.waterY = L.theme.water ?? -10; await this.world.build((v) => this.ui?.loading(L, v * 0.9)); this.scene.add(this.world.group); this.level = L; this.audio.map = this.map; this.audio.doorClosed = this.world.doorClosed; this.light.viewmodel(this.world.mP); this.light.dyn = []; this.look();
    if (L.theme.water !== undefined) { this.water = new Water(this); this.water.resize(this.post.w, this.post.h, this.q); } this.fx.build();
  }
  clearWorld() { this.haz?.clear(); if (!this.world) return; this.ents.clear(); this.water?.dispose(); this.water = null; this.world.dispose(); this.world = null; }
  _sound(L) { const A = this.audio; if (!A.ctx) return; A.setReverb(...L.reverb); A.key(...(L.key || [41, [0, 7, 12, 15]])); A.musicOn = L.ambience.music ?? 0.6; A.bed(L.ambience.bed, L.bedVol ?? 0.3); if (L.ambience.bed2) A.bed(L.ambience.bed2, 0.2); for (const s of this.gen.sounds) A.play(s.n, { loop: true, x: s.x, y: s.y ?? 1.2, z: s.z, vol: s.v ?? 0.5, bus: 'env', fade: 1, ref: s.ref, roll: s.roll }); this.lampHums(); }
  lampHums() { this.hums = []; }
  // draws once from the start position so shaders are compiled before play
  _prime() { this.player.camera(this.cam, 0.016, 0); this.world.cull(this.cam, this.time); this.light.update(0.05, this.cam); for (const k of new Set(this.ents.queue.map((q) => q.kind))) { const e = this.ents.create(k, this.player.x, this.player.z + 1); e.root.visible = true; } this._draw(0.016); for (const e of this.ents.list) e.vanish(); this.ents.list = []; }

  async menuWorld() { this.state = 'menu0'; this.floor = 0; this.flags = {}; this.taken = new Set(); this.logic = {}; this.audio.stopAll(0.6); await this._build(MENU, 7, {}); this.player.reset(this.gen.spawn.x, this.gen.spawn.z, this.gen.spawn.yaw); this.items.build(this.gen, this.taken); this.act.build(this.gen); this.surv.reset(); this.inv.clear(); this.light.on = false; this.mT = 0; this.fig = null; this.state = 'menu'; this._sound(MENU); }
  _menu(dt) {
    this.mT += dt; const t = this.mT, c = this.cam, S = this.gen.spawn; if (this.audio.ctx && !this.menuSnd) { this.menuSnd = true; this._sound(MENU); } c.position.set(S.x + 3 + Math.sin(t * 0.045) * 2.6, 1.5 + Math.sin(t * 0.5) * 0.012, S.z + Math.sin(t * 0.07) * 0.25); c.rotation.set(-0.02 + Math.sin(t * 0.21) * 0.008, S.yaw + 0.05 + Math.sin(t * 0.09) * 0.07, Math.sin(t * 0.13) * 0.006, 'YXZ'); if (c.fov !== 62) { c.fov = 62; c.updateProjectionMatrix(); } c.updateMatrixWorld(true); this.player.x = c.position.x; this.player.z = c.position.z;
    // now and then somebody is standing at the far end
    if (!this.fig && t > 9 && Math.random() < dt * 0.09) { this.fig = this.ents.create('tenant', S.x + 17, S.z + 0.2, -Math.PI / 2); this.fig.menu = 4 + Math.random() * 3; this.light.outage(S.x + 17, S.z, 6, 0.4); } if (this.fig) { this.fig.root.position.set(this.fig.x, 0, this.fig.z); if ((this.fig.menu -= dt) < 0) { this.light.outage(this.fig.x - 2, this.fig.z, 9, 0.7); this.fig.vanish(); this.ents.list = []; this.fig = null; } }
  }

  // ---- state ----
  freeze() { if (this.state === 'play') { this.state = 'ui'; this.input.active = false; this.input.release(); this.act.release(); } }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.pausedAt = performance.now(); this.input.active = false; this.input.release(); this.act.release(); this.ui.screen('pause'); this.autosave(); this.audio.play('click', { vol: 0.2 }); }
  resume() { if (this.loading || this.state === 'dead' || this.state === 'win') return; if (this.stale) { this.rebuild(); return; } this.ui.back = null; this.state = 'play'; this.input.active = true; this.input.mx = this.input.my = 0; this.ui.screen(null); this.input.lock(); this.last = performance.now(); }
  async quit() { if (this.state === 'pause') this.autosave(); this.state = 'menu0'; this.input.active = false; this.ui.loading(null, 0.3, true); this.menuSnd = true; await nextFrame(); await this.menuWorld(); this.ui.menu(); this.ui.fade(0, 0.8); }
  complete(how) {
    if (this.state !== 'play' && this.state !== 'ui') return; const L = this.level, last = L.id >= LEVELS.length - 1; this.state = 'win'; this.input.active = false; this.input.release(); this.act.release(); this.audio.stopAll(2); this.audio.play(last ? 'swell' : 'door_heavy', { vol: 0.8 }); this.stat.how = how; const P = this.save.progress; if (!P.done.includes(L.id)) P.done.push(L.id); if (last) { P.ended = true; this.save.saveProgress(); this.save.clearRun(); } else { this.save.unlock(L.id + 1); this.inv.leaveFloor(); this.floor = 0; this.save.saveRun({ v: 1, level: L.id + 1, seed: this.seed, diff: this.diff.name, floor: 0, flags: {}, taken: [], inv: this.inv.dump(), s: [Math.min(100, this.surv.health + 25), 100, Math.min(100, this.surv.sanity + 25)], light: [Math.max(40, this.light.battery), this.light.level, this.light.on], pos: null, stat: { t: 0 }, entered: false }); }
    this.ui.fade(1, 1.4).then(() => { this.ui.win(L, this.stat, last); this.ui.fade(0, 1.2); });
  }
  die(cause, from) {
    if (this.state !== 'play') return; this.state = 'dead'; this.deadT = 0; this.killer = from; this.input.active = false; this.input.release(); this.act.release(); if (this.player.hidden) this.player.leave(); this.save.progress.deaths++; this.save.saveProgress(); this.audio.play('gasp', { vol: 0.7 }); this.audio.play('boom', { vol: 0.8 }); navigator.vibrate?.([90, 60, 200]); setTimeout(() => this.ui.fade(1, 1.3), 900); setTimeout(() => { this.audio.stopAll(1.5); this.ui.dead(cause); this.ui.fade(0, 1); }, 2400);
  }
  objective() { return this.logic?.objective?.() || ''; }
  noise(x, z, r, kind) { this.ents.noise({ x, z, r: r * this.diff.ear, kind }); }
  trail(x, z) { this.trailPts.push({ x, z, t: this.time }); if (this.trailPts.length > 90) this.trailPts.shift(); }
  ripple(x, z, k) { this.water?.ripple(x, z, k); }
  surfaceAt(x, z) { const L = this.level, k = this.map.at(x, z); return (L.surfaces && k >= 0 && L.surfaces[this.map.floorM[k]]) || L.surface; }

  _bind() {
    const I = this.input, on = (e, f) => I.on(e, (v) => { if (this.state === 'play') f(v); }); this.audio && addEventListener('pointerdown', () => this.audio.unlock(), { passive: true });
    on('interact', () => this.act.press()); I.on('interactEnd', () => this.act.release()); on('light', () => this.light.toggle()); on('dim', () => this.light.dim()); on('reload', () => this.inv.use('battery')); on('use', () => this.inv.useSelected()); on('jump', () => this.player.jump()); on('cycle', (d) => this.inv.cycle(d)); on('slot', (i) => { this.inv.sel = i; this.ui.hud(); this.inv.useSelected(); });
    on('crouch', () => this.player.toggleCrouch(this.settings.ctrl.toggleCrouch ? !this.player.crouch : true)); I.on('crouchEnd', () => { if (!this.settings.ctrl.toggleCrouch) this.player.toggleCrouch(false); }); on('inventory', () => this.ui.inventory()); on('journal', () => { this.pause(); this.ui.journal(); }); on('unlock', () => { if (performance.now() - (this.lockT || 0) > 0) this.pause(); }); I.on('pause', () => this._esc()); I.on('key', (k) => { if (k === 'Escape') this._esc(); else if ((k === 'KeyI' || k === 'Tab') && this.ui.cur === 'inv') setTimeout(() => this.resume()); else if (k === 'KeyE' && this.ui.cur === 'note') setTimeout(() => { if (this.ui.noteBack) this.ui.noteBack(); else this.resume(); }); });
  }
  _esc() { if (this.state === 'play') this.pause(); else if (this.state === 'pause' && this.ui.cur === 'pause') { if (performance.now() - this.pausedAt > 350) this.resume(); } else if (['ui', 'pause', 'menu'].includes(this.state) && this.ui.cur && this.ui.cur !== 'menu') this.ui.close(); }

  // ---- frame ----
  frame(now) {
    const ms = now - this.last; this.last = now; if (this.state === 'lost' || this.state === 'load' || this.state === 'menu0' || !this.world || document.hidden) return; const dt = clamp(ms / 1000, 0.001, 0.09); this._govern(ms);
    const st = this.state; if (st === 'menu') { this.time += dt; this._menu(dt); this.light.update(dt, this.cam); this.fx.update(dt); this.audio.listener(this.cam, dt); this._draw(dt); return; }
    if (st === 'play') { const n = dt > 0.04 ? 2 : 1, inp = this.input.poll(dt); for (let i = 0; i < n; i++) { this.step(dt / n, inp); inp.dx = inp.dy = 0; if (this.state !== 'play') break; } }
    else if (st === 'dead') { this.deadT += dt; this.time += dt; const p = this.player, k = this.killer; p.frozen = 1; if (k && !k.gone && k.x !== undefined) { const a = Math.atan2(p.x - k.x, p.z - k.z), d = ((a - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; p.yaw += d * Math.min(1, dt * 9); p.pitch = damp(p.pitch, 0.12, 6, dt); } p.h = damp(p.h, 0.34, this.deadT > 0.5 ? 4 : 0.4, dt); this.surv.tilt = damp(this.surv.tilt, 1.1, this.deadT > 0.5 ? 3 : 0, dt); this.post.u.uHurt.value = 1; for (const e of this.ents.list) e.update(dt * 0.4); this.light.update(dt, this.cam); }
    else { // paused: hold the picture, save the battery
      this.audio.listener(this.cam, dt); if ((this.idle = (this.idle || 0) + 1) % 6) return; this._draw(0); return; }
    this.player.camera(this.cam, dt, this.time); this.world.cull(this.cam, this.time); this.fx.update(dt); this.ui.guide.update(dt); this.audio.listener(this.cam, dt); this._draw(dt); if ((this.uT = (this.uT || 0) - dt) < 0 && st === 'play') { this.uT = 0.1; this.ui.tick(); }
  }
  step(dt, inp) {
    this.time += dt; this.stat.t += dt; const S = this.surv, was = S.inShelter; this.player.update(dt, inp); S.update(dt); if (this.state !== 'play') return; if (S.inShelter && !was) { this.autosave(); this.ui.toast('Shelter. Progress saved.', 3); }
    this.act.update(dt); this.ents.update(dt); if (this.state !== 'play') return; this.dir.update(dt); this.haz.update(dt); this.logic?.update?.(dt); this.light.update(dt, this.cam); this._hum(dt);
  }
  // the nearest working lamps buzz from where they hang
  _hum(dt) { if (!this.level.hum || !this.audio.ctx || (this.hT = (this.hT || 0) - dt) > 0) return; this.hT = 0.7; const p = this.player, near = this.world.rad.lights.filter((l) => l.on && l.cur > 0.3 && !l.warm && Math.hypot(l.x - p.x, l.z - p.z) < 7).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 3); this.hums = this.hums.filter((h) => { if (near.includes(h.l)) return true; h.h.stop(0.4); return false; }); for (const l of near) if (!this.hums.some((h) => h.l === l)) { const h = this.audio.play('lampbuzz', { loop: true, x: l.x, y: l.y, z: l.z, vol: 0.1 * this.level.hum, bus: 'env', fade: 0.3, rate: 0.95 + (l.index % 7) * 0.015 }); if (h) this.hums.push({ l, h }); } }
  _draw(dt) { G.uTime.value = this.time; this.r.info.reset(); this.world.cull && this.state === 'menu' && this.world.cull(this.cam, this.time); this.water?.update(dt, this.cam); this.post.render(this.scene, this.cam); }
}
function localStorageHas(k) { try { return localStorage.getItem(k) !== null; } catch { return false; } }
