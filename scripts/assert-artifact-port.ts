import { createServer } from "node:net";
export async function assertArtifactPort(origin: string) {
  const url = new URL(origin),
    port = Number(url.port);
  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    !Number.isInteger(port) ||
    port < 1024 ||
    port === 3001
  )
    throw Error(
      "Artifact tests require a dedicated explicit loopback port; ordinary development port 3001 is protected.",
    );
  const probe = createServer();
  await new Promise<void>((resolve, reject) =>
    probe
      .once("error", () =>
        reject(
          Error(
            "Artifact test port is already occupied; no request was made to the existing runtime.",
          ),
        ),
      )
      .listen(port, "127.0.0.1", resolve),
  );
  await new Promise<void>((resolve, reject) =>
    probe.close((e) => (e ? reject(e) : resolve())),
  );
}
