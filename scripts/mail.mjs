// Private bounded scheduler entry. No HTTP route and no embedded credentials.
if (process.env.BLITZ_MAIL_WORKER_AUTHORIZED !== "1")
  throw Error("Explicit scheduled mail-worker authorization required.");
const target = process.env.DB_NAME || process.env.DB_DATABASE;
if (!target) throw Error("An explicit database target is required.");
process.argv = [
  process.execPath,
  new URL("backend.ts", import.meta.url).pathname,
  "mail:process",
  "--allow-write",
  `--database=${target}`,
  ...(process.env.APP_ENV === "production" ? ["--production-approved"] : []),
];
await import("./backend.ts");
