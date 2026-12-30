// Sorts a question or an email into plain labels, so that whoever watches over the site can open one kind at a time: everything about
// visas, everything about Japan, every payment. Written rules, no AI: it costs nothing, it answers at once, and it gives the same label every time.
const P = require('./plan.js'), G = require('./guard.js');
const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let LANDS; const lands = t => { const N = ' ' + P.plain(String(t).slice(0, 6000)).replace(/[^a-z0-9]+/g, ' ') + ' '; LANDS ||= P.lands().map(l => [l, ' ' + P.plain(l).replace(/[^a-z0-9]+/g, ' ').trim() + ' ']); return LANDS.filter(([, n]) => N.includes(n)).map(([l]) => l); };
// Three levels: what part of the site it concerns, what it is about, then the country.
const TOPIC = [
  ['safety', /\b(?:safe|safety|danger\w*|scams?|theft|crime|robb\w*|solo female|war|earthquakes?|insurance|insured?)\b/i],
  ['entry', /\b(?:visas?|passports?|immigration|customs|entry (?:rules|requirements))\b/i],
  ['health', /\b(?:vaccin\w*|malaria|medicines?|doctors?|hospitals?|allerg\w*|pregnan\w*|altitude)\b/i],
  ['money', /\b(?:costs?|price[sd]?|budget|cheap\w*|expensive|how much|currency|afford|tip(?:s|ping)? (?:in|at|for|the))\b/i],
  ['transport', /\b(?:flights?|fly|airports?|trains?|bus(?:es)?|ferry|ferries|taxis?|get (?:to|from|around)|rent a (?:car|bike|scooter)|driv(?:e|ing))\b/i],
  ['stay', /\b(?:hotels?|hostels?|guesthouses?|homestays?|where (?:to|should i|should we) stay|airbnb|campsites?)\b/i],
  ['guides', /\b(?:local guide|tour guides?|operators?|agenc(?:y|ies)|book(?:ing)? a (?:tour|guide))\b/i],
  ['esoteric', /\b(?:esoteric|strange|weird|unusual|abandoned|haunted|skydiv\w*|bungee|extreme|daring|expeditions?|summit)\b/i],
  ['food', /\b(?:food|eat(?:ing)?|restaurants?|street food|vegetarian|vegan|halal|coffee|cuisine)\b/i],
  ['festival', /\b(?:festivals?|carnivals?|holidays? on|new year|diwali|christmas|events?)\b/i],
  ['trip', /\b(?:\d+\s*(?:days?|weeks?|nights?)|itinerary|plan|trip)\b/i]
];
const FEATURE = { make_plan: 'plan', change_plan: 'plan', trip_cost: 'costs', wild_ideas: 'esoteric', find_operators: 'guides', show_notice: 'notice', find_places: 'search', places_nearby: 'nearby', whats_on: 'festivals' };
// One turn of the guide. Only fixed words come out of here, never a word the traveller wrote.
const ask = ({ q = '', mode = '', lang = '', voice, via = '', used = [], notice = '', land = '', err = '' }) => {
  const T = TOPIC.filter(([, r]) => r.test(q)).map(([k]) => k).slice(0, 3), risk = notice || G.spot(q), L = [...new Set([...lands(q), land].filter(Boolean))].slice(0, 3), F = [...new Set(used.map(u => FEATURE[u]).filter(Boolean))].slice(0, 4);
  return ['area:' + (mode == 'ask' ? 'operator' : 'guide'), ...(T.length ? T : ['other']).map(t => 'topic:' + t), ...L.map(l => 'country:' + slug(l)), ...(L.length > 1 ? ['trip:several-countries'] : []), 'risk:' + (risk || 'none'), ...F.map(f => 'used:' + f), 'language:' + (slug(lang.split('-')[0].slice(0, 3)) || 'unknown'), ...(voice ? ['by:voice'] : []), 'answered:' + (via || 'nobody'), ...(err ? ['check:failed-first'] : [])];
};

// One email that arrived. A label is only a drawer to put it in: nothing is ever answered, paid or agreed to because of one.
const MAIL = [
  ['invoice', /\b(?:invoices?|receipts?|amount due|bill(?:ing)? (?:for|statement)|order (?:confirmation|total)|tax id)\b/i],
  ['payment', /\b(?:payments?|paid|deposits?|refunds?|wire transfer|bank (?:transfer|details)|iban|swift|payout|balance due)\b/i],
  ['meeting', /\b(?:meetings?|schedule a (?:call|time)|calendar invit\w*|zoom|google meet|are you (?:free|available)|catch up)\b|\btext\/calendar\b/i],
  ['booking', /\b(?:bookings?|reserv\w+|availab\w+|enquir\w+|inquir\w+|tour dates?|vacanc\w+)\b/i],
  ['partner', /\b(?:partnerships?|collaborat\w+|commission|affiliate|work with you|our (?:agency|company|tours?)|list our)\b/i],
  ['bug', /\b(?:bugs?|broken|does(?: not|n't) (?:work|load)|not working|crash\w*|errors?|glitch\w*)\b/i],
  ['news', /\b(?:newsletters?|unsubscribe|weekly digest|product update|press release)\b/i],
  ['traveller', /\b(?:(?:my|our) (?:\w+ )?(?:trip|holiday|honeymoon|vacation|itinerary)|(?:planning|plan|booked) (?:a|my|our) (?:\w+ )?(?:trip|holiday|honeymoon|vacation)|(?:i|we)(?:['’](?:m|re)| am| are| will be)? (?:travell?ing|flying|going|visiting) (?:to|in|around|with))\b/i],
  ['complaint', /\b(?:complain\w*|unhappy|disappoint\w*|dissatisfied|unacceptable|ripped off|cheated|waste of (?:money|time)|(?:terrible|awful|poor|horrible|bad) (?:service|experience|guide|tour)|never (?:showed|turned) up|did(?: not|n['’]t) show up)\b/i],
  ['reminder', /\b(?:turn on reminders|trip to .{2,40} starts)\b/i]
];
const URGENT = /\b(?:urgent\w*|asap|immediately|emergency|today only|right away|final notice|overdue)\b/i;
const mail = m => {
  const t = [m.subject, m.extracted_text || m.text || m.preview, ...(m.attachments || []).flatMap(a => [a.filename, a.content_type])].filter(Boolean).join('\n').slice(0, 8000), K = MAIL.filter(([, r]) => r.test(t)).map(([k]) => k).slice(0, 6), L = lands(t).slice(0, 5);
  return ['sorted', ...(K.length ? K : ['general']), ...(URGENT.test(t) ? ['urgent'] : []), ...L.map(l => 'country-' + slug(l))];
};
module.exports = { ask, mail, lands };
