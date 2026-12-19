import { test } from "node:test";
import assert from "node:assert/strict";
import { requestSecurity } from "../src/backend/request-security.ts";
import { configuration } from "../src/backend/config.ts";
const config = {
  ...configuration({
    APP_ENV: "test",
    APP_URL: "https://blitzelement.com",
    DB_HOST: "127.0.0.1",
    DB_NAME: "blitz_typescript_migration_test",
    DB_USERNAME: "fixture",
    DB_PASSWORD: "fixture",
  }),
  production: true,
};
const incoming = (peer: string, headers: Record<string, string>) => {
  const r = new Request("http://blitzelement.com/api/v1/auth/session", {
    headers,
  });
  Object.defineProperty(r, "runtime", {
    value: { node: { req: { socket: { remoteAddress: peer } } } },
  });
  return r;
};
test("forwarded protocol/IP are accepted only from an explicitly trusted peer", () => {
  const headers = {
    "x-forwarded-proto": "https",
    "x-forwarded-for": "198.51.100.8",
  };
  assert.throws(
    () =>
      requestSecurity(incoming("192.0.2.1", headers), config, {
        TRUSTED_PROXY_IPS: "127.0.0.1",
      }),
    /HTTPS/,
  );
  const accepted = requestSecurity(
    incoming("::ffff:127.0.0.1", headers),
    config,
    { TRUSTED_PROXY_IPS: "127.0.0.1" },
  );
  assert.equal(accepted.clientIp, "198.51.100.8");
  assert.equal(accepted.secure, true);
  assert.throws(
    () =>
      requestSecurity(incoming("127.0.0.1", headers), config, {
        TRUSTED_PROXY_IPS: "*",
      }),
    /configuration/,
  );
  assert.throws(
    () =>
      requestSecurity(
        incoming("127.0.0.1", {
          ...headers,
          "x-forwarded-host": "attacker.invalid",
        }),
        config,
        { TRUSTED_PROXY_IPS: "127.0.0.1" },
      ),
    /origin mismatch/,
  );
});
