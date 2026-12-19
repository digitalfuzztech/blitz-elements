import { IncomingMessage } from "node:http";
import { Server, Socket, isIP } from "node:net";
import { TLSSocket } from "node:tls";
import { lstatSync, statSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import type { Environment } from "./config.ts";

export const normalizeIp = (value: string) =>
  value.startsWith("::ffff:") && isIP(value.slice(7)) === 4
    ? value.slice(7)
    : value;
export function nodeTransport(request: Request) {
  const candidate = (
    request as Request & { runtime?: { node?: { req?: unknown } } }
  ).runtime?.node?.req;
  const node =
    candidate instanceof IncomingMessage && candidate.socket instanceof Socket
      ? candidate
      : undefined;
  const socket = node?.socket;
  const server = (socket as (Socket & { server?: unknown }) | undefined)
    ?.server;
  const listener =
    server instanceof Server && server.listening ? server.address() : null;
  const address = socket?.remoteAddress;
  return {
    node,
    listener,
    peer: address && isIP(address) ? normalizeIp(address) : "",
    tls: socket instanceof TLSSocket && socket.encrypted === true,
  };
}
export function rawHeader(node: IncomingMessage | undefined, name: string) {
  const values: string[] = [];
  for (let index = 0; node && index < node.rawHeaders.length; index += 2)
    if (node.rawHeaders[index]?.toLowerCase() === name)
      values.push(node.rawHeaders[index + 1] ?? "");
  return { value: values[0], duplicate: values.length > 1 };
}
type Permission = { uid: number; gid: number; mode: number };
export type UnixFacts = {
  socket: Permission;
  directories: (Permission & { linkUid: number })[];
};
export function unixPermissionsSafe(
  facts: UnixFacts,
  uid: number,
  proxyGid?: number,
) {
  const owner = (value: number) => value === 0 || value === uid;
  const permissions = (entry: Permission) =>
    owner(entry.uid) &&
    !(entry.mode & 0o002) &&
    (!(entry.mode & 0o020) || entry.gid === proxyGid);
  return (
    permissions(facts.socket) &&
    facts.directories.length > 0 &&
    facts.directories.every(
      (entry) =>
        owner(entry.linkUid) &&
        (permissions(entry) || (entry.uid === 0 && !!(entry.mode & 0o1000))),
    )
  );
}
function unixFacts(path: string): UnixFacts | null {
  try {
    if (
      !isAbsolute(path) ||
      path.length > 1024 ||
      [...path].some((character) => character.charCodeAt(0) < 32)
    )
      return null;
    const socket = lstatSync(path);
    if (!socket.isSocket() || socket.isSymbolicLink()) return null;
    const paths = new Set<string>();
    for (const root of [path, realpathSync(path)]) {
      let parent = dirname(root);
      for (let depth = 0; depth < 64; depth++) {
        paths.add(parent);
        const next = dirname(parent);
        if (next === parent) break;
        parent = next;
        if (depth === 63) return null;
      }
    }
    const directories = [...paths].map((parent) => {
      const link = lstatSync(parent),
        entry = statSync(parent);
      if (!entry.isDirectory()) throw Error("Invalid directory.");
      return {
        uid: entry.uid,
        gid: entry.gid,
        mode: entry.mode,
        linkUid: link.uid,
      };
    });
    return {
      socket: { uid: socket.uid, gid: socket.gid, mode: socket.mode },
      directories,
    };
  } catch {
    return null;
  }
}
export function unixProxyProof(
  transport: ReturnType<typeof nodeTransport>,
  env: Environment,
) {
  const path = env["TRUSTED_PROXY_UNIX_SOCKET"];
  const header = env["TRUSTED_PROXY_UNIX_CLIENT_IP_HEADER"];
  const uid =
    typeof process.getuid === "function" ? process.getuid() : undefined;
  const gidValue = env["TRUSTED_PROXY_UNIX_GID"];
  const gid =
    gidValue !== undefined &&
    /^\d{1,10}$/.test(gidValue) &&
    Number(gidValue) <= 4294967295
      ? Number(gidValue)
      : undefined;
  const observed =
    process.platform === "linux" && typeof transport.listener === "string"
      ? unixFacts(transport.listener)
      : null;
  const safe =
    !!observed && uid !== undefined && unixPermissionsSafe(observed, uid, gid);
  let reason = "disabled";
  if (path) {
    reason = "listener_unverified";
    if (
      process.platform === "linux" &&
      transport.node &&
      !transport.peer &&
      typeof transport.listener === "string" &&
      isAbsolute(path) &&
      resolve(path) === transport.listener &&
      observed
    ) {
      reason = "filesystem_permissions_unverified";
      if (safe && (gidValue === undefined || gid !== undefined)) {
        reason = "proxy_header_contract_unverified";
        if (
          env["TRUSTED_PROXY_UNIX_HEADERS_VERIFIED"] === "1" &&
          ["x-real-ip", "x-forwarded-for"].includes(header ?? "")
        )
          reason = "verified";
      }
    }
  }
  return { trusted: reason === "verified", reason, header, observed, safe };
}

let diagnosticCount = 0,
  lastDiagnostic = 0,
  diagnosticStart = 0;
export function proxyDiagnostic(
  request: Request,
  origin: string,
  transport: ReturnType<typeof nodeTransport>,
  proof: ReturnType<typeof unixProxyProof>,
  env: Environment,
  decision: string,
  trust: string,
) {
  if (env["PROXY_DIAGNOSTICS"] !== "1") return;
  const now = Date.now();
  if (!diagnosticStart) diagnosticStart = now;
  if (
    diagnosticCount >= 12 ||
    now - diagnosticStart > 600000 ||
    now - lastDiagnostic < 5000
  )
    return;
  diagnosticCount++;
  lastDiagnostic = now;
  const canonical = new URL(origin).host;
  const safeHost = (value: string | undefined) =>
    value === undefined
      ? "absent"
      : value === canonical
        ? canonical
        : value.length > 260
          ? "invalid"
          : "noncanonical-redacted";
  const proto = rawHeader(transport.node, "x-forwarded-proto");
  const host = rawHeader(transport.node, "x-forwarded-host");
  const peer = transport.peer;
  const privatePeer =
    /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(peer) ||
    peer === "::1" ||
    /^(fc|fd|fe80:)/i.test(peer);
  const configuredPeer = (env["TRUSTED_PROXY_IPS"] ?? "")
    .split(",")
    .map((value) => normalizeIp(value.trim()))
    .includes(peer);
  console.info(
    JSON.stringify({
      event: "blitz_proxy_transport",
      timestamp: new Date(now).toISOString(),
      decision,
      trust,
      requestProtocol: new URL(request.url).protocol,
      nodeIncomingMessage: !!transport.node,
      socketEncrypted: transport.tls,
      peerAddress: peer
        ? privatePeer || configuredPeer
          ? peer
          : "public-peer-redacted"
        : "absent",
      listener:
        typeof transport.listener === "string"
          ? transport.listener.slice(0, 256)
          : transport.listener
            ? "tcp"
            : "unknown",
      transport: proof.observed
        ? "unix-listener"
        : typeof transport.listener === "string"
          ? "unverified-local-listener"
          : transport.peer
            ? "tcp"
            : "unknown",
      unixProof: proof.reason,
      socketUid: proof.observed?.socket.uid,
      socketGid: proof.observed?.socket.gid,
      socketMode: proof.observed
        ? (proof.observed.socket.mode & 0o7777).toString(8)
        : undefined,
      filesystemPermissionsSafe: proof.safe,
      forwardedProtocol: proto.duplicate
        ? "duplicate"
        : proto.value === undefined
          ? "absent"
          : ["http", "https"].includes(proto.value)
            ? proto.value
            : "invalid",
      forwardedHost: host.duplicate ? "duplicate" : safeHost(host.value),
      host: safeHost(rawHeader(transport.node, "host").value),
      clientIpHeaderPresent: !!rawHeader(
        transport.node,
        proof.header ?? "x-forwarded-for",
      ).value,
    }),
  );
}
