/* (Dec 22) WhatsApp in, on the server. A message from Telnyx is let in only when it's really from Telnyx: signed with
 * the company's Telnyx public key (TELNYX_PUBLIC_KEY), or posted to the address with its secret code (the URL Settings →
 * WhatsApp gives the admin). Kept as an Inbox line (the "notices" records, one row each): who it's from, its words, what
 * kind it is (text, a photo, a voice note…) and its media's ids — those are fetched and kept by lib/wamedia.server. */
import { createHmac, createPublicKey, timingSafeEqual, verify } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { FIRST, HAND } from "./wahand";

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
type Media = { id?: string; url?: string; type: string; name?: string };
/** what kind of file each one is, when WhatsApp doesn't say */
const PLAIN: Record<string, string> = { image: "image/jpeg", video: "video/mp4", audio: "audio/ogg", voice: "audio/ogg", document: "application/octet-stream", sticker: "image/webp" };
const KINDS = Object.keys(PLAIN);
/** a file somewhere else in it (a shape we haven't met): anything with a kind of file and a link or an id */
function dig(o: any, out: Media[] = [], deep = 0): Media[] {
  if (!o || typeof o !== "object" || deep > 6 || out.length >= 10) return out;
  const t = o.mime_type || o.content_type, u = [o.url, o.link, o.download_url].find((x) => typeof x === "string");
  if (typeof t === "string" && /^\w+\//.test(t) && (u || typeof o.id === "string")) out.push({ id: typeof o.id === "string" ? o.id : undefined, url: u, type: t, ...(typeof o.filename === "string" ? { name: o.filename.slice(0, 120) } : {}) });
  else Object.values(o).forEach((v) => dig(v, out, deep + 1));
  return out;
}
/** the parts of a WhatsApp message Tile OS keeps: its words (a caption too), its kind, its photos/videos/voice note */
export function readMessage(p: any): { text: string; kind: string; media: Media[]; /** the answer they tapped, by its id */ pick?: string; /** (Dec 29) sent on: someone else wrote it */ fwd?: boolean; /** (Dec 30) he swiped a message to answer it (or put a thumbs up on it): that one's id */ re?: string; /** what WhatsApp itself calls this one */ fid?: string } {
  const b = p?.body && typeof p.body === "object" ? p.body : p || {};
  let kind = String(b.type || p?.type || "text").toLowerCase();
  const media: Media[] = [];
  for (const k of KINDS) {
    const m = b[k];
    const url = typeof m?.url === "string" ? m.url : typeof m?.link === "string" ? m.link : undefined;
    if (!m || !(m.id || url)) continue;
    media.push({ id: m.id ? String(m.id) : undefined, url, type: String(m.mime_type || PLAIN[k]), ...(typeof m.filename === "string" && m.filename.trim() ? { name: m.filename.trim().slice(0, 120) } : {}) });
    if (!KINDS.includes(kind)) kind = k;
  }
  /* Telnyx's own list of the same files (the way a text message's pictures come): their links, never the files twice */
  const list = (Array.isArray(p?.media) ? p.media : []).filter((m: any) => typeof m?.url === "string");
  if (!media.length) list.forEach((m: any) => media.push({ url: m.url, type: String(m.content_type || m.mime_type || PLAIN[kind] || "") }));
  else media.forEach((m, i) => { if (!m.url && list[i]) m.url = list[i].url; });
  if (!media.length && kind !== "text" && kind !== "reaction") media.push(...dig(b));
  if (media.length && !KINDS.includes(kind)) kind = /^video/.test(media[0].type) ? "video" : /^audio/.test(media[0].type) ? "audio" : /^image/.test(media[0].type) ? "image" : "document";
  const text = String(b.text?.body ?? (typeof p?.text === "string" ? p.text : "") ?? "").trim()
    || String(b[kind]?.caption || "").trim()
    || (kind === "interactive" ? String(b.interactive?.button_reply?.title || b.interactive?.list_reply?.title || "").trim() : "")
    || (kind === "reaction" ? String(b.reaction?.emoji || "").trim() : "")
    || (kind === "location" ? [b.location?.name, b.location?.address].filter(Boolean).join(", ") : "");
  const pick = String(b.interactive?.button_reply?.id || b.interactive?.list_reply?.id || "").slice(0, 256);
  const id = (v: unknown) => (typeof v === "string" && /^[\w.:=+/-]{6,200}$/.test(v) ? v : ""), c = b.context || {}, re = id(c.id) || id(c.message_id) || id(c.original_message_id) || id(b.reaction?.message_id), fid = id(b.foreign_id) || id(p?.foreign_id);
  if (b.context && !re && !b.context.forwarded && !b.context.frequently_forwarded) console.error("whatsapp: it answers a message, and doesn't say which", Object.keys(b.context));
  return { text: text.slice(0, 4000), kind, media: media.slice(0, 10), ...(re ? { re } : {}), ...(fid ? { fid } : {}), ...(pick ? { pick } : {}), ...(b.context?.forwarded || b.context?.frequently_forwarded ? { fwd: true } : {}) };
}
/** what it is, when it came with no words */
const plain = (kind: string) => (kind === "audio" || kind === "voice" ? "A voice note" : kind === "video" ? "A video" : kind === "document" ? "A file" : kind === "sticker" ? "A sticker" : "A photo");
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
  const p = d.payload || {};
  /* (Dec 29) how far one of ours got: on its line in the chat */
  if (type !== "message.received" && type !== "message.echo") return Response.json({ ok: true, kept: await takeReport(type, p, String(d.occurred_at || "")).catch((e) => { console.error("whatsapp: a report", e); return false; }) });
  const id = String(p.id || d.id || "").replace(/[^\w.-]/g, "").slice(0, 80);
  if (!id) return Response.json({ ok: true, kept: false });
  const from = phoneOf(p.from), to = phoneOf(p.to);
  const m = readMessage(p);
  const at = String(p.received_at || d.occurred_at || new Date().toISOString());
  const name = String(p.from?.name || p.contact?.name || p.profile?.name || "").slice(0, 80);
  const echo = type === "message.echo";
  const row = {
    collection: "notices", id: "wa." + id, client_id: "whatsapp-in", updated_at: new Date().toISOString(),
    data: { id: "wa." + id, text: m.text || (m.media.length ? plain(m.kind) : "A WhatsApp message"), when: "Just now", kind: "field", unread: !echo,
      wa: { from: echo ? to : from, to: echo ? from : to, name: echo ? "" : name, body: m.text, type: m.kind, media: m.media, at, echo: echo || undefined, ...(m.fwd ? { fwd: true } : {}), ...(m.re ? { re: m.re } : {}), ...(m.fid ? { fid: m.fid } : {}) } },
  };
  /* (Dec 26) "Which project is this video for?" and they tapped one: theirs, all of them, are that project's. Nothing to
     read into it: the message is done */
  const which = /^wf:([\w.-]{1,90}):([\w-]{1,60})$/.exec(m.pick || "");
  if (which) { (row.data as any).jobId = which[2]; Object.assign(row.data.wa, { done: true, how: "hand", pick: true }); row.data.unread = false; }
  /* a "thumbs up" taken back says nothing */
  if (m.kind === "reaction" && !m.text) return Response.json({ ok: true, kept: false });
  /* (Dec 26) once: the same message posted again by Telnyx changes nothing (it used to start over, its to-dos and its
     files forgotten) */
  const { error } = await db().from("tileos_records").upsert(row, { onConflict: "collection,id", ignoreDuplicates: true });
  if (error) { console.error("whatsapp not kept", error); return new Response("Not kept", { status: 500 }); }
  if (which) await pickedJob(which[1], which[2]).catch((e) => console.error("whatsapp: which project", e));
  /* (Dec 29) into its job's chat right away (every minute too: one whose job shows a little later) */
  else await import("./waplace.server").then((x) => x.waPlaceNow(undefined, Date.now(), (echo ? to : from).replace(/\D/g, "").slice(-10))).catch((e) => console.error("whatsapp: which job", e));
  /* (Dec 24) they wrote: what the office left to go once they replied, goes now */
  if (!echo && from) await sendQueued(from).catch((e) => console.error("whatsapp: the waiting answer", e));
  return Response.json({ ok: true, kept: true });
}

/** the photos and videos they were asked about, on the project they tapped (lib/wamedia.server puts them in it within the
 *  minute). One that was put somewhere meanwhile stays there */
async function pickedJob(about: string, jobId: string): Promise<void> {
  const T = "tileos_records";
  const { data: rows } = await db().from(T).select("id,data,updated_at").eq("collection", "notices").eq("data->wa->>asked", about).limit(40);
  for (const r of (rows || []) as any[]) {
    if (r.data?.wa?.filed) continue;
    await db().from(T).update({ data: { ...r.data, jobId, wa: { ...r.data.wa, how: "hand" } }, client_id: "whatsapp-in", updated_at: new Date().toISOString() }).eq("collection", "notices").eq("id", r.id).eq("updated_at", r.updated_at);
  }
}

/* (Dec 24) step 2: an answer that waits for them to reply (the office wrote first with an approved message). Kept on
 * the server, one row for each phone number ("waQueue"); taken when they write — the row is deleted first, so two
 * messages at once never send it twice — and sent from the office's number. Its line in the chat (the id the office's
 * screen gave it, "goes when they reply") becomes the sent message. */
type Queued = { id: string; text: string; name?: string; by?: string; /** (Dec 30) the job it's about, and what else its line says */ jobId?: string; more?: Record<string, unknown> };
const ten = (p: string) => String(p || "").replace(/\D/g, "").slice(-10);

export async function queueAfterReply(phone: string, item: Queued): Promise<void> {
  const id = ten(phone);
  if (id.length !== 10) return;
  const { data: row } = await db().from("tileos_records").select("data").eq("collection", "waQueue").eq("id", id).maybeSingle();
  const items: Queued[] = Array.isArray((row as any)?.data?.items) ? (row as any).data.items : [];
  const now = new Date().toISOString();
  await db().from("tileos_records").upsert({ collection: "waQueue", id, client_id: "whatsapp-out", updated_at: now, data: { id, items: [...items.filter((x) => x.id !== item.id), item].slice(-20) } }, { onConflict: "collection,id" });
}

export async function sendQueued(phone: string): Promise<number> {
  const id = ten(phone);
  if (id.length !== 10 || (await (await import("./telnyx.server")).goesByHand())) return 0;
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
    /* (its first line, whose it is, isn't part of what he wrote) */
    await keepOurs({ id: it.id, phone, body: it.text.replace(/^\*[^*\n]{1,120}\*\n/, ""), who: it.name, by: it.by, sent: r, ...(it.jobId ? { jobId: it.jobId } : {}), ...(it.more ? { more: it.more } : {}) });
  }
  return n;
}

/* ---------------- (Dec 29, 10:51, Jacob: "I don't see it… You don't see what's going on") a message of ours, and how far it got ---------------- */
type Sent = { ok: true; id: string; from?: string } | { ok: false; why?: string };
/** one the server sent itself, in their chat: its words, the number it went from, and WhatsApp's own id for it (its reports come by that) */
export async function keepOurs(o: { id: string; phone: string; body: string; who?: string; by?: string; at?: string; sent?: Sent; /** (Dec 29) the job it's about: it's in that job's chat */ jobId?: string; more?: Record<string, unknown> }): Promise<void> {
  const at = o.at || new Date().toISOString(), sid = o.sent?.ok ? o.sent.id : "";
  await db().from("tileos_records").upsert({ collection: "notices", id: o.id, client_id: "whatsapp-out", updated_at: new Date().toISOString(),
    data: { id: o.id, ...(o.jobId ? { jobId: o.jobId } : {}), text: `${o.who || "Tile OS"}: ${o.body}`, when: "Just now", kind: "field", unread: false,
      wa: { from: `+1${ten(o.phone)}`, to: "", body: o.body, type: "text", at, echo: true, done: true, ...(o.by ? { by: o.by } : {}), ...(sid ? { sid, ...(o.sent?.ok && o.sent.from ? { us: o.sent.from } : {}) } : {}), ...(o.sent && !o.sent.ok ? { failed: o.sent.why || "It didn’t go." } : {}), ...o.more } } }, { onConflict: "collection,id" });
  /* (a report can be here before its line) */
  if (sid) { const r = await early(sid); if (r) await onLine(sid, r); }
}
const STEP: Record<string, number> = { sent: 1, delivered: 2, read: 3, failed: 4 };
type Got = { state: string; at: string; why?: string; /** (Dec 30) what WhatsApp calls it: an answer to it comes with that */ fid?: string };
/** a report goes on the line it's about, never backwards ("delivered" can come after "read"). false: its line isn't here yet */
async function onLine(sid: string, r: Got): Promise<boolean> {
  for (let n = 0; n < 4; n++) {
    const { data: rows } = await db().from("tileos_records").select("id,data,updated_at").eq("collection", "notices").eq("data->wa->>sid", sid).limit(1);
    const row = (rows || [])[0] as any;
    if (!row) return false;
    const wa = row.data?.wa || {};
    if ((STEP[r.state] || 0) <= (STEP[wa.state] || 0) && (!r.fid || wa.fid)) return true;
    const on = (STEP[r.state] || 0) > (STEP[wa.state] || 0);
    const next = !on ? { ...row.data, wa: { ...wa, fid: r.fid } } : { ...row.data, wa: { ...wa, ...(r.fid ? { fid: r.fid } : {}), state: r.state, stateAt: r.at, ...(r.state === "failed" ? { failed: r.why || "WhatsApp didn’t say why." } : {}) }, ...(r.state === "failed" ? { unread: true } : {}) };
    const { data: did } = await db().from("tileos_records").update({ data: next, client_id: "whatsapp-out", updated_at: new Date().toISOString() }).eq("collection", "notices").eq("id", row.id).eq("updated_at", row.updated_at).select("id");
    if (did?.length) return true;
  }
  return true;
}
/** the ones that came before their line: kept by WhatsApp's id till it's asked for */
async function early(sid: string): Promise<Got | null> {
  const { data } = await db().from("tileos_records").select("data").eq("collection", "waState").eq("id", sid).maybeSingle();
  if ((data as any)?.data) await db().from("tileos_records").delete().eq("collection", "waState").eq("id", sid);
  return (data as any)?.data || null;
}
async function takeReport(type: string, p: any, when: string): Promise<boolean> {
  const { reportOf } = await import("./telnyx.server");
  const sid = String(p?.id || "").replace(/[^\w-]/g, "").slice(0, 80), r = p?.direction === "inbound" ? null : reportOf(type, p);
  if (!sid || !r) return false;
  const fid = /wamid\.[\w.=+/-]{6,200}/.exec(JSON.stringify([p?.foreign_id, p?.body?.foreign_id, p?.whatsapp_message_id, p?.body?.id]))?.[0];
  const got: Got = { state: r.state, at: isNaN(Date.parse(when)) ? new Date().toISOString() : new Date(when).toISOString(), ...(r.why ? { why: r.why } : {}), ...(fid ? { fid } : {}) };
  if (await onLine(sid, got)) return true;
  const { data: had } = await db().from("tileos_records").select("data").eq("collection", "waState").eq("id", sid).maybeSingle();
  if (fid === undefined && (had as any)?.data?.fid) got.fid = (had as any).data.fid;
  if ((STEP[got.state] || 0) > (STEP[(had as any)?.data?.state] || 0)) await db().from("tileos_records").upsert({ collection: "waState", id: sid, client_id: "whatsapp-out", updated_at: new Date().toISOString(), data: got }, { onConflict: "collection,id" });
  /* (its line came in between) */
  if (await onLine(sid, got)) await early(sid);
  return true;
}
/** the office's screen asks how far these got (its own line is only just being saved): kept reports first, else Telnyx */
export async function statesOf(ids: string[]): Promise<Record<string, Got>> {
  const out: Record<string, Got> = {}, { askState } = await import("./telnyx.server");
  await Promise.all(Array.from(new Set(ids)).slice(0, 20).map(async (sid) => {
    const e = await early(sid).catch(() => null);
    const a = e && e.state !== "sent" ? null : await askState(sid).catch(() => null);
    const best = a && (STEP[a.state] || 0) > (STEP[e?.state || ""] || 0) ? { ...a, at: new Date().toISOString() } : e;
    if (best) out[sid] = best;
  }));
  return out;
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

/* ---------------- (Dec 26) the office writes, from the server ---------------- */
const PAGE_AT = "https://cobblestone.lovable.app/p/";
type Written = { ok: boolean; /** they get it once they write back (WhatsApp's rule: more than a day since they wrote) */ later?: boolean; /** (Dec 30) WhatsApp goes by hand (lib/wahand): someone in the office sends it */ hand?: boolean; why?: string };
/** did they write to the office in the last day (then our own words may go) */
async function wroteToday(phone: string): Promise<boolean> {
  const { data } = await db().from("tileos_records").select("data").eq("collection", "notices").like("id", "wa.%").like("data->wa->>from", `%${ten(phone)}`).order("updated_at", { ascending: false }).limit(40);
  return (data || []).some((r: any) => !r.data?.wa?.echo && Date.now() - Date.parse(r.data?.wa?.at || "") < 24 * 3600_000 - 600_000);
}
/** a message of ours to someone, sent by the server (David sent a PO on from his own page: nobody has Tile OS open): our own
 *  words when they wrote in the last day; else the approved message with the page on its button; else "please reply", and
 *  ours goes when they do. It's in their chat, whichever way it went */
export async function officeWrites(o: { phone: string; first: string; project: string; text: string; form: "po" | "check" | "ask"; page: string; by?: string; /** (Dec 29) the job it's about */ jobId?: string }): Promise<Written> {
  const id = ten(o.phone);
  if (id.length !== 10) return { ok: false, why: "no phone number" };
  const { sendWhatsApp, sendForm, goesByHand } = await import("./telnyx.server");
  if (await goesByHand()) return { ok: false, hand: true, why: HAND };
  const { formOf, formWords } = await import("./waforms");
  const t0 = Date.now();
  const line = (id1: string, body: string, sent?: Sent, more: Record<string, unknown> = {}, after = 0) => keepOurs({ id: id1, phone: o.phone, body, by: o.by, at: new Date(t0 + after).toISOString(), sent, jobId: o.jobId, more });
  if (await wroteToday(o.phone).catch(() => false)) {
    const r = await sendWhatsApp(o.phone, o.text);
    if (r.ok) { await line(`wa.out.${t0}`, o.text, r); return { ok: true }; }
    if (!r.window) return { ok: false, why: r.why };
  }
  const f = await sendForm(o.phone, o.form, [o.first, o.project], undefined, undefined, o.page);
  if (f.ok) { await line(`wa.out.${t0}`, formWords(formOf(o.form)!, [o.first, o.project]), f, { form: o.form, page: PAGE_AT + o.page }); return { ok: true }; }
  /* (Dec 31) nothing Meta has to approve: someone in the office sends it, from his own WhatsApp */
  if (f.why === FIRST) return { ok: false, hand: true, why: FIRST };
  const w = await sendForm(o.phone, "reply", [o.first, o.project]);
  if (!w.ok) return { ok: false, why: w.why };
  const q = `wa.q.${t0.toString(36)}`;
  await queueAfterReply(o.phone, { id: q, text: o.text, name: "Tile OS", by: o.by });
  await line(`wa.out.${t0}`, formWords(formOf("reply")!, [o.first, o.project]), w, { form: "reply" });
  await line(q, o.text, undefined, { waiting: true }, 1);
  return { ok: true, later: true };
}
