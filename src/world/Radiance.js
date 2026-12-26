// Per-light occluded irradiance on the floor grid, kept as separate footprints so
// that any lamp can flicker, fail or be switched off and the whole room responds.
import * as THREE from 'three';
import { U, clamp } from '../core/util.js';
import { G } from '../render/Uniforms.js';

export class Radiance {
  constructor(map) {
    this.map = map; const n = map.n, w = map.w, h = map.h;
    this.E = new Float32Array(n * 3); this.D = new Float32Array(n * 2); this.S = new Float32Array(n); this.em = new Float32Array(n);
    this.tE = new Uint16Array(n * 4); this.tD = new Uint16Array(n * 4);
    const mk = (d) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; t.onUpdate = () => { t.userData.up = true; }; return t; };
    this.texE = mk(this.tE); this.texD = mk(this.tD);
    this.lights = []; this.lo = 1e9; this.hi = -1;
    this._q = new Int32Array(12000); this._g = new Float32Array(16000);
  }
  // l: {x,z,y,color:[r,g,b],I,radius,w,d,dir?}
  add(l) {
    const m = this.map, r = l.radius || 9, R = Math.ceil(r / U), cx = m.cx(l.x), cz = m.cx(l.z);
    const x0 = Math.max(0, cx - R), x1 = Math.min(m.w - 1, cx + R), z0 = Math.max(0, cz - R), z1 = Math.min(m.h - 1, cz + R), W = x1 - x0 + 1, H = z1 - z0 + 1;
    const val = new Float32Array(W * H), hh = Math.max(0.35, (l.y ?? 2.6) - 1.1);
    // indirect: geodesic falloff around corners
    const gd = this._g.length >= W * H ? this._g.fill(-1, 0, W * H) : (this._g = new Float32Array(W * H).fill(-1));
    if (this._q.length < W * H) this._q = new Int32Array(W * H);
    const q = this._q; let a = 0, b = 0;
    if (!m.isSolid(cx, cz)) { const s = (cz - z0) * W + cx - x0; q[b++] = s; gd[s] = 0; }
    while (a < b) {
      const c = q[a++], x = c % W, z = (c / W) | 0;
      for (let d = 0; d < 4; d++) {
        const X = x + (d === 0) - (d === 1), Z = z + (d === 2) - (d === 3); if (X < 0 || Z < 0 || X >= W || Z >= H) continue;
        const k = Z * W + X; if (gd[k] >= 0 || m.solid[(Z + z0) * m.w + X + x0]) continue;
        gd[k] = gd[c] + U; q[b++] = k;
      }
    }
    const jx = (l.w || 0.6) * 0.42, jz = (l.d || 0.6) * 0.42;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const k = z * m.w + x; if (m.solid[k]) continue;
      const px = (x + 0.5) * U, pz = (z + 0.5) * U, dx = l.x - px, dz = l.z - pz, d = Math.hypot(dx, dz); if (d > r) continue;
      const win = (1 - (d / r) ** 2) ** 2, o = (z - z0) * W + x - x0;
      let vis = 0;
      if (m.los(px, pz, l.x - jx, l.z - jz)) vis += 0.5;
      if (m.los(px, pz, l.x + jx, l.z + jz)) vis += 0.5;
      let v = vis * win / Math.pow(1 + (d * d) / (hh * hh * 1.5), 1.15);
      if (l.dir) v *= clamp(0.15 + (-(dx * l.dir[0] + dz * l.dir[1]) / Math.max(d, 0.3)) * 1.2);
      if (gd[o] >= 0) v += 0.16 * win * Math.exp(-gd[o] / 3.2);
      val[o] = v * l.I;
    }
    Object.assign(l, { x0, z0, W, H, val, cur: 0, hh });
    const pw = Math.max(1, Math.round((l.w || 0.6) / U)), pd = Math.max(1, Math.round((l.d || 0.6) / U));
    l.px = Math.round(l.x / U - pw / 2); l.pz = Math.round(l.z / U - pd / 2); l.pw = pw; l.pd = pd;
    l.index = this.lights.length; this.lights.push(l);
    return l;
  }
  set(l, level) {
    const dl = level - l.cur; if (Math.abs(dl) < 1e-4) return; l.cur = level;
    const m = this.map, [r, g, b] = l.color, lum = 0.3 * r + 0.6 * g + 0.1 * b, hh2 = l.hh * l.hh;
    for (let z = 0; z < l.H; z++) for (let x = 0, o = z * l.W, k = (z + l.z0) * m.w + l.x0; x < l.W; x++, o++, k++) {
      const v = l.val[o] * dl; if (!v) continue;
      this.E[k * 3] += v * r; this.E[k * 3 + 1] += v * g; this.E[k * 3 + 2] += v * b;
      const dx = l.x - (x + l.x0 + 0.5) * U, dz = l.z - (z + l.z0 + 0.5) * U, q = (v * lum) / Math.sqrt(dx * dx + dz * dz + hh2);
      this.D[k * 2] += dx * q; this.D[k * 2 + 1] += dz * q; this.S[k] += v * lum;
    }
    if (l.panel !== false) for (let z = l.pz; z < l.pz + l.pd; z++) for (let x = l.px; x < l.px + l.pw; x++) if (m.in(x, z)) this.em[m.i(x, z)] += dl * (l.glow ?? 1);
    this.lo = Math.min(this.lo, l.z0); this.hi = Math.max(this.hi, l.z0 + l.H - 1);
  }
  flush() {
    if (this.hi < 0) return;
    const m = this.map, w = m.w, h16 = THREE.DataUtils.toHalfFloat, z0 = Math.max(0, this.lo - 1), z1 = Math.min(m.h - 1, this.hi + 1), E = this.E, tE = this.tE, tD = this.tD;
    for (let z = z0; z <= z1; z++) for (let x = 0; x < w; x++) {
      const k = z * w + x, o = k * 4;
      if (!m.solid[k]) {
        const s = 1 / Math.max(1e-4, this.S[k]);
        tE[o] = h16(Math.max(0, E[k * 3])); tE[o + 1] = h16(Math.max(0, E[k * 3 + 1])); tE[o + 2] = h16(Math.max(0, E[k * 3 + 2])); tE[o + 3] = 15360;
        tD[o] = h16(clamp(this.D[k * 2] * s, -1, 1)); tD[o + 1] = h16(clamp(this.D[k * 2 + 1] * s, -1, 1)); tD[o + 2] = h16(Math.max(0, this.em[k])); tD[o + 3] = h16(m.ceil[k]);
      } else {
        let n = 0, r = 0, g = 0, b = 0, c = 0;
        for (let d = 0; d < 4; d++) {
          const X = x + (d === 0) - (d === 1), Z = z + (d === 2) - (d === 3); if (X < 0 || Z < 0 || X >= w || Z >= m.h) continue;
          const j = Z * w + X; if (m.solid[j]) continue; n++; r += E[j * 3]; g += E[j * 3 + 1]; b += E[j * 3 + 2]; c = m.ceil[j];
        }
        if (n) { const f = 0.4 / n; tE[o] = h16(Math.max(0, r * f)); tE[o + 1] = h16(Math.max(0, g * f)); tE[o + 2] = h16(Math.max(0, b * f)); tD[o + 3] = h16(c); }
      }
    }
    for (const t of [this.texE, this.texD]) this._upload(t, z0, z1);
    this.lo = 1e9; this.hi = -1;
  }
  // Only the rows that changed go to the GPU; three's own update ranges work one row at a time.
  _upload(t, z0, z1) {
    const r = this.renderer, h = r?.properties.get(t).__webglTexture; if (!h) { t.needsUpdate = true; return; }
    const gl = r.getContext(), st = r.state, w = this.map.w; st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, h); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4]]) st.pixelStorei ? st.pixelStorei(k, v) : gl.pixelStorei(k, v);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, z0, w, z1 - z0 + 1, gl.RGBA, gl.HALF_FLOAT, t.image.data, z0 * w * 4);
  }
  bind() {
    G.uLG.value = this.texE; G.uLD.value = this.texD;
    G.uLS.value.set(1 / (this.map.w * U), 1 / (this.map.h * U), this.map.w * U, this.map.h * U);
  }
  // perceived brightness at a world point
  lum(wx, wz) { const k = this.map.at(wx, wz); return k < 0 ? 0 : Math.max(0, this.S[k]); }
  dispose() { this.texE.dispose(); this.texD.dispose(); }
}
