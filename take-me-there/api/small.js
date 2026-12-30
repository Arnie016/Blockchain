// Fifteen small answers in one function, because the plan this site runs on allows twelve functions in a release.
// vercel.json sends /api/health, /api/voice, /api/hear, /api/days, /api/lead, /api/remind, /api/reviews,
// /api/cost, /api/wild, /api/clip, /api/fx, /api/mail, /api/tell, /api/sign and /api/telegram here.
const more = f => (req, res) => require('../lib/small/more.js')(req, res, f);
const ALL = { tell: () => require('../lib/small/tell.js'), sign: () => require('../lib/small/sign.js'), telegram: () => require('../lib/small/telegram.js'), health: () => require('../lib/small/health.js'), voice: () => require('../lib/small/voice.js'), hear: () => require('../lib/small/hear.js'), days: () => require('../lib/small/days.js'), lead: () => require('../lib/small/lead.js'), remind: () => require('../lib/small/remind.js'), cost: () => more('cost'), wild: () => more('wild'), clip: () => more('clip'), fx: () => more('fx'), mail: () => require('../lib/small/mail.js'), reviews: () => require('../lib/small/reviews.js') };
module.exports = (req, res) => {
  const u = new URL(req.url, 'http://x'), last = u.pathname.split('/').pop(), f = Object.hasOwn(ALL, last) ? last : u.searchParams.get('f');
  if (!Object.hasOwn(ALL, f || '')) { res.statusCode = 404; return res.end(); }
  return ALL[f]()(req, res);
};
