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
import { renderAsk, renderNoPO, withChanges, NO_REASONS } from "./popage";
import { briefOf, briefWords, cash, changesOf, diffOf, linesFrom, stampOf, sumOf, type Line } from "./poline";
import { briefMail, sizeOf, type MailLook } from "./mailkit";

type Row = { data: any; updated_at: string };
/** what it reads, writes and sends, so it's tested without any of it (.work/sp/win54/pocheck.test.ts) */
export type Io = {
  read(collection: string, id: string): Promise<Row | null>;
  /** only if nobody changed it since it was read */
  write(collection: string, id: string, data: any, was: string): Promise<boolean>;
  /** a new one (there already: left alone) */
  add(collection: string, id: string, data: any): Promise<void>;
  /** an installer's PO, to him: WhatsApp and email */
  toCrew(p: any, job: any, who: any): Promise<{ did: string[]; bad: string[]; later: boolean }>;
  /** the office's phones */
  push(m: { title: string; body: string; tag: string; open?: any }): Promise<void>;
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
    async add(c, id, data) { await db.from(T).upsert({ collection: c, id, data, client_id: "po-link", updated_at: new Date().toISOString() }, { onConflict: "collection,id", ignoreDuplicates: true }); },
    async toCrew(p, job, who) {
      const did: string[] = [], bad: string[] = [];
      let later = false;
      const { poToken } = await import("./po.server");
      const token = poToken(String(p.id), String(p.crew));
      /* how a PO goes out (picked when one is sent): WhatsApp, email, or both. Never neither */
      const { data: w } = await db.from(T).select("data").eq("collection", "rules").eq("id", "k:poWay").maybeSingle();
      const way = w?.data || {}, noWa = !!way.noWa && !way.noMail, noMail = !!way.noMail && !way.noWa;
      const first = String(who?.first || "there"), site = String(job?.address || job?.name || "the job"), name = String(job?.name || "your job"), rev = Number(p.rev) || 1;
      const link = token ? `${SITE}/p/${token}` : "";
      const say = `here is ${rev > 1 ? `revision ${rev} of your PO` : "your PO"} for ${name} (${p.id}). Open it to see the work and your pay, and tap Accept, or tell us why not`;
      if (noWa) { /* by email only */ }
      else if (who?.phone && token) {
        const { officeWrites } = await import("./whatsapp.server");
        const r = await officeWrites({ phone: String(who.phone), first, project: name, text: `Hi ${first}, ${say}: ${link}`, form: "po", page: token, jobId: p.jobId ? String(p.jobId) : undefined }).catch((e) => ({ ok: false, later: false, why: String(e?.message || e).slice(0, 120) }));
        if (r.ok) { did.push("WhatsApp"); later = !!r.later; } else bad.push(`WhatsApp: ${r.why}`);
      } else bad.push("no phone number");
      const to = mails([who?.email, ...((who?.more || []) as any[]).filter((r) => r?.kind === "email").map((r) => r.value)]).slice(0, 2);
      if (noMail) { /* on WhatsApp only */ }
      else if (to.length) {
        const lines: Line[] = withChanges(p);
        const r = await mail(db, to, `${p.id}${rev > 1 ? ` revision ${rev}` : ""} · ${site} · your PO from Cobblestone Tile`,
          (from, look, sign) => briefMail({ first, say: `${say.charAt(0).toUpperCase()}${say.slice(1)}.`, job: site, total: cash(sumOf(lines)), sub: ["Your pay", sizeOf(lines)].filter(Boolean).join(" · "), link, button: "Open your PO", from, look, sign }));
        if (r === true) did.push("email"); else bad.push(`email: ${r}`);
      } else bad.push("no email");
      return { did, bad, later };
    },
    async push(m) {
      const { sendTo } = await import("./remind.server");
      const [{ data: devs }, { data: team }] = await Promise.all([db.from("tileos_push").select("endpoint, p256dh, auth, user_id, person, tz"), db.from(T).select("id,data").eq("collection", "team")]);
      const bosses = new Set((team || []).filter((r: any) => ["owner", "pm"].includes(r.data?.role)).map((r: any) => String(r.data?.key || r.id)));
      const to = (devs || []).filter((d: any) => bosses.has(String(d.person)));
      if (to.length) await sendTo(to, m);
    },
    now: () => new Date(),
  };
}
const mails = (l: unknown[]) => Array.from(new Set(l.map((x) => String(x || "").trim().toLowerCase()).filter((x) => /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(x))));
/** an email of ours from the server: from the company's address (Settings, Email), else the owner's */
async function mail(db: any, to: string[], subject: string, html: (from: string, look: MailLook, sign?: string) => string): Promise<true | string> {
  const { mailConfigured, send } = await import("./mail.server");
  if (!mailConfigured()) return "email isn’t set up";
  const rule = (id: string) => db.from("tileos_records").select("data").eq("collection", "rules").eq("id", id).maybeSingle();
  const [{ data: r }, { data: l }, { data: team }] = await Promise.all([rule("k:email"), rule("k:mailLook"), db.from("tileos_records").select("data").eq("collection", "team")]);
  const m = r?.data || {}, boss = (team || []).map((x: any) => x.data).find((x: any) => x?.role === "owner" && x.email);
  const addr = String(m.other || boss?.email || "").trim(), name = [boss?.first, boss?.last].filter(Boolean).join(" ") || "Cobblestone Tile";
  if (!addr) return "no address to send it from";
  const out = await send({ from: m.other ? `Cobblestone Tile <${addr}>` : `${name} · Cobblestone Tile <${addr}>`, to, cc: mails([...(m.cc || []), ...(m.ccOther || [])]).filter((x) => !to.includes(x)), replyTo: [addr], subject, html: html(name, { logo: l?.data?.logo, foot: l?.data?.foot, style: l?.data?.style, font: l?.data?.font }, l?.data?.sign ? String(l.data.sign).replace(/\{\s*my name\s*\}/gi, name) : undefined) });
  return out.ok ? true : out.why;
}

/* ---------------- the pages ---------------- */
const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
const day = (x?: string | Date) => { const d = x instanceof Date ? x : new Date(x && x.length === 10 ? x + "T12:00:00Z" : x || ""); return isNaN(d.getTime()) ? undefined : new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(d); };
const siteAt = (job: any) => { const a = String(job?.address || ""); return a && !/to confirm/i.test(a) ? a : undefined; };
const roomsAt = (rooms: any) => (Array.isArray(rooms) ? rooms : []).map((r: any) => ({ name: [r.floor, r.name].filter(Boolean).join(" · "), what: (r.surfaces || []).map((x: any) => `${x.name}${x.sf ? ` ${Number(x.sf).toLocaleString("en-US")} SF` : ""}`).join(", ") })).filter((r: any) => r.name && r.what);
const firstOf = (who: any, key?: string) => String(who?.first || key || "the installer");
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const get = (io: Io, c: string, id: string) => io.read(c, id).then((r) => r?.data ?? null);

export async function openedPage(token: string, q: { changed?: boolean; failed?: boolean; /** (Dec 29) not a chat app looking at the link */ person?: boolean } = {}, given?: Io): Promise<Response> {
  try {
    const x = openedBy(token);
    if (!x) return page(renderNoPO(), 404);
    const io = given || (await real());
    if (x.t === "check") {
      const row = await io.read("ipos", x.id), p = row?.data, c = p?.check;
      if (!c) return page(renderNoPO("This PO isn’t waiting for you anymore."), 404);
      /* (Dec 29, 13:07, Jacob: "David said he didn't get a PO") he has it, for sure: his page was opened. The office sees when */
      if (q.person && !c.seen && c.ok === undefined) await io.write("ipos", x.id, { ...p, check: { ...c, seen: io.now().toISOString() } }, row!.updated_at).catch(() => false);
      const [job, rooms, prep, who] = await Promise.all([get(io, "jobs", p.jobId), get(io, "rooms", p.jobId), get(io, "prep", p.jobId), get(io, "team", p.crew)]);
      return page(renderCheck({
        name: String(c.who || "there"), to: firstOf(who, p.crew), from: String(c.from || "the office"), id: String(p.id), job: String(job?.name || "A job"), address: siteAt(job), start: day(prep?.targetISO),
        lines: c.lines || p.lines || [], rooms: roomsAt(rooms), sold: Number(c.sold) || undefined, est: c.est, limit: Number(c.limit) || undefined, also: c.also, change: !!c.lines,
        said: c.ok === undefined ? undefined : { ok: !!c.ok, day: day(c.said), note: c.note, changed: c.changed, before: Number(c.before) || undefined, out: !c.ok && p.status !== "Draft" && !c.lines }, gone: c.ok === undefined && p.status !== "Draft" && !c.lines,
      }, q));
    }
    const a = await get(io, "asks", x.id), me = (a?.list || []).find((l: any) => l.crew === x.crew);
    if (!a || !me) return page(renderNoPO("This isn’t open anymore. Ask the office."), 404);
    const [job, rooms, prep, who] = await Promise.all([get(io, "jobs", a.jobId), get(io, "rooms", a.jobId), get(io, "prep", a.jobId), get(io, "team", x.crew)]);
    return page(renderAsk({
      name: firstOf(who, "there"), job: String(job?.name || "A job"), address: siteAt(job), start: day(prep?.targetISO), lines: me.lines || [], rooms: roomsAt(rooms),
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
    if (f.do === "send" && (!next.length || next.some((l) => !(l.amount > 0)))) return "failed";
    const [job, who] = await Promise.all([get(io, "jobs", p.jobId), get(io, "team", p.crew)]);
    const now = io.now(), at = now.toISOString(), diff = diffOf(had, next), changed = briefOf(diff, had).map((b) => b.words), short = briefWords(diff, had), note = String(f.note || "").trim().slice(0, 500), to = firstOf(who, p.crew), name = String(job?.name || "the job");
    const send = f.do === "send", again = !!c.lines;
    const check = { ...c, ok: send, said: at, ...(changed.length ? { changed, before: sumOf(had) } : { changed: undefined, before: undefined }), ...(note && !send ? { note } : {}), done: undefined, lines: send ? undefined : c.lines ? next : undefined };
    const log = [...(p.log || []), { date: day(now), who: c.key || "system", text: `${c.who} ${send ? `sent it to ${to}` : "sent it back"}${changed.length ? `. He changed: ${changed.join(". ")}` : ""}${note && !send ? `. “${note}”` : ""}` }];
    const data = send
      ? { ...p, lines: next, check, log, status: "Sent", date: day(now), missed: undefined, ...(again ? { rev: (Number(p.rev) || 1) + 1 } : {}) }
      : { ...p, ...(again ? {} : { lines: next }), check, log };
    if (!(await io.write("ipos", id, data, r.updated_at))) continue;
    const words = send ? `${c.who} sent ${to} ${again ? "the change to his PO" : "his PO"} · ${name}` : `${c.who} sent back ${to}’s PO · ${name}`;
    const more = send ? short : note || short;
    /* to him, right now */
    if (send) {
      const did = await io.toCrew(data, job, who).catch((e) => ({ did: [] as string[], bad: [String(e?.message || e).slice(0, 120)], later: false }));
      const missed = did.did.length ? undefined : did.bad.join(", ") || "not sent";
      /* (Dec 29) only "please reply" went on WhatsApp: he doesn't have it yet, and the office is told to send it from its own */
      const own = did.later || did.bad.some((x) => /^WhatsApp/.test(x)), by = did.did.filter((x) => x !== "WhatsApp" || !did.later);
      const said = by.length ? `Sent to ${to} by ${by.join(" and ")}${did.later ? ". On WhatsApp he was asked to reply first" : ""}` : did.later ? `${to} was asked on WhatsApp to reply first. The PO opens once he does` : `Not sent to ${to}: ${missed}`;
      for (let k = 0; k < 4; k++) {
        const y = await io.read("ipos", id);
        if (!y) break;
        if (await io.write("ipos", id, { ...y.data, missed, ...(own ? { own: true } : {}), by: by.length ? by : undefined, log: [...(y.data.log || []), { date: day(now), who: "system", text: said }] }, y.updated_at)) break;
      }
    }
    await io.add("notices", `poc-${id}-${now.getTime()}`, { id: `poc-${id}-${now.getTime()}`, jobId: p.jobId, text: [words, more].filter(Boolean).join(". "), when: "Just now", kind: "money", unread: true, open: { t: "ipo", id } });
    await io.push({ title: words, body: more || (send ? `${cash(sumOf(next))}. No changes.` : "Open it to see."), tag: `poc:${id}:${now.getTime()}`, open: { t: "ipo", id } }).catch(() => undefined);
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
    if (own && (!own.length || own.some((l) => !(l.amount > 0)))) return "failed";
    const say = f.do === "no" ? "no" : own && changesOf(lines, own).length ? "price" : "yes";
    const note = String(f.note || "").trim().slice(0, 500);
    const reason = say === "no" ? [NO_REASONS.includes(f.reason || "") && f.reason !== "Something else" ? f.reason : "", note].filter(Boolean).join(". ") || "No reason given" : undefined;
    const now = io.now();
    const answer = { say, at: now.toISOString(), ...(reason ? { reason } : {}), ...(say === "price" ? { lines: own } : {}), ...(note && say !== "no" ? { note } : {}) };
    if (!(await io.write("asks", id, { ...a, list: a.list.map((l: any, k: number) => (k === i ? { ...l, answer } : l)) }, r.updated_at))) continue;
    const [job, who] = await Promise.all([get(io, "jobs", a.jobId), get(io, "team", crew)]);
    const name = String(job?.name || "the job"), he = cap(firstOf(who, crew));
    const words = say === "yes" ? `${he} can do ${name} · ${cash(sumOf(lines))}` : say === "price" ? `${he} wants ${cash(sumOf(own!))} for ${name}` : `${he} can’t do ${name}`;
    const key = `ask-${id}-${crew}-${now.getTime()}`;
    await io.add("notices", key, { id: key, jobId: a.jobId, by: crew, text: [words, reason || note].filter(Boolean).join(". "), when: "Just now", kind: "money", unread: true, open: { t: "book", jobId: a.jobId } });
    await io.push({ title: words, body: reason || note || (say === "price" ? `Yours was ${cash(sumOf(lines))}.` : "Nobody has the job until you give it."), tag: key, open: { t: "book", jobId: a.jobId } }).catch(() => undefined);
    return "ok";
  }
  return "failed";
}
