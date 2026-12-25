/* (Dec 25, 15:30, Jacob: "How do we send it? What's their options once they get it? They can approve it, reject it, and
 * write a reason why") An installer's PO page, drawn: plain HTML, the same look as his list — no scripts, no
 * server-only code (lib/po.server serves it). What he's paid, what for, where and when — and his answer. Never what
 * the customer pays. */
import { esc } from "./visitpage";

export type PoPage = {
  name: string; id: string; rev: number; job: string; address?: string; start?: string;
  lines: { item: string; qty: string; amount: number }[];
  rooms: { name: string; what: string }[];
  total: number;
  /** his answer: none yet, yes, or no (with why), and the day */
  answer?: { ok: boolean; reason?: string; day?: string };
};
export const NO_REASONS = ["Price too low", "Booked on another job", "Too far", "Something else"];
const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const CSS = `
  :root { color-scheme: light; } * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1ec; color: #23221e; font: 16px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; -webkit-text-size-adjust: 100%; }
  main { max-width: 40rem; margin: 0 auto; padding: 20px 16px 40px; }
  .brand { font-size: 13px; font-weight: 600; color: #7b766b; }
  h1 { margin: 4px 0 14px; font-size: 26px; line-height: 1.2; letter-spacing: -.02em; }
  .top { background: #2c4a3e; color: #fff; border-radius: 16px; padding: 16px; margin: 0 0 14px; }
  .top .job { font-size: 20px; font-weight: 700; }
  .top a, .top .when { display: block; margin-top: 2px; color: #dfe9e3; font-size: 15px; }
  .top .pay { margin-top: 14px; font-size: 13px; color: #dfe9e3; }
  .top .sum { font-size: 34px; font-weight: 700; line-height: 1.1; letter-spacing: -.02em; }
  .card { background: #fff; border: 1px solid #e6e0d6; border-radius: 16px; padding: 14px 16px 4px; margin: 0 0 14px; }
  h2 { margin: 0 0 4px; font-size: 17px; }
  .l { display: flex; gap: 12px; justify-content: space-between; padding: 11px 0; border-top: 1px solid #efeae2; }
  .l:first-of-type { border-top: 0; } .l small { display: block; color: #6f6a60; font-size: 14px; } .l b { white-space: nowrap; font-weight: 600; }
  .btn { display: block; width: 100%; min-height: 52px; border: 0; border-radius: 14px; font: inherit; font-size: 17px; font-weight: 600; cursor: pointer; }
  .yes { background: #2650cf; color: #fff; }
  details { margin-top: 10px; } summary.btn { list-style: none; display: flex; align-items: center; justify-content: center; background: #ebe5da; color: #23221e; } summary::-webkit-details-marker { display: none; }
  details[open] summary { display: none; }
  fieldset { border: 0; margin: 0; padding: 0; } legend { padding: 0; font-size: 17px; font-weight: 600; }
  label.r { display: flex; align-items: center; gap: 12px; min-height: 48px; border-top: 1px solid #efeae2; } label.r:first-of-type { border-top: 0; } input[type=radio] { width: 20px; height: 20px; accent-color: #2650cf; }
  textarea { width: 100%; min-height: 84px; margin: 6px 0 12px; border: 1px solid #d9d2c6; border-radius: 12px; padding: 10px 12px; font: inherit; }
  .no { background: #23221e; color: #fff; margin-bottom: 12px; }
  .said { border-radius: 16px; padding: 14px 16px; margin: 0 0 14px; font-weight: 600; } .said p { margin: 2px 0 0; font-weight: 400; }
  .said.ok { background: #e4f2ea; color: #1d7043; } .said.nay { background: #eeeae3; color: #44413a; } .said.new { background: #fbf2e2; color: #7a4a08; }`;
const shell = (title: string, sub: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex">
<title>${esc(title)}</title><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(sub)}"><style>${CSS}</style></head>
<body><main><div class="brand">Cobblestone</div>${body}</main></body></html>`;

export function renderPO(p: PoPage, o: { changed?: boolean; failed?: boolean } = {}): string {
  const said = p.answer
    ? p.answer.ok
      ? `<div class="said ok">You accepted this PO${p.answer.day ? ` on ${esc(p.answer.day)}` : ""}.<p>The office books your days next. Call if anything changes.</p></div>`
      : `<div class="said nay">You said no${p.answer.day ? ` on ${esc(p.answer.day)}` : ""}.${p.answer.reason ? `<p>${esc(p.answer.reason)}</p>` : ""}<p>The office has your answer.</p></div>`
    : "";
  const ask = p.answer ? "" : `
  <form method="post"><input type="hidden" name="rev" value="${p.rev}"><button class="btn yes" name="answer" value="yes">Accept</button></form>
  <details><summary class="btn">I can’t take it</summary>
    <form method="post" class="card"><input type="hidden" name="rev" value="${p.rev}"><input type="hidden" name="answer" value="no">
      <fieldset><legend>Why not?</legend>${NO_REASONS.map((r) => `<label class="r"><input type="radio" name="reason" value="${esc(r)}" required>${esc(r)}</label>`).join("")}</fieldset>
      <textarea name="note" maxlength="500" aria-label="Tell us more" placeholder="Tell us more. If it’s the price, what would work?"></textarea>
      <button class="btn no">Send my answer</button></form></details>`;
  return shell(`Your PO · ${p.job} · Cobblestone`, `${p.id} · open it to accept`, `
  <h1>Hi ${esc(p.name)}, here is your PO</h1>
  ${o.changed ? `<div class="said new">The office changed this PO. Please look at it again and answer.</div>` : ""}
  ${o.failed ? `<div class="said new">Your answer didn’t go through. Please try again.</div>` : ""}
  ${said}
  <section class="top"><div class="job">${esc(p.job)}</div>${p.address ? `<a href="${esc(mapsTo(p.address))}">${esc(p.address)}</a>` : ""}${p.start ? `<span class="when">Starts ${esc(p.start)}</span>` : ""}
    <div class="pay">Your pay · ${esc(p.id)}${p.rev > 1 ? ` · revision ${p.rev}` : ""}</div><div class="sum">${money(p.total)}</div></section>
  <section class="card"><h2>The work</h2>${p.lines.map((l) => `<div class="l"><span>${esc(l.item)}${l.qty ? `<small>${esc(l.qty)}</small>` : ""}</span><b>${money(l.amount)}</b></div>`).join("")}</section>
  ${p.rooms.length ? `<section class="card"><h2>Where</h2>${p.rooms.map((r) => `<div class="l"><span>${esc(r.name)}<small>${esc(r.what)}</small></span></div>`).join("")}</section>` : ""}
  ${ask}`);
}
export const renderNoPO = (words = "This PO isn’t open anymore. Ask the office for a new link.") => shell("Cobblestone", "", `<p>${esc(words)}</p>`);
