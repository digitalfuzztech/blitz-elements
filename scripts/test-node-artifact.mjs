import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const child = spawn(process.execPath, [".output/server/index.mjs"], {
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: "3197",
    NITRO_HOST: "127.0.0.1",
    NITRO_PORT: "3197",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
child.stdout.resume();
child.stderr.resume();
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null)
      throw new Error("Artifact exited before readiness.");
    try {
      await fetch("http://127.0.0.1:3197/");
      ready = true;
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  assert.ok(ready, "artifact must start");
  for (const path of [
    "/",
    "/login",
    "/admin/internal",
    "/api/v1/auth/session",
  ]) {
    const response = await fetch("http://127.0.0.1:3197" + path);
    console.log(
      JSON.stringify({
        path,
        status: response.status,
        contentType: response.headers.get("content-type"),
      }),
    );
  }
  console.log(
    "Artifact process startup verified; endpoint results above are observations, not authentication acceptance.",
  );
} finally {
  child.kill();
  await new Promise((resolve) => {
    if (child.exitCode !== null) resolve();
    else child.once("exit", resolve);
  });
}
