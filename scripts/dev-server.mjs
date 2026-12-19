import { loadNativeEnvironment } from "./native-environment.mjs";
loadNativeEnvironment();
delete process.env.BLITZ_LEGACY_PHP;
delete process.env.BLITZ_LOCAL_PHP_PORT;
process.env.BLITZ_NODE_RUNTIME = "1";
const { createServer } = await import("vite");
const server = await createServer({
  envDir: false,
  server: { host: "127.0.0.1", port: 3001, strictPort: true },
});
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await server.close();
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => void close());
try {
  await server.listen();
  server.printUrls();
} catch (error) {
  await close();
  console.error(
    error instanceof Error ? error.message : "Native startup failed.",
  );
  process.exitCode = 1;
}
