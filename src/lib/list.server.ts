/* (Dec 8) An installer's list on a page of its own — the link that goes with his list on WhatsApp. No sign-in: the
 * link itself is the key (his name and a code only the server can make). It shows his list as it was sent: on each
 * job what's still to install, his touch-ups — what, where, its photos and videos (good for a week from when the page
 * is opened) and a Done button — and his to-dos. Done: the touch-up is fixed, to be checked (the office's app sees it
 * right away; the site manager gets it to check). A list sent before this: his touch-ups. Nothing else of the
 * company's is on it. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cleanSentList, type SentList } from "./listtypes";
import { renderList, esc, cap, type ListMedia, type ListItem, type ListJob } from "./listpage";
export type { ListMedia, ListItem, ListJob };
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

/* ---------------- the page ---------------- */
const dayWords = () => { try { return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(new Date()); } catch { return ""; } };

/* ---------------- what's his, from the company's records ---------------- */
async function rows(collection: string, ids?: string[]): Promise<{ id: string; data: any }[]> {
  const out: { id: string; data: any }[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    let q = db().from("tileos_records").select("id,data").eq("collection", collection);
    if (ids) q = q.in("id", ids.slice(0, 500));
    const { data, error } = await q.order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000 || ids) break;
  }
  return out.filter((r) => r.data && !String(r.id).startsWith("__"));
}
const isVideo = (f: { name?: string; type?: string }) => /^video\//i.test(f.type || "") || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name || "");
/** his first name — the way the list says it ("Hi Jose") */
const nameOf = (who: string, m?: { first?: string }) => String(m?.first || "").trim() || who.charAt(0).toUpperCase() + who.slice(1);
const openNow = (p: any) => p?.status === "open" || p?.status === "working";
const doneOf = (p: any): ListItem["done"] => (p?.status === "verified" ? "checked" : p?.status === "verify" ? "his" : undefined);

/** each photo and video of these touch-ups: a link good for a week */
async function mediaOf(punch: any[]): Promise<(p: any) => ListMedia[]> {
  const ids = [...new Set(punch.flatMap((p) => (Array.isArray(p.media) ? p.media : []).map(String)))];
  const files = ids.length ? (await rows("files", ids)).map((r) => r.data).filter((f) => f?.path) : [];
  const paths = files.map((f) => String(f.path));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await db().storage.from(BUCKET).createSignedUrls(paths, WEEK);
    (data || []).forEach((d: any) => { if (d?.signedUrl && d?.path) urls.set(d.path, d.signedUrl); });
  }
  const fileOf = new Map(files.map((f) => [String(f.id), f]));
  return (p) => (Array.isArray(p.media) ? p.media : []).map((m: string) => fileOf.get(String(m))).filter(Boolean)
    .map((f: any) => ({ kind: isVideo(f) ? "video" as const : "photo" as const, url: urls.get(String(f.path)) || "" })).filter((m: ListMedia) => m.url);
}

const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });

/** the page for a link — or a plain "not here" when the link isn't a real one */
export async function listPage(token: string): Promise<Response> {
  const who = whoOfToken(token);
  if (!who) return page(renderNone(), 404);
  try {
    const sent = await loadList(who).catch(() => null);
    const team = await rows("team", [who]).catch(() => []);
    if (sent && sent.jobs.length) {
      /* his list as it was sent: each touch-up as it is now (done, its photos and videos); one taken off since isn't */
      const ids = [...new Set(sent.jobs.flatMap((j) => j.lines.map((l) => l.punch).filter((x): x is string => !!x)))];
      const live = ids.length ? await rows("punch", ids) : [];
      const byId = new Map(live.map((r) => [String(r.data?.id ?? r.id), r.data]));
      const media = await mediaOf(live.map((r) => r.data));
      const jobs: ListJob[] = sent.jobs.map((j) => ({
        name: j.name, address: j.address, finish: j.finish,
        items: j.lines.flatMap((l): ListItem[] => {
          if (l.kind !== "touch" || !l.punch) return [{ kind: l.kind === "touch" ? "todo" : l.kind, text: l.what, when: l.when, late: l.late, media: [] }];
          const p = byId.get(l.punch);
          if (!p) return [];
          const done = doneOf(p);
          return [{ kind: "touch", id: l.punch, text: cap(String(p.text || l.what).trim()), where: p.where && p.where !== "To place" ? String(p.where) : l.where, when: done ? undefined : l.when, late: !done && l.late, media: media(p), done, undo: done === "his" && p.byLinkWho === who }];
        }),
      })).filter((j) => j.items.length);
      return page(renderList({ name: sent.name || nameOf(who, team[0]?.data), jobs, day: dayWords() }));
    }
    /* sent before the list was kept: his touch-ups, still to fix (and the ones he's just said are done) */
    const punch = (await rows("punch")).map((r) => r.data).filter((p) => p.owner === who && (openNow(p) || (p.status === "verify" && p.byLinkWho === who)));
    const jobIds = [...new Set(punch.map((p) => String(p.jobId)))];
    const jobs = jobIds.length ? await rows("jobs", jobIds) : [];
    const media = await mediaOf(punch);
    const jobOf = new Map(jobs.map((r) => [String(r.id), r.data]));
    const list: ListJob[] = jobIds.map((id) => {
      const j = jobOf.get(id) || {};
      return {
        name: String(j.name || "A job"),
        address: j.address && j.address !== j.name ? String(j.address) : undefined,
        items: punch.filter((p) => String(p.jobId) === id).map((p): ListItem => {
          const done = doneOf(p);
          return { kind: "touch", id: String(p.id), text: cap(String(p.text || "").trim()), where: p.where && p.where !== "To place" ? String(p.where) : undefined, media: media(p), done, undo: done === "his" };
        }),
      };
    }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return page(renderList({ name: nameOf(who, team[0]?.data), jobs: list, day: dayWords() }));
  } catch (e) {
    console.error("list page failed", e);
    return page(renderNone("This list can’t be opened right now. Try again in a minute."), 500);
  }
}

/** (Dec 8) he tapped Done on a touch-up (or took it back): it's fixed, to be checked — on his list only (one that was
 *  sent him, or his). Then back to the page, on that touch-up */
export async function listTick(token: string, form: { done?: string; undo?: string }): Promise<Response> {
  const who = whoOfToken(token);
  if (!who) return page(renderNone(), 404);
  const id = String(form.done || form.undo || "");
  const back = new Response(null, { status: 303, headers: { location: `/l/${encodeURIComponent(token)}${/^[\w.:-]{1,80}$/.test(id) ? `#i-${encodeURIComponent(id)}` : ""}`, "cache-control": "no-store" } });
  if (!/^[\w.:-]{1,80}$/.test(id)) return back;
  try {
    const sent = await loadList(who).catch(() => null);
    const onHis = !!sent?.jobs.some((j) => j.lines.some((l) => l.punch === id));
    const [row] = await rows("punch", [id]);
    const p = row?.data;
    if (!p || !(onHis || p.owner === who)) return back;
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
export function renderNone(words = "This link isn’t a list anymore. Ask the office for a new one."): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Cobblestone</title>
<style>body{margin:0;background:#f4f1ec;color:#23221e;font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif}main{max-width:40rem;margin:0 auto;padding:28px 16px}.brand{font-size:13px;font-weight:600;color:#7b766b}p{background:#fff;border:1px solid #e6e0d6;border-radius:16px;padding:18px 16px;color:#6f6a60}</style></head>
<body><main><div class="brand">Cobblestone</div><p>${esc(words)}</p></main></body></html>`;
}
