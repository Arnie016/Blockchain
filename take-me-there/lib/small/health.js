// What is switched on right now, as yes or no. Never a key, never a value.
module.exports = (req, res) => {
  const e = process.env, on = !!req.headers['x-vercel-oidc-token'];
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ brain: { own_key: !!e.ANTHROPIC_API_KEY, gateway: on, open_models: on ? (e.GUIDE_OPEN_MODELS ?? 'moonshotai/kimi-k3.2-flash,deepseek/deepseek-v4.1-flash').split(',') : [], qwen: !!e.QWEN_API_KEY, plain_search: true }, model: e.GUIDE_MODEL || 'claude-opus-5-6', ears: e.DEEPGRAM_API_KEY ? 'deepgram' : 'browser', voice: e.DEEPGRAM_API_KEY ? 'deepgram' : 'browser', indian_languages: require('../sarvam.js').live() ? 'sarvam' : 'browser', reminders: !!e.AGENTMAIL_API_KEY && on, tracing: !!(e.LANGFUSE_PUBLIC_KEY && e.LANGFUSE_SECRET_KEY), record: on, researchers: !!e.ANTHROPIC_API_KEY && on, browser_agent: !!e.ANTHROPIC_API_KEY && on, booking: !!e.BROWSER_USE_API_KEY && on, reviews: !!e.GOOGLE_PLACES_KEY }));
};
