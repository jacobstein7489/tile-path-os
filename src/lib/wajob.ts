/* (Dec 26, Jacob: "[A contractor’s man] is the manager for two of our jobs. How's it going to know which job it is for?… every time
 * someone sends a video, it should be part of the collection") which project a WhatsApp message is about, worked out from
 * who sent it and what was said. No store and no server here, so the office's app and the server decide the same way
 * (and it's tested on its own). In order:
 *   1. it says so: the message, its caption or its voice note names the project
 *      (Dec 30) or it answers one of our messages (he swiped it): that one's project
 *   2. they were just talking about one (the messages right before or after it)
 *   3. they're only on one open project — an installer: the one the crew list has him on that day
 *   4. (Dec 29) words with no project in them: what the two of us were last talking about, up to three hours ago (an "ok" or a
 *      thumbs up: up to three days). Never for a photo or a video: those are put in a project
 *   5. it can't tell: the projects it may be, the likeliest first, for someone to pick */

export type WaJob = { id: string; name: string; address?: string; stage?: string; clientId?: string; crew?: string; site?: string; contacts?: { name?: string; role?: string; phone?: string }[]; /** the last day someone of ours went by, and who */ visit?: { day: string; by: string } };
export type WaClient = { id?: string; name?: string; phone?: string; contacts?: { name?: string; phone?: string }[] };
export type WaPerson = { key: string; first?: string; last?: string; role?: string; phone?: string; more?: { kind?: string; value?: string }[] };
export type WaWords = { type?: string; body?: string; heard?: string; from: string; at?: string; echo?: boolean; media?: unknown[]; /** how its project was known ("hand": someone picked it) */ how?: string; /** (Dec 30) he swiped a message and answered it: that one's id. sid, fid: what this one is called, at Telnyx and at WhatsApp */ re?: string; sid?: string; fid?: string };
export type WaMsg = { id: string; jobId?: string; wa: WaWords };
export type WaData = { jobs: Record<string, WaJob>; clients: Record<string, WaClient>; team: WaPerson[]; /** the crew list, by day */ crewDays?: Record<string, { rows?: { jobId: string; crew: string; workers: number }[] } | undefined> };
export type Guess = { job?: string; how?: "said" | "only" | "near" | "talk" | "hand" | "reply"; /** the ones it may be, the likeliest first */ among: string[] };

const ten = (p?: string) => String(p || "").replace(/\D/g, "").slice(-10);
const DONE = ["complete", "lost"];
const RANK: Record<string, number> = { installation: 0, punch: 1, scheduled: 2, ready: 3, verification: 4, setup: 5, awarded: 6, closeout: 8 };
const byStage = (d: WaData) => (a: string, b: string) => (RANK[d.jobs[a]?.stage || ""] ?? 7) - (RANK[d.jobs[b]?.stage || ""] ?? 7) || d.jobs[a].name.localeCompare(d.jobs[b].name);

/** who a number is: their name, our own person's key, and the open projects they're on */
export function whoIs(d: WaData, phone?: string): { name?: string; key?: string; role?: string; jobs: string[] } {
  const n = ten(phone);
  if (!n) return { jobs: [] };
  const has = (x?: string) => ten(x) === n;
  const open = Object.values(d.jobs).filter((j) => !DONE.includes(j.stage || ""));
  const out = new Set<string>();
  let name: string | undefined;
  const m = d.team.find((x) => has(x.phone) || (x.more || []).some((r) => r.kind === "phone" && has(r.value)));
  if (m) {
    name = [m.first, m.last].filter(Boolean).join(" ") || undefined;
    /* an installer: the projects he's on. Someone from the office can be on any of them */
    if (m.role === "crew") open.filter((j) => j.crew === m.key).forEach((j) => out.add(j.id));
    return { name, key: m.key, role: m.role, jobs: [...out].sort(byStage(d)) };
  }
  for (const j of open) { const c = (j.contacts || []).find((x) => has(x.phone)); if (c) { out.add(j.id); name ||= c.name; } }
  for (const [id, c] of Object.entries(d.clients)) {
    const k = (c.contacts || []).find((x) => has(x.phone));
    if (!k && !has(c.phone)) continue;
    name ||= k?.name || c.name;
    /* named on some of its projects already: those are his. Else all of this client's */
    if (!out.size) open.filter((j) => j.clientId === (c.id || id)).forEach((j) => out.add(j.id));
  }
  return { name, jobs: [...out].sort(byStage(d)) };
}

/* words that say nothing about which project it is */
const COMMON = new Set("street st avenue ave av place pl road rd court ct lane ln drive dr boulevard blvd terrace ter way circle cir highway hwy unit apt apartment floor fl lot house home building bldg phase the and new job project north south east west nj ny pa brooklyn lakewood jackson toms river howell".split(" "));
/** a word as it's heard or typed: "Canon" is "Cannon" */
const soft = (w: string) => w.replace(/(.)\1+/g, "$1");
const words = (t: string) => String(t || "").toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(Boolean);
/** how much of a project's name is said: its number, and its own words. 0: not named */
function said(text: Set<string>, j: WaJob, mine: boolean): number {
  const name = words(j.name), addr = words((j.address || "").split(",")[0]);
  const all = Array.from(new Set([...name, ...addr]));
  const own = all.filter((w) => !COMMON.has(w) && !/^\d+$/.test(w) && w.length >= 3);
  const num = all.filter((w) => /^\d+[a-z]?$/.test(w));
  const hits = own.filter((w) => text.has(soft(w))).length;
  const nums = num.filter((w) => text.has(w)).length;
  const plain = all.filter((w) => COMMON.has(w) && w.length >= 4 && text.has(soft(w))).length;
  /* its number with one of its words, or all of its own words */
  if (nums && (hits || plain)) return 10 + hits * 2 + plain;
  /* "park" by itself says little, unless it's one of theirs */
  if (hits && (mine || hits + plain >= 2 || (hits === own.length && own.some((w) => w.length >= 6)))) return hits * 2 + plain;
  return 0;
}
/** the project(s) named in these words: one, or the few that fit the same */
export function jobsSaid(d: WaData, text: string, theirs: string[]): string[] {
  const t = new Set(words(text).map((w) => (/^\d/.test(w) ? w : soft(w))));
  if (!t.size) return [];
  const best = (ids: string[], mine: boolean) => {
    const s = ids.map((id) => ({ id, n: said(t, d.jobs[id], mine) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    return s.filter((x) => x.n === s[0].n).map((x) => x.id);
  };
  const own = best(theirs, true);
  const any = best(Object.values(d.jobs).filter((j) => !DONE.includes(j.stage || "")).map((j) => j.id), false);
  /* one of theirs, unless another project is named outright (its number too) */
  return own.length ? own : any;
}
const wordsOf = (w: WaWords) => [w.body, w.heard].filter(Boolean).join(" ").trim();
const NEAR = 20 * 60_000;
/** the day it is over here at that moment ("2026-12-26") */
export const dayHere = (at?: string) => { const t = Date.parse(at || ""); return isNaN(t) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(t); };
/** our own people's: an installer's on the crew list that day; for someone from the office (or the site manager), the ones
 *  he went by that day, then every one with a crew on it */
function thatDay(d: WaData, key: string | undefined, role: string | undefined, at?: string): string[] {
  const day = dayHere(at);
  if (!key || !day) return [];
  const rows = (d.crewDays?.[day]?.rows || []).filter((r) => r.workers > 0);
  const ids = role === "crew" ? rows.filter((r) => r.crew === key).map((r) => r.jobId)
    : [...Object.values(d.jobs).filter((j) => j.visit?.day === day && j.visit.by === key).map((j) => j.id), ...rows.map((r) => r.jobId)];
  return Array.from(new Set(ids)).filter((id) => d.jobs[id]);
}

/** which project a message is about. `chat`: everything with the same number */
export function guessJob(d: WaData, msg: WaMsg, chat: WaMsg[]): Guess {
  if (msg.jobId && d.jobs[msg.jobId]) return { job: msg.jobId, how: "hand", among: [msg.jobId] };
  const { jobs: theirs, key, role } = whoIs(d, msg.wa.from);
  const here = jobsSaid(d, wordsOf(msg.wa), theirs);
  if (here.length === 1) return { job: here[0], how: "said", among: here };
  const re = msg.wa.re, asked = re ? chat.find((m) => m.id !== msg.id && !!m.jobId && !!d.jobs[m.jobId] && (m.wa.sid === re || m.wa.fid === re)) : undefined;
  if (asked) return { job: asked.jobId, how: "reply", among: [asked.jobId!] };
  /* the messages around it: one that names a project, or whose project is known */
  const t0 = Date.parse(msg.wa.at || "");
  const around = chat
    .filter((m) => m.id !== msg.id)
    .map((m) => ({ m, gap: Math.abs(Date.parse(m.wa.at || "") - t0) }))
    .filter((x) => x.gap <= NEAR)
    .sort((a, b) => a.gap - b.gap);
  const among = here.length ? here : theirs;
  for (const { m } of around) {
    const j = m.jobId && m.wa.how !== "only" && d.jobs[m.jobId] ? [m.jobId] : jobsSaid(d, wordsOf(m.wa), theirs);
    if (j.length === 1 && (!here.length || here.includes(j[0]))) return { job: j[0], how: "near", among: j };
  }
  const today = thatDay(d, key, role, msg.wa.at);
  if (!here.length && role === "crew" && today.length === 1) return { job: today[0], how: "only", among: today };
  if (!here.length && theirs.length === 1) return { job: theirs[0], how: "only", among: theirs };
  /* the ones they talk about most lately come first */
  const talk = new Map<string, number>();
  chat.forEach((m) => { if (m.jobId) talk.set(m.jobId, Math.max(talk.get(m.jobId) || 0, Date.parse(m.wa.at || "") || 0)); });
  const more = [...talk.keys()].filter((id) => d.jobs[id] && !DONE.includes(d.jobs[id].stage || "") && !among.includes(id)).sort((a, b) => talk.get(b)! - talk.get(a)!);
  const first = here.length ? [] : today;
  return { among: Array.from(new Set([...first, ...[...among].sort((a, b) => (talk.get(b) || 0) - (talk.get(a) || 0)), ...more])).slice(0, 9) };
}

/** an answer that says nothing by itself: it's about whatever was said before it, and nobody is asked about it */
export const SMALL = /^(?:(?:ok(?:ay)?|k|thanks?(?: you)?(?: so much)?|thank you|thx|ty|got it|sure|yes+|yep|yeah|no|nope|no problem|np|great|perfect|good|cool|nice|done|will do|on it|copy|sounds good|[\p{Extended_Pictographic}\u200d\ufe0f])[\s!.,]*)+$/iu;
const TALK = 3 * 3600_000, LONG = 3 * 864e5;
/** a photo, a video or a paper came with it (here already, or on its way) */
export const withFiles = (w: WaWords & { files?: WaFile[]; kept?: string[] }): boolean => (w.media || []).some((m) => !/^(audio|voice|sticker)/i.test(String((m as { type?: string })?.type || ""))) && !/^(audio|voice|sticker)$/i.test(w.type || "");
/** (Dec 29, 16:34, Jacob: "what's going to be our source of truth") which job's chat a message goes in: the job it's surely about, or
 *  the one that was being talked about */
export function guessTalk(d: WaData, msg: WaMsg, chat: WaMsg[]): Guess {
  const g = guessJob(d, msg, chat);
  if (g.job || withFiles(msg.wa) || jobsSaid(d, wordsOf(msg.wa), whoIs(d, msg.wa.from).jobs).length > 1) return g;
  const t0 = Date.parse(msg.wa.at || ""), small = SMALL.test(wordsOf(msg.wa));
  const before = chat.filter((m) => m.id !== msg.id).map((m) => ({ m, gap: t0 - Date.parse(m.wa.at || "") })).filter((x) => x.gap >= 0 && x.gap <= (small ? LONG : TALK)).sort((a, b) => a.gap - b.gap);
  const last = before.find((x) => x.m.jobId && d.jobs[x.m.jobId]);
  return last ? { job: last.m.jobId, how: "talk", among: [last.m.jobId!] } : g;
}

/* ---------------- a message's files ---------------- */
export type WaFile = { i: number; path: string; type: string; size?: number; name?: string };
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "video/mp4": "mp4", "video/3gpp": "3gp", "video/quicktime": "mov", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "m4a", "audio/amr": "amr", "application/pdf": "pdf", "application/msword": "doc", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/vnd.ms-excel": "xls", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx", "text/plain": "txt" };
export const extOf = (type: string, name?: string) => EXT[type] || /\.([a-z0-9]{2,5})$/i.exec(name || "")?.[1]?.toLowerCase() || "bin";
const TYPE: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([t, e]) => [e, t]).reverse());
/** a message's kept files (a message from before: only where they are, so the kind is read from the name) */
export function filesOf(wa: { files?: WaFile[]; kept?: string[]; media?: { type?: string; name?: string }[] }): WaFile[] {
  if (wa.files?.length) return wa.files;
  return (wa.kept || []).map((path, i) => ({ i, path, type: TYPE[/\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() || ""] || wa.media?.[i]?.type || "application/octet-stream" }));
}
export const isPic = (t: string) => /^image\//i.test(t);
export const isVid = (t: string) => /^video\//i.test(t);
/** what goes in a project: photos, videos and papers. Not a voice note, not a sticker */
export const forProject = (f: WaFile, kind?: string) => kind !== "sticker" && !/^audio\//i.test(f.type);
/** what they are, in a word or two: "video", "4 photos", "3 photos and videos", "file" */
export function filesSaid(all: WaFile[]): string {
  const vids = all.filter((f) => isVid(f.type)).length, pics = all.filter((f) => isPic(f.type)).length, n = all.length;
  const one = vids + pics < n ? "file" : vids === n ? "video" : pics === n ? "photo" : "";
  return n === 1 ? one : one ? `${n} ${one}s` : `${n} photos and videos`;
}
/** the line in the project's history: "4 photos · Sam on WhatsApp" */
export const histLine = (files: WaFile[], from: string) => { const w = filesSaid(files); return `${w.charAt(0).toUpperCase()}${w.slice(1)} · ${from}`; };
/** who a message is from, on its files in the project: "Sam on WhatsApp"; one of ours: "Sent on WhatsApp" */
export const fromWords = (wa: { echo?: boolean; name?: string }, name?: string) => (wa.echo ? "Sent on WhatsApp" : `${name || wa.name || "Someone"} on WhatsApp`);
/** the record a project keeps for one of them: the same id whoever makes it, so it's never there twice */
export function fileRec(msg: { id: string; at: string }, f: WaFile, o: { jobId: string; /** one of ours ('' : someone from outside) */ by: string; from: string }) {
  const n = isVid(f.type) ? "Video" : isPic(f.type) ? "Photo" : "File";
  return {
    id: `${msg.id}.${f.i}`, jobId: o.jobId, name: f.name || `${n} ${msg.at}.${extOf(f.type, f.path)}`, size: f.size || 0, type: f.type,
    kind: (isPic(f.type) || isVid(f.type) ? "photo" : "other") as "photo" | "other", path: f.path, by: o.by, at: msg.at, from: o.from,
  };
}
