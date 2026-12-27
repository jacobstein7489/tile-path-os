/* Reminders that reach a phone with the app closed. Every minute the database asks the app's server (/api/remind) what's
 * due; the server reads the company's to-dos, meetings and notices and sends each person's phones what's for them, once:
 *   - a to-do set for a time (5 PM), at that time: "Due now"
 *   - a meeting or walkthrough, 15 minutes before (a visit, somewhere to go: an hour before, to get there)
 *   - (Dec 23, lib/appts) anything set for a time whose time is over and isn't marked done: "Did it happen?"; nobody
 *     answered an hour after that: the admin and whoever set it, "No answer from Yakov"; the morning, the day's things at
 *     set times; 5:30 PM on a work day, what's still open from today
 *   - on a work-day morning, once: what's still open from before (late, or with no day and nothing done on it since
 *     the day before: pick a day), so nothing just sits there — and to the admin and whoever watches it, what's not
 *     being handled on someone else's list (late the company's line of work days, moved twice, or no day and nothing
 *     done on it that many work days)
 *   - at 1 PM on a work day, once: only what's urgent and still not touched today (Dec 16: never the day's list)
 *   - everything that lands in someone's Inbox, right away (an update for them or for everyone, not their own)
 *   - right away: someone reminded you
 *   - the crew list at its time (6 PM unless it was changed), to whoever sends it, until it's sent
 *   - at 5 PM, the daily updates still not sent for the jobs being worked that day
 * And one email, by itself: last night's crew list again at 7 AM on the day it's for (crewMorningMail). (The day's
 * updates, in the evening: lib/daymail.server.)
 * A to-do's own reminders go to the person it's for (and anyone it's shared with); whoever watches it hears in the
 * morning once it's not being handled. What was sent is kept, so a thing is never sent twice. Everything about the person's day is in their own time zone (the phone says which). */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { newVapidKeys, sendPush, type VapidKeys, type PushTarget } from "./webpush";
import { mailConfigured, send } from "./mail.server";
import { crewMailCompose, faceColors, morningCrew, type CrewLine, type CrewSent } from "@/tileos/lib/crewmail";
import { PEOPLE } from "@/tileos/data/model";
import { apptOfEvent, apptOfTask, apptKey, remindAt, askAt, noAnswerAt, DAY_END, type Appt } from "@/tileos/lib/appts";

const db = () => supabaseAdmin as any;
export const SUBJECT = "https://cobblestone.lovable.app";

/* ---------------- our push keys: made once, kept on the server ---------------- */
let keysCache: VapidKeys | null = null;
export async function vapidKeys(): Promise<VapidKeys> {
  if (keysCache) return keysCache;
  const { data, error } = await db().from("tileos_push_keys").select("public_key, private_jwk").eq("id", "main").maybeSingle();
  if (error) throw new Error(error.message || "push keys");
  if (data?.public_key && data.private_jwk) return (keysCache = { publicKey: data.public_key, privateJwk: data.private_jwk });
  const fresh = await newVapidKeys();
  /* two at once: the first one kept wins, both read it back */
  await db().from("tileos_push_keys").upsert({ id: "main", public_key: fresh.publicKey, private_jwk: fresh.privateJwk }, { onConflict: "id", ignoreDuplicates: true });
  const again = await db().from("tileos_push_keys").select("public_key, private_jwk").eq("id", "main").maybeSingle();
  if (!again.data?.public_key) throw new Error(again.error?.message || "push keys");
  return (keysCache = { publicKey: again.data.public_key, privateJwk: again.data.private_jwk });
}

export type Device = PushTarget & { user_id: string; person: string; tz?: string | null };
export type PushMessage = { title: string; body: string; tag: string; open?: { t: string; id?: string; [k: string]: any };
  /** (Dec 8) more of one kind the same day (two crews' daily updates) become one notification on the phone, a line
   *  each (public/sw.js): its kind, and its own line there */
  group?: string; line?: string };

/** send to some devices; a device that's gone (404/410) is taken off the list. (Dec 16) `fails` counts the tries
 *  that may work a minute later (the push service busy, the network down for a moment) */
export async function sendTo(devices: Device[], m: PushMessage, fails?: { n: number }): Promise<number> {
  const keys = await vapidKeys();
  let n = 0;
  for (const d of devices) {
    try {
      const st = await sendPush(d, m, keys, SUBJECT);
      if (st === 404 || st === 410) await db().from("tileos_push").delete().eq("endpoint", d.endpoint);
      else if (st >= 200 && st < 300) { n++; await db().from("tileos_push").update({ last_sent: new Date().toISOString() }).eq("endpoint", d.endpoint); }
      else { console.error("push said", st, d.endpoint.slice(0, 60)); if (fails && (st === 429 || st >= 500)) fails.n++; }
    } catch (e) {
      console.error("push failed", e);
      if (fails) fails.n++;
    }
  }
  return n;
}

/* ---------------- days and times, in the person's own time zone ---------------- */
const pad = (n: number) => String(n).padStart(2, "0");
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
/* (Dec 16) one clock per time zone, made once: every minute the check reads the day of every to-do, so making a new
   one each time was most of its work */
const FMT = new Map<string, Intl.DateTimeFormat>();
const fmtIn = (tz: string) => {
  let f = FMT.get(tz);
  if (!f) { f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); FMT.set(tz, f); }
  return f;
};
/** the day and the minute of the day it is (or was, for a time) where they are */
export function localAt(tz: string, at: Date = new Date()): { day: string; min: number } {
  const p = Object.fromEntries(fmtIn(tz).formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** the day a to-do is due: its words ("Today", "Fri", "Nov 24") as they were meant the day it was saved */
export function dueDay(label: string | undefined, saved: string): string | undefined {
  if (!label) return undefined;
  const l = label.trim().toLowerCase();
  if (/^\d{4}-\d\d-\d\d$/.test(l)) return l;
  if (l === "today" || l === "now" || l === "just now") return saved;
  if (l === "tomorrow") return addDays(saved, 1);
  if (l === "yesterday") return addDays(saved, -1);
  if (l === "next mon" || l === "next week") { let d = addDays(saved, 1); while (dow(d) !== 1) d = addDays(d, 1); return d; }
  if (l === "in 2 weeks") return addDays(saved, 14);
  if (l === "this week") { let d = saved; while (dow(d) !== 5) d = addDays(d, 1); return d; }
  const late = l.match(/^(\d+) days? late$/);
  if (late) return addDays(saved, -Number(late[1]));
  const wd = WD.findIndex((k) => l.startsWith(k));
  if (wd >= 0 && l.length <= 9) { let d = saved; while (dow(d) !== wd) d = addDays(d, 1); return d; }
  const m = l.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:,? (\d{4}))?$/);
  if (m) return `${m[3] || saved.slice(0, 4)}-${pad(MON.indexOf(m[1]) + 1)}-${pad(Number(m[2]))}`;
  return undefined;
}
/** "5 PM", "4:30 pm", "9:00 AM" → minutes from midnight (no AM/PM and before 7: the afternoon) */
export function minOf(t?: string): number | null {
  if (!t) return null;
  const m = t.match(/\b(\d{1,2})(?::?(\d{2}))?\s*(am|pm)?\b/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  const ap = m[3]?.toLowerCase();
  if (h > 12 || min > 59) return null;
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (!ap && h < 7) h += 12;
  return h * 60 + min;
}
/** "5 PM", "4:30 PM": the way the app writes a time */
const clock = (min: number) => `${((Math.floor(min / 60) + 11) % 12) + 1}${min % 60 ? ":" + pad(min % 60) : ""} ${min >= 720 ? "PM" : "AM"}`;

/* ---------------- what's due for one person, now ---------------- */
type Task = { id: string; jobId?: string; title: string; /** (Dec 23) to go over at the next visit or meeting there: no day on purpose */ goOver?: boolean; owner: string; also?: string[]; state: string; due?: string; at?: string; /** (Dec 8) waiting: the day it's checked again, and what's asked then */ followUp?: string; check?: string; repeatAt?: string; step?: string; hold?: boolean; paused?: boolean; urgent?: boolean; nudge?: { by: string; at: string; day?: string }; log?: { date: string; time?: string; text: string; who?: string }[];
  /** (Dec 4) who's watching it (whoever gave it or asked for it is too), how late it went before it was moved, how often it was moved after that, and when the admin last checked in on it */
  followers?: string[]; unwatched?: string[]; givenBy?: string; by?: string; lateFrom?: string; rolls?: number; checkIn?: { by: string; day: string } };
const MON_NAME = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Nov 24": how the app writes a day on a to-do's lines */
const mdOf = (iso: string) => `${MON_NAME[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
/* given its time after that time had already passed ("call him at 5", typed at 5:40): nothing to remind */
const setAfter = (t: Task, day: string, time: number) => {
  const l = [...(t.log || [])].reverse().find((x) => x.date === mdOf(day) && (/^Created/.test(x.text) || /^Time: /.test(x.text)));
  const at = l?.time ? minOf(l.time) : null;
  return at != null && at > time;
};
type Meeting = { id: string; jobId?: string; kind?: string; title: string; date: string; start: number; dur?: number; people?: string[]; where?: string; by?: string; done?: boolean | string };
type Notice = { id: string; jobId?: string; text: string; unread?: boolean; open?: { t: string; [k: string]: any }; for?: string[]; by?: string; kind?: string; /** (Dec 27) a WhatsApp message: who it's for (lib/wasort) */ wa?: { whose?: string; topic?: string; echo?: boolean } };
/** a record and when it was saved: its day (where the person is) and the moment */
export type Rec<T> = { data: T; saved: string; at?: number };
/* what someone sent you that can't wait: said the way a phone shows it, a title and a line under it */
const NOTICE_PUSH: [RegExp, (m: RegExpMatchArray) => { title: string; body: string }][] = [
  [/^Urgent from ([^:]+): (.+)$/, (m) => ({ title: `Urgent from ${m[1]}`, body: m[2] })],
  /* (Dec 1) a to-do given to you; a note on one you're on (yours, shared, watched, asked for or given) */
  [/^New from ([^:]+): (.+)$/, (m) => ({ title: `New from ${m[1]}`, body: m[2] })],
  [/^Note from ([^:]+): (.+)$/, (m) => ({ title: `Note from ${m[1]}`, body: m[2] })],
  [/^(.+?) needs (.+) at (.+?) · by (.+)$/, (m) => ({ title: `${m[1]} needs ${m[2]}`, body: `${m[3]} · by ${m[4]}` })],
  [/^On the way · (.+)$/, (m) => ({ title: "On the way", body: m[1] })],
  [/^Dropped off · (.+)$/, (m) => ({ title: "Dropped off", body: m[1] })],
  /* the admin's Remind on a line that has no reminder of its own (the crew list, the daily updates, a step…) */
  [/^(.+?) reminded you: (.+)$/, (m) => ({ title: `${m[1]} reminded you`, body: m[2] })],
];
/** (Dec 4) any update in the Inbox, said the way a phone shows it — the ones above, the app's other updates (a to-do
 *  finished, a daily update, tomorrow's crews…), and anything else: its first words on top, the rest under them */
export function sayNotice(text: string): { title: string; body: string; group?: string; line?: string } {
  const t = String(text || "").trim();
  for (const [re, say] of NOTICE_PUSH) { const m = t.match(re); if (m) return say(m); }
  let m: RegExpMatchArray | null;
  /* (Dec 7) said the way the Inbox says it: "Yaakov completed a to-do", the to-do under it */
  if ((m = t.match(/^Done · (.+?)(?: · “(.+)”)? · ([^·]+)$/))) return { title: `${m[3].trim()} completed a to-do`, body: m[2] ? `${m[1]} · “${m[2]}”` : m[1] };
  /* (Dec 7) a missed day's, sent late: "sent the daily update for Dec 3" */
  if ((m = t.match(/^(.+?) sent ([A-Z][a-z]{2} \d{1,2}’s|\S+’s|the daily) update(?: · (.+))?$/))) {
    const body = (m[3] || "").replace(/ · (\d+) surfaces moved$/, (_x, n) => ` · ${n} ${Number(n) === 1 ? "wall or floor" : "walls and floors"} moved`);
    /* (Dec 8) the day's daily updates: one notification on the phone, a line each ("Leo · 114 Park Place") */
    return { title: `${m[1]} sent the daily update${/^[A-Z][a-z]{2} \d/.test(m[2]) ? ` for ${m[2].replace(/’s$/, "")}` : ""}`, body, group: "daily", line: [m[1], body.split(" · ")[0]].filter(Boolean).join(" · ") };
  }
  if ((m = t.match(/^Crews (.+?), from ([^:]+): (.*)$/))) return { title: `Crews ${m[1]} · from ${m[2].trim()}`, body: m[3] };
  if ((m = t.match(/^Deleted · (.+?) · by (.+)$/))) return { title: `${m[2]} deleted a to-do`, body: m[1] };
  if ((m = t.match(/^(.+?) needs you to pick up (.+)$/))) return { title: `${m[1]} needs you to pick up`, body: m[2] };
  const cut = t.search(/: | · /);
  return cut > 0 ? { title: t.slice(0, cut), body: t.slice(cut + (t[cut] === ":" ? 2 : 3)) } : { title: "Tile OS", body: t };
}
/** (Dec 4) what's in someone's Inbox, the same as the app's: an update for them, or for everyone — never one they did
 *  themselves, never the background (a client added, an import), the books only money; the crews and a client's login
 *  have no Inbox */
const BACKGROUND = / added as a client$| imported from /;
export function inboxHas(n: Notice, person: string, role?: string): boolean {
  if (role === "crew" || role === "client") return false;
  if (n.for && !n.for.includes(person)) return false;
  if (BACKGROUND.test(String(n.text || ""))) return false;
  if (n.by && n.by === person) return false;
  if (role === "accounting" && n.kind !== "money") return false;
  return true;
}
/** when an update was made: its id carries the moment ("nd1764851234567", "nm" + the moment in base 36) — else nothing */
export function bornAt(id: string): number | undefined {
  const dec = String(id || "").match(/(\d{13})/);
  if (dec) return Number(dec[1]);
  const b36 = String(id || "").match(/^[a-z]{1,3}([0-9a-z]{8})$/);
  const v = b36 ? parseInt(b36[1], 36) : NaN;
  return v > 1.6e12 && v < 4.2e12 ? v : undefined;
}
/** every thing for this person at this minute (in their time zone), each with the tag it's sent under once */
export function dueFor(person: string, tasks: Rec<Task>[], meetings: Meeting[], jobName: (id?: string) => string, now: { day: string; min: number }, more: { notices?: Rec<Notice>[]; /** (Dec 27) whether someone has the app on a phone */ reach?: (k: string) => boolean; nameOf?: (k: string) => string; nowMs?: number; /** each one's login (the admin gets the team's late things in the morning) */ roleOf?: (k: string) => string | undefined; /** (Dec 4) work days late before something counts as not being handled (Settings → Company rules; 2) */ line?: number; /** (Dec 4) the reminders turned off (Settings → Automations) */ quiet?: boolean;
  /** (Dec 16) only one part: what's due right now (a to-do at its time, a meeting soon, someone reminding you, an
   *  update), or only the day's short summaries (the morning's, 1 PM's). Both when it isn't said */
  part?: "timed" | "digest" } = {}): PushMessage[] {
  const out: PushMessage[] = [];
  const mine = (t: Task) => t.state === "now" && !t.hold && !t.paused && (t.owner === person || !!t.also?.includes(person));
  const where = (id?: string) => { const n = jobName(id); return n ? ` · ${n}` : ""; };
  const nowMs = more.nowMs ?? Date.now();
  /* (Dec 23, lib/appts) today's things set for a time: the meetings and walkthroughs, the to-dos at a time (not one given
     its time after that time had passed) */
  const appts: Appt[] = [
    ...meetings.map((e) => apptOfEvent(e)),
    ...tasks.map(({ data: t, saved }) => { const day = dueDay(t.due, saved); const time = minOf(t.at); return day && time != null && !setAfter(t, day, time) ? apptOfTask(t, day, time) : null; }),
  ].filter((a): a is Appt => !!a && a.day === now.day);
  const role0 = more.roleOf?.(person);
  const boss = role0 === "owner" || role0 === "pm";
  const openOf = (a: Appt) => (a.kind === "event" ? { t: "event", id: a.id } : { t: "task", id: a.id });
  if (more.part !== "digest") {
  for (const { data: t, saved } of tasks) {
    /* (Dec 8) waiting on someone, back at a time ("in an hour"): then too */
    const back = t.state === "waiting" && !!t.at && !t.hold && !t.paused && (t.owner === person || !!t.also?.includes(person));
    if (!mine(t) && !back) continue;
    const time = minOf(t.at || t.repeatAt);
    const day = back ? dueDay(t.followUp, saved) : dueDay(t.due, saved);
    /* at its time, and not hours later (the check was down): only within two hours */
    if (time == null || day !== now.day || time > now.min || now.min - time > 120 || setAfter(t, day, time)) continue;
    out.push({ title: `${back ? "Check now" : "Due now"} · ${clock(time)}`, body: `${back && t.check ? t.check : t.title}${where(t.jobId)}`, tag: `t:${person}:${t.id}:${day}:${time}`, open: { t: "task", id: t.id, seen: `due:${t.id}:${day}:${time}` } });
  }
  for (const e of meetings) {
    if (e.done || !e.people?.includes(person) || e.date !== now.day) continue;
    /* (Dec 23) a visit: an hour before instead (below) */
    if (apptOfEvent(e)?.site) continue;
    /* 15 minutes before, until it starts */
    if (now.min < e.start - 15 || now.min > e.start) continue;
    out.push({ title: `In ${Math.max(1, e.start - now.min)} min · ${clock(e.start)}`, body: `${e.title}${where(e.jobId)}`, tag: `e:${person}:${e.id}:${e.date}:${e.start}`, open: { t: "event", id: e.id, seen: `soon:${e.id}:${e.date}:${e.start}` } });
  }
  /* (Dec 23, Jacob: "Yaakov was supposed to measure it, and he forgot… the system has to constantly check on things and
     tell him, did you do this already?") anything set for a time (lib/appts): somewhere to go, an hour before; its time
     over and not marked done, "Did it happen?"; nobody answered an hour after that, the admin and whoever set it */
  for (const a of appts) {
    const inIt = a.people.includes(person);
    if (inIt && a.site && now.min >= remindAt(a) && now.min < a.start - 30)
      out.push({ title: `In ${a.start - now.min} min · ${clock(a.start)}`, body: `${a.title}${where(a.jobId)}`, tag: `v:${person}:${apptKey(a)}`, open: openOf(a) });
    if (inIt && now.min >= askAt(a) && now.min - askAt(a) <= 120)
      out.push({ title: `Did it happen? · ${clock(a.start)}`, body: `${a.title}${where(a.jobId)}`, tag: `d:${person}:${apptKey(a)}`, open: { t: "didit", k: apptKey(a) } });
    if (!inIt && (boss || a.by === person) && now.min >= noAnswerAt(a) && now.min - noAnswerAt(a) <= 120) {
      const who = more.nameOf?.(a.people[0]) || "them";
      out.push({ title: `No answer from ${who} · ${clock(a.start)}`, body: `${a.title}${where(a.jobId)}`, tag: `x:${person}:${apptKey(a)}`, open: openOf(a) });
    }
  }
  /* someone reminded you (the admin's Remind): right away, once for each time they tapped it */
  const nudged = new Map<string, Task[]>();
  for (const { data: t } of tasks) {
    const n = t.nudge;
    if (!mine(t) || t.owner !== person || !n || n.by === person) continue;
    const at = parseInt(n.at, 36);
    if (!at || nowMs - at > 30 * 60e3 || at - nowMs > 5 * 60e3) continue;
    nudged.set(`${n.by}:${n.at}`, [...(nudged.get(`${n.by}:${n.at}`) || []), t]);
  }
  for (const [k, ts] of nudged) {
    const by = k.split(":")[0];
    const who = more.nameOf?.(by) || "Someone";
    out.push({ title: `${who} reminded you`, body: ts.length === 1 ? `${ts[0].title}${where(ts[0].jobId)}` : `${ts.length} things · ${ts.slice(0, 2).map((t) => t.title).join(" · ")}${ts.length > 2 ? " · and more" : ""}`, tag: `r:${person}:${k}`, open: ts.length === 1 ? { t: "task", id: ts[0].id } : { t: "late" } });
  }
  /* (Dec 4) everything that lands in their Inbox, right away: what came in the last few minutes (by when it was made —
     an update only marked read or unread later isn't new), once */
  const myRole = more.roleOf?.(person);
  for (const { data: n, at } of more.notices || []) {
    if (!n || !inboxHas(n, person, myRole)) continue;
    const born = bornAt(n.id);
    const when = born ?? (n.unread === false ? undefined : at);
    if (!when || nowMs - when > 20 * 60e3 || when - nowMs > 5 * 60e3) continue;
    /* (Dec 27) a WhatsApp message: only the one it's for (no phone of his on the list: the owner's). Not sorted yet: a
       few minutes more, then everyone's as before */
    if (n.wa && !n.wa.echo && (n.wa.whose ? (more.reach?.(n.wa.whose) === false ? myRole !== "owner" : n.wa.whose !== person) : nowMs - when < 4 * 60e3)) continue;
    out.push({ ...sayNotice(n.text), tag: `n:${person}:${n.id}`, open: n.open?.t ? { ...n.open } : { t: "inbox" } });
  }
  }
  if (more.part === "timed") return out;
  /* (Dec 4) the reminders for what isn't moving — every work day, each once:
       7:30 (until 11)  each person: what's late, and what has no day with nothing done on it since the day before
                        ("still open from before": it needs a day)
                        the admin and whoever watches it: what's not being handled on someone else's list
       1 PM (until 3)   (Dec 16) each person: only what's urgent and not touched yet today */
  const workDay = dow(now.day) >= 1 && dow(now.day) <= 5;
  const line = more.line && more.line > 0 ? more.line : 2;
  /* (Dec 23) the morning: the day's things set for a time, once — what, when, where */
  if (!more.quiet && now.min >= 450 && now.min < 660) {
    const todays = appts.filter((a) => a.people.includes(person) && a.start > now.min).sort((x, y) => x.start - y.start);
    if (todays.length) {
      const one = (a: Appt) => `${clock(a.start)} ${a.title}${where(a.jobId)}`;
      out.push({ title: todays.length === 1 ? `Today at ${clock(todays[0].start)}` : `Today: ${todays.length} things at set times`, body: todays.length === 1 ? `${todays[0].title}${where(todays[0].jobId)}` : todays.slice(0, 3).map(one).join("; ") + (todays.length > 3 ? `; and ${todays.length - 3} more` : ""), tag: `am:${person}:${now.day}`, open: { t: "today" } });
    }
  }
  /* (Dec 23, Jacob: "did you do this already?") 5:30 PM on a work day: what's still open from today (not what has a time:
     that's asked about by itself), once */
  if (workDay && !more.quiet && role0 !== "client" && now.min >= DAY_END && now.min < DAY_END + 120) {
    const left = tasks.filter(({ data: t, saved }) => mine(t) && t.owner === person && !t.step && !t.goOver && minOf(t.at) == null && dueDay(t.due, saved) === now.day).map((x) => x.data);
    if (left.length) {
      const first = `${left[0].title}${where(left[0].jobId)}`;
      out.push({ title: left.length === 1 ? "Did you do it?" : "Did you do these?", body: left.length === 1 ? first : `${left.length} from today · ${first} · and ${left.length - 1} more`, tag: `eod:${person}:${now.day}`, open: { t: "today" } });
    }
  }
  if (workDay && !more.quiet && now.min >= 450 && now.min < 660) {
    /* the oldest first: what's been waiting longest is what matters most. (Dec 16) Theirs first, then the rest of the
       work: it was every to-do in the company, for every person, every minute of the morning */
    const olds = tasks
      .filter(({ data: t }) => mine(t) && t.owner === person && !t.step && !t.goOver)
      .map(({ data: t, saved }) => ({ t, day: dueDay(t.due, saved) || "9999", sat: sittingFor(t, saved, now.day) }))
      .filter(({ day, sat }) => day < now.day || sat >= SITTING)
      .sort((a, b) => a.day.localeCompare(b.day));
    const old = olds.map((x) => x.t);
    /* (Dec 7) one with no day says so: it needs a day */
    const noDay = new Set(olds.filter((x) => x.day === "9999").map((x) => x.t));
    /* not being handled: on someone else's list (one of ours, not an installer or a client), late the company's line
       of work days or more, moved to a later day twice, or with no day and nothing done on it for a week — and not
       checked in on lately. The admin gets all of them; anyone else what they're watching (gave it, asked for it,
       watch it) */
    const role = more.roleOf?.(person);
    const admin = role === "owner" || role === "pm";
    const why = new Map<Task, string>();
    for (const { data: t, saved } of tasks) {
      if (t.state !== "now" || t.hold || t.paused || t.step || t.goOver || !t.owner || t.owner === person || t.also?.includes(person)) continue;
      const r = more.roleOf?.(t.owner);
      if (!r || r === "crew" || r === "client") continue;
      if (!admin && !watchersOf(t).includes(person)) continue;
      if (t.checkIn && workdays(t.checkIn.day, now.day) < line) continue;
      const set = t.lateFrom || dueDay(t.due, saved);
      const late = set ? workdays(set, now.day) : 0;
      const sat = sittingFor(t, saved, now.day);
      /* (Dec 7) no day: the same line as late (2 work days unless it was changed), not a week */
      const w = late >= line ? `${late} work days late` : (t.rolls || 0) >= 2 && set && set <= now.day ? `moved ${t.rolls} times` : sat >= line ? `no day, not touched in ${sat} work days` : "";
      if (w) why.set(t, w);
    }
    const list = [...why.keys()];
    /* (Dec 8) one message in the morning, short — how many of yours are still open from before (late, or needing a
       day) and the oldest one; for the admin and whoever watches, how many on the team aren't being handled and
       whose: "Yaakov 9, Philip 5". Never a long list of what they are: tap it, they're all there */
    if (old.length || list.length) {
      const late = old.length - noDay.size;
      const yours = [late ? `${late} late` : "", noDay.size ? `${noDay.size} ${noDay.size === 1 ? "needs" : "need"} a day` : ""].filter(Boolean).join(", ");
      const one = (t: Task) => `${t.title}${where(t.jobId)}`;
      const per = new Map<string, number>();
      list.forEach((t) => per.set(t.owner, (per.get(t.owner) || 0) + 1));
      const whose = [...per.entries()].sort((a, b) => b[1] - a[1] || (more.nameOf?.(a[0]) || a[0]).localeCompare(more.nameOf?.(b[0]) || b[0]));
      const teamWords = whose.slice(0, 4).map(([k, n]) => `${more.nameOf?.(k) || "Someone"} ${n}`).join(", ") + (whose.length > 4 ? `, and ${whose.length - 4} more people` : "");
      const firstOf = list.length === 1 ? `${more.nameOf?.(list[0].owner) || "Someone"}: ${list[0].title} (${why.get(list[0])})` : "";
      let title: string, body: string;
      if (old.length && list.length) {
        title = `${old.length} still open · ${list.length} not being handled`;
        body = `Yours: ${yours}. The team: ${list.length === 1 ? firstOf : teamWords}.`;
      } else if (old.length) {
        title = old.length === 1 ? "Still open from before" : `${old.length} still open from before`;
        body = old.length === 1 ? `${one(old[0])}${noDay.size ? " · it needs a day" : ""}` : `${yours}. The oldest: ${one(old[0])}`;
      } else {
        title = list.length === 1 ? "Not being handled" : `${list.length} not being handled`;
        body = list.length === 1 ? firstOf : teamWords;
      }
      const open = old.length ? { t: "late" } : list.length === 1 ? { t: "task", id: list[0].id } : admin ? { t: "late" } : { t: "today" };
      out.push({ title, body, tag: `l:${person}:${now.day}`, open });
    }
  }
  if (workDay && !more.quiet && now.min >= 780 && now.min < 900) {
    /* (Dec 16, Jacob: "every day at 1 PM ... like a whole long book. It's not effective") not the day's list again —
       Today has it. Only what's urgent and still not touched today by the one who has it (not one set for a time:
       that has its own "Due now"), by name. Nothing urgent waiting: nothing comes */
    const urgent = tasks
      .map(({ data: t }) => t)
      .filter((t) => mine(t) && !t.step && !!t.urgent && minOf(t.at || t.repeatAt) == null && !touchedOn(t, person, now.day));
    if (urgent.length) {
      const first = `${urgent[0].title}${where(urgent[0].jobId)}`;
      out.push({ title: urgent.length === 1 ? "Urgent, still open" : `${urgent.length} urgent, still open`, body: urgent.length === 1 ? first : `${first} · and ${urgent.length - 1} more`, tag: `m:${person}:${now.day}`, open: urgent.length === 1 ? { t: "task", id: urgent[0].id } : { t: "today" } });
    }
  }
  return out;
}
/** work days after one day up to another (Saturdays and Sundays don't count) — how late something is */
export const workdays = (a: string, b: string) => { if (!a || !b || b <= a) return 0; let n = 0; for (let d = addDays(a, 1); d <= b; d = addDays(d, 1)) if (dow(d) !== 0 && dow(d) !== 6) n++; return n; };
/** (Dec 7) a to-do with no day and nothing done on it since the work day before is "sitting": its person hears it the
 *  next morning (pick a day) — a week was far too long */
const SITTING = 1;
/** everyone watching a to-do — whoever gave it or asked for it too — but not whoever has it */
export const watchersOf = (t: Task) => Array.from(new Set([...(t.followers || []), t.givenBy, t.by].filter((p): p is string => !!p && p !== "system" && p !== t.owner && !t.also?.includes(p) && !t.unwatched?.includes(p))));
/** a to-do with no day: how many work days since anything was done on it (its last line); with a day: 0 */
export function sittingFor(t: Task, saved: string, today: string): number {
  if (t.state !== "now" || dueDay(t.due, saved) || t.urgent) return 0;
  const days = (t.log || []).filter((l) => l.who !== "system" || /^Created/.test(l.text)).map((l) => dueDay(l.date, today)).filter((d): d is string => !!d && d <= today);
  const last = days.sort().pop();
  return last ? workdays(last, today) : 0;
}
/** something done on it that day by whoever has it (not only its words written down for them) */
const touchedOn = (t: Task, person: string, day: string) => (t.log || []).some((l) => l.who === person && dueDay(l.date, day) === day && !/^Created\b/.test(l.text));

/* ---------------- the crew list: at its time, to whoever sends it ---------------- */
type CrewJob = { stage?: string; hold?: unknown; kind?: string; onSite?: { day?: string }; crewPlan?: { day?: string } };
export type CrewRules = { crewAt?: number; autoOff?: string[]; autoWho?: Record<string, string>; /** (Dec 4) work days late before the admin checks in */ checkInDays?: number; /** (Dec 15) each day's crew list as it was sent */ crewSent?: Record<string, CrewSent> };
const DAY_NAME = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** the next work day after this one (Friday, Saturday, Sunday: Monday) */
const nextWorkDay = (iso: string) => { let d = addDays(iso, 1); while (dow(d) === 0 || dow(d) === 6) d = addDays(d, 1); return d; };
/** the next work day's crew list at its time (Settings → Automations → Crew list; 6 PM unless it was changed), while
 *  it isn't sent: to the one it's set for there, else whoever is the site manager. The same as the line on his Today:
 *  every project in progress, sent once each has its people for that day. Not on a Saturday (Friday's is Monday's) */
export function crewDue(person: string, now: { day: string; min: number }, ctx: { rules: CrewRules; jobs: CrewJob[]; roleOf: (k: string) => string | undefined }): PushMessage | null {
  const r = ctx.rules || {};
  if ((r.autoOff || []).includes("crew-morning")) return null;
  const to = r.autoWho?.["crew-morning"];
  if (to ? person !== to : ctx.roleOf(person) !== "site") return null;
  if (dow(now.day) === 6) return null;
  const at = (typeof r.crewAt === "number" ? r.crewAt : 18) * 60;
  /* at its time, and not hours later (the check was down): only within two hours */
  if (now.min < at || now.min - at > 120) return null;
  const day = nextWorkDay(now.day);
  const open = ctx.jobs.filter((j) => j && j.stage === "installation" && !j.hold && j.kind !== "repair");
  if (!open.length || open.every((j) => j.onSite?.day === day || j.crewPlan?.day === day)) return null;
  const whose = day === addDays(now.day, 1) ? "tomorrow’s" : `${DAY_NAME[dow(day)]}’s`;
  return { title: `Due now · ${clock(at)}`, body: `Send ${whose} crew list · ${open.length} ${open.length === 1 ? "project" : "projects"}`, tag: `c:${person}:${day}`, open: { t: "crewreport", day, seen: `crew:${day}` } };
}
/* ---------------- the crew list again, first thing that morning, by itself ---------------- */
const CREW_MAIL_AT = 7 * 60;
const MAIL_RE = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/;
const mails = (l: (string | undefined)[]) => Array.from(new Set(l.map((x) => (x || "").trim().toLowerCase()).filter((x) => MAIL_RE.test(x))));
/** who gets the crew list when nobody was picked: everyone on the team but estimating (the app's crewMailPeople) */
const NOT_TO = ["estimator", "takeoff", "crew", "client"];
type TeamRec = { key: string; email?: string; role?: string; status?: string; first?: string; last?: string };
type Plan = { day?: string; crew?: string; workers?: number; by?: string };
/** the evening's crew list, emailed again at 7 AM on the work day it's for — to the same people, from the same person,
 *  with nobody doing anything (nothing comes up on anyone's Today in the morning). Only when the list for that day was
 *  sent the evening before (one sent that same morning already reached everyone); once. Off when the crew list or its
 *  email is turned off in Settings. The company's day is New York's */
export async function crewMorningMail(tz = "America/New_York"): Promise<{ sent: boolean; why?: string }> {
  const now = localAt(tz);
  if ([0, 6].includes(dow(now.day))) return { sent: false, why: "not a work day" };
  /* at 7, and not hours later (the check was down): only within two hours */
  if (now.min < CREW_MAIL_AT || now.min - CREW_MAIL_AT > 120) return { sent: false, why: "not its time" };
  if (!mailConfigured()) return { sent: false, why: "email isn’t set up" };
  const tag = `crewmail:${now.day}`;
  const { data: was } = await db().from("tileos_push_sent").select("tag").eq("tag", tag).maybeSingle();
  if (was) return { sent: false, why: "already sent" };
  const rules: any = await rulesNow().catch(() => ({}));
  if ((rules.autoOff || []).includes("crew-morning") || rules.crewMail?.off) return { sent: false, why: "turned off" };
  const rows = await records(["jobs", "team", "punch", "crewDays"]);
  /* (Dec 15) each day's list, kept as it was sent (the first day's: in the settings) */
  const days: Record<string, CrewSent> = { ...(rules.crewSent || {}), ...Object.fromEntries(rows.filter((r) => r.collection === "crewDays").map((r) => [r.id, r.data as CrewSent])) };
  let jobs: Record<string, any> = Object.fromEntries(rows.filter((r) => r.collection === "jobs").map((r) => [r.id, r.data]));
  const team: TeamRec[] = rows.filter((r) => r.collection === "team").map((r) => ({ ...(r.data as Omit<TeamRec, "key">), key: String(r.data?.key || r.id) }));
  let punch: any[] = rows.filter((r) => r.collection === "punch").map((r) => r.data);
  let lines: CrewLine[] = [];
  let by = "";
  /* (Dec 15) the list as it was sent for today, kept then: the same lines, in the same order, with his notes, and the
     same touch-ups and holds around them — word for word what went out the evening before */
  const kept = morningCrew(days, now.day);
  if (kept === "sentThisMorning") return { sent: false, why: "today’s went out this morning" };
  if (kept) {
    lines = kept.rows.map((r) => ({ jobId: String(r.jobId), crew: String(r.crew || ""), workers: Number(r.workers) || 0, note: String(r.note || "") }));
    jobs = kept.jobs || {};
    punch = Array.isArray(kept.punch) ? kept.punch : [];
    by = String(kept.by || "");
  } else {
    /* a list sent before they were kept: rebuilt from each project's plan for today — every project that was on it (one
       he added too, whatever it's at) */
    if (Object.values(jobs).some((j: any) => j?.onSite?.day === now.day)) return { sent: false, why: "today’s went out this morning" };
    for (const [id, j] of Object.entries(jobs)) {
      const at: Plan | null = j?.crewPlan?.day === now.day ? j.crewPlan : null;
      if (!at) continue;
      lines.push({ jobId: id, crew: String(at.crew || ""), workers: Number(at.workers) || 0, note: "" });
      by = by || String(at.by || "");
    }
  }
  if (!lines.length) return { sent: false, why: "no list for today" };
  /* a person's name, the way the app says it: from the team (the real people), else the built-in name */
  const builtIn = PEOPLE as Record<string, { name?: string; short?: string } | undefined>;
  const who = (k: string) => {
    const m = team.find((x) => x.key === k);
    const name = m ? [m.first, m.last].filter(Boolean).join(" ").trim() : "";
    return { name: name || builtIn[k]?.name || "", short: (m?.last ? m.first : name.split(" ")[0]) || builtIn[k]?.short || "" };
  };
  /* to the same people as the evening's (Settings → Automations → Crew list) */
  const picked: string[] | undefined = Array.isArray(rules.crewMail?.to) ? rules.crewMail.to : undefined;
  const people = picked || team.filter((m) => m.status !== "off" && !NOT_TO.includes(String(m.role))).map((m) => m.key);
  /* (Dec 8) and any other address added there */
  const to = mails([...people.map((k) => team.find((m) => m.key === k)?.email), ...(Array.isArray(rules.crewMail?.extra) ? rules.crewMail.extra : [])]);
  if (!to.length) return { sent: false, why: "nobody to send it to" };
  /* from the company's address (Settings → Email), else whoever sent the list */
  const mail = rules.email || {};
  const sender = team.find((m) => m.key === by) || team.find((m) => m.role === "site" && m.status !== "off");
  const addr = String(mail.other || sender?.email || "").trim();
  if (!addr) return { sent: false, why: "no address to send it from" };
  const name = who(sender?.key || by).name || "Cobblestone Tile";
  const from = mail.other ? `Cobblestone Tile <${addr}>` : `${name} · Cobblestone Tile <${addr}>`;
  const m = crewMailCompose({ jobs, punch, nameOf: (k) => who(k).name || undefined, shortOf: (k) => who(k).short || undefined, faceOf: (k) => faceColors((PEOPLE as Record<string, { initials?: string; bg?: string; fg?: string } | undefined>)[k]), by: name, site: SUBJECT }, lines, now.day, { morning: true });
  /* kept first: two checks at once never send it twice */
  const { error } = await db().from("tileos_push_sent").insert({ tag });
  if (error) return { sent: false, why: "already being sent" };
  const r = await send({ from, to, cc: mails([...(mail.cc || []), ...(mail.ccOther || [])]).filter((x) => !to.includes(x)), replyTo: [addr], subject: m.subject, html: m.html, text: m.text });
  return r.ok ? { sent: true } : { sent: false, why: r.why };
}

/* ---------------- the daily updates: at 5 PM, for every job still without today's ---------------- */
type Booking = { jobId: string; crew?: string; start: string; end: string; label?: string };
export type DailyJob = CrewJob & { name?: string; dates?: { start?: string } };
const DAILY_AT = 17 * 60;
const MD = MON_NAME;
/** "Oct 20" → its date (last year's when it would be more than a month ahead); a daily update keeps its day as mdOf's */
const isoOfMd = (label: string | undefined, today: string) => {
  const m = (label || "").match(/^([A-Z][a-z]{2}) (\d{1,2})$/);
  if (!m || MD.indexOf(m[1]) < 0) return undefined;
  const y = +today.slice(0, 4);
  const iso = `${y}-${pad(MD.indexOf(m[1]) + 1)}-${pad(+m[2])}`;
  return iso > addDays(today, 31) ? `${y - 1}${iso.slice(4)}` : iso;
};
/** the jobs with a crew working that day, the same as the app's Today: booked that day, or being installed with no
 *  days booked (a work day, once it has started) */
export function workingJobs(day: string, jobs: Record<string, DailyJob>, bookings: Booking[]): string[] {
  const live = (j?: DailyJob) => !!j && j.stage === "installation" && !j.hold;
  const real = bookings.filter((b) => b && b.label !== "Return visit");
  const booked = real.filter((b) => b.start <= day && b.end >= day && live(jobs[b.jobId])).map((b) => b.jobId);
  const have = new Set(booked);
  const workDay = dow(day) !== 0 && dow(day) !== 6;
  const rest = !workDay ? [] : Object.entries(jobs).filter(([id, j]) => {
    if (!live(j) || have.has(id)) return false;
    const last = real.filter((b) => b.jobId === id).sort((a, b) => b.start.localeCompare(a.start))[0];
    if (last && last.start > day) return false;
    const start = last?.start || isoOfMd(j.dates?.start, day);
    return !(!last && start && start > day);
  }).map(([id]) => id);
  return Array.from(new Set([...booked, ...rest]));
}
/** at 5 PM (the time it's on Today), whoever sends the daily updates (the one set in Automations, else the site
 *  manager) gets the jobs still without today's — once. `sent` says which of them have today's already */
export function dailyDueFor(person: string, now: { day: string; min: number }, ctx: { rules: CrewRules; jobs: Record<string, DailyJob>; bookings: Booking[]; roleOf: (k: string) => string | undefined; sent: (jobId: string, md: string) => boolean }): PushMessage | null {
  const r = ctx.rules || {};
  if ((r.autoOff || []).includes("daily-update")) return null;
  const to = r.autoWho?.["daily-update"];
  if (to ? person !== to : ctx.roleOf(person) !== "site") return null;
  if (now.min < DAILY_AT || now.min - DAILY_AT > 120) return null;
  const left = workingJobs(now.day, ctx.jobs, ctx.bookings).filter((id) => !ctx.sent(id, mdOf(now.day)));
  if (!left.length) return null;
  const one = left.length === 1 ? ctx.jobs[left[0]] : undefined;
  return {
    title: `Due now · ${clock(DAILY_AT)}`,
    body: one ? `Send today’s daily update · ${one.name || "the job"}` : `Send today’s daily updates · ${left.length} projects`,
    tag: `du:${person}:${now.day}`,
    open: one ? { t: "daily", jobId: left[0], seen: `daily:${now.day}` } : { t: "dailies", who: person, jobs: left, seen: `daily:${now.day}` },
  };
}

/* ---------------- (Dec 7) what wasn't sent: the morning after ---------------- */
/** the last work day before this one (a Monday: Friday) */
export const prevWorkDay = (iso: string) => { let d = addDays(iso, -1); while (dow(d) === 0 || dow(d) === 6) d = addDays(d, -1); return d; };
/** on a work-day morning (7:30 until 11), once: the last work day's daily updates that weren't sent, and today's crew
 *  list when it wasn't sent last night — to whoever sends them (do it now), and to the admin (it's on his Today, under
 *  them, with Remind). `people`: everyone on the team (whoever's the site manager) */
export function missedFor(person: string, now: { day: string; min: number }, ctx: { rules: CrewRules; jobs: Record<string, DailyJob>; bookings: Booking[]; roleOf: (k: string) => string | undefined; nameOf?: (k: string) => string; sent: (jobId: string, md: string) => boolean; people: string[] }): PushMessage[] {
  if (dow(now.day) === 0 || dow(now.day) === 6 || now.min < 450 || now.min >= 660) return [];
  const r = ctx.rules || {};
  const role = ctx.roleOf(person);
  const off = r.autoOff || [];
  const site = ctx.people.find((k) => ctx.roleOf(k) === "site");
  const dailyBy = r.autoWho?.["daily-update"] || site;
  const crewBy = r.autoWho?.["crew-morning"] || site;
  const prev = prevWorkDay(now.day);
  const missed = off.includes("daily-update") ? [] : workingJobs(prev, ctx.jobs, ctx.bookings).filter((id) => !ctx.sent(id, mdOf(prev)));
  const live = Object.values(ctx.jobs).filter((j) => j && j.stage === "installation" && !j.hold && j.kind !== "repair");
  const crewMissed = !off.includes("crew-morning") && live.length > 0 && !live.every((j) => j.onSite?.day === now.day || j.crewPlan?.day === now.day);
  const names = (ids: string[]) => ids.slice(0, 3).map((id) => ctx.jobs[id]?.name || "a project").join(", ") + (ids.length > 3 ? ` and ${ids.length - 3} more` : "");
  const whose = prev === addDays(now.day, -1) ? "Yesterday’s" : `${DAY_NAME[dow(prev)]}’s`;
  const out: PushMessage[] = [];
  if (person === dailyBy && missed.length) out.push({ title: `${whose} daily ${missed.length === 1 ? "update wasn’t" : "updates weren’t"} sent`, body: `${names(missed)} · send ${missed.length === 1 ? "it" : "them"} now`, tag: `mdu:${person}:${now.day}`, open: { t: "dailies", who: person } });
  if (person === crewBy && crewMissed) out.push({ title: "Today’s crew list wasn’t sent", body: "Send it now, so everyone knows where the crews are", tag: `mcl:${person}:${now.day}`, open: { t: "crewreport", day: now.day } });
  /* the admin: what they didn't send — on his Today under them, with Remind */
  if ((role === "owner" || role === "pm") && (missed.length || crewMissed)) {
    const parts = [
      dailyBy && dailyBy !== person && missed.length ? `${ctx.nameOf?.(dailyBy) || "The site manager"}: ${whose.toLowerCase()} daily ${missed.length === 1 ? "update" : "updates"} (${names(missed)})` : "",
      crewBy && crewBy !== person && crewMissed ? `${ctx.nameOf?.(crewBy) || "The site manager"}: today’s crew list` : "",
    ].filter(Boolean);
    if (parts.length) out.push({ title: "Not sent", body: parts.join(" · "), tag: `mad:${person}:${now.day}`, open: { t: "today" } });
  }
  return out;
}

/** the company's settings: the old whole copy, then each setting saved on its own on top (as the app reads them) */
export async function rulesNow(): Promise<CrewRules> {
  const { data } = await db().from("tileos_records").select("id,data").eq("collection", "rules");
  const rows = (data || []) as { id: string; data: any }[];
  const all = rows.find((r) => r.id === "__all")?.data;
  const o: any = { ...(all && typeof all === "object" && !Array.isArray(all) ? all : {}) };
  for (const r of rows) {
    if (!String(r.id).startsWith("k:")) continue;
    const k = String(r.id).slice(2);
    if (r.data == null) delete o[k]; else o[k] = r.data;
  }
  return o;
}

/* ---------------- the every-minute check ---------------- */
export async function records(collections: string[]): Promise<{ collection: string; id: string; data: any; updated_at: string }[]> {
  const out: any[] = [];
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await db().from("tileos_records").select("collection,id,data,updated_at").in("collection", collections).order("collection").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out.filter((r) => r.data && !Array.isArray(r.data) && !String(r.id).startsWith("__"));
}
/** (Dec 16) one collection's records saved in the last few minutes (a record's time is set by the database each
 *  time it's saved) */
async function recentRecords(collection: string, minutes: number): Promise<{ collection: string; id: string; data: any; updated_at: string }[]> {
  const since = new Date(Date.now() - minutes * 60e3).toISOString();
  const { data, error } = await db().from("tileos_records").select("collection,id,data,updated_at").eq("collection", collection).gte("updated_at", since).order("updated_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return ((data || []) as any[]).filter((r) => r.data && !Array.isArray(r.data) && !String(r.id).startsWith("__"));
}
/** the every-minute check ran just now (kept as one row) — a test notification says whether it's running */
const TICK = "tick";
/** (Dec 16) and got all the way through (sent everything due) */
const TICK_DONE = "tick:done";
export async function lastTick(): Promise<string | null> {
  const { data } = await db().from("tileos_push_sent").select("sent_at").eq("tag", TICK).maybeSingle();
  return (data?.sent_at as string) || null;
}
export async function remindNow(): Promise<{ ok: boolean; sent: number; due: number; devices: number; why?: string; failed?: number }> {
  await db().from("tileos_push_sent").upsert({ tag: TICK, sent_at: new Date().toISOString() }, { onConflict: "tag" }).then(() => undefined, () => undefined);
  const { data: devs, error } = await db().from("tileos_push").select("endpoint, p256dh, auth, user_id, person, tz");
  if (error) return { ok: false, sent: 0, due: 0, devices: 0, why: error.message };
  const devices = (devs || []) as Device[];
  if (!devices.length) return { ok: true, sent: 0, due: 0, devices: 0 };
  const rows = await records(["tasks", "events", "jobs", "team", "bookings"]);
  /* (Dec 16) the Inbox's updates: only the last hour's. Only a new one goes to a phone, and reading every update ever
     made, every minute, was most of the check */
  const noticeRows = await recentRecords("notices", 60).catch((e) => { console.error("remind: updates", e); return [] as typeof rows; });
  const jobs = new Map(rows.filter((r) => r.collection === "jobs").map((r) => [r.id, r.data?.name as string]));
  const jobName = (id?: string) => (id && jobs.get(id)) || "";
  /* a person's first name, the way the app says it ("Jacob reminded you") */
  const team = new Map(rows.filter((r) => r.collection === "team").map((r) => [String(r.data?.key || r.id), String(r.data?.first || r.data?.name || "").trim()]));
  const nameOf = (k: string) => team.get(k) || "";
  /* the crew list: the settings, the projects, who's the site manager */
  const rules = await rulesNow().catch(() => ({}) as CrewRules);
  const jobList = rows.filter((r) => r.collection === "jobs").map((r) => r.data as CrewJob);
  const roles = new Map(rows.filter((r) => r.collection === "team" && r.data?.status !== "off").map((r) => [String(r.data?.key || r.id), String(r.data?.role || "")]));
  const roleOf = (k: string) => roles.get(k);
  /* the daily updates: the jobs and their days on the schedule; a job's updates are read only when it's time */
  const jobMap = Object.fromEntries(rows.filter((r) => r.collection === "jobs").map((r) => [r.id, r.data as DailyJob]));
  const bookings = rows.filter((r) => r.collection === "bookings").map((r) => r.data as Booking);
  const diaryDays = new Map<string, Set<string>>();
  const loadDiary = async (ids: string[]) => {
    const need = ids.filter((id) => !diaryDays.has(id));
    if (!need.length) return;
    const { data } = await db().from("tileos_records").select("id,data").eq("collection", "diary").in("id", need);
    need.forEach((id) => diaryDays.set(id, new Set()));
    ((data || []) as { id: string; data: any }[]).forEach((r) => { if (Array.isArray(r.data)) diaryDays.set(r.id, new Set(r.data.map((e: { date?: string }) => String(e?.date || "")))); });
  };
  const sentFor = (id: string, md: string) => !!diaryDays.get(id)?.has(md);
  const nowMs = Date.now();
  /* (Dec 16) the open to-dos only (what's done never reminds anyone), each with the day it was saved — once for each
     time zone, not once for each person */
  const taskRows = rows.filter((r) => r.collection === "tasks" && r.data?.state !== "done");
  const tasksIn = new Map<string, Rec<Task>[]>();
  const tasksAt = (tz: string) => {
    let l = tasksIn.get(tz);
    if (!l) { l = taskRows.map((r) => ({ data: r.data as Task, saved: localAt(tz, new Date(r.updated_at)).day })); tasksIn.set(tz, l); }
    return l;
  };
  const meetings = rows.filter((r) => r.collection === "events").map((r) => r.data as Meeting);
  const notices = noticeRows.map((r) => ({ data: r.data as Notice, saved: "", at: Date.parse(r.updated_at) }));
  const byPerson = new Map<string, Device[]>();
  devices.forEach((d) => byPerson.set(d.person, [...(byPerson.get(d.person) || []), d]));
  const people = [...byPerson.entries()].map(([person, ds]) => {
    const tz = ds.find((d) => d.tz)?.tz || "America/New_York";
    return { person, ds, tz, now: localAt(tz) };
  });
  let sent = 0, due = 0, failed = 0;
  /** each thing once: kept as sent first (two checks at once never send it twice), then sent */
  const deliver = async (ds: Device[], list: PushMessage[]) => {
    if (!list.length) return;
    const { data: done } = await db().from("tileos_push_sent").select("tag").in("tag", list.map((m) => m.tag));
    const already = new Set((done || []).map((x: { tag: string }) => x.tag));
    for (const m of list.filter((x) => !already.has(x.tag))) {
      due++;
      const { error: e2 } = await db().from("tileos_push_sent").insert({ tag: m.tag });
      if (e2) continue;
      const fails = { n: 0 };
      const n = await sendTo(ds, m, fails);
      sent += n;
      /* (Dec 16) it reached none of their phones, and might a minute from now (the push service was busy): it's tried
         again then, while it's still its time, never lost */
      if (!n && fails.n) await db().from("tileos_push_sent").delete().eq("tag", m.tag).then(() => undefined, () => undefined);
    }
  };
  /* (Dec 16, Yakov's 9 AM reminder never came) first, for everyone: what's due right now — a to-do at its time, a
     meeting soon, someone reminding you, an update, the crew list, the daily updates at 5. Quick, and never held up by
     the morning's summaries (they read every to-do), nor by one person's trouble */
  for (const p of people) {
    try {
      const list = dueFor(p.person, tasksAt(p.tz), meetings, jobName, p.now, { notices, nameOf, nowMs, roleOf, reach: (k) => byPerson.has(k), part: "timed" });
      const crew = crewDue(p.person, p.now, { rules, jobs: jobList, roleOf });
      if (crew) list.push(crew);
      /* (the updates are read only in the 5 PM window, and only the jobs being worked) */
      if (p.now.min >= DAILY_AT && p.now.min - DAILY_AT <= 120) {
        await loadDiary(workingJobs(p.now.day, jobMap, bookings)).catch(() => undefined);
        const daily = dailyDueFor(p.person, p.now, { rules, jobs: jobMap, bookings, roleOf, sent: sentFor });
        if (daily) list.push(daily);
      }
      await deliver(p.ds, list);
    } catch (e) {
      failed++;
      console.error("remind: what's due now, for", p.person, e);
    }
  }
  /* then the day's short summaries: the morning's (what's still open from before, what wasn't sent) and 1 PM's —
     each person on their own */
  for (const p of people) {
    try {
      const list = dueFor(p.person, tasksAt(p.tz), meetings, jobName, p.now, { nameOf, nowMs, roleOf, line: Number(rules.checkInDays) || 2, quiet: (rules.autoOff || []).includes("late"), part: "digest" });
      /* (Dec 7) the morning after: what wasn't sent (the last work day's daily updates, today's crew list) */
      if (p.now.min >= 450 && p.now.min < 660 && dow(p.now.day) >= 1 && dow(p.now.day) <= 5) {
        await loadDiary(workingJobs(prevWorkDay(p.now.day), jobMap, bookings)).catch(() => undefined);
        list.push(...missedFor(p.person, p.now, { rules, jobs: jobMap, bookings, roleOf, nameOf, sent: sentFor, people: [...roles.keys()] }));
      }
      await deliver(p.ds, list);
    } catch (e) {
      failed++;
      console.error("remind: the day's summaries, for", p.person, e);
    }
  }
  /* what was sent more than three days ago isn't needed to know anymore */
  await db().from("tileos_push_sent").delete().lt("sent_at", new Date(Date.now() - 3 * 864e5).toISOString());
  /* (Dec 16) the check got all the way through just now (the first row says it started) */
  await db().from("tileos_push_sent").upsert({ tag: TICK_DONE, sent_at: new Date().toISOString() }, { onConflict: "tag" }).then(() => undefined, () => undefined);
  return { ok: true, sent, due, devices: devices.length, ...(failed ? { failed } : {}) };
}
