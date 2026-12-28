/* (Dec 28) Who a client's invoice goes to, the way it's set in QuickBooks (Hudy sets who's copied there, and an invoice
 * from Tile OS left them out): the emails on this job's last invoice, else on the builder's last ones, else on their last
 * estimate, else the customer's own. Read only: nothing in QuickBooks changes */

/** the emails in one QuickBooks field: "a@x.com, b@y.com" */
export const mailsIn = (t: unknown): string[] => Array.from(new Set(String(t || "").toLowerCase().split(/[\s,;]+/).map((x) => x.replace(/^<|>$/g, "")).filter((x) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x))));

export type BillMails = { to: string[]; cc: string[]; /** where it's from: the last invoice (or estimate) they got */ doc?: string; date?: string };
type Row = { CustomerRef?: { value?: string; name?: string }; BillEmail?: { Address?: string }; BillEmailCc?: { Address?: string }; BillEmailBcc?: { Address?: string }; DocNumber?: string; TxnDate?: string };
const has = (r: Row) => mailsIn(r.BillEmail?.Address).length > 0;
const copies = (r: Row) => [...mailsIn(r.BillEmailCc?.Address), ...mailsIn(r.BillEmailBcc?.Address)];
const same = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** the newest first in `rows`. To: the job's own last one, else its builder's last. Copies: the job's own, else the ones
 *  its builder's last invoice with copies had */
export function pickMails(rows: Row[], d: { ids: string[]; builder?: string }): BillMails | null {
  const own = (r: Row) => d.ids.includes(String(r.CustomerRef?.value || ""));
  const b = same(d.builder || "");
  const theirs = (r: Row) => !!b && same(String(r.CustomerRef?.name || "").split(":")[0]) === b;
  const ok = rows.filter(has);
  const withCopies = ok.find((r) => own(r) && copies(r).length) || ok.find((r) => theirs(r) && copies(r).length);
  const hit = ok.find((r) => own(r) && copies(r).length) || ok.find(own) || withCopies || ok.find(theirs);
  if (!hit) return null;
  const to = mailsIn(hit.BillEmail?.Address);
  const cc = withCopies ? copies(withCopies) : [];
  return { to, cc: Array.from(new Set(cc)).filter((x) => !to.includes(x)), ...(hit.DocNumber ? { doc: String(hit.DocNumber) } : {}), ...(hit.TxnDate ? { date: String(hit.TxnDate) } : {}) };
}

export async function billMails(query: (q: string) => Promise<any>, d: { ids: string[]; builder?: string }): Promise<BillMails> {
  const last = async (what: string, n: number): Promise<Row[]> => {
    const r = await query(`SELECT * FROM ${what} ORDERBY MetaData.CreateTime DESC MAXRESULTS ${n}`).catch(() => query(`SELECT * FROM ${what} MAXRESULTS ${n}`)).catch(() => ({}));
    return (r?.[what] || []) as Row[];
  };
  const inv = pickMails(await last("Invoice", 500), d);
  if (inv?.cc.length) return inv;
  const est = pickMails(await last("Estimate", 300), d);
  if (est?.cc.length) return inv ? { ...inv, cc: est.cc.filter((x) => !inv.to.includes(x)) } : est;
  if (inv || est) return (inv || est)!;
  /* nothing was sent to them yet: the customer's own email there */
  if (d.ids.length) {
    const r = await query(`SELECT * FROM Customer WHERE Id IN (${d.ids.map((x) => `'${x.replace(/[^0-9]/g, "")}'`).join(", ")})`).catch(() => ({}));
    const by = new Map(((r?.Customer || []) as any[]).map((c) => [String(c.Id), mailsIn(c.PrimaryEmailAddr?.Address)]));
    for (const id of d.ids) { const m = by.get(id); if (m?.length) return { to: m.slice(0, 1), cc: m.slice(1) }; }
  }
  return { to: [], cc: [] };
}
