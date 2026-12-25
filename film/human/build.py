# Builds the person: an average human body (MakeHuman CC0 data) dressed in a cleanroom suit. Run with Blender's python.
import json,gzip,sys,math,numpy as np,bpy,bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
D=sys.argv[-1]+'/'
V=[];g=None;F={}
for l in open(D+'3dobjs/base.obj'):
    if l[:2]=='v ': V.append(list(map(float,l.split()[1:4])))
    elif l[:2]=='g ': g=l.split()[1]
    elif l[:2]=='f ': F.setdefault(g,[]).append([int(a.split('/')[0])-1 for a in l.split()[1:]])
V=np.array(V)
def tgt(p,w):
    for l in gzip.open(D+'targets/'+p+'.target.gz','rt'):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); V[int(a[0])]+=w*np.array(list(map(float,a[1:4])))
for s,ws in (('female',.5),('male',.5)):
    for r in ('african','asian','caucasian'): tgt(f'macrodetails/{r}-{s}-young',ws/3)
    tgt(f'macrodetails/universal-{s}-young-averagemuscle-averageweight',ws)
vg=json.load(open(D+'mesh_metadata/basemesh_vertex_groups.json')); rig=json.load(open(D+'rigs/standard/rig.game_engine.json')); W0=json.load(open(D+'rigs/standard/weights.game_engine.json')); W0=W0.get('weights',W0)
body=np.array(sorted({i for f in F['body'] for i in f})); lo=V[body,1].min(); hi=V[body,1].max(); k=.985/(hi-lo); V=(V-[0,lo,0])*k; V[:,1]+=.011; cz=V[body,2].mean(); V[:,2]-=cz
names=[]
UNITS=[['eyeBlinkLeft','eyeBlinkRight'],['cheekSquintLeft','cheekSquintRight','eyeSquintLeft','eyeSquintRight'],['eyeWideLeft','eyeWideRight','browInnerUp']]
def add(n):
    if n in names: return
    p=rig[n]['parent']
    if p: add(p)
    names.append(n)
for n in rig: add(n)
def cube(n):
    r=vg[n]; ids=[i for a,b in r for i in range(a,b+1)] if isinstance(r[0],(list,tuple)) else r; return V[ids].mean(0)
def headpos(n):
    h=rig[n]['head']
    if h['strategy']=='CUBE' or 'cube_name' in h: return cube(h['cube_name'])
    if 'vertex_indices' in h: return V[h['vertex_indices']].mean(0)
    return V[h['vertex_index']]
J=np.array([headpos(n) for n in names]); P=np.array([names.index(rig[n]['parent']) if rig[n]['parent'] else -1 for n in names]); NB=len(names)
W=np.zeros((len(V),NB),np.float32)
for n,l in W0.items():
    if n in names:
        for i,w in l: W[int(i),names.index(n)]=w
s=W.sum(1); W[s>0]/=s[s>0][:,None]
for n in ('head','neck_01','spine_03','upperarm_l','lowerarm_l','hand_l','thigh_l','calf_l','foot_l','pelvis'): print(n,J[names.index(n)].round(3))
bF=[f for f in F['body']]; bset=set(body.tolist())
def tri(f): return [[a[0],a[i],a[i+1]] for a in f for i in range(1,len(a)-1)]
bvh=BVHTree.FromPolygons([Vector(v) for v in V],tri(bF)); kd=KDTree(len(body)); [kd.insert(V[i],int(i)) for i in body]; kd.balance()
hb=names.index('head')
def wts(P_,skip=()):
    out=np.zeros((len(P_),NB),np.float32)
    for a,p in enumerate(P_):
        for co,i,d in kd.find_n(p,6): out[a]+=W[i]/(d+.004)
    for b in skip: out[:,b]=0
    return out/out.sum(1)[:,None]
def newmesh(v,f):
    m=bpy.data.meshes.new('m'); m.from_pydata([tuple(map(float,a)) for a in v],[],[list(map(int,a)) for a in f]); m.update(); o=bpy.data.objects.new('o',m); bpy.context.collection.objects.link(o); return o
def ev(o):
    m=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v=np.array([a.co[:] for a in m.vertices]); f=[list(p.vertices) for p in m.polygons]; return v,f
def mod(o,t,**k):
    m=o.modifiers.new(t,t); [setattr(m,a,b) for a,b in k.items()]; return m
def sub(v,f,n):
    o=newmesh(v,f); mod(o,'SUBSURF',levels=n,render_levels=n); return ev(o)
def comp(v,f):
    u=sorted({i for a in f for i in a}); r={i:k for k,i in enumerate(u)}; return v[u],[[r[i] for i in a] for a in f],u
def smooth(v,f,n,lam=.5,keep=None):
    A=[set() for _ in v]
    for a in f:
        for i in range(len(a)): A[a[i]].add(a[i-1]); A[a[i-1]].add(a[i])
    I=np.concatenate([[i]*len(a) for i,a in enumerate(A)]); K=np.concatenate([list(a) for a in A]).astype(int); c=np.bincount(I,minlength=len(v)); v=v.copy()
    for _ in range(n):
        m=np.stack([np.bincount(I,v[K,d],minlength=len(v)) for d in range(3)],1)/c[:,None]; q=v+(m-v)*lam
        if keep is not None: q[keep]=v[keep]
        v=q
    return v
def normals(v,f):
    t=np.array(tri(f)); n=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); N=np.zeros_like(v)
    for k in range(3): np.add.at(N,t[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1),1e-12)[:,None]
G=[]   # name, V rest, tris, material, W, anchor(offset pos), limit, sim
def out(name,v,f,mat,w,maxd=None,back=None,stretch=1.0,rest=None,mo=()):
    G.append(dict(name=name,mo=mo,V=v,T=np.array(tri(f) if len(f[0])!=3 or True else f),mat=mat,W=w,maxd=maxd,back=back,stretch=stretch,rest=v if rest is None else rest))
# ---- coverall, from the tights that ship with the body
v,f,_=comp(V,F['helper-tights']); v,f=sub(v,f,2); wr=J[names.index('hand_l')]; ank=J[names.index('foot_l')][1]
v=smooth(v,f,14); n=normals(v,f); 
y=v[:,1]; ax=np.abs(v[:,0]); arm=np.clip((ax-.115)/.05,0,1)*(y>.55); leg=np.clip((.50-y)/.08,0,1)
off=.0125*(1-arm)*(1-leg)+.0105*arm+.0100*leg; off*=np.where(y>.80,np.clip(1-(y-.80)/.05,.35,1),1); cuff=np.clip((ax-(wr[0]-.030))/.02,0,1)*(y>.4); off=off*(1-cuff)+.0042*cuff
sv=smooth(v+n*off[:,None],f,4); w=wts(v)
md=.020*(1-arm)+.015*arm+.004*leg; md=md*(1-cuff)+.003*cuff; md=np.where(y<.075,.002,md); md=np.where(y>.83,.002,md)
out('suit',sv,f,1,w,md,off*.62,1.075)
print('suit',len(sv),'wrist',wr,'ankle',ank)
# ---- overboots
sel=[a for a in f if all(v[i,1]<.205 for i in a)]; bv,bf,u=comp(v,sel); bn=normals(bv,bf); by=bv[:,1]; bo=.0050+.0095*np.clip((by-.045)/.05,0,1)+.0015*np.clip((by-.12)/.06,0,1); bo=np.where(by>.190,.0150,bo); q=smooth(bv+bn*bo[:,None],bf,3); foot=by<.05
q[:,1]=np.maximum(q[:,1],.0); q[by<.022,1]=np.minimum(q[by<.022,1],.004)*.3
bm=np.where(by>.19,.0015,np.where(by<.055,.0015,.012)); out('boot',q,bf,1,wts(bv),bm,bo*.8,1.09)
for s in (1,-1):   # soles
    p=q[(by<.05)&(bv[:,0]*s>0)][:,[0,2]]; c=p.mean(0); a=np.arctan2(p[:,1]-c[1],p[:,0]-c[0]); r=np.hypot(p[:,0]-c[0],p[:,1]-c[1]); th=np.linspace(-math.pi,math.pi,64,endpoint=False); R=np.array([max((r*np.cos(a-t)).max(),.01) for t in th]); # support function -> convex outline
    pts=[]
    for i,t in enumerate(th):
        d=(R[(i+1)%64]-R[i-1])/(2*(th[1]-th[0])); pts.append([c[0]+R[i]*math.cos(t)-d*math.sin(t),c[1]+R[i]*math.sin(t)+d*math.cos(t)])
    pts=np.array(pts); sv2=[];sf=[]
    for yy,sc in ((.0,.985),(.002,1.012),(.0085,1.012),(.0105,.99)): sv2+= [[c[0]+(a-c[0])*sc,yy,c[1]+(b-c[1])*sc] for a,b in pts]
    for r_ in range(3):
        for i in range(64): j=(i+1)%64; sf.append([r_*64+i,r_*64+j,(r_+1)*64+j,(r_+1)*64+i][::-1])
    sv2+= [[c[0],0,c[1]],[c[0],.0105,c[1]]]; sf+=[[256,i,(i+1)%64] for i in range(64)]+[[257,192+(i+1)%64,192+i] for i in range(64)]
    sv2=np.array(sv2); sw=np.zeros((len(sv2),NB),np.float32); sw[:,names.index('foot_l' if s>0 else 'foot_r')]=1; out('sole',sv2,sf,7,sw)
# ---- gloves
for s in (1,-1):
    hs=[a for a in bF if all(V[i,0]*s>wr[0]-.034 for i in a)]; hv,hf,u=comp(V,hs); hv,hf=sub(hv,hf,1); hn=normals(hv,hf); hx=np.abs(hv[:,0]); cu=np.clip((wr[0]-.004-hx)/.02,0,1); gv=smooth(hv+hn*(.0016+.0072*cu)[:,None],hf,2); out('glove',gv,hf,6,wts(hv))
# ---- head skin
nk=J[names.index('neck_01')][1]; ny_=max((V[i] for i in body if V[i,1]>nk),key=lambda p:p[2])[1]; hs=[a for a in bF if all(V[i,1]>ny_-.004 and abs(V[i,0])<.052 and V[i,2]>-.055 for i in a)]; h0,f0,u=comp(V,hs); hv,hf=sub(h0,f0,2)
def unit(ns):
    d=np.zeros_like(V)
    for n_ in ns:
        for l in open(D+'../faceunits01/targets/faceunits/'+n_+'.target'):
            if l[0]=='#' or not l.strip(): continue
            a=l.split(); d[int(a[0])]+=np.array(list(map(float,a[1:4])))
    return d*k
MO=[]
for ns in UNITS:
    d=unit(ns); a_,_=sub(h0+d[u],f0,2); MO.append(a_-hv); print(ns,np.abs(MO[-1]).max())
SK=hv; out('skin',hv,hf,2,wts(hv),mo=MO)
# ---- eyes
eyes=[]
for nme,s in (('helper-l-eye',1),('helper-r-eye',-1)):
    e=V[sorted({i for a in F[nme] for i in a})]; c=(e.max(0)+e.min(0))/2; r=(e.max(0)-e.min(0)).mean()/2; eyes.append((c,r)); nu,nv=72,48; ev_=[];ed=[];ef=[]
    for j in range(nv+1):
        th=math.pi*j/nv
        for i in range(nu):
            a=2*math.pi*i/nu; d=np.array([math.sin(th)*math.cos(a),math.sin(th)*math.sin(a),math.cos(th)]); b=max(0,(d[2]-.865)/.135); ev_.append(c+d*r*(1+.075*b*(2-b)*.9)); ed.append(d)
    for j in range(nv):
        for i in range(nu): ef.append([j*nu+i,(j+1)*nu+i,(j+1)*nu+(i+1)%nu,j*nu+(i+1)%nu])
    ew=np.zeros((len(ev_),NB),np.float32); ew[:,hb]=1; out('eye',np.array(ev_),ef,3,ew,rest=np.array(ed))
print('eyes',eyes)
ec=(eyes[0][0]+eyes[1][0])/2; er=eyes[0][1]
# ---- strands: lashes and brows
sv=[];sf=[];rng=np.random.default_rng(3)
def strand(a,b,c,r):
    b0=len(sv); 
    for i in range(6):
        t=i/5; p=(1-t)**2*a+2*t*(1-t)*b+t*t*c; d=2*(1-t)*(b-a)+2*t*(c-b); d/=np.linalg.norm(d)+1e-9; u=np.cross(d,[0,0,1.]); u/=np.linalg.norm(u)+1e-9; w_=np.cross(d,u); rr=r*(1-.85*t)
        for k_ in range(3): sv.append(p+(u*math.cos(k_*2.094)+w_*math.sin(k_*2.094))*rr)
    for i in range(5):
        for k_ in range(3): sf.append([b0+i*3+k_,b0+i*3+(k_+1)%3,b0+(i+1)*3+(k_+1)%3,b0+(i+1)*3+k_])
for side,(c,r) in zip('lr',eyes):
    for lid in (1,2):
        q=V[sorted({i for a in F[f'helper-{side}-eyelashes-{lid}'] for i in a})]; dist=np.linalg.norm(q-c,axis=1); md_=np.median(dist); root=q[dist<md_]; tip=q[dist>=md_]; root=root[np.argsort(root[:,0])]; tip=tip[np.argsort(tip[:,0])]; up=1 if q[:,1].mean()>c[1]-.0002 else -1
        N_=110 if up>0 else 60
        for i in range(N_):
            t=(i+rng.random())/N_; f_=lambda a:np.array([np.interp(t,np.linspace(0,1,len(a)),a[:,d]) for d in range(3)]); a=f_(root); b=f_(tip); b=a+(b-a)*(1.0 if up>0 else .6)*rng.uniform(.75,1.1); m_=(a+b)/2+np.array([0,-.0008*up,.0009]); strand(a,m_,b,.000075)
    s=1 if c[0]>0 else -1
    for i in range(1100):
        t=rng.random(); x=c[0]-s*.0135+s*.036*t; yb=c[1]+.0128+.0040*math.sin(min(1,t*1.35)*math.pi*.62)-(.0045*max(0,t-.62)/.38); yb+=np.clip(rng.normal(),-1.3,1.3)*.0013*(1-.65*t); h=bvh.ray_cast(Vector((x,yb,.4)),Vector((0,0,-1)))
        if h[0] is None: continue
        a=np.array(h[0]); nn=np.array(h[1]); nn=nn if nn[2]>0 else -nn; d=np.array([s*(.35+.75*t),.75-1.0*t,0]); d=d-nn*d.dot(nn); d/=np.linalg.norm(d); L=.0040*rng.uniform(.55,1.1); strand(a-nn*.0003,a+d*L*.5+nn*.0008,a+d*L+nn*.0005,.000062)
sv=np.array(sv); sw=np.zeros((len(sv),NB),np.float32); sw[:,hb]=1; ks=KDTree(len(SK)); [ks.insert(p,i) for i,p in enumerate(SK)]; ks.balance(); ni=np.array([ks.find(sv[i//18*18+1])[1] for i in range(len(sv))]); out('lash',sv,sf,25,sw,mo=[m_[ni] for m_ in MO])
# ---- hood: hull of the head joined to a hull that falls to the shoulders, voxel-fused and smoothed
def hull(p):
    b=bmesh.new(); [b.verts.new(tuple(map(float,a))) for a in p]; r=bmesh.ops.convex_hull(b,input=b.verts); bmesh.ops.delete(b,geom=[e for e in b.verts if not e.link_faces],context='VERTS'); b.verts.index_update(); v=np.array([a.co[:] for a in b.verts]); f=[[a.index for a in q.verts] for q in b.faces]; b.free(); return v,f
hd=V[body]; hd=hd[(hd[:,1]>nk+.045)&(np.abs(hd[:,0])<.09)]; hc=np.array([0,hd[:,1].mean(),hd[:,2].mean()]); h1,f1=hull(hc+(hd-hc)*1.065)
nb=V[body]; sh=J[names.index('upperarm_l')]; z0=J[names.index('neck_01')][2]; ring=lambda y_,rx,rz,zc:[[rx*math.cos(a),y_,zc+rz*math.sin(a)] for a in np.linspace(0,2*math.pi,40,endpoint=False)]
c2=np.array(ring(nk+.075,.047,.056,z0+.022)+ring(nk+.02,.056,.056,z0+.012)); h2,f2=hull(c2); c3=np.array(ring(nk+.03,.055,.055,z0+.012)+ring(nk-.012,.090,.060,z0+.004)+ring(nk-.035,.099,.069,z0+.004)); h3,f3=hull(c3)
hv=np.concatenate([h1,h2,h3]); hf=f1+[[i+len(h1) for i in a] for a in f2]+[[i+len(h1)+len(h2) for i in a] for a in f3]; o=newmesh(hv,hf); m=mod(o,'REMESH',mode='VOXEL'); m.voxel_size=.0042; hv,hf=ev(o); hv=smooth(hv,hf,16); 
top=eyes[0][0][1]; ex=eyes[0][0][0]; zf=hd[:,2].max(); yc=top-.012; print('face front',zf,'eye y',top,'neck',nk,'n hood',len(hv))
def inside(p): return (abs(p[0])/.0415)**2.6+((p[1]-yc)/(.0385 if p[1]>yc else .047))**2*1.0<1 and p[2]>hc[2]+.004
keep=[a for a in hf if not all(inside(hv[i]) for i in a) and min(hv[i,1] for i in a)>nk-.030]; hv,hf,u=comp(hv,keep); 
ed={}; 
for a in hf:
    for i in range(len(a)): e=tuple(sorted((a[i],a[i-1]))); ed[e]=ed.get(e,0)+1
bd={i for e,c in ed.items() if c==1 for i in e}; bl=np.array(sorted(bd)); fr=bl[(hv[bl,1]>nk+.02)]
for _ in range(60):   # snap the opening's edge to a smooth oval
    for i in fr:
        p=hv[i]; r=((abs(p[0])/.0415)**2.6+((p[1]-yc)/(.0385 if p[1]>yc else .047))**2)**.45; d=np.array([p[0],p[1]-yc]); hv[i,0]-=.06*(1-1/r)*d[0]; hv[i,1]-=.06*(1-1/r)*d[1]
kp=np.zeros(len(hv),bool); kp[fr]=True; hv=smooth(hv,hf,5,keep=kp); hv,hf=sub(hv,hf,1)
hn=normals(hv,hf); hy=hv[:,1]; de=np.abs(((np.abs(hv[:,0])/.0415)**2.6+((hv[:,1]-yc)/np.where(hv[:,1]>yc,.0385,.047))**2)**.45-1); fro=(hv[:,2]>hc[2]); em=np.clip(de/.35,0,1)*fro+(1-fro); wh=wts(hv); hmd=(.0065*em+.0004)*np.clip((nk+.12-hy)/.05,.32,1)*np.where(hy<nk-.022,.5,1)
out('hood',hv,hf,1,wh,hmd,None,1.055)
# hem around the opening
th=np.linspace(0,2*math.pi,160,endpoint=False); kh=KDTree(len(hv)); [kh.insert(p,i) for i,p in enumerate(hv)]; kh.balance(); hp=[]
hb_=BVHTree.FromPolygons([Vector(a) for a in hv],tri(hf))
for t in th:
    c_,s_=math.cos(t),math.sin(t); lo_,hi_=.01,.09
    for _ in range(30):
        m_=(lo_+hi_)/2; x,yy=m_*c_,m_*s_; r=(abs(x)/.0415)**2.6+(yy/(.0385 if yy>0 else .047))**2; lo_,hi_=(m_,hi_) if r<1 else (lo_,m_)
    x,yy=lo_*1.01*c_,yc+lo_*1.01*s_; h=hb_.find_nearest(Vector((x,yy,hv[kh.find((x,yy,zf))[1],2]))); hp.append(np.array(h[0]))
hp=np.array(hp); hp=np.stack([np.convolve(np.concatenate([hp[-6:,d],hp[:,d],hp[:6,d]]),np.ones(13)/13,'valid') for d in range(3)],1)
def tube(p,r,closed=True,ns=10,flat=1.0):
    n_=len(p); v=[];f=[]
    for i in range(n_):
        d=p[(i+1)%n_]-p[i-1] if closed else p[min(i+1,n_-1)]-p[max(i-1,0)]; d/=np.linalg.norm(d); c0=p.mean(0); u=p[i]-c0; u-=d*u.dot(d); u/=np.linalg.norm(u); w_=np.cross(d,u); R_=r[i] if hasattr(r,'__len__') else r
        for k_ in range(ns): a=2*math.pi*k_/ns; v.append(p[i]+(u*math.cos(a)*flat+w_*math.sin(a))*R_)
    for i in range(n_ if closed else n_-1):
        for k_ in range(ns): j=(i+1)%n_; f.append([i*ns+k_,i*ns+(k_+1)%ns,j*ns+(k_+1)%ns,j*ns+k_])
    return np.array(v),f
hw=lambda n_:np.eye(NB,dtype=np.float32)[[hb]*n_]
t_,f_=tube(hp,.0021); out('hem',t_,f_,1,hw(len(t_)))
# ---- mask: pleated sheet laid over nose, mouth and chin
nose=max((V[i] for i in body if V[i,1]>nk),key=lambda p:p[2]); yt=nose[1]+.0135; yb=nose[1]-.064; nx,ny=81,61; Z=np.full((ny,nx),-1.); X=np.linspace(-.050,.050,nx); Y=np.linspace(yb,yt,ny)
for j in range(ny):
    for i in range(nx):
        h=bvh.ray_cast(Vector((X[i],Y[j],.4)),Vector((0,0,-1))); Z[j,i]=h[0][2] if h[0] else -1
def env1(a,x):   # upper concave envelope
    h=[]
    for i in range(len(x)):
        while len(h)>1 and (a[h[-1]]-a[h[-2]])*(x[i]-x[h[-2]])<=(a[i]-a[h[-2]])*(x[h[-1]]-x[h[-2]]): h.pop()
        h.append(i)
    return np.interp(x,x[h],a[h])
Z=np.maximum(Z,Z.max()-.075)
for _ in range(3):
    Z=np.array([env1(r_,X) for r_ in Z]); Z=np.array([env1(c_,Y) for c_ in Z.T]).T
for _ in range(12): Zp=np.pad(Z,1,mode='edge'); Z=np.maximum(Z,(Zp[:-2,1:-1]+Zp[2:,1:-1]+Zp[1:-1,:-2]+Zp[1:-1,2:])/4)
for _ in range(6): Zp=np.pad(Z,1,mode='edge'); Z=(Zp[:-2,1:-1]+Zp[2:,1:-1]+Zp[1:-1,:-2]+Zp[1:-1,2:])/4
mv=[];mf=[]
for j in range(ny):
    for i in range(nx): t=(j/(ny-1)); pl=.0011*((t*3.2)%1.) if .18<t<.86 else 0; mv.append([X[i],Y[j]-.004*abs(X[i]/.05)**2*(1-t)+.0035*(1-abs(X[i])/.05)**2*(t>.97),Z[j,i]+.0028+pl-.026*max(0,(.16-t)/.16)**2])
for j in range(ny-1):
    for i in range(nx-1): mf.append([j*nx+i,j*nx+i+1,(j+1)*nx+i+1,(j+1)*nx+i])
out('mask',np.array(mv),mf,8,hw(len(mv)))
# ---- goggles: one clear curved lens, a thin frame
nx,ny=61,25; lv=[];lf=[]; zb=max(eyes[0][0][2]+er*1.35,nose[2]-.006); gy=top+.001; R_=.050
def lens(u,v_):   # u,v in -1..1 superellipse
    x=.0365*u; notch=.0062*math.exp(-(x/.0075)**2)*(v_<0); y_=gy+(.0150 if v_>0 else .0145)*v_+notch*(-v_)*1.0; z=zb+.0035-(R_-math.sqrt(max(1e-9,R_*R_-x*x*1.05)))*1.05-.0018*v_*v_; return [x,y_,z]
for j in range(ny):
    for i in range(nx):
        a=-1+2*i/(nx-1); b=-1+2*j/(ny-1); e=(abs(a)**3.4+abs(b)**3.4)**(1/3.4); m_=max(abs(a),abs(b)); s_=m_/e if e>0 else 0; lv.append(lens(a*s_,b*s_))
for j in range(ny-1):
    for i in range(nx-1): lf.append([j*nx+i,j*nx+i+1,(j+1)*nx+i+1,(j+1)*nx+i])
out('lens',np.array(lv),lf,4,hw(len(lv)))
rim=[]
for t in np.linspace(0,2*math.pi,200,endpoint=False):
    a,b=math.cos(t),math.sin(t); e=(abs(a)**3.4+abs(b)**3.4)**(1/3.4); rim.append(lens(a/e,b/e))
rim=np.array(rim); t_,f_=tube(rim,.0011); out('frame',t_,f_,5,hw(len(t_)))
sk=[];sf_=[]   # soft seal from the frame back to the face
for i,p in enumerate(rim):
    h=bvh.ray_cast(Vector((p[0]*1.02,p[1]+(.001 if p[1]>gy else -.001),.4)),Vector((0,0,-1))); q=np.array(h[0]) if h[0] else p-[0,0,.03]; q=np.array([p[0]*1.03,p[1]+(p[1]-gy)*.08,max(q[2]+.0006,p[2]-.03)])
    for t in (0,.33,.66,1): sk.append(p*(1-t)+q*t+np.array([0,0,0])+np.array([p[0]*.03,(p[1]-gy)*.05,0])*math.sin(t*math.pi))
for i in range(200):
    for k_ in range(3): j=(i+1)%200; sf_.append([i*4+k_,j*4+k_,j*4+k_+1,i*4+k_+1])
out('seal',np.array(sk),sf_,5,hw(len(sk)))
for s in (1,-1):
    a=np.array([s*.0365,gy,rim[:,2].min()+.001]); p=[]
    for t in np.linspace(0,1,24): x=s*(.0365+.0275*math.sin(t*math.pi/2)); z=a[2]-.085*t; h=hb_.find_nearest(Vector((x,gy+.004*t,z))); q=np.array(h[0])+np.array(h[1])*(.0012 if np.dot(h[1],np.array(h[0])-hc)>0 else -.0012); p.append(q if t>.12 else a*(1-t/.12)+q*(t/.12))
    t_,f_=tube(np.array(p),.0042,False,8,.22); out('strap',t_,f_,5,hw(len(t_)))
tot=0
with open('human.bin','wb') as fo:
    np.array([len(G),NB,len(body)],np.int32).tofile(fo); P.astype(np.int32).tofile(fo); J.astype(np.float32).tofile(fo)
    for g_ in G:
        n=len(g_['V']); T=g_['T'].astype(np.int32); tot+=n; np.array([n,len(T),g_['mat'],0 if g_['maxd'] is None else 1,len(g_['mo'])],np.int32).tofile(fo); g_['V'].astype(np.float32).tofile(fo); np.asarray(g_['rest']).astype(np.float32).tofile(fo); T.tofile(fo)
        o_=np.argsort(-g_['W'],1)[:,:4]; ww=np.take_along_axis(g_['W'],o_,1); ww/=ww.sum(1)[:,None]; o_.astype(np.int32).tofile(fo); ww.astype(np.float32).tofile(fo)
        if g_['maxd'] is not None:
            b=np.zeros(n) if g_['back'] is None else g_['back']; np.stack([g_['maxd'],np.full(n,g_['stretch']) if g_['back'] is not None else np.full(n,g_['stretch']),b],1).astype(np.float32).tofile(fo)
        for m_ in g_['mo']: m_.astype(np.float32).tofile(fo)
        print(g_['name'],n,len(T))
json.dump(names,open('bones.json','w')); print('total',tot)
