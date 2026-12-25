import json, numpy as np
from PIL import Image, ImageDraw, ImageFont
from script import LINES
D=json.load(open('tts/dur.json')); t=1.4; out=[]
for i,_,g,_s in LINES: out.append((i,t,t+D[i])); t+=D[i]+g
open('timeline.txt','w').write('\n'.join(f'{a} {b:.4f} {c:.4f}' for a,b,c in out)+f'\nend {t:.4f} {t:.4f}\n'); print('length',round(t,1),'s',int(t*24),'frames')
F='f/x_expo-google-fonts-red-hat-display-0.4.1/package/900Black/RedHatDisplay_900Black.ttf'
W,H=1920,1080; im=Image.new('L',(W,H),0); d=ImageDraw.Draw(im); sizes=[430,330,250,185,136,98,70]; fs=[ImageFont.truetype(F,s) for s in sizes]
w=[d.textlength(c,font=f) for c,f in zip('SMALLER',fs)]; gap=[s*.03 for s in sizes]; x=(W-sum(w)-sum(gap[:-1]))/2; base=690
for c,f,ww,g in zip('SMALLER',fs,w,gap): d.text((x,base),c,font=f,fill=255,anchor='ls'); x+=ww+g
a=np.asarray(im)>128; ys,xs=np.nonzero(a); r=np.random.default_rng(3); k=r.choice(len(xs),150000,replace=len(xs)<150000)
np.stack([xs[k]+r.random(150000),ys[k]+r.random(150000)],1).astype('f4').tofile('assets/title.bin')
im=np.asarray(Image.open('assets/night.jpg').convert('RGB')).astype(float); L=im.max(2); from scipy.ndimage import gaussian_filter as gf, minimum_filter as mf; base=gf(mf(L,9),5); L=np.clip(L-base-26,0,None)**1.2+np.where((im[...,0]>im[...,2]*.92)&(base>16),4.0,0); L[int(640*.93):]=0; h,w=L.shape
lat=np.pi/2-(np.arange(h)+.5)/h*np.pi; pr=(L*np.cos(lat)[:,None]).ravel(); pr/=pr.sum(); n=300000; k=r.choice(h*w,n,p=pr); yy=(k//w+r.random(n))/h; xx=(k%w+r.random(n))/w
np.stack([(xx*2-1)*np.pi,np.pi/2-yy*np.pi,(L.ravel()[k]/L.max())],1).astype('f4').tofile('assets/night.bin'); print('night ok')
# the border of Germany (Natural Earth 1:50m, public domain), in metres from Oberkochen
def germany(src='assets/ne_50m_admin_0_countries.geojson',out='assets/germany.bin'):
    r=np.random.default_rng(8); f=[x for x in json.load(open(src))['features'] if x['properties'].get('ADMIN')=='Germany'][0]; pts=[]
    for ring in [q[0] for q in f['geometry']['coordinates']]:
        p=[((a-10.1)*np.cos(np.radians(51))*111.3e3,(b-48.78)*111.2e3) for a,b in ring]
        for a,b in zip(p,p[1:]):
            m=int(np.hypot(b[0]-a[0],b[1]-a[1])/2900*36)+2; u=r.random(m)[:,None]; q=np.array(a)*(1-u)+np.array(b)*u; pts.append(q+r.normal(size=q.shape)*1000)
    p=np.concatenate(pts).astype('f4'); p.tofile(out); print('germany',len(p),p.min(0),p.max(0))
if __name__=='__main__': germany()
