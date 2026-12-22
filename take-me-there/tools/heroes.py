# Saves the experience photographs at two sizes, so the front page does not lean on Wikimedia's servers.
import json, io, os, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
P = json.load(open('public/photos.json')); E = json.load(open('public/experiences.json'))
def one(e):
    p = P[e['p']]; f = p['f']; name = f.split('/')[-1]
    if os.path.exists(f"public/img/{e['id']}-960.webp"): return 0
    u = f"https://thumb.wikimedia.org/wikipedia/commons/thumb/{f}/1920px-{name}" if p['w'] > 1920 else f"https://upload.wikimedia.org/wikipedia/commons/{f}"
    for t in range(3):
        try:
            b = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'take-me-there-build/1.0'}), timeout=20).read(); break
        except Exception as x: err = x; time.sleep(6)
    else: return print(e['id'], err)
    im = Image.open(io.BytesIO(b)).convert('RGB')
    for w in (1920, 960):
        k = min(1, w / im.width); im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(f"public/img/{e['id']}-{w}.webp", quality=76, method=4)
with ThreadPoolExecutor(3) as x: list(x.map(one, E))
print(len(os.listdir('public/img')))
