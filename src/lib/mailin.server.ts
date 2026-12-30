/* (Dec 30, Jacob: "are we going to connect all emails?… nothing should be lost… everything should be in one place") Every minute: what
 * came to the mailboxes that are switched on (Settings, Email), and what we answered from them. An email about a job lands on that job
 * (lib/mailjob decides) with its files; one from someone we know that doesn't say which job waits in the Inbox; everything else is left
 * where it is and nothing of it is kept. The two weeks before it was switched on come in too, the newest first, already read.
 *   - Once: an email that came to two of us is one line. Asked twice, nothing doubles: every step can be done again.
 *   - A bill is only for whoever does the books and the owners, and its papers stay with it (never in the job's files).
 *   - Opened in Gmail or Outlook, or answered there: it's read here too.
 *   - A phone doesn't ring for an email: Gmail and Outlook ring already.
 * Tested without a mailbox and without a database (checks/mailin). */
import type { Io } from "./wamedia.server";
import { BoxError, boxErr, boxesNow, boxWords, goneTag, HEAVY, kindWord, openBox, type BoxKind, type Head, type Mailbox } from "./mailbox.server";
import { bareSubject, decideMail, filesGoIn, filesWord, isFile, low, mailFile, mailFor, mailId, mailTopic, nameFor, shortOf, threadOf, whoMail, wordsOfMail, type KeptMail, type MailData } from "./mailjob";
import { extOf, type WaFile } from "./wajob";
import { guessTopic, readSort, sortPrompt, whoGets, type WaTopic, type WaWho } from "./wasort";

export type MailRow = { id: string; data: { jobId?: string; mail: KeptMail & { c?: string }; unread?: boolean; for?: string[]; [k: string]: any }; updated_at: string };
export type BoxState = { key: string; kind: BoxKind; email: string; /** switched on: when */ since?: string; /** read up to here */ mark: number; /** the two weeks before: gone through down to here, and where they end */ back: number; start: number; /** how many came in from it */ kept: number; at: string; asked: string; /** it doesn't answer: why, and since when */ err?: string; bad?: string; told?: string; /** an email that can't be read, and how often it was tried: after a few times it's left */ stuck?: Record<string, number> };
export type MailRules = { on: Record<string, string>; whose: Record<string, string>; own: string[]; who?: WaWho; pay?: string };
export type MailIo = Pick<Io, "save" | "records" | "put" | "add" | "note" | "once"> & {
  notice(id: string): Promise<MailRow | null>;
  boxes(): Mailbox[];
  rules(): Promise<MailRules>;
  state(key: string): Promise<BoxState | null>;
  keep(st: BoxState): Promise<void>;
  /** which of these were gone through */ gone(tags: string[]): Promise<Set<string>>;
  went(tags: string[]): Promise<void>;
  /** the emails of a conversation that are here */ talk(o: { th: string; ids: string[]; c?: string }): Promise<MailRow[]>;
  /** theirs that came in at this mailbox lately and nobody opened here yet */ fresh(email: string): Promise<MailRow[]>;
  /** whoever wrote about a job before */ met(): Promise<NonNullable<MailData["met"]>>;
  /** a new line in the Inbox. false: it's there already */ line(id: string, data: Record<string, unknown>): Promise<boolean>;
  /** the files a job has: their names and sizes */ filesOf(jobId: string): Promise<{ id: string; name?: string; size?: number }[]>;
  /** one quick question to the company's AI */ ask(prompt: string): Promise<string | null>;
};

const T = "tileos_records", HOUR = 3600_000, DAY = 24 * HOUR;
/** how far back it goes the first time, and how much of it at once */
const BACK = 14 * DAY, STEP = 12 * HOUR;
/** the biggest file that's brought in (Gmail itself stops at 25 MB) */
const BIG = 25_000_000;
const soon = <R,>(p: Promise<R>, ms: number, or: R) => Promise.race([p.catch(() => or), new Promise<R>((r) => setTimeout(() => r(or), ms))]);
const dayOf = (at: string | number) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(new Date(at));

async function real(): Promise<MailIo> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const [{ waIo }, { rulesNow }, { sortIo }] = await Promise.all([import("./wamedia.server"), import("./remind.server"), import("./wasort.server")]);
  const [io, ai] = await Promise.all([waIo(), sortIo()]);
  const few = <X,>(l: X[]) => Array.from({ length: Math.ceil(l.length / 100) }, (_, i) => l.slice(i * 100, i * 100 + 100));
  const notices = () => db.from(T).select("id,data,updated_at").eq("collection", "notices").like("id", "mail.%");
  return {
    ...io,
    notice: io.notice as unknown as MailIo["notice"],
    boxes: () => boxesNow().map((b) => openBox(b)),
    async rules() {
      const r: any = await rulesNow();
      return { on: r.mailIn?.on || {}, whose: r.mailIn?.whose || {}, own: [r.email?.other, r.email?.estimates, r.email?.invoices].filter(Boolean).map(low), who: r.waWho, pay: r.autoWho?.["pay-review"] };
    },
    async state(key) { const { data } = await db.from(T).select("data").eq("collection", "mailbox").eq("id", key).maybeSingle(); return data?.data || null; },
    async keep(st) { const { error } = await db.from(T).upsert({ collection: "mailbox", id: st.key, data: st, client_id: "mail-in", updated_at: new Date().toISOString() }, { onConflict: "collection,id" }); if (error) throw new Error(error.message); },
    async gone(tags) {
      const got = await Promise.all(few(tags).map((l) => db.from("tileos_push_sent").select("tag").in("tag", l)));
      return new Set<string>(got.flatMap((r: any) => (r.data || []).map((x: any) => String(x.tag))));
    },
    async went(tags) { for (const l of few(tags)) await db.from("tileos_push_sent").upsert(l.map((tag) => ({ tag })), { onConflict: "tag", ignoreDuplicates: true }); },
    async talk(o) {
      const got = await Promise.all([notices().eq("data->mail->>th", o.th).limit(60), o.ids.length ? notices().in("id", o.ids.slice(0, 40)) : { data: [] }, o.c ? notices().eq("data->mail->>c", o.c).limit(60) : { data: [] }]);
      const by = new Map<string, MailRow>();
      got.flatMap((r: any) => (r.data || []) as MailRow[]).forEach((r) => { if (r.data?.mail) by.set(r.id, r); });
      return [...by.values()];
    },
    async fresh(email) {
      const { data } = await notices().eq("data->>unread", "true").eq("data->mail->>box", low(email)).gte("updated_at", new Date(Date.now() - 6 * DAY).toISOString()).limit(80);
      return ((data || []) as MailRow[]).filter((r) => r.data?.mail?.pid);
    },
    async met() {
      const { data } = await db.from(T).select("jobId:data->>jobId,from:data->mail->>from,name:data->mail->>name,echo:data->mail->>echo,out:data->mail->>out").eq("collection", "notices").like("id", "mail.%").not("data->>jobId", "is", null).order("updated_at", { ascending: false }).limit(2000);
      return metOf((data || []) as any[]);
    },
    async line(id, data) {
      const { data: did, error } = await db.from(T).upsert({ collection: "notices", id, data, client_id: "mail-in", updated_at: new Date().toISOString() }, { onConflict: "collection,id", ignoreDuplicates: true }).select("id");
      if (error) throw new Error(error.message);
      return !!did?.length;
    },
    async filesOf(jobId) { const { data } = await db.from(T).select("id,name:data->>name,size:data->size").eq("collection", "files").eq("data->>jobId", jobId).limit(1000); return ((data || []) as any[]).map((x) => ({ id: String(x.id), name: x.name || undefined, size: Number(x.size) || undefined })); },
    ask: ai.ask,
  };
}

/** by address: the name and the jobs of whoever wrote (not ours) */
export function metOf(rows: { jobId?: string; from?: string; name?: string; echo?: unknown; out?: unknown }[]): NonNullable<MailData["met"]> {
  const out: NonNullable<MailData["met"]> = {};
  for (const r of rows) {
    const e = low(r.from);
    if (!e || !r.jobId || r.out || r.echo === true || r.echo === "true") continue;
    const x = (out[e] ||= { ...(r.name ? { name: r.name } : {}), jobs: [] });
    if (!x.jobs.includes(r.jobId)) x.jobs.push(r.jobId);
  }
  return out;
}
/** what it goes by: the jobs, everyone on them, the numbers of the orders, and whoever wrote about a job before */
async function dataNow(io: MailIo, r: MailRules, boxes: string[]): Promise<MailData> {
  const [recs, met] = await Promise.all([io.records(["jobs", "clients", "team", "designers", "suppliers", "pos", "ipos"]), io.met().catch(() => ({}))]), pick = (c: string) => recs.filter((x) => x.collection === c);
  return {
    jobs: Object.fromEntries(pick("jobs").map((x) => [x.id, { ...x.data, id: x.id }])),
    clients: Object.fromEntries(pick("clients").map((x) => [x.id, { ...x.data, id: x.data?.id || x.id }])),
    team: pick("team").map((x) => ({ ...x.data, key: x.data?.key || x.id })),
    designers: pick("designers").map((x) => ({ ...x.data, id: x.data?.id || x.id })), suppliers: pick("suppliers").map((x) => ({ ...x.data, name: x.data?.name || x.id })),
    pos: [...pick("pos"), ...pick("ipos")].map((x) => ({ id: String(x.data?.id || x.id), jobId: x.data?.jobId, supplier: x.data?.supplier })),
    own: [...r.own, ...boxes], met,
  };
}

export type MailRun = { /** connected */ boxes: number; /** switched on */ on: number; kept: number };
type Turn = { io: MailIo; rules: MailRules; now: number; /** no more time */ tired: () => boolean; data: () => Promise<MailData>; asked: number };
export async function mailInNow(given?: MailIo, now = Date.now(), limit = 9_000): Promise<MailRun> {
  const io = given || (await real()), boxes = io.boxes(), out: MailRun = { boxes: boxes.length, on: 0, kept: 0 };
  if (!boxes.length) return out;
  const end = Date.now() + limit, rules = await io.rules(), mails = new Set<string>();
  let D: Promise<MailData> | undefined;
  const t: Turn = { io, rules, now, tired: () => Date.now() > end, data: () => (D ||= dataNow(io, rules, [...mails])), asked: 0 };
  const states = await Promise.all(boxes.map((b) => io.state(b.box.key).catch(() => null)));
  states.forEach((s) => s?.email && mails.add(s.email));
  for (let i = 0; i < boxes.length && !t.tired(); i++) out.kept += await one(boxes[i], states[i], t, mails, () => { out.on++; });
  return out;
}

/** one mailbox's turn */
async function one(box: Mailbox, was: BoxState | null, t: Turn, mails: Set<string>, isOn: () => void): Promise<number> {
  const { io, rules, now } = t, at = new Date(now).toISOString();
  let st: BoxState = was ? { ...was } : { key: box.box.key, kind: box.box.kind, email: "", mark: 0, back: 0, start: 0, kept: 0, at, asked: "" }, kept = 0;
  /* (switched off and on again: it's all gone through again) */
  const tag = (id: string) => goneTag(`${st.email}|${st.since || ""}`, id);
  const gone = async (ids: string[]) => { const tags = new Map(ids.map((id) => [tag(id), id])), got = await io.gone([...tags.keys()]); return new Set([...got].map((x) => tags.get(x)!)); };
  /** the emails of a stretch of time. true: all of them */
  const through = async (from: number, to: number, max: number, old: boolean): Promise<boolean> => {
    const got = await box.heads(from, to, gone, max);
    let more = got.more;
    for (const h of got.heads) {
      if (t.tired()) return false;
      try { if (await take(box, h, st, t, old)) { kept++; st.kept++; } } catch (e) {
        /* the mailbox itself: later. This one email: it's tried a few times, and the others go on */
        if (["again", "gone", "scope", "busy"].includes(boxErr(e)?.what || "")) throw e;
        const k = tag(h.id), n = (st.stuck?.[k] || 0) + 1;
        console.error("mail in: one email", n, e instanceof Error ? e.message : e);
        st.stuck = { ...st.stuck, [k]: n };
        if (n < 5) { more = true; continue; }
        delete st.stuck[k];
      }
      await io.went([tag(h.id)]);
    }
    return !more;
  };
  try {
    /* whose it is: the first time, and once an hour (it can be connected again with another address) */
    if (!st.email || now - Date.parse(st.asked || "0") > HOUR) {
      const email = await box.me();
      if (!email) throw new BoxError("down", 0);
      if (email !== st.email) st = { key: box.box.key, kind: box.box.kind, email, mark: 0, back: 0, start: 0, kept: 0, at, asked: at };
      st.asked = at; mails.add(email);
    }
    const since = rules.on[st.email];
    if (since) {
      isOn();
      /* switched on (or on again): from an hour ago on, and then the two weeks before that */
      if (st.since !== since || !st.mark) { st.since = since; st.mark = now - HOUR; st.back = now - HOUR; st.start = Math.min(now, Date.parse(since) || now) - BACK; }
      if (await through(st.mark - 10 * 60_000, now, 30, false)) st.mark = now;
      while (!t.tired() && st.back > st.start) { if (!(await through(st.back - STEP, st.back, 25, true))) break; st.back -= STEP; }
      /* opened there: read here */
      if (!t.tired()) {
        const mine = await io.fresh(st.email);
        if (mine.length) {
          const still = await box.unread(Math.min(...mine.map((r) => Date.parse(r.data.mail.at) || now)) - HOUR);
          for (const r of mine) if (!still.has(r.data.mail.pid!)) await io.save(r as any, { ...r.data, unread: false } as any);
        }
      }
    }
    delete st.err; delete st.bad; delete st.told;
  } catch (e) {
    if (!boxErr(e)) console.error("mail in", box.box.key, e);
    st.err = boxWords(e); st.bad ||= at;
    /* it needs one of us: said once a day in the Inbox. One that only doesn't answer: after two hours of that */
    const his = ["again", "gone", "scope"].includes(boxErr(e)?.what || ""), day = at.slice(0, 10);
    if (st.email && rules.on[st.email] && st.told !== day && (his || now - Date.parse(st.bad) > 2 * HOUR)) {
      st.told = day;
      const owners = (await t.data().catch(() => null))?.team.filter((m) => m.role === "owner" && m.status !== "off").map((m) => m.key) || [];
      if (owners.length) await io.line(`mailoff.${box.box.key.toLowerCase()}.${day}`, { id: `mailoff.${box.box.key.toLowerCase()}.${day}`, text: `Email: ${st.email} isn’t coming in. ${st.err}`, when: "Just now", kind: "field", unread: true, for: owners }).catch(() => false);
    }
  }
  /* written down when something changed, and every ten minutes how far it is (it's asked from ten minutes before that) */
  const same = (s: BoxState | null) => s && JSON.stringify({ ...s, mark: 0, at: "", asked: "" });
  if (same(was) !== same(st) || st.mark - (was?.mark || 0) > 10 * 60_000 || st.asked !== was?.asked) { st.at = at; await io.keep(st).catch((e) => console.error("mail in: not written down", e)); }
  return kept;
}

/** one email: whether it comes in, its job, who it's for, its files. true: it's here now */
async function take(box: Mailbox, h: Head, st: BoxState, t: Turn, old: boolean): Promise<boolean> {
  const { io, rules, now } = t;
  if (h.ours || !h.from.email) return false;
  const D = await t.data(), id = mailId(h), at = new Date(h.at).toISOString(), c = h.c ? goneTag(st.email, h.c).slice(3) : undefined;
  const talk = await io.talk({ th: threadOf(h), ids: h.refs.map((mid) => mailId({ mid, id: "" })), c });
  if (talk.some((r) => r.id === id)) return false;
  const said = talk.map((r) => ({ jobId: r.data.jobId, out: r.data.mail.out })), first = decideMail(D, h, { words: h.snippet, talk: said });
  /* (only between us: a paper that was sent on, its files have to be seen first) */
  if (!first.keep && !(first.why === "us" && /^\s*(fwd?|fw)\s*:/i.test(h.subject))) return false;
  if (await io.notice(id)) return false;
  const whole = await box.whole(h), words = wordsOfMail({ text: whole.text, html: whole.html, subject: h.subject, name: h.from.name }), atts = whole.atts.filter(isFile).slice(0, 15);
  const v = decideMail(D, h, { words, names: atts.map((a) => a.name), talk: said });
  if (!v.keep) return false;

  /* the job: the one its conversation is on (someone put it there, or it was said), else what it says itself */
  const before = [...talk].sort((a, b) => Date.parse(a.data.mail.at) - Date.parse(b.data.mail.at)), on = [...before].reverse().find((r) => r.data.jobId && D.jobs[r.data.jobId] && r.data.mail.how === "hand") || [...before].reverse().find((r) => r.data.jobId && D.jobs[r.data.jobId]);
  const job = on?.data.jobId || v.guess.job, how: KeptMail["how"] = on ? "thread" : v.guess.how;
  const from = whoMail(D, h.from.email), key = v.echo ? rules.whose[low(h.from.email)] || from.key || (low(h.from.email) === st.email ? rules.whose[st.email] : undefined) : from.key;
  const name = v.echo && key ? [D.team.find((m) => m.key === key)?.first, D.team.find((m) => m.key === key)?.last].filter(Boolean).join(" ") || nameFor(D, h.from) : nameFor(D, h.from);

  /* what it's about: a bill stays with the few who see bills, and so does the rest of its conversation */
  let topic: WaTopic | null = talk.some((r) => r.data.mail.topic === "money") ? "money" : mailTopic({ subject: h.subject, words, store: from.store });
  if (!topic) {
    const lines = before.slice(-4).map((r) => `${r.data.mail.echo ? "Office" : "They"}: ${r.data.mail.body.replace(/\s+/g, " ").slice(0, 240)}`);
    const said1 = t.asked++ < 8 ? await soon(io.ask(sortPrompt({ email: true, words: `${bareSubject(h.subject)}\n${words}`, who: [v.echo ? "someone from our own office" : name, !v.echo && from.part].filter(Boolean).join(", "), before: lines, job: job ? D.jobs[job]?.name : undefined })), 6000, null) : null;
    topic = (said1 && readSort(said1)) || guessTopic(`${h.subject} ${words}`) || "job";
    if (topic === "unsure") topic = "job";
  }
  const to = mailFor(D, h, st.email, rules.whose), g = whoGets(topic, { team: D.team, rules: rules.who, from: v.echo ? undefined : key, fromRole: from.role, pay: rules.pay });
  /* the same few for the whole conversation (a bill, or one that was kept to the owners), and whoever of us answers in it */
  const few = talk.flatMap((r) => r.data.for || []), only = topic === "money" || few.length ? Array.from(new Set([...(topic === "money" ? g?.for || [] : []), ...few, ...(v.echo && key ? [key] : [])])) : undefined, whose = v.echo ? undefined : only ? (to && only.includes(to) ? to : g?.to) : to || g?.to;

  /* its files, kept first: whatever stops this half way, it goes on from there the next minute */
  const files: WaFile[] = [], big: string[] = [], mark = (i: number) => `mf:${id.slice(5)}.${i}`, kept = atts.length ? await io.gone(atts.map((_, i) => mark(i))) : new Set<string>();
  for (let i = 0; i < atts.length; i++) {
    const a = atts[i];
    if (a.size > BIG) { big.push(a.name || "A file"); continue; }
    const type = /octet-stream|^$/.test(a.type) ? ({ pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv" } as Record<string, string>)[/\.([a-z0-9]+)$/i.exec(a.name)?.[1]?.toLowerCase() || ""] || a.type || "application/octet-stream" : a.type;
    const path = `mail/${id.slice(5)}/${i}.${extOf(type, a.name)}`;
    let size = a.size;
    if (!kept.has(mark(i))) {
      /* a big one that stopped the server twice (its memory, its half a minute) isn't asked for again: it's in the mailbox */
      if (a.size > HEAVY && !(await io.once(`${mark(i)}.1`)) && !(await io.once(`${mark(i)}.2`))) { big.push(a.name || "A file"); continue; }
      const f = await box.file(h, a);
      if (f.body instanceof Uint8Array) { if (!f.body.length) continue; size = f.body.length; }
      await io.put(path, f.body, type, f.len);
      await io.went([mark(i)]);
    }
    files.push({ i, path, type, size, ...(a.name ? { name: a.name } : {}) });
  }
  const short = shortOf(words), all = short.more ? `mail/${id.slice(5)}/all.txt` : undefined;
  if (all) await io.put(all, new TextEncoder().encode(words.slice(0, 200_000)), "text/plain; charset=utf-8", 0);

  const names = (l: Head["to"]) => l.slice(0, 12).map((p) => { const n = whoMail(D, p.email).name || p.name; return { email: p.email, ...(n ? { name: n } : {}) }; });
  const mail: MailRow["data"]["mail"] = {
    from: h.from.email, ...(name ? { name } : {}), to: names(h.to), ...(h.cc.length ? { cc: names(h.cc) } : {}), subject: h.subject.slice(0, 200), body: short.body, ...(all ? { all } : {}),
    at, ...(h.mid ? { mid: h.mid } : {}), ...(h.refs.length ? { refs: h.refs } : {}), th: talk[0]?.data.mail.th || threadOf(h), ...(c ? { c } : {}), box: st.email, pid: h.id,
    ...(v.echo ? { echo: true, ...(key ? { by: key } : {}) } : {}), ...(v.us ? { us: true } : {}), ...(files.length ? { files } : {}), ...(big.length ? { big } : {}),
    topic, ...(whose ? { whose } : {}), ...(job && how ? { how } : {}), ...(from.store ? { store: from.store } : {}),
  };
  const row = {
    id, ...(job ? { jobId: job } : {}), text: `${name}: ${bareSubject(h.subject) || filesWord(files) || "An email"}`.slice(0, 240), when: dayOf(h.at), kind: topic === "money" ? "money" : "field",
    unread: !v.echo && !old && h.unread !== false && now - h.at < 36 * HOUR, ...(only ? { for: only } : {}), ...(key ? { by: key } : {}), mail,
  };
  if (!(await io.line(id, row))) return false;
  const who = v.echo ? D.team.find((m) => m.key === key)?.first || "Us" : name;
  if (job && !only) await filesIn(io, row, job, who, old);

  /* it says which job, and the ones before it in the conversation didn't: they're on it too. We answered: what they wrote before is read */
  for (const r of before) {
    const read = v.echo && !!r.data.unread && !r.data.mail.echo, place = !!job && !r.data.jobId && !r.data.mail.out;
    if (!read && !place) continue;
    const data = { ...r.data, ...(read ? { unread: false } : {}), ...(place ? { jobId: job, mail: { ...r.data.mail, how: "thread" as const } } : {}) };
    if (await io.save(r as any, data as any) && place && !r.data.for?.length) await filesIn(io, { id: r.id, mail: data.mail }, job!, r.data.mail.name || "Someone", old);
  }
  return true;
}

/** what came with it, in the job's files: the tile paperwork as paperwork, plans as plans, photos with the photos. Not one that's there
 *  already (the same paper in every answer) */
export async function filesIn(io: Pick<MailIo, "filesOf" | "add" | "note" | "once">, n: { id: string; mail: KeptMail }, jobId: string, who: string, quiet?: boolean): Promise<number> {
  if (!n.mail.files?.length || !filesGoIn(n.mail)) return 0;
  const day = dayOf(n.mail.at), have = await io.filesOf(jobId);
  const recs = n.mail.files.map((f) => mailFile(n, f, { jobId, day, who })).filter((r) => !have.some((x) => x.id !== r.id && x.name === r.name && x.size === r.size));
  if (!recs.length) return 0;
  await io.add("files", recs.map((r) => ({ id: r.id, data: r })));
  if (!quiet && (await io.once(`mailnote:${n.id}`))) await io.note(jobId, { date: day, who: n.mail.by || "system", kind: recs.some((r) => r.kind === "paperwork") ? "material" : "field", title: `${filesWord(recs)} · ${who} by email` }).catch(() => undefined);
  return recs.length;
}

/* ---------------- the page in Settings ---------------- */
export type BoxNow = { key: string; kind: BoxKind; word: string; email: string; ok: boolean; why?: string; /** came in since it was switched on */ kept: number; /** still going through the two weeks before */ behind?: boolean };
/** the mailboxes that are connected, asked right now */
export async function boxesStatus(given?: MailIo): Promise<BoxNow[]> {
  const io = given || (await real());
  return Promise.all(io.boxes().map(async (b): Promise<BoxNow> => {
    const st = await io.state(b.box.key).catch(() => null), at = { key: b.box.key, kind: b.box.kind, word: kindWord(b.box.kind), kept: st?.kept || 0, ...(st?.since && st.back > st.start ? { behind: true } : {}) };
    try { const email = await b.me(); return { ...at, email, ok: !!email, ...(st?.email && st.email !== email ? { kept: 0 } : {}), ...(st?.err && st.email === email && st.since ? { why: st.err } : {}) }; } catch (e) { return { ...at, email: st?.email || "", ok: false, why: boxWords(e) }; }
  }));
}
