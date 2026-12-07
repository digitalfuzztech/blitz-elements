import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Run against `npm run preview` to validate the actual Nitro/Cloudflare artifact.
const origin = process.argv[2] ?? "http://127.0.0.1:4173";
const publicPaths = ["/", "/contact", "/book-demo"];
for (const section of ["products", "services", "solutions", "industries"]) {
  publicPaths.push(`/${section}`);
  const content = await readFile(
    new URL(`../src/data/${section}.ts`, import.meta.url),
    "utf8",
  );
  for (const match of content.matchAll(/slug: "([^"]+)"/g))
    publicPaths.push(`/${section}/${match[1]}`);
}
const appPaths = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/auth/complete",
  "/portal",
  "/app/task-manager",
  "/app/task-manager/setup",
  "/app/task-manager/projects",
  "/app/task-manager/tasks",
  "/app/task-manager/reports",
  "/app/task-manager/settings",
  "/app/whatsapp-ai-chatbot",
  "/app/setup",
  "/app",
  "/app/projects",
  "/app/tasks",
  "/app/reports",
  "/app/settings",
  "/admin",
];

for (const path of [...publicPaths, ...appPaths]) {
  const response = await fetch(new URL(path, origin));
  assert.equal(response.status, 200, `${path} status`);
  const html = await response.text();
  assert.equal(
    (html.match(/id="main"/g) ?? []).length,
    1,
    `${path} main landmark`,
  );
  assert.match(html, /<h1[\s>]/, `${path} page heading`);
  if (publicPaths.includes(path)) {
    assert.match(html, /<footer[\s>]/, `${path} public footer`);
    assert.match(html, /href="\/login"/, `${path} login entry`);
    assert.match(html, /href="\/contact"/, `${path} contact entry`);
  } else {
    assert.doesNotMatch(html, /<footer[\s>]/, `${path} no marketing footer`);
    assert.match(html, /noindex, nofollow/, `${path} private metadata`);
    assert.match(
      html,
      /not connected|unavailable|not signed in/i,
      `${path} honest foundation state`,
    );
  }
  if (
    [
      "/login",
      "/forgot-password",
      "/reset-password",
      "/app/setup",
      "/app/task-manager/setup",
    ].includes(path)
  ) {
    assert.match(
      html,
      /<fieldset disabled/,
      `${path} cannot collect credentials or save onboarding`,
    );
  }
  if (path === "/app/tasks" || path === "/app/task-manager/tasks")
    assert.match(html, /<table[\s>]/, "task table rendered");
  if (path === "/login") {
    assert.match(html, /<title>Login to Blitz Elements<\/title>/);
    assert.match(
      html,
      /Sign in to your Blitz Elements account to access your products\./,
    );
    assert.match(html, />Sign In<\/button>/);
    assert.doesNotMatch(
      html,
      /Welcome to Task Manager|Blitz Elements Task Manager/,
    );
    assert.match(html, /href="\/portal"/);
  }
  if (path === "/portal") {
    assert.match(html, /My Products/);
    assert.match(html, /Discover Products/);
    assert.match(html, /Orders and subscriptions/);
    assert.match(html, /<button[^>]*disabled[^>]*>Open Product<\/button>/);
    assert.doesNotMatch(
      html,
      /href="\/app\/(task-manager|whatsapp-ai-chatbot)"/,
    );
  }
}
for (const [legacy, canonical] of Object.entries({
  "/app": "/portal",
  "/app/setup": "/app/task-manager/setup",
  "/app/projects": "/app/task-manager/projects",
  "/app/tasks": "/app/task-manager/tasks",
  "/app/reports": "/app/task-manager/reports",
  "/app/settings": "/app/task-manager/settings",
})) {
  const response = await fetch(new URL(legacy, origin), { redirect: "manual" });
  assert.ok(
    [301, 302, 303, 307, 308].includes(response.status),
    `${legacy} redirect status`,
  );
  assert.equal(
    new URL(response.headers.get("location"), origin).pathname,
    canonical,
    `${legacy} canonical destination`,
  );
}
for (const section of ["products", "services", "solutions", "industries"]) {
  const response = await fetch(new URL(`/${section}/not-a-real-slug`, origin));
  assert.equal(response.status, 404, `${section} invalid slug`);
}
assert.equal((await fetch(new URL("/not-a-real-route", origin))).status, 404);
console.log(
  `Passed ${publicPaths.length} public routes, ${appPaths.length} foundation routes, and 5 not-found checks against ${origin}.`,
);
