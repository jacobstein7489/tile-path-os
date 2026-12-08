/* (Dec 8) The link to an installer's touch-ups page (lib/list.server): made on the server — only someone on the team
 * can ask for one. The page itself needs no sign-in: the link is the key */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listLinkFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { who: string }) => {
    const who = String(d?.who || "");
    if (!/^[\w-]{1,40}$/.test(who)) throw new Error("Bad person");
    return { who };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; token: string } | { ok: false; why: "denied" | "nokey" }> => {
    /* only the team: someone the admin let in has a role */
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!roles?.length) return { ok: false, why: "denied" };
    const { listToken } = await import("./list.server");
    const token = listToken(data.who);
    return token ? { ok: true, token } : { ok: false, why: "nokey" };
  });
