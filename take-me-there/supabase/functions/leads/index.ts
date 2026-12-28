// Takes in requests from the answer pages: a traveller who wants to hear from local hosts. Like the guide's record keeper, it only
// listens to this site's own production server on Vercel, which proves who it is with a short-lived signed token.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";
const OWNER = "team_qp0p4g9Acf2PULg8qlCzUTbT", PROJECT = "prj_q2kkKaqp7i1fghzgJLWsVOgNtQfr";
const keys = createRemoteJWKSet(new URL("https://oidc.vercel.com/.well-known/jwks"));
const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET, { auth: { persistSession: false } });
const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const cut = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").trim().slice(0, n) || null;

async function count(who: string | null, kind = "lead") {
  let q = db.from("attempts").select("id", { count: "exact", head: true }).eq("kind", kind).gt("at", new Date(Date.now() - 864e5).toISOString());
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
    if (b.do == "add") {
      const who = (await sha(String(b.ip || "?") + SECRET)).slice(0, 32); // the address is only kept as a scrambled number, for two days
      if (await count(who) >= 5 || await count(null) >= 200) return say({ error: "slow" }, 429);
      const people = Math.round(+b.people);
      const row = { page: cut(b.page, 60), name: cut(b.name, 80), email: cut(b.email, 120), whenabout: cut(b.when, 80), people: people >= 1 && people <= 60 ? people : null, note: cut(b.note, 600), agreed: b.agreed === true };
      await db.from("attempts").insert({ kind: "lead", who });
      const { data, error } = await db.from("leads").insert(row).select("id").single();
      if (error) { if (/^23/.test(error.code)) return say({ error: "form" }, 400); throw error; }
      return say({ id: data.id }); // the only copy of this number goes to the traveller's own browser, so only they can take it back
    }
    if (b.do == "mail") { // may a reminder email go out? Few per visitor, two a day to any one address, and few in total. Both are kept only as scrambled numbers, for two days
      const who = (await sha(String(b.ip || "?") + SECRET)).slice(0, 32), to = (await sha("to|" + String(b.to || "?") + SECRET)).slice(0, 32);
      if (await count(who, "mail") >= 5 || await count(to, "mailto") >= 2 || await count(null, "mail") >= 60) return say({ ok: false });
      const { error } = await db.from("attempts").insert([{ kind: "mail", who }, { kind: "mailto", who: to }]); if (error) throw error;
      return say({ ok: true });
    }
    if (b.do == "drop") {
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(b.id))) return say({ error: "ask" }, 400);
      const { data, error } = await db.from("leads").delete().eq("id", b.id).select("status");
      if (error) throw error;
      return say({ ok: true, passed: data?.[0] ? data[0].status != "new" : false });
    }
    return say({ error: "ask" }, 400);
  } catch (e) { console.error(e); return say({ error: "server" }, 500); }
});
