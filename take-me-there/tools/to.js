// Builds the answer pages: node tools/to.js
// Each file in content/to holds one question people search for, answered with facts that each name the page they came from.
// The pages are plain HTML, so search engines and assistants can read them without running anything.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), at = (...p) => path.join(root, ...p), HOST = 'https://take-me-there-tau.vercel.app', CHECKED = '2026-12-28';
const P = require(at('public/photos.json')), E = require(at('public/experiences.json')), L = fs.readdirSync(at('content/to')).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(at('content/to', f)))).filter(x => x.facts.length >= 5).sort((a, b) => a.title.localeCompare(b.title));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), day = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const site = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }, safe = u => /^https?:\/\//.test(u || '') ? u : '', from = u => safe(u) ? ` <a class="fr" href="${esc(u)}" target="_blank" rel="noopener">${esc(site(u))}</a>` : '';
const TINT = ['#7A52FF', '#FF7A1A', '#FF4F92', '#12B5A0', '#3D5BD9'], DARK = [0, 4];
// Real photographs only. When we have none of the place itself, the caption says where the picture was taken.
const PH = { 'kayaking-alleppey': 'rivercruise', 'nehru-trophy-boat-race-tickets': 'rivercruise', 'paragliding-vagamon': 'fly', 'paragliding-varkala': 'fly', 'glow-worm-tunnel-lithgow': 'glowworms', 'turtle-watching-rekawa': 'turtles', 'scuba-diving-netrani': 'dive', 'whale-watching-trincomalee': 'whales' };
const NEAR = { rivercruise: 1 }; // pictures taken where the page is about
const shot = s => { const p = P[E.find(e => e.id == PH[s])?.p]; return p && { src: `/img/${PH[s]}-1920.webp`, small: `/img/${PH[s]}-960.webp`, cap: `${NEAR[PH[s]] ? '' : 'Taken elsewhere: '}${esc(p.t)}, ${esc(p.c)}. Photo: <a href="${esc(p.src)}" rel="noopener">${esc(p.by)}</a>, <a href="${esc(p.lu)}" rel="noopener">${esc(p.lic)}</a>`, alt: `${p.t}, ${p.c}` }; };
const shell = fs.readFileSync(at('public/index.html'), 'utf8'), top = shell.slice(shell.indexOf('<a class="skip"'), shell.indexOf('<main')), foot = shell.slice(shell.indexOf('<footer>'), shell.indexOf('</footer>') + 9);
const page = ({ url, title, desc, cls, body, ld, img }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${HOST}${url}">
<meta name="theme-color" content="#170B22">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${HOST}${url}"><meta property="og:image" content="${HOST}${img || '/img/festivals-1920.webp'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="manifest" href="/app.webmanifest">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/home.css">
<link rel="stylesheet" href="/to.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body class="to ${cls}">
${top.trim()}
<main id="main" tabindex="-1">
${body}
</main>
${foot}
<div id="toast" role="status"></div>
<script src="/to.js" type="module"></script>
</body>
</html>
`;
const first = s => { const L = s.match(/.*?[.!?](?=\s|$)\s*/g) || [s]; return (L[0].length < 24 && L[1] ? L[0] + L[1] : L[0]).trim(); };
const crumbs = (...L) => ({ '@type': 'BreadcrumbList', itemListElement: L.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: HOST + u })) });

const one = (x, i) => {
  const url = '/to/' + x.slug, ph = shot(x.slug), short = x.place.split(',')[0].replace(/^near /, ''), cites = [...new Set([...x.facts, ...x.steps, ...x.wrong].map(f => f.u).filter(safe))];
  const G = []; for (const f of x.facts) { const g = G.find(g => g.k == f.k); g ? g.L.push(f) : G.push({ k: f.k, L: [f] }); }
  const body = `
<header class="th${ph ? '' : ' np' + (DARK.includes(i % 5) ? ' dk' : '')}" style="--c:${TINT[i % 5]}">
  ${ph ? `<div class="lpic"><img src="${ph.src}" srcset="${ph.small} 960w, ${ph.src} 1920w" sizes="100vw" alt="${esc(ph.alt)}" fetchpriority="high"></div>` : ''}
  <div><p class="mono">${esc(x.place)}</p><h1>${esc(x.title)}</h1></div>${ph ? `<p class="lcr">${ph.cap}</p>` : ''}
</header>
<section class="ta"><div class="tcard"><h2 class="mono">The short answer</h2><p class="big">${esc(x.answer)}</p>
  <p class="tb"><a class="pill" href="/plan?q=${encodeURIComponent(`${short}, ${x.place.split(', ').at(-1)}, 3 days`)}">Plan a trip around it</a><a class="pill line" href="#ask">Hear from a local host</a></p>
  <p class="soft">Every fact below names the page it came from. We last read them on <time datetime="${CHECKED}">${day(CHECKED)}</time>.</p></div></section>
<section><h2>What to know first</h2><dl class="tf">${G.map(g => `<div><dt>${esc(g.k)}</dt><dd>${g.L.map(f => `<p>${esc(f.v)}${from(f.u)}</p>`).join('')}</dd></div>`).join('')}</dl></section>
<section class="tw"><div><h2>How to do it</h2><ol class="ts">${x.steps.map(s => `<li><p>${esc(s.v)}${from(s.u)}</p></li>`).join('')}</ol></div>
  <div><h2>What goes wrong</h2><ul class="tx">${x.wrong.map(s => `<li>${esc(s.v)}${from(s.u)}</li>`).join('')}</ul></div></section>
<section class="tw"><div><h2>Ask before you pay</h2><ul class="tq">${x.ask.map(q => `<li>${esc(q)}</li>`).join('')}</ul><p class="tb"><button class="pill line" type="button" data-copy>Copy the questions</button></p></div>
  <div><h2>${x.people.length ? 'Who offers it' : 'Who to ask'}</h2>${x.official?.n ? `<p class="to1"><b>${esc(x.official.n)}</b>The official source.${from(x.official.u)}</p>` : ''}${x.people.map(p => `<p class="to1"><b><a href="${esc(p.u)}" target="_blank" rel="noopener nofollow">${esc(p.n)}</a></b>${esc(p.v)}</p>`).join('')}<p class="soft">${x.people.length ? 'Listed because their own website says they offer it. They have not paid to be here, and we have not met or tested them.' : 'We found no business we could list here with confidence.'}</p></div></section>
<section class="tl" id="ask"><div class="tcard"><div><h2>Hear from a local host</h2><p>Tell us when and who is coming. A person reads your request and passes it to hosts who offer this. They answer you directly, by email.</p><p>It is free. Nothing is booked and nothing is paid here. We are new and small, so if you have heard nothing after three days, write to the names above yourself.</p></div>
  <form novalidate data-page="${esc(x.slug)}"><div class="two"><label>Your name<input name="name" autocomplete="name" maxlength="80" required></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="120" required></label></div>
    <div class="two"><label>When<input name="when" maxlength="80" placeholder="Around 14 March"></label><label>How many people<input name="people" type="number" inputmode="numeric" min="1" max="60"></label></div>
    <label>Anything they should know<textarea name="note" rows="3" maxlength="600" placeholder="Ages, how fit you are, languages, budget"></textarea></label><label class="hp" aria-hidden="true">Website<input name="site" tabindex="-1" autocomplete="off"></label>
    <label class="tk"><input type="checkbox" name="agreed" required><span>Pass my name, email and request to local hosts who offer this. It is deleted after 90 days, or sooner if I take it back. <a href="/terms">Terms and privacy</a></span></label>
    <p class="err" role="alert" hidden></p><button class="pill">Send my request</button></form></div></section>
${x.unknown?.length ? `<section class="tu"><h2>What we could not confirm</h2><ul>${x.unknown.map(u => `<li>${esc(u)}</li>`).join('')}</ul></section>` : ''}
<section class="lask2"><div class="lhead"><h2>More answers</h2><a class="pill line" href="/to">See all ${L.length + RULES.length}</a></div><ul>${[...L.slice(L.indexOf(x) + 1), ...L].filter((y, j, A) => y != x && A.indexOf(y) == j).sort((a, b) => (b.place.split(', ').at(-1) == x.place.split(', ').at(-1)) - (a.place.split(', ').at(-1) == x.place.split(', ').at(-1))).slice(0, 6).map(link).join('')}</ul></section>`;
  const ld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: x.title, description: x.answer, url: HOST + url, mainEntityOfPage: HOST + url, datePublished: '2026-12-28', dateModified: CHECKED, inLanguage: 'en', author: { '@type': 'Organization', name: 'Take me there', url: HOST }, publisher: { '@type': 'Organization', name: 'Take me there', url: HOST }, about: { '@type': 'Place', name: x.place }, citation: cites, ...(ph && { image: HOST + ph.src }) }, crumbs(['Take me there', '/'], ['Answers', '/to'], [x.title, url])] };
  return page({ url, title: x.title, desc: x.answer.length > 158 ? x.answer.slice(0, 155).replace(/\s\S*$/, '') + '…' : x.answer, cls: '', body, ld, img: ph?.src });
};
// Pages that compare a rule across countries. The rows come from data/kinds.json, the same file the planner and the connector read.
const K = require(at('data/kinds.json')), where = x => x.area ? `${x.area}, ${x.land}` : /Svalbard|central travel area/.test(x.place || '') ? 'Svalbard, Norway' : x.land == 'many' ? 'More than one country' : x.land, byLand = L => { const M = new Map(); for (const x of [...L].sort((a, b) => (a.land == 'many') - (b.land == 'many') || where(a).localeCompare(where(b)))) M.set(where(x), [...(M.get(where(x)) || []), x]); return [...M]; };
const RULES = [
  { slug: 'research-permits-by-country', title: 'Research permits by country, for foreign field teams', L: K.research, ask: 'Field team of 5, Madagascar, 14 days in October', plan: 'Plan a field season',
    answer: `Ask before you book. Of the ${byLand(K.research).length} places we checked, Iceland is the only one whose rules say that most research on land needs no official permit. At least ten want you to work with a local institution, and many want separate papers before samples leave. The longest notice we found is six months, for the Galápagos.`,
    more: 'Also check three rules that cross borders: access to genetic resources (the <a href="https://absch.cbd.int" target="_blank" rel="noopener">ABS Clearing-House</a> lists each country’s law), <a href="https://cites.org" target="_blank" rel="noopener">CITES</a> papers for protected species, and import rules back home.',
    unknown: ['Any country that is not in this list. That does not mean no permit is needed.', 'Botswana, Bhutan and the federal rules of Malaysia: we found no official page we could rely on.', 'Rules that a park, a region or a community adds on top.'] },
  { slug: 'climbing-permits-by-country', title: 'Climbing permits by country, for expeditions', L: K.climb, ask: 'Climbing expedition of 6 in Nepal, 16 days in October', plan: 'Plan an expedition',
    answer: 'High peaks nearly always need permission before you travel, and it takes months. Denali wants you registered 60 days ahead, India asks for 90, and China gives its office 60 days to answer. China, India, Nepal and Pakistan can each require an officer, a guide or a licensed operator to go with you.',
    unknown: ['Any country that is not in this list. Ask its alpine club first.', 'Whether Carstensz Pyramid is open to climbers this season.', 'Kyrgyzstan, Bolivia and Ecuador: we found no official page we could rely on.'] },
  { slug: 'group-rules-museums-and-trains', title: 'Group rules at museums and on trains, by country', L: K.group, ask: 'Uni group of 16, France, 5 days in May', plan: 'Plan a group trip',
    answer: 'A group often starts at ten people, but the Louvre counts from seven and German railways from six. Some places only let a group in with a booking, and the Uffizi takes 16 people at most. Trains are the good news: several countries sell groups cheaper tickets.',
    unknown: ['The Colosseum’s group rules: the official pages would not load for us.', 'Prices can change. Open the official page before you collect money from anyone.'] },
  { slug: 'helplines-for-travellers-by-country', title: 'Helplines for travellers, by country', L: K.help, ask: 'Japan in April, 10 slow days, on my own', plan: 'Plan a trip on your own',
    answer: 'Save one of these before you land, above all if you travel alone. Most are free, and many answer day and night. Some are for any visitor. Others are for women facing violence or harassment, and each line says which. If you are in danger now, call the local emergency number first.',
    unknown: ['We read these numbers on official pages. We have not rung them.', 'A free number may not work from a foreign SIM card. Test it when you land, if it is not an emergency line.'] }];
const csv = L => [['place', 'about', 'rule', 'ask', 'notice', 'samples', 'group_from', 'official_page', 'exact_words', 'text_from_year', 'checked'], ...L.map(x => [where(x), x.place || '', x.need || x.what, x.who || '', x.lead || '', x.samples || '', x.min || '', x.url, x.quote || '', x.old || '', x.checked || CHECKED])].map(r => r.map(v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n') + '\r\n';
const table = (x, i) => {
  const url = '/to/' + x.slug, G = byLand(x.L), id = n => 'c-' + n.normalize('NFD').replace(/[^A-Za-z]+/g, '-').toLowerCase();
  const item = f => `<div class="ti"><p>${f.place && f.place != 'The whole continent' ? `<b>${esc(f.place)}.</b> ` : ''}${esc(f.need || f.what)}${from(f.url)}</p>${f.who || f.lead || f.samples ? `<ul>${[f.who && `<b>Ask</b> ${esc(f.who)}`, f.lead && `<b>When</b> ${esc(f.lead)}`, f.samples && `<b>Samples</b> ${esc(f.samples)}`].filter(Boolean).map(s => `<li>${s}</li>`).join('')}</ul>` : ''}${f.old ? `<p class="soft">This text dates from ${f.old}. Ask if it still holds.</p>` : ''}${f.quote ? `<details><summary>The exact words</summary><q>${esc(f.quote)}</q></details>` : ''}</div>`;
  const body = `
<header class="th np${DARK.includes(i % 5) ? ' dk' : ''}" style="--c:${TINT[i % 5]}"><div><p class="mono">${G.length} places</p><h1>${esc(x.title)}</h1></div></header>
<section class="ta"><div class="tcard"><h2 class="mono">The short answer</h2><p class="big">${esc(x.answer)}</p>
  <p class="tb"><a class="pill" href="/plan?q=${encodeURIComponent(x.ask)}">${esc(x.plan)}</a><a class="pill line" href="${url}/data.csv" download="${x.slug}.csv">Download the table</a></p>
  <p class="soft">Every rule names the page it came from. We last read them on <time datetime="${CHECKED}">${day(CHECKED)}</time>. You are free to reuse the table, with a link to this page.</p></div></section>
<section><h2>Find your country</h2><p class="tc">${G.map(([n]) => `<a href="#${id(n)}">${esc(n)}</a>`).join('')}</p><dl class="tf">${G.map(([n, F]) => `<div id="${id(n)}"><dt>${esc(n)}</dt><dd>${F.map(item).join('')}</dd></div>`).join('')}</dl></section>
${x.more ? `<section class="tu"><h2>Rules that cross borders</h2><p>${x.more}</p></section>` : ''}
<section class="tu"><h2>What we could not confirm</h2><ul>${x.unknown.map(u => `<li>${esc(u)}</li>`).join('')}</ul></section>
<section class="lask2"><div class="lhead"><h2>More answers</h2><a class="pill line" href="/to">See all ${L.length + RULES.length}</a></div><ul>${RULES.filter(y => y != x).map(link).join('')}</ul></section>`;
  const ld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: x.title, description: x.answer, url: HOST + url, mainEntityOfPage: HOST + url, datePublished: '2026-12-28', dateModified: CHECKED, inLanguage: 'en', author: { '@type': 'Organization', name: 'Take me there', url: HOST }, publisher: { '@type': 'Organization', name: 'Take me there', url: HOST }, citation: [...new Set(x.L.map(f => f.url))] }, { '@type': 'Dataset', name: x.title, description: x.answer, url: HOST + url, isAccessibleForFree: true, dateModified: CHECKED, creator: { '@type': 'Organization', name: 'Take me there', url: HOST }, distribution: { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: HOST + url + '/data.csv' } }, crumbs(['Take me there', '/'], ['Answers', '/to'], [x.title, url])] };
  return page({ url, title: x.title, desc: x.answer.length > 158 ? x.answer.slice(0, 155).replace(/\s\S*$/, '') + '…' : x.answer, cls: '', body, ld });
};
const link = x => `<li><a href="/to/${x.slug}"><b>${esc(x.title)}</b><small>${esc(first(x.answer))}</small></a></li>`;

fs.rmSync(at('public/to'), { recursive: true, force: true });
const put = (f, s) => { fs.mkdirSync(path.dirname(at('public', f)), { recursive: true }); fs.writeFileSync(at('public', f), s); };
L.forEach((x, i) => put(`to/${x.slug}/index.html`, one(x, i))); RULES.forEach((x, i) => { put(`to/${x.slug}/index.html`, table(x, i)); put(`to/${x.slug}/data.csv`, '\ufeff' + csv(x.L)); });
const lands = [...new Set(L.map(x => x.place.split(', ').at(-1)))].sort();
put('to/index.html', page({ url: '/to', title: 'Answers to travel questions few pages explain well', desc: 'Prices, seasons, permits and what goes wrong, for things people search for a lot and few pages answer. Every fact names its source.', cls: '', ld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: 'Answers', url: HOST + '/to', hasPart: [...RULES, ...L].map(x => ({ '@type': 'Article', headline: x.title, url: HOST + '/to/' + x.slug })) }, crumbs(['Take me there', '/'], ['Answers', '/to'])] },
  body: `<header class="th np dk" style="--c:#170B22"><div><h1>Asked a lot, answered badly</h1></div></header>\n<section class="ta"><p class="big">Things people search for that few pages explain well. We read the official pages and the operators’ own sites, and wrote down where each fact came from.</p></section>\n<section class="lask2"><h2>Rules, country by country</h2><ul>${RULES.map(link).join('')}</ul></section>\n${lands.map(c => `<section class="lask2"><h2>${esc(c)}</h2><ul>${L.filter(x => x.place.endsWith(c)).map(link).join('')}</ul></section>`).join('\n')}` }));
put('to/list.json', JSON.stringify([...RULES, ...L].map(x => ({ s: x.slug, t: x.title, w: first(x.answer) }))));
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', '/explore', '/plan', '/photos', '/operators', '/connect', '/about', '/terms', '/to', ...[...RULES, ...L].map(x => '/to/' + x.slug)].map(u => `<url><loc>${HOST}${u}</loc>${u.startsWith('/to') ? `<lastmod>${CHECKED}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
put('robots.txt', `User-agent: *\nDisallow: /api/\nDisallow: /people/\n\nSitemap: ${HOST}/sitemap.xml\n`);
console.log(L.length + RULES.length, 'pages');
