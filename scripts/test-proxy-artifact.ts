// Production-mode transport checks use an unreachable, non-database TCP port.
// No database credentials, accounts or production services are used.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { request } from "node:http";
import { mkdtempSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testTlsProxy } from "./test-tls-proxy.ts";

const path = "/api/v1/auth/session";
const canonical = "localhost:3198";
async function get(
  options: { hostname?: string; port?: number; socketPath?: string },
  headers: Record<string, string> = {},
  requestPath = path,
  method = "GET",
) {
  return new Promise<{ status: number; code: string }>((resolve, reject) => {
    const req = request(
      {
        ...options,
        path: requestPath,
        method,
        headers: { host: canonical, ...headers },
      },
      (res) => {
        let body = "";
        res.on("data", (b) => (body += String(b)));
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode!,
              code: JSON.parse(body).error?.code,
            });
          } catch (error) {
            reject(error);
          }
        });
      },
    );
    req.setTimeout(5000, () => req.destroy(Error("Probe timeout")));
    req.on("error", reject);
    req.end();
  });
}
async function artifact(
  extra: Record<string, string>,
  run: (
    options: { hostname?: string; port?: number; socketPath?: string },
    output: () => string,
  ) => Promise<void>,
  socketPath?: string,
) {
  const child = spawn(process.execPath, [".output/server/index.mjs"], {
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      APP_ENV: "production",
      BLITZ_PHASE3_MOCK_ENABLED: "0",
      APP_URL: `https://${canonical}`,
      DB_HOST: "127.0.0.1",
      DB_PORT: "1",
      DB_NAME: "unreachable_transport_probe",
      DB_USERNAME: "probe",
      DB_PASSWORD: "nonproduction-probe",
      DATABASE_URL: "",
      DB_DATABASE: "",
      BLITZ_ENV_FILE: "",
      MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      MAIL_TRANSPORT: "smtp",
      MAIL_SENDER_CONFIRMED: "1",
      MAIL_HOST: "smtp.example.invalid",
      MAIL_PORT: "465",
      MAIL_ENCRYPTION: "ssl",
      MAIL_USERNAME: "probe@example.invalid",
      MAIL_PASSWORD: "probe",
      MAIL_FROM: "probe@example.invalid",
      HOST: "::1",
      PORT: "3197",
      NITRO_HOST: "::1",
      NITRO_PORT: "3197",
      NITRO_UNIX_SOCKET: socketPath ?? "",
      TRUSTED_PROXY_IPS: "",
      TRUSTED_PROXY_UNIX_SOCKET: "",
      TRUSTED_PROXY_UNIX_HEADERS_VERIFIED: "0",
      PROXY_DIAGNOSTICS: "1",
      ...extra,
    },
  });
  let output = "";
  child.stdout.on("data", (b) => (output += String(b)));
  child.stderr.on("data", (b) => (output += String(b)));
  const options = socketPath ? { socketPath } : { hostname: "::1", port: 3197 };
  try {
    let ready = false;
    for (let i = 0; i < 80; i++) {
      if (child.exitCode !== null)
        throw Error("Artifact exited during proxy test");
      // Wait for the listener banner, avoiding consuming the diagnostic budget.
      if (output.includes("Listening on:")) {
        ready = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready, "artifact starts");
    await run(options, () => output);
  } finally {
    child.kill();
    if (child.exitCode === null) await once(child, "exit");
  }
}
await artifact({}, async (options) => {
  for (const endpoint of [
    "/api/v1/phase3/plans",
    "/api/v1/phase3/checkout",
    "/api/v1/phase3/payment",
    "/api/v1/phase3/complete",
  ])
    assert.equal(
      (
        await get(
          options,
          { "x-forwarded-proto": "https" },
          endpoint + "?mock=1&APP_ENV=test",
          endpoint.endsWith("plans") ? "GET" : "POST",
        )
      ).code,
      "not_found",
    );
  assert.equal((await get(options)).code, "https_required");
  assert.equal(
    (
      await get(options, {
        "x-forwarded-proto": "https",
        "x-forwarded-host": canonical,
        "x-forwarded-for": "198.51.100.8",
      })
    ).code,
    "https_required",
  );
  console.log(
    "PASS production artifact: HTTP and untrusted spoofed HTTPS rejected using raw Node socket.",
  );
});
await artifact({ TRUSTED_PROXY_IPS: "::1" }, async (options, output) => {
  const proxy = await testTlsProxy(options);
  try {
    const response = await proxy.get(path, {
      "x-forwarded-proto": "http",
      "x-forwarded-host": "evil.invalid",
      "x-forwarded-for": "203.0.113.99",
    });
    assert.equal(response.status, 503);
    assert.equal(
      JSON.parse(response.body).error.code,
      "service_unavailable",
      "real TLS passes security and reaches intentionally unavailable DB",
    );
    const record = output()
      .split("\n")
      .find((line) => line.includes('"event":"blitz_proxy_transport"'));
    assert.ok(record, "bounded transport diagnostic emitted");
    const diagnostic = JSON.parse(record!);
    assert.equal(diagnostic.nodeIncomingMessage, true);
    assert.equal(diagnostic.peerAddress, "::1");
    assert.equal(diagnostic.listener, "tcp");
    assert.equal(diagnostic.trust, "tcp");
    assert.equal(diagnostic.decision, "accepted");
    assert.equal(
      (
        await get(options, {
          "x-forwarded-proto": "http",
          "x-forwarded-for": "198.51.100.8",
        })
      ).code,
      "https_required",
    );
    assert.equal(
      (
        await get(options, {
          "x-forwarded-proto": "https,http",
          "x-forwarded-for": "198.51.100.8",
        })
      ).code,
      "invalid_proxy_headers",
    );
    assert.equal(
      (
        await get(options, {
          "x-forwarded-proto": "https",
          "x-forwarded-for": "198.51.100.8",
          "x-forwarded-host": "evil.invalid",
        })
      ).code,
      "origin_mismatch",
    );
    assert.equal(
      (await get(options, { "x-forwarded-proto": "https" })).code,
      "client_ip_unavailable",
    );
    console.log(
      "PASS production artifact: real certificate-verified TLS proxy, live IncomingMessage/TCP listener, client-header sanitization, invalid protocol/host and missing verified client denial.",
    );
  } finally {
    await proxy.close();
  }
});
const directory = mkdtempSync(join(tmpdir(), "blitz-unix-probe-"));
const socketPath =
  process.platform === "win32"
    ? `\\\\.\\pipe\\blitz-proxy-${process.pid}`
    : join(directory, "server.sock");
try {
  if (process.platform !== "win32") chmodSync(directory, 0o700);
  await artifact(
    {
      TRUSTED_PROXY_UNIX_SOCKET: socketPath,
      TRUSTED_PROXY_UNIX_CLIENT_IP_HEADER: "x-real-ip",
      TRUSTED_PROXY_UNIX_HEADERS_VERIFIED: "1",
    },
    async (options, output) => {
      if (process.platform === "linux") chmodSync(socketPath, 0o600);
      const result = await get(options, {
        "x-forwarded-proto": "https",
        "x-real-ip": "198.51.100.8",
      });
      assert.equal(
        result.code,
        process.platform === "linux"
          ? "service_unavailable"
          : "peer_unavailable",
      );
      const line = output()
        .split("\n")
        .find((line) => line.includes('"event":"blitz_proxy_transport"'));
      const diagnostic = JSON.parse(line!);
      assert.equal(diagnostic.nodeIncomingMessage, true);
      assert.equal(diagnostic.peerAddress, "absent");
      assert.equal(diagnostic.listener, socketPath);
      assert.equal(
        diagnostic.unixProof,
        process.platform === "linux" ? "verified" : "listener_unverified",
      );
      if (process.platform === "linux") {
        assert.equal(
          (
            await get(options, {
              "x-forwarded-proto": "https",
              "x-real-ip": "198.51.100.8,198.51.100.9",
            })
          ).code,
          "client_ip_unavailable",
        );
        chmodSync(socketPath, 0o666);
        assert.equal(
          (
            await get(options, {
              "x-forwarded-proto": "https",
              "x-real-ip": "198.51.100.8",
            })
          ).code,
          "peer_unavailable",
        );
      }
      console.log(
        process.platform === "linux"
          ? "PASS production artifact: actual private Unix socket proof and world-writable rejection."
          : "PASS production artifact: real Windows pipe has no peer; explicit flags still cannot establish Unix trust. Linux positive case NOT executed.",
      );
    },
    socketPath,
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
