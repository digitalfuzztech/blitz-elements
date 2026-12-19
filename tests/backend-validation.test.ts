import { test } from "node:test";
import assert from "node:assert/strict";
import { requestBody, ApiError } from "../src/backend/http.ts";
import { centralPassword, contactEmail } from "../src/backend/validation.ts";
test("native JSON transport bounds size, content type, depth and Unicode", async () => {
  const make = (body: string, contentType = "application/json") =>
    new Request("http://localhost/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": contentType },
      body,
    });
  assert.deepEqual(await requestBody(make('{"fixture":true}')), {
    fixture: true,
  });
  await assert.rejects(
    requestBody(make("{}", "text/plain")),
    (e) => e instanceof ApiError && e.status === 415,
  );
  await assert.rejects(
    requestBody(make(JSON.stringify({ value: "x".repeat(65536) }))),
    (e) => e instanceof ApiError && e.status === 413,
  );
  await assert.rejects(
    requestBody(make('{"child":'.repeat(32) + "{}" + "}".repeat(32))),
  );
  await assert.rejects(
    requestBody(make('{"value":"\\ud800"}')),
    (e) => e instanceof ApiError && e.status === 400,
  );
  await assert.rejects(
    requestBody(make("[]")),
    (e) => e instanceof ApiError && e.status === 400,
  );
});
test("password and contact validation retain security error contracts", () => {
  assert.throws(
    () => centralPassword({ password: "short" }),
    (e) => e instanceof ApiError && e.code === "invalid_password",
  );
  assert.throws(
    () =>
      centralPassword({
        password: "Valid-fixture-password",
        passwordConfirmation: "mismatch",
      }),
    (e) => e instanceof ApiError && e.code === "password_mismatch",
  );
  assert.equal(contactEmail("TEST@example.invalid"), "test@example.invalid");
  assert.throws(() => contactEmail("invalid..contact@example.invalid"));
});
