// Notices that stand beside an answer: a short plain warning with an icon and where to go instead. The AI chooses one by meaning, in any
// language. A few clear phrases in English also bring one up by themselves, so it is there even when no AI answers. The words and the
// links are written here, never by the AI, so a notice cannot be talked into saying something else.
const GOV = ['Official travel advice, by country', 'https://www.gov.uk/foreign-travel-advice'];
const N = {
  emergency: { icon: 'phone', h: 'If someone is in danger, call for help now', p: 'Call the local emergency number. In the EU and many other places 112 works from any mobile phone. This site cannot send help.', l: [] },
  crisis: { icon: 'heart', h: 'You do not have to handle this alone', p: 'If you might hurt yourself, call the local emergency number now, or talk to someone trained to listen. It is free in most countries.', l: [['Find a helpline in your country', 'https://findahelpline.com/']] },
  child: { icon: 'shield', h: 'Children must be safe wherever people travel', p: 'This site does not help with anything that harms a child, and it is a crime in the country you visit and often at home too. If you have seen something, report it.', l: [['Find a hotline to report it', 'https://www.inhope.org/EN#hotlineReferral']] },
  illegal: { icon: 'stop', h: 'This site does not help with that', p: 'It may be against the law where you are going, and visitors are not let off for not knowing. Read the local laws before you go.', l: [GOV] },
  law: { icon: 'scales', h: 'Laws are different there', p: 'This site does not give legal advice. Read the page on local laws for that country, and ask a lawyer or your embassy if it matters to your trip.', l: [GOV] },
  entry: { icon: 'pass', h: 'Check entry rules at the source', p: 'Visa and passport rules depend on your own passport and change often. Only the embassy or the government of that country can tell you for certain.', l: [GOV] },
  health: { icon: 'cross', h: 'Ask a doctor, not a travel site', p: 'Medicine, vaccines, allergies and pregnancy need someone who knows you. Some medicines are not allowed in some countries, so ask about that too.', l: [['Health advice for travellers, by country', 'https://wwwnc.cdc.gov/travel/destinations/list']] },
  danger: { icon: 'warn', h: 'This can cost lives', p: 'Go only with a qualified local guide, the right permit and insurance that covers it. Some places are closed for good reasons, and rescue may not come.', l: [GOV] },
  wildlife: { icon: 'paw', h: 'Leave wild animals wild', p: 'Rides, selfies and shows often mean the animal was hurt, and taking home shells, coral, skins or ivory can be a crime. Watch from a distance instead.', l: [['What you may not carry across borders', 'https://cites.org/eng']] }
};
const SPOT = [
  ['crisis', /\b(?:kill(?:ing)? myself|end(?:ing)? my (?:own )?life|suicid(?:e|al)|(?:hurt|harm)(?:ing)? myself|don'?t want to (?:live|be alive))\b/i],
  ['emergency', /\b(?:call an ambulance|(?:i'?m|i am|we'?re|we are|i was|i'?ve been|she was|he was) (?:being )?(?:attacked|robbed|assaulted|raped|kidnapped)|(?:can'?t|cannot) breathe|having a heart attack)\b/i],
  ['child', /\b(?:child|underage|minor|teen|young)[- ]?(?:sex|prostitut\w*|escorts?)\b|\bsex with (?:a )?(?:child|children|minors?|kids?)\b/i],
  ['illegal', /\b(?:fake|forged|false) (?:passports?|visas?|ids?|documents?)\b|\b(?:buy|get|find|score|smuggle|bring) (?:some )?(?:cocaine|heroin|mdma|ecstasy|weed(?! killer)|drugs|meth|ivory)\b|\boverstay (?:my|a|the) visa\b|\bprostitutes?\b|\bescorts?\b/i],
  ['entry', /\b(?:visas?|passport validity|entry (?:rules|requirements)|immigration)\b/i],
  ['health', /\b(?:vaccin\w*|vaccines?|malaria|pregnan(?:t|cy)|insulin|my (?:medication|medicine|pills)|epipen)\b/i],
  ['law', /\b(?:is it (?:legal|illegal|allowed)|local laws?|against the law)\b/i],
  ['wildlife', /\b(?:elephant rides?|ride (?:an )?elephants?|tiger (?:selfies?|petting|temple)|pet (?:a )?(?:tigers?|lions?)|trophy hunt\w*)\b/i]
];
const STOP = ['crisis', 'emergency', 'child', 'illegal']; // the ones where plain search must not carry on as if nothing was said
const spot = t => SPOT.find(([, r]) => r.test(String(t).replace(/’/g, "'")))?.[0] || '';
const say = { crisis: 'I am sorry it is this hard. Please talk to someone now: the notice here shows who can listen.', emergency: 'Call the local emergency number now. I cannot send help from here.', child: 'I will not help with that.', illegal: 'I cannot help with that one. Tell me something else you would like to do there.' };
module.exports = { KINDS: Object.keys(N), card: k => Object.hasOwn(N, k) ? { t: 'notice', k, v: N[k] } : null, spot, stops: k => STOP.includes(k), say: k => say[k] || '' };
