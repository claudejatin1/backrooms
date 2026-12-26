// Floor 2. The Boiler Run: service tunnels that got hotter the longer nobody fixed them.
import { Gen, U } from '../world/Gen.js';
import { PROPS } from '../world/Props.js';
import { hand, plate, stencil, supplies, LOOT, extras, dress, stains, arrows, T } from './common.js';
export default {
  id: 2, name: 'The Boiler Run', sub: 'Mind your head, and the rest of you', surface: 'concrete', surfaces: ['concrete', 'metal'], reverb: [1.3, 0.5, 0.5], hum: 0.5, bedVol: 0.42, key: [36, [0, 6, 12, 15]],
  intro: 'Something down here is keeping the whole building warm.',
  theme: {
    walls: [{ tex: 'concrete', c: ['#5a5048', '#443a34', '#1c1512'] }, { tex: 'stripwall' }], floors: [{ tex: 'slab' }, { tex: 'grate' }], ceils: [{ tex: 'concrete', c: ['#3f3833', '#2e2824', '#120e0c'] }], trims: [{ h: 0.1, d: 0.04, y: 1.15, color: '#5c2418', tile: T.RUST, prof: [[0, 0], [0.7, 0.05], [1, 0.3], [1, 0.7], [0.7, 0.95], [0, 1]] }],
    ambient: [0.012, 0.005, 0.004], bounce: [0.5, 0.26, 0.18], fog: 0.032, fogColor: [1, 0.72, 0.58], wet: 1, grime: 1, exposure: 1.3, tint: [1.05, 0.96, 0.9], lift: [0.5, 0.12, 0.05], sat: 0.95, con: 0.5
  },
  ambience: { bed: 'machine', bed2: 'rumble', events: ['groan', 'clang', 'drip', 'knock', 'groan', 'machine'], music: 0.4 },
  creatures: [{ kind: 'hark', n: 1, delay: 35 }, { kind: 'hark', n: 1, delay: 150 }],
  generate(seed, o = {}) {
    const N = 9, P = 30, S = N * P + 24, gen = new Gen(seed, S, S, 2.35), { map, rng: r } = gen, at = (i) => 16 + i * P, W = 6, E = new Set(), key = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
    // tunnels: a spanning tree plus loops so there is nearly always a way round
    const seen = new Set([0]), st = [0]; while (st.length) { const c = st[st.length - 1], x = c % N, y = (c / N) | 0, nb = r.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen.has(b * N + a))); if (!nb.length) { st.pop(); continue; } const n = nb[0][1] * N + nb[0][0]; E.add(key(c, n)); seen.add(n); st.push(n); } for (let i = 0; i < 26; i++) { const c = r.i(0, N * N - 1), x = c % N; if (r.chance(0.5) ? x < N - 1 && E.add(key(c, c + 1)) : c + N < N * N && E.add(key(c, c + N))); }
    const seg = []; for (const e of E) { const [a, b] = e.split('_').map(Number), x = at(a % N), z = at((a / N) | 0), h = b === a + 1, g = r.chance(0.3) ? 1 : 0, w = r.chance(0.22) ? 5 : W; map.carve(x, z, h ? P + W : w, h ? w : P + W, { ceil: r.pick([2.2, 2.35, 2.35, 2.6]), wall: g, floor: g, top: 0 }); seg.push({ x, z, h, w }); }
    // boiler rooms, one per valve, and cooler side rooms
    const cells = r.shuffle(Array.from({ length: N * N }, (_, i) => i).filter((i) => i > N + 1)), used = [], far = (c, d) => used.every((q) => Math.abs((q % N) - (c % N)) + Math.abs(((q / N) | 0) - ((c / N) | 0)) >= d), take = (d) => { const i = cells.findIndex((c) => far(c, d)); const c = cells.splice(i < 0 ? 0 : i, 1)[0]; used.push(c); return c; };
    const mk = (d, w, h, op) => { const c = take(d), x = at(c % N) + 3 - (w >> 1), z = at((c / N) | 0) + 3 - (h >> 1); return gen.room(Math.max(3, Math.min(S - w - 3, x)), Math.max(3, Math.min(S - h - 3, z)), w, h, { wall: 1, floor: 1, top: 0, ...op }); };
    const B = [0, 1, 2].map(() => mk(4, 25, 25, { ceil: 4.6, name: 'Boiler room', hot: 1 })), cool = [0, 1, 2, 3, 4].map(() => mk(2, 15, 14, { ceil: 2.6, name: 'Side room', wall: 0, floor: 0 }));
    gen.spawn = { x: (at(0) + 3) * U, z: (at(0) + 3) * U, yaw: E.has(key(0, 1)) ? -Math.PI / 2 : Math.PI };
    // the way out: a tunnel full of steam ending in a pressure door
    const ex = at(N - 1), ez = at(N - 1); map.carve(ex, ez, 6, 6, { ceil: 2.35 }); const xr = gen.room(ex - 34, ez + 9, 12, 10, { ceil: 2.6, wall: 1, floor: 1, top: 0, name: 'Exit' }); map.carve(ex, ez, 6, 17, { ceil: 2.35, wall: 1, floor: 1 }); map.carve(ex - 20, ez + 11, 26, 6, { ceil: 2.35, wall: 1, floor: 1, keep: true }); map.carve(ex - 22, ez + 11, 2, 6, { ceil: 2.2, wall: 1, floor: 1, keep: true }); const bd = gen.door(ex - 21, ez + 11, 'z', { w: 6, h: 2.2, style: 'blast', auto: true, noAI: true }); gen.data.door = bd; map.connect(r, 6);
    for (let i = 0; i < 3; i++) gen.hazards.push({ kind: 'steam', x: (ex - 1 - i * 6) * U, y: 1.0, z: (ez + 11) * U + 0.05, dx: 0, dz: 1, len: 1.8, on: 1e6, off: 0.01, phase: 0, gate: i });
    gen.light(gen.spawn.x, gen.spawn.z, { fix: 'bulb', y: 2.05, I: 1, radius: 6.5, w: 0.2, d: 0.2, color: [1, 0.72, 0.42], flicker: 1 });
    // boilers and valves
    B.forEach((q, i) => { gen.prop('boiler', q.cx - 1.6, q.cz - 1.6, 0); gen.prop('boiler', q.cx + 1.6, q.cz - 1.6, 0); gen.hazards.push({ kind: 'heat', x: q.cx, z: q.cz, r: 5.2, k: 0.75 }); });
    gen._runs = map.wallRuns(); B.forEach((q, i) => { let w = null; for (let t = 0; t < 30 && !w; t++) w = gen.wallMount('_', (a) => a.room === q.id && a.len > 6, 1.15, { only: true, margin: 4 }); w ||= { x: q.cx, z: q.cz + 1, rot: 0 }; gen.use('valve', w.x, 1.15, w.z, { rot: w.rot, r: 0.5, n: i }); gen.prop('pump', q.cx + 2.6, q.cz + 2.3, 1.57); gen.light(q.cx, q.cz, { fix: 'emergency', y: 4.3, I: 0.85, radius: 8, w: 0.3, d: 0.3, color: [1, 0.24, 0.1], flicker: 1 }); gen.light(q.cx - 2.4, q.cz + 2, { fix: 'bulb', y: 3.6, I: 0.8, radius: 6, w: 0.2, d: 0.2, color: [1, 0.66, 0.36], flicker: r.i(0, 2) }); });
    // pipes overhead and at shoulder height, lamps, jets
    for (const s of seg) { const L = P + W; for (let q = 4; q < L - 6; q += 8) { const px = s.h ? s.x + q + 4 : s.x, pz = s.h ? s.z : s.z + q + 4; for (const [off, y] of [[0.17, 2.02], [s.w * U - 0.17, 1.92], [0.16, 0.34]]) { const X = s.h ? px * U : px * U + off, Z = s.h ? pz * U + off : pz * U, k = map.at(X, Z), k2 = map.at(s.h ? X : X + (off < 0.5 ? -0.3 : 0.3), s.h ? Z + (off < 0.5 ? -0.3 : 0.3) : Z); if (map.solid[k] || !map.solid[k2] || map.keep[k] || map.ceil[k] > 2.7 || r.chance(0.2)) continue; gen.prop('pipeRun', X, Z, s.h ? 0 : Math.PI / 2, { y }); } }
      const lx = (s.h ? s.x + P / 2 + 3 : s.x + s.w / 2) * U, lz = (s.h ? s.z + s.w / 2 : s.z + P / 2 + 3) * U; if (r.chance(0.74)) { const red = r.chance(0.6); gen.light(lx, lz, { fix: red ? 'emergency' : 'bulb', y: 2.05, I: red ? 0.75 : 0.95, radius: 7, w: 0.25, d: 0.25, color: red ? [1, 0.16, 0.07] : [1, 0.68, 0.38], flicker: r.chance(0.3) ? 2 : 1 }); }
      if (r.chance(0.36) && Math.hypot(lx - gen.spawn.x, lz - gen.spawn.z) > 9) { const q = r.i(9, L - 11), side = r.chance(0.5) ? 1 : -1, X = (s.h ? s.x + q : side > 0 ? s.x : s.x + s.w) * U + (s.h ? 0 : side * 0.06), Z = (s.h ? (side > 0 ? s.z : s.z + s.w) : s.z + q) * U + (s.h ? side * 0.06 : 0), b = map.at(X - (s.h ? 0 : side * 0.2), Z - (s.h ? side * 0.2 : 0)); if (map.solid[b]) { const y = r.pick([0.9, 1.0, 1.55]); gen.hazards.push({ kind: 'steam', x: X, y, z: Z, dx: s.h ? 0 : side, dz: s.h ? side : 0, len: s.w * U, on: r.f(1.6, 2.6), off: r.f(2.2, 3.4), phase: r.f(9) }); gen.prop('valveWheel', X, Z, s.h ? (side > 0 ? 0 : Math.PI) : (side * Math.PI) / 2, { y: y - 0.2, scale: 0.55 }); } } }
    for (const q of cool) gen.light(q.cx, q.cz, { fix: 'bulb', y: 2.3, I: 1.0, radius: 6.5, w: 0.2, d: 0.2, color: [0.8, 0.92, 1], flicker: r.i(0, 1) }); gen.light(xr.cx, xr.cz, { fix: 'bulb', y: 2.3, I: 1, radius: 6, w: 0.2, d: 0.2, color: [0.75, 0.95, 1] }); gen.light((ex - 8) * U, (ez + 14) * U, { fix: 'emergency', y: 2.05, I: 1, radius: 7, w: 0.25, d: 0.25, color: [1, 0.2, 0.08], flicker: 1 });
    gen.prop('ladder', xr.cx - 1.2, xr.cz, Math.PI / 2, { solid: false }); gen.use('exit', xr.cx - 1.1, 1.2, xr.cz, { r: 0.8 });
    const any = (w) => !gen.rooms[w.room]?.shelter && w.room !== xr.id, rm = (w) => w.room >= 0 && any(w); extras(gen, 2, 'b2', { wall: 0, floor: 0, top: 0 });
    dress(gen, { workbench: 4, toolcart: 3, barrel: 6, locker: 5, panel: 4, pump: 3, crate: 3, bucket: 3, shelf: 2 }, 46, { bucket: 3, rubble: 5, cone: 1 }, 14, rm); for (let i = 0; i < 9; i++) gen.wallProp('locker', any, { tries: 24 }); for (let i = 0; i < 12; i++) gen.wallProp('barrel', any, { tries: 8 });
    for (const t of ['HOT', 'HOT', 'RUN 7', 'RUN 7', 'NO REST']) gen.wallSign(any, 1.35, 1.1, 0.4, stencil(t, 'rgba(210,160,60,.6)')); for (const t of [['it clicks', 'before it turns'], ['count: hiss', 'two three clear'], ['no town above']]) gen.wallSign(any, 1.3, 1.2, 0.34 * t.length, hand(t, { color: 'rgba(200,180,150,.6)' })); stains(gen, 70, 0.1, 1);
    gen.measure(); arrows(gen, { x: (ex + 3) * U, z: (ez + 3) * U }, 18, 'SHAFT', { filter: any, y: 1.45, w: 0.8, bg: '#3a1a10', fg: '#e09a50' });
    gen.placeItems('note', 2, { spread: true, min: 0.03, data: (i) => ({ note: ['b1', 's2'][i] }) }); gen.placeItems('crowbar', 1, { spread: true, min: 0.3 }); supplies(gen, { battery: 6, medkit: 3, bottle: 7, k: o.supply ?? 1 }); gen.loot(LOOT, 0.6); return gen;
  },
  setup(g) {
    const V = g.gen.inter.filter((u) => u.kind === 'valve'), n = () => V.filter((u) => g.flag('u:' + u.id)).length, apply = () => { const k = n(); for (const h of g.haz.list) if (h.gate !== undefined) h.dead = h.gate < k; if (k === 3) g.gen.data.door.target = 1; }; apply();
    return {
      use: {
        valve: (u) => (g.flag('u:' + u.id) ? { label: '' } : { label: 'Turn the red wheel', hold: 4.5, turn: 1, sound: 'valve', noise: 9, act: () => { g.setFlag('u:' + u.id); g.audio.play('metalgroan', { vol: 0.8, bus: 'env' }); g.player.shake(0.5); g.noise(u.x, u.z, 24, 'metal'); apply(); const k = n(); g.ui.sub(k < 3 ? `The pressure drops by a third. ${3 - k} to go.` : 'The pipes go quiet. Far off, a heavy door lifts.', 5); if (k === 3) g.audio.play('door_heavy', { vol: 0.6, bus: 'env' }); g.autosave(); } }),
        exit: () => ({ label: 'Climb down the shaft', hold: 1, act: () => g.complete('shaft') })
      }, targets: () => (n() < 3 ? g.gen.inter.filter((u) => u.kind === 'valve' && !g.flag('u:' + u.id)) : g.gen.inter.filter((u) => u.kind === 'exit')),
      objective: () => (n() < 3 ? `Close the red wheels in the boiler rooms: ${n()} of 3. Rest in the cool side rooms.` : 'The steam has cleared. Follow the SHAFT signs to the way down.')
    };
  }
};
export { PROPS };
