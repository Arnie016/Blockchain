// The page about using this inside Claude, ChatGPT and other assistants. The box on it is not a demo film: it calls the same /mcp address they call.
import { did } from '/count.js';
import { $, $$, esc, main, toast, onLeave } from '/app.js';
const URL_ = location.hostname == 'localhost' ? 'https://take-me-there-tau.vercel.app/mcp' : location.origin + '/mcp', V = '2026-07-28', K = 'io.modelcontextprotocol/';
const TRY = [
  ['On your own', 'plan_trip', { request: 'Japan in April, 10 slow days, gardens and trains, travelling alone' }, 'Japan in April, 10 slow days of gardens and trains. I’m going alone.'],
  ['A uni group', 'compare_trip_options', { country: 'Portugal', days: 6, month: 6, travellers: 'uni group of 14', interests: ['beaches', 'street food'] }, 'There are 14 of us from uni. Portugal in June, 6 days. Show me different ways to do it.'],
  ['A field team', 'expedition_and_research_rules', { country: 'Madagascar', purpose: 'research' }, 'What does a field team need before collecting samples in Madagascar?'],
  ['An expedition', 'plan_trip', { request: 'Nepal in October, 16 days, climbing expedition of 6' }, 'We’re an expedition of 6, going to Nepal for 16 days in October.'],
  ['The budget', 'trip_cost', { country: 'Indonesia', area: 'Bali', days: 7 }, 'What does a week in Bali cost?'],
  ['Something strange', 'wild_ideas', { country: 'Iceland' }, 'Show me the strange and daring side of Iceland.'],
  ['Not sure yet', 'festivals_on_dates', { country: 'India', start_date: '2027-03-15', days: 16 }, 'What’s being celebrated in India in the second half of March 2027?']];
const HOW = {
  Claude: { note: 'Works on the free plan too, which allows one custom connector. In a company plan, an owner adds it for everyone.', steps: ['Open <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener">Connectors in Claude</a>.', 'Choose <b>Add</b>, then <b>Add custom connector</b>.', 'Paste the address and choose <b>Continue</b>. It needs no sign-in, so leave the settings as they are.', 'Choose <b>Add</b>. Then ask Claude for a trip.'] },
  ChatGPT: { note: 'Whether you see this menu depends on your plan and region.', steps: ['Open <a href="https://chatgpt.com/plugins" target="_blank" rel="noopener">Plugins in ChatGPT</a> and choose the plus button.', 'Choose <b>Add custom MCP server</b> and paste the address. Pick no sign-in.', 'Confirm with <b>I understand and want to continue</b>, then <b>Create as a plugin</b>, and install it.', 'In a new chat, type <b>@</b>, pick it, and ask for a trip.'] },
  'Claude Code': { note: 'Any other app that takes a remote MCP server works with the same address.', steps: ['Run this in your terminal:<code>claude mcp add --transport http take-me-there ' + URL_ + '</code>', 'Ask for a trip, or type <b>/mcp</b> to see that it is connected.', 'Prefer a skill file? <a href="/skill.md" download="SKILL.md">Download SKILL.md</a> and put it in <b>.claude/skills/take-me-there/</b>. Codex and other tools that read skills take the same file.', 'Want fewer tools? Add <b>/plan</b>, <b>/places</b>, <b>/money</b>, <b>/calendar</b>, <b>/rules</b>, <b>/wild</b> or <b>/connect</b> to the address.'] } };
const CAN = [['Plans the trip', 'Day by day, with real places, photographs and the nights in each town.'], ['Offers other ways', 'Calmer, cheaper to move around, or somewhere fewer people go.'], ['Finds the place', '118,000 places described by travellers, by what you want to do there.'], ['Gets a booking ready', 'The place’s own website, phone or email, and a message to send. You press the last button.'], ['Knows the cost', 'A day, a week or the whole trip, for three ways of travelling.'], ['Reads a video', 'Give it a YouTube link and it finds the places in the title. For a TikTok, paste the caption too.'], ['Goes esoteric', 'Caves, rituals and volcanoes, each with how to stay safe.'], ['Knows the calendar', 'Festivals and holidays on your dates, and what shuts because of them.'], ['Reads the rules', 'Permits for research and climbing, each with its official page.'], ['Answers hard questions', 'The ones people search for and rarely find explained well.']];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
let n = 0;
async function call(name, args, signal) {
  const r = await fetch('/mcp', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': V, 'Mcp-Method': 'tools/call', 'Mcp-Name': name }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args, _meta: { [K + 'protocolVersion']: V, [K + 'clientInfo']: { name: 'take-me-there-connect', version: '1.0.0' }, [K + 'clientCapabilities']: {} } } }) });
  const j = await r.json(); if (!j.result) throw new Error(j.error?.message || 'no answer'); return j.result;
}
const links = t => esc(t).replace(/https?:\/\/[^\s)<]+[^\s)<.,]/g, u => { let h = u; try { h = new URL(u.replace(/&amp;/g, '&')).hostname.replace(/^www\./, ''); } catch { } if (h == 'take-me-there-tau.vercel.app' || h == location.hostname) h = /\/show/.test(u) ? 'Watch this trip' : /\/plan/.test(u) ? 'Open this trip' : 'Read more'; return `<a href="${u}" target="_blank" rel="noopener">${esc(h)}</a>`; });

export function page(live) {
  main.innerHTML = `
  <div class="cx"><div class="cxi"><h1>Plan trips inside Claude and ChatGPT</h1>
      <p>Give your assistant our guides. Ask in your own words, and it answers with a trip you can open, watch and change.</p>
      <div class="cxu"><code id="cxu">${esc(URL_)}</code><button class="pill" data-copy>Copy address</button></div>
      <p class="cxs">Free, with no account. It can only read: it never books, pays or keeps what you ask.</p></div>
    <div class="cxt" aria-label="Try it"><div class="cxl" tabindex="0" aria-live="polite"></div>
      <div class="cxc" role="group" aria-label="Examples">${TRY.map(([l], i) => `<button data-try="${i}">${esc(l)}</button>`).join('')}</div>
      <form class="cxf"><label for="cxq">Ask for a trip</label><input id="cxq" maxlength="400" autocomplete="off" placeholder="Peru for Inti Raymi, 10 days"><button class="pill">Ask</button></form></div></div>
  <section class="cxh" aria-labelledby="c1"><div class="lhead"><h2 id="c1">Add it in a minute</h2><div class="cxtabs" role="tablist" aria-label="Your assistant">${Object.keys(HOW).map((k, i) => `<button role="tab" aria-selected="${!i}" data-how="${esc(k)}">${esc(k)}</button>`).join('')}</div></div><div class="cxo" role="tabpanel"></div></section>
  <section class="cxw" aria-labelledby="c2"><div class="lhead"><h2 id="c2">What it can do for you</h2></div><dl>${CAN.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></section>`;
  const log = $('.cxl'); let stop = null, frame = null, last = null, busy = 0;
  const how = k => { const h = HOW[k]; $$('[data-how]').forEach(b => { b.setAttribute('aria-selected', String(b.dataset.how == k)); b.tabIndex = b.dataset.how == k ? 0 : -1; }); $('.cxo').innerHTML = `<ol>${h.steps.map(s => `<li><p>${s}</p></li>`).join('')}</ol><p class="cxn">${h.note}</p>`; };
  // This page plays the part of the assistant: it gives the card its trip and does what the card asks for.
  const host = e => {
    if (!frame || e.source != frame.contentWindow || e.origin != location.origin) return; const m = e.data, back = r => frame.contentWindow.postMessage({ jsonrpc: '2.0', ...r }, location.origin); if (m?.jsonrpc != '2.0') return;
    if (m.method == 'ui/initialize') back({ id: m.id, result: { protocolVersion: '2026-01-26', hostInfo: { name: 'take-me-there-connect', version: '1.0.0' }, hostCapabilities: { openLinks: {} }, hostContext: { theme: 'dark', displayMode: 'inline' } } });
    else if (m.method == 'ui/notifications/initialized') back({ method: 'ui/notifications/tool-result', params: last });
    else if (m.method == 'ui/notifications/size-changed') { frame.style.height = Math.min(1400, Math.max(120, +m.params?.height || 0)) + 'px'; }
    else if (m.method == 'ui/open-link') { back({ id: m.id, result: {} }); if (/^https?:\/\//.test(m.params?.url || '')) window.open(m.params.url, '_blank', 'noopener'); }
    else if (m.method == 'ui/message') { back({ id: m.id, result: {} }); const s = last?.structuredContent; if (s) run('compare_trip_options', { country: s.country, days: s.days_total, ...(MON.indexOf(s.month) >= 0 ? { month: MON.indexOf(s.month) + 1 } : {}), ...(s.travellers ? { travellers: s.travellers } : {}) }, String(m.params?.content?.text || 'Show me other ways to do this trip.')); }
  };
  addEventListener('message', host); onLeave(() => { removeEventListener('message', host); stop?.abort(); });
  async function run(name, args, say) {
    stop?.abort(); const me = ++busy; stop = new AbortController(); frame = null; log.innerHTML = `<p class="me">${esc(say)}</p><p class="on" role="status">Reading the guides</p>`; log.scrollTop = 0;
    try {
      const r = await call(name, args, stop.signal); if (!live() || me != busy) return; last = r; $('.on', log).remove();
      if (name == 'plan_trip' && r.structuredContent?.days) { frame = document.createElement('iframe'); frame.title = 'The trip'; frame.src = '/card.html'; log.append(frame); }
      else { const d = document.createElement('div'); d.className = 'it'; d.innerHTML = links((r.content || []).filter(c => c.type == 'text').map(c => c.text).join('\n\n')).split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join(''); log.append(d); }
    } catch (e) { if (e.name == 'AbortError' || !live() || me != busy) return; $('.on', log).textContent = 'No answer came back. Check your connection and ask again.'; }
  }
  $('.cxt').addEventListener('click', e => { const b = e.target.closest('[data-try]'); if (!b) return; const [, t, a, s] = TRY[+b.dataset.try]; $$('[data-try]').forEach(x => x.setAttribute('aria-pressed', String(x == b))); run(t, a, s); });
  $('.cxf').onsubmit = e => { e.preventDefault(); const q = $('#cxq'), t = (q.value || q.placeholder).trim(); if (t.length < 3) return q.focus(); $$('[data-try]').forEach(x => x.setAttribute('aria-pressed', 'false')); q.value = ''; run('plan_trip', { request: t }, t); };
  $('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(URL_); did('connector_copied'); toast('Address copied'); } catch { getSelection().selectAllChildren($('#cxu')); toast('Press copy on your keyboard'); } };
  const tabs = $('.cxtabs'); tabs.onclick = e => { const b = e.target.closest('[data-how]'); if (b) how(b.dataset.how); }; tabs.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const L = $$('[data-how]', tabs), i = (L.indexOf(document.activeElement) + d + L.length) % L.length; L[i].focus(); how(L[i].dataset.how); }; how('Claude');
  $('[data-try="0"]').click();
}
