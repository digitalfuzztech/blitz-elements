import { loadEnvironment } from "../src/backend/environment.mjs";
loadEnvironment();
const { configuration } =
  await import("../.output/server/operators/config.mjs");
const config = configuration();
if (!config.production) {
  process.env.HOST = process.env.NITRO_HOST =
    new URL(config.origin).hostname === "[::1]" ? "::1" : "127.0.0.1";
  process.env.PORT = process.env.NITRO_PORT =
    new URL(config.origin).port || "80";
}
await import("../.output/server/index.mjs");
