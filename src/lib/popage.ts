/* (Dec 25, 15:30, Jacob: "How do we send it? What's their options once they get it? They can approve it, reject it, and
 * write a reason why") An installer's PO page, drawn: plain HTML, the same look as his list — no scripts, no
 * server-only code (lib/po.server serves it). What he's paid, what for, where and when — and his answer. Never what
 * the customer pays. */
import { esc } from "./visitpage";
import { cash, stampOf, sumOf, unitOf, type Line } from "./poline";

export type PoPage = {
  name: string; id: string; rev: number; job: string; address?: string; start?: string;
  lines: { item: string; qty: string; amount: number; room?: string; note?: string }[];
  rooms: { name: string; what: string }[];
  total: number;
  /** his answer: none yet, yes, or no (with why), and the day */
  answer?: { ok: boolean; reason?: string; day?: string };
};
export const NO_REASONS = ["Price too low", "Booked on another job", "Too far", "Something else"];
const money = cash;
/** the room a line starts, over it; and what the estimate says it is, under its name */
const roomAt = (ls: { room?: string }[], i: number) => (ls[i].room && ls[i].room !== ls[i - 1]?.room ? `<div class="rm">${esc(ls[i].room!)}</div>` : "");
const saysOf = (l: { note?: string }) => (l.note ? `<small>${esc(l.note)}</small>` : "");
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
  .rm { margin: 0 -16px; padding: 8px 16px; background: #f7f4ee; border-top: 1px solid #efeae2; font-size: 14px; font-weight: 600; color: #55514a; } h2 + .rm { margin-top: 8px; } .rm + .l, .rm + .e { border-top: 0; } .e small { display: block; font-weight: 400; font-size: 14px; color: #6f6a60; }
  .btn { display: block; width: 100%; min-height: 52px; border: 0; border-radius: 14px; font: inherit; font-size: 17px; font-weight: 600; cursor: pointer; }
  .yes { background: #2650cf; color: #fff; }
  details { margin-top: 10px; } summary.btn { list-style: none; display: flex; align-items: center; justify-content: center; background: #ebe5da; color: #23221e; } summary::-webkit-details-marker { display: none; }
  details[open] summary { display: none; }
  fieldset { border: 0; margin: 0; padding: 0; } legend { padding: 0; font-size: 17px; font-weight: 600; }
  label.r { display: flex; align-items: center; gap: 12px; min-height: 48px; border-top: 1px solid #efeae2; } label.r:first-of-type { border-top: 0; } input[type=radio] { width: 20px; height: 20px; accent-color: #2650cf; }
  textarea { width: 100%; min-height: 84px; margin: 6px 0 12px; border: 1px solid #d9d2c6; border-radius: 12px; padding: 10px 12px; font: inherit; }
  .no { background: #23221e; color: #fff; margin-bottom: 12px; }
  .said { border-radius: 16px; padding: 14px 16px; margin: 0 0 14px; font-weight: 600; } .said p { margin: 2px 0 0; font-weight: 400; }
  .said.ok { background: #e4f2ea; color: #1d7043; } .said.nay { background: #eeeae3; color: #44413a; } .said.new { background: #fbf2e2; color: #7a4a08; }
  .top .share { margin-top: 4px; font-size: 15px; color: #dfe9e3; }
  .e { position: relative; padding: 13px 0; border-top: 1px solid #efeae2; } .e:first-of-type { border-top: 0; } .e .n { padding-right: 40px; font-weight: 600; }
  .g { display: grid; grid-template-columns: 1fr 1fr 1.25fr; gap: 8px; margin-top: 8px; } .g.two { grid-template-columns: 1fr 1.25fr; } .g label { font-size: 13px; color: #6f6a60; }
  .e input:not([type=hidden]) { display: block; width: 100%; height: 46px; margin-top: 3px; border: 1px solid #d9d2c6; border-radius: 11px; background: #fff; padding: 0 11px; font: inherit; font-size: 17px; color: #23221e; }
  .e input:focus, textarea:focus { outline: 2px solid #2650cf; outline-offset: -1px; border-color: #2650cf; } .e input.w { margin: 0; }
  .x { position: absolute; top: 4px; right: -10px; width: 44px; height: 44px; border: 0; background: none; color: #8a857a; font: 400 26px/1 sans-serif; cursor: pointer; }
  .add { display: block; width: 100%; min-height: 50px; border: 0; border-top: 1px solid #efeae2; background: none; color: #2650cf; font: inherit; font-weight: 600; text-align: left; padding: 0; cursor: pointer; }
  .tot { display: flex; justify-content: space-between; border-top: 1px solid #e6e0d6; margin: 0 -16px; padding: 13px 16px; background: #faf8f4; border-radius: 0 0 16px 16px; font-weight: 700; } .card.t { padding-bottom: 0; }
  .btn.two { background: #ebe5da; color: #23221e; } .gap { margin-top: 10px; } .hint { margin: 10px 4px 16px; font-size: 14px; color: #6f6a60; text-align: center; } ul { margin: 4px 0 0; padding-left: 18px; font-weight: 400; }`;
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
  <section class="card"><h2>The work</h2>${p.lines.map((l, i) => `${roomAt(p.lines, i)}<div class="l"><span>${esc(l.item)}${saysOf(l)}${l.qty ? `<small>${esc(l.qty)}</small>` : ""}</span><b>${money(l.amount)}</b></div>`).join("")}</section>
  ${p.rooms.length && !p.lines.some((l) => l.room) ? `<section class="card"><h2>Where</h2>${p.rooms.map((r) => `<div class="l"><span>${esc(r.name)}<small>${esc(r.what)}</small></span></div>`).join("")}</section>` : ""}
  ${ask}`);
}
export const renderNoPO = (words = "This PO isn’t open anymore. Ask the office for a new link.") => shell("Cobblestone", "", `<p>${esc(words)}</p>`);

/* ---------------- (Dec 26, 21:00) looked over first, and asked who can ----------------
 * Two more pages, the same look: the one who looks a PO over before it goes (David) changes what he wants and sends it on,
 * or back; and an installer asked if he can do a job says yes, no, or his own price. The boxes add up as they're typed
 * in (a few lines of script; without it the server adds up the same way, lib/poline) */
const SCRIPT = `(function(){var T=function(n){return n%1?n.toFixed(2):String(n)},N=function(v){var n=parseFloat(String(v||"").replace(/[^0-9.]/g,""));return isNaN(n)?0:n},M=function(n){return"$"+n.toLocaleString("en-US",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})};
document.querySelectorAll("form[data-edit]").forEach(function(f){var g=function(r,n){return r.querySelector('[name="'+n+'"]')};
function add(){var t=0;f.querySelectorAll(".e").forEach(function(r){t+=N(g(r,"pay").value)});f.querySelectorAll("[data-total]").forEach(function(e){e.textContent=M(t)});var o=document.querySelector(".top [data-total]");if(o&&f.hasAttribute("data-main"))o.textContent=M(t);var s=N(f.getAttribute("data-sold")),p=document.querySelector("[data-share]");if(p&&s)p.textContent=Math.round(t/s*100)+"% of the "+M(s)+" estimate"}
f.addEventListener("input",function(e){var r=e.target.closest(".e");if(!r)return;var q=g(r,"qty"),a=g(r,"rate"),p=g(r,"pay"),n=N(q?q.value:r.getAttribute("data-n"));
if(e.target===p){if(a&&n)a.value=N(p.value)?T(Math.round(N(p.value)/n*100)/100):""}else if((e.target===q||e.target===a)&&n&&a&&N(a.value))p.value=String(Math.round(n*N(a.value)));add()});
f.addEventListener("click",function(e){var x=e.target.closest(".x");if(x){x.closest(".e").remove();add()}if(e.target.closest("[data-add]")){var t=f.querySelector("template");t.parentNode.insertBefore(t.content.cloneNode(true),t);var l=f.querySelectorAll(".e");g(l[l.length-1],"item").focus()}});
f.addEventListener("keydown",function(e){if(e.key==="Enter"&&e.target.tagName==="INPUT"){e.preventDefault();e.target.blur()}});
f.addEventListener("submit",function(e){if(f.dataset.gone){e.preventDefault();return}f.dataset.gone="1"})})})()`;
/* (his pay: never sent empty, or as nothing) */
const box = (name: string, label: string, v: string, hint = "") => `<label>${esc(label)}<input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(v)}" placeholder="${esc(hint)}"${name === "pay" ? ` required pattern=".*[1-9].*" title="How much he gets"` : ""}></label>`;
/** a PO's lines in boxes. own: an installer's own price (how much is ours to say) */
function rows(lines: Line[], own = false): string {
  return lines.map((l, i) => {
    const u = unitOf(l);
    const per = /\bLF\b/i.test(u) ? "Per LF" : /\bSF\b/i.test(u) ? "Per SF" : "Each";
    const two = (n: number) => (n % 1 ? n.toFixed(2) : String(n)), rate = l.rate ? two(l.rate) : "", pay = l.amount ? two(l.amount) : "";
    if (own) return `${roomAt(lines, i)}<div class="e" data-n="${l.n || 0}"><input type="hidden" name="k" value="${i}"><div class="n">${esc(l.item)}${saysOf(l)}${l.qty ? `<small>${esc(l.qty)}</small>` : ""}</div><div class="g two">${l.n ? box("rate", per, rate) : `<input type="hidden" name="rate" value="${esc(rate)}">`}${box("pay", "Your price", pay)}</div></div>`;
    return `${roomAt(lines, i)}<div class="e"><input type="hidden" name="k" value="${i}"><input type="hidden" name="item" value="${esc(l.item)}"><div class="n">${esc(l.item)}${saysOf(l)}</div><button class="x" type="button" aria-label="Take ${esc(l.item)} off">×</button><div class="g">${box("qty", l.n && u ? u : "How much", l.n ? String(l.n) : "", l.n ? "" : l.qty)}${box("rate", per, rate)}${box("pay", "Pay", pay)}</div></div>`;
  }).join("");
}
const BLANK = `<template><div class="e"><input type="hidden" name="k" value=""><div class="n"><input class="w" name="item" placeholder="The work" aria-label="The work" maxlength="200"></div><button class="x" type="button" aria-label="Take this line off">×</button><div class="g">${box("qty", "How much", "")}${box("rate", "Rate", "")}${box("pay", "Pay", "")}</div></div></template>`;
/* Enter in a box never sends it: the first button of the form is one that can't */
const NOENTER = `<button disabled hidden></button>`;
const where = (p: { job: string; address?: string; start?: string }) => `<div class="job">${esc(p.job)}</div>${p.address ? `<a href="${esc(mapsTo(p.address))}">${esc(p.address)}</a>` : ""}${p.start ? `<span class="when">Starts ${esc(p.start)}</span>` : ""}`;
const plain = (lines: Line[]) => lines.map((l, i) => `${roomAt(lines, i)}<div class="l"><span>${esc(l.item)}${saysOf(l)}${l.qty ? `<small>${esc([l.qty, l.rate ? `${money(l.rate)} ${/\bLF\b/i.test(l.qty) ? "per LF" : /\bSF\b/i.test(l.qty) ? "per SF" : "each"}` : ""].filter(Boolean).join(" · "))}</small>` : ""}</span><b>${money(l.amount)}</b></div>`).join("");
const placesOf = (r: { name: string; what: string }[]) => (r.length ? `<section class="card"><h2>Where</h2>${r.map((x) => `<div class="l"><span>${esc(x.name)}<small>${esc(x.what)}</small></span></div>`).join("")}</section>` : "");

export type CheckPage = {
  /** who looks it over, who it's for, who made it */
  name: string; to: string; from: string; id: string; job: string; address?: string; start?: string; lines: Line[]; rooms: { name: string; what: string }[];
  /** what the customer pays for it: how much of that this is */
  sold?: number;
  /** already done: sent on or back, or the office moved on without waiting */
  said?: { ok: boolean; day?: string; note?: string; changed?: string[] }; gone?: boolean; /** it goes out again: a change to the PO he has */ change?: boolean;
};
export function renderCheck(p: CheckPage, o: { changed?: boolean; failed?: boolean } = {}): string {
  const total = sumOf(p.lines);
  const share = p.sold ? `<div class="share" data-share>${Math.round((total / p.sold) * 100)}% of the ${money(p.sold)} estimate</div>` : "";
  const top = `<section class="top">${where(p)}<div class="pay">${esc(p.to)}’s pay · ${esc(p.id)}</div><div class="sum" data-total>${money(total)}</div>${share}</section>`;
  const title = `PO to check · ${p.job} · Cobblestone`;
  if (p.said || p.gone) return shell(title, "", `<h1>${p.said ? (p.said.ok ? `It’s on its way to ${esc(p.to)}` : `It’s back with ${esc(p.from)}`) : `${esc(p.to)} has it already`}</h1>
  <div class="said ${p.said?.ok ? "ok" : "nay"}">${p.said ? (p.said.ok ? `You sent it${p.said.day ? ` on ${esc(p.said.day)}` : ""}.` : `You sent it back${p.said.day ? ` on ${esc(p.said.day)}` : ""}.`) : "The office sent it."}${p.said?.note ? `<p>${esc(p.said.note)}</p>` : ""}${p.said?.changed?.length ? `<ul>${p.said.changed.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}</div>
  ${top}<section class="card"><h2>The work</h2>${plain(p.lines)}</section>`);
  return shell(title, `${p.to} · ${money(total)}`, `
  <h1>Hi ${esc(p.name)}, check this PO</h1>
  ${o.changed ? `<div class="said new">The office changed it while you had it open. Here it is now.</div>` : ""}${o.failed ? `<div class="said new">It didn’t go through. Please try again.</div>` : ""}
  ${top}
  <form method="post" data-edit data-main data-sold="${p.sold || 0}">${NOENTER}<input type="hidden" name="v" value="${stampOf(p.lines)}">
  <section class="card t"><h2>The work</h2>${rows(p.lines)}${BLANK}<button class="add" type="button" data-add>+ Add a line</button><div class="tot"><span>Total</span><span data-total>${money(total)}</span></div></section>
  <button class="btn yes" name="do" value="send">Send it to ${esc(p.to)}</button>
  <details class="gap"><summary class="btn">Send it back to ${esc(p.from)}</summary><section class="card" style="padding-bottom:16px"><h2>What should he change?</h2><textarea name="note" maxlength="500" aria-label="A note for ${esc(p.from)}" placeholder="A few words"></textarea><button class="btn no" style="margin:0" name="do" value="back" formnovalidate>Send it back</button></section></details>
  <p class="hint">${p.change ? `${esc(p.to)} has this PO already. He gets the change, and says yes again.` : `Change any number, then send it. ${esc(p.to)} gets it on WhatsApp and by email.`}</p>
  </form>${placesOf(p.lines.some((l) => l.room) ? [] : p.rooms)}<script>${SCRIPT}</script>`);
}

export type AskPage = {
  name: string; job: string; address?: string; start?: string; lines: Line[]; rooms: { name: string; what: string }[];
  answer?: { say: "yes" | "no" | "price"; day?: string; total?: number; reason?: string };
  /** over: he got it, or someone else did */
  over?: "his" | "taken";
};
export function renderAsk(p: AskPage, o: { changed?: boolean; failed?: boolean } = {}): string {
  const total = sumOf(p.lines), a = p.answer;
  const title = `Can you do this job? · ${p.job}`;
  const top = `<section class="top">${where(p)}<div class="pay">Your pay</div><div class="sum">${money(total)}</div></section>`;
  if (p.over) return shell(title, "", `<h1>${p.over === "his" ? `The job is yours, ${esc(p.name)}` : "This job is taken"}</h1><div class="said ${p.over === "his" ? "ok" : "nay"}">${p.over === "his" ? "Your PO comes on WhatsApp and by email. Open it to accept." : `Thank you for answering, ${esc(p.name)}. We’ll ask you again for the next one.`}</div>`);
  const said = a ? `<div class="said ${a.say === "no" ? "nay" : "ok"}">${a.say === "yes" ? "You said you can do it" : a.say === "price" ? "You sent your price" : "You said you can’t do it"}${a.day ? ` on ${esc(a.day)}` : ""}${a.say === "price" ? `: ${money(a.total || 0)}` : ""}.<p>${a.say === "no" ? esc(a.reason || "The office has your answer.") : "We tell you if the job is yours. Please don’t start before you have the PO."}</p></div>` : "";
  const yes = `<form method="post"><input type="hidden" name="v" value="${stampOf(p.lines)}"><button class="btn yes" name="do" value="yes">Yes, I can do it</button></form>`;
  const price = `<details class="gap"><summary class="btn">My price is different</summary><form method="post" data-edit>${NOENTER}<input type="hidden" name="v" value="${stampOf(p.lines)}"><section class="card t"><h2>Your price</h2>${rows(p.lines, true)}<div class="tot"><span>Total</span><span data-total>${money(total)}</span></div></section>
    <textarea name="note" maxlength="500" aria-label="Why" placeholder="Why? A few words help"></textarea><button class="btn no" name="do" value="price">Send my price</button></form></details>`;
  const no = `<details class="gap"><summary class="btn">I can’t do it</summary><form method="post" class="card"><input type="hidden" name="v" value="${stampOf(p.lines)}">
      <fieldset><legend>Why not?</legend>${NO_REASONS.filter((r) => r !== "Price too low").map((r) => `<label class="r"><input type="radio" name="reason" value="${esc(r)}" required>${esc(r)}</label>`).join("")}</fieldset>
      <textarea name="note" maxlength="500" aria-label="Tell us more" placeholder="Tell us more, if you want"></textarea><button class="btn no" name="do" value="no">Send my answer</button></form></details>`;
  return shell(title, `Your pay: ${money(total)}`, `
  <h1>Hi ${esc(p.name)}, can you do this job?</h1>
  ${o.changed ? `<div class="said new">The office changed the prices. Please look again.</div>` : ""}${o.failed ? `<div class="said new">Your answer didn’t go through. Please try again.</div>` : ""}${said}
  ${top}
  <section class="card"><h2>The work</h2>${plain(p.lines)}</section>${placesOf(p.lines.some((l) => l.room) ? [] : p.rooms)}
  ${a ? `<details><summary class="btn">Change my answer</summary>${yes}${price}${no}</details>` : `${yes}${price}${no}<p class="hint">This isn’t a PO yet. We tell you if the job is yours.</p>`}
  <script>${SCRIPT}</script>`);
}
