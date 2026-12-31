/* (Dec 25, 15:54, Jacob: "start creating estimates in Tile OS, send it from QuickBooks for now, and edit or revise it
 * here") An estimate's lines, the way QuickBooks keeps them and the way they're written here — both ways. Whatever
 * QuickBooks has on it that isn't changed here (a discount, a bundle, a line's tax or class) stays exactly as it is. */

import { isHeading } from "./estheads";
import type { QbEstLine } from "./quickbooks";

export type WriteLine = {
  /** its own id in QuickBooks, once it's there */
  id?: string;
  /** a heading (a floor, a room), work, or something QuickBooks has that's only shown here */
  kind: "head" | "work" | "kept";
  text: string;
  /** QuickBooks' product or service: its id there when it's known, and its name */
  itemId?: string;
  item?: string;
  qty?: number;
  rate?: number;
  amount: number;
  /** (Dec 31) a heading with no words: a blank line there, over work that's for the whole job (lib/estheads WHOLE) */
  gap?: boolean;
};
/** one estimate, opened to be changed */
export type OpenEst = {
  id: string;
  /** which version of it this is: changed there since, nothing is written over it */
  sync: string;
  doc?: string;
  date: string;
  status?: string;
  customerId: string;
  customer: string;
  email?: string;
  total: number;
  /** what QuickBooks adds on its own */
  tax?: number;
  lines: WriteLine[];
};

/** to the cent, the way QuickBooks rounds (1.005 is 1.01, whatever a computer thinks of it) */
export const cents = (n: number) => Math.round(Number((n * 100).toPrecision(12))) / 100;
const r2 = cents;
/** a floor's or a room's name written as a line (lib/estheads: the same answer everywhere) */
const isHead = (text: string, item: string | undefined, amount: number, rate: number) => isHeading({ desc: text, item, amount, rate });

/** an estimate's lines, out of QuickBooks */
export function linesOf(raw: any): WriteLine[] {
  const out: WriteLine[] = [];
  /* a blank line there: with work right after it, what's over it is done */
  let blank: string | undefined;
  const after = (l: WriteLine) => { if (blank != null && l.kind !== "head" && out.length && out[out.length - 1].kind !== "head") out.push({ id: blank || undefined, kind: "head", text: "", amount: 0, gap: true }); blank = undefined; out.push(l); };
  for (const l of raw?.Line || []) {
    const id = l?.Id != null ? String(l.Id) : undefined;
    const text = String(l?.Description || "");
    const amount = Number(l?.Amount || 0);
    if (l?.DetailType === "DescriptionOnly") {
      if (text.trim()) after({ id, kind: isHead(text, undefined, 0, 0) ? "head" : "work", text, amount: 0 });
      else blank = id || "";
      continue;
    }
    if (l?.DetailType === "SalesItemLineDetail") {
      const d = l.SalesItemLineDetail || {};
      const item = d.ItemRef?.name ? String(d.ItemRef.name) : undefined;
      const rate = Number(d.UnitPrice || 0);
      const qty = Number(d.Qty || 0);
      if (isHead(text, item, amount, rate)) { after({ id, kind: "head", text, amount: 0, ...(item ? { item, itemId: String(d.ItemRef?.value || "") || undefined, qty: qty || undefined } : {}) }); continue; }
      if (!text.trim() && !item && !amount) continue;
      after({
        id, kind: "work", text, amount,
        ...(d.ItemRef?.value ? { itemId: String(d.ItemRef.value) } : {}),
        ...(item ? { item } : {}),
        ...(qty ? { qty } : {}),
        ...(rate || amount ? { rate: rate || (qty ? r2(amount / qty) : amount) } : {}),
      });
      continue;
    }
    if (l?.DetailType === "GroupLineDetail") {
      const g = l.GroupLineDetail || {};
      after({ id, kind: "kept", text: text || String(g.GroupItemRef?.name || "Bundle"), amount: r2((g.Line || []).reduce((n: number, x: any) => n + Number(x?.Amount || 0), 0)) });
      continue;
    }
    if (l?.DetailType === "DiscountLineDetail") {
      const p = l.DiscountLineDetail || {};
      out.push({ id, kind: "kept", text: p.PercentBased ? `Discount ${Number(p.DiscountPercent || 0)}%` : "Discount", amount: -amount });
      continue;
    }
    /* a subtotal someone put between the lines there (the one at the end is QuickBooks' own) */
    if (l?.DetailType === "SubTotalLineDetail" && id) out.push({ id, kind: "kept", text: "Subtotal", amount: 0 });
  }
  return out;
}

/** a line that says what it costs */
export const priced = (l: WriteLine) => l.kind === "work" && (l.rate != null || l.amount !== 0);
/** what a line comes to: how many times the price, one when it doesn't say */
export const amountOf = (l: Pick<WriteLine, "kind" | "qty" | "rate" | "amount">) => (l.kind !== "work" ? l.amount : l.rate == null ? l.amount : r2((l.qty ?? 1) * l.rate));
/** what they all come to. A discount in percent follows what it's off of */
export function totalOf(lines: WriteLine[]): number {
  const off = (l: WriteLine) => /^Discount ([\d.]+)%$/.exec(l.text)?.[1];
  const sum = lines.reduce((n, l) => n + (l.kind === "kept" && off(l) ? 0 : amountOf(l)), 0);
  const pct = lines.reduce((n, l) => n + (l.kind === "kept" ? Number(off(l) || 0) : 0), 0);
  return r2(sum - (sum * pct) / 100);
}

/** the same line as QuickBooks has it: its words, its item, how many, at what price */
const sameAs = (raw: any, l: WriteLine): boolean => {
  const was = linesOf({ Line: [raw] })[0];
  if (!was || was.kind !== l.kind) return false;
  return was.text === l.text && (l.kind !== "work" || ((was.itemId || "") === (l.itemId || was.itemId || "") && (was.item || "") === (l.item || was.item || "") && (was.qty ?? 0) === (l.qty ?? 0) && Math.abs(amountOf(was) - amountOf(l)) < 0.005 && Math.abs((was.rate ?? 0) - (l.rate ?? 0)) < 0.00001));
};
/** a line as it was. A discount in percent: without its amount, QuickBooks works it out again */
const asIs = (x: any) => { const y = { ...x }; if (x?.DetailType === "DiscountLineDetail" && x.DiscountLineDetail?.PercentBased) delete y.Amount; return y; };
/** the lines as QuickBooks takes them. `raw`: what it has now — a line that wasn't touched goes back untouched, one that
 *  was keeps everything else on it. `itemRef`: the item a priced line goes on. `headRef`: the item headings are on there
 *  ("-"), when they're on one: a new heading goes on it too, so it looks like the rest */
export async function toQuickBooks(lines: WriteLine[], raw: any | null, itemRef: (l: WriteLine) => Promise<string>, headRef?: (l: WriteLine) => Promise<string | undefined>): Promise<any[]> {
  const had = new Map<string, any>((raw?.Line || []).filter((x: any) => x?.Id != null).map((x: any) => [String(x.Id), x]));
  const out: any[] = [], used = new Set<string>();
  /* (Dec 31) the blank lines he has between the rooms stay where they are: each one goes back before the line it was before. (They were left out,
     and what's for the whole job was in the last room) */
  const blanks = new Map<string, any>(), rows: any[] = raw?.Line || [], empty = (x: any) => x?.DetailType === "DescriptionOnly" && x?.Id != null && !String(x.Description || "").trim();
  rows.forEach((x, i) => { if (empty(x) && rows[i + 1]?.Id != null && !empty(rows[i + 1])) blanks.set(String(rows[i + 1].Id), x); });
  const gap = (x: any) => { if (x && out.length && !used.has(String(x.Id))) { used.add(String(x.Id)); out.push(asIs(x)); } };
  for (const l of lines) {
    const was = l.id ? had.get(l.id) : undefined;
    if (l.gap && !l.text.trim()) { gap(was); continue; }
    if (l.id && !l.gap) gap(blanks.get(l.id));
    if (was && (l.kind === "kept" || sameAs(was, l))) { out.push(asIs(was)); continue; }
    if (l.kind === "kept") continue;
    const Description = l.text.slice(0, 4000);
    const d = was?.DetailType === "SalesItemLineDetail" ? was.SalesItemLineDetail || {} : null;
    if (l.kind === "head" || !priced(l)) {
      /* words only. What was on an item (a heading on QuickBooks' "-") stays on it, in its new words */
      const dash = !d && l.kind === "head" && l.item && Description.trim() ? await headRef?.(l) : undefined;
      if (d) out.push({ ...was, Description, Amount: 0, SalesItemLineDetail: { ...d, UnitPrice: 0 } });
      else if (dash) out.push({ DetailType: "SalesItemLineDetail", Description, Amount: 0, SalesItemLineDetail: { ItemRef: { value: dash }, Qty: l.qty ?? 1, UnitPrice: 0 } });
      else if (Description.trim()) out.push({ ...(was?.DetailType === "DescriptionOnly" ? { Id: was.Id } : {}), DetailType: "DescriptionOnly", Description, DescriptionLineDetail: {} });
      continue;
    }
    const moved = !d || (l.itemId && l.itemId !== String(d.ItemRef?.value || "")) || (l.item && l.item !== String(d.ItemRef?.name || ""));
    const detail: any = { ...(d || {}), ItemRef: moved ? { value: await itemRef(l) } : d.ItemRef, UnitPrice: l.rate ?? l.amount };
    if (l.qty != null) detail.Qty = l.qty;
    else if (!d || d.Qty != null) detail.Qty = 1;
    out.push({ ...(d ? was : {}), DetailType: "SalesItemLineDetail", Description, Amount: amountOf(l), SalesItemLineDetail: detail });
  }
  /* a discount isn't dropped because it has no line of its own here */
  for (const x of raw?.Line || []) if (x?.DetailType === "DiscountLineDetail" && x?.Id == null) out.push(asIs(x));
  return out.map((x, i) => ({ ...x, LineNum: i + 1 }));
}

/** the number after the last one ("2051"): for a company that numbers its own */
export function nextNumber(docs: (string | undefined)[]): string | undefined {
  const n = docs.map((d) => /^\d{1,9}$/.exec((d || "").trim())?.[0]).filter((x): x is string => !!x).map(Number);
  return n.length ? String(Math.max(...n) + 1) : undefined;
}
/** a heading, the way they're written on ours: in capitals */
export const headText = (t: string) => t.trim().replace(/\s+/g, " ").toUpperCase();
/** the same words and numbers: the same word (QuickBooks makes one estimate for it, however many times it's asked) */
export function keyFor(seed: string, what: unknown): string {
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  const s = JSON.stringify(what);
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0; h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0; }
  return `${seed.replace(/[^A-Za-z0-9-]/g, "").slice(0, 30)}-${h1.toString(36)}${h2.toString(36)}`.slice(0, 50);
}

/* ---------------- an estimate to read (quickbooks.ts qbEstimates) ---------------- */
const lineOf = (l: any, group?: string): QbEstLine[] => {
  if (l?.DetailType === "GroupLineDetail") {
    const g = l.GroupLineDetail || {};
    const name = String(g.GroupItemRef?.name || l.Description || "").slice(0, 200);
    return (g.Line || []).flatMap((x: any) => lineOf(x, name));
  }
  if (l?.DetailType === "DescriptionOnly") {
    const desc = String(l.Description || "").trim().slice(0, 500);
    return desc ? [{ desc, amount: 0, ...(group ? { group } : {}) }] : [];
  }
  if (l?.DetailType !== "SalesItemLineDetail") return [];
  const d = l.SalesItemLineDetail || {};
  return [{
    desc: String(l.Description || "").slice(0, 500),
    ...(d.ItemRef?.name ? { item: String(d.ItemRef.name) } : {}),
    ...(Number(d.Qty) ? { qty: Number(d.Qty) } : {}),
    ...(Number(d.UnitPrice) ? { rate: Number(d.UnitPrice) } : {}),
    amount: Number(l.Amount || 0),
    ...(group ? { group } : {}),
  }];
};
/** its lines in their order. A blank line there isn't one: the work right after it says there was */
export function estLines(raw: any[]): QbEstLine[] {
  const out: QbEstLine[] = [];
  let blank = false;
  for (const l of raw) {
    if (l?.DetailType === "DescriptionOnly" && !String(l.Description || "").trim()) { blank = out.length > 0; continue; }
    const ls = lineOf(l);
    if (!ls.length) continue;
    /* (a price "for all as described above" is for what's right over it, blank or not) */
    if (blank && !isHeading(ls[0]) && !/\b(?:described|as) above\b/i.test(ls[0].desc)) ls[0] = { ...ls[0], apart: true };
    blank = false;
    out.push(...ls);
  }
  return out;
}
