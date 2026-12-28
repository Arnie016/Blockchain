// Understanding a few spoken words: which stop, yes, or no. No AI, so it cannot be talked into anything.
const flat = s => String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''), words = s => flat(s).match(/[\p{L}\p{N}]+/gu) || [];
const DULL = new Set('the a an of and in at on for to me my our your please can could you i we check look open book reserve see visit website site their price prices hours room ticket tickets if is it that this trip national'.split(' '));
const NO = /\b(?:no|nope|not|don'?t|stop|cancel|wait|never|back|quit|enough)\b/, YES = /^(?:ok(?:ay)? |well |um |uh )*(?:yes|yeah|yep|sure|start|go ahead|do it|go for it|please do|ok(?:ay)?)\b/;
export const no = t => NO.test(flat(t).replace(/’/g, "'")), yes = t => !no(t) && YES.test(flat(t).replace(/[^\p{L}' ]+/gu, ' ').trim());
// The stop whose name shares the most with what was said. -1 when nothing does or two fit equally well.
export function which(t, names) {
  const T = new Set(words(t).filter(w => !DULL.has(w))); if (!T.size) return -1;
  const S = names.map(n => { const N = [...new Set(words(n).filter(w => !DULL.has(w)))]; const hit = N.filter(w => T.has(w)); return hit.some(w => w.length > 2) ? hit.length + hit.length / N.length : 0; }), top = Math.max(0, ...S);
  return top > 0 && S.filter(s => s == top).length == 1 ? S.indexOf(top) : -1;
}
// "Check the Louvre for me" starts with a doing word and names a stop on the trip.
export const command = (t, names) => /^(?:please |can you |could you |hey |ok |now )*(?:check|look at|look up|open|book|reserve)\b/.test(flat(t)) && which(t, names) >= 0;
