/* (Dec 26) An installer's PO, its lines: worked out and said the same way on the office's screens, on the page someone
 * looks it over on, and on the installer's own. No store, no server */
import { areaParts } from "./estheads";
export type Line = { item: string; qty: string; amount: number; itemId?: string; n?: number; rate?: number; room?: string; floor?: string; note?: string; about?: string; /** (Dec 31) part of the job, with no pay of its own (metals) */ free?: boolean };
/** (Dec 28, 19:19, Jacob: "it says check the PO, opens up a 404 message") what the published site answers when it has the
 *  PO pages this code makes links to (routes/p/$token, "ready"). An older one doesn't: a link to it would open a 404 */
export const PAGES = "tileos-pages 6";
/** opened by a person, not by a chat app drawing the link's little picture */
export const byPerson = (agent: string | null) => !/bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|skype|google|bing|curl|headless/i.test(agent || "bot");
/** a line said by itself: "Floor tile, Laundry room" */
export const named = (l: Pick<Line, "item" | "room">) => (l.room ? `${l.item}, ${l.room}` : l.item);

/** everything he's paid for: its lines, and what was added since that he said yes to */
export const withChanges = (p: { lines?: Line[]; changes?: { status: string; text: string; qty: string; amount: number }[] }): Line[] => [...(p.lines || []), ...(p.changes || []).filter((c) => c.status !== "pending").map((c) => ({ item: c.text, qty: c.qty, amount: c.amount }))];

export const cash = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
/* (Dec 31, 17:04, Jacob: "I pay 3.75 and then times 186 equals to 698. He put in just 698 instead of splitting it up") to the cent, the way
 * QuickBooks adds: how many × his rate is the pay there or it isn't taken. Until then a line's pay was in whole dollars */
const r2 = (n: number) => Math.round(n * 100) / 100;
export function payFor(n = 0, rate = 0): number {
  /* half a cent goes up, as on paper: worked out in whole cents (12.5 × 1.15 is 14.374999 to a computer) */
  const a = n * 100, b = rate * 100, whole = (x: number) => Math.abs(x - Math.round(x)) < 1e-6;
  return whole(a) && whole(b) ? Math.floor((Math.round(a) * Math.round(b) + 50) / 100) / 100 : r2(n * rate);
}
/** its pay is how many × his rate, not a sum typed in */
export const byRate = (l: Pick<Line, "n" | "rate" | "amount">) => !!l.n && !!l.rate && Math.abs(payFor(l.n, l.rate) - l.amount) < 0.005;
/** (one from before) it's that in whole dollars */
export const inDollars = (l: Pick<Line, "n" | "rate" | "amount">) => !!l.n && !!l.rate && !byRate(l) && l.amount === Math.round(l.n * l.rate);
export const sumOf = (ls: { amount: number }[]) => r2(ls.reduce((n, l) => n + (Number(l.amount) || 0), 0));
/** one of them has cents: all of them are said with theirs, so they line up */
export const inCents = (ls: { amount: number }[]) => ls.some((l) => Math.round((l.amount || 0) * 100) % 100 !== 0);
/** sums under each other, said the same way: one has cents, they all do */
export const cashLike = (ns: number[]): ((n: number) => string) => (ns.some((n) => Math.round((n || 0) * 100) % 100 !== 0) ? (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : cash);
export const unitOf = (l: Pick<Line, "qty">) => String(l.qty || "").replace(/^[\d,.\s]+/, "").trim();
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };

/** (Dec 31, 16:57, Jacob: "And also the wording… You can change this wording also if you can make something more") what he's told with his PO: which
 *  job, what he gets, and the one thing to do. On WhatsApp (his pay on a line of its own), and in an email (the pay is on its card) */
export function poSays(o: { job: string; id: string; rev?: number; total: number }): { wa: string; mail: string } {
  const it = (o.rev || 1) > 1 ? `your PO for ${o.job} changed. This is the new one (${o.id}, revision ${o.rev}).` : `here is your PO for ${o.job} (${o.id}).`;
  const todo = "Open it to see the work, room by room. Then tap Accept, or tell us you can’t take it.";
  return { wa: `${it}\nYour pay: ${cash(o.total)}\n\n${todo}`, mail: `${it.replace(/^./, (c) => c.toUpperCase())} ${todo}` };
}
/** the same lines: the check that what someone answers is what he saw */
export function stampOf(ls: Line[]): string {
  let h = 5381;
  for (const c of JSON.stringify(ls.map((l) => [l.item, l.qty, l.n || 0, l.rate || 0, l.amount, ...(l.free ? ["free"] : [])]))) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** the boxes of a page, back as lines. k: which line of the PO it was (none: a new one). A box left alone keeps what was
 *  there; how much or the rate changed: his pay is worked out; the pay typed in: it's the pay, and the rate follows */
export function linesFrom(had: Line[], f: { k: string[]; item?: string[]; qty?: string[]; rate?: string[]; pay?: string[] }): Line[] {
  const out: Line[] = [];
  /* (Dec 28) a whole house is well over 60 lines: none of them is left off */
  f.k.slice(0, 1000).forEach((k, i) => {
    const was = k !== "" ? had[Number(k)] : undefined;
    const item = (f.item?.[i] ?? was?.item ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || was?.item || "";
    const n = f.qty ? num(f.qty[i]) : was?.n || 0, rate = f.rate ? num(f.rate[i]) : was?.rate || 0, pay = f.pay ? num(f.pay[i]) : was?.amount || 0;
    /* (Dec 31) a 0 typed in: no pay for it */
    const zero = /^\D*0[0.,]*\D*$/.test(String(f.pay?.[i] ?? ""));
    if (!was) { if (item || pay) out.push({ item: item || "More work", qty: n ? n.toLocaleString("en-US") : "", amount: pay || payFor(n, rate), ...(n ? { n } : {}), ...(rate ? { rate } : {}), ...(zero && !pay && !(n * rate) ? { free: true } : {}) }); return; }
    const u = unitOf(was), nNew = f.qty ? n !== (was.n || 0) : false, rNew = f.rate ? rate !== (was.rate || 0) : false, pNew = pay !== was.amount;
    const l: Line = { ...was, item };
    if (nNew) { l.n = n || undefined; l.qty = n ? `${n.toLocaleString("en-US")} ${u}`.trim() : was.n ? u : was.qty; }
    const q = nNew ? n : was.n || 0;
    if (pNew && !(q && rate && Math.abs(payFor(q, rate) - pay) < 0.011)) { l.amount = pay; l.rate = q ? Math.round((pay / q) * 100) / 100 || undefined : was.rate; }
    else if (nNew || rNew) { l.rate = rate || undefined; l.amount = q && rate ? payFor(q, rate) : pay; }
    /* a price typed on one that had no pay: it's paid */
    if (l.amount) delete l.free; else if (zero) { l.free = true; l.rate = undefined; }
    out.push(l);
  });
  return out;
}

/* (Dec 31) what's said of its pay, before and after */
const payOf = (l: Line) => (l.free && !l.amount ? "no pay" : cash(l.amount)), rateOf = (l: Line) => (l.rate ? cash(l.rate) : l.free && !l.amount ? "no pay" : "no rate");
/** one thing that changed on a PO */
export type Change = { kind: "set" | "add" | "off"; item: string; room?: string; /** how much of it, his price (or his pay): before and after, as they're said */ qty?: [string, string]; price?: [string, string]; now?: string; sum?: number; /** (put together already) in this many areas */ n?: number };
/** what changed between two, line by line */
export function diffOf(a: Line[], b: Line[]): Change[] {
  const out: Change[] = [];
  const left = [...a], at = (l: Line) => ({ item: l.item, ...(l.room ? { room: l.room } : {}) });
  for (const l of b) {
    /* the same line: the same work in the same room (then the same work at all) */
    const here = (x: Line) => (x.room || "") === (l.room || "");
    let i = left.findIndex((x) => here(x) && x.itemId && x.itemId === l.itemId && x.item === l.item && (x.note || "") === (l.note || ""));
    if (i < 0) i = left.findIndex((x) => here(x) && ((x.itemId && x.itemId === l.itemId) || x.item === l.item));
    if (i < 0) { out.push({ kind: "add", ...at(l), sum: l.amount }); continue; }
    const [x] = left.splice(i, 1);
    const c: Change = { kind: "set", ...at(x) };
    if (x.item !== l.item) c.now = l.item;
    if ((x.n || 0) !== (l.n || 0)) c.qty = [x.qty || "no quantity", l.qty || "no quantity"];
    if ((x.rate || 0) !== (l.rate || 0)) c.price = [rateOf(x), rateOf(l)];
    else if (x.amount !== l.amount && !c.now && !c.qty) c.price = [payOf(x), payOf(l)];
    else if (!!x.free !== !!l.free && !c.qty) c.price = [rateOf(x), rateOf(l)];
    if (c.now || c.qty || c.price) out.push(c);
  }
  left.forEach((x) => out.push({ kind: "off", ...at(x) }));
  return out;
}
const sayOf = (c: Change) => [c.now ? `now “${c.now}”` : "", c.qty ? c.qty.join(" → ") : "", c.price ? c.price.join(" → ") : ""].filter(Boolean).join(", ");
/** what changed between two, in words: "Walls: $6 → $5.50", "Floor: 100 SF → 120 SF", "Added Niche, $150", "Took off Saddles" */
export const changesOf = (a: Line[], b: Line[]): string[] => diffOf(a, b).map((c) => (c.kind === "add" ? `Added ${named(c)}, ${cash(c.sum || 0)}` : c.kind === "off" ? `Took off ${named(c)}` : `${named(c)}: ${sayOf(c)}`));

/* (Dec 30, 18:55, Jacob, with a picture of the page David sent a PO back from: a line for every price, in every room: "why does it look
 * like this weird?") The same change in a whole house is said once: "Floor Tile Install, $4 → $5, 12 areas" */
/** a change, back from its words (the ones kept on a PO). `lines`: the PO, which knows its work and its rooms by name */
function heard(t: string, lines: Pick<Line, "item" | "room">[]): Change {
  const items = Array.from(new Set(lines.map((l) => l.item))).sort((x, y) => y.length - x.length);
  const cut = (w: string): { item: string; room?: string } => { const it = items.find((x) => w === x || w.startsWith(`${x}, `)) ?? w.split(", ")[0], room = w.slice(it.length).replace(/^, /, ""); return { item: it, ...(room ? { room } : {}) }; };
  const many = /, in (\d+) areas$/.exec(t), n = many ? { n: Number(many[1]) } : {}, w0 = many ? t.slice(0, many.index) : t;
  const add = /^Added (.*), (-?\$[\d,.]+)$/.exec(w0);
  if (add) return { kind: "add", ...cut(add[1]), sum: Number(add[2].replace(/[$,]/g, "")), ...n };
  if (w0.startsWith("Took off ")) return { kind: "off", ...cut(w0.slice(9)), ...n };
  const i = w0.lastIndexOf(": "), c: Change = { kind: "set", ...cut(i < 0 ? w0 : w0.slice(0, i)), ...n };
  let w = i < 0 ? "" : w0.slice(i + 2);
  const now = /^now “(.*?)”(?:, )?/.exec(w);
  if (now) { c.now = now[1]; w = w.slice(now[0].length); }
  const p = /(?:^|, )(-?\$[\d,.]+|no rate|no pay) → (-?\$[\d,.]+|no rate|no pay)$/.exec(w);
  if (p) { c.price = [p[1], p[2]]; w = w.slice(0, p.index); }
  const q = /^(.+) → (.+)$/.exec(w);
  if (q) c.qty = [q[1], q[2]];
  return c;
}
export type Brief = { /** the work */ what: string; /** "$4 → $5" */ from?: string; to: string; /** "12 areas", or the one area's name */ at: string; words: string };
/** what changed, each kind of change once, the biggest first */
export function briefOf(changed: (string | Change)[] | undefined, lines: Pick<Line, "item" | "room">[]): Brief[] {
  const by = new Map<string, { c: Change; n: number; rooms: Set<string>; sum: number; q: [number, number]; u: string | null }>();
  (changed || []).map((x) => (typeof x === "string" ? heard(x, lines) : x)).forEach((c) => {
    const k = [c.kind, c.item.toLowerCase(), c.now || "", c.price?.join() || "", c.qty && !c.price ? "q" : ""].join("|");
    const g = by.get(k) || { c, n: 0, rooms: new Set<string>(), sum: 0, q: [0, 0] as [number, number], u: null };
    g.n += c.n || 1; g.sum += c.sum || 0;
    if (c.room) g.rooms.add(c.room);
    /* how much of it, added up, when it's all measured the same way */
    if (c.qty) { const u = unitOf({ qty: c.qty[0] }) || unitOf({ qty: c.qty[1] }); g.u = g.u === null || g.u === u ? u : "?"; g.q = [g.q[0] + num(c.qty[0]), g.q[1] + num(c.qty[1])]; }
    by.set(k, g);
  });
  return [...by.values()].sort((a, b) => b.n - a.n).map(({ c, n, rooms, sum, q, u }) => {
    const size = (x: number) => `${(Math.round(x * 100) / 100).toLocaleString("en-US")}${u ? ` ${u}` : ""}`;
    const qty = u === null ? undefined : n === 1 && c.qty ? c.qty : u === "?" ? undefined : ([size(q[0]), size(q[1])] as [string, string]);
    const both = [qty, c.price].filter((x): x is [string, string] => !!x);
    const to = c.kind === "add" ? `Added, ${cash(sum)}` : c.kind === "off" ? "Taken off" : c.now && !both.length ? `Now “${c.now}”` : both.length === 1 ? both[0][1] : both.map((x) => x.join(" → ")).join(", ");
    const from = c.kind === "set" && both.length === 1 ? both[0][0] : undefined;
    const areas = Math.max(rooms.size, c.n ? n : 0), one = rooms.size === 1 && !c.n ? areaParts([...rooms][0]).name : "", at = areas > 1 ? `${areas} areas` : one;
    const how = c.kind === "set" ? [c.now ? `now “${c.now}”` : "", ...both.map((x) => x.join(" → "))].filter(Boolean).join(", ") : "";
    const what = one ? `${c.item}, ${one}` : c.item, tail = areas > 1 ? `, in ${areas} areas` : "";
    return { what: c.item, ...(from ? { from } : {}), to, at, words: c.kind === "add" ? `Added ${what}, ${cash(sum)}${tail}` : c.kind === "off" ? `Took off ${what}${tail}` : `${what}: ${how}${tail}` };
  });
}
/** the same, in one short line: the first few, and how many more */
export function briefWords(changed: (string | Change)[] | undefined, lines: Pick<Line, "item" | "room">[], most = 3): string {
  const l = briefOf(changed, lines).map((b) => b.words);
  return l.slice(0, most).join(". ") + (l.length > most ? `, and ${l.length - most} more` : "");
}
/** what it came to before: his lines now, with the prices that changed put back. Not known for sure: nothing */
export function sumBefore(changed: string[] | undefined, lines: Line[]): number | undefined {
  const left = [...lines];
  let sum = sumOf(lines);
  for (const t of changed || []) {
    const c = heard(t, lines);
    if (c.n || c.qty || c.now || c.kind === "off") return undefined;
    const i = left.findIndex((l) => l.item === c.item && (l.room || "") === (c.room || "") && (c.kind === "add" ? l.amount === c.sum : cash(l.rate || 0) === c.price?.[1] || cash(l.amount) === c.price?.[1]));
    if (i < 0) return undefined;
    const [l] = left.splice(i, 1);
    if (c.kind === "add") sum -= l.amount;
    else if (cash(l.rate || 0) === c.price![1]) { if (!l.n || /^no /.test(c.price![0])) return undefined; sum += payFor(l.n, num(c.price![0])) - l.amount; }
    else sum += num(c.price![0]) - l.amount;
  }
  return r2(sum);
}
