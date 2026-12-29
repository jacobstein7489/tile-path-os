/* (Dec 8, Dec 10) An installer's list page — the one his WhatsApp link opens (lib/list.server) — drawn here, the same
 * for the server (the page itself) and the app (Dec 10: "I want to see what it's going to look like on his end": the
 * office sees his page before sending it). Plain words and pictures, no scripts: each job, what's still open on it,
 * the touch-ups' photos and videos, and Done on each */
export type ListMedia = { kind: "photo" | "video"; url: string };
export type ListItem = { kind: "room" | "touch" | "todo"; text: string; where?: string; when?: string; late?: boolean; media: ListMedia[]; /** a touch-up: its id (Done) */ id?: string; /** done: he said so (to be checked), or checked */ done?: "his" | "checked"; /** he can take his Done back */ undo?: boolean };
export type ListJob = { name: string; address?: string; finish?: string; items: ListItem[] };
export const esc = (x: unknown) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
export const cap = (x: string) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);

/** the page, in words and pictures — the same look as Tile OS: plain, calm, one column on a phone */
export function renderList(o: { name: string; jobs: ListJob[]; day?: string }): string {
  const all = o.jobs.flatMap((j) => j.items);
  const left = all.filter((i) => !i.done).length;
  const media = all.flatMap((i) => i.media);
  const firstPhoto = media.find((m) => m.kind === "photo")?.url;
  const busy = o.jobs.filter((j) => j.items.some((i) => !i.done)).length;
  const sub = !all.length ? "Nothing open right now. Thank you!" : left ? `${left} to do on ${busy} ${busy === 1 ? "job" : "jobs"}${o.day ? ` · ${o.day}` : ""}` : "All done. Thank you! The office checks them next.";
  const photos = (i: ListItem) => (i.media.length ? `<div class="media">${i.media.map((m) => m.kind === "video"
    ? `<video controls playsinline preload="metadata" src="${esc(m.url)}"></video>`
    : `<a href="${esc(m.url)}"><img src="${esc(m.url)}" alt="" loading="lazy"></a>`).join("")}</div>` : "");
  const meta = (i: ListItem) => {
    const bits = [i.where ? esc(i.where) : "", i.when ? `<span class="${i.late ? "late" : ""}">${esc(i.when)}</span>` : ""].filter(Boolean);
    return bits.length ? `<div class="meta">${bits.join(" · ")}</div>` : "";
  };
  const item = (i: ListItem) => {
    if (i.kind !== "touch" || !i.id) return `<li class="plain"><div class="what">${esc(i.text)}</div>${meta(i)}</li>`;
    const id = esc(i.id);
    return `<li class="item${i.done ? " done" : ""}" id="i-${id}">
          <div class="row">
            <div class="txt"><div class="what">${esc(i.text)}</div>${meta(i)}</div>
            ${i.done
              ? `<div class="ok"><span class="tick" aria-hidden="true">&#10003;</span>${i.done === "checked" ? "Checked" : ""}</div>`
              : `<form method="post"><input type="hidden" name="done" value="${id}"><button type="submit" class="btn">Done</button></form>`}
          </div>
          ${photos(i)}
          ${i.done === "his" && i.undo ? `<form method="post" class="undo"><input type="hidden" name="undo" value="${id}"><button type="submit">Not done yet? Take it back</button></form>` : ""}
        </li>`;
  };
  const part = (label: string, items: ListItem[], many: boolean) => (items.length ? `${many ? `<h3>${esc(label)}</h3>` : ""}<ul>${items.map(item).join("")}</ul>` : "");
  /* (Dec 28) what's done leaves the list: "2 done" at the job's end, a tap opens it — never crossed out */
  const jobs = o.jobs.map((j) => {
    const open = j.items.filter((i) => !i.done), fin = j.items.filter((i) => i.done);
    const rooms = open.filter((i) => i.kind === "room");
    const touch = open.filter((i) => i.kind === "touch");
    const todo = open.filter((i) => i.kind === "todo");
    const many = [rooms, touch, todo].filter((x) => x.length).length > 1;
    return `
    <section class="job">
      <h2>${esc(j.name)}</h2>
      ${j.address || j.finish ? `<div class="sub2">${j.address ? `<a class="addr" href="${esc(mapsTo(j.address))}">${esc(j.address)}</a>` : ""}${j.address && j.finish ? " · " : ""}${j.finish ? `Finish by ${esc(j.finish)}` : ""}</div>` : ""}
      ${part("Still to install", rooms, many)}${part("Touch-ups", touch, many)}${part("To do", todo, many)}
      ${fin.length ? `<details class="fold"><summary><span class="tick" aria-hidden="true">&#10003;</span><span>${fin.length} done</span></summary><ul>${fin.map(item).join("")}</ul></details>` : ""}
    </section>`;
  }).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(o.name)}’s list · Cobblestone</title>
<meta property="og:title" content="${esc(o.name)}’s list · Cobblestone">
<meta property="og:description" content="${esc(sub)}${media.length ? " · photos and videos" : ""}">
${firstPhoto ? `<meta property="og:image" content="${esc(firstPhoto)}">` : ""}
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1ec; color: #23221e; font: 16px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; -webkit-text-size-adjust: 100%; }
  main { max-width: 40rem; margin: 0 auto; padding: 20px 16px 40px; }
  .brand { font-size: 13px; font-weight: 600; color: #7b766b; letter-spacing: .01em; }
  h1 { margin: 4px 0 2px; font-size: 26px; line-height: 1.2; letter-spacing: -.02em; }
  .sub { margin: 0 0 18px; color: #6f6a60; font-size: 15px; }
  .job { background: #fff; border: 1px solid #e6e0d6; border-radius: 16px; padding: 14px 16px 8px; margin: 0 0 14px; }
  h2 { margin: 0; font-size: 18px; letter-spacing: -.01em; }
  .sub2 { margin: 2px 0 4px; color: #6f6a60; font-size: 14px; }
  .addr { color: #2650cf; text-decoration: none; }
  h3 { margin: 12px 0 0; font-size: 13px; font-weight: 600; color: #7b766b; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 11px 0; border-top: 1px solid #efeae2; }
  h2 + ul li:first-child, .sub2 + ul li:first-child, h3 + ul li:first-child { border-top: 0; }
  .row { display: flex; align-items: flex-start; gap: 12px; }
  .txt { min-width: 0; flex: 1; }
  .what { font-size: 16px; }
  .meta { color: #6f6a60; font-size: 14px; }
  .late { color: #c2410c; font-weight: 600; white-space: nowrap; }
  .plain .what { color: #3a3833; }
  .btn { appearance: none; border: 0; border-radius: 10px; background: #2650cf; color: #fff; font-family: inherit; font-size: 15px; font-weight: 600; line-height: 1; padding: 11px 18px; min-height: 42px; cursor: pointer; }
  .btn:active { background: #1f43ad; }
  .done .what { color: #57534a; }
  .fold { border-top: 1px solid #efeae2; }
  .sub2 + .fold, h2 + .fold { border-top: 0; }
  .fold summary { display: flex; align-items: center; gap: 8px; min-height: 46px; color: #6f6a60; font-size: 15px; cursor: pointer; list-style: none; }
  .fold summary::-webkit-details-marker { display: none; }
  .fold summary::after { content: ""; width: 7px; height: 7px; margin-left: auto; margin-right: 4px; border-right: 2px solid #a8a296; border-bottom: 2px solid #a8a296; transform: rotate(45deg) translate(-2px, -2px); }
  .fold[open] summary::after { transform: rotate(-135deg) translate(-2px, -2px); }
  .fold .tick { width: 18px; height: 18px; font-size: 11px; }
  .ok { display: inline-flex; align-items: center; gap: 6px; color: #1f6b45; font-weight: 600; font-size: 15px; white-space: nowrap; padding-top: 1px; }
  .tick { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 999px; background: #2c8a5b; color: #fff; font-size: 13px; }
  .undo { margin-top: 6px; }
  .undo button { appearance: none; border: 0; background: none; padding: 4px 0; color: #2650cf; font-family: inherit; font-size: 14px; font-weight: 500; line-height: 1.2; cursor: pointer; }
  .media { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; margin-top: 8px; }
  .media img, .media video { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 10px; background: #ece7df; }
  .media a { display: block; }
  .foot { margin: 6px 2px 0; color: #8b867c; font-size: 13px; }
</style></head>
<body><main>
  <div class="brand">Cobblestone</div>
  <h1>${esc(o.name)}’s list</h1>
  <p class="sub">${esc(sub)}</p>
  ${all.length ? jobs : ""}
  ${all.some((i) => i.kind === "touch") ? `<p class="foot">Tap Done when one is finished. The office sees it right away.</p>` : ""}
</main></body></html>`;
}

