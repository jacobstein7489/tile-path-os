/* (Dec 31, 16:57, Jacob: "every week, instead of the accounting has to send them a WhatsApp and they have to reply how much they billed, I want
 * them to check off items, which the items is going to be essentially their PO. Yaakov is going to see it, review it. He can put in comments,
 * reject, approve. And then it moves to Hodi to approve") An installer's bill: the lines of his POs he finished, or how much of one, at his PO's
 * prices. Worked out the same way on the page his link opens, in the office and on the server. No store, no server */
import { payFor, sumOf, unitOf, withChanges, type Line } from "./poline";

/** one line of his bill */
export type BillLine = {
  /** which line of which PO ("PO-1055|k3f9a"), or an extra ("x1") */ id: string; po?: string; jobId?: string;
  item: string; room?: string; floor?: string;
  /** how much of it is on the PO, in what, and his price */ of?: number; unit?: string; rate?: number;
  /** how much of it this time */ n?: number; /** (a line with no quantity) what part of it, in percent */ pct?: number;
  /** what that comes to, the way he sent it */ amount: number;
  /** not on his PO: his words, his price */ extra?: boolean;
  /** looked over: not approved */ no?: boolean; /** or for less (or more), and how much of it then */ now?: number; nowN?: number;
  /** why, in words he reads */ say?: string;
};
export type BillState = "sent" | "back" | "checked" | "approved" | "paid";
export type BillStamp = { by: string; at: string };
export type CrewBill = {
  id: string; crew: string; /** the Monday of the week he sent it in */ week: string; /** when (ISO) */ at: string; /** put in for him by the office */ by?: string;
  lines: BillLine[]; /** a few words from him */ note?: string; state: BillState;
  checked?: BillStamp; approved?: BillStamp; paid?: BillStamp; /** sent back to him, and why */ back?: BillStamp & { say: string };
  /** what was billed before Tile OS did this: counted, never shown as this week's */ before?: boolean;
  log?: { at: string; who: string; text: string }[];
  /** (Dec 31) its copy in QuickBooks, once it's approved (features/qbbill): key is its own word there, error why it isn't in yet */
  qb?: { key?: string; id?: string; doc?: string; error?: string; /** put in there by hand: that one is its copy */ hand?: boolean; /** on his POs there */ onPo?: boolean; /** it comes to something else there now */ total?: number; /** it was deleted there */ gone?: boolean };
};
/** the POs a bill is made from, as they're kept */
export type PoRow = { id: string; crew: string; jobId: string; status: string; rev?: number; lines?: Line[]; changes?: { co?: string; status: string; text: string; qty: string; amount: number }[] };

const r2 = (n: number) => Math.round(n * 100) / 100;
/** the Monday of a day's week (a Sunday is the end of the one before) */
export function mondayOf(iso: string): string { const d = new Date(`${iso}T12:00:00Z`), k = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - k); return d.toISOString().slice(0, 10); }
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 28 to Jan 2" */
export function weekSaid(monday: string): string {
  const end = new Date(`${monday}T12:00:00Z`); end.setUTCDate(end.getUTCDate() + 5);
  const say = (m: number, d: number) => `${MON[m]} ${d}`, a = [Number(monday.slice(5, 7)) - 1, Number(monday.slice(8, 10))], b = [end.getUTCMonth(), end.getUTCDate()];
  return `${say(a[0], a[1])} to ${a[0] === b[0] ? b[1] : say(b[0], b[1])}`;
}

/* ---------------- a PO's lines, each by a name that stays its own ---------------- */
const hash = (t: string) => { let h = 5381; for (const c of t) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };
export type PoLine = Line & { key: string };
/** each line has its own name, from what it is and where: the PO is changed, another line is added over it, and it's still that one */
export function linesOfPo(p: PoRow): PoLine[] {
  const seen = new Map<string, number>();
  return withChanges(p).map((l) => {
    const k = hash([l.room || "", l.item, l.itemId || "", l.note || ""].join("|").toLowerCase()), n = (seen.get(k) || 0) + 1;
    seen.set(k, n);
    return { ...l, key: n > 1 ? `${k}.${n}` : k };
  });
}

/* ---------------- how much of each is billed already, and what's left ---------------- */
/** a line of a bill as it stands: how much of it, and for how much */
export const nowOf = (l: BillLine): { n?: number; pct?: number; amount: number } => (l.no ? { amount: 0 } : { n: l.nowN ?? l.n, pct: l.pct, amount: l.now ?? l.amount });
export const billSum = (b: Pick<CrewBill, "lines">): number => r2(b.lines.reduce((k, l) => k + nowOf(l).amount, 0));
/** what he sent, before anyone looked */
export const billAsked = (b: Pick<CrewBill, "lines">): number => sumOf(b.lines);
const counts = (b: CrewBill) => b.state !== "back";
export type Left = {
  po: string; jobId: string; key: string; id: string; item: string; room?: string; floor?: string; note?: string; unit: string; rate?: number;
  /** on the PO */ of: number; pay: number;
  /** what's left to bill: how much of it (or what part, in percent, when it has no quantity), and for how much */ n: number; pct: number; amount: number;
  /** billed before: how much, for how much */ didN: number; didPct: number; did: number;
};
/** every paid line of one PO: what's left of it. skip: a bill that's being changed doesn't count against itself */
export function leftOf(p: PoRow, bills: CrewBill[], skip?: string): Left[] {
  const on = bills.filter((b) => b.id !== skip && b.crew === p.crew && counts(b)).flatMap((b) => b.lines);
  return linesOfPo(p).filter((l) => l.amount > 0).map((l) => {
    const id = `${p.id}|${l.key}`, mine = on.filter((x) => x.id === id && !x.no).map(nowOf), of = l.n || 0;
    const didN = r2(mine.reduce((k, x) => k + (x.n || 0), 0)), didPct = Math.min(100, mine.reduce((k, x) => k + (x.pct || 0), 0)), did = r2(mine.reduce((k, x) => k + x.amount, 0));
    const amount = Math.max(0, r2(l.amount - did)), n = of ? Math.max(0, r2(of - didN)) : 0, pct = of ? 0 : Math.max(0, 100 - didPct);
    const done = amount < 0.005 || (of ? n <= 0 : pct <= 0);
    return { po: p.id, jobId: p.jobId, key: l.key, id, item: l.item, room: l.room, floor: l.floor, note: l.note, unit: unitOf(l), rate: l.rate, of, pay: l.amount, n: done ? 0 : n, pct: done ? 0 : pct, amount: done ? 0 : amount, didN, didPct, did };
  });
}
/** what so much of it comes to: all that's left is exactly what's left to pay */
export function payOf(l: Left, much: number): number {
  if (l.of) return much >= l.n ? l.amount : Math.min(l.amount, l.rate && Math.abs(payFor(l.of, l.rate) - l.pay) < 0.005 ? payFor(much, l.rate) : r2((l.pay * much) / l.of));
  return much >= l.pct ? l.amount : Math.min(l.amount, r2((l.pay * much) / 100));
}
/** a line of his bill, for so much of it */
export function lineFor(l: Left, much: number): BillLine | null {
  const max = l.of ? l.n : l.pct, m = Math.min(max, r2(much));
  if (!(m > 0)) return null;
  return { id: l.id, po: l.po, jobId: l.jobId, item: l.item, ...(l.room ? { room: l.room } : {}), ...(l.floor ? { floor: l.floor } : {}), ...(l.of ? { of: l.of, ...(l.unit ? { unit: l.unit } : {}), ...(l.rate ? { rate: l.rate } : {}), n: m } : { pct: m }), amount: payOf(l, m) };
}
/** "100 of 186 SF", "Half of it" */
export function muchSaid(l: Pick<BillLine, "of" | "n" | "nowN" | "pct" | "unit">): string {
  const n = l.nowN ?? l.n, f = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (l.of) return n !== undefined && n < l.of ? `${f(n)} of ${f(l.of)}${l.unit ? ` ${l.unit}` : ""}` : `${f(l.of)}${l.unit ? ` ${l.unit}` : ""}`;
  return l.pct && l.pct < 100 ? `${f(l.pct)}% of it` : "";
}
export const PARTS: [number, string][] = [[100, "All of it"], [75, "Three quarters"], [50, "Half"], [25, "A quarter"]];

/* ---------------- what he checked off, back from the page ---------------- */
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? r2(n) : 0; };
/** the same work with the same left on it: he answers what he saw */
export const leftStamp = (l: Left[]): string => hash(l.map((x) => `${x.id}:${x.n}:${x.pct}:${x.amount}`).join(";"));
/** on: the lines he checked. much: how much of each ('' is all that's left). x: extras, his words, his price, and which job */
export function billFrom(left: Left[], f: { on: string[]; much: Record<string, string | undefined>; x?: { item: string; pay: string; jobId?: string }[] }): BillLine[] {
  const out: BillLine[] = [];
  left.forEach((l) => {
    if (!f.on.includes(l.id) || !l.amount) return;
    const said = String(f.much[l.id] ?? "").trim(), b = lineFor(l, said ? num(said) : l.of ? l.n : l.pct);
    if (b) out.push(b);
  });
  (f.x || []).forEach((x, i) => { const item = x.item.replace(/\s+/g, " ").trim().slice(0, 200), pay = num(x.pay); if (item && pay > 0) out.push({ id: `x${i + 1}`, ...(x.jobId ? { jobId: x.jobId } : {}), item, amount: pay, extra: true }); });
  return out;
}

/* ---------------- where it stands ---------------- */
export const STATE_SAID: Record<BillState, string> = { sent: "Sent", back: "Sent back", checked: "Checked", approved: "Approved", paid: "Paid" };
/** the bills by job, in the order they come */
export function byJob<T extends { jobId?: string }>(lines: T[]): { jobId: string; lines: T[] }[] {
  const out: { jobId: string; lines: T[] }[] = [];
  lines.forEach((l) => { const id = l.jobId || ""; let g = out.find((x) => x.jobId === id); if (!g) out.push((g = { jobId: id, lines: [] })); g.lines.push(l); });
  return out;
}
/** what's left to bill on his POs that he accepted */
export const openPos = <P extends PoRow>(pos: P[], crew: string): P[] => pos.filter((p) => p.crew === crew && p.status === "Accepted");
/** a new bill's id: his, this week's; a second one that week has its own */
export function newBillId(crew: string, week: string, bills: Pick<CrewBill, "id">[]): string { let id = `${crew}.${week}`; for (let i = 2; bills.some((b) => b.id === id); i++) id = `${crew}.${week}.${i}`; return id; }
