import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import {
  passwordHash,
  passwordVerify,
  passwordNeedsRehash,
} from "../src/backend/crypto.ts";
import {
  parseArgon2id,
  passwordPolicy,
} from "../src/backend/password-policy.ts";
import { passwordWorkStatus } from "../src/backend/password-work.ts";

test("portable Argon2id verifies native/PHP hashes and emits PHP-compatible PHC with exact byte encoding", async () => {
  const fixtures = JSON.parse(
    await readFile(
      new URL("./fixtures/argon2-native.json", import.meta.url),
      "utf8",
    ),
  ) as { fixtures: { password: string; hash: string }[] };
  for (const fixture of fixtures.fixtures) {
    assert.equal(
      await passwordVerify(fixture.hash, fixture.password),
      true,
      "native 0.45.3 compatibility",
    );
    assert.equal(
      await passwordVerify(fixture.hash, fixture.password + "wrong"),
      false,
    );
  }
  for (const password of [
    "PHP-compatible-test-passphrase",
    "नमस्ते-🔐-é-é",
    "😀".repeat(256),
  ]) {
    const encoded = Buffer.from(password, "utf8").toString("base64");
    const php = execFileSync(
      "php",
      [
        "-r",
        "echo password_hash(base64_decode($argv[1]),PASSWORD_ARGON2ID,['memory_cost'=>65536,'time_cost'=>3,'threads'=>1]);",
        encoded,
      ],
      { encoding: "utf8" },
    );
    assert.equal(await passwordVerify(php, password), true);
    const hash = await passwordHash(password),
      parsed = parseArgon2id(hash);
    assert.ok(parsed);
    assert.equal(parsed.memory, 65536);
    assert.equal(parsed.iterations, 3);
    assert.equal(parsed.parallelism, 1);
    assert.equal(parsed.salt.length, 16);
    assert.equal(parsed.expected.length, 32);
    assert.equal(passwordNeedsRehash(hash), false);
    const valid = execFileSync(
      "php",
      [
        "-r",
        "echo password_verify(base64_decode($argv[1]),$argv[2])?'valid':'invalid';",
        encoded,
        hash,
      ],
      { encoding: "utf8" },
    );
    assert.equal(
      valid,
      "valid",
      "retained PHP verifies newly generated portable PHC",
    );
    assert.equal(await passwordVerify(hash, password), true);
  }
  const a = await passwordHash("Distinct salts test passphrase"),
    b = await passwordHash("Distinct salts test passphrase");
  assert.notEqual(
    parseArgon2id(a)?.salt.toString("hex"),
    parseArgon2id(b)?.salt.toString("hex"),
  );
  assert.equal(
    await passwordVerify(
      await passwordHash("é-password-fixture"),
      "é-password-fixture",
    ),
    false,
    "no Unicode normalization",
  );
  const stronger = execFileSync(
    "php",
    [
      "-r",
      "echo password_hash('Stronger non-production fixture',PASSWORD_ARGON2ID,['memory_cost'=>65536,'time_cost'=>4,'threads'=>4]);",
    ],
    { encoding: "utf8" },
  );
  assert.equal(
    await passwordVerify(stronger, "Stronger non-production fixture"),
    true,
    "PHP multi-lane PHC compatibility",
  );
  assert.equal(
    passwordNeedsRehash(stronger),
    false,
    "do not automatically replace stronger supported costs with the generation baseline",
  );
});

test("malformed/unsafe PHC and invalid password bytes are rejected before expensive work", async () => {
  const hash = await passwordHash("Malformed hash rejection fixture");
  const invalid = [
    "",
    hash.replace("v=19", "v=16"),
    hash.replace("argon2id", "argon2i"),
    hash.replace("m=65536", "m=999999"),
    hash.replace("m=65536", "m=8192"),
    hash.replace("t=3", "t=99"),
    hash.replace("t=3", "t=1"),
    hash.replace("p=1", "p=99"),
    hash.replace("p=1", "p=0"),
    hash + "=",
    hash + "$extra",
    hash.replace("m=65536,t=3,p=1", "m=65536,t=3,p=1,p=1"),
    "$2y$31$" + "a".repeat(53),
  ];
  for (const encoded of invalid)
    assert.equal(
      await passwordVerify(encoded, "Malformed hash rejection fixture"),
      false,
    );
  for (const password of [
    "",
    "a".repeat(1025),
    "😀".repeat(257),
    "bad\0password",
    "\ud800",
  ]) {
    assert.equal(await passwordVerify(hash, password), false);
    await assert.rejects(passwordHash(password), /Invalid password/);
  }
  assert.equal(passwordNeedsRehash("malformed"), true);
  assert.equal(passwordNeedsRehash("$2y$12$" + "a".repeat(53)), true);
});

test("concurrent password work bounds workers, queued passwords and main-thread blocking", async (context) => {
  let maximum = 0,
    ticks = 0,
    peak = process.memoryUsage().rss;
  const baseline = peak;
  const poll = setInterval(() => {
    maximum = Math.max(maximum, passwordWorkStatus().active);
    ticks++;
    peak = Math.max(peak, process.memoryUsage().rss);
  }, 5);
  try {
    const attempts = await Promise.allSettled(
      Array.from({ length: 20 }, (_, index) =>
        passwordHash("Concurrent fixture password " + index),
      ),
    );
    assert.equal(
      attempts.filter((result) => result.status === "fulfilled").length,
      passwordPolicy.workers + passwordPolicy.queue,
    );
    for (const result of attempts.filter(
      (result) => result.status === "rejected",
    ))
      assert.equal((result.reason as { status: number }).status, 503);
    assert.equal(maximum, 1);
    assert.ok(
      ticks > 5,
      "HTTP/main event loop remains responsive during WASM hashing",
    );
    assert.ok(
      peak - baseline < 320 * 1024 * 1024,
      "bounded one-worker memory growth",
    );
    context.diagnostic(
      JSON.stringify({
        maximumWorkers: maximum,
        admitted: attempts.filter((value) => value.status === "fulfilled")
          .length,
        rejected: attempts.filter((value) => value.status === "rejected")
          .length,
        eventLoopTicks: ticks,
        peakGrowthMiB: Math.ceil((peak - baseline) / 1024 / 1024),
      }),
    );
    for (let i = 0; passwordWorkStatus().active && i < 100; i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(passwordWorkStatus().active, 0);
    assert.equal(passwordWorkStatus().queued, 0);
  } finally {
    clearInterval(poll);
  }
});
