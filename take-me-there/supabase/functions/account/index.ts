// Accounts are a name and a password. No email address is asked for, so a recovery code stands in for "forgot my password".
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST" };
const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const newCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[b % 31]).join("").replace(/(.{5})(?=.)/g, "$1-");
const tidy = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const RESERVED = /^(admin|administrator|moderator|support|staff|official|root|system|take_?me_?there)$/;

async function tooMany(kind: string, who: string | null, max: number, hours: number) {
  let q = db.from("attempts").select("id", { count: "exact", head: true }).eq("kind", kind).gt("at", new Date(Date.now() - hours * 36e5).toISOString());
  if (who) q = q.eq("who", who);
  const { count, error } = await q; if (error) throw error;
  return (count ?? 0) >= max;
}

Deno.serve(async (req) => {
  if (req.method == "OPTIONS") return new Response(null, { headers: cors });
  if (req.method != "POST") return say({ error: "post" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const ip = (await sha((req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "?") + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))).slice(0, 32);
    const handle = String(b.handle ?? "").trim().toLowerCase(), password = String(b.password ?? "");

    if (b.do == "join" || b.do == "reset") {
      if (!/^[a-z0-9_]{3,20}$/.test(handle) || RESERVED.test(handle)) return say({ error: "name" }, 400);
      if (password.length < 10 || password.length > 72) return say({ error: "password" }, 400);
    }
    if (b.do == "join") {
      if (await tooMany("join", ip, 5, 24) || await tooMany("join", null, 300, 24)) return say({ error: "slow" }, 429);
      await db.from("attempts").insert({ kind: "join", who: ip });
      const { data: used } = await db.from("profiles").select("id").eq("handle", handle).maybeSingle();
      if (used) return say({ error: "taken" }, 409);
      const { data, error } = await db.auth.admin.createUser({ email: `${handle}@takemethere.invalid`, password, email_confirm: true });
      if (error) { console.error(error.code, error.message); return say({ error: error.code == "email_exists" ? "taken" : error.code == "weak_password" ? "password" : "server" }, 400); }
      const code = newCode(), id = data.user.id;
      const a = await db.from("profiles").insert({ id, handle }), c = a.error ? a : await db.from("recovery").insert({ user_id: id, hash: await sha(tidy(code)) });
      if (c.error) { await db.auth.admin.deleteUser(id); console.error(c.error.message); return say({ error: "server" }, 500); }
      return say({ code });
    }
    if (b.do == "reset") {
      if (await tooMany("reset", ip, 10, 1)) return say({ error: "slow" }, 429);
      await db.from("attempts").insert({ kind: "reset", who: ip });
      const { data: p } = await db.from("profiles").select("id").eq("handle", handle).maybeSingle();
      const code = newCode();
      // The old code is swapped for a new one in the same step that checks it, so each code works once.
      const { data: hit } = p ? await db.from("recovery").update({ hash: await sha(tidy(code)) }).eq("user_id", p.id).eq("hash", await sha(tidy(b.code))).select("user_id") : { data: [] };
      if (!hit?.length) return say({ error: "code" }, 400);
      const { error } = await db.auth.admin.updateUserById(p!.id, { password });
      if (error) { await db.from("recovery").update({ hash: await sha(tidy(b.code)) }).eq("user_id", p!.id); return say({ error: "password" }, 400); }
      return say({ code });
    }
    if (b.do == "leave") {
      const { data } = await db.auth.getUser((req.headers.get("authorization") || "").replace(/^Bearer /i, ""));
      if (!data.user) return say({ error: "signin" }, 401);
      const id = data.user.id;
      for (const bucket of ["unchecked", "clips", "kept"]) for (;;) {
        const { data: files, error } = await db.storage.from(bucket).list(id, { limit: 100 }); if (error) throw error;
        if (!files.length) break;
        const r = await db.storage.from(bucket).remove(files.map((f) => `${id}/${f.name}`)); if (r.error) throw r.error;
      }
      const { error } = await db.auth.admin.deleteUser(id); if (error) throw error;
      return say({ ok: true });
    }
    return say({ error: "what" }, 400);
  } catch (e) { console.error(e instanceof Error ? e.message : JSON.stringify(e)); return say({ error: "server" }, 500); }
});
