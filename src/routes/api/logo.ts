/* The company's logo, for its emails (lib/logo.server). Anyone who got an email opens it: no sign-in */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/logo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { logoPicture } = await import("@/lib/logo.server");
        return logoPicture(request);
      },
    },
  },
});
