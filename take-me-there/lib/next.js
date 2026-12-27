// What the world celebrates next, for people who are not planning anything yet. The dates come from the calendars (lib/days.js);
// the one line on why it is worth knowing, where to stand and which photograph belongs to it are written here by hand.
const D = require('./days.js');
const W = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/', CC = 'https://creativecommons.org/licenses/by-sa/4.0';
const F = (f, by, w = 960) => ({ im: W + f + `/${w}px-` + f.split('/').pop(), by, lic: 'CC BY-SA 4.0', lu: CC, src: 'https://commons.wikimedia.org/wiki/File:' + f.split('/').pop() });
// country, name in its calendar, name here, where, days to arrive before, the line, photograph: the start of a title in photos.json, or one of its own
const L = [
  ['Ethiopia', /^genna/i, 'Genna', 'Lalibela', 2, 'Pilgrims dressed in white fill the courtyards of churches cut out of rock, and sing through Christmas night.', ''],
  ['Ethiopia', /^timket/i, 'Timkat', 'Gondar', 2, 'Priests carry the holy tablets to the water and keep watch all night. At sunrise the water is blessed and the crowd jumps in.', 'Debre Berhan'],
  ['India', /^pongal/i, 'Pongal', 'Madurai', 2, 'Tamil Nadu boils the first rice of the harvest until the pot spills over, and draws patterns on every doorstep.', ''],
  ['Malaysia', /^thaipusam/i, 'Thaipusam', 'Kuala Lumpur', 2, 'From before dawn, people carry offerings on their shoulders up the 272 steps of the Batu Caves.', 'thaipusam'],
  ['Singapore', /^chinese new year/i, 'Lunar New Year', 'Singapore', 4, 'Chinatown is lit for weeks before. On the first two days many family shops and stalls are shut, so eat early.', 'Supertree'],
  ['Mongolia', /^tsagaan/i, 'Tsagaan Sar', 'Ulaanbaatar', 1, 'Families open their doors, stack long biscuits in odd numbers of layers and greet the oldest person first.', 'Khamar'],
  ['South Korea', /^seollal/i, 'Seollal', 'Seoul', 1, 'Seoul empties as everyone travels home. Trains sell out weeks ahead, and the city’s palaces are quiet.', 'Hyangwonjeong'],
  ['Brazil', /^carnival saturday/i, 'Carnival', 'Rio de Janeiro', 2, 'The samba schools parade until sunrise. The street parties are free and start in the morning.', 'rio'],
  ['Bulgaria', /^baba marta/i, 'Baba Marta', 'Plovdiv', 1, 'People tie red and white threads on each other’s wrists. You wear yours until you see a stork or a tree in flower.', ''],
  ['Indonesia', /nyepi/i, 'Nyepi', 'Bali', 3, 'Giant monsters are carried through the streets the night before. Then Bali switches off for a day: no lights, no traffic, no flights.', 'Mount Batok'],
  ['India', /^holi$/i, 'Holi', 'Mathura', 5, 'Around Mathura the colours start about a week before the rest of India.', 'Holi in Braj'],
  ['Azerbaijan', /^nowruz/i, 'Novruz', 'Baku', 2, 'People jump over small fires on the last four Tuesdays of winter, and every home has a plate of green wheat.', ''],
  ['Spain', /^palm sunday/i, 'Holy Week', 'Seville', 1, 'Brotherhoods carry floats the weight of a lorry through narrow streets, all week, day and night.', 'Nerja'],
  ['Guatemala', /^good friday/i, 'Holy Week', 'Antigua', 3, 'Neighbours make carpets of coloured sawdust and flowers across the road overnight. Hours later the procession walks over them.', ''],
  ['Thailand', /^songkran/i, 'Songkran', 'Chiang Mai', 2, 'The water fights are famous. The morning is quieter: people wash the Buddha images and their grandparents’ hands.', 'Grand Palace'],
  ['Netherlands', /^king/i, 'King’s Day', 'Amsterdam', 1, 'For one day anyone may sell anything on the street, so the whole country becomes a flea market.', ''],
  ['Japan', /^constitution memorial/i, 'Golden Week', 'Tokyo', 0, 'One to avoid if you can: most of Japan travels in the same week, and trains and rooms sell out.', 'Shibuya'],
  ['Sri Lanka', /^vesak/i, 'Vesak', 'Colombo', 1, 'Paper lanterns hang on every street, and strangers hand out free food at stalls by the road.', 'Tea pickers'],
  ['China', /^dragon boat/i, 'Dragon Boat Festival', 'Guilin', 2, 'Villages race long boats against each other, and everyone eats sticky rice wrapped in leaves.', 'Yangshuo'],
  ['Peru', /^inti raymi/i, 'Inti Raymi', 'Cusco', 3, 'The Inca festival of the sun is acted out in Quechua, in the ruins above Cusco.', 'Sacsayhuam'],
  ['Finland', /^midsummer eve/i, 'Midsummer', 'Helsinki', 1, 'Cities empty and bonfires burn beside the lakes. It hardly gets dark, and shops close early.', 'A hotel sauna'],
  ['Mongolia', /^naadam/i, 'Naadam', 'Ulaanbaatar', 2, 'Children race horses across the open steppe, and grown men wrestle in tiny jackets.', 'naadam'],
  ['Japan', /^star festival/i, 'Tanabata', 'Tokyo', 2, 'Wishes written on strips of paper hang from bamboo. Sendai holds its big one a month later.', 'Yukata'],
  ['Taiwan', /^mid-autumn/i, 'Mid-Autumn Festival', 'Taipei', 2, 'Whole streets of families barbecue on the pavement under the full moon.', 'Taipei 101'],
  ['India', /^maha saptami/i, 'Durga Puja', 'Kolkata', 1, 'Kolkata builds hundreds of temporary temples, visits them all night for five days, then gives them to the river.', ''],
  ['India', /^diwali/i, 'Diwali', 'Varanasi', 2, 'A small oil lamp on every doorstep. Two weeks later Varanasi lights the steps along its river too.', 'Varanasi'],
  ['Mexico', /^all souls/i, 'Day of the Dead', 'Oaxaca', 3, 'Families spend the night in the cemetery with candles, food and music. It is a reunion, so ask before you take photos.', 'Dome of the'],
];
const FILES = require('./nextphotos.json'), own = k => FILES[k] ? F(...FILES[k]) : null;
let kept = null; const plus = (d, n) => new Date(Date.parse(d + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10);
async function next(n = 12, year = D.year) {
  const today = new Date().toISOString().slice(0, 10); if (kept?.d == today && year == D.year) return kept.v.slice(0, n);
  const lands = [...new Set(L.map(x => x[0]))], Y = Object.fromEntries(await Promise.all(lands.map(async c => [c, await year(c).catch(() => null)])));
  const v = L.map(([land, rx, name, where, before, line, ph]) => { const x = Y[land]?.find(x => x.d >= plus(today, 7) && rx.test(x.n)); return x && { d: x.d, n: name, land, where, line, maybe: x.maybe || undefined, from: plus(x.d, -before), ph: own(ph) ? undefined : ph || undefined, own: own(ph) || undefined }; }).filter(Boolean).sort((a, b) => a.d < b.d ? -1 : 1);
  if (v.length > 8 && year == D.year) kept = { d: today, v }; return v.slice(0, n);
}
module.exports = { next, L };
