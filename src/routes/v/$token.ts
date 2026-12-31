/* (Dec 9) A site visit — the page the email to the job's people links to (lib/visit.server): the day's videos, where
 * every room is, what it's waiting for. No sign-in: the link is the key */
import { createFileRoute } from "@tanstack/react-router";

const tokenOf = (request: Request) => decodeURIComponent(new URL(request.url).pathname.split("/").filter(Boolean).pop() || "");

export const Route = createFileRoute("/v/$token")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { visitPage } = await import("@/lib/visit.server");
        return visitPage(tokenOf(request), Number(new URL(request.url).searchParams.get("look")) || 0);
      },
    },
  },
});
