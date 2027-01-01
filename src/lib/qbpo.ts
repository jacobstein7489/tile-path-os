/* An installer's PO, put into QuickBooks (the server does it: quickbooks.ts qbPushPO; a pretend QuickBooks in the checks).
 * (Dec 31, 13:34, Jacob: "I just sent the PO… I don't see it created in QuickBooks") What QuickBooks wants of a PO, and what's done when
 * something there isn't so, instead of giving the PO back:
 *   Each line on a product or service that's marked there as bought from a vendor (it has an expense account): QuickBooks refuses the whole
 *     PO over one that isn't. That line goes on the one his other POs are on, and its words say what it is. None there at all: on the
 *     account for what installers cost.
 *   His vendor: the one matched before, else the one with his phone, his email or his name. Nobody sure: asked, the likely ones first.
 *   A job that's still there; a number nobody used; "billable" only where the plan has it.
 * One made there by hand already (his, the same job, the same amount) is taken as its copy: never two
 * (Dec 31, 17:04, Jacob: "I pay 3.75 and then times 186 equals to 698. He put in just 698 instead of splitting it up") each line how many × his
 *   rate. QuickBooks takes that only when it comes to the amount to the cent, so the amount is to the cent (lib/poline payFor)
 * (Jan 1, 11:48, Jacob: "It came in as a lump sum, not divided by the rate") QuickBooks has a quantity and a rate only on a product or service
 *   that's marked there as bought from a vendor; a line on an account is one sum. So a line never goes on an account while there's another way:
 *   with nothing there an installer's work can be on, one service is added for it, once ("Installer labor", on the account installers cost is on) */
import type { QbIo } from "./qbestimate";
import { payFor } from "./poline";

export type PoIn = {
  /** already in QuickBooks: changed, not made twice */
  qbId?: string;
  /** this PO's own word: asked twice (a dropped connection), QuickBooks makes it once */
  key: string;
  /** the installer's vendor there, once known; else he's looked for by his phone, his email, his name */
  vendorId?: string;
  vendorName: string;
  vendorPhone?: string;
  vendorEmail?: string;
  /** he isn't there: make him a vendor (somebody pressed it) */
  newVendor?: boolean;
  /** the job there, on every line; or the estimate it's from, to read it off that */
  customerId?: string;
  estId?: string;
  lines: { amount: number; description: string; itemName?: string; n?: number; /** his rate for one of them */ rate?: number }[];
  /** it's there already, from when its lines were one sum each: only its lines are written again, and only if nobody touched it there */
  tidy?: boolean;
  docNumber: string;
  note?: string;
  /** he turned it down, or it was taken off here / back in use */
  status?: "Open" | "Closed";
};
export type PoOut =
  | { ok: true; id: string; doc?: string; vendorId: string; /** it was there already, made by hand: this is its copy now */ linked?: boolean; /** its job isn't there any more: it's in, on no job */ nojob?: boolean; /** (tidy) left as it is there */ left?: boolean; /** the service that was added there for its lines */ made?: string; /** a line is one sum there, without how many × his rate: nothing there takes them */ sums?: boolean }
  | { ok: false; why: string; detail?: string; /** nobody there for sure: who he could be, the likely ones first */ vendors?: { id: string; name: string }[] };
export type Io = Pick<QbIo, "api" | "query" | "quote" | "fail">;

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const said = (e: any) => String(e?.message || "");
export const code = (e: any) => String(e?.code || "");
/** what's asked for isn't in QuickBooks (deleted, or never was) */
export const gone = (e: any) => code(e) === "610" || (code(e) === "2500" && /not found/i.test(said(e))) || /object not found/i.test(said(e));
export const back = (days: number) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);

/* ---------------- who he is there ---------------- */
const spaced = (n: string) => ` ${n.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
const ten = (t: unknown) => String(t || "").replace(/\D/g, "").slice(-10);
const namesOf = (v: any): string[] => [v.DisplayName, v.CompanyName, v.PrintOnCheckName, [v.GivenName, v.FamilyName].filter(Boolean).join(" ")].map((x) => String(x || "").trim()).filter(Boolean);
const phonesOf = (v: any): string[] => [v.PrimaryPhone, v.Mobile, v.AlternatePhone].map((x) => ten(x?.FreeFormNumber)).filter((x) => x.length === 10);
const mailsOf = (v: any): string[] => String(v.PrimaryEmailAddr?.Address || "").toLowerCase().split(/[,;\s]+/).filter(Boolean);
export type Whose = Pick<PoIn, "key" | "vendorId" | "vendorName" | "vendorPhone" | "vendorEmail" | "newVendor">;
export async function vendorFor(d: Whose, io: Io): Promise<{ id: string } | { ask: { id: string; name: string }[] }> {
  if (d.vendorId) {
    const v = await io.api("GET", `/vendor/${d.vendorId}`).then((r) => r.Vendor, (e) => { if (gone(e)) return null; throw e; });
    if (v?.Id && v.Active !== false) return { id: String(v.Id) };
  }
  const all: any[] = (await io.query("SELECT * FROM Vendor WHERE Active = true MAXRESULTS 1000")).Vendor || [];
  const by = (hit: (v: any) => boolean) => all.filter(hit);
  const want = spaced(d.vendorName), tel = ten(d.vendorPhone), mail = String(d.vendorEmail || "").trim().toLowerCase();
  const same = by((v) => namesOf(v).some((n) => spaced(n) === want));
  /* one with his phone or his email is him; else one by his name. None, or two: asked */
  for (const has of [tel.length === 10 ? by((v) => phonesOf(v).includes(tel)) : [], mail ? by((v) => mailsOf(v).includes(mail)) : [], want.trim() ? (same.length ? same : by((v) => namesOf(v).some((n) => spaced(n).includes(want)))) : []]) if (has.length === 1) return { id: String(has[0].Id) };
  if (d.newVendor) {
    const make = async (name: string, word = "v") => String((await io.api("POST", "/vendor", { DisplayName: name.replace(/[:\t\r\n]+/g, " ").trim().slice(0, 100), ...(d.vendorPhone ? { PrimaryPhone: { FreeFormNumber: d.vendorPhone.slice(0, 30) } } : {}), ...(mail ? { PrimaryEmailAddr: { Address: mail } } : {}) }, { query: { requestid: `${word}.${d.key}`.slice(0, 50) } })).Vendor.Id);
    /* no two names there can be the same, a customer's or an employee's either */
    try { return { id: await make(d.vendorName) }; } catch (e) { if (code(e) === "6240" || /duplicate name/i.test(said(e))) return { id: await make(`${d.vendorName} (installer)`, "w") }; throw e; }
  }
  const words = want.trim().split(" ").filter((w) => w.length > 2);
  const near = (v: any) => namesOf(v).some((n) => spaced(n).trim().split(" ").some((w) => words.some((x) => w === x || (w.length > 3 && x.length > 3 && w.slice(0, 4) === x.slice(0, 4)))));
  return { ask: all.map((v) => ({ id: String(v.Id), name: namesOf(v)[0] || `Vendor ${v.Id}`, near: near(v) })).sort((a, b) => Number(b.near) - Number(a.near) || a.name.localeCompare(b.name)).map(({ id, name }) => ({ id, name })) };
}

/* ---------------- what each line goes on ---------------- */
export type Place = { item?: string; account?: string };
/** marked there as bought from a vendor: the only ones QuickBooks takes on a PO */
const buys = (i: any) => !!i?.Id && i.Active !== false && i.Type !== "Category" && !!i.ExpenseAccountRef?.value;
const PLAIN = /^(tile )?(sub-?\s?contract\w*|install\w*|labou?r)( (labou?r|work|costs?|services?))?$/i;
/** the service that's added there when an installer's work has nothing it can be on */
export const OURS = "Installer labor";
/** adds it: bought on the account installers cost is on, sold on the account his other services are (QuickBooks wants one for each). That name is
 *  taken there by something that can't be on a PO: the next one. It won't have it at all: none */
async function addOurs(all: any[], expense: string, io: Io): Promise<{ item: string; made: string } | null> {
  const sold = new Map<string, number>();
  for (const i of all) { const a = i.Type === "Service" && i.IncomeAccountRef?.value; if (a) sold.set(String(a), (sold.get(String(a)) || 0) + 1); }
  const income = [...sold].sort((a, b) => b[1] - a[1])[0]?.[0] || String((await io.query("SELECT * FROM Account WHERE AccountType = 'Income' AND Active = true MAXRESULTS 50")).Account?.[0]?.Id || "");
  for (const Name of [OURS, `${OURS} (PO)`]) {
    try {
      const i = (await io.api("POST", "/item", { Name, Type: "Service", ...(income ? { IncomeAccountRef: { value: income } } : {}), ExpenseAccountRef: { value: expense }, PurchaseDesc: "What an installer is paid. From Tile OS" })).Item;
      if (i?.Id) return { item: String(i.Id), made: Name };
    } catch (e) { if (!code(e)) throw e; if (code(e) !== "6240" && !/duplicate name/i.test(said(e))) return null; }
  }
  return null;
}
/** for a line whose own product can't be on a PO: the plain "Labor" kind of one if there is one, in use first, or the one his POs and bills are
 *  on. None: ours, added there. That didn't go: any service that can, else the account his are on, or the one for what installers cost */
async function spareFor(vendorId: string, items: () => Promise<any[]>, io: Io): Promise<Place & { made?: string }> {
  const read = (what: string): Promise<any[]> => io.query(`SELECT * FROM ${what} WHERE TxnDate >= ${io.quote(back(540))} MAXRESULTS 1000`).then((r) => r[what] || [], () => []);
  const [all, pos, bills] = await Promise.all([items(), read("PurchaseOrder"), read("Bill")]);
  const on = new Map<string, number>(), his = new Map<string, number>(), accounts = new Map<string, number>();
  const add = (m: Map<string, number>, k?: string) => { if (k) m.set(k, (m.get(k) || 0) + 1); };
  for (const t of [...pos, ...bills]) for (const l of t.Line || []) {
    const i = l.ItemBasedExpenseLineDetail?.ItemRef?.value, a = l.AccountBasedExpenseLineDetail?.AccountRef?.value, him = String(t.VendorRef?.value || "") === vendorId;
    add(on, i && String(i)); if (him) { add(his, i && String(i)); add(accounts, a && String(a)); }
  }
  const n = (m: Map<string, number>, i: any) => m.get(String(i.Id)) || 0, plain = (i: any) => PLAIN.test(String(i.Name || "").trim().replace(/ \(PO\)$/, ""));
  /* never one for materials, unless his own POs are on it */
  const can = all.filter((i) => buys(i) && (i.Type === "Service" || n(his, i) > 0));
  can.sort((a, b) => Number(plain(b) && n(on, b) > 0) - Number(plain(a) && n(on, a) > 0) || n(his, b) - n(his, a) || Number(plain(b)) - Number(plain(a)) || n(on, b) - n(on, a));
  /* a service that's for something else isn't an installer's work */
  const fits = can.find((i) => plain(i) || n(his, i) > 0);
  if (fits) return { item: String(fits.Id) };
  let account = [...accounts].sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const kind of account ? [] : ["Cost of Goods Sold", "Expense"]) {
    const costs: any[] = (await io.query(`SELECT * FROM Account WHERE AccountType = '${kind}' AND Active = true MAXRESULTS 200`)).Account || [];
    const one = costs.find((a) => /sub.?contract|install/i.test(String(a.Name || ""))) || costs.find((a) => /labou?r/i.test(String(a.Name || ""))) || (kind === "Expense" ? undefined : costs[0]);
    if (one?.Id) { account = String(one.Id); break; }
  }
  const ours = account ? await addOurs(all, account, io) : null;
  if (ours) return ours;
  if (can[0]) return { item: String(can[0].Id) };
  if (account) return { account };
  throw io.fail("noplace", "QuickBooks has nothing a PO can be on. Open your labor service there, tick “I purchase this product/service from a vendor”, and save");
}

/** QuickBooks won't have that product on it */
export const NO_ITEM = /select an account|account associated|account type|marked for purchase|ItemRef|\bitem\b|product\/?\s?(or )?service/i;
/** each line on its own product there; one that can't be on a PO or a bill, on the stand-in */
export function placer(vendorId: string, io: Io) {
  let spare: (Place & { made?: string }) | undefined, all = false;
  const own = new Map<string, string>();
  /* the products, read once (a PO can have twenty different ones on it) */
  let list: Promise<any[]> | undefined;
  const items = () => (list ??= io.query("SELECT * FROM Item WHERE Active = true MAXRESULTS 1000").then((r) => (r.Item || []) as any[]));
  return {
    get all() { return all; },
    /** the service that was added there for it */
    get made() { return spare?.made; },
    /** none of them on its own: all on the stand-in */
    stand: async () => { all = true; spare ??= await spareFor(vendorId, items, io); },
    place: async (l: { itemName?: string }): Promise<Place> => {
      const name = (l.itemName || "").trim();
      if (name && !all) {
        if (!own.has(name)) {
          const leaf = name.split(":").pop()!.trim().toLowerCase(), here = await items(), byName = (x: any[]) => x.filter((i) => String(i.Name || "").trim().toLowerCase() === leaf);
          /* more than a thousand there: that one is asked for */
          const hits: any[] = byName(here).length || here.length < 1000 ? byName(here) : (await io.query(`SELECT * FROM Item WHERE Name = ${io.quote(name.split(":").pop()!.trim())}`)).Item || [];
          const hit = hits.find((i) => i.FullyQualifiedName === name && buys(i)) || hits.find(buys);
          own.set(name, hit ? String(hit.Id) : "");
        }
        if (own.get(name)) return { item: own.get(name) };
      }
      return (spare ??= await spareFor(vendorId, items, io));
    },
  };
}
/** one line there: what it's on, how many × each, whose job. QuickBooks wants how many × each to be the amount, to the cent. A sum typed in:
 *  what one of them comes to, as fine as it takes (700 for 186 is 3.76344 each). It doesn't: it's one, at the amount.
 *  strict (it said no to one): 1, no finer than a cent each; 2, only what comes to whole cents by itself, nothing rounded */
export function lineOn(at: Place, amt: number, l: { n?: number; rate?: number; description: string }, strict: number, whose: Record<string, unknown>): Record<string, unknown> {
  const fits = (x: number) => !!l.n && x > 0 && payFor(l.n, x) === amt, cut = l.n ? Math.round((amt / l.n) * 1e5) / 1e5 : 0;
  const each = [l.rate, l.n ? r2(amt / l.n) : 0].find((x) => !!x && fits(x) && (strict < 2 || Math.abs(x * l.n! - amt) < 1e-6)) || (!strict && l.n && Math.round(cut * l.n * 100) / 100 === amt ? cut : 0), even = !!each;
  return at.item
    ? { Amount: amt, DetailType: "ItemBasedExpenseLineDetail", Description: l.description.slice(0, 4000), ItemBasedExpenseLineDetail: { ItemRef: { value: at.item }, Qty: even ? l.n : 1, UnitPrice: even ? each : amt, ...whose } }
    : { Amount: amt, DetailType: "AccountBasedExpenseLineDetail", Description: l.description.slice(0, 4000), AccountBasedExpenseLineDetail: { AccountRef: { value: at.account }, ...whose } };
}

export async function writePo(d: PoIn, io: Io): Promise<PoOut> {
  const who = await vendorFor(d, io);
  if ("ask" in who) return { ok: false, why: "novendor", vendors: who.ask };
  /* (one made by hand there, or by us before, can be in whole dollars) */
  const vendorId = who.id, total = r2(d.lines.reduce((n, l) => n + r2(l.amount), 0)), near = d.lines.length * 0.5 + 0.01;
  /* its job there, still in use */
  let job = d.customerId || (d.estId ? await io.api("GET", `/estimate/${d.estId}`).then((r) => String(r.Estimate?.CustomerRef?.value || ""), () => "") : ""), nojob = false;
  if (job) {
    const c = await io.api("GET", `/customer/${job}`).then((r) => r.Customer, (e) => { if (gone(e)) return null; throw e; });
    if (!c?.Id || c.Active === false) { job = ""; nojob = true; }
  }
  /* the one there now: its copy, or none (made for the first time, or it was deleted there) */
  let cur: any = d.qbId ? await io.api("GET", `/purchaseorder/${d.qbId}`).then((r) => r.PurchaseOrder, (e) => { if (gone(e)) return null; throw e; }) : null;
  /* closed here, and it isn't there any more: there's nothing to close */
  if (d.qbId && !cur && d.status === "Closed") return { ok: true, id: d.qbId, vendorId };
  if (d.tidy) {
    const was: any[] = (cur?.Line || []).filter((l: any) => l.ItemBasedExpenseLineDetail || l.AccountBasedExpenseLineDetail);
    /* made by hand there, closed, billed already, or changed there since: it's how somebody wants it */
    const ours = cur && /^From Tile OS/.test(String(cur.PrivateNote || "")) && cur.POStatus !== "Closed" && !(cur.LinkedTxn || []).length && was.length === d.lines.length && was.every((l, i) => Math.abs(Number(l.Amount) - d.lines[i].amount) < 0.51);
    /* or it's the way it should be already: how many × his rate on each */
    const right = was.every((l, i) => { const x = l.ItemBasedExpenseLineDetail, y = d.lines[i]; return !y?.n || !y.rate || payFor(y.n, y.rate) !== r2(y.amount) || (!!x && Number(x.Qty) === y.n && Math.abs(Number(x.UnitPrice) - y.rate) < 1e-6); });
    if (!ours || right) return { ok: true, id: d.qbId || "", doc: cur?.DocNumber || undefined, vendorId, left: true };
  }
  if (!cur) {
    const recent: any[] = await io.query(`SELECT * FROM PurchaseOrder WHERE TxnDate >= ${io.quote(back(45))} MAXRESULTS 1000`).then((r) => r.PurchaseOrder || [], () => []);
    const his = recent.filter((o) => String(o.VendorRef?.value || "") === vendorId), note = (o: any) => String(o.PrivateNote || "");
    /* made before, and the answer never got back here */
    cur = his.find((o) => note(o).startsWith(`From Tile OS · ${d.docNumber}`) && !/[0-9]/.test(note(o).charAt(`From Tile OS · ${d.docNumber}`.length))) || null;
    if (!cur) {
      const jobs = (o: any) => (o.Line || []).map((l: any) => String((l.ItemBasedExpenseLineDetail || l.AccountBasedExpenseLineDetail)?.CustomerRef?.value || "")).filter(Boolean);
      const hand = his.find((o) => Math.abs(Number(o.TotalAmt || 0) - total) < near && !/From Tile OS/.test(note(o)) && (!job || !jobs(o).length || jobs(o).includes(job)));
      if (hand) return { ok: true, id: String(hand.Id), doc: hand.DocNumber || undefined, vendorId, linked: true };
    }
  }
  const put = placer(vendorId, io);
  let billable = true, strict = 0, doc = d.docNumber.slice(0, 21), renamed = false;
  /* (Dec 31) billed on already: each line stays the one his bills are on, by its words, else by where it is */
  const had: any[] = (cur?.LinkedTxn || []).length ? (cur.Line || []).filter((l: any) => l.ItemBasedExpenseLineDetail || l.AccountBasedExpenseLineDetail) : [], ids = new Map<number, string>();
  if (had.length) {
    const left = [...had];
    d.lines.forEach((l, i) => { const k = left.findIndex((x) => String(x.Description || "") === l.description); if (k >= 0) ids.set(i, String(left.splice(k, 1)[0].Id)); });
    d.lines.forEach((_, i) => { const x = had[i]; if (!ids.has(i) && x && left.includes(x)) { ids.set(i, String(x.Id)); left.splice(left.indexOf(x), 1); } });
  }
  const lines = async () => {
    const out: Record<string, unknown>[] = [];
    for (const [i, l] of d.lines.entries()) {
      const at = await put.place(l), amt = r2(l.amount), whose = job ? { CustomerRef: { value: job }, ...(billable ? { BillableStatus: "NotBillable" } : {}) } : {}, id = ids.get(i);
      out.push({ ...(id ? { Id: id } : {}), ...lineOn(at, amt, l, strict, whose) });
    }
    return out;
  };
  let ap = "";
  if (!cur) {
    ap = String((await io.query("SELECT * FROM Account WHERE AccountType = 'Accounts Payable' AND Active = true MAXRESULTS 10")).Account?.[0]?.Id || "");
    if (!ap) throw io.fail("noplace", "QuickBooks has no accounts payable account");
  }
  for (let n = 0; ; n++) {
    const body = { VendorRef: { value: vendorId }, Line: await lines(), ...(d.note ? { PrivateNote: d.note.slice(0, 4000) } : {}), ...(d.status ? { POStatus: d.status } : {}) };
    try {
      const po = cur
        ? (await io.api("POST", "/purchaseorder", { ...body, Id: cur.Id, SyncToken: cur.SyncToken, sparse: true, APAccountRef: cur.APAccountRef })).PurchaseOrder
        /* a new word for each try: the same one gets the same answer back, a no included */
        : (await io.api("POST", "/purchaseorder", { ...body, APAccountRef: { value: ap }, DocNumber: doc }, { query: { requestid: `${d.key}${n ? `.${n}` : ""}`.slice(0, 50) } })).PurchaseOrder;
      const sums = body.Line.some((l: any, i) => !!d.lines[i]?.n && !!d.lines[i]?.rate && !l.ItemBasedExpenseLineDetail);
      return { ok: true, id: String(po.Id), doc: po.DocNumber || undefined, vendorId, ...(nojob ? { nojob } : {}), ...(put.made ? { made: put.made } : {}), ...(sums ? { sums } : {}) };
    } catch (e) {
      const t = said(e);
      if (n > 5 || !code(e)) throw e;
      if (billable && /billable/i.test(t)) billable = false;
      else if (strict < 2 && (code(e) === "6070" || /unit ?price/i.test(t))) strict++;
      else if (!put.all && NO_ITEM.test(t)) await put.stand();
      else if (job && /customer|names element/i.test(t)) { job = ""; nojob = true; }
      else if (!cur && !renamed && (code(e) === "6140" || /duplicate document number/i.test(t))) { renamed = true; doc = `${d.docNumber.slice(0, 16)}-${Date.now().toString(36).slice(-4)}`; }
      else throw e;
    }
  }
}
