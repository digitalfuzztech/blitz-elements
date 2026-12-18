// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  vite: {
    plugins: [
      {
        name: "canonical-local-origin",
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const address = server.httpServer?.address();
            const port =
              typeof address === "object" && address ? address.port : 0;
            if (port && req.headers.host === `127.0.0.1:${port}`) {
              const base = `http://localhost:${port}`;
              const url = new URL(req.url ?? "/", base);
              res.writeHead(307, {
                Location: url.origin === base ? url.href : base,
              });
              res.end();
              return;
            }
            next();
          });
        },
      },
    ],
    server: {
      proxy: {
        "^/api(?:/|$)": {
          target: `http://127.0.0.1:${Number(process.env["BLITZ_LOCAL_PHP_PORT"] ?? "8082")}`,
          changeOrigin: false,
        },
      },
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
