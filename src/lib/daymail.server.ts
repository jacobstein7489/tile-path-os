/* (Dec 27) The day's updates, by themselves in the evening. David asked for every job's update every day: once they're in,
 * one email with all of them goes to whoever is picked in Settings → Automations (nobody picked: the owners). Each job's
 * words, its photos, and its video a tap away (its own page, no sign-in).
 *   - it goes as soon as every job with a crew that day has its update, and at 7 PM at the latest (the hour is a setting)
 *   - never while an update is still going up from the phone (its photos would be missing)
 *   - an update sent after it went, for that day: in the next one, with the day it's for
 *   - a day with no updates: no email
 * Asked every minute (api/remind), sent once. */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { localAt, rulesNow, workingJobs, SUBJECT, type DailyJob } from "./remind.server";
import { mailConfigured, send, type Attachment } from "./mail.server";
import { dayToken, saveDay } from "./visit.server";
import { dayMailCompose, type DayMailJob } from "@/tileos/lib/daymail";
import { dayView } from "@/tileos/lib/dayview";
import { sayDay } from "@/tileos/lib/updatewords";
import { PEOPLE } from "@/tileos/data/model";
import type { DiaryEntry } from "@/tileos/data/field";

const db = () => supabaseAdmin as any;
export const DAY_MAIL_AT = 19;
/** all of them in: from 1 PM on it doesn't wait for the hour */
const EARLY = 13 * 60;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** "Dec 28": a daily update keeps its day like this */
export const mdOf = (iso: string) => `${MON[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
const shortDay = (iso: string) => `${DOW[dow(iso)].slice(0, 3)}, ${mdOf(iso)}`;
const longDay = (iso: string) => `${DOW[dow(iso)]}, ${MONTH[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
/** when an update was sent: its id carries the moment ("d1766941200000") */
export const bornOf = (e: { id?: string }) => Number(String(e?.id || "").match(/(\d{13})/)?.[1] || 0);

export type DayPlan = { go: boolean; why?: string; list: { jobId: string; day: string; entries: DiaryEntry[]; late?: boolean }[] };
/** what's in tonight's email, and whether it's time */
export function dayPlan(c: {
  now: { day: string; min: number }; nowMs: number; at?: number;
  jobs: Record<string, DailyJob | undefined>; bookings: { jobId: string; start: string; end: string; label?: string }[];
  /** the jobs on that day's crew list with someone there (none sent: the schedule says) */
  crews?: string[];
  diary: Record<string, DiaryEntry[] | undefined>;
  /** the days whose email went already, and when */
  mailed: Record<string, number>;
}): DayPlan {
  const list: DayPlan["list"] = [];
  const on = (iso: string, after = 0) => Object.entries(c.diary).forEach(([jobId, all]) => {
    if (!c.jobs[jobId] || !Array.isArray(all)) return;
    const entries = all.filter((e) => e && e.date === mdOf(iso) && (!after || bornOf(e) > after));
    if (entries.length) list.push({ jobId, day: iso, entries, ...(after ? { late: true } : {}) });
  });
  on(c.now.day);
  const today = list.length;
  for (let k = 1; k <= 4; k++) { const d = addDays(c.now.day, -k); if (c.mailed[d]) on(d, c.mailed[d]); }
  if (!list.length) return { go: false, why: "no updates today", list };
  const at = (c.at ?? DAY_MAIL_AT) * 60;
  const last = Math.max(0, ...list.flatMap((x) => x.entries.map(bornOf)));
  /* the last one is still going up from the phone (its photos): a few minutes more */
  const settled = c.nowMs - last >= 6 * 60e3;
  if (c.now.min >= at) {
    if (c.now.min >= at + 240) return { go: false, why: "too late today", list };
    return settled || c.now.min >= at + 60 ? { go: true, list } : { go: false, why: "one is still going up", list };
  }
  const working = c.crews?.length ? c.crews : workingJobs(c.now.day, c.jobs as Record<string, DailyJob>, c.bookings);
  const missing = working.filter((id) => !list.some((x) => x.jobId === id && x.day === c.now.day));
  if (c.now.min >= EARLY && today && working.length && !missing.length) return c.nowMs - last >= 20 * 60e3 ? { go: true, list } : { go: false, why: "all in, a few minutes more", list };
  return { go: false, why: "not its time", list };
}

type TeamRec = { key: string; first?: string; last?: string; role?: string; status?: string; email?: string };
const MAIL_RE = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/;
const mails = (l: (string | undefined)[]) => Array.from(new Set(l.map((x) => (x || "").trim().toLowerCase()).filter((x) => MAIL_RE.test(x))));

async function ofCollection(collection: string): Promise<{ id: string; data: any }[]> {
  const out: { id: string; data: any }[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await db().from("tileos_records").select("id,data").eq("collection", collection).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out.filter((r) => r.data && !String(r.id).startsWith("__"));
}
const byId = async (collection: string, ids: string[]): Promise<Record<string, any>> => {
  if (!ids.length) return {};
  const { data } = await db().from("tileos_records").select("id,data").eq("collection", collection).in("id", ids.slice(0, 300));
  return Object.fromEntries(((data || []) as { id: string; data: any }[]).map((r) => [r.id, r.data]));
};

/** tonight's email, once it's time */
export async function dayMailNow(tz = "America/New_York"): Promise<{ sent: boolean; why?: string }> {
  const now = localAt(tz);
  /* (looked at every five minutes: it reads every job's updates) */
  if (now.min < EARLY || now.min % 5) return { sent: false, why: "not its time" };
  if (!mailConfigured()) return { sent: false, why: "email isn’t set up" };
  const tag = `daymail:${now.day}`;
  const { data: was } = await db().from("tileos_push_sent").select("tag").eq("tag", tag).maybeSingle();
  if (was) return { sent: false, why: "already sent" };
  const rules: any = await rulesNow().catch(() => ({}));
  const set: { to?: string[]; extra?: string[]; at?: number } = rules.dayMail || {};
  if ((rules.autoOff || []).includes("day-mail")) return { sent: false, why: "turned off" };
  /* (Dec 29, 11:14, Jacob: "I want to send at the end of the day all the jobs I visited") he sent the day himself: this one stays
     home. What comes in after that is in the next one */
  if (rules.daySent?.day === now.day) { await db().from("tileos_push_sent").insert({ tag }).then(() => undefined, () => undefined); return { sent: false, why: "sent by hand" }; }
  const at = typeof set.at === "number" ? set.at : DAY_MAIL_AT;
  const days = Array.from({ length: 4 }, (_, i) => addDays(now.day, -(i + 1)));
  const [jobRows, bookRows, diaryRows, crewRow, went] = await Promise.all([
    ofCollection("jobs"), ofCollection("bookings"), ofCollection("diary"), byId("crewDays", [now.day]),
    db().from("tileos_push_sent").select("tag,sent_at").in("tag", days.map((d) => `daymail:${d}`)),
  ]);
  const jobs: Record<string, any> = Object.fromEntries(jobRows.map((r) => [r.id, r.data]));
  const diary: Record<string, DiaryEntry[]> = Object.fromEntries(diaryRows.filter((r) => Array.isArray(r.data)).map((r) => [r.id, r.data]));
  const crews = (Array.isArray(crewRow[now.day]?.rows) ? crewRow[now.day].rows : []).filter((r: any) => Number(r?.workers) > 0 && jobs[r.jobId]).map((r: any) => String(r.jobId));
  const mailed = Object.fromEntries(((went.data || []) as { tag: string; sent_at: string }[]).map((r) => [r.tag.slice("daymail:".length), Date.parse(r.sent_at)]));
  const plan = dayPlan({ now, nowMs: Date.now(), at, jobs, bookings: bookRows.map((r) => r.data), crews, diary, mailed });
  if (!plan.go) return { sent: false, why: plan.why };

  /* who it goes to: the ones picked, else the owners */
  const team: TeamRec[] = (await ofCollection("team")).map((r) => ({ ...r.data, key: String(r.data?.key || r.id) }));
  const live = team.filter((m) => m.status !== "off");
  const to = mails([...(Array.isArray(set.to) ? set.to : live.filter((m) => m.role === "owner").map((m) => m.key)).map((k) => live.find((m) => m.key === k)?.email), ...(set.extra || [])]);
  if (!to.length) return { sent: false, why: "nobody to send it to" };
  const builtIn = PEOPLE as Record<string, { name?: string; short?: string } | undefined>;
  const nameOf = (k?: string) => { const m = team.find((x) => x.key === k); return m ? [m.first, m.last].filter(Boolean).join(" ").trim() : builtIn[k || ""]?.name || ""; };
  const shortOf = (k?: string) => { const m = team.find((x) => x.key === k); return (m?.first || "").trim() || builtIn[k || ""]?.short || ""; };
  /* from the company's address (Settings → Email), else whoever sent the updates */
  const mail = rules.email || {};
  const by = plan.list.flatMap((x) => x.entries).map((e) => e.by).find((k) => k && team.find((m) => m.key === k)?.email);
  const sender = team.find((m) => m.key === by) || live.find((m) => m.role === "owner" && m.email);
  const addr = String(mail.other || sender?.email || "").trim();
  if (!addr) return { sent: false, why: "no address to send it from" };

  /* kept first: two checks at once never send it twice */
  const { error } = await db().from("tileos_push_sent").insert({ tag });
  if (error) return { sent: false, why: "already being sent" };
  try {
    const ids = Array.from(new Set(plan.list.map((x) => x.jobId)));
    const rooms = await byId("rooms", ids);
    const site = (id: string) => String(jobs[id]?.address || "").trim() || String(jobs[id]?.name || "A project");
    const said = plan.list
      .map((x) => ({ ...x, site: site(x.jobId), say: sayDay(x.entries, Array.isArray(rooms[x.jobId]) ? rooms[x.jobId] : []) }))
      .sort((a, b) => Number(!!a.late) - Number(!!b.late) || a.site.localeCompare(b.site));
    /* (Dec 29) one page for the day, every job on it with its whole videos (a day before, sent late: its own) */
    const by1 = nameOf(sender?.key).split(" ")[0] || "the office", links = new Map<string, string>();
    for (const day of new Set(said.map((x) => x.day))) { const token = dayToken(day); if (token && await saveDay(day, said.filter((x) => x.day === day).map((x) => x.jobId), by1).then(() => true, (e) => { console.error("day page not kept", e); return false; })) links.set(day, `${SUBJECT}/v/${token}`); }
    /* each one's first pictures: small, and in the email itself */
    const files = await byId("files", Array.from(new Set(said.flatMap((x) => x.say.media.map((m) => m.fileId).filter((f): f is string => !!f)))));
    const attachments: Attachment[] = [];
    const list: DayMailJob[] = [];
    for (const [k, x] of said.entries()) {
      const isVideo = (m: { kind: string }) => m.kind === "video";
      const videos = x.say.media.filter(isVideo).length, photos = x.say.media.length - videos;
      const pics: DayMailJob["pics"] = [];
      for (const m of [...x.say.media.filter((y) => !isVideo(y)), ...x.say.media.filter(isVideo)]) {
        if (pics.length >= 3 || attachments.length >= 36) break;
        const p = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(String(files[m.fileId || ""]?.thumb || ""));
        if (!p) continue;
        const cid = `u${k}-${pics.length}`;
        attachments.push({ filename: `${cid}.jpg`, content: p[2], content_id: cid, content_type: p[1] });
        pics.push({ src: `cid:${cid}`, alt: m.surface || m.room || "", ...(isVideo(m) ? { video: true } : {}) });
      }
      const one = dayView({ day: "", from: "", jobs: [{ id: x.jobId, name: x.site, entries: x.entries, rooms: Array.isArray(rooms[x.jobId]) ? rooms[x.jobId] : [] }], src: () => undefined }).jobs[0], link = links.get(x.day), who = x.entries[0];
      list.push({
        site: x.site, ...(typeof jobs[x.jobId]?.pct === "number" && !x.late ? { pct: jobs[x.jobId].pct } : {}),
        who: [shortOf(who?.who), who?.workers ? `${who.workers} ${who.workers === 1 ? "person" : "people"}` : ""].filter(Boolean).join(" · "),
        rooms: one.rooms, words: one.words || "", notes: one.notes, issues: one.issues, pics, videos, photos,
        ...(link ? { link: `${link}#j-${x.jobId}` } : {}), ...(x.late ? { late: shortDay(x.day) } : {}),
      });
    }
    const look = rules.mailLook ? { ...(rules.mailLook.logo ? { logo: rules.mailLook.logo } : {}), ...(rules.mailLook.style ? { style: rules.mailLook.style } : {}), ...(rules.mailLook.font ? { font: rules.mailLook.font } : {}), ...(rules.mailLook.foot ? { foot: rules.mailLook.foot } : {}) } : undefined;
    const m = dayMailCompose(list, { day: shortDay(now.day), link: links.get(now.day), from: by1, look });
    const from = mail.other ? `Cobblestone Tile <${addr}>` : `${nameOf(sender?.key) || "Cobblestone Tile"} · Cobblestone Tile <${addr}>`;
    const r = await send({ from, to, replyTo: [addr], subject: m.subject, html: m.html, text: m.text, attachments });
    if (r.ok) return { sent: true };
    throw new Error(r.why);
  } catch (e) {
    /* it didn't go: tried again a minute from now, while it's still its time */
    await db().from("tileos_push_sent").delete().eq("tag", tag).then(() => undefined, () => undefined);
    return { sent: false, why: String((e as Error)?.message || e).slice(0, 200) };
  }
}
