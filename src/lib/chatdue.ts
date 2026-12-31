/* (Dec 29, Jacob: "if Yaakov sends a message… I'm not going to see his message") A phone's alert for what we write each other in a
 * job's chat: to whoever runs the job, its site manager, anyone who wrote in it, and (Dec 30) anyone it calls by name. Not to whoever wrote it, not for one they've
 * opened already, and nothing for what went to the contractor (that's there to see, it isn't asking anyone). More than one from the
 * same job at once: the last of them. No database here (remind.server reads, this decides; tested on its own) */
import type { PushMessage } from "./remind.server";
import { person as nameOfPerson, place } from "./pushwords";

export type ChatRow = { id: string; data: { jobId?: string; who?: string; text?: string; at?: string; to?: unknown[]; deleted?: boolean; media?: { kind?: string }[]; file?: { name?: string } } };
export type ChatFacts = {
  now: number;
  /** what was written in the last half hour */ fresh: ChatRow[];
  /** by job: everyone who has written in it */ wrote: Map<string, Set<string>>;
  /** "job|person": when they last had it open */ opened: Map<string, number>;
  job: (id: string) => { name?: string; pm?: string; site?: string } | undefined;
  nameOf: (key: string) => string;
};
const MIN = 60_000;
/** what it says, in a line */
export const chatWords = (d: ChatRow["data"]): string => {
  const words = String(d.text || "").replace(/\s+/g, " ").trim(), media = d.media || [], vids = media.filter((m) => m.kind === "video").length;
  if (words) return words.length > 160 ? `${words.slice(0, 157).trimEnd()}...` : words;
  return d.file?.name || (!media.length ? "A message" : vids === media.length ? (vids > 1 ? `${vids} videos` : "A video") : vids ? `${media.length} photos and videos` : media.length > 1 ? `${media.length} photos` : "A photo");
};
/** it's to him: "Yakov, can you…", "@Yakov". (Not one that only talks about him) */
export const calls = (words: string | undefined, name: string): boolean => {
  const n = name.trim().split(/\s+/)[0]?.toLowerCase(), t = String(words || "").trim().toLowerCase();
  return !!n && n.length > 1 && (t.split(/[^\p{L}\d@'’]+/u).includes(`@${n}`) || new RegExp(`^(?:(?:hi|hey|hello)\\s+)?${n.replace(/[^\p{L}\d]/gu, "")}\\s*[,:\\-–]`, "u").test(t));
};
/** one that's for this person now: he runs the job, he's its site manager, he wrote in it, or it calls him by name. Not his own, not one
 *  he has seen, not one from half an hour ago */
export function chatFor(person: string, r: ChatRow, f: ChatFacts): boolean {
  const d = r.data, at = Date.parse(d.at || ""), job = d.jobId ? f.job(d.jobId) : undefined;
  if (!job || !d.jobId || d.deleted || d.to?.length || d.who === person || !(f.now - at < 30 * MIN) || f.now - at < 15_000) return false;
  if (![job.pm || "ys", job.site || "yakov"].includes(person) && !f.wrote.get(d.jobId)?.has(person) && !calls(d.text, f.nameOf(person))) return false;
  return (f.opened.get(`${d.jobId}|${person}`) || 0) < at;
}
export function chatDue(person: string, f: ChatFacts): PushMessage[] {
  const last = new Map<string, ChatRow>();
  for (const r of f.fresh) {
    if (!chatFor(person, r, f)) continue;
    const job = r.data.jobId!, was = last.get(job);
    if (!was || Date.parse(was.data.at || "") < Date.parse(r.data.at || "")) last.set(job, r);
  }
  return [...last].map(([jobId, r]) => {
    const line = `${nameOfPerson(f.nameOf(String(r.data.who || ""))) || "Someone"}: ${chatWords(r.data)}`;
    return { title: place(f.job(jobId)?.name) || "A job", body: line, tag: `chat:${r.id}:${person}`, open: { t: "chat", jobId }, group: `chat:${jobId}`, line };
  });
}
