// The calm part of the planner: what falls on your dates, and four researchers who check the trip on the live web when you ask.
// The dates are free and always there. The check costs money, so it starts only when someone presses the button.
import { $, esc, toast, many } from '/app.js';
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const JOBS = [['on', 'What is on'], ['safe', 'What goes wrong there'], ['cover', 'What your insurance must cover'], ['slow', 'Small things worth your time']], WAIT = { on: 'Local feasts, markets, closures', safe: 'Official advice, weather, common tricks', cover: 'Questions to ask before you pay', slow: 'What people there do on a slow day' };
const bare = t => String(t || '').replace(/ \([^)]*\)$/, ''), host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const official = u => /(?:^|\.)(?:gov|gob|gouv|govt|go|gc|nic|mil)(?:\.[a-z]{2})?$|\.gov\.|\.nic\.in$|smartraveller\.gov\.au$|(?:^|\.)who\.int$|europa\.eu$|unesco\.org$/.test(host(u));
const said = s => esc(s).replace(/\b(20\d\d-\d\d-\d\d)\b/g, (m, d) => day(d)); // dates as people say them
export const keyOf = t => [t.ask.land, t.ask.area, t.ask.date || t.ask.month, t.ask.days, t.bases.map(b => b.t).join()].join('|');
let run = null; // the check that is going on right now
const cals = {}; const cal = a => cals[[a.land, a.date, a.days, a.month]] ||= fetch('/api/days?' + new URLSearchParams({ c: a.land, date: a.date || '', days: a.days, month: a.month || '' })).then(r => r.ok ? r.json() : null).catch(() => null);

const tile = x => `<li><time datetime="${x.d}"><b>${+x.d.slice(8)}</b>${M[+x.d.slice(5, 7) - 1]}</time><span><b>${esc(x.n)}</b><small>${[x.off && 'Public holiday, so some places close', x.maybe && (x.off ? 'and' : 'The') + ' the date can still move'.slice(x.off ? 0 : 4)].filter(Boolean).join(', ')}</small></span></li>`;
const dates = (c, a) => {
  if (!a.month && !a.date) return '<p class="soft">Pick a month above and the festivals of that month appear here.</p>'; if (c === undefined) return '<p class="soft">Reading the calendar.</p>'; if (!c?.from) return `<p class="soft">There is no festival calendar for ${esc(a.land)} here. The check below looks on the web instead.</p>`; const after = c.near.find(x => x.d > c.to) || c.near.at(-1);
  return `${c.on.length ? `<ul class="fd">${c.on.slice(0, 5).map(tile).join('')}</ul>` : `<p class="soft">No national holiday falls ${c.whole ? 'in that month' : 'on your dates'}.</p>`}${after ? `<p class="soft">${after.d > c.to ? 'Just after' : 'Just before'}: <b>${esc(after.n)}</b>, ${day(after.d)}. Worth moving a few days for?</p>` : ''}`;
};
const finding = (f, k) => `<li class="${f.w}"><b>${said(f.what)}</b>${f.when ? `<em>${said(f.when)}</em>` : ''}<p>${said(f.why)}</p><p class="act">${said(f.act)}</p><a href="${esc(f.u)}" target="_blank" rel="noopener">${official(f.u) ? '<i>Official</i>' : ''}${esc(host(f.u))}</a></li>`;
const group = ([k, h], D, going) => {
  const g = D[k], n = g?.found?.length;
  if (going && !g?.over) return `<div class="ckg wait"><h4>${h}</h4><p>${g?.q ? `Searching: ${esc(g.q)}` : WAIT[k]}</p>${g?.n ? `<small>${many(g.n, 'page', 'pages')} read</small>` : ''}</div>`;
  if (!g || g.bad) return `<div class="ckg"><h4>${h}</h4><p class="soft">This one did not come back. Check again in a minute.</p></div>`;
  return `<details class="ckg"${k == 'on' || k == 'safe' ? ' open' : ''}><summary><h4>${h}</h4><small>${n || 'Nothing found'}</small></summary>${n ? `<ul class="ff">${g.found.map(f => finding(f, k)).join('')}</ul>` : ''}${k == 'cover' && n ? '<button class="btn alt" data-ckcopy>Copy the questions</button>' : ''}${g.gap ? `<p class="soft gap">Not found: ${said(g.gap)}</p>` : ''}</details>`;
};
export function draw(X) {
  const el = $('.ck'), t = X.plan; if (!el || !t) return; const D = run?.key == keyOf(t) ? run.D : X.desk?.D, going = run?.key == keyOf(t), old = !going && X.desk && X.desk.key != keyOf(t);
  el.innerHTML = `<h3>${t.ask.month || t.ask.date ? 'On your dates' : 'Festivals and holidays'}</h3><div class="ckd">${dates(el.cal, t.ask)}</div>
    ${going || (D && !old) ? `<div class="ckr" aria-live="polite">${JOBS.map(j => group(j, D, going)).join('')}</div>${going ? '' : `<p class="soft">Checked ${day(X.desk.at)} by AI on the live web. Every point links to the page it came from. Pages can be wrong, so open the ones that matter. <button class="link" data-ck>Check again</button></p>`}`
    : `<div class="ckb"><button class="btn" data-ck>Check this trip</button><p class="soft">${old ? 'The trip has changed since the last check.' : 'Four researchers read the web for what is on, what goes wrong there, what your insurance must cover, and slow things worth your time. About 20 seconds.'}</p></div>`}`;
}
export async function show(X) { const t = X.plan, el = $('.ck'); if (!t || !el) return; draw(X); if (!t.ask.month && !t.ask.date) return; const c = await cal(t.ask); if (el.isConnected && X.plan == t) { el.cal = c; draw(X); } }

export async function check(X, P, save) {
  const t = X.plan, key = keyOf(t); if (run) return toast('One check is still running.'); const D = {}, me = run = { key, D }, a = t.ask; draw(X);
  const stop = why => { if (run == me) run = null; if (why) toast(why); draw(X); };
  try {
    const r = await fetch('/api/desk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid: X.sid, land: a.land, area: a.area, towns: t.bases.map(b => bare(b.t)), stops: t.days.flatMap(d => d.slots.map(s => P(s.id).n)), days: a.days, month: a.month, date: a.date, family: X.fam }) });
    if (!r.ok) return stop({ 429: 'You have used today’s checks. Come back tomorrow, or ask the guide.', 503: 'The researchers are not available right now. The festival dates still work.' }[r.status] || 'The check could not start. Try again.');
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', ok = 0;
    for (; ;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l) continue; let o; try { o = JSON.parse(l); } catch { continue; } const g = o.k && (D[o.k] ||= {}); if (o.t == 'look') g.q = o.q; else if (o.t == 'read') g.n = o.n; else if (o.t == 'done') { ok++; Object.assign(g, { over: 1, found: o.found, gap: o.gap, n: o.pages }); } else if (o.t == 'fail') Object.assign(g, { over: 1, bad: 1 }); draw(X); } }
    if (!ok) return stop('The researchers did not come back. Try again in a minute.'); X.desk = { key, D, at: new Date().toISOString().slice(0, 10) }; save(); stop();
  } catch { stop('The connection was lost. Try again.'); }
}
const put = async (text, ok) => { try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast('This browser blocked copying'); } };
export const copy = X => put(X.desk.D.cover.found.map((f, i) => `${i + 1}. ${f.act.replace(/^Ask the insurer:\s*/i, '').replace(/^["“]|["”]$/g, '')}`).join('\n\n'), 'Copied. Send them to the insurer before you pay.');

// The same idea without any AI: questions worked out from the stops, the season and who is going. No insurer is named here.
const SEA = /Thailand|Vietnam|Indonesia|Cambodia|Laos|Philippines|Malaysia|India|Sri Lanka|Greece|Nepal/;
export function cover(t, P, fam) {
  const T = t.days.flatMap(d => d.slots.map(s => P(s.id))).map(p => p.n + ' ' + p.d).join(' ').toLowerCase(), n = re => re.test(T), high = t.bases.some(b => (b.al || 0) > 2400);
  return [`How much do you pay for hospital treatment and for a medical flight home from ${t.ask.land}? Do you pay the hospital directly?`,
    fam?.o && 'Is everyone covered at their age, with every illness and medicine we have told you about?', !fam?.o && 'Which illnesses and medicines do I have to tell you about, and are they covered?', fam?.preg && 'Is pregnancy covered, up to which week, and does that include the birth and care for the baby?', fam?.k?.length && 'If a child is in hospital, do you pay for a parent to stay longer and for new flights?',
    n(/scuba|diving|dive site/) && 'Is scuba diving covered, to what depth, and does that include a decompression chamber?', n(/snorkel|kayak|raft|surf|houseboat|boat (?:trip|ride|tour)|canoe/) && 'Are boat trips and water sports covered, and what do you refuse to pay when there was a warning or a red flag?', (high || n(/\btrek|hik(?:e|ing)|summit|climb|mountain/)) && 'Up to what height is hiking covered, and do you pay for a rescue by helicopter?', n(/ski|snowboard|snowmobil|husky|dog ?sled/) && 'Are winter sports covered, including snowmobiles and husky rides?', n(/paraglid|balloon|zip ?line|bung|canyon/) && 'Are paragliding, balloon rides and zip lines covered?', n(/safari|national park|elephant/) && 'Are safaris and injuries by animals covered, including treatment after a bite?',
    fam?.kind == 'solo' && 'If I am in hospital alone, who can I call at night, and do you pay for someone to travel out to me?', (fam?.kind == 'friends' || fam?.kind == 'uni') && 'If one of us falls ill or drops out, what do the others get back for rooms and tickets we share?',
    fam?.kind == 'expedition' && 'Is an organised expedition covered, or left out? Do you pay for search and rescue in places without a road, and who gives the order to send it?', fam?.kind == 'science' && 'Does this count as work, and is fieldwork covered: samples, boats, night work, remote sites? What does the university’s own policy already cover?', fam?.kind == 'science' && 'Up to what value is each instrument covered, in the plane’s hold and in the field?',
    SEA.test(t.ask.land) && 'Are we covered on a scooter or motorbike, as driver and as passenger, and which licence do you ask for?', 'If a storm, a strike or an official warning is known before I buy, what do you still pay for?', 'What do you pay if a road, park or airport closes and we lose nights we have paid for?', 'What proof do you need after a theft, and how soon?'].filter(Boolean);
}
export const copyCover = (t, P, fam) => put(cover(t, P, fam).map((q, i) => `${i + 1}. ${q}`).join('\n\n'), 'Copied. Send them to the insurer before you pay.');
