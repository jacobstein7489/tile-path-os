/* (Dec 30) The mailboxes emails come in from (lib/mailin.server), for the page in Settings: which are connected in Lovable, whether each
 * one answers, and how many came in. Asked to read, it goes through what's new right away instead of within the minute. The admin only */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { BoxNow } from "./mailin.server";

export type { BoxNow };
export const mailBoxes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { read?: boolean }) => ({ read: d?.read === true }))
  .handler(async ({ data, context }): Promise<{ ok: true; boxes: BoxNow[] } | { ok: false; why: string }> => {
    const { data: rows } = await (context as any).supabase.from("user_roles").select("role").eq("user_id", (context as any).userId);
    if (!((rows || []) as { role: string }[]).some((r) => r.role === "admin")) return { ok: false, why: "Only the admin" };
    const { boxesStatus, mailInNow } = await import("./mailin.server");
    if (data.read) await mailInNow(undefined, Date.now(), 8_000).catch((e) => console.error("mail in, asked", e));
    return { ok: true, boxes: await boxesStatus() };
  });
