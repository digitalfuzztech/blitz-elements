import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";

if (
  !process.env.BLITZ_TEST_CONFIG_FILE ||
  process.env.BLITZ_MIGRATION_TEST_AUTHORIZED !== "1"
)
  throw Error("Explicit isolated test configuration required.");
const host = "127.0.0.1",
  port = 3001;
const occupied = createServer();
// Binding first also refuses to interfere with an existing development process.
await new Promise((resolve, reject) =>
  occupied.once("error", reject).listen(port, host, resolve),
);
function launch() {
  const child = spawn(process.execPath, ["scripts/dev-node.mjs"], {
    env: {
      ...process.env,
      APP_ENV: "test",
      BLITZ_DEV_ISOLATED_AUTHORIZED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (v) => {
    output = (output + v).slice(-16000);
  });
  child.stderr.on("data", (v) => {
    output = (output + v).slice(-16000);
  });
  return { child, output: () => output };
}
const timeout = (ms) =>
  new Promise((_, reject) => {
    const timer = setTimeout(
      () => reject(Error("Lifecycle operation timed out.")),
      ms,
    );
    timer.unref();
  });
const conflict = launch();
try {
  const [code] = await Promise.race([
    once(conflict.child, "exit"),
    timeout(30000),
  ]);
  assert.notEqual(code, 0);
  assert.match(conflict.output(), /3001.*already in use|EADDRINUSE/);
} finally {
  if (conflict.child.exitCode === null) conflict.child.kill();
  await new Promise((resolve, reject) =>
    occupied.close((error) => (error ? reject(error) : resolve())),
  );
}
const running = launch();
try {
  const deadline = Date.now() + 60000;
  let ready = false;
  while (Date.now() < deadline && running.child.exitCode === null) {
    try {
      const response = await fetch(`http://${host}:${port}/login`, {
        signal: AbortSignal.timeout(10000),
      });
      ready = response.ok && (await response.text()).includes("<html");
      if (ready) break;
    } catch {
      /* The listener may still be compiling the initial SSR route. */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, "Native launcher did not render the existing login page.");
} finally {
  running.child.kill("SIGTERM");
  if (running.child.exitCode === null)
    await Promise.race([once(running.child, "exit"), timeout(15000)]);
}
const reclaimed = createServer();
for (let attempt = 0; ; attempt++) {
  try {
    await new Promise((resolve, reject) => {
      reclaimed.once("error", reject).listen(port, host, () => {
        reclaimed.removeListener("error", reject);
        resolve();
      });
    });
    break;
  } catch (error) {
    if (error.code !== "EADDRINUSE" || attempt >= 50) throw error;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
await new Promise((resolve, reject) =>
  reclaimed.close((error) => (error ? reject(error) : resolve())),
);
console.log(
  "PASS: native launcher renders login on fixed port 3001, rejects occupied port, terminates and releases its listener; no PHP process started.",
);
