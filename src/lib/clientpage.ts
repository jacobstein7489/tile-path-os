/* (Dec 31, 16:57, Jacob: "I want to know if the vendor and the GC's portal is worked out") A builder's own page, drawn: plain HTML, no server-only
 * code (lib/client.server serves it, the office's window shows it). Always the same link, no sign-in: what waits for his yes, each of his
 * projects (how it stands, room by room, the updates he was sent), and his invoices. Cobblestone's green, like a PO's page.
 * Nothing of ours is on it: no costs, no installer's pay, no %, no notes, nothing that wasn't sent to him */
import { esc } from "./visitpage";
import { money, shell } from "./popage";

/** what waits for his yes: an estimate, or a change order */
export type ClientAsk = {
  k: "est" | "co"; id: string; /** "1880", "CO-004" */ no: string; /** whose it is, when he has a few */ job?: string;
  /** "Boys bath walls": what it's for */ what: string; /** a change: what was planned, and what's asked */ from?: string; to?: string;
  amount: number; /** the day it was sent */ day?: string; /** the estimate itself, on paper */ see?: string;
  /** he said not yet, and why */ said?: string;
};
export type ClientUpdate = { /** "Tuesday, December 29" */ day: string; words: string; link?: string; see?: string };
export type ClientStand = "on" | "soon" | "hold" | "touch";
export type ClientJob = {
  id: string; name: string; address?: string; /** what the address says beyond the name: "Toms River, NJ 08753" */ place?: string; stand: ClientStand; /** "Starts Jan 6" */ when?: string;
  rooms: { name: string; stage: "none" | "prep" | "install" | "grout" | "done" }[]; /** the newest first */ updates: ClientUpdate[];
};
export type ClientBill = { no: string; job?: string; total: number; /** still to pay */ left: number; /** "Oct 25" */ due?: string; late?: boolean; day?: string; pay?: string };
export type ClientView = {
  name: string; /** one project's own page: its name is on top already */ one?: boolean; asks: ClientAsk[]; jobs: ClientJob[]; /** the finished ones, by name */ done: string[];
  /** to pay, and paid */ bills: ClientBill[]; paid: ClientBill[]; /** QuickBooks didn't answer just now */ later?: boolean;
  /** the office's WhatsApp number */ office?: string;
};
/** what the page was opened with: how it read when he pressed */
export const askStamp = (a: Pick<ClientAsk, "k" | "id" | "amount">) => `${a.k}-${a.id}-${Math.round(a.amount * 100)}`;

export const STAND: Record<ClientStand, string> = { on: "Installing", soon: "Getting ready", hold: "On hold", touch: "Touch-ups" };
const STAGE: Record<ClientJob["rooms"][number]["stage"], string> = { none: "Not started", prep: "Prep", install: "Tiling", grout: "Grouting", done: "Done" };
const ORDER = ["done", "grout", "install", "prep", "none"] as const;
const CSS = `
  .cl { background: #f4f1ec; } .cl .hd h1 { margin-top: 20px; font-size: 27px; } .cl main { padding-top: 18px; }
  .toc { margin: 16px -8px -8px; padding: 0; list-style: none; } .toc a { display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 6px 8px; border-top: 1px solid rgba(255,255,255,.13); color: #f3f0e8; font-weight: 600; text-decoration: none; } .toc li:first-child a { border-top: 0; }
  .toc span { flex: 1; min-width: 0; overflow-wrap: anywhere; } .toc small { flex: none; font-size: 14px; font-weight: 400; color: #b3c9bd; }
  .sec { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; margin: 28px 4px 10px; font-size: 20px; letter-spacing: -.015em; } .sec:first-child { margin-top: 4px; } .sec span { font-size: 16px; font-weight: 400; letter-spacing: 0; color: #6f6a60; font-variant-numeric: tabular-nums; }
  .ask { margin: 0 0 14px; padding: 16px; border: 1px solid #cfdfd6; border-radius: 18px; background: #fff; } .at { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; } .at div { min-width: 0; overflow-wrap: anywhere; } .at small { display: block; font-size: 15px; color: #6f6a60; } .at h3 { margin: 1px 0 0; font-size: 18px; line-height: 1.3; letter-spacing: -.01em; } .at > b { flex: none; font-size: 20px; letter-spacing: -.015em; font-variant-numeric: tabular-nums; }
  .ch { margin-top: 10px; padding: 10px 14px; border-radius: 12px; background: #f4f8f5; } .ch div { display: flex; gap: 12px; } .ch small { flex: none; width: 52px; font-size: 15px; font-weight: 400; color: #6f6a60; } .ch span { min-width: 0; overflow-wrap: anywhere; } .ch div + div { margin-top: 3px; font-weight: 600; }
  .see { display: inline-flex; align-items: center; min-height: 44px; font-weight: 600; color: #335a4a; text-decoration: none; } .hs { margin-top: 10px; font-size: 15px; color: #6f6a60; overflow-wrap: anywhere; }
  .an { display: flex; gap: 10px; margin-top: 14px; } .an details { flex: 1; min-width: 0; } .an details:first-child { flex: 0 0 38%; } .an summary { list-style: none; cursor: pointer; -webkit-tap-highlight-color: transparent; } .an summary::-webkit-details-marker { display: none; } .an .b2 { display: none; }
  .an details[open] { flex: 1 1 100%; } .an:has(details[open]) details:not([open]) { display: none; } .an details[open] > summary { min-height: 40px; padding: 0 2px; background: none; color: #23221e; } .an details[open] .b1 { display: none; } .an details[open] .b2 { display: flex; flex: 1; align-items: center; justify-content: space-between; font-size: 17px; } .b2 u { padding: 8px 0 8px 16px; font-size: 16px; text-decoration: none; color: #335a4a; }
  .an label { display: block; font-size: 15px; color: #6f6a60; } .an input.nm { display: block; width: 100%; height: 50px; margin: 5px 0 12px; border: 1px solid #ddd6ca; border-radius: 12px; background: #fff; padding: 0 14px; font: inherit; font-size: 17px; color: #23221e; } .an input.nm:focus { outline: 2px solid #3f6b58; outline-offset: -1px; border-color: #3f6b58; } .an textarea { margin: 6px 0 12px; }
  .j { scroll-margin-top: 14px; margin: 0 0 16px; background: #fff; border: 1px solid #e6e0d6; border-radius: 20px; overflow: hidden; }
  .jt { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 16px 16px 14px; } .jt div { min-width: 0; } .jt h2 { font-size: 20px; line-height: 1.25; letter-spacing: -.015em; overflow-wrap: anywhere; } .jt a { display: inline-block; margin-top: 2px; font-size: 15px; color: #6f6a60; text-decoration: none; overflow-wrap: anywhere; }
  .st { flex: none; margin-top: 1px; padding: 4px 11px; border-radius: 9px; background: #e4f2ea; color: #1d7043; font-size: 14px; font-weight: 600; white-space: nowrap; } .st.soon { background: #ece7dd; color: #5d584f; } .st.hold { background: #fbeae3; color: #a53a17; } .st.touch { background: #e7ecfb; color: #2f4fb0; }
  .up { padding: 13px 16px 4px; border-top: 1px solid #efeae2; } .up b { font-size: 15px; font-weight: 400; color: #6f6a60; } .up p { margin-top: 2px; overflow-wrap: anywhere; white-space: pre-line; } .up.nl { padding-bottom: 14px; }
  .rm { border-top: 1px solid #efeae2; } .rm > summary { display: flex; align-items: center; gap: 12px; min-height: 54px; padding: 8px 16px; list-style: none; cursor: pointer; -webkit-tap-highlight-color: transparent; } .rm > summary::-webkit-details-marker { display: none; } .rm > summary span { flex: 1; min-width: 0; font-weight: 600; } .rm > summary small { display: block; font-size: 15px; font-weight: 400; color: #6f6a60; }
  .rm > summary::after { content: ""; flex: none; width: 8px; height: 8px; margin: -4px 3px 0 2px; border: solid #86a898; border-width: 0 2.2px 2.2px 0; transform: rotate(45deg); } .rm[open] > summary::after { transform: rotate(225deg); margin-top: 4px; }
  .rr { display: flex; justify-content: space-between; gap: 14px; padding: 11px 16px; border-top: 1px solid #f3efe8; } .rr span { min-width: 0; overflow-wrap: anywhere; } .rr em { flex: none; font-style: normal; color: #6f6a60; } .rr em.done { color: #1d7043; font-weight: 600; } .rr em.install, .rr em.grout, .rr em.prep { color: #23221e; }
  .iv { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 2px 14px; min-height: 62px; padding: 11px 16px; border-top: 1px solid #efeae2; font-variant-numeric: tabular-nums; } .iv:first-child { border-top: 0; } .iv span { min-width: 0; font-weight: 500; overflow-wrap: anywhere; } .iv small { display: block; font-size: 15px; font-weight: 400; color: #6f6a60; } .iv small.lt { color: #a53a17; } .iv b { font-weight: 600; text-align: right; } .iv .btn { grid-column: 1 / -1; margin-top: 8px; min-height: 48px; text-decoration: none; }
  .no0 { padding: 22px 18px; color: #6f6a60; } .wr { margin: 22px 4px; text-align: center; color: #6f6a60; } .wr a { font-weight: 600; color: #335a4a; text-decoration: none; }
  @media (min-width: 700px) { .wp .iv { grid-template-columns: minmax(0, 1fr) auto 7rem; } .iv .btn { grid-column: 3; margin: 0; min-height: 42px; } }
  @media (min-width: 900px) {
    .cl { display: grid; grid-template-columns: 22rem minmax(0, 1fr); align-items: start; }
    .cl .hd { position: sticky; top: 0; height: 100vh; overflow-y: auto; } .cl .in { padding: 30px 28px; } .cl .hd h1 { font-size: 29px; } .cl .hd > svg { right: auto; left: -110px; bottom: -80px; height: 330px; }
    .cl main { width: 100%; max-width: 48rem; margin: 0; padding: 30px 34px 60px; } .jt, .up, .rm > summary, .rr, .iv, .ask { padding-left: 20px; padding-right: 20px; } }`;

const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

function askCard(a: ClientAsk): string {
  const no = a.k === "est" ? `Estimate ${a.no}` : a.no, hidden = `<input type="hidden" name="k" value="${a.k}"><input type="hidden" name="id" value="${esc(a.id)}"><input type="hidden" name="v" value="${esc(askStamp(a))}">`;
  return `<section class="ask" id="a-${esc(a.k)}-${esc(a.id)}"><div class="at"><div><small>${[a.job, no].filter(Boolean).map(esc).join(", ")}</small><h3>${esc(a.what)}</h3></div><b>${money(a.amount)}</b></div>
${a.to ? `<div class="ch">${a.from ? `<div><small>Was</small><span>${esc(a.from)}</span></div>` : ""}<div><small>Now</small><span>${esc(a.to)}</span></div></div>` : ""}${a.see ? `<a class="see" href="${esc(a.see)}" target="_blank" rel="noopener">See the estimate</a>` : ""}${a.said ? `<p class="hs">You said not yet: “${esc(a.said)}” We’ll get back to you.</p>` : ""}
<div class="an"><details><summary class="btn no"><span class="b1">Not yet</span><span class="b2">What should we change?<u>Cancel</u></span></summary><form method="post"><input type="hidden" name="do" value="no">${hidden}<textarea name="why" maxlength="500" required aria-label="What should we change" placeholder="Tell us in a few words"></textarea><button class="btn yes">Send it</button></form></details>
<details><summary class="btn yes"><span class="b1">Approve</span><span class="b2">Who’s approving it?<u>Cancel</u></span></summary><form method="post"><input type="hidden" name="do" value="yes">${hidden}<input class="nm" name="by" maxlength="60" required autocomplete="name" aria-label="Your name" placeholder="Your name"><button class="btn yes">Approve ${money(a.amount)}</button></form></details></div></section>`;
}
function update(u: ClientUpdate): string {
  return `<div class="up${u.link ? "" : " nl"}"><b>${esc(u.day)}</b>${u.words ? `<p>${esc(u.words)}</p>` : ""}${u.link ? `<a class="see" href="${esc(u.link)}">${esc(u.see || "Open the update")}</a>` : ""}</div>`;
}
function jobCard(j: ClientJob, one?: boolean): string {
  const going = j.rooms.some((r) => r.stage !== "none"), n = ORDER.map((k) => [k, j.rooms.filter((r) => r.stage === k).length] as const).filter(([, c]) => c), [first, ...more] = j.updates;
  return `<section class="j" id="j-${esc(j.id)}"><div class="jt"><div><h2>${one ? "How it’s going" : esc(j.name)}</h2>${!one && j.address && j.place !== "" ? `<a href="${esc(mapsTo(j.address))}" target="_blank" rel="noopener">${esc(j.place || j.address)}</a>` : ""}</div><span class="st ${j.stand}">${esc(j.when || STAND[j.stand])}</span></div>
${first ? update(first) : ""}${more.length ? `<details class="rm"><summary><span>Earlier updates<small>${more.length === 1 ? "1 more" : `${more.length} more`}</small></span></summary>${more.map(update).join("")}</details>` : ""}
${going ? `<details class="rm"><summary><span>Room by room<small>${n.map(([k, c]) => `${c} ${STAGE[k].toLowerCase()}`).join(", ")}</small></span></summary>${j.rooms.map((r) => `<div class="rr"><span>${esc(r.name)}</span><em class="${r.stage}">${STAGE[r.stage]}</em></div>`).join("")}</details>` : ""}</section>`;
}
const billRow = (b: ClientBill, paid?: boolean) => `<div class="iv"><span>${esc(b.job || `Invoice ${b.no}`)}<small${b.late && !paid ? ` class="lt"` : ""}>${[b.job ? `Invoice ${b.no}` : "", paid ? (b.day ? b.day : "") : b.due ? `${b.late ? "was due" : "due"} ${b.due}` : b.day || ""].filter(Boolean).map(esc).join(", ")}</small></span><b>${money(paid ? b.total : b.left)}${!paid && b.left < b.total ? `<small>of ${money(b.total)}</small>` : ""}</b>${b.pay && !paid ? `<a class="btn yes" href="${esc(b.pay)}" target="_blank" rel="noopener">Pay</a>` : ""}</div>`;

export function renderClient(v: ClientView, q: { said?: "yes" | "no"; changed?: boolean; failed?: boolean } = {}): string {
  const count = v.jobs.length, open = v.bills.reduce((n, b) => n + b.left, 0), todo = v.asks.length;
  const head = `<h1>${esc(v.name)}</h1><span>${v.one ? esc(v.jobs[0]?.address || "Your project with Cobblestone") : count ? `${count} ${count === 1 ? "project" : "projects"} with Cobblestone` : "Your projects with Cobblestone"}</span>${count > 1 ? `<ul class="toc">${v.jobs.map((j) => `<li><a href="#j-${esc(j.id)}"><span>${esc(j.name)}</span><small>${esc(j.when || STAND[j.stand])}</small></a></li>`).join("")}</ul>` : ""}`;
  const said = `${q.said === "yes" ? `<div class="said ok">Approved. Thank you, we have it.</div>` : q.said === "no" ? `<div class="said nay">We have it. We’ll get back to you.</div>` : ""}${q.changed ? `<div class="said new">It changed since you opened this. Please look at it again.</div>` : ""}${q.failed ? `<div class="said new">It didn’t go through. Please try again.</div>` : ""}`;
  return shell({
    title: `${v.name} · Cobblestone`, sub: [todo ? `${todo} to approve` : "", list(v.jobs.map((j) => j.name))].filter(Boolean).join(". ").slice(0, 180) || "Your projects with Cobblestone", cls: "cl", css: CSS, head,
    body: [
      said,
      todo ? `<h2 class="sec">Needs your OK</h2>${v.asks.map(askCard).join("\n")}` : "",
      count ? `${todo || v.bills.length ? `<h2 class="sec">${v.one ? "Your project" : "Your projects"}</h2>` : ""}${v.jobs.map((j) => jobCard(j, v.one)).join("\n")}` : `<section class="card no0">${v.one && v.done.length ? "It’s finished. Thank you." : "Nothing is going on right now."}</section>`,
      v.bills.length || v.paid.length ? `<h2 class="sec">Invoices${open ? `<span>${money(open)} to pay</span>` : ""}</h2><section class="card${v.bills.some((b) => b.pay) ? " wp" : ""}">${v.bills.map((b) => billRow(b)).join("")}${v.paid.length ? `<details class="rm"${v.bills.length ? "" : ` style="border-top:0"`}><summary><span>Paid<small>${v.paid.length === 1 ? "1 invoice" : `${v.paid.length} invoices`}</small></span></summary>${v.paid.map((b) => billRow(b, true)).join("")}</details>` : ""}</section>` : v.later ? `<p class="wr">Your invoices can’t be shown right now. Open this again in a minute.</p>` : "",
      v.done.length && !v.one ? `<details class="card rm"><summary><span>Completed<small>${v.done.length === 1 ? "1 project" : `${v.done.length} projects`}</small></span></summary>${v.done.map((n) => `<div class="rr"><span>${esc(n)}</span><em class="done">Done</em></div>`).join("")}</details>` : "",
      v.office ? `<p class="wr">Anything else? <a href="https://wa.me/1${esc(v.office)}">Write to us on WhatsApp</a></p>` : "",
    ].filter(Boolean).join("\n"),
  });
}
