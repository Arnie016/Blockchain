// Real photographs for places that have none. Looks on Wikimedia Commons, from this browser and one place at a time, for a
// photograph of that very place: the one its Wikidata entry names, or one whose title carries the place's own name.
// No clear match means no picture. Nothing is ever made up or generated.
import { mem } from '/voice.js';
const bare = s => String(s).replace(/ \([^)]*\)$/, '').split('/').pop(), plainly = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let looked = new Map(); try { looked = new Map(Object.entries(JSON.parse(mem('tmt-ph') || '{}'))); } catch { }
const CM = 'https://commons.wikimedia.org/w/api.php?origin=*&format=json&formatversion=2&', ask = async q => { const r = await fetch(CM + q); if (!r.ok) throw Error('wait'); return r.json(); };
export const fits = (title, p) => { const t = plainly(title).replace(/^file:/, '').replace(/[_-]+/g, ' '), w = plainly(bare(p.n)).split(/[^a-z0-9]+/).filter(x => x.length > 2 && !/^(the|and|restaurant|cafe|museum|church|park)$/.test(x)); return w.length > 0 && w.every(x => t.includes(x)) && (w.length > 1 || t.includes(plainly(bare(p.p)).split(/[^a-z]+/)[0])) && !/\b(map|plan|logo|sign|menu|diagram|icon|coat of arms|1[89]\d\d)\b/.test(t); };
const good = L => (L || []).filter(x => { const i = x.imageinfo?.[0]; return i && /jpeg|webp/.test(i.mime) && i.width > 700 && i.width / i.height > .6; });
const path = x => String(x?.imageinfo?.[0]?.url || '').match(/commons\/([0-9a-f]\/[0-9a-f]{2}\/[^?]+)$/)?.[1] || '';
// Gives the photograph's path, or nothing. Throws when Commons asks to wait, so that the caller stops for now.
export async function findPhoto(p) {
  const id = p.n + '|' + p.p; if (looked.has(id)) return looked.get(id); let f = '';
  if (p.w) { const c = (await ask(`action=wbgetclaims&entity=${encodeURIComponent(p.w)}&property=P18`)).claims?.P18?.[0]?.mainsnak?.datavalue?.value; if (c) f = path(good((await ask('action=query&prop=imageinfo&iiprop=url|mime|size&titles=' + encodeURIComponent('File:' + c))).query?.pages)[0]); }
  if (!f) f = path(good((await ask('action=query&generator=search&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size&gsrsearch=' + encodeURIComponent(`"${bare(p.n)}" ${bare(p.p)}`))).query?.pages).filter(x => fits(x.title, p)).sort((a, b) => a.index - b.index)[0]);
  looked.set(id, f); mem('tmt-ph', JSON.stringify(Object.fromEntries([...looked].slice(-400)))); await new Promise(r => setTimeout(r, 400)); return f;
}
