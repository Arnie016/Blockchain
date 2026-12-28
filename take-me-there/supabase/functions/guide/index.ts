// Keeps the record of what the guide was asked and what it answered, and takes in tour operators who want to be listed.
// Like the photo verdict, it only listens to this site's own production server on Vercel, which proves who it is
// with a short-lived signed token. That is why the public numbers cannot be padded from outside.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";
const OWNER = "team_qp0p4g9Acf2PULg8qlCzUTbT", PROJECT = "prj_q2kkKaqp7i1fghzgJLWsVOgNtQfr";
const keys = createRemoteJWKSet(new URL("https://oidc.vercel.com/.well-known/jwks"));
const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET, { auth: { persistSession: false } });
const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id = (v: unknown) => (typeof v == "string" && UUID.test(v) ? v : null);
const cut = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n) || null;
const int = (v: unknown) => (Number.isFinite(+(v as number)) && v != null ? Math.max(0, Math.min(600000, Math.round(+(v as number)))) : null);
const VIA = ["anthropic", "gateway", "rules"], MODE = ["plan", "here", "ask"];

async function count(kind: string, who: string | null, hours: number) {
  let q = db.from("attempts").select("id", { count: "exact", head: true }).eq("kind", kind).gt("at", new Date(Date.now() - hours * 36e5).toISOString());
  if (who) q = q.eq("who", who);
  const { count, error } = await q; if (error) throw error;
  return count ?? 0;
}

Deno.serve(async (req) => {
  try {
    const { payload } = await jwtVerify((req.headers.get("authorization") || "").replace(/^Bearer /i, ""), keys, { algorithms: ["RS256"] });
    if (!/^https:\/\/oidc\.vercel\.com(\/[a-z0-9-]+)?$/.test(payload.iss || "") || payload.owner_id != OWNER || payload.project_id != PROJECT || payload.environment != "production") throw 0;
  } catch { return say({ error: "who" }, 401); }
  try {
    const b = await req.json();
    // The visitor's address is only ever kept as a scrambled number, to slow down anyone hammering the site.
    const ip = (await sha(String(b.ip || "?") + SECRET)).slice(0, 32);

    if (b.do == "gate") { // a question arrives: note it, and say whether the AI may answer or only plain search
      if (!id(b.sid)) return say({ error: "ask" }, 400);
      const mine = await count("guide", ip, 24);
      if (mine >= 600) return say({ id: null, ai: false });
      await db.from("attempts").insert({ kind: "guide", who: ip });
      const ai = mine < 200 && (await count("guide", null, 24)) <= 300; // 300 a day for the whole site, this one included
      const row = { sid: b.sid, who: id(b.who), mode: MODE.includes(b.mode) ? b.mode : "plan", lang: /^[a-zA-Z-]{2,12}$/.test(b.lang || "") ? b.lang : null, land: /^[A-Z]{2}$/.test(b.land || "") ? b.land : null, op: id(b.op), voice: b.voice === true, q: cut(b.q, 600) };
      let r = await db.from("guide_turns").insert(row).select("id").single();
      if (r.error?.code == "23503") r = await db.from("guide_turns").insert({ ...row, op: null }).select("id").single();
      if (r.error) throw r.error;
      return say({ id: r.data.id, ai });
    }

    if (b.do == "done") { // the answer went out: write down how it went, once
      if (!id(b.id)) return say({ ok: true });
      const { error } = await db.from("guide_turns").update({ a: cut(b.a, 3000), via: VIA.includes(b.via) ? b.via : null, tools: Array.isArray(b.tools) ? b.tools.slice(0, 12).map((t: unknown) => String(t).slice(0, 40)) : [], places: int(b.places) ?? 0, ms_first: int(b.ms_first), ms: int(b.ms), ok: b.ok === true, err: cut(b.err, 300) }).eq("id", b.id).is("ok", null);
      if (error) throw error;
      const shown = (Array.isArray(b.shown) ? b.shown : []).map(id).filter(Boolean).slice(0, 6);
      if (shown.length) await db.from("op_events").insert(shown.map((op: string) => ({ op, kind: "shown", sid: id(b.sid) })));
      return say({ ok: true });
    }

    if (b.do == "pass") { // may this visitor have another minute of paid listening?
      if (await count("ears", ip, 24) >= 60 || await count("ears", null, 24) >= 3000) return say({ ok: false });
      await db.from("attempts").insert({ kind: "ears", who: ip });
      return say({ ok: true });
    }

    if (b.do == "book") { // may this visitor start the booking agent? Each run costs money, so few each and few in total
      if (await count("book", ip, 24) >= 5 || await count("book", null, 24) >= 60) return say({ ok: false });
      await db.from("attempts").insert({ kind: "book", who: ip });
      return say({ ok: true });
    }

    if (b.do == "desk" || b.do == "look") { // may this visitor start the researchers, or the browser agent? Both cost real money per run
      const [each, all] = b.do == "desk" ? [5, 25] : [5, 40];
      if (await count(b.do, ip, 24) >= each || await count(b.do, null, 24) >= all) return say({ ok: false });
      await db.from("attempts").insert({ kind: b.do, who: ip });
      return say({ ok: true });
    }

    if (b.do == "show") { // may this visitor hear another trip read by the paid voice? After that the browser's own voice reads it
      if (await count("show", ip, 24) >= 12 || await count("show", null, 24) >= 100) return say({ ok: false });
      await db.from("attempts").insert({ kind: "show", who: ip });
      return say({ ok: true });
    }

    if (b.do == "ran") { // how such a run went: what was asked, the steps, what came out and what it cost. Never who was travelling
      if (b.kind != "desk" && b.kind != "look") return say({ error: "ask" }, 400);
      const small = (v: unknown, n: number) => { const t = JSON.stringify(v ?? null); return t.length <= n ? v ?? null : { cut: t.slice(0, n) }; };
      const { data, error } = await db.from("runs").insert({ kind: b.kind, sid: id(b.sid), model: cut(b.model, 60), about: small(b.about, 4000), result: small(b.result, 20000), usage: small(b.usage, 1000), usd: Number.isFinite(+b.usd) ? Math.max(0, Math.min(99, +b.usd)) : null, ms: int(b.ms) }).select("id").single();
      if (error) throw error;
      return say({ id: data.id });
    }

    if (b.do == "verdict") { // the traveller says whether the browser agent got it right, once
      if (!id(b.id) || !["right", "wrong"].includes(b.v)) return say({ error: "ask" }, 400);
      const { error } = await db.from("runs").update({ verdict: b.v }).eq("id", b.id).eq("kind", "look").is("verdict", null).gt("at", new Date(Date.now() - 864e5).toISOString());
      if (error) throw error;
      return say({ ok: true });
    }

    if (b.do == "event") { // a traveller started an enquiry to an operator
      if (!id(b.op) || !id(b.sid)) return say({ error: "ask" }, 400);
      if (await count("op", ip, 24) >= 60) return say({ ok: true });
      await db.from("attempts").insert({ kind: "op", who: ip });
      await db.from("op_events").insert({ op: b.op, kind: "enquiry", sid: b.sid });
      return say({ ok: true });
    }

    if (b.do == "apply") { // a tour operator asks to be listed; nothing shows until the site owner has checked them
      if (await count("apply", ip, 24) >= 3 || await count("apply", null, 24) >= 100) return say({ error: "slow" }, 429);
      const name = cut(b.name, 80), about = cut(b.about, 3000), country = cut(b.country, 60), email = cut(b.email, 120), site = cut(b.site, 200);
      const wa = String(b.wa ?? "").replace(/[^0-9]/g, "").slice(0, 15) || null, tg = String(b.tg ?? "").trim().replace(/^@|^https:\/\/t\.me\//i, "").slice(0, 32) || null;
      if (!name || name.length < 2 || !about || about.length < 20 || !country || country.length < 2 || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || (site && !/^https:\/\/\S{3,}$/i.test(site)) || (wa && wa.length < 7) || (tg && !/^[A-Za-z0-9_]{5,32}$/.test(tg))) return say({ error: "form" }, 400);
      await db.from("attempts").insert({ kind: "apply", who: ip });
      const base = name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "operator";
      const slug = (base.length < 2 ? "op-" + base : base) + "-" + [...crypto.getRandomValues(new Uint8Array(4))].map((n) => "abcdefghjkmnpqrstuvwxyz23456789"[n % 31]).join("");
      const { error } = await db.from("operators").insert({ slug, name, about, town: cut(b.town, 80), country, langs: cut(b.langs, 120), site, email, wa, tg });
      if (error) { if (error.code == "23514") return say({ error: "form" }, 400); throw error; }
      return say({ ok: true });
    }
    return say({ error: "ask" }, 400);
  } catch (e) { console.error(e); return say({ error: "server" }, 500); }
});
