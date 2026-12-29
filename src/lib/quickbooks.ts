/* QuickBooks Online for Tile OS: Tile OS makes and changes the invoices and records the payments; QuickBooks gets
 * each one, and keeps the books. Payments made in QuickBooks (a client paying the invoice online) come back.
 * The admin connects it once (Settings → Connections → QuickBooks). Only the team can use it; only the admin can
 * connect or disconnect. */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { qbConfigured, qbEnv, readConn, writeConn, dropConn, newState, authorizeUrl, revoke, api, query, quote, toBase64, QbError, LINK, LINK_MS, isLink } from "./quickbooks.server";
import { send as sendMail, mailConfigured } from "./mail.server";
import { checkEst, jobCustomer, openEst, overIt, stillThere, writeEst, type QbIo, type WriteCustomer, type WriteEst } from "./qbestimate";
import type { OpenEst } from "./estlines";
import { billMails, type BillMails } from "./qbmails";

const roles = async (context: any): Promise<string[]> => {
  const { data } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  return (data || []).map((r: { role: string }) => r.role);
};
/** a long list, a thousand at a time: always in the same order, or one could fall between two reads (Dec 26: "I don't
 *  see 49"). A QuickBooks that won't order it: the way it comes */
const inOrder = (what: string, part: string) => query(`${what} ORDERBY Id ${part}`).catch((e) => { if (e instanceof QbError && e.why === "api") return query(`${what} ${part}`); throw e; });
const plain = (e: any) => (e instanceof QbError ? { why: e.why, detail: e.message } : { why: "error", detail: String(e?.message || e).slice(0, 300) });

export type QbStatus = { configured: boolean; connected: boolean; company?: string; env: "sandbox" | "production"; since?: string; mail: boolean; problem?: string; /** a link made for the QuickBooks admin, still waiting: the link and until when it works (the admin's view only) */ link?: string; linkUntil?: string };
/** is it set up, is it connected, to which company — and is email set up */
export const qbStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<QbStatus> => {
    const base = { configured: qbConfigured(), connected: false, env: qbEnv(), mail: mailConfigured() };
    const mine = await roles(context);
    if (!mine.length) return base;
    try {
      const c = await readConn();
      const waiting = mine.includes("admin") && !c?.refresh_token && !!c?.state && isLink(c.state) && !!c.state_expires && Date.parse(c.state_expires) > Date.now();
      const link = waiting ? `${c!.origin || new URL(getRequest().url).origin}/api/quickbooks/start?s=${c!.state}` : "";
      return { ...base, connected: !!c?.refresh_token, company: c?.company || undefined, since: c?.connected_at || undefined, ...(waiting ? { link, linkUntil: c!.state_expires! } : {}) };
    } catch (e: any) {
      return { ...base, problem: e instanceof QbError ? e.why : "error" };
    }
  });

/** the admin connects: a one-time word is kept, and he goes to Intuit to say yes. `link`: he isn't a QuickBooks admin —
 *  a link for the one who is (it works for two days, once, with no Tile OS sign-in) */
export const qbConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { link?: boolean }) => ({ link: !!d?.link }))
  .handler(async ({ data, context }): Promise<{ ok: true; url: string; until?: string } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).includes("admin")) return { ok: false, why: "denied" };
    if (!qbConfigured()) return { ok: false, why: "nokeys" };
    try {
      const origin = new URL(getRequest().url).origin;
      const state = (data.link ? LINK : "") + newState();
      const until = new Date(Date.now() + (data.link ? LINK_MS : 15 * 60_000)).toISOString();
      await writeConn({ state, state_expires: until, origin, connected_by: context.userId });
      if (data.link) return { ok: true, url: `${origin}/api/quickbooks/start?s=${state}`, until };
      return { ok: true, url: await authorizeUrl(origin, state) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

export const qbDisconnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: boolean; why?: string }> => {
    if (!(await roles(context)).includes("admin")) return { ok: false, why: "denied" };
    await revoke();
    await dropConn().catch(() => null);
    return { ok: true };
  });

/** QuickBooks' products and services: which one each kind of bill goes to, and the price each one has there */
export const qbItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true; items: { id: string; name: string; type: string; price?: number }[] } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    try {
      const r = await query("SELECT * FROM Item WHERE Active = true MAXRESULTS 1000");
      const items = (r.Item || []).filter((i: any) => ["Service", "NonInventory", "Inventory"].includes(i.Type)).map((i: any) => ({ id: String(i.Id), name: String(i.FullyQualifiedName || i.Name), type: String(i.Type), ...(Number(i.UnitPrice) > 0 ? { price: Number(i.UnitPrice) } : {}) }));
      return { ok: true, items };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/* ---------------- invoices ---------------- */
export type InvoiceIn = {
  /** already in QuickBooks: its id and SyncToken — it's changed, not made twice */
  qbId?: string;
  sync?: string;
  customer: { name: string; email?: string; address?: string; qbId?: string };
  /** (Dec 28) the job it's for: its own customer under the builder, made there when it isn't yet. A new invoice goes on it */
  job?: WriteCustomer;
  /** who's copied: kept on it in QuickBooks too */
  cc?: string[];
  lines: { amount: number; description: string; itemId?: string; itemName?: string }[];
  txnDate?: string;
  dueDate?: string;
  /** what the client sees on it, and our own note on it (QuickBooks keeps both) */
  memo?: string;
  note?: string;
  /** Tile OS's number — used when the company numbers its own invoices in QuickBooks */
  docNumber?: string;
  /** a bill invoiced before QuickBooks was connected: look for it there by its number first (same client or same
   *  amount) and link to it rather than make it twice */
  findFirst?: boolean;
};
export type InvoiceOut = { ok: true; id: string; sync: string; doc?: string; total: number; balance: number; customerId: string; /** the builder over it */ topId?: string; link?: string; /** it was in QuickBooks already (accounting made it there) — linked, not made again */ linked?: boolean } | { ok: false; why: string; detail?: string };

let customNumbers: boolean | null = null;
async function usesCustomNumbers() {
  if (customNumbers !== null) return customNumbers;
  try {
    const p = await api("GET", "/preferences");
    customNumbers = !!p?.Preferences?.SalesFormsPrefs?.CustomTxnNumbers;
  } catch {
    customNumbers = false;
  }
  return customNumbers;
}
/** a company's name without the parts that differ between two lists: "The Park Ave. Partners, LLC" → "parkavepartners" */
const bare = (n: string) => n.toLowerCase().replace(/&/g, "and").replace(/\b(the|llc|l\.l\.c|inc|incorporated|corp|corporation|co|company|ltd|limited|group)\b\.?/g, "").replace(/[^a-z0-9]/g, "");
async function customerFor(c: InvoiceIn["customer"]): Promise<string> {
  if (c.qbId) return c.qbId;
  const name = c.name.trim().slice(0, 100) || "Client";
  const found = await query(`SELECT * FROM Customer WHERE DisplayName = ${quote(name)}`);
  if (found.Customer?.[0]?.Id) return String(found.Customer[0].Id);
  /* the same client under a slightly different name in QuickBooks ("Park Ave Partners LLC"): use that one rather than
     make a second customer */
  const first = name.split(/\s+/).find((w) => w.replace(/[^a-z0-9]/gi, "").length > 1)?.replace(/[%']/g, "");
  if (first && bare(name)) {
    const near = await query(`SELECT * FROM Customer WHERE DisplayName LIKE ${quote(first + "%")} MAXRESULTS 100`);
    const same = (near.Customer || []).filter((x: any) => bare(String(x.DisplayName || "")) === bare(name) || bare(String(x.CompanyName || "")) === bare(name));
    if (same.length === 1) return String(same[0].Id);
  }
  const made = await api("POST", "/customer", {
    DisplayName: name,
    CompanyName: name,
    ...(c.email ? { PrimaryEmailAddr: { Address: c.email } } : {}),
    ...(c.address ? { BillAddr: { Line1: c.address.slice(0, 500) } } : {}),
  });
  return String(made.Customer.Id);
}
const itemMemo = new Map<string, string>();
async function itemFor(l: InvoiceIn["lines"][number]): Promise<string> {
  if (l.itemId) return l.itemId;
  const key = (l.itemName || "").trim();
  if (key && itemMemo.has(key)) return itemMemo.get(key)!;
  if (key) {
    const leaf = key.split(":").pop()!;
    const r = await query(`SELECT * FROM Item WHERE Name = ${quote(leaf)}`);
    const hit = (r.Item || []).find((i: any) => i.FullyQualifiedName === key) || r.Item?.[0];
    if (hit?.Id) { itemMemo.set(key, String(hit.Id)); return String(hit.Id); }
  }
  /* nothing picked and nothing by that name: QuickBooks' own "Services" item, or the first service there is */
  if (itemMemo.has("*")) return itemMemo.get("*")!;
  const r = await query("SELECT * FROM Item WHERE Type = 'Service' AND Active = true MAXRESULTS 50");
  const any = (r.Item || []).find((i: any) => /^services?$/i.test(i.Name)) || r.Item?.[0];
  if (!any?.Id) throw new QbError("noitem", "QuickBooks has no service item to put the bill on. Add one (Sales → Products and services)");
  itemMemo.set("*", String(any.Id));
  return String(any.Id);
}
async function linkOf(id: string) {
  try {
    const j = await api("GET", `/invoice/${encodeURIComponent(id)}`, undefined, { query: { include: "invoiceLink" } });
    return (j?.Invoice?.InvoiceLink as string) || undefined;
  } catch {
    return undefined;
  }
}

/** make the invoice in QuickBooks — or change the one that's there — from what Tile OS has */
export const qbPushInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: InvoiceIn) => {
    if (!d || !d.customer?.name || !Array.isArray(d.lines) || !d.lines.length) throw new Error("Nothing to invoice");
    if (d.lines.some((l) => typeof l.amount !== "number" || !isFinite(l.amount))) throw new Error("A line has no amount");
    return d;
  })
  .handler(async ({ data, context }): Promise<InvoiceOut> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    try {
      if (!data.qbId && data.findFirst && data.docNumber) {
        const doc = data.docNumber.replace(/^#/, "").slice(0, 21);
        const total = data.lines.reduce((n, l) => n + l.amount, 0);
        const r = await query(`SELECT * FROM Invoice WHERE DocNumber = ${quote(doc)} MAXRESULTS 20`);
        const whose = (inv: any) => String(inv.CustomerRef?.name || "").split(":").map(bare);
        const hit = (r.Invoice || []).find((inv: any) => whose(inv).includes(bare(data.customer.name)) || Math.abs(Number(inv.TotalAmt || 0) - total) < 1);
        if (hit) return { ok: true, linked: true, id: String(hit.Id), sync: String(hit.SyncToken), doc: hit.DocNumber || undefined, total: Number(hit.TotalAmt || 0), balance: Number(hit.Balance || 0), customerId: String(hit.CustomerRef?.value || ""), link: await linkOf(String(hit.Id)) };
      }
      const customerId = data.job && !data.qbId ? await jobCustomer(await stillThere(data.job, io()), io()) : await customerFor(data.customer);
      const topId = data.job ? await overIt(customerId, io()) : undefined;
      const Line: Record<string, unknown>[] = [];
      for (const l of data.lines) {
        const amt = Math.round(l.amount * 100) / 100;
        Line.push({ Amount: amt, DetailType: "SalesItemLineDetail", Description: l.description.slice(0, 4000), SalesItemLineDetail: { ItemRef: { value: await itemFor(l) }, Qty: 1, UnitPrice: amt } });
      }
      const body: Record<string, unknown> = {
        CustomerRef: { value: customerId },
        Line,
        ...(data.txnDate ? { TxnDate: data.txnDate } : {}),
        ...(data.dueDate ? { DueDate: data.dueDate } : {}),
        ...(data.memo ? { CustomerMemo: { value: data.memo.slice(0, 1000) } } : {}),
        ...(data.note ? { PrivateNote: data.note.slice(0, 4000) } : {}),
        ...(data.customer.email ? { BillEmail: { Address: data.customer.email } } : {}),
        ...(data.cc?.length && data.cc.join(",").length <= 200 ? { BillEmailCc: { Address: data.cc.join(",") } } : {}),
        AllowOnlineCreditCardPayment: true,
        AllowOnlineACHPayment: true,
      };
      if (!data.qbId && data.docNumber && (await usesCustomNumbers())) body.DocNumber = data.docNumber.replace(/^#/, "").slice(0, 21);
      let inv: any;
      if (data.qbId) {
        const upd = async (sync: string) => (await api("POST", "/invoice", { ...body, Id: data.qbId, SyncToken: sync, sparse: true })).Invoice;
        try {
          inv = await upd(data.sync || "0");
        } catch (e) {
          if (!(e instanceof QbError) || e.why !== "stale") throw e;
          /* someone changed it in QuickBooks in the meantime: take its newest version and change that */
          const cur = await api("GET", `/invoice/${encodeURIComponent(data.qbId)}`);
          inv = await upd(String(cur.Invoice.SyncToken));
        }
      } else {
        inv = (await api("POST", "/invoice", body)).Invoice;
      }
      return { ok: true, id: String(inv.Id), sync: String(inv.SyncToken), doc: inv.DocNumber || undefined, total: Number(inv.TotalAmt || 0), balance: Number(inv.Balance || 0), customerId, ...(topId ? { topId } : {}), link: await linkOf(String(inv.Id)) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/** (Dec 28) who this job's invoices go to in QuickBooks: to, and who's copied */
export const qbBillMails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { ids?: string[]; builder?: string }) => ({ ids: (Array.isArray(d?.ids) ? d.ids : []).map((x) => String(x).replace(/[^0-9]/g, "")).filter(Boolean).slice(0, 5), builder: String(d?.builder || "").slice(0, 200) }))
  .handler(async ({ data, context }): Promise<({ ok: true } & BillMails) | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    try {
      return { ok: true, ...(await billMails(query, data)) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/** email the invoice (or the estimate) to the client: from Tile OS (the address and Cc in Settings → Email), with
 *  QuickBooks' own PDF — and, on an invoice, its Pay button. Without email set up, QuickBooks sends it itself. */
export const qbSendInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; to: string; cc?: string[]; from?: string; replyTo?: string[]; subject?: string; html?: string; file?: string; kind?: "invoice" | "estimate" }) => {
    if (!d?.id || !/^\S+@\S+\.\S+$/.test(String(d.to || "").trim())) throw new Error("No email address for the client");
    return { ...d, kind: d.kind === "estimate" ? ("estimate" as const) : ("invoice" as const) };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; via: "tileos" | "quickbooks" } | { ok: false; why: string; detail?: string }> => {
    const mine = await roles(context);
    /* an estimate goes out from whoever does its final review: the owners and the office */
    if (!(data.kind === "estimate" ? mine.some((r) => ["admin", "gm", "pm", "office_coordinator"].includes(r)) : mine.length)) return { ok: false, why: "denied" };
    try {
      if (mailConfigured() && data.from && data.html) {
        const pdf = await api("GET", `/${data.kind}/${encodeURIComponent(data.id)}/pdf`, undefined, { pdf: true });
        const r = await sendMail({ from: data.from, to: [data.to], cc: data.cc, replyTo: data.replyTo, subject: data.subject || (data.kind === "estimate" ? "Estimate" : "Invoice"), html: data.html, attachments: [{ filename: data.file || `${data.kind}.pdf`, content: toBase64(pdf) }] });
        if (r.ok) return { ok: true, via: "tileos" };
        if (r.why !== "nokey") return { ok: false, why: "mail", detail: r.why };
      }
      /* whoever is always copied on an estimate (Settings → Email): QuickBooks copies the ones it has on it. It goes out
         even when QuickBooks won't take them */
      const cc = data.kind === "estimate" ? Array.from(new Set((data.cc || []).map((x) => String(x).trim().toLowerCase()))).filter((x) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(x) && x !== data.to.trim().toLowerCase()).join(",") : "";
      if (cc && cc.length <= 200) {
        try {
          const est = (await api("GET", `/estimate/${encodeURIComponent(data.id)}`)).Estimate;
          if (String(est?.BillEmailCc?.Address || "").toLowerCase() !== cc) await api("POST", "/estimate", { Id: est.Id, SyncToken: est.SyncToken, sparse: true, CustomerRef: est.CustomerRef, BillEmailCc: { Address: cc } });
        } catch (e) {
          console.error("QuickBooks didn’t take who’s copied on an estimate", plain(e).detail);
        }
      }
      await api("POST", `/${data.kind}/${encodeURIComponent(data.id)}/send`, "", { query: { sendTo: data.to.trim() }, contentType: "application/octet-stream" });
      return { ok: true, via: "quickbooks" };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/* ---------------- estimates ---------------- */
/* (Dec 25, 15:54, Jacob: "start creating estimates in Tile OS, send it from QuickBooks for now, and edit or revise it
 * here") written here, line by line: lib/qbestimate */
const WRITES = ["admin", "gm", "pm", "sales", "estimator", "office_coordinator", "accounting"];
const io = (): QbIo => ({
  api, query, quote, customerFor: (c) => customerFor(c), itemFor: (l) => itemFor(l), customNumbers: usesCustomNumbers, bare,
  findItem: async (name) => { const hit = ((await query(`SELECT * FROM Item WHERE Name = ${quote(name.split(":").pop()!.trim())}`)).Item || [])[0]; return hit?.Id ? String(hit.Id) : undefined; },
  fail: (why, detail) => new QbError(why, detail),
});
/** one estimate as it is in QuickBooks right now, every line with its own id: to change it */
export const qbOpenEstimate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => {
    if (!/^\d{1,20}$/.test(String(d?.id || ""))) throw new Error("Bad estimate");
    return { id: String(d.id) };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; est: OpenEst } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).some((r) => WRITES.includes(r))) return { ok: false, why: "denied" };
    try {
      return { ok: true, est: await openEst(data.id, io()) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });
/** a new one made, or one that's there changed. Back: the estimate as QuickBooks has it now */
export const qbWriteEstimate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: WriteEst) => checkEst(d))
  .handler(async ({ data, context }): Promise<{ ok: true; est: QbEst; sync: string } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).some((r) => WRITES.includes(r))) return { ok: false, why: "denied" };
    try {
      const raw = await writeEst(data, io());
      return { ok: true, est: readEst(raw), sync: String(raw.SyncToken) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });
/** the PDF the customer gets, made by QuickBooks: to look at before it goes */
export const qbEstimatePdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => {
    if (!/^\d{1,20}$/.test(String(d?.id || ""))) throw new Error("Bad estimate");
    return { id: String(d.id) };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; pdf: string } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).some((r) => WRITES.includes(r))) return { ok: false, why: "denied" };
    try {
      return { ok: true, pdf: toBase64(await api("GET", `/estimate/${data.id}/pdf`, undefined, { pdf: true })) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/** (Dec 25, 15:36, Jacob: "We lost this, so why should it be here? How do we get rid of this?") an estimate's status in
 *  QuickBooks: Accepted, Rejected, or back to Pending. Only its status: read first, and only when it still stands where
 *  the office saw it (`from`) — invoiced or changed since: nothing is written */
export const qbMarkEstimate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; lost: boolean; got?: boolean; from?: string }) => {
    if (!/^\d{1,20}$/.test(String(d?.id || ""))) throw new Error("Bad estimate");
    return { id: String(d.id), lost: !!d.lost, got: !!d.got && !d.lost, from: ["Pending", "Accepted", "Rejected"].find((x) => x === d.from) };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; status: string } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    try {
      const est = (await api("GET", `/estimate/${data.id}`)).Estimate;
      const now = String(est?.TxnStatus || "Pending");
      const want = data.got ? "Accepted" : data.lost ? "Rejected" : "Pending";
      if (now === want) return { ok: true, status: want };
      /* made into an invoice already: it was a yes */
      if (data.got && now === "Closed") return { ok: true, status: now };
      if (now !== (data.from || (data.lost || data.got ? "Pending" : "Rejected"))) return { ok: false, why: "error", detail: `It’s ${now.toLowerCase()} in QuickBooks now` };
      const r = (await api("POST", "/estimate", { Id: est.Id, SyncToken: est.SyncToken, sparse: true, CustomerRef: est.CustomerRef, TxnStatus: want })).Estimate;
      return { ok: true, status: String(r?.TxnStatus || want) };
    } catch (e) {
      if (e instanceof QbError && e.why === "stale") return { ok: false, why: "error", detail: "Someone changed it in QuickBooks just now. Look at it again" };
      return { ok: false, ...plain(e) };
    }
  });

/* ---------------- installer POs ---------------- */
export type PoIn = {
  /** already in QuickBooks: changed, not made twice */
  qbId?: string;
  /** this PO's own word: asked twice (a dropped connection), QuickBooks makes it once */
  key: string;
  /** the installer's vendor there, once known; else he's looked for by his name */
  vendorId?: string;
  vendorName: string;
  /** the job there, on every line */
  customerId?: string;
  lines: { amount: number; description: string; itemName?: string; n?: number }[];
  docNumber: string;
  note?: string;
  /** he turned it down, or it was taken off here / back in use */
  status?: "Open" | "Closed";
};
export type PoOut = { ok: true; id: string; doc?: string; vendorId: string } | { ok: false; why: string; detail?: string; /** nobody there by his name: who he could be */ vendors?: { id: string; name: string }[] };
const spaced = (n: string) => ` ${n.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** (Dec 25, Jacob: "the source of truth should be here… we still need to rely on QuickBooks because we're not an
 *  accounting software") an installer's PO goes into QuickBooks when it goes to him: on his vendor, for the job, at his
 *  prices. Changed here, changed there; turned down, closed there */
export const qbPushPO = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: PoIn) => {
    if (!d?.vendorName || !d.key || !Array.isArray(d.lines) || !d.lines.length) throw new Error("Nothing on the PO");
    if (d.lines.some((l) => typeof l.amount !== "number" || !isFinite(l.amount))) throw new Error("A line has no amount");
    for (const x of [d.qbId, d.vendorId, d.customerId]) if (x && !/^\d{1,20}$/.test(x)) throw new Error("Bad id");
    return d;
  })
  .handler(async ({ data, context }): Promise<PoOut> => {
    const mine = await roles(context);
    if (!mine.some((r) => ["admin", "gm", "pm", "sales", "estimator", "office_coordinator", "accounting"].includes(r))) return { ok: false, why: "denied" };
    try {
      let vendorId = data.vendorId;
      if (!vendorId) {
        const all = ((await query("SELECT Id, DisplayName FROM Vendor WHERE Active = true MAXRESULTS 1000")).Vendor || []).map((v: any) => ({ id: String(v.Id), name: String(v.DisplayName || "") }));
        const want = spaced(data.vendorName);
        const same = all.filter((v: { name: string }) => spaced(v.name) === want);
        const has = same.length ? same : all.filter((v: { name: string }) => spaced(v.name).includes(want));
        /* one by his name, surely him; none or two: asked */
        if (has.length !== 1) return { ok: false, why: "novendor", vendors: all.sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)) };
        vendorId = has[0].id;
      }
      const Line: Record<string, unknown>[] = [];
      for (const l of data.lines) {
        const amt = Math.round(l.amount * 100) / 100;
        const each = l.n ? Math.round((amt / l.n) * 100) / 100 : amt;
        /* QuickBooks wants how many × each to be the amount, to the cent: else it's one, at the amount */
        const even = !!l.n && Math.abs(each * l.n - amt) < 0.005;
        Line.push({
          Amount: amt, DetailType: "ItemBasedExpenseLineDetail", Description: l.description.slice(0, 4000),
          ItemBasedExpenseLineDetail: { ItemRef: { value: await itemFor(l) }, Qty: even ? l.n : 1, UnitPrice: even ? each : amt, ...(data.customerId ? { CustomerRef: { value: data.customerId }, BillableStatus: "NotBillable" } : {}) },
        });
      }
      const body: Record<string, unknown> = { VendorRef: { value: vendorId }, Line, ...(data.note ? { PrivateNote: data.note.slice(0, 4000) } : {}), ...(data.status ? { POStatus: data.status } : {}) };
      let po: any;
      if (data.qbId) {
        const cur = (await api("GET", `/purchaseorder/${data.qbId}`)).PurchaseOrder;
        po = (await api("POST", "/purchaseorder", { ...body, Id: cur.Id, SyncToken: cur.SyncToken, sparse: true, APAccountRef: cur.APAccountRef })).PurchaseOrder;
      } else {
        const ap = (await query("SELECT * FROM Account WHERE AccountType = 'Accounts Payable' AND Active = true MAXRESULTS 10")).Account?.[0];
        if (!ap?.Id) return { ok: false, why: "error", detail: "QuickBooks has no accounts payable account" };
        po = (await api("POST", "/purchaseorder", { ...body, APAccountRef: { value: String(ap.Id) }, DocNumber: data.docNumber.slice(0, 21) }, { query: { requestid: data.key.slice(0, 50) } })).PurchaseOrder;
      }
      return { ok: true, id: String(po.Id), doc: po.DocNumber || undefined, vendorId: String(vendorId) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/** a payment recorded in Tile OS goes on the invoice in QuickBooks */
export const qbPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { invoiceId: string; customerId: string; amount: number; date?: string; ref?: string; note?: string }) => {
    if (!d?.invoiceId || !d.customerId || !(d.amount > 0)) throw new Error("Nothing to record");
    return d;
  })
  .handler(async ({ data, context }): Promise<{ ok: true; id: string } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    try {
      const amt = Math.round(data.amount * 100) / 100;
      const p = await api("POST", "/payment", {
        CustomerRef: { value: data.customerId },
        TotalAmt: amt,
        ...(data.date ? { TxnDate: data.date } : {}),
        ...(data.ref ? { PaymentRefNum: data.ref.slice(0, 21) } : {}),
        ...(data.note ? { PrivateNote: data.note.slice(0, 4000) } : {}),
        Line: [{ Amount: amt, LinkedTxn: [{ TxnId: data.invoiceId, TxnType: "Invoice" }] }],
      });
      return { ok: true, id: String(p.Payment.Id) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/* ---------------- what we paid each installer: his bills and checks ---------------- */
export type QbPaidLine = { desc: string; item?: string; account?: string; qty?: number; rate?: number; amount: number; customer?: string; customerId?: string };
/** what we billed a customer (an invoice): to compare with what we paid the installer for the same customer */
export type QbBilled = { customerId: string; customer: string; date: string; total: number; /** (Dec 14) still to be paid on it */ balance?: number };
export type QbPaid = { id: string; kind: "Bill" | "Purchase" | "PO"; vendorId: string; vendor: string; date: string; total: number; memo?: string; lines: QbPaidLine[] };
/** every purchase order, bill and check to a vendor since a day (a year back, unless asked): its lines as they are in
 *  QuickBooks — what it was for, how many, at what price, for which customer — and the invoices to customers since then
 *  (what each customer was charged). An installer works off his PO and bills from it: the PO's lines are his prices.
 *  Read only: nothing in QuickBooks changes */
export const qbVendorBills = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { since?: string }) => ({ since: /^\d{4}-\d{2}-\d{2}$/.test(String(d?.since || "")) ? String(d.since) : "" }))
  .handler(async ({ data, context }): Promise<{ ok: true; since: string; vendors: { id: string; name: string }[]; bills: QbPaid[]; invoices: QbBilled[] } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    const since = data.since || new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    /* QuickBooks hands back 1000 at a time */
    const all = async (entity: string, where = ""): Promise<any[]> => {
      const out: any[] = [];
      for (let at = 1; at < 20000; at += 1000) {
        const r = await query(`SELECT * FROM ${entity}${where ? " WHERE " + where : ""} STARTPOSITION ${at} MAXRESULTS 1000`);
        const got: any[] = r[entity] || [];
        out.push(...got);
        if (got.length < 1000) break;
      }
      return out;
    };
    const lineOf = (l: any): QbPaidLine => {
      const d = l.ItemBasedExpenseLineDetail || l.AccountBasedExpenseLineDetail || {};
      return {
        desc: String(l.Description || "").slice(0, 300),
        ...(d.ItemRef?.name ? { item: String(d.ItemRef.name) } : {}),
        ...(d.AccountRef?.name ? { account: String(d.AccountRef.name) } : {}),
        ...(Number(d.Qty) ? { qty: Number(d.Qty) } : {}),
        ...(Number(d.UnitPrice) ? { rate: Number(d.UnitPrice) } : {}),
        amount: Number(l.Amount || 0),
        ...(d.CustomerRef?.name ? { customer: String(d.CustomerRef.name) } : {}),
        ...(d.CustomerRef?.value ? { customerId: String(d.CustomerRef.value) } : {}),
      };
    };
    const expense = (l: any) => l?.DetailType === "ItemBasedExpenseLineDetail" || l?.DetailType === "AccountBasedExpenseLineDetail";
    try {
      const day = quote(since);
      const [vendors, bills, checks, invoices, pos] = await Promise.all([all("Vendor"), all("Bill", `TxnDate >= ${day}`), all("Purchase", `TxnDate >= ${day}`), all("Invoice", `TxnDate >= ${day}`), all("PurchaseOrder", `TxnDate >= ${day}`)]);
      const out: QbPaid[] = [
        ...bills.map((b: any): QbPaid => ({ id: "b" + b.Id, kind: "Bill", vendorId: String(b.VendorRef?.value || ""), vendor: String(b.VendorRef?.name || ""), date: String(b.TxnDate || ""), total: Number(b.TotalAmt || 0), ...(b.PrivateNote ? { memo: String(b.PrivateNote).slice(0, 300) } : {}), lines: (b.Line || []).filter(expense).map(lineOf) })),
        /* checks, cash and card payments to a vendor (not to an employee or a customer) */
        ...checks.filter((p: any) => p.EntityRef?.value && (!p.EntityRef.type || p.EntityRef.type === "Vendor")).map((p: any): QbPaid => ({ id: "p" + p.Id, kind: "Purchase", vendorId: String(p.EntityRef.value), vendor: String(p.EntityRef.name || ""), date: String(p.TxnDate || ""), total: Number(p.TotalAmt || 0), ...(p.PrivateNote ? { memo: String(p.PrivateNote).slice(0, 300) } : {}), lines: (p.Line || []).filter(expense).map(lineOf) })),
        /* purchase orders: the prices agreed with him (what we pay is on the bills and checks) */
        ...pos.map((o: any): QbPaid => ({ id: "o" + o.Id, kind: "PO", vendorId: String(o.VendorRef?.value || ""), vendor: String(o.VendorRef?.name || ""), date: String(o.TxnDate || ""), total: Number(o.TotalAmt || 0), ...(o.Memo || o.PrivateNote ? { memo: String(o.Memo || o.PrivateNote).slice(0, 300) } : {}), lines: (o.Line || []).filter(expense).map(lineOf) })),
      ].filter((x) => x.vendorId);
      const billed: QbBilled[] = invoices.filter((i: any) => i.CustomerRef?.value).map((i: any) => ({ customerId: String(i.CustomerRef.value), customer: String(i.CustomerRef.name || ""), date: String(i.TxnDate || ""), total: Number(i.TotalAmt || 0), balance: Number(i.Balance || 0) }));
      return { ok: true, since, vendors: vendors.map((v: any) => ({ id: String(v.Id), name: String(v.DisplayName || v.CompanyName || [v.GivenName, v.FamilyName].filter(Boolean).join(" ") || "") })), bills: out, invoices: billed };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/* ---------------- (Dec 7) the estimates: the scope of work ---------------- */
/** one line of an estimate as it is in QuickBooks: what it is (its words, its product or service), how many, at what
 *  price. A line of words only (a room's name over its lines: "MASTER BATHROOM") comes too, with no amount */
export type QbEstLine = { desc: string; item?: string; qty?: number; rate?: number; amount: number; group?: string };
export type QbEst = { id: string; doc?: string; date: string; customer: string; customerId: string; total: number; status?: string; memo?: string; lines: QbEstLine[] };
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
/** one estimate, as the list has it */
const readEst = (e: any): QbEst => ({
  id: String(e.Id),
  ...(e.DocNumber ? { doc: String(e.DocNumber) } : {}),
  date: String(e.TxnDate || ""),
  customer: String(e.CustomerRef?.name || ""),
  customerId: String(e.CustomerRef?.value || ""),
  total: Number(e.TotalAmt || 0),
  ...(e.TxnStatus ? { status: String(e.TxnStatus) } : {}),
  ...(e.CustomerMemo?.value || e.PrivateNote ? { memo: String(e.CustomerMemo?.value || e.PrivateNote).slice(0, 500) } : {}),
  lines: (e.Line || []).flatMap((l: any) => lineOf(l)),
});
/** every estimate since a day (two years back, unless asked), with its lines — what we tile is on them. Read only:
 *  nothing in QuickBooks changes */
export const qbEstimates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { since?: string }) => ({ since: /^\d{4}-\d{2}-\d{2}$/.test(String(d?.since || "")) ? String(d.since) : "" }))
  .handler(async ({ data, context }): Promise<{ ok: true; estimates: QbEst[] } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    const since = data.since || new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
    try {
      const all: any[] = [];
      for (let at = 1; at < 20000; at += 1000) {
        const r = await inOrder(`SELECT * FROM Estimate WHERE TxnDate >= ${quote(since)}`, `STARTPOSITION ${at} MAXRESULTS 1000`);
        const got: any[] = r.Estimate || [];
        all.push(...got);
        if (got.length < 1000) break;
      }
      const estimates: QbEst[] = all.filter((e: any) => e.CustomerRef?.value).map(readEst);
      return { ok: true, estimates };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/** where invoices stand in QuickBooks — what's still open on each — so a payment made there shows here */
export const qbPull = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { ids: string[] }) => ({ ids: Array.from(new Set((Array.isArray(d?.ids) ? d.ids : []).map((x) => String(x).replace(/[^0-9]/g, "")).filter(Boolean))).slice(0, 200) }))
  .handler(async ({ data, context }): Promise<{ ok: true; invoices: { id: string; balance: number; total: number; doc?: string; sync: string }[] } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    if (!data.ids.length) return { ok: true, invoices: [] };
    try {
      const out: { id: string; balance: number; total: number; doc?: string; sync: string }[] = [];
      for (let i = 0; i < data.ids.length; i += 50) {
        const part = data.ids.slice(i, i + 50);
        const r = await query(`SELECT * FROM Invoice WHERE Id IN (${part.map((x) => quote(x)).join(", ")}) MAXRESULTS 1000`);
        for (const inv of r.Invoice || []) out.push({ id: String(inv.Id), balance: Number(inv.Balance || 0), total: Number(inv.TotalAmt || 0), doc: inv.DocNumber || undefined, sync: String(inv.SyncToken) });
      }
      return { ok: true, invoices: out };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/** (Dec 28) the invoices made in QuickBooks lately, whoever made them: a bill waiting here that was invoiced there is
 *  invoiced here too. Read only */
export const qbRecent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { since?: string }) => ({ since: /^\d{4}-\d{2}-\d{2}$/.test(String(d?.since || "")) ? String(d.since) : "" }))
  .handler(async ({ data, context }): Promise<{ ok: true; invoices: QbSaleInv[] } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    const since = data.since || new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
    try {
      const r = await query(`SELECT * FROM Invoice WHERE TxnDate >= ${quote(since)} MAXRESULTS 1000`);
      return { ok: true, invoices: (r.Invoice || []).filter((i: any) => i.CustomerRef?.value).map((i: any): QbSaleInv => ({
        id: String(i.Id), ...(i.DocNumber ? { doc: String(i.DocNumber) } : {}), customerId: String(i.CustomerRef.value), customer: String(i.CustomerRef.name || "").slice(0, 300),
        date: String(i.TxnDate || ""), ...(i.DueDate ? { due: String(i.DueDate) } : {}), total: Number(i.TotalAmt || 0), balance: Number(i.Balance || 0),
      })) };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/* ---------------- (Dec 9) the jobs in QuickBooks: to bring projects in ----------------
 * Every customer there (a job under a customer: "Baron Builders:110 Park Place Lot 1.04"), with its address, and what
 * each was invoiced (three years back). Tile OS puts them together by address — the contract and the homeowner's
 * upgrades as one project — with the estimates (qbEstimates). Read only: nothing in QuickBooks changes */
export type QbCust = { id: string; name: string; full: string; parentId?: string; job: boolean; addr?: string; email?: string; phone?: string; first?: string; last?: string; company?: string };
export type QbInv = { customerId: string; total: number; balance: number; date: string };
export const qbJobs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true; customers: QbCust[]; invoices: QbInv[] } | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    /* QuickBooks hands back 1000 at a time */
    const all = async (entity: string, where = ""): Promise<any[]> => {
      const out: any[] = [];
      for (let at = 1; at < 30000; at += 1000) {
        const r = await query(`SELECT * FROM ${entity}${where ? " WHERE " + where : ""} STARTPOSITION ${at} MAXRESULTS 1000`);
        const got: any[] = r[entity] || [];
        out.push(...got);
        if (got.length < 1000) break;
      }
      return out;
    };
    const addrOf = (a: any): string => {
      if (!a) return "";
      const line = [a.Line1, a.Line2].filter((x: unknown) => typeof x === "string" && x.trim()).join(", ");
      const place = [a.City, [a.CountrySubDivisionCode, a.PostalCode].filter(Boolean).join(" ")].filter((x: unknown) => typeof x === "string" && x.trim()).join(", ");
      return [line, place].filter(Boolean).join(", ").replace(/\s+/g, " ").trim().slice(0, 200);
    };
    try {
      const since = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10);
      const [custs, invs] = await Promise.all([all("Customer", "Active = true"), all("Invoice", `TxnDate >= ${quote(since)}`)]);
      const customers: QbCust[] = custs.map((c: any) => ({
        id: String(c.Id),
        name: String(c.DisplayName || c.CompanyName || [c.GivenName, c.FamilyName].filter(Boolean).join(" ") || "").slice(0, 200),
        full: String(c.FullyQualifiedName || c.DisplayName || "").slice(0, 400),
        ...(c.ParentRef?.value ? { parentId: String(c.ParentRef.value) } : {}),
        job: !!c.Job,
        ...(addrOf(c.ShipAddr) || addrOf(c.BillAddr) ? { addr: addrOf(c.ShipAddr) || addrOf(c.BillAddr) } : {}),
        ...(c.PrimaryEmailAddr?.Address ? { email: String(c.PrimaryEmailAddr.Address).slice(0, 300) } : {}),
        ...(c.PrimaryPhone?.FreeFormNumber || c.Mobile?.FreeFormNumber ? { phone: String(c.PrimaryPhone?.FreeFormNumber || c.Mobile?.FreeFormNumber).slice(0, 40) } : {}),
        ...(c.GivenName ? { first: String(c.GivenName).slice(0, 80) } : {}),
        ...(c.FamilyName ? { last: String(c.FamilyName).slice(0, 80) } : {}),
        ...(c.CompanyName ? { company: String(c.CompanyName).slice(0, 200) } : {}),
      }));
      const invoices: QbInv[] = invs.filter((i: any) => i.CustomerRef?.value).map((i: any) => ({ customerId: String(i.CustomerRef.value), total: Number(i.TotalAmt || 0), balance: Number(i.Balance || 0), date: String(i.TxnDate || "") }));
      return { ok: true, customers, invoices };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });

/* ---------------- (Dec 14) Reports: sales and the pipeline ----------------
 * What was invoiced and paid since a day (two years back, unless asked), every invoice still open however old, every
 * estimate, and each customer's place (the customer it's under: its builder). Read only: nothing in QuickBooks changes */
export type QbSaleInv = { id: string; doc?: string; customerId: string; customer: string; date: string; due?: string; total: number; balance: number };
export type QbSalePay = { id: string; customerId: string; customer: string; date: string; total: number };
export type QbSaleEst = { id: string; doc?: string; customerId: string; customer: string; date: string; total: number; status?: string };
export type QbSaleCust = {
  id: string;
  name: string;
  parentId?: string;
  /** (Dec 14) where it is: its ship-to address (a job's site), else its bill-to — unless that's the same as the
   *  customer it's under (the builder's office, not the job) — "12 Oak Ln, Lakewood, NJ 08701" */
  addr?: string;
  /** its town (the same address's) */
  city?: string;
  /** (Dec 28) made inactive there: nothing new goes on it */
  off?: boolean;
};
export type QbSales = { since: string; invoices: QbSaleInv[]; payments: QbSalePay[]; estimates: QbSaleEst[]; customers: QbSaleCust[] };
export const qbSales = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { since?: string }) => ({ since: /^\d{4}-\d{2}-\d{2}$/.test(String(d?.since || "")) ? String(d.since) : "" }))
  .handler(async ({ data, context }): Promise<({ ok: true } & QbSales) | { ok: false; why: string; detail?: string }> => {
    if (!(await roles(context)).length) return { ok: false, why: "denied" };
    const since = data.since || new Date(Date.now() - 2 * 365 * 864e5).toISOString().slice(0, 10);
    /* QuickBooks hands back 1000 at a time */
    const all = async (entity: string, where: string): Promise<any[]> => {
      const out: any[] = [];
      for (let at = 1; at < 40000; at += 1000) {
        const r = await inOrder(`SELECT * FROM ${entity} WHERE ${where}`, `STARTPOSITION ${at} MAXRESULTS 1000`);
        const got: any[] = r[entity] || [];
        out.push(...got);
        if (got.length < 1000) break;
      }
      return out;
    };
    const ref = (x: any) => ({ customerId: String(x.CustomerRef?.value || ""), customer: String(x.CustomerRef?.name || "").slice(0, 300) });
    try {
      const [invs, open, pays, ests, custs] = await Promise.all([
        all("Invoice", `TxnDate >= ${quote(since)}`),
        /* the ones still open from before then too (an older QuickBooks that can't ask that way: the ones since then) */
        all("Invoice", `Balance > '0'`).catch(() => [] as any[]),
        all("Payment", `TxnDate >= ${quote(since)}`),
        all("Estimate", `TxnDate >= ${quote(since)}`),
        all("Customer", "Active IN (true, false)"),
      ]);
      const seen = new Set<string>();
      const invoices: QbSaleInv[] = [...invs, ...open].filter((i: any) => i.CustomerRef?.value && !seen.has(String(i.Id)) && seen.add(String(i.Id))).map((i: any) => ({
        id: String(i.Id),
        ...(i.DocNumber ? { doc: String(i.DocNumber) } : {}),
        ...ref(i),
        date: String(i.TxnDate || ""),
        ...(i.DueDate ? { due: String(i.DueDate) } : {}),
        total: Number(i.TotalAmt || 0),
        balance: Number(i.Balance || 0),
      }));
      const payments: QbSalePay[] = pays.filter((p: any) => p.CustomerRef?.value).map((p: any) => ({ id: String(p.Id), ...ref(p), date: String(p.TxnDate || ""), total: Number(p.TotalAmt || 0) }));
      const estimates: QbSaleEst[] = ests.filter((e: any) => e.CustomerRef?.value).map((e: any) => ({
        id: String(e.Id),
        ...(e.DocNumber ? { doc: String(e.DocNumber) } : {}),
        ...ref(e),
        date: String(e.TxnDate || ""),
        total: Number(e.TotalAmt || 0),
        ...(e.TxnStatus ? { status: String(e.TxnStatus) } : {}),
      }));
      const line = (a: any) => String(a?.Line1 || "").trim();
      const fmt = (a: any) => (line(a) ? [line(a), String(a?.City || "").trim(), [a?.CountrySubDivisionCode, a?.PostalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ").slice(0, 200) : "");
      const byId = new Map(custs.map((c: any) => [String(c.Id), c]));
      const customers: QbSaleCust[] = custs.map((c: any) => {
        const parent: any = c.ParentRef?.value ? byId.get(String(c.ParentRef.value)) : undefined;
        /* a job with no ship-to whose bill-to is its builder's: that's the office, not where the job is */
        const office = !!parent && !line(c.ShipAddr) && line(c.BillAddr).toLowerCase() === line(parent.BillAddr).toLowerCase();
        const at = line(c.ShipAddr) ? c.ShipAddr : office ? null : c.BillAddr;
        const addr = at ? fmt(at) : "";
        const city = at ? String(at.City || "").trim().slice(0, 80) : "";
        return {
          id: String(c.Id),
          name: String(c.DisplayName || c.CompanyName || [c.GivenName, c.FamilyName].filter(Boolean).join(" ") || "").slice(0, 200),
          ...(c.ParentRef?.value ? { parentId: String(c.ParentRef.value) } : {}),
          ...(addr ? { addr } : {}),
          ...(city ? { city } : {}),
          ...(c.Active === false ? { off: true } : {}),
        };
      });
      return { ok: true, since, invoices, payments, estimates, customers };
    } catch (e) {
      return { ok: false, ...plain(e) };
    }
  });
