/* Intuit sends the admin back here after he connects QuickBooks: the one-time word is checked, the company's tokens are
 * kept on the server, and he lands back on Settings → Connections. (Dec 9) Someone who came from a link the admin sent
 * (a QuickBooks admin who isn't signed in to Tile OS) gets a page that says how it went instead. */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/quickbooks/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { readConn, writeConn, exchangeCode, stateGood, isLink, qbPage } = await import("@/lib/quickbooks.server");
        const url = new URL(request.url);
        const code = url.searchParams.get("code") || "";
        const realmId = url.searchParams.get("realmId") || "";
        const state = url.searchParams.get("state") || "";
        const link = isLink(state);
        const back = (how: string) => {
          if (link) {
            if (how === "qb-ok") return qbPage("QuickBooks is connected", "Cobblestone’s QuickBooks is now connected to Tile OS. You can close this page.", 200, true);
            if (how === "qb-no") return qbPage("QuickBooks wasn’t connected", "It was cancelled on the QuickBooks page. Open the link again to connect.", 200);
            if (how === "qb-expired") return qbPage("This link has expired", "Ask for a new one. It’s made in Tile OS, under Settings, then QuickBooks.", 410);
            return qbPage("QuickBooks didn’t connect", "Something went wrong on the way back from QuickBooks. Open the link again in a minute.", 500);
          }
          return new Response(null, { status: 302, headers: { Location: `${url.origin}/#/settings/${how}/connections` } });
        };
        if (url.searchParams.get("error")) return back("qb-no");
        try {
          const c = await readConn();
          if (!code || !realmId || !stateGood(c, state)) return back("qb-expired");
          await exchangeCode(c?.origin || url.origin, code, realmId);
          return back("qb-ok");
        } catch (e) {
          console.error("QuickBooks connect failed", e);
          /* the admin's own try: its one-time word is spent. A link stays good for another try, until its day */
          if (!link) try { await writeConn({ state: null, state_expires: null }); } catch { /* fine */ }
          return back("qb-fail");
        }
      },
    },
  },
});
