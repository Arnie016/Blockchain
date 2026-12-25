# Soundtrack from nothing but arithmetic: a tone that seems to fall forever while you shrink, and climbs when you grow back.
import numpy as np, soundfile as sf, sys
from scipy.ndimage import uniform_filter1d as uf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SR=48000; TL={}
for l in open('timeline.txt'): k,a,b=l.split(); TL[k]=(float(a),float(b))
T=lambda k:TL[k][0]; E=lambda k:TL[k][1]; END=TL['end'][0]; N=int((END+.5)*SR); t=np.arange(N)/SR; rng=np.random.default_rng(4)
def ss(a,b,x): u=np.clip((x-a)/(b-a),0,1); return u*u*(3-2*u)
def env(a,b,fi,fo): return ss(a-fi,a,t)*(1-ss(b,b+fo,t))
def filt(x,lo=None,hi=None,o=2):
    if lo: x=sosfilt(butter(o,lo,'highpass',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(o,hi,'lowpass',fs=SR,output='sos'),x)
    return x
mixL=np.zeros(N); mixR=np.zeros(N); wetL=np.zeros(N); wetR=np.zeros(N)
def add(x,at=0,g=1,pan=0,wet=.3):
    i=int(at*SR); j=max(0,-i); i=max(0,i); n=min(len(x)-j,N-i)
    if n<=0: return
    x=x[j:j+n]*g; l,r=np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)
    mixL[i:i+n]+=x*l; mixR[i:i+n]+=x*r; wetL[i:i+n]+=x*l*wet; wetR[i:i+n]+=x*r*wet
# --- how tall you are, sampled from the film itself
import subprocess; h=np.array([list(map(float,l.split())) for l in subprocess.run(['./film_run','hud'],capture_output=True,text=True).stdout.splitlines()])
np.save('hud.npy',h); lh=np.interp(t,h[:,0],np.log2(h[:,1])); v=np.gradient(lh)*SR; act=np.clip(np.abs(v)/3,0,1); k=int(.25*SR); act=uf(act,k)
# --- endless falling tone (Shepard-Risset), tied to log height
depth=(lh-lh[0])*.42; base=36.7
for d,p in ((0,-.5),(.006,.5)):
    s=np.zeros(N)
    for o in range(9):
        x=(o+depth+d)%9; f=base*2**x; w=np.exp(-((x-3.4)/1.9)**2); ph=2*np.pi*np.cumsum(f)/SR; s+=w*(np.sin(ph)+.25*np.sin(2*ph)*np.exp(-x*.3))
    add(s*(.072*act),0,1,p,.5)
wind=rng.normal(size=N); wind=filt(wind,180,1400); add(wind*act*.075,0,1,-.3,.5); add(filt(rng.normal(size=N),220,1800)*act*.075,0,1,.3,.5)
# --- drone chords, slow and wide. (start, end, root notes in Hz, level, brightness)
def pad(a,b,fr,g,br=.35,fi=3,fo=3):
    i0=max(0,int((a-fi)*SR)); i1=min(N,int((b+fo)*SR)); tt=t[i0:i1]; e=ss(a-fi,a,tt)*(1-ss(b,b+fo,tt))
    for side in (-1,1):
        s=np.zeros(len(tt))
        for q,f in enumerate(fr):
            for det in (-.0016,.0021):
                ph=2*np.pi*f*(1+det*side)*tt+rng.random()*6
                for hh in range(1,7): s+=np.sin(ph*hh+hh)*br**(hh-1)/hh*(1+.35*np.sin(2*np.pi*tt*(.05+.03*q)+hh+side))
        add(s*e/len(fr),i0/SR,g*.5,side*.8,.6)
D=36.71; m=lambda n:D*2**(n/12)
pad(6,E('c4')+.5,[m(0),m(12),m(19)],.10,.3); pad(T('a1')-.3,E('a4'),[m(0),m(12),m(15),m(22)],.13,.42,1.2)
pad(T('b1')-2,T('b4')-.2,[m(-4),m(8),m(20),m(27)],.10,.3); pad(T('b5')+1.2,T('m1')+2,[m(3),m(15),m(22),m(27),m(34)],.20,.5,.3)
pad(T('m1')+2,E('m2'),[m(-2),m(10),m(17),m(26),m(29)],.13,.35); pad(T('m3'),T('n1'),[m(-4),m(8),m(15),m(24)],.12,.3); pad(T('n1')+1,T('n4'),[m(0),m(12),m(13),m(19)],.12,.3)
pad(T('n4'),T('n6')-.2,[m(3),m(15),m(22),m(25)],.13,.45); pad(T('n6'),E('n7')+1,[m(-4),m(8),m(20),m(24),m(27),m(34)],.17,.5,1); pad(T('d1')+1,T('d4'),[m(0),m(12),m(20),m(31)],.10,.28); pad(T('d4')+2,T('d5')-1.0,[m(1),m(13),m(14),m(20)],.12,.35,2,.8)
pad(T('l1')+.3,T('l4'),[m(0),m(12),m(19),m(24)],.10,.35); pad(T('l4'),E('l5')+2.4,[m(3),m(15),m(22),m(26),m(31)],.18,.55,3,.15)
pad(T('f1'),T('f3'),[m(5),m(17),m(24),m(28),m(33)],.16,.5,1.5); pad(T('f3'),T('f4'),[m(5),m(17),m(24)],.10,.3); pad(T('f4'),T('w1'),[m(8),m(20),m(27),m(36)],.13,.32); pad(T('w1')+1,T('w3'),[m(3),m(15),m(22),m(31),m(34)],.17,.42); pad(T('w3'),E('w3')+2,[m(0),m(12),m(19),m(27),m(36)],.18,.45)
pad(T('z1')+1,T('z3')-.5,[m(-4),m(8),m(15),m(24),m(31)],.15,.42); pad(T('z3'),T('z4')+.2,[m(-2),m(10),m(17),m(26)],.17,.45); pad(T('z4')+.8,END-1.6,[m(0),m(12),m(16),m(19),m(28),m(31),m(36)],.21,.5,1.6,1.4)
# --- soft bells: a five-note figure that shrinks with you
def bell(f,at,g,pan=0,dur=4):
    n=int(dur*SR); q=np.arange(n)/SR; s=np.sin(2*np.pi*f*q+1.4*np.exp(-q*3)*np.sin(2*np.pi*f*3.01*q))*np.exp(-q*1.5)+.3*np.sin(2*np.pi*f*2.005*q)*np.exp(-q*2.6); s*=np.minimum(1,q/.004); add(s,at,g,pan,.9)
mot=[36,43,48,51,58]
for a,g,sp,oc in ((T('c4')+4.9,.07,.42,0),(T('m2')+.4,.05,.55,0),(T('n7')+2.6,.05,.6,1),(T('f4')+.6,.06,.7,0),(T('w2')+.1,.045,.6,1),(T('z2')+.3,.06,.5,0),(T('z5')+.6,.07,.62,0),(E('z5')+1.2,.06,.8,1)):
    for i,q in enumerate(mot[::-1] if a<T('z1') else mot): bell(m(q+12*oc),a+i*sp,g,(-1)**i*.5)
# --- drops: fifty thousand a second is too many to hear apart, so it becomes a hiss that starts as single ticks
def ticks(a,b,r0,r1,g):
    x=np.zeros(int((b-a)*SR)+4000); n=int((b-a)*max(r0,r1)*.6); u=rng.random(n)**(.55 if r1>r0 else 1); idx=(u*(b-a)*SR).astype(int); np.add.at(x,idx,rng.normal(size=n)); x=filt(x,900,9000); x/=np.abs(x).max()+1e-9; add(x,a,g,-.4,.3); add(np.roll(x,SR//90),a,g,.4,.3)
c0=E('c1')+.35; ticks(c0,c0+3.0,20,2500,.30); ticks(T('c4'),E('c4'),900,900,.07); ticks(T('b2')-.5,T('b3')+5,8,8,.02)
def hit(at,g,f0=70,f1=28,dur=2.6,noise=.35,wet=.7):
    n=int(dur*SR); q=np.arange(n)/SR; f=f1+(f0-f1)*np.exp(-q*9); s=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-q*2.2)+noise*filt(rng.normal(size=n),40,900)*np.exp(-q*5); s*=np.minimum(1,q/.002); add(np.tanh(s*1.6),at,g,0,wet)
def rise(at,dur,g,lo=200,hi=6000):   # noise swell that ends at `at`
    n=int(dur*SR); q=np.arange(n)/n; x=rng.normal(size=n); s=filt(x,lo,hi)*q**3; add(s,at-dur,g,0,.4)
for i in range(3): hit(c0+i,.42,95,42,1.1,.25); bell(m(60+i*3),c0+i,.035,.3,1.6)
hit(c0-.32,.10,60,40,.5,.05)
hit(c0+3.0,.55,60,26,3); hit(T('c4')+4.7,.42,65,30,3); hit(T('a1')-.02,.22); 
def clunk(at,g,pan=0):   # a big switch being thrown: metal, then the hum it wakes
    n=int(1.4*SR); q=np.arange(n)/SR; s=sum(np.sin(2*np.pi*f*q+i)*np.exp(-q*d) for i,(f,d) in enumerate(((183,9),(431,14),(977,22),(1660,30),(2740,44))))*.35+filt(rng.normal(size=n),700,6000)*np.exp(-q*60); add(s,at,g,pan,1.0)
def hum(a,b,g,f=100):
    n=int((b-a)*SR); q=np.arange(n)/SR; e=np.minimum(1,q/.4)*np.minimum(1,(b-a-q)/1.2); add(sum(np.sin(2*np.pi*f*k*q+k)/k**1.4 for k in (1,2,3,5,7))*e,a,g,0,.4)
def motor(a,d,g,f0=70,f1=150,pan=0):
    n=int(d*SR); q=np.arange(n)/SR; u=q/d; f=f0+(f1-f0)*np.sin(np.pi*u)**.6; ph=2*np.pi*np.cumsum(f)/SR; add((np.sin(ph)+.5*np.sin(2.01*ph)+.25*np.sin(5.02*ph)+.25*filt(rng.normal(size=n),300,2500))*np.sin(np.pi*u)**.5,a,g,pan,.6)
a2=T('a2')
for i,q in enumerate((a2-.25,a2+.10,a2+.45)): clunk(q,.34,(-.5,0,.5)[i]); hit(q,.30+.08*i,62,27,2.2,.4)
hum(a2-.2,T('b1')-2.2,.016); motor(a2+1.0,2.5,.05)
a3=T('a3'); hit(a3+1.35,.55,75,26,2.6,.8); hit(a3+3.7,.42,48,21,3.6,.35)
for i in range(26): hit(a3+5.35+i*.052+(i%3)*.013,.10+.05*(i%5==0),150+17*(i%7),60,.35,.9,.25)
rise(T('b1'),3.0,.10); hit(T('b1')-.1,.28); hit(T('b2')+.7,.25)
t4=T('b4')+.15; t5=E('b5')-.12; hit(t4,.6,140,36,1.8,.6); rise(t5,1.1,.16,400,9000)
hit(t5,1.0,50,20,5.5,1.0,1.0); hit(t5,.5,200,60,1.2,.8); n=int(7*SR); q=np.arange(n)/SR; add(filt(rng.normal(size=n),50,700)*np.exp(-q*.7),t5,.5,0,.8)
rise(T('m2')+7.0,4,.07,150,3000); hit(T('m2')+7.0,.2)
sa,sb=T('s1')-.4,T('n1')-1.0
n=int((sb-sa)*SR); q=sa+np.arange(n)/SR; rev=(T('s2')+4.05,T('s2')+6.35,T('s2')+8.3,T('s2')+9.9,T('s3')-.1); spd=np.ones(n)
for r_ in rev: spd*=1-np.exp(-((q-r_)/.13)**2)
spd*=.55+.70*ss(T('s2')-.3,T('s2')+3,q); spd*=1-.86*ss(T('s3')+.4,T('s3')+1.9,q); g_=ss(T('s2')-.6,T('s2')+1.6,q)*(1-ss(sb-.9,sb,q)); f=58+78*spd; w=np.cumsum(f)/SR*2*np.pi; add((np.sin(w)+.4*np.sin(2*w)+.3*filt(rng.normal(size=n),250,3200)*spd)*g_*(.35+.65*spd),sa,.085,0,.4)
for i,r_ in enumerate(rev): hit(r_-.05,.34,84,30,1.1,.5,.45); motor(r_-.18,.5,.09,90,260,(-1)**i*.5)
x=filt(rng.normal(size=n),1800,6500)*(.6+.4*np.sin(2*np.pi*31*(q-sa)))*env(T('s1'),sb-.8,1,.8)[int(sa*SR):int(sa*SR)+n]; add(x,sa,.018,.5,.5)
for i in range(64): bell(m(84+(i%4)),T('s3')+.35+i*.075,.006,(-1)**i*.6,.25)
hit(T('n1')+3.2,.28); hit(T('n3')+.2,.24); hit(T('n4'),.30)
for i,q in enumerate(np.linspace(T('n5'),E('n5')+1.9,34)): hit(q,.07+.03*(i%4==0),220+30*(i%5),90,.28,.7,.35)
hit(T('n6'),.5,60,26,3)
qq=T('n6'); r=.9
while qq<T('n7')+7:   # the switch, clicking faster and faster until it is a tone
    n=int(.03*SR); w=np.arange(n)/SR; add(np.sin(2*np.pi*1800*w)*np.exp(-w*220),qq,.10*(1-ss(T('n7')+4,T('n7')+7,qq)),.3 if int(qq*7)%2 else -.3,.4); qq+=.5/r; r=min(60,r*1.055)
hit(T('d1')+2.6,.3); 
for i in range(37): bell(m(48+i*.6),T('d3')+3.6+i*3.9*.88/37,.012,-.6+i/30,.5)
n=int(9*SR); x=filt(rng.normal(size=n),2500,7000)*(.5+.5*np.sin(np.arange(n)/SR*2*np.pi*3.1))*np.hanning(n); add(x,T('d4')+3.6,.05,.2,.6)
# l5: the loop spins up into a single instant, then nothing
a,b=T('l4'),E('l5')+2.35; n=int((b-a)*SR); q=np.arange(n)/SR; L5=T('l5')-a; ph=q*.28*3+np.maximum(0,q-L5)**3*.34*3; pul=(.5+.5*np.cos(2*np.pi*ph))**6; amp=.35+.65*np.clip((q-L5)/(b-a-L5),0,1)**2; f=110*2**(np.maximum(0,q-L5)**2*.28); s=np.sin(2*np.pi*np.cumsum(f)/SR)+.5*np.sin(2*np.pi*np.cumsum(f*1.5)/SR)
add(s*pul*amp,a,.16,-.2,.5); rise(b,3.4,.28,150,9000); hit(b,.7,45,22,3.5,.8)

for i in range(150): q_=T('f1')-.3+(i/150)**.8*4.9; bell(m(72+[0,3,7,10,12,15][int(rng.random()*6)]),q_,.0045,rng.random()*1.6-.8,.35)
rise(T('f2')+1.6,1.5,.07,1200,9000); n=int(2.2*SR); q=np.arange(n)/SR; x=np.zeros(n); u_=(rng.random(900)**.6*n*.95).astype(int); np.add.at(x,u_,rng.normal(size=900)); add(filt(x,1500,9000)*np.exp(-q*.9),T('f2')+1.6,.16,0,.8)
hum(T('f2')+2.9,E('f2')+2.0,.013,73.4); ac=T('w2')+3.75
for i in range(15): hit(ac+i*.17,.05,120,60,.25,.2,.3)
bell(m(60),ac+1.75,.10,0,5); bell(m(67),ac+2.35,.07,.3,5); bell(m(72),ac+2.6,.06,-.3,5)
n=int(3.4*SR); q=np.arange(n)/n; add(filt(rng.normal(size=n),700,5200)*np.sin(np.pi*q)**2,E('w2')-2.6,.05,.4,.7)
hit(T('f2')+2.3,.3); hit(T('f3')+.1,.18); hit(T('w1'),.14); rise(T('w3')+.5,2,.06); hit(T('w3')+.2,.3); hit(T('z1')+.1,.2); rise(T('z2'),4,.09); hit(T('z2')-.1,.34); hit(T('z3')+.2,.42,55,24,3.5)
for i,q in enumerate((T('z3')-.3,T('z3')+.05,T('z3')+.35)): clunk(q,.22,(-.5,0,.5)[i])
hum(T('z3'),T('z4b')+5,.012)
rise(T('z4')+4,3.5,.08,200,5000); hit(T('z4')+.1,.5,55,24,4); hit(T('z4')+7.2,.25)
# --- "This is the floor": pull everything out
floor=T('d5')+(E('d5')-T('d5'))*.62; mute=1-ss(T('d5')-.2,floor-.2,t)*(1-ss(T('l1')-.1,T('l1')+.4,t))
# --- room
n=int(4.2*SR); q=np.arange(n)/SR; irs=[filt(rng.normal(size=n)*np.exp(-q*1.55),120,5200) for _ in range(2)]
out=[]
for d,w,ir in ((mixL,wetL,irs[0]),(mixR,wetR,irs[1])):
    ir=ir/np.sqrt((ir**2).sum()); r=fftconvolve(w,ir)[:N]; out.append((d+r*.55)*mute)
bed=np.stack(out,1); bed*=(1-ss(END-1.2,END,t))[:,None]
tl={l.split()[0]:(float(l.split()[1]),float(l.split()[2])) for l in open('timeline.txt') if l.strip()}
SWELL=[(tl[a][1],tl[b][0],k) for a,b,k in [('c4','a1',1.5),('a2','a3',1.7),('a4','b1',1.6),('b6','m1',1.4),('m2','m3',1.5),('s3','n1',1.5),('n4','n5',1.6),('n5','n6',1.6),('n7','d1',1.6),('l5','f1',1.4),('f2','f3',1.4),('f4','w1',1.5),('w3','z1',1.7),('z1','z2',1.7),('z3','z4',1.3),('z4b','z5',1.8),('z5','end',1.7)]]
# --- narration, clear and close, and the bed ducks under it
vo=np.zeros(N)
for k in TL:
    if k=='end': continue
    x,sr=sf.read(f'tts/{k}.wav'); x=resample_poly(x if x.ndim==1 else x[:,0],2,1); i=int(T(k)*SR); vo[i:i+len(x)]+=x[:N-i]
vo=filt(vo,75); vo=vo+.35*filt(vo,None,190)-.15*filt(filt(vo,250),None,500); r=np.sqrt(np.maximum(0,uf(vo**2,2400))); g=np.minimum(1.8,(.11/np.maximum(r,.02))**.35); g=uf(g,4800); vo=np.tanh(vo*g*1.5)/1.25
e=uf(uf((r>.008).astype(float),int(.3*SR)),int(.3*SR)); duck=1-.56*np.clip(e*1.6,0,1)
ir=irs[0][:int(1.6*SR)]*np.exp(-np.arange(int(1.6*SR))/SR*2.6); ir/=np.sqrt((ir**2).sum()); air=filt(fftconvolve(vo,ir)[:N],300)*.045
bed*=.30/np.percentile(np.abs(bed),99.3); tm=np.arange(len(bed))/SR; ss=lambda x0,x1:np.clip((tm-x0)/(x1-x0),0,1)**2*(3-2*np.clip((tm-x0)/(x1-x0),0,1)); sw=np.ones(len(bed))
# let the music rise in the pauses after the big reveals
for x0,x1,k in SWELL: sw+=(k-1)*ss(x0-.1,x0+.5)*(1-ss(x1-.5,x1+.1))
bed*=sw[:,None]; m_=bed*duck[:,None]+(vo*.80+air)[:,None]; m_=np.tanh(m_*1.05); sf.write('mix.wav',m_/np.abs(m_).max()*.93,SR,subtype='PCM_16'); print('mix',m_.shape,'bed rms',bed.std(),'vo rms',vo[np.abs(vo)>.01].std())
