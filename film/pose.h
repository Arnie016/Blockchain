// The person: skeleton, poses, cloth offsets. Units: body height = 1, y up, facing +z, left = +x.
#pragma once
struct Part{ int n,nt,mat; bool sim; vector<V> p,rest,n0; vector<unsigned> t; vector<int> bi; vector<float> bw; vector<V> lim; vector<V> mo[3]; };
struct Human{ int nb=0; vector<int> par; vector<V> J; vector<Part> P; std::map<string,int> id; };
static Human HU; static bool loadHuman(const char*f){ FILE*h=fopen(f,"rb"); if(!h) return false; int a[3]; auto rd_=[&](void*p,size_t s){ if(fread(p,1,s,h)!=s) fprintf(stderr,"short read\n"); }; rd_(a,12); HU.nb=a[1]; HU.par.resize(a[1]); rd_(HU.par.data(),4*a[1]); HU.J.resize(a[1]); rd_(HU.J.data(),12*a[1]); for(int k=0;k<a[0];k++){ int q[5]; rd_(q,20); Part p; p.n=q[0];p.nt=q[1];p.mat=q[2];p.sim=q[3]; p.p.resize(q[0]);p.rest.resize(q[0]);p.t.resize(3*q[1]);p.bi.resize(4*q[0]);p.bw.resize(4*q[0]); rd_(p.p.data(),12*q[0]);rd_(p.rest.data(),12*q[0]);rd_(p.t.data(),12*q[1]);rd_(p.bi.data(),16*q[0]);rd_(p.bw.data(),16*q[0]); if(p.sim){ p.lim.resize(q[0]); rd_(p.lim.data(),12*q[0]); } for(int m=0;m<q[4];m++){ p.mo[m].resize(q[0]); rd_(p.mo[m].data(),12*q[0]); } HU.P.push_back(p); } fclose(h);
  const char*nm[]={"Root","pelvis","spine_01","spine_02","spine_03","neck_01","head"}; (void)nm; FILE*j=fopen("human/bones.json","r"); if(!j) j=fopen("bones.json","r"); if(!j) return false; string s; char b[4096]; size_t r; while((r=fread(b,1,4096,j))>0) s.append(b,r); fclose(j); int n=0; size_t i=0; while((i=s.find('"',i))!=string::npos){ size_t e=s.find('"',i+1); HU.id[s.substr(i+1,e-i-1)]=n++; i=e+1; } return true; }
struct PoseP{ float t=0, look=0, turn=0, hold=0, shield=0, reach=0, walk=0, ph=0, lean=0, gx=0, gy=0, blink=0, smile=0, wide=0, idle=1; };   // look: +1 up, -1 down. ph: walk phase 0..1
static V rotv(V v,V a,float w){ float c=cosf(w),s=sinf(w); return v*c+cross(a,v)*s+a*(dot(a,v)*(1-c)); }
static Xf rotx(V a,float w){ a=nrm(a); return {rotv({1,0,0},a,w),rotv({0,1,0},a,w),rotv({0,0,1},a,w),{0,0,0}}; }
static Xf swing(V a,V b){ a=nrm(a);b=nrm(b); V c=cross(a,b); float s=len(c),d=dot(a,b); if(s<1e-6f) return {}; return rotx(c,atan2f(s,d)); }
static Xf rt_(const Xf&a){ return {V{a.X.x,a.Y.x,a.Z.x},V{a.X.y,a.Y.y,a.Z.y},V{a.X.z,a.Y.z,a.Z.z},{0,0,0}}; }
static Xf ro_(Xf a){ a.O={0,0,0}; return a; }
static void skeleton(const PoseP&q,vector<Xf>&G){ int nb=HU.nb; G.assign(nb,Xf{}); static std::map<string,int>&I=HU.id; auto&J=HU.J; float t=q.t*PI2/8, br=sinf(t*2)*q.idle, sw=sinf(t)*q.idle;
  float wk=q.walk, a=q.ph*PI2; V pel={sw*.006f+wk*sinf(a)*.012f, -.004f*wk-.010f*wk*cosf(2*a)-.0015f*fabsf(sw), 0}; pel.z+=.014f*q.shield*-1.f;
  auto at=[&](int b,const Xf&R){ int p=HU.par[b]; Xf L=R; L.O=J[b]-R.vc(J[b]); G[b]=p<0?L:G[p]*L; };
  auto dir=[&](int b,int c,V tg,float tw=0){ int p=HU.par[b]; Xf Rp=ro_(G[p]); V r=nrm(J[c]-J[b]); Xf S=swing(Rp.vc(r),tg); if(tw!=0) S=rotx(tg,tw)*S; at(b,rt_(Rp)*(S*Rp)); };
  const V X={1,0,0},Y={0,1,0},Z={0,0,1}; float D=.0174533f;
  float up=max(0.f,q.look),dn=max(0.f,-q.look); vector<Xf> loc(nb);
  float pitch[4]={0,0,0,0}; pitch[0]=(-.6f*br*.4f+q.lean*4-q.shield*5-up*3)*D; pitch[1]=(-.9f*br-up*4-q.shield*3+dn*3)*D; pitch[2]=(dn*9-up*9+.4f*br)*D; pitch[3]=(dn*20-up*21-q.shield*-12+sinf(t+1.f)*1.3f*q.idle)*D;
  float yaw=q.turn; float wy=wk*sinf(a)*5*D;
  for(int b=0;b<nb;b++){ const string*nm=nullptr; for(auto&k:I) if(k.second==b){ nm=&k.first; break; } const string&s=*nm; int p=HU.par[b];
    auto id=[&](const char*c){ return I[string(c)]; }; bool L=s.size()>2&&s.substr(s.size()-2)=="_l"; float sg=L?1.f:-1.f; string base=(L||(s.size()>2&&s.substr(s.size()-2)=="_r"))?s.substr(0,s.size()-2):s; string sf=L?"_l":"_r"; auto I2=[&](const char*c){ return I[string(c)+sf]; };
    if(p<0){ at(b,Xf{}); G[b].O=G[b].O+pel; }
    else if(s=="pelvis") at(b,rotx(Y,wy)*rotx(Z,sw*1.1f*D+wk*sinf(a)*2.0f*D));
    else if(s=="spine_01") at(b,rotx(X,pitch[0])*rotx(Z,-sw*1.0f*D));
    else if(s=="spine_02") at(b,rotx(X,pitch[1]*.5f)*rotx(Y,yaw*.12f-wy*.8f));
    else if(s=="spine_03") at(b,rotx(X,pitch[1])*rotx(Y,yaw*.13f-wy*.9f)*rotx(Z,-sw*.7f*D));
    else if(s=="neck_01") at(b,rotx(X,pitch[2]+1.5f*D)*rotx(Y,yaw*.25f+sinf(t+.6f)*1.2f*D*q.idle));
    else if(s=="head") at(b,rotx(Y,yaw*.50f+(sinf(t+2.1f)*2.0f+sinf(2*t+.4f)*.9f)*D*q.idle)*rotx(X,pitch[3])*rotx(Z,sinf(t+.9f)*1.1f*D*q.idle-q.shield*7*D));
    else if(base=="clavicle"){ bool R=!L; float lift=(.9f*br+(R?q.shield*9+q.reach*4:q.shield*2))*D; at(b,rotx(Z,sg*lift)); }
    else if(base=="upperarm"){ V u={.17f*sg,-.975f,-.05f+.02f*br}; u.z+=wk*sinf(a+(L?0:3.14159f))*.26f; if(!L){ u=nrm(u); u=nrm(mix(u,V{-.30f,-.86f,.40f},q.hold)); u=nrm(mix(u,V{-.42f,.10f,.90f},q.shield)); u=nrm(mix(u,V{-.20f,-.28f,.94f},q.reach)); } dir(b,I2("lowerarm"),nrm(u),sg*(.25f+(L?0:q.shield*-.5f))); }
    else if(base=="lowerarm"){ V u={-.03f*sg,-.955f,.27f}; u.z+=wk*sinf(a+(L?0:3.14159f))*.22f; if(!L){ u=nrm(u); u=nrm(mix(u,V{.42f,.12f,.90f},q.hold)); u=nrm(mix(u,V{.80f,.58f,.10f},q.shield)); u=nrm(mix(u,V{.10f,.16f,.98f},q.reach)); } dir(b,I2("hand"),nrm(u),L?0:-1.5f*q.hold+.4f*q.shield); }
    else if(base=="hand"){ Xf R=rotx(Z,-sg*4*D); if(!L){ R=R*rotx(X,-(q.reach*38)*D); } at(b,R); }
    else if(base=="thigh"){ V hip=G[p].pt(J[b]); int kn=I2("calf"),an=I2("foot"); V ak=J[an]; ak.x+=sg*-.036f; float w=fmodf(q.ph+(L?0:.5f),1.f); float sl=.115f; V f=ak; if(w<.6f) f.z+=mix(sl,-sl,w/.6f); else { float u=(w-.6f)/.4f; f.z+=mix(-sl,sl,ss(0,1,u)); f.y+=.055f*sinf(u*3.14159f); } ak=mix(ak,f,wk); ak.z+=(L?.020f:-.016f)*(1-wk); V d=ak-hip; float l1=len(J[kn]-J[b]),l2=len(J[an]-J[kn]),ds=min(len(d),(l1+l2)*.9995f); d=nrm(d); float ca=(l1*l1+ds*ds-l2*l2)/(2*l1*ds),sa=sqrtf(max(0.f,1-ca*ca)); V h={sg*.14f,0,1}; h=nrm(h-d*dot(h,d)); V k=hip+d*(l1*ca)+h*(l1*sa); dir(b,kn,nrm(k-hip),sg*.08f); }
    else if(base=="calf"){ V hip=G[p].pt(J[b]); (void)hip; V ak=J[I2("foot")]; ak.x+=sg*-.036f; float w=fmodf(q.ph+(L?0:.5f),1.f); float sl=.115f; V f=ak; if(w<.6f) f.z+=mix(sl,-sl,w/.6f); else { float u=(w-.6f)/.4f; f.z+=mix(-sl,sl,ss(0,1,u)); f.y+=.055f*sinf(u*3.14159f); } ak=mix(ak,f,wk); ak.z+=(L?.020f:-.016f)*(1-wk); dir(b,I2("foot"),nrm(ak-G[p].pt(J[b]))); }
    else if(base=="foot"){ float w=fmodf(q.ph+(L?0:.5f),1.f); float pt=w<.1f?-14*(1-w/.1f):w<.42f?0:w<.6f?26*(w-.42f)/.18f:w<.8f?26-30*(w-.6f)/.2f:mix(-4.f,-14.f,(w-.8f)/.2f); Xf R=rotx(Y,sg*.05f)*rotx(X,pt*D*wk); at(b,rt_(ro_(G[p]))*R); }
    else if(base.size()>3&&(base.substr(base.size()-3,2)=="_0")&&base[0]!='s'&&base[0]!='n'){ int hd=I2("hand"); V ix=nrm(J[I2("index_01")]-J[hd]),pk=nrm(J[I2("pinky_01")]-J[hd]); V pn=nrm(cross(ix,pk))*sg; int m=I2("middle_01"); V fd=nrm(J[m]-J[hd]); V ax=nrm(cross(fd,pn)); float c=base[0]=='t'?6:(base.back()=='1'?14:20)+(base[0]=='p'?6:base[0]=='r'?3:0); if(!L) c=mix(mix(mix(c,base[0]=='t'?2:10.f,q.hold),9.f,q.shield),4.f,q.reach); at(b,rotx(ax,c*D)); }
    else at(b,Xf{}); }
  for(auto&g:G) g.O.z+=.062f; }
static inline Xf bl_(const vector<Xf>&G,const Part&P,int i){ Xf r={{0,0,0},{0,0,0},{0,0,0},{0,0,0}}; for(int k=0;k<4;k++){ float w=P.bw[4*i+k]; if(w<.004f) continue; const Xf&g=G[P.bi[4*i+k]]; r.X=r.X+g.X*w;r.Y=r.Y+g.Y*w;r.Z=r.Z+g.Z*w;r.O=r.O+g.O*w; } return r; }
static void vnorm(const vector<V>&p,const vector<unsigned>&t,vector<V>&n){ n.assign(p.size(),V{0,0,0}); for(size_t i=0;i<t.size();i+=3){ V a=p[t[i]],c=cross(p[t[i+1]]-a,p[t[i+2]]-a); for(int k=0;k<3;k++) n[t[i+k]]=n[t[i+k]]+c; } for(auto&v:n) v=nrm(v); }
