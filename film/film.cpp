#include "core.h"
static std::map<string,float> *TS,*TE; 
static float T(const char*k){return (*TS)[k];} static float E(const char*k){return (*TE)[k];}
static const float PI2=6.2831853f;
static float env(float t,float a,float b,float fi=.6f,float fo=.6f){ return ss(a,a+fi,t)*(1-ss(b-fo,b,t)); }
static const V VIO={.44f,.22f,1.f},HOT={1.f,.93f,1.f},TIN={1.f,.86f,.72f},CYA={.25f,.85f,1.f},GOLD={1.f,.72f,.32f},ORA={1.f,.40f,.13f},ICE={.55f,.68f,.9f},RED={1.f,.16f,.09f};
static vector<float> rd(const char*f){ FILE*h=fopen(f,"rb"); vector<float> v; if(!h){fprintf(stderr,"missing %s\n",f);return v;} fseek(h,0,SEEK_END); v.resize(ftell(h)/4); rewind(h); if(fread(v.data(),4,v.size(),h)){} fclose(h); return v; }

/* ---------------- how tall you are ---------------- */
static float HL(float t){ struct K{float t,h;}; static vector<K> k; if(k.empty()) k={{0,1.7f},{E("a4")+.3f,1.7f},{T("b1")+.3f,1e-3f},{E("b1")+.2f,1e-3f},{T("b2")+.7f,2.5e-5f},{E("s3")+.2f,2.5e-5f},{T("n2")+.2f,1.3e-6f},{T("n3")+.2f,1e-7f},{E("n7")+.7f,1e-7f},{T("d2")+.3f,2e-9f},{E("z1")-.2f,2e-9f},{T("z2")-.3f,1.7f},{1e9f,1.7f}};
  for(size_t i=1;i<k.size();i++) if(t<k[i].t){ float u=ss(k[i-1].t,k[i].t,t); return expf(mix(logf(k[i-1].h),logf(k[i].h),u)); } return 1.7f; }

#include "person.h"

/* ---------------- dust and floor that exist at every scale, so shrinking always has something to measure against ---------------- */
static Set dustS; static void dust(Film&f,float h0,float h1,float k,V col,float amt=1,V drift={0,0,0}){ if(dustS.empty()){ Rng g(11); for(int i=0;i<15000;i++) dustS.push_back({g.r(-1,1),g.r(-1,1),g.r(-1,1),1,1,1,g.f()*g.f()*3+.3f,g.f()}); }
  int o=(int)floorf(log10f(h0)); for(int j=o-1;j<=o+2;j++){ float s=powf(10,j)*5,u=s/h0; float w=ss(.6f,4,u)*(1-ss(40,140,u)); if(w<=0) continue; float a=s/h0,b=s/h1; V sh={sinf(j*3.1f)*.2f,cosf(j*1.7f)*.2f,sinf(j*5.3f)*.2f}; for(auto&p:dustS){ V q={p.x+sh.x,p.y+sh.y,p.z+sh.z}; f.glow(q*a+drift,q*b+drift,col.x,col.y,col.z,p.e*w*k*.9f*amt,1.1f); } } }
static void grid(Film&f,float h0,float h1,float k,V col,float y=0,float R=46){ int o=(int)floorf(log10f(h0)); for(int j=o-1;j<=o+3;j++){ float s=powf(10,j)*.5f,u=s/h0,w=ss(.05f,.3f,u)*(1-ss(6,30,u)); if(w<=0) continue; int n=(int)min(70.f,R/u); for(int a=-n;a<=n;a++) for(int b=-n;b<=n;b++){ float x=a*s,z=b*s; float d=sqrtf(x*x+z*z)/h0; float fa=1-ss(R*.25f,R,d); if(fa<=0) continue; f.glow(V{x/h0,y,z/h0},V{x/h1,y,z/h1},col.x,col.y,col.z,k*w*fa*(1.2f+.12f*d),1.2f); } } }
static void draw(Film&f,const Set&s,float a0,float a1,V o0,V o1,float k,float lo=0,float hi=1,V tint={1,1,1}){ for(auto&p:s){ if(p.s<lo||p.s>hi) continue; V q={p.x,p.y,p.z}; f.glow(q*a0+o0,q*a1+o1,p.r*tint.x,p.g*tint.y,p.b*tint.z,p.e*k); } }

/* ---------------- the machine, metres ---------------- */
static Set mach; static vector<V> lightPath; struct Mk{ Rng g{5}; Set&S; Mk(Set&s):S(s){}
  void pt(V p,V c,float e){ S.push_back({p.x,p.y,p.z,c.x,c.y,c.z,e*(g.f()<.03f?3.5f:1),g.f()}); }
  void line(V a,V b,int n,V c,float e,float j=.004f){ for(int i=0;i<n;i++){ V p=mix(a,b,g.f()); pt(p+V{g.g()*j,g.g()*j,g.g()*j},c,e);} }
  void box(V a,V b,float dens,V c,float e,float face=0){ V q[8]; for(int i=0;i<8;i++) q[i]={i&1?b.x:a.x,i&2?b.y:a.y,i&4?b.z:a.z}; int ed[12][2]={{0,1},{2,3},{4,5},{6,7},{0,2},{1,3},{4,6},{5,7},{0,4},{1,5},{2,6},{3,7}}; for(auto&d:ed) line(q[d[0]],q[d[1]],(int)(len(q[d[0]]-q[d[1]])*dens),c,e); if(face>0){ V d=b-a; float A[3]={d.y*d.z,d.x*d.z,d.x*d.y}; for(int k=0;k<3;k++){ int n=(int)(A[k]*face); for(int i=0;i<n;i++){ float u=g.f(),v=g.f(),s=g.f()<.5f?0:1; V p=k==0?V{a.x+d.x*s,a.y+d.y*u,a.z+d.z*v}:k==1?V{a.x+d.x*u,a.y+d.y*s,a.z+d.z*v}:V{a.x+d.x*u,a.y+d.y*v,a.z+d.z*s}; pt(p,c,e*.5f);} } } }
  void ring(V c,V ax,float r,int n,V col,float e,float j=.004f){ V w=nrm(ax),u=nrm(cross(w,fabsf(w.y)>.8f?V{1,0,0}:V{0,1,0})),v=cross(w,u); for(int i=0;i<n;i++){ float a=g.f()*PI2; pt(c+(u*cosf(a)+v*sinf(a))*(r+g.g()*j),col,e);} }
  void tube(V a,V b,float r,int rings,int n,V c,float e){ V ax=b-a; for(int i=0;i<=rings;i++) ring(mix(a,b,(float)i/rings),ax,r,n,c,e); V w=nrm(ax),u=nrm(cross(w,fabsf(w.y)>.8f?V{1,0,0}:V{0,1,0})),v=cross(w,u); int m=(int)(len(ax)*r*2600); for(int i=0;i<m;i++){ float q=g.f()*PI2; pt(mix(a,b,g.f())+(u*cosf(q)+v*sinf(q))*r,c,e*.4f);} }
  void sph(V c,float r,int n,V col,float e){ for(int i=0;i<n;i++) pt(c+g.dir()*r,col,e); }
  void mir(V c,V n,float r,int N,V col,float e){ V w=nrm(n),u=nrm(cross(w,fabsf(w.y)>.8f?V{1,0,0}:V{0,1,0})),v=cross(w,u); for(int i=0;i<N;i++){ float a=g.f()*PI2,q=sqrtf(g.f())*r; pt(c+(u*cosf(a)+v*sinf(a))*q+w*(.12f*q*q/r),col,e);} ring(c+w*(.12f*r),w,r,N/3,col,e*2); ring(c-w*.05f,w,r*.8f,N/6,col,e); }
  void hose(V a,V b,float sag,int n,V c,float e){ V m=mix(a,b,.5f)+V{g.r(-.3f,.3f),sag,g.r(-.3f,.3f)}; for(int i=0;i<n;i++){ float u=g.f(); V p=mix(mix(a,m,u),mix(m,b,u),u); pt(p+g.dir()*.018f,c,e);} } };
static const V SRC={-4.1f,1.55f,-4.6f};
static void buildMachine(){ Mk m(mach); V S={.42f,.52f,.72f},D={.30f,.36f,.50f},W={1,.62f,.30f}; float z0=-6.2f,z1=-3.0f;
  m.box({-6.6f,0,z0},{6.6f,3.9f,z1},900,S,1.f,0); for(int i=1;i<13;i++){ float x=-6.6f+i*1.015f; m.line({x,0,z1},{x,3.9f,z1},900,D,.9f); m.line({x,0,z0},{x,3.9f,z0},700,D,.7f); m.line({x,3.9f,z0},{x,3.9f,z1},700,D,.8f);} for(int j=1;j<4;j++) m.line({-6.6f,j*.98f,z1},{6.6f,j*.98f,z1},5200,D,.7f);
  for(int i=0;i<13;i++) for(int j=0;j<4;j++){ float x=-6.6f+i*1.015f,y=j*.98f; if(m.g.f()<.42f) for(int k=0;k<9;k++) m.line({x+.12f,y+.1f+k*.088f,z1},{x+.9f,y+.1f+k*.088f,z1},150,D,.7f); }
  // source vessel, collector, droplet generator, laser train
  m.sph(SRC,1.15f,26000,S,.8f); for(int k=0;k<8;k++){ float a=k*PI2/8; m.ring(SRC+V{cosf(a)*1.1f,sinf(a)*1.1f*.7f,.45f},{cosf(a),sinf(a)*.7f,.5f},.2f,1200,S,1.2f);} V ax=nrm({.88f,.45f,0}); for(int i=0;i<30000;i++){ V d=m.g.dir(); if(dot(d,ax)>-.35f) {i--;continue;} m.pt(SRC+ax*.3f+d*.92f,W,1.f);} m.tube(SRC+V{0,.7f,0},SRC+V{0,1.9f,0},.09f,14,500,S,1.4f); m.tube(SRC-ax*3.2f,SRC-ax*1.f,.2f,18,700,RED,1.1f); m.tube({-6.6f,.25f,-5.7f},{-1.f,.25f,-5.7f},.22f,40,500,S,.9f);
  for(int k=0;k<5;k++) m.box({-6.3f+k*1.1f,.0f,-5.95f},{-5.45f+k*1.1f,.85f,-5.2f},900,S,.9f,900);
  // light path and mirrors
  V p[14]={SRC,SRC-ax*.62f,{-2.2f,2.35f,-4.6f},{-1.2f,2.0f,-4.6f},{-1.7f,3.0f,-4.6f},{-.6f,2.75f,-4.6f},{.55f,3.55f,-4.6f},{1.2f,2.85f,-4.6f},{.35f,2.5f,-4.6f},{1.25f,2.15f,-4.6f},{.3f,1.8f,-4.6f},{1.3f,1.4f,-4.6f},{.55f,1.08f,-4.6f},{.95f,.62f,-4.6f}}; float r[14]={0,0,0,.24f,.3f,.27f,0,.25f,.24f,.27f,.29f,.33f,.4f,0};
  for(int i=0;i<14;i++) lightPath.push_back(p[i]); for(int i=3;i<13;i++) if(r[i]>0){ V n=nrm(nrm(p[i-1]-p[i])+nrm(p[i+1]-p[i])); m.mir(p[i],n,r[i],5200,{.85f,.75f,1.f},1.7f); }
  m.tube({.8f,.95f,-4.6f},{.8f,3.25f,-4.6f},.86f,16,2400,S,.8f); m.tube({-1.4f,1.6f,-4.6f},{-1.4f,3.3f,-4.6f},.78f,10,1600,D,.8f);
  // reticle stage, wafer stage
  m.box({-.5f,3.6f,-5.3f},{1.7f,3.78f,-3.9f},1600,S,1.2f,2600); m.box({-1.2f,3.5f,-5.35f},{2.5f,3.58f,-5.2f},1200,S,1,0); m.box({-1.2f,3.5f,-4.0f},{2.5f,3.58f,-3.85f},1200,S,1,0); m.box({-.9f,.05f,-5.7f},{3.4f,.42f,-3.5f},1400,S,1.f,1500);
  for(int k=0;k<2;k++){ V c={.95f+k*1.45f,.58f,-4.6f}; m.box(c+V{-.32f,-.12f,-.32f},c+V{.32f,-.02f,.32f},2200,S,1.3f,3000); for(int i=0;i<16000;i++){ float a=m.g.f()*PI2,q=sqrtf(m.g.f())*.15f*1.35f; V q2=c+V{q*cosf(a),0,q*sinf(a)}; float h=hs1(floorf(q2.x*32)*13+floorf(q2.z*32)*7); m.pt(q2,mix(V{.4f,.8f,1},V{1,.5f,.9f},h),1.2f);} }
  // wafer handler, cabinets, hoses
  for(int k=0;k<3;k++) m.box({3.9f+k*.85f,.9f,-3.9f},{4.55f+k*.85f,1.5f,-3.2f},1500,S,1.1f,900); m.tube({4.4f,.0f,-4.9f},{4.4f,1.2f,-4.9f},.12f,10,500,S,1.2f); m.line({4.4f,1.2f,-4.9f},{3.7f,1.35f,-4.6f},900,W,1.8f); m.line({3.7f,1.35f,-4.6f},{2.9f,1.2f,-4.6f},900,W,1.8f);
  for(int k=0;k<4;k++) m.box({3.7f+k*.7f,0,-6.1f},{4.35f+k*.7f,2.4f,-5.4f},900,D,1,600); for(int i=0;i<220;i++){ V a={m.g.r(-6.4f,6.4f),m.g.r(2.9f,3.85f),m.g.r(z0,z1)},b={m.g.r(-6.4f,6.4f),m.g.r(.3f,3.6f),m.g.r(z0,z1)}; m.hose(a,b,m.g.r(-.6f,.5f),1300,m.g.f()<.12f?W:D,.75f); }
  for(int i=0;i<150;i++){ V a={m.g.r(-6.5f,6.5f),m.g.r(.2f,3.8f),z1+.02f}; m.sph(a,.018f,60,m.g.f()<.5f?V{.3f,1,.6f}:W,2.4f); } }
static V pathAt(float u){ int i=(int)cl(floorf(u),0,12); return mix(lightPath[i],lightPath[i+1],u-i); }
static void machineLight(Film&f,float t,float a0,float a1,V o0,V o1,float k,int n=26000){ Rng g(77); for(int i=0;i<n;i++){ float u=g.f()*13,s=u+t*2.2f; s=fmodf(s,13.f); float br=powf(.72f,max(0.f,s-1)); V p=pathAt(s)+g.dir()*(.03f+.05f*fabsf(sinf(s*3.14159f))); f.glow(p*a0+o0,p*a1+o1,VIO.x,VIO.y,VIO.z,k*(.25f+br)*6); } }

#include "solid.h"
#include "shots.h"
int main(int c,char**v){ // film W H t0 t1 fps [hud]
  TS=new std::map<string,float>; TE=new std::map<string,float>; { FILE*h=fopen("timeline.txt","r"); char k[32]; float a,b; while(fscanf(h,"%31s %f %f",k,&a,&b)==3){ (*TS)[k]=a;(*TE)[k]=b; } fclose(h); }
  if(c>1&&string(v[1])=="hud"){ for(float t=0;t<T("end");t+=.0417f) printf("%.3f %.6g\n",t,HL(t)); return 0; }
  int W=atoi(v[1]),H=atoi(v[2]); int f0=atoi(v[3]),f1=atoi(v[4]),st=c>5?atoi(v[5]):1; Film f; f.init(W,H); loadPerson(); buildAll(); f.rt.init(); buildSolids(f.rt); vector<uint8_t> o;
  for(int i=f0;i<f1;i+=st){ double q9=f.rt.now(); float t=i/24.f; f.begin(i*7919+13); f.mode=0; shot(f,t,t+1/48.f); f.depth(); f.back={0,0,0}; f.fadeK=1; f.mode=1; shot(f,t,t+1/48.f); f.solids(); f.finish(o); fwrite(o.data(),1,o.size(),stdout); if(getenv("FTIME")) fprintf(stderr,"FT %d %.2f\n",i,f.rt.now()-q9); } return 0; }
