/* (Dec 31, 16:57, Jacob: "I want to know if the vendor and the GC's portal is worked out") A builder's own page (lib/clientpage draws it, lib/tileos
 * clientview works it out), and what he answers from it. No sign-in: the link is the key, his alone, the same one every time. What's on it
 * is read when it's opened, so it's always as things stand.
 * A yes to an estimate goes right into QuickBooks (Accepted, by whom and when): the office's app does the rest, the same as a yes given there.
 * A yes to a change order goes on it: the office's app adds it to the bill, the crew's instruction, the installer's PO (features/clientsaid) */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { clientView, coWaits, coWhat, type HisEst, type HisInv } from "@/tileos/lib/clientview";
import { askStamp, renderClient } from "./clientpage";
import { isMany } from "./clientwords";
import { renderNoPO } from "./popage";
import { cash } from "./poline";
import { tellOffice } from "./tellus.server";

const T = "tileos_records", db = () => supabaseAdmin as any;
const secret = () => process.env["LIST_LINK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
/** whose page: a builder's (all his projects), or one project's ("Private customer" is a good many people: each has his own) */
export type Whose = { client: string } | { job: string };
const sign = (w: Whose, key: string) => createHmac("sha256", key).update("client" in w ? `tileos-client:${w.client}` : `tileos-his:${w.job}`).digest("base64url").slice(0, 24);
export function clientToken(w: Whose, key = secret()): string | null {
  const id = "client" in w ? w.client : w.job;
  return key && /^[\w-]{1,60}$/.test(id) ? `${"client" in w ? "g" : "h"}.${id}.${sign(w, key)}` : null;
}
export function clientOfToken(token: string, key = secret()): Whose | null {
  const m = /^([gh])\.([\w-]{1,60})\.([\w-]{24})$/.exec(token || "");
  if (!m || !key) return null;
  const w: Whose = m[1] === "g" ? { client: m[2] } : { job: m[2] }, a = Buffer.from(sign(w, key)), b = Buffer.from(m[3]);
  return a.length === b.length && timingSafeEqual(a, b) ? w : null;
}
const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const clean = (t: string, n: number) => t.replace(/\s+/g, " ").trim().slice(0, n);

async function byIds(collection: string, ids: string[]): Promise<Record<string, any>> {
  const out: Record<string, any> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db().from(T).select("id,data").eq("collection", collection).in("id", ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    (data || []).forEach((r: any) => { out[String(r.id)] = r.data; });
  }
  return out;
}
/** the records of his projects (the money, the days the crew is booked) */
async function ofJobs(collection: string, ids: string[]): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db().from(T).select("data").eq("collection", collection).in("data->>jobId", ids.slice(i, i + 200)).limit(1000);
    if (error) throw new Error(error.message);
    out.push(...(data || []).map((r: any) => r.data).filter(Boolean));
  }
  return out;
}

/* ---------------- what QuickBooks has for him ---------------- */
type Qb = { on: false } | { on: true; ests: HisEst[]; invs: HisInv[] };
const BACK = 200, PAID = 400;
const ago = (days: number) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
/** still waiting for him, and he was sent it: one being worked on, or never sent, isn't his to see */
const waits = (e: any) => String(e?.TxnStatus || "Pending") === "Pending" && String(e?.EmailStatus || "") === "EmailSent" && Number(e?.TotalAmt) > 0;
async function fromQb(ids: string[]): Promise<Qb> {
  const { qbConfigured, readConn, query, quote } = await import("./quickbooks.server");
  if (!qbConfigured()) return { on: false };
  const c = await readConn().catch(() => null);
  if (!c?.refresh_token || !c.realm_id) return { on: false };
  if (!ids.length) return { on: true, ests: [], invs: [] };
  /* all of his customers at once; a QuickBooks that won't be asked that way: one at a time */
  const all = async (entity: "Estimate" | "Invoice", more: string): Promise<any[]> => {
    const ask = async (who: string) => (await query(`SELECT * FROM ${entity} WHERE ${who}${more} MAXRESULTS 500`))[entity] || [];
    try { return await ask(`CustomerRef IN (${ids.map(quote).join(", ")})`); }
    catch (e) { if (ids.length > 30) throw e; return (await Promise.all(ids.map((id) => ask(`CustomerRef = ${quote(id)}`)))).flat(); }
  };
  const [ests, invs] = await Promise.all([all("Estimate", ` AND TxnDate >= ${quote(ago(BACK))}`), all("Invoice", ` AND TxnDate >= ${quote(ago(PAID))}`)]);
  const ref = (x: any) => ({ id: String(x.Id), ...(x.DocNumber ? { doc: String(x.DocNumber) } : {}), customer: String(x.CustomerRef?.name || ""), customerId: String(x.CustomerRef?.value || ""), date: String(x.TxnDate || "") });
  return {
    on: true, ests: ests.filter(waits).map((e): HisEst => ({ ...ref(e), total: Number(e.TotalAmt) })).sort((a, b) => b.date.localeCompare(a.date)),
    invs: invs.map((i): HisInv => ({ ...ref(i), ...(i.DueDate ? { due: String(i.DueDate) } : {}), total: Number(i.TotalAmt || 0), balance: Number(i.Balance || 0) })),
  };
}
const within = <X,>(p: Promise<X>, ms: number): Promise<X> => Promise.race([p, new Promise<X>((_, no) => setTimeout(() => no(new Error("QuickBooks took too long")), ms))]);

/* ---------------- the page ---------------- */
type His = { id: string; c: any; /** what's on top: his name, or the project's */ name: string; one: boolean; jobs: any[]; ids: string[]; /** his customers in QuickBooks: the contract's. Never the homeowner's own */ qbIds: string[] };
const rowOf = async (collection: string, id: string) => { const { data, error } = await db().from(T).select("data").eq("collection", collection).eq("id", id).maybeSingle(); if (error) throw new Error(error.message); return data?.data; };
async function hisOf(w: Whose): Promise<His | null> {
  const alone = "job" in w ? await rowOf("jobs", w.job) : undefined, id = "client" in w ? w.client : String(alone?.clientId || "");
  const c = id ? await rowOf("clients", id) : undefined;
  /* "Private customer" is a good many people: none of them sees the others, so there's no page for all of it. And one project's own page is
     only for those */
  if (alone === null || ("job" in w ? !alone || (c && !isMany(String(c.name || ""))) : !c || isMany(String(c.name || "")))) return null;
  let jobs = alone ? [{ ...alone, id: String(alone.id || (w as { job: string }).job) }] : [];
  if (!alone) {
    const { data, error } = await db().from(T).select("id,data").eq("collection", "jobs").eq("data->>clientId", id).limit(1000);
    if (error) throw new Error(error.message);
    jobs = (data || []).map((r: any) => ({ ...r.data, id: String(r.data?.id || r.id) }));
  }
  const own = new Set(jobs.map((j: any) => j.qb?.upgrades).filter(Boolean).map(String));
  return {
    id, c: c || {}, name: String((alone ? alone.name : c.name) || "Your project"), one: !!alone, jobs, ids: jobs.map((j: any) => j.id),
    qbIds: Array.from(new Set([alone ? "" : c.qbId, ...jobs.map((j: any) => j.qb?.contract)].filter(Boolean).map(String))).filter((x) => /^\d{1,20}$/.test(x) && !own.has(x)),
  };
}
async function viewOf(his: His, token: string) {
  const { visitToken } = await import("./visit.server"), at = today();
  const [rooms, diary, money, booked, qb, us] = await Promise.all([
    byIds("rooms", his.ids), byIds("diary", his.ids), ofJobs("money", his.ids), ofJobs("bookings", his.ids),
    within(fromQb(his.qbIds), 8000).catch((e) => { console.error("a builder's page: QuickBooks", e); return null; }),
    db().from(T).select("data").eq("collection", "notices").not("data->wa->>us", "is", null).order("updated_at", { ascending: false }).limit(1).then((r: any) => String(r.data?.[0]?.data?.wa?.us || "").replace(/\D/g, "").slice(-10), () => ""),
  ]);
  const starts = Object.fromEntries(his.jobs.map((j) => [j.id, booked.filter((b) => b.jobId === j.id && String(b.start) >= at && !["hold", "pending"].includes(b.status)).map((b) => String(b.start)).sort()[0]]));
  return clientView({
    name: his.name, one: his.one, today: at, jobs: his.jobs, rooms, diary, starts, money, ...(qb === null ? { qb: { ests: [], invs: [] }, later: true } : qb.on ? { qb } : {}), said: his.c.said,
    link: (jobId, day) => { const t = visitToken(jobId, day); return t ? `/v/${t}` : undefined; }, see: (est) => `/p/${token}?est=${est}`, ...(us.length === 10 ? { office: us } : {}),
  });
}
export async function clientPage(token: string, q: { said?: string; changed?: boolean; failed?: boolean; /** an estimate, on paper */ est?: string } = {}): Promise<Response> {
  try {
    const w = clientOfToken(token), his = w ? await hisOf(w) : null;
    if (!his) return page(renderNoPO("This link isn’t right. Ask the office for a new one."), 404);
    if (q.est) return await estPaper(his, q.est);
    return page(renderClient(await viewOf(his, token), { said: q.said === "yes" || q.said === "no" ? q.said : undefined, changed: q.changed, failed: q.failed }));
  } catch (e) {
    console.error("a builder's page failed", e);
    return page(renderNoPO("This can’t be opened right now. Try again in a minute."), 500);
  }
}
/** the same page, for the office to look at before it goes */
export async function clientLook(w: Whose): Promise<string | null> {
  const his = await hisOf(w), token = clientToken(w);
  return his && token ? renderClient(await viewOf(his, token)) : null;
}
async function estOf(his: His, id: string): Promise<any> {
  if (!/^\d{1,20}$/.test(id) || !his.qbIds.length) return null;
  const { api } = await import("./quickbooks.server"), e = (await api("GET", `/estimate/${id}`)).Estimate;
  return e && his.qbIds.includes(String(e.CustomerRef?.value || "")) ? e : null;
}
async function estPaper(his: His, id: string): Promise<Response> {
  const e = await estOf(his, id);
  if (!e || !waits(e)) return page(renderNoPO("This estimate isn’t open anymore. Ask the office."), 404);
  const { api } = await import("./quickbooks.server");
  return new Response(await api("GET", `/estimate/${id}/pdf`, undefined, { pdf: true }), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="Estimate ${String(e.DocNumber || id).replace(/[^\w.-]/g, "")}.pdf"`, "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

/* ---------------- what he answers ---------------- */
export type ClientForm = { do: string; k: string; id: string; v: string; by: string; why: string };
export async function clientAnswer(token: string, f: ClientForm): Promise<Response> {
  const back = (q = "") => new Response(null, { status: 303, headers: { location: `/p/${encodeURIComponent(token)}${q}`, "cache-control": "no-store" } });
  try {
    const w = clientOfToken(token), his = w ? await hisOf(w) : null;
    if (!his) return page(renderNoPO("This link isn’t right. Ask the office for a new one."), 404);
    const yes = f.do === "yes", by = clean(f.by, 60), why = clean(f.why, 500), who = his.one ? by || "The client" : his.name, at = new Date().toISOString();
    if ((!yes && f.do !== "no") || (yes ? !by : !why)) return back("?failed=1");
    const sayIt = (o: { key: string; jobId?: string; job: string; head: string; open: { t: string; [k: string]: unknown }; total: string; sub: string }) => tellOffice(db(), {
      id: `gc-${o.key}-${Date.parse(at)}`, jobId: o.jobId, job: o.job, head: o.head, ...(yes ? (his.one ? {} : { more: `By ${by}` }) : { more: why }), full: yes ? `Approved by ${by}.` : why, open: o.open, total: o.total, sub: o.sub,
    }).catch((e) => console.error("a builder's answer: the office", e));
    if (f.k === "co") {
      const { data: row, error } = await db().from(T).select("data,updated_at").eq("collection", "money").eq("id", f.id).maybeSingle();
      if (error) throw new Error(error.message);
      const m = row?.data, job = his.jobs.find((j) => j.id === m?.jobId);
      if (!m || !job) return back("?changed=1");
      /* pressed twice: once */
      if (m.said?.ok) return back("?said=yes");
      if (!coWaits(m) || f.v !== askStamp({ k: "co", id: m.id, amount: m.amount })) return back("?changed=1");
      const { data: did, error: e2 } = await db().from(T).update({ data: { ...m, said: { ok: yes, ...(yes ? { by } : { why }), at, amount: m.amount } }, client_id: "po-link", updated_at: at }).eq("collection", "money").eq("id", f.id).eq("updated_at", row.updated_at).select("id");
      if (e2) throw new Error(e2.message);
      if (!did?.length) return back("?changed=1");
      const w = coWhat(m);
      await sayIt({ key: m.id, jobId: job.id, job: String(job.name), head: yes ? `${who} approved ${w.no}, ${cash(m.amount)}` : `${who} said not yet to ${w.no}`, open: { t: "money", id: m.id }, total: cash(m.amount), sub: `${w.no}, ${w.what}` });
      return back(yes ? "?said=yes" : "?said=no");
    }
    if (f.k === "est") {
      const e = await estOf(his, f.id);
      if (!e) return back("?changed=1");
      if (yes && ["Accepted", "Closed"].includes(String(e.TxnStatus))) return back("?said=yes");
      if (!waits(e) || f.v !== askStamp({ k: "est", id: String(e.Id), amount: Number(e.TotalAmt) })) return back("?changed=1");
      if (yes) {
        const { api } = await import("./quickbooks.server");
        await api("POST", "/estimate", { Id: e.Id, SyncToken: e.SyncToken, sparse: true, CustomerRef: e.CustomerRef, TxnStatus: "Accepted", AcceptedBy: by, AcceptedDate: today() });
      }
      /* a not yet: on his record, so his page and the office both say it */
      const said = { ...(his.c.said || {}) };
      if (yes) delete said[f.id]; else said[f.id] = { why, at };
      if (!yes || his.c.said?.[f.id]) await db().from(T).update({ data: { ...his.c, said }, client_id: "po-link", updated_at: at }).eq("collection", "clients").eq("id", his.id);
      const jobs = his.jobs.filter((j) => String(j.qb?.contract || "") === String(e.CustomerRef?.value)), job = jobs.length === 1 ? jobs[0] : undefined, no = String(e.DocNumber || e.Id);
      const place = job?.name || String(e.CustomerRef?.name || who).split(":").pop()!.trim();
      await sayIt({ key: `est-${f.id}`, jobId: job?.id, job: place, head: yes ? `${who} approved estimate ${no}` : `${who} said not yet to estimate ${no}`, open: { t: "qbest", id: String(e.Id) }, total: cash(Number(e.TotalAmt)), sub: `Estimate ${no}` });
      return back(yes ? "?said=yes" : "?said=no");
    }
    return back("?changed=1");
  } catch (e) {
    console.error("a builder's answer failed", e);
    return back("?failed=1");
  }
}
