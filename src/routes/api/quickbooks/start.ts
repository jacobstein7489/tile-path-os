/* (Dec 9) The link the admin sends to the company's QuickBooks admin: still good, it goes on to Intuit's page (they sign
 * in with their own QuickBooks login, pick the company, click Connect); used or past its two days, a page says so. */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/quickbooks/start")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { readConn, stateGood, isLink, authorizeUrl, qbPage } = await import("@/lib/quickbooks.server");
        const url = new URL(request.url);
        const s = url.searchParams.get("s") || "";
        try {
          const c = await readConn();
          if (c?.refresh_token && !stateGood(c, s)) return qbPage("QuickBooks is already connected", "Nothing more to do here. You can close this page.", 200, true);
          if (!isLink(s) || !stateGood(c, s)) return qbPage("This link has expired", "Ask for a new one. It’s made in Tile OS, under Settings, then QuickBooks.", 410);
          return new Response(null, { status: 302, headers: { Location: await authorizeUrl(c?.origin || url.origin, s), "Cache-Control": "no-store" } });
        } catch (e) {
          console.error("QuickBooks link failed", e);
          return qbPage("Something went wrong", "Try the link again in a minute.", 500);
        }
      },
    },
  },
});
