/* (Dec 25, 15:30, Jacob: "How do we send it? What's their options once they get it? They can approve it, reject it, and
 * write a reason why") The pages a PO's link opens, drawn: plain HTML, no server-only code (lib/po.server and
 * lib/pocheck.server serve them). His own PO, and "can you do this job?" (the one someone approves first: lib/checkpage).
 * What he's paid, what for, where and when. Never what the customer pays, on an installer's.
 * (Dec 28, 19:19, Jacob: "It should be very simple with a nice link, easy, user-friendly") the job and how much on
 * Cobblestone's green, the work area by area (tap one to open it), one button at the bottom */
import { areaParts, byFloor, underFloor } from "./estheads";
import { memoAll, pieces } from "./memo";
import { esc } from "./esc";
import { cash, cashLike, stampOf, sumOf, unitOf, type Line } from "./poline";
import { noPriceYet } from "./unpaid";

export type PoPage = {
  name: string; id: string; rev: number; job: string; address?: string; start?: string;
  lines: { item: string; qty: string; /** his price for one of it */ rate?: number; amount: number; room?: string; floor?: string; note?: string; about?: string; free?: boolean }[];
  rooms: { name: string; what: string }[];
  total: number;
  /** (its PDF) his whole name, and the day it went to him */
  full?: string; sent?: string;
  /** his answer: none yet, yes, or no (with why), and the day */
  answer?: { ok: boolean; reason?: string; day?: string };
  /** (Dec 31) his page for his bills, once it's his */
  bill?: string;
};
export const NO_REASONS = ["Price too low", "Booked on another job", "Too far", "Something else"];
export const money = cash;
const SITE = "https://cobblestone.lovable.app";
const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
export const MARK_D = "M 315.71 104.36 C 298.01 125.29 274.81 132.26 258.24 134.10 C 241.67 135.93 220.05 132.62 210.89 123.11 C 201.74 113.60 203.57 106.46 206.18 95.99 C 208.80 85.53 210.02 83.69 212.55 69.74 C 215.08 55.79 218.48 39.22 230.69 25.97 C 238.55 17.43 250.73 12.51 262.23 15.71 C 270.70 18.06 276.91 24.25 283.25 29.99 C 291.23 37.20 298.96 44.79 306.21 52.74 C 312.66 59.75 318.63 68.57 316.49 78.55 C 314.14 88.67 304.02 95.82 287.63 102.79 C 280.82 105.69 273.67 108.14 266.34 109.28 C 261.34 110.05 256.03 110.41 251.57 107.66 C 243.47 102.67 241.81 92.90 241.24 84.13 C 240.28 69.39 243.07 56.84 248.65 49.16 C 254.23 41.49 266.90 37.43 273.50 55.42 C 268.60 47.44 263.56 44.50 257.48 49.73 C 251.40 54.96 248 68.83 246.36 81.25 C 245.78 85.69 245.72 90.24 246.43 94.67 C 246.97 98.00 247.82 102.49 250.69 104.61 C 256.65 109.02 267.17 103.81 272.59 100.94 C 283.91 94.94 302.85 85.62 300.61 70.27 C 299.31 61.37 293.90 53.67 288.56 46.70 C 282.97 39.40 277.57 31.67 271.21 25.01 C 265.66 19.19 255 13.96 243.62 20.89 C 232.23 27.82 225.04 42.41 222.88 56.92 C 220.73 71.44 219.22 93.29 224.98 105.58 C 230.73 117.88 240.67 124.61 255.45 125.59 C 270.23 126.58 281.42 123.05 293.91 117.94 C 306.40 112.84 315.71 104.36 315.71 104.36";
const STONE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="198 9 125 131" fill="currentColor" aria-hidden="true"><path d="${MARK_D}"/></svg>`;
const CSS = `
  :root { color-scheme: light; } * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1ec; color: #23221e; font: 16px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; -webkit-text-size-adjust: 100%; -webkit-font-smoothing: antialiased; }
  main { max-width: 40rem; margin: 0 auto; padding: 16px 16px 40px; } main.has { padding-bottom: 132px; }
  h1, h2, p { margin: 0; } a { color: inherit; } b { font-weight: 600; }
  .hd { position: relative; overflow: hidden; background: #2c4a3e; color: #fbfaf7; border-radius: 0 0 24px 24px; }
  .hd > svg { position: absolute; right: -58px; bottom: -64px; height: 290px; opacity: .06; }
  .in { position: relative; max-width: 40rem; margin: 0 auto; padding: calc(18px + env(safe-area-inset-top)) 20px 24px; }
  .logo { display: flex; align-items: center; gap: 9px; font-size: 16px; font-weight: 600; color: #dfe8e2; } .logo svg { height: 24px; }
  .tag { margin-left: auto; font-size: 15px; font-weight: 400; color: #b3c9bd; text-align: right; }
  .hd h1 { margin-top: 22px; font-size: 25px; line-height: 1.2; letter-spacing: -.02em; overflow-wrap: anywhere; } .hd h1 + a, .hd h1 + span { margin-top: 5px; }
  .hd .in > a, .hd .in > span { display: block; color: #b3c9bd; font-size: 15px; text-decoration: none; overflow-wrap: anywhere; }
  .tb { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; max-width: 26rem; margin-top: 18px; padding: 4px; border-radius: 14px; background: rgba(0,0,0,.2); } .tb a { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; border-radius: 10.5px; color: #dfe8e2; font-weight: 600; text-decoration: none; -webkit-tap-highlight-color: transparent; } .tb .on { background: #f7f4ed; color: #243d33; } .tb i { min-width: 22px; padding: 0 6px; border-radius: 11px; background: #d9b45a; font-style: normal; font-size: 14px; line-height: 22px; text-align: center; color: #2b2410; }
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
  .bar { position: fixed; left: 0; right: 0; bottom: 0; background: #f4f1ec; border-top: 1px solid #e3dccf; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); } .bar > * { max-width: 38rem; margin: 0 auto; }
  .x1 { margin: 0 0 14px; } .x1 > summary { display: flex; align-items: center; justify-content: center; min-height: 48px; list-style: none; color: #335a4a; font-weight: 600; cursor: pointer; } .x1 > summary::-webkit-details-marker { display: none; } .x1[open] > summary { color: #6f6a60; } .x1 .card { margin: 0; }
  /* (Dec 31, 16:57) the work, all of it open: a floor, an area, and each line with how much × his price, and what it comes to */
  .tw { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; margin: 0 4px 8px; } .tw h2 { font-size: 20px; letter-spacing: -.015em; }
  .pdf { display: inline-flex; align-items: center; gap: 7px; min-height: 40px; padding: 0 15px 0 12px; border-radius: 999px; background: #ebe5da; font-size: 15px; font-weight: 600; text-decoration: none; } .pdf svg { width: 18px; height: 18px; color: #3f6b58; } .pdf:active { background: #e0d9cc; }
  .pw { margin: 0 0 14px; border: 1px solid #e3ddd2; border-radius: 18px; overflow: hidden; background: #fff; font-variant-numeric: tabular-nums; } .pw .th { display: none; }
  .pw .f, .pw .ar, .pw .tt { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; } .pw b, .pw .f span + span { white-space: nowrap; } .pw .f > :first-child, .pw .ar > :first-child { min-width: 0; overflow-wrap: anywhere; }
  .pw .f { margin: 0; padding: 22px 16px 10px; font-size: 19px; font-weight: 700; letter-spacing: -.015em; color: #2c4a3e; } .pw .f span + span { font-size: 17px; letter-spacing: 0; } .pw > .f:first-of-type, .pw .th + .f { padding-top: 16px; } .pw .f + .r { border-top: 1px solid #cfdfd6; }
  .pw .ar { padding: 11px 16px; background: #e8f0eb; color: #243d33; font-weight: 600; } .pw .ar small { display: block; margin-top: 1px; font-size: 14px; font-weight: 400; color: #55756a; }
  .pw .r { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1px 16px; padding: 12px 16px 13px; border-top: 1px solid #efeae2; } .pw .ar + .r, .pw .th + .r, .pw > .r:first-child { border-top: 0; }
  .pw .i { font-weight: 500; overflow-wrap: anywhere; } .pw .i small { display: block; font-size: 14px; font-weight: 400; line-height: 1.4; color: #6f6a60; } .pw .m { grid-column: 1; font-size: 15px; color: #5d584f; } .pw .m i { padding: 0 2px; font-style: normal; color: #a39c90; } .pw .m s { display: none; text-decoration: none; }
  .pw .p { grid-column: 2; grid-row: 1; font-weight: 600; } .pw .p.inc { font-weight: 400; color: #6f6a60; } .pw .tt { padding: 16px; border-top: 1px solid #e3ddd2; background: #faf8f4; font-size: 18px; font-weight: 700; }
  /* his two answers, side by side: always in sight */
  .two { display: flex; align-items: flex-end; gap: 10px; } .two .y { flex: 1; } .nope { flex: 0 0 41%; } .nope > summary { list-style: none; cursor: pointer; -webkit-tap-highlight-color: transparent; } .nope > summary::-webkit-details-marker { display: none; } .nope > summary .b2 { display: none; }
  .two .btn svg { width: 20px; height: 20px; margin-right: 7px; }
  .nope[open] { flex: 1 1 100%; } .nope[open] + .y { display: none; } .nope[open] > summary { min-height: 40px; justify-content: space-between; padding: 0 2px; background: none; font-size: 18px; } .nope[open] > summary .b1 { display: none; } .nope[open] > summary .b2 { display: flex; flex: 1; align-items: center; justify-content: space-between; } .nope .b2 u { padding: 8px 0 8px 16px; font-size: 16px; text-decoration: none; color: #335a4a; }
  .nope form { max-height: 62vh; overflow: auto; } .nope label.r:first-of-type { border-top: 0; } .nope label.r { min-height: 48px; }
  @media (min-width: 700px) { .pw .th, .pw .r { display: grid; grid-template-columns: minmax(0, 1fr) 7rem 6rem 7.5rem; gap: 16px; } .pw .th { padding: 12px 20px 10px; border-bottom: 1px solid #ece7dd; font-size: 14px; color: #6f6a60; text-align: right; } .pw .th span:first-child { text-align: left; }
    .pw .r { padding: 11px 20px; } .pw .f, .pw .ar, .pw .tt { padding-left: 20px; padding-right: 20px; } .pw .m { display: contents; } .pw .m i { display: none; } .pw .m s { display: inline; } .pw .m span { grid-row: 1; text-align: right; font-size: 16px; color: #23221e; } .pw .m .q { grid-column: 2; } .pw .m .u { grid-column: 3; } .pw .p { grid-column: 4; text-align: right; } .nope { flex-basis: 15rem; } }
  @media print { .bar, .pdf { display: none; } }
  fieldset { border: 0; margin: 0; padding: 0; } legend, h2 { padding: 0; font-size: 17px; font-weight: 600; } label.r { display: flex; align-items: center; gap: 12px; min-height: 50px; border-top: 1px solid #efeae2; } legend + label.r { border-top: 0; margin-top: 4px; } input[type=radio] { width: 21px; height: 21px; margin: 0; accent-color: #2c4a3e; }
  textarea { display: block; width: 100%; min-height: 88px; margin: 10px 0 12px; border: 1px solid #ddd6ca; border-radius: 12px; padding: 11px 12px; font: inherit; color: inherit; background: #fff; }
  .said { border-radius: 18px; padding: 15px 18px; margin: 0 0 14px; font-size: 17px; font-weight: 600; } .said p { margin: 3px 0 0; font-size: 16px; font-weight: 400; } .said ul { margin: 6px 0 0; padding-left: 18px; font-size: 16px; font-weight: 400; }
  .said.ok { background: #dfece5; color: #243d33; } .said.nay { background: #ebe5da; color: #44413a; } .said.new { background: #fbefd9; color: #7a4a08; }
  @media (min-width: 700px) { main { padding-top: 22px; } .hd { border-radius: 0; } .in { padding: 26px 20px 30px; } .hd h1 { font-size: 30px; } .hd > svg { right: 6%; height: 360px; bottom: -90px; } }`;
export const shell = (o: { title: string; sub?: string; head?: string; /** on the right of our name: which PO it is */ tag?: string; body: string; bar?: string; /** a page with a look of its own */ cls?: string; css?: string; /** the picture WhatsApp shows with its link */ image?: string }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#2c4a3e">
<title>${esc(o.title)}</title><meta property="og:site_name" content="Cobblestone"><meta property="og:title" content="${esc(o.title)}"><meta property="og:description" content="${esc(o.sub || "Cobblestone Tile Installation")}"><meta property="og:image" content="${esc(o.image || `${SITE}/icons/icon-512.png`)}"><link rel="icon" href="/favicon.ico"><style>${CSS}${o.css || ""}</style></head>
<body${o.cls ? ` class="${o.cls}"` : ""}><header class="hd">${STONE}<div class="in"><div class="logo">${STONE}Cobblestone${o.tag ? `<span class="tag">${esc(o.tag)}</span>` : ""}</div>${o.head || ""}</div></header><main${o.bar ? ` class="has"` : ""}>${o.body}</main>${o.bar ? `<div class="bar">${o.bar}</div>` : ""}</body></html>`;
/** (Dec 31) an installer's two pages are one: what's left for him, and his bill. Whichever link he has, the other is a tab beside it */
export type HisPages = { work?: string; bill?: string };
export const hisTabs = (on: "work" | "bill", o: HisPages | undefined, left = 0) => {
  if (!o?.work || !o.bill) return "";
  const one = (k: "work" | "bill", words: string, more = "") => `<a${on === k ? ` class="on" aria-current="page"` : ` href="${esc(o[k])}"`}>${words}${more}</a>`;
  return `<nav class="tb">${one("work", "Your work", left ? `<i>${left}</i>` : "")}${one("bill", "Your bill")}</nav>`;
};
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
type Row = Any & { rate?: number };
/** one line: what it is, how much of it × his price, and what that comes to */
const row = (l: Row, pay: (n: number) => string, rate: (n: number) => string) => `<div class="r"><div class="i">${esc(l.item)}${saysOf(l)}</div>${l.qty ? `<div class="m"><span class="q">${esc(l.qty)}</span>${l.rate ? ` <i>×</i> <span class="u">${rate(l.rate)}</span>` : ""}</div>` : ""}${l.free && !l.amount ? `<b class="p inc">Included</b>` : `<b class="p">${pay(l.amount)}</b>`}</div>`;
/** the floors and areas they're in, in the order they come */
export type Group = { floor: string; sum: number; areas: { name: string; more: string; sum: number; lines: Row[] }[] };
export function groupsOf(lines: Row[]): Group[] {
  const areas: { room: string; floor: string; ls: Row[] }[] = [];
  lines.forEach((l) => { const r = (l.room || "").trim(); let a = areas.find((x) => x.room.toLowerCase() === r.toLowerCase()); if (!a) areas.push((a = { room: r, floor: "", ls: [] })); a.floor ||= l.floor || ""; a.ls.push(l); });
  if (areas.length === 1 && !areas[0].room) return [{ floor: "", sum: sumOf(lines), areas: [{ name: "", more: "", sum: sumOf(lines), lines }] }];
  return byFloor(areas).map((f) => ({
    floor: f.floor, sum: sumOf(f.areas.flatMap((a) => a.ls)),
    areas: f.areas.map((a) => {
      const r = underFloor(a.room, f.floor), w = r ? areaWords(r) : { name: a.room ? "" : "More work", more: "" };
      /* a floor's own work, the only thing under its name: the floor says it. With rooms beside it: "The work" */
      return { name: w.name || (f.floor && f.areas.length === 1 ? "" : "The work"), more: [w.more, a.ls.map((l) => l.about).find(Boolean)].filter(Boolean).join(" · "), sum: sumOf(a.ls), lines: a.ls };
    }),
  }));
}
/** (Dec 31, 16:57, Jacob: "you have to expand everything to see all the details. I think it should be open and nicely… he sees 36, 186, 375 per
 *  square feet. It's not so clear and clean") the work, all of it open: under its floor and its area, each line with how much × his price.
 *  A phone: the numbers under the words. A computer: a table, each number under its name */
export const plain = (lines: Row[], total: number): string => { const pay = cashLike(lines.map((l) => l.amount)), cents = cashLike(lines.map((l) => l.rate || 0)), rate = (n: number) => { const t = cents(n); return t.endsWith(".00") ? `${t.slice(0, -3)}<s>.00</s>` : t; }; return `<section class="pw"><div class="th"><span>Work</span><span>How much</span><span>Price</span><span>Pay</span></div>${groupsOf(lines).map((f) => `${f.floor ? `<h2 class="f"><span>${esc(f.floor)}</span><span>${pay(f.sum)}</span></h2>` : ""}${f.areas.map((a) => `${a.name || a.more ? `<div class="ar"><span>${esc(a.name || "The work")}${a.more ? `<small>${told(a.more)}</small>` : ""}</span><b>${pay(a.sum)}</b></div>` : ""}${a.lines.map((l) => row(l, pay, rate)).join("")}`).join("")}`).join("")}<div class="tt"><span>Total</span><b>${pay(total)}</b></div></section>`; };
const placesOf = (lines: Any[], r: { name: string; what: string }[]) => (r.length && !lines.some((l) => l.room) ? `<section class="card">${r.map((x) => `<div class="l"><span>${esc(x.name)}<small>${esc(x.what)}</small></span></div>`).join("")}</section>` : "");
const TICK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>`, PAPER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7.500 11 4.500 4.500 4.500-4.500"/><path d="M5 19.500h14"/></svg>`;
/** his answers, side by side at the foot, always in sight: no (it asks why, right there), and yes */
const answers = (o: { no: string; why: string[]; whyHint: string; keep: string; name: [string, string, string]; yes: string }) => `<div class="two"><details class="nope"><summary class="btn no"><span class="b1">${o.no}</span><span class="b2">Why not?<u>Back</u></span></summary>
    <form method="post">${o.keep}<fieldset aria-label="Why not?">${o.why.map((r) => `<label class="r"><input type="radio" name="reason" value="${esc(r)}" required>${esc(r)}</label>`).join("")}</fieldset>
      <textarea name="note" maxlength="500" aria-label="Tell us more" placeholder="${esc(o.whyHint)}"></textarea><button class="btn yes" name="${o.name[0]}" value="${o.name[2]}">Send my answer</button></form></details>
  <form method="post" class="y">${o.keep}<button class="btn yes" name="${o.name[0]}" value="${o.name[1]}">${TICK}${o.yes}</button></form></div>`;
const again = (o: { changed?: boolean; failed?: boolean }, changed: string, failed: string) => `${o.changed ? `<div class="said new">${changed}</div>` : ""}${o.failed ? `<div class="said new">${failed}</div>` : ""}`;

/* ---------------- his PO ---------------- */
export { withChanges } from "./poline";
/** its lines as he reads them: how much of it, and his price for it */
export const hisLines = (ls: Line[]): PoPage["lines"] => ls.map((l) => ({ ...(l.room ? { room: String(l.room) } : {}), ...(l.floor ? { floor: String(l.floor) } : {}), ...(l.note ? { note: String(l.note) } : {}), ...(l.about ? { about: String(l.about) } : {}), ...(l.free && !l.amount ? { free: true } : {}), item: String(l.item || "Work"), qty: String(l.qty || ""), ...(l.rate && l.qty ? { rate: Number(l.rate) } : {}), amount: Number(l.amount) || 0 }));
export function renderPO(p: PoPage, o: { changed?: boolean; failed?: boolean } = {}): string {
  const said = !p.answer ? "" : p.answer.ok
    ? `<div class="said ok">You accepted this PO${p.answer.day ? ` on ${esc(p.answer.day)}` : ""}.<p>The office books your days next.${p.bill ? " Each week, bill here for what you finished." : " Call if anything changes."}</p></div>`
    : `<div class="said nay">You said no${p.answer.day ? ` on ${esc(p.answer.day)}` : ""}.${p.answer.reason ? `<p>${esc(p.answer.reason)}</p>` : ""}<p>The office has your answer.</p></div>`;
  return shell({
    title: `Your PO · ${p.job}`, sub: `${money(p.total)}. Open it to see the work and accept it.`, tag: `${p.id}${p.rev > 1 ? `, revision ${p.rev}` : ""}`,
    head: head(p, "Your pay", p.total),
    body: `${again(o, "The office changed this PO. Please look at it again and answer.", "Your answer didn’t go through. Please try again.")}${said || `<p class="hi">Hi ${esc(p.name)}, here is your PO. Please look it over and answer below.</p>`}<div class="tw"><h2>The work</h2><a class="pdf" href="?pdf=1" target="_blank" rel="noopener">${PAPER}PDF</a></div>${plain(p.lines, p.total)}${placesOf(p.lines, p.rooms)}`,
    bar: p.answer ? (p.answer.ok && p.bill ? `<a class="btn yes" style="text-decoration:none" href="${esc(p.bill)}" data-his-bill>Bill for my work</a>` : "") : answers({ no: "I can’t take it", why: NO_REASONS, whyHint: "Tell us more. If it’s the price, what would work?", keep: `<input type="hidden" name="rev" value="${p.rev}">`, name: ["answer", "yes", "no"], yes: "Accept" }),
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
  const price = `<details class="x1"><summary>My price is different</summary><form method="post" data-edit>${NOENTER}${v}<section class="card" style="margin-bottom:12px">${byArea(p.lines, boxes(true), { open: true })}<div class="tot"><span>Your price</span><span data-total>${money(total)}</span></div></section>
    <textarea name="note" maxlength="500" aria-label="Why" placeholder="Why? A few words help"></textarea><button class="btn no" name="do" value="price">Send my price</button></form></details>`;
  const both = answers({ no: "I can’t do it", why: NO_REASONS.filter((r) => r !== "Price too low"), whyHint: "Tell us more, if you want", keep: v, name: ["do", "yes", "no"], yes: "Yes, I can do it" });
  return shell({
    title, sub: `Your pay: ${money(total)}. Open it to tell us yes, no, or your price.`, head: head(p, "Your pay", total),
    body: `${again(o, "The office changed the prices. Please look again.", "Your answer didn’t go through. Please try again.")}${said || `<p class="hi">Hi ${esc(p.name)}, can you do this job? It isn’t a PO yet: we tell you if it’s yours.</p>`}<div class="tw"><h2>The work</h2></div>${plain(p.lines, total)}${placesOf(p.lines, p.rooms)}
  ${a ? `<details class="x1"><summary>Change my answer</summary>${both}${price}</details>` : price}<script>${SCRIPT}</script>`,
    bar: a ? "" : both,
  });
}
