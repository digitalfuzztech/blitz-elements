import assert from "node:assert/strict";
import { publicPaths, applicationPaths } from "./shared-hosting-routes.mjs";
const origin = process.argv[2] ?? "http://127.0.0.1:4173";
for (const path of publicPaths) {
  const r = await fetch(origin + path);
  assert.equal(r.status, 200, path);
  const html = await r.text();
  assert.match(html, /<h1[\s>]/, path);
  assert.match(html, /<title>/, path);
  assert.match(html, /aria-label="Checking account session"/, path);
  assert.doesNotMatch(html, /href="\/admin\/(internal|products)"/, path);
  assert.doesNotMatch(html, /"contactEmail":|"userId":|"secret_cipher":/, path);
}
for (const path of applicationPaths) {
  const r = await fetch(origin + path);
  assert.equal(r.status, 200, path);
  const html = await r.text();
  assert.match(html, /noindex, nofollow/, path);
  assert.doesNotMatch(html, /"contactEmail":|"userId":|"secret_cipher":/, path);
}
for (const path of [
  "/not-a-real-route",
  "/products/not-a-real-slug",
  "/services/not-a-real-slug",
  "/industries/not-a-real-slug",
  "/solutions/not-a-real-slug",
])
  assert.equal((await fetch(origin + path)).status, 404, path);
console.log(
  `Passed standard production HTTP checks: ${publicPaths.length} public routes, ${applicationPaths.length} nonpersonalized application routes, 5 real 404s.`,
);
