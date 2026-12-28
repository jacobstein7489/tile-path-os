/* (Dec 28) The company's logo on top of every email, changed in Settings → Email. An email can't open a file from the
 * company's storage, so it's served from an address of its own (/api/logo). None kept, or it can't be read: the usual one */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "tileos-files";
const AT = "company/email-logo.png";
const files = () => (supabaseAdmin as any).storage.from(BUCKET);

export async function keepLogo(png: Uint8Array): Promise<void> {
  const { error } = await files().upload(AT, new Blob([png as any], { type: "image/png" }), { upsert: true, contentType: "image/png", cacheControl: "300" });
  if (error) throw new Error(error.message);
}
export async function logoPicture(request: Request): Promise<Response> {
  try {
    const { data, error } = await files().download(AT);
    if (!error && data) return new Response(await data.arrayBuffer(), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
  } catch { /* the usual one */ }
  return Response.redirect(new URL("/logo-email.png", request.url).toString(), 302);
}
