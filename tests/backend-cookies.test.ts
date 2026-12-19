import { test } from "node:test";
import assert from "node:assert/strict";
import { browserCookieName, browserCookie } from "../src/backend/cookies.ts";
test("production session cookies are host-only, secure and private; development realms are isolated", () => {
  const dev = {
      production: false,
      origin: "http://localhost:3001",
      database: "blitz-new-dev-testing",
    },
    isolated = {
      ...dev,
      origin: "http://localhost:3197",
      database: "blitz_typescript_migration_test",
    };
  assert.notEqual(browserCookieName(dev), browserCookieName(isolated));
  const secure = browserCookie(
    { ...dev, production: true },
    "a".repeat(64),
    Math.floor(Date.now() / 1000) + 3600,
  );
  assert.match(secure, /^__Host-/);
  assert.match(secure, /; Secure/);
  assert.match(secure, /; HttpOnly/);
  assert.match(secure, /; SameSite=Lax/);
  assert.match(secure, /; Path=\//);
  assert.doesNotMatch(secure, /Domain=/i);
  assert.match(secure, /Max-Age=\d+/);
  assert.throws(() => browserCookie(dev, "invalid; injected"));
});
