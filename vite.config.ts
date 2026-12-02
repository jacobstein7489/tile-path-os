// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// when this copy of Tile OS was built — the account menu shows it, so it's clear whether the live link is up to date
const BUILT = new Date().toISOString();

export default defineConfig({
  vite: { define: { __BUILT__: JSON.stringify(BUILT) } },
  plugins: [
    {
      // /version.json next to the app's files: the open app asks for it (when it opens, comes back on screen, and every
      // minute) and moves to a newer version by itself the moment one is published (src/tileos/lib/device.ts)
      name: "tileos-version-file",
      apply: "build",
      generateBundle() {
        const env = (this as unknown as { environment?: { name?: string } }).environment;
        if (env?.name && env.name !== "client") return;
        this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ built: BUILT }) });
      },
    },
  ],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
