import assert from "node:assert/strict";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "dist/deployment");
assert.equal(output, join(root, "dist", "deployment"));
await readFile(join(root, "dist/shared-hosting/index.html"));
await readFile(join(root, "backend/vendor/autoload.php"));
await rm(output, { recursive: true, force: true });
await mkdir(join(output, "public/api"), { recursive: true });
await cp(join(root, "dist/shared-hosting"), join(output, "public"), {
  recursive: true,
});
const privateRoot = join(output, "private/backend");
await mkdir(privateRoot, { recursive: true });
for (const name of [
  "bootstrap.php",
  "src",
  "resources",
  "migrations",
  "bin",
  "vendor",
  "composer.json",
  "composer.lock",
])
  await cp(join(root, "backend", name), join(privateRoot, name), {
    recursive: true,
  });
// Production artifact has no local database exceptions or development bootstrap commands.
const bootstrapPath = join(privateRoot, "bootstrap.php");
await writeFile(
  bootstrapPath,
  (await readFile(bootstrapPath, "utf8")).replace(
    "declare(strict_types=1);",
    "declare(strict_types=1);\ndefine('BLITZ_DEPLOYMENT_ARTIFACT',true);",
  ),
);
const configPath = join(privateRoot, "src/Config/Config.php");
const productionConfig = (await readFile(configPath, "utf8")).replace(
  /public function (localXamppRuntime|foundationLocal)\(\): bool \{[\s\S]*?\n    \}/g,
  "public function $1(): bool { return false; }",
);
assert.doesNotMatch(
  productionConfig,
  /FOUNDATION_LOCAL_XAMPP|LOCAL_XAMPP_RUNTIME/,
);
await writeFile(configPath, productionConfig);
for (const name of [
  "local-setup.php",
  "foundation-local.php",
  "foundation-health.php",
  "owner-local.php",
  "owner-seed.php",
  "owner-mail-loop.php",
  "owner-smtp-probe.php",
  "dev-router.php",
]) {
  await rm(join(privateRoot, "bin", name), { force: true });
}
await writeFile(
  join(output, "public/api/index.php"),
  `<?php
declare(strict_types=1);
// Private backend must be outside the document root.
$backend = getenv('BLITZ_BACKEND_PATH') ?: dirname(__DIR__, 2) . '/private/backend';
if (!is_file($backend . '/bootstrap.php')) {
    http_response_code(503); header('Content-Type: application/json'); header('Cache-Control: no-store');
    echo '{"error":{"code":"api_unconfigured","message":"Private API is not installed."}}'; exit;
}
require $backend . '/bootstrap.php';
(new \\Blitz\\Http\\Application())->run();
`,
);
async function inspectSecrets(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    assert.doesNotMatch(
      entry.name,
      /^(?:\.env(?:\..*)?|[^/]*\.env|owner(?:-mail)?\.php|private\.php)$/i,
      "Private configuration in package",
    );
    if (entry.isDirectory()) await inspectSecrets(path);
  }
}
await inspectSecrets(output);
async function inspect(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await inspect(path);
    else if (path.endsWith(".php"))
      assert.equal(path, join(output, "public/api/index.php"));
    else assert.doesNotMatch(entry.name, /\.env|\.sql$|\.map$/);
  }
}
await inspect(join(output, "public"));
console.log(
  "Deployment candidate packaged: dist/deployment/public + dist/deployment/private/backend. No credentials, migrations executed, or deployment performed.",
);
