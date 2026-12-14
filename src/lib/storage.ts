/* (Dec 13, Jacob: "How come I can't upload videos") The files' bucket was made taking 50 MB a file — a minute of phone
 * video is more. The first time one is too big, the bucket's own limit comes off (from the server: only someone on the
 * team can ask). The app's storage limit is the one then: on Lovable Cloud, 2 GB a file unless it's changed under
 * More → Storage → Upload size limit. The same as the migration of Dec 13, for a database that hasn't had it yet */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BUCKET = "tileos-files";

export const filesNoCap = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: boolean; why?: string }> => {
    /* only the team: someone the admin let in has a role */
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!roles?.length) return { ok: false, why: "denied" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const st = (supabaseAdmin as any).storage;
    const { data: b, error } = await st.getBucket(BUCKET);
    if (error || !b) return { ok: false, why: error?.message || "no bucket" };
    const was = b.file_size_limit;
    if (was == null) return { ok: true };
    /* none of its own; where that can't be, the most it takes — checked: it's bigger now */
    for (const limit of [null, "5GB", "2GB", "1GB", "500MB"]) {
      const { error: e } = await st.updateBucket(BUCKET, { public: !!b.public, fileSizeLimit: limit, allowedMimeTypes: b.allowed_mime_types || undefined });
      if (e) continue;
      const { data: now } = await st.getBucket(BUCKET);
      if (now && (now.file_size_limit == null || Number(now.file_size_limit) > Number(was))) return { ok: true };
    }
    return { ok: false, why: "unchanged" };
  });
