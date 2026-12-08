/* (Dec 8) An installer's touch-ups, with their photos and videos — the page his WhatsApp link opens (lib/list.server).
 * No sign-in: the link is the key */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/l/$token")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listPage } = await import("@/lib/list.server");
        const token = decodeURIComponent(new URL(request.url).pathname.split("/").filter(Boolean).pop() || "");
        return listPage(token);
      },
    },
  },
});
