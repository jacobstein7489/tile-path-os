/* (Dec 31, 22:24, Jacob: "I think we should automate it no?") An installer's bill, put into QuickBooks the moment it's approved here (the server
 * does it: quickbooks.ts qbPushBill; a pretend QuickBooks in the checks): on his vendor, each line on the line of his PO it's for, so the PO
 * there shows what's billed and what's left; the job and the product are the PO's own. Work that isn't on the PO: on the job, on what his
 * other work is on. Hodi pays it there, and it's marked paid here (billsNow).
 * One put in there by hand already (his, the same sum, around the same day) is taken as its copy: never two. A QuickBooks that won't tie a
 * line to a PO: the bill goes in without that, and it says so */
import { code, gone, lineOn, NO_ITEM, placer, r2, said, vendorFor, type Io, type Place, type Whose } from "./qbpo";

export type BillIn = Whose & {
  /** already there: changed, not made twice */ qbId?: string;
  /** this bill's own name ("philip.2026-12-28"), in its note there: found by it again */ word: string;
  /** the day he sent it */ date: string; /** its number there: "Philip 12-28-26" */ doc: string; /** more for its note */ note?: string;
  lines: {
    amount: number; description: string; n?: number; rate?: number; itemName?: string;
    /** the job there, when it isn't on a PO there */ customerId?: string;
    /** the PO there it's on, and which line of it: its words, where it is, what it pays */ po?: { id: string; words: string; at: number; pay: number };
  }[];
  /** bills there that are another one's copy already */ taken?: string[];
};
export type BillOut =
  | { ok: true; id: string; doc?: string; vendorId: string; /** put in by hand there: that one is its copy */ linked?: boolean; /** on his POs there */ onPo?: boolean; /** paid there already */ paid?: boolean; nojob?: boolean }
  | { ok: false; why: string; detail?: string; vendors?: { id: string; name: string }[] };
/** how one stands there now */
export type BillAt = { id: string; /** it isn't there any more */ gone?: boolean; total: number; balance: number; /** the day it was paid off */ paidOn?: string };

const DAY = /^\d{4}-\d\d-\d\d$/, note = (b: any) => String(b?.PrivateNote || ""), nameOf = (word: string) => `From Tile OS · bill ${word}`;
const detail = (l: any) => l?.ItemBasedExpenseLineDetail || l?.AccountBasedExpenseLineDetail;
const isOurs = (b: any, word: string) => note(b) === nameOf(word) || note(b).startsWith(`${nameOf(word)} `);
const isPaid = (b: any) => Number(b?.TotalAmt) > 0 && Number(b?.Balance ?? b?.TotalAmt) < 0.005;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 864e5).toISOString().slice(0, 10);

export async function writeBill(d: BillIn, io: Io): Promise<BillOut> {
  const who = await vendorFor(d, io);
  if ("ask" in who) return { ok: false, why: "novendor", vendors: who.ask };
  const vendorId = who.id, total = r2(d.lines.reduce((n, l) => n + r2(l.amount), 0)), now = new Date().toISOString().slice(0, 10);
  let date = DAY.test(d.date) ? d.date : now;
  const get = (path: string, what: string) => io.api("GET", path).then((r) => r[what], (e) => { if (gone(e)) return null; throw e; });
  let cur: any = d.qbId ? await get(`/bill/${d.qbId}`, "Bill") : null;
  if (!cur) {
    const his: any[] = ((await io.query(`SELECT * FROM Bill WHERE TxnDate >= ${io.quote(shift(date, -45))} MAXRESULTS 1000`)).Bill || []).filter((b: any) => String(b.VendorRef?.value || "") === vendorId);
    /* made before, and the answer never got back here */
    cur = his.find((b) => isOurs(b, d.word)) || null;
    if (!cur) {
      const hand = his.find((b) => Math.abs(Number(b.TotalAmt || 0) - total) < 0.01 && !/From Tile OS/.test(note(b)) && !(d.taken || []).includes(String(b.Id)) && String(b.TxnDate || "") >= shift(date, -14) && String(b.TxnDate || "") <= shift(date, 21));
      if (hand) return { ok: true, id: String(hand.Id), doc: hand.DocNumber || undefined, vendorId, linked: true, ...(isPaid(hand) ? { paid: true } : {}) };
    }
  }
  /* something's paid on it there already: it stays as it is */
  if (cur && (isPaid(cur) || Number(cur.Balance ?? cur.TotalAmt) < Number(cur.TotalAmt) - 0.005)) return { ok: true, id: String(cur.Id), doc: cur.DocNumber || undefined, vendorId, onPo: tied(cur), ...(isPaid(cur) ? { paid: true } : {}) };
  /* his POs there, and the line each of these is for: by its words, else where it is when the pay is the same. A line can be billed a few times */
  const pos = new Map<string, any[]>();
  for (const id of new Set(d.lines.map((l) => l.po?.id).filter((x): x is string => !!x))) pos.set(id, ((await get(`/purchaseorder/${id}`, "PurchaseOrder"))?.Line || []).filter(detail));
  const on = d.lines.map((l) => { const ls = l.po ? pos.get(l.po.id) || [] : [], at = l.po && ls[l.po.at]; return l.po ? ls.find((x) => String(x.Description || "") === l.po!.words) || (at && Math.abs(Number(at.Amount) - l.po.pay) < 0.51 ? at : undefined) : undefined; });
  /* the job of each: the PO line's own, else the one that's asked for, if it's still in use */
  const good = new Map<string, boolean>(); let nojob = false;
  for (const id of new Set(d.lines.map((l, i) => (on[i] ? "" : l.customerId || "")).filter(Boolean))) { const c = await get(`/customer/${id}`, "Customer"), yes = !!c?.Id && c.Active !== false; good.set(id, yes); if (!yes) nojob = true; }
  const put = placer(vendorId, io);
  let ties = on.some(Boolean), billable = true, jobs = true, strict = 0, doc = d.doc.slice(0, 21), renamed = false, dated = false;
  const lines = async () => {
    const out: Record<string, unknown>[] = [];
    for (const [i, l] of d.lines.entries()) {
      const src = on[i], x = src && !put.all ? src : undefined, at: Place = x?.ItemBasedExpenseLineDetail ? { item: String(x.ItemBasedExpenseLineDetail.ItemRef?.value) } : x?.AccountBasedExpenseLineDetail ? { account: String(x.AccountBasedExpenseLineDetail.AccountRef?.value) } : await put.place(l);
      const job = src ? detail(src).CustomerRef?.value : l.customerId && good.get(l.customerId) ? l.customerId : "";
      out.push({ ...lineOn(at, r2(l.amount), l, strict, job && jobs ? { CustomerRef: { value: String(job) }, ...(billable ? { BillableStatus: "NotBillable" } : {}) } : {}), ...(ties && src?.Id ? { LinkedTxn: [{ TxnId: l.po!.id, TxnType: "PurchaseOrder", TxnLineId: String(src.Id) }] } : {}) });
    }
    return out;
  };
  for (let n = 0; ; n++) {
    const body = { VendorRef: { value: vendorId }, TxnDate: date, Line: await lines(), PrivateNote: [nameOf(d.word), d.note].filter(Boolean).join(" · ").slice(0, 4000) };
    try {
      const b = cur
        ? (await io.api("POST", "/bill", { ...body, Id: cur.Id, SyncToken: cur.SyncToken, sparse: true, ...(cur.APAccountRef ? { APAccountRef: cur.APAccountRef } : {}) })).Bill
        /* a new word for each try: the same one gets the same answer back, a no included */
        : (await io.api("POST", "/bill", { ...body, DocNumber: doc }, { query: { requestid: `${d.key}${n ? `.${n}` : ""}`.slice(0, 50) } })).Bill;
      return { ok: true, id: String(b.Id), doc: b.DocNumber || undefined, vendorId, onPo: ties && tied(b), ...(nojob ? { nojob } : {}) };
    } catch (e) {
      const t = said(e), dup = code(e) === "6140" || /duplicate document number/i.test(t);
      if (n > 7 || !code(e)) throw e;
      if (ties && /linked|purchase ?order|TxnLineId|TxnId/i.test(t)) ties = false;
      else if (billable && /billable/i.test(t)) billable = false;
      else if (strict < 2 && (code(e) === "6070" || /unit ?price/i.test(t))) strict++;
      else if (!put.all && NO_ITEM.test(t)) await put.stand();
      else if (jobs && /customer|names element/i.test(t)) { jobs = false; nojob = true; }
      else if (!cur && !renamed && dup) { renamed = true; doc = `${d.doc.slice(0, 16)}-${Date.now().toString(36).slice(-4)}`; }
      /* the books of that day are closed: today's */
      else if (!dated && date !== now && (code(e) === "6210" || /clos(?:ed|ing)/i.test(t))) { dated = true; date = now; }
      /* it says no to something else: once more without tying it to the PO */
      else if (ties && !dup) ties = false;
      else throw e;
    }
  }
}
/** it says it's on a PO */
function tied(b: any): boolean { return [...(b?.LinkedTxn || []), ...(b?.Line || []).flatMap((l: any) => l.LinkedTxn || [])].some((x: any) => x?.TxnType === "PurchaseOrder"); }

/** taken back here before it was paid: out of QuickBooks too. Only the one we put in, and only while nothing is paid on it */
export async function dropBill(d: { id: string; word: string }, io: Io): Promise<{ ok: true } | { ok: false; why: string }> {
  const b = await io.api("GET", `/bill/${d.id}`).then((r) => r.Bill, (e) => { if (gone(e)) return null; throw e; });
  if (!b) return { ok: true };
  if (!isOurs(b, d.word)) return { ok: false, why: "byhand" };
  if (Number(b.Balance ?? b.TotalAmt) < Number(b.TotalAmt) - 0.005) return { ok: false, why: "paid" };
  await io.api("POST", "/bill", { Id: b.Id, SyncToken: b.SyncToken }, { query: { operation: "delete" } });
  return { ok: true };
}

/** how they stand there now: what's still to pay, and the day one was paid off */
export async function billsNow(ids: string[], io: Io): Promise<BillAt[]> {
  const out: BillAt[] = [];
  for (let i = 0; i < ids.length; i += 40) {
    const some = ids.slice(i, i + 40), got: any[] = (await io.query(`SELECT * FROM Bill WHERE Id IN (${some.map(io.quote).join(", ")}) MAXRESULTS 100`)).Bill || [];
    for (const id of some) {
      const b = got.find((x) => String(x.Id) === id);
      if (!b) { out.push({ id, gone: true, total: 0, balance: 0 }); continue; }
      const at: BillAt = { id, total: Number(b.TotalAmt || 0), balance: Number(b.Balance ?? b.TotalAmt ?? 0) };
      if (isPaid(b)) {
        const by = (b.LinkedTxn || []).filter((x: any) => /^BillPayment/.test(String(x.TxnType || ""))).map((x: any) => String(x.TxnId)).slice(0, 4);
        const days = await Promise.all(by.map((p: string) => io.api("GET", `/billpayment/${p}`).then((r) => String(r.BillPayment?.TxnDate || ""), () => "")));
        const last = days.filter((x) => DAY.test(x)).sort().pop();
        if (last) at.paidOn = last;
      }
      out.push(at);
    }
  }
  return out;
}
