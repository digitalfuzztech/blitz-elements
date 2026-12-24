import { defineConfig } from "./scripts/vite-config.ts";
export default defineConfig({
  nitro: { preset: "node-server" },
  vite: {
    envDir: false,
    envPrefix: [],
    server: { host: "127.0.0.1" },
    plugins: [
      {
        name: "development-origin",
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const origin = new URL(
              process.env["APP_URL"] ?? "http://localhost:3001",
            );
            const host = req.headers.host ?? "";
            if (host === origin.host) {
              next();
              return;
            }
            const actual = server.httpServer?.address();
            const port = typeof actual === "object" && actual ? actual.port : 0;
            if (!/^(?:localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host)) {
              res.writeHead(421);
              res.end("Development requires a loopback host.");
              return;
            }
            if (req.method !== "GET" && req.method !== "HEAD") {
              res.writeHead(409, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  error: {
                    code: "canonical_origin_required",
                    message: "Open " + origin.origin,
                  },
                }),
              );
              return;
            }
            res.writeHead(307, {
              Location: new URL(req.url ?? "/", origin).href,
            });
            res.end();
          });
        },
      },
    ],
  },
});
