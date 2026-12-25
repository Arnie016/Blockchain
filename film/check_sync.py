# picture brightness jumps against sound level jumps in the finished film
import subprocess,numpy as np,sys
f=sys.argv[1]
v=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-vf','scale=64:36,format=gray','-f','rawvideo','-'],capture_output=True).stdout,np.uint8).reshape(-1,64*36).mean(1)
a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','24000','-f','f32le','-'],capture_output=True).stdout,np.float32)
h=100; e=np.sqrt(np.convolve(a[:len(a)//h*h].reshape(-1,h).astype(float).__pow__(2).mean(1),np.ones(4)/4,'same'))
print('frames',len(v),'sound s',len(a)/24000)
d=np.diff(v,prepend=v[0]); used=[]
for i in np.argsort(-d)[:60]:
    if any(abs(i-u)<12 for u in used): continue
    used.append(i); t=i/24; w=slice(max(0,int((t-.35)*240)),int((t+.35)*240)); x=e[w]; r=np.maximum(x[8:],1e-5)/np.maximum(x[:-8],1e-5)
    k=int(np.argmax(r)); print(f'flash {t:7.2f}s +{d[i]:5.1f}  loudest rise x{r[k]:5.1f} at {w.start/240+(k+8)/240:7.2f}s  offset {w.start/240+(k+8)/240-t:+.2f}')
    if len(used)>=12: break
