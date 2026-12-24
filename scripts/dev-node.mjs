import { loadEnvironment } from "../src/backend/environment.mjs";
loadEnvironment();
import { spawn } from "node:child_process";
// Windows keeps the established kernel Job Object containment. The supervisor is
// foreground, shares this console and owns all descendants; it is not a daemon.
if (process.platform === "win32") {
  const supervisor = spawn(
    "powershell.exe",
    ["-NoProfile", "-File", "scripts/start-native.ps1"],
    {
      stdio: "inherit",
      env: { ...process.env, BLITZ_NATIVE_NODE: process.execPath },
      windowsHide: false,
    },
  );
  process.exitCode = await new Promise((resolve) => {
    supervisor.once("error", () => {
      console.error("Native foreground supervisor could not start.");
      resolve(1);
    });
    supervisor.once("exit", (code) => resolve(code ?? 1));
  });
} else await import("./dev-server.mjs");
