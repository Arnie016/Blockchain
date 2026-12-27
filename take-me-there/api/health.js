// What is switched on right now, as yes or no. Never a key, never a value.
module.exports = (req, res) => {
  const e = process.env, on = !!req.headers['x-vercel-oidc-token'];
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ brain: { own_key: !!e.ANTHROPIC_API_KEY, gateway: on, plain_search: true }, model: e.GUIDE_MODEL || 'claude-opus-5-6', ears: e.DEEPGRAM_API_KEY ? 'deepgram' : 'browser', voice: e.DEEPGRAM_API_KEY ? 'deepgram' : 'browser', tracing: !!(e.LANGFUSE_PUBLIC_KEY && e.LANGFUSE_SECRET_KEY), record: on, booking: !!e.BROWSER_USE_API_KEY && on, reviews: !!e.GOOGLE_PLACES_KEY }));
};
