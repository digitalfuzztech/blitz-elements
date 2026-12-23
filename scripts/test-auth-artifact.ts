import { spawn, execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright";
import { generate } from "otplib";
import { database } from "../src/backend/database.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { assertArtifactPort } from "./assert-artifact-port.ts";
import {
  passwordVerify,
  seal,
  open,
  randomHex,
  digest,
} from "../src/backend/crypto.ts";
import type { ResultSetHeader } from "mysql2/promise";
import { publicPaths } from "./shared-hosting-routes.mjs";
import { identityBrowser } from "./test-identity-browser.ts";
import { testTlsProxy } from "./test-tls-proxy.ts";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const httpsProxy = process.argv.includes("--https-proxy");
let privateTestDirectory: string | undefined;
const originalTestPath = process.env["BLITZ_TEST_CONFIG_FILE"];
if (httpsProxy) {
  // Validate the original exact isolated database tuple BEFORE copying it.
  testConfiguration();
  privateTestDirectory = mkdtempSync(join(tmpdir(), "blitz-https-fixture-"));
  const path = join(privateTestDirectory, "test.json");
  writeFileSync(
    path,
    JSON.stringify({
      ...JSON.parse(readFileSync(originalTestPath!, "utf8")),
      APP_URL: "https://localhost:3198",
    }),
    { mode: 0o600 },
  );
  process.env["BLITZ_TEST_CONFIG_FILE"] = path;
}

const config = testConfiguration();
if (!httpsProxy) await assertArtifactPort(config.origin);
const base = config.origin;
const port = httpsProxy ? "3197" : new URL(base).port;
const key = Buffer.alloc(32, 7).toString("base64"); // Dedicated non-production fixture key.
const nonce = Buffer.alloc(24, 9);
const plaintext = "MFA compatibility fixture";
const cipher = await seal(plaintext, key, nonce);
const phpCipher = execFileSync(
  "php",
  [
    "-r",
    `echo base64_encode(str_repeat(chr(9),24).sodium_crypto_secretbox('MFA compatibility fixture',str_repeat(chr(9),24),str_repeat(chr(7),32)));`,
  ],
  { encoding: "utf8" },
);
assert.equal(cipher, phpCipher);
assert.equal(await open(phpCipher, key), plaintext);
const password = "Test-only-" + randomHex(12);
const phpHash = execFileSync(
  "php",
  [
    "-r",
    `echo password_hash($argv[1],PASSWORD_ARGON2ID,['memory_cost'=>65536,'time_cost'=>3,'threads'=>1]);`,
    password,
  ],
  { encoding: "utf8" },
);
assert.ok(await passwordVerify(phpHash, password));
assert.equal(await passwordVerify(phpHash, password + "wrong"), false);
const phpBcrypt = execFileSync(
  "php",
  ["-r", "echo password_hash($argv[1],PASSWORD_BCRYPT);", password],
  { encoding: "utf8" },
);
assert.ok(await passwordVerify(phpBcrypt, password));
assert.equal(await passwordVerify(phpBcrypt, password + "wrong"), false);
const db = database(config);
const c = await db.connection();
const email = `migration-${randomHex(6)}@example.invalid`;
let secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const enrollment = process.argv.includes("--enrollment");
const trusted = process.argv.includes("--trusted");
const products = process.argv.includes("--products");
const remember = process.argv.includes("--remember");
const recovery = process.argv.includes("--recovery");
if (recovery && (trusted || enrollment))
  throw Error(
    "Recovery challenge must be tested separately from enrollment/trust setup.",
  );
const recoveryCode = randomHex(12);
const role = products ? "products_admin" : "internal_admin";
let fixtureBusiness = "";
try {
  // Fixture maintenance only: the guarded connection verifies the exact isolated
  // test database before resetting rate counters between browser suites.
  await c.execute("DELETE FROM be_rate_limits");
  const [user] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_users(email,name,password_hash,status,email_verified_at) VALUES (?,'Isolated Administrator',?,'active',UTC_TIMESTAMP())",
    [email, phpHash],
  );
  const id = String(user.insertId);
  await c.execute(
    "INSERT INTO be_contacts(user_id,email,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
    [id, email],
  );
  await c.execute(
    "INSERT INTO be_login_identifiers(identifier,user_id,kind) VALUES (?,?,'email')",
    [email, id],
  );
  await c.execute("INSERT INTO be_platform_roles(user_id,role) VALUES (?,?)", [
    id,
    role,
  ]);
  if (!enrollment)
    await c.execute(
      "INSERT INTO be_mfa(user_id,secret_cipher,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
      [id, await seal(secret, key)],
    );
  if (recovery)
    await c.execute(
      "INSERT INTO be_recovery_codes(user_id,code_hash) VALUES (?,?)",
      [id, digest(recoveryCode)],
    );
  if (products) {
    const [business] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES (?,'Pending onboarding','NPR',1,'UTC')",
      ["Browser business " + randomHex(6)],
    );
    fixtureBusiness = String(business.insertId);
    await c.execute(
      "INSERT INTO be_business_identity(business_id,namespace) VALUES (?,?)",
      [fixtureBusiness, "browser-" + randomHex(8)],
    );
  }
} finally {
  c.release();
  await db.close();
}
const dev = process.argv.includes("--development");
const child = spawn(
  process.execPath,
  dev
    ? [
        "node_modules/vite/bin/vite.js",
        "dev",
        "--host",
        "127.0.0.1",
        "--port",
        port,
        "--strictPort",
      ]
    : [".output/server/index.mjs"],
  {
    env: {
      ...process.env,
      APP_ENV: "test",
      MAIL_TRANSPORT: "spool",
      TRUST_ADMIN_ENABLED: "1",
      ...(remember
        ? {
            ADMIN_REMEMBER_ABSOLUTE_SECONDS: "3600",
            ADMIN_REMEMBER_IDLE_SECONDS: "600",
          }
        : {}),
      MFA_ENCRYPTION_KEY: key,
      BLITZ_NODE_RUNTIME: "1",
      ...(httpsProxy ? { TRUSTED_PROXY_IPS: "::1" } : {}),
      HOST: httpsProxy ? "::1" : "127.0.0.1",
      PORT: port,
      NITRO_HOST: httpsProxy ? "::1" : "127.0.0.1",
      NITRO_PORT: port,
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let output = "";
child.stdout.on("data", (b) => {
  output += String(b);
});
child.stderr.on("data", (b) => {
  output += String(b);
});
let proxy: Awaited<ReturnType<typeof testTlsProxy>> | undefined;
try {
  if (httpsProxy)
    proxy = await testTlsProxy({ hostname: "::1", port: Number(port) });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try {
      const response = proxy
        ? await proxy.get("/api/v1/auth/session")
        : await fetch(base);
      if (proxy && response.status !== 200)
        throw Error("HTTPS fixture not ready");
      ready = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  assert.ok(ready, "server starts");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ ignoreHTTPSErrors: httpsProxy });
    if (proxy) {
      const spoof = await proxy.get("/api/v1/auth/session", {
        "x-forwarded-proto": "http",
        "x-forwarded-for": "203.0.113.99",
        "x-forwarded-host": "evil.invalid",
      });
      assert.equal(
        spoof.status,
        200,
        "controlled TLS proxy overwrites untrusted client forwarding metadata",
      );
      console.log(
        "PASS: real TLS proxy, strict HTTPS origin, verified raw Node peer and overwritten external forwarding headers.",
      );
    }
    // tsx preserves nested function names with an esbuild helper. Supply it only
    // in the test page when serializing those callbacks through Playwright.
    await page.addInitScript("globalThis.__name = (fn) => fn;");
    if (process.argv.includes("--identity"))
      await identityBrowser(page, config, key);
    if (process.argv.includes("--public")) {
      const readPublic = async (path: string) => {
        if (!proxy) return fetch(base + path);
        const response = await proxy.get(path);
        return new Response(new Uint8Array(response.buffer), {
          status: response.status,
        });
      };
      const failedAssets = new Set<string>();
      page.on("response", (response) => {
        const url = new URL(response.url());
        if (
          url.origin === base &&
          response.status() >= 400 &&
          /\.(png|jpe?g|webp|svg|woff2?|css|js|pdf)$/i.test(url.pathname)
        )
          failedAssets.add(url.pathname);
      });
      for (const path of [...publicPaths, "/portfolio/print"]) {
        const response = await readPublic(path);
        assert.equal(response.status, 200, path);
        const html = await response.text();
        assert.match(html, /<title>/, path + " title");
        assert.match(html, /<h1[\s>]/, path + " heading");
      }
      const pdf = await readPublic(
        "/downloads/Blitz-Elements-Company-Portfolio.pdf",
      );
      assert.equal(pdf.status, 200);
      assert.equal(
        Buffer.from(await pdf.arrayBuffer())
          .subarray(0, 5)
          .toString(),
        "%PDF-",
      );
      assert.equal((await readPublic("/not-a-real-route")).status, 404);
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(base + "/");
        await page.waitForLoadState("networkidle");
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          "responsive horizontal containment",
        );
      }
      for (const route of [
        "/portfolio",
        "/portfolio/print",
        "/products/task-manager",
      ]) {
        await page.goto(base + route, { waitUntil: "networkidle" });
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all(
            [...document.images].map((image) => {
              image.loading = "eager";
              return image.decode().catch(() => {});
            }),
          );
        });
      }
      assert.deepEqual(
        [...failedAssets],
        [],
        "public assets must load from the native artifact",
      );
      console.log(
        `PASS: ${publicPaths.length} public/portfolio routes, print, PDF, metadata/heading presence, 404 and two responsive widths.`,
      );
    }
    await page.goto(base + "/login");
    await page
      .getByRole("button", { name: /sign in/i })
      .first()
      .waitFor();
    const result = await page.evaluate(
      async ({ email, password, base, remember }) => {
        const initial = await fetch(base + "/api/v1/auth/session");
        const s = await initial.json();
        const csrfFailure = await fetch(base + "/api/v1/auth/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": "wrong",
          },
          body: JSON.stringify({
            identifier: email,
            password,
            rememberMe: remember,
          }),
        });
        const login = await fetch(base + "/api/v1/auth/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": s.csrfToken,
          },
          body: JSON.stringify({
            identifier: email,
            password,
            rememberMe: remember,
          }),
        });
        return {
          status: initial.status,
          type: initial.headers.get("content-type"),
          state: s,
          csrfFailure: csrfFailure.status,
          loginStatus: login.status,
          login: await login.json(),
        };
      },
      { email, password, base, remember },
    );
    assert.equal(result.status, 200);
    if (process.argv.includes("--peer")) {
      if (proxy)
        assert.equal(
          (await proxy.get("/api/v1/auth/session", {}, "127.0.0.2")).status,
          200,
        );
      const probe = database(config);
      const client = await probe.connection();
      try {
        const [rows] = await client.execute<
          import("mysql2/promise").RowDataPacket[]
        >("SELECT attempts FROM be_rate_limits WHERE bucket=?", [
          digest("node-anonymous-bootstrap|127.0.0.1"),
        ]);
        assert.ok(
          rows.length,
          "Node peer metadata reaches the API security boundary",
        );
        if (proxy) {
          const [second] = await client.execute<
            import("mysql2/promise").RowDataPacket[]
          >("SELECT attempts FROM be_rate_limits WHERE bucket=?", [
            digest("node-anonymous-bootstrap|127.0.0.2"),
          ]);
          assert.ok(
            second.length,
            "a second genuine TLS socket client has its own persisted rate-limit bucket",
          );
          const [unknown] = await client.execute<
            import("mysql2/promise").RowDataPacket[]
          >("SELECT attempts FROM be_rate_limits WHERE bucket=?", [
            digest("node-anonymous-bootstrap|unknown"),
          ]);
          assert.equal(
            unknown.length,
            0,
            "no shared unknown client rate-limit bucket",
          );
        }
      } finally {
        client.release();
        await probe.close();
      }
      console.log(
        "PASS: actual Node artifact preserves peer metadata for proxy validation.",
      );
    }
    assert.match(result.type ?? "", /application\/json/);
    assert.equal(result.state.stage, "anonymous");
    assert.match(result.state.csrfToken, /^[a-f0-9]{64}$/);
    assert.equal(result.csrfFailure, 403);
    assert.equal(result.loginStatus, 200, JSON.stringify(result.login));
    assert.equal(result.login.stage, enrollment ? "enroll" : "challenge");
    if (enrollment) {
      const setup = await page.evaluate(async () => {
        const state = await (await fetch("/api/v1/auth/session")).json();
        return (
          await fetch("/api/v1/auth/mfa/enroll", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CSRF-Token": state.csrfToken,
            },
            body: "{}",
          })
        ).json();
      });
      assert.match(setup.qrDataUrl, /^data:image\/png;base64,/);
      secret = setup.manualKey;
    }
    const otp = recovery ? recoveryCode : await generate({ secret });
    const active = await page.evaluate(
      async ({ code, trusted }) => {
        const s = await (await fetch("/api/v1/auth/session")).json();
        const r = await fetch("/api/v1/auth/mfa/verify", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": s.csrfToken,
          },
          body: JSON.stringify({ code, trustDevice: trusted }),
        });
        return { status: r.status, body: await r.json() };
      },
      { code: otp, trusted },
    );
    assert.equal(active.status, 200, JSON.stringify(active.body));
    assert.equal(active.body.context.role, role);
    const sessionCookie = (await page.context().cookies()).find((cookie) =>
      cookie.name.startsWith("blitz_node_"),
    );
    assert.ok(sessionCookie?.httpOnly);
    assert.equal(sessionCookie.sameSite, "Lax");
    if (remember) {
      assert.ok(sessionCookie.expires > Date.now() / 1000);
      assert.ok(sessionCookie.expires <= Date.now() / 1000 + 3605);
      console.log(
        "PASS: configured administrator remember-me lifetime persists through MFA.",
      );
    } else assert.equal(sessionCookie.expires, -1);
    if (enrollment) assert.equal(active.body.recoveryCodes.length, 10);
    if (recovery)
      console.log(
        "PASS: database-backed single-use recovery code completes mandatory MFA challenge.",
      );
    assert.equal(
      active.body.context.destination,
      products ? "/admin/products" : "/admin/internal",
    );
    const adminChecks = await page.evaluate(
      async (products) => ({
        bootstrap: (await fetch("/api/v1/administration/bootstrap")).status,
        wrongRole: (
          await fetch(
            "/api/v1/account/verify/" +
              (products ? "internal_admin" : "products_admin"),
          )
        ).status,
        catalogue: (await fetch("/api/v1/administration/catalogue")).status,
        product: (
          await fetch("/api/v1/products/task-manager/businesses/1/tasks")
        ).status,
      }),
      products,
    );
    assert.deepEqual(adminChecks, {
      bootstrap: 200,
      wrongRole: 403,
      catalogue: products ? 200 : 403,
      product: 503,
    });
    if (!products) {
      if (
        config.database === "blitz_phase3_test" &&
        process.env["BLITZ_PHASE3_MOCK_ENABLED"] === "1"
      )
        assert.equal(
          await page.evaluate(
            async () =>
              (await fetch("/api/v1/administration/mock-purchases")).status,
          ),
          403,
        );
      const denied = await page.evaluate(async () => {
        const statuses: number[] = [];
        for (const path of [
          "products/overview",
          "subscribers",
          "businesses",
          "members",
          "invitations",
          "catalogue",
          "security",
          "legacy",
          "audit",
        ])
          statuses.push((await fetch("/api/v1/administration/" + path)).status);
        const state = await (await fetch("/api/v1/auth/session")).json();
        for (const path of [
          "subscribers/1/status",
          "subscribers/1/sessions",
          "businesses/1/status",
          "invitations",
          "catalogue/task-manager",
          "legacy/1",
        ])
          statuses.push(
            (
              await fetch("/api/v1/administration/" + path, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-CSRF-Token": state.csrfToken,
                },
                body: JSON.stringify({
                  action: "suspend",
                  reason: "Denied role boundary fixture",
                }),
              })
            ).status,
          );
        return statuses;
      });
      assert.ok(
        denied.every((status) => status === 403),
        JSON.stringify(denied),
      );
      console.log(
        "PASS: internal administrator denied all products-administration read/write operation families.",
      );
    }
    const freshCode = await generate({
      secret,
      epoch: (Math.floor(Date.now() / 30000) + 1) * 30,
    });
    const securityChecks = await page.evaluate(
      async ({ password, code }) => {
        let state = await (await fetch("/api/v1/auth/session")).json();
        const reauth = await fetch("/api/v1/account/reauthenticate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": state.csrfToken,
          },
          body: JSON.stringify({ password, code }),
        });
        state = await (await fetch("/api/v1/auth/session")).json();
        const revoke = await fetch("/api/v1/account/sessions/revoke", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": state.csrfToken,
          },
          body: JSON.stringify({ sessionId: "others" }),
        });
        return { reauth: reauth.status, revoke: revoke.status };
      },
      { password, code: freshCode },
    );
    assert.deepEqual(securityChecks, { reauth: 200, revoke: 200 });
    const dashboardViews: [string, string][] = products
      ? [
          ["overview", "Overview"],
          ["subscribers", "Customers"],
          ["businesses", "Businesses"],
          ["invitations", "Owner Invitations"],
          ["catalogue", "Product Catalogue"],
          ["audit", "Audit Logs"],
          ["notifications", "Notifications"],
          ["profile", "My Profile"],
        ]
      : [
          ["overview", "Overview"],
          ["activities", "Activities"],
          ["notifications", "Notifications"],
          ["profile", "My Profile"],
        ];
    if (
      products &&
      config.database === "blitz_phase3_test" &&
      process.env["BLITZ_PHASE3_MOCK_ENABLED"] === "1"
    )
      dashboardViews.push(["mock-purchases", "Development Purchases"]);
    for (const [view, heading] of dashboardViews) {
      await page.goto(
        base +
          "/admin/" +
          (products ? "products" : "internal") +
          "?view=" +
          view,
        { waitUntil: "networkidle" },
      );
      await page
        .getByRole("heading", { name: heading, exact: true, level: 1 })
        .waitFor();
      assert.equal(
        await page.getByRole("alert").count(),
        0,
        "dashboard view " + view,
      );
    }
    await page.goto(base + "/account/security", { waitUntil: "networkidle" });
    await page
      .getByRole("heading", { name: "Account security", exact: true })
      .waitFor();
    console.log(
      "PASS: existing " +
        role +
        " dashboard views and account-security page render through native APIs.",
    );
    if (products) {
      const management = await page.evaluate(
        async ({ email, businessId }) => {
          const send = async (path: string, data: Record<string, unknown>) => {
            const state = await (await fetch("/api/v1/auth/session")).json();
            const r = await fetch("/api/v1/administration" + path, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-CSRF-Token": state.csrfToken,
              },
              body: JSON.stringify(data),
            });
            return { status: r.status, body: await r.json() };
          };
          const reads: Record<string, number> = {};
          for (const path of [
            "products/overview",
            "subscribers",
            "businesses",
            "members",
            "invitations",
            "security",
            "legacy",
            "audit",
            "activities",
            "notifications",
            "profile",
          ])
            reads[path] = (
              await fetch("/api/v1/administration/" + path)
            ).status;
          const invitation = await send("/invitations", {
            contactEmail: "owner-" + email,
            name: "Invited isolated owner",
            reason: "Isolated browser fixture",
            businessNameHint: "Fixture business",
          });
          const list = await (
            await fetch(
              "/api/v1/administration/subscribers?q=" +
                encodeURIComponent("owner-" + email),
            )
          ).json();
          const user = list.items[0];
          const suspended = await send("/subscribers/" + user.id + "/status", {
            action: "suspend",
            reason: "Isolated suspension test",
          });
          const restored = await send("/subscribers/" + user.id + "/status", {
            action: "restore",
            reason: "Isolated restoration test",
          });
          const resend = await send(
            "/invitations/" + invitation.body.invitationId,
            { action: "resend", reason: "Isolated resend" },
          );
          const revoke = await send(
            "/invitations/" + invitation.body.invitationId,
            { action: "revoke", reason: "Isolated revocation" },
          );
          const deniedLaunch = await send("/catalogue/task-manager", {
            operational: true,
            reason: "Must remain disabled",
          });
          const profile = await send("/profile", {
            name: "Isolated Administrator",
            phone: "",
          });
          const notifications = await send("/notifications", { id: "all" });
          const businessDetail = (
            await fetch("/api/v1/administration/businesses/" + businessId)
          ).status;
          const businessSuspend = await send(
            "/businesses/" + businessId + "/status",
            { action: "suspend", reason: "Isolated business suspension" },
          );
          const businessRestore = await send(
            "/businesses/" + businessId + "/status",
            { action: "restore", reason: "Isolated business restoration" },
          );
          const subscriberDetail = (
            await fetch("/api/v1/administration/subscribers/" + user.id)
          ).status;
          const subscriberSessions = await send(
            "/subscribers/" + user.id + "/sessions",
            { reason: "Isolated session inventory scope" },
          );
          const catalogue = await (
            await fetch("/api/v1/administration/catalogue")
          ).json();
          const original = catalogue.items.find(
            (p: { product_id: string }) => p.product_id === "task-manager",
          );
          const metadata = {
            name: original.name,
            description: original.description,
            lifecycle: original.lifecycle,
            displayOrder: Number(original.display_order),
            reason: "Isolated catalogue metadata verification",
          };
          const hidden = await send("/catalogue/task-manager", {
            ...metadata,
            visible: false,
          });
          const persisted = await (
            await fetch("/api/v1/administration/catalogue")
          ).json();
          const hiddenValue = Number(
            persisted.items.find(
              (p: { product_id: string }) => p.product_id === "task-manager",
            ).visible,
          );
          const catalogueRestore = await send("/catalogue/task-manager", {
            ...metadata,
            visible: !!Number(original.visible),
          });
          const audit = await (
            await fetch("/api/v1/administration/audit")
          ).json();
          return {
            reads,
            invitation: invitation.status,
            suspended: suspended.status,
            restored: restored.status,
            resend: resend.status,
            revoke: revoke.status,
            deniedLaunch: deniedLaunch.status,
            profile: profile.status,
            notifications: notifications.status,
            auditTotal: audit.total,
            businessDetail,
            subscriberDetail,
            businessSuspend: businessSuspend.status,
            businessRestore: businessRestore.status,
            subscriberSessions: subscriberSessions.status,
            hidden: hidden.status,
            hiddenValue,
            catalogueRestore: catalogueRestore.status,
          };
        },
        { email, businessId: fixtureBusiness },
      );
      for (const [path, status] of Object.entries(management.reads))
        assert.equal(status, 200, path);
      for (const key of [
        "invitation",
        "suspended",
        "restored",
        "resend",
        "revoke",
        "profile",
        "notifications",
        "businessDetail",
        "subscriberDetail",
        "businessSuspend",
        "businessRestore",
        "subscriberSessions",
        "hidden",
        "catalogueRestore",
      ] as const)
        assert.equal(management[key], 200, key);
      assert.equal(management.deniedLaunch, 422);
      assert.ok(management.auditTotal > 0);
      assert.equal(
        management.hiddenValue,
        0,
        "catalogue visibility mutation persists",
      );
      console.log(
        "PASS: products administration browser reads, owner invitation create/resend/revoke, subscriber suspension/restoration, profile, notifications, immutable product release boundary and persisted audit history.",
      );
    }
    const status = await page.evaluate(async () => {
      const s = await (await fetch("/api/v1/auth/session")).json();
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": s.csrfToken,
        },
        body: "{}",
      });
      return (await fetch("/api/v1/auth/session")).json();
    });
    assert.equal(status.stage, "anonymous");
    await page.goto(base + "/login");
    await page.getByLabel("Email or Business Login ID").fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL(
      trusted
        ? products
          ? "**/admin/products"
          : "**/admin/internal"
        : "**/security/verify",
    );
    if (trusted) {
      const checks = await page.evaluate(async () => {
        const state = await (await fetch("/api/v1/auth/session")).json();
        const sensitive = await fetch("/api/v1/account/recovery-codes", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": state.csrfToken,
          },
          body: "{}",
        });
        const security = await (await fetch("/api/v1/account/security")).json();
        return {
          assurance: state.context.assurance,
          mfa: state.context.mfaVerified,
          status: sensitive.status,
          devices: security.trustedDevices.length,
        };
      });
      assert.equal(checks.assurance, "password+trusted_device");
      assert.equal(checks.mfa, false);
      assert.equal(checks.status, 403);
      assert.ok(checks.devices >= 1);
      console.log(
        "PASS: trusted-device password login, live device inventory, fixed lower assurance and fresh-MFA denial.",
      );
    }
    const replay = await page.evaluate(async (code) => {
      const state = await (await fetch("/api/v1/auth/session")).json();
      return (
        await fetch("/api/v1/auth/mfa/verify", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": state.csrfToken,
          },
          body: JSON.stringify({ code }),
        })
      ).status;
    }, otp);
    assert.equal(
      replay,
      trusted ? 403 : 401,
      "an accepted TOTP step cannot be reused after a new login",
    );
    const authorityDb = database(config);
    const authorityConnection = await authorityDb.connection();
    try {
      if (!trusted) {
        const [failed] = await authorityConnection.execute<
          import("mysql2/promise").RowDataPacket[]
        >(
          "SELECT id FROM be_security_events WHERE user_id IN(SELECT user_id FROM be_contacts WHERE email=?) AND event='mfa_challenge_failed' AND result='denied'",
          [email],
        );
        assert.ok(
          failed.length,
          "failed factor replay is recorded after rollback",
        );
      }
      const [logoutEvents] = await authorityConnection.execute<
        import("mysql2/promise").RowDataPacket[]
      >(
        "SELECT id FROM be_security_events WHERE user_id IN(SELECT user_id FROM be_contacts WHERE email=?) AND event='logout'",
        [email],
      );
      assert.ok(logoutEvents.length, "logout has a persistent security event");
      await authorityConnection.execute(
        "INSERT INTO be_platform_permission_overrides(user_id,permission,allowed) SELECT user_id,'platform.account.self',0 FROM be_contacts WHERE email=?",
        [email],
      );
      const changed = await page.evaluate(async () => {
        return (await fetch("/api/v1/auth/session")).json();
      });
      assert.equal(
        changed.stage,
        "anonymous",
        "permission change invalidates current session",
      );
    } finally {
      await authorityConnection.execute(
        "DELETE FROM be_platform_permission_overrides WHERE permission='platform.account.self' AND user_id IN(SELECT user_id FROM be_contacts WHERE email=?)",
        [email],
      );
      authorityConnection.release();
      await authorityDb.close();
    }
    console.log(
      `PASS ${dev ? "development" : "artifact"}: real JSON bootstrap, persisted CSRF, CSRF denial, PHP Argon2id login, encrypted MFA challenge, active admin context, logout, browser login rendering.`,
    );
  } finally {
    await browser.close();
  }
} finally {
  child.kill();
  if (child.exitCode === null) await once(child, "exit");
  await proxy?.close();
  if (privateTestDirectory)
    rmSync(privateTestDirectory, { recursive: true, force: true });
  if (originalTestPath)
    process.env["BLITZ_TEST_CONFIG_FILE"] = originalTestPath;
}
