/* (Dec 9) A site visit's page, drawn: plain HTML, the same calm look as the installer's list — no server-only code here
 * (lib/visit.server serves it) */
import type { VisitSnap } from "./visittypes";

export const esc = (x: unknown) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;

/** the page — the same look as the installer's list: plain, calm, one column on a phone */
export function renderVisit(v: VisitSnap, media: { kind: "video" | "photo"; url: string; room?: string }[]): string {
  const videos = media.filter((m) => m.kind === "video");
  const photos = media.filter((m) => m.kind === "photo");
  const sub = [v.dayWords, v.address ? `<a class="addr" href="${esc(mapsTo(v.address))}">${esc(v.address)}</a>` : ""].filter(Boolean).join(" · ");
  const firstPhoto = photos[0]?.url;
  /* (Dec 27) a day's update: what got done, in words */
  const u = v.update;
  const kind = u && !(v.sent || []).includes("visit") ? "Update" : "Site visit";
  const coming = u ? !!u.video && !videos.length : !videos.length;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${kind} · ${esc(v.job)} · Cobblestone</title>
<meta property="og:title" content="${kind} · ${esc(v.job)}">
<meta property="og:description" content="${esc(v.dayWords)}${videos.length ? ` · ${videos.length} ${videos.length === 1 ? "video" : "videos"}` : ""}">
${firstPhoto ? `<meta property="og:image" content="${esc(firstPhoto)}">` : ""}
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1ec; color: #23221e; font: 16px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; -webkit-text-size-adjust: 100%; }
  main { max-width: 40rem; margin: 0 auto; padding: 20px 16px 40px; }
  .brand { font-size: 13px; font-weight: 600; color: #7b766b; letter-spacing: .01em; }
  h1 { margin: 4px 0 2px; font-size: 26px; line-height: 1.2; letter-spacing: -.02em; }
  .sub { margin: 0 0 18px; color: #6f6a60; font-size: 15px; }
  .addr { color: #2650cf; text-decoration: none; }
  .card { background: #fff; border: 1px solid #e6e0d6; border-radius: 16px; padding: 14px 16px; margin: 0 0 14px; }
  h2 { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: #7b766b; }
  video, .pics img { display: block; width: 100%; border-radius: 12px; background: #ece7df; }
  video + video { margin-top: 10px; }
  .pics { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }
  .pics img { aspect-ratio: 4 / 3; object-fit: cover; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid #efeae2; }
  li:first-child { border-top: 0; }
  .st { color: #6f6a60; white-space: nowrap; }
  .done { color: #1f6b45; font-weight: 600; }
  .wait li { display: block; }
  .none { color: #8b867c; }
  .say { margin: 0; font-size: 18px; line-height: 1.5; }
  .say + .say { margin-top: 8px; font-size: 16px; color: #44413a; }
</style></head>
<body><main>
  <div class="brand">Cobblestone</div>
  <h1>${esc(v.job)}</h1>
  <p class="sub">${kind} · ${sub}${u?.pct === undefined ? "" : ` · ${u.pct}% installed`}</p>
  ${u && (u.words || u.notes?.length) ? `<section class="card">${u.words ? `<p class="say">${esc(u.words)}</p>` : ""}${(u.notes || []).map((n) => `<p class="say">${esc(n)}</p>`).join("")}</section>` : ""}
  ${videos.length ? `<section class="card"><h2>${videos.length === 1 ? "Video" : "Videos"}</h2>${videos.map((m) => `<video controls playsinline preload="metadata" src="${esc(m.url)}"></video>`).join("")}</section>` : coming ? `<section class="card"><p class="none">The video is still on its way up. Open this again in a little while.</p></section>` : ""}
  ${v.rooms.length ? `<section class="card"><h2>Where every room is</h2><ul>${v.rooms.map((r) => `<li><span>${esc(r.name)}</span><span class="st${r.stage === "Done" ? " done" : ""}">${esc(r.stage)}</span></li>`).join("")}</ul></section>` : ""}
  ${v.waiting.length ? `<section class="card wait"><h2>Waiting for</h2><ul>${v.waiting.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></section>` : ""}
  ${photos.length ? `<section class="card"><h2>Photos</h2><div class="pics">${photos.map((m) => `<a href="${esc(m.url)}"><img src="${esc(m.url)}" alt="${esc(m.room || "")}" loading="lazy"></a>`).join("")}</div></section>` : ""}
</main></body></html>`;
}
export function renderVisitNone(words = "This link isn’t a visit anymore. Ask the office for a new one."): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Cobblestone</title>
<style>body{margin:0;background:#f4f1ec;color:#23221e;font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif}main{max-width:40rem;margin:0 auto;padding:28px 16px}.brand{font-size:13px;font-weight:600;color:#7b766b}p{background:#fff;border:1px solid #e6e0d6;border-radius:16px;padding:18px 16px;color:#6f6a60}</style></head>
<body><main><div class="brand">Cobblestone</div><p>${esc(words)}</p></main></body></html>`;
}

