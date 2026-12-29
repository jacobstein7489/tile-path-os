/* (Dec 29, 16:34, Jacob: "they prepped the wrong area… so I sent a video from my phone number on the group… how is this going to
 * work?") A message from a job's chat on a page of its own, for the contractor or the installer it was sent to: the button in his
 * WhatsApp opens it. Whose it is, about which job, the words, the video and the photos, big, each to keep. Cobblestone's green, like
 * a PO's page. Plain HTML, no server-only code here (lib/chat.server serves it) */
import { esc } from "./visitpage";
import { shell } from "./popage";

/** what the app hands over to be sent, and what came of it for each of them */
export type ChatOut = { jobId: string; id: string; job: string; /** who wrote it */ by: string; from: string; words: string; /** photos, a video or a paper with it: the button's words */ see?: string; to: { p: string; name: string }[] };
export type ChatGot = { ok: true; link: string; got: Record<string, { ok: true } | { ok: false; why: string; own?: boolean }> } | { ok: false; why: string };

const str = (x: unknown, n: number) => String(x ?? "").slice(0, n);
export function cleanChatOut(d: any): ChatOut {
  const jobId = str(d?.jobId, 61), id = str(d?.id, 61), to = (Array.isArray(d?.to) ? d.to : []).map((t: any) => ({ p: str(t?.p, 20).replace(/\D/g, "").slice(-10), name: str(t?.name, 80).trim() || "there" })).filter((t: { p: string }) => t.p.length === 10).slice(0, 12);
  if (!/^[\w-]{1,60}$/.test(jobId) || !/^[\w-]{4,60}$/.test(id) || !to.length) throw new Error("Bad message");
  return { jobId, id, to, job: str(d?.job, 80).replace(/\s+/g, " ").trim() || "your job", by: str(d?.by, 24).replace(/[^\w-]/g, ""), from: str(d?.from, 40).replace(/\s+/g, " ").trim() || "The office", words: str(d?.words, 3500).trim(), ...(d?.see ? { see: str(d.see, 20) } : {}) };
}

/** (Dec 29) one number for all of us: the first line of what goes out says which job and who writes. Not again on the next one, when
 *  the same person goes on about the same job */
export function headLine(o: { job?: string; from: string; by?: string; jobId?: string }, last?: { by?: string; jobId?: string; at?: string }, now = Date.now()): string {
  if (last && last.by && last.by === o.by && (last.jobId || "") === (o.jobId || "") && now - Date.parse(last.at || "") < 2 * 3600_000) return "";
  const plain = (x?: string) => (x || "").replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim();
  return `*${[plain(o.job), plain(o.from)].filter(Boolean).join(" · ")}*\n`;
}

export type ChatView = {
  job: string; address?: string; from: string; /** "Tuesday, December 29, 2:14 PM" */ when: string; words: string;
  videos: { url: string; save: string; poster?: string }[]; photos: { url: string; save: string }[]; files: { url: string; name: string }[];
  /** still on the way up from the phone that took them */ coming?: number;
  /** the office's WhatsApp number: where to answer */ office?: string;
};
const CSS = `
  .cm .sayp { font-size: 19px; line-height: 1.5; white-space: pre-line; overflow-wrap: anywhere; }
  .cm .v { background: #1c3028; } .cm .v video { display: block; width: 100%; max-height: 74vh; background: #1c3028; object-fit: contain; } .cm .v p { padding: 30px 18px; text-align: center; color: #b3c9bd; }
  .cm .p img { display: block; width: 100%; background: #ece7df; }
  .cm .keep { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; background: #fff; color: #335a4a; font-weight: 600; text-decoration: none; }
  .cm .f { display: flex; align-items: center; min-height: 56px; padding: 12px 16px; color: #335a4a; font-weight: 600; text-decoration: none; overflow-wrap: anywhere; } .cm .f + .f { border-top: 1px solid #efeae2; }
  .cm .bar a { text-decoration: none; }`;
export function renderChat(v: ChatView): string {
  const what = v.videos.length ? (v.videos.length > 1 ? `${v.videos.length} videos` : "Video") : v.photos.length ? (v.photos.length > 1 ? `${v.photos.length} photos` : "Photo") : "";
  const keep = (url: string, one: string) => `<a class="keep" href="${esc(url)}">Download ${one}</a>`;
  return shell({
    title: `${v.job} · ${v.from}`, sub: v.words.slice(0, 160) || what, cls: "cm", css: CSS,
    head: `<h1>${esc(v.job)}</h1>${v.address && v.address !== v.job ? `<span>${esc(v.address)}</span>` : ""}<span>From ${esc(v.from)}, ${esc(v.when)}</span>`,
    body: [
      v.words ? `<section class="card pad"><p class="sayp">${esc(v.words)}</p></section>` : "",
      ...v.videos.map((x) => `<section class="card v"><video controls playsinline preload="${x.poster ? "none" : "metadata"}"${x.poster ? ` poster="${esc(x.poster)}"` : ""} src="${esc(x.url)}"></video>${keep(x.save, "the video")}</section>`),
      v.coming ? `<section class="card v"><p>${v.coming > 1 ? "The rest is" : "It’s"} still on its way up. This page looks again by itself.</p></section><script>setTimeout(function(){var p=[].some.call(document.querySelectorAll("video"),function(x){return !x.paused});if(!p)location.reload()},15000)</script>` : "",
      ...v.photos.map((x) => `<section class="card p"><a href="${esc(x.url)}"><img src="${esc(x.url)}" alt="" loading="lazy"></a>${keep(x.save, "the photo")}</section>`),
      v.files.length ? `<section class="card">${v.files.map((x) => `<a class="f" href="${esc(x.url)}">${esc(x.name)}</a>`).join("")}</section>` : "",
    ].filter(Boolean).join("\n"),
    ...(v.office ? { bar: `<a class="btn yes" href="https://wa.me/1${esc(v.office)}">Answer on WhatsApp</a>` } : {}),
  });
}
