// What a practice booking costs to cancel, and until when. The clock that counts is the one where the booking is, never this computer's.
// Everything here is worked out from what it is given, so it can be tested without a browser.
const DAY = 864e5, two = x => String(x).padStart(2, '0'), money = n => `€${n.toFixed(2)}`, made = {};
const parts = (ms, zone) => Object.fromEntries((made[zone] ||= new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })).formatToParts(ms).map(p => [p.type, p.value]));
const local = (ms, zone) => { const p = parts(ms, zone); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
// The moment a clock in that zone shows this date and time. Null when it never does, because the clocks went forward past it.
// When the clocks go back it shows it twice: the earlier one is used, so the last moment to cancel is never promised too late.
function starts(date, time, zone) {
  const want = `${date}T${time}`, flat = Date.parse(want + 'Z'); if (isNaN(flat)) return null;
  const tries = [flat - DAY, flat, flat + DAY].map(t => flat - (Date.parse(local(t, zone) + 'Z') - t)).filter(t => local(t, zone) == want);
  return tries.length ? Math.min(...tries) : null;
}
const clock = (ms, s) => { const [d, t] = local(ms, s.zone).split('T'); return `${t} on ${new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}, ${s.town} time`; };
// The words on the page and the money when you cancel both come from here, so they cannot disagree. `free` is the last moment to cancel on the better terms.
function policy(s, hard, date, time, sum, now = Date.now()) {
  const begin = starts(date, time, s.zone), part = hard ? 0 : s.back, end = begin - DAY, early = begin !== null && part > 0 && now <= end, keep = sum - sum * part, by = early ? clock(end, s) : '';
  const rows = s.pays ? [['Payment', `You pay ${money(sum)} when you book.`], ['Refund', early ? `${money(sum * part)} if you cancel by ${by}. Nothing if you cancel later.` : 'Nothing, whenever you cancel.'], ['Cancellation fee', `None. ${early && part == 1 ? '' : 'The business keeps what is not refunded.'}`.trim()]]
    : [['Payment', `You pay nothing when you book, and ${money(sum)} at the place.`], ['Refund', 'None needed, because you have not paid yet.'], ['Cancellation fee', early ? `${keep ? money(keep) : 'None'} if you cancel by ${by}. ${money(sum)}, the full price, if you cancel later.` : `${money(sum)}, the full price, whenever you cancel.`]];
  return { rows, text: rows.map(r => r.join(': ')).join(' '), free: early ? new Date(end).toISOString() : '', begun: begin === null || now >= begin, refund: money(s.pays && early ? sum * part : 0), fee: money(s.pays ? 0 : early ? keep : sum) };
}
// A page gives the last moment twice, in words and for machines. They have to be the same moment.
const agrees = (text, free, s) => { const said = [...text.matchAll(/if you cancel by (.+? time)\./g)].map(m => m[1]); return free ? !isNaN(Date.parse(free)) && said.length > 0 && said.every(x => x == clock(Date.parse(free), s)) : !said.length; };
module.exports = { starts, clock, policy, agrees, money };
