/* (Dec 31, 16:57, Jacob: "I want them to check off items, which the items is going to be essentially their PO. Yaakov is going to see it, review it…
 * And then it moves to Hodi to approve") An installer's own page for his bills (lib/billpage draws it), and what he sends from it. No sign-in:
 * the link is the key, his alone, the same one every week. What a line comes to is worked out here from his PO, never taken from the page */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { renderBills, type BillsPage } from "./billpage";
import { renderNoPO, withChanges } from "./popage";
import { billAsked, billFrom, leftOf, leftStamp, mondayOf, newBillId, openPos, weekSaid, type CrewBill, type PoRow } from "./crewbill";
import { cash, sumOf } from "./poline";
import { firstName } from "./pushwords";
import { poToken } from "./po.server";
import { tellOffice } from "./tellus.server";
import { PEOPLE } from "@/tileos/data/model";

const T = "tileos_records", db = () => supabaseAdmin as any;
const secret = () => process.env["LIST_LINK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
const sign = (crew: string, key: string) => createHmac("sha256", key).update(`tileos-bill:${crew}`).digest("base64url").slice(0, 24);
export const billToken = (crew: string, key = secret()): string | null => (key && /^[\w-]{1,40}$/.test(crew) ? `b.${crew}.${sign(crew, key)}` : null);
export function crewOfToken(token: string, key = secret()): string | null {
  const m = /^b\.([\w-]{1,40})\.([\w-]{24})$/.exec(token || "");
  if (!m || !key) return null;
  const a = Buffer.from(sign(m[1], key)), b = Buffer.from(m[2]);
  return a.length === b.length && timingSafeEqual(a, b) ? m[1] : null;
}
const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const known = (key?: string) => (PEOPLE as Record<string, { short?: string } | undefined>)[key || ""]?.short;
type Row<X> = { data: X; updated_at: string };
async function rowsOf<X>(collection: string, crew: string): Promise<Row<X>[]> {
  const { data, error } = await db().from(T).select("data,updated_at").eq("collection", collection).eq("data->>crew", crew);
  if (error) throw new Error(error.message);
  return (data || []).filter((r: any) => r.data);
}
async function dataOf(collection: string, ids: string[]): Promise<Map<string, any>> {
  if (!ids.length) return new Map();
  const { data, error } = await db().from(T).select("id,data").eq("collection", collection).in("id", ids);
  if (error) throw new Error(error.message);
  return new Map((data || []).map((r: any) => [String(r.id), r.data]));
}
/** who looks his bill over first: whoever was picked for it (Settings, Automations), else the site manager */
async function checkerOf(): Promise<{ key?: string; name?: string }> {
  const [{ data: team }, { data: rule }] = await Promise.all([db().from(T).select("id,data").eq("collection", "team"), db().from(T).select("data").eq("collection", "rules").eq("id", "k:autoWho").maybeSingle()]);
  const all = (team || []).map((r: any) => ({ ...r.data, key: String(r.data?.key || r.id) })).filter((x: any) => x.status !== "off");
  const m = all.find((x: any) => x.key === rule?.data?.["bill-check"]) || all.find((x: any) => x.role === "site" && (x.email || x.uid)) || all.find((x: any) => x.role === "site");
  return m ? { key: m.key, name: firstName(m, known(m.key)) || undefined } : {};
}
async function readAll(crew: string) {
  const [pos, bills, who] = await Promise.all([rowsOf<PoRow>("ipos", crew), rowsOf<CrewBill>("bills", crew), dataOf("team", [crew])]);
  const jobs = await dataOf("jobs", Array.from(new Set(pos.map((p) => p.data.jobId))));
  return { pos: pos.map((r) => r.data), bills, jobs, who: who.get(crew) };
}
/** the one nobody looked at yet, or that came back to him */
const openOne = (bills: Row<CrewBill>[]) => bills.filter((b) => !b.data.before && (b.data.state === "sent" || b.data.state === "back")).sort((a, b) => b.data.at.localeCompare(a.data.at))[0];
const jobLeft = (pos: PoRow[], crew: string, bills: Row<CrewBill>[], skip?: string) => openPos(pos, crew).map((p) => ({ p, left: leftOf(p, bills.map((b) => b.data), skip) }));

export async function billsPage(token: string, q: { edit?: boolean; changed?: boolean; failed?: boolean; none?: boolean; /** not a chat app looking at the link */ person?: boolean } = {}): Promise<Response> {
  try {
    const crew = crewOfToken(token);
    if (!crew) return page(renderNoPO("This link isn’t right. Ask the office for a new one."), 404);
    const { pos, bills, jobs, who } = await readAll(crew), open = openOne(bills)?.data, name = (id: string) => String(jobs.get(id)?.name || "Your job");
    const link = (p: PoRow) => { const t = poToken(p.id, crew); return t ? `/p/${t}` : undefined; };
    /* (Dec 31) what's left for him is the other side of the same page */
    const { leftFor, pagesOf, pageOpened } = await import("./list.server");
    if (q.person) await pageOpened(crew).catch(() => undefined);
    const v: BillsPage = {
      tabs: pagesOf(crew, true), left: await leftFor(crew).catch(() => 0),
      name: firstName(who, known(crew)) || "there", week: weekSaid(mondayOf(today())), checker: (await checkerOf()).name,
      jobs: jobLeft(pos, crew, bills, open?.id).map(({ p, left }) => ({ po: p.id, jobId: p.jobId, name: name(p.jobId), link: link(p), total: sumOf(withChanges(p)), left })),
      wait: pos.filter((p) => p.status === "Sent").map((p) => ({ name: name(p.jobId), link: link(p) })), open,
      past: bills.map((b) => b.data).filter((b) => b.id !== open?.id && !b.before).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 26).map((b) => ({ ...b, said: weekSaid(b.week) })),
      nameOf: Object.fromEntries(pos.map((p) => [p.jobId, name(p.jobId)])),
    };
    return page(renderBills(v, q));
  } catch (e) {
    console.error("bill page failed", e);
    return page(renderNoPO("This can’t be opened right now. Try again in a minute."), 500);
  }
}
export type BillForm = { v: string; on: string[]; much: Record<string, string>; xw: string[]; xa: string[]; xj: string[]; note: string };
export async function billsAnswer(token: string, f: BillForm): Promise<Response> {
  const back = (q = "") => new Response(null, { status: 303, headers: { location: `/p/${encodeURIComponent(token)}${q}`, "cache-control": "no-store" } });
  try {
    const crew = crewOfToken(token);
    if (!crew) return page(renderNoPO("This link isn’t right. Ask the office for a new one."), 404);
    const { pos, bills, jobs, who } = await readAll(crew), was = openOne(bills), all = jobLeft(pos, crew, bills, was?.data.id).flatMap((x) => x.left);
    /* his PO was changed, or a line was billed, since he opened it: he's shown it again */
    if (f.v !== leftStamp(all)) return back(was ? "?changed=1&edit=1" : "?changed=1");
    const his = new Set(pos.map((p) => p.jobId)), lines = billFrom(all, { on: f.on, much: f.much, x: f.xw.map((item, i) => ({ item, pay: f.xa[i] || "", jobId: his.has(f.xj[i]) ? f.xj[i] : openPos(pos, crew)[0]?.jobId })) });
    if (!lines.length) return back(was ? "?none=1&edit=1" : "?none=1");
    const at = new Date().toISOString(), week = mondayOf(today()), he = firstName(who, known(crew)) || crew, note = f.note.replace(/\s+/g, " ").trim().slice(0, 500);
    const bill: CrewBill = {
      id: was?.data.id || newBillId(crew, week, bills.map((b) => b.data)), crew, week: was?.data.state === "sent" ? was.data.week : week, at, lines, ...(note ? { note } : {}), state: "sent",
      log: [...(was?.data.log || []), { at, who: crew, text: `${was ? "Sent it again" : "Sent his bill"}, ${cash(billAsked({ lines }))}` }],
    };
    if (was) {
      /* looked at in the meantime: his page shows that */
      const { data: did, error } = await db().from(T).update({ data: bill, client_id: "po-link", updated_at: at }).eq("collection", "bills").eq("id", bill.id).eq("updated_at", was.updated_at).select("id");
      if (error) throw new Error(error.message);
      if (!did?.length) return back("?changed=1");
    } else {
      const { error } = await db().from(T).insert({ collection: "bills", id: bill.id, data: bill, client_id: "po-link", updated_at: at });
      if (error) throw new Error(error.message);
    }
    const c = await checkerOf(), on = Array.from(new Set(lines.map((l) => l.jobId).filter(Boolean) as string[])), names = on.map((id) => String(jobs.get(id)?.name || "a job")), total = cash(billAsked(bill));
    await tellOffice(db(), { id: `bill-${bill.id}-${Date.parse(at)}`, jobId: on[0], job: names.length === 1 ? names[0] : `${names.length} jobs`, head: `${he} sent his bill, ${total}`, more: note || undefined, full: [names.join(", "), note].filter(Boolean).join("\n\n"), by: crew, to: c.key, phones: c.key ? [c.key] : undefined, open: { t: "crewbill", id: bill.id }, total, sub: `${he}’s bill` }).catch((e) => console.error("a bill: the office", e));
    return back();
  } catch (e) {
    console.error("a bill failed", e);
    return back("?failed=1&edit=1");
  }
}
