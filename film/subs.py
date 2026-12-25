# Subtitles, the "you are ... tall" readout, notes and end card, as one ASS file for libass
import numpy as np, json
from script import LINES
TL={}
for l in open('timeline.txt'): k,a,b=l.split(); TL[k]=(float(a),float(b))
T=lambda k:TL[k][0]; E=lambda k:TL[k][1]; END=TL['end'][0]
import subprocess; H=np.array([list(map(float,l.split())) for l in subprocess.run(['./film_run','hud'],capture_output=True,text=True).stdout.splitlines()])
ts=lambda x:f'{int(x//3600)}:{int(x%3600//60):02d}:{x%60:05.2f}'
out=["[Script Info]","ScriptType: v4.00+","PlayResX: 1920","PlayResY: 1080","WrapStyle: 2","ScaledBorderAndShadow: yes","","[V4+ Styles]","Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
"Style: Sub,Red Hat Text,50,&H00F4F0EC,&H0,&H38000000,&H0,0,0,0,0,100,100,0.2,0,1,3.4,0,2,160,160,60,1",
"Style: Num,Red Hat Display,86,&H00F6F2EE,&H0,&H70000000,&H0,-1,0,0,0,100,100,0,0,1,1.6,0,7,0,0,0,1",
"Style: Lab,Red Hat Text,37,&H00C9BFB6,&H0,&H70000000,&H0,0,0,0,0,100,100,0,0,1,1.4,0,7,0,0,0,1",
"Style: Big,Red Hat Display,150,&H00F6F2EE,&H0,&H50000000,&H0,-1,0,0,0,100,100,0,0,1,1.6,0,7,0,0,0,1","","[Events]","Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
def ev(a,b,st,tx,x=None,y=None,al=None,fi=250,fo=250): 
    p='{'+(f'\\an{al}' if al else '')+(f'\\pos({x},{y})' if x is not None else '')+f'\\fad({fi},{fo})'+'}'; out.append(f'Dialogue: 0,{ts(a)},{ts(b)},{st},,0,0,0,,{p}{tx}')
for k,sp,g,sub in LINES:
    tx=(sub or sp).replace('%MILLION%','16'); ps=tx.split('|'); a,b=TL[k]; w=[len(p)+6 for p in ps]; c=a
    for i,p in enumerate(ps):
        d=(b-a)*w[i]/sum(w); e=c+d if i<len(ps)-1 else b+min(.7,g*.6); ev(max(0,c-.05),e-(.02 if i<len(ps)-1 else 0),'Sub',p,fi=120,fo=120); c+=d
# readout
def fmt(h):
    for u,s in ((1,'m'),(1e-3,'mm'),(1e-6,'µm'),(1e-9,'nm')):
        if h>=u*.9995: v=h/u; return (f'{v:.0f}' if v>=20 else f'{v:.1f}'.rstrip('0').rstrip('.') if v<10 else f'{v:.0f}'),s
    return f'{h*1e9:.1f}','nm'
name=[(1.6,'an adult'),(8e-4,'a grain of sand'),(2.0e-5,'a drop of tin'),(9e-8,'a virus'),(0,'a strand of DNA is wide')]
vis=[(T('a1')+.4,T('a3')-.3),(T('a4')-.2,T('b4')-.1),(T('n1')-.3,T('n5')-.4),(T('d1')-.5,T('d3')+.2),(T('d5')+.3,E('d5')+1.4),(T('z1')-.6,T('z3')-.3)]
X,Y=96,84
for a,b in vis:
    ev(a,b,'Lab','You are',X,Y,7); q=a; last=None; st=a
    steps=np.arange(a,b,1/12)
    def L(x): return fmt(float(np.interp(x,H[:,0],H[:,1])))
    runs=[]; 
    for x in steps:
        c=L(x)
        if c!=last: 
            if last: runs.append((st,x,last))
            st=x; last=c
    runs.append((st,b,last))
    for i,(s,e,c) in enumerate(runs): ev(s,e,'Num',f'{c[0]}{{\\fs50\\b0}} {c[1]} tall',X-3,Y+38,7,250 if i==0 else 0,250 if i==len(runs)-1 else 0)
# notes in the picture: few, and only where a number helps
note=lambda a,b,big,small,x=X,y=Y: (ev(a,b,'Num',big,x-3,y,7),ev(a+.15,b,'Lab',small,x,y+104,7))
c0=E('c1')+.35
for i in range(3): ev(c0+i,c0+i+.92,'Big',str(i+1),1500,760,5,30,300)
for i in range(72): n=int((i+1)/72*150000)-(0 if i==71 else (i*7919)%1900); q=c0+i/24; ev(q,q+1/24 if i<71 else T('c3')-.4,'Num',f'{max(0,n):,}',X-3,Y,7,0,0 if i<71 else 300)
ev(c0,T('c3')-.4,'Lab','drops of molten tin',X,Y+104,7,200,300)
ev(T('c3')+.5,E('c3')+.35,'Lab','surface of the Sun  5,500 °C',X,Y,7,300,300); ev(T('c3')+1.5,E('c3')+.35,'Lab','one drop of tin, hit twice  220,000 °C',X,Y+50,7,300,300)
note(T('b6')+.2,T('m1')-.1,'220,000 °C','about 40 times hotter than the surface of the Sun')
note(T('s2')+6.2,E('s2')+.3,'15 g','the mask, changing direction')
note(T('s3')+.4,E('s3')+1.2,'20,000 ×','position checks, every second')
m=T('m3'); vals=[100]; 
for i in range(9): ev(m+.8+i*.55,(m+.8+(i+1)*.55) if i<8 else E('m3')+.9,'Num',f'{100*.7**i:.0f}%',X-3,Y,7,0 if i else 250,250 if i==8 else 0)
ev(m+.8,E('m3')+.9,'Lab','of the light is left',X,Y+104,7)
for i in range(1,38): a=T('d3')+3.6+(.3+(i-1)*.0679+.02)/3.2*3.9; ev(a,a+3.9*.0679/3.2 if i<37 else T('d4')-.1,'Num',f'{i}{{\\fs50\\b0}} layer'+('s' if i>1 else ''),X-3,Y,7,0,250 if i==37 else 0)
for i in range(1,10): a=T('l2')+4.2+(i-1)*.50; ev(a,a+.5 if i<9 else T('l3')-.1,'Num',f'{i}{{\\fs50\\b0}} month'+('s' if i>1 else ''),X-3,Y,7,0,250 if i==9 else 0)
ev(T('l2')+4.2,T('l3')-.1,'Lab','first design to factory',X,Y+104,7)
ev(T('f1')-.1,E('w3')+1.6,'Num','2036',X-3,Y,7,500,500); ev(T('f1')+.1,E('w3')+1.6,'Lab','imagined',X,Y+104,7,500,500)
note(T('f4')+1.2,E('f4')+.6,'20 watts','what your brain runs on',X+1290)
# the drops never stopped
a0=T('z5')-.2; b0=E('z5')+.9
for i in range(int((b0-a0)*8)):
    q=a0+i/8; n=(q-(E('c1')+.35))*50000; ev(q,min(b0,q+1/8),'Num',f'{n/1e6:.2f}{{\\fs50\\b0}} million drops',X-3,Y,7,300 if i==0 else 0,300 if i==int((b0-a0)*8)-1 else 0)
ev(a0,b0,'Lab','since this film began',X,Y+104,7,300,300)
e0=E('z5')+1.6; e1=END-.35
ev(e0,e1,'Num','Smaller',X-3,Y,7,600,600)
for i,l in enumerate(['Figures: ASML, ZEISS, TRUMPF, Intel, OpenAI, Broadcom.','Scenes marked 2036 are imagined.','The machine is an artist’s model, not a blueprint.','City lights: NASA. Voice: Kokoro. Body: MakeHuman, CC0.','Every picture and every sound made in code.']): ev(e0+.25+i*.12,e1,'Lab',l,X,Y+116+i*50,7,600,600)
open('film.ass','w').write('\n'.join(out)+'\n'); print(len(out),'events')
