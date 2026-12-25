// Quasi-static cloth: position-based dynamics around the skinned body. Writes local-frame offsets per clip.
#include <cstdio>
#include <cmath>
#include <vector>
#include <string>
#include <map>
#include <algorithm>
#include <set>
#include <cstring>
using std::vector; using std::string; using std::max; using std::min;
struct V{ float x,y,z; };
static inline V operator+(V a,V b){return{a.x+b.x,a.y+b.y,a.z+b.z};} static inline V operator-(V a,V b){return{a.x-b.x,a.y-b.y,a.z-b.z};} static inline V operator*(V a,float k){return{a.x*k,a.y*k,a.z*k};}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static inline V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};} static inline float len(V a){return sqrtf(dot(a,a));} static inline V nrm(V a){float l=len(a);return l>1e-12f?a*(1/l):V{0,1,0};} static inline V mix(V a,V b,float t){return a+(b-a)*t;} static inline float mix(float a,float b,float t){return a+(b-a)*t;}
static inline float cl(float x,float a=0,float b=1){return x<a?a:x>b?b:x;} static inline float ss(float a,float b,float x){float t=cl((x-a)/(b-a));return t*t*(3-2*t);} static const float PI2=6.2831853f;
struct Xf{ V X={1,0,0},Y={0,1,0},Z={0,0,1},O={0,0,0}; V pt(V a)const{return X*a.x+Y*a.y+Z*a.z+O;} V vc(V a)const{return X*a.x+Y*a.y+Z*a.z;} Xf operator*(const Xf&b)const{ return {vc(b.X),vc(b.Y),vc(b.Z),pt(b.O)}; } };
#include "../pose.h"
struct C{ int a,b; float l,k; };
int main(int argc,char**argv){ loadHuman("human.bin"); string which=argv[1]; int pi=atoi(argv[2]); Part&P=HU.P[pi]; int n=P.n; vector<V> n0; vnorm(P.p,P.t,n0);
  vector<C> cs; { std::map<std::pair<int,int>,vector<int>> ed; for(size_t i=0;i<P.t.size();i+=3) for(int k=0;k<3;k++){ int a=P.t[i+k],b=P.t[i+(k+1)%3],c=P.t[i+(k+2)%3]; ed[{min(a,b),max(a,b)}].push_back(c); }
    for(auto&e:ed){ float s=(P.lim[e.first.first].y+P.lim[e.first.second].y)*.5f; float l=len(P.p[e.first.first]-P.p[e.first.second]); cs.push_back({e.first.first,e.first.second,l*s,.9f}); if(e.second.size()==2){ float l2=len(P.p[e.second[0]]-P.p[e.second[1]]); cs.push_back({e.second[0],e.second[1],l2*(s*.5f+.5f),.16f}); } } }
  // wider bending springs across two rings keep the folds broad
  { vector<vector<int>> A(n); for(auto&c:cs) if(c.k>.5f){A[c.a].push_back(c.b);A[c.b].push_back(c.a);} for(int i=0;i<n;i++){ std::set<int> r2; for(int j:A[i]) for(int k:A[j]) r2.insert(k); int cnt=0; for(int k:r2) if(k>i&&(k*7+i)%3==0){ float l=len(P.p[i]-P.p[k]); cs.push_back({i,k,l*1.01f,.075f}); if(++cnt>3) break; } } }
  auto pose=[&](float u,int f)->PoseP{ PoseP q; q.t=0; if(which=="idle") q.t=u*8; else if(which=="up") q.look=u; else if(which=="down") q.look=-u; else if(which=="hold") q.hold=u; else if(which=="shield") q.shield=u; else if(which=="reach") q.reach=u; else if(which=="walk"){ q.walk=1; q.ph=u; } return q; };
  int N=which=="idle"?48:which=="walk"?24:12, sub=which=="walk"?6:7, hold=which=="idle"?2:which=="walk"?2:3; bool loop=which=="idle"||which=="walk"; vector<V> x(n),v(n,V{0,0,0}),px(n),a(n),nn(n),a0; vector<Xf> G,M(n); for(int i=0;i<n;i++) x[i]=P.p[i]; 
  auto rest=[&](float k,PoseP q){ skeleton(q,G); for(int i=0;i<n;i++){ Xf m=bl_(G,P,i); M[i]=m; a[i]=mix(P.p[i]+V{0,0,.062f},m.pt(P.p[i]),k); nn[i]=nrm(m.vc(n0[i])); } };
  float dt=1/24.f/sub; V gr={0,-5.8f,0};
  auto step=[&](){ for(int s=0;s<sub;s++){ for(int i=0;i<n;i++){ v[i]=(v[i]+gr*dt)*.985f; float vl=len(v[i]); if(vl>1.2f) v[i]=v[i]*(1.2f/vl); px[i]=x[i]; x[i]=x[i]+v[i]*dt; }
      for(int it=0;it<7;it++){ for(auto&c:cs){ V d=x[c.b]-x[c.a]; float l=len(d); if(l<1e-9f) continue; float e=(l-c.l)/l*c.k*.5f; if(c.k>.5f&&l<c.l) e*=.55f; V w=d*e; x[c.a]=x[c.a]+w; x[c.b]=x[c.b]-w; }
        for(int i=0;i<n;i++){ V d=x[i]-a[i]; float mx=P.lim[i].x,b=P.lim[i].z; float l=len(d); if(l>mx) d=d*(mx/l); float q=dot(d,nn[i]); if(q<-b) d=d+nn[i]*(-b-q); x[i]=a[i]+d; } }
      for(int i=0;i<n;i++) v[i]=(x[i]-px[i])*(1/dt)*.96f; } };
  // tiny irregularity so folds do not come out symmetric
  for(int i=0;i<n;i++){ float r=sinf(P.p[i].x*61+P.p[i].y*47)*sinf(P.p[i].y*83-P.p[i].z*71+P.p[i].x*23); x[i]=P.p[i]+V{0,0,.062f}+n0[i]*(r*.004f); }
  vector<V> prev; auto to=[&](float u,float k,float mv){ prev=a; rest(k,pose(u,0)); if(prev.size()&&mv>0) for(int i=0;i<n;i++) x[i]=x[i]+(a[i]-prev[i])*mv; };
  { rest(0,pose(0,0)); for(int f=0;f<24;f++){ to(0,ss(0,23,f),.98f); step(); } for(int f=0;f<44;f++) step(); }
  vector<short> out; auto rec=[&](){ for(int i=0;i<n;i++){ V d=x[i]-a[i]; const Xf&m=M[i]; V l={dot(d,m.X)/max(1e-6f,dot(m.X,m.X)),dot(d,m.Y)/max(1e-6f,dot(m.Y,m.Y)),dot(d,m.Z)/max(1e-6f,dot(m.Z,m.Z))}; for(float c:{l.x,l.y,l.z}) out.push_back((short)(cl(c,-.04f,.04f)/.04f*32000)); } };
  for(int pass=0;pass<(loop?2:1);pass++) for(int f=0;f<N;f++){ to(loop?(float)f/N:(float)f/(N-1),1,.97f); for(int h=0;h<hold;h++) step(); if(pass==(loop?1:0)) rec(); }
  FILE*o=fopen(("clip_"+which+"_"+argv[2]+".bin").c_str(),"wb"); int h[2]={N,n}; fwrite(h,4,2,o); fwrite(out.data(),2,out.size(),o); fclose(o); float m=0,mx=0; for(int i=0;i<n;i++){ float l=len(x[i]-a[i]); m+=l; mx=max(mx,l); } printf("%s part %d n %d cons %zu mean offset %.4f max %.4f\n",which.c_str(),pi,n,cs.size(),m/n,mx); }
