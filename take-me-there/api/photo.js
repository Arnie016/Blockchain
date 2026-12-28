// The address people pass around. Same page as the rest of the site, but it carries the photograph
// and its line in the header, so a link pasted into a chat shows the picture.
const fs = require('fs'), path = require('path');
const SB = 'https://uotidixfqtxldmhtmfzg.supabase.co', KEY = 'sb_publishable_B87fjOkbgG1b41I71I3kzQ_dL2IaRAr';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const PAGE = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const head = (page, p) => {
  const t = esc(`“${p.line}” ${p.place}, ${p.country}`), d = esc(`${p.kind == 'video' ? 'Filmed' : 'Photographed'} by ${p.profiles?.handle}. See what other people noticed, and find where to go.`), i = esc(`${SB}/storage/v1/object/public/kept/${p.user_id}/${p.id}.jpg`);
  return page.replace(/<title>.*?<\/title>/, () => `<title>${t}</title>`).replace(/<meta (name="description"|property="og:[^"]*"|name="twitter:[^"]*")[^>]*>\n?/g, '')
    .replace('</head>', () => `<meta name="description" content="${d}">\n<meta property="og:title" content="${t}"><meta property="og:description" content="${d}"><meta property="og:type" content="article"><meta property="og:image" content="${i}"><meta property="og:image:width" content="${+p.w}"><meta property="og:image:height" content="${+p.h}"><meta name="twitter:card" content="summary_large_image">\n</head>`);
};
module.exports = async (req, res) => {
  const id = new URL(req.url, 'http://x').searchParams.get('id') || req.query?.id || ''; let p;
  if (/^[0-9a-f-]{36}$/.test(id)) try {
    const r = await fetch(`${SB}/rest/v1/photos?select=id,user_id,kind,place,country,line,w,h,profiles!photos_user_id_fkey(handle)&status=eq.kept&id=eq.${id}`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(4000) }); if (r.ok) [p] = await r.json();
  } catch { }
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'public, s-maxage=60'); res.end(p ? head(PAGE, p) : PAGE);
};
module.exports.head = head;
