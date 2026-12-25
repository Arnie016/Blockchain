# Take me there

Search the world by what you want to do, plan the trip, and keep what you learned.

- `public/` is the whole site: plain HTML, CSS and JavaScript, no build step.
- `api/search.js` searches `data/places.ndjson.gz`, 174,179 listings from Wikivoyage.
- `tools/serve.js` runs it locally: `node tools/serve.js`, then open http://localhost:4321.
- `tools/heroes.py` refreshes the photographs in `public/img`.

- `public/people.js` is sign-in, the photo wall and the upload form.
- `public/extras.js` is voice search and the "Other departures" board. Edit the list at the top of that file to change which projects it shows.
- `api/review.js` checks each new photo: it reads the real size, turns away a picture that is already on the wall (even resized or saved again), then shows it to an AI model, which keeps or declines it. The model is set in `PHOTO_CHECK_MODEL`. It uses the key in `ANTHROPIC_API_KEY` if that is set in Vercel, and Vercel AI Gateway otherwise.
- `api/photo.js` serves `/photo/<id>`, the link people share, with the photograph in the page header so it shows up in chats.
- `supabase/schema.sql` is the whole database: people, photos, likes, comments, shares, points, fingerprints and the nightly tidy-up.
- `supabase/` holds the database rules and two functions: `account` (join, reset, leave) and `verdict` (records the decision, and only listens to this project on Vercel).

Trips, flights and passports stay in the visitor's browser. Accounts are only for sharing photos: a name, a password and a recovery code, with no email address.

To review reported photos, open the `photos` table in Supabase and look for the status `hidden`. Set it back to `kept` to show one again, or delete the row and its file in the `kept` bucket.

## Licences

The code is not open source; see `package.json`. The data keeps its own licences:
place text is CC BY-SA 4.0 by Wikivoyage contributors, shortened. Every photograph is from Wikimedia Commons, resized, with its photographer, licence and source in `public/photos.json`. Airports are from OurAirports and borders from Natural Earth, both public domain. three.js is MIT.
