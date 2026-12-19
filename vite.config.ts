import { defineConfig } from "./scripts/vite-config.ts";

export default defineConfig({
  // Hostinger production target. Release remains gated on complete backend parity.
  nitro: { preset: "node-server" },
  vite: {
    // Native secrets come from the private runtime loader. A retained legacy
    // repository .env must not inject conflicting database aliases or keys.
    envDir: process.env["BLITZ_LEGACY_PHP"] === "1" ? "." : false,
    plugins: [
      {
        name: "canonical-local-origin",
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const address = server.httpServer?.address();
            const port =
              typeof address === "object" && address ? address.port : 0;
            const host = req.headers.host ?? "";
            if (
              process.env["BLITZ_NODE_RUNTIME"] === "1" &&
              process.env["APP_ENV"] === "test"
            ) {
              next();
              return;
            }
            const loopback = /^(?:localhost|127\.0\.0\.1):\d+$/.test(host);
            if (!loopback) {
              res.writeHead(421, { "Content-Type": "text/plain" });
              res.end("Local development requires a loopback hostname.");
              return;
            }
            const backendPort = Number(
              process.env["BLITZ_LOCAL_PHP_PORT"] ?? "8083",
            );
            const isolated =
              process.env["BLITZ_LEGACY_PHP"] === "1" &&
              port === 3002 &&
              backendPort !== 8082 &&
              backendPort !== 8083 &&
              Boolean(process.env["BLITZ_LOCAL_PHP_PORT"]);
            if (req.url === "/__blitz-local-runtime") {
              res.writeHead(200, {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
              });
              res.end(
                JSON.stringify({
                  project: "blitz-elements-foundation",
                  port,
                  canonicalOrigin: "http://localhost:3001",
                  isolated,
                }),
              );
              return;
            }
            if (
              loopback &&
              port &&
              ((!isolated && port !== 3001) || host === `127.0.0.1:${port}`)
            ) {
              const base = isolated
                ? "http://localhost:3002"
                : "http://localhost:3001";
              const url = new URL(req.url ?? "/", base);
              if (!["GET", "HEAD"].includes(req.method ?? "GET")) {
                res.writeHead(409, {
                  "Content-Type": "application/json",
                  "Cache-Control": "no-store",
                });
                res.end(
                  JSON.stringify({
                    error: {
                      code: "canonical_origin_required",
                      message: "Open http://localhost:3001 to sign in.",
                    },
                  }),
                );
                return;
              }
              res.writeHead(307, {
                Location: url.origin === base ? url.href : base,
                "Cache-Control": "no-store",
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
      host: "127.0.0.1",
      proxy:
        process.env["BLITZ_LEGACY_PHP"] === "1"
          ? {
              "^/api(?:/|$)": {
                target: `http://127.0.0.1:${Number(process.env["BLITZ_LOCAL_PHP_PORT"] ?? "8083")}`,
                changeOrigin: false,
              },
            }
          : {},
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
