/* (Dec 22) WhatsApp, from the app: the webhook address for the admin (with its secret code) and whether the keys are
 * in, and a message's photo, video or voice note fetched and kept in the company's files (a voice note comes back for
 * the AI to write down too). Only someone on the team; the address and the code only for the admin. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const roles = async (context: any): Promise<string[]> => ((await context.supabase.from("user_roles").select("role").eq("user_id", context.userId)).data || []).map((r: { role: string }) => r.role);

export const waSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { base: string }) => ({ base: typeof d?.base === "string" && /^https:\/\/[\w.-]+(:\d+)?$/.test(d.base) ? d.base : "" }))
  .handler(async ({ data, context }): Promise<{ ok: true; url: string; key: boolean; signed: boolean; /** (Dec 29) how WhatsApp says the number is, right now */ number?: { phone: string; ok: boolean; word: string } } | { ok: false; why: string }> => {
    if (!(await roles(context)).includes("admin")) return { ok: false, why: "Only the admin" };
    const { hookCode } = await import("./whatsapp.server");
    const code = hookCode();
    if (!code || !data.base) return { ok: false, why: "The app’s server key isn’t set up in Lovable Cloud yet" };
    const { numberNow } = await import("./telnyx.server");
    const number = await numberNow().catch(() => null);
    return { ok: true, url: `${data.base}/api/whatsapp?k=${code}`, key: !!process.env["TELNYX_API_KEY"], signed: !!process.env["TELNYX_PUBLIC_KEY"], ...(number ? { number } : {}) };
  });

/** (Dec 23) Connect: the Telnyx side done by Tile OS itself (lib/telnyx.server) — the admin only */
export const waConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { base: string }) => ({ base: typeof d?.base === "string" && /^https:\/\/[\w.-]+(:\d+)?$/.test(d.base) ? d.base : "" }))
  .handler(async ({ data, context }): Promise<{ ok: true; numbers: { phone: string; name?: string; state: string; linked: boolean }[]; profile: string } | { ok: false; why: string }> => {
    if (!(await roles(context)).includes("admin")) return { ok: false, why: "Only the admin" };
    const { hookCode } = await import("./whatsapp.server");
    const code = hookCode();
    if (!code || !data.base) return { ok: false, why: "The app’s server key isn’t set up in Lovable Cloud yet" };
    const { connectTelnyx } = await import("./telnyx.server");
    return connectTelnyx(`${data.base}/api/whatsapp?k=${code}`).catch((e: any) => ({ ok: false as const, why: `Couldn’t reach Telnyx (${String(e?.message || e).slice(0, 80)})` }));
  });

/** one of a message's files, kept now (lib/wamedia.server — every minute it does the same by itself): where it is, and a
 *  voice note's sound to write down */
export const waMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { notice: string; n: number }) => {
    const notice = String(d?.notice || "");
    if (!/^wa\.[\w.-]{1,90}$/.test(notice)) throw new Error("Bad message");
    return { notice, n: Math.max(0, Math.min(9, Number(d?.n) || 0)) };
  })
  .handler(async ({ data, context }) => {
    if (!(await roles(context)).length) return { ok: false as const, why: "denied" };
    const { keepOne } = await import("./wamedia.server");
    return keepOne(data.notice, data.n).catch((e) => { console.error("whatsapp file", data.notice, e); return { ok: false as const, why: "Couldn’t get it" }; });
  });

/** (Dec 31, 8:03, Jacob: "the system should do things on their own") a message just came and someone has Tile OS open: its to-dos now, not at the next
 *  minute (lib/watodo.server, the same turn the server takes by itself). can: false: there's no AI to ask */
export const waTodo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: boolean; can: boolean; left: number }> => {
    if (!(await roles(context)).length) return { ok: false, can: true, left: 0 };
    await (await import("./waplace.server")).waPlaceNow().catch(() => undefined);
    await (await import("./wasort.server")).waSortNow().catch(() => undefined);
    const r = await (await import("./watodo.server")).waTodoNow().catch((e) => { console.error("whatsapp: the to-dos", e); return { can: true, left: 1 }; });
    return { ok: true, can: r.can, left: r.left };
  });

/** (Dec 23, Jacob's test: one message, three "Bring to 4 Cedar: thinset" — three screens open, each read it) the one
 *  screen that reads a new message: it takes it here first, and only one gets it */
export const waClaim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { notice: string }) => {
    const notice = String(d?.notice || "");
    if (!/^wa\.[\w.-]{1,90}$/.test(notice)) throw new Error("Bad message");
    return { notice };
  })
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    if (!(await roles(context)).includes("admin")) return { ok: false };
    const { claimNotice } = await import("./whatsapp.server");
    return { ok: await claimNotice(data.notice).catch(() => false) };
  });

/** (Dec 23, Jacob: "go for it") step 1 of sending: what Tile OS wrote, sent when someone on the team taps Send — from the
 *  office's WhatsApp number. Not installers, not the accountant */
/* (Dec 27: and whoever does the books, the bills are hers to answer) */
const SENDS = ["admin", "gm", "pm", "sales", "estimator", "site_manager", "office_coordinator", "accounting"];
export const waSend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { to: string; text: string }) => {
    const to = String(d?.to || "").replace(/[^\d+]/g, "").slice(0, 16);
    const text = String(d?.text || "").trim().slice(0, 4000);
    if (to.replace(/\D/g, "").length < 10 || !text) throw new Error("Bad message");
    return { to, text };
  })
  .handler(async ({ data, context }) => {
    const mine = await roles(context);
    if (!mine.some((r) => SENDS.includes(r))) return { ok: false as const, why: "Only the office can send from the company’s WhatsApp." };
    const { sendWhatsApp } = await import("./telnyx.server");
    return sendWhatsApp(data.to, data.text);
  });

/** (Dec 29, 10:51, Jacob: "You don't see what's going on") how far these messages of ours got, by WhatsApp's own ids */
export const waHow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { ids: string[] }) => ({ ids: (Array.isArray(d?.ids) ? d.ids : []).map(String).filter((x) => /^[\w-]{8,80}$/.test(x)).slice(0, 20) }))
  .handler(async ({ data, context }): Promise<Record<string, { state: string; at: string; why?: string }>> => {
    if (!data.ids.length || !(await roles(context)).some((r) => SENDS.includes(r))) return {};
    const { statesOf } = await import("./whatsapp.server");
    return statesOf(data.ids).catch(() => ({}));
  });

/** (Dec 24) step 2: the approved messages at Meta — how each one stands (anyone on the team); sent to Meta (the admin) */
export const waForms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { submit?: boolean }) => ({ submit: d?.submit === true }))
  .handler(async ({ data, context }) => {
    const mine = await roles(context);
    if (!mine.length) return { ok: false as const, why: "denied" };
    if (data.submit && !mine.includes("admin")) return { ok: false as const, why: "Only the admin" };
    const t = await import("./telnyx.server");
    return (data.submit ? t.submitForms() : t.formsNow()).catch((e: any) => ({ ok: false as const, why: `Couldn’t reach Telnyx (${String(e?.message || e).slice(0, 80)})` }));
  });

/** (Dec 24) an approved message from the office's number — and, if there is one, the answer that goes once they reply
 *  (kept on the server: it goes even if nobody has Tile OS open then) */
export const waSendForm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { to: string; form: string; params: string[]; then?: { id: string; text: string; name?: string; by?: string }; page?: string }) => {
    const to = String(d?.to || "").replace(/[^\d+]/g, "").slice(0, 16);
    const form = String(d?.form || "").replace(/[^a-z]/g, "").slice(0, 20);
    const params = (Array.isArray(d?.params) ? d.params : []).slice(0, 6).map((p) => String(p ?? "").slice(0, 120));
    if (to.replace(/\D/g, "").length < 10 || !form) throw new Error("Bad message");
    const then = d?.then && typeof d.then.text === "string" && d.then.text.trim() && /^wa\.[\w.-]{1,90}$/.test(String(d.then.id || ""))
      ? { id: String(d.then.id), text: d.then.text.trim().slice(0, 4000), name: String(d.then.name || "").slice(0, 40), by: String(d.then.by || "").replace(/[^\w-]/g, "").slice(0, 24) } : undefined;
    /* (Dec 26) what its button opens: one of our pages, by its link's own end */
    const page = /^[\w.-]{10,200}$/.test(String(d?.page || "")) ? String(d.page) : undefined;
    return { to, form, params, then, page };
  })
  .handler(async ({ data, context }) => {
    const mine = await roles(context);
    if (!mine.some((r) => SENDS.includes(r))) return { ok: false as const, why: "Only the office can send from the company’s WhatsApp." };
    const { sendForm } = await import("./telnyx.server");
    const r = await sendForm(data.to, data.form, data.params, undefined, undefined, data.page);
    if (r.ok && data.then) {
      const { queueAfterReply } = await import("./whatsapp.server");
      await queueAfterReply(data.to, data.then).catch(() => undefined);
    }
    return r;
  });
