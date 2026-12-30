/* Email from Tile OS — a purchase order to the supplier, an invoice note — through the server (Resend), from the
 * company's own addresses with the Cc set for that kind (Settings → Email). Only the team can send. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { send, mailConfigured, domains } from "./mail.server";

const team = async (context: any) => {
  const { data } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  return (data || []).length > 0;
};

export type MailStatus = { configured: boolean; domains: { name: string; status: string }[] | null };
export const mailStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MailStatus> => {
    if (!(await team(context))) return { configured: false, domains: null };
    return { configured: mailConfigured(), domains: mailConfigured() ? await domains() : null };
  });

export type MailIn = { from: string; to: string[]; cc?: string[]; replyTo?: string[]; subject: string; html: string; text?: string; /** pictures in the email (a tile's photo next to its line) — small JPEGs */ attachments?: { filename: string; content: string; content_id?: string; content_type?: string }[]; /** a reply: the emails already on its thread (the ids Resend gave them), oldest first */ thread?: string[];
  /** (Dec 30) the answer to an email that came in (features/mails) */ answer?: { mid: string; refs?: string[] }; /** its line here */ mark?: string;
  /** (Dec 30) files that are kept already: where, and their names */ kept?: { path: string; name: string; type?: string }[] };
/** the biggest an email takes (it's a third bigger on its way) */
const MOST = 18_000_000;
export const sendTileMail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: MailIn) => {
    if (!d || !Array.isArray(d.to) || !d.to.length) throw new Error("No one to send it to");
    if (!d.subject || !d.html) throw new Error("An empty email");
    if (d.html.length > 400_000) throw new Error("The email is too big");
    if (d.attachments && (d.attachments.length > 10 || d.attachments.reduce((n, a) => n + String(a?.content || "").length, 0) > 4_000_000)) throw new Error("The pictures are too big for one email");
    if (d.thread && (!Array.isArray(d.thread) || d.thread.length > 20 || d.thread.some((x) => typeof x !== "string" || x.length > 100))) throw new Error("That email thread doesn’t look right");
    if (d.kept && (!Array.isArray(d.kept) || d.kept.length > 20 || d.kept.some((x) => typeof x?.path !== "string" || x.path.length > 300 || x.path.includes("..")))) throw new Error("Those files don’t look right");
    return d;
  })
  .handler(async ({ data, context }): Promise<{ ok: true; id: string; from: string; threaded?: boolean } | { ok: false; why: string }> => {
    if (!(await team(context))) return { ok: false, why: "Only the team can send email from Tile OS" };
    const files: { filename: string; content: string; content_type?: string }[] = [];
    let big = 0;
    for (const k of data.kept || []) {
      const { data: blob } = await context.supabase.storage.from("tileos-files").download(k.path);
      if (!blob) return { ok: false, why: `${k.name || "A file"} isn’t here yet. Try again in a minute` };
      big += blob.size;
      if (big > MOST) return { ok: false, why: "The files are too big for an email" };
      files.push({ filename: String(k.name || "File").slice(0, 120), content: Buffer.from(await blob.arrayBuffer()).toString("base64"), ...(k.type ? { content_type: String(k.type).slice(0, 80) } : {}) });
    }
    return send({ from: data.from, to: data.to, cc: data.cc, replyTo: data.replyTo, subject: data.subject, html: data.html, text: data.text, attachments: [...(data.attachments || []).filter((a) => a && a.filename && a.content).map((a) => ({ filename: String(a.filename).slice(0, 120), content: String(a.content), ...(a.content_id ? { content_id: String(a.content_id).slice(0, 120) } : {}), ...(a.content_type ? { content_type: String(a.content_type).slice(0, 60) } : {}) })), ...files], ...(data.thread?.length ? { thread: data.thread.map(String) } : {}), ...(data.answer?.mid ? { answer: { mid: String(data.answer.mid).slice(0, 300), refs: (data.answer.refs || []).map((x) => String(x).slice(0, 300)).slice(-12) } } : {}), ...(data.mark ? { mark: String(data.mark) } : {}) });
  });
