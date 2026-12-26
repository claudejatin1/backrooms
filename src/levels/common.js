// Pieces every floor shares: hand-written text styles, shelters, hidden rooms, supplies.
import { U } from '../core/util.js';
import { T } from '../render/Geo.js';

export const hand = (lines, o = {}) => (g, w, h) => { // marker or scratched handwriting
  g.fillStyle = o.color || 'rgba(26,16,10,.86)'; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = lines.length, s = (h / n) * (o.size || 0.8);
  lines.forEach((t, i) => { let fs = s; g.font = `${o.weight || 600} ${fs}px "Segoe Print","Bradley Hand","Comic Neue",cursive`; const tw = g.measureText(t).width; if (tw > w * 0.95) { fs *= (w * 0.95) / tw; g.font = `${o.weight || 600} ${fs}px "Segoe Print","Bradley Hand","Comic Neue",cursive`; } let x = w / 2 - g.measureText(t).width / 2; g.textAlign = 'left'; for (const c of t) { g.save(); g.translate(x, h * ((i + 0.5) / n) + Math.sin(x * 0.07 + i * 5) * fs * 0.06); g.rotate(Math.sin(x * 0.13 + i) * 0.05); g.fillText(c, 0, 0); g.restore(); x += g.measureText(c).width; } });
  if (o.drip) for (let i = 0; i < 9; i++) { const x = w * (0.1 + 0.8 * ((i * 0.37) % 1)); g.fillRect(x, h * 0.55, w * 0.006, h * (0.1 + 0.3 * ((i * 0.61) % 1))); }
};
export const plate = (text, o = {}) => (g, w, h) => { g.fillStyle = o.bg || '#2a2620'; g.fillRect(0, 0, w, h); g.strokeStyle = o.fg || '#cbbf9a'; g.lineWidth = h * 0.03; g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14); g.fillStyle = o.fg || '#cbbf9a'; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = [].concat(text); L.forEach((t, i) => { let s = (h / L.length) * (i ? 0.42 : 0.56); g.font = `700 ${s}px "Arial Narrow",Arial,sans-serif`; const k = g.measureText(t).width; if (k > w * 0.86) { s *= (w * 0.86) / k; g.font = `700 ${s}px "Arial Narrow",Arial,sans-serif`; } g.fillText(t, w / 2, h * ((i + 0.52) / L.length)); }); };
export const stencil = (text, color = 'rgba(200,190,150,.55)') => (g, w, h) => { g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = h * 0.9; g.font = `900 ${s}px "Arial Narrow",Impact,sans-serif`; const k = g.measureText(text).width; if (k > w * 0.96) { s *= (w * 0.96) / k; g.font = `900 ${s}px "Arial Narrow",Impact,sans-serif`; } g.fillText(text, w / 2, h * 0.54); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 160; i++) { g.globalAlpha = 0.5; g.fillRect((i * 97.3) % w, (i * 61.7) % h, w * 0.012, h * 0.02); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
// The building's own marks. Used on walls, breakers, locks and in notes.
export const GLYPHS = ['stair', 'eye', 'lamp', 'key', 'wave', 'door', 'tooth', 'moon'];
export function glyph(g, n, x, y, s, color = '#c9bd98') {
  g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = color; g.lineWidth = s * 0.09; g.lineCap = g.lineJoin = 'round'; g.beginPath(); const h = s / 2;
  switch (n) {
    case 'stair': g.moveTo(-h, h * 0.8); g.lineTo(-h, h * 0.2); g.lineTo(-h * 0.3, h * 0.2); g.lineTo(-h * 0.3, -h * 0.3); g.lineTo(h * 0.35, -h * 0.3); g.lineTo(h * 0.35, -h * 0.8); g.lineTo(h, -h * 0.8); break;
    case 'eye': g.moveTo(-h, 0); g.quadraticCurveTo(0, -h * 1.1, h, 0); g.quadraticCurveTo(0, h * 1.1, -h, 0); g.moveTo(h * 0.25, 0); g.arc(0, 0, h * 0.25, 0, 7); break;
    case 'lamp': g.moveTo(0, -h); g.lineTo(0, -h * 0.4); g.moveTo(-h * 0.7, h * 0.3); g.lineTo(-h * 0.3, -h * 0.4); g.lineTo(h * 0.3, -h * 0.4); g.lineTo(h * 0.7, h * 0.3); g.closePath(); g.moveTo(0, h * 0.5); g.lineTo(0, h * 0.9); g.moveTo(-h * 0.5, h * 0.5); g.lineTo(-h * 0.7, h * 0.85); g.moveTo(h * 0.5, h * 0.5); g.lineTo(h * 0.7, h * 0.85); break;
    case 'key': g.arc(0, -h * 0.5, h * 0.4, 0, 7); g.moveTo(0, -h * 0.1); g.lineTo(0, h); g.moveTo(0, h * 0.85); g.lineTo(h * 0.4, h * 0.85); g.moveTo(0, h * 0.5); g.lineTo(h * 0.3, h * 0.5); break;
    case 'wave': for (const q of [-0.5, 0, 0.5]) { g.moveTo(-h, h * q); g.bezierCurveTo(-h * 0.4, h * (q - 0.5), h * 0.4, h * (q + 0.5), h, h * q); } break;
    case 'door': g.rect(-h * 0.55, -h * 0.9, h * 1.1, h * 1.8); g.moveTo(h * 0.3, 0.05 * h); g.arc(h * 0.25, 0.05 * h, h * 0.05, 0, 7); break;
    case 'tooth': g.moveTo(-h * 0.7, -h * 0.7); g.quadraticCurveTo(0, -h * 0.3, h * 0.7, -h * 0.7); g.quadraticCurveTo(h * 0.8, h * 0.2, h * 0.4, h * 0.9); g.lineTo(0, h * 0.2); g.lineTo(-h * 0.4, h * 0.9); g.quadraticCurveTo(-h * 0.8, h * 0.2, -h * 0.7, -h * 0.7); break;
    case 'moon': g.arc(0, 0, h * 0.8, 0.7, 5.2); g.quadraticCurveTo(-h * 0.1, -h * 0.1, h * 0.62, h * 0.52); break;
  }
  g.stroke(); g.restore();
}
export const glyphPlate = (n, o = {}) => (g, w, h) => { if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); } glyph(g, n, w / 2, h / 2, Math.min(w, h) * 0.66, o.color || 'rgba(210,60,30,.9)'); };

export const supplies = (gen, o = {}) => { // spread consumables; harder modes thin them out
  const k = o.k ?? 1; const n = (v) => Math.max(1, Math.round(v * k));
  gen.placeItems('battery', n(o.battery ?? 5), { spread: true, min: 0.05 }); gen.placeItems('medkit', n(o.medkit ?? 2), { spread: true, min: 0.2 }); gen.placeItems('tea', n(o.tea ?? 2), { spread: true, min: 0.15 }); gen.placeItems('bottle', n(o.bottle ?? 5), {}); gen.placeItems('flare', n(o.flare ?? 2), { spread: true, min: 0.2 });
};
export const LOOT = { battery: 5, bottle: 4, medkit: 1.5, tea: 2, flare: 1.4, nothing: 3 };

// A place where somebody lasted a while. Sanity recovers here and creatures stay out.
export function shelter(gen, r, note, o = {}) {
  const g = gen.rng, x = r.cx, z = r.cz; gen.prop('campLamp', x, z, 0, { fixtureFor: 1 }); const l = gen.light(x, z, { y: 1.1, color: [1, 0.62, 0.28], I: 1.9, radius: 8, w: 0.2, d: 0.2, panel: false, flicker: 1, warm: true }); gen.props.at(-1).lightId = l.id; l.fixProp = gen.props.at(-1);
  gen.prop('sleepingBag', x - 1.1, z + 0.2, 0.2); if (g.chance(0.7)) gen.prop('sleepingBag', x + 1.15, z - 0.2, -0.35); gen.prop('cans', x + 0.35, z + 0.75); gen.prop('paperScatter', x - 0.3, z - 0.8); gen.item('note', x + 0.05, 0.02, z + 0.45, { note, y: 0.02 }); gen.item('tea', x + 0.6, 0, z + 0.3); gen.item(g.pick(['battery', 'medkit']), x - 0.45, 0, z + 0.6); gen.item('save', x, 0, z, { zone: true, r: Math.min(r.w, r.h) * U * 0.6 }); r.shelter = true;
}
// Sealed room with a floor-plan fragment and an emergency hatch: the second way out.
export function vault(gen, r, frag, o = {}) {
  gen.item('plan', r.cx + 0.4, 0.02, r.cz - 0.2, { frag }); gen.use('hatch', r.cx - 0.6, 0.1, r.cz + 0.3, { r: 0.6 }); r.vault = true; if (!o.dark) gen.light(r.cx, r.cz, { fix: 'bulb', y: (r.ceil || 2.4) - 0.6, w: 0.2, d: 0.2, I: 0.5, radius: 5, color: [1, 0.66, 0.34], flicker: 1, hang: r.ceil || 2.4 });
}
// A small room dug into solid ground beside open floor, joined by a crawl duct or a short passage.
export function nook(gen, w, h, o = {}) {
  const m = gen.map, r = gen.rng; gen.measure(); for (let t = 0; t < 900; t++) {
    const x = r.i(4, m.w - w - 5), z = r.i(4, m.h - h - 5); let ok = true; for (let j = z - 2; j < z + h + 2 && ok; j++) for (let i = x - 2; i < x + w + 2; i++) if (!m.solid[m.i(i, j)] || m.resv[m.i(i, j)]) { ok = false; break; } if (!ok) continue; if (o.far && Math.hypot((x + w / 2) * U - o.far.x, (z + h / 2) * U - o.far.z) < (o.min || 20)) continue;
    const q = gen.room(x, z, w, h, { ceil: 2.4, seal: true, border: 1, ...o }), v = gen.ventTo(q, undefined, { want: 4, reach: true, max: t > 500 ? 30 : 14, ...(o.crawl ? {} : { ceil: Math.min(2.2, o.ceil || 2.4) }) }); if (v) return Object.assign(q, { v }); gen.rooms.pop(); m.fill(x, z, w, h); for (let j = z - 1; j <= z + h; j++) for (let i = x - 1; i <= x + w; i++) { m.resv[m.i(i, j)] = 0; m.room[m.i(i, j)] = -1; }
  } return null;
}
// The two rooms every floor owes the player.
export function extras(gen, frag, note, o = {}) {
  const s = nook(gen, 14, 11, { name: 'Shelter', ...o }); if (s) shelter(gen, s, note); const v = nook(gen, 10, 10, { name: 'Sealed room', crawl: true, ...o, far: gen.spawn }) || nook(gen, 9, 9, { name: 'Sealed room', crawl: true, ...o }); if (v) { vault(gen, v, frag); gen.use('grille', v.v.x, 0.5, v.v.z, { rot: v.v.rot, r: 0.6 }); } return { s, v };
}
// furniture along walls and out on the floor
export function dress(gen, wall, n, floor = {}, m = 0, any = null) { for (let i = 0; i < n; i++) gen.wallProp(gen.rng.weighted(wall), any, { tries: 5 }); if (!m) return; gen.measure(); let c = 0; for (const p of gen.floorSpots(m * 2, (q) => !gen.rooms[q.room]?.shelter)) { if (gen.tryProp(gen.rng.weighted(floor), p.x, p.z, gen.rng.f(6.28)) && ++c >= m) break; } }
export function stains(gen, n, blood = 0.12, a = 0.8) { for (const p of gen.floorSpots(n)) gen.stain(p.x, p.z, gen.rng.f(0.5, 2), gen.rng.chance(blood) ? 'blood' : 'wet', gen.rng.f(0.35, a)); }
// Direction signs that really do lead somewhere: each arrow follows the walking route.
export const arrowPlate = (text, dir, o = {}) => (g, w, h) => { const bg = o.bg || '#2a2620', fg = o.fg || '#cbbf9a'; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = fg; g.lineWidth = h * 0.035; g.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84); const s = h * 0.24, x = dir < 0 ? h * 0.5 : w - h * 0.5; g.lineWidth = h * 0.09; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - dir * s, h / 2); g.lineTo(x + dir * s, h / 2); g.moveTo(x + dir * s * 0.2, h / 2 - s * 0.75); g.lineTo(x + dir * s, h / 2); g.lineTo(x + dir * s * 0.2, h / 2 + s * 0.75); g.stroke(); let fs = h * 0.44; g.font = `700 ${fs}px "Arial Narrow",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const k = g.measureText(text).width, m = w - h * 1.25; if (k > m) { fs *= m / k; g.font = `700 ${fs}px "Arial Narrow",Arial,sans-serif`; } g.fillText(text, w / 2 - dir * h * 0.38, h * 0.53); };
export function arrows(gen, target, n, text, o = {}) {
  const m = gen.map; let c = 0; for (let t = 0; t < n * 5 && c < n; t++) {
    const p = gen.wallMount('_', o.filter, o.y || 1.7, { only: true, margin: 3, sep: 1.3 }); if (!p || Math.hypot(p.x - target.x, p.z - target.z) < 5) continue; const ax = p.x + Math.sin(p.rot) * 0.9, az = p.z + Math.cos(p.rot) * 0.9, path = m.path(ax, az, target.x, target.z, { limit: 90000 }); if (!path?.length) continue; const q = path[0], dx = q.x - ax, dz = q.z - az, l = Math.hypot(dx, dz), side = (dx * Math.cos(p.rot) - dz * Math.sin(p.rot)) / (l || 1); if (Math.abs(side) < 0.45) continue;
    gen.sign({ x: p.x + Math.sin(p.rot) * 0.004, y: (o.y || 1.7) + 0.13, z: p.z + Math.cos(p.rot) * 0.004, ry: p.rot, w: o.w || 0.95, h: 0.26, draw: arrowPlate(text, side > 0 ? 1 : -1, o) }); c++; } return c;
}
export { T, U };
