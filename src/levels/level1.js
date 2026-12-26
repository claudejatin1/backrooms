// Floor 1. Deadstock: a warehouse holding goods for a town that does not exist.
import { Gen, U } from '../world/Gen.js';
import { hand, plate, stencil, supplies, LOOT, extras, dress, stains, arrows, T } from './common.js';
export default {
  id: 1, name: 'Deadstock', sub: 'All goods must go somewhere', surface: 'concrete', reverb: [2.6, 0.5, 0.35], hum: 0.6, bedVol: 0.35, key: [38, [0, 7, 13, 15]],
  intro: 'It is bigger in here than the building was.',
  theme: {
    walls: [{ tex: 'concrete' }, { tex: 'corrugated' }, { tex: 'twotone' }], floors: [{ tex: 'slab' }, { tex: 'epoxy' }], ceils: [{ tex: 'corrugated' }, { tex: 'concrete' }],
    trims: [{ h: 0.18, d: 0.03, color: '#26261f', tile: T.PAINT, prof: [[0, 0], [1, 0], [1, 0.9], [0, 1]] }],
    ambient: [0.006, 0.008, 0.01], bounce: [0.4, 0.42, 0.42], fog: 0.022, fogColor: [0.86, 0.94, 1], wet: 0.9, grime: 1, exposure: 1.18, tint: [0.94, 1, 1.03], lift: [0.1, 0.3, 0.45], sat: 0.86, con: 0.55
  },
  ambience: { bed: 'rumble', bed2: 'wind', events: ['clang', 'fall', 'groan', 'machine', 'steps', 'drip', 'clang'], music: 0.35 },
  creatures: [{ kind: 'hark', n: 1, delay: 40 }, { kind: 'vigil', n: 1, delay: 140 }],
  generate(seed, o = {}) {
    const gen = new Gen(seed, 310, 300, 6.4), { map, rng: r } = gen; const H = { x: 14, z: 14, w: 216, h: 156 };
    gen.room(H.x, H.z, H.w, H.h, { ceil: 6.4, wall: 1, floor: 0, top: 0, name: 'Hall' }); const cold = gen.room(240, 20, 56, 96, { ceil: 4.2, wall: 0, floor: 1, top: 1, name: 'Cold store' }); gen.gap(cold, 'w', 12, 9, 10); gen.gap(cold, 'w', 74, 9, 10);
    map.carve(14, 180, 284, 9, { ceil: 3, wall: 2, floor: 1, top: 1 }); for (const x of [30, 110, 196]) map.carve(x, 170, 10, 10, { ceil: 3, wall: 2, floor: 1, top: 1 }); map.carve(262, 116, 9, 64, { ceil: 3, wall: 2, floor: 1, top: 1 });
    // rooms off the service corridor
    const rooms = []; let x = 16; while (x < 280) { const w = Math.min(r.i(22, 40), 296 - x), h = r.i(22, 46); if (w < 16) break; rooms.push(gen.room(x, 191, w - 3, h, { ceil: 3, wall: r.pick([0, 2, 2]), floor: r.pick([0, 1]), top: 1, name: 'Store' })); x += w; }
    for (const q of rooms) { const at = r.i(3, q.w - 8); map.carve(q.x + at, 189, 5, 2, { ceil: 2.2, wall: 2, floor: 1, top: 1, keep: true }); if (r.chance(0.6)) gen.door(q.x + at, 189, 'x', { w: 5, style: 'metal', color: r.pick(['#4b5250', '#5b3a2c', '#3d4a56']), open: 0 }); } for (let i = 1; i < rooms.length; i++) if (r.chance(0.55)) { const a = rooms[i - 1], b = rooms[i], z = r.i(4, Math.min(a.h, b.h) - 7); map.carve(a.x + a.w, a.z + z, b.x - a.x - a.w, 5, { ceil: 2.3, wall: 2, floor: 1, top: 1, keep: true }); }
    // loading bay with the freight lift
    const bay = gen.room(100, 254, 64, 32, { ceil: 5, wall: 1, floor: 0, top: 0, name: 'Loading bay' }); map.carve(4 + 100, 189, 8, 65, { ceil: 3, wall: 2, floor: 1, top: 1 }); map.carve(152, 189, 8, 65, { ceil: 3, wall: 2, floor: 1, top: 1 });
    const lift = gen.room(168, 262, 12, 12, { ceil: 3, wall: 1, floor: 1, top: 1, name: 'Lift' }); for (let i = 164; i < 168; i++) map.carve(i, 263, 1, 10, { ceil: 2.7, wall: 1, floor: 1, top: 1, keep: true }); const ld = gen.door(166, 263, 'z', { w: 10, h: 2.7, style: 'shutter', auto: true, noAI: true }); map.connect(r, 6);
    gen.spawn = { x: 22 * U, z: 184.5 * U, yaw: -Math.PI / 2 };
    // --- the hall: racking in long aisles, broken up by clearings and crate stacks ---
    for (let z = 34; z < H.z + H.h - 16; z += 40) for (let px = 40; px < H.x + H.w - 10; px += 42) map.fill(px, z, 3, 3);
    const zone = (i, j) => { const v = (i * 7 + j * 13 + seed) % 7; return v < 4 ? 'rack' : v < 5 ? 'open' : v < 6 ? 'crates' : 'cross'; }; const BW = 54, BH = 38;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const bx = H.x + i * BW, bz = H.z + 2 + j * BH, k = zone(i, j);
      if (k === 'rack' || k === 'cross') { const v = k === 'cross'; for (let a = 0; a < (v ? 4 : 3); a++) for (let b = 0; b < (v ? 3 : 5); b++) { if (r.chance(0.13)) continue; const X = (bx + (v ? 6 + a * 12.5 : 6 + b * 8.4 + 4)) * U, Z = (bz + (v ? 6 + b * 8.4 + 4 : 5 + a * 12.5)) * U, rot = v ? Math.PI / 2 : 0; const p = gen.tryProp('shelf', X, Z, rot, { pad: -0.05 }); if (p && r.chance(0.72)) gen.prop('shelf', X, Z, rot + (r.chance(0.5) ? Math.PI : 0), { y: 2.3, solid: false }); } }
      else for (let a = 0; a < (k === 'open' ? 7 : 24); a++) { const X = (bx + r.f(4, BW - 4)) * U, Z = (bz + r.f(4, BH - 4)) * U, t = r.weighted(k === 'open' ? { pallet: 4, barrel: 2, spool: 2, toolcart: 1, cone: 2 } : { crate: 6, pallet: 4, cartons: 4, barrel: 2 }), p = gen.tryProp(t, X, Z, r.pick([0, 1.57, 3.14, 4.71]) + r.f(-0.12, 0.12)); if (p && t === 'crate' && r.chance(0.4)) gen.prop('crate', X, Z, r.f(6), { y: 0.95, solid: false }); } }
    for (let a = 0; a < 46; a++) { const X = r.f(243, 293) * U, Z = r.f(24, 112) * U; gen.tryProp(r.weighted({ crate: 5, cartons: 3, barrel: 3, shelf: 4 }), X, Z, r.pick([0, 1.57])); }
    // lights: high bays in the hall, strips elsewhere; whole bays are dead
    for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) { const X = (H.x + 14 + i * 27) * U, Z = (H.z + 12 + j * 26.5) * U, k = map.at(X, Z); if (map.solid[k]) continue; const on = r.chance(0.52); if (on || r.chance(0.6)) gen.light(X, Z, { fix: 'highbay', y: 5.2, w: 0.6, d: 0.6, I: 2.5, radius: 12.5, on, flicker: on ? (r.chance(0.25) ? 2 : r.chance(0.3) ? 1 : 0) : 0, color: [0.92, 1, 0.94] }); }
    for (let i = 0; i < 6; i++) gen.light((248 + (i % 2) * 38) * U, (32 + Math.floor(i / 2) * 34) * U, { fix: 'strip', y: 3.7, I: 0.9, on: r.chance(0.5), flicker: r.i(0, 2), color: [0.72, 0.92, 1] }); for (let q = 24; q < 296; q += 26) { const on = r.chance(0.6); gen.light(q * U, 184.5 * U, { fix: 'strip', y: 2.6, I: 0.9, on, flicker: on && r.chance(0.35) ? 2 : 0, color: [1, 0.9, 0.7] }); }
    for (const q of rooms) { const on = r.chance(0.5); gen.light(q.cx, q.cz, { fix: 'strip', y: 2.6, I: 0.95, on, flicker: r.i(0, 2), color: [1, 0.88, 0.66] }); } gen.light(bay.cx - 4, bay.cz, { fix: 'highbay', y: 4.2, I: 1.7, radius: 11, color: [1, 0.82, 0.5], w: 0.6, d: 0.6 }); gen.light(lift.cx, lift.cz, { fix: 'bulb', y: 2.4, I: 0.8, radius: 6, w: 0.2, d: 0.2, on: false, group: 'lift', color: [1, 0.8, 0.5] });
    for (const zz of [218, 244]) gen.light(108 * U, zz * U, { fix: 'strip', y: 2.6, I: 0.8, color: [1, 0.86, 0.6], flicker: r.i(0, 2) });
    // --- puzzle fittings ---
    const fb = gen.use('fusebox', 163.6 * U + 0.1, 1.35, 259 * U, { rot: -Math.PI / 2, r: 0.5 }), call = gen.use('liftcall', 163.6 * U + 0.1, 1.2, 275 * U, { rot: -Math.PI / 2, r: 0.4 }); fb.x = call.x = 164 * U - 0.01; gen.use('exit', lift.cx, 1.2, lift.cz, { r: 0.9 }); gen.data.lift = { door: ld, x: lift.cx, z: lift.cz }; gen.sign({ x: 164 * U - 0.012, y: 3.3, z: 268 * U, ry: -Math.PI / 2, w: 2.2, h: 0.5, draw: plate(['FREIGHT', 'goods and nobody'], { bg: '#4a3d12', fg: '#e0c86a' }) });
    const any = (w) => w.ceil > 2.8 && !gen.rooms[w.room]?.shelter && w.room !== lift.id; extras(gen, 1, 'd3', { wall: 0, floor: 0, top: 1 });
    dress(gen, { locker: 3, workbench: 4, cartons: 7, barrel: 5, toolcart: 3, filing: 4, crate: 5, ladder: 1.5, spool: 2, pallet: 5, shelf: 5, trash: 2, panel: 1.5 }, 90, { carton: 5, cone: 3, bucket: 3, rubble: 5, paperScatter: 5, pallet: 3, chairFallen: 1 }, 60, any); for (let i = 0; i < 8; i++) gen.wallProp('locker', any, { tries: 20 });
    for (let q = 20; q < 290; q += 8) if (r.chance(0.7)) gen.prop('pipeRun', q * U + 1.2, 180.7 * U, 0, { y: 2.6 }); for (let i = 0; i < 6; i++) gen.wallMount('extinguisher', any, 0.8);
    for (const [t, w] of [['AISLE 0', 2.6], ['AISLE 0', 2.6], ['NO EXIT', 2.4], ['BAY 9', 2], ['HOLD', 1.6], ['AISLE -1', 2.8]]) gen.wallSign(any, 1.9, w, 0.6, stencil(t)); for (const t of [['it hears you', 'SO STOP'], ['counted them', 'again'], ['quiet', 'quiet', 'quiet']]) gen.wallSign(any, 1.1, 1.5, 0.35 * t.length, hand(t, { color: 'rgba(120,20,12,.8)', drip: 1 })); stains(gen, 60);
    gen.measure(); arrows(gen, { x: bay.cx, z: bay.cz }, 16, 'FREIGHT LIFT', { filter: any, bg: '#4a3d12', fg: '#e0c86a' });
    const f = gen.placeItems('fuse', 3, { spread: true, min: 0.22, from: [{ x: bay.cx, z: bay.cz }] }); gen.data.fuses = f; gen.placeItems('note', 2, { spread: true, min: 0.05, data: (i) => ({ note: ['d1', 'd2'][i] }) }); gen.placeItems('crowbar', 1, { spread: true, min: 0.3 }); supplies(gen, { battery: 6, bottle: 7, k: o.supply ?? 1 }); gen.loot(LOOT, 0.55); return gen;
  },
  setup(g) {
    const L = g.gen.data.lift, F = g.flags; F.fuses ||= 0; let t = F.lift === 2 ? 0 : -1, motor = null; const lamp = (on) => g.light.group('lift', on); if (F.lift === 2) { L.door.target = 1; lamp(true); } if (F.lift === 1) F.lift = 0;
    return {
      use: {
        fusebox: () => { const have = g.inv.c.fuse || 0; return F.fuses >= 3 ? { label: '' } : { label: have ? `Fit fuse (${F.fuses} of 3 in place)` : `Needs ${3 - F.fuses} ceramic fuse${F.fuses === 2 ? '' : 's'}`, hold: have ? 0.8 : 0, act: () => { if (!have) { g.audio.play('deny', { vol: 0.4 }); return; } g.inv.take('fuse'); F.fuses++; g.audio.play('breaker', { vol: 0.8 }); g.noise(L.x, L.z, 7, 'click'); if (F.fuses === 3) { g.audio.play('powerup', { vol: 0.8 }); g.ui.sub('The call plate lights up.'); } g.autosave(); } }; },
        liftcall: (u) => (F.fuses < 3 ? { label: 'No power' } : F.lift ? { label: '' } : { label: 'Call the freight lift', act: () => { F.lift = 1; t = 34; g.audio.play('click', { vol: 0.8 }); motor = g.audio.play('liftmotor', { loop: true, x: L.x, y: 3, z: L.z, vol: 1, ref: 7, bus: 'env', fade: 2 }); g.ui.sub('It is coming. It is very loud. Get away from it and hide.', 6); g.noise(u.x, u.z, 60, 'metal'); } }),
        exit: () => ({ label: F.lift === 2 ? 'Send the lift down' : '', act: () => { L.door.target = 0; g.audio.play('door_shutter', { vol: 0.9 }); g.audio.play('liftmotor', { vol: 0.6 }); g.player.frozen = 3; setTimeout(() => g.complete('lift'), 1700); } })
      },
      targets: () => { const loose = g.items.list.filter((i) => i.kind === 'fuse'); return F.fuses < 3 ? ((g.inv.c.fuse || 0) + F.fuses < 3 && loose.length ? loose : g.gen.inter.filter((u) => u.kind === 'fusebox')) : !F.lift ? g.gen.inter.filter((u) => u.kind === 'liftcall') : F.lift === 2 ? g.gen.inter.filter((u) => u.kind === 'exit') : []; },
      objective: () => (F.fuses < 3 ? `Find ceramic fuses for the freight lift. Fitted ${F.fuses} of 3, carrying ${g.inv.c.fuse || 0}.` : !F.lift ? 'Call the freight lift from the loading bay. It will not be quiet.' : F.lift === 1 ? 'Stay away from the noise until the lift arrives.' : 'The lift is waiting in the loading bay.'),
      update(dt) { if (F.lift === 1) { t -= dt; if ((this.n = (this.n || 0) - dt) < 0) { this.n = 6; g.noise(L.x, L.z, 55, 'metal'); } if (t < 0) { F.lift = 2; motor?.stop(1); g.audio.play('ding', { x: L.x, y: 2, z: L.z, vol: 1, max: 90, ref: 5 }); L.door.target = 1; g.audio.play('door_shutter', { x: L.x, y: 1, z: L.z, vol: 1, max: 80, ref: 5 }); lamp(true); g.noise(L.x, L.z, 40, 'metal'); g.ui.sub('A bell rings in the loading bay.', 5); g.autosave(); } } }
    };
  }
};
