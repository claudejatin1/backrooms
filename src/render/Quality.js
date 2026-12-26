// Five presets plus automatic detection.
export const PRESETS = {
  ultra:  { label: 'Ultra', lod: 22,  tex: 2048, aniso: 16, scale: 1.0, maxPix: 3.7e6, msaa: 4, ao: 10, steps: 16, bloom: 5, ca: true, fxaa: false, pbr: true, detail: true, lampref: true, dyn: 4, shadow: 2048, shadowDist: 26, propDist: 40, far: 80, rays: 200, decal: 2048, sign: 2048, particles: 1, lightHz: 30, mirror: 0.75, sdf: 1.0 },
  high:   { label: 'High', lod: 16,   tex: 1024, aniso: 8,  scale: 1.0, maxPix: 2.2e6, msaa: 4, ao: 8, steps: 12, bloom: 5, ca: true, fxaa: false, pbr: true, detail: true, lampref: true, dyn: 4, shadow: 1024, shadowDist: 22, propDist: 32, far: 70, rays: 170, decal: 2048, sign: 2048, particles: 0.8, lightHz: 30, mirror: 0.5, sdf: 1.0 },
  medium: { label: 'Medium', lod: 11, tex: 1024, aniso: 4,  scale: 0.9, maxPix: 1.25e6, msaa: 0, ao: 0, steps: 7, bloom: 4, ca: true, fxaa: true, pbr: true, detail: true, lampref: true, dyn: 3, shadow: 512, shadowDist: 15, propDist: 24, far: 55, rays: 140, decal: 1024, sign: 1024, particles: 0.55, lightHz: 20, mirror: 0.35, sdf: 1.2 },
  low:    { label: 'Low', lod: 7,    tex: 512,  aniso: 2,  scale: 0.8, maxPix: 0.72e6, msaa: 0, ao: 0, steps: 0, bloom: 3, ca: false, fxaa: true, pbr: true, detail: true, lampref: false, dyn: 2, shadow: 0, shadowDist: 0, propDist: 17, far: 40, rays: 110, decal: 1024, sign: 1024, particles: 0.3, lightHz: 12, mirror: 0, sdf: 1.45 },
  potato: { label: 'Potato', lod: 3, tex: 256,  aniso: 1,  scale: 0.62, maxPix: 0.36e6, msaa: 0, ao: 0, steps: 0, bloom: 0, ca: false, fxaa: false, pbr: false, detail: false, lampref: false, dyn: 1, shadow: 0, shadowDist: 0, propDist: 12, far: 32, rays: 90, decal: 512, sign: 1024, particles: 0.12, lightHz: 8, mirror: 0, sdf: 1.8 }
};
export const ORDER = ['potato', 'low', 'medium', 'high', 'ultra'];

// First guess from the hardware; the frame-time governor in Game.js corrects it later.
export function detect(gl) {
  let name = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch { /* blocked by the browser */ }
  const mob = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), mem = navigator.deviceMemory || (mob ? 4 : 8), cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'potato';
  if (mob) {
    if (/Apple/i.test(name)) return 'medium';
    const ad = /Adreno.*?(\d{3})/i.exec(name), ma = /Mali-G(\d{2,3})/i.exec(name);
    if (ad) { const n = +ad[1]; return n >= 740 ? 'medium' : n >= 618 ? 'low' : 'potato'; }
    if (ma) { const n = +ma[1]; return n >= 710 || n === 78 || n === 77 ? 'medium' : n >= 57 && n !== 51 ? 'low' : 'potato'; }
    return mem >= 6 && cores >= 8 ? 'low' : 'potato';
  }
  if (/RTX|RX (6|7|9)\d{3}|Radeon Pro|M[1-9] (Pro|Max|Ultra)|Arc/i.test(name)) return 'ultra';
  if (/GTX|Radeon RX|Apple M|NVIDIA|GeForce/i.test(name)) return 'high';
  if (/Intel|UHD|Iris|Vega/i.test(name)) return cores >= 8 ? 'medium' : 'low';
  return mem >= 8 ? 'medium' : 'low';
}
