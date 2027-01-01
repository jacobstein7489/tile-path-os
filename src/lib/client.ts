/* (Dec 31) The link to a builder's own page, and a look at it before it goes (lib/client.server): only for the office */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const OFFICE = ["admin", "gm", "pm", "sales", "estimator", "office_coordinator", "accounting"];
type Whose = { client: string } | { job: string };
const checked = (d: Whose): Whose => { const c = String((d as { client?: string })?.client || ""), j = String((d as { job?: string })?.job || ""); if (!/^[\w-]{1,60}$/.test(c || j)) throw new Error("Bad client"); return c ? { client: c } : { job: j }; };
const ours = async (context: any) => { const { data } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId); return (data || []).some((r: { role: string }) => OFFICE.includes(r.role)); };

export const clientLinkFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).validator(checked)
  .handler(async ({ data, context }): Promise<{ ok: true; token: string } | { ok: false }> => {
    if (!(await ours(context))) return { ok: false };
    const { clientToken } = await import("./client.server"), token = clientToken(data);
    return token ? { ok: true, token } : { ok: false };
  });
export const clientLookFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).validator(checked)
  .handler(async ({ data, context }): Promise<{ ok: true; html: string } | { ok: false }> => {
    if (!(await ours(context))) return { ok: false };
    try { const { clientLook } = await import("./client.server"), html = await clientLook(data); return html ? { ok: true, html } : { ok: false }; }
    catch (e) { console.error("a look at a builder's page failed", e); return { ok: false }; }
  });
