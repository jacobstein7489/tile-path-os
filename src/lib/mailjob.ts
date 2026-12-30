/* (Dec 30, Jacob: "are we going to connect all emails? So, for example, quantity sheets… nothing should be lost… everything should be in
 * one place") Which emails come into Tile OS, whose they are and which job they're about. No mailbox, no store and no database here: the
 * server reads the mailboxes (lib/mailin.server) and the app shows them, and both decide the same way. Tested on its own (checks/mail).
 *   - Only emails about jobs. Someone we know wrote it or got it (a job's own people, a client's, a designer, a store, an installer), or
 *     it names one of our jobs outright (its number and its street). Everything else is never kept: newsletters, automatic mail, private
 *     mail, and what we write only to each other.
 *   - Which job: the conversation it's in; the job it names (a PO's number too); the only open job they're on. None of these: it waits
 *     in the Inbox with the ones it may be, one tap.
 *   - Its own words: without what it answers under it, and without the signature. */
import { extOf, jobsSaid, type WaData, type WaFile } from "./wajob";
import { guessTopic, type WaTopic } from "./wasort";

export type MailPerson = { email: string; name?: string };
/** an email as it's kept (a notice's "mail"): one row for each, however many of our mailboxes it came to */
export type KeptMail = {
  from: string; name?: string; to?: MailPerson[]; cc?: MailPerson[];
  subject: string; /** its own words, the first of them */ body: string; /** there's more of it: where the whole email is kept */ all?: string;
  at: string; /** its Message-ID */ mid?: string; /** the ones it answers, the first of the conversation first */ refs?: string[]; /** the conversation, the same in every mailbox */ th: string;
  /** the mailbox it came in at, and that mailbox's own id for it */ box?: string; pid?: string;
  /** one of ours wrote it, and who */ echo?: boolean; by?: string; /** only between us (a paper sent on): the contractor never got it */ us?: boolean;
  files?: WaFile[]; /** too big to bring in: their names */ big?: string[];
  topic?: WaTopic; whose?: string; how?: "thread" | "said" | "only" | "hand"; /** a tile store's */ store?: string;
  /** someone said it's not about a job: it's only in their mailbox, and the rest of the conversation isn't brought in */ out?: boolean;
  /** written here: on its way, or why it didn't go */ state?: "sending" | "failed"; why?: string; /** …and the files that go with it, by their ids */ atts?: string[];
  /** the to-dos made from it */ made?: string[];
};
export type MailHead = {
  /** the mailbox's own id for it */ id: string; mid: string; refs: string[];
  from: MailPerson; to: MailPerson[]; cc: MailPerson[]; subject: string; at: number; /** the first words of it */ snippet?: string;
  /** a newsletter, an automatic email */ machine?: boolean; /** it went out from Tile OS: the id it has here ("1": a PO, an invoice) */ ours?: string; unread?: boolean;
};
export type MailAtt = { id: string; name: string; type: string; size: number; /** it's shown inside the email */ inline?: boolean; /** (a small one comes with the email) */ data?: string };

type Reach = { kind?: string; value?: string };
type Someone = { name?: string; email?: string; more?: Reach[] };
export type MailData = {
  jobs: Record<string, { id: string; name: string; address?: string; stage?: string; clientId?: string; crew?: string; designerId?: string; tileStore?: string; contacts?: Someone[] }>;
  clients: Record<string, { id?: string; name?: string; email?: string; more?: Reach[]; contacts?: Someone[]; billMail?: { to?: string; cc?: string[] } }>;
  team: { key: string; first?: string; last?: string; role?: string; status?: string; email?: string; more?: Reach[]; clientId?: string }[];
  designers?: { id: string; name?: string; contact?: string; email?: string; more?: Reach[]; clients?: string[] }[];
  suppliers?: { name: string; contact?: string; email?: string; more?: Reach[]; kinds?: string[]; supplies?: string }[];
  /** orders, ours and the installers': for the number in a subject, and the jobs a store has something on */
  pos?: { id: string; jobId?: string; supplier?: string }[];
  /** the addresses emails go out from (Settings, Email) and the mailboxes that are connected: ours too */ own?: string[];
  /** whoever wrote about a job before, by address: his name and those jobs. He's known from then on, saved as a contact or not */ met?: Record<string, { name?: string; jobs: string[] }>;
};

/* ---------------- people ---------------- */
export const low = (e?: string) => String(e || "").trim().toLowerCase();
export const domainOf = (e?: string) => low(e).split("@")[1] || "";
/** anybody can have an address here: it says nothing about which company they're with */
const PUBLIC = /^(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|aol|aim|icloud|me|mac|comcast|verizon|optonline|optimum|att|sbcglobal|bellsouth|earthlink|juno|netzero|cox|charter|spectrum|proton|protonmail|pm|zoho|gmx|mail|fastmail|hey)\.(com|net|me|ch|us|co|org)$/;
export const isPublic = (domain: string) => !domain || PUBLIC.test(domain);
const mails = (x?: Someone & { billMail?: { to?: string; cc?: string[] } }) => [x?.email, ...(x?.more || []).filter((r) => r.kind === "email").map((r) => r.value), x?.billMail?.to, ...(x?.billMail?.cc || [])].flatMap((v) => String(v || "").split(/[,;\s]+/)).map(low).filter((v) => v.includes("@"));
const DONE = ["complete", "lost"];
const sellsTile = (x: { kinds?: string[]; supplies?: string; name?: string }) => (x.kinds?.length ? x.kinds.includes("tile") : /\btiles?\b/i.test(`${x.supplies || ""} ${x.name || ""}`));

export type Who = {
  name?: string; /** one of ours, or an installer: their key */ key?: string; role?: string;
  as: "ours" | "crew" | "client" | "designer" | "store" | ""; /** a tile store: its name */ store?: string; /** what they are on a job, in a word */ part?: string;
  /** known by the very address (not only by the company it's from) */ exact?: boolean; /** the open jobs they're on */ jobs: string[];
};
/** who an address is */
export function whoMail(d: MailData, address?: string): Who {
  const e = low(address), dom = domainOf(e);
  if (!e) return { as: "", jobs: [] };
  const open = Object.values(d.jobs).filter((j) => !DONE.includes(j.stage || ""));
  const m = d.team.find((x) => mails(x).includes(e));
  if (m && m.role !== "client") {
    const name = [m.first, m.last].filter(Boolean).join(" ") || undefined;
    return m.role === "crew" ? { name, key: m.key, role: m.role, as: "crew", part: "Installer", exact: true, jobs: open.filter((j) => j.crew === m.key).map((j) => j.id) } : { name, key: m.key, role: m.role, as: "ours", exact: true, jobs: [] };
  }
  if ((d.own || []).map(low).includes(e)) return { as: "ours", exact: true, jobs: [] };
  const all = (same: (list: string[]) => boolean, exact: boolean): Who | undefined => {
    const on = new Set<string>();
    let name: string | undefined, part: string | undefined;
    for (const j of open) for (const c of j.contacts || []) if (same(mails(c))) { on.add(j.id); if (exact) name ||= c.name; part ||= (c as { role?: string }).role; }
    let client = false;
    for (const [id, c] of Object.entries(d.clients)) {
      const k = (c.contacts || []).find((x) => same(mails(x)));
      if (!k && !same(mails(c))) continue;
      client = true;
      if (exact) name ||= k?.name || c.name;
      /* named on some of its jobs already: those are theirs. Else all of this client's */
      if (!on.size || !exact) open.filter((j) => j.clientId === (c.id || id)).forEach((j) => on.add(j.id));
    }
    if (m?.role === "client") { client = true; open.filter((j) => j.clientId === m.clientId).forEach((j) => on.add(j.id)); }
    if (on.size || client) return { name, as: "client", part: part || "Contractor", exact, jobs: [...on] };
    const g = (d.designers || []).find((x) => same(mails(x)));
    if (g) return { name: exact ? (/^(lead |project )?designer$/i.test(g.contact || "") ? g.name : g.contact || g.name) : undefined, as: "designer", part: "Designer", exact, jobs: open.filter((j) => (j.designerId ? j.designerId === g.id : (g.clients || []).includes(j.clientId || ""))).map((j) => j.id) };
    const s = (d.suppliers || []).find((x) => same(mails(x)));
    if (s) {
      const its = new Set((d.pos || []).filter((p) => p.supplier === s.name && p.jobId).map((p) => p.jobId!));
      return { name: exact ? s.contact || s.name : undefined, as: "store", part: s.name, ...(sellsTile(s) ? { store: s.name } : {}), exact, jobs: open.filter((j) => j.tileStore === s.name || its.has(j.id)).map((j) => j.id) };
    }
    return undefined;
  };
  const by = all((l) => l.includes(e), true);
  if (by) return by;
  const met = d.met?.[e];
  if (met) return { name: met.name, as: "client", exact: true, jobs: open.filter((j) => met.jobs.includes(j.id)).map((j) => j.id) };
  if (isPublic(dom)) return { as: "", jobs: [] };
  if ([...(d.own || []), ...d.team.filter((x) => x.role !== "crew" && x.role !== "client").flatMap(mails)].map(domainOf).includes(dom)) return { as: "ours", jobs: [] };
  /* someone new at a company we know */
  return all((l) => l.some((x) => domainOf(x) === dom), false) || { as: "", jobs: [] };
}
/** "Builder, Sam" the way anyone says it; an address isn't a name */
export function cleanName(name?: string): string {
  const n = String(name || "").replace(/^["'\s]+|["'\s]+$/g, "").replace(/\s+/g, " ").trim();
  if (!n || n.includes("@")) return "";
  const m = /^([\p{L}'’-]+), ([\p{L}'’.-]+(?: [\p{L}.]+)?)$/u.exec(n);
  return (m ? `${m[2]} ${m[1]}` : n).slice(0, 80);
}
/** a name for whoever wrote it: ours for them, the one on the email, else the front of the address */
export const nameFor = (d: MailData, p: MailPerson): string => whoMail(d, p.email).name || cleanName(p.name) || low(p.email).split("@")[0];
/** what someone is called on a button: a person by his first name, a company or a shared mailbox by its whole name */
const FIRM = /\b(llc|inc|corp|co|company|group|homes?|house|builders?|building|construction|contracting|contractors?|designs?|studio|interiors?|architects?|architecture|tiles?|stone|marble|supply|supplies|floors?|flooring|office|orders?|billing|invoices?|accounts?|accounting|sales|support|team|services?|properties|management|realty|developments?|developers?)\b/i;
export const callName = (p: MailPerson): string => { const n = cleanName(p.name) || low(p.email).split("@")[0]; return !cleanName(p.name) || FIRM.test(n) || /[&\d@]/.test(n) ? n : n.split(/\s+/)[0]; };
/** nobody wrote it: a system did */
export const isRobot = (address: string) => /^(no-?reply|do-?not-?reply|donotreply|notifications?|notify|mailer-daemon|postmaster|bounces?|newsletters?|marketing|mailer|automated|auto-?confirm)([+._-].*)?$/.test(low(address).split("@")[0]) || /(^|[._-])no-?reply([._-]|$)/.test(low(address).split("@")[0]);

/* ---------------- which job ---------------- */
const COMMON = new Set("street st avenue ave av place pl road rd court ct lane ln drive dr boulevard blvd terrace ter way circle cir highway hwy unit apt apartment floor fl lot house home building bldg phase the and new job project north south east west nj ny pa".split(" "));
const wordsIn = (t: string) => String(t || "").toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(Boolean);
/** named outright: its number and right after it a word of its street or its name ("617 Lark", "1200 N. Quarry Rd"). For someone we
 *  don't know, only this counts: a word that happens to be in an email is nothing */
export function jobsOutright(d: MailData, text: string): string[] {
  const t = wordsIn(text), out: string[] = [];
  for (const j of Object.values(d.jobs)) {
    if (DONE.includes(j.stage || "")) continue;
    const hit = [j.name, (j.address || "").split(",")[0]].some((from) => {
      const w = wordsIn(from), i = w.findIndex((x) => /^\d+[a-z]?$/.test(x)), street = i < 0 ? "" : w.slice(i + 1).find((x) => !COMMON.has(x) && x.length >= 3 && !/^\d+$/.test(x));
      return !!street && t.some((x, k) => x === w[i] && (t[k + 1] === street || t[k + 2] === street));
    });
    if (hit) out.push(j.id);
  }
  return out;
}
/** the job of an order whose number is in it ("PO-1041", "PO 1041") */
export function jobOfPO(d: MailData, text: string): string | undefined {
  const nums = Array.from(String(text || "").matchAll(/\bP\.?O\.?\s*(?:#|no\.?|number)?\s*[-:#]?\s*(\d{3,6})\b/gi)).map((m) => m[1]);
  const on = new Set((d.pos || []).filter((p) => p.jobId && d.jobs[p.jobId] && nums.includes(String(p.id).replace(/^\D+/, ""))).map((p) => p.jobId!));
  return on.size === 1 ? [...on][0] : undefined;
}
/** words that are in every other email: none of them says which job */
const PLAIN = new Set("tile tiles floor floors wall walls bath baths bathroom bathrooms master kitchen powder basement shower laundry hall order orders quote sheet sheets invoice estimate update plans photos revised final water home house park hill lake river main school church office building phase unit suite center spring forest beach garden green white black gray grey blue brown red beige gold silver stone marble glass wood metal new old big small first second third day week today tomorrow monday tuesday wednesday thursday friday sunday".split(" "));
/** the word a job is called by ("Quantities for Lark"), when no other open job is: only from someone we know, only in a subject or a file's name */
function jobByWord(d: MailData, text: string, only?: string[]): string | undefined {
  const t = new Set(wordsIn(text)), open = Object.values(d.jobs).filter((j) => !DONE.includes(j.stage || "")), on = new Map<string, Set<string>>();
  for (const j of open) for (const from of [j.name, (j.address || "").split(",")[0]]) {
    const w = wordsIn(from).find((x) => !/\d/.test(x) && !COMMON.has(x));
    if (w && w.length >= 4 && !PLAIN.has(w)) (on.get(w) || on.set(w, new Set()).get(w)!).add(j.id);
  }
  const hit = new Set([...on].filter(([w, ids]) => ids.size === 1 && t.has(w)).map(([, ids]) => [...ids][0]));
  const job = hit.size === 1 ? [...hit][0] : undefined;
  return job && (!only || only.includes(job)) ? job : undefined;
}
export type MailGuess = { job?: string; how?: "said" | "only"; /** it names a job (or a few that fit the same) */ named?: boolean; among: string[] };
/** which job an email is about, by its words and by who's on it */
export function guessMail(d: MailData, m: { subject: string; words: string; names?: string[]; people: Who[] }): MailGuess {
  const theirs = Array.from(new Set(m.people.flatMap((p) => p.jobs))), known = m.people.some((p) => p.as && p.as !== "ours");
  const top = [m.subject, ...(m.names || [])].join(" \n "), all = `${top}\n${m.words.slice(0, 1500)}`;
  /* (someone else's PO can have the same number: only from someone we know) */
  const po = known ? jobOfPO(d, all) : undefined;
  if (po) return { job: po, how: "said", named: true, among: [po] };
  /* the subject and the files' names say it better than the words do */
  for (const text of [top, all]) {
    const out = jobsOutright(d, text);
    if (out.length === 1) return { job: out[0], how: "said", named: true, among: out };
    if (out.length > 1) { const his = out.filter((id) => theirs.includes(id)); return his.length === 1 ? { job: his[0], how: "said", named: true, among: out } : { named: true, among: out }; }
    if (!known) continue;
    /* (a subject says it in a word; a whole email has every word in it, and a store is on more jobs than we know of) */
    const said = jobsSaid(d as unknown as WaData, text, text === top ? m.people.filter((p) => p.as !== "store").flatMap((p) => p.jobs) : []);
    if (said.length === 1) return { job: said[0], how: "said", named: true, among: said };
    if (said.length > 1) return { named: true, among: said };
    const word = jobByWord(d, text, text === top ? undefined : theirs);
    if (word) return { job: word, how: "said", named: true, among: [word] };
  }
  /* he's only on one open job: that one. Not a store: its tile is on more jobs than we know of */
  return theirs.length === 1 && m.people.some((p) => p.jobs.length && p.as !== "store") ? { job: theirs[0], how: "only", among: theirs } : { among: theirs };
}

/* ---------------- does it come in ---------------- */
export type Verdict = { keep: false; why: "machine" | "us" | "stranger" | "ours" | "out" } | { keep: true; guess: MailGuess; people: Who[]; /** ours wrote it */ echo: boolean; us?: boolean };
const FWD = /^\s*(fwd?|fw)\s*:/i;
/** talk: the emails of the same conversation that are here already */
export function decideMail(d: MailData, h: Pick<MailHead, "from" | "to" | "cc" | "subject" | "machine" | "ours">, o: { words?: string; names?: string[]; talk?: { jobId?: string; out?: boolean }[] } = {}): Verdict {
  if (h.ours) return { keep: false, why: "ours" };
  if (o.talk?.some((x) => x.out)) return { keep: false, why: "out" };
  const from = whoMail(d, h.from.email), rest = [...h.to, ...h.cc].map((p) => whoMail(d, p.email)), others = rest.filter((w) => w.as !== "ours");
  const echo = from.as === "ours", outside = echo ? others : [from, ...others], people = outside.filter((w) => w.as);
  const guess = guessMail(d, { subject: h.subject, words: o.words || "", names: o.names, people });
  if (echo && !outside.length) {
    /* only between us: a paper that was sent on and names its job, nothing else */
    const paper = FWD.test(h.subject) && !!o.names?.length && guess.how === "said";
    return paper ? { keep: true, guess, people: [from], echo, us: true } : { keep: false, why: "us" };
  }
  const talking = !!o.talk?.length, known = echo ? people.length > 0 : !!from.as;
  /* a system wrote it: only from a company we know, about a job it names ("your order for 617 Lark Ridge is on its way") */
  if (!echo && (h.machine || isRobot(h.from.email)) && !talking && !(from.as && (guess.named || (from.exact && !isRobot(h.from.email))))) return { keep: false, why: "machine" };
  if (known || talking || guess.named) return { keep: true, guess, people, echo };
  return { keep: false, why: "stranger" };
}

/** the conversation it's in: the same in every mailbox, whoever answered */
export const threadOf = (h: Pick<MailHead, "mid" | "refs" | "id">) => hashOf(h.refs[0] || h.mid || h.id);
export const mailId = (h: Pick<MailHead, "mid" | "id">) => `mail.${hashOf(h.mid || h.id)}`;
/** a short name for a long one, the same every time */
export function hashOf(t: string): string {
  let a = 0xdeadbeef ^ t.length, b = 0x41c6ce57 ^ t.length;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`;
}

/* ---------------- what it's about, and who it's for ---------------- */
/** by its own words: a bill, a price, or the job. A tile store's paper with prices on it is still the tile paperwork: only what's owed is
 *  a bill. null: it can't be told by the words alone */
export function mailTopic(m: { subject: string; words: string; store?: string }): WaTopic | null {
  if (m.store) return /\b(statement|past due|overdue|remittance|balance due|payment (due|received|reminder)|credit card)\b/i.test(`${m.subject} ${m.words.slice(0, 400)}`) ? "money" : "job";
  const top = guessTopic(m.subject);
  if (top) return top;
  const w = m.words.slice(0, 700);
  return !w.trim() ? "job" : guessTopic(w);
}
/** the one of us it was written to: the first of ours in To, then in Cc; else whose mailbox it came in at */
export function mailFor(d: MailData, h: Pick<MailHead, "to" | "cc">, box?: string, boxes: Record<string, string> = {}): string | undefined {
  const ours = (p: MailPerson) => { const w = whoMail(d, p.email); return boxes[low(p.email)] || (w.as === "ours" ? w.key : undefined); };
  return h.to.map(ours).find(Boolean) || h.cc.map(ours).find(Boolean) || (box ? boxes[low(box)] || ours({ email: box }) : undefined);
}

/* ---------------- its words ---------------- */
const ENT: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "-", mdash: "-", hellip: "...", bull: "•", middot: "·", frac12: "½", frac14: "¼", frac34: "¾", times: "×", deg: "°", copy: "©", reg: "®", trade: "™" };
const decode = (t: string) => t.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, k: string) => {
  const key = k.toLowerCase();
  if (ENT[key] !== undefined) return ENT[key];
  if (key[0] !== "#") return m;
  const n = key[1] === "x" ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
});
/** an email written as a page, in plain words: without the earlier emails under it */
export function pageWords(html: string): string {
  let t = String(html || "").slice(0, 600_000).replace(/<!--[\s\S]*?-->/g, "").replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, "");
  /* what it answers: Gmail's, Apple's and Outlook's own marks for it */
  const cut = [/<div[^>]+class="?[^">]*gmail_quote(?!_attribution)/i, /<blockquote[^>]+type="?cite/i, /<div[^>]+id="?(?:divRplyFwdMsg|appendonsend|x_divRplyFwdMsg)/i, /<div[^>]+class="?[^">]*yahoo_quoted/i].map((r) => t.search(r)).filter((i) => i > 0);
  /* (sent on: what's in there is what it's about) */
  if (cut.length && !/forwarded message|begin forwarded/i.test(t.slice(Math.min(...cut), Math.min(...cut) + 1500))) t = t.slice(0, Math.min(...cut));
  t = t.replace(/\r?\n/g, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<li\b[^>]*>/gi, "\n• ").replace(/<\/t[dh]>/gi, "\t").replace(/<\/(p|div|tr|table|h[1-6]|ul|ol|li|blockquote)>/gi, "\n").replace(/<[^>]+>/g, "");
  return tidy(decode(t));
}
const tidy = (t: string) => t.replace(/[\u200b-\u200d\ufeff\u00ad]/g, "").replace(/\u00a0/g, " ").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/\t+\s*$/g, "").replace(/ *\t */g, "  ").replace(/[ ]{3,}/g, "  ").trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/, LINKY = /https?:\/\/|www\.|[\w.-]+@[\w-]+\.\w+|\b\w[\w-]+\.(?:com|net|org|us|biz|design|build)\b/i;
const BYE = /^(?:(?:many |best |kind |warm(?:est)? )?(?:thanks|regards|wishes)|thank you(?: so much| very much)?|thx|best|sincerely|cheers|respectfully|all the best|have a (?:great|good|nice|wonderful) (?:day|night|evening|weekend|one|week))(?: and regards| again| in advance)?[\s,.!-]*$/i;
/** the start of what it answers: "On Tue, Dec 29, Sam wrote:" (over a few lines too), "Original Message", Outlook's From / Sent / To */
function quoteAt(lines: string[]): { at: number; fwd: boolean } {
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].replace(/^[>\s*_]+/, "");
    if (/^-+\s*forwarded message\s*-+$/i.test(l) || /^begin forwarded message:?$/i.test(l)) return { at: i, fwd: true };
    if (/^-{2,}\s*original (?:message|appointment)\s*-{2,}$/i.test(l)) return { at: i, fwd: false };
    if (/^on\b/i.test(l) && /^on\b[\s\S]{8,320}\bwrote:$/i.test(lines.slice(i, i + 4).map((x) => x.replace(/^[>\s*_]+/, "")).join(" ").replace(/\bwrote:[\s\S]*$/i, "wrote:"))) return { at: i, fwd: false };
    if (/^from:\s*\S/i.test(l)) { const next = lines.slice(i + 1, i + 7).map((x) => x.replace(/^[>\s*_]+/, "")).join("\n"); if (/^(sent|date):/im.test(next) && /^(to|subject):/im.test(next)) return { at: i && /^_{8,}$/.test(lines[i - 1].trim()) ? i - 1 : i, fwd: false }; }
  }
  return { at: -1, fwd: false };
}
/** its own words: without the earlier emails under it, the signature and the lawyers' lines. An email that was sent on keeps what was in it */
export function ownWords(text: string, o: { subject?: string; name?: string } = {}): string {
  let lines = tidy(text).split("\n");
  /* the company's warning on top of what comes from outside */
  lines = lines.filter((l) => !/^\W*(caution|warning|external( email| sender)?|\[external\]|you don.t often get email from)\b.{0,240}$/i.test(l) || !/(outside|external|unknown sender|learn why|often get email)/i.test(l));
  const q = quoteAt(lines), on = q.fwd || FWD.test(o.subject || "");
  let under = "";
  if (q.at >= 0) {
    if (on) {
      const rest = lines.slice(q.at).map((l) => l.replace(/^>+ ?/, "")), who = rest.map((l) => /^[*_\s]*from:[*_\s]*(.+)$/i.exec(l)?.[1]).find(Boolean) || "";
      const body = rest.filter((l) => !/^[*_\s]*(from|date|sent|to|cc|subject|reply-to):/i.test(l) && !/^-+\s*forwarded message|^begin forwarded message|^_{8,}$/i.test(l.trim())).join("\n");
      const name = cleanName(who.replace(/[<[(].*$/, "").replace(/\*/g, ""));
      under = [name ? `From ${name}:` : "", ownWords(body, { name })].filter(Boolean).join("\n");
    }
    lines = lines.slice(0, q.at);
  }
  /* quoted lines left here and there */
  lines = lines.filter((l) => !/^\s*>/.test(l));
  const cut = lines.findIndex((l) => /^\s*(--|—)\s*$/.test(l) || /^\s*(sent from (my|outlook|yahoo|mail|proton)|get outlook for|sent via)\b/i.test(l) || /^\W*(confidentiality|disclaimer|privileged|notice)\b.{0,40}(notice|:)/i.test(l) || /\bthis (e-?mail|message|communication)\b.{0,90}\b(confidential|intended|privileged)\b/i.test(l));
  if (cut >= 0) lines = lines.slice(0, cut);
  const name = cleanName(o.name).toLowerCase(), first = name.split(" ")[0];
  const looksSigned = (l: string[]) => l.length > 0 && l.length <= 16 && l.every((x) => x.length < 90) && (l.length <= 3 || l.some((x) => PHONE.test(x) || LINKY.test(x)));
  /* "Thanks," and everything under it, when that's a signature */
  for (let i = lines.length - 1; i > 0; i--) if (BYE.test(lines[i].trim())) { if (looksSigned(lines.slice(i + 1).filter((x) => x.trim())) || !lines.slice(i + 1).some((x) => x.trim())) lines = lines.slice(0, i); break; }
  /* no "Thanks": their own name on a line, with a phone or a website under it */
  if (first) for (let i = lines.length - 1; i > 0; i--) { const l = lines[i].trim().toLowerCase().replace(/[,.]$/, ""); if (l === name || (l === first && i >= lines.length - 2) || (name.includes(" ") && l.startsWith(name) && l.length < name.length + 24)) { const rest = lines.slice(i).filter((x) => x.trim()); if (rest.length <= 16 && (rest.length === 1 || rest.some((x) => PHONE.test(x) || LINKY.test(x)))) lines = lines.slice(0, i); break; } }
  const own = tidy(lines.join("\n"));
  return [own, under].filter(Boolean).join("\n\n");
}
/** what it says: the page's words when there's no plain copy of them */
export const wordsOfMail = (m: { text?: string; html?: string; subject?: string; name?: string }) => {
  const plain = String(m.text || "").trim() && !/^\s*<(!doctype|html)/i.test(m.text || "") ? m.text! : "";
  return ownWords(plain || pageWords(m.html || m.text || ""), m) || (plain && m.html ? ownWords(pageWords(m.html), m) : "");
};
/** as much of it as is kept on the line; the rest is a tap away */
export const SHORT = 1400;
export function shortOf(words: string): { body: string; more: boolean } {
  if (words.length <= SHORT) return { body: words, more: false };
  const cut = words.slice(0, SHORT), at = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(". ") + 1, cut.lastIndexOf(" "));
  return { body: cut.slice(0, at > SHORT * 0.6 ? at : SHORT).trimEnd(), more: true };
}
/** a subject without the "Re: Re: Fwd:" in front */
export const bareSubject = (t: string) => String(t || "").replace(/^(\s*(re|fwd?|fw|aw|wg)\s*(\[\d+\])?\s*:)+\s*/i, "").trim();

/* ---------------- what came with it ---------------- */
/** not a file anyone sent: the logo in a signature, a calendar line, a digital signature */
export const isFile = (a: Pick<MailAtt, "name" | "type" | "size" | "inline">) => {
  const n = a.name || "";
  if (/\.(ics|p7s|p7m|vcf|asc|dat)$/i.test(n) || /^(text\/calendar|application\/(pkcs7|pgp|ms-tnef|ics))/i.test(a.type)) return false;
  if (!/^image\//i.test(a.type)) return !!n || a.size > 0;
  if (/\.(gif|svg)$/i.test(n) || /^image\/(gif|svg)/i.test(a.type)) return false;
  return a.size >= (a.inline || /^(image\d{3}|outlook-|logo|signature|icon|facebook|instagram|linkedin|twitter)/i.test(n) ? 90_000 : 12_000);
};
const PLANS = /\b(plans?|drawings?|dwg|elevations?|layouts?|blueprints?|architectur\w*|construction set|floor ?plans?|id ?set|rcp)\b|\b(a|id|i)-?\d{3}\b/i;
const PAPER = /\b(quantit\w*|qty|tiles?|specs?|specifications?|selections?|schedule|finish(es)?|room ?sheets?|paper ?work|take ?off|material list)\b/i;
/** what a file is on the job: the tile paperwork (it's read, and checked against our quantities), plans, a photo, or just a file */
export function fileKind(f: { name?: string; type: string }, o: { store?: string; subject?: string } = {}): "paperwork" | "plans" | "photo" | "other" {
  if (/^(image|video)\//i.test(f.type)) return "photo";
  const n = String(f.name || "").replace(/[_-]+/g, " ").replace(/\.\w{2,5}$/, "");
  const sheet = /pdf|sheet|excel|csv/i.test(f.type) || /\.(pdf|xlsx?|csv)$/i.test(f.name || "");
  if (PLANS.test(n) && !/\btile (layout|plan)\b/i.test(n)) return "plans";
  if (sheet && (o.store || PAPER.test(n) || PAPER.test(bareSubject(o.subject || "")))) return /\b(statement|invoice|w ?9|coi|certificate|insurance|lien|contract)\b/i.test(n) && !o.store ? "other" : "paperwork";
  return "other";
}
/** the record a job keeps for one of them: the same id whoever makes it, so it's never there twice */
export function mailFile(n: { id: string; mail: KeptMail }, f: WaFile, o: { jobId: string; day: string; who: string }) {
  /* (what we sent out ourselves isn't the store's paperwork) */
  const m = n.mail, is = fileKind(f, { store: m.store, subject: m.subject }), kind = is === "paperwork" && m.echo && !m.us ? "other" : is;
  return { id: `${n.id}.${f.i}`, jobId: o.jobId, name: f.name || `File ${o.day}.${extOf(f.type, f.path)}`, size: f.size || 0, type: f.type, kind, path: f.path, by: m.by || "", at: o.day, from: `${o.who} by email`, ...(kind === "paperwork" ? { mail: true } : {}) };
}
/** a bill's papers stay with the bill, and an estimate we sent stays with the email: a job's files are there for everyone on it */
export const filesGoIn = (m: Pick<KeptMail, "topic" | "echo" | "out">) => !m.out && m.topic !== "money" && !(m.echo && m.topic === "price");
/** "Tile sheet.pdf", "Tile sheet.pdf and 2 more" */
export const filesWord = (files: { name?: string }[]) => (!files.length ? "" : files.length === 1 ? files[0].name || "A file" : `${files[0].name || "A file"} and ${files.length - 1} more`);
/** its line in the lists: what it says, else what came with it */
export const gistOf = (m: Pick<KeptMail, "body" | "files" | "subject">) => m.body.replace(/\s+/g, " ").trim().slice(0, 200) || filesWord(m.files || []) || bareSubject(m.subject) || "An email";
