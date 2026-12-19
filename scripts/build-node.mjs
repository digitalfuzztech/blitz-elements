import { spawn } from "node:child_process";
const child = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "build"],
  {
    stdio: "inherit",
    env: { ...process.env, BLITZ_NODE_BUILD: "1" },
  },
);
child.on("error", () => {
  process.exitCode = 1;
});
child.on("exit", async (code) => {
  process.exitCode = code ?? 1;
  if (code === 0) {
    try {
      await import("./package-native-runtime.mjs");
    } catch {
      console.error("Native runtime packaging failed.");
      process.exitCode = 1;
    }
  }
});
