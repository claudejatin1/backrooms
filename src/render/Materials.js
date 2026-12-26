// Three's PBR materials extended with baked room light, box-mapped procedural
// textures, grime, wet floors, ceiling-lamp reflections and fog.
import * as THREE from 'three';
import { G } from './Uniforms.js';

const VERT_PARS = /* glsl */`
varying vec3 vWP; varying vec3 vLP; varying vec3 vLN;
#ifdef PROP
attribute vec4 aMat; varying vec4 vMat;
#ifdef USE_INSTANCING
attribute vec2 aSeed;
#endif
varying vec2 vSeed2;
#endif
#ifdef SIGN
varying vec2 vSUv;
#endif
`;
const VERT_END = /* glsl */`
{ vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
 wq=instanceMatrix*wq;
#endif
 vWP=(modelMatrix*wq).xyz; vLP=position; vLN=normal;
#ifdef PROP
 vMat=aMat; vSeed2=vec2(0.,1.);
#ifdef USE_INSTANCING
 vSeed2=aSeed;
#endif
#endif
#if defined(ARCH)
 vLP=vWP;
#endif
#ifdef SIGN
 vSUv=uv;
#endif
}`;

export const GRID_GLSL = /* glsl */`
uniform sampler2D uLG,uLD; uniform vec4 uLS;
`;
const FRAG_PARS = /* glsl */`
varying vec3 vWP; varying vec3 vLP; varying vec3 vLN;
uniform sampler2D uTA,uTB,uDecal,uNoise; uniform float uTS; ${GRID_GLSL}
uniform vec3 uAmb,uBounce,uFogC; uniform float uTime,uFogD,uWater,uNS; uniform vec4 uGrime;
uniform vec4 uDynP[4]; uniform vec3 uDynC[4];
#ifdef PROP
varying vec4 vMat; varying vec2 vSeed2;
#define vSeed vSeed2.x
uniform float uAtlasPx; uniform vec4 uTintP;
#endif
#ifdef SIGN
varying vec2 vSUv; uniform vec4 uTintP;
#endif
float sR,sM,sAO,sWet,sEm; vec3 sWN;
vec3 perturb(vec3 N,vec3 P,vec2 uv,vec2 dU,vec2 dV,vec2 nxy){
 vec3 q0=dFdx(P),q1=dFdy(P); vec3 q1p=cross(q1,N),q0p=cross(N,q0); vec3 T=q1p*dU.x+q0p*dV.x; vec3 B=q1p*dU.y+q0p*dV.y; float d=max(dot(T,T),dot(B,B)); float s=d==0.?0.:inversesqrt(d);
 float z=sqrt(max(0.05,1.-dot(nxy,nxy))); return normalize(T*(nxy.x*s)+B*(nxy.y*s)+N*z); }
`;
const FRAG_MAP = /* glsl */`
vec3 aN=abs(vLN); vec2 mUv,dU,dV; vec2 sNxy; 
vec3 pX=dFdx(vLP),pY=dFdy(vLP);
#ifdef PROP
 vec3 lp=vLP; if(aN.y>=aN.x&&aN.y>=aN.z){ mUv=lp.xz; dU=pX.xz; dV=pY.xz; } else if(aN.x>aN.z){ mUv=lp.zy; dU=pX.zy; dV=pY.zy; } else { mUv=lp.xy; dU=pX.xy; dV=pY.xy; }
 int tid=int(vMat.x*255./16.+.5); mUv+=vec2(vSeed*3.17,vSeed*1.7); vec2 cell=vec2(mod(float(tid),4.),floor(float(tid)/4.)); 
 float ml=max(length(dU),length(dV))*uAtlasPx; float mk=min(1.,12./max(ml,.0001)); vec2 gx=dU*mk*.25,gy=dV*mk*.25;
 float pad=clamp(ml,1.,12.)*.6/uAtlasPx; vec2 fu=clamp(fract(mUv),pad,1.-pad); vec2 auv=(cell+fu)*.25;
 vec4 tA=textureGrad(uTA,auv,gx,gy),tB=textureGrad(uTB,auv,gx,gy); 
 diffuseColor.rgb*=tA.rgb*tA.rgb; sR=clamp(tA.a*vMat.y*2.,.04,1.); sM=max(vMat.z,0.)*mix(1.,tB.a,.4); sEm=vMat.w*vSeed2.y; sAO=tB.b; sNxy=(tB.xy*2.-1.)*uTintP.w;
 vec4 nz=texture2D(uNoise,vLP.xz*.31+vLP.y*.23+vSeed); diffuseColor.rgb*=.80+.36*nz.r; 
 float dust=smoothstep(.55,1.,vLN.y)*smoothstep(.25,.75,nz.g)*uGrime.y; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.18,.14),dust*.35*(1.-sEm)); sR=mix(sR,.95,dust*.6);
 diffuseColor.rgb*=uTintP.rgb; sWet=0.;
#endif
#ifdef SIGN
 vec4 tS=texture2D(uTA,vSUv); if(tS.a<.02) discard; diffuseColor*=tS; diffuseColor.rgb*=uTintP.rgb*(.75+.4*texture2D(uNoise,vWP.xz*.4+vWP.y*.5).r); mUv=vSUv; dU=dV=vec2(0.); sNxy=vec2(0.); sR=.8; sM=0.; sAO=1.; sEm=uTintP.w; sWet=0.;
#endif
#ifdef ARCH
 if(aN.y>.5){ mUv=vLP.xz; dU=pX.xz; dV=pY.xz; } else if(aN.x>.5){ mUv=vLP.zy; dU=pX.zy; dV=pY.zy; } else { mUv=vLP.xy; dU=pX.xy; dV=pY.xy; }
 mUv/=uTS; dU/=uTS; dV/=uTS; vec4 tA=texture2D(uTA,mUv),tB=texture2D(uTB,mUv); diffuseColor.rgb*=tA.rgb*tA.rgb; sR=tA.a; sM=tB.a; sAO=tB.b; sEm=0.; sNxy=(tB.xy*2.-1.)*uNS; sWet=0.;
 vec4 n1=texture2D(uNoise,vWP.xz*.043+vWP.y*.031),n2=texture2D(uNoise,(aN.y>.5?vWP.xz:vec2(vWP.x+vWP.z,vWP.y))*.19);
 diffuseColor.rgb*=.66+.62*n1.r; float cH=texture2D(uLD,(vWP.xz+vLN.xz*.16)*uLS.xy).a;
 if(aN.y<.5){ float lo=exp(-vWP.y*3.2),hi=exp(-(cH-vWP.y)*3.8); float g=lo*(.35+.9*n2.g)+hi*(.25+.8*n2.r); diffuseColor.rgb*=1.-clamp(g*.62*uGrime.x,0.,.8);
  float ru=texture2D(uNoise,vec2((vWP.x+vWP.z)*.33,vWP.y*.09)).b; float run=smoothstep(.55,.8,ru)*smoothstep(.0,1.,n1.b*1.4); diffuseColor.rgb*=1.-run*.38*uGrime.x; sR=mix(sR,sR*.55,run*uGrime.z); sAO*=1.-.5*lo-.35*exp(-(cH-vWP.y)*7.); 
  if(uWater>-5.){ float wl=smoothstep(.28,.0,vWP.y-uWater); diffuseColor.rgb*=1.-.6*wl; sR=mix(sR,.12,wl); } }
 else if(vLN.y>0.){ vec4 dc=texture2D(uDecal,vWP.xz*uLS.xy); sAO*=dc.r; float pud=smoothstep(.42,.60,dc.g+(n2.r-.5)*.35-tA.a*.05); sWet=max(pud*uGrime.w,0.); diffuseColor.rgb*=1.-.45*smoothstep(.2,.55,dc.g)*uGrime.w; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.012,.007)*(.6+n2.g),clamp(dc.b*1.3-.25*n2.r,0.,.93)); sR=mix(sR,.05,sWet); sNxy*=1.-sWet*.93; sR=mix(sR,.32,step(.4,dc.b)*.5); }
 else { float st=smoothstep(.58,.78,n1.g+.25*(n2.r-.5)); diffuseColor.rgb*=1.-.45*st*uGrime.x; }
#endif
`;
const FRAG_NORMAL = /* glsl */`
#if defined(DETAIL)&&!defined(SIGN)
 normal=perturb(normal,-vViewPosition,mUv,vec2(dU.x,dU.y),vec2(dV.x,dV.y),sNxy);
#endif
 sWN=inverseTransformDirection(normal,viewMatrix);
`;
const FRAG_LIGHT = /* glsl */`
{ vec3 gN=inverseTransformDirection(nonPerturbedNormal,viewMatrix); vec2 q=(vWP.xz+gN.xz*.16)*uLS.xy; vec4 gE=texture2D(uLG,q),gD=texture2D(uLD,q);
 vec2 dl=gD.xy; vec3 L=normalize(vec3(dl.x,sqrt(max(1.-dot(dl,dl),.05)),dl.y)); float nl=max(dot(sWN,L),0.); float up=sWN.y*.5+.5;
 float hv=clamp(1.-abs(vWP.y-1.5)/max(gD.a,1.)*.35,.55,1.); vec3 e=gE.rgb*(.30+.95*nl)*hv; 
 vec3 bnc=gE.rgb*uBounce*(1.-up)*.62; e=mix(e,bnc+gE.rgb*.05,smoothstep(.15,-.6,sWN.y)); 
 irradiance+=(e+uAmb*(.6+.4*up))*sAO*PI;
#ifdef STANDARD
 vec3 V=normalize(cameraPosition-vWP); vec3 Hh=normalize(L+V); float rr=max(sR,.09); float a2=rr*rr*rr*rr; float nh=max(dot(sWN,Hh),0.); float dd=nh*nh*(a2-1.)+1.; float D=a2/(PI*dd*dd); float fr=pow(1.-max(dot(sWN,V),0.),5.);
 vec3 F0=mix(vec3(.04),diffuseColor.rgb,sM); vec3 F=F0+(1.-F0)*fr*(1.-rr*.8); reflectedLight.directSpecular+=min(D*.25,6.)*F*nl*gE.rgb*1.1*sAO;
 vec3 R=reflect(-V,sWN); vec3 rf=gE.rgb*(R.y>0.?uBounce*.35:vec3(.16))*(1.-.6*rr);
 #ifdef LAMPREF
 if(R.y>.04&&rr<.62){ float t=max(gD.a-.03-vWP.y,0.)/R.y; vec2 hq=vWP.xz+R.xz*t; if(t<26.){ vec2 u=hq*uLS.xy; float w=.012+rr*rr*t*.22; vec2 o=vec2(w)*uLS.xy; float em=texture2D(uLD,u).b*2.+texture2D(uLD,u+vec2(o.x,0.)).b+texture2D(uLD,u-vec2(o.x,0.)).b+texture2D(uLD,u+vec2(0.,o.y)).b+texture2D(uLD,u-vec2(0.,o.y)).b; vec3 lc=texture2D(uLG,u).rgb; float mx=max(lc.r,max(lc.g,lc.b)); rf+=(em/6.)*lc/max(mx,.05)*min(mx,1.)*5.*(1.-smoothstep(.3,.62,rr))*exp(-t*.06); } }
 #endif
 reflectedLight.indirectSpecular+=rf*F*sAO;
#endif
 vec3 dy=vec3(0.); for(int i=0;i<DYN;i++){ vec3 dv=uDynP[i].xyz-vWP; float d2=dot(dv,dv); float rn=uDynP[i].w; float w=clamp(1.-d2/(rn*rn),0.,1.); if(w>0.) dy+=uDynC[i]*w*w/(d2+.35)*(max(dot(sWN,dv*inversesqrt(d2)),0.)*.85+.15); }
 irradiance+=dy*sAO*PI;
}
`;
const FRAG_OUT = /* glsl */`
gl_FragColor.rgb+=sEm*sEm*diffuseColor.rgb*6.*uEmK;
#ifndef ATMOS
{ float d=length(vWP-cameraPosition); float f=1.-exp(-d*uFogD*1.35); vec3 mid=texture2D(uLG,mix(cameraPosition.xz,vWP.xz,.75)*uLS.xy).rgb; gl_FragColor.rgb=mix(gl_FragColor.rgb,uFogC*(mid*.55+uAmb*2.),f); }
#endif
gl_FragColor.rgb=min(gl_FragColor.rgb,vec3(40.));
`;

export class MaterialFactory {
  constructor() { this.q = { pbr: true, detail: true, lampref: true, atmos: true, dyn: 4 }; this.all = new Set(); }
  setQuality(q) { Object.assign(this.q, q); for (const m of this.all) { this._defs(m); m.needsUpdate = true; } }
  _defs(m) {
    const d = m.userData.base; m.defines = { ...(m.isMeshStandardMaterial ? { STANDARD: '' } : {}), ...d, DYN: this.q.dyn };
    if (this.q.detail) m.defines.DETAIL = 1; if (this.q.lampref && m.userData.lamp !== false) m.defines.LAMPREF = 1; if (this.q.atmos) m.defines.ATMOS = 1;
  }
  _make(defs, uni, opts = {}) {
    const M = this.q.pbr ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial;
    const m = new M({ vertexColors: !!defs.PROP, ...opts }); m.userData.base = defs; m.userData.uni = uni;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, G, uni);
      s.vertexShader = VERT_PARS + s.vertexShader.replace(/}\s*$/, VERT_END + '\n}');
      let f = s.fragmentShader.replace('void main() {', FRAG_PARS + 'uniform float uEmK;\nvoid main() {');
      f = f.replace('#include <map_fragment>', FRAG_MAP).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sM;')
        .replace('#include <normal_fragment_maps>', FRAG_NORMAL).replace('#include <lights_fragment_maps>', FRAG_LIGHT).replace('#include <fog_fragment>', FRAG_OUT);
      s.fragmentShader = f;
    };
    m.customProgramCacheKey = () => Object.keys(defs).join() + this.q.pbr;
    this._defs(m); this.all.add(m); const dis = m.dispose.bind(m); m.dispose = () => { this.all.delete(m); dis(); };
    return m;
  }
  arch(set, o = {}) { return this._make({ ARCH: 1 }, { uTA: { value: set.a }, uTB: { value: set.b }, uTS: { value: o.scale || set.size }, uNS: { value: o.ns ?? 1 }, uEmK: { value: 0 } }); }
  sign(tex, o = {}) { const m = this._make({ SIGN: 1 }, { uTA: { value: tex }, uTB: { value: tex }, uTS: { value: 1 }, uNS: { value: 1 }, uTintP: { value: new THREE.Vector4(1, 1, 1, o.em || 0) }, uEmK: { value: 1 } }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o.opts }); m.userData.lamp = false; this._defs(m); return m; }
  prop(atlas, o = {}) {
    const m = this._make({ PROP: 1, ...(o.skin ? { SKIN: 1 } : {}) }, { uTA: { value: atlas.a }, uTB: { value: atlas.b }, uTS: { value: 1 }, uNS: { value: 1 }, uAtlasPx: { value: atlas.px }, uTintP: { value: new THREE.Vector4(1, 1, 1, o.ns ?? 1) }, uEmK: { value: o.em ?? 1 } }, o.opts);
    if (o.skin) m.userData.lamp = false; this._defs(m); return m;
  }
}
