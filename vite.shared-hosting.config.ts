import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { publicPaths } from "./scripts/shared-hosting-routes.mjs";

// Separate from vite.config.ts: build-time SSR only, no production worker/server.
export default defineConfig({
  nitro: false,
  envDefine: false,
  tanstackStart: {
    server: { entry: "server" },
    // Installed prerenderer deduplicates paths; avoid colliding with public '/'.
    spa: { enabled: true, maskPath: "/portal" },
    pages: publicPaths.map((path: string) => ({ path })),
    prerender: {
      enabled: true,
      autoStaticPathsDiscovery: false,
      crawlLinks: false,
      failOnError: true,
      concurrency: 4,
    },
    // Existing robots.txt is retained; no production origin has been confirmed.
    sitemap: { enabled: false },
  },
  vite: {
    base: "/",
    envPrefix: "BLITZ_PUBLIC_UNUSED_",
    build: { outDir: "dist/shared-hosting-build", sourcemap: false },
  },
});
