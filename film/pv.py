# quick sheet: python3 pv.py out.png W cols id+off ...   (BIN env picks the binary)
import sys,os,subprocess,time
from PIL import Image,ImageDraw
from concurrent.futures import ThreadPoolExecutor
TL={l.split()[0]:list(map(float,l.split()[1:])) for l in open('timeline.txt')}
def tm(s):
    try: return float(s)
    except ValueError:
        k=max((i for i in TL if s.startswith(i)),key=len); r=s[len(k):]; b=1 if r[:1]=='e' else 0; return TL[k][b]+float(r.lstrip('e') or 0)
out,W,c=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); H=W*9//16; A=sys.argv[4:]
def one(s):
    f=int(tm(s)*24); t=time.time(); b=subprocess.run([os.environ.get('BIN','./film_bin'),str(W),str(H),str(f),str(f+1)],stdout=subprocess.PIPE).stdout; return Image.frombytes('RGB',(W,H),b),time.time()-t
with ThreadPoolExecutor(4) as ex: r=list(ex.map(one,A))
n=-(-len(A)//c); o=Image.new('RGB',(W*c,H*n))
for k,((im,d),s) in enumerate(zip(r,A)): ImageDraw.Draw(im).text((6,4),f'{s}  {d:.1f}s',fill=(255,255,0)); o.paste(im,(W*(k%c),H*(k//c)))
o.save(out)
