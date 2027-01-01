/* (Dec 30, 19:23, Jacob: "why didn't I get a notification if he sent it back to me? I should have gotten a notification") Someone
 * outside answered what the office sent him, on the page his link opens: David on a PO, an installer on his. Whoever sent it hears it
 * right then, with the app closed too: in the Inbox with its number, on the phones that get notifications, and by email.
 * (Jan 1, 11:48, Jacob: "If he turns it down, why did I only get an email? All the people in the team should get, like Yakov, David,
 * whatever") An installer's answer is for the whole team: everyone's Inbox and phone. A no is in everyone's email too */
import { briefMail, type MailLook } from "./mailkit";
import { place, say } from "./pushwords";

const T = "tileos_records", SITE = "https://cobblestone.lovable.app";
export const mails = (l: unknown[]) => Array.from(new Set(l.map((x) => String(x || "").trim().toLowerCase()).filter((x) => /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(x))));

/** an email of ours from the server: from the company's address (Settings, Email), else the owner's. `us`: to one of our own (no copy
 *  to anyone) */
export async function companyMail(db: any, to: string[], subject: string, html: (from: string, look: MailLook, sign?: string) => string, us = false): Promise<true | string> {
  const { mailConfigured, send } = await import("./mail.server");
  if (!mailConfigured()) return "email isn’t set up";
  const rule = (id: string) => db.from(T).select("data").eq("collection", "rules").eq("id", id).maybeSingle();
  const [{ data: r }, { data: l }, { data: team }] = await Promise.all([rule("k:email"), rule("k:mailLook"), db.from(T).select("data").eq("collection", "team")]);
  const m = r?.data || {}, boss = (team || []).map((x: any) => x.data).find((x: any) => x?.role === "owner" && x.email);
  const addr = String(m.other || boss?.email || "").trim(), name = [boss?.first, boss?.last].filter(Boolean).join(" ") || "Cobblestone Tile";
  if (!addr) return "no address to send it from";
  const out = await send({ from: us ? `Tile OS <${addr}>` : m.other ? `Cobblestone Tile <${addr}>` : `${name} · Cobblestone Tile <${addr}>`, to, ...(us ? { copy: false } : { cc: mails([...(m.cc || []), ...(m.ccOther || [])]).filter((x) => !to.includes(x)) }), replyTo: [addr], subject, html: html(name, { logo: l?.data?.logo, foot: l?.data?.foot, style: l?.data?.style, font: l?.data?.font }, l?.data?.sign ? String(l.data.sign).replace(/\{\s*my name\s*\}/gi, name) : undefined) });
  return out.ok ? true : out.why;
}

export type Told = {
  /** its line in the Inbox: the moment is in it, and it's the same whoever puts it there */ id: string;
  jobId?: string; /** the job's name */ job: string;
  /** what he did: "David sent back Philip’s PO". A phone says that and the address, nothing else */ head: string; /** what he wrote, in his
   *  words: in the Inbox */ more?: string; /** and what he changed: in the email */ full?: string;
  /** who it was, when he's one of ours: never told about himself */ by?: string;
  /** whoever sent it to him (his key). Not known: the owner */ to?: string;
  /** (Dec 31) whose phones hear it (their keys). Not said: the owner's */ phones?: string[];
  /** (Jan 1) everyone on the team hears it: in the app and on their phones, and (`all`) each by email. Not the installers */ team?: "all" | "app";
  /** with `all`: someone who isn't on the team list and looks these over (Settings, who approves a PO) */ also?: { first: string; email: string }[];
  /** what it opens */ open: { t: string; [k: string]: unknown };
  /** how much it's for, and what that is ("Philip’s pay") */ total?: string; sub?: string;
};
/** whoever sent it: the last of the office on the PO's own list of what happened */
export const senderOf = (log: { who?: string; text?: string }[] | undefined, office: (key: string) => boolean): string | undefined => [...(log || [])].reverse().find((l) => !!l.who && /^(?:Sent|Approved|Revision)\b/.test(String(l.text || "")) && office(String(l.who)))?.who;
/** each of the three by itself: one that doesn't work never holds up the others */
export async function tellOffice(db: any, m: Told): Promise<void> {
  const text = [`${m.head} · ${m.job}`, m.more].filter(Boolean).join(". ");
  const tried = async (what: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.error(`an answer: ${what}`, e); } };
  await tried("the Inbox", () => db.from(T).upsert({ collection: "notices", id: m.id, client_id: "po-link", updated_at: new Date().toISOString(), data: { id: m.id, jobId: m.jobId, ...(m.by ? { by: m.by } : {}), ...(m.team ? { team: true } : {}), text, answer: { head: m.head, ...(m.more ? { more: m.more } : {}) }, when: "Just now", kind: "money", unread: true, open: m.open } }, { onConflict: "collection,id", ignoreDuplicates: true }));
  const { data } = await db.from(T).select("id,data").eq("collection", "team");
  const team: any[] = (data || []).map((r: any) => ({ ...r.data, key: String(r.data?.key || r.id) })).filter((x: any) => x.status !== "off");
  const inside = (x: any) => !["crew", "client"].includes(x.role), office = (x: any) => ["owner", "pm", "office", "accounting"].includes(x.role);
  await tried("the phones", async () => {
    const { data: devs } = await db.from("tileos_push").select("endpoint, p256dh, auth, user_id, person, tz");
    const by = new Map<string, any[]>();
    (devs || []).filter((d: any) => String(d.person) !== m.by && (m.phones ? m.phones.includes(String(d.person)) : team.some((x) => x.key === String(d.person) && (m.team ? inside(x) : ["owner", "pm"].includes(x.role))))).forEach((d: any) => by.set(String(d.person), [...(by.get(String(d.person)) || []), d]));
    if (!by.size) return;
    const { sendTo } = await import("./remind.server");
    for (const [person, ds] of by) {
      /* the every-minute check looks at the Inbox too (lib/remind.server): said once, by whichever is first */
      const tag = `n:${person}:${m.id}`;
      const { error } = await db.from("tileos_push_sent").insert({ tag });
      if (error) continue;
      const fails = { n: 0 }, n = await sendTo(ds, { ...say(m.head, m.job), tag, open: m.open } as Parameters<typeof sendTo>[1], fails);
      if (!n && fails.n) await db.from("tileos_push_sent").delete().eq("tag", tag);
    }
  });
  await tried("the email", async () => {
    /* never to whoever did it: he knows */
    const others = team.filter((x) => x.email && x.key !== m.by), who = others.find((x) => x.key === m.to && x.role !== "crew") || others.find((x) => x.role === "owner") || others.find((x) => x.role === "pm");
    /* each his own, whoever sent it first. How much is only for the office */
    const list = [{ x: who, open: true, pay: true }, ...(m.team === "all" ? [...others.filter(inside).map((x) => ({ x, open: true, pay: office(x) })), ...(m.also || []).map((x) => ({ x: x as any, open: false, pay: true }))] : [])], had = new Set<string>();
    for (const { x, open, pay } of list) {
      const to = mails([x?.email]).filter((a) => !had.has(a));
      if (!to.length) continue;
      to.forEach((a) => had.add(a));
      const link = open ? `${SITE}/?open=${encodeURIComponent(JSON.stringify(m.open))}#/today` : "";
      const r = await companyMail(db, to, `${m.head} · ${place(m.job)}`, (from, look) => briefMail({ first: String(x.first || "there"), say: [`${m.head}.`, m.full || m.more].filter(Boolean).join("\n\n"), job: place(m.job), total: (pay && m.total) || "", sub: pay ? m.sub : "", link, button: "Open it in Tile OS", from, look, sign: "Tile OS" }), true);
      if (r !== true) console.error("an answer: the email", r);
    }
  });
}
