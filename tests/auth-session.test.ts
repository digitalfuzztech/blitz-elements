import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readAuthenticationSession,
  invalidateAuthenticationObservation,
  AuthenticationError,
} from "../src/lib/auth-session.ts";
import { authRequest } from "../src/lib/central-auth.ts";

test("authentication transport deduplicates only concurrent reads and bounds login recovery", async () => {
  const original = globalThis.fetch;
  Object.defineProperty(globalThis, "window", {
    value: new EventTarget(),
    configurable: true,
  });
  let reads = 0,
    writes = 0;
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "content-type": "application/json" },
    });
  try {
    globalThis.fetch = async (_url, options) => {
      if (options?.method === "POST") {
        writes++;
        return json({ error: { code: "csrf_failed" } }, 403);
      }
      reads++;
      return json({ stage: "anonymous", csrfToken: "fixture-csrf" });
    };
    invalidateAuthenticationObservation();
    await Promise.all([
      readAuthenticationSession(),
      readAuthenticationSession(),
      readAuthenticationSession(),
    ]);
    assert.equal(reads, 1);
    await readAuthenticationSession();
    assert.equal(reads, 2, "settled observations are not authority caches");
    await assert.rejects(
      authRequest("/auth/login", {
        identifier: "fixture@example.invalid",
        password: "fixture-only",
      }),
      (e: unknown) =>
        e instanceof AuthenticationError && e.code === "csrf_failed",
    );
    assert.equal(writes, 2, "login retries at most once");
    writes = 0;
    await assert.rejects(
      authRequest("/account/password", { password: "fixture-only" }),
    );
    assert.equal(writes, 1, "sensitive mutations are never replayed");
    globalThis.fetch = async () => {
      throw new TypeError("offline");
    };
    await assert.rejects(
      readAuthenticationSession(),
      (e: unknown) =>
        e instanceof AuthenticationError && e.code === "network_failure",
    );
    globalThis.fetch = async () =>
      new Response("<html>unavailable</html>", { status: 503 });
    await assert.rejects(
      readAuthenticationSession(),
      (e: unknown) =>
        e instanceof AuthenticationError && e.code === "service_unavailable",
    );
    globalThis.fetch = async () =>
      json(
        { error: { code: "invalid_credentials", message: "private detail" } },
        401,
      );
    await assert.rejects(
      readAuthenticationSession(),
      /Incorrect login details/,
    );
  } finally {
    globalThis.fetch = original;
    invalidateAuthenticationObservation();
    Reflect.deleteProperty(globalThis, "window");
  }
});
