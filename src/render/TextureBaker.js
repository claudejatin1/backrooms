// Bakes every surface in the game on the GPU from GLSL recipes. No image files are
// downloaded: each recipe produces albedo + roughness and normal + AO + metalness maps.
import * as THREE from 'three';
import { FullScreen } from './FullScreen.js';

const LIB = /* glsl */`
precision highp float; precision highp int;
varying vec2 vUv; uniform float uSeed; uniform vec3 uC1,uC2,uC3; uniform float uP;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)+uSeed*.013); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
vec2 h2(vec2 p){ vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+uSeed*.017); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
float vn(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,per),b=mod(i+1.,per);
 return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y); }
float fbm(vec2 uv,float f,int o){ float s=0.,a=.5,t=0.; for(int i=0;i<8;i++){ if(i>=o)break; s+=a*vn(uv*f+float(i)*3.7*0.,vec2(f)); t+=a; a*=.5; f*=2.; } return s/t; }
float fbm2(vec2 uv,vec2 f,int o){ float s=0.,a=.5,t=0.; for(int i=0;i<8;i++){ if(i>=o)break; s+=a*vn(uv*f,f); t+=a; a*=.5; f*=2.; } return s/t; }
vec3 wor(vec2 uv,float f){ vec2 p=uv*f,i=floor(p),q=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,f),o=h2(c); float d=length(g+o-q); if(d<a){b=a;a=d;id=h1(c+7.);}else if(d<b)b=d; } return vec3(a,b,id); }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }
float line(float x,float w){ return 1.-smoothstep(w*.5,w,abs(x)); }
float box(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
`;

// Each recipe: void mat(vec2 uv, out vec3 c, out float h, out float r, out float m)
export const RECIPES = {
  // --- Waiting floor -------------------------------------------------------
  // original print: thin pinstripes with a drooping keyhole-and-stem motif
  wallpaper: { size: 2.4, depth: 0.004, glsl: `
  float motif(vec2 q){ q.x=abs(q.x); float k=min(length(q-vec2(0.,.30))-.105, box(q-vec2(0.,.12),vec2(.028+.05*(.2-q.y),.14)));
   float leaf=length((q-vec2(.13,-.10))*rot(.7)*vec2(1.,2.6))-.10; float leaf2=length((q-vec2(.10,-.30))*rot(1.0)*vec2(1.,2.8))-.085;
   float stem=box(q-vec2(0.,-.24),vec2(.010,.23)); float hole=length(q-vec2(0.,.30))-.045; k=max(k,-hole); return min(min(k,min(leaf,leaf2)),stem); }
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   vec2 g=uv*vec2(8.,5.); float col=floor(g.x); vec2 q=fract(g+vec2(0.,mod(col,2.)*.5))-.5; q.y*=8./5.; q*=.95;
   float d=motif(q); float worn=fbm(uv,6.,5); float ink=(1.-ss(-.008,.012,d))*ss(.28,.62,worn+.18);
   float st=line(abs(fract(g.x)-.0)-.045,.012)+line(abs(fract(g.x)-1.)-.045,.012); st+=.6*line(abs(fract(g.x)-.5)-.44,.006);
   float weave=.5+.25*sin(uv.x*6.2831*300.)+.25*sin(uv.y*6.2831*300.); float mott=fbm(uv,5.,6); float fine=fbm(uv,64.,3);
   c=mix(uC1,uC2,mott*.75); c*=.90+.16*fine; c=mix(c,uC3,ink*.42); c=mix(c,uC3,clamp(st,0.,1.)*.20*ss(.2,.6,worn+.2));
   float stain=ss(.60,.78,fbm(uv+.31,3.,6)); c*=1.-.30*stain*vec3(.8,1.,1.35); float blot=ss(.72,.80,fbm(uv+.7,9.,4)); c*=1.-.22*blot;
   float seam=line(fract(uv.x*4.)-.5,.004); h=.5+.10*weave+.10*ink-.5*seam+.25*fbm(uv+.2,10.,4)+.25*ss(.68,.74,fbm(uv+.5,5.,5)); c*=1.-.25*seam;
   r=.86-.12*ink+.08*fine; m=0.; }`, c: ['#c3a748', '#a98a33', '#665019'] },
  carpet: { size: 2.4, depth: 0.012, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float tuft=vn(uv*420.,vec2(420.))*.55+vn(uv*210.+vec2(.5),vec2(210.))*.45; float wear=fbm(uv,4.,6), lay=fbm2(uv,vec2(14.,9.),4);
   vec3 w=wor(uv,150.); c=mix(uC1,uC2,ss(.25,.75,wear)*.75); c=mix(c,uC2*.62,ss(.50,.75,lay)*.35); c*=.52+.75*tuft; c*=.85+.3*w.z;
   float st=ss(.60,.74,fbm(uv+.4,3.,6)); c=mix(c,uC3,st*.4); float cr=ss(.63,.66,fbm(uv+.17,6.,5)); c*=1.-.25*cr;
   h=.65*tuft+.25*lay+.2*wear-.2*st; r=.97-.25*st; m=0.; }`, c: ['#8d7434', '#5e4a20', '#2a1f0d'] },
  ceiltile: { size: 2.4, depth: 0.010, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   vec2 g=uv*vec2(4.,4.),q=fract(g)-.5; vec2 id=floor(g); float e=box(q,vec2(.5)); float bar=1.-ss(-.030,-.022,-(-e)*1.0-.0); bar=ss(-.028,-.022,e);
   vec3 w=wor(uv,110.); float pit=(1.-ss(.12,.34,w.x))*ss(.35,.55,w.z); vec3 w2=wor(uv+.5,46.); float worm=(1.-ss(.05,.16,abs(w2.y-w2.x)*1.2))*ss(.62,.7,w2.z);
   float f=fbm(uv,40.,4); c=uC1*(.86+.2*f)*(.90+.16*h1(id+3.)); c*=1.-.55*pit-.35*worm; float st=ss(.56,.76,fbm(uv+h1(id)*.0+.2,3.,6)); 
   float ring=line(fbm(uv+.2,3.,6)-.60,.012); c=mix(c,uC3,st*.40+ring*.35); c=mix(c,uC2*(.8+.2*f),bar); 
   float gap=ss(-.045,-.030,e)*(1.-bar); c*=1.-.6*gap; h=.55-.5*pit-.3*worm+.05*f+.45*bar-.35*gap; r=mix(.95,.55,bar); m=0.; }`, c: ['#b9ab78', '#a99b69', '#5b431b'] },
  // --- Concrete family -----------------------------------------------------
  concrete: { size: 3.6, depth: 0.010, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float a=fbm(uv,3.,7),b=fbm(uv+.37,24.,5); vec3 w=wor(uv,60.); float pit=(1.-ss(.05,.22,w.x))*ss(.72,.8,w.z);
   vec2 q=fract(uv*vec2(2.,uP))-.5; float jt=max(line(.5-abs(q.x),.006),line(.5-abs(q.y),.008)); vec2 bq=abs(q)-vec2(.36,.30); float bolt=length(bq*vec2(1.8,3.6/uP)); float hole=1.-ss(.016,.022,bolt);
   c=mix(uC1,uC2,ss(.3,.7,a)); c*=.84+.28*b; float streak=ss(.52,.82,fbm2(uv+.1,vec2(26.,2.),4))*ss(.3,.7,fbm(uv+.9,3.,3)); c=mix(c,uC3,streak*.55);
   float cr=1.-ss(.0,.012,abs(fbm(uv+.6,5.,6)-.5)); cr*=ss(.55,.7,fbm(uv+.15,2.,3)); c*=1.-.5*cr-.45*pit-.4*jt-.6*hole;
   h=.5+.25*a+.18*b-.6*pit-.5*jt-.5*cr-.9*hole; r=.82+.14*b-.18*streak; m=0.; }`, c: ['#77746c', '#565450', '#33291d'] },
  slab: { size: 3.6, depth: 0.006, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float a=fbm(uv,3.,7),b=fbm(uv+.3,40.,4),s=fbm2(uv,vec2(3.,60.),3); vec2 q=fract(uv)-.5; float jt=max(line(.5-abs(q.x),.004),line(.5-abs(q.y),.004));
   c=mix(uC1,uC2,ss(.32,.68,a)); c*=.86+.24*b; float oil=ss(.60,.72,fbm(uv+.5,4.,5)); c=mix(c,uC3,oil*.8);
   float cr=1.-ss(0.,.008,abs(fbm(uv+.2,4.,6)-.52)); cr*=ss(.5,.62,fbm(uv+.8,2.,2)); c*=1.-.55*cr-.55*jt; float sc=ss(.74,.8,s); c*=1.+.12*sc;
   h=.5+.12*a+.10*b-.5*jt-.5*cr; r=.72+.16*b-.42*oil-.12*sc; m=0.; }`, c: ['#6b6963', '#4d4b47', '#1c1916'] },
  corrugated: { size: 2.4, depth: 0.035, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float x=fract(uv.x*12.); float w=ss(.12,.24,x)-ss(.62,.74,x); float a=fbm(uv,4.,6),rust=ss(.55,.72,fbm(uv+.3,5.,6)+.1*fbm2(uv,vec2(40.,3.),3)); float j=line(fract(uv.y*2.)-.5,.006);
   c=mix(uC1,uC2,a)*(.85+.2*w); c=mix(c,uC3*(.6+.7*fbm(uv,40.,3)),rust*.8); c*=1.-.5*j; h=.8*w+.05*a-.1*j+.04*rust; r=mix(.45,.9,rust)+.1*a; m=.7*(1.-rust); }`, c: ['#4b4c4b', '#343635', '#4a2a16'] },
  twotone: { size: 3.0, depth: 0.006, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float y=uv.y*3.; float a=fbm(uv,4.,6),b=fbm(uv+.2,48.,3); float lower=1.-ss(1.395,1.405,y); float ln=line(y-1.43,.03);
   vec3 up=uC1*(.86+.22*a),lo=uC2*(.82+.25*a); c=mix(up,lo,lower); c=mix(c,vec3(.02),ln*.7);
   vec2 bq=vec2(uv.x*7.5+.5*mod(floor(uv.y*15.),2.),uv.y*15.); vec2 q=fract(bq)-.5; float mort=ss(.44,.485,max(abs(q.x)+.02,abs(q.y)-.0+.0)); mort=max(ss(.47,.49,abs(q.x)),ss(.42,.47,abs(q.y)));
   float chip=ss(.645,.675,fbm(uv+.45,7.,6)+.05*mort); c=mix(c,vec3(.17,.16,.14)*(.7+.5*b),chip); float drip=ss(.60,.85,fbm2(uv+.3,vec2(34.,2.),4)); c=mix(c,uC3,drip*.45);
   h=.5-.35*mort-.25*chip+.08*b+.05*a; r=mix(.42,.9,chip)+.12*b; m=0.; }`, c: ['#8b8a74', '#2f4a40', '#2b1c0e'] },
  grate: { size: 1.2, depth: 0.012, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   vec2 g=uv*16.; vec2 id=floor(g); vec2 q=fract(g)-.5; q*=rot(mod(id.x+id.y,2.)*1.5708+.785); float l=length(q*vec2(1.,3.4)); float bump=1.-ss(.26,.36,l);
   float a=fbm(uv,4.,6),rust=ss(.48,.66,fbm(uv+.3,6.,6)); float jt=max(line(.5-abs(uv.x-.5),.006),line(.5-abs(uv.y-.5),.006));
   c=mix(uC1,uC2,a)+bump*.035; c=mix(c,uC3*(.5+.8*fbm(uv,50.,3)),rust*.7); c*=1.-.6*jt; h=.5+.45*bump-.6*jt+.05*rust; r=.48+.4*rust-.12*bump; m=.75*(1.-rust*.8); }`, c: ['#4a4a49', '#2e2f30', '#45240f'] },
  epoxy: { size: 3.6, depth: 0.002, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float a=fbm(uv,3.,6),b=fbm(uv+.4,60.,3); c=mix(uC1,uC2,a)*(.9+.14*b); float chip=ss(.665,.69,fbm(uv+.2,8.,6)); c=mix(c,vec3(.15,.145,.13)*(.7+.5*b),chip);
   float sc=ss(.72,.8,fbm2(uv,vec2(4.,90.),3))+ss(.74,.8,fbm2(uv+.3,vec2(90.,4.),3)); c*=1.-.18*sc; float d=ss(.5,.75,fbm(uv+.6,4.,5)); c=mix(c,uC3,d*.45);
   h=.5-.5*chip+.06*b-.05*sc; r=.26+.5*chip+.22*d+.16*sc; m=0.; }`, c: ['#4d5a52', '#3a463f', '#17150f'] },
  // --- Office ----------------------------------------------------------------
  paint: { size: 2.4, depth: 0.0022, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float a=fbm(uv,4.,6),b=vn(uv*180.,vec2(180.))*.6+vn(uv*90.,vec2(90.))*.4; c=mix(uC1,uC2,a)*(.95+.08*b); float s=ss(.62,.8,fbm(uv+.35,3.,6)); c=mix(c,uC3,s*.45);
   float sc=ss(.76,.79,fbm2(uv+.2,vec2(70.,5.),4))*ss(.5,.7,fbm(uv,3.,2)); c*=1.-.2*sc; h=.5+.4*b+.2*a; r=.72+.14*b; m=0.; }`, c: ['#8f9490', '#7a817f', '#4b4434'] },
  carpettile: { size: 2.4, depth: 0.008, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   vec2 g=uv*4.,id=floor(g),q=fract(g); float o=mod(id.x+id.y,2.); vec2 d=o>.5?uv:uv.yx; float rib=.5+.5*sin(d.x*6.2831*240.); float t=vn(uv*380.,vec2(380.));
   float bl=fbm2(d,vec2(48.,6.),4); c=mix(uC1,uC2,ss(.4,.6,bl)); c*=.62+.35*rib*.6+.4*t; c*=.92+.12*h1(id); float e=max(line(min(q.x,1.-q.x),.008),line(min(q.y,1.-q.y),.008)); c*=1.-.45*e;
   float st=ss(.60,.74,fbm(uv+.2,3.,6)); c=mix(c,uC3,st*.6); h=.4*rib+.45*t-.5*e; r=.95-.2*st; m=0.; }`, c: ['#3f4a52', '#2a3138', '#14110d'] },
  // --- Hotel -------------------------------------------------------------------
  damask: { size: 1.8, depth: 0.003, glsl: `
  float orn(vec2 q){ q.x=abs(q.x); float d=1e3; d=min(d,abs(length(q-vec2(.0,.12))-.17)-.014); d=min(d,length((q-vec2(.18,.02))*rot(.6)*vec2(1.,2.4))-.13); d=min(d,length((q-vec2(.12,-.22))*rot(-.5)*vec2(1.,2.8))-.13);
   d=min(d,length(q*vec2(1.6,1.)-vec2(0.,.12))-.07); d=min(d,box(q-vec2(0.,-.2),vec2(.010,.2))); d=min(d,length((q-vec2(.07,.38))*rot(1.1)*vec2(1.,2.2))-.07); return d; }
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   vec2 g=uv*vec2(4.,3.); float col=floor(g.x); vec2 q=fract(g+vec2(0.,mod(col,2.)*.5))-.5; q.y*=1.33; float d=orn(q*1.0); float wr=fbm(uv,5.,6); float ink=1.-ss(-.004,.010,d);
   float th=.5+.5*sin((uv.x+uv.y)*6.2831*170.); c=mix(uC1,uC1*.72,wr); c=mix(c,uC2*(.75+.3*th),ink*.75*ss(.2,.55,wr+.2)); float st=ss(.56,.78,fbm(uv+.4,3.,6)); c=mix(c,uC3,st*.55);
   float peel=ss(.785,.80,fbm(uv+.8,7.,6)); c=mix(c,vec3(.23,.165,.11)*(.6+.5*wr),peel*.8); h=.5+.18*ink+.06*th-.4*peel+.15*fbm(uv,12.,3); r=mix(.85,.5,ink)+.1*wr; m=0.; }`, c: ['#5a1f1c', '#8a5a2c', '#1d0f0a'] },
  hotelcarpet: { size: 2.4, depth: 0.010, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   vec2 g=uv*4.; vec2 q=fract(g)-.5; vec2 a=abs(q); float dm=a.x+a.y; float fan=length(vec2(a.x,a.y)-vec2(.5,.5)); float eye=length(q*vec2(1.,1.7));
   float k1=line(dm-.36,.025)+line(dm-.44,.012); float k2=line(fract(fan*9.)-.5,.12)*(1.-ss(.40,.42,fan)); float k3=1.-ss(.10,.115,eye); float k4=1.-ss(.045,.055,length(q));
   float t=vn(uv*400.,vec2(400.))*.6+vn(uv*200.,vec2(200.))*.4; c=uC1; c=mix(c,uC2,clamp(k1+k2,0.,1.)); c=mix(c,uC3,k3); c=mix(c,uC2*1.2,k4); float w=fbm(uv,3.,6); c*=.50+.7*t; c*=.7+.55*w;
   float st=ss(.62,.74,fbm(uv+.6,4.,6)); c*=1.-.6*st; h=.7*t+.12*k3+.2*w; r=.96-.15*st; m=0.; }`, c: ['#3c1210', '#8f6a2e', '#16322e'] },
  plaster: { size: 3.0, depth: 0.006, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float a=fbm(uv,4.,7),b=fbm(uv+.4,50.,3); c=mix(uC1,uC2,a)*(.92+.12*b); float st=fbm(uv+.3,3.,6); c=mix(c,uC3,ss(.55,.75,st)*.5+line(st-.6,.01)*.3); float cr=1.-ss(0.,.010,abs(fbm(uv+.1,4.,7)-.5)); cr*=ss(.45,.6,fbm(uv+.6,2.,2)); c*=1.-.45*cr;
   h=.5+.2*a+.1*b-.5*cr; r=.9; m=0.; }`, c: ['#7b6d57', '#615543', '#2f2214'] },
  // --- Cistern -------------------------------------------------------------------
  tiles: { size: 1.8, depth: 0.006, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   vec2 g=uv*vec2(12.,12.),id=floor(g),q=fract(g)-.5; float e=max(abs(q.x),abs(q.y)); float gr=ss(.455,.475,e); float a=fbm(uv,3.,7),b=fbm(uv,40.,3); float hh=h1(id);
   c=mix(uC1,uC2,hh*.5+a*.5)*(.9+.15*hh); float craz=1.-ss(0.,.03,abs(wor(uv,70.).y-wor(uv,70.).x)); c*=1.-.12*craz; float miss=step(.965,h1(id+11.)); c=mix(c,vec3(.24,.22,.18)*(.6+.6*b),miss);
   c=mix(c,vec3(.10,.10,.075),gr); float mold=ss(.48,.70,fbm(uv+.3,4.,7)+.12*gr); c=mix(c,uC3*(.6+.7*b),mold*.75); h=.6-.5*gr-.45*miss+.1*hh+.1*mold*b; r=mix(.16,.9,max(gr,max(miss,mold*.8)))+.08*b; m=0.; }`, c: ['#8b957c', '#73805f', '#23291233'] },
  // --- Mall ------------------------------------------------------------------------
  terrazzo: { size: 2.4, depth: 0.001, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   vec3 w=wor(uv,60.),w2=wor(uv+.4,130.); float ch=ss(.02,.10,w.y-w.x)*step(.45,w.z),c2=ss(.02,.12,w2.y-w2.x)*step(.6,w2.z); c=uC1*(.92+.12*fbm(uv,6.,5)); c=mix(c,mix(uC2,vec3(.5,.46,.39),fract(w.z*7.)),ch*.5); c=mix(c,mix(uC3,uC2,fract(w2.z*9.)),c2*.3);
   vec2 q=fract(uv*2.)-.5; float j=max(line(.5-abs(q.x),.006),line(.5-abs(q.y),.006)); c=mix(c,vec3(.25,.2,.1),j); float d=ss(.45,.75,fbm(uv+.7,3.,6)); c*=1.-.35*d; h=.5-.1*j; r=.14+.42*d+.1*fbm(uv,20.,3); m=.5*j; }`, c: ['#8f8577', '#5a3f38', '#33413f'] },
  stripwall: { size: 3.0, depth: 0.012, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float x=fract(uv.x*20.); float s=ss(.04,.10,x)-ss(.90,.96,x); float gr=fbm2(uv+floor(uv.x*20.)*.13*0.,vec2(60.,4.),5); float a=fbm(uv,4.,5); c=mix(uC1,uC2,gr)*(.82+.2*h1(vec2(floor(uv.x*20.),1.))); c*=.35+.65*s; c=mix(c,uC3,ss(.55,.75,a)*.35); h=.8*s+.08*gr; r=.55+.2*gr; m=0.; }`, c: ['#77604a', '#4c3a2b', '#17120d'] },
  // --- Unfinished ----------------------------------------------------------------
  drywall: { size: 2.4, depth: 0.003, glsl: `
  void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){
   float x=abs(fract(uv.x*2.)-.5); float y=abs(fract(uv.y+.25*0.)-.5); float mud=1.-ss(.03,.07,.5-x+.02*fbm(uv,12.,4)); mud=max(mud,1.-ss(.02,.05,.5-y+.02*fbm(uv+.3,12.,4))); float sp=1.-ss(.012,.018,length(vec2(fract(uv.x*2.)-.5,(fract(uv.y*6.)-.5)*.33)));
   float a=fbm(uv,5.,6); c=mix(uC1,uC2,a); c=mix(c,vec3(.72,.70,.64)*(.85+.2*fbm(uv,30.,3)),max(mud,sp)*.8); c=mix(c,uC3,ss(.6,.8,fbm(uv+.2,3.,6))*.4); h=.5+.25*mud*fbm(uv,20.,3)+.1*sp; r=.9; m=0.; }`, c: ['#8d8c84', '#77766d', '#3c3223'] }
};

// Detail atlas for props and creatures: 4x4 tiles, colour is a tint-neutral multiplier.
const ATLAS = /* glsl */`
void tile(int id,vec2 uv,out vec3 c,out float h,out float r,out float m){
 float a=fbm(uv,4.,6),b=fbm(uv+.3,32.,4); c=vec3(.92+.16*a); h=.5; r=.5; m=0.;
 if(id==0){ c=vec3(.90+.14*b); c*=1.-.25*ss(.55,.75,a); h=.5+.15*vn(uv*160.,vec2(160.)); r=.52+.25*a; }
 else if(id==1){ float ch=ss(.735,.76,fbm(uv+.2,13.,6)+.05*b); float s=ss(.70,.76,fbm2(uv,vec2(5.,90.),3)); c=vec3(.88+.18*a); c=mix(c,vec3(.55,.33,.20)*(.5+.8*b),ch); c*=1.+.2*s; h=.5-.35*ch-.06*s+.03*b; r=.42+.45*ch+.12*a; m=.25*(1.-ch); }
 else if(id==2){ float g=fbm2(uv+vec2(.06*fbm(uv,3.,3),0.),vec2(22.,2.),5); float l=fbm2(uv,vec2(120.,4.),3); c=mix(vec3(1.1,1.05,1.),vec3(.58,.52,.47),ss(.3,.7,g)); c*=.86+.22*l; c*=1.-.3*ss(.6,.75,a); h=.5+.25*l+.12*g; r=.55+.25*l; }
 else if(id==3){ vec2 q=uv*90.; float w=.5+.5*sin(q.x*6.2831)*sin(q.y*6.2831); float k=vn(uv*220.,vec2(220.)); c=vec3(.62+.3*w+.25*k); c*=1.-.45*ss(.55,.75,a); h=.5*w+.4*k; r=.95; }
 else if(id==4){ float co=.5+.5*sin(uv.x*6.2831*64.); c=vec3(.9+.05*co+.12*b); c*=1.-.3*ss(.55,.75,a); float cr=ss(.70,.72,fbm(uv+.6,9.,4)); c*=1.-.15*cr; h=.5+.10*co+.2*a-.2*cr; r=.92; }
 else if(id==5){ float ru=ss(.36,.62,a+.12*b); c=mix(vec3(.75),vec3(.85,.45,.22)*(.4+.9*b),ru); vec3 w=wor(uv,40.); h=.4+.3*ru*b+.15*ru*(1.-w.x); r=mix(.4,.95,ru); m=.8*(1.-ru); }
 else if(id==6){ c=vec3(.93+.1*b); c=mix(c,vec3(.75,.62,.4),ss(.5,.8,a)*.5); h=.5+.2*a; r=.9; }
 else if(id==7){ vec3 w=wor(uv,34.); float cr=1.-ss(0.,.06,w.y-w.x); float big=1.-ss(0.,.012,abs(fbm(uv+.4,5.,6)-.5)); c=vec3(.95-.35*cr); c*=1.-.5*big; h=.5-.3*cr-.5*big; r=.45+.3*cr; }
 else if(id==8){ vec3 w=wor(uv,26.),w2=wor(uv+.3,9.); float v=1.-ss(0.,.035,abs(fbm(uv+.2,5.,5)-.5)); float mus=.5+.5*sin((uv.x*18.+fbm(uv,4.,4)*5.)*6.2831); float por=1.-ss(0.,.10,w.y-w.x);
  c=mix(vec3(1.),vec3(.55,.34,.30),ss(.35,.7,a)); c*=1.-.35*v; c*=.85+.2*mus; c=mix(c,c*vec3(.45,.25,.25),1.-ss(0.,.05,w2.y-w2.x)); h=.45+.18*mus+.22*v-.22*por+.2*a; r=.38+.25*a+.2*por; }
 else if(id==9){ float s=fbm2(uv,vec2(3.,180.),3); c=vec3(.85+.2*s); c*=1.-.3*ss(.55,.75,a); h=.5+.08*s; r=.30+.2*s+.2*a; m=.9; }
 else if(id==10){ vec3 w=wor(uv,40.); float p=(1.-ss(.05,.2,w.x))*ss(.7,.8,w.z); c=vec3(.82+.3*b)*(1.-.4*p); c*=1.-.35*ss(.5,.75,a); h=.5+.2*b-.6*p; r=.88; }
 else if(id==11){ float v=1.-ss(0.,.02,abs(fract(uv.x*8.+uv.y*3.)-.5)); c=mix(vec3(1.),vec3(.7,.55,.3),a); c*=1.-.3*v; h=.5-.2*v; r=.8; }
 else if(id==12){ c=vec3(1.)*(1.-.35*ss(.5,.8,a)); h=.5; r=.07+.35*ss(.45,.8,a); }
 else if(id==13){ float f=.5+.5*sin((uv.x*9.+1.4*fbm2(uv,vec2(3.,2.),4))*6.2831); float w=.5+.5*sin(uv.x*6.2831*140.)*sin(uv.y*6.2831*140.); c=vec3(.55+.4*f)*(.85+.2*w); c*=1.-.4*ss(.5,.75,a); h=.75*f+.05*w+.2*b; r=.95; }
 else if(id==14){ c=vec3(.9+.15*b); h=.5+.15*b; r=.82; }
 else { float v=1.-ss(0.,.03,abs(fbm(uv,4.,7)-.5)); c=vec3(.95-.4*v)*(.9+.2*a); h=.5; r=.16+.25*a; }
}
void mat(vec2 uv,out vec3 c,out float h,out float r,out float m){ vec2 g=uv*4.; int id=int(floor(g.y)*4.+floor(g.x)); tile(id,fract(g),c,h,r,m); }`;

const TAIL_A = `void main(){ vec3 c;float h,r,m; mat(vUv,c,h,r,m); gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(r,.03,1.)); }`;
const TAIL_B = `uniform float uTx; uniform float uK; uniform float uTile;
float H(vec2 u){ vec3 c;float h,r,m; mat(u,c,h,r,m); return h; }
vec2 wrap(vec2 u){ return (floor(vUv*uTile)+fract(u*uTile))/uTile; }
void main(){ vec3 c;float h,r,m; mat(vUv,c,h,r,m); float e=uTx; float a=H(wrap(vUv+vec2(e,0.))),b=H(wrap(vUv+vec2(0.,e))),a2=H(wrap(vUv-vec2(e,0.))),b2=H(wrap(vUv-vec2(0.,e)));
 vec3 n=normalize(vec3((a2-a)*uK,(b2-b)*uK,1.)); float cav=clamp(1.-max(0.,(a+b+a2+b2)*.25-h)*5.,.35,1.); gl_FragColor=vec4(n.xy*.5+.5,cav,m); }`;

const NOISE = `void main(){ gl_FragColor=vec4(fbm(vUv,4.,7),fbm(vUv+.37,8.,6),fbm2(vUv+.2,vec2(24.,3.),5),fbm(vUv+.71,16.,5)); }`;

export class TextureBaker {
  constructor(renderer) { this.r = renderer; this.fs = new FullScreen(); this.cache = new Map(); this.size = 1024; this.aniso = 4; }
  _bake(frag, uniforms, size, repeat = true) {
    const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping });
    rt.texture.anisotropy = Math.min(this.aniso, this.r.capabilities.getMaxAnisotropy());
    const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: LIB + frag, uniforms, depthTest: false, depthWrite: false });
    this.fs.render(this.r, m, rt); m.dispose(); return rt;
  }
  uniforms(rec, colors, size, tiles = 1, seed = 1) {
    const c = colors || rec.c || ['#fff', '#fff', '#fff'], lin = (x) => { const k = new THREE.Color(x.length > 7 ? x.slice(0, 7) : x); return new THREE.Vector3(k.r, k.g, k.b); };
    return { uSeed: { value: seed }, uC1: { value: lin(c[0]) }, uC2: { value: lin(c[1]) }, uC3: { value: lin(c[2]) }, uP: { value: rec.p || 3 }, uTx: { value: 1 / size }, uK: { value: ((rec.depth || 0.004) / ((2 * (rec.size || 1)) / (size / tiles))) }, uTile: { value: tiles } };
  }
  // returns {a, b, size(m)}
  get(name, colors, seed = 1) {
    const key = name + (colors || '') + seed + '@' + this.size; if (this.cache.has(key)) return this.cache.get(key);
    const rec = RECIPES[name], u = this.uniforms(rec, colors, this.size, 1, seed);
    const A = this._bake(rec.glsl + TAIL_A, u, this.size), B = this._bake(rec.glsl + TAIL_B, u, this.size);
    const s = { a: A.texture, b: B.texture, size: rec.size, rts: [A, B] }; this.cache.set(key, s); return s;
  }
  atlas() {
    const key = 'atlas@' + this.size; if (this.cache.has(key)) return this.cache.get(key);
    const size = Math.max(512, this.size * 2 > 2048 ? 2048 : this.size * 2), u = this.uniforms({ depth: 0.006, size: 1 }, null, size, 4);
    const A = this._bake(ATLAS + TAIL_A, u, size), B = this._bake(ATLAS + TAIL_B, u, size);
    const s = { a: A.texture, b: B.texture, rts: [A, B], px: size / 4 }; this.cache.set(key, s); return s;
  }
  noise() { if (!this._n) this._n = this._bake(NOISE, this.uniforms({}, null, 256), 256); return this._n.texture; }
  // drop texture sets that the current level does not use
  prune(keep) { for (const [k, s] of this.cache) if (!keep.has(s)) { s.rts.forEach((r) => r.dispose()); this.cache.delete(k); } }
}
