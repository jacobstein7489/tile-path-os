/* (Dec 29, Jacob: "if Yaakov sends a message… I'm not going to see his message") A phone's alert for what we write each other in a
 * job's chat: to whoever runs the job, its site manager, and anyone who wrote in it. Not to whoever wrote it, not for one they've
 * opened already, and nothing for what went to the contractor (that's there to see, it isn't asking anyone). More than one from the
 * same job at once: the last of them. No database here (remind.server reads, this decides; tested on its own) */
import type { PushMessage } from "./remind.server";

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
export function chatDue(person: string, f: ChatFacts): PushMessage[] {
  const last = new Map<string, ChatRow>();
  for (const r of f.fresh) {
    const d = r.data, at = Date.parse(d.at || ""), job = d.jobId ? f.job(d.jobId) : undefined;
    if (!job || !d.jobId || d.deleted || d.to?.length || d.who === person || !(f.now - at < 30 * MIN) || f.now - at < 15_000) continue;
    if (![job.pm || "ys", job.site || "yakov"].includes(person) && !f.wrote.get(d.jobId)?.has(person)) continue;
    if ((f.opened.get(`${d.jobId}|${person}`) || 0) >= at) continue;
    const was = last.get(d.jobId);
    if (!was || Date.parse(was.data.at || "") < at) last.set(d.jobId, r);
  }
  return [...last].map(([jobId, r]) => {
    const line = `${f.nameOf(String(r.data.who || "")) || "Someone"}: ${chatWords(r.data)}`;
    return { title: f.job(jobId)?.name || "A job", body: line, tag: `chat:${r.id}:${person}`, open: { t: "chat", jobId }, group: `chat:${jobId}`, line };
  });
}
