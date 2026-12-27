#!/usr/bin/env bash
# Puts the site's API keys into its Vercel project, once. They stay there for every later release.
# Each key is typed out of sight, checked with the company it belongs to, and sent only to them and to Vercel.
# Nothing is written to this computer. Run it again at any time to add or change a key.
V="npx -y vercel@latest"; P="--project take-me-there --scope itsarnavsalkade-gmailcoms-projects"; SITE=take-me-there-tau.vercel.app; NEW=

command -v npx >/dev/null || { echo "This needs Node.js. Install it from https://nodejs.org, then run the same line again."; exit 1; }
$V whoami </dev/null >/dev/null 2>&1 || { echo "First, sign in to Vercel."; $V login || exit 1; }
echo "Checking what is already saved..."
HAVE=$($V env ls production $P </dev/null 2>/dev/null) || { echo "This Vercel account cannot open the take-me-there project. Sign in with the account that owns it: $V login"; exit 1; }

# Asks a company whether a key is real. The key goes in through a pipe, so it never shows up in the list of running programs.
code() { printf 'header = "%s"\n' "${@:2}" | curl -s -m 20 -o /dev/null -w '%{http_code}' -K - "$1"; }
save() { printf %s "$2" | $V env add "$1" --environment production --sensitive --force --yes $P >/dev/null 2>&1 && NEW=1 && echo "  Saved." || echo "  Vercel did not save $1. Run the same line again."; }
# Reads one key into K. Returns false when it is skipped.
key() {
  printf '\n%s\n  Where: %s\n' "$2" "$3"
  if printf %s "$HAVE" | grep -q "$1"; then printf '  Already saved. Press Enter to keep it, or paste a new one: '; else printf '  Paste it and press Enter (nothing will show). Or press Enter to skip: '; fi
  read -rs K; echo; K=$(printf %s "$K" | tr -d '[:space:]"\\'); [ -n "$K" ]
}
# Keeps asking until the key is accepted or skipped. Only a clear "no" counts as a wrong key.
good() {
  while key "$1" "$2" "$3"; do
    case $1 in
      ANTHROPIC_API_KEY) R=$(code https://api.anthropic.com/v1/models "x-api-key: $K" "anthropic-version: 2023-06-01");;
      DEEPGRAM_API_KEY) R=$(code https://api.deepgram.com/v1/auth/token "Authorization: Token $K");;
      *) R=;;
    esac
    case $R in 401|403) echo "  That key was refused. Copy it again, all of it.";; *) save "$1" "$K"; return;; esac
  done
}

good ANTHROPIC_API_KEY "Anthropic, for the AI" https://platform.claude.com/settings/keys
good DEEPGRAM_API_KEY "Deepgram, for the voice" "https://console.deepgram.com, then API Keys"

LF="https://cloud.langfuse.com, open your project, then Settings, then API Keys"
if key LANGFUSE_SECRET_KEY "Langfuse secret key, for monitoring (starts with sk-lf-)" "$LF"; then
  S=$K
  if key LANGFUSE_PUBLIC_KEY "Langfuse public key (starts with pk-lf-) or project ID" "same page"; then
    case $K in pk-lf-*) A="Authorization: Basic $(printf %s "$K:$S" | base64 | tr -d '\n')"; B="x-from: setup";; *) A="Authorization: Bearer $S"; B="langfuse-project-id: $K";; esac
    H=; for h in https://cloud.langfuse.com https://us.cloud.langfuse.com https://jp.cloud.langfuse.com; do [ "$(code $h/api/public/projects "$A" "$B")" = 200 ] && H=$h && break; done
    if [ -n "$H" ]; then echo "  Found your project at $H"; save LANGFUSE_SECRET_KEY "$S"; save LANGFUSE_PUBLIC_KEY "$K"; save LANGFUSE_BASE_URL "$H"; else echo "  Langfuse did not accept that pair, so neither was saved."; fi
  else echo "  Both are needed, so neither was saved."; fi
fi

good BROWSER_USE_API_KEY "Browser Use, for the booking agent" "https://cloud.browser-use.com, then API Keys"
good GOOGLE_PLACES_KEY "Google Places, for Google reviews" https://console.cloud.google.com/apis/credentials

if [ -n "$NEW" ]; then printf '\nRestarting the site with the new keys. This takes about a minute.\n'; $V redeploy $SITE --environment production --scope itsarnavsalkade-gmailcoms-projects >/dev/null 2>&1 || echo "The restart failed. The keys are saved: open the project on vercel.com and press Redeploy."; fi
printf '\nWhat is on now:\n'
curl -s -m 20 "https://$SITE/api/health" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const h=JSON.parse(s),r=(n,on)=>console.log("  "+(on?"on   ":"off  ")+n);r("AI",h.brain.own_key);r("Deepgram voice",h.voice=="deepgram");r("Langfuse monitoring",h.tracing);r("Booking agent",h.booking);r("Google reviews",h.reviews)}catch{console.log("  The site did not answer. Try again in a minute.")}})'
