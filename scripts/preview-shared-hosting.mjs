import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applicationPaths,
  legacyRedirects,
  publicPaths,
} from "./shared-hosting-routes.mjs";

const directory = resolve(
  fileURLToPath(new URL("../dist/shared-hosting/", import.meta.url)),
);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

// Local test tooling only. This emulates the proposed route policy, not Apache/PHP.
export function createStaticPreview() {
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      const pathname = decodeURIComponent(url.pathname);
      const path = pathname.replace(/\/$/, "") || "/";
      if (
        /(^|\/)\.(?!well-known(?:\/|$))|^\/(backend|config|vendor|logs|sessions|migrations|src|node_modules)(\/|$)|\.(env|sql|log|map|bak|ini|ya?ml|tsx?|mjs)$/i.test(
          path,
        )
      ) {
        response.writeHead(403);
        response.end();
        return;
      }
      if (path === "/api" || path.startsWith("/api/")) {
        response.writeHead(503, {
          "content-type": "application/json",
          "cache-control": "no-store",
        });
        response.end(
          await readFile(resolve(directory, "api-unavailable.json")),
        );
        return;
      }
      if (Object.hasOwn(legacyRedirects, path)) {
        response.writeHead(307, {
          location: legacyRedirects[path] + url.search,
        });
        response.end();
        return;
      }
      let status = 200;
      let file;
      if (publicPaths.includes(path))
        file = resolve(directory, `.${path}/index.html`);
      else if (applicationPaths.includes(path))
        file = resolve(directory, "_shell.html");
      else {
        file = resolve(directory, `.${pathname}`);
        if (!file.startsWith(directory + sep) && file !== directory)
          throw new Error("Invalid path");
        try {
          if ((await stat(file)).isDirectory())
            file = resolve(file, "index.html");
          await stat(file);
        } catch {
          file = resolve(directory, "404.html");
          status = 404;
        }
      }
      const body = await readFile(file);
      const immutable =
        /^\/assets\/[^/]+-[\w-]{8}\.[a-z0-9]+$/.test(pathname) ||
        /^\/fonts\/[^/]+-[a-f0-9]{12}\.woff2$/.test(pathname);
      response.writeHead(status, {
        "content-type": types[extname(file)] ?? "application/octet-stream",
        "cache-control":
          applicationPaths.includes(path) ||
          path === "/_shell.html" ||
          path === "/api-unavailable.json"
            ? "no-store"
            : immutable
              ? "public, max-age=31536000, immutable"
              : "no-cache",
      });
      response.end(request.method === "HEAD" ? undefined : body);
    } catch {
      response.writeHead(400);
      response.end("Invalid request");
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? 4174);
  createStaticPreview().listen(port, "127.0.0.1", () =>
    console.log(`Static-only preview: http://127.0.0.1:${port}`),
  );
}
