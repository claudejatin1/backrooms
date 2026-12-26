// Ceiling light fittings (kept as props so they instance and flicker with their lamp).
import { PROPS } from './Props.js';
import { T } from '../render/Geo.js';
const add = (name, s, build) => { PROPS[name] = { name, s, build, solid: false, v: 1, wall: true, fixture: true }; };
// glowing diffuser with brighter tubes, dark edges and a few dead insects
const diffuser = (g, r, w, d, y, col) => {
  const nx = 12, nz = 6; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const v = []; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const u = (i + a) / nx, q = (j + b) / nz, tube = 0.72 + 0.28 * Math.pow(Math.abs(Math.cos(q * Math.PI * 2)), 1.5), e = Math.min(1, Math.min(u, 1 - u, q * 0.5, (1 - q) * 0.5) * 9 + 0.5), n = 0.93 + 0.1 * r.f(1); g.mat(col, T.GLASS, 1, 0, 0.94 * tube * e * n); v.push(g.vert((u - 0.5) * w, y, (q - 0.5) * d, 0, -1, 0)); } g.quad(...v);
  }
};
// origin at the ceiling plane, hanging down
add('troffer', [1.2, 0.1, 0.6], (g, r) => { g.mat('#a79a6c', T.PAINT); for (const s of [-1, 1]) g.box(0, -0.022, s * 0.285, 1.2, 0.03, 0.03, 0.004).box(s * 0.585, -0.022, 0, 0.03, 0.03, 0.56, 0.004); diffuser(g, r, 1.14, 0.54, -0.006, '#fff0b8'); });
add('trofferW', [1.2, 0.1, 0.6], (g, r) => { g.mat('#8d918c', T.PAINT); for (const s of [-1, 1]) g.box(0, -0.022, s * 0.285, 1.2, 0.03, 0.03, 0.004).box(s * 0.585, -0.022, 0, 0.03, 0.03, 0.56, 0.004); diffuser(g, r, 1.14, 0.54, -0.006, '#dcf0ea'); });
add('strip', [1.3, 0.6, 0.2], (g) => { g.mat('#4e5250', T.PAINT).box(0, -0.52, 0, 1.3, 0.05, 0.09, 0.01); for (const s of [-1, 1]) { g.push(0, -0.51, s * 0.06, s * 0.6, 0, 0).box(0, 0, s * 0.03, 1.3, 0.008, 0.1, 0.002).pop(); g.mat('#191919', T.RUBBER).cyl(s * 0.5, -0.48, 0, 0.004, 0.48, 5).mat('#4e5250', T.PAINT); } g.mat('#e8f4e6', T.GLASS, 1, 0, 0.98).push(0, -0.545, 0, 0, 0, Math.PI / 2).cyl(0, -0.6, 0, 0.016, 1.2, 10).pop(); });
add('highbay', [0.6, 1.0, 0.6], (g) => { g.mat('#191919', T.RUBBER).cyl(0, -0.55, 0, 0.012, 0.55, 6); g.mat('#464a47', T.PAINT).lathe(0, -0.9, 0, [[0.29, 0], [0.24, 0.12], [0.12, 0.24], [0.08, 0.27], [0.08, 0.4], [0, 0.42]], 22).lathe(0, -0.9, 0, [[0.115, 0.23], [0.235, 0.12], [0.285, 0]], 22); g.mat('#ffd9a0', T.GLASS, 1, 0, 0.98).sphere(0, -0.76, 0, 0.09, 12, 1.3); });
add('bulb', [0.12, 0.7, 0.12], (g) => { g.mat('#151515', T.RUBBER).cyl(0, -0.5, 0, 0.005, 0.5, 5).cyl(0, -0.55, 0, 0.022, 0.06, 10); g.mat('#ffcf8c', T.GLASS, 1, 0, 0.98).lathe(0, -0.67, 0, [[0, 0], [0.028, 0.008], [0.038, 0.04], [0.03, 0.08], [0.016, 0.12]], 12, 0, Math.PI * 2, true); });
add('emergency', [0.2, 0.16, 0.2], (g) => { g.mat('#22211f', T.PAINT).cyl(0, -0.04, 0, 0.09, 0.04, 16); g.mat('#ff2a12', T.GLASS, 1, 0, 0.9).lathe(0, -0.15, 0, [[0, 0], [0.05, 0.01], [0.068, 0.05], [0.07, 0.11]], 16, 0, Math.PI * 2, true); });
add('downlight', [0.3, 0.1, 0.3], (g) => { g.mat('#6d6759', T.METAL, 1, 0.7).lathe(0, -0.02, 0, [[0.11, 0.02], [0.15, 0.0], [0.15, 0.02]], 22); g.mat('#ffe0b4', T.GLASS, 1, 0, 0.93).lathe(0, -0.004, 0, [[0.001, 0], [0.11, 0]], 22); });
