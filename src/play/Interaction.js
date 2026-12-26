// Finds what the player is looking at and runs it: items, machines, doors, furniture.
import * as THREE from 'three';
import { clamp, damp } from '../core/util.js';
import { PROPS, propGeometry } from '../world/Props.js';
import { itemGeo, machine } from './models.js';
import { ITEMS } from '../player/Inventory.js';
import { NOTES } from '../data/text.js';

export class Items {
  constructor(g) { this.g = g; this.list = []; }
  spawn(it) { const m = new THREE.Mesh(itemGeo(it.kind), this.g.world.mP); m.position.set(it.x, it.y, it.z); m.rotation.y = it.rot || 0; m.castShadow = m.receiveShadow = true; this.g.world.group.add(m); it.mesh = m; it.type = 'item'; it.r = 0.3; this.list.push(it); this.g.act.dirty = true; return it; }
  build(gen, taken) { this.list = []; for (const it of gen.items) if (it.kind !== 'save' && !taken.has(this.g.key(it.id))) this.spawn(it); }
  remove(it) { it.mesh.removeFromParent(); this.list.splice(this.list.indexOf(it), 1); this.g.act.dirty = true; }
}

export class Interaction {
  constructor(g) { this.g = g; this.cur = null; this.hold = 0; this.t = 0; this.anim = []; this.uses = []; }
  build(gen) {
    const g = this.g; this.cur = null; this.anim = []; this.uses = []; this.search = []; this.hides = [];
    for (const u of gen.inter) { u.type = 'use'; u.rot = u.rot || 0; const m = machine(u.kind, g.world.mP); if (m) { m.position.set(u.x, u.y, u.z); m.rotation.y = u.rot; g.world.group.add(m); u.obj = m; } this.uses.push(u); if (u.kind === 'grille') u.col = g.world.addCollider({ x: u.x - Math.sin(u.rot) * 0.05, z: u.z - Math.cos(u.rot) * 0.05, hw: 0.6, hd: 0.06, rot: u.rot, y0: 0, y1: 1.1 }); if (g.flag('u:' + u.id)) { this.setPart(u, true, true); if (u.kind === 'grille') this.openGrille(u, true); } }
    for (const p of gen.props) { const d = PROPS[p.type]; if (d.search) this.search.push({ type: 'search', id: p.id, p, x: p.x, y: p.y + Math.min(d.s[1] * 0.6, 1), z: p.z, r: Math.max(d.s[0], d.s[2]) * 0.42 }); if (d.hide) this.hides.push({ type: 'hide', id: p.id, p, x: p.x, y: 1.1, z: p.z, rot: p.rot, depth: d.s[2] / 2, r: 0.5, kind: d.hide }); }
    for (const d of gen.doors) { d.type = 'door'; d.y = 1.05; d.r = 0.55; }
  }
  setPart(u, off, now) { const p = u.obj?.userData.part; if (!p) return; const M = u.obj.userData.M, to = off ? M.off : M.on; if (now) p.rotation.set(...to); else this.anim.push((dt) => { let d = 0; ['x', 'y', 'z'].forEach((a, i) => { p.rotation[a] = damp(p.rotation[a], to[i], 9, dt); d += Math.abs(p.rotation[a] - to[i]); }); return d < 0.01; }); }
  *all() { yield* this.g.items.list; yield* this.uses; yield* this.g.world.doors; yield* this.search; yield* this.hides; }
  label(o) {
    const g = this.g; switch (o.type) {
      case 'item': return o.kind === 'note' ? 'Read note' : o.kind === 'plan' ? 'Take floor plan' : g.inv.full(o.kind) ? ITEMS[o.kind].n + ' (full)' : 'Take ' + (o.label || ITEMS[o.kind].n).toLowerCase();
      case 'door': if (o.secret && !o.found) return g.surv.sanity < 0 ? '' : o.a > 0.5 ? '' : 'Push the loose panel'; if (o.lock && !g.flag('d:' + o.id)) return o.lockLabel || 'Locked'; return o.auto || o.powered ? '' : o.target > 0 ? 'Close door' : 'Open door';
      case 'search': return g.flag('s:' + o.id) ? '' : 'Search ' + { desk: 'desk', file: 'cabinet', box: 'boxes', crate: 'crate', tools: 'workbench', night: 'nightstand', case: 'luggage', till: 'counter' }[PROPS[o.p.type].search];
      case 'hide': return o.kind === 'locker' ? 'Hide in locker' : 'Hide in wardrobe';
      case 'use': return this._use(o).label;
    } return '';
  }
  _use(u) {
    const g = this.g, h = g.logic?.use?.[u.kind]; const r = h ? h(u) : null; if (r) return r;
    if (u.kind === 'grille') return g.flag('u:' + u.id) ? { label: '' } : { label: 'Pull off the vent cover', hold: 1.1, act: () => { g.setFlag('u:' + u.id); this.openGrille(u); } };
    if (u.kind === 'hatch') return { label: g.inv.has('crowbar') ? 'Pry open the hatch' : 'Rusted shut. Needs a crowbar', hold: g.inv.has('crowbar') ? 2.4 : 0, act: () => { if (!g.inv.has('crowbar')) { g.audio.play('clang', { x: u.x, y: 0, z: u.z, vol: 0.4 }); return; } g.audio.play('crowbar', { vol: 0.9 }); g.noise(u.x, u.z, 12, 'metal'); this.setPart(u, true); setTimeout(() => g.complete('hatch'), 900); } };
    if (u.kind === 'phone') return { label: 'Lift the receiver', act: () => g.dir.phone(u) };
    if (u.kind === 'ticket') return { label: 'Take a number', act: () => { g.audio.play('paper', { vol: 0.7 }); const n = (g.flags.ticket = (g.flags.ticket || 700 + Math.floor(Math.random() * 90)) + 1); g.ui.toast(`Your number is ${n}. Now serving: nobody.`); if (Math.random() < 0.3) setTimeout(() => g.audio.play('chime', { vol: 0.5, bus: 'env' }), 6000); } };
    return { label: '' };
  }
  openGrille(u, now) { const m = u.obj; u.col.on = false; if (!now) this.g.audio.play('clang', { x: u.x, y: 0.3, z: u.z, vol: 0.5 }); if (!now) this.g.noise(u.x, u.z, 7, 'metal'); let t = now ? 0.99 : 0; this.anim.push((dt) => { t = Math.min(1, t + dt * 2.2); const e = t * t; m.rotation.x = -e * 1.45; m.position.y = u.y - e * 0.43; m.position.x = u.x + Math.sin(u.rot) * e * 0.5 + Math.cos(u.rot) * e * 0.9; m.position.z = u.z + Math.cos(u.rot) * e * 0.5 - Math.sin(u.rot) * e * 0.9; return t >= 1; }); }
  update(dt) {
    const g = this.g, p = g.player; this.anim = this.anim.filter((f) => !f(dt)); for (const d of g.world.doors) if (d.target !== undefined && d.a !== d.target) { const s = d.st.lift || d.st.slide ? 0.75 : 2.4; d.a = d.a < d.target ? Math.min(d.target, d.a + dt * s) : Math.max(d.target, d.a - dt * s); g.world._setDoor(d); }
    if ((this.t -= dt) < 0) { this.t = 0.06; const o = p.hidden ? null : this.pick(); if (o !== this.cur) { this.cur = o; this.hold = 0; } this._lab(); }
    if (this.holding && this.cur) { const a = this.cur.type === 'use' ? this._use(this.cur) : this.cur.type === 'search' ? { hold: 1.2 } : {}; if (a.hold) { this.hold += dt / a.hold; this.tick = (this.tick || 0) - dt; if (this.tick < 0) { this.tick = 0.45; if (a.sound) g.audio.play(a.sound, { vol: 0.6, x: this.cur.x, y: this.cur.y, z: this.cur.z }); if (a.turn && this.cur.obj?.userData.part) this.anim.push(((q, n) => (d) => { q.rotation.z += d * 3; return (n -= d) < 0; })(this.cur.obj.userData.part, 0.4)); if (a.noise) g.noise(this.cur.x, this.cur.z, a.noise, 'metal'); } if (this.hold >= 1) { this.hold = 0; this.holding = false; this.run(this.cur); } } } else this.hold = Math.max(0, this.hold - dt * 3);
    g.ui.prompt(p.hidden ? 'Leave' : this.lab, this.hold, p.hidden ? 1 : this.cur ? 1 : 0);
  }
  _lab() { this.lab = this.cur ? this.label(this.cur) : ''; }
  pick() {
    const g = this.g, p = g.player, m = g.map, ex = p.x, ey = p.eye, ez = p.z, cp = Math.cos(p.pitch), fx = -Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * cp; let best = null, bs = 1e9;
    for (const o of this.all()) { const dx = o.x - ex, dz = o.z - ez; if (dx * dx + dz * dz > 7.5) continue; const dy = o.y - ey, d = Math.hypot(dx, dy, dz); if (d > 2.45 + (o.r || 0) * 0.4) continue; const t = Math.max(0.05, dx * fx + dy * fy + dz * fz), off = Math.hypot(dx - fx * t, dy - fy * t, dz - fz * t), rad = (o.r || 0.3) + (o.type === 'item' ? 0.14 : 0.05) + (g.input.touch ? 0.1 : 0); if (off > rad) continue; const s = off / rad + d * 0.32 + ({ item: -0.55, use: -0.4 }[o.type] || 0); if (s >= bs) continue; if (!this.label(o)) continue; const L = Math.hypot(dx, dz), back = o.type === 'item' ? 0.05 : 0.35; if (m.ray(ex, ez, o.x, o.z, 9, 9, o.type === 'door' ? null : g.world.doorClosed) < L - back - 0.05) continue; best = o; bs = s; }
    return best;
  }
  press() { const g = this.g; if (g.player.hidden) { if (g.player.hideT > 0.5) g.player.leave(); return; } const o = this.cur; if (!o) return; const a = o.type === 'use' ? this._use(o) : null; if (a?.hold || (o.type === 'search' && !g.flag('s:' + o.id))) { this.holding = true; this.tick = 0; if (o.type === 'search') { g.audio.play(PROPS[o.p.type].search === 'file' || PROPS[o.p.type].search === 'desk' ? 'drawer' : 'rummage', { vol: 0.6 }); g.noise(o.x, o.z, 4, 'search'); } return; } this.run(o); }
  release() { this.holding = false; }
  run(o) {
    const g = this.g; switch (o.type) {
      case 'item': return this.takeItem(o);
      case 'door': return this.door(o, true);
      case 'hide': return g.player.hide({ x: o.x, z: o.z, rot: o.rot, depth: o.depth, kind: o.kind, id: o.id });
      case 'use': { const a = this._use(o); a.act?.(); this._lab(); return; }
      case 'search': { g.setFlag('s:' + o.id); const k = o.p.loot; if (PROPS[o.p.type].drawer) this.drawer(o.p); if (k && k !== 'nothing') { if (g.inv.add(k)) { g.audio.play('pickup', { vol: 0.7 }); g.ui.toast('Found: ' + ITEMS[k].n); } else { g.items.spawn({ id: 'x' + o.id, kind: k, x: g.player.x, y: 0, z: g.player.z }); g.ui.toast('No room for another ' + ITEMS[k].n.toLowerCase() + '.'); } } else g.ui.toast(['Nothing.', 'Empty folders.', 'Dust.', 'Blank forms.', 'Somebody has been here first.'][Math.floor(Math.random() * 5)]); this._lab(); return; }
    }
  }
  takeItem(o) {
    const g = this.g; if (o.kind === 'note') { g.setFlag('t:' + o.id); g.taken.add(g.key(o.id)); g.items.remove(o); g.audio.play('paper', { vol: 0.7 }); g.ui.note(o.note, typeof o.text === 'function' ? o.text(g) : o.text); if (NOTES[o.note] && !g.save.progress.notes.includes(o.note)) { g.save.progress.notes.push(o.note); g.save.saveProgress(); } g.logic?.onNote?.(o); return; }
    if (o.kind === 'plan') { g.taken.add(g.key(o.id)); g.items.remove(o); g.audio.play('paper', { vol: 0.8 }); if (!g.save.progress.plans.includes(o.frag)) { g.save.progress.plans.push(o.frag); g.save.saveProgress(); } g.surv.sane(20); g.ui.toast(`Floor plan fragment ${g.save.progress.plans.length} of 8`, 4); g.autosave(); return; }
    if (!g.inv.add(o.kind, o.tag)) { g.ui.toast('You cannot carry any more of those.'); return; } g.taken.add(g.key(o.id)); g.items.remove(o); g.audio.play('pickup', { vol: 0.7 }); g.ui.toast((o.label || ITEMS[o.kind].n)); if (o.kind === 'flashlight') { g.light.on = true; g.audio.play('click', { vol: 0.5 }); g.ui.hint('light'); } if (o.kind === 'bottle') g.ui.hint('bottle'); g.logic?.onItem?.(o);
  }
  drawer(p) { const d = PROPS[p.type].drawer, g = this.g, m = new THREE.Mesh(propGeometry('drawerBox', 0), g.world.mP), c = Math.cos(p.rot), s = Math.sin(p.rot); let t = 0; const set = () => { const k = d[2] - 0.29 + t * 0.34; m.position.set(p.x + s * k, p.y + d[1], p.z + c * k); }; m.rotation.y = p.rot; set(); g.world.group.add(m); this.anim.push((dt) => { t = Math.min(1, t + dt * 2.6); set(); return t >= 1; }); }
  // open or close; who = true for the player, else a creature
  door(d, player, force) {
    const g = this.g; if (d.lock && !g.flag('d:' + d.id) && !force) { if (player) { const ok = g.logic?.unlock?.(d); if (!ok) { g.audio.play(d.st.sound === 'wood' ? 'knock' : 'clang', { x: d.x, y: 1, z: d.z, vol: 0.45 }); g.ui.toast(d.lockText || 'Locked.'); g.noise(d.x, d.z, 5, 'door'); return false; } g.setFlag('d:' + d.id); g.audio.play('click', { vol: 0.7 }); } else return false; }
    if (d.auto && player && !force) return false; const open = !(d.target > 0); if (d.secret && open) { g.ui.toast('The wall gives way.'); g.setFlag('sec:' + d.id); } const p = g.player; if (open && !d.st.lift && !d.st.slide) { const side = d.along === 'x' ? p.z - d.z : p.x - d.x; const src = player ? side : -side; d.sw = d.along === 'x' ? (src > 0 ? 1 : -1) : src > 0 ? 1 : -1; }
    d.target = open ? 1 : 0; const n = { wood: open ? 'door_wood' : 'door_close', metal: 'door_metal', heavy: 'door_heavy', stone: 'door_stone', shutter: 'door_shutter' }[d.st.sound]; g.audio.play(n, { x: d.x, y: 1.1, z: d.z, vol: player ? 0.75 : 1 }); g.noise(d.x, d.z, player && p.crouch ? 3.5 : 8, player ? 'door' : 'edoor'); return true;
  }
}
