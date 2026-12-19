// Controlled local test transport only. Never used by the application runtime.
import { createServer, request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function testTlsProxy(
  upstream: { hostname?: string; port?: number; socketPath?: string },
  port = 3198,
) {
  const directory = mkdtempSync(join(tmpdir(), "blitz-tls-proxy-"));
  const key = join(directory, "key.pem"),
    cert = join(directory, "cert.pem");
  try {
    const opensslConfig = join(directory, "openssl.cnf");
    writeFileSync(opensslConfig, "[req]\ndistinguished_name=dn\n[dn]\n");
    execFileSync(
      process.env["BLITZ_TEST_OPENSSL"] ??
        (process.platform === "win32"
          ? "C:/Program Files/Git/usr/bin/openssl.exe"
          : "openssl"),
      [
        "req",
        "-config",
        opensslConfig,
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=DNS:localhost,IP:127.0.0.1",
        "-keyout",
        key,
        "-out",
        cert,
      ],
      { stdio: "ignore" },
    );
    const ca = readFileSync(cert);
    const origin = `https://localhost:${port}`;
    const server = createServer(
      { key: readFileSync(key), cert: ca },
      (req, res) => {
        // Overwrite ALL client forwarding metadata; the peer address comes from TLS.
        const headers = Object.fromEntries(
          Object.entries(req.headers).filter(
            ([name]) =>
              !["forwarded", "x-real-ip", "host", "connection"].includes(
                name,
              ) && !name.startsWith("x-forwarded-"),
          ),
        );
        headers["host"] = new URL(origin).host;
        headers["x-forwarded-host"] = new URL(origin).host;
        headers["x-forwarded-proto"] = "https";
        headers["x-forwarded-for"] = req.socket.remoteAddress!;
        headers["x-real-ip"] = req.socket.remoteAddress!;
        const outgoing = httpRequest(
          { ...upstream, path: req.url, method: req.method, headers },
          (response) => {
            res.writeHead(response.statusCode!, response.headers);
            response.pipe(res);
          },
        );
        outgoing.on("error", () => {
          res.writeHead(502);
          res.end();
        });
        req.pipe(outgoing);
      },
    );
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", resolve);
    });
    return {
      origin,
      ca,
      async close() {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) =>
          server.close((error) => (error ? reject(error) : resolve())),
        );
        rmSync(directory, { recursive: true, force: true });
      },
      async get(
        path: string,
        headers: Record<string, string> = {},
        localAddress?: string,
      ) {
        return new Promise<{ status: number; body: string; buffer: Buffer }>(
          (resolve, reject) => {
            const req = httpsRequest(
              `${origin}${path}`,
              {
                hostname: "127.0.0.1",
                servername: "localhost",
                ca,
                headers,
                localAddress,
              },
              (res) => {
                const chunks: Buffer[] = [];
                res.on("data", (b: Buffer) => chunks.push(b));
                res.on("end", () => {
                  const buffer = Buffer.concat(chunks);
                  resolve({
                    status: res.statusCode!,
                    body: buffer.toString("utf8"),
                    buffer,
                  });
                });
              },
            );
            req.on("error", reject);
            req.end();
          },
        );
      },
    };
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
}
