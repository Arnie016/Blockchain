// Which Deepgram voice reads which language. English is on from the start. To add more, set DEEPGRAM_VOICES
// in the project settings to something like {"es":"<a Spanish voice>"}; any other language is read by the browser's own voice.
exports.voices = () => {
  let more = {}; try { more = JSON.parse(process.env.DEEPGRAM_VOICES || '{}'); } catch { }
  return Object.fromEntries(Object.entries({ en: 'aura-2-thalia-en', ...more }).filter(([l, v]) => /^[a-z]{2}$/.test(l) && /^[a-z0-9-]{3,60}$/.test(String(v))));
};
