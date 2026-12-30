/* (Dec 30, 8:11, Jacob: "people are used to communicate from WhatsApp, including Yakov and David. So are we going to make them communicate
 * directly from Tile OS?") No. Whoever is switched on in Settings stays on WhatsApp: what's written on a job, for him, comes to his WhatsApp
 * from the office's number, with the job on top. He answers there (swiping it says which job), and his answer is on the job, for everyone.
 * What one of us writes about a job on WhatsApp goes on to the others the same way. Here: who gets what. No database (lib/wateam.server
 * reads and sends; tested on its own).
 *   - The same people a phone would ring for (lib/chatdue): whoever runs the job, its site manager, whoever wrote in it, whoever it calls
 *     by name. Then his phone doesn't ring for it too.
 *   - Never what went to the contractor, never what only a few may see. */
import { calls, chatFor, type ChatFacts, type ChatRow } from "./chatdue";
import { filesOf, isPic, isVid } from "./wajob";

export type TeamFacts = ChatFacts & { /** switched on, with a phone */ on: { key: string; phone: string }[]; /** "job|person": when he first wrote in it. What was said before that isn't sent to him after the fact */ since?: Map<string, number> };
export type TeamSend = { to: string; phone: string; row: ChatRow };

/** what one of ours wrote to the office's number about a job, as if he wrote it in the job's chat. who: his key */
export function rowOfWa(n: { id: string; jobId?: string; for?: string[]; wa?: any }, who: string): ChatRow | null {
  const w = n.wa || {};
  if (!n.jobId || n.for || w.echo || w.ask || w.pick || w.waiting || w.team || w.type === "reaction" || w.type === "sticker") return null;
  const files = filesOf(w), kinds: string[] = files.length ? files.map((f) => f.type) : (w.media || []).map((m: { type?: string }) => String(m?.type || "")), media = kinds.filter((t) => isPic(t) || isVid(t)).map((t) => ({ kind: isVid(t) ? "video" : "photo" }));
  const voice = /audio|voice/.test(String(w.type || kinds[0] || "")), paper = kinds.some((t) => !isPic(t) && !isVid(t) && !/^audio/.test(t));
  const text = String(w.heard || w.body || "").trim() || (voice ? "A voice note" : "");
  if (!text && !media.length && !paper) return null;
  return { id: n.id, data: { jobId: n.jobId, who, text, at: w.at, ...(media.length ? { media } : {}), ...(paper ? { file: { name: files.find((f) => !isPic(f.type) && !isVid(f.type))?.name || "A file" } } : {}) } };
}
/** everything that goes to someone's WhatsApp now, in the order it was written */
export function teamDue(f: TeamFacts): TeamSend[] {
  const at = (r: ChatRow) => Date.parse(r.data.at || "") || 0, rows = [...f.fresh].sort((a, b) => at(a) - at(b));
  const his = (k: string, r: ChatRow) => { const j = f.job(r.data.jobId!); return [j?.pm || "ys", j?.site || "yakov"].includes(k) || calls(r.data.text, f.nameOf(k)) || at(r) > (f.since?.get(`${r.data.jobId}|${k}`) ?? 0); };
  return f.on.flatMap((p) => rows.filter((r) => chatFor(p.key, r, f) && his(p.key, r)).map((row) => ({ to: p.key, phone: p.phone, row })));
}
/** the button that opens what came with it */
export const seeWhat = (d: ChatRow["data"]): string => { const m = d.media || [], v = m.filter((x) => x.kind === "video").length; return d.file && !m.length ? "Open the file" : !m.length ? "" : v === m.length ? (v > 1 ? "See the videos" : "See the video") : v ? "See them" : m.length > 1 ? "See the photos" : "See the photo"; };
