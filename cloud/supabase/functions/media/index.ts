import { createClient } from "npm:@supabase/supabase-js@2.120.1";

// The caller supplies only a numeric video ID. Never accept an object path from the URL.
const url = Deno.env.get("SUPABASE_URL")!;
const key = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default ||
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
Deno.serve(async req => {
  const headers = { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" };
  const fail = (status: number) => new Response(null, {status, headers});
  if (!["GET","HEAD"].includes(req.method)) return fail(405);
  const match = new URL(req.url).pathname.match(/\/media\/([1-9]\d{0,14})\/(file|cover)$/);
  if (!match) return fail(404);
  const { data, error } = await db.rpc("kadr_media", {vid: Number(match[1])}).maybeSingle();
  if (error) return fail(503);
  if (!data) return fail(404);
  const cover = match[2] === "cover";
  const signed = await db.storage.from(cover ? "kadr-cover" : "kadr-video")
    .createSignedUrl(cover ? data.cover : data.file, 300);
  if (signed.error || !signed.data) return fail(404);
  return new Response(null, { status: 307, headers: {...headers, Location: signed.data.signedUrl} });
});
