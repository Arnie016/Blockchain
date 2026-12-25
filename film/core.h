// Stochastic point renderer: every point is splatted several times across the lens disc and the shutter,
// so depth of field and motion blur come out of the sampling. Solids are splats or sphere impostors with a z-buffer.
#pragma once
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>
#include <string>
#include <map>
#include <algorithm>
#include <functional>
using std::vector; using std::string; using std::max; using std::min;
struct V{ float x,y,z; };
static inline V operator+(V a,V b){return{a.x+b.x,a.y+b.y,a.z+b.z};} static inline V operator-(V a,V b){return{a.x-b.x,a.y-b.y,a.z-b.z};}
static inline V operator*(V a,float k){return{a.x*k,a.y*k,a.z*k};} static inline V operator*(V a,V b){return{a.x*b.x,a.y*b.y,a.z*b.z};}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static inline V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline float len(V a){return sqrtf(dot(a,a));} static inline V nrm(V a){float l=len(a);return l>1e-12f?a*(1/l):V{0,1,0};} static inline V mix(V a,V b,float t){return a+(b-a)*t;}
static inline float mix(float a,float b,float t){return a+(b-a)*t;} static inline float cl(float x,float a=0,float b=1){return x<a?a:x>b?b:x;} static inline float ss(float a,float b,float x){float t=cl((x-a)/(b-a));return t*t*(3-2*t);}
static inline float sm5(float a,float b,float x){float t=cl((x-a)/(b-a));return t*t*t*(t*(t*6-15)+10);}
struct Rng{ uint32_t s; Rng(uint32_t a=1):s(a*2654435769u+0x9E3779B9u){ if(!s)s=1; for(int i=0;i<4;i++)u(); } inline uint32_t u(){ s^=s<<13; s^=s>>17; s^=s<<5; return s; } inline float f(){ return (u()>>8)*(1.f/16777216.f);} inline float r(float a,float b){return a+(b-a)*f();} V dir(){ float z=f()*2-1,a=f()*6.2831853f,q=sqrtf(max(0.f,1-z*z)); return {q*cosf(a),z,q*sinf(a)}; } float g(){ return sqrtf(-2*logf(f()+1e-9f))*cosf(6.2831853f*f()); } };
static inline float hs1(float n){ float s=sinf(n)*43758.5453f; return s-floorf(s); }
static float vnoise(V p){ V i={floorf(p.x),floorf(p.y),floorf(p.z)}, f=p-i; f={f.x*f.x*(3-2*f.x),f.y*f.y*(3-2*f.y),f.z*f.z*(3-2*f.z)}; auto h=[&](float a,float b,float c){return hs1((i.x+a)*127.1f+(i.y+b)*311.7f+(i.z+c)*74.7f);};
 return mix(mix(mix(h(0,0,0),h(1,0,0),f.x),mix(h(0,1,0),h(1,1,0),f.x),f.y),mix(mix(h(0,0,1),h(1,0,1),f.x),mix(h(0,1,1),h(1,1,1),f.x),f.y),f.z); }
static float fbm(V p,int o=4){ float a=.5f,s=0; for(int i=0;i<o;i++){ s+=a*vnoise(p); p=p*2.03f; a*=.5f; } return s; }

struct Cam{ V eye,R,U,F; float f; void look(V e,V t,float fov,float roll=0){ eye=e; F=nrm(t-e); R=nrm(cross(F,V{0,1,0})); U=cross(R,F); if(roll){ V r=R*cosf(roll)+U*sinf(roll); U=U*cosf(roll)-R*sinf(roll); R=r; } f=.5f/tanf(fov*.5f); } };
struct P{ float x,y,z,r,g,b,e,s; };                       // position, colour, energy, random phase
typedef vector<P> Set;

#include "rt.h"
struct Film{
  Tracer rt; int mt=0; float con=.30f,bloomS=.9f; int bx0,by0,bx1,by1; vector<Light> LL; float kick=1,kwide=.10f; 
  int mode=0; int W,H; float S; Rng g; vector<float> add,sol,zb;  Cam c0,c1; float ap=0,zf=5; float gain=1, expo=1, grain=1, fadeK=1; V back={0,0,0}; V Ld={.4f,.8f,.5f},Lc={1,1,1},Am={.05f,.05f,.07f},Rm={0,0,0};
  void init(int w,int h){ W=w;H=h;S=h/1080.f; add.resize(3*w*h); sol.resize(4*w*h); zb.resize(w*h); }
  void begin(uint32_t seed){ g=Rng(seed); std::fill(add.begin(),add.end(),0.f); std::fill(sol.begin(),sol.end(),0.f); std::fill(zb.begin(),zb.end(),1e9f); ap=0; zf=5; expo=1; gain=1; fadeK=1; back={0,0,0}; mt=0; mirror=0; refl=false; rsc=1; con=.30f; bloomS=.9f; kick=1; kwide=.10f; LL.clear(); rt.init(); rt.clear(); bx0=W;by0=H;bx1=0;by1=0; Ld=nrm({.4f,.8f,.5f}); Lc={1,1,1}; Am={.05f,.05f,.07f}; Rm={0,0,0}; }
  inline bool pr(const Cam&c,V p,float&sx,float&sy,float&z)const{ V d=p-c.eye; z=dot(d,c.F); if(z<.004f) return false; float k=c.f*H/z; sx=W*.5f+dot(d,c.R)*k; sy=H*.5f-dot(d,c.U)*k; return true; }
  float mirror=0; bool refl=false; float rsc=1; vector<float> s2,z2;
  inline void dep(float x,float y,float z,float r,float gg,float b){ if(!mode) return; int ix=(int)floorf(x),iy=(int)floorf(y); if(ix<0||iy<0||ix>=W||iy>=H) return; int i=iy*W+ix; if(refl){ if(!rt.fm[i]) return; } else if(z>zb[i]) return; float*a=&add[3*i]; a[0]+=r;a[1]+=gg;a[2]+=b; }
  // additive point. e is energy at distance 1; surfaces keep constant brightness with distance
  inline void glow(V p0,V p1,float r,float gg,float b,float e,float px=.75f){ if(!mode) return; if(mirror>0&&!refl){ refl=true; glow(V{p0.x,-p0.y,p0.z},V{p1.x,-p1.y,p1.z},r,gg,b,e*mirror,px*1.8f); refl=false; } float x0,y0,z0,x1,y1,z1; if(!pr(c0,p0,x0,y0,z0)) return; if(!pr(c1,p1,x1,y1,z1)){x1=x0;y1=y0;z1=z0;} float m=60*S; if(max(x0,x1)<-m||min(x0,x1)>W+m||max(y0,y1)<-m||min(y0,y1)>H+m) return;
    float z=z0, E=e*gain*S*S*min(1/(z*z),60.f); if(E<1e-5f) return; float c=ap*H*fabsf(1/z-1/zf)+px*S, dx=x1-x0,dy=y1-y0,L=sqrtf(dx*dx+dy*dy); if(L>W) {dx*=W/L;dy*=W/L;L=W;}
    float nf=1+c*c*.05f/(S*S)*.8f+L*.35f/S; int n=(int)min(nf,40.f); if(E/n<4e-6f) n=max(1,(int)(E/4e-6f)); float q=E/n; r*=q;gg*=q;b*=q; float zt=z*.997f-.0005f;
    for(int k=0;k<n;k++){ float u=g.f(),a=g.f()*6.2831853f,R=sqrtf(g.f())*c; dep(x0+dx*u+cosf(a)*R,y0+dy*u+sinf(a)*R,zt,r,gg,b); } }
  inline void glow(V p,float r,float gg,float b,float e,float px=.75f){ glow(p,p,r,gg,b,e,px); }
  inline void grow(float x,float y,float r){ bx0=min(bx0,(int)max(-1e6f,x-r-3));by0=min(by0,(int)max(-1e6f,y-r-3));bx1=max(bx1,(int)min(1e6f,x+r+4));by1=max(by1,(int)min(1e6f,y+r+4)); }
  void surf(V p,V n,V col,float rad){ if(mode) return; float x,y,z; if(!pr(c0,p,x,y,z)) return; float k=c0.f*H/z, r=max(rad*k,.8f*S+.35f); if(x<-r-W*.2f||y<-r-H*.2f||x>W*1.2f+r||y>H*1.2f+r) return; rt.discs.push_back({p,r/k,col,n,(uint8_t)mt}); grow(x,y,r); }
  void ball(V p,V col,float rad){ if(mode) return; float x,y,z; if(!pr(c0,p,x,y,z)) return; float r=rad*c0.f*H/z; if(z<rad*1.05f||x<-r-W*.2f||y<-r-H*.2f||x>W*1.2f+r||y>H*1.2f+r) return; rt.balls.push_back({p,rad,col,{0,0,0},(uint8_t)mt}); grow(x,y,r*1.1f); }
  void mesh(const Mesh&m,Xf x,V tint={1,1,1},float glow=1,int over=-1){ if(mode) return; rt.ins.push_back({&m,x,tint,glow,over}); for(int i=0;i<8;i++){ V q=x.pt({i&1?m.hi.x:m.lo.x,i&2?m.hi.y:m.lo.y,i&4?m.hi.z:m.lo.z}); float a,b,z; if(!pr(c0,q,a,b,z)){ bx0=by0=0;bx1=W;by1=H; } else grow(a,b,4); } }
  void lamp(V p,float r,V c){ LL.push_back({p,r,c,false,0}); }
  void screenGlow(V p,float radpx,V col,float e){ float x,y,z; if(!mode) return; if(mirror>0&&pr(c0,V{p.x,-p.y,p.z},x,y,z)){ refl=true; disc(x,y,z,radpx*1.3f,col,e*mirror*.7f); refl=false; } if(!pr(c0,p,x,y,z)) return; disc(x,y,z,radpx,col,e); }
  void disc(float x,float y,float z,float rp,V col,float e){ rp*=S; int R=(int)(rp*3); for(int j=max(0,(int)y-R);j<min(H,(int)y+R);j++) for(int i=max(0,(int)x-R);i<min(W,(int)x+R);i++){ float d2=((i-x)*(i-x)+(j-y)*(j-y))/(rp*rp); float w=e*(expf(-d2)*.8f+.2f/(1+d2*6)*(1-cl(d2/9))); if(refl){ if(!rt.fm[j*W+i]) continue; } else if(z>zb[j*W+i]) w*=.16f; float*a=&add[3*(j*W+i)]; a[0]+=col.x*w;a[1]+=col.y*w;a[2]+=col.z*w; } }
  void depth(){ rt.c0=&c0; rt.c1=&c1; rt.Am=Am*1.15f; rt.Ld=Ld; rt.Lc=Lc; rt.Rm=Rm; V b=nrm(V{c0.F.x,0,c0.F.z}),r=c0.R; rt.K1=nrm(b*.62f+r*.95f+V{0,.35f,0}); rt.K2=nrm(b*.80f-r*.80f+V{0,.45f,0}); rt.L.clear(); rt.L.push_back({Ld,0,Lc,true,kwide}); if(kick>0&&max(Rm.x,max(Rm.y,Rm.z))>.001f){ rt.L.push_back({rt.K1,0,Rm*(1.5f*kick),true,.16f}); rt.L.push_back({rt.K2,0,Rm*(.9f*kick),true,.16f}); } for(auto&l:LL) rt.L.push_back(l); if(rsc>=1){ rt.render(W,H,ap,zf,bx0,by0,bx1,by1,sol,zb,g); return; }
    int w=(int)(W*rsc),h=(int)(H*rsc); s2.assign(4*w*h,0.f); z2.assign(w*h,1e9f); rt.render(w,h,ap,zf,(int)(bx0*rsc)-1,(int)(by0*rsc)-1,(int)(bx1*rsc)+2,(int)(by1*rsc)+2,s2,z2,g); vector<uint8_t> fs; fs.swap(rt.fm); rt.fm.assign(W*H,0);
    auto cr=[](float x){ x=fabsf(x); return x<1?1.5f*x*x*x-2.5f*x*x+1:x<2?-.5f*x*x*x+2.5f*x*x-4*x+2:0.f; }; vector<float> tmp(4*(size_t)W*h); vector<int> bi(W); vector<float> bw(4*W); for(int x=0;x<W;x++){ float u=(x+.5f)*w/W-.5f; int i=(int)floorf(u); bi[x]=i; float s=0; for(int k=0;k<4;k++) s+=bw[4*x+k]=cr(u-(i-1+k)); for(int k=0;k<4;k++) bw[4*x+k]/=s; }
    for(int y=0;y<h;y++) for(int x=0;x<W;x++){ float*o=&tmp[4*((size_t)y*W+x)]; o[0]=o[1]=o[2]=o[3]=0; for(int k=0;k<4;k++){ const float*q=&s2[4*(y*w+min(max(bi[x]-1+k,0),w-1))]; float a=bw[4*x+k]; for(int j=0;j<4;j++) o[j]+=q[j]*a; } }
    for(int y=0;y<H;y++){ float u=(y+.5f)*h/H-.5f; int i=(int)floorf(u); float bb[4],s=0; for(int k=0;k<4;k++) s+=bb[k]=cr(u-(i-1+k)); int ny=min(h-1,(int)((y+.5f)*h/H)); for(int x=0;x<W;x++){ float*o=&sol[4*(y*W+x)]; for(int j=0;j<4;j++){ float v=0; for(int k=0;k<4;k++) v+=tmp[4*((size_t)min(max(i-1+k,0),h-1)*W+x)+j]*bb[k]; o[j]=max(0.f,v/s); } o[3]=min(1.f,o[3]); int nx=min(w-1,(int)((x+.5f)*w/W)); zb[y*W+x]=z2[ny*w+nx]; rt.fm[y*W+x]=fs[ny*w+nx]; } } }
  void solids(){}
  vector<float> lo[3],tm;
  vector<float> src; void finish(vector<uint8_t>&out){ int n=W*H; src=add; for(int i=0;i<n;i++){ float w=sol[4*i+3]; if(w>0){ float l=max(sol[4*i],max(sol[4*i+1],sol[4*i+2])); float q=l>0?max(0.f,l-bloomS*w)/l+.10f:0; for(int k=0;k<3;k++){ add[3*i+k]+=sol[4*i+k]; src[3*i+k]+=sol[4*i+k]*q; } } add[3*i]+=back.x;add[3*i+1]+=back.y;add[3*i+2]+=back.z; }
    // bloom on a quarter-size copy, three widths
    int q=4,w=W/q,h=H/q; vector<float> a(3*w*h,0.f); for(int y=0;y<h*q;y++) for(int x=0;x<w*q;x++) for(int k=0;k<3;k++) a[3*((y/q)*w+x/q)+k]+=min(src[3*(y*W+x)+k],30.f)/(q*q);
    float sg[3]={2.2f*S,8*S,28*S}, am[3]={.16f,.10f,.075f}; vector<float> B(3*w*h,0.f),t1(3*w*h),t2(3*w*h);
    for(int s=0;s<3;s++){ int r=max(1,(int)(sg[s])); t1=a; for(int it=0;it<3;it++){ for(int k=0;k<3;k++) for(int y=0;y<h;y++){ float acc=0; for(int x=-r;x<=r;x++) acc+=t1[3*(y*w+min(max(x,0),w-1))+k]; for(int x=0;x<w;x++){ t2[3*(y*w+x)+k]=acc/(2*r+1); acc+=t1[3*(y*w+min(x+r+1,w-1))+k]-t1[3*(y*w+max(x-r,0))+k]; } }
        for(int k=0;k<3;k++) for(int x=0;x<w;x++){ float acc=0; for(int y=-r;y<=r;y++) acc+=t2[3*(min(max(y,0),h-1)*w+x)+k]; for(int y=0;y<h;y++){ t1[3*(y*w+x)+k]=acc/(2*r+1); acc+=t2[3*(min(y+r+1,h-1)*w+x)+k]-t2[3*(max(y-r,0)*w+x)+k]; } } }
      for(int i=0;i<3*w*h;i++) B[i]+=t1[i]*am[s]; }
    out.resize(3*n); for(int y=0;y<H;y++){ float fy=min(max((y+.5f)/q-.5f,0.f),h-1.001f); int y0=(int)fy; float ty=fy-y0; for(int x=0;x<W;x++){ float fx=min(max((x+.5f)/q-.5f,0.f),w-1.001f); int x0=(int)fx; float tx=fx-x0; float c[3];
        for(int k=0;k<3;k++){ float b=mix(mix(B[3*(y0*w+x0)+k],B[3*(y0*w+x0+1)+k],tx),mix(B[3*((y0+1)*w+x0)+k],B[3*((y0+1)*w+x0+1)+k],tx),ty); c[k]=(add[3*(y*W+x)+k]+b)*expo; }
        float vx=(x-W*.5f)/W,vy=(y-H*.5f)/H,vg=1-.55f*(vx*vx+vy*vy)*1.6f; float l=max(c[0],max(c[1],c[2])); float nl=1-expf(-l*vg); float k=l>1e-6f?nl/l:0; float ds=cl((l-.9f)*.35f); for(int j=0;j<3;j++){ float v=c[j]*k; v=mix(v,nl,ds); v=powf(max(v,0.f)*fadeK,1/2.2f); v=mix(v,v*v*(3-2*v),con); v+=(g.f()-.5f)*.022f*grain*(.35f+.65f*fadeK); out[3*(y*W+x)+j]=(uint8_t)(cl(v)*255+.5f); } } } }
};
