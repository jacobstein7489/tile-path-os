/* (Dec 8) An installer's list — the page his WhatsApp link opens (lib/list.server): each job, what's still open on it,
 * the touch-ups' photos and videos, and Done to tap on each as he finishes it. No sign-in: the link is the key */
import { createFileRoute } from "@tanstack/react-router";

const tokenOf = (request: Request) => decodeURIComponent(new URL(request.url).pathname.split("/").filter(Boolean).pop() || "");

export const Route = createFileRoute("/l/$token")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const [{ listPage }, { byPerson }] = await Promise.all([import("@/lib/list.server"), import("@/lib/poline")]);
        return listPage(tokenOf(request), { person: byPerson(request.headers.get("user-agent")) });
      },
      POST: async ({ request }) => {
        const { listTick } = await import("@/lib/list.server");
        let form: FormData | null = null;
        try { form = await request.formData(); } catch { /* not a form */ }
        return listTick(tokenOf(request), { done: String(form?.get("done") || "") || undefined, undo: String(form?.get("undo") || "") || undefined });
      },
    },
  },
});
