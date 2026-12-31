/* (Dec 29, 10:34, Jacob: "once he gets it, he should see the same thing that I do, right? … so he can edit it with a click of a
 * button, and beautiful … you should see the total, estimate PO the whole time, so you can see the ratio as you adjust things")
 * The page a PO's link opens for whoever approves it (David): the PO the way the office sees it. The job on Cobblestone's green,
 * the work area by area with the estimate beside his pay, every number a box, many changed at once, and at the foot, in
 * sight the whole time, the total, how much of the estimate it is, and its two buttons. Plain HTML; served by
 * pocheck.server, shown before it goes by sendpo */
import { bulkGroups, isFloor, isWall, stoneOf } from "@/tileos/features/pobulk";
import { memoSays } from "./memo";
import { areaParts, byFloor, underFloor } from "./estheads";
import { esc } from "./visitpage";
import { briefOf, cash as money, stampOf, sumBefore, sumOf, unitOf, type Line } from "./poline";
import { head, perOf, plain, SCRIPT, shell, told } from "./popage";
import { noPriceYet } from "./unpaid";

export type CheckPage = {
  /** who looks it over, who it's for, who made it */
  name: string; to: string; from: string; id: string; job: string; address?: string; start?: string; lines: Line[]; rooms?: { name: string; what: string }[];
  /** what the customer pays for it: in all, for each line (0: it's in another line's price), and for a room priced as one */
  sold?: number; est?: { lines: number[]; rooms?: Record<string, number> };
  /** the most of it installers should get (a percent), and whoever else has a PO on the job */
  limit?: number; also?: { sum: number; who: string };
  /** already done: sent on or back, or the office moved on without waiting */
  said?: { ok: boolean; day?: string; note?: string; changed?: string[]; /** what it came to before he changed it */ before?: number; /** he sent it back, and the installer has it since */ out?: boolean; /** (Dec 30) he approved it, and it isn't with the installer yet */ left?: boolean }; gone?: boolean; /** it goes out again: a change to the PO he has */ change?: boolean;
  /** (Dec 30) WhatsApp goes by hand (lib/wahand): once he approves it, whoever made it sends it on */ hand?: boolean;
};

const COLS = "minmax(0,1fr) 92px 84px 96px 78px 32px";
const CSS = `
  .ck { background: #f9f8f5; } .ck main { max-width: 44rem; } .ck main.has { padding-bottom: 210px; } .ck .hd h1 { overflow-wrap: anywhere; }
  .ov { color: #ffb3a0 !important; } i.ov { background: #f0937d !important; }
  .tl { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 0 0 8px 4px; font-size: 15px; color: #6f6a60; } .tl button { min-height: 44px; border: 0; background: none; padding: 0 4px; font: inherit; font-weight: 600; color: #1f43b0; cursor: pointer; }
  .tl .bb { margin-left: auto; min-height: 42px; padding: 0 16px; border-radius: 12px; background: #ebe5dc; color: #23221e; }
  .ch { display: none; }
  /* (Dec 30, 18:47, Jacob, about the PO: "cleaner, more crispy") one sheet, the areas under each other on it, the same as in Tile OS */
  .ck .a { margin: 0; border: 1px solid #e0dad0; border-top-width: 0; border-radius: 0; overflow: hidden; background: #fcfbf9; } .ck .a:first-of-type { border-top-width: 1px; border-radius: 12px 12px 0 0; } .ck .a:last-of-type { border-radius: 0 0 12px 12px; } .ck .a:first-of-type:last-of-type { border-radius: 12px; } .ck [data-fl] { margin-bottom: 12px; }
  .ck .a > summary, .ck .a[open] > summary { min-height: 54px; background: #ebf2ed; color: #243d33; } .ck .a > summary small, .ck .a[open] > summary small { color: #5a7a6c; font-weight: 400; } .ck .a > summary > b { text-align: right; } .ck .a > summary > b small { font-weight: 400; }
  .ck .fl { margin: 22px 0 8px; padding: 0 16px 0 4px; border: 0; } .ck div:first-child > .fl { margin-top: 6px; padding-top: 0; } .ck .fl .sd { display: none; }
  .ck .e { border-top: 1px solid #ebe6de; } .ck .a > summary + .e { border-top: 0; } .ck .n { font-weight: 500; padding-right: 40px; } .es { color: #6f6a60; }
  .ck .g label { position: relative; font-size: 13px; } .ck .g .m::before { content: "$"; position: absolute; left: 12px; bottom: 11px; font-size: 16px; color: #8d877c; } .ck .g .np:has(input:placeholder-shown:not(:focus))::before { content: ""; } .ck .np input::placeholder { color: #6f6a60; opacity: 1; }
  .ck .e input:not([type=hidden]):not(.w) { border-color: transparent; background: #f1ede7; text-align: right; } .ck .e input:focus:not(.w) { background: #fff; border-color: #3f6b58; } .ck .e input:placeholder-shown[required] { background: #fbefd9; }
  .ck .lit { background: #eff6f1; }
  .bk { margin: 0 0 14px; padding: 16px; border: 1px solid #b9cfc3; border-radius: 16px; background: #eff5f1; } .bk[hidden] { display: none; }
  .bk h2 { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; color: #243d33; } .bk h2 button { width: 44px; height: 44px; margin: -11px -11px -11px 0; border: 0; background: none; font: 400 25px/1 sans-serif; color: #5a7a6c; cursor: pointer; }
  .bk .bg { display: grid; grid-template-columns: 1fr 7.5rem; gap: 8px; } .bk .bg select:first-child { grid-column: 1 / -1; }
  .bk select, .bk .v { width: 100%; height: 48px; border: 1px solid #ddd6ca; border-radius: 12px; background: #fff; padding: 0 12px; font: inherit; font-size: 16px; color: #23221e; } .bk .v { text-align: right; }
  .bk .btn { margin-top: 10px; } .bk .btn:disabled { opacity: .45; } .did { display: flex; align-items: center; gap: 12px; margin: 0 0 14px; padding: 12px 16px; border-radius: 14px; background: #dfece5; color: #243d33; } .did[hidden] { display: none; } .did span { flex: 1; } .did button { min-height: 32px; border: 0; background: none; font: inherit; font-weight: 600; color: #1f43b0; cursor: pointer; }
  .ck .add { margin: 0 0 8px; border: 0; width: auto; }
  .new { margin: 0 0 12px; border: 1px solid #e0dad0; border-radius: 16px; overflow: hidden; background: #fcfbf9; } .new:not(:has(.e)) { display: none; } .new .e:first-child { border-top: 0; }
  .ck .bar { background: #f9f8f5; -webkit-backdrop-filter: none; backdrop-filter: none; }
  .tb { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 46px; padding: 6px 16px 9px; margin-bottom: 10px; border-radius: 14px; overflow: hidden; background: #2c4a3e; color: #f6f3ec; font-weight: 600; font-variant-numeric: tabular-nums; }
  .tb .t0, .tb .t3 { display: none; } .tb .t1 { order: -1; font-size: 18px; } .tb .t2 { font-size: 15px; font-weight: 400; color: #b3c9bd; } .tb .t2 b { font-size: 17px; color: #f6f3ec; }
  .tb s { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: rgba(255,255,255,.12); } .tb s i { display: block; height: 100%; background: #a9dcc0; transition: width .3s; } .tb s u { position: absolute; top: 0; width: 3px; height: 100%; background: #243d33; }
  .bt { display: flex; gap: 10px; } .bt .no { width: auto; flex: none; } .bt .btn { font-size: 16px; } .btn small { display: block; margin-top: 1px; font-size: 13px; font-weight: 400; opacity: .8; }
  @media (min-width: 900px) {
    .ck { display: grid; grid-template-columns: 21rem minmax(0, 1fr); align-items: start; }
    .ck .hd { position: sticky; top: 0; height: 100vh; } .ck .in { padding: 30px 28px; } .ck .hd > svg { right: auto; left: -110px; bottom: -80px; height: 330px; }
    .ck main { max-width: 66rem; margin: 0; padding: 28px 32px 0; } .ck main.has { padding-bottom: 180px; } .ck .bar { left: 21rem; padding: 12px 32px 18px; } .ck .bar > * { max-width: 62rem; margin-left: 0; }
    .ck .hi { margin: 0 0 6px 17px; } .tl { margin-left: 17px; } .hint { display: none; }
    .ch { display: grid; grid-template-columns: ${COLS}; gap: 12px; position: sticky; top: 0; z-index: 2; padding: 10px 17px 8px; background: #f9f8f5; font-size: 13px; font-weight: 500; color: #6f6a60; text-align: right; } .ch :first-child { text-align: left; } .ch :nth-child(2), .ch :nth-child(3), .ch :nth-child(4) { padding-right: 9px; }
    .ck .a > summary, .ck .a[open] > summary { display: grid; grid-template-columns: 16px minmax(0,1fr) 96px 78px 32px; gap: 12px; min-height: 42px; padding: 6px 16px; } .ck .a > summary::after { order: -1; margin: -5px 0 0 2px; border-color: #3f6b58; } .ck .a[open] > summary::after { margin-top: 4px; } .ck .a > summary > b { padding-right: 9px; } .ck .a > summary > b small { display: none; }
    .ck .fl { display: grid; grid-template-columns: minmax(0,1fr) 96px 78px 32px; gap: 12px; padding: 0 17px; } .ck .fl [data-fsum] { padding-right: 9px; text-align: right; } .ck .fl .sd { display: block; text-align: right; font-size: 15px; font-weight: 400; color: #5a7a6c; }
    .ck .a > summary .sd { display: block; text-align: right; font-size: 15px; font-weight: 400; font-variant-numeric: tabular-nums; color: #5a7a6c; }
    .ck .e { display: grid; grid-template-columns: ${COLS}; gap: 12px; align-items: center; min-height: 40px; padding: 3px 16px; } .ck .n { padding: 0; font-weight: 400; } .ck .n .mm { display: inline; margin-left: 10px; } .ck .es { display: none; }
    .ck .g { display: contents; } .ck .g label { font-size: 0; } .ck .g .m::before { left: 9px; bottom: 6px; font-size: 14px; } .ck .q[data-u]::after { content: attr(data-u); position: absolute; right: 9px; bottom: 5px; font-size: 14px; color: #6f6a60; } .ck .q[data-u] input { padding-right: 32px !important; }
    .ck .a > summary > span > small, .ck .a[open] > summary > span > small { display: inline; margin-left: 10px; } .ck .e .x { opacity: 0; } .ck .e:hover .x, .ck .e .x:focus-visible { opacity: 1; }
    .ck .e input:not([type=hidden]) { height: 32px; margin: 0; border-radius: 9px; padding: 0 9px; font-size: 15px; } .ck .e .ec { order: 5; text-align: right; font-size: 15px; color: #6f6a60; font-variant-numeric: tabular-nums; } .ck .x { order: 6; position: static; width: 32px; height: 32px; font-size: 21px; }
    .bk .bg { grid-template-columns: 1.3fr 1.1fr 8rem; } .bk .bg select:first-child { grid-column: auto; } .bk .btn { width: auto; margin-left: auto; min-height: 42px; }
    .tb { display: grid; grid-template-columns: minmax(0,1fr) 96px 78px 32px; gap: 12px; padding: 8px 17px 12px; } .tb .t0 { display: inline; margin-right: 16px; } .tb .t1 { order: 0; padding-right: 9px; text-align: right; font-size: 17px; } .tb .t3 { display: block; text-align: right; font-size: 15px; font-weight: 400; color: #b3c9bd; }
    .bt { justify-content: flex-end; } .bt .btn { width: auto; min-height: 46px; padding: 8px 22px; } }
  /* a computer: a number reads like a number, "$1,184". Its box is there when its line is pointed at, and while it's typed in. (A browser
     that can't fit a box to what's in it keeps the boxes) */
  @media (min-width: 900px) { @supports (field-sizing: content) {
    .ck .e .g label { display: flex; align-items: baseline; justify-content: flex-end; height: 32px; line-height: 32px; padding: 0 9px; border-radius: 9px; cursor: text; } .ck .e:hover .g label { background: #f1ede7; } .ck .e .g label:focus-within { background: #fff; box-shadow: 0 0 0 1px #3f6b58, 0 0 0 4px #dfece5; } .ck .e .g label:has(input:placeholder-shown[required]) { background: #fbefd9; }
    .ck .e .g .m::before { position: static; font-size: 15px; color: #23221e; } .ck .e .g .m:has(input:placeholder-shown)::before { color: #8d877c; } .ck .e .g .q[data-u]::after { position: static; margin-left: 4px; font-size: 15px; color: #23221e; }
    .ck .e .g input:not([type=hidden]) { width: auto; min-width: 8px; height: 32px; line-height: 32px; padding: 0 !important; border: 0; border-radius: 0; background: none !important; box-shadow: none; outline: 0; field-sizing: content; text-align: left; } } }
  @media (max-width: 899.98px) { .ec, .a > summary .sd, .wide { display: none; } }
  @media (min-width: 900px) { .slim { display: none; } }`;

/* the boxes' script (popage) adds everything up as it's typed. This one: every area opened or closed, many changed at once
   (with a way back), and the note that goes with sending it back */
const MORE = `(function(){var f=document.getElementById("f");if(!f)return;var q=function(s,r){return (r||f).querySelector(s)},all=function(s,r){return Array.prototype.slice.call((r||f).querySelectorAll(s))};
var N=function(v){var n=parseFloat(String(v||"").replace(/[^0-9.]/g,""));return isNaN(n)?0:n},T=function(n){n=Math.round(n*100)/100;return n.toLocaleString("en-US",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})},box=function(r,n){return r.querySelector('[name="'+n+'"]')},add=function(){f.dispatchEvent(new Event("adds"))};
var tg=q("[data-all]"),say=function(){if(tg)tg.textContent=all("details.a").every(function(d){return d.open})?"Close all":"Open all"};
if(window.innerWidth>=900)all("details.a").forEach(function(d){d.open=true});say();f.addEventListener("toggle",say,true);
if(tg)tg.addEventListener("click",function(){var o=tg.textContent==="Open all";all("details.a").forEach(function(d){d.open=o});say()});
var b=q(".bk"),w=q("[data-what]"),h=q("[data-how]"),v=q("[data-val]"),go=q("[data-go]"),did=q(".did"),was=null;
var rows=function(){return all(".e").filter(function(r){return(" "+(r.getAttribute("data-g")||"all")+" ").indexOf(" "+w.value+" ")>=0&&!(w.value==="all"&&r.querySelector(".np")&&!N(box(r,"pay").value))&&(h.value!=="rate"||N(box(r,"qty").value))&&(h.value!=="less"||(r.getAttribute("data-u")==="SF"&&N(box(r,"qty").value)))})};
var ask=function(){var n=rows().length;go.disabled=!(N(v.value)>0&&n);go.textContent=n?"Change "+n+(n===1?" line":" lines"):"Nothing to change that way"};
q("[data-bulk]").addEventListener("click",function(){b.hidden=!b.hidden;if(!b.hidden){ask();v.focus()}});q("[data-shut]").addEventListener("click",function(){b.hidden=true});
[w,h,v].forEach(function(e){e.addEventListener("input",ask);e.addEventListener("change",ask)});v.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();if(!go.disabled)go.click()}});
go.addEventListener("click",function(){var x=N(v.value),l=rows(),k=h.value,off=1-Math.min(100,x)/100;was=l.map(function(r){return[r,box(r,"qty").value,box(r,"rate").value,box(r,"pay").value]});all(".lit").forEach(function(r){r.classList.remove("lit")});
l.forEach(function(r){var a=box(r,"qty"),c=box(r,"rate"),p=box(r,"pay"),n=N(a.value),y=N(c.value);
if(k==="rate"){c.value=T(x);p.value=T(Math.round(n*x))}else if(k==="less"){n=n*off;n=n>=100?Math.round(n):Math.round(n*10)/10;a.value=T(n);p.value=T(Math.round(y?n*y:N(p.value)*off))}else{var z=1+(k==="up"?x:-x)/100;if(y&&n){y=Math.max(0,Math.round(y*z*100)/100);c.value=T(y);p.value=T(Math.round(n*y))}else p.value=T(Math.max(0,Math.round(N(p.value)*z)))}r.classList.add("lit")});
add();b.hidden=true;v.value="";q("span",did).textContent=l.length+(l.length===1?" line":" lines")+" changed.";did.hidden=false});
q("button",did).addEventListener("click",function(){(was||[]).forEach(function(z){box(z[0],"qty").value=z[1];box(z[0],"rate").value=z[2];box(z[0],"pay").value=z[3];z[0].classList.remove("lit")});add();did.hidden=true});
var all0=function(){return all(".e input").filter(function(i){return i.name!=="k"}).map(function(i){return i.value}).join("|")},at0=all0(),mine=function(){var y=all0()!==at0;[].slice.call(document.querySelectorAll("[data-mine]")).forEach(function(x){x.hidden=!y})};f.addEventListener("input",mine);f.addEventListener("adds",mine);f.addEventListener("click",function(){setTimeout(mine,0)});
document.addEventListener("click",function(e){if(!e.target.closest("[data-back]"))return;var d=document.getElementById("back");d.open=true;d.scrollIntoView({block:"center",behavior:"smooth"});q("textarea",d).focus({preventScroll:true})})})()`;

/* (Dec 30, 18:55, Jacob opened the link after David had answered: "why does it look like this weird?… It's supposed to go directly to
 * the person, it's supposed to come back to me. What's the story?") One page for whoever opens it then: who did what, who has it
 * now, what changed (each kind of change once), and the way on for the office */
const SAID = `
  .st { display: flex; gap: 14px; padding: 18px; } .st > i { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 40px; background: #ebe5da; color: #44413a; } .st.ok > i { background: #2c4a3e; color: #f7f4ed; } .st svg { width: 21px; height: 21px; }
  .st h2 { font-size: 19px; line-height: 1.3; letter-spacing: -.01em; } .st p { margin-top: 3px; color: #6f6a60; } .st q { display: block; quotes: none; margin-top: 10px; padding-left: 12px; border-left: 3px solid #b9cfc3; }
  .next { padding: 0 18px 18px; } .next .btn { text-decoration: none; } .next p { margin-top: 10px; font-size: 15px; color: #6f6a60; text-align: center; }
  .cg h2, .wk { padding: 15px 18px 13px; border-bottom: 1px solid #e6e0d6; font-size: 17px; font-weight: 600; } .wk { padding: 0; margin: 26px 4px 10px; border: 0; }
  .cg div { display: flex; align-items: baseline; gap: 14px; padding: 12px 18px; border-top: 1px solid #efeae2; } .cg h2 + div { border-top: 0; } .cg div > span { flex: 1; min-width: 0; overflow-wrap: anywhere; } .cg small { display: block; font-size: 14px; color: #6f6a60; }
  .cg b { white-space: nowrap; font-variant-numeric: tabular-nums; } .cg b i { font-style: normal; font-weight: 400; color: #8d877c; } .cg b.wrap { white-space: normal; text-align: right; font-weight: 500; } .cg .sm { background: #faf8f4; font-weight: 600; }`;
const DONE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5.500 12.500 4.200 4.200 9-9.400"/></svg>`, BACK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6 4 11l5 5"/><path d="M4.500 11H14a6 6 0 0 1 6 6v1.500"/></svg>`;
/** it's answered: by him, or the office went on without waiting */
function answered(p: CheckPage, share: string): string {
  const total = sumOf(p.lines), to = esc(p.to), from = esc(p.from), he = esc(p.name), x = p.said, list = briefOf(x?.changed, p.lines), before = x?.before ?? (list.length ? sumBefore(x?.changed, p.lines) : undefined);
  const day = x?.day ? `${esc(x.day)}. ` : "", waits = !!x && !x.ok && !x.out;
  const top = !x ? [DONE, `The office sent it to ${to} already.`, "There’s nothing to do here."] : x.ok ? [DONE, `${he} approved it.`, `${day}${x.left ? `${from} sends it to ${to}.` : `${to} has it now.`}`] : [BACK, `${he} sent it back to ${from}.`, `${day}${x.out ? `${from} sent it to ${to} since.` : `${to} doesn’t have it yet.`}`];
  return shell({
    title: `${p.to}’s PO · ${p.job}`, cls: "dn", css: SAID, head: head(p, `${p.to}’s pay · ${p.id}`, total, { shareHtml: share }),
    body: `<section class="card"><div class="st${waits ? "" : " ok"}"><i>${top[0]}</i><div><h2>${top[1]}</h2><p>${top[2]}</p>${x?.note ? `<q>${esc(x.note)}</q>` : ""}</div></div>${waits ? `<div class="next"><a class="btn yes" href="/?open=${encodeURIComponent(JSON.stringify({ t: "ipo", id: p.id }))}#/today">Open it in Tile OS</a><p>${from}, ${list.length ? `${he}’s changes are in it. Send` : "send"} it to ${to} from there.</p></div>` : ""}</section>${list.length ? `<section class="card cg"><h2>What ${he} changed</h2>${list.map((c) => `<div><span>${esc(c.what)}${c.at ? `<small>${esc(c.at)}</small>` : ""}</span><b${c.from ? "" : ` class="wrap"`}>${c.from ? `<i>${esc(c.from)} → </i>` : ""}${esc(c.to)}</b></div>`).join("")}${before && before !== total ? `<div class="sm"><span>${to}’s pay</span><b><i>${money(before)} → </i>${money(total)}</b></div>` : ""}</section>` : ""}${list.length ? `<h2 class="wk">The PO now</h2>` : ""}${plain(p.lines, total)}`,
  });
}

const two = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const cell = (name: string, label: string, v: string, o: { cls?: string; unit?: string; hint?: string; /** (Dec 31) there's no pay for it, and that's fine */ free?: boolean } = {}) => `<label class="${o.cls || "m"}"${o.unit ? ` data-u="${esc(o.unit)}"` : ""}>${esc(label)}<input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(v)}" placeholder="${esc(o.hint || " ")}"${name === "pay" && !o.free ? ` required pattern=".*[0-9].*" title="How much he gets. 0 is no pay"` : ""}></label>`;
const BLANK = `<template><div class="e" data-g="all"><input type="hidden" name="k" value=""><div class="n"><input class="w" name="item" placeholder="The work" aria-label="The work" maxlength="200"></div><button class="x" type="button" aria-label="Delete this line">×</button><div class="g">${cell("qty", "How much", "", { cls: "q" })}${cell("rate", "Rate", "")}${cell("pay", "Pay", "")}</div><span class="ec"></span></div></template>`;

export function renderCheck(p: CheckPage, o: { changed?: boolean; failed?: boolean } = {}): string {
  const total = sumOf(p.lines), to = esc(p.to), from = esc(p.from), limit = p.limit || 50, with1 = total + (p.also?.sum || 0), pct = p.sold ? Math.round((with1 / p.sold) * 100) : 0, over = pct > limit;
  const share = p.sold ? `<b data-pct${over ? ` class="ov"` : ""}>${pct}%</b> of the ${money(p.sold)} estimate${p.also ? `, with ${esc(p.also.who)}` : ""}` : "";
  const title = `${p.to}’s PO · ${p.job}`;
  if (p.said || p.gone) return answered(p, share);
  /* the kinds of work, for many at once: the same groups as the office's */
  const groups = bulkGroups(p.lines), code = new Map(groups.filter((g) => /^(?:item|stone):/.test(g.what)).map((g, i) => [g.what, `i${i}`]));
  const kindOf = (l: Line) => ["all", isFloor(l) ? "floors" : "", isWall(l) ? "walls" : "", code.get(`item:${l.itemId || l.item.trim().toLowerCase()}`) || "", code.get(`stone:${stoneOf(l)}`) || ""].filter(Boolean).join(" ");
  const est = (i: number) => p.est?.lines[i] || 0;
  /* (Dec 30, 20:34) what matters of the estimate's memo, the same as the office sees */
  const says = (l: Line, i: number) => memoSays(l.note, l.item, p.lines.some((x, k) => k !== i && x.item === l.item && (x.room || "") === (l.room || "")));
  const line = (l: Line, i: number) => {
    const u = unitOf(l), per = perOf(u).replace(/^./, (c) => c.toUpperCase()), e = est(i);
    return `<div class="e" data-g="${kindOf(l)}"${/^SF$/i.test(u) ? ` data-u="SF"` : ""}><input type="hidden" name="k" value="${i}"><input type="hidden" name="item" value="${esc(l.item)}"><div class="n">${esc(l.item)}${says(l, i) ? `<small class="mm">${told(says(l, i))}</small>` : ""}${e ? `<small class="es">Estimate ${money(e)}</small>` : ""}</div><button class="x" type="button" aria-label="Delete ${esc(l.item)}">×</button><div class="g">${cell("qty", l.n && u ? u : "How much", l.n ? two(l.n) : "", { cls: "q", unit: l.n ? u : "", hint: l.n ? "" : l.qty })}${cell("rate", per, l.rate ? two(l.rate) : "", l.free && !l.amount ? { cls: "m np" } : {})}${cell("pay", "Pay", l.amount ? two(l.amount) : "", l.free && !l.amount ? { cls: "m np", free: true, hint: "No pay" } : {})}</div><span class="ec">${e ? money(e) : ""}</span></div>`;
  };
  const areas: { room: string; floor: string; at: number[] }[] = [];
  p.lines.forEach((l, i) => { const r = (l.room || "").trim(); let a = areas.find((x) => x.room.toLowerCase() === r.toLowerCase()); if (!a) areas.push((a = { room: r, floor: "", at: [] })); a.floor ||= l.floor || ""; a.at.push(i); });
  const few = areas.length <= 2 && p.lines.length <= 8, named = areas.length > 1 || !!areas[0]?.room;
  const soldIn = (a: (typeof areas)[number]) => a.at.reduce((k, i) => k + est(i), 0) + (p.est?.rooms?.[a.room.toLowerCase()] || 0), payIn = (at: number[]) => money(at.reduce((k, i) => k + (Number(p.lines[i].amount) || 0), 0));
  /* (Dec 29, 17:18) floor by floor, the way the estimate is */
  const work = byFloor(areas).map((f) => `<div data-fl>${f.floor ? `<h2 class="fl"><span>${esc(f.floor)}</span><span data-fsum>${payIn(f.areas.flatMap((a) => a.at))}</span><span class="sd">${p.est ? money(f.areas.reduce((k, a) => k + soldIn(a), 0)) : ""}</span></h2>` : ""}${f.areas.map((a) => {
    const r = underFloor(a.room, f.floor), w = r ? areaParts(r) : { name: named && !a.room ? "More work" : "The work", more: "" }, n = a.at.length;
    const sold = soldIn(a), bare = a.at.some((i) => noPriceYet(p.lines[i]));
    return `<details class="a"${few || bare ? " open" : ""}><summary><span>${esc(w.name)}<small>${told([w.more, a.at.map((i) => p.lines[i].about).find(Boolean), `${n}\u00a0${n === 1 ? "line" : "lines"}`].filter(Boolean).join(" · "))}</small></span><b><span data-asum>${payIn(a.at)}</span>${sold ? `<small>of ${money(sold)}</small>` : ""}</b><span class="sd">${sold ? money(sold) : ""}</span></summary>${a.at.map((i) => line(p.lines[i], i)).join("")}</details>`;
  }).join("")}</div>`).join("");
  return shell({
    title, cls: "ck", css: CSS, sub: `${money(total)}. Open it to approve it or change it.`, head: head(p, `${p.to}’s pay · ${p.id}`, total, { live: true, shareHtml: share }),
    body: `${o.changed ? `<div class="said new">The office changed it while you had it open. Here it is now.</div>` : ""}${o.failed ? `<div class="said new">It didn’t go through. Please try again.</div>` : ""}<p class="hi">Hi ${esc(p.name)}, ${p.change ? `${to} has this PO already. This is a change to it, for you to approve.` : `this one is for you to approve. Then ${p.hand ? `${from} sends it to ${to}` : `it goes right to ${to}`}.`}${few ? " Tap any number to change it." : `<span class="slim"> Tap an area to open it, and any number to change it.</span><span class="wide"> Tap any number to change it.</span>`}</p>
  <form method="post" id="f" data-edit data-main data-sold="${p.sold || 0}" data-limit="${limit}" data-also="${p.also?.sum || 0}"><button disabled hidden></button><input type="hidden" name="v" value="${stampOf(p.lines)}">
  <div class="tl"><span>${areas.length} ${areas.length === 1 ? "area" : "areas"}</span>${areas.length > 1 ? `<button type="button" data-all>Open all</button>` : ""}<button type="button" class="bb" data-bulk>Bulk edit</button></div>
  <section class="bk" hidden><h2>Bulk edit<button type="button" data-shut aria-label="Close">×</button></h2><div class="bg"><select data-what aria-label="What to change">${groups.map((g) => `<option value="${code.get(g.what) || g.what}"${g.what === "floors" ? " selected" : ""}>${g.under ? "\u00a0\u00a0\u00a0\u00a0" : ""}${esc(g.label)} (${g.lines})</option>`).join("")}</select><select data-how aria-label="How"><option value="rate">Set the rate to $</option><option value="down">Lower the pay by %</option><option value="up">Raise the pay by %</option><option value="less">Lower the square feet by %</option></select><input class="v" data-val inputmode="decimal" autocomplete="off" placeholder="0" aria-label="How much"></div><button type="button" class="btn yes" data-go disabled>Change them</button></section>
  <div class="did" hidden><span></span><button type="button">Undo</button></div>
  <div class="ch"><span>Work</span><span>Qty</span><span>Rate</span><span>Pay</span><span>${p.est ? "Estimate" : ""}</span><span></span></div>
  ${work}<div class="new">${BLANK}</div><button class="add" type="button" data-add>+ Add a line</button>
  <details class="x1" id="back"><summary>Send it back to ${from}</summary><section class="card pad"><h2>${from} gets it back. ${to} doesn’t get it yet.</h2><textarea name="note" maxlength="500" aria-label="A note for ${from}" placeholder="A few words for ${from}"></textarea><button class="btn no" name="do" value="back" formnovalidate><span>Send it back<small>to ${from}<span data-mine hidden>, with your changes</span></small></span></button></section></details>
  </form><script>${SCRIPT}</script><script>${MORE}</script>`,
    bar: `<div class="tb"><span class="t2"><span class="t0" style="font-weight:600;font-size:17px;color:#f6f3ec">Total</span>${p.sold ? `<b data-pct${over ? ` class="ov"` : ""}>${pct}%</b> of ${money(p.sold)}` : ""}</span><span class="t1" data-total>${money(total)}</span><span class="t3">${p.sold ? money(p.sold) : ""}</span>${p.sold ? `<s><i data-ratio${over ? ` class="ov"` : ""} style="width:${Math.min(100, pct)}%"></i><u style="left:${limit}%"></u></s>` : ""}</div><div class="bt"><button type="button" class="btn no" data-back>Back to ${from}</button><button class="btn yes" form="f" name="do" value="send"><span>${p.hand ? `Approve<small>${from} sends it to ${to}` : `Approve and send<small>to ${to}`}<span data-mine hidden>, with your changes</span></small></span></button></div>`,
  });
}
