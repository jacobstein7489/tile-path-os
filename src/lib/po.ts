/* (Dec 25) The link to an installer's PO page (lib/po.server): made on the server, only for the office */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PAGES } from "./poline";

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

/** (Dec 31) the link to an installer's page for his bills: his alone, the same one every week (lib/bill.server) */
export const billLinkFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { crew: string }) => { const crew = String(d?.crew || ""); if (!/^[\w-]{1,40}$/.test(crew)) throw new Error("Bad installer"); return { crew }; })
  .handler(async ({ data, context }): Promise<{ ok: true; token: string } | { ok: false }> => {
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!(roles || []).some((r: { role: string }) => ["admin", "gm", "pm", "site_manager", "office_coordinator", "accounting"].includes(r.role))) return { ok: false };
    const { billToken } = await import("./bill.server");
    const token = billToken(data.crew);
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

/** the links go to the published site, whatever this copy runs on (Lovable's preview is ahead of it until it's published):
 *  does it have the pages? It can't be reached to ask: yes, so nothing's held back for nothing */
export const pagesLive = createServerFn({ method: "GET" }).handler(async (): Promise<{ live: boolean }> => {
  try {
    const r = await fetch("https://cobblestone.lovable.app/p/ready", { signal: AbortSignal.timeout(6000), headers: { accept: "text/plain" }, cache: "no-store" });
    if (r.status >= 500 || r.status === 403 || r.status === 429) return { live: true };
    return { live: (await r.text()).includes(PAGES) };
  } catch { return { live: true }; }
});
