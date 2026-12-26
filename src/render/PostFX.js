// HDR pipeline: scene -> (occlusion + light shafts) -> bloom -> grade/grain/lens.
import * as THREE from 'three';
import { FullScreen } from './FullScreen.js';
import { G } from './Uniforms.js';

const V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (f, u, d = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + f, uniforms: u, defines: d, depthTest: false, depthWrite: false });

const ATMOS = /* glsl */`
uniform sampler2D tDepth,uLG,uLD,uNoise; uniform vec4 uLS; uniform mat4 uPI,uVI; uniform vec3 uCam,uFogC,uAmb; uniform float uNear,uFar,uFogD,uTime,uPx,uPy,uWater; uniform vec3 uFlP,uFlD,uFlC; uniform vec2 uFlA; uniform vec4 uDynP[4]; uniform vec3 uDynC[4];
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 vpos(vec2 u){ float z=texture2D(tDepth,u).r; vec4 c=uPI*vec4(vec3(u,z)*2.-1.,1.); return c.xyz/c.w; }
void main(){ vec3 P=vpos(vUv); float jit=ign(gl_FragCoord.xy+floor(mod(uTime*60.,8.))*5.588); float ao=1.;
#if AO>0
 vec3 dx1=vpos(vUv+vec2(uPx,0.))-P,dx2=P-vpos(vUv-vec2(uPx,0.)),dy1=vpos(vUv+vec2(0.,uPy))-P,dy2=P-vpos(vUv-vec2(0.,uPy)); vec3 N=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2));
 if(-P.z<30.){ float rad=.42,occ=0.; float sr=min(rad*.9/(-P.z),.22); float a0=jit*6.2831; for(int i=0;i<AO;i++){ float fi=(float(i)+.5)/float(AO); float an=a0+fi*6.2831*2.4; vec2 o=vec2(cos(an),sin(an))*sr*sqrt(fi)*vec2(uPy/uPx>1.?1.:uPx/uPy,1.); vec3 s=vpos(vUv+o)-P; float l=length(s); occ+=max(0.,dot(N,s/(l+1e-4))-.08)*(1.-smoothstep(rad*.4,rad*1.6,l)); } ao=clamp(1.-occ/float(AO)*2.3,0.,1.); }
#endif
 vec3 W=(uVI*vec4(P,1.)).xyz; vec3 rd=W-uCam; float D=length(rd); rd/=D; float maxD=min(D,34.); vec3 acc=vec3(0.); float T=1.; float prev=0.;
 for(int i=0;i<STEPS;i++){ float f=(float(i)+jit)/float(STEPS); float t=maxD*f*f; float dt=max(maxD*(2.*f+.02)/float(STEPS),.001); vec3 p=uCam+rd*t; vec2 q=p.xz*uLS.xy; vec3 L=texture2D(uLG,q).rgb; vec4 g=texture2D(uLD,q); float hz=smoothstep(0.,1.,clamp(p.y/max(g.a,1.),0.,1.)); 
  float dn=.55+.9*texture2D(uNoise,p.xz*.05+vec2(uTime*.006,p.y*.08-uTime*.004)).r; vec3 s=L*(.22+.5*hz)+g.b*L*.25*hz+uAmb*1.2;
  vec3 v=p-uFlP; float vl=length(v); float c=dot(v/max(vl,.001),uFlD); float cone=smoothstep(uFlA.x,uFlA.y,c); s+=uFlC*cone*.028/(.25+vl*vl*.10);
  for(int k=0;k<2;k++){ vec3 e=uDynP[k].xyz-p; float d2=dot(e,e); s+=uDynC[k]*.10*clamp(1.-d2/(uDynP[k].w*uDynP[k].w),0.,1.)/(d2+.4); }
  float ex=uFogD*dn; acc+=T*s*uFogC*ex*dt; T*=exp(-ex*dt); }
 gl_FragColor=vec4(acc,ao); }`;

const DOWN = `uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=texture2D(t,vUv+px).rgb; c+=texture2D(t,vUv-px).rgb; c+=texture2D(t,vUv+vec2(px.x,-px.y)).rgb; c+=texture2D(t,vUv+vec2(-px.x,px.y)).rgb; c/=8.; if(th>0.){ c=min(c,vec3(12.)); float b=max(c.r,max(c.g,c.b)); c*=max(b-th,0.)/max(b,1e-4); } gl_FragColor=vec4(c,1.); }`;
const UP = `uniform sampler2D t,b; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,vUv+vec2(px.x*2.,0.)).rgb+texture2D(t,vUv-vec2(px.x*2.,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y*2.)).rgb+texture2D(t,vUv-vec2(0.,px.y*2.)).rgb; c+=2.*(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb); gl_FragColor=vec4(texture2D(b,vUv).rgb+c/12.*k,1.); }`;

const FINAL = /* glsl */`
uniform sampler2D tC,tB,tA,tDepth; uniform mat4 uPI; uniform vec2 px,apx; uniform float uTime,uExp,uBloom,uCA,uVig,uGrain,uSan,uHurt,uFade,uFogD,uSharp,uGlitch,uWet; uniform vec3 uTint,uLift,uFogC; uniform float uSat,uCon,uBri;
float h(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float lin(vec2 u){ float z=texture2D(tDepth,u).r; vec4 c=uPI*vec4(vec3(u,z)*2.-1.,1.); return -c.z/c.w; }
vec3 scene(vec2 u){ vec3 c=texture2D(tC,u).rgb;
#ifdef FXAA
 vec3 a=texture2D(tC,u+px*vec2(-.5,-.5)).rgb,b=texture2D(tC,u+px*vec2(.5,.5)).rgb,d=texture2D(tC,u+px*vec2(.5,-.5)).rgb,e=texture2D(tC,u+px*vec2(-.5,.5)).rgb; vec3 l=vec3(.3,.6,.1); float la=dot(sqrt(a),l),lb=dot(sqrt(b),l),ld=dot(sqrt(d),l),le=dot(sqrt(e),l); float mx=max(max(la,lb),max(ld,le)),mn=min(min(la,lb),min(ld,le)); vec2 dir=vec2(-((la+ld)-(le+lb)),((la+le)-(ld+lb))); if(mx-mn>.04){ dir=normalize(dir+1e-5)*px; c=.25*(texture2D(tC,u+dir*.5).rgb+texture2D(tC,u-dir*.5).rgb+texture2D(tC,u+dir*1.4).rgb+texture2D(tC,u-dir*1.4).rgb); }
#endif
 return c; }
void main(){ vec2 u=vUv; vec2 c=u-.5; float r2=dot(c,c);
 float w=uSan*uSan; u+=vec2(sin(u.y*9.+uTime*1.1)*.0035+sin(u.y*23.-uTime*.7)*.0012,cos(u.x*8.+uTime*.9)*.003)*w; u+=c*r2*(.02+.05*w*sin(uTime*.6)); u=mix(u,.5+(u-.5)*.97,1.);
 if(uGlitch>0.){ float ln=floor(u.y*70.); float g=h(vec2(ln,floor(uTime*24.))); u.x+=(g>.86?(g-.93)*.5:0.)*uGlitch; }
 vec3 col=scene(u);
#ifdef CA
 vec2 o=c*r2*(uCA+w*.03); col.r=texture2D(tC,u+o).r; col.b=texture2D(tC,u-o).b;
#endif
#ifdef ATMOS
 float d=lin(u); vec4 at=vec4(0.); float ws=0.; vec2 fr=(fract(u/apx-.5)-.5); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 s=u+vec2(x,y)*apx; float dd=lin(s); float k=1./(.02*d+abs(dd-d)); at+=texture2D(tA,s)*k; ws+=k; } at/=ws; col*=mix(at.a,1.,clamp(dot(col,vec3(.25))-.35,0.,.8)); col=col*exp(-min(d,60.)*uFogD)+at.rgb;
#endif
#ifdef BLOOM
 col+=texture2D(tB,u).rgb*uBloom;
#endif
 col*=uExp; float vg=1.-smoothstep(.12,.78,r2*uVig*1.9)*.86; col*=vg; col=col*uTint+uLift*(.012+.02*(1.-vg)); col=aces(col*.82); float l=dot(col,vec3(.299,.587,.114)); col=mix(vec3(l),col,uSat*(1.-.45*w)); col=mix(col,col*col*(3.-2.*col),uCon); col=pow(max(col,0.),vec3(1./2.2)*uBri);
 float hv=smoothstep(.05,.42,r2)*uHurt; col=mix(col,vec3(.22,.0,.0)*(.4+l),hv*.85);
 float g=h(gl_FragCoord.xy+fract(uTime*7.13)*311.)-.5; col+=g*uGrain*(1.15-l)*(1.+2.*uGlitch); col*=uFade; col+=(h(gl_FragCoord.xy*1.7+3.)-.5)/255.; gl_FragColor=vec4(col,1.); }`;

export class PostFX {
  constructor(renderer) {
    this.r = renderer; this.fs = new FullScreen(); this.q = { msaa: 4, ao: 8, steps: 12, bloom: 5, ca: true, fxaa: false }; this.w = this.h = 0;
    const gl = renderer.getContext(); this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.u = { tC: { value: null }, tB: { value: null }, tA: { value: null }, tDepth: { value: null }, uPI: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, apx: { value: new THREE.Vector2() }, uTime: G.uTime, uExp: { value: 1 }, uBloom: { value: 0.5 }, uCA: { value: 0.012 }, uVig: { value: 1 }, uGrain: { value: 0.07 }, uSan: { value: 0 }, uHurt: { value: 0 }, uFade: { value: 1 }, uFogD: G.uFogD, uSharp: { value: 0 }, uGlitch: { value: 0 }, uWet: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3(0, 0, 0) }, uFogC: G.uFogC, uSat: { value: 1 }, uCon: { value: 0.35 }, uBri: { value: 1 } };
    this.au = { tDepth: { value: null }, uLG: G.uLG, uLD: G.uLD, uNoise: G.uNoise, uLS: G.uLS, uPI: this.u.uPI, uVI: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uFogC: G.uFogC, uAmb: G.uAmb, uNear: { value: 0.1 }, uFar: { value: 100 }, uFogD: G.uFogD, uTime: G.uTime, uPx: { value: 0 }, uPy: { value: 0 }, uWater: G.uWater, uFlP: { value: new THREE.Vector3() }, uFlD: { value: new THREE.Vector3(0, 0, -1) }, uFlC: { value: new THREE.Color(0, 0, 0) }, uFlA: { value: new THREE.Vector2(0.9, 0.97) }, uDynP: G.uDynP, uDynC: G.uDynC };
    this.down = mat(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = mat(UP, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.8 } });
  }
  setQuality(q) { Object.assign(this.q, q); this._build(true); }
  resize(w, h) { w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this._build(false); }
  _build(mats) {
    if (!this.w) return; const { w, h, q } = this, type = this.half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    [this.rt, this.at, ...(this.dn || []), ...(this.upR || [])].forEach((r) => { if (r) { r.depthTexture?.dispose(); r.dispose(); } });
    const needD = q.steps > 0;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type, samples: q.msaa, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    if (needD) { this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.at = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type, depthBuffer: false }); } else this.at = null;
    this.dn = []; this.upR = []; let a = w >> 1, b = h >> 1;
    for (let i = 0; i < q.bloom && a > 6 && b > 6; i++) { const o = { type, depthBuffer: false }; this.dn.push(new THREE.WebGLRenderTarget(a, b, o)); this.upR.push(new THREE.WebGLRenderTarget(a, b, o)); a >>= 1; b >>= 1; }
    if (mats || !this.final) {
      this.final?.dispose(); this.atm?.dispose(); const d = {}; if (needD) d.ATMOS = 1; if (q.bloom) d.BLOOM = 1; if (q.ca) d.CA = 1; if (q.fxaa) d.FXAA = 1;
      this.final = mat(FINAL, this.u, d); this.atm = needD ? mat(ATMOS, this.au, { AO: q.ao, STEPS: q.steps }) : null;
    }
  }
  render(scene, cam, target = null) {
    const { r, fs, u, au } = this; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); r.setRenderTarget(null);
    u.tC.value = this.rt.texture; u.uPI.value.copy(cam.projectionMatrixInverse); u.px.value.set(1 / this.w, 1 / this.h);
    if (this.at) { u.tDepth.value = au.tDepth.value = this.rt.depthTexture; au.uVI.value.copy(cam.matrixWorld); au.uCam.value.setFromMatrixPosition(cam.matrixWorld); au.uPx.value = 2 / this.w; au.uPy.value = 2 / this.h; u.apx.value.set(2 / this.w, 2 / this.h); fs.render(r, this.atm, this.at); u.tA.value = this.at.texture; }
    if (this.dn.length) {
      const D = this.down.uniforms, P = this.up.uniforms; let src = this.rt.texture, sw = this.w, sh = this.h;
      this.dn.forEach((t, i) => { D.t.value = src; D.px.value.set(1 / sw, 1 / sh); D.th.value = i ? 0 : 0.85; fs.render(r, this.down, t); src = t.texture; sw = t.width; sh = t.height; });
      let up = src; for (let i = this.dn.length - 2; i >= 0; i--) { const t = this.dn[i + 1]; P.t.value = up; P.b.value = this.dn[i].texture; P.px.value.set(0.5 / t.width, 0.5 / t.height); fs.render(r, this.up, this.upR[i]); up = this.upR[i].texture; } u.tB.value = up;
    }
    fs.render(r, this.final, target);
  }
}
