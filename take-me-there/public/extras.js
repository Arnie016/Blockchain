// Voice search and the departures board. Both are small and stand on their own.

/* ---------- voice: the browser's own speech recognition and speech ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!SR;
// Listens for one sentence. onText gets what was heard so far, and true once the person has stopped.
export function listen(button, onText, onFail, onEnd, lang) {
  const r = new SR(); r.lang = lang || navigator.language || 'en-US'; r.interimResults = true;
  r.onresult = e => onText([...e.results].map(x => x[0].transcript).join(' ').trim().replace(/[.?!]+$/, ''), e.results[e.results.length - 1].isFinal);
  r.onerror = e => { if (e.error != 'aborted') onFail(e.error == 'not-allowed' || e.error == 'service-not-allowed' ? 'blocked' : 'missed'); };
  r.onend = () => { button.setAttribute('aria-pressed', 'false'); onEnd?.(); };
  button.setAttribute('aria-pressed', 'true'); r.start(); return () => r.abort();
}
export function speak(text) {
  try { const s = window.speechSynthesis; if (!s) return; s.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en'; s.speak(u); } catch { }
}

/* ---------- other departures: more things by the same maker ---------- */
// To change the board, edit this list. n is the name (20 letters at most), d what it is, k the kind, s what the link does.
const PROJECTS = [
  { n: 'Overgrowth', d: 'A survival game in your browser, with Minecraft TNT dropped into it', k: 'Game', s: 'Play now', u: 'https://arnie016.github.io/overgrowth/' },
  { n: 'Galevein Stormflight', d: 'Fly Rook through twelve beacon rings to the Tempest Gate', k: 'Game', s: 'On GitHub', u: 'https://github.com/Arnie016/dragon-storm-game' },
  { n: 'Fable Flight', d: 'A flight trainer in your browser, with a voice coach', k: 'Trainer', s: 'On GitHub', u: 'https://github.com/Arnie016/flight-simulator-fable5' },
  { n: 'Reef Relay', d: 'A coral reef to swim through in 3D and leave observations on', k: '3D', s: 'On GitHub', u: 'https://github.com/Arnie016/coral-reef-3d' },
  { n: 'Open Math Lab', d: 'A public notebook of proofs, counterexamples and open Erdős questions', k: 'Research', s: 'On GitHub', u: 'https://github.com/Arnie016/erdos170' },
  { n: 'Spendcap', d: 'Tells your coding agent what you can afford to spend', k: 'Tool', s: 'On GitHub', u: 'https://github.com/Arnie016/spendcap' },
  { n: 'TokenBar', d: 'A token and budget bar for coding agents', k: 'Tool', s: 'On GitHub', u: 'https://github.com/Arnie016/TokenBar' }
];
const W = 20, ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const boardHTML = esc => `<section class="dep" aria-labelledby="dp"><div class="head"><div><h2 id="dp">Other departures</h2><p>More things built by <a href="https://x.com/itsArnz" rel="noopener">Arnz</a>, who made this site.</p></div></div>
  <ol class="board">${PROJECTS.map(p => `<li><a href="${esc(p.u)}" rel="noopener"><span class="flap" data-t="${esc(p.n.toUpperCase().slice(0, W))}" aria-hidden="true">${'<i></i>'.repeat(W)}</span><span class="vis">${esc(p.n)}.</span><span class="what">${esc(p.d)}</span><span class="kind">${esc(p.k)}</span><span class="go">${esc(p.s)}</span></a></li>`).join('')}</ol></section>`;
// The letters flip into place the first time the board is seen, like the board in a departure hall.
export function board(root, calm) {
  const el = root.querySelector('.board'); if (!el) return;
  const rows = [...el.querySelectorAll('.flap')], set = (r, done) => [...r.children].forEach((c, i) => { const t = r.dataset.t[i] || ''; c.textContent = done(i) || !t.trim() ? t : ABC[Math.random() * 26 | 0]; });
  if (calm || !('IntersectionObserver' in window)) return rows.forEach(r => set(r, () => true));
  rows.forEach(r => set(r, () => false));
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return; io.disconnect();
    rows.forEach((r, y) => { let n = -6 - y * 3; const t = setInterval(() => { if (!r.isConnected) return clearInterval(t); n++; set(r, i => i < n); if (n >= W) clearInterval(t); }, 55); });
  }, { threshold: .25 }); io.observe(el);
}
