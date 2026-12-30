/* Email that Tile OS sends — purchase orders to suppliers, invoices to clients, invites to the team — on the server
 * only, through Resend (resend.com), from the company's own addresses. The key comes from Lovable → More → Settings →
 * Secrets: RESEND_API_KEY. Replies go to whoever the email is from (or its Reply-To), never to Tile OS. */
const RESEND = "https://api.resend.com";

export const mailKey = () => (process.env["RESEND_API_KEY"] || "").trim();
export const mailConfigured = () => !!mailKey();

export type Attachment = { filename: string; content: string /* base64 */; /** shown inside the email: <img src="cid:…"> */ content_id?: string; content_type?: string };
export type Mail = { from: string; to: string[]; cc?: string[]; bcc?: string[]; replyTo?: string[]; subject: string; html: string; text?: string; attachments?: Attachment[]; /** false: no copy to the sender (an invite — its link is theirs alone) */ copy?: boolean; /** a reply on an email that went out before: the ids Resend gave the emails already on that thread (oldest
 *  first) — the reply carries their Message-IDs, so it lands on that same thread, in their inbox and in ours */ thread?: string[];
  /** (Dec 30) the answer to an email that came in: its Message-ID, and the ones it answers */ answer?: { mid: string; refs?: string[] };
  /** (Dec 30) its line in Tile OS: on the email, so its copy in our own mailbox isn't taken for a new one (lib/mailin.server) */ mark?: string };

const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/;
const clean = (list?: string[]) => Array.from(new Set((list || []).map((x) => String(x || "").trim().toLowerCase()).filter((x) => EMAIL.test(x)))).slice(0, 20);
const domainOf = (addr: string) => (addr.match(/@([^>\s]+)>?\s*$/)?.[1] || "").toLowerCase();

/** the domains Resend sends for (a key with "Sending access" only can't see them — then it just tries) */
let memo: { at: number; list: { name: string; status: string }[] } | null = null;
export async function domains(): Promise<{ name: string; status: string }[] | null> {
  if (memo && Date.now() - memo.at < 5 * 60_000) return memo.list;
  try {
    const res = await fetch(`${RESEND}/domains`, { headers: { Authorization: `Bearer ${mailKey()}` } });
    if (!res.ok) return null;
    const j: any = await res.json().catch(() => ({}));
    const list = (j.data || []).map((d: any) => ({ name: String(d.name || "").toLowerCase(), status: String(d.status || "") }));
    memo = { at: Date.now(), list };
    return list;
  } catch {
    return null;
  }
}

/** the Message-ID an email we sent went out with (Resend keeps it) — "" when it can't be had (a key that may only send) */
const UA = "cobblestone-tile-os/1.0";
async function messageIdOf(id: string): Promise<string> {
  if (!/^[\w-]{6,80}$/.test(id)) return "";
  try {
    const res = await fetch(`${RESEND}/emails/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${mailKey()}`, "User-Agent": UA } });
    if (!res.ok) return "";
    const j: any = await res.json().catch(() => ({}));
    const mid = String(j.message_id || "").trim();
    return /^<[^<>\s]+@[^<>\s]+>$/.test(mid) ? mid : "";
  } catch {
    return "";
  }
}

export async function send(m: Mail): Promise<{ ok: true; id: string; from: string; threaded?: boolean } | { ok: false; why: string }> {
  if (!mailConfigured()) return { ok: false, why: "nokey" };
  const to = clean(m.to);
  if (!to.length) return { ok: false, why: "No email address to send it to" };
  let from = m.from;
  let replyTo = clean(m.replyTo);
  /* an address on a domain Resend doesn't send for (someone's Gmail): it goes out from the company's verified domain,
     and replies still go to that person */
  const list = await domains();
  const ok = list?.filter((d) => d.status === "verified").map((d) => d.name) || null;
  if (ok && ok.length && !ok.some((d) => domainOf(from) === d || domainOf(from).endsWith("." + d))) {
    const name = from.match(/^\s*"?([^"<]+?)"?\s*</)?.[1]?.trim() || "Cobblestone Tile";
    const bare = from.match(/<([^>]+)>/)?.[1] || from;
    if (EMAIL.test(bare) && !replyTo.includes(bare.toLowerCase())) replyTo = [bare.toLowerCase(), ...replyTo];
    from = `${name} <office@${ok[0]}>`;
  }
  const body: Record<string, unknown> = { from, to, subject: m.subject.slice(0, 250), html: m.html };
  const cc = clean(m.cc).filter((x) => !to.includes(x));
  /* sent from here, it isn't in that inbox's Sent folder — so the address it comes from (or the person it stands for)
     gets a copy, like QuickBooks' "send me a copy" */
  const own = m.copy === false ? "" : (replyTo[0] || from.match(/<([^>]+)>/)?.[1] || from).trim().toLowerCase();
  const bcc = clean([...(m.bcc || []), ...(EMAIL.test(own) ? [own] : [])]).filter((x) => !to.includes(x) && !cc.includes(x));
  if (cc.length) body.cc = cc;
  if (bcc.length) body.bcc = bcc;
  if (replyTo.length) body.reply_to = replyTo;
  if (m.text) body.text = m.text;
  if (m.attachments?.length) body.attachments = m.attachments.slice(0, 40);
  /* a reply: on the same thread as the emails before it — In-Reply-To the last one, References all of them */
  let threaded = false;
  const mark = { "X-Tile-OS": /^[\w.-]{1,80}$/.test(m.mark || "") ? m.mark! : "1" };
  body.headers = mark;
  if (m.thread?.length) {
    const ids = (await Promise.all(m.thread.slice(-8).map(messageIdOf))).filter(Boolean);
    if (ids.length) {
      body.headers = { ...mark, "In-Reply-To": ids[ids.length - 1], References: ids.join(" ") };
      threaded = true;
    }
  }
  if (m.answer?.mid) {
    const ids = [...(m.answer.refs || []).slice(-12), m.answer.mid].filter((x, i, l) => /^[^<>\s]+@[^<>\s]+$/.test(x) && l.indexOf(x) === i).map((x) => `<${x}>`);
    if (ids.length) { body.headers = { ...mark, "In-Reply-To": ids[ids.length - 1], References: ids.join(" ") }; threaded = true; }
  }
  try {
    const res = await fetch(`${RESEND}/emails`, { method: "POST", headers: { Authorization: `Bearer ${mailKey()}`, "Content-Type": "application/json", "User-Agent": UA }, body: JSON.stringify(body) });
    const j: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = String(j.message || j.error || `Resend said ${res.status}`);
      return { ok: false, why: /domain/i.test(msg) && /verif/i.test(msg) ? `${domainOf(from) || "The domain"} isn’t verified in Resend yet. Finish the DNS step there` : msg };
    }
    return { ok: true, id: String(j.id || ""), from, threaded };
  } catch (e: any) {
    return { ok: false, why: String(e?.message || e).slice(0, 200) };
  }
}

/** a plain, safe piece of text for an email */
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
