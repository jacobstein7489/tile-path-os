/* (Dec 25) An installer's PO — the page his WhatsApp or email link opens (lib/po.server): the work, his pay, Accept, or
 * no with why. No sign-in: the link is the key */
import { createFileRoute } from "@tanstack/react-router";

const tokenOf = (request: Request) => decodeURIComponent(new URL(request.url).pathname.split("/").filter(Boolean).pop() || "");

export const Route = createFileRoute("/p/$token")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { poPage } = await import("@/lib/po.server");
        const q = new URL(request.url).searchParams;
        return poPage(tokenOf(request), { changed: q.has("changed"), failed: q.has("failed") });
      },
      POST: async ({ request }) => {
        const { poAnswer } = await import("@/lib/po.server");
        let form: FormData | null = null;
        try { form = await request.formData(); } catch { /* not a form */ }
        const v = (k: string) => String(form?.get(k) || "");
        return poAnswer(tokenOf(request), { answer: v("answer"), rev: v("rev"), reason: v("reason"), note: v("note") });
      },
    },
  },
});
