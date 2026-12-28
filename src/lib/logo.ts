/* (Dec 28) The logo on the emails: only an admin or the office changes it. A small PNG, made small by the app */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** a PNG's first bytes: nothing else is kept, whatever it's called */
export const isPng = (b: Uint8Array) => b.length > 24 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x);
export const saveMailLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { data: string }) => {
    const m = /^data:image\/png;base64,([a-z0-9+/=]+)$/i.exec(String(d?.data || ""));
    if (!m || m[1].length > 1_400_000) throw new Error("That picture can’t be used");
    return { data: m[1] };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; v: string } | { ok: false; why: string }> => {
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!(roles || []).some((r: any) => ["admin", "gm", "office_coordinator"].includes(r.role))) return { ok: false, why: "Only an admin or the office can change it" };
    const png = Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0));
    if (!isPng(png)) return { ok: false, why: "That picture can’t be used" };
    try {
      const { keepLogo } = await import("./logo.server");
      await keepLogo(png);
      return { ok: true, v: Date.now().toString(36) };
    } catch (e: any) {
      console.error("logo not kept", e);
      return { ok: false, why: "The server couldn’t keep it" };
    }
  });
