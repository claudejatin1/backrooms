// The corridor behind the main menu. Small enough to build in a moment.
import { Gen, U } from '../world/Gen.js';
import level0 from './level0.js';
export default {
  id: -1, name: '', sub: '', surface: 'carpet', reverb: [0.9, 0.4], hum: 1, theme: { ...level0.theme, fog: 0.03, exposure: 1.05 }, ambience: { bed: 'hum', events: [], music: 0.5 }, creatures: [],
  generate(seed) {
    const g = new Gen(seed, 132, 40, 2.7), m = g.map, r = g.rng; g.room(4, 15, 122, 9, { ceil: 2.7, wall: 0, floor: 0, top: 0, name: 'Corridor' });
    for (let i = 0; i < 9; i++) for (const s of [0, 1]) { const x = 12 + i * 13; m.fill(x, s ? 23 : 15, 4, 1); if (r.chance(0.6)) m.carve(x + 5, s ? 23 : 7, 6, 10, { ceil: 2.7, wall: 0, floor: 0, top: 0 }); }
    for (let i = 0; i < 12; i++) { const x = Math.round((8 + i * 10) * U / 0.6) * 0.6; g.light(x, 19.5 * U, { fix: 'troffer', y: 2.68, on: i !== 4 && i !== 7 && i !== 8 && i < 10, flicker: i === 3 || i === 6 ? 2 : i % 3 === 0 ? 1 : 0, I: 1.05 }); }
    g.spawn = { x: 8 * U, z: 19.6 * U, yaw: -Math.PI / 2 }; g.prop('waitChair', 33 * U, 16.9 * U, 0.4); g.prop('chairFallen', 47 * U, 21 * U, 1.2); g.prop('paperScatter', 24 * U, 20.4 * U, 0.5); g.prop('paperScatter', 40 * U, 18 * U, 2); g.prop('cables', 48 * U, 19.4 * U, 0, { y: 1.8 }); g.prop('deadPlant', 20.5 * U, 22 * U, 0); g.prop('filing', 28 * U, 22.1 * U, Math.PI);
    for (let i = 0; i < 12; i++) g.stain(r.f(8, 80) * U, r.f(16, 23) * U, r.f(0.5, 1.5), i % 6 ? 'wet' : 'blood', 0.8);
    return g;
  }
};
