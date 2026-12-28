// Writes down what the photo checker decided. It only listens to this site's own production server on Vercel,
// which proves who it is with a short-lived signed token, so there is no shared password to leak.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";
const OWNER = "team_qp0p4g9Acf2PULg8qlCzUTbT", PROJECT = "prj_q2kkKaqp7i1fghzgJLWsVOgNtQfr";
const TWIN = "This picture, or one almost the same, is already on the wall.", LATE = "It was not checked within a day, so it was taken out. You can send it again.";
const keys = createRemoteJWKSet(new URL("https://oidc.vercel.com/.well-known/jwks"));
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  try {
    const { payload } = await jwtVerify((req.headers.get("authorization") || "").replace(/^Bearer /i, ""), keys, { algorithms: ["RS256"] });
    if (!/^https:\/\/oidc\.vercel\.com(\/[a-z0-9-]+)?$/.test(payload.iss || "") || payload.owner_id != OWNER || payload.project_id != PROJECT || payload.environment != "production") throw 0;
  } catch { return say({ error: "who" }, 401); }
  try {
    const b = await req.json();
    const { data: p } = await db.from("photos").select("id,user_id,status,attempts,kind").eq("id", b.id).maybeSingle();
    if (!p && [b.who, b.id].every((x) => /^[0-9a-f-]{36}$/.test(x))) await db.storage.from("kept").remove([`${b.who}/${b.id}.mp4`, `${b.who}/${b.id}.jpg`]); // deleted by its owner while it was being checked
    if (p?.status == "declined" && p.kind == "video") await db.storage.from("kept").remove([`${p.user_id}/${p.id}.mp4`, `${p.user_id}/${p.id}.jpg`]); // two checks at once, and the other one said no
    if (!p || p.status != "checking") return say({ error: "gone" }, 409);
    const film = p.kind == "video", base = `${p.user_id}/${p.id}`, path = base + ".jpg", put = film ? [base + ".mp4", path] : [path], sha = /^[0-9a-f]{64}$/.test(b.sha256) ? b.sha256 : null, dhash = /^[01]{64}$/.test(b.dhash) ? b.dhash : null;
    const score = Math.max(0, Math.min(10, Math.round(+b.score) || 0)), side = (n: unknown) => Number.isInteger(n) && (n as number) >= 600 && (n as number) <= 4000;
    const clear = async () => { // the original goes as soon as there is an answer, and so do videos nobody finished sending
      await db.storage.from(film ? "clips" : "unchecked").remove([film ? base : path]); if (!film) return;
      const { data: old } = await db.from("photos").select("id,user_id").eq("kind", "video").eq("status", "checking").lt("created_at", new Date(Date.now() - 864e5).toISOString()).limit(5);
      for (const o of old || []) { await db.storage.from("clips").remove([`${o.user_id}/${o.id}`]); await db.from("photos").update({ status: "declined", reason: LATE }).eq("id", o.id).eq("status", "checking"); }
    };
    const decline = async (reason: unknown) => {
      const { error } = await db.from("photos").update({ status: "declined", reason: String(reason || "").slice(0, 240), score }).eq("id", p.id).eq("status", "checking"); if (error) throw error;
      await clear();
    };
    if (b.release) { // the checker was not available, so this try does not count
      const { error } = await db.from("photos").update({ attempts: Math.max(0, p.attempts - 1) }).eq("id", p.id); if (error) throw error;
      return say({ ok: true });
    }
    if (b.probe) { // asked before the checker is paid for: is this picture already here?
      const { data: twin, error } = await db.rpc("seen_before", { p_self: p.id, p_sha: sha, p_dhash: dhash }); if (error) throw error;
      if (twin) await decline(TWIN);
      return say({ twin: !!twin, reason: twin ? TWIN : null });
    }
    if (!b.keep) { await decline(b.reason); return say({ ok: true, keep: false }); }

    if (film && b.slot) { // the checker said yes: one place each for the finished video and its cover
      const to = await Promise.all(put.map((n) => db.storage.from("kept").createSignedUploadUrl(n, { upsert: true }))); if (to.some((t) => t.error)) throw to.find((t) => t.error)!.error;
      return say({ ok: true, to: to.map((t) => ({ path: t.data!.path, token: t.data!.token })) });
    }
    const secs = Math.round(+b.secs); if (film && !(secs >= 1 && secs <= 30)) return say({ error: "secs" }, 400);
    const { data: file, error: gone } = await db.storage.from(film ? "kept" : "unchecked").download(film ? put[0] : path); if (gone) return say({ error: "file" }, 409);
    const bytes = await file.arrayBuffer(), h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
    if (h != sha) { if (film) await db.storage.from("kept").remove(put); return say({ error: "changed" }, 409); } // publish exactly the picture that was checked
    if (!film) { const up = await db.storage.from("kept").upload(path, bytes, { contentType: "image/jpeg", cacheControl: "3600", upsert: true }); if (up.error) throw up.error; }
    const { data: done, error } = await db.from("photos").update({ status: "kept", reason: null, score, sha256: sha, dhash, ...(film ? { secs } : {}), ...(side(b.w) && side(b.h) ? { w: b.w, h: b.h } : {}) }).eq("id", p.id).eq("status", "checking").select("id");
    if (error || !done.length) {
      await db.storage.from("kept").remove(put);
      if (error?.code == "23505") { await decline(TWIN); return say({ ok: true, keep: false, reason: TWIN }); } // the same file got there first
      if (error) throw error; return say({ ok: false, keep: false });
    }
    await clear();
    return say({ ok: true, keep: true });
  } catch (e) { console.error(e instanceof Error ? e.message : JSON.stringify(e)); return say({ error: "server" }, 500); }
});
