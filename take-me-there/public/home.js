// The front page. One sentence starts a trip; everything below shows what the site checks before anyone leaves home.
import { $, $$, esc, main, calm, go, toast, onLeave, many, EXPS, shot } from '/app.js';
import { stipple } from '/stipple.js';
import { crafts, HELLO, PAL } from '/crafts.js';
import { ear } from '/voice.js';
const TILES = [['sport', '#7A52FF', 'Boys playing football on a square in Egypt'], ['hotspring', '#FF7A1A', 'A snow monkey in a hot spring in Japan'], ['tea', '#FF4F92', 'Two tea pickers in Nuwara Eliya, Sri Lanka']];
// The big picture. Ten real photographs, each redrawn in a craft from the place it was taken. A new one opens every day and on every visit.
const ART = [
  ['festivals', 'powder', 'Drawn in thrown powder, like Holi itself.', PAL.powder, [.62, .5]],
  ['terraces', 'contour', 'Drawn in contour lines, like a map of the hill.', PAL.contour, [.5, .5]],
  ['safari', 'beads', 'Drawn in glass beads, like Maasai jewellery.', PAL.beads, [.66, .5], [[.63, .42], [.7, .5]]],
  ['blossom', 'wood', 'Cut in wood, like a Japanese print.', PAL.wood, [.6, .5]],
  ['kayak', 'stitch', 'Sewn in running stitch, like a Bengali kantha quilt.', PAL.stitch, [.62, .5], [[.68, .42], [.55, .68]]],
  ['streetfood', 'words', `Written in hello, in ${HELLO.length} languages.`, PAL.words, [.5, .5], [[.6, .66], [.6, .74]]],
  ['lighthouses', 'knit', 'Knitted, like a Norwegian sweater.', PAL.knit, [.62, .5]],
  ['ruins', 'weave', 'Woven, like cloth from the Andes.', PAL.weave, [.6, .5]],
  ['balloon', 'tile', 'Laid in star and cross tiles, like an old Anatolian palace.', PAL.tile, [.6, .5]],
  ['rail', 'engrave', 'Engraved, like an old Swiss stamp.', PAL.engrave, [.6, .5], [[.6, .62], [.56, .74]]]];
const today = () => { let n = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); try { const k = 'tmt-art', v = +localStorage[k] || 0; localStorage[k] = v + 1; n += v; } catch { } return n % ART.length; };
// Six things the site looks into. Each example is a real answer it gave, with the page it came from.
const CHECKS = [
  ['on', 'What is on that week', 'A feast can be the best day of a trip, or the day everything is shut.', 'rivercruise', 'Alappuzha’s big snake boat race likely falls on Saturday 14 August.', 'https://alappuzha.nic.in/en/nehru-trophy-boat-race/', 'alappuzha.nic.in'],
  ['safe', 'What goes wrong there', 'Weather, scams, health and the number to call, from official pages first.', 'terraces', 'Dengue is widespread in the monsoon. The emergency number is 112.', 'https://www.smartraveller.gov.au/destinations/asia/india', 'smartraveller.gov.au'],
  ['cover', 'What insurance must cover', 'Questions to send any insurer, worked out from your stops and your family.', 'hike', '“If officials close Munnar or its roads, do you pay for unused hotels, transport and tickets?”', '', 'From a check of a trip through Kerala'],
  ['open', 'If they are open that day', 'An agent opens their own website, shows you every step and never pays.', 'temples', 'Tuesday to Sunday, 10:00 to 18:00. Last entry 17:40. A normal ticket is €10.', 'https://www.panteaonacional.gov.pt/visitar', 'panteaonacional.gov.pt'],
  ['slow', 'One slow thing a day', 'Small walks, benches and cafés, for a trip that is also a rest.', 'tea', 'Walk the fishing lanes behind Marari beach early, while the nets are being mended.', 'https://www.lifeisoutside.com/marari-resorts/', 'lifeisoutside.com'],
  ['way', 'The way between stops', 'The shortest order, honest travel times, and a warning when a day is mostly road.', 'rail', 'Day 3 is mostly road: 179 km from Thiruvananthapuram to Kochi.', '', 'From a trip through Kerala']];
// Who is going changes what matters. Each line under a name is something the site really raises for that trip, with the page it comes from.
const WHO = [
  ['On your own', 'solo', '', 'Arashiyama bamboo forest', 'Japan in April, 10 slow days, on my own', ['Your first night is planned to the door, before you fly.', 'One tap shares the plan with someone at home.', 'It gives you Japan’s visitor hotline, answered in English day and night.', 'It asks if you want company, or quiet.'], 'https://www.japan.travel/en/plan/hotline/', 'japan.travel'],
  ['Friends', '', '#FF4F92', '', '5 friends, Portugal, 6 days in June', 'It brings up the budget first. In a US survey, only one group in four had done that.', 'https://www.experian.com/blogs/ask-experian/survey-financial-stress-of-traveling-with-friends/', 'experian.com'],
  ['Uni group', '', '#FF7A1A', '', 'Uni group of 16, France, 5 days in May', 'It knows the Louvre takes groups by booking only, and charges €90 for it.', 'https://www.louvre.fr/en/visit/visit-as-a-group/leisure-groups', 'louvre.fr'],
  ['Family', 'wide', '#12B5A0', '', 'Kerala, 7 days in August, with my parents and a toddler', 'It spots the hill road on day 5 and plans the stops, warns about August’s rain, and reminds you to ask for child-size life jackets.', '', 'From this trip'],
  ['Expedition', 'wide pic', '', 'Gokyo Ri', 'Climbing expedition of 6 in Nepal, 16 days in October', 'It knows about Nepal’s fee for each climber and peak, and the deposit a team leaves for its rubbish.', 'https://tourismdepartment.gov.np/pages/mountaineering-fee/', 'tourismdepartment.gov.np'],
  ['Field team', 'wide pic', '', 'Diver in an ice tube', 'Field team of 5 biologists, Madagascar, 14 days in October', 'It names the ministry that grants research permits and how long that takes, and lists the papers your samples may need.', 'https://www.environnement.mg/', 'environnement.mg']];
const TRY = ['Kerala, 7 days from 9 August, with my parents', 'Somewhere quiet in Japan in May', 'Peru for Inti Raymi, 10 days'];
const BLOCK = ['#7A52FF', '#FF7A1A', '#FF4F92', '#12B5A0', '#3D5BD9'];
const mic = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>', cred = p => p ? `${esc(p.t || '')}${p.t ? '. ' : ''}Photo: ${p.credit}` : '';
const hold = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="on" d="M9 6v12M15 6v12"/><path class="off" d="M8 5.5v13l11-6.5z"/></svg>';
const when = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export async function home(live) {
  const t0 = today(), art = ART.map((_, i) => ART[(t0 + i) % ART.length]).map(([id, kind, line, pal, focus, at]) => ({ id, kind, line, pal, focus, at, p: shot(id, 1920) })).map(a => ({ ...a, src: a.p.src })), sky = shot('aurora', 1920);
  main.innerHTML = `
  <div class="lh"><div class="lpic"><img src="${art[0].src}" alt="" fetchpriority="high"></div>
    <div class="lhi"><h1>Land like you’ve been there before</h1>
      <form class="lask"><label for="lq">Where, when and who with?</label><div><textarea id="lq" rows="1" maxlength="500" placeholder="${esc(innerWidth < 600 ? 'Kerala, 7 days' : TRY[0])}" enterkeyhint="go"></textarea><button type="button" class="mic" aria-label="Say it" aria-pressed="false">${mic}</button><button class="pill">Plan it</button></div></form>
      <p class="ltry">${TRY.slice(1).map(t => `<button type="button" data-try="${esc(t)}">${esc(t)}</button>`).join('')}</p></div>
    <div class="ltl">${TILES.map(([k, c, a]) => { const e = EXPS.find(e => e.id == k); return `<a href="/do/${k}" style="background:${c}" aria-label="${esc(e.n)}"><img src="/img/d-${k}.webp" alt="${esc(a)}"><img class="tr" src="/img/t-${k}.webp" alt="" loading="lazy"></a>`; }).join('')}</div>
    <div class="lart"><p class="lcr"></p><button type="button" data-hold aria-pressed="false" aria-label="Stop changing the picture">${hold}</button><button type="button" data-next aria-label="Show the next picture"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></div></div>

  <section class="lchk" aria-labelledby="l1"><div class="lcard"><h2 id="l1" class="mono">Before you go, it checks</h2><ul>${CHECKS.map(([k, t, d, , ex, u, from], i) => `<li><button data-k="${i}" aria-expanded="${!i}">${esc(t)}</button><div><p>${esc(d)}</p></div></li>`).join('')}</ul><a class="pill" href="/plan">Try it on your trip</a></div>
    <div class="lpan"></div></section>

  <section class="lwho" aria-labelledby="l6"><div class="lhead"><h2 id="l6">However you travel</h2><p>Tell it who is going. A person alone, a class of thirty and a field team need different trips.</p></div><div>${WHO.map(([n, k, c, ph, ask, say, u, from]) => { const p = ph ? shot(ph, 1920) : null, dark = !c; return `<article class="${k}" style="--c:${c || 'var(--plum)'};--i:${dark ? '#fff' : 'var(--night)'}">${p ? `<img src="${p.src}" alt="${esc(p.t)}, ${esc(p.c)}" loading="lazy">` : ''}<h3>${esc(n)}</h3>${Array.isArray(say) ? `<ul>${say.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : `<p>${esc(say)}</p>`}<a class="ask" href="/plan?q=${encodeURIComponent(ask)}">“${esc(ask)}”</a><small>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(from)}</a>` : esc(from)}${p ? `. ${cred(p)}` : ''}</small></article>`; }).join('')}</div></section>

  <section class="lnext" aria-labelledby="l2" hidden><div class="lhead"><h2 id="l2">The world is about to celebrate</h2><p>Not planning anything? Start from a day worth being there for.</p></div><ol tabindex="0" aria-label="Upcoming festivals"></ol></section>

  <section class="lwall" aria-labelledby="l3"><div class="lhead"><h2 id="l3">Or start from what you want to do</h2><a class="pill line" href="/explore">See all ${EXPS.length}</a></div><div>${['balloon', 'glowworms', 'gorilla', 'salt', 'streetfood', 'whales', 'winter'].map(id => { const e = EXPS.find(e => e.id == id), p = shot(id, 960); return `<a href="/do/${id}"><img src="${p.src}" alt="" loading="lazy"><span><b>${esc(e.n)}</b><small>${many(e.a, 'place', 'places')}</small></span></a>`; }).join('')}</div></section>

  <section class="lcon" aria-labelledby="l7"><h2 id="l7">It also works inside Claude and ChatGPT</h2><div><p>Add one address to your assistant and ask it for a trip. You get the same plan, photographs and permit rules, right in the chat.</p><a class="pill" href="/connect">See how it works</a></div></section>

  <section class="lfree" aria-labelledby="l4"><div class="lpic"><img src="${sky.src}" alt="" loading="lazy"></div><div class="lhead"><h2 id="l4">What it costs</h2></div>
    <div class="lgl"><article><h3 class="mono">Travellers</h3><b>Free</b><ul><li>As many trips as you like</li><li>Five live checks a day</li><li>Reminders in your own calendar</li><li>No account needed</li></ul><a class="pill" href="/plan">Plan a trip</a></article>
      <article><h3 class="mono">Local hosts</h3><b>Free</b><ul><li>Your own page and prices</li><li>Requests go straight to you</li><li>We check that you are real first</li><li>No commission</li></ul><a class="pill line" href="/operators">List my tours</a></article>
      <article><h3 class="mono">Never for sale</h3><b>Your trip</b><ul><li>No insurer, hotel or airline pays to be here</li><li>Nothing is booked or paid without you</li><li>Your plans are never sold</li></ul><a class="pill line" href="/terms">Read the terms</a></article></div><p class="lcr">${cred(sky)}</p></section>
  <section class="lask2" id="lans" hidden aria-labelledby="l5"><div class="lhead"><h2 id="l5">Asked a lot, answered badly</h2><p>Things people search for that few pages explain well. We looked them up, with sources.</p></div><ul></ul></section>`;

  /* the sentence */
  const q = $('#lq'), form = $('.lask'), send = t => { t = t.trim(); if (t.length < 3) return q.focus(); go('/plan?q=' + encodeURIComponent(t)); }, grow = () => { q.style.height = 'auto'; q.style.height = Math.min(132, q.scrollHeight) + 'px'; };
  form.onsubmit = e => { e.preventDefault(); send(q.value || q.placeholder); }; q.oninput = grow; q.onkeydown = e => { if (e.key == 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  $('.ltry').onclick = e => { const b = e.target.closest('[data-try]'); if (b) send(b.dataset.try); };
  const E = ear({ el: () => $('.lask .mic'), box: () => $('#lq'), live, toast, done: t => t && send(t) }); $('.lask .mic').onclick = E.toggle; onLeave(E.stop);
  if (matchMedia('(pointer:fine)').matches) q.focus({ preventScroll: true });

  /* the big picture, changing craft while you look */
  const tell = i => { const a = art[i]; $('.lart .lcr').innerHTML = `<b>${esc(a.line)}</b> ${cred(a.p)}`; }, wide = innerWidth > innerHeight; tell(0);
  const show = crafts($('.lh .lpic'), art, { at: wide ? [.63, .5] : [.62, .6], r: wide ? .34 : .32, still: calm, on: i => live() && tell(i) }), stops = [show.stop], hb = $('[data-hold]'); hb.setAttribute('aria-pressed', String(!!calm));
  hb.onclick = () => { const p = show.pause(); hb.setAttribute('aria-pressed', String(p)); hb.setAttribute('aria-label', p ? 'Keep changing the picture' : 'Stop changing the picture'); }; $('[data-next]').onclick = show.next; if (calm) hb.setAttribute('aria-label', 'Keep changing the picture');
  const later = new IntersectionObserver(L => { if (L.some(x => x.isIntersecting)) { later.disconnect(); if (live()) stops.push(stipple($('.lfree .lpic'), { pal: ['#0C1236', '#3B49C9', '#7CF2B4'], at: [.5, .16], focus: [.5, .4], r: .3, flat: 1, still: calm })); } }, { rootMargin: '300px' }); later.observe($('.lfree'));
  onLeave(() => { later.disconnect(); stops.forEach(f => f()); });

  /* what it checks */
  const pan = $('.lpan'), pick = i => { const [, t, , ph, ex, u, from] = CHECKS[i], p = shot(ph, 1920); $$('.lchk li button').forEach((b, j) => b.setAttribute('aria-expanded', String(i == j))); pan.innerHTML = `<img src="${p.src}" alt="${esc(p.t)}"><div class="lgc"><p class="mono">${esc(t)}</p><p>${esc(ex)}</p><small>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(from)}</a>` : esc(from)}</small></div><p class="lcr">${cred(p)}</p>`; };
  $('.lchk ul').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) pick(+b.dataset.k); }); $('.lchk ul').addEventListener('pointerover', e => { const b = e.target.closest('[data-k]'); if (b && e.pointerType == 'mouse' && b.getAttribute('aria-expanded') != 'true') pick(+b.dataset.k); }); pick(0);

  /* what comes next */
  fetch('/api/days?next=14').then(r => r.json()).then(L => { if (!live() || !Array.isArray(L) || L.length < 3) return; const s = $('.lnext');
    $('ol', s).innerHTML = L.map((x, i) => { const p = x.own ? { src: x.own.im, credit: `<a href="${esc(x.own.src)}" target="_blank" rel="noopener">${esc(x.own.by)}</a>, <a href="${esc(x.own.lu)}" target="_blank" rel="noopener">${esc(x.own.lic)}</a>`, t: '' } : x.ph ? shot(x.ph, 960) : null, [dd, mm] = when(x.d).split(' ');
      return `<li class="fcard${p ? '' : ' np'}${[0, 4].includes(i % 5) ? ' dk' : ''}" style="--c:${BLOCK[i % 5]}">${p ? `<img src="${esc(p.src)}" alt="${esc(p.t || x.n)}" loading="lazy">` : ''}<a href="/plan?q=${encodeURIComponent(`${x.where}${x.where == x.land ? '' : ', ' + x.land}, 7 days from ${when(x.from)}`)}"><time datetime="${x.d}"><b>${dd}</b>${mm}</time><h3>${esc(x.n)}</h3><p class="mono">${esc(x.where)}${x.where == x.land ? '' : ', ' + esc(x.land)}</p><p>${esc(x.line)}${x.maybe ? ' The date can still move.' : ''}</p></a>${p ? `<small>${cred(p)}</small>` : ''}</li>`; }).join(''); s.hidden = false; }).catch(() => { });

  /* pages that answer one question well */
  fetch('/to/list.json').then(r => r.ok ? r.json() : []).then(L => { if (!live() || !L.length) return; $('#lans ul').innerHTML = L.map(x => `<li><a href="/to/${esc(x.s)}" data-hard><b>${esc(x.t)}</b><small>${esc(x.w)}</small></a></li>`).join(''); $('#lans').hidden = false; }).catch(() => { });
}
