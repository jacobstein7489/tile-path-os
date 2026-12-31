/* (Dec 26, 21:00, Jacob: "I want to create a PO, but I want David to review it first… make modifications, something very
 * easy… And what if I want to send a PO to a few people? And I'll see who accepts it") Two pages of their own, on a phone,
 * no sign-in (the link is the key):
 *   - whoever looks a PO over before it goes: changes what he wants, sends it on to the installer (it goes right then, from
 *     here, whether or not anyone has Tile OS open), or back to the office with a note
 *   - an installer asked if he can do a job, at his prices: yes, no, or his own price. A yes gives him nothing yet: the
 *     office gives the job to one of them
 * The office's app does the rest when it's open (the to-dos, the project's history, QuickBooks: features/pocheck, poask). */
import { createHmac, timingSafeEqual } from "node:crypto";
import { renderCheck } from "./checkpage";
import { oneMoment, renderAsk, renderNoPO, withChanges, NO_REASONS } from "./popage";
import { briefOf, briefWords, cash, changesOf, diffOf, linesFrom, stampOf, sumOf, type Line } from "./poline";
import { firstName } from "./pushwords";
import { noPriceYet } from "./unpaid";
import { PEOPLE } from "@/tileos/data/model";
import { briefMail, sizeOf } from "./mailkit";
import { companyMail, mails, senderOf, tellOffice, type Told } from "./tellus.server";

type Row = { data: any; updated_at: string };
/** what it reads, writes and sends, so it's tested without any of it (.work/sp/win54/pocheck.test.ts) */
export type Io = {
  read(collection: string, id: string): Promise<Row | null>;
  /** only if nobody changed it since it was read */
  write(collection: string, id: string, data: any, was: string): Promise<boolean>;
  /** an installer's PO, to him: WhatsApp and email. hand: WhatsApp goes by hand, someone in the office sends it */
  toCrew(p: any, job: any, who: any): Promise<{ did: string[]; bad: string[]; later: boolean; hand?: boolean }>;
  /** (Dec 30) WhatsApp goes by hand (lib/wahand) */ hand?(): Promise<boolean>;
  /** the office hears it: the Inbox, their phones, an email to whoever sent it (lib/tellus.server) */
  tell(m: Told): Promise<void>;
  now(): Date;
};

const SITE = "https://cobblestone.lovable.app";
const secret = () => process.env["LIST_LINK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
const OK = /^[\w-]{1,40}$/;
const sign = (what: string, key: string) => createHmac("sha256", key).update(`tileos-${what}`).digest("base64url").slice(0, 24);
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export const checkToken = (id: string, key = secret()) => (key && OK.test(id) ? `c.${id}.${sign(`po-check:${id}`, key)}` : null);
export const askToken = (id: string, crew: string, key = secret()) => (key && OK.test(id) && OK.test(crew) ? `a.${id}.${crew}.${sign(`po-ask:${id}|${crew}`, key)}` : null);
export type Opened = { t: "check"; id: string } | { t: "ask"; id: string; crew: string };
export function openedBy(token: string, key = secret()): Opened | null {
  const c = /^c\.([\w-]{1,40})\.([\w-]{24})$/.exec(token || ""), a = /^a\.([\w-]{1,40})\.([\w-]{1,40})\.([\w-]{24})$/.exec(token || "");
  if (!key) return null;
  if (c) return same(sign(`po-check:${c[1]}`, key), c[2]) ? { t: "check", id: c[1] } : null;
  if (a) return same(sign(`po-ask:${a[1]}|${a[2]}`, key), a[3]) ? { t: "ask", id: a[1], crew: a[2] } : null;
  return null;
}

/* ---------------- the real one ---------------- */
async function real(): Promise<Io> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any, T = "tileos_records";
  return {
    async read(c, id) { const { data, error } = await db.from(T).select("data,updated_at").eq("collection", c).eq("id", id).maybeSingle(); if (error) throw new Error(error.message); return data?.data ? data : null; },
    async write(c, id, data, was) {
      const { data: did, error } = await db.from(T).update({ data, client_id: "po-link", updated_at: new Date().toISOString() }).eq("collection", c).eq("id", id).eq("updated_at", was).select("id");
      if (error) throw new Error(error.message);
      return !!did?.length;
    },
    async toCrew(p, job, who) {
      const did: string[] = [], bad: string[] = [];
      let later = false, hand = false;
      const { poToken } = await import("./po.server");
      const token = poToken(String(p.id), String(p.crew));
      /* how a PO goes out (picked when one is sent): WhatsApp, email, or both. Never neither */
      const { data: w } = await db.from(T).select("data").eq("collection", "rules").eq("id", "k:poWay").maybeSingle();
      const way = w?.data || {}, noWa = !!way.noWa && !way.noMail, noMail = !!way.noMail && !way.noWa;
      const first = firstName(who, known(p.crew)) || "there", site = String(job?.address || job?.name || "the job"), name = String(job?.name || "your job"), rev = Number(p.rev) || 1;
      const link = token ? `${SITE}/p/${token}` : "";
      const say = `here is ${rev > 1 ? `revision ${rev} of your PO` : "your PO"} for ${name} (${p.id}). Open it to see the work and your pay, and tap Accept, or tell us why not`;
      if (noWa) { /* by email only */ }
      else if (who?.phone && token) {
        const { officeWrites } = await import("./whatsapp.server");
        const r = await officeWrites({ phone: String(who.phone), first, project: name, text: `Hi ${first}, ${say}: ${link}`, form: "po", page: token, jobId: p.jobId ? String(p.jobId) : undefined }).catch((e) => ({ ok: false, later: false, hand: false, why: String(e?.message || e).slice(0, 120) }));
        if (r.ok) { did.push("WhatsApp"); later = !!r.later; } else if (r.hand) hand = true; else bad.push(`WhatsApp: ${r.why}`);
      } else bad.push("no phone number");
      const to = mails([who?.email, ...((who?.more || []) as any[]).filter((r) => r?.kind === "email").map((r) => r.value)]).slice(0, 2);
      if (noMail) { /* on WhatsApp only */ }
      else if (to.length) {
        const lines: Line[] = withChanges(p);
        const r = await companyMail(db, to, `${p.id}${rev > 1 ? ` revision ${rev}` : ""} · ${site} · your PO from Cobblestone Tile`,
          (from, look, sign) => briefMail({ first, say: `${say.charAt(0).toUpperCase()}${say.slice(1)}.`, job: site, total: cash(sumOf(lines)), sub: ["Your pay", sizeOf(lines)].filter(Boolean).join(" · "), link, button: "Open your PO", from, look, sign }));
        if (r === true) did.push("email"); else bad.push(`email: ${r}`);
      } else bad.push("no email");
      return { did, bad, later, hand };
    },
    /* (picked to go by email only: nothing's left to send) */
    async hand() {
      if (!(await (await import("./telnyx.server")).goesByHand())) return false;
      const { data: w } = await db.from(T).select("data").eq("collection", "rules").eq("id", "k:poWay").maybeSingle();
      return !(w?.data?.noWa && !w.data.noMail);
    },
    tell: (m) => tellOffice(db, m),
    now: () => new Date(),
  };
}
/* ---------------- the pages ---------------- */
const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
const day = (x?: string | Date) => { const d = x instanceof Date ? x : new Date(x && x.length === 10 ? x + "T12:00:00Z" : x || ""); return isNaN(d.getTime()) ? undefined : new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(d); };
const siteAt = (job: any) => { const a = String(job?.address || ""); return a && !/to confirm/i.test(a) ? a : undefined; };
const roomsAt = (rooms: any) => (Array.isArray(rooms) ? rooms : []).map((r: any) => ({ name: [r.floor, r.name].filter(Boolean).join(" · "), what: (r.surfaces || []).map((x: any) => `${x.name}${x.sf ? ` ${Number(x.sf).toLocaleString("en-US")} SF` : ""}`).join(", ") })).filter((r: any) => r.name && r.what);
/* (Dec 30) his name, written like one: "leo" went out on David's page and in the notifications */
const known = (key?: string) => (PEOPLE as Record<string, { short?: string } | undefined>)[key || ""]?.short;
const firstOf = (who: any, key?: string) => firstName(who, known(key) || key) || "the installer";
const get = (io: Io, c: string, id: string) => io.read(c, id).then((r) => r?.data ?? null);

export async function openedPage(token: string, q: { changed?: boolean; failed?: boolean; /** (Dec 29) not a chat app looking at the link */ person?: boolean; /** (Dec 30) how many times it looked for it */ look?: number } = {}, given?: Io): Promise<Response> {
  try {
    const x = openedBy(token);
    if (!x) return page(renderNoPO(), 404);
    const io = given || (await real());
    if (x.t === "check") {
      const row = await io.read("ipos", x.id), p = row?.data, c = p?.check;
      if (!c) return page((!(p && p.status !== "Draft") && oneMoment(q.look)) || renderNoPO("This PO isn’t waiting for you anymore."), 404);
      /* (Dec 29, 13:07, Jacob: "David said he didn't get a PO") he has it, for sure: his page was opened. The office sees when */
      if (q.person && !c.seen && c.ok === undefined) await io.write("ipos", x.id, { ...p, check: { ...c, seen: io.now().toISOString() } }, row!.updated_at).catch(() => false);
      const [job, rooms, prep, who, hand] = await Promise.all([get(io, "jobs", p.jobId), get(io, "rooms", p.jobId), get(io, "prep", p.jobId), get(io, "team", p.crew), io.hand?.().catch(() => true)]);
      return page(renderCheck({
        name: String(c.who || "there"), to: firstOf(who, p.crew), from: String(c.from || "the office"), id: String(p.id), job: String(job?.name || "A job"), address: siteAt(job), start: day(prep?.targetISO),
        lines: c.lines || p.lines || [], rooms: roomsAt(rooms), sold: Number(c.sold) || undefined, est: c.est, limit: Number(c.limit) || undefined, also: c.also, change: !!c.lines, hand: !!hand && !!who?.phone,
        said: c.ok === undefined ? undefined : { ok: !!c.ok, day: day(c.said), note: c.note, changed: c.changed, before: Number(c.before) || undefined, out: !c.ok && p.status !== "Draft" && !c.lines, left: !!c.ok && p.status === "Sent" && !!p.own && !p.mine && !p.by?.length && !p.seen }, gone: c.ok === undefined && p.status !== "Draft" && !c.lines,
      }, q));
    }
    const a = await get(io, "asks", x.id), me = (a?.list || []).find((l: any) => l.crew === x.crew);
    if (!a || !me) return page(oneMoment(q.look) || renderNoPO("This isn’t open anymore. Ask the office."), 404);
    const [job, rooms, prep, who] = await Promise.all([get(io, "jobs", a.jobId), get(io, "rooms", a.jobId), get(io, "prep", a.jobId), get(io, "team", x.crew)]);
    return page(renderAsk({
      name: firstName(who, known(x.crew)) || "there", job: String(job?.name || "A job"), address: siteAt(job), start: day(prep?.targetISO), lines: me.lines || [], rooms: roomsAt(rooms),
      answer: me.answer ? { say: me.answer.say, day: day(me.answer.at), total: sumOf(me.answer.lines || []), reason: me.answer.reason } : undefined,
      over: a.given ? (a.given === x.crew ? "his" : "taken") : undefined,
    }, q));
  } catch (e) {
    console.error("po page failed", e);
    return page(renderNoPO("This can’t be opened right now. Try again in a minute."), 500);
  }
}

export type Form = { do?: string; v?: string; note?: string; reason?: string; k?: string[]; item?: string[]; qty?: string[]; rate?: string[]; pay?: string[] };
export async function openedAnswer(token: string, f: Form, given?: Io): Promise<Response> {
  const back = (q = "") => new Response(null, { status: 303, headers: { location: `/p/${encodeURIComponent(token)}${q}`, "cache-control": "no-store" } });
  try {
    const x = openedBy(token);
    if (!x) return page(renderNoPO(), 404);
    const io = given || (await real());
    const say = x.t === "check" ? await checked(io, x.id, f) : await asked(io, x.id, x.crew, f);
    return back(say === "changed" ? "?changed=1" : say === "failed" ? "?failed=1" : "");
  } catch (e) {
    console.error("po answer failed", e);
    return back("?failed=1");
  }
}
type Said = "ok" | "changed" | "failed";

/** he looked it over: sent on (with what he changed) or back */
async function checked(io: Io, id: string, f: Form): Promise<Said> {
  if (f.do !== "send" && f.do !== "back") return "ok";
  for (let n = 0; n < 4; n++) {
    const r = await io.read("ipos", id), p = r?.data, c = p?.check;
    /* done already (tapped twice), or the office sent it without waiting: the page says so */
    if (!r || !c || c.ok !== undefined || (p.status !== "Draft" && !c.lines)) return "ok";
    const had: Line[] = c.lines || p.lines || [];
    if (stampOf(had) !== f.v) return "changed";
    const next = f.k?.length ? linesFrom(had, { k: f.k, item: f.item, qty: f.qty, rate: f.rate, pay: f.pay }) : had;
    if (f.do === "send" && (!next.some((l) => l.amount > 0) || next.some(noPriceYet))) return "failed";
    const [job, who] = await Promise.all([get(io, "jobs", p.jobId), get(io, "team", p.crew)]);
    const now = io.now(), at = now.toISOString(), diff = diffOf(had, next), changed = briefOf(diff, had).map((b) => b.words), short = briefWords(diff, had), note = String(f.note || "").trim().slice(0, 500), to = firstOf(who, p.crew), name = String(job?.name || "the job");
    const send = f.do === "send", again = !!c.lines;
    const check = { ...c, ok: send, said: at, ...(changed.length ? { changed, before: sumOf(had) } : { changed: undefined, before: undefined }), ...(note && !send ? { note } : {}), done: undefined, lines: send ? undefined : c.lines ? next : undefined };
    /* (Dec 30) by hand: he approves it, and the office sends it on */
    const hand = send && !!who?.phone && !!(await io.hand?.().catch(() => true));
    const log = [...(p.log || []), { date: day(now), who: c.key || "system", text: `${c.who} ${send ? (hand ? "approved it" : `sent it to ${to}`) : "sent it back"}${changed.length ? `. He changed: ${changed.join(". ")}` : ""}${note && !send ? `. “${note}”` : ""}` }];
    const data = send
      ? { ...p, lines: next, check, log, status: "Sent", date: day(now), missed: undefined, /* (how the one before went) */ mine: undefined, own: undefined, by: undefined, ...(again ? { rev: (Number(p.rev) || 1) + 1 } : {}) }
      : { ...p, ...(again ? {} : { lines: next }), check, log };
    if (!(await io.write("ipos", id, data, r.updated_at))) continue;
    /* to him, right now */
    let mailed = false;
    if (send) {
      const did = await io.toCrew(data, job, who).catch((e) => ({ did: [] as string[], bad: [String(e?.message || e).slice(0, 120)], later: false, hand: false }));
      const missed = did.did.length || did.hand ? undefined : did.bad.join(", ") || "not sent";
      /* (Dec 29) only "please reply" went on WhatsApp: he doesn't have it yet, and the office is told to send it from its own */
      const own = did.hand || did.later || did.bad.some((x) => /^WhatsApp/.test(x)), by = did.did.filter((x) => x !== "WhatsApp" || !did.later);
      mailed = by.includes("email");
      const said = by.length ? `Sent to ${to} by ${by.join(" and ")}${did.later ? ". On WhatsApp he was asked to reply first" : ""}` : did.later ? `${to} was asked on WhatsApp to reply first. The PO opens once he does` : did.hand ? "" : `Not sent to ${to}: ${missed}`;
      for (let k = 0; k < 4; k++) {
        const y = await io.read("ipos", id);
        if (!y) break;
        if (await io.write("ipos", id, { ...y.data, missed, ...(own ? { own: true } : {}), by: by.length ? by : undefined, ...(said ? { log: [...(y.data.log || []), { date: day(now), who: "system", text: said }] } : {}) }, y.updated_at)) break;
      }
    }
    /* (Dec 30, 19:23, Jacob: "why didn't I get a notification if he sent it back to me?") whoever sent it to him hears it now */
    const did = short ? `He changed: ${short}` : "", said = send || !note ? "" : `“${note}”`, full = [said, did || (send && hand ? "No changes." : ""), send && hand ? (mailed ? `It’s in ${to}’s email. Open it to send it on WhatsApp too.` : `Open it to send it to ${to}.`) : ""].filter(Boolean).join(" ") || (send ? "No changes" : undefined), more = said || undefined;
    await io.tell({ id: `poc-${id}-${now.getTime()}`, jobId: p.jobId, job: name, head: send ? (hand ? `${c.who} approved ${to}’s ${again ? "revised " : ""}PO` : `${c.who} sent ${to} his ${again ? "revised " : ""}PO`) : `${c.who} sent back ${to}’s PO`, more, full, by: c.key, to: senderOf(p.log, (k) => k !== c.key && k !== p.crew && k !== "system"), open: { t: "ipo", id }, total: cash(sumOf(next)), sub: [`${to}’s pay`, sizeOf(next)].filter(Boolean).join(" · ") }).catch(() => undefined);
    return "ok";
  }
  return "failed";
}

/** an installer's answer: he can, he can't, or his own price */
async function asked(io: Io, id: string, crew: string, f: Form): Promise<Said> {
  if (!["yes", "no", "price"].includes(f.do || "")) return "ok";
  for (let n = 0; n < 6; n++) {
    const r = await io.read("asks", id), a = r?.data, i = (a?.list || []).findIndex((l: any) => l.crew === crew);
    if (!r || i < 0 || a.given) return "ok";
    const me = a.list[i], lines: Line[] = me.lines || [];
    if (stampOf(lines) !== f.v) return "changed";
    const own = f.do === "price" && f.k?.length ? linesFrom(lines, { k: f.k, rate: f.rate, pay: f.pay }) : null;
    if (own && (!own.some((l) => l.amount > 0) || own.some(noPriceYet))) return "failed";
    const say = f.do === "no" ? "no" : own && changesOf(lines, own).length ? "price" : "yes";
    const note = String(f.note || "").trim().slice(0, 500);
    const reason = say === "no" ? [NO_REASONS.includes(f.reason || "") && f.reason !== "Something else" ? f.reason : "", note].filter(Boolean).join(". ") || "No reason given" : undefined;
    const now = io.now();
    const answer = { say, at: now.toISOString(), ...(reason ? { reason } : {}), ...(say === "price" ? { lines: own } : {}), ...(note && say !== "no" ? { note } : {}) };
    if (!(await io.write("asks", id, { ...a, list: a.list.map((l: any, k: number) => (k === i ? { ...l, answer } : l)) }, r.updated_at))) continue;
    const [job, who] = await Promise.all([get(io, "jobs", a.jobId), get(io, "team", crew)]);
    const name = String(job?.name || "the job"), he = firstOf(who, crew);
    const head = say === "yes" ? `${he} can do it for ${cash(sumOf(lines))}` : say === "price" ? `${he} wants ${cash(sumOf(own!))}` : `${he} can’t do it`;
    const yours = say === "price" ? `Yours was ${cash(sumOf(lines))}` : "", more = [reason === "No reason given" ? "" : reason || note, yours].filter(Boolean).join(". ") || undefined;
    const full = [reason || note, yours || (say === "yes" ? "Nobody has the job until you give it" : "")].filter(Boolean).join(". ") || undefined;
    await io.tell({ id: `ask-${id}-${crew}-${now.getTime()}`, jobId: a.jobId, job: name, head, more, full, by: crew, to: a.by, open: { t: "book", jobId: a.jobId, ...(a.ests ? { ests: a.ests } : {}) }, total: cash(sumOf(own || lines)), sub: say === "price" ? "His price" : "Your price" }).catch(() => undefined);
    return "ok";
  }
  return "failed";
}
