// Sarvam hears all 22 official Indian languages and speaks ten of them. English stays with Deepgram. Off unless SARVAM_API_KEY is set.
// The page says or-IN for Odia, as browsers do; Sarvam says od-IN.
const SPEAKS = ['hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'gu', 'pa', 'or'], HEARS = [...SPEAKS, 'as', 'ur', 'ne', 'kok', 'ks', 'sd', 'sa', 'sat', 'mni', 'brx', 'mai', 'doi'], BASE = 'https://api.sarvam.ai', code = l => (l == 'or' ? 'od' : l) + '-IN';
// A key that starts with sk_samvaad belongs to their phone agents, and the speech service refuses it: count that as no key.
const live = () => !!process.env.SARVAM_API_KEY && !process.env.SARVAM_API_KEY.startsWith('sk_samvaad');
// Six of them have codes of three letters, so a code is never cut to two: kok is Konkani and ko is Korean.
const main = l => String(l || '').split('-')[0].toLowerCase(), on = l => live() && SPEAKS.includes(main(l)), hears = l => live() && HEARS.includes(main(l));
const head = () => ({ 'api-subscription-key': process.env.SARVAM_API_KEY });
const bad = async (what, r) => { console.error(`sarvam ${what}:`, r.status, (await r.text()).slice(0, 200)); return null; };
// One sentence as an MP3, or null.
async function speak(text, l) {
  const r = await fetch(BASE + '/text-to-speech', { method: 'POST', headers: { ...head(), 'Content-Type': 'application/json' }, body: JSON.stringify({ text, language_code: code(main(l)), model: 'bulbul:v3', speaker: process.env.SARVAM_SPEAKER || 'priya', output_audio_codec: 'mp3' }), signal: AbortSignal.timeout(12000) });
  if (!r.ok) return bad('voice', r); const a = (await r.json()).audios?.[0]; return a ? Buffer.from(a, 'base64') : null;
}
// The words in a recording of up to 30 seconds, or null.
async function hear(body, type, l) {
  const f = new FormData(); f.append('file', new Blob([body], { type }), 'said.' + ({ 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/aac': 'aac' }[type] || 'webm')); f.append('model', 'saaras:v4'); f.append('mode', 'transcribe'); f.append('language_code', code(main(l)));
  const r = await fetch(BASE + '/speech-to-text', { method: 'POST', headers: head(), body: f, signal: AbortSignal.timeout(12000) });
  return r.ok ? String((await r.json()).transcript || '') : bad('ears', r);
}
module.exports = { SPEAKS, HEARS, main, live, on, hears, speak, hear };
