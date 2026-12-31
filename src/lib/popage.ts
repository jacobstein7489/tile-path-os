/* (Dec 25, 15:30, Jacob: "How do we send it? What's their options once they get it? They can approve it, reject it, and
 * write a reason why") The pages a PO's link opens, drawn: plain HTML, no server-only code (lib/po.server and
 * lib/pocheck.server serve them). His own PO, and "can you do this job?" (the one someone approves first: lib/checkpage).
 * What he's paid, what for, where and when. Never what the customer pays, on an installer's.
 * (Dec 28, 19:19, Jacob: "It should be very simple with a nice link, easy, user-friendly") the job and how much on
 * Cobblestone's green, the work area by area (tap one to open it), one button at the bottom */
import { areaParts, byFloor, underFloor } from "./estheads";
import { memoAll, pieces } from "./memo";
import { esc } from "./visitpage";
import { cash, stampOf, sumOf, unitOf, type Line } from "./poline";
import { noPriceYet } from "./unpaid";

export type PoPage = {
  name: string; id: string; rev: number; job: string; address?: string; start?: string;
  lines: { item: string; qty: string; amount: number; room?: string; floor?: string; note?: string; about?: string; free?: boolean }[];
  rooms: { name: string; what: string }[];
  total: number;
  /** his answer: none yet, yes, or no (with why), and the day */
  answer?: { ok: boolean; reason?: string; day?: string };
};
export const NO_REASONS = ["Price too low", "Booked on another job", "Too far", "Something else"];
const money = cash;
const SITE = "https://cobblestone.lovable.app";
const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const STONE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="198 9 125 131" fill="currentColor" aria-hidden="true"><path d="M 315.71 104.36 C 298.01 125.29 274.81 132.26 258.24 134.10 C 241.67 135.93 220.05 132.62 210.89 123.11 C 201.74 113.60 203.57 106.46 206.18 95.99 C 208.80 85.53 210.02 83.69 212.55 69.74 C 215.08 55.79 218.48 39.22 230.69 25.97 C 238.55 17.43 250.73 12.51 262.23 15.71 C 270.70 18.06 276.91 24.25 283.25 29.99 C 291.23 37.20 298.96 44.79 306.21 52.74 C 312.66 59.75 318.63 68.57 316.49 78.55 C 314.14 88.67 304.02 95.82 287.63 102.79 C 280.82 105.69 273.67 108.14 266.34 109.28 C 261.34 110.05 256.03 110.41 251.57 107.66 C 243.47 102.67 241.81 92.90 241.24 84.13 C 240.28 69.39 243.07 56.84 248.65 49.16 C 254.23 41.49 266.90 37.43 273.50 55.42 C 268.60 47.44 263.56 44.50 257.48 49.73 C 251.40 54.96 248 68.83 246.36 81.25 C 245.78 85.69 245.72 90.24 246.43 94.67 C 246.97 98.00 247.82 102.49 250.69 104.61 C 256.65 109.02 267.17 103.81 272.59 100.94 C 283.91 94.94 302.85 85.62 300.61 70.27 C 299.31 61.37 293.90 53.67 288.56 46.70 C 282.97 39.40 277.57 31.67 271.21 25.01 C 265.66 19.19 255 13.96 243.62 20.89 C 232.23 27.82 225.04 42.41 222.88 56.92 C 220.73 71.44 219.22 93.29 224.98 105.58 C 230.73 117.88 240.67 124.61 255.45 125.59 C 270.23 126.58 281.42 123.05 293.91 117.94 C 306.40 112.84 315.71 104.36 315.71 104.36 "/></svg>`;
const CSS = `
  :root { color-scheme: light; } * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1ec; color: #23221e; font: 16px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; -webkit-text-size-adjust: 100%; -webkit-font-smoothing: antialiased; }
  main { max-width: 40rem; margin: 0 auto; padding: 16px 16px 40px; } main.has { padding-bottom: 132px; }
  h1, h2, p { margin: 0; } a { color: inherit; } b { font-weight: 600; }
  .hd { position: relative; overflow: hidden; background: #2c4a3e; color: #fbfaf7; border-radius: 0 0 24px 24px; }
  .hd > svg { position: absolute; right: -58px; bottom: -64px; height: 290px; opacity: .06; }
  .in { position: relative; max-width: 40rem; margin: 0 auto; padding: calc(18px + env(safe-area-inset-top)) 20px 24px; }
  .logo { display: flex; align-items: center; gap: 9px; font-size: 16px; font-weight: 600; color: #dfe8e2; } .logo svg { height: 24px; }
  .hd h1 { margin-top: 22px; font-size: 25px; line-height: 1.2; letter-spacing: -.02em; overflow-wrap: anywhere; } .hd h1 + a, .hd h1 + span { margin-top: 5px; }
  .hd .in > a, .hd .in > span { display: block; color: #b3c9bd; font-size: 15px; text-decoration: none; overflow-wrap: anywhere; }
  .pay { margin-top: 20px; font-size: 15px; color: #dfe8e2; } .sum { font-size: 40px; font-weight: 700; line-height: 1.12; letter-spacing: -.025em; font-variant-numeric: tabular-nums; } .share { margin-top: 4px; font-size: 15px; color: #b3c9bd; }
  .card { background: #fff; border: 1px solid #e6e0d6; border-radius: 18px; margin: 0 0 14px; overflow: hidden; } .pad { padding: 16px; }
  .hi { margin: 4px 4px 14px; font-size: 17px; line-height: 1.4; } .hint { margin: 0 4px 12px; font-size: 15px; color: #6f6a60; }
  .a { border-top: 1px solid #ece7dd; } .a:first-child { border-top: 0; }
  .fl { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; margin: 0; padding: 22px 16px 9px; border-top: 1px solid #ece7dd; font-size: 18px; font-weight: 700; letter-spacing: -.01em; color: #2c4a3e; overflow-wrap: anywhere; } .fl span + span { font-size: 16px; letter-spacing: 0; white-space: nowrap; font-variant-numeric: tabular-nums; } div:first-child > .fl { border-top: 0; padding-top: 16px; } .fl + .a { border-top: 1px solid #bfd2c8; }
  .a > summary { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 11px 16px; cursor: pointer; list-style: none; -webkit-tap-highlight-color: transparent; } .a > summary::-webkit-details-marker { display: none; }
  .a > summary > span { flex: 1; min-width: 0; font-weight: 600; overflow-wrap: anywhere; } .a > summary small { display: block; font-size: 14px; font-weight: 400; color: #6f6a60; } .a > summary > b { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .a > summary::after { content: ""; flex: none; width: 8px; height: 8px; margin: -4px 3px 0 2px; border: solid #86a898; border-width: 0 2.2px 2.2px 0; transform: rotate(45deg); transition: transform .15s; } .a[open] > summary::after { transform: rotate(225deg); margin-top: 4px; }
  .a[open] > summary { background: #e6eee9; color: #243d33; } .a[open] > summary small { color: #5a7a6c; }
  .mb { font-style: normal; font-weight: 600; color: #8a5209; }
  .l { display: flex; gap: 14px; justify-content: space-between; padding: 12px 16px; border-top: 1px solid #efeae2; } .l > span { min-width: 0; overflow-wrap: anywhere; } .l small, .n small { display: block; font-size: 14px; font-weight: 400; color: #6f6a60; } .l b { white-space: nowrap; font-variant-numeric: tabular-nums; } .l b.inc { font-weight: 400; color: #6f6a60; }
  .a > summary + .l, .a > summary + .e, .card > .l:first-child, .card > .e:first-child { border-top: 0; }
  .tot { display: flex; justify-content: space-between; gap: 12px; padding: 15px 16px; border-top: 1px solid #e6e0d6; background: #faf8f4; font-weight: 700; font-variant-numeric: tabular-nums; }
  .e { position: relative; padding: 14px 16px; border-top: 1px solid #efeae2; } .n { padding-right: 38px; font-weight: 600; overflow-wrap: anywhere; }
  .g { display: grid; grid-template-columns: 1fr 1fr 1.2fr; gap: 8px; margin-top: 8px; } .g.two { grid-template-columns: 1fr 1.2fr; } .g label { font-size: 14px; color: #6f6a60; }
  .e input:not([type=hidden]) { display: block; width: 100%; height: 48px; margin-top: 3px; border: 1px solid #ddd6ca; border-radius: 12px; background: #fff; padding: 0 12px; font: inherit; font-size: 17px; color: #23221e; font-variant-numeric: tabular-nums; } .e input.w { margin: 0; }
  .e input:focus, textarea:focus { outline: 2px solid #3f6b58; outline-offset: -1px; border-color: #3f6b58; }
  .x { position: absolute; top: 5px; right: 4px; width: 44px; height: 44px; border: 0; background: none; color: #9a948a; font: 400 25px/1 sans-serif; cursor: pointer; }
  .add { display: block; width: 100%; min-height: 54px; padding: 0 16px; border: 0; border-top: 1px solid #ece7dd; background: none; color: #335a4a; font: inherit; font-weight: 600; text-align: left; cursor: pointer; }
  .btn { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 54px; padding: 8px 16px; border: 0; border-radius: 14px; font: inherit; font-size: 17px; font-weight: 600; line-height: 1.25; text-align: center; cursor: pointer; }
  .yes { background: #2c4a3e; color: #f7f4ed; } .yes:active { background: #243d33; } .no { background: #ebe5da; color: #23221e; }
  .bar { position: fixed; left: 0; right: 0; bottom: 0; background: rgba(244,241,236,.94); border-top: 1px solid #e3dccf; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); } .bar > * { max-width: 38rem; margin: 0 auto; }
  .x1 { margin: 0 0 14px; } .x1 > summary { display: flex; align-items: center; justify-content: center; min-height: 48px; list-style: none; color: #335a4a; font-weight: 600; cursor: pointer; } .x1 > summary::-webkit-details-marker { display: none; } .x1[open] > summary { color: #6f6a60; } .x1 .card { margin: 0; }
  fieldset { border: 0; margin: 0; padding: 0; } legend, h2 { padding: 0; font-size: 17px; font-weight: 600; } label.r { display: flex; align-items: center; gap: 12px; min-height: 50px; border-top: 1px solid #efeae2; } legend + label.r { border-top: 0; margin-top: 4px; } input[type=radio] { width: 21px; height: 21px; margin: 0; accent-color: #2c4a3e; }
  textarea { display: block; width: 100%; min-height: 88px; margin: 10px 0 12px; border: 1px solid #ddd6ca; border-radius: 12px; padding: 11px 12px; font: inherit; color: inherit; background: #fff; }
  .said { border-radius: 18px; padding: 15px 18px; margin: 0 0 14px; font-size: 17px; font-weight: 600; } .said p { margin: 3px 0 0; font-size: 16px; font-weight: 400; } .said ul { margin: 6px 0 0; padding-left: 18px; font-size: 16px; font-weight: 400; }
  .said.ok { background: #dfece5; color: #243d33; } .said.nay { background: #ebe5da; color: #44413a; } .said.new { background: #fbefd9; color: #7a4a08; }
  @media (min-width: 700px) { main { padding-top: 22px; } .hd { border-radius: 0; } .in { padding: 26px 20px 30px; } .hd h1 { font-size: 30px; } .hd > svg { right: 6%; height: 360px; bottom: -90px; } }`;
export const shell = (o: { title: string; sub?: string; head?: string; body: string; bar?: string; /** a page with a look of its own */ cls?: string; css?: string }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#2c4a3e">
<title>${esc(o.title)}</title><meta property="og:site_name" content="Cobblestone"><meta property="og:title" content="${esc(o.title)}"><meta property="og:description" content="${esc(o.sub || "Cobblestone Tile Installation")}"><meta property="og:image" content="${SITE}/icons/icon-512.png"><link rel="icon" href="/favicon.ico"><style>${CSS}${o.css || ""}</style></head>
<body${o.cls ? ` class="${o.cls}"` : ""}><header class="hd">${STONE}<div class="in"><div class="logo">${STONE}Cobblestone</div>${o.head || ""}</div></header><main${o.bar ? ` class="has"` : ""}>${o.body}</main>${o.bar ? `<div class="bar">${o.bar}</div>` : ""}</body></html>`;
/** the green top: the job, where, when, then how much */
export const head = (p: { job: string; address?: string; start?: string }, pay: string, sum: number, o: { /** (html) how much of the estimate it is */ shareHtml?: string; live?: boolean } = {}) =>
  `<h1>${esc(p.job)}</h1>${p.address && p.address !== p.job ? `<a href="${esc(mapsTo(p.address))}">${esc(p.address)}</a>` : ""}${p.start ? `<span>Starts ${esc(p.start)}</span>` : ""}<div class="pay">${esc(pay)}</div><div class="sum"${o.live ? " data-total" : ""}>${money(sum)}</div>${o.shareHtml ? `<div class="share">${o.shareHtml}</div>` : ""}`;

/* ---------------- the work, area by area ---------------- */
/** an area's name the way the estimator wrote it, taken apart: "POWDER BATHROOM #1 (4.25×5.75) Fully 8'" is its name, and
 *  his measurements small under it */
export const areaWords = areaParts;
type Any = { item: string; qty: string; amount: number; room?: string; floor?: string; note?: string; about?: string; free?: boolean };
/** (Dec 30, 20:34) words with the stone in them standing out: it's paid more */
export const told = (t: string): string => pieces(t).map((x) => (x.stone ? `<i class="mb">${esc(x.t)}</i>` : esc(x.t))).join("");
function byArea<T extends Any>(lines: T[], draw: (l: T, i: number) => string, o: { open?: boolean } = {}): string {
  const areas: { room: string; floor: string; at: number[] }[] = [];
  lines.forEach((l, i) => { const r = (l.room || "").trim(); let a = areas.find((x) => x.room.toLowerCase() === r.toLowerCase()); if (!a) areas.push((a = { room: r, floor: "", at: [] })); a.floor ||= l.floor || ""; a.at.push(i); });
  if (areas.length === 1 && !areas[0].room) return lines.map(draw).join("");
  const open = o.open ?? (areas.length <= 2 && lines.length <= 8);
  const pay = (at: number[]) => money(at.reduce((k, i) => k + (Number(lines[i].amount) || 0), 0));
  /* (Dec 29, 17:18) floor by floor, the way the estimate is */
  return byFloor(areas).map((f) => `<div data-fl>${f.floor ? `<h2 class="fl"><span>${esc(f.floor)}</span><span data-fsum>${pay(f.areas.flatMap((a) => a.at))}</span></h2>` : ""}${f.areas.map((a) => {
    const r = underFloor(a.room, f.floor), w = r ? areaWords(r) : { name: a.room ? "The work" : "More work", more: "" }, n = a.at.length;
    /* one with a price missing is open: it's what's asked for */
    const bare = a.at.some((i) => noPriceYet(lines[i]));
    return `<details class="a"${open || bare ? " open" : ""}><summary><span>${esc(w.name)}<small>${told([w.more, a.at.map((i) => lines[i].about).find(Boolean), `${n}\u00a0${n === 1 ? "line" : "lines"}`].filter(Boolean).join(" · "))}</small></span><b data-asum>${pay(a.at)}</b></summary>${a.at.map((i) => draw(lines[i], i)).join("")}</details>`;
  }).join("")}</div>`).join("");
}
/* (Dec 30) the estimate's words for it, without the work said twice */
const saysOf = (l: { item: string; note?: string }) => { const t = memoAll(l.note, l.item); return t ? `<small>${told(t)}</small>` : ""; };
export const perOf = (qty: string) => (/\bLF\b/i.test(qty) ? "per LF" : /\bSF\b/i.test(qty) ? "per SF" : "each");
const row = (l: Any & { rate?: number }) => `<div class="l"><span>${esc(l.item)}${saysOf(l)}${l.qty ? `<small>${esc([l.qty, l.rate ? `${money(l.rate)} ${perOf(l.qty)}` : ""].filter(Boolean).join(" · "))}</small>` : ""}</span>${l.free && !l.amount ? `<b class="inc">Included</b>` : `<b>${money(l.amount)}</b>`}</div>`;
export const plain = (lines: (Any & { rate?: number })[], total: number, open?: boolean) => `<section class="card">${byArea(lines, row, { open })}<div class="tot"><span>Total</span><span>${money(total)}</span></div></section>`;
const placesOf = (lines: Any[], r: { name: string; what: string }[]) => (r.length && !lines.some((l) => l.room) ? `<section class="card">${r.map((x) => `<div class="l"><span>${esc(x.name)}<small>${esc(x.what)}</small></span></div>`).join("")}</section>` : "");
const tapHint = (lines: Any[], words: string) => (new Set(lines.map((l) => (l.room || "").trim().toLowerCase())).size > 1 ? `<p class="hint">${words}</p>` : "");
const again = (o: { changed?: boolean; failed?: boolean }, changed: string, failed: string) => `${o.changed ? `<div class="said new">${changed}</div>` : ""}${o.failed ? `<div class="said new">${failed}</div>` : ""}`;

/* ---------------- his PO ---------------- */
/** everything he's paid for: its lines, and what was added since that he said yes to */
export const withChanges = (p: { lines?: Line[]; changes?: { status: string; text: string; qty: string; amount: number }[] }): Line[] => [...(p.lines || []), ...(p.changes || []).filter((c) => c.status !== "pending").map((c) => ({ item: c.text, qty: c.qty, amount: c.amount }))];
/** its lines as he reads them: how much of it, and his rate for it */
export const hisLines = (ls: Line[]): PoPage["lines"] => ls.map((l) => ({ ...(l.room ? { room: String(l.room) } : {}), ...(l.floor ? { floor: String(l.floor) } : {}), ...(l.note ? { note: String(l.note) } : {}), ...(l.about ? { about: String(l.about) } : {}), ...(l.free && !l.amount ? { free: true } : {}), item: String(l.item || "Work"), qty: [l.qty, l.rate ? `${money(l.rate)} ${perOf(String(l.qty))}` : ""].filter(Boolean).join(" · "), amount: Number(l.amount) || 0 }));
export function renderPO(p: PoPage, o: { changed?: boolean; failed?: boolean } = {}): string {
  const said = !p.answer ? "" : p.answer.ok
    ? `<div class="said ok">You accepted this PO${p.answer.day ? ` on ${esc(p.answer.day)}` : ""}.<p>The office books your days next. Call if anything changes.</p></div>`
    : `<div class="said nay">You said no${p.answer.day ? ` on ${esc(p.answer.day)}` : ""}.${p.answer.reason ? `<p>${esc(p.answer.reason)}</p>` : ""}<p>The office has your answer.</p></div>`;
  const ask = p.answer ? "" : `<details class="x1"><summary>I can’t take it</summary>
    <form method="post" class="card pad"><input type="hidden" name="rev" value="${p.rev}"><input type="hidden" name="answer" value="no">
      <fieldset><legend>Why not?</legend>${NO_REASONS.map((r) => `<label class="r"><input type="radio" name="reason" value="${esc(r)}" required>${esc(r)}</label>`).join("")}</fieldset>
      <textarea name="note" maxlength="500" aria-label="Tell us more" placeholder="Tell us more. If it’s the price, what would work?"></textarea>
      <button class="btn no">Send my answer</button></form></details>`;
  return shell({
    title: `Your PO · ${p.job}`, sub: `${money(p.total)}. Open it to see the work and accept it.`,
    head: head(p, `Your pay · ${p.id}${p.rev > 1 ? ` · revision ${p.rev}` : ""}`, p.total),
    body: `${again(o, "The office changed this PO. Please look at it again and answer.", "Your answer didn’t go through. Please try again.")}${said || `<p class="hi">Hi ${esc(p.name)}, here is your PO.</p>${tapHint(p.lines, "Tap an area to see the work in it.")}`}${plain(p.lines, p.total)}${placesOf(p.lines, p.rooms)}${ask}`,
    bar: p.answer ? "" : `<form method="post"><input type="hidden" name="rev" value="${p.rev}"><button class="btn yes" name="answer" value="yes">Accept this PO</button></form>`,
  });
}
export const renderNoPO = (words = "This PO isn’t open anymore. Ask the office for a new link.") => shell({ title: "Cobblestone", body: `<div class="said nay">${esc(words)}</div>` });
/** (Dec 30) WhatsApp opens with the press that sends it, so his link can be open before the phone that sent it has saved it: the page looks
 *  again by itself for half a minute, and then says what's so. n: how many times it looked already */
export const oneMoment = (n = 0): string | undefined => (n >= 8 ? undefined : shell({ title: "Cobblestone", body: `<div class="said nay">One moment. It opens by itself.</div>` }).replace("</head>", `<meta http-equiv="refresh" content="4;url=?look=${n + 1}"></head>`));

/* (Dec 31, 12:10, Jacob: "you can't just upload a number": a box that's tapped has all of its number picked, so what's typed takes its place) */
/* ---------------- (Dec 26, 21:00) looked over first, and asked who can ----------------
 * Two more pages, the same look: the one who approves a PO before it goes (David) changes what he wants and sends it on, or
 * back (lib/checkpage); and an installer asked if he can do a job says yes, no, or his own price. The boxes add up as they're typed in (a
 * few lines of script; without it the server adds up the same way, lib/poline) */
export const SCRIPT = `(function(){var T=function(n){return n.toLocaleString("en-US",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})},N=function(v){var n=parseFloat(String(v||"").replace(/[^0-9.]/g,""));return isNaN(n)?0:n},M=function(n){return"$"+n.toLocaleString("en-US",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})};
document.querySelectorAll("form[data-edit]").forEach(function(f){var g=function(r,n){return r.querySelector('[name="'+n+'"]')},S=function(w){var t=0;w.querySelectorAll(".e").forEach(function(r){t+=N(g(r,"pay").value)});return t};
function add(){var t=S(f);f.querySelectorAll(".a").forEach(function(a){var b=a.querySelector("[data-asum]");if(!a.querySelector(".e"))a.remove();else if(b)b.textContent=M(S(a))});f.querySelectorAll("[data-fl]").forEach(function(a){var b=a.querySelector("[data-fsum]");if(!a.querySelector(".e"))a.remove();else if(b)b.textContent=M(S(a))});var W=f.hasAttribute("data-main")?document:f;W.querySelectorAll("[data-total]").forEach(function(e){e.textContent=M(t)});var s=N(f.getAttribute("data-sold"));if(s){var p=Math.round((t+N(f.getAttribute("data-also")))/s*100),v=p>N(f.getAttribute("data-limit"));W.querySelectorAll("[data-pct]").forEach(function(e){e.textContent=p+"%";e.classList.toggle("ov",v)});W.querySelectorAll("[data-ratio]").forEach(function(e){e.style.width=Math.min(100,p)+"%";e.classList.toggle("ov",v)})}}
f.addEventListener("adds",add);
var P0=null,pick=function(t){try{t.setSelectionRange(0,t.value.length)}catch(x){}};f.addEventListener("focusin",function(e){var t=e.target;P0=null;if(t.tagName==="INPUT"&&t.getAttribute("inputmode")==="decimal"){P0=t;pick(t)}});f.addEventListener("mouseup",function(e){if(P0&&e.target===P0){pick(P0);e.preventDefault()}P0=null});f.addEventListener("input",function(){P0=null});
f.addEventListener("input",function(e){var r=e.target.closest(".e");if(!r)return;var q=g(r,"qty"),a=g(r,"rate"),p=g(r,"pay"),n=N(q?q.value:r.getAttribute("data-n"));
if(e.target===p){if(a&&n)a.value=N(p.value)?T(Math.round(N(p.value)/n*100)/100):""}else if((e.target===q||e.target===a)&&n&&a&&N(a.value))p.value=T(Math.round(n*N(a.value)*100)/100);add()});
f.addEventListener("click",function(e){var x=e.target.closest(".x");if(x){var w=x.closest(".e");if(x.dataset.sure||!g(w,"pay").value&&!g(w,"k").value){w.remove();add()}else{x.dataset.sure="1";x.textContent="Delete";x.style.cssText="width:auto;padding:0 10px;font:600 15px/1 inherit;color:#b3402e";setTimeout(function(){delete x.dataset.sure;x.textContent="\\u00d7";x.style.cssText=""},3500)}}if(e.target.closest("[data-add]")){var t=f.querySelector("template");t.parentNode.insertBefore(t.content.cloneNode(true),t);var l=f.querySelectorAll(".e");g(l[l.length-1],"item").focus()}});
f.addEventListener("invalid",function(e){var d=e.target.closest("details");if(d)d.open=true},true);
f.addEventListener("keydown",function(e){if(e.key==="Enter"&&e.target.tagName==="INPUT"){e.preventDefault();e.target.blur()}});
f.addEventListener("submit",function(e){if(f.dataset.gone){e.preventDefault();return}f.dataset.gone="1"})})})()`;
/* (his pay: never sent empty, or as nothing) */
const box = (name: string, label: string, v: string, hint = "") => `<label>${esc(label)}<input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(v)}" placeholder="${esc(hint)}"${name === "pay" ? ` required pattern=".*[1-9].*" title="How much he gets"` : ""}></label>`;
/** a PO's line in boxes. own: an installer's own price (how much is ours to say) */
const boxes = (own = false) => (l: Line, i: number): string => {
  const u = unitOf(l), per = perOf(u).replace(/^./, (c) => c.toUpperCase());
  const two = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }), rate = l.rate ? two(l.rate) : "", pay = l.amount ? two(l.amount) : "";
  /* (Dec 31) part of the job, with no pay of its own: said, not asked */
  if (own && l.free && !l.amount) return `<div class="e" data-n="${l.n || 0}"><input type="hidden" name="k" value="${i}"><input type="hidden" name="rate" value=""><input type="hidden" name="pay" value=""><div class="n" style="padding:0">${esc(l.item)}${saysOf(l)}<small>${esc([l.qty, "Included"].filter(Boolean).join(" · "))}</small></div></div>`;
  if (own) return `<div class="e" data-n="${l.n || 0}"><input type="hidden" name="k" value="${i}"><div class="n">${esc(l.item)}${saysOf(l)}${l.qty ? `<small>${esc(l.qty)}</small>` : ""}</div><div class="g two">${l.n ? box("rate", per, rate) : `<input type="hidden" name="rate" value="${esc(rate)}">`}${box("pay", "Your price", pay)}</div></div>`;
  return `<div class="e"><input type="hidden" name="k" value="${i}"><input type="hidden" name="item" value="${esc(l.item)}"><div class="n">${esc(l.item)}${saysOf(l)}</div><button class="x" type="button" aria-label="Delete ${esc(l.item)}">×</button><div class="g">${box("qty", l.n && u ? u : "How much", l.n ? String(l.n) : "", l.n ? "" : l.qty)}${box("rate", per, rate)}${box("pay", "Pay", pay)}</div></div>`;
};
const BLANK = `<template><div class="e"><input type="hidden" name="k" value=""><div class="n"><input class="w" name="item" placeholder="The work" aria-label="The work" maxlength="200"></div><button class="x" type="button" aria-label="Delete this line">×</button><div class="g">${box("qty", "How much", "")}${box("rate", "Rate", "")}${box("pay", "Pay", "")}</div></div></template>`;
/* Enter in a box never sends it: the first button of the form is one that can't */
const NOENTER = `<button disabled hidden></button>`;

export type AskPage = {
  name: string; job: string; address?: string; start?: string; lines: Line[]; rooms: { name: string; what: string }[];
  answer?: { say: "yes" | "no" | "price"; day?: string; total?: number; reason?: string };
  /** over: he got it, or someone else did */
  over?: "his" | "taken";
};
export function renderAsk(p: AskPage, o: { changed?: boolean; failed?: boolean } = {}): string {
  const total = sumOf(p.lines), a = p.answer, title = `Can you do this job? · ${p.job}`;
  if (p.over) return shell({ title, head: `<h1>${esc(p.job)}</h1>`, body: `<div class="said ${p.over === "his" ? "ok" : "nay"}">${p.over === "his" ? `The job is yours, ${esc(p.name)}.<p>Your PO comes on WhatsApp and by email. Open it to accept.</p>` : `This job is taken.<p>Thank you for answering, ${esc(p.name)}. We’ll ask you again for the next one.</p>`}</div>` });
  const v = `<input type="hidden" name="v" value="${stampOf(p.lines)}">`;
  const said = a ? `<div class="said ${a.say === "no" ? "nay" : "ok"}">${a.say === "yes" ? "You said you can do it" : a.say === "price" ? "You sent your price" : "You said you can’t do it"}${a.day ? ` on ${esc(a.day)}` : ""}${a.say === "price" ? `: ${money(a.total || 0)}` : ""}.<p>${a.say === "no" ? esc(a.reason || "The office has your answer.") : "We tell you if the job is yours. Please don’t start before you have the PO."}</p></div>` : "";
  const yes = `<form method="post">${v}<button class="btn yes" name="do" value="yes">Yes, I can do it</button></form>`;
  const price = `<details class="x1"><summary>My price is different</summary><form method="post" data-edit>${NOENTER}${v}<section class="card" style="margin-bottom:12px">${byArea(p.lines, boxes(true))}<div class="tot"><span>Your price</span><span data-total>${money(total)}</span></div></section>
    <textarea name="note" maxlength="500" aria-label="Why" placeholder="Why? A few words help"></textarea><button class="btn no" name="do" value="price">Send my price</button></form></details>`;
  const no = `<details class="x1"><summary>I can’t do it</summary><form method="post" class="card pad">${v}
      <fieldset><legend>Why not?</legend>${NO_REASONS.filter((r) => r !== "Price too low").map((r) => `<label class="r"><input type="radio" name="reason" value="${esc(r)}" required>${esc(r)}</label>`).join("")}</fieldset>
      <textarea name="note" maxlength="500" aria-label="Tell us more" placeholder="Tell us more, if you want"></textarea><button class="btn no" name="do" value="no">Send my answer</button></form></details>`;
  return shell({
    title, sub: `Your pay: ${money(total)}. Open it to tell us yes, no, or your price.`, head: head(p, "Your pay", total),
    body: `${again(o, "The office changed the prices. Please look again.", "Your answer didn’t go through. Please try again.")}${said || `<p class="hi">Hi ${esc(p.name)}, can you do this job? It isn’t a PO yet: we tell you if it’s yours.</p>`}${plain(p.lines, total)}${placesOf(p.lines, p.rooms)}
  ${a ? `<details class="x1"><summary>Change my answer</summary>${yes}${price}${no}</details>` : `${price}${no}`}<script>${SCRIPT}</script>`,
    bar: a ? "" : yes,
  });
}
