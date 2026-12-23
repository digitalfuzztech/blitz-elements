import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Run against the packaged Node artifact; authenticated behavior has dedicated browser suites.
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
    assert.match(html, /href="\/contact"/, `${path} contact entry`);
  } else {
    for (const footer of html.matchAll(/<footer[\s\S]*?<\/footer>/g))
      assert.doesNotMatch(
        footer[0],
        /href="\/(?:products|services|solutions)(?:["/])/,
        `${path} no marketing footer navigation`,
      );
    assert.match(html, /noindex, nofollow/, `${path} private metadata`);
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
  `Passed ${publicPaths.length} public routes, ${appPaths.length} application routes, and 5 not-found checks against ${origin}.`,
);
