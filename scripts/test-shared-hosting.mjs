import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createStaticPreview } from "./preview-shared-hosting.mjs";
import {
  applicationPaths,
  legacyRedirects,
  publicPaths,
} from "./shared-hosting-routes.mjs";

const root = fileURLToPath(new URL("../dist/shared-hosting/", import.meta.url));
const server = createStaticPreview();
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
const assets = new Set();
try {
  for (const path of publicPaths) {
    // Two independent requests simulate initial load and refresh at HTTP level.
    for (let pass = 0; pass < 2; pass++) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 200, path);
      const html = await response.text();
      assert.match(html, /<h1[\s>]/);
      assert.match(html, /<footer[\s>]/);
      assert.match(html, /<title>[^<]+<\/title>/);
      assert.match(html, /name="description"/);
      assert.match(html, /rel="canonical"/);
      assert.match(html, /property="og:title"/);
      assert.match(html, /aria-label="Checking account session"/);
      assert.doesNotMatch(html, /href="\/admin\/(?:internal|products)"/);
      assert.doesNotMatch(html, /"csrfToken"|"contactEmail"|"userId"/);
      for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g))
        assets.add(match[1]);
    }
  }
  for (const path of applicationPaths) {
    for (let pass = 0; pass < 2; pass++) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get("cache-control"), "no-store", path);
      const html = await response.text();
      assert.match(html, /noindex, nofollow/);
      assert.doesNotMatch(html, /userId|businessId|<table|<fieldset/);
      assert.match(html, /type="module"/);
    }
  }
  for (const [from, to] of Object.entries(legacyRedirects)) {
    const response = await fetch(origin + from + "?source=bookmark", {
      redirect: "manual",
    });
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("location"), to + "?source=bookmark");
  }
  for (const path of [
    "/unknown-route",
    "/products/unknown",
    "/services/unknown",
    "/industries/unknown",
    "/solutions/unknown",
    "/app/task-manager/unknown",
    "/assets/missing.js",
  ]) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
  for (const path of ["/api", "/api/v1/session", "/api/unknown"]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(response.headers.get("content-type"), /application\/json/);
    assert.equal((await response.json()).error.code, "api_unconfigured");
  }
  for (const path of [
    "/.env",
    "/.git/config",
    "/database.sql",
    "/assets/private.js.map",
    "/config/private.php",
    "/backend/bootstrap.php",
    "/vendor/autoload.php",
  ]) {
    assert.equal((await fetch(origin + path)).status, 403, path);
  }
  for (const name of await readdir(join(root, "assets")))
    assets.add(`/assets/${name}`);
  for (const path of [...assets, "/favicon.ico", "/robots.txt"]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200, path);
    if (/^\/assets\/[^/]+-[\w-]{8}\.[a-z0-9]+$/.test(path))
      assert.match(
        response.headers.get("cache-control"),
        /max-age=31536000, immutable/,
      );
    else
      assert.doesNotMatch(
        response.headers.get("cache-control") ?? "",
        /immutable/,
      );
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }
  const pdf = await fetch(
    origin + "/portfolio/downloads/Blitz-Elements-Company-Portfolio.pdf",
    { method: "HEAD" },
  );
  assert.equal(pdf.status, 200);
  assert.doesNotMatch(pdf.headers.get("cache-control") ?? "", /immutable/);
  async function inspect(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await inspect(path);
      else {
        assert.doesNotMatch(entry.name, /\.(map|php|sql|ts|tsx|mjs)$/);
        if (/\.(html|js|css)$/.test(path))
          assert.doesNotMatch(
            await readFile(path, "utf8"),
            /sourceMappingURL|DB_PASSWORD|DATABASE_URL|AUTH_SECRET|node:fs|cloudflare:/,
          );
      }
    }
  }
  await inspect(root);
  console.log(
    `Static artifact checks passed: ${publicPaths.length} public routes twice, ${applicationPaths.length} shells twice, 6 redirects, 7 HTTP 404s, 3 API exclusions, 7 private-path denials and ${assets.size + 2} assets. Apache and browser execution are separate checks.`,
  );
} finally {
  await new Promise((done) => server.close(done));
}
