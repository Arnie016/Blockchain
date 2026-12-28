// Sends each question to Langfuse, so every answer can be opened there and read step by step: what the AI was asked,
// what it looked up, what it said and why, how long each part took and what it cost.
// It uses Langfuse's own SDK. It only runs when both Langfuse values are set, and it never gets in the way: a failure is only written to the server's log.
//
// Nothing is captured automatically. The caller hands over a finished turn with the family's details and a shared
// position already taken out, and only then is anything written. Automatic capture would send the raw question first.
let kit;
const open = () => kit ||= (() => {
  const { context, diag, DiagLogLevel } = require('@opentelemetry/api'), { AsyncLocalStorageContextManager } = require('@opentelemetry/context-async-hooks'), { BasicTracerProvider } = require('@opentelemetry/sdk-trace-base');
  const { LangfuseSpanProcessor } = require('@langfuse/otel'), T = require('@langfuse/tracing'), e = process.env;
  const say = m => console.error('trace:', String(m).slice(0, 300)), hush = () => { };
  diag.setLogger({ error: say, warn: hush, info: hush, debug: hush, verbose: hush }, { logLevel: DiagLogLevel.ERROR, suppressOverrideMessage: true }); // a refused key shows up in the server's log
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()); // carries the session and visitor onto every step
  // LANGFUSE_PUBLIC_KEY holds either the project's public key (pk-lf-...) or its project ID, whichever Langfuse showed.
  const pub = e.LANGFUSE_PUBLIC_KEY.trim(), secretKey = e.LANGFUSE_SECRET_KEY.trim(), byId = !pub.startsWith('pk-lf-');
  const out = new LangfuseSpanProcessor({ publicKey: pub, secretKey, ...(byId && { additionalHeaders: { Authorization: 'Bearer ' + secretKey, 'langfuse-project-id': pub } }), mediaUploadEnabled: false, baseUrl: (e.LANGFUSE_BASE_URL || e.LANGFUSE_HOST || 'https://cloud.langfuse.com').replace(/\/+$/, ''), environment: e.VERCEL_ENV || 'development', release: (e.VERCEL_GIT_COMMIT_SHA || '').slice(0, 12) || undefined, timeout: 3 });
  T.setLangfuseTracerProvider(new BasicTracerProvider({ spanProcessors: [out] })); // its own provider, so nothing else on the server is picked up
  return { T, out };
})();
const LOOKUP = /^(?:find_places|places_nearby|find_operators)$/, at = ms => new Date(ms);
const usage = u => Object.fromEntries(Object.entries({ input: u?.input_tokens, output: u?.output_tokens, cache_read_input_tokens: u?.cache_read_input_tokens, cache_creation_input_tokens: u?.cache_creation_input_tokens }).filter(([, n]) => n > 0));

// One finished piece of work: a root step with its parts under it, sent in one go.
const send = async (root, about, parts) => {
  if (!process.env.LANGFUSE_PUBLIC_KEY || !process.env.LANGFUSE_SECRET_KEY) return false;
  try {
    const { T, out } = open();
    T.propagateAttributes({ traceName: root.name, ...about }, () => {
      const r = T.startObservation(root.name, root.data, { asType: root.as, startTime: at(root.t0) }), parentSpanContext = r.otelSpan.spanContext();
      for (const p of parts) T.startObservation(p.name, p.data, { asType: p.as, startTime: at(p.t0), parentSpanContext }).end(at(Math.max(p.t0, p.t1)));
      r.end(at(Math.max(root.t0, root.t1)));
    });
    await out.forceFlush(); return true;
  } catch (e) { console.error('trace:', String(e.message).slice(0, 300)); return false; }
};

// One call to the AI. A failed one stays visible, in red, with the reason.
const call = (name, s) => ({
  name, as: 'generation', t0: s.t0, t1: s.t1,
  data: { model: s.model, input: s.input, output: s.output, usageDetails: usage(s.usage), completionStartTime: s.first ? at(s.first) : undefined, modelParameters: s.effort ? { effort: s.effort } : undefined, metadata: { provider: s.via, stop_reason: s.stop }, ...(s.err && { level: 'ERROR', statusMessage: s.err }) }
});

// One turn of the guide.
module.exports = t => send(
  { name: 'answer-traveller', as: 'agent', t0: t.t0, t1: t.t0 + (t.ms || 0), data: { input: t.q, output: t.a, metadata: { turn_id: t.id, ms_to_first_words: t.first || undefined }, ...(t.err && { level: 'WARNING', statusMessage: t.err }) } },
  { sessionId: t.sid, userId: t.who, metadata: { mode: t.mode, answered_by: t.via, language: t.lang, voice: t.voice ? 'yes' : 'no' }, tags: t.tags },
  (t.steps || []).map(s => s.k == 'model' ? call('generate-answer', s) : { name: s.name, as: LOOKUP.test(s.name) ? 'retriever' : 'tool', t0: s.t0, t1: s.t1, data: { input: s.in, output: s.out, ...(s.out?.error && { level: 'WARNING', statusMessage: s.out.error }) } }));

// One check of a visitor's photograph: the words beside it and the verdict. Never the picture, never who sent it.
module.exports.photo = s => send({ name: 'check-photo', as: 'evaluator', t0: s.t0, t1: s.t1, data: { input: s.words, output: s.verdict, ...(s.err && { level: 'ERROR', statusMessage: s.err }) } }, {}, [call('judge-photo', s)]);
