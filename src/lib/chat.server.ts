/* (Dec 29, 16:34, Jacob: "what's going to be our source of truth to communicate?") A job's chat, on the server: what's written there,
 * to the contractor's people or the installer, each in his own WhatsApp chat with the office's number. The job and the name of whoever
 * wrote it are on it. A video, photos or a paper: a button that opens its page (renderChat), as big as they are. More than a day since
 * he wrote: the message Meta approved, with the page on its button. Neither: the app sends it from our own phone (features/ownwa).
 * Each goes once: the phone that asked can lose its signal and ask again. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { headLine, renderChat, type ChatGot, type ChatOut } from "./chatpage";
import { HAND } from "./wahand";
import { renderVisitNone } from "./visitpage";

const db = () => supabaseAdmin as any;
const T = "tileos_records", BUCKET = "tileos-files", WEEK = 60 * 60 * 24 * 7, AT = "https://cobblestone.lovable.app/v/";
const ten = (p?: string) => String(p || "").replace(/\D/g, "").slice(-10);

/* ---------------- the page's link: the message, and a code only the server can make ---------------- */
const secret = () => process.env["LIST_LINK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
const sign = (what: string, key: string) => createHmac("sha256", key).update("tileos-chat:" + what).digest("base64url").slice(0, 24);
export function chatToken(jobId: string, id: string, key = secret()): string | null {
  return key && /^[\w-]{1,60}$/.test(jobId) && /^[\w-]{4,60}$/.test(id) ? `m.${jobId}.${id}.${sign(`${jobId}.${id}`, key)}` : null;
}
export function chatOfToken(token: string, key = secret()): { jobId: string; id: string } | null {
  const m = /^m\.([\w-]{1,60})\.([\w-]{4,60})\.([\w-]{24})$/.exec(token || "");
  if (!m || !key) return null;
  const a = Buffer.from(sign(`${m[1]}.${m[2]}`, key)), b = Buffer.from(m[3]);
  return a.length === b.length && timingSafeEqual(a, b) ? { jobId: m[1], id: m[2] } : null;
}

/* ---------------- sending ---------------- */
type Wa = { from?: string; at?: string; echo?: boolean; by?: string; waiting?: boolean; failed?: string; us?: string };
type Row = { id: string; data: { jobId?: string; wa?: Wa } };
/** everything lately with this number, the newest first */
async function talk(phone: string): Promise<Row[]> {
  const { data } = await db().from(T).select("id,data").eq("collection", "notices").like("id", "wa.%").like("data->wa->>from", `%${ten(phone)}`).order("updated_at", { ascending: false }).limit(60);
  return ((data || []) as Row[]).filter((r) => r.data?.wa).sort((a, b) => (Date.parse(b.data.wa!.at || "") || 0) - (Date.parse(a.data.wa!.at || "") || 0));
}
const nid = (id: string, p: string) => `wa.c.${id}.${p}`;
type One = { ok: true } | { ok: false; why: string; own?: boolean };
async function toOne(d: ChatOut, t: { p: string; name: string }, link: string, token: string): Promise<One> {
  const [{ sendWhatsApp, sendForm, goesByHand }, { keepOurs }, { formOf, formWords }] = await Promise.all([import("./telnyx.server"), import("./whatsapp.server"), import("./waforms")]);
  /* (Dec 30) WhatsApp goes by hand (lib/wahand): his chat opens on the phone that asked */
  if (await goesByHand()) return { ok: false, own: true, why: HAND };
  const said = await talk(t.p).catch(() => [] as Row[]), at = new Date().toISOString();
  const body = d.see ? `${d.words}\n\n${d.see}: ${link}` : d.words;
  const keep = (words: string, sent: { ok: true; id: string; from?: string }, more: Record<string, unknown> = {}) => keepOurs({ id: nid(d.id, t.p), phone: t.p, body: words, who: d.from, by: d.by, at, sent, jobId: d.jobId, more: { msg: d.id, ...more } });
  if (said.some((r) => !r.data.wa!.echo && Date.now() - Date.parse(r.data.wa!.at || "") < 24 * 3600_000 - 600_000)) {
    const last = said.find((r) => r.data.wa!.echo && !r.data.wa!.waiting);
    const r = await sendWhatsApp(t.p, headLine({ job: d.job, from: d.from, by: d.by, jobId: d.jobId }, last && { by: last.data.wa!.by, jobId: last.data.jobId, at: last.data.wa!.at }) + body);
    if (r.ok) { await keep(body, r); return { ok: true }; }
    if (!r.window) return { ok: false, own: true, why: r.why };
  }
  /* more than a day since he wrote: with a video or photos, the approved "latest update on the job", their page on its button */
  if (d.see) {
    const params = [/^\(?\d/.test(t.name) ? "there" : t.name.split(/\s+/)[0], d.job];
    const r = await sendForm(t.p, "update", params, undefined, undefined, token).catch(() => ({ ok: false as const, why: "" }));
    if (r.ok) { await keep(formWords(formOf("update")!, params), r, { form: "update", page: link }); return { ok: true }; }
  }
  return { ok: false, own: true, why: "WhatsApp doesn’t let the office’s number write to them first" };
}
export async function chatOut(d: ChatOut): Promise<ChatGot> {
  const token = chatToken(d.jobId, d.id);
  if (!token) return { ok: false, why: "Tile OS’s server key isn’t set up yet" };
  const link = AT + token, got: Record<string, One> = {};
  for (const t of d.to) {
    const tag = `chat:${d.id}:${t.p}`;
    const { error } = await db().from("tileos_push_sent").insert({ tag });
    if (error) {
      /* asked before: it's in his chat, or on its way this very moment. One that didn't go goes again */
      const [{ data: had }, { data: was }] = await Promise.all([db().from(T).select("data").eq("collection", "notices").eq("id", nid(d.id, t.p)).maybeSingle(), db().from("tileos_push_sent").select("sent_at").eq("tag", tag).maybeSingle()]);
      const wa = (had as any)?.data?.wa as Wa | undefined;
      if (wa ? !wa.failed : Date.now() - Date.parse((was as any)?.sent_at || "") < 60_000) { got[t.p] = { ok: true }; continue; }
    }
    got[t.p] = await toOne(d, t, link, token).catch((e: any) => ({ ok: false as const, own: true, why: String(e?.message || e).slice(0, 120) }));
    if (!got[t.p].ok) await db().from("tileos_push_sent").delete().eq("tag", tag).then(() => undefined, () => undefined);
  }
  return { ok: true, link, got };
}

/* ---------------- its page ---------------- */
const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
const one = async (collection: string, id: string) => { const { data } = await db().from(T).select("data").eq("collection", collection).eq("id", id).maybeSingle(); return (data as any)?.data; };
/** (Dec 30) one of ours wrote it on WhatsApp, to the office's number: the same page, for whoever of us gets it on his (lib/wateam) */
async function fromWa(id: string): Promise<any> {
  const n = await one("notices", id.replace(/^wa-/, "wa.")), w = n?.wa;
  if (!w || w.echo || n.for) return null;
  const [{ filesOf, isPic, isVid }, { data: team }] = await Promise.all([import("./wajob"), db().from(T).select("id,data").eq("collection", "team")]);
  const who = ((team || []) as { id: string; data: any }[]).find((x) => !["crew", "client"].includes(x.data?.role) && [x.data?.phone, ...(x.data?.more || []).map((y: any) => y?.value)].some((p) => ten(p).length === 10 && ten(p) === ten(w.from)));
  if (!who) return null;
  const all = filesOf(w), seen = all.filter((f) => isPic(f.type) || isVid(f.type)), paper = all.find((f) => !isPic(f.type) && !isVid(f.type) && !/^audio/.test(f.type));
  return { jobId: n.jobId, who: who.data?.key || who.id, at: w.at, text: w.heard || w.body || "", media: seen.map((f) => ({ id: f.path, kind: isVid(f.type) ? "video" : "photo" })), ...(paper ? { file: { id: paper.path } } : {}), left: Math.max(0, (w.media?.length || 0) - all.length), own: new Map(all.map((f) => [f.path, { path: f.path, name: f.name || f.path.split("/").pop(), type: f.type }])) };
}
export async function chatPage(at: { jobId: string; id: string }, look = 0): Promise<Response> {
  const [m, job] = await Promise.all([at.id.startsWith("wa-") ? fromWa(at.id) : one("chat", at.id), one("jobs", at.jobId)]);
  if (!m || m.jobId !== at.jobId) return page((!m && (await import("./popage")).oneMoment(look)) || renderVisitNone("It isn’t here yet. Open it again in a minute."), 404);
  if (m.deleted) return page(renderVisitNone("This message was taken back."), 410);
  const want: { id: string; kind?: string }[] = Array.isArray(m.media) ? m.media : [], ids = [...want.map((x) => String(x.id)), ...(m.file?.id ? [String(m.file.id)] : [])];
  const { data: rows } = ids.length && !m.own ? await db().from(T).select("id,data").eq("collection", "files").in("id", ids.slice(0, 60)) : { data: [] };
  const files: Map<string, any> = m.own || new Map<string, any>(((rows || []) as { id: string; data: any }[]).filter((r) => r.data?.path).map((r) => [r.id, r.data]));
  const paths = Array.from(new Set([...files.values()].map((f) => String(f.path)))), urls = new Map<string, string>();
  if (paths.length) { const { data } = await db().storage.from(BUCKET).createSignedUrls(paths, WEEK); (data || []).forEach((x: any) => { if (x?.signedUrl && x?.path) urls.set(x.path, x.signedUrl); }); }
  const get = (id: string) => { const f = files.get(id), url = f && urls.get(String(f.path)); return url ? { url, name: String(f.name || "file"), type: String(f.type || ""), poster: typeof f.thumb === "string" ? f.thumb : undefined } : undefined; };
  const save = (x: { url: string; name: string }) => `${x.url}&download=${encodeURIComponent(x.name)}`;
  const media = want.map((x) => ({ x, f: get(String(x.id)) })), here = media.filter((y) => y.f).map((y) => ({ ...y.f!, video: y.x.kind === "video" || /^video\//i.test(y.f!.type) || /\.(mov|mp4|m4v|webm|3gp)$/i.test(y.f!.name) }));
  const paper = m.file?.id ? get(String(m.file.id)) : undefined;
  const [who, us] = await Promise.all([
    db().from(T).select("data").eq("collection", "team").eq("id", String(m.who)).maybeSingle().then((r: any) => r.data?.data),
    db().from(T).select("data").eq("collection", "notices").not("data->wa->>us", "is", null).order("updated_at", { ascending: false }).limit(1).then((r: any) => ten(r.data?.[0]?.data?.wa?.us)),
  ]);
  return page(renderChat({
    job: String(job?.name || "Your job"), address: job?.address ? String(job.address) : undefined, from: String(who?.first || "Cobblestone").trim(),
    when: new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(m.at || Date.now())).replace(" at ", ", "),
    words: String(m.text || ""),
    videos: here.filter((f) => f.video).map((f) => ({ url: f.url, save: save(f), poster: f.poster })), photos: here.filter((f) => !f.video).map((f) => ({ url: f.url, save: save(f) })),
    files: paper ? [{ url: paper.url, name: paper.name }] : [], coming: media.filter((y) => !y.f).length + (m.file?.id && !paper ? 1 : 0) + (m.left || 0),
    office: us?.length === 10 ? us : undefined,
  }));
}
