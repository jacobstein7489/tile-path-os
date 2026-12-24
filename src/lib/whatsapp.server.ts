/* (Dec 22) WhatsApp in, on the server. A message from Telnyx is let in only when it's really from Telnyx: signed with
 * the company's Telnyx public key (TELNYX_PUBLIC_KEY), or posted to the address with its secret code (the URL Settings →
 * WhatsApp gives the admin). Kept as an Inbox line (the "notices" records, one row each): who it's from, its words, what
 * kind it is (text, a photo, a voice note…) and its media's ids — the office's app fetches those (lib/whatsapp waMedia). */
import { createHmac, createPublicKey, timingSafeEqual, verify } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const db = () => supabaseAdmin as any;
/** the code in the webhook's address — made from the server's own key, never stored or shown anywhere else */
export function hookCode(): string | null {
  const key = process.env["WHATSAPP_HOOK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
  return key ? createHmac("sha256", key).update("tileos-whatsapp-in").digest("base64url").slice(0, 32) : null;
}
const same = (a: string, b: string) => { const x = Buffer.from(a); const y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
/** Telnyx's signature: ed25519 over "timestamp|body", with the public key from the Telnyx portal (base64) */
function signed(body: string, sig: string | null, ts: string | null): boolean {
  const key = process.env["TELNYX_PUBLIC_KEY"];
  if (!key || !sig || !ts) return false;
  if (!Number.isFinite(Number(ts)) || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  try {
    const raw = Buffer.from(key.trim(), "base64");
    const pub = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), raw.subarray(raw.length - 32)]), format: "der", type: "spki" });
    return verify(null, Buffer.from(`${ts}|${body}`), pub, Buffer.from(sig, "base64"));
  } catch { return false; }
}
type Media = { id?: string; url?: string; type: string };
/** the parts of a WhatsApp message Tile OS keeps: its words (a caption too), its kind, its photos/videos/voice note */
function read(p: any): { text: string; kind: string; media: Media[] } {
  const b = p?.body && typeof p.body === "object" ? p.body : p || {};
  const kind = String(b.type || p?.type || "text").toLowerCase();
  const text = String(b.text?.body ?? (typeof p?.text === "string" ? p.text : "") ?? "").trim()
    || String(b[kind]?.caption || "").trim()
    || (kind === "interactive" ? String(b.interactive?.button_reply?.title || b.interactive?.list_reply?.title || "").trim() : "")
    || (kind === "location" ? [b.location?.name, b.location?.address].filter(Boolean).join(", ") : "");
  const media: Media[] = [];
  for (const k of ["image", "video", "audio", "voice", "document", "sticker"]) {
    const m = b[k];
    if (m && (m.id || m.url)) media.push({ id: m.id ? String(m.id) : undefined, url: typeof m.url === "string" ? m.url : undefined, type: String(m.mime_type || (k === "voice" ? "audio/ogg" : k + "/*")) });
  }
  if (Array.isArray(p?.media)) p.media.forEach((m: any) => { if (m?.url) media.push({ url: String(m.url), type: String(m.content_type || m.mime_type || "") }); });
  return { text: text.slice(0, 4000), kind, media: media.slice(0, 10) };
}
const phoneOf = (v: any) => String(typeof v === "string" ? v : v?.phone_number || v?.[0]?.phone_number || "").replace(/[^\d+]/g, "").slice(0, 20);

export async function takeWhatsApp(request: Request): Promise<Response> {
  const body = await request.text();
  const url = new URL(request.url);
  const code = hookCode();
  const ok = signed(body, request.headers.get("telnyx-signature-ed25519"), request.headers.get("telnyx-timestamp")) || (!!code && same(url.searchParams.get("k") || "", code));
  if (!ok) return new Response("Not signed", { status: 401 });
  let ev: any;
  try { ev = JSON.parse(body); } catch { return new Response("Bad JSON", { status: 400 }); }
  const d = ev?.data || {};
  /* (Dec 23) "message.received" — or the same with a "whatsapp." in front, the way a WhatsApp Business Account's own
     webhook may name it */
  const type = String(d.event_type || "").replace(/^whatsapp\./, "");
  /* only what someone sent in (and, with the number still on the phone's WhatsApp Business app, what was answered
     from the phone): delivery reports and the rest are nothing to keep */
  if (type !== "message.received" && type !== "message.echo") return Response.json({ ok: true, kept: false });
  const p = d.payload || {};
  const id = String(p.id || d.id || "").replace(/[^\w.-]/g, "").slice(0, 80);
  if (!id) return Response.json({ ok: true, kept: false });
  const from = phoneOf(p.from), to = phoneOf(p.to);
  const m = read(p);
  const at = String(p.received_at || d.occurred_at || new Date().toISOString());
  const name = String(p.from?.name || p.contact?.name || p.profile?.name || "").slice(0, 80);
  const echo = type === "message.echo";
  const row = {
    collection: "notices", id: "wa." + id, client_id: "whatsapp-in", updated_at: new Date().toISOString(),
    data: { id: "wa." + id, text: m.text || (m.media.length ? (m.kind === "audio" || m.kind === "voice" ? "A voice note" : m.kind === "video" ? "A video" : "A photo") : "A WhatsApp message"), when: "Just now", kind: "field", unread: !echo,
      wa: { from: echo ? to : from, to: echo ? from : to, name: echo ? "" : name, body: m.text, type: m.kind, media: m.media, at, echo: echo || undefined } },
  };
  const { error } = await db().from("tileos_records").upsert(row, { onConflict: "collection,id" });
  if (error) { console.error("whatsapp not kept", error); return new Response("Not kept", { status: 500 }); }
  /* (Dec 24) they wrote: what the office left to go once they replied, goes now */
  if (!echo && from) await sendQueued(from).catch((e) => console.error("whatsapp: the waiting answer", e));
  return Response.json({ ok: true, kept: true });
}

/* (Dec 24) step 2: an answer that waits for them to reply (the office wrote first with an approved message). Kept on
 * the server, one row for each phone number ("waQueue"); taken when they write — the row is deleted first, so two
 * messages at once never send it twice — and sent from the office's number. Its line in the chat (the id the office's
 * screen gave it, "goes when they reply") becomes the sent message. */
type Queued = { id: string; text: string; name?: string; by?: string };
const ten = (p: string) => String(p || "").replace(/\D/g, "").slice(-10);

export async function queueAfterReply(phone: string, item: Queued): Promise<void> {
  const id = ten(phone);
  if (id.length !== 10) return;
  const { data: row } = await db().from("tileos_records").select("data").eq("collection", "waQueue").eq("id", id).maybeSingle();
  const items: Queued[] = Array.isArray((row as any)?.data?.items) ? (row as any).data.items : [];
  const now = new Date().toISOString();
  await db().from("tileos_records").upsert({ collection: "waQueue", id, client_id: "whatsapp-out", updated_at: now, data: { id, items: [...items.filter((x) => x.id !== item.id), item].slice(-5) } }, { onConflict: "collection,id" });
}

export async function sendQueued(phone: string): Promise<number> {
  const id = ten(phone);
  if (id.length !== 10) return 0;
  const { data: row } = await db().from("tileos_records").select("data").eq("collection", "waQueue").eq("id", id).maybeSingle();
  const items: Queued[] = Array.isArray((row as any)?.data?.items) ? (row as any).data.items : [];
  if (!items.length) return 0;
  const { data: took } = await db().from("tileos_records").delete().eq("collection", "waQueue").eq("id", id).select("id");
  if (!took?.length) return 0;
  const { sendWhatsApp } = await import("./telnyx.server");
  let n = 0;
  for (const it of items) {
    const r = await sendWhatsApp(phone, it.text).catch((e: any) => ({ ok: false as const, why: String(e?.message || e).slice(0, 120) }));
    if (r.ok) n++;
    const at = new Date().toISOString();
    await db().from("tileos_records").upsert({
      collection: "notices", id: it.id, client_id: "whatsapp-out", updated_at: at,
      data: { id: it.id, text: `${it.name || "The office"}: ${it.text}`, when: "Just now", kind: "field", unread: false,
        wa: { from: `+1${id}`, to: "", body: it.text, type: "text", at, echo: true, done: true, by: it.by || undefined, ...(r.ok ? {} : { failed: (r as { why?: string }).why || "It didn’t go" }) } },
    }, { onConflict: "collection,id" });
  }
  return n;
}

/** (Dec 23) a new message taken by one screen: kept as taken, only if nobody took it (or went through it) first — the
 *  row is changed only if it's still the way it was read, so two screens at once: one gets it */
export async function claimNotice(id: string): Promise<boolean> {
  const { data: row } = await db().from("tileos_records").select("data, updated_at").eq("collection", "notices").eq("id", id).maybeSingle();
  const wa = (row as any)?.data?.wa;
  if (!row || !wa || wa.done || wa.claimed) return false;
  const now = new Date().toISOString();
  const { data: upd, error } = await db().from("tileos_records").update({ data: { ...(row as any).data, wa: { ...wa, claimed: now } }, updated_at: now })
    .eq("collection", "notices").eq("id", id).eq("updated_at", (row as any).updated_at).select("id");
  return !error && !!upd?.length;
}

/** a message's photo, video or voice note, fetched from Telnyx with the company's key and kept in its files */
export async function fetchMedia(phone: string, m: { id?: string; url?: string; type?: string }): Promise<{ bytes: Uint8Array; type: string } | null> {
  const key = process.env["TELNYX_API_KEY"];
  if (!key) return null;
  const at = m.url && /^https:\/\/(?:[\w-]+\.)*telnyx\.com\//.test(m.url) ? m.url : m.id ? `https://api.telnyx.com/v2/whatsapp/media/${encodeURIComponent(phone)}/${encodeURIComponent(m.id)}` : "";
  if (!at) return null;
  const r = await fetch(at, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) return null;
  const type = (r.headers.get("content-type") || m.type || "application/octet-stream").split(";")[0];
  const buf = new Uint8Array(await r.arrayBuffer());
  if (buf.length > 25_000_000) return null;
  return { bytes: buf, type };
}
