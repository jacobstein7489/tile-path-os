/* (Dec 8) The link to an installer's list page (lib/list.server): made on the server — only someone on the team can
 * ask for one. With it, the list as it's sent (kept for the page). The page itself needs no sign-in: the link is the key */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanSentList, type SentList } from "./listtypes";

export const listLinkFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { who: string; list?: SentList }) => {
    const who = String(d?.who || "");
    if (!/^[\w-]{1,40}$/.test(who)) throw new Error("Bad person");
    return { who, list: cleanSentList(d?.list) };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; token: string } | { ok: false; why: "denied" | "nokey" }> => {
    /* only the team: someone the admin let in has a role */
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!roles?.length) return { ok: false, why: "denied" };
    const { listToken, saveList } = await import("./list.server");
    const token = listToken(data.who);
    if (!token) return { ok: false, why: "nokey" };
    /* the list as it's sent: what his page shows (not kept: the page shows his touch-ups, the way it did before) */
    if (data.list) await saveList(data.who, data.list).catch((e) => console.error("list not kept", e));
    return { ok: true, token };
  });
