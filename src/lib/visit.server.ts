/* (Dec 9) A site visit on a page of its own — the link in the email that goes to the job's people after a visit. No
 * sign-in: the link itself is the key (the job, the day and a code only the server can make). It shows the visit as it
 * was sent: the job, the day, where every room is and what it's waiting for — and that day's videos and photos from
 * the visit (found when it's opened, so a video still going up from the phone shows once it's up; each good for a week
 * from when the page is opened). Nothing else of the company's is on it.
 * (Dec 27) The same page for a day's update, sent on to the contractor. The team has its own link to it (the evening's
 * email): another code, kept apart, so what's only for the team never shows on the one the contractor has. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cleanVisit, type VisitSnap } from "./visittypes";
import { renderVisit, renderVisitNone } from "./visitpage";

const db = () => supabaseAdmin as any;
const BUCKET = "tileos-files";
const WEEK = 60 * 60 * 24 * 7;

/* ---------------- the link's code ---------------- */
const secret = () => process.env["LIST_LINK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
const sign = (what: string, key = secret()) => createHmac("sha256", key).update("tileos-visit:" + what).digest("base64url").slice(0, 24);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** whose page: the job's people (a visit, an update sent on), or the team's own */
export type VisitFor = "them" | "team";
/** a visit's link code: "828.2026-12-10.Ab3…" (the team's: "828.2026-12-10.team.Ab3…") */
export function visitToken(jobId: string, day: string, key = secret(), who: VisitFor = "them"): string | null {
  if (!key || !/^[\w-]{1,60}$/.test(jobId) || !DAY.test(day)) return null;
  const what = `${jobId}.${day}${who === "team" ? ".team" : ""}`;
  return `${what}.${sign(what, key)}`;
}
/** whose visit a code is — or none (made up, or changed) */
export function visitOfToken(token: string, key = secret()): { jobId: string; day: string; who: VisitFor } | null {
  const m = /^([\w-]{1,60})\.(\d{4}-\d{2}-\d{2})(\.team)?\.([\w-]{24})$/.exec(token || "");
  if (!m || !key) return null;
  const a = Buffer.from(sign(`${m[1]}.${m[2]}${m[3] || ""}`, key));
  const b = Buffer.from(m[4]);
  return a.length === b.length && timingSafeEqual(a, b) ? { jobId: m[1], day: m[2], who: m[3] ? "team" : "them" } : null;
}

/* ---------------- the visit as it was sent ---------------- */
const keptAt = (jobId: string, day: string, who: VisitFor) => `visits/${jobId}/${day}${who === "team" ? ".team" : ""}.json`;
export async function saveVisit(jobId: string, day: string, snap: VisitSnap, who: VisitFor = "them"): Promise<void> {
  /* a visit and an update the same day: one page with both (each keeps what the other said) */
  const was = who === "them" ? await loadVisit(jobId, day, who).catch(() => null) : null;
  const one: VisitSnap = was ? mergeVisit(was, snap) : snap;
  const blob = new Blob([JSON.stringify({ ...one, sentAt: new Date().toISOString() })], { type: "application/json" });
  const { error } = await db().storage.from(BUCKET).upload(keptAt(jobId, day, who), blob, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}
/** the day's visit and its update, sent one after the other */
export function mergeVisit(was: VisitSnap, now: VisitSnap): VisitSnap {
  const kinds = (v: VisitSnap) => v.sent || (["visit"] as const);
  return { ...was, ...now, rooms: now.rooms.length ? now.rooms : was.rooms, waiting: kinds(now).includes("visit") ? now.waiting : was.waiting, ...(now.update || was.update ? { update: now.update || was.update } : {}), sent: Array.from(new Set([...kinds(was), ...kinds(now)])) };
}
async function loadVisit(jobId: string, day: string, who: VisitFor): Promise<VisitSnap | null> {
  const { data, error } = await db().storage.from(BUCKET).download(keptAt(jobId, day, who));
  if (error || !data) return null;
  try { return cleanVisit(JSON.parse(await data.text())) || null; } catch { return null; }
}

/* ---------------- its videos and photos: that day's, from the visit, or from the update ---------------- */
/** the files on that day's updates of the job (a video that came on WhatsApp keeps its own name in the project) */
async function updateFiles(jobId: string, dayLabel: string): Promise<Set<string>> {
  const { data } = await db().from("tileos_records").select("data").eq("collection", "diary").eq("id", jobId).maybeSingle();
  const list = Array.isArray(data?.data) ? data.data : [];
  return new Set(list.filter((e: any) => e?.date === dayLabel).flatMap((e: any) => (e.rooms || []).flatMap((r: any) => (r.media || []).map((m: any) => m?.fileId).filter(Boolean).map(String))));
}
async function filesOf(jobId: string, dayLabel: string, kinds: readonly ("visit" | "update")[]): Promise<{ kind: "video" | "photo"; url: string; room?: string }[]> {
  const out: any[] = [];
  const own = kinds.includes("update") ? await updateFiles(jobId, dayLabel) : new Set<string>();
  const ours = (f: any) => (kinds.includes("visit") && f.at === dayLabel && f.from === "Site visit") || own.has(String(f.id));
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await db().from("tileos_records").select("id,data").eq("collection", "files").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []).map((r: any) => r.data).filter((f: any) => f && f.jobId === jobId && ours(f) && f.path));
    if (!data || data.length < 1000) break;
  }
  const isVideo = (f: any) => /^video\//i.test(f.type || "") || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name || "");
  const list = out.slice(0, 40).sort((a, b) => Number(isVideo(b)) - Number(isVideo(a)));
  if (!list.length) return [];
  const { data } = await db().storage.from(BUCKET).createSignedUrls(list.map((f) => String(f.path)), WEEK);
  const urls = new Map<string, string>();
  (data || []).forEach((d: any) => { if (d?.signedUrl && d?.path) urls.set(d.path, d.signedUrl); });
  return list.map((f) => ({ kind: isVideo(f) ? "video" as const : "photo" as const, url: urls.get(String(f.path)) || "", ...(f.room ? { room: String(f.room) } : {}) })).filter((m) => m.url);
}

/* ---------------- the page ---------------- */
const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });

/** the page for a link — or a plain "not here" when the link isn't a real one */
export async function visitPage(token: string): Promise<Response> {
  const v = visitOfToken(token);
  if (!v) return page(renderVisitNone(), 404);
  try {
    const snap = await loadVisit(v.jobId, v.day, v.who);
    if (!snap) return page(renderVisitNone(), 404);
    const media = await filesOf(v.jobId, snap.dayLabel, snap.sent || ["visit"]).catch(() => []);
    return page(renderVisit(snap, media));
  } catch (e) {
    console.error("visit page failed", e);
    return page(renderVisitNone("This visit can’t be opened right now. Try again in a minute."), 500);
  }
}
