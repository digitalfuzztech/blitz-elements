import assert from "node:assert/strict";
import { request } from "playwright";
// Phase 1 replaces the Phase 0 legacy-password-only acceptance expectations.
const origin = "http://localhost:3001";
const context = await request.newContext();
let checks = 0;
try {
  for (const [path, method, expected] of [
    ["/auth/register", "POST", 403],
    ["/orders", "POST", 503],
    ["/products/task-manager/businesses/1/tasks", "GET", 503],
    ["/products/whatsapp-ai-chatbot/businesses/1/dashboard", "GET", 503],
    ["/businesses", "POST", 503],
    ["/invitations/accept", "POST", 503],
    ["/account/context", "GET", 401],
    ["/account/security", "GET", 401],
    ["/account/verify/internal_admin", "GET", 401],
    ["/account/verify/products_admin", "GET", 401],
    ["/admin", "GET", 404],
    ["/portal", "GET", 404],
    ["/auth/verify-email", "POST", 404],
    ["/auth/login", "GET", 405],
  ]) {
    const response = await context.fetch(origin + "/api/v1" + path, {
      method,
      ...(method === "POST" ? { data: {} } : {}),
    });
    assert.equal(response.status(), expected);
    checks++;
  }
  const state = await (
    await context.get(origin + "/api/v1/auth/session")
  ).json();
  assert.equal(state.stage, "anonymous");
  checks++;
  assert.equal(
    (await context.post(origin + "/api/v1/auth/logout", { data: {} })).status(),
    403,
  );
  checks++;
  assert.equal(
    (
      await context.post(origin + "/api/v1/auth/logout", {
        headers: { Origin: origin, "X-CSRF-Token": state.csrfToken },
        data: {},
      })
    ).status(),
    200,
  );
  checks++;
  console.log(
    `Passed ${checks} Phase 1 HTTP containment/stage boundary checks against local PHP. Six-role authentication is tested separately.`,
  );
} finally {
  await context.dispose();
}
