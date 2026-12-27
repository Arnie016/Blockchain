// Talking and listening, shared by the planner and the operator pages.
// With a Deepgram pass from this site's server the microphone streams to Deepgram, and signed sentences are read by its voice.
// Without one, the browser's own listening and voice are used.
import { canListen, listen } from '/extras.js';
export const LANGS = [['en-US', 'English'], ['fi-FI', 'Suomi'], ['sv-SE', 'Svenska'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español'], ['it-IT', 'Italiano'], ['pt-PT', 'Português'], ['nl-NL', 'Nederlands'], ['ja-JP', '日本語'], ['ko-KR', '한국어'], ['zh-CN', '中文'], ['hi-IN', 'हिन्दी'], ['id-ID', 'Bahasa Indonesia'], ['th-TH', 'ไทย'], ['vi-VN', 'Tiếng Việt'], ['ar-SA', 'العربية']];
const MULTI = ['en', 'es', 'fr', 'de', 'hi', 'ru', 'pt', 'ja', 'it', 'nl']; // languages Deepgram can tell apart on its own
export const mem = (k, v) => { try { if (v === undefined) return localStorage[k]; localStorage[k] = v; } catch { } };
export const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
export const who = mem('tmt-who') || (() => { const u = uuid(); mem('tmt-who', u); return u; })(); // a random number for this browser, so the site can count who comes back
export const V = { lang: mem('tmt-lang') || (LANGS.find(l => l[0].slice(0, 2) == (navigator.language || 'en').slice(0, 2)) || LANGS[0])[0], aloud: false, idle: null };

/* ---------- speaking ---------- */
const line = []; let playing = null;
export const hush = () => { line.length = 0; try { if (playing?.pause) playing.pause(); speechSynthesis?.cancel(); } catch { } playing = null; };
export const silent = () => !playing && !line.length;
const own = (text, done) => { try { const u = new SpeechSynthesisUtterance(text); u.lang = V.lang; u.onend = u.onerror = done; playing = u; speechSynthesis.speak(u); } catch { done(); } };
export const say = o => { line.push(o); pump(); }; // { v: the sentence, k: its signature for the paid voice }
function pump() {
  if (playing) return; const o = line.shift(); if (!o) return V.idle?.();
  const done = () => { playing = null; pump(); };
  if (!o.k) return own(o.v, done);
  const a = new Audio(`/api/say?l=${encodeURIComponent(V.lang)}&k=${o.k}&t=${encodeURIComponent(o.v)}`); let bad = false; const fail = () => { if (bad) return; bad = true; playing = null; own(o.v, done); };
  playing = a; a.onended = done; a.onerror = fail; a.play().catch(fail);
}

/* ---------- listening ---------- */
// el() and box() give the button and the text box as they are now, because the page redraws them. done(text) gets the sentence.
export function ear({ el, box, live, done, toast }) {
  let stop = null;
  const on = v => el()?.setAttribute('aria-pressed', String(v)), put = t => { const b = box(); if (b) { b.value = t; b.dispatchEvent(new Event('input', { bubbles: true })); } };
  const rest = () => { stop = null; on(false); };
  const failed = why => toast(why == 'blocked' ? 'The microphone is blocked for this site. Type instead, or allow it in your browser.' : 'I did not catch that. Try again, or type.');
  async function paid(pass) {
    const two = V.lang.slice(0, 2), stream = await navigator.mediaDevices.getUserMedia({ audio: true }); let ws, rec, heard = '', over = false, quiet;
    const end = send => { if (over) return; over = true; clearTimeout(quiet); try { rec?.state != 'inactive' && rec.stop(); } catch { } stream.getTracks().forEach(t => t.stop()); try { ws.close(); } catch { } rest(); if (send && heard.trim()) done(heard.trim()); };
    try {
      ws = new WebSocket(`wss://api.deepgram.com/v1/listen?model=nova-3&language=${MULTI.includes(two) ? 'multi' : two}&interim_results=true&smart_format=true&endpointing=500`, ['bearer', pass]);
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = ws.onclose = no; setTimeout(no, 5000); });
    } catch (e) { stream.getTracks().forEach(t => t.stop()); throw e; }
    rec = new MediaRecorder(stream); rec.ondataavailable = e => { if (e.data.size && ws.readyState == 1) ws.send(e.data); }; rec.start(250);
    quiet = setTimeout(() => end(true), 12000);
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type != 'Results') return; const t = m.channel?.alternatives?.[0]?.transcript || ''; if (t) { clearTimeout(quiet); quiet = setTimeout(() => end(true), 12000); }
      if (m.is_final && t) heard += (heard ? ' ' : '') + t; put((heard + ' ' + (m.is_final ? '' : t)).trim()); if (m.speech_final && heard.trim()) end(true); };
    ws.onclose = () => end(true); ws.onerror = () => end(false);
    return () => end(true);
  }
  async function start() {
    hush(); put(''); on(true); stop = rest;
    let cap = null; try { cap = await (await fetch('/api/voice', { method: 'POST' })).json(); } catch { }
    if (!live() || el()?.getAttribute('aria-pressed') != 'true') return;
    if (cap?.pass && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) try { stop = await paid(cap.pass); return; } catch (e) { if (e?.name == 'NotAllowedError') { rest(); return failed('blocked'); } }
    if (!canListen) { rest(); return toast('This browser cannot listen. Type instead.'); }
    const end = listen(el(), (t, fin) => { put(t); if (fin && t) done(t); }, failed, rest, V.lang); stop = () => { end(); rest(); };
  }
  return { toggle: () => stop ? stop() : start(), start, stop: () => stop?.(), get on() { return !!stop; } };
}
