// The planner's map: the Earth at night, lit where a wish can come true, then daylight and a road once there is a trip.
// Drawn by MapLibre (open source, kept in /vendor). Streets come from OpenFreeMap, made from OpenStreetMap, and only load once there
// is a trip to show. Without them the country shapes on this site still carry the route.
import { esc, calm } from '/app.js';
const NIGHT = { sea: '#1B2561', land: '#33418F', edge: '#4B5AAE' }, DAY = { sea: '#D9E3F3', land: '#F7F9FC', edge: '#B9C4DC' }, INK = '#141B4D', SIGN = '#FFC629';
const none = { type: 'FeatureCollection', features: [] }, pt = (lo, la, properties = {}) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [lo, la] } }), way = c => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } });
let lib; const load = () => lib ||= new Promise((ok, no) => {
  const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = '/vendor/maplibre-gl.css'; document.head.append(c);
  const s = document.createElement('script'); s.src = '/vendor/maplibre-gl-csp.js'; s.onerror = no; s.onload = () => { maplibregl.setWorkerUrl('/vendor/maplibre-gl-csp-worker.js'); ok(maplibregl); }; document.head.append(s);
}).catch(e => { lib = null; throw e; });
// Streets, water and names, in this site's colours. Layer names follow the OpenMapTiles schema that OpenFreeMap serves.
const zoomed = (...s) => ['interpolate', ['exponential', 1.4], ['zoom'], ...s], cls = (...c) => ['match', ['get', 'class'], c, true, false], name = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const STREETS = [
  { id: 'o-green', type: 'fill', 'source-layer': 'landcover', filter: cls('wood', 'grass'), paint: { 'fill-color': '#E3ECE2', 'fill-opacity': .75 } },
  { id: 'o-park', type: 'fill', 'source-layer': 'park', paint: { 'fill-color': '#DDEADC', 'fill-opacity': .6 } },
  { id: 'o-water', type: 'fill', 'source-layer': 'water', minzoom: 4, paint: { 'fill-color': DAY.sea } },
  { id: 'o-river', type: 'line', 'source-layer': 'waterway', minzoom: 8, paint: { 'line-color': '#C2D2EA', 'line-width': zoomed(8, .5, 16, 4) } },
  { id: 'o-build', type: 'fill', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#E3E8F2' } },
  { id: 'o-small', type: 'line', 'source-layer': 'transportation', minzoom: 12.5, filter: cls('minor', 'service', 'track'), paint: { 'line-color': '#DDE3EE', 'line-width': zoomed(12.5, .6, 18, 12) } },
  { id: 'o-path', type: 'line', 'source-layer': 'transportation', minzoom: 14, filter: cls('path'), paint: { 'line-color': '#C9D2E3', 'line-width': 1.2, 'line-dasharray': [2, 1.5] } },
  { id: 'o-mid', type: 'line', 'source-layer': 'transportation', minzoom: 9, filter: cls('secondary', 'tertiary'), paint: { 'line-color': '#D3DBE9', 'line-width': zoomed(9, .6, 18, 18) } },
  { id: 'o-big', type: 'line', 'source-layer': 'transportation', minzoom: 5, filter: cls('motorway', 'trunk', 'primary'), paint: { 'line-color': '#C3CDE1', 'line-width': zoomed(5, .6, 10, 2, 18, 24) } },
  { id: 'o-rail', type: 'line', 'source-layer': 'transportation', minzoom: 7, filter: cls('rail'), paint: { 'line-color': '#97A3C2', 'line-width': 1, 'line-dasharray': [4, 2] } },
  { id: 'o-edge', type: 'line', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': '#93A0C0', 'line-width': 1 } },
  { id: 'o-street', type: 'symbol', 'source-layer': 'transportation_name', minzoom: 14, layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11.5 }, paint: { 'text-color': '#6A749B', 'text-halo-color': '#fff', 'text-halo-width': 1.4 } },
  { id: 'o-town', type: 'symbol', 'source-layer': 'place', minzoom: 5, filter: cls('city', 'town', 'village', 'suburb'), layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': ['match', ['get', 'class'], 'city', 14, 'town', 12.5, 11.5], 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': '#545E8A', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } }
];

export async function makeMap(el, on) {
  const L = await load(), t = calm ? 0 : 900, tr = { duration: t };
  const map = new L.Map({
    container: el, center: [15, 28], zoom: 1.1, minZoom: .4, maxZoom: 17, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, fadeDuration: calm ? 0 : 250,
    style: { version: 8, projection: { type: 'globe' }, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', transition: tr,
      sources: { land: { type: 'geojson', data: '/land.json' }, dots: { type: 'geojson', data: none }, line: { type: 'geojson', data: none }, day: { type: 'geojson', data: none }, stops: { type: 'geojson', data: none } },
      layers: [
        { id: 'sea', type: 'background', paint: { 'background-color': NIGHT.sea, 'background-color-transition': tr } },
        { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': NIGHT.land, 'fill-color-transition': tr } },
        { id: 'edge', type: 'line', source: 'land', paint: { 'line-color': NIGHT.edge, 'line-width': .8, 'line-color-transition': tr } },
        { id: 'heat', type: 'heatmap', source: 'dots', paint: { 'heatmap-weight': ['get', 'w'], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, .7, 5, 1.6], 'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 9, 2, 17, 5, 34], 'heatmap-opacity': .95, 'heatmap-opacity-transition': tr, 'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(255,198,41,0)', .12, 'rgba(255,198,41,.28)', .4, 'rgba(255,198,41,.85)', .75, '#FFE28A', 1, '#FFF9E3'] } },
        { id: 'case', type: 'line', source: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': INK, 'line-width': 8 } },
        { id: 'road', type: 'line', source: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': SIGN, 'line-width': 5 } },
        { id: 'walk', type: 'line', source: 'day', paint: { 'line-color': INK, 'line-width': 2.5, 'line-dasharray': [1.5, 1.2] } },
        { id: 'stops', type: 'circle', source: 'stops', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 2.5, 12, 6], 'circle-color': INK, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } }
      ] }
  });
  map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation(); map.on('error', () => { }); // a street tile that will not load is not worth a word
  map.addControl(new L.NavigationControl({ showCompass: false }), 'bottom-right'); map.addControl(new L.AttributionControl({ compact: true }), 'bottom-left');
  await new Promise(ok => map.isStyleLoaded() ? ok() : map.once('style.load', ok));
  const src = k => map.getSource(k), paint = (l, k, v) => map.getLayer(l) && map.setPaintProperty(l, k, v);
  let pins = [], extra = [], trip = null, hotPin = null, streets = 0, night = true, spin = 0;

  const stopSpin = () => { cancelAnimationFrame(spin); spin = 0; };
  const turn = () => { if (calm) return; stopSpin(); let last = performance.now(); const f = now => { if (!document.hidden && getComputedStyle(el).visibility != 'hidden') { const c = map.getCenter(); c.lng += (now - last) * .0022; map.setCenter(c); } last = now; spin = requestAnimationFrame(f); }; spin = requestAnimationFrame(f); };
  for (const e of ['mousedown', 'touchstart', 'wheel']) map.on(e, stopSpin);
  const tip = document.createElement('div'); tip.className = 'mtip'; tip.hidden = true; el.append(tip); let by = {};
  map.on('mousemove', e => { const f = night ? map.queryRenderedFeatures(e.point, { layers: ['land'] })[0] : null; map.getCanvas().style.cursor = f?.properties.on ? 'pointer' : ''; tip.hidden = !f?.properties.on; if (f) { tip.textContent = f.properties.n + (by[f.properties.n] ? ', ' + by[f.properties.n].toLocaleString('en') + (by[f.properties.n] == 1 ? ' place' : ' places') : ''); tip.style.transform = `translate(${e.point.x + 14}px,${e.point.y + 14}px)`; } });
  map.on('mouseout', () => tip.hidden = true);
  map.on('click', e => { if (!night) return; const f = map.queryRenderedFeatures(e.point, { layers: ['land'] })[0]; if (f?.properties.on) on.land(f.properties.n); });

  const light = n => { night = n; const C = n ? NIGHT : DAY; el.classList.toggle('day', !n); paint('sea', 'background-color', streets == 2 && !n ? ['interpolate', ['linear'], ['zoom'], 4.2, C.sea, 5.4, C.land] : C.sea); paint('land', 'fill-color', C.land); paint('edge', 'line-color', C.edge); paint('heat', 'heatmap-opacity', n ? .95 : 0); tip.hidden = true;
    for (const s of STREETS) if (map.getLayer(s.id)) map.setLayoutProperty(s.id, 'visibility', n ? 'none' : 'visible'); };
  const addStreets = () => { if (streets) return; streets = 1; map.addSource('osm', { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }); for (const s of STREETS) map.addLayer({ ...s, source: 'osm' }, 'heat');
    map.on('sourcedata', function f(e) { if (e.sourceId != 'osm' || !e.tile || streets == 2) return; streets = 2; map.off('sourcedata', f); light(night); paint('land', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 4.2, 1, 5.4, 0]); paint('edge', 'line-opacity', ['interpolate', ['linear'], ['zoom'], 4.2, 1, 5.4, 0]); }); };
  const clear = L => { L.forEach(m => m.remove()); L.length = 0; };
  const fit = (P, max = 12.5) => { if (!P.length) return; stopSpin(); const b = new L.LngLatBounds(); P.forEach(p => b.extend([p.lo, p.la])); const w = el.clientWidth, h = el.clientHeight, pad = Math.min(90, w * .16, h * .2); map.fitBounds(b, { padding: { top: pad + 34, bottom: pad * .7, left: pad, right: pad }, maxZoom: max, duration: calm ? 0 : 1300 }); };
  // A photograph on a stick. Places without a photograph get their name instead.
  const pin = (p, n) => { const b = document.createElement('button'); b.className = 'mp' + (p.im ? '' : ' np'); b.dataset.id = p.id; b.setAttribute('aria-label', p.n); b.innerHTML = `${p.im ? `<img src="${esc(p.pic)}" alt="">` : `<span>${esc(p.n)}</span>`}${n ? `<i>${n}</i>` : ''}`; b.onclick = e => { e.stopPropagation(); on.stop(p.id); }; return new L.Marker({ element: b, anchor: 'bottom' }).setLngLat([p.lo, p.la]).addTo(map); };

  return {
    // Dots of light: where in the world it is, brighter where there is more of it.
    glow(h, look = true) { by = Object.fromEntries(h.by || []); clear(pins); clear(extra); trip = null; for (const k of ['line', 'day', 'stops']) src(k).setData(none); light(true);
      src('dots').setData({ type: 'FeatureCollection', features: (h.dots || []).map(([la, lo, v]) => pt(lo, la, { w: Math.min(1, ((h.dots.length < 60 ? .75 : h.dots.length < 400 ? .4 : .05) + Math.log2(1 + v) / (h.dots.length < 400 ? 7 : 22))) })) });
      if (!look) return void (map.getZoom() > 3 && map.easeTo({ center: [15, 28], zoom: 1.1, duration: t }));
      stopSpin(); const d = h.dots?.[0]; if (d) map.easeTo({ center: [d[1], Math.max(-45, Math.min(58, d[0]))], zoom: Math.max(1.35, Math.min(map.getZoom(), 2.2)), duration: calm ? 0 : 1200 }); },
    turn, stopSpin,
    // The trip: a road through the towns, and the photographs of whichever day is open.
    plan(T, day, move = true) {
      trip = T; stopSpin(); light(false); addStreets(); clear(pins); clear(extra); hotPin?.remove(); hotPin = null;
      const B = T.bases, S = T.days.map(d => d.slots.map(s => T.P[s.id])), open = day == null ? null : S[day];
      src('line').setData(B.length > 1 ? way(B.map(b => [b.lo, b.la])) : none); src('stops').setData({ type: 'FeatureCollection', features: S.flatMap((L, i) => i === day ? [] : L.map(p => pt(p.lo, p.la))) }); src('day').setData(open?.length > 1 ? way(open.map(p => [p.lo, p.la])) : none);
      B.forEach((b, i) => { const e = document.createElement('button'); e.className = 'mb'; e.textContent = b.t.replace(/ \(.*\)$/, ''); e.onclick = x => { x.stopPropagation(); on.base(i); }; pins.push(new L.Marker({ element: e, anchor: 'bottom', offset: [0, -7] }).setLngLat([b.lo, b.la]).addTo(map)); });
      open?.forEach((p, i) => pins.push(pin(p, i + 1)));
      if (move) fit(open?.length ? open : B.length > 1 ? B : S.flat().length ? S.flat() : B, open ? 14 : 11);
    },
    // Results of a question, before any of them is on the trip.
    show(P) { clear(extra); P.slice(0, 10).forEach(p => extra.push(pin(p))); if (P.length && !night) fit(P, 13); },
    hot(p) { hotPin?.remove(); hotPin = null; $pins(p?.id); if (!p || night) return; if (!pins.concat(extra).some(m => m.getElement().dataset.id == p.id)) { hotPin = pin(p); hotPin.getElement().classList.add('hot'); } },
    fit, size: () => map.resize(), get night() { return night; }, gone: () => { stopSpin(); map.remove(); }
  };
  function $pins(id) { for (const m of pins.concat(extra)) m.getElement().classList.toggle('hot', !!id && m.getElement().dataset.id == id); }
}
