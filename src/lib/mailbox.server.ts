/* (Dec 30, Jacob: "I use Gmail. I believe estimating uses Outlook. Accounting uses Gmail") The mailboxes that were connected in Lovable
 * (Connectors: Gmail, Microsoft Outlook), read through Lovable's connector gateway: the sign-in stays with Lovable, this only asks, and it
 * only reads. Gmail's API and Microsoft Graph, each made into the same thing (MailHead, MailAtt), so nothing after this knows which one it
 * was. Connected twice (his Gmail and accounting's): Lovable names the second key with _1 at its end, the third with _2. */
import { cleanName, hashOf, low, type MailAtt, type MailHead, type MailPerson } from "./mailjob";

const GATE = "https://connector-gateway.lovable.dev";
const KINDS = {
  gmail: { env: "GOOGLE_MAIL_API_KEY", at: "google_mail", word: "Gmail" },
  outlook: { env: "MICROSOFT_OUTLOOK_API_KEY", at: "microsoft_outlook", word: "Outlook" },
} as const;
export type BoxKind = keyof typeof KINDS;
export const kindWord = (k: BoxKind) => KINDS[k].word;
export type Box = { key: string; kind: BoxKind; secret: string };
export function boxesNow(env: Record<string, string | undefined> = process.env): Box[] {
  const out: Box[] = [];
  for (const kind of Object.keys(KINDS) as BoxKind[]) for (const end of ["", ..."123456789".split("").map((n) => `_${n}`)]) {
    const key = KINDS[kind].env + end, secret = String(env[key] || "").trim();
    if (secret && !out.some((b) => b.secret === secret)) out.push({ key, kind, secret });
  }
  return out;
}

/* ---------------- asking ---------------- */
/** again: he has to sign in again in Lovable. gone: it was taken out there. scope: it isn't allowed to read email. busy: too much at
 *  once. down: something else, it's tried again in a minute */
export class BoxError extends Error {
  readonly box = true;
  constructor(public what: "again" | "gone" | "scope" | "busy" | "down", public status: number, said = "") { super(said || what); }
}
export const boxErr = (e: unknown): BoxError | null => ((e as BoxError | undefined)?.box === true ? (e as BoxError) : null);
/** said the way the page in Settings says it */
export const boxWords = (e0: unknown): string => { const e = boxErr(e0); return e ? { again: "Its sign-in ran out. Connect it again in Lovable", gone: "It isn’t connected in Lovable anymore", scope: "It isn’t allowed to read email. In Lovable open that connection, allow reading email and connect it again", busy: "Too many emails at once. It goes on by itself", down: `It didn’t answer (${e.status || "no connection"}). It’s tried again every minute` }[e.what] : "It didn’t answer. It’s tried again every minute"; };
type Get = (path: string, headers?: Record<string, string>, ms?: number) => Promise<Response>;
function asker(box: Box, f: typeof fetch, token: string): Get {
  return async (path, headers, ms = 12_000) => {
    const r = await f(`${GATE}/${KINDS[box.kind].at}${path}`, { headers: { Authorization: `Bearer ${token}`, "X-Connection-Api-Key": box.secret, Accept: "application/json", ...headers }, redirect: "manual", signal: AbortSignal.timeout(ms) }).catch((e) => { throw new BoxError("down", 0, String((e as Error)?.message || e)); });
    if (r.ok) return r;
    const raw = (await r.text().catch(() => "")).slice(0, 600);
    let type = "";
    try { const j = JSON.parse(raw); type = String(j?.type || j?.error?.type || j?.error?.status || j?.error?.code || ""); } catch { /* not JSON */ }
    /* (what it says is for the log: never a word of an email) */
    console.error("mailbox", box.key, r.status, path.split("?")[0].replace(/\/[\w=-]{12,}/g, "/…"), type || raw.replace(/\s+/g, " ").slice(0, 160));
    if (/unknown_connection|connection_not_found/i.test(type + raw)) throw new BoxError("gone", r.status);
    if (/scope|insufficient|accessdenied|permission/i.test(type + raw) && [401, 403].includes(r.status)) throw new BoxError("scope", r.status);
    if (r.status === 401 || /credential_/i.test(type)) throw new BoxError("again", r.status);
    if (r.status === 429 || /rate.?limit|quota/i.test(type)) throw new BoxError("busy", r.status);
    throw new BoxError("down", r.status);
  };
}

/* ---------------- one mailbox, the same whichever it is ---------------- */
export type Whole = { text: string; html: string; atts: MailAtt[] };
export type Head = MailHead & { /** the mailbox's own conversation */ c?: string };
export type Mailbox = {
  box: Box;
  /** whose address it is */ me(): Promise<string>;
  /** the emails of a stretch of time that weren't gone through yet, the oldest first (never more than max: then more is true) */
  heads(from: number, to: number, gone: (ids: string[]) => Promise<Set<string>>, max: number): Promise<{ heads: Head[]; more: boolean }>;
  whole(h: Head): Promise<Whole>;
  /** a file. A big one comes in pieces, never all of it in the server's memory (it has 128 MB for everything it does that minute).
   *  len: its exact length, when it's known */
  file(h: Head, a: MailAtt): Promise<{ body: Uint8Array | ReadableStream<Uint8Array>; len: number }>;
  /** the ones nobody opened there yet, since then */ unread(since: number): Promise<Set<string>>;
};
export function openBox(box: Box, o: { fetch?: typeof fetch; token?: string } = {}): Mailbox {
  const get = asker(box, o.fetch || ((...a: Parameters<typeof fetch>) => fetch(...a)), o.token ?? (process.env["LOVABLE_API_KEY"] || ""));
  return box.kind === "gmail" ? gmail(box, get) : outlook(box, get);
}

/** from here on a file comes in pieces */
export const HEAVY = 4_000_000;
/** Gmail gives a file as words in a JSON answer: {"size": 9, "data": "JVBERi0x…"}. Its bytes, made as it comes in */
export function dataOut(): TransformStream<Uint8Array, Uint8Array> {
  const dec = new TextDecoder("latin1");
  let head = "", on = false, over = false, left = "";
  const send = (c: TransformStreamDefaultController<Uint8Array>, t: string) => { if (t) c.enqueue(new Uint8Array(Buffer.from(t, "base64url"))); };
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, c) {
      if (over) return;
      let t = dec.decode(chunk, { stream: true });
      if (!on) {
        head += t;
        const m = /"data"\s*:\s*"/.exec(head);
        if (!m) return;
        on = true; t = head.slice(m.index + m[0].length); head = "";
      }
      left += t;
      const end = left.indexOf('"');
      if (end >= 0) { over = true; send(c, left.slice(0, end).replace(/(\\u003d|=|\s)+$/i, "")); left = ""; return; }
      /* whole fours, and never the very end of it: it can be "=" written another way */
      const n = Math.max(0, left.length - 24), whole = n - (n % 4);
      send(c, left.slice(0, whole)); left = left.slice(whole);
    },
    flush() { if (!over) throw new Error("the file stopped half way"); },
  });
}

/* ---------------- what's on an envelope ---------------- */
/** "=?UTF-8?Q?Tile_sheet?=" in plain letters */
export const plainWords = (t: string) => String(t || "").replace(/\?=\s+=\?/g, "?==?").replace(/=\?([\w-]+)(?:\*\w+)?\?([bq])\?([^?]*)\?=/gi, (m, set: string, how: string, v: string) => {
  try {
    const bytes = /b/i.test(how) ? Buffer.from(v, "base64") : Buffer.from(v.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))), "latin1");
    return new TextDecoder(set.toLowerCase()).decode(bytes);
  } catch { return m; }
});
/** a list of people on an envelope: '"Carver, Sam" <sam@x.com>, rose@y.com' */
export function peopleIn(h?: string): MailPerson[] {
  const out: string[] = [];
  let cur = "", quoted = false, inside = false;
  for (const c of String(h || "")) {
    if (c === '"') quoted = !quoted; else if (c === "<") inside = true; else if (c === ">") inside = false;
    if ((c === "," || c === ";") && !quoted && !inside) { out.push(cur); cur = ""; } else cur += c;
  }
  return [...out, cur].flatMap((t): MailPerson[] => {
    const m = /<([^<>]+)>/.exec(t), email = low(m ? m[1] : t).replace(/^mailto:/, "");
    if (!/^[^\s@<>"]+@[^\s@<>"]+$/.test(email)) return [];
    const name = cleanName(plainWords(m ? t.slice(0, m.index) : ""));
    return [{ email, ...(name ? { name } : {}) }];
  }).slice(0, 40);
}
const ids = (h?: string) => Array.from(String(h || "").matchAll(/<([^<>\s]+)>/g)).map((m) => m[1]);
type H = { name?: string; value?: string }[];
/** what the headers say: which conversation, whether a system sent it, and whether it went out from Tile OS */
function envelope(list: H | undefined): Pick<MailHead, "mid" | "refs"> & { machine?: true; ours?: string; get: (n: string) => string } {
  const get = (n: string) => String((list || []).find((x) => low(x?.name) === n)?.value || "");
  const refs = ids(get("references")), back = ids(get("in-reply-to"))[0];
  if (back && !refs.includes(back)) refs.push(back);
  const machine = !!get("list-unsubscribe") || !!get("list-id") || /^(bulk|list|junk)/i.test(get("precedence")) || (!!get("auto-submitted") && !/^no$/i.test(get("auto-submitted").trim()));
  const ours = get("x-tile-os").trim().slice(0, 80);
  return { mid: ids(get("message-id"))[0] || "", refs: refs.slice(0, 1).concat(refs.slice(1).slice(-12)), ...(machine ? { machine: true as const } : {}), ...(ours ? { ours } : {}), get };
}
/** a few at a time, in their order */
async function each<T, R>(list: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < list.length; i += n) out.push(...(await Promise.all(list.slice(i, i + n).map(f))));
  return out;
}

/* ---------------- Gmail ---------------- */
const HEADS = ["From", "To", "Cc", "Subject", "Message-ID", "References", "In-Reply-To", "List-Unsubscribe", "List-Id", "Precedence", "Auto-Submitted", "X-Tile-OS"].map((h) => `metadataHeaders=${h}`).join("&");
function gmail(box: Box, get: Get): Mailbox {
  const at = "/gmail/v1/users/me", json = async (p: string) => (await get(at + p)).json() as Promise<any>;
  /** (Gmail answers with the newest first, 250 at a time) */
  const find = async (q: string, cap: number) => {
    const out: string[] = [];
    let page = "";
    do {
      const j = await json(`/messages?maxResults=250&q=${encodeURIComponent(q)}${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`);
      (j?.messages || []).forEach((m: any) => m?.id && out.push(String(m.id)));
      page = String(j?.nextPageToken || "");
    } while (page && out.length < cap);
    return out;
  };
  const sec = (t: number) => Math.floor(t / 1000);
  return {
    box,
    async me() { return low((await json("/profile"))?.emailAddress); },
    async heads(from, to, gone, max) {
      const all = await find(`after:${sec(from)} before:${sec(to) + 1} -in:drafts -in:chats`, 1500), was = await gone(all), left = all.filter((id) => !was.has(id)).reverse();
      const heads = await each(left.slice(0, max), 6, async (id): Promise<Head | null> => {
        const m = await json(`/messages/${id}?format=metadata&${HEADS}`);
        const e = envelope(m?.payload?.headers), who = peopleIn(e.get("from"))[0];
        return { id, c: String(m?.threadId || ""), mid: e.mid, refs: e.refs, from: who || { email: "" }, to: peopleIn(e.get("to")), cc: peopleIn(e.get("cc")), subject: plainWords(e.get("subject")).slice(0, 300), at: Number(m?.internalDate) || Date.now(), snippet: String(m?.snippet || "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&"), unread: (m?.labelIds || []).includes("UNREAD"), ...(e.machine ? { machine: true } : {}), ...(e.ours ? { ours: e.ours } : {}) };
      });
      return { heads: heads.filter((h): h is Head => !!h), more: left.length > max };
    },
    async whole(h) {
      const m = await json(`/messages/${h.id}?format=full`), out: Whole = { text: "", html: "", atts: [] };
      const words = (d?: string) => (d ? Buffer.from(d, "base64url").toString("utf8") : "");
      const walk = (p: any) => {
        const type = low(p?.mimeType), name = plainWords(String(p?.filename || "")).trim(), b = p?.body || {}, hd = (n: string) => String((p?.headers || []).find((x: any) => low(x?.name) === n)?.value || "");
        if (name || (b.attachmentId && !/^text\/(plain|html)$/.test(type))) {
          if (b.attachmentId || b.data) out.atts.push({ id: String(b.attachmentId || ""), name: name.slice(0, 140), type: type || "application/octet-stream", size: Number(b.size) || 0, inline: /^inline/i.test(hd("content-disposition")) || (!!hd("content-id") && !/^attachment/i.test(hd("content-disposition"))), ...(b.data ? { data: String(b.data) } : {}) });
          return;
        }
        if (type === "text/plain") out.text += (out.text ? "\n" : "") + words(b.data);
        else if (type === "text/html") out.html += words(b.data);
        (p?.parts || []).forEach(walk);
      };
      walk(m?.payload);
      return out;
    },
    async file(h, a) {
      const from = `/messages/${h.id}/attachments/${encodeURIComponent(a.id)}`;
      if (!a.data && a.size > HEAVY) { const r = await get(at + from, undefined, 25_000); if (r.body) return { body: r.body.pipeThrough(dataOut()), len: 0 }; }
      const body = new Uint8Array(Buffer.from(a.data || String((await json(from))?.data || ""), "base64url"));
      return { body, len: body.length };
    },
    async unread(since) { return new Set(await find(`is:unread after:${sec(since)}`, 1000)); },
  };
}

/* ---------------- Outlook (Microsoft Graph) ---------------- */
const LIST = "id,internetMessageId,conversationId,subject,from,toRecipients,ccRecipients,receivedDateTime,isDraft,isRead,parentFolderId,bodyPreview";
function outlook(box: Box, get: Get): Mailbox {
  /* (an email keeps its id when it's moved to another folder) */
  const SAME = 'IdType="ImmutableId"', TEXT = `${SAME}, outlook.body-content-type="text"`;
  const json = async (p: string, prefer = SAME) => (await get(p, { Prefer: prefer })).json() as Promise<any>;
  const q = (o: Record<string, string | number>) => Object.entries(o).map(([k, v]) => `$${k}=${encodeURIComponent(String(v))}`).join("&");
  let bins: Set<string> | undefined, heavy = true;
  /** what was thrown out or taken for junk stays there */
  const thrown = async () => (bins ||= new Set((await Promise.all(["junkemail", "deleteditems"].map((f) => json(`/me/mailFolders/${f}?$select=id`).then((j) => String(j?.id || "")).catch(() => "")))).filter(Boolean)));
  const pages = async (first: string, cap: number) => {
    const out: any[] = [];
    let next = first;
    while (next && out.length < cap) {
      const j = await json(next);
      out.push(...(j?.value || []));
      /* the next page's address is Microsoft's own: the same thing, asked through the gateway */
      const more = String(j?.["@odata.nextLink"] || ""), i = more.indexOf("/me/");
      next = i > 0 ? more.slice(i) : "";
    }
    return out;
  };
  const person = (x: any): MailPerson => { const name = cleanName(x?.emailAddress?.name); return { email: low(x?.emailAddress?.address), ...(name ? { name } : {}) }; };
  const iso = (t: number) => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");
  return {
    box,
    async me() {
      try { const j = await json("/me?$select=mail,userPrincipalName"); return low(j?.mail || j?.userPrincipalName); } catch (e) {
        /* allowed to read email, and not who he is: it's on the last one he sent */
        if (boxErr(e)?.what !== "scope") throw e;
        const j = await json("/me/mailFolders/sentitems/messages?$top=1&$select=from"), mine = low(j?.value?.[0]?.from?.emailAddress?.address);
        if (!mine) throw e;
        return mine;
      }
    },
    async heads(from, to, gone, max) {
      const span = `receivedDateTime ge ${iso(from)} and receivedDateTime lt ${iso(to + 1000)}`;
      const list = (select: string) => pages(`/me/messages?${q({ filter: span, orderby: "receivedDateTime desc", top: 50, select })}`, 600);
      /* (its own headers with the list: some mailboxes don't give them that way. Then without) */
      let raw: any[];
      try { raw = await list(heavy ? `${LIST},internetMessageHeaders` : LIST); } catch (e) { if (!heavy || boxErr(e)?.status !== 400) throw e; heavy = false; raw = await list(LIST); }
      const bin = await thrown(), all = raw.filter((m) => m?.id && !m.isDraft && !bin.has(String(m.parentFolderId)));
      const was = await gone(all.map((m) => String(m.id))), left = all.filter((m) => !was.has(String(m.id))).reverse();
      return {
        heads: left.slice(0, max).map((m): Head => {
          const e = envelope(m.internetMessageHeaders);
          return { id: String(m.id), c: String(m.conversationId || ""), mid: ids(m.internetMessageId)[0] || e.mid, refs: e.refs, from: person(m.from), to: (m.toRecipients || []).map(person).filter((p: MailPerson) => p.email), cc: (m.ccRecipients || []).map(person).filter((p: MailPerson) => p.email), subject: String(m.subject || "").slice(0, 300), at: Date.parse(m.receivedDateTime) || Date.now(), snippet: String(m.bodyPreview || ""), unread: m.isRead === false, ...(e.machine ? { machine: true } : {}), ...(e.ours ? { ours: e.ours } : {}) };
        }),
        more: left.length > max,
      };
    },
    async whole(h) {
      const id = encodeURIComponent(h.id), [m, a] = await Promise.all([json(`/me/messages/${id}?$select=uniqueBody,body`, TEXT), json(`/me/messages/${id}/attachments?$select=id,name,contentType,size,isInline`).catch(() => ({ value: [] }))]);
      /* (sent on: what was in it is what it's about) */
      const own = /^\s*(fwd?|fw)\s*:/i.test(h.subject) ? "" : String(m?.uniqueBody?.content || "").trim(), body = own ? m.uniqueBody : m?.body, said = own || String(m?.body?.content || "");
      /* (asked for as words. Whatever comes back as a web page is made into words like any other) */
      const page = low(body?.contentType) === "html" || /^\s*<(!doctype|html|div|body|p|table|meta)\b/i.test(said);
      return {
        text: page ? "" : said, html: page ? said : "",
        atts: ((a?.value || []) as any[]).filter((x) => !/itemAttachment|referenceAttachment/i.test(String(x?.["@odata.type"] || ""))).map((x) => ({ id: String(x.id), name: String(x.name || "").slice(0, 140), type: low(x.contentType) || "application/octet-stream", size: Number(x.size) || 0, inline: !!x.isInline })),
      };
    },
    async file(h, a) {
      const r = await get(`/me/messages/${encodeURIComponent(h.id)}/attachments/${encodeURIComponent(a.id)}/$value`, { Prefer: SAME, Accept: "*/*" }, 25_000);
      if (a.size > HEAVY && r.body) return { body: r.body as ReadableStream<Uint8Array>, len: r.headers.get("content-encoding") ? 0 : Number(r.headers.get("content-length")) || 0 };
      const body = new Uint8Array(await r.arrayBuffer());
      return { body, len: body.length };
    },
    async unread(since) { return new Set((await pages(`/me/messages?${q({ filter: `isRead eq false and receivedDateTime ge ${iso(since)}`, top: 100, select: "id" })}`, 600)).map((m) => String(m?.id))); },
  };
}
/** the mark that an email was gone through: short, whichever mailbox */
export const goneTag = (email: string, id: string) => `mi:${hashOf(`${low(email)}|${id}`)}`;
