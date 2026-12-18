import assert from "node:assert/strict";
import { spawn, execSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
const php = execSync('php -r "echo PHP_BINARY;"', { encoding: "utf8" }).trim();
const sessions = await mkdtemp(join(tmpdir(), "blitz-http-test-"));
const portServer = createServer();
await new Promise((resolve) => portServer.listen(0, "127.0.0.1", resolve));
const port = portServer.address().port;
await new Promise((resolve) => portServer.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const child = spawn(
  php,
  ["-S", `127.0.0.1:${port}`, "backend/public/index.php"],
  {
    env: {
      ...process.env,
      BLITZ_CONFIG_FILE: "",
      APP_ENV: "test",
      APP_URL: origin,
      DB_HOST: "invalid.test",
      DB_PORT: "3306",
      DB_NAME: "blitz_test_http_not_connected",
      DB_USERNAME: "isolated-test-placeholder",
      DB_PASSWORD: "isolated-test-placeholder",
      SESSION_PATH: sessions,
    },
    stdio: "ignore",
    windowsHide: true,
  },
);
let cookie = "";
let lastCookieHeader = "";
let csrf = "";
let checks = 0;
async function request(path, method = "GET", body, extra = {}) {
  const response = await fetch(origin + "/api/v1" + path, {
    method,
    headers: {
      Accept: "application/json",
      Origin: origin,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(method !== "GET"
        ? { "Content-Type": "application/json", "X-CSRF-Token": csrf }
        : {}),
      ...extra,
    },
    ...(body === undefined
      ? {}
      : { body: typeof body === "string" ? body : JSON.stringify(body) }),
  });
  for (const value of response.headers.getSetCookie()) {
    cookie = value.split(";")[0];
    lastCookieHeader = value;
  }
  assert.match(response.headers.get("content-type"), /application\/json/);
  const data = await response.json();
  assert.ok(data.requestId);
  assert.match(response.headers.get("cache-control"), /\bno-store\b/);
  assert.doesNotMatch(
    JSON.stringify(data),
    /isolated-test-placeholder|invalid\.test|PDOException|SQLSTATE|stack|DB_PASSWORD/,
  );
  checks++;
  return { response, data };
}
try {
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(origin + "/api/v1/unknown");
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  assert.equal((await request("/unknown")).response.status, 404);
  assert.equal((await request("/auth/login")).response.status, 405);
  let r = await request("/auth/session");
  assert.equal(r.response.status, 200);
  assert.equal(r.data.access.status, "anonymous");
  csrf = r.data.csrfToken;
  const firstCookie = cookie;
  assert.ok(lastCookieHeader.includes("HttpOnly"));
  assert.ok(lastCookieHeader.includes("SameSite=Lax"));
  assert.equal((await request("/account/context")).response.status, 401);
  assert.equal(
    (await request("/account/verify/internal_admin")).response.status,
    401,
  );
  assert.equal(
    (await request("/products/task-manager/businesses/1/tasks")).response
      .status,
    503,
  );
  assert.equal(
    (await request("/products/whatsapp-ai-chatbot/businesses/1/dashboard"))
      .response.status,
    503,
  );
  assert.equal(
    (await request("/auth/login", "POST", {}, { "X-CSRF-Token": "wrong" }))
      .response.status,
    403,
  );
  assert.equal(
    (
      await request(
        "/auth/logout",
        "POST",
        {},
        { Origin: "https://evil.invalid" },
      )
    ).response.status,
    403,
  );
  assert.equal(
    (await request("/auth/login", "POST", "{broken")).response.status,
    400,
  );
  assert.equal(
    (
      await request("/auth/login", "POST", {
        email: "invalid",
        password: "test",
      })
    ).response.status,
    422,
  );
  assert.equal(
    (await request("/auth/login", "POST", "x".repeat(65537))).response.status,
    413,
  );
  assert.equal(
    (
      await request(
        "/auth/logout",
        "POST",
        {},
        { "Content-Type": "text/plain" },
      )
    ).response.status,
    415,
  );
  r = await request("/auth/logout", "POST", {});
  assert.equal(r.response.status, 200);
  assert.notEqual(cookie, firstCookie);
  r = await request("/auth/session");
  assert.notEqual(r.data.csrfToken, csrf);
  csrf = r.data.csrfToken;
  for (const path of [
    "/businesses/999/features",
    "/businesses/999/features/whatsapp.access",
  ]) {
    assert.equal((await request(path)).response.status, 404);
  }
  assert.equal((await request("/catalog/unknown")).response.status, 404);
  // An intentionally unreachable TEST hostname verifies safe connection-error handling.
  r = await request("/catalog");
  assert.equal(r.response.status, 503);
  assert.equal(r.data.error.code, "service_unavailable");
  console.log(
    `Passed ${checks} real local PHP HTTP checks: JSON/status/methods, anonymous auth boundaries, CSRF/origin, size/type validation, logout rotation and sanitized connection failure. No MySQL database or provider integration verified.`,
  );
} finally {
  const exited = new Promise((resolve) => child.once("exit", resolve));
  child.kill();
  if (child.exitCode === null) await exited;
  await rm(sessions, { recursive: true, force: true });
}
