import { test } from "node:test";
import assert from "node:assert/strict";
import { IncomingMessage } from "node:http";
import { Socket } from "node:net";
import { unixPermissionsSafe } from "../src/backend/proxy-transport.ts";
import { requestSecurity } from "../src/backend/request-security.ts";
import { configuration } from "../src/backend/config.ts";
const config = {
  ...configuration({
    APP_ENV: "test",
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    MAIL_TRANSPORT: "spool",
    CHECKOUT_ENABLED: "1",
    PAYMENT_PROVIDER: "mock",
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
  const socket = new Socket();
  Object.defineProperty(socket, "remoteAddress", { value: peer });
  const req = new IncomingMessage(socket);
  req.rawHeaders = Object.entries({
    host: "blitzelement.com",
    ...headers,
  }).flat();
  Object.defineProperty(r, "runtime", { value: { node: { req } } });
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

test("raw transport defeats reconstructed HTTPS URL and unverified missing peers", () => {
  assert.throws(
    () =>
      requestSecurity(
        new Request("https://blitzelement.com/api/v1/auth/session"),
        config,
        {},
      ),
    /transport/,
  );
  assert.throws(
    () =>
      requestSecurity(incoming("", { "x-forwarded-proto": "https" }), config, {
        TRUSTED_PROXY_UNIX_SOCKET:
          "/usr/local/lsws/extapp-sock/blitzelement.com:_.sock",
        TRUSTED_PROXY_UNIX_HEADERS_VERIFIED: "1",
        TRUSTED_PROXY_UNIX_CLIENT_IP_HEADER: "x-real-ip",
      }),
    /transport/,
  );
  const r = incoming("192.0.2.9", { "x-forwarded-proto": "https" });
  Object.defineProperty(r, "url", {
    value: "https://blitzelement.com/api/v1/auth/session",
  });
  assert.throws(() => requestSecurity(r, config, {}), /HTTPS/);
});

test("trusted TCP forwarding rejects malformed, duplicate and missing client metadata", () => {
  const env = { TRUSTED_PROXY_IPS: "127.0.0.1" };
  for (const proto of ["https,http", "HTTPS", "ftp", ""]) {
    assert.throws(
      () =>
        requestSecurity(
          incoming("127.0.0.1", {
            "x-forwarded-proto": proto,
            "x-forwarded-for": "198.51.100.8",
          }),
          config,
          env,
        ),
      /proxy headers/,
    );
  }
  for (const chain of [
    undefined,
    "127.0.0.1",
    "0.0.0.0",
    "::",
    "::ffff:0.0.0.0",
    "",
    "198.51.100.8, garbage",
  ]) {
    assert.throws(() =>
      requestSecurity(
        incoming("127.0.0.1", {
          "x-forwarded-proto": "https",
          ...(chain === undefined ? {} : { "x-forwarded-for": chain }),
        }),
        config,
        env,
      ),
    );
  }
  const r = incoming("127.0.0.1", {
    "x-forwarded-proto": "https",
    "x-forwarded-for": "198.51.100.8",
  });
  const req = (r as Request & { runtime: { node: { req: IncomingMessage } } })
    .runtime.node.req;
  req.rawHeaders.push("X-Forwarded-Proto", "http");
  assert.throws(() => requestSecurity(r, config, env), /proxy headers/);
  assert.throws(
    () =>
      requestSecurity(
        incoming("127.0.0.1", {
          host: "evil.invalid",
          "x-forwarded-proto": "https",
          "x-forwarded-for": "198.51.100.8",
        }),
        config,
        env,
      ),
    /origin mismatch/,
  );
  assert.throws(
    () =>
      requestSecurity(
        incoming("127.0.0.1", {
          "x-forwarded-proto": "http",
          "x-forwarded-for": "198.51.100.8",
        }),
        config,
        env,
      ),
    /HTTPS/,
  );
  for (const ip of ["198.51.100.8", "198.51.100.9"]) {
    assert.equal(
      requestSecurity(
        incoming("127.0.0.1", {
          "x-forwarded-proto": "https",
          "x-forwarded-for": `${ip},127.0.0.1`,
        }),
        config,
        env,
      ).clientIp,
      ip,
    );
  }
});

test("Unix permission proof rejects shared writable sockets and replaceable parents", () => {
  const facts = {
    socket: { uid: 1000, gid: 2000, mode: 0o600 },
    directories: [
      { uid: 0, gid: 0, mode: 0o755, linkUid: 0 },
      { uid: 1000, gid: 2000, mode: 0o700, linkUid: 1000 },
    ],
  };
  assert.ok(unixPermissionsSafe(facts, 1000));
  assert.equal(
    unixPermissionsSafe(
      { ...facts, socket: { ...facts.socket, mode: 0o666 } },
      1000,
    ),
    false,
  );
  assert.equal(
    unixPermissionsSafe(
      { ...facts, socket: { ...facts.socket, mode: 0o660 } },
      1000,
    ),
    false,
  );
  assert.ok(
    unixPermissionsSafe(
      { ...facts, socket: { ...facts.socket, mode: 0o660 } },
      1000,
      2000,
    ),
  );
  assert.equal(
    unixPermissionsSafe(
      { ...facts, socket: { ...facts.socket, uid: 1001 } },
      1000,
    ),
    false,
  );
  assert.equal(
    unixPermissionsSafe(
      {
        ...facts,
        directories: [{ uid: 1000, gid: 2000, mode: 0o777, linkUid: 1000 }],
      },
      1000,
    ),
    false,
  );
  assert.ok(
    unixPermissionsSafe(
      { ...facts, directories: [{ uid: 0, gid: 0, mode: 0o1777, linkUid: 0 }] },
      1000,
    ),
  );
  assert.equal(
    unixPermissionsSafe(
      {
        ...facts,
        directories: [{ uid: 0, gid: 0, mode: 0o755, linkUid: 1001 }],
      },
      1000,
    ),
    false,
  );
});

test("transport diagnostics are bounded and redact client-controlled secrets", () => {
  const previousInfo = console.info,
    previousNow = Date.now;
  const lines: string[] = [];
  let now = 2000000000000;
  console.info = (line: string) => lines.push(line);
  Date.now = () => now;
  try {
    for (let index = 0; index < 20; index++) {
      const request = incoming("198.51.100.77", {
        host: "private-host.invalid",
        "x-forwarded-proto": "private-protocol",
        "x-forwarded-for": "private-client",
        authorization: "private-authorization",
        cookie: "private-cookie",
      });
      Object.defineProperty(request, "url", {
        value: "https://blitzelement.com/private-path?token=private-token",
      });
      assert.throws(() =>
        requestSecurity(request, config, { PROXY_DIAGNOSTICS: "1" }),
      );
      now += 6000;
    }
  } finally {
    console.info = previousInfo;
    Date.now = previousNow;
  }
  assert.equal(lines.length, 12);
  for (const line of lines) {
    assert.doesNotMatch(line, /private-|198\.51\.100\.77/);
    const record = JSON.parse(line);
    assert.equal(record.nodeIncomingMessage, true);
    assert.equal(record.peerAddress, "public-peer-redacted");
    assert.equal(record.forwardedProtocol, "invalid");
    assert.equal(record.host, "noncanonical-redacted");
  }
});
