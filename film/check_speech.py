# check_speech.py film16k.wav : speech in the finished film against its captions (words and start times)
import sys,subprocess,re,difflib,numpy as np
from faster_whisper import WhisperModel
f=sys.argv[1]
def sec(s): h,m,x=s.split(':'); return int(h)*3600+int(m)*60+float(x)
caps=[]
for l in open('film.ass'):
    if l.startswith('Dialogue') and ',Sub,' in l:
        p=l.split(',',9); caps.append((sec(p[1]),sec(p[2]),re.sub(r'\{.*?\}','',p[9]).strip().replace('\\N',' ')))
import glob,os
m=WhisperModel(sys.argv[2] if len(sys.argv)>2 else 'base.en',device='cpu',compute_type='int8',cpu_threads=4)
segs,_=m.transcribe(__import__('soundfile').read(f,dtype='float32')[0],word_timestamps=True,vad_filter=False,condition_on_previous_text=False)
W=[(w.start,w.end,w.word.strip()) for s in segs for w in s.words]
n=lambda s:re.sub(r'[^a-z0-9 ]','',s.lower())
off=[]
for a,b,t in caps:
    ws=[w for w in W if a-.6<w[0]<b+.1]
    r=difflib.SequenceMatcher(None,n(t).split(),n(' '.join(w[2] for w in ws)).split()).ratio()
    d=ws[0][0]-a if ws else 9; off.append(d)
    if r<.75 or abs(d)>.7: print(f'{a:7.2f} {r:.2f} {d:+.2f} | {t} || '+' '.join(w[2] for w in ws))
print(len(caps),'captions, median start offset',round(float(np.median(off)),3))
