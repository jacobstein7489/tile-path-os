/* (Dec 8) An installer's own page: the link that goes with his list on WhatsApp. No sign-in: the link itself is the key (his name and a code
 * only the server can make), his alone, always the same one. On each of his jobs what's left for him: what to fix, with its photos and videos
 * (good for a week from when the page is opened) and Done on each, his to-dos, what's still to install. Done: it's fixed, to be checked (the
 * office's app sees it right away; the site manager gets it to check).
 * (Dec 31) As it is when he opens it, not as it was when it was sent: what's added later is on it. With when he's on each job, a PO that waits
 * for his yes, and his bill beside it (lib/bill.server). What's his: tileos/lib/hiswork. Nothing else of the company's is on it */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cleanSentList, type SentList } from "./listtypes";
import { renderList, type ListMedia } from "./listpage";
import { renderNoPO } from "./popage";
import { poToken } from "./po.server";
import { billToken } from "./bill.server";
import { hisWork, type HisIn } from "@/tileos/lib/hiswork";
export { renderList };

const db = () => supabaseAdmin as any;
const BUCKET = "tileos-files";
const WEEK = 60 * 60 * 24 * 7;

/* ---------------- the link's code ---------------- */
const secret = () => process.env["LIST_LINK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
const sign = (who: string, key = secret()) => createHmac("sha256", key).update("tileos-list:" + who).digest("base64url").slice(0, 24);
/** his link's code: "jose.Ab3…" — the same every time (his list as it is when it's opened) */
export function listToken(who: string, key = secret()): string | null {
  if (!key || !/^[\w-]{1,40}$/.test(who)) return null;
  return `${who}.${sign(who, key)}`;
}
/** whose list a code is — or nobody's (made up, or changed) */
export function whoOfToken(token: string, key = secret()): string | null {
  const m = /^([\w-]{1,40})\.([\w-]{24})$/.exec(token || "");
  if (!m || !key) return null;
  const a = Buffer.from(sign(m[1], key));
  const b = Buffer.from(m[2]);
  return a.length === b.length && timingSafeEqual(a, b) ? m[1] : null;
}

/* ---------------- the list as it was sent ---------------- */
const keptAt = (who: string) => `lists/${who}.json`;
/** keep his list as it's sent (the newest one is the page) */
export async function saveList(who: string, list: SentList): Promise<void> {
  const blob = new Blob([JSON.stringify({ ...list, sentAt: new Date().toISOString() })], { type: "application/json" });
  const { error } = await db().storage.from(BUCKET).upload(keptAt(who), blob, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}
async function loadList(who: string): Promise<SentList | null> {
  const { data, error } = await db().storage.from(BUCKET).download(keptAt(who));
  if (error || !data) return null;
  try { return cleanSentList(JSON.parse(await data.text())) || null; } catch { return null; }
}

/* ---------------- what's his, from the company's records ---------------- */
const T = "tileos_records";
type Row = { id: string; data: any };
async function ask(collection: string, by: (q: any) => any): Promise<Row[]> {
  const { data, error } = await by(db().from(T).select("id,data").eq("collection", collection)).limit(1000);
  if (error) throw new Error(error.message);
  return ((data || []) as Row[]).filter((r) => r.data && !String(r.id).startsWith("__"));
}
const byIds = (collection: string, ids: string[]) => (ids.length ? ask(collection, (q) => q.in("id", ids.slice(0, 500))) : Promise.resolve([] as Row[]));
const isVideo = (f: { name?: string; type?: string }) => /^video\//i.test(f.type || "") || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name || "");
/** his first name, the way the office says it ("Hi Jose") */
const nameOf = (who: string, m?: { first?: string }) => String(m?.first || "").trim() || who.charAt(0).toUpperCase() + who.slice(1);
const openNow = (p: any) => p?.status === "open" || p?.status === "working";
const day = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** everything on him: what was given to him by name, then the jobs of all that */
async function readHis(who: string): Promise<HisIn> {
  const [punch, said, tasks, bookings, pos, prep, crew] = await Promise.all([
    ask("punch", (q) => q.eq("data->>owner", who)), ask("punch", (q) => q.eq("data->>byLinkWho", who)), ask("tasks", (q) => q.eq("data->>owner", who).eq("data->>state", "now")),
    ask("bookings", (q) => q.eq("data->>crew", who)), ask("ipos", (q) => q.eq("data->>crew", who)), ask("prep", (q) => q.eq("data->>installer", who)), ask("jobs", (q) => q.eq("data->>crew", who)),
  ]);
  const ids = Array.from(new Set([...[...punch, ...said, ...tasks, ...bookings, ...pos].map((r) => String(r.data.jobId || "")), ...prep.map((r) => String(r.id)), ...crew.map((r) => String(r.id))].filter(Boolean)));
  const [jobs, rooms, preps, free] = await Promise.all([byIds("jobs", ids), byIds("rooms", ids), byIds("prep", ids), ids.length ? ask("punch", (q) => q.in("data->>jobId", ids.slice(0, 500)).is("data->>owner", null)) : []]);
  const fix = new Map([...punch, ...said, ...free].map((r) => [String(r.data.id || r.id), { ...r.data, id: String(r.data.id || r.id), jobId: String(r.data.jobId) }]));
  return {
    who, today: day(), jobs: jobs.map((r) => ({ ...r.data, id: String(r.data.id || r.id), name: String(r.data.name || "A job") })), rooms: Object.fromEntries(rooms.map((r) => [String(r.id), Array.isArray(r.data) ? r.data : []])),
    installer: Object.fromEntries(preps.map((r) => [String(r.id), r.data.installer && r.data.installer !== "tbd" ? String(r.data.installer) : undefined])),
    bookings: bookings.map((r) => r.data), punch: Array.from(fix.values()) as HisIn["punch"], tasks: tasks.map((r) => r.data), pos: pos.map((r) => r.data),
  };
}
/** each photo and video of these: a link good for a week */
async function mediaOf(ids: string[]): Promise<(id: string) => ListMedia | undefined> {
  const files = (await byIds("files", Array.from(new Set(ids)))).filter((r) => r.data?.path), paths = files.map((r) => String(r.data.path)), urls = new Map<string, string>();
  for (let i = 0; i < paths.length; i += 100) { const { data } = await db().storage.from(BUCKET).createSignedUrls(paths.slice(i, i + 100), WEEK); (data || []).forEach((d: any) => { if (d?.signedUrl && d?.path) urls.set(d.path, d.signedUrl); }); }
  const at = new Map(files.map((r) => [String(r.data.id || r.id), r.data]));
  return (id) => { const f = at.get(id), url = f && urls.get(String(f.path)); return url ? { kind: isVideo(f) ? "video" : "photo", url } : undefined; };
}
/** his bill's page beside it, once there's a PO of his to bill on (or a bill) */
export function pagesOf(who: string, bills: boolean): { work?: string; bill?: string } {
  const l = listToken(who), b = bills ? billToken(who) : null;
  return { ...(l ? { work: `/l/${l}` } : {}), ...(b ? { bill: `/p/${b}` } : {}) };
}
/** how many things are left for him to fix: on the tab beside his bill */
export async function leftFor(who: string): Promise<number> {
  const { count } = await db().from(T).select("id", { count: "exact", head: true }).eq("collection", "punch").eq("data->>owner", who).in("data->>status", ["open", "working"]);
  return count || 0;
}

/** (Jan 1, 12:33, Jacob: "I gotta set them up with their login so they can see all their billing, their POs, their tasks") he opened his page: when, on
 *  his own line of the team, so the office sees who has it and who never looked. Every few hours at most, and only if nobody changed that
 *  line since it was read */
export async function pageOpened(who: string): Promise<void> {
  const { data } = await db().from(T).select("data,updated_at").eq("collection", "team").eq("id", who).maybeSingle(), m = data?.data, at = new Date().toISOString();
  if (!m || (m.opened && Date.parse(at) - Date.parse(m.opened) < 4 * 3600_000)) return;
  await db().from(T).update({ data: { ...m, opened: at }, client_id: "list-link", updated_at: at }).eq("collection", "team").eq("id", who).eq("updated_at", data.updated_at);
}

/* ---------------- the page ---------------- */
const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
const GONE = "This link isn’t right. Ask the office for a new one.";

/** the page for a link, or a plain "not here" when the link isn't a real one */
export async function listPage(token: string, q: { /** not a chat app looking at the link */ person?: boolean } = {}): Promise<Response> {
  const who = whoOfToken(token);
  if (!who) return page(renderNoPO(GONE), 404);
  try {
    if (q.person) await pageOpened(who).catch(() => undefined);
    const [his, team] = await Promise.all([readHis(who), byIds("team", [who]).catch(() => [] as Row[])]), work = hisWork(his);
    const media = await mediaOf(work.jobs.flatMap((j) => j.fix.flatMap((f) => f.media)));
    return page(renderList({
      name: nameOf(who, team[0]?.data), work, media, po: (id) => { const t = poToken(id, who); return t ? `/p/${t}` : undefined; },
      tabs: pagesOf(who, his.pos.some((p) => p.status === "Accepted" || p.status === "Sent")),
    }));
  } catch (e) {
    console.error("list page failed", e);
    return page(renderNoPO("This can’t be opened right now. Try again in a minute."), 500);
  }
}

/** (Dec 8) he tapped Done on a touch-up (or took it back): it's fixed, to be checked — on his list only (one that was
 *  sent him, or his). Then back to the page, on that touch-up */
export async function listTick(token: string, form: { done?: string; undo?: string }): Promise<Response> {
  const who = whoOfToken(token);
  if (!who) return page(renderNoPO(GONE), 404);
  const id = String(form.done || form.undo || "");
  const back = new Response(null, { status: 303, headers: { location: `/l/${encodeURIComponent(token)}${/^[\w.:-]{1,80}$/.test(id) ? `#i-${encodeURIComponent(id)}` : ""}`, "cache-control": "no-store" } });
  if (!/^[\w.:-]{1,80}$/.test(id)) return back;
  try {
    const [row] = await byIds("punch", [id]), p = row?.data;
    if (!p) return back;
    /* his: given to him, on the list that was sent him, or nobody's yet on a job of his */
    const mine = p.owner === who || p.byLinkWho === who || !!(await loadList(who).catch(() => null))?.jobs.some((j) => j.lines.some((l) => l.punch === id)) || (!p.owner && hisWork(await readHis(who)).jobs.some((j) => j.fix.some((f) => f.id === id)));
    if (!mine) return back;
    let next: any = null;
    if (form.done && openNow(p)) next = { ...p, status: "verify", byLink: new Date().toISOString(), byLinkWho: who, byLinkFrom: p.status };
    else if (form.undo && p.status === "verify" && p.byLinkWho === who) {
      next = { ...p, status: p.byLinkFrom === "working" ? "working" : "open" };
      delete next.byLink; delete next.byLinkWho; delete next.byLinkFrom; delete next.byLinkSeen;
    }
    if (next) {
      const { error } = await db().from("tileos_records").update({ data: next, client_id: "list-link", updated_at: new Date().toISOString() }).eq("collection", "punch").eq("id", row.id);
      if (error) throw new Error(error.message);
    }
  } catch (e) {
    console.error("list tick failed", e);
  }
  return back;
}
