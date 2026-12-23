/* (Dec 22) WhatsApp in. Telnyx posts here each message sent to the company's WhatsApp number (Telnyx portal →
 * Messaging → WhatsApp: the webhook URL Settings → WhatsApp shows). It's checked, kept as a line in the Inbox, and the
 * office's app does the rest (features/wain): the person it's from, the photos and voice notes kept, a voice note in
 * words, and the to-dos it asks for (one Undo). Answered fast: Telnyx waits two seconds at most. */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/whatsapp")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { takeWhatsApp } = await import("@/lib/whatsapp.server");
        return takeWhatsApp(request);
      },
      /* (the address works: say so — nothing else) */
      GET: async () => Response.json({ ok: true, what: "Tile OS · WhatsApp in" }),
    },
  },
});
