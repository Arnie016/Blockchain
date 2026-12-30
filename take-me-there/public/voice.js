// Talking and listening, shared by the planner and the operator pages.
// With a Deepgram pass from this site's server the microphone streams to Deepgram, and signed sentences are read by its voice.
// When the server cannot hand out a pass it does the listening itself: the sentence is recorded here and sent when the person stops.
// Without either, the browser's own listening and voice are used.
import { canListen, listen } from '/extras.js';
export const LANGS = [['en-US', 'English'], ['fi-FI', 'Suomi'], ['sv-SE', 'Svenska'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español'], ['it-IT', 'Italiano'], ['pt-PT', 'Português'], ['nl-NL', 'Nederlands'], ['ja-JP', '日本語'], ['ko-KR', '한국어'], ['zh-CN', '中文'], ['hi-IN', 'हिन्दी'], ['ta-IN', 'தமிழ்'], ['te-IN', 'తెలుగు'], ['ml-IN', 'മലയാളം'], ['kn-IN', 'ಕನ್ನಡ'], ['bn-IN', 'বাংলা'], ['mr-IN', 'मराठी'], ['gu-IN', 'ગુજરાતી'], ['pa-IN', 'ਪੰਜਾਬੀ'], ['or-IN', 'ଓଡ଼ିଆ'], ['as-IN', 'অসমীয়া'], ['ur-IN', 'اردو'], ['ne-IN', 'नेपाली'], ['kok-IN', 'कोंकणी'], ['ks-IN', 'کٲشُر'], ['sd-IN', 'سنڌي'], ['sa-IN', 'संस्कृतम्'], ['sat-IN', 'ᱥᱟᱱᱛᱟᱲᱤ'], ['mni-IN', 'ꯃꯤꯇꯩꯂꯣꯟ'], ['brx-IN', 'बड़ो'], ['mai-IN', 'मैथिली'], ['doi-IN', 'डोगरी'], ['id-ID', 'Bahasa Indonesia'], ['th-TH', 'ไทย'], ['vi-VN', 'Tiếng Việt'], ['ar-SA', 'العربية']];
const main = l => l.split('-')[0].toLowerCase(); // never cut to two letters: kok is Konkani and ko is Korean
const QUIET = ['as', 'ur', 'ne', 'kok', 'ks', 'sd', 'sa', 'sat', 'mni', 'brx', 'mai', 'doi']; // understood when spoken, but no paid voice reads them
const MULTI = ['en', 'es', 'fr', 'de', 'hi', 'ru', 'pt', 'ja', 'it', 'nl']; // languages Deepgram can tell apart on its own
export const mem = (k, v) => { try { if (v === undefined) return localStorage[k]; localStorage[k] = v; } catch { } };
export const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
export const who = mem('tmt-who') || (() => { const u = uuid(); mem('tmt-who', u); return u; })(); // a random number for this browser, so the site can count who comes back
export const V = { lang: mem('tmt-lang') || (LANGS.find(l => main(l[0]) == main(navigator.language || 'en')) || LANGS[0])[0], aloud: false, idle: null };

/* ---------- speaking ---------- */
const line = []; let playing = null;
export const hush = () => { line.length = 0; try { if (playing?.pause) playing.pause(); speechSynthesis?.cancel(); } catch { } playing = null; };
export const silent = () => !playing && !line.length;
// Another language's voice would only make noise of it, so without a voice of its own the answer stays on the screen.
export const mute = () => QUIET.includes(main(V.lang)) && !(window.speechSynthesis?.getVoices() || []).some(v => main(v.lang.replace('_', '-')) == main(V.lang));
const own = (text, done) => { if (mute()) return done(); try { const u = new SpeechSynthesisUtterance(text); u.lang = V.lang; u.onend = u.onerror = done; playing = u; speechSynthesis.speak(u); } catch { done(); } };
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
    const two = main(V.lang), stream = await navigator.mediaDevices.getUserMedia({ audio: true }); let ws, rec, heard = '', over = false, quiet;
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
  // Records one sentence and lets the server turn it into words. It stops by itself after a second and a half of quiet.
  async function taped() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }), type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)) || '', rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : {}), bits = []; let over = false, tick, spoke = 0, last = performance.now(), low = 1; const t0 = last, ctx = new AudioContext(), an = ctx.createAnalyser(), wave = new Float32Array(1024);
    an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an); rec.ondataavailable = e => e.data.size && bits.push(e.data);
    const end = send => { if (over) return; over = true; clearInterval(tick); rec.onstop = async () => { stream.getTracks().forEach(t => t.stop()); ctx.close().catch(() => { }); rest(); if (!send || !spoke) return send && live() && failed('missed'); const b = box(), was = b?.placeholder; if (b) b.placeholder = 'Writing down what you said'; let text = ''; try { const r = await fetch('/api/hear?l=' + main(V.lang), { method: 'POST', headers: { 'Content-Type': (rec.mimeType || 'audio/webm').split(';')[0] }, body: new Blob(bits) }); if (r.ok) text = (await r.json()).text || ''; } catch { } const c = box(); if (c) c.placeholder = was || ''; if (!live()) return; if (!text) return failed('missed'); put(text); done(text); }; try { rec.stop(); } catch { rest(); } };
    tick = setInterval(() => { an.getFloatTimeDomainData(wave); let s = 0; for (const v of wave) s += v * v; const v = Math.sqrt(s / wave.length), t = performance.now(); low = Math.min(low * 1.01, Math.max(v, .0015)); if (v > Math.max(.012, low * 3.5)) { spoke++; last = t; } if ((spoke > 2 && t - last > 1500) || t - t0 > 20000 || (!spoke && t - t0 > 8000)) end(true); }, 60);
    rec.start(250); return () => end(true);
  }
  async function start() {
    hush(); put(''); on(true); stop = rest;
    let cap = null; try { cap = await (await fetch('/api/voice?l=' + main(V.lang), { method: 'POST' })).json(); } catch { }
    if (!live() || el()?.getAttribute('aria-pressed') != 'true') return;
    if (cap?.pass && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) try { stop = await paid(cap.pass); return; } catch (e) { if (e?.name == 'NotAllowedError') { rest(); return failed('blocked'); } }
    if (cap?.ears == 'record' && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) try { stop = await taped(); return; } catch (e) { if (e?.name == 'NotAllowedError') { rest(); return failed('blocked'); } }
    if (!canListen) { rest(); return toast('This browser cannot listen. Type instead.'); }
    const end = listen(el(), (t, fin) => { put(t); if (fin && t) done(t); }, failed, rest, V.lang); stop = () => { end(); rest(); };
  }
  return { toggle: () => stop ? stop() : start(), start, stop: () => stop?.(), get on() { return !!stop; } };
}
