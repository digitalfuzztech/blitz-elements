import { loadNativeEnvironment } from "./native-environment.mjs";
import { spawn } from "node:child_process";
function assertDevelopmentSelection() {
  if (
    (process.env.BLITZ_TEST_CONFIG_FILE ||
      process.env.APP_ENV === "test" ||
      process.env.BLITZ_PHASE3_TEST_AUTHORIZED === "1" ||
      process.env.BLITZ_MIGRATION_TEST_AUTHORIZED === "1") &&
    process.env.BLITZ_DEV_ISOLATED_AUTHORIZED !== "1"
  )
    throw Error(
      "Isolated development selection requires explicit BLITZ_DEV_ISOLATED_AUTHORIZED=1. Remove stale test variables for ordinary npm run dev.",
    );
}
assertDevelopmentSelection();
loadNativeEnvironment();
assertDevelopmentSelection();
delete process.env.BLITZ_LEGACY_PHP;
delete process.env.BLITZ_LOCAL_PHP_PORT;
process.env.BLITZ_NODE_RUNTIME = "1";
await new Promise((resolve, reject) => {
  const check = spawn(
    process.execPath,
    ["--import", "tsx", "scripts/native-dev-preflight.ts"],
    { stdio: "inherit", detached: false, windowsHide: true },
  );
  check.once("error", reject);
  check.once("exit", (code) =>
    code === 0
      ? resolve()
      : reject(Error("Native development preflight failed.")),
  );
});
const { createServer } = await import("vite");
const server = await createServer({
  envDir: false,
  server: { host: "127.0.0.1", port: 3001, strictPort: true },
});
let closing = false;
let mailWorker;
async function close() {
  if (closing) return;
  closing = true;
  if (mailWorker && mailWorker.exitCode === null) {
    mailWorker.kill("SIGTERM");
    await Promise.race([
      new Promise((resolve) => mailWorker.once("exit", resolve)),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
    if (mailWorker.exitCode === null) mailWorker.kill("SIGKILL");
  }
  await server.close();
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => void close());
try {
  await server.listen();
  if (
    (process.env.BLITZ_PHASE3_TEST_AUTHORIZED === "1" &&
      process.env.BLITZ_TEST_CONFIG_FILE) ||
    process.env.BLITZ_DEVELOPMENT_CHECKOUT_AUTHORIZED === "1"
  ) {
    mailWorker = spawn(
      process.execPath,
      ["--import", "tsx", "scripts/phase3-mail-worker.ts"],
      { stdio: "inherit", detached: false, windowsHide: true },
    );
    mailWorker.once("exit", (code) => {
      if (!closing) {
        console.error(
          "Phase 3 mail worker stopped. Check private delivery configuration.",
        );
        process.exitCode = code || 1;
        void close();
      }
    });
    mailWorker.once("error", () => {
      console.error("Phase 3 mail worker could not start.");
      process.exitCode = 1;
      void close();
    });
  }
  server.printUrls();
} catch (error) {
  await close();
  console.error(
    error instanceof Error ? error.message : "Native startup failed.",
  );
  process.exitCode = 1;
}
