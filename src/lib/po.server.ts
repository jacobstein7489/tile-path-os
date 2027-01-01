/* (Dec 25) An installer's PO on a page of its own (lib/popage draws it): the link that goes with it on WhatsApp and
 * email. No sign-in: the link is the key — for this PO and this installer only (given to someone else, the old link
 * opens nothing). His answer goes on the PO; the office's app does the rest (its to-dos, the project's history). */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hisLines, oneMoment, renderPO, renderNoPO, withChanges, NO_REASONS, type PoPage } from "./popage";
import { cash, sumOf } from "./poline";
import { firstName } from "./pushwords";
import { senderOf, tellOffice } from "./tellus.server";
import { PEOPLE } from "@/tileos/data/model";

const db = () => supabaseAdmin as any;
const known = (key?: string) => (PEOPLE as Record<string, { short?: string } | undefined>)[key || ""]?.short;
const secret = () => process.env["LIST_LINK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
const OK = /^[\w-]{1,40}$/;
const sign = (id: string, crew: string, key: string) => createHmac("sha256", key).update(`tileos-po:${id}|${crew}`).digest("base64url").slice(0, 24);
export function poToken(id: string, crew: string, key = secret()): string | null {
  return key && OK.test(id) && OK.test(crew) ? `${id}.${crew}.${sign(id, crew, key)}` : null;
}
export function poOfToken(token: string, key = secret()): { id: string; crew: string } | null {
  const m = /^([\w-]{1,40})\.([\w-]{1,40})\.([\w-]{24})$/.exec(token || "");
  if (!m || !key) return null;
  const a = Buffer.from(sign(m[1], m[2], key)), b = Buffer.from(m[3]);
  return a.length === b.length && timingSafeEqual(a, b) ? { id: m[1], crew: m[2] } : null;
}
const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
async function one(collection: string, id: string): Promise<any> {
  const { data, error } = await db().from("tileos_records").select("data").eq("collection", collection).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.data ?? null;
}
const day = (iso?: string) => { const d = new Date(iso && iso.length === 10 ? iso + "T12:00:00Z" : iso || ""); return isNaN(d.getTime()) ? undefined : new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(d); };

/** what he sees — from the PO, never what the customer pays */
export function poView(p: any, job: any, rooms: any, prep: any, who: any): PoPage {
  const lines = hisLines(withChanges(p));
  const rev = Number(p.rev) || 1;
  const a = p.answer && Number(p.answer.rev) === rev ? p.answer : null;
  const answer = p.status === "Accepted" ? { ok: true, day: day(a?.at) || p.date } : p.status === "Rejected" ? { ok: false, reason: p.reason, day: p.date } : a ? { ok: !!a.ok, reason: a.reason, day: day(a.at) } : undefined;
  const address = String(job?.address || "");
  return {
    name: firstName(who, known(p.crew)) || "there", id: String(p.id), rev, job: String(job?.name || "Your job"),
    address: address && !/to confirm/i.test(address) ? address : undefined, start: day(prep?.targetISO), lines, answer,
    rooms: (Array.isArray(rooms) ? rooms : []).map((r: any) => ({ name: [r.floor, r.name].filter(Boolean).join(" · "), what: (r.surfaces || []).map((x: any) => `${x.name}${x.sf ? ` ${Number(x.sf).toLocaleString("en-US")} SF` : ""}`).join(", ") })).filter((r) => r.name && r.what),
    total: sumOf(lines),
    full: [who?.first, who?.last].filter(Boolean).join(" ").trim() || undefined, sent: String([...(Array.isArray(p.log) ? p.log : [])].reverse().find((l: any) => /^(?:Sent|Approved|Emailed|Given)\b/i.test(String(l?.text || "")))?.date || (p.status === "Sent" ? p.date : "") || "") || undefined,
  };
}
async function open(token: string) {
  const t = poOfToken(token);
  if (!t) return null;
  const p = await one("ipos", t.id);
  return p && p.crew === t.crew && p.status !== "Draft" ? { ...t, p } : null;
}
/** (Dec 29) this revision's page, opened for the first time: the office sees when. Only if nobody changed the PO since it was read */
async function opened(id: string) {
  const { data } = await db().from("tileos_records").select("data,updated_at").eq("collection", "ipos").eq("id", id).maybeSingle();
  const p = data?.data, rev = Number(p?.rev) || 1;
  if (!p || p.seen?.rev === rev) return;
  const at = new Date().toISOString();
  await db().from("tileos_records").update({ data: { ...p, seen: { rev, at } }, client_id: "po-link", updated_at: at }).eq("collection", "ipos").eq("id", id).eq("updated_at", data.updated_at);
}
export async function poPage(token: string, q: { changed?: boolean; failed?: boolean; /** not a chat app looking at the link */ person?: boolean; /** (Dec 30) how many times it looked for it */ look?: number; /** (Dec 31) on paper */ pdf?: boolean } = {}): Promise<Response> {
  try {
    const x = await open(token);
    if (!x) return page((poOfToken(token) && oneMoment(q.look)) || renderNoPO(), 404);
    if (q.person) await opened(x.id).catch(() => undefined);
    const [job, rooms, prep, who] = await Promise.all([one("jobs", x.p.jobId), one("rooms", x.p.jobId), one("prep", x.p.jobId), one("team", x.crew)]);
    const v = poView(x.p, job, rooms, prep, who);
    if (v.answer?.ok) { const { billToken } = await import("./bill.server"); const t = billToken(x.crew); if (t) v.bill = `/p/${t}`; }
    if (q.pdf) {
      const { poPdf, pdfName } = await import("./popdf");
      return new Response(poPdf(v), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${pdfName(v)}"`, "cache-control": "no-store", "x-robots-tag": "noindex" } });
    }
    return page(renderPO(v, q));
  } catch (e) {
    console.error("po page failed", e);
    return page(renderNoPO("This PO can’t be opened right now. Try again in a minute."), 500);
  }
}
/** who approves the POs, when he isn't on the team list: he's told of a no too */
async function looksOver(): Promise<{ first: string; email: string }[]> {
  const { data } = await db().from("tileos_records").select("data").eq("collection", "rules").eq("id", "k:poCheck").maybeSingle(), c = data?.data;
  return c?.email && !c.key ? [{ first: String(c.name || "there").split(" ")[0], email: String(c.email) }] : [];
}
/** his answer, once, to the PO as he saw it: changed since (another revision) — he's shown the new one and asked again */
export async function poAnswer(token: string, f: { answer?: string; rev?: string; reason?: string; note?: string }): Promise<Response> {
  const back = (q = "") => new Response(null, { status: 303, headers: { location: `/p/${encodeURIComponent(token)}${q}`, "cache-control": "no-store" } });
  try {
    const x = await open(token);
    if (!x) return page(renderNoPO(), 404);
    const rev = Number(x.p.rev) || 1;
    if (Number(f.rev) !== rev) return back("?changed=1");
    if (x.p.status !== "Sent" || (x.p.answer && Number(x.p.answer.rev) === rev)) return back();
    if (f.answer !== "yes" && f.answer !== "no") return back();
    const reason = f.answer === "no" ? [NO_REASONS.includes(f.reason || "") && f.reason !== "Something else" ? f.reason : "", String(f.note || "").trim().slice(0, 500)].filter(Boolean).join(". ") || "No reason given" : undefined;
    const at = new Date().toISOString();
    const { error } = await db().from("tileos_records").update({ data: { ...x.p, answer: { ok: f.answer === "yes", ...(reason ? { reason } : {}), at, rev } }, client_id: "po-link", updated_at: at }).eq("collection", "ipos").eq("id", x.id);
    if (error) throw new Error(error.message);
    /* (Dec 30, 19:23) whoever sent it to him hears it now: it waited till someone opened Tile OS */
    const [job, who] = await Promise.all([one("jobs", x.p.jobId), one("team", x.crew)]).catch(() => [null, null]);
    const he = firstName(who, known(x.crew) || x.crew), yes = f.answer === "yes";
    await tellOffice(db(), { id: `ipo-${x.id}-${rev}-${yes ? "yes" : "no"}-${Date.parse(at)}`, jobId: x.p.jobId, job: String(job?.name || "a job"), head: yes ? `${he} accepted his PO` : `${he} can’t take the job`, more: reason === "No reason given" ? undefined : reason, full: reason, by: x.crew, to: senderOf(x.p.log, (k) => k !== x.crew && k !== "system"), open: { t: "ipo", id: x.id }, total: cash(sumOf(withChanges(x.p))), sub: "His pay", team: yes ? "app" : "all", also: yes ? [] : await looksOver() }).catch((e) => console.error("po answer: the office", e));
    return back();
  } catch (e) {
    console.error("po answer failed", e);
    return back("?failed=1");
  }
}
