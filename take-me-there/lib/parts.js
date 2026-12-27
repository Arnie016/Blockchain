// Parts of the world people name in a sentence, and the countries in each. A country can be in more than one.
const L = s => s.split(', ');
const seasia = L('Brunei, Cambodia, Indonesia, Laos, Malaysia, Myanmar, Philippines, Singapore, Thailand, Timor-Leste, Vietnam');
const easia = L('China, Hong Kong, Japan, Macao, Mongolia, North Korea, South Korea, Taiwan');
const sasia = L('Bangladesh, Bhutan, India, Maldives, Nepal, Pakistan, Sri Lanka');
const casia = L('Kazakhstan, Kyrgyzstan, Tajikistan, Turkmenistan, Uzbekistan');
const mideast = L('Bahrain, Egypt, Iran, Iraq, Israel, Jordan, Kuwait, Lebanon, Oman, Palestine, Qatar, Saudi Arabia, Syria, Turkey, United Arab Emirates, Yemen');
const nordic = L('Denmark, Faroe Islands, Finland, Greenland, Iceland, Norway, Sweden, Åland');
const baltic = L('Estonia, Latvia, Lithuania');
const balkan = L('Albania, Bosnia and Herzegovina, Bulgaria, Croatia, Greece, Kosovo, Montenegro, North Macedonia, Romania, Serbia, Slovenia');
const europe = [...nordic.filter(c => c != 'Greenland'), ...baltic, ...balkan, ...L('Andorra, Austria, Belarus, Belgium, Cyprus, Czech Republic, France, Georgia, Germany, Guernsey, Hungary, Ireland, Isle of Man, Italy, Jersey, Liechtenstein, Luxembourg, Malta, Moldova, Monaco, Netherlands, Northern Cyprus, Poland, Portugal, Russia, San Marino, Slovakia, Spain, Switzerland, Turkey, Ukraine, United Kingdom')];
const caribbean = L("Anguilla, Antigua and Barbuda, Aruba, Bahamas, Barbados, British Virgin Islands, Cayman Islands, Cuba, Curaçao, Dominica, Dominican Republic, Grenada, Haiti, Jamaica, Montserrat, Puerto Rico, Saint Kitts and Nevis, Saint Lucia, Saint Vincent and the Grenadines, Sint Maarten, St-Barthélemy, St-Martin, Trinidad and Tobago, Turks and Caicos Islands, US Virgin Islands");
const camerica = L('Belize, Costa Rica, El Salvador, Guatemala, Honduras, Nicaragua, Panama');
const samerica = L('Argentina, Bolivia, Brazil, Chile, Colombia, Ecuador, Falkland Islands, Guyana, Paraguay, Peru, Suriname, Uruguay, Venezuela');
const namerica = L('Bermuda, Canada, Greenland, Mexico, St. Pierre and Miquelon, United States');
const nafrica = L('Algeria, Egypt, Libya, Morocco, Sudan, Tunisia');
const eafrica = L('Burundi, Comoros, Djibouti, Eritrea, Ethiopia, Kenya, Madagascar, Malawi, Mauritius, Mozambique, Rwanda, Seychelles, Somalia, Somaliland, South Sudan, Tanzania, Uganda, Zambia, Zimbabwe');
const wafrica = L("Benin, Burkina Faso, Cabo Verde, Côte d'Ivoire, Gambia, Ghana, Guinea, Guinea-Bissau, Liberia, Mali, Mauritania, Niger, Nigeria, Senegal, Sierra Leone, Togo");
const safrica = L('Botswana, Eswatini, Lesotho, Namibia, South Africa, Zambia, Zimbabwe');
const africa = [...new Set([...nafrica, ...eafrica, ...wafrica, ...safrica, ...L('Angola, Cameroon, Central African Republic, Chad, Congo, DR Congo, Equatorial Guinea, Gabon, Saint Helena, São Tomé and Principe')])];
const pacific = L('American Samoa, Cook Islands, Fiji, French Polynesia, Guam, Kiribati, Marshall Islands, Micronesia, Nauru, New Caledonia, Niue, Norfolk Island, Northern Mariana Islands, Palau, Papua New Guinea, Samoa, Solomon Islands, Tonga, Vanuatu');
const asia = [...new Set([...seasia, ...easia, ...sasia, ...casia, ...mideast.filter(c => c != 'Egypt'), 'Afghanistan', 'Armenia', 'Azerbaijan', 'Georgia'])];

// The longest name is tried first, so "southeast asia" is never read as "asia".
const PARTS = [
  [/south[ -]?east(?:ern)? asia/, 'Southeast Asia', seasia], [/(?:north[ -]?)?east(?:ern)? asia/, 'East Asia', easia], [/(?:south(?:ern)? asia|indian subcontinent)/, 'South Asia', sasia], [/central asia/, 'Central Asia', casia],
  [/middle east/, 'the Middle East', mideast], [/scandinavia|nordics|nordic countries|northern europe/, 'the Nordics', nordic], [/baltics|baltic (?:states|countries)/, 'the Baltics', baltic], [/balkans?/, 'the Balkans', balkan], [/caribbean/, 'the Caribbean', caribbean],
  [/central america/, 'Central America', camerica], [/south america/, 'South America', samerica], [/latin america/, 'Latin America', [...samerica, ...camerica, 'Mexico', 'Cuba', 'Dominican Republic']], [/north america/, 'North America', namerica],
  [/north(?:ern)? africa/, 'North Africa', nafrica], [/east(?:ern)? africa/, 'East Africa', eafrica], [/west(?:ern)? africa/, 'West Africa', wafrica], [/southern africa/, 'southern Africa', safrica],
  [/south pacific(?: islands)?|pacific islands?|polynesia|melanesia/, 'the Pacific', pacific], [/oceania|australasia/, 'Oceania', ['Australia', 'New Zealand', ...pacific]], [/(?<!south )africa/, 'Africa', africa], [/(?:western |eastern |southern |central )?europe/, 'Europe', europe], [/asia/, 'Asia', asia],
].map(([r, n, c]) => [new RegExp('(?: in| to| around| across| through| of)?(?: the)? (?:' + r.source + ')(?= |,|\\.|$)'), n, new Set(c)]);

const spot = t => { for (const [r, n] of PARTS) { const m = t.match(r); if (m) return { n, cut: m[0] }; } return null; };
module.exports = { spot, inside: n => PARTS.find(p => p[1] == n)?.[2] || null, all: () => PARTS.map(p => [p[1], [...p[2]]]) };
