/* (Dec 25) The link to an installer's PO page (lib/po.server): made on the server, only for the office */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const poLinkFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; crew: string }) => {
    const id = String(d?.id || ""), crew = String(d?.crew || "");
    if (!/^[\w-]{1,40}$/.test(id) || !/^[\w-]{1,40}$/.test(crew)) throw new Error("Bad PO");
    return { id, crew };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; token: string } | { ok: false }> => {
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!(roles || []).some((r: { role: string }) => ["admin", "gm", "pm", "sales", "estimator", "site_manager", "office_coordinator"].includes(r.role))) return { ok: false };
    const { poToken } = await import("./po.server");
    const token = poToken(data.id, data.crew);
    return token ? { ok: true, token } : { ok: false };
  });

/** (Dec 26) the link to the page someone looks a PO over on, or an installer says if he can do a job on */
export const poPageLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; crew?: string }) => {
    const id = String(d?.id || ""), crew = d?.crew ? String(d.crew) : undefined;
    if (!/^[\w-]{1,40}$/.test(id) || (crew && !/^[\w-]{1,40}$/.test(crew))) throw new Error("Bad PO");
    return { id, crew };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; token: string } | { ok: false }> => {
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!(roles || []).some((r: { role: string }) => ["admin", "gm", "pm", "sales", "estimator", "site_manager", "office_coordinator"].includes(r.role))) return { ok: false };
    const { askToken, checkToken } = await import("./pocheck.server");
    const token = data.crew ? askToken(data.id, data.crew) : checkToken(data.id);
    return token ? { ok: true, token } : { ok: false };
  });
