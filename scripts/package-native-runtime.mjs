import { build } from "esbuild";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const server = join(root, ".output", "server");
await readFile(join(server, "index.mjs")); // Packaging only follows a successful Nitro build.
for (const name of ["hash-wasm", "bcryptjs"]) {
  await mkdir(join(server, "node_modules"), { recursive: true });
  await cp(
    join(root, "node_modules", name),
    join(server, "node_modules", name),
    { recursive: true, dereference: true },
  );
}
const operators = join(server, "operators");
await mkdir(operators, { recursive: true });
await build({
  entryPoints: {
    backend: join(root, "scripts", "backend.ts"),
    database: join(root, "scripts", "database.ts"),
    config: join(root, "src", "backend", "config.ts"),
    worker: join(root, "scripts", "mail-worker.ts"),
    operator: join(root, "scripts", "operator.mjs"),
    mail: join(root, "scripts", "mail.mjs"),
  },
  outdir: operators,
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  banner: {
    js: "import {createRequire as __operatorCreateRequire} from 'node:module';const require=__operatorCreateRequire(import.meta.url);",
  },
  legalComments: "eof",
  logLevel: "warning",
});
await cp(join(root, "backend", "migrations"), join(operators, "migrations"), {
  recursive: true,
});
const forbidden = [];
async function inspect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (
      entry.name === "argon2" ||
      entry.name.startsWith(".argon2-") ||
      entry.name.endsWith(".node")
    )
      forbidden.push(path);
    if (entry.isDirectory()) await inspect(path);
  }
}
await inspect(server);
if (forbidden.length)
  throw Error(
    "Native runtime packaging rejected an unexpected native binary/addon.",
  );
await writeFile(
  join(operators, "README.txt"),
  "Private CLI: node server/operators/backend.mjs COMMAND FLAGS\nSupply production process environment or node --env-file=/PRIVATE/runtime.env. Never expose this directory as public static content. No automatic initialization occurs.\n",
);
console.log(
  "Packaged portable password libraries and private Node operator tools inside .output/server; no native addons present.",
);

await import("./verify-build-secrets.mjs");
