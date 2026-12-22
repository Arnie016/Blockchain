// Writes down what the photo checker decided. It only listens to this site's own production server on Vercel,
// which proves who it is with a short-lived signed token, so there is no shared password to leak.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";
const OWNER = "team_qp0p4g9Acf2PULg8qlCzUTbT", PROJECT = "prj_q2kkKaqp7i1fghzgJLWsVOgNtQfr";
const keys = createRemoteJWKSet(new URL("https://oidc.vercel.com/.well-known/jwks"));
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  try {
    const { payload } = await jwtVerify((req.headers.get("authorization") || "").replace(/^Bearer /i, ""), keys, { algorithms: ["RS256"] });
    if (!/^https:\/\/oidc\.vercel\.com(\/[a-z0-9-]+)?$/.test(payload.iss || "") || payload.owner_id != OWNER || payload.project_id != PROJECT || payload.environment != "production") throw 0;
  } catch { return say({ error: "who" }, 401); }
  try {
    const { id, sha256, keep, reason, score } = await req.json();
    const { data: p } = await db.from("photos").select("id,user_id,status").eq("id", id).maybeSingle();
    if (!p || p.status != "checking") return say({ error: "gone" }, 409);
    const path = `${p.user_id}/${p.id}.jpg`;
    if (keep) {
      const { data: file, error } = await db.storage.from("unchecked").download(path); if (error) return say({ error: "file" }, 409);
      const bytes = await file.arrayBuffer(), h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
      if (h != sha256) return say({ error: "changed" }, 409); // publish exactly the picture that was checked
      const up = await db.storage.from("kept").upload(path, bytes, { contentType: "image/jpeg", cacheControl: "3600", upsert: true }); if (up.error) throw up.error;
    }
    const { data: done, error } = await db.from("photos").update({ status: keep ? "kept" : "declined", reason: keep ? null : String(reason || "").slice(0, 240), score }).eq("id", p.id).eq("status", "checking").select("id");
    if (error) throw error;
    if (!done.length && keep) await db.storage.from("kept").remove([path]);
    await db.storage.from("unchecked").remove([path]);
    return say({ ok: done.length > 0 });
  } catch (e) { console.error(e instanceof Error ? e.message : JSON.stringify(e)); return say({ error: "server" }, 500); }
});
