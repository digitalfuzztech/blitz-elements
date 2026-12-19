import assert from "node:assert/strict";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import {
  applicationPaths,
  legacyRedirects,
  publicPaths,
} from "./shared-hosting-routes.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = resolve(root, "dist/shared-hosting-build/client");
const target = resolve(root, "dist/shared-hosting");
assert.equal(target, join(root, "dist", "shared-hosting"));

export async function filesIn(directory) {
  const result = [];
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isSymbolicLink())
      throw new Error("Symlinks are not public assets");
    if (item.isDirectory()) result.push(...(await filesIn(path)));
    else result.push(path);
  }
  return result;
}

// Fail before packaging if the build emits private files or unreviewed formats.
for (const path of await filesIn(source)) {
  assert.match(
    path,
    /\.(html|js|css|png|jpe?g|webp|avif|svg|ico|woff2?|ttf|pdf|xml|txt)$/i,
  );
  assert.doesNotMatch(
    path,
    /(?:^|[/\\])(?:server|_ssr|\.env|node_modules)(?:[/\\]|$)/,
  );
  if (/\.(html|js|css)$/.test(path)) {
    const content = await readFile(path, "utf8");
    assert.doesNotMatch(
      content,
      /sourceMappingURL|DB_PASSWORD|MAIL_PASSWORD|MFA_ENCRYPTION_KEY|BLITZ_ENV_FILE|DATABASE_URL|AUTH_SECRET|MIGRATION_DB_PASSWORD|cloudflare:|node:fs|env\.server/,
      `Unexpected private/runtime marker in ${path}`,
    );
  }
}
for (const path of publicPaths) {
  const html = await readFile(join(source, path, "index.html"), "utf8");
  assert.match(html, /<h1[\s>]/, `${path} meaningful prerender`);
  assert.match(html, /<title>/, `${path} metadata`);
}
const shell = await readFile(join(source, "_shell.html"), "utf8");
assert.match(shell, /src="\/assets\/[^\"]+\.js"/);
assert.doesNotMatch(shell, /<table|<fieldset|userId|businessId/);

// Only this generated, workspace-contained package is replaced. Never host files.
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
const privateShell = shell
  .replace(/<title>[^<]*<\/title>/, "<title>Blitz Elements</title>")
  .replace(
    "</head>",
    '<meta name="robots" content="noindex, nofollow"/></head>',
  );
await writeFile(join(target, "_shell.html"), privateShell);
await writeFile(
  join(target, "404.html"),
  privateShell.replace(
    /<title>[^<]*<\/title>/,
    "<title>Page not found | Blitz Elements</title>",
  ),
);
await writeFile(
  join(target, "api-unavailable.json"),
  JSON.stringify({
    error: { code: "api_unconfigured", message: "PHP API is not installed." },
  }) + "\n",
);

const escape = (path) =>
  path.replace(/^\//, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const rules = [
  "# Generated for domain-root Apache 2.4 hosting. Review host directives before upload.",
  "Options -Indexes -MultiViews",
  "DirectoryIndex index.html",
  "ErrorDocument 404 /404.html",
  "ErrorDocument 503 /api-unavailable.json",
  '<Files "api-unavailable.json">',
  "  ForceType application/json",
  "</Files>",
  "<IfModule mod_headers.c>",
  '<Files "api-unavailable.json">',
  'Header always set Cache-Control "no-store"',
  "</Files>",
  '<FilesMatch "-[A-Za-z0-9_-]{8}\\.(?:js|css|webp|png|svg|woff2)$|-[a-f0-9]{12}\\.woff2$">',
  'Header set Cache-Control "public, max-age=31536000, immutable"',
  "</FilesMatch>",
  '<Files "_shell.html">',
  'Header always set Cache-Control "no-store"',
  'Header always set Referrer-Policy "no-referrer"',
  'Header always set X-Frame-Options "DENY"',
  "</Files>",
  "</IfModule>",
  "RewriteEngine On",
  "# Reject private files; preserve host-managed .well-known challenge directories.",
  "RewriteRule (^|/)\\.(?!well-known(?:/|$)) - [F,END]",
  "RewriteRule ^(?:backend|config|vendor|logs|sessions|migrations|src|node_modules)(?:/|$) - [F,END,NC]",
  "RewriteRule \\.(?:env|sql|log|map|bak|ini|ya?ml|tsx?|mjs)$ - [F,END,NC]",
  "# API must never reach the frontend shell. The PHP entry point is future work.",
  "RewriteCond %{DOCUMENT_ROOT}/api/index.php -f",
  "RewriteRule ^api(?:/.*)?$ api/index.php [END]",
  "RewriteRule ^api(?:/.*)?$ - [R=503,END]",
  "# Match the established redirects; preserve query strings.",
  ...Object.entries(legacyRedirects).map(
    ([from, to]) => `RewriteRule ^${escape(from)}/?$ ${to} [R=307,END]`,
  ),
  "# Prerendered public routes, without directory-slash redirects.",
  ...publicPaths.map(
    (path) =>
      `RewriteRule ^${escape(path)}/?$ ${path === "/" ? "index.html" : `${path.slice(1)}/index.html`} [END]`,
  ),
  "# Preserve actual files and directories, including unrelated host-managed files.",
  "RewriteCond %{REQUEST_FILENAME} -f [OR]",
  "RewriteCond %{REQUEST_FILENAME} -d",
  "RewriteRule ^ - [END]",
  "# Only existing platform routes get the non-personalized shell.",
  `RewriteRule ^(?:${applicationPaths.map(escape).join("|")})/?$ _shell.html [END]`,
  "# Unknown routes/assets retain a real HTTP 404 with the React not-found shell.",
  "RewriteRule ^ - [R=404,END]",
];
await writeFile(join(target, ".htaccess"), rules.join("\n") + "\n");
console.log(
  `Packaged ${publicPaths.length} public HTML pages and a platform shell in dist/shared-hosting.`,
);
