/* (Dec 25, 15:54, Jacob: "start creating estimates in Tile OS, send it from QuickBooks for now, and edit or revise it
 * here") An estimate written here goes into QuickBooks line by line, the way they're written there: the job's own
 * customer under its builder, each room's name over its lines, each line on its product or service. One that's there
 * is changed, never made twice — and never written over a change someone made there since it was opened. */
import { linesOf, nextNumber, toQuickBooks, type OpenEst, type WriteLine } from "./estlines";

export type WriteCustomer = {
  /** the job's own customer in QuickBooks, when it's there */
  id?: string;
  /** the job: "15 Rose Park Cres" */
  name: string;
  /** who it's for: the customer the job goes under */
  under?: { id?: string; name: string };
  address?: string;
  email?: string;
};
export type WriteEst = {
  /** in QuickBooks already: which one, and which version of it was opened */
  id?: string;
  sync?: string;
  /** asked twice (a dropped connection): made once */
  key: string;
  customer?: WriteCustomer;
  lines: WriteLine[];
  date?: string;
  email?: string;
};
/** what it needs from QuickBooks (the server's own; a pretend one in the checks) */
export type QbIo = {
  api: (method: "GET" | "POST", path: string, body?: unknown, o?: { query?: Record<string, string> }) => Promise<any>;
  query: (q: string) => Promise<any>;
  quote: (t: string) => string;
  customerFor: (c: { name: string; email?: string; address?: string; qbId?: string }) => Promise<string>;
  itemFor: (l: { itemId?: string; itemName?: string; amount: number; description: string }) => Promise<string>;
  /** an item by its name there, or nothing */
  findItem: (name: string) => Promise<string | undefined>;
  customNumbers: () => Promise<boolean>;
  bare: (n: string) => string;
  fail: (why: string, detail: string) => Error;
};

export async function openEst(id: string, io: QbIo): Promise<OpenEst> {
  const e = (await io.api("GET", `/estimate/${encodeURIComponent(id)}`)).Estimate;
  const tax = Number(e?.TxnTaxDetail?.TotalTax || 0);
  return {
    id: String(e.Id), sync: String(e.SyncToken), ...(e.DocNumber ? { doc: String(e.DocNumber) } : {}), date: String(e.TxnDate || ""),
    ...(e.TxnStatus ? { status: String(e.TxnStatus) } : {}),
    customerId: String(e.CustomerRef?.value || ""), customer: String(e.CustomerRef?.name || ""),
    ...(e.BillEmail?.Address ? { email: String(e.BillEmail.Address) } : {}),
    total: Number(e.TotalAmt || 0), ...(tax ? { tax } : {}), lines: linesOf(e),
  };
}

/** the job's customer: the one that's there, or a new one under who it's for */
export async function jobCustomer(c: WriteCustomer, io: QbIo): Promise<string> {
  if (c.id) return c.id;
  /* QuickBooks keeps ":" for a job under a customer */
  const clean = (t: string) => t.replace(/[:\t\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  const name = clean(c.name) || "Job";
  const top = c.under && io.bare(c.under.name) !== io.bare(name) ? { ...c.under, name: clean(c.under.name) } : undefined;
  if (!top?.name) return io.customerFor({ name, email: c.email, address: c.address });
  const parent = top.id || (await io.customerFor({ name: top.name, email: c.email }));
  const same = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "") === name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const near: any[] = (await io.query(`SELECT * FROM Customer WHERE DisplayName LIKE ${io.quote(name.replace(/[%']/g, "").slice(0, 40) + "%")} MAXRESULTS 100`)).Customer || [];
  const mine = near.find((x) => String(x.ParentRef?.value || "") === parent && (same(String(x.DisplayName || "")) || same(String(x.DisplayName || "").replace(/\s*\([^)]*\)$/, ""))));
  if (mine?.Id) return String(mine.Id);
  const make = async (DisplayName: string) =>
    String((await io.api("POST", "/customer", {
      DisplayName, Job: true, BillWithParent: true, ParentRef: { value: parent },
      ...(c.address ? { ShipAddr: { Line1: c.address.slice(0, 500) } } : {}),
      ...(c.email ? { PrimaryEmailAddr: { Address: c.email } } : {}),
    })).Customer.Id);
  /* no two customers there can have the same name: the same street for someone else says for whom */
  const longer = `${name} (${top.name})`.slice(0, 100);
  if (near.some((x) => String(x.DisplayName || "").toLowerCase() === name.toLowerCase())) return make(longer);
  try {
    return await make(name);
  } catch (e: any) {
    if (/duplicate name|6240/i.test(String(e?.message || ""))) return make(longer);
    throw e;
  }
}

/** a customer known from before that isn't there any more (made inactive, merged into another one): it's looked up by its
 *  name again */
export async function stillThere(c: WriteCustomer, io: QbIo): Promise<WriteCustomer> {
  const good = (x?: string): x is string => !!x && /^\d{1,20}$/.test(x);
  const ids = [c.id, c.under?.id].filter(good);
  const r = ids.length ? await io.query(`SELECT * FROM Customer WHERE Id IN (${ids.map((x) => io.quote(x)).join(", ")})`) : {};
  const on = new Set(((r?.Customer || []) as any[]).filter((x) => x.Active !== false).map((x) => String(x.Id)));
  const { id, under, ...rest } = c;
  return { ...rest, ...(id && on.has(id) ? { id } : {}), ...(under ? { under: { name: under.name, ...(under.id && on.has(under.id) ? { id: under.id } : {}) } } : {}) };
}
/** the builder a job is under (a customer of its own: itself) */
export async function overIt(id: string, io: QbIo): Promise<string | undefined> {
  try { return String((await io.api("GET", `/customer/${encodeURIComponent(id)}`)).Customer?.ParentRef?.value || id); } catch { return undefined; }
}

/** put it in QuickBooks. Its estimate, as QuickBooks has it now */
export async function writeEst(d: WriteEst, io: QbIo): Promise<any> {
  const itemRef = (l: WriteLine) => io.itemFor({ itemId: l.itemId, itemName: l.item, amount: l.amount, description: l.text });
  const headRef = async (l: WriteLine) => l.itemId || (l.item ? io.findItem(l.item) : undefined);
  if (d.id) {
    const raw = (await io.api("GET", `/estimate/${encodeURIComponent(d.id)}`)).Estimate;
    if (/^(closed|converted)$/i.test(String(raw?.TxnStatus || ""))) throw io.fail("closed", "It’s an invoice in QuickBooks already");
    if (String(raw?.SyncToken) !== d.sync) throw io.fail("changed", "Someone changed it in QuickBooks since you opened it");
    const Line = await toQuickBooks(d.lines, raw, itemRef, headRef);
    try {
      return (await io.api("POST", "/estimate", {
        Id: raw.Id, SyncToken: raw.SyncToken, sparse: true, CustomerRef: raw.CustomerRef, Line,
        ...(d.email ? { BillEmail: { Address: d.email } } : {}),
        /* one that was lost and is offered again: it waits for an answer */
        ...(/^rejected$/i.test(String(raw.TxnStatus || "")) ? { TxnStatus: "Pending" } : {}),
      })).Estimate;
    } catch (e: any) {
      if (e?.why === "stale") throw io.fail("changed", "Someone changed it in QuickBooks just now");
      throw e;
    }
  }
  if (!d.customer?.name) throw io.fail("error", "It needs a customer");
  const customerId = await jobCustomer(d.customer, io);
  const Line = await toQuickBooks(d.lines, null, itemRef, headRef);
  let DocNumber: string | undefined;
  if (await io.customNumbers()) {
    const last: any[] = (await io.query("SELECT * FROM Estimate ORDERBY MetaData.CreateTime DESC MAXRESULTS 50")).Estimate || [];
    DocNumber = nextNumber(last.map((x) => x.DocNumber));
  }
  return (await io.api("POST", "/estimate", {
    CustomerRef: { value: customerId }, Line, TxnStatus: "Pending",
    ...(DocNumber ? { DocNumber } : {}), ...(d.date ? { TxnDate: d.date } : {}), ...(d.email ? { BillEmail: { Address: d.email } } : {}),
  }, { query: { requestid: d.key.slice(0, 50) } })).Estimate;
}

/** what's sent makes sense: before anything is asked of QuickBooks */
export function checkEst(d: WriteEst): WriteEst {
  if (!d?.key || !Array.isArray(d.lines) || !d.lines.length || d.lines.length > 600) throw new Error("Nothing on the estimate");
  for (const x of [d.id, d.customer?.id, d.customer?.under?.id, ...d.lines.map((l) => l.itemId)]) if (x && !/^\d{1,20}$/.test(String(x))) throw new Error("Bad id");
  if (d.id && !/^\d{1,9}$/.test(String(d.sync || ""))) throw new Error("Open it again first");
  if (!d.id && !d.customer?.name?.trim()) throw new Error("It needs a customer");
  const num = (n: unknown) => n === undefined || (typeof n === "number" && isFinite(n) && Math.abs(n) < 1e8);
  for (const l of d.lines) {
    if (!["head", "work", "kept"].includes(l.kind) || typeof l.text !== "string" || !num(l.qty) || !num(l.rate) || !num(l.amount) || typeof l.amount !== "number") throw new Error("A line isn’t right");
  }
  if (!d.lines.some((l) => l.kind === "work" && (l.rate || l.amount))) throw new Error("Nothing on it has a price");
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) throw new Error("That email isn’t right");
  if (d.date && !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error("Bad date");
  return d;
}
