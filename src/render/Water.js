// Flat black water: planar reflection, lamp glints, and rings where something moved.
import * as THREE from 'three';
import { G } from './Uniforms.js';
import { damp } from '../core/util.js';
const VS = 'varying vec3 vW; varying vec4 vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vC=projectionMatrix*viewMatrix*w; gl_Position=vC; }';
const FS = /* glsl */`precision highp float; varying vec3 vW; varying vec4 vC; uniform sampler2D tM,uLG,uLD,uNoise; uniform vec4 uLS; uniform vec3 uAmb,uFogC,uTone; uniform float uTime,uFogD,uDeep; uniform vec4 uR[12]; uniform vec4 uDynP[4]; uniform vec3 uDynC[4]; uniform vec3 uFlP,uFlD,uFlC; uniform vec2 uFlA; uniform mat4 uVP;
void main(){ vec3 V=cameraPosition-vW; float D=length(V); V/=D; vec2 p=vW.xz; vec2 g=(texture2D(uNoise,p*.11+vec2(uTime*.011,uTime*.007)).rg-.5)*.09+(texture2D(uNoise,p*.37-vec2(uTime*.02,-uTime*.013)).gb-.5)*.05;
 for(int i=0;i<12;i++){ vec4 r=uR[i]; if(r.w<=0.) continue; vec2 d=p-r.xy; float l=length(d),a=uTime-r.z,w=l-a*1.35; g+=d/max(l,.05)*sin(w*17.)*exp(-w*w*7.)*r.w*.30*exp(-a*.75); }
 g*=1./(1.+D*.035); vec3 N=normalize(vec3(-g.x,1.,-g.y)); float fr=.03+.97*pow(1.-max(dot(V,N),0.),5.); vec3 E=texture2D(uLG,p*uLS.xy).rgb; vec4 L=texture2D(uLD,p*uLS.xy); vec3 rf;
#ifdef MIRROR
 vec4 mc=uVP*vec4(vW,1.); vec2 s=mc.xy/mc.w*.5+.5; rf=texture2D(tM,clamp(s+g*vec2(.55,-.9),.002,.998)).rgb;
#else
 vec3 R=reflect(-V,N); float t=max(L.a-vW.y,0.)/max(R.y,.05); vec2 h=(p+R.xz*min(t,24.))*uLS.xy; rf=texture2D(uLD,h).b*texture2D(uLG,h).rgb*4.+texture2D(uLG,(p+R.xz*3.)*uLS.xy).rgb*.10;
#endif
 float look=max(dot(V,N),0.); vec3 body=uTone*(E*.5+uAmb*2.)*(.4+.6*look); vec3 q=vW-uFlP; float ql=length(q); float cone=smoothstep(uFlA.x,uFlA.y,dot(q/max(ql,.01),uFlD)); body+=uTone*uFlC*cone*3.2/(1.+ql*ql*.15); for(int i=0;i<2;i++){ vec3 e=uDynP[i].xyz-vW; float d2=dot(e,e); body+=uTone*uDynC[i]*2./(d2+.6); vec3 H=normalize(normalize(e)+V); rf+=uDynC[i]*pow(max(dot(N,H),0.),180.)*4.; }
 vec3 c=mix(body,rf,clamp(fr*1.15+.04,0.,1.));
#ifndef ATMOS
 float f=1.-exp(-D*uFogD*1.35); c=mix(c,uFogC*(E*.5+uAmb*2.),f);
#endif
 float al=clamp(.62+fr*.6+uDeep*.25*(1.-look),0.,1.); gl_FragColor=vec4(c,al); }`;
export class Water {
  constructor(g) {
    this.g = g; const m = g.map, w = m.w * 0.3, h = m.h * 0.3; this.y = g.waterY; this.n = 0; this.R = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -99, 0)); const au = g.post.au;
    this.u = { tM: { value: null }, uVP: { value: new THREE.Matrix4() }, uR: { value: this.R }, uTone: { value: new THREE.Color(...(g.level.theme.waterTone || [0.05, 0.075, 0.045])) }, uDeep: { value: 1 }, uFlP: au.uFlP, uFlD: au.uFlD, uFlC: au.uFlC, uFlA: au.uFlA }; for (const k of ['uLG', 'uLD', 'uNoise', 'uLS', 'uAmb', 'uFogC', 'uTime', 'uFogD', 'uDynP', 'uDynC']) this.u[k] = G[k];
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u, transparent: true, depthWrite: true }); this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), this.mat); this.mesh.position.set(w / 2, this.y, h / 2); this.mesh.renderOrder = 3; g.scene.add(this.mesh); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false; this.pl = new THREE.Plane(); this.cp = new THREE.Vector4(); this.qv = new THREE.Vector4(); this.v = [0, 1, 2, 3].map(() => new THREE.Vector3());
  }
  resize(w, h, q) { const on = q.mirror > 0; this.rt?.dispose(); this.rt = on ? new THREE.WebGLRenderTarget(Math.max(8, (w * q.mirror) | 0), Math.max(8, (h * q.mirror) | 0), { type: this.g.post.half ? THREE.HalfFloatType : THREE.UnsignedByteType }) : null; this.u.tM.value = this.rt?.texture || null; this.mat.defines = { ...(on ? { MIRROR: 1 } : {}), ...(q.steps > 0 ? { ATMOS: 1 } : {}) }; this.mat.needsUpdate = true; }
  ripple(x, z, k) { const r = this.R[this.n++ % 12]; r.set(x, z, this.g.time, Math.min(1, 0.35 + k * 0.7)); }
  set(y) { this.to = y; }
  update(dt, cam) {
    const g = this.g; if (this.to !== undefined && dt) { this.y = damp(this.y, this.to, 0.35, dt); if (Math.abs(this.y - this.to) < 0.004) { this.y = this.to; this.to = undefined; } } this.mesh.position.y = this.y; g.waterY = this.y; G.uWater.value = this.y; this.mesh.visible = this.y > 0.01; if (!this.rt || !this.mesh.visible) return;
    // mirror the camera in the surface and clip away what is under it
    const c = this.cam, y = this.y, e = cam.matrixWorld.elements, eye = this.v[0].set(e[12], 2 * y - e[13], e[14]), at = this.v[1].set(e[12] - e[8], 2 * y - e[13] + e[9], e[14] - e[10]), up = this.v[2].set(-e[4], e[5], -e[6]).negate();
    c.matrixWorld.lookAt(eye, at, up).setPosition(eye); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(cam.projectionMatrix); this.u.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const P = c.projectionMatrix.elements; this.pl.set(this.v[3].set(0, 1, 0), -y + 0.01).applyMatrix4(c.matrixWorldInverse); const n = this.pl.normal, cp = this.cp.set(n.x, n.y, n.z, this.pl.constant), q = this.qv.set((Math.sign(n.x) + P[8]) / P[0], (Math.sign(n.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); cp.multiplyScalar(2 / cp.dot(q)); P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1; P[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const r = g.r, vm = g.light.vm, vis = vm?.visible; this.mesh.visible = false; if (vm) vm.visible = false; r.shadowMap.autoUpdate = !g.light.spot.shadow.map; r.setRenderTarget(this.rt); r.clear(); r.render(g.scene, c); r.setRenderTarget(null); r.shadowMap.autoUpdate = true; this.mesh.visible = true; if (vm) vm.visible = vis;
  }
  dispose() { this.rt?.dispose(); this.mat.dispose(); this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}
