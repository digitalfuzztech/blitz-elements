import { readFile } from "node:fs/promises";

// Enumerate the existing local catalog, not customer records or runtime data.
export const publicPaths = ["/", "/contact", "/book-demo"];
for (const section of ["products", "services", "solutions", "industries"]) {
  publicPaths.push(`/${section}`);
  const source = await readFile(
    new URL(`../src/data/${section}.ts`, import.meta.url),
    "utf8",
  );
  for (const match of source.matchAll(/slug: "([^"]+)"/g))
    publicPaths.push(`/${section}/${match[1]}`);
}

export const applicationPaths = [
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
  "/admin",
];

export const legacyRedirects = {
  "/app": "/portal",
  "/app/setup": "/app/task-manager/setup",
  "/app/projects": "/app/task-manager/projects",
  "/app/tasks": "/app/task-manager/tasks",
  "/app/reports": "/app/task-manager/reports",
  "/app/settings": "/app/task-manager/settings",
};

publicPaths.push(
  "/portfolio",
  ...[
    "nepal-heaven",
    "easyev-nepal",
    "umanga-nepal",
    "gamepills",
    "aarogya",
    "flybidesh",
    "flash-flights",
    "dreamworld-tour",
  ].map((s) => "/portfolio/projects/" + s),
);
applicationPaths.push("/portfolio/print");

applicationPaths.push(
  "/activate-account",
  "/security/verify",
  "/account/security",
  ...[
    "internal_admin",
    "products_admin",
    "main_owner",
    "co_owner",
    "manager",
    "staff",
  ].map((role) => "/account/verify/" + role),
);

applicationPaths.push("/admin/internal", "/admin/products");

applicationPaths.push("/verify-contact");
