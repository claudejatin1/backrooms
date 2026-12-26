// Floor 0. The Waiting Floor: a reception area that never stopped being extended.
import { Gen, U } from '../world/Gen.js';
import { vnoise } from '../core/util.js';
import * as THREE from 'three';
import { DOORS } from '../world/World.js';
import { Geo } from '../render/Geo.js';
import { hand, plate, supplies, LOOT, shelter, vault, glyphPlate, arrows, T } from './common.js';

const P = 12; // structural bay, in cells
export default {
  id: 0, name: 'The Waiting Floor', sub: 'Please take a number', surface: 'carpet', reverb: [0.7, 0.35], hum: 1,
  intro: 'The lift stopped between floors. When the doors opened, this was here.',
  theme: {
    walls: [{ tex: 'wallpaper' }, { tex: 'wallpaper', c: ['#9c8a4c', '#84733a', '#4c3a18'], seed: 3 }, { tex: 'plaster', c: ['#8d7d52', '#6e6040', '#33260f'] }], floors: [{ tex: 'carpet', ns: 1.2 }], ceils: [{ tex: 'ceiltile' }, { tex: 'plaster', c: ['#3b3528', '#2a261d', '#14100a'] }],
    trims: [{ h: 0.13, d: 0.022, color: '#6b5530', tile: T.PLASTIC }, { h: 0.06, d: 0.03, y: 0.92, color: '#5f4a26', tile: T.PLASTIC, wall: 1, prof: [[0, 0], [0.6, 0.1], [1, 0.4], [1, 0.6], [0.6, 0.9], [0, 1]] }, { h: 0.05, d: 0.035, top: true, color: '#8f8254', tile: T.PLASTIC, prof: [[0, 0], [0.25, 0], [1, 0.85], [1, 1], [0, 1]] }],
    ambient: [0.013, 0.011, 0.006], bounce: [0.62, 0.5, 0.26], fog: 0.021, fogColor: [1, 0.93, 0.66], wet: 0.55, grime: 1, exposure: 1.12, tint: [1.03, 1.0, 0.86], lift: [0.5, 0.4, 0.1], sat: 0.94, con: 0.62
  },
  ambience: { bed: 'hum', events: ['door', 'steps', 'creak', 'buzz', 'phone', 'knock'], music: 0 },
  creatures: [{ kind: 'tenant', n: 1, delay: 42 }, { kind: 'vigil', n: 1, delay: 110 }],
  generate(seed, o = {}) {
    const S = 320, gen = new Gen(seed, S, S, 2.7), { map, rng } = gen, B = 4, N = 26, hx = [], hz = [];
    map.carve(B, B, N * P, N * P, { wall: 0 });
    // bays: open pillar halls, warrens and long parallel passages, chosen by slow noise
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = B + i * P, z = B + j * P, n = vnoise(i / 4.3, j / 4.3, seed), dir = vnoise(i / 6, j / 6, seed + 9) > 0.5, w1 = vnoise(i / 5, j / 5, seed + 4) > 0.6 ? 1 : 0;
      const wall = (vert, a, b, t) => { if (vert) map.fill(x - (t >> 1), z + a, t, b - a); else map.fill(x + a, z - (t >> 1), b - a, t); };
      if (n < 0.36) { if (rng.chance(0.82)) { const s = rng.pick([3, 4, 4, 5]); map.fill(x - (s >> 1), z - (s >> 1), s, s); } }
      else if (n < 0.66) { for (const v of [0, 1]) if (rng.chance(0.52)) { const h = rng.chance(0.35), t = rng.chance(0.16) ? 4 : 1; wall(v, h && rng.chance(0.5) ? 6 : 0, h ? 7 : P + 1, t); } if (rng.chance(0.3)) map.fill(x - 1, z - 1, 3, 3); }
      else { if (rng.chance(0.8)) wall(dir, 0, P + 1, rng.chance(0.3) ? 4 : 1); if (rng.chance(0.2)) wall(!dir, 0, rng.pick([5, 8]), 1); if (rng.chance(0.5)) map.fill(x - 2, z - 2, 4, 4); }
      if (w1 && i < N && j < N) for (let b = 0; b < P; b++) for (let a = 0; a < P; a++) { const k = map.i(x + a, z + b); map.wallM[k] = 1; }
    }
    // three long sight-lines with piers stepping out from both sides
    const cor = []; for (let c = 0; c < 3; c++) { const v = c === 1, at = B + (c === 0 ? rng.i(5, 8) : c === 1 ? rng.i(10, 15) : rng.i(17, 21)) * P + 1; cor.push({ v, at }); for (let q = B; q < B + N * P; q += 1) for (let s = 0; s < 11; s++) { const x = v ? at + s : q, z = v ? q : at + s; map.carve(x, z, 1, 1); } for (let q = B; q < B + N * P; q += P) for (const s of [-1, 11]) { const w = 3; v ? map.fill(at + s - (s < 0 ? 1 : 0), q, w - 1, 5) : map.fill(q, at + s - (s < 0 ? 1 : 0), 5, w - 1); } }
    // --- landmarks ---
    const land = (name, bx, bz, bw, bh, op = {}) => gen.room(B + bx * P + 1, B + bz * P + 1, bw * P - 1, bh * P - 1, { ceil: 2.7, wall: op.wall ?? 1, floor: 0, top: 0, border: 1, name, ...op });
    const taken = (bx, bz, bw, bh) => gen.rooms.some((r) => gen.overlaps(B + bx * P, B + bz * P, bw * P, bh * P, 2)) || cor.some((c) => { const a = B + (c.v ? bx : bz) * P, b = a + (c.v ? bw : bh) * P; return a < c.at + 13 && b > c.at - 2; });
    const find = (bw, bh, x0, z0, x1, z1) => { for (let t = 0; t < 400; t++) { const x = rng.i(x0, x1 - bw), z = rng.i(z0, z1 - bh); if (!taken(x, z, bw, bh)) return [x, z]; } for (let z = 1; z < N - bh; z++) for (let x = 1; x < N - bw; x++) if (!taken(x, z, bw, bh)) return [x, z]; return [x0, z0]; };
    const at = (n, bw, bh, box, op) => land(n, ...find(bw, bh, ...box), bw, bh, op);
    const q = rng.shuffle([[1, 1, 11, 11], [15, 1, 25, 11], [1, 15, 11, 25], [15, 15, 25, 25]]);
    const start = at('Reception', 3, 2, q[0]), exit = at('Exit hall', 3, 3, q[3]), shel = at('Shelter', 2, 1, q[1], { ceil: 2.4, wall: 2 }), copy = at('Copy room', 2, 2, q[2]), single = at('One chair', 3, 3, q[1]), queue = at('Queue', 4, 2, q[2]), sec = at('Sealed office', 1, 1, [2, 2, 24, 24], { wall: 2, ceil: 2.4, seal: true, border: 2 }), sec2 = at('Behind the paper', 1, 1, [2, 2, 24, 24], { wall: 2, ceil: 2.4, seal: true, border: 2 });
    for (const r of [start, copy]) { gen.gap(r, 'n', rng.i(2, r.w - 8), 5, 3); gen.gap(r, 's', rng.i(2, r.w - 8), 5, 3); gen.gap(r, rng.pick(['w', 'e']), rng.i(2, r.h - 8), 4, 3); }
    for (const r of [single, queue]) for (const s of ['n', 's', 'w', 'e']) gen.gap(r, s, rng.i(2, (s === 'n' || s === 's' ? r.w : r.h) - 9), 6, 3);
    const es = rng.pick(['n', 's']); gen.gap(exit, es, 14, 7, 3); gen.gap(exit, rng.pick(['w', 'e']), 6, 4, 3); gen.gap(shel, rng.pick(['n', 's']), 9, 4, 3);
    map.connect(rng, 5);
    const v1 = gen.ventTo(sec, undefined, { want: 5, top: 1, wall: 2 }); let sd = null;
    // the second hidden room sits behind a sliding stretch of wallpaper
    for (const s of rng.shuffle(['n', 's', 'w', 'e'])) { const v = s === 'n' || s === 's', x = v ? sec2.x + 3 : s === 'w' ? sec2.x - 1 : sec2.x + sec2.w, z = v ? (s === 'n' ? sec2.z - 1 : sec2.z + sec2.h) : sec2.z + 3; const d = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[s]; let l = 1, ok = false; for (; l < 24; l++) { let op = 0; for (let i = 0; i < 4; i++) if (!map.isSolid(x + d[0] * l + (v ? i : 0), z + d[1] * l + (v ? 0 : i))) op++; if (op === 4) { ok = true; break; } } if (!ok) continue; for (let i = 0; i < l; i++) map.carve(x + d[0] * i, z + d[1] * i, v ? 4 : 1, v ? 1 : 4, { ceil: 2.1, wall: 0, floor: 0, top: 0, keep: true }); sd = gen.door(x + d[0] * (l - 1), z + d[1] * (l - 1), v ? 'x' : 'z', { style: 'secret', secret: true, color: '#a58d42', wall: 0 }); break; }
    // --- light: one fitting per bay, some dead, some missing altogether ---
    const cg = (v, o2) => Math.round((v * U - o2) / 0.6) * 0.6 + o2;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const cx = B + i * P + P / 2, cz = B + j * P + P / 2; let x = cx, z = cz; for (const c of cor) { if (c.v && Math.abs(cx - c.at - 5.5) < 7) x = c.at + 5.5; if (!c.v && Math.abs(cz - c.at - 5.5) < 7) z = c.at + 5.5; }
      const X = cg(x, 0), Z = cg(z, 0.3), k = map.at(X, Z); let ok = true; for (const [a, b] of [[-2, -1], [1, -1], [-2, 0], [1, 0]]) if (map.isSolid(map.cx(X) + a, map.cx(Z) + b)) ok = false; if (!ok || k < 0 || map.ceil[k] < 2.6) continue;
      const room = gen.rooms[map.room[k]], dead = vnoise(i / 3.1, j / 3.1, seed + 21); if (room === single || room === exit) continue;
      const on = room ? true : dead < 0.60 && rng.chance(0.9); if (!on && rng.chance(0.4)) { if (rng.chance(0.35)) gen.prop('cables', X, Z, 0, { y: 1.8 }); continue; }
      gen.light(X, Z, { fix: 'troffer', y: 2.68, on, I: rng.f(0.85, 1.25), flicker: on ? (rng.chance(0.13) ? 2 : rng.chance(0.2) ? 1 : 0) : 0, color: [1, 0.84 + rng.f(0.05), 0.45 + rng.f(0.08)] });
    }
    const el = []; for (const dx of [-3.3, 0, 3.3]) for (const dz of [-2.4, 2.4]) el.push(gen.light(cg((exit.cx + dx) / U, 0), cg((exit.cz + dz) / U, 0.3), { fix: 'troffer', y: 2.68, group: 'exit' }));
    gen.light(cg(single.cx / U, 0), cg(single.cz / U, 0.3), { fix: 'troffer', y: 2.68, I: 1.5, radius: 6 });
    // --- reception ---
    const R = start, face = 0; gen.prop('receptionDesk', R.cx, R.z * U + 1.5, 0); gen.item('flashlight', R.cx + 0.35, 1.115, R.z * U + 1.68, { rot: 0.6 }); gen.item('note', R.cx - 0.5, 1.112, R.z * U + 1.66, { note: 'w1', flat: 1 }); gen.prop('phone', R.cx - 0.75, R.z * U + 1.3, 0.2, { y: 0.755 }); gen.prop('crt', R.cx + 0.6, R.z * U + 1.25, 2.8, { y: 0.755 }); gen.use('phone', R.cx - 0.75, 0.85, R.z * U + 1.3, { r: 0.3 });
    gen.spawn = { x: R.cx, z: R.cz + 1.2, yaw: 0 }; gen.prop('ticketPost', R.cx + 2.4, R.cz - 0.2, 0); gen.use('ticket', R.cx + 2.4, 1.05, R.cz - 0.2, { r: 0.3 });
    gen._runs = map.wallRuns(); const inR = (r) => (w) => w.room === r.id; for (let i = 0; i < 3; i++) gen.wallProp('chairRow', inR(R), { margin: 2 }); gen.wallProp('waterCooler', inR(R)); gen.wallProp('deadPlant', inR(R)); gen.wallMount('wallClock', inR(R), 1.95); gen.wallSign(inR(R), 1.75, 1.6, 0.36, plate(['NOW SERVING', 'nobody'], { bg: '#33200f', fg: '#c9a75a' }));
    // --- queue hall: chairs in rows, all facing a wall ---
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if (rng.chance(0.85)) gen.tryProp('chairRow', queue.cx - 4.6 + c * 3.05, queue.cz - 1.7 + r * 1.55, rng.f(-0.04, 0.04), { group: 'queue' });
    gen.wallSign(inR(queue), 1.0, 2.6, 0.8, hand(['your number was called', 'you were not listening'], { drip: 1 }));
    // --- one chair under one lamp ---
    gen.prop('waitChair', single.cx, single.cz, rng.f(6.28), { group: 'watcher' }); gen.item('note', single.cx + 0.05, 0.495, single.cz, { note: 'w3' });
    // --- copy room ---
    gen.wallProp('copier', inR(copy)); gen.wallProp('copier', inR(copy)); for (let i = 0; i < 4; i++) gen.wallProp('filing', inR(copy)); gen.wallProp('officeDesk', inR(copy)); gen.tryProp('paperScatter', copy.cx, copy.cz); gen.tryProp('paperScatter', copy.cx + 1, copy.cz - 1.2);
    shelter(gen, shel, 'w4'); gen.wallSign(inR(shel), 1.1, 1.8, 0.7, hand(['it cannot stand', 'the lamp'], { color: 'rgba(40,20,10,.8)' }));
    vault(gen, sec, 0); gen.item('medkit', sec.cx, 0, sec.cz - 0.9); gen.item('flare', sec2.cx + 0.6, 0, sec2.cz); gen.item('battery', sec2.cx + 0.3, 0, sec2.cz + 0.6); gen.item('note', sec2.cx, 0.02, sec2.cz, { note: 'w6' }); gen.item('crowbar', sec2.cx - 0.7, 0, sec2.cz + 0.2); gen.light(sec2.cx, sec2.cz, { fix: 'bulb', hang: 2.4, y: 1.8, w: 0.2, d: 0.2, I: 0.45, radius: 5, color: [1, 0.6, 0.3], flicker: 1 });
    if (v1) { gen.data.vent = v1; gen.use('grille', v1.x, 0.5, v1.z, { rot: v1.rot, r: 0.6 }); }
    // --- the exit that is only there in the dark ---
    const side = es === 'n' ? 1 : -1, ez = side > 0 ? (exit.z + exit.h) * U : exit.z * U; gen.data.exit = { x: exit.cx, z: ez, rot: side > 0 ? Math.PI : 0 }; gen.use('exit', exit.cx, 1.1, ez, { r: 0.8, locked: true });
    // --- general dressing ---
    const any = (w) => w.ceil > 2.5 && !gen.rooms[w.room]?.shelter;
    const T1 = { waitChair: 20, filing: 12, officeDesk: 10, chairRow: 12, couch: 5, waterCooler: 5, sideTable: 7, trash: 10, deadPlant: 7, cartons: 9, bookshelf: 5, partition: 6, copier: 2, locker: 0 };
    for (let i = 0; i < 140; i++) gen.wallProp(rng.weighted(T1), any, { tries: 4 }); for (let i = 0; i < 9; i++) gen.wallProp('locker', any, { tries: 20 });
    gen.measure(); const fl = gen.floorSpots(150, (p) => !gen.rooms[p.room]?.shelter); let c = 0; for (const p of fl) { const t = rng.weighted({ officeChair: 6, chairFallen: 6, paperScatter: 26, rubble: 14, waitChair: 6, carton: 6, partition: 4, ladder: 1.5, bucket: 5, cone: 2 }); if (gen.tryProp(t, p.x, p.z, rng.f(6.28))) { if (t === 'bucket') gen.stain(p.x, p.z, 1.1, 'wet', 0.8); if (t === 'rubble') gen.prop('cables', p.x, p.z, 0, { y: 1.8 }); if (++c > 85) break; } }
    for (const s of [...gen.spots]) if (s.on.type === 'officeDesk') { const dx = Math.cos(s.rot), dz = -Math.sin(s.rot); if (rng.chance(0.75)) { gen.prop('crt', s.x - dx * 0.25, s.z - dz * 0.25, s.rot + rng.f(-0.3, 0.3), { y: 0.747 }); gen.prop('keyboard', s.x - dx * 0.25 + Math.sin(s.rot) * 0.24, s.z - dz * 0.25 + Math.cos(s.rot) * 0.24, s.rot + rng.f(-0.1, 0.1), { y: 0.747 }); } if (rng.chance(0.4)) gen.prop('phone', s.x + dx * 0.5, s.z + dz * 0.5, s.rot + rng.f(-0.4, 0.4), { y: 0.747 }); }
    for (let i = 0; i < 60; i++) gen.wallMount('outlet', any, 0.32); for (let i = 0; i < 9; i++) gen.wallMount('wallClock', any, 1.95); for (let i = 0; i < 14; i++) gen.wallMount('frame', any, 1.25); for (let i = 0; i < 5; i++) gen.wallMount('extinguisher', any, 0.75);
    for (const p of gen.floorSpots(60)) gen.stain(p.x, p.z, rng.f(0.5, 1.9), rng.chance(0.86) ? 'wet' : 'blood', rng.f(0.35, 0.9));
    for (const t of [['do not sit'], ['the hum is', 'counting'], ['LEFT', 'LEFT', 'LEFT', 'left?'], ['it only looks', 'when you do'], ['I have been', 'to this room'], ['turn them OFF']]) gen.wallSign(any, rng.f(0.9, 1.3), 1.3, 0.35 * t.length, hand(t, { drip: rng.chance(0.4) }));
    for (let i = 0; i < 5; i++) gen.wallSign(any, 1.7, 0.7, 0.24, plate(rng.pick([['WAITING AREA', 'continued'], ['ROOM 0', 'see room 0'], ['QUIET PLEASE'], ['FORMS', 'none left'], ['INTERVIEWS', 'in progress']]), { bg: '#2e2413', fg: '#c7b069' }));
    // --- puzzle pieces ---
    const G3 = rng.shuffle(['stair', 'eye', 'lamp', 'key', 'wave', 'door']).slice(0, 3), sw = []; const cand = []; for (let i = 0; i < 60; i++) { const w = gen.wallMount('_', (r) => any(r) && r.room !== start.id && r.room !== exit.id, 1.2, { only: true, sep: 1.4 }); const q = w ? gen.reach(w.x, w.z) : 0; if (q > 0 && (q < gen.maxD * 0.6 || i > 48 && cand.length < 6)) cand.push(w); }
    gen.spread(cand, 3, 0.25, [{ x: exit.cx, z: exit.cz }]).forEach((w, i) => { const u = gen.use('breaker', w.x, 1.25, w.z, { rot: w.rot, glyph: G3[i], r: 0.4 }); sw.push(u); gen.light(w.x + Math.sin(w.rot) * 0.3, w.z + Math.cos(w.rot) * 0.3, { fix: 'cage', wallFix: true, px: w.x, pz: w.z, rot: w.rot, y: 2.2, I: 1.1, radius: 6.5, w: 0.2, d: 0.2, panel: false, color: [1, 0.16, 0.08], group: 'brk' + i, keep: true }); gen.sign({ x: w.x + Math.sin(w.rot) * 0.01, y: 1.72, z: w.z + Math.cos(w.rot) * 0.01, ry: w.rot, w: 0.36, h: 0.36, draw: glyphPlate(G3[i]) }); });
    gen.data.glyphs = G3; gen.sign({ x: exit.cx, y: 2.3, z: ez + (side > 0 ? -0.012 : 0.012), ry: side > 0 ? Math.PI : 0, w: 1.5, h: 0.5, draw: (g, w, h) => G3.forEach((n, i) => glyphPlate(n)(Object.assign(g), 0, 0) || 0) }); gen.signs.pop();
    G3.forEach((n, i) => gen.sign({ x: exit.cx + (i - 1) * 0.55, y: 2.36, z: ez + (side > 0 ? -0.012 : 0.012), ry: side > 0 ? Math.PI : 0, w: 0.36, h: 0.36, draw: glyphPlate(n) }));
    gen.placeItems('note', 2, { spread: true, min: 0.2, data: (i) => ({ note: ['w2', 'w5'][i] }) }); supplies(gen, { battery: 5, bottle: 6, k: o.supply ?? 1 }); gen.loot(LOOT, 0.55);
    for (const u of sw) arrows(gen, u, 9, 'BREAKER', { filter: (w) => any(w) && w.room !== exit.id, bg: '#4a130c', fg: '#ffc9a8' });
    arrows(gen, { x: exit.cx, z: exit.cz }, 16, 'WAY OUT', { filter: (w) => any(w) && w.room !== exit.id, bg: '#2e2413', fg: '#c7b069' });
    return gen;
  },
  setup(g) {
    const d = g.gen.data, sw = g.gen.inter.filter((u) => u.kind === 'breaker'), lamps = g.gen.lights.filter((l) => l.group === 'exit'), E = d.exit, off = () => sw.filter((u) => g.flag('u:' + u.id)).length;
    const apply = () => { lamps.forEach((l, i) => { l.on = i % 3 >= off(); }); sw.forEach((u, i) => g.light.group('brk' + i, !g.flag('u:' + u.id))); }; apply();
    // the door is modelled in full but only shows itself in darkness
    const geo = new Geo(), door = new THREE.Group(), leaf = new THREE.Group(), face = new Geo(); geo.mat('#4a3c1e', T.WOOD, 0.7); for (const s of [-1, 1]) geo.box(s * 0.56, 0, 0.03, 0.12, 2.16, 0.08, 0.01); geo.box(0, 2.08, 0.03, 1.24, 0.12, 0.08, 0.01); face.push(0, 0, 0, 0, 0, 0); DOORS.hotel.leaf(face, 1.0, 2.06, {}); face.pop();
    const a = new THREE.Mesh(geo.build(), g.world.mP), b = new THREE.Mesh(face.build(), g.world.mP); b.position.x = 0.5; leaf.position.set(-0.5, 0, 0.035); leaf.add(b); const seam = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.06), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.75) })); seam.position.set(0, 1.03, 0.015); door.add(a, leaf, seam); door.position.set(E.x, 0, E.z); door.rotation.y = E.rot; door.visible = false; g.world.group.add(door); const glow = g.light.add({ x: E.x + Math.sin(E.rot) * 0.5, y: 0.5, z: E.z + Math.cos(E.rot) * 0.5, color: [1, 0.6, 0.28], I: 0, r: 7 }); glow.keep = true;
    let k = 0, opening = 0, told = false; for (const u of sw) g.audio.play('machine', { loop: true, x: u.x, y: 1.3, z: u.z, vol: 0.16, bus: 'env', ref: 1.2, roll: 1.6 });
    return {
      use: {
        breaker: (u) => (g.flag('u:' + u.id) ? { label: '' } : { label: 'Throw the breaker', act: () => { g.setFlag('u:' + u.id); g.act.setPart(u, true); g.audio.play('breaker', { x: u.x, y: 1.3, z: u.z, vol: 1 }); g.noise(u.x, u.z, 14, 'metal'); apply(); g.light.outage(u.x, u.z, 9, 14, { wave: true }); g.audio.play('powerdown', { vol: 0.5, bus: 'env' }); g.dir.menace = 0.5; const n = off(); g.ui.sub(n < 3 ? `Somewhere, a third of a room goes dark. ${3 - n} left.` : 'The exit hall is dark now. Something in it relaxes.', 5); g.autosave(); } }),
        exit: () => ({ label: k > 0.7 ? 'Open the door' : '', act: () => { if (opening) return; opening = 0.01; g.audio.play('door_wood', { vol: 0.9 }); g.player.frozen = 3; setTimeout(() => g.complete('exit'), 1300); } })
      },
      targets: () => (!g.inv.has('flashlight') ? g.items.list.filter((i) => i.kind === 'flashlight') : off() < 3 ? g.gen.inter.filter((u) => u.kind === 'breaker' && !g.flag('u:' + u.id)) : [E]),
      objective: () => (!g.inv.has('flashlight') ? 'Look for something useful at the reception desk.' : off() < 3 ? `Turn off the lights in the exit hall. Breakers thrown: ${off()} of 3. Each has a red lamp over it. Follow the arrow or the red BREAKER signs.` : 'Go to the dark exit hall. The door is shy of light, so do not shine a torch at it.'),
      update(dt) {
        const near = Math.hypot(E.x - g.player.x, E.z - g.player.z); if (off() < 3 || near > 26) { glow.I = 0; door.visible = false; k = 0; return; }
        const lit = g.light.beam(E.x + Math.sin(E.rot) * 0.4, 1.3, E.z + Math.cos(E.rot) * 0.4) > 0.05 || !!g.fx.flareNear(E.x, E.z, 5); k = Math.max(0, Math.min(1, k + (lit && !opening ? -dt * 3.5 : dt * 0.55))); if (lit && k < 0.05 && !told && near < 9) { told = true; g.ui.sub('For a moment there was a door there.', 4); }
        door.visible = k > 0.02; const s = k * k * (3 - 2 * k); door.scale.set(1, 0.02 + 0.98 * s, 1); if (opening) { opening = Math.min(1, opening + dt * 0.8); leaf.rotation.y = -opening * 1.5; } glow.I = s * (0.55 + opening * 3) * (0.9 + 0.1 * Math.sin(g.time * 2.3));
      }
    };
  }
};
