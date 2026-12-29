/* (Dec 29) A job's chat, from the app: a message sent on to the contractor or the installer (lib/chat.server), and the link to its page.
 * Only the office, the same people who can send from the company's WhatsApp */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanChatOut, type ChatGot, type ChatOut } from "./chatpage";

const SENDS = ["admin", "gm", "pm", "sales", "estimator", "site_manager", "office_coordinator", "accounting"];
const may = async (context: any): Promise<boolean> => (((await context.supabase.from("user_roles").select("role").eq("user_id", context.userId)).data || []) as { role: string }[]).some((r) => SENDS.includes(r.role));

export const chatSendFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: ChatOut) => cleanChatOut(d))
  .handler(async ({ data, context }): Promise<ChatGot> => {
    if (!(await may(context))) return { ok: false, why: "Only the office can send from the company’s WhatsApp." };
    const { chatOut } = await import("./chat.server");
    return chatOut(data);
  });

export const chatLinkFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { jobId: string; id: string }) => ({ jobId: String(d?.jobId || "").slice(0, 61), id: String(d?.id || "").slice(0, 61) }))
  .handler(async ({ data, context }): Promise<{ token: string | null }> => {
    if (!(await may(context))) return { token: null };
    const { chatToken } = await import("./chat.server");
    return { token: chatToken(data.jobId, data.id) };
  });
