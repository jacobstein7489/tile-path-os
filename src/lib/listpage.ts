/* (Dec 8, Dec 10) An installer's own page, the one his WhatsApp link opens (lib/list.server), drawn here the same for the server and for the
 * office's look at it ("I want to see what it's going to look like on his end"). Plain words and pictures, no scripts.
 * (Dec 31, 16:57, Jacob: "I want to know if the vendor and the GC's portal is worked out") it's his page for everything, in Cobblestone's green: a PO that
 * waits for his yes, each of his jobs with what's left for him there and Done on each, what's coming up. His bill is beside it (lib/billpage):
 * two tabs, whichever link he has. What's on it: tileos/lib/hiswork */
import { esc, mapsTo } from "./esc";
import { hisTabs, shell, type HisPages } from "./popage";
import { dayOn, type HisFix, type HisJob, type HisWork } from "@/tileos/lib/hiswork";
export type ListMedia = { kind: "photo" | "video"; url: string };
export type WorkPage = { name: string; work: HisWork; /** a file of a touch-up: its link, for a week */ media: (id: string) => ListMedia | undefined; /** his PO's page */ po: (id: string) => string | undefined; tabs?: HisPages };

const CSS = `
  .wk .hd h1 { font-size: 27px; } .wk .hd p { margin-top: 6px; font-size: 16px; line-height: 1.4; color: #c5d6cc; }
  .jb { margin: 0 0 16px; border: 1px solid #e3ddd2; border-radius: 18px; overflow: hidden; background: #fff; }
  .jh { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 15px 16px 14px; } .jh h2 { min-width: 0; font-size: 19px; line-height: 1.3; letter-spacing: -.015em; overflow-wrap: anywhere; } .jh h2 a { display: block; margin-top: 2px; font-size: 15px; font-weight: 400; letter-spacing: 0; color: #335a4a; text-decoration: none; }
  .jh em { flex: none; margin-top: 3px; font-style: normal; font-size: 15px; color: #6f6a60; } .jh em.on { margin-top: 0; padding: 4px 12px; border-radius: 10px; background: #e1efe6; font-size: 14px; font-weight: 600; color: #1f6b45; } .jh em.hl { margin-top: 0; padding: 4px 12px; border-radius: 10px; background: #ebe5da; font-size: 14px; font-weight: 600; color: #57534a; }
  .bd { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 42px; padding: 4px 16px; background: #e8f0eb; color: #243d33; font-weight: 600; } .bd span + span { font-weight: 400; color: #55756a; font-variant-numeric: tabular-nums; }
  .t { padding: 13px 16px; border-top: 1px solid #efeae2; } .bd + .t { border-top: 0; } .t .r { display: flex; align-items: center; gap: 14px; } .t .r > div { flex: 1; min-width: 0; font-weight: 500; overflow-wrap: anywhere; } .t small { display: block; margin-top: 1px; font-size: 15px; font-weight: 400; line-height: 1.4; color: #6f6a60; } .t .late { color: #b4501b; font-weight: 600; } .t form { flex: none; }
  .dn { display: inline-flex; align-items: center; gap: 7px; min-height: 44px; padding: 0 17px 0 13px; border: 0; border-radius: 13px; background: #ebe5da; color: #23221e; font: inherit; font-weight: 600; cursor: pointer; } .dn svg { width: 17px; height: 17px; color: #3f6b58; } .dn:active { background: #ded6c7; }
  .mm { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 8px; margin-top: 11px; } .mm a { display: block; } .mm img, .mm video { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 12px; background: #ece7df; } .mm > :only-child { grid-column: 1 / -1; } .mm > :only-child img, .mm > video:only-child { aspect-ratio: 16 / 10; }
  .fo { border-top: 1px solid #ece7dd; } .fo > summary { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 6px 18px 6px 16px; list-style: none; font-weight: 500; cursor: pointer; -webkit-tap-highlight-color: transparent; } .fo > summary::-webkit-details-marker { display: none; } .fo > summary span { flex: 1; min-width: 0; } .fo > summary small { font-size: 15px; font-weight: 400; color: #6f6a60; }
  .fo > summary::after { content: ""; flex: none; width: 8px; height: 8px; margin-top: -4px; border: solid #86a898; border-width: 0 2.2px 2.2px 0; transform: rotate(45deg); } .fo[open] > summary::after { transform: rotate(225deg); margin-top: 4px; } .fo > summary svg { width: 18px; height: 18px; color: #3f8f64; }
  .fo .t .ok { flex: none; font-size: 15px; font-weight: 500; color: #1f6b45; } .fo .t button { min-height: 40px; padding: 0 0 0 10px; border: 0; background: none; font: inherit; font-size: 15px; font-weight: 600; color: #335a4a; cursor: pointer; } .fo .t .p { flex: none; font-size: 15px; color: #6f6a60; font-variant-numeric: tabular-nums; }
  .go { display: flex; align-items: center; justify-content: center; min-height: 50px; border-top: 1px solid #ece7dd; font-weight: 600; color: #335a4a; text-decoration: none; } .go + .go { border-top-color: #efeae2; }
  .nw { display: flex; align-items: center; gap: 14px; padding: 15px 16px; } .nw > span { flex: 1; min-width: 0; font-size: 15px; color: #6f6a60; } .nw b { display: block; font-size: 18px; letter-spacing: -.01em; color: #23221e; overflow-wrap: anywhere; } .nw .btn { flex: none; width: auto; min-height: 48px; padding: 0 22px; text-decoration: none; }
  .sec { margin: 26px 4px 10px; font-size: 20px; letter-spacing: -.015em; }
  .cu { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 62px; padding: 10px 16px; border-top: 1px solid #efeae2; text-decoration: none; } .cu:first-child { border-top: 0; } .cu b { display: block; overflow-wrap: anywhere; } .cu > span:first-child { min-width: 0; font-size: 15px; color: #6f6a60; } .cu b { font-size: 16px; color: #23221e; } .cu em { flex: none; font-style: normal; font-size: 15px; color: #6f6a60; } .cu em.d { font-weight: 600; color: #23221e; }
  .none { padding: 22px 18px; color: #6f6a60; } .ft1 { margin: 2px 6px 0; font-size: 15px; line-height: 1.4; color: #6f6a60; }
  @media (min-width: 700px) { .jh, .bd, .t, .cu, .nw, .fo > summary { padding-left: 20px; padding-right: 20px; } }`;
const TICK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>`;
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export function renderList(p: WorkPage): string {
  const w = p.work, busy = w.jobs.filter((j) => j.fix.length), first = w.jobs.flatMap((j) => j.fix.flatMap((f) => f.media)).map(p.media).find((m) => m?.kind === "photo");
  const pics = (f: HisFix) => { const l = f.media.map(p.media).filter((m): m is ListMedia => !!m?.url); return l.length ? `<div class="mm">${l.map((m) => (m.kind === "video" ? `<video controls playsinline preload="metadata" src="${esc(m.url)}"></video>` : `<a href="${esc(m.url)}"><img src="${esc(m.url)}" alt="" loading="lazy"></a>`)).join("")}</div>` : ""; };
  const facts = (x: { where?: string; when?: string; late?: boolean }) => { const l = [x.where ? esc(x.where) : "", x.when ? (x.late ? `<span class="late">${esc(x.when)}</span>` : esc(x.when)) : ""].filter(Boolean); return l.length ? `<small>${l.join(" · ")}</small>` : ""; };
  const ask = (k: "done" | "undo", id: string, words: string, cls = "") => `<form method="post"><input type="hidden" name="${k}" value="${esc(id)}"><button type="submit"${cls ? ` class="${cls}"` : ""}>${words}</button></form>`;
  const band = (label: string, n: number) => `<div class="bd"><span>${label}</span><span>${n}</span></div>`;
  const job = (j: HisJob) => {
    const at = j.stand === "now" ? `<em class="on">Now</em>` : j.stand === "hold" ? `<em class="hl">On hold</em>` : j.start ? `<em>${j.back ? "Back" : "Starts"} ${esc(dayOn(j.start))}</em>` : "";
    return `<section class="jb"><div class="jh"><h2>${esc(j.name)}${j.address ? `<a href="${esc(mapsTo(j.address))}">${esc(j.place || "Open the map")}</a>` : ""}</h2>${at}</div>${
      j.fix.length ? band("To fix", j.fix.length) + j.fix.map((f) => `<div class="t" id="i-${esc(f.id)}"><div class="r"><div>${esc(f.text)}${facts(f)}</div>${ask("done", f.id, `${TICK}Done`, "dn")}</div>${pics(f)}</div>`).join("") : ""}${
      j.todo.length ? band("To do", j.todo.length) + j.todo.map((t) => `<div class="t"><div class="r"><div>${esc(t.text)}${facts(t)}</div></div></div>`).join("") : ""}${
      j.rooms.length ? `<details class="fo" open><summary><span>Still to install</span><small>${many(j.rooms.length, "room")}</small></summary>${j.rooms.map((r) => `<div class="t"><div class="r"><div>${esc(r.name)}<small>${esc(r.what)}</small></div>${r.pct > 0 ? `<span class="p">${r.pct}% done</span>` : ""}</div></div>`).join("")}</details>` : ""}${
      j.done.length ? `<details class="fo"><summary>${TICK}<span>${j.done.length} done</span></summary>${j.done.map((f) => `<div class="t" id="i-${esc(f.id)}"><div class="r"><div>${esc(f.text)}${facts(f)}</div>${f.done === "checked" ? `<span class="ok">Checked</span>` : f.undo ? ask("undo", f.id, "Take it back") : ""}</div></div>`).join("")}</details>` : ""}${
      j.pos.map((id) => { const l = p.po(id); return l ? `<a class="go" href="${esc(l)}">${j.pos.length > 1 ? esc(id) : "See your PO"}</a>` : ""; }).join("")}</section>`;
  };
  const soon = w.soon.length ? `<h2 class="sec">Coming up</h2><section class="card">${w.soon.map((j) => { const l = (j.pos[0] && p.po(j.pos[0])) || (j.address ? mapsTo(j.address) : ""), in1 = `<span><b>${esc(j.name)}</b>${j.place ? esc(j.place) : ""}</span><em${j.start ? ` class="d"` : ""}>${j.stand === "hold" ? "On hold" : j.start ? esc(dayOn(j.start)) : "No date yet"}</em>`; return l ? `<a class="cu" href="${esc(l)}">${in1}</a>` : `<div class="cu">${in1}</div>`; }).join("")}</section>` : "";
  const wait = w.wait.map((x) => { const l = p.po(x.po); return `<section class="card nw"><span>New PO for you<b>${esc(x.job)}</b></span>${l ? `<a class="btn yes" href="${esc(l)}">Open it</a>` : ""}</section>`; }).join("");
  const words = w.left ? `${many(w.left, "thing")} to fix${busy.length > 1 ? ` on ${many(busy.length, "job")}` : busy[0] ? ` at ${busy[0].name}` : ""}.` : w.jobs.some((j) => j.todo.length || j.rooms.length) ? "Here’s what’s left for you." : w.jobs.some((j) => j.done.length) ? "All done. Thank you! The office checks it next." : "Nothing to fix right now. Thank you!";
  return shell({
    title: "Your work · Cobblestone", sub: words, cls: "wk", css: CSS, ...(first ? { image: first.url } : {}), head: `<h1>Hi ${esc(p.name)}</h1><p>${esc(words)}</p>${hisTabs("work", p.tabs, w.left)}`,
    body: `${wait}${w.jobs.map(job).join("")}${w.left ? `<p class="ft1">Tap Done when one is finished. The office sees it right away.</p>` : ""}${soon}${!wait && !w.jobs.length && !soon ? `<section class="card none">Nothing here right now. Your jobs show up here once you accept their PO.</section>` : ""}`,
  });
}
