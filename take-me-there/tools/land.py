# Builds data/land/<country>.json.gz from a Wikivoyage export: every place with its contact details, every town with
# its weather, photographs and local apps, and what each country guide says about apps, money and manners.
# Usage: python3 land.py <folder with w.parquet, y.parquet, parse.py and lst.py's map package> <output folder>
import sys, re, json, gzip, os, unicodedata, subprocess, collections, duckdb
from concurrent.futures import ProcessPoolExecutor
SRC, OUT = sys.argv[1], sys.argv[2]; sys.path.insert(0, SRC); os.chdir(SRC)
from parse import S, tpl, split, cl

IMG = re.compile(r'\[\[(?:File|Image):([^|\]]+)((?:\|(?:[^\[\]]|\[\[[^\]]*\]\])*)*)\]\]', re.I)
okpic = lambda f: bool(re.search(r'\.(jpe?g|png|webp)$', f, re.I)) and not re.search(r'\b(?:map|logo|flag|plan|coat of arms|diagram|icon|route|chart|seal|locator|sign)\b', f.replace('_', ' '), re.I)
fn = lambda f: (lambda s: s[:1].upper() + s[1:])(re.sub(r'^(File|Image):', '', f.strip()).replace(' ', '_'))
STORE = re.compile(r'play\.google\.com|apps\.apple\.com|itunes\.apple\.com')

def sections(t):
    out, path = [], []
    last = 0; head = ''
    for m in re.finditer(r'(?m)^(=+)\s*(.*?)\s*=+\s*$', t):
        out.append((head, t[last:m.start()])); last = m.end(); lv = len(m[1])
        path = [p for p in path if p[0] < lv] + [(lv, cl(m[2]).lower())]; head = '/'.join(p[1] for p in path)
    return out + [(head, t[last:])]
def drop(t):  # leave only running text: no templates, tables or pictures
    t = re.sub(r'<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>', '', t, flags=re.S); o, i = '', 0
    t = re.sub(r'\{\{(?:cbignore|dead link)[^}]*\}\}', '', t, flags=re.I)
    t = re.sub(r'\{\{(?:km|mi|m|ft)\|([\d.,]+)[^}]*\}\}', lambda m: m[1] + ' ' + m[0][2:].split('|')[0], t)
    t = re.sub(r'\{\{(USD|EUR|GBP|JPY|INR|NZD|AUD|CNY|SGD)\|([\d.,–-]+)[^}]*\}\}', r'\1 \2', t)
    while i < len(t):
        if t[i:i + 2] == '{{':
            b = tpl(t, i)
            if b is None: i += 2; continue
            i += len(b) + 4
        else: o += t[i]; i += 1
    o = re.sub(r'\{\|.*?\|\}', '', o, flags=re.S); return IMG.sub('', o)
SENT = re.compile(r'(?<=[.!?])["\')\]]*\s+(?=[A-Z0-9\'"\[(])')
ABBR = re.compile(r'(?:\b(?:e\.g|i\.e|etc|approx|incl|St|Mr|Mrs|Dr|No|vs|ca|a\.m|p\.m|min|max)\.)$')
def sents(t):
    for line in t.split('\n'):
        line = line.strip().lstrip('*#:; ')
        if not line: continue
        buf = ''
        for s in SENT.split(line):
            buf = (buf + ' ' + s).strip()
            if ABBR.search(buf): continue
            yield buf; buf = ''
        if buf: yield buf
GEN = re.compile(r'^(?:here|website|official website|link|android|ios|iphone|google play|play store|apple store|app store|google play store|apple app store|appstore|itunes|web|app|apps|mobile app|smartphone app|this app|the app|site|online|homepage|download|\W*|\d+)$', re.I)
def apps(secs):
    out, seen = [], set()
    for head, body in secs:
        if not re.match(r'(?:get around|get in|buy|eat|connect|cope|drink|talk|understand)', head): continue
        for s in sents(drop(body)):
            if not re.search(r'\bapps?\b', s, re.I) or len(s) > 900: continue
            L = re.findall(r'\[(https?://[^\s\]]+)\s*([^\]]*)\]', s); say = cl(s)
            if len(say) > 330 or len(say) < 25: continue
            named = [(cl(b).strip(), u) for u, b in L if cl(b).strip() and not GEN.match(cl(b).strip())]
            bold = [cl(x) for x in re.findall(r"'''(.+?)'''", s)]
            store = next((u for u, _ in L if STORE.search(u)), '')
            pick = None
            for n, u in named:
                if re.search(r'\b' + re.escape(n) + r"\W{0,3}(?:\w+\W+){0,3}app|\bapps?\b(?:\W+\w+){0,6}\W+" + re.escape(n), say, re.I) or STORE.search(u): pick = (n, u); break
            if not pick:
                m = re.search(r"\b((?:[A-Z][\w.-]*|HSL|MRT)(?: (?:[A-Z][\w.-]*|\d+))?) (?:mobile |smartphone |booking |taxi )?[Aa]pp\b", say)
                if m and m[1].split()[0].lower() not in ('the', 'this', 'their', 'an', 'a', 'its', 'mobile', 'smartphone', 'another', 'free', 'official', 'android', 'google', 'apple', 'your', 'some', 'many', 'most', 'these', 'there', 'by', 'you', 'using', 'use', 'taxi', 'download', 'and', 'or', 'if', 'phone', 'any', 'no', 'our', 'all'): pick = (m[1], store or (L[0][1] and L[0][0] if L else ''))
                elif bold and store: pick = (bold[0], store)
            if not pick: continue
            n = re.sub(r'\s+(?:mobile |smartphone )?apps?$', '', pick[0], flags=re.I).strip(' .,"')
            if not 2 <= len(n) <= 34 or not (n[0].isupper() or n[1:3].find('-') >= 0) or GEN.match(n) or re.search(r'-style|^(?:SGx|Mony|Australian ETA|Indicator)$|\b(?:visa|eta|passport|immigration)\b', n, re.I): continue
            if any(n.lower().startswith(z) or z.startswith(n.lower()) for z in seen): continue
            seen.add(n.lower()); out.append([n, pick[1] if pick[1].startswith('http') else '', say])
    return out[:8]
def climate(t):
    m = re.search(r'\{\{\s*climate chart', t, re.I)
    if not m: return None
    b = tpl(t, m.start()) or ''; b = re.sub(r'\{\{[^{}]*\}\}|<[^>]*>', '', b)
    N = [float(re.sub(r'\s', '', x).replace('−', '-').replace('–', '-')) for x in re.findall(r'\|\s*([−–-]?\s*\d+(?:\.\d+)?)\s*(?=\||$|\n)', '|' + b.split('|', 2)[-1] + '\n')]
    if len(N) < 36: return None
    N = N[:36]
    if re.search(r'units?\s*=\s*imperial', b, re.I): N = [round((x - 32) / 1.8) if i % 3 < 2 else round(x * 25.4) for i, x in enumerate(N)]
    R = [[round(N[i * 3]), round(N[i * 3 + 1]), round(N[i * 3 + 2])] for i in range(12)]
    return R if all(-70 < a <= b < 60 and 0 <= c < 2500 for a, b, c in R) else None
# The guide's own short list for a region: its best towns and sights, each with the line that says why.
def best(secs):
    # How often the parts about seeing and doing, not the parts about transport, bring a name up again.
    out, seen, told = [], set(), ' '.join(b for h, b in secs if re.match(r'(?:intro|understand|see|do|itinerar|buy|eat|sleep)', h))
    for head, body in secs:
        if not re.match(r'(?:cities|towns|cities and towns|towns and villages|cities, towns and villages|cities and villages|islands|other destinations|destinations|villages)$', head.split('/')[-1]): continue
        for it in re.split(r'(?m)^\*+', re.sub(r'<!--.*?-->', '', body, flags=re.S))[1:]:
            m = re.search(r'\[\[(?!(?:File|Image):)([^|\]#]+)', it); nm = re.search(r'name\s*=\s*([^|}\n]+)', it); n = (m[1] if m else cl(nm[1]) if nm else '').strip().replace('_', ' ')
            if not 2 < len(n) < 60 or n in seen: continue
            la, lo = (re.search(k + r'\s*=\s*(-?\d+(?:\.\d+)?)', it) for k in ('lat', 'long')); d = it.split('}}', 1)[1] if '{{' in it and '}}' in it else it.split(']]', 1)[-1]
            d = re.sub(r'^[\s—–:,-]*(?:\([^)]*\))?[\s—–:,-]*', '', cl(re.sub(r'&[mn]dash;', ' ', d))).strip(); d = re.sub(r'^and\s+[—–-]\s*|\s*See also:?\s*$', '', d); d = d if len(d) < 190 else d[:190].rsplit(' ', 1)[0] + '…'
            seen.add(n); out.append([n, float(la[1]) if la else None, float(lo[1]) if lo else None, d, min(12, told.count(n))])
    return out[:24]
# Warnings a family would want to hear, one sentence for each subject, exactly as the guide puts it.
CARE = [('boat', r'life ?(?:jacket|vest)|boat (?:operator|safety|accident)|overcrowded (?:boat|ferr)'), ('water', r'tap water|bottled water|drinking water|water is (?:not )?(?:safe|potable)'), ('bugs', r'malaria|dengue|mosquito(?!\w* bites\.$)'), ('swim', r'rip ?(?:tide|current)|strong current|undertow|drown|riptide|jellyfish'), ('dress', r'dress (?:modestly|code|conservatively)|cover (?:your|their|the) (?:shoulders|knees|legs|head)|shoulders and knees|remove (?:your )?shoes|take off (?:your )?shoes'), ('height', r'altitude sickness|acute mountain|acclimati[sz]e'), ('strike', r'hartal|\bbandhs?\b|general strike|strikes? (?:are|can)'), ('road', r'(?:drivers?|driving|roads?|traffic)[^.]{0,60}(?:dangerous|reckless|hazard|narrow|winding|chaotic|treacherous)|seat ?belts?'), ('animals', r'stray dogs?|monkeys? (?:can|will|may|are|steal|snatch)|leech|snakes?\b'), ('sun', r'sunburn|sunscreen|heat ?stroke|sun ?block|harshness of the|stay hydrated|drink (?:plenty|lots) of'), ('scam', r'\bscams?\b|\btouts?\b|overcharg'), ('call', r'\b(?:emergency|police|ambulance)\b[^.]{0,90}(?<![\d,.])(?:1\d\d|999|911|000)(?![\d,.]\d|\d)'),]
DO = re.compile(r'^(?:always|never|avoid|do not|don.t|wear|use|carry|insist|bring|drink|cover|while|take|be |only|if |for |dial|call|mosquito)|\b(?:should|must|insist|always|never|avoid|advis\w+|recommend\w*|not safe|is safe|generally safe|drinkable|endemic|dial|call)\b', re.I)
def care(secs):
    o, told = {}, {}
    for head, body in secs:
        if not re.match(r'(?:stay safe|stay healthy|respect|cope|connect)', head): continue
        for q in (cl(x) for x in sents(drop(body))):
            if not 30 < len(q) < 330: continue
            for k, rx in CARE:
                if not re.search(rx, q, re.I): continue
                if k not in told and DO.search(q): told[k] = q  # advice to follow beats a remark
                elif k not in o: o[k] = q
                break
    return {**o, **told}
SICK = re.compile(r'\b(?:hospital|medical cent(?:er|re)|clinic)\b', re.I); NOTSICK = re.compile(r'\b(?:eye|dental|dentist|animal|vet\w*|pet|ayurved\w*|former|old|museum|hotel|bar|cosmetic|skin|fertility|chapel|cancer|maternity|mental|psychiatr\w*|homoeo\w*|homeo\w*|bus|station|stop|road|street)\b', re.I)
def sick(t):
    out = []
    for m in re.finditer(r'\{\{\s*(?:listing|see|do|buy|marker)\b', t, re.I):
        b = tpl(t, m.start())
        if not b or not SICK.search(b[:260]): continue
        f = {k.strip().lower(): v.strip() for k, e, v in (p.partition('=') for p in split(b)[1:]) if e}; n = cl(f.get('name', ''))
        if not SICK.search(n) or NOTSICK.search(n) or len(n) > 70: continue
        try: la, lo = round(float(f.get('lat', '')), 4), round(float(f.get('long', '')), 4)
        except: la = lo = None
        out.append([n, cl(f.get('phone', ''))[:50], la, lo, cl(f.get('address', ''))[:80]])
    return sorted(out, key=lambda h: -(bool(h[1]) + bool(h[2])))[:3]
# The running text of a guide without its listings, in small letters, to see which sights the writers keep coming back to.
def prose(t):
    t = re.sub(r'\{\{\s*(?:listing|see|do|eat|buy|drink|sleep|go)\b[^{}]*(?:\{\{[^{}]*\}\}[^{}]*)*\}\}', ' ', t, flags=re.I); return re.sub(r'\s+', ' ', t)[:120000].lower()
# Whole sentences from the parts of a guide about seeing and doing. When one names a sight, it is a second traveller's word on it.
def talk(secs):
    return [x for h, b in secs if re.match(r'(?:intro|understand|see|do|itinerar|eat|landscape|history)', h) for x in (cl(s).strip() for s in sents(drop(b))) if 45 < len(x) < 260 and x[0].isupper() and x[-1] in '.!' and not re.search(r'https?:|\{|\}|\||\bsee below\b|\blisted\b|\bthis (?:article|guide|section|page)\b', x)][:400]
def go(r):
    url, ti, t, date = r; L = []
    for m in S.finditer(t):
        b = tpl(t, m.start())
        if not b: continue
        f = {}
        for p in split(b)[1:]:
            k, e, v = p.partition('=')
            if e: f[k.strip().lower()] = v.strip()
        k = m[1].lower(); k = f.get('type', k) if k == 'listing' else k
        if k not in ('see', 'do', 'eat'): continue
        try: la, lo = float(f.get('lat', '')), float(f.get('long', ''))
        except: la = lo = None
        nm = cl(f.get('name', '')); d = cl(f.get('content') or f.get('description') or '')
        if nm and len(d) > 30: L.append((k, nm, la, lo, d, ti, f.get('image', ''), f.get('lastedit', ''), f.get('wikidata', ''), cl(f.get('hours', '')), cl(f.get('price', '')), cl(f.get('phone', '')), cl(f.get('email', '')), cl(f.get('address', '')), f.get('url', '')))
    sec = sections(t); body = drop(sec[0][1]); intro = [cl(s) for s in sents(body)][:4]
    ban = re.search(r'\{\{\s*page ?banner\s*\|\s*([^|}=]+?)\s*(?=[|}])', t, re.I)
    pics = [[fn(m[1]), cl(re.split(r'\|', re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', m[2]))[-1])[:140]] for m in IMG.finditer(t) if okpic(m[1])]
    links = {x.strip().replace('_', ' ').split('/')[0] for x in re.findall(r'\[\[([^|\]#:]+)', t)}
    pick = lambda heads, rx=None, n=2, cap=420: [x for h, b in sec if re.search(heads, h) for x in [cl(s) for s in sents(drop(b))] if 30 < len(x) < cap and (not rx or re.search(rx, x, re.I))][:n]
    know = {'tip': pick(r'(^|/)tipping', None, 2) or pick(r'^(buy|eat)', r'\btip(s|ping)?\b|service charge', 2), 'money': pick(r'^buy', r'\b(credit cards?|debit cards?|cash|ATMs?|contactless)\b', 2), 'manners': pick(r'^respect', None, 3), 'sim': pick(r'^connect', r'\b(SIM|eSIM|prepaid|roaming)\b', 2), 'power': pick(r'electricity', None, 1), 'talk': pick(r'^talk', r'English', 1)}
    qs = set(re.findall(r'wikidata\s*=\s*(Q\d+)', t))
    return dict(ti=ti, url=url, L=L, intro=intro, ban=fn(ban[1]) if ban and okpic(ban[1]) else '', pics=pics[:14], cl=climate(t), apps=apps(sec), links=links, know=know, around=pick(r'^get around', None, 2, 330), best=best(sec), prose=prose(t), talk=talk(sec), care=care(sec), sick=sick(t), date=str(date)[:10], qs=qs)

if __name__ == '__main__':
    import runpy
    A = {t: (a, b) for t, a, b in duckdb.sql("select title,lat,lon from 'y.parquet'").fetchall()}
    R = duckdb.sql("select url,title,article_body_wikitext,date_modified from 'w.parquet' where article_body_wikitext is not null").fetchall()
    with ProcessPoolExecutor() as x: P = list(x.map(go, R, chunksize=100))
    src = open('lst.py').read(); ns = {}; exec(src[:src.index('out=[];seen=set()')].replace("L=json.load(open('list.json'));", ''), ns); cc = ns['cc']
    into = collections.Counter(l for p in P for l in p['links'])
    # How often guides to other countries mention a town: a fairer measure of fame than how busy its own editors are.
    home = {p['ti'].split('/')[0]: cc(*A[p['ti']]) for p in P if p['ti'] in A}; abroad = collections.Counter(l for p in P if p['ti'] in A for l in p['links'] if home.get(l) and home.get(p['ti'].split('/')[0]) != home[l])
    qn = collections.Counter(q for p in P for q in p['qs'])
    main = lambda ti: ti.split('/')[0]
    over = {t: (x or '').replace('_', ' ') for t, x in duckdb.sql("select title,parent_name from 'w.parquet'").fetchall()}
    def above(t):
        o = []
        while over.get(t) and over[t] not in o and len(o) < 4: t = over[t]; o.append(t)
        return o
    # A name that several towns share, like Presidential Palace, needs the town beside it before a sentence counts as being about it.
    plain = lambda n: re.sub(r'\s*\(.*?\)', '', n).lower(); same = collections.Counter(z for p in P for z in {plain(q[1]) for q in p['L']})
    lands = collections.defaultdict(lambda: {'t': {}, 'p': []}); seen = set(); info = {p['ti']: p for p in P}
    for p in P:
        for pos, (k, n, a, b, d, ti, im, le, wd, hr, pr, ph, em, ad, web) in enumerate(p['L']):
            ex = a is not None and -90 <= a <= 90 and -180 <= b <= 180 and not (a == 0 and b == 0)
            if ex and ti in A and abs(a - A[ti][0]) > 8: ex = False
            if not ex:
                if ti not in A: continue
                a, b = A[ti]
            if re.search(r'permanently closed|closed permanently|has closed|closed down|\bstrip club|brothel|escort', d, re.I): continue
            h = (n.lower(), round(a, 1), round(b, 1))
            if h in seen: continue
            seen.add(h)
            c = cc(a, b)
            if not c: continue
            if len(d) > 340:
                q = d[:340]; j = q.rfind('. '); d = q[:j + 1] if j > 120 else q.rsplit(' ', 1)[0] + '…'
            im = fn(im) if im and re.search(r'\.(jpe?g|png|webp)$', im.strip(), re.I) else ''
            wd = wd if re.fullmatch(r'Q\d+', wd) else ''; web = web if re.match(r'https?://[^\s"<>]+$', web) else ''
            em = (re.findall(r'[\w.+-]+@[\w-]+\.[\w.-]+', em) or [''])[0].rstrip('.')
            rank = sum(1 for z in p['L'][:pos] if z[0] == k)
            low = re.sub(r'\s*\(.*?\)', '', n).lower(); said = 0
            if k[0] != 'e' and len(low) > 6 and (' ' in low or len(low) > 9): said = min(4, sum(min(2, info[z]['prose'].count(low)) for z in {ti, main(ti), *above(main(ti))} if z in info))
            words = []
            if said:
                for z in dict.fromkeys((main(ti), *above(main(ti)))):
                    if z in info: words += [[x, z] for x in info[z]['talk'] if low in x.lower() and (z == main(ti) or same[low] < 2 or re.sub(r' \(.*', '', main(ti)) in x) and x[:60] not in d and d[:60] not in x][:2]
            lands[c]['p'].append([k[0], n[:90], round(a, 4), round(b, 4), int(ex), d, main(ti), im, le[:4], wd, hr[:120], pr[:110], ph[:60], em[:80], ad[:110], web[:220], rank, qn[wd] if wd else 0, said, *([words[:4]] if words else [])])
    # The regions a town belongs to, so that "Lapland" or "Kerala" can be asked for by name.
    par = {t: (x or '').replace('_', ' ') for t, x in duckdb.sql("select title,parent_name from 'w.parquet'").fetchall()}
    STOP = {'Asia', 'Europe', 'Africa', 'North America', 'South America', 'Oceania', 'Antarctica', 'Southeast Asia', 'East Asia', 'South Asia', 'Middle East', 'Central Asia', 'Caribbean', 'Central America', 'Nordic countries', 'Balkans', 'Central Europe', 'Southern Africa', 'East Africa', 'West Africa', 'North Africa', 'Britain and Ireland', 'France and Benelux', 'Baltic states', 'Iberia', 'Caucasus', 'Other destinations', ''}
    ALSO = {'Congo': ['Republic of the Congo'], 'DR Congo': ['Democratic Republic of the Congo'], 'Georgia': ['Georgia (country)'], 'United States': ['United States of America'], 'Macao': ['Macau'], 'Cabo Verde': ['Cape Verde'], 'Bahamas': ['The Bahamas'], 'Gambia': ['The Gambia'], 'China': ['Mainland China'], 'Taiwan': ['Taiwan'], 'Greenland': ['Greenland'], 'Åland': ['Finland']}
    def up(t, c):
        o = []; x = par.get(t, ''); C = {c, *ALSO.get(c, ())}
        while x and x not in STOP and x not in C and x not in o and len(o) < 8: o.append(x); x = par.get(x, '')
        if x not in C: return []
        return [re.sub(r' \([^)]*\)$', '', z) for z in o]
    n = 0; names = {}; where = {}
    for c, o in lands.items():
        by = collections.defaultdict(list)
        for q in o['p']: by[q[6]].append(q)
        for t, L in by.items():
            i = info.get(t); a = A.get(t)
            if not a: a = (sorted(q[2] for q in L)[len(L) // 2], sorted(q[3] for q in L)[len(L) // 2])
            o['t'][t] = {'la': round(a[0], 4), 'lo': round(a[1], 4), 'w': into[t], 'f': abroad[t], 'r': [z for z in up(t, c) if z != t]}
            if i:
                more = [z for z in i['pics']]
                o['t'][t].update({k: v for k, v in dict(b=i['ban'], i=i['intro'][:3], cl=i['cl'], a=i['apps'], g=i['around'], sf=i['care'], ho=i['sick'], m=more, u=i['url'].split('/wiki/')[-1], y=i['date']).items() if v})
        g = info.get({'Congo': 'Republic of the Congo', 'DR Congo': 'Democratic Republic of the Congo', 'Georgia': 'Georgia (country)', 'United States': 'United States of America', 'Czech Republic': 'Czech Republic', 'Macao': 'Macau', 'Cabo Verde': 'Cape Verde', 'Ireland': 'Ireland', 'Bahamas': 'The Bahamas', 'Gambia': 'The Gambia'}.get(c, c)) or info.get('The ' + c)
        if g: o['k'] = {**{k: v for k, v in g['know'].items() if v}, 'a': g['apps'], 'g': g['around'], 'u': g['url'].split('/wiki/')[-1], 'y': g['date'], 'i': g['intro'][:2]}
        # Every region of the country with its own short list and warnings, the country itself first.
        gt = g['ti'] if g else c; Z = {}
        for z in {gt, *(x for t in o['t'] for x in up(t, c))}:
            i = info.get(z) or info.get(z + ' (region)')
            if i and (i['best'] or i['care']): Z[c if z == gt else z] = {k: v for k, v in (('b', i['best']), ('s', i['care'])) if v}
        o['z'] = Z
        where[c] = [c, c, 'c', 9999]
        R = collections.Counter(z for t in o['t'].values() for z in t['r'])
        for z, m in R.items():
            if m > 1 and z not in lands: where.setdefault(z + '|' + c, [z, c, 'r', into[z] + m])
        for t, v in o['t'].items():
            if t not in lands and (v['w'] >= 3 or len(by[t]) >= 8): where[t + '|' + c] = [t, c, 't', v['w'] + len(by[t])]
        slug = re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', c).encode('ascii', 'ignore').decode().lower()).strip('-')
        names[c] = slug; raw = json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode(); z = gzip.compress(raw, 9, mtime=0); open(f'{OUT}/{slug}.json.gz', 'wb').write(z); n += len(z)
    json.dump(names, open(f'{OUT}/index.json', 'w'), ensure_ascii=False)
    json.dump(sorted(where.values(), key=lambda z: -z[3]), open(f'{OUT}/../../public/where.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(where), 'names to look up;', len(names), 'countries', sum(len(o['p']) for o in lands.values()), 'places', round(n / 1e6, 1), 'MB', 'towns with weather', sum(1 for o in lands.values() for t in o['t'].values() if t.get('cl')), 'with apps', sum(1 for o in lands.values() for t in o['t'].values() if t.get('a')), 'countries with guide', sum(1 for o in lands.values() if o.get('k')))
