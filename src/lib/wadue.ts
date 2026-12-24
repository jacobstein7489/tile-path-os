/* (Dec 24) WhatsApp's automatic messages: what's due to go right now, worked out from the company's records — no
 * sending here (lib/waauto.server sends), so it's tested on its own (.work/sp/win50/wadue.test.ts) */
import { remindAt, askAt, DAY_END, type Appt } from "@/tileos/lib/appts";
import { inSentenceTitle, blank, type WaAuto } from "./waforms";

const FIELD = ["crew", "site"];
const NIGHT_FROM = 18 * 60 + 30, NIGHT_TO = 21 * 60;
const PHOTOS_FROM = 15 * 60 + 30, PHOTOS_TO = 18 * 60;
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
const nextDay = (iso: string) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const clock = (min: number) => `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, "0")} ${min >= 720 ? "PM" : "AM"}`;

export type Person = { key: string; first: string; phone: string; role: string };
export type Out = { tag: string; to: string; form: string; params: string[] };

/** what's due to go right now — worked out from the company's records (no sending here: tested on its own) */
export function waDue(now: { day: string; min: number }, on: WaAuto, d: {
  people: Person[]; jobs: Record<string, { name?: string; address?: string }>;
  crewDays: Record<string, { rows?: { jobId: string; crew: string; workers: number }[] }>;
  appts: Appt[];
}): Out[] {
  const out: Out[] = [];
  const who = new Map(d.people.filter((p) => p.phone && FIELD.includes(p.role)).map((p) => [p.key, p]));
  const job = (id?: string) => (id && d.jobs[id]) || undefined;
  const work = (iso: string) => dow(iso) >= 1 && dow(iso) <= 5;
  /* the night before: the next day's crew list, once it's sent */
  if (on.night && now.min >= NIGHT_FROM && now.min < NIGHT_TO) {
    const day = nextDay(now.day);
    if (work(day)) for (const r of d.crewDays[day]?.rows || []) {
      const p = who.get(r.crew), j = job(r.jobId);
      if (!p || !j || !(r.workers > 0)) continue;
      out.push({ tag: `wa:night:${day}:${r.crew}:${r.jobId}`, to: p.phone, form: "night", params: [p.first, blank(j.name || ""), blank(j.address || j.name || "", 80)] });
    }
  }
  /* photos: today's crew list */
  if (on.photos && work(now.day) && now.min >= PHOTOS_FROM && now.min < PHOTOS_TO) {
    for (const r of d.crewDays[now.day]?.rows || []) {
      const p = who.get(r.crew), j = job(r.jobId);
      if (!p || !j || !(r.workers > 0)) continue;
      out.push({ tag: `wa:photos:${now.day}:${r.crew}:${r.jobId}`, to: p.phone, form: "photos", params: [p.first, blank(j.name || "")] });
    }
  }
  /* a reminder before; did it happen */
  for (const a of d.appts) {
    if (a.day !== now.day) continue;
    const where = blank(job(a.jobId)?.name || "", 60);
    for (const k of a.people) {
      const p = who.get(k);
      if (!p) continue;
      const at = remindAt(a);
      if (on.remind && now.min >= at && now.min < a.start) out.push({ tag: `wa:remind:${a.kind}:${a.id}:${a.day}:${a.start}:${k}`, to: p.phone, form: "remind", params: [p.first, inSentenceTitle(a.title), where || "the office", `today at ${clock(a.start)}`] });
      if (on.happened && now.min >= askAt(a) && now.min < Math.max(DAY_END, askAt(a) + 60)) out.push({ tag: `wa:happened:${a.kind}:${a.id}:${a.day}:${a.start}:${k}`, to: p.phone, form: "happened", params: [p.first, inSentenceTitle(a.title), where || "the office"] });
    }
  }
  return out;
}
