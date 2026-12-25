# frame counts, decode errors, and how smooth each join between finished pieces is
import subprocess,sys,os,numpy as np
from concurrent.futures import ThreadPoolExecutor as TP
W,H=240,136
def dec(i):
    p=subprocess.run(['ffmpeg','-v','error','-threads','1','-i',f'seg/{i:03d}.mp4','-vf',f'scale={W}:{H}','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True)
    a=np.frombuffer(p.stdout,np.uint8).reshape(-1,H,W).astype(np.float32); return i,a,p.stderr[:80]
ids=[int(f[:3]) for f in sorted(os.listdir('seg')) if len(f)==7 and f[:3].isdigit()]; ids=[i for i in ids if not sys.argv[1:] or i>=int(sys.argv[1]) and i<int(sys.argv[2])]
R={}
with TP(2) as ex:
    for i,a,e in ex.map(dec,ids):
        want=min(96,8082-96*i); d=np.abs(np.diff(a,axis=0)).mean((1,2)); R[i]=(a[0],a[-1],d); m=a.mean((1,2)); print(i,len(a),'OK' if len(a)==want and not e else ('BAD',want,e),'bright %.0f-%.0f'%(m.min(),m.max()),'motion med %.2f max %.2f at %d'%(np.median(d),d.max(),96*i+d.argmax()+1))
for i in R:
    if i+1 in R: print('join',i,i+1,'%.2f vs around %.2f / %.2f'%(np.abs(R[i][1]-R[i+1][0]).mean(),R[i][2][-3:].mean(),R[i+1][2][:3].mean()))
