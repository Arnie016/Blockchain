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
G=[(7.0,53.3),(7.1,53.7),(8.0,53.72),(8.3,53.45),(8.5,53.6),(8.7,53.9),(8.95,53.95),(8.85,54.3),(8.6,54.35),(8.65,54.9),(9.4,54.82),(10.0,54.5),(10.3,54.4),(11.1,54.45),(10.8,54.0),(11.4,54.0),(12.3,54.35),(12.9,54.45),(13.4,54.65),(13.7,54.3),(13.4,54.15),(13.9,54.05),(14.25,53.9),(14.4,53.25),(14.15,52.9),(14.6,52.55),(14.7,52.1),(14.6,51.8),(15.0,51.3),(14.8,50.87),(14.3,51.02),(13.5,50.7),(12.95,50.4),(12.3,50.2),(12.5,49.95),(12.4,49.75),(12.9,49.3),(13.8,48.78),(13.45,48.55),(12.8,48.15),(13.0,47.85),(13.05,47.5),(12.2,47.65),(11.4,47.45),(10.9,47.5),(10.2,47.3),(9.6,47.55),(8.6,47.68),(7.6,47.58),(7.6,48.1),(7.8,48.6),(8.2,48.98),(7.4,49.17),(6.6,49.2),(6.4,49.5),(6.15,50.0),(6.0,50.75),(6.1,51.2),(6.2,51.45),(5.98,51.8),(6.8,51.95),(7.0,52.3),(7.05,52.65),(7.2,53.0)]
p=[((a-10.1)*np.cos(np.radians(51))*111.3e3,(b-48.78)*111.2e3) for a,b in G]; pts=[]
for a,b in zip(p,p[1:]+p[:1]):
    L_=np.hypot(b[0]-a[0],b[1]-a[1]); m=int(L_/2900*40)+4; u=r.random(m)[:,None]; q=np.array(a)*(1-u)+np.array(b)*u; pts.append(q+r.normal(size=q.shape)*1400)
np.concatenate(pts).astype('f4').tofile('assets/germany.bin')
