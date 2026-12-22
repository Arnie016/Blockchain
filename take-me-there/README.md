# Take me there

Search the world by what you want to do, plan the trip, and keep what you learned.

- `public/` is the whole site: plain HTML, CSS and JavaScript, no build step.
- `api/search.js` searches `data/places.ndjson.gz`, 174,179 listings from Wikivoyage.
- `tools/serve.js` runs it locally: `node tools/serve.js`, then open http://localhost:4321.
- `tools/heroes.py` refreshes the photographs in `public/img`.

Trips, flights and passports stay in the visitor's browser. There is no account and no database.

## Licences

The code is not open source; see `package.json`. The data keeps its own licences:
place text is CC BY-SA 4.0 by Wikivoyage contributors, shortened. Every photograph is from Wikimedia Commons, resized, with its photographer, licence and source in `public/photos.json`. Airports are from OurAirports and borders from Natural Earth, both public domain. three.js is MIT.
