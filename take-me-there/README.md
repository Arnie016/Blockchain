# Take me there

Search the world by what you want to do, plan the trip, and keep what you learned.

- `public/` is the whole site: plain HTML, CSS and JavaScript, no build step.
- `api/search.js` searches `data/places.ndjson.gz`, 174,179 listings from Wikivoyage.
- `tools/serve.js` runs it locally: `node tools/serve.js`, then open http://localhost:4321.
- `tools/heroes.py` refreshes the photographs in `public/img`.

- `public/people.js` is sign-in, the photo wall and the upload form.
- `public/extras.js` is voice search and the "Other departures" board. Edit the list at the top of that file to change which projects it shows.
- `api/review.js` checks each new photo: it reads the real size, turns away a picture that is already on the wall (even resized or saved again), then shows it to an AI model, which keeps or declines it. The model is set in `PHOTO_CHECK_MODEL`. It uses the key in `ANTHROPIC_API_KEY` if that is set in Vercel, and Vercel AI Gateway otherwise.
- `lib/film.js` turns an uploaded video (50 MB at most) into 30 silent seconds at 720p with ffmpeg, and takes the frames the checker looks at. A video is a row in `photos` with `kind = 'video'`; its cover is `kept/<person>/<id>.jpg` and the video is beside it as `.mp4`. Originals wait in the private `clips` bucket. `supabase/moments.sql` is the change for a database made before this. Put it in first, then the `verdict` and `account` functions, then the site.
- `api/photo.js` serves `/photo/<id>`, the link people share, with the photograph in the page header so it shows up in chats.
- `supabase/schema.sql` is the whole database: people, photos, likes, comments, shares, points, fingerprints and the nightly tidy-up.
- `supabase/` holds the database rules and two functions: `account` (join, reset, leave) and `verdict` (records the decision, and only listens to this project on Vercel).

Trips, flights and passports stay in the visitor's browser. Accounts are only for sharing photos: a name, a password and a recovery code, with no email address.

To review reported photos, open the `photos` table in Supabase and look for the status `hidden`. Set it back to `kept` to show one again, or delete the row and its file in the `kept` bucket.

## Licences

The code is not open source; see `package.json`. The data keeps its own licences:
place text is CC BY-SA 4.0 by Wikivoyage contributors, shortened. Every photograph is from Wikimedia Commons, resized, with its photographer, licence and source in `public/photos.json`. Airports are from OurAirports and borders from Natural Earth, both public domain. three.js is MIT.

## The planner

`/plan` is one screen: the agent on the left with the steps it really took, a map in the middle, and the trip on the right, which can be dragged apart, dated, priced and shared.

- `lib/plan.js` builds the trip without any AI: it reads a sentence, scores places, picks towns, orders them by the shortest way, and fills days by distance, opening hours, season and daylight. `lib/parts.js` knows the parts of the world.
- `data/land` holds one file per country, made by `tools/land.py` from the open Wikivoyage dump.
- `api/plan.js` serves the page when someone changes days, month or pace, and gives a place's contact details.
- `public/map.js` is MapLibre with borders from Natural Earth and streets from OpenFreeMap.

`api/book.js` is the booking agent. A traveller approves the site, date, people and details first; then Browser Use opens that business's own website in a cloud browser, fills in the form and stops before paying. The address always comes from this site's own data. Each run has a one dollar ceiling, and each visitor gets five runs a day. It has been tested against a stand-in, not yet against the real service. Without a key, every stop opens the business's own site, email or phone.

### Who is coming

`lib/family.js` reads a family out of a plain sentence ("us two, my mum and kids of 6 and 10"), weighs every stop for each of them, and says what it noticed about the trip: long roads, heavy rain, days with nothing for the youngest, the nearest hospital, a saved place that did not fit. Each note names its source and offers a fix that can be undone. It asks one question at a time and never needs an answer.

`booking_brief` in `lib/mcp.js` gives an assistant what it needs to book a real place with the business itself. It has no key and no cost, and it books nothing.

`tools/practice` is a rehearsal of a booking that an assistant starts and a person is asked to decide, with made-up businesses. It runs only on your machine and is never part of the published site: `PRACTICE=1 node tools/serve.js`, then connect an assistant to http://localhost:4321/mcp. It uses the Chrome on your machine, or the one in `CHROMIUM_PATH`. It calls no AI.

Two of the practice businesses, `walk` and `kayak`, are paid for when you book. The card is saved at a pretend payment company with its own address (`tools/practice/pay.js`, on the next port up). There is nowhere to type a card number. Each payment is agreed to there, and the pass it gives works once, for that business and that amount.

`tools/extension` is a rehearsal of a Chrome extension. It fills in the made-up form at http://localhost:4321/practice/form and does nothing on any other site.

The approval buttons are ordinary buttons. An assistant that controls the browser or the desktop can press them, so they do not prove that a person agreed. `tools/practice/README.md` has the limits.

Who is coming stays in the browser. It is sent only to work out the trip, never in an address, never in a shared link and never in the record. One press forgets it.

### Bucket list and reviews

- `public/bucket.js` is the bucket list. It is kept in the browser, and one press plans a trip around a country's saved places.
- A place shows what other guides and this site's visitors wrote about it, to scroll through sideways.
- `api/reviews.js` fetches up to five Google reviews for `/reviews` when `GOOGLE_PLACES_KEY` is set. They carry the writer's name and a link, sit on a page with no map, and are never stored, as Google's terms ask. It has been tested against a stand-in, not yet against Google. Set a daily quota on the key in Google Cloud, because each lookup is billed.
- `public/pics.js` looks on Wikimedia Commons for a real photograph of a place that has none. No clear match means no picture.

The traveller can also write to operators the owner has checked (`/operators` is where they ask to be listed). The site sells nothing and takes no payments.

## The agent

It is built not to go silent. `api/guide.js` tries, in order: the site's own Anthropic key, Vercel's AI gateway, then plain search with no AI at all. The AI answers at most 300 questions a day for the whole site (200 for one visitor). The number is in `supabase/functions/guide/index.ts`, and nothing is sent to the AI until that check has said yes. After that, plain search answers. Every turn is recorded by the `guide` function in `supabase/functions`, which only listens to this site's production server. `/numbers` shows the live counts and which parts are switched on.

Everything optional is switched on by adding a value in the Vercel project settings, never in this repository. `bash tools/keys.sh` asks for the API keys one at a time, checks each one with the company it belongs to, saves them in Vercel and restarts the site:

| Setting | What it turns on |
|---|---|
| `ANTHROPIC_API_KEY` | AI answers through the site's own key |
| `GUIDE_MODEL` | Which Claude model answers (default `claude-opus-5-6`) |
| `GUIDE_EFFORT` | How hard it thinks: `low`, `medium` (default) or `high` |
| `BROWSER_USE_API_KEY` | The booking agent |
| `GOOGLE_PLACES_KEY` | Google reviews on `/reviews` |
| `AGENTMAIL_API_KEY` | Trip reminders by email, and labels on every email that arrives. A key made for one inbox is best: the site asks it which inbox that is. `/api/mail` shows what is known. `webhook` is only the switch at AgentMail (`on`, `off` or `unknown`). `site_labels` are the site's own rules in `lib/tag.js`: `not_proven` until this running copy of the site has labelled an email, then `seen`. `smart_labels` are AgentMail's AI labels: `true` only when all ten names are set, with the rest in `smart_labels_missing`, while `smart_labels_api` says whether AgentMail answered. Labels someone already set on the inbox are never changed (`own_set`), and a label with the right name may still ask a different question. Those need [AgentMail Labs](https://docs.agentmail.to/smart-labels), which an admin of the account joins in its console and which the EU does not have yet (`not_in_region`); `smart_labels_need` says what stands in the way. The site sets them by itself afterwards if the inbox has none. Test: `node tools/tests/mail-status.js` |
| `QWEN_API_KEY` | A backup for the guide on Alibaba Model Studio. `QWEN_BASE_URL` is the Anthropic-compatible address shown there, `QWEN_MODEL` the model |
| `SARVAM_API_KEY` | Listening in all 22 official Indian languages, and a natural voice in ten of them |
| `DEEPGRAM_API_KEY` | Deepgram listening in many languages and a natural voice |
| `DEEPGRAM_VOICES` | Extra voices by language, as JSON; English is on by default |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | A step-by-step trace of every answer and photo check in Langfuse. The public value can be the `pk-lf-` key or the project ID. `LANGFUSE_BASE_URL` if not the EU cloud |

Traces are written by `lib/trace.js` after an answer is finished. Family and health details, anything that would show a shared position, and photographs are taken out before a trace is made.

Without any of them the guide still works: plain search answers, and the browser's own listening and voice are used.

## Costs, esoteric mode, videos and the connector

- `lib/cost.js` estimates a day, a week and a trip from `data/rates.json` (US State Department hotel and meal rates, public domain, read December 2026 from allowancesapi.com while allowances.state.gov was down).
- `lib/fx.js` has the exchange rates (open.er-api.com, no key, a link to them is required) and the money of each country.
- A trip through several countries is one plan for each: the open one is `X.plan`, the others wait in `X.legs`.
- `lib/odd.js` picks strange and daring places with precautions. `HELD` lists the countries where it suggests nothing.
- `lib/clip.js` reads a TikTok or YouTube link through each site's oEmbed address. It never opens the link itself.
- `/mcp` has every tool. `/mcp/plan`, `/places`, `/money`, `/calendar`, `/rules`, `/wild` and `/connect` each have a few. `public/skill.md` is the skill file.
- `public/changelog.md` is the changelog, shown at `/changelog`. Add a line there with every release.
- `AGENTMAIL_INBOX` is only needed when the mail plan has no free inbox. Otherwise reminders make `takemethere@agentmail.to` themselves.

