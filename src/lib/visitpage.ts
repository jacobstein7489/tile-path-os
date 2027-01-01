/* (Dec 9) A site visit's page, and (Dec 27) a day's update sent on to the contractor, drawn: plain HTML, no server-only code here
 * (lib/visit.server serves it). (Dec 31) In Cobblestone's green, like every other page somebody opens from a link: the job, the day, then the
 * video, what got done in words, and the photos */
import type { VisitSnap } from "./visittypes";
import { beyond, esc, mapsTo } from "./esc";
import { renderNoPO, shell } from "./popage";
export { esc };

const CSS = `
  .vz .hd h1 { font-size: 27px; } .vz .hd .in > a { color: #dfe8e2; } .vz .hd .in > a + span { margin-top: 2px; }
  .vd { background: #1c3028; } .vd video { display: block; width: 100%; max-height: 74vh; margin: 0 auto; background: #1c3028; object-fit: contain; } .vd video + video { border-top: 3px solid #fff; } .vd p { padding: 24px 18px; text-align: center; font-size: 15px; color: #b3c9bd; }
  .say { padding: 16px 16px 0; font-size: 18px; line-height: 1.5; overflow-wrap: anywhere; white-space: pre-line; } .say + .say { padding-top: 8px; font-size: 16px; color: #44413a; } .say.z { padding-bottom: 16px; }
  .ph { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 16px; } .ph a { display: block; } .ph img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 12px; background: #ece7df; } .ph > :only-child, .ph > :nth-child(odd):last-child { grid-column: 1 / -1; } .ph > :only-child img, .ph > :nth-child(odd):last-child img { aspect-ratio: 16 / 10; }
  .sec { margin: 26px 4px 10px; font-size: 20px; letter-spacing: -.015em; } .ln { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; padding: 13px 16px; border-top: 1px solid #efeae2; } .ln:first-child { border-top: 0; } .ln span { min-width: 0; overflow-wrap: anywhere; } .ln em { flex: none; font-style: normal; color: #6f6a60; } .ln em.d { font-weight: 600; color: #1f6b45; }
  @media (min-width: 700px) { .say { padding-left: 20px; padding-right: 20px; } .ph { grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 20px; } .ph > :nth-child(odd):last-child { grid-column: auto; } .ph > :nth-child(odd):last-child img { aspect-ratio: 4 / 3; } .ph > :only-child { grid-column: 1 / -1; } .ph > :only-child img { aspect-ratio: 16 / 9; } .ln { padding-left: 20px; padding-right: 20px; } .vd video { max-height: 30rem; } }`;

export function renderVisit(v: VisitSnap, media: { kind: "video" | "photo"; url: string; room?: string }[]): string {
  const videos = media.filter((m) => m.kind === "video"), photos = media.filter((m) => m.kind === "photo"), u = v.update;
  const kind = u && !(v.sent || []).includes("visit") ? "Update" : "Site visit", coming = u ? !!u.video && !videos.length : !videos.length;
  const says = [u?.words, ...(u?.notes || [])].filter((t): t is string => !!t), place = v.address ? beyond(v.job, v.address) : "";
  const film = videos.length ? `<div class="vd">${videos.map((m) => `<video controls playsinline preload="metadata" src="${esc(m.url)}"></video>`).join("")}</div>` : coming ? `<div class="vd"><p>The video is on its way up. Open this again in a little while.</p></div>` : "";
  const words = says.map((t, i) => `<p class="say${i === says.length - 1 && !photos.length ? " z" : ""}">${esc(t)}</p>`).join("");
  const pics = photos.length ? `<div class="ph">${photos.map((m) => `<a href="${esc(m.url)}"><img src="${esc(m.url)}" alt="${esc(m.room || "")}" loading="lazy"></a>`).join("")}</div>` : "";
  return shell({
    title: `${kind}, ${v.job}`, sub: [v.dayWords, videos.length ? (videos.length === 1 ? "Video" : `${videos.length} videos`) : ""].filter(Boolean).join(", "), cls: "vz", css: CSS, tag: kind, ...(photos[0] ? { image: photos[0].url } : {}),
    head: `<h1>${esc(v.job)}</h1>${v.address ? `<a href="${esc(mapsTo(v.address))}">${esc(place || "Open the map")}</a>` : ""}<span>${esc(v.dayWords)}${u?.pct === undefined ? "" : `, ${u.pct}% installed`}</span>`,
    body: `${film || words || pics ? `<section class="card">${film}${words}${pics}</section>` : ""}${
      v.rooms.length ? `<h2 class="sec">Where every room is</h2><section class="card">${v.rooms.map((r) => `<div class="ln"><span>${esc(r.name)}</span><em${r.stage === "Done" ? ` class="d"` : ""}>${esc(r.stage)}</em></div>`).join("")}</section>` : ""}${
      v.waiting.length ? `<h2 class="sec">Waiting for</h2><section class="card">${v.waiting.map((w) => `<div class="ln"><span>${esc(w)}</span></div>`).join("")}</section>` : ""}`,
  });
}
export const renderVisitNone = (words = "This link isn’t right. Ask the office for a new one."): string => renderNoPO(words);
