import sys, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
from script import LINES
k = Kokoro('tts/kokoro.onnx','tts/voices.bin'); mil = sys.argv[1] if len(sys.argv)>1 else 'thirteen'
only = set(sys.argv[2:]); out={}
try: out=json.load(open('tts/dur.json'))
except Exception: pass
for i,t,g,_ in LINES:
    if only and i not in only: continue
    a,sr = k.create(t.replace('%MILLION%',mil), voice='af_heart', speed=.88, lang='en-us')
    a=np.asarray(a,dtype=np.float32); e=np.abs(a)>.006; idx=np.where(e)[0]; a=a[max(0,idx[0]-600):idx[-1]+2400]
    sf.write(f'tts/{i}.wav',a,sr); out[i]=len(a)/sr; print(i,round(len(a)/sr,2),flush=True)
json.dump(out,open('tts/dur.json','w'))
print('voice',round(sum(out[l[0]] for l in LINES if l[0] in out),1),'total',round(sum(out[l[0]]+l[2] for l in LINES if l[0] in out),1))
