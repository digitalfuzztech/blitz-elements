import assert from "node:assert/strict";
import { test } from "node:test";
import {
  api,
  apiBase,
  ApiError,
  clearSession,
  getSession,
  productPath,
} from "../src/lib/api.ts";

test("API client fails closed and handles sessions, CSRF, validation and tenant selection", async () => {
  const originalFetch = globalThis.fetch;
  const fakeWindow = {
    BLITZ_API_BASE_PATH: "/api/v1",
    location: { search: "" },
  };
  const calls: RequestInit[] = [];
  let body: unknown = {
    access: { status: "anonymous" },
    user: null,
    csrfToken: "unit-csrf",
  };
  let status = 200;
  let contentType = "application/json";
  Object.defineProperty(globalThis, "window", {
    value: fakeWindow,
    configurable: true,
  });
  globalThis.fetch = async (_input, init) => {
    calls.push(init ?? {});
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": contentType },
    });
  };
  try {
    clearSession();
    assert.equal((await getSession()).access.status, "anonymous");
    body = { message: "Server-confirmed" };
    await api("/auth/login", {
      method: "POST",
      data: { email: "test@example.invalid" },
    });
    assert.equal(calls.at(-1)?.credentials, "same-origin");
    assert.equal(
      (calls.at(-1)?.headers as Record<string, string>)["X-CSRF-Token"],
      "unit-csrf",
    );
    status = 422;
    body = {
      error: {
        code: "validation_failed",
        message: "Check email",
        fields: { email: "Invalid" },
      },
    };
    await assert.rejects(
      api("/auth/login", { method: "POST" }),
      (e: unknown) =>
        e instanceof ApiError &&
        e.status === 422 &&
        e.fields["email"] === "Invalid",
    );
    status = 200;
    contentType = "text/html";
    await assert.rejects(
      api("/portal"),
      (e: unknown) => e instanceof ApiError && e.code === "invalid_response",
    );
    clearSession();
    assert.equal((await getSession()).available, false);
    contentType = "application/json";
    clearSession();
    fakeWindow.location.search = "?business=other-tenant";
    body = {
      access: {
        status: "authenticated",
        userId: "isolated-test",
        entitlements: [
          { productId: "task-manager", businessId: "1", status: "active" },
        ],
        memberships: [
          { productId: "task-manager", businessId: "1", role: "owner" },
        ],
        selectedBusinesses: { "task-manager": "1" },
      },
      user: null,
      csrfToken: "unit",
    };
    const session = await getSession();
    assert.equal(
      session.access.status === "authenticated" &&
        session.access.selectedBusinesses["task-manager"],
      "1",
    );
    fakeWindow.BLITZ_API_BASE_PATH = "https://other.invalid/api";
    assert.throws(apiBase, /same-origin/);
    assert.equal(
      productPath("task-manager", "a/b"),
      "/products/task-manager/businesses/a%2Fb",
    );
  } finally {
    globalThis.fetch = originalFetch;
    Reflect.deleteProperty(globalThis, "window");
    clearSession();
  }
  assert.equal(
    (await getSession()).available,
    false,
    "SSR never serializes authenticated data",
  );
});
