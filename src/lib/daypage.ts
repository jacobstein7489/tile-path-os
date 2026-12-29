/* (Dec 29, 11:14 and 11:17, Jacob: "I want to send at the end of the day all the jobs I visited… I want to send the raw video for
 * the update, so David can watch the video") The page a day's link opens: every job he was at that day, one after the other. The
 * whole video first, then a room at a time: its picture and what he said about it, what's done and what isn't. Cobblestone's
 * green with the list of the jobs on it, the same as the page a PO opens. Plain HTML; served by visit.server, shown before it goes
 * by sendday */
import { esc } from "./visitpage";
import { shell } from "./popage";

export type DayJob = {
  id: string; name: string; address?: string; /** how much of it is installed */ pct?: number;
  /** a room at a time, what he said about it */ rooms: { room: string; say: string; pics: string[] }[];
  /** what moved, in words (nothing was said room by room) */ words?: string; notes: string[]; issues: string[];
  videos: { url: string; /** its first picture */ poster?: string }[]; /** one is still on its way up from the phone */ coming?: boolean;
  photos: string[];
};
export type DayView = { /** "Tuesday, December 29" */ day: string; from: string; jobs: DayJob[] };

const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const CSS = `
  .dy { background: #f4f1ec; } .dy .hd h1 { margin-top: 20px; } .dy .toc { margin: 16px -8px -8px; padding: 0; list-style: none; }
  .toc a { display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 6px 8px; border-top: 1px solid rgba(255,255,255,.13); color: #f3f0e8; font-weight: 600; text-decoration: none; overflow-wrap: anywhere; } .toc li:first-child a { border-top: 0; }
  .toc span { flex: 1; min-width: 0; } .toc small { flex: none; font-size: 14px; font-weight: 400; color: #b3c9bd; font-variant-numeric: tabular-nums; }
  .j { scroll-margin-top: 14px; margin: 0 0 16px; background: #fff; border: 1px solid #e6e0d6; border-radius: 20px; overflow: hidden; }
  .jt { padding: 16px 18px 14px; } .jt h2 { font-size: 21px; line-height: 1.25; letter-spacing: -.01em; overflow-wrap: anywhere; } .jt a { display: inline-block; margin-top: 2px; font-size: 15px; color: #6f6a60; text-decoration: none; }
  .pc { display: flex; align-items: center; gap: 12px; margin-top: 10px; font-size: 15px; font-weight: 600; color: #335a4a; font-variant-numeric: tabular-nums; } .pc i { flex: 1; height: 6px; border-radius: 3px; background: #e9e4db; overflow: hidden; } .pc i u { display: block; height: 100%; background: #3f6b58; }
  .vd { background: #1c3028; } .vd video { display: block; width: 100%; max-height: 74vh; margin: 0 auto; background: #1c3028; object-fit: contain; } .vd video + video { border-top: 3px solid #fff; } .vd p { padding: 26px 18px; text-align: center; font-size: 15px; color: #b3c9bd; }
  .rm { display: flex; align-items: flex-start; gap: 14px; padding: 13px 18px; border-top: 1px solid #efeae2; } .rm img, .rm em { flex: none; width: 66px; height: 66px; border-radius: 12px; object-fit: cover; background: #ece7df; } .rm em { display: none; }
  .rm div { flex: 1; min-width: 0; overflow-wrap: anywhere; } .rm b { display: block; } .rm p { margin-top: 1px; color: #44413a; }
  .w { padding: 13px 18px; border-top: 1px solid #efeae2; color: #44413a; white-space: pre-line; } .w.is { color: #b23a2e; font-weight: 600; } .jt + .w, .jt + .rm { border-top: 1px solid #efeae2; }
  .ph { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 6px; padding: 4px 18px 18px; } .ph img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 12px; background: #ece7df; }
  @media (min-width: 900px) {
    .dy { display: grid; grid-template-columns: 23rem minmax(0, 1fr); align-items: start; }
    .dy .hd { position: sticky; top: 0; height: 100vh; overflow-y: auto; } .dy .in { padding: 30px 28px; } .dy .hd h1 { font-size: 25px; } .dy .hd > svg { right: auto; left: -110px; bottom: -80px; height: 330px; }
    .dy main { width: 100%; max-width: 50rem; margin: 0; padding: 30px 34px 60px; } .j { margin-bottom: 22px; } .vd video { max-height: 30rem; } .rm img { width: 84px; height: 84px; } }`;

/** how many, under its name in the list: "2 videos" */
const has = (j: DayJob) => (j.videos.length ? (j.videos.length > 1 ? `${j.videos.length} videos` : "Video") : j.coming ? "Video" : "");
export function renderDay(v: DayView): string {
  const n = v.jobs.length, count = `${n} ${n === 1 ? "job" : "jobs"}`;
  const job = (j: DayJob) => {
    const pct = typeof j.pct === "number" ? Math.max(0, Math.min(100, Math.round(j.pct))) : undefined;
    return `<section class="j" id="j-${esc(j.id)}"><div class="jt"><h2>${esc(j.name)}</h2>${j.address && j.address !== j.name ? `<a href="${esc(mapsTo(j.address))}">${esc(j.address)}</a>` : ""}${pct === undefined ? "" : `<div class="pc"><i><u style="width:${pct}%"></u></i>${pct}%</div>`}</div>
${j.videos.length ? `<div class="vd">${j.videos.map((x) => `<video controls playsinline preload="${x.poster ? "none" : "metadata"}"${x.poster ? ` poster="${esc(x.poster)}"` : ""} src="${esc(x.url)}"></video>`).join("")}</div>` : j.coming ? `<div class="vd"><p>The video is on its way up. Open this again in a few minutes.</p></div>` : ""}
${j.rooms.map((r) => `<div class="rm">${r.pics[0] ? `<a href="${esc(r.pics[0])}"><img src="${esc(r.pics[0])}" alt="${esc(r.room)}" loading="lazy"></a>` : ""}<div><b>${esc(r.room)}</b><p>${esc(r.say)}</p></div></div>`).join("")}
${j.words ? `<p class="w">${esc(j.words)}</p>` : ""}${j.notes.map((x) => `<p class="w">${esc(x)}</p>`).join("")}${j.issues.map((x) => `<p class="w is">${esc(x)}</p>`).join("")}
${j.photos.length ? `<div class="ph"${j.rooms.length || j.words || j.notes.length || j.issues.length ? "" : ` style="padding-top:18px"`}>${j.photos.map((u) => `<a href="${esc(u)}"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join("")}</div>` : ""}</section>`;
  };
  return shell({
    title: `${v.day} · ${count}`, sub: v.jobs.map((j) => j.name).join(", ").slice(0, 180), cls: "dy", css: CSS,
    head: `<h1>${esc(v.day)}</h1><span>${count}, from ${esc(v.from)}</span>${n > 1 ? `<ul class="toc">${v.jobs.map((j) => `<li><a href="#j-${esc(j.id)}"><span>${esc(j.name)}</span><small>${has(j)}</small></a></li>`).join("")}</ul>` : ""}`,
    body: v.jobs.map(job).join("\n") || `<section class="j"><p class="w" style="border:0">Nothing was put in for this day.</p></section>`,
  });
}
