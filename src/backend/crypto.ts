import sodium from "libsodium-wrappers";
import { randomBytes, createHash } from "node:crypto";
import {
  passwordPolicy,
  parseArgon2id,
  validPassword,
  validBcryptHash,
} from "./password-policy.ts";
import { passwordWork } from "./password-work.ts";
export const randomHex = (bytes = 32) => randomBytes(bytes).toString("hex");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export async function passwordHash(value: string): Promise<string> {
  if (!validPassword(value)) throw Error("Invalid password input.");
  const result = await passwordWork({
    kind: "hash",
    password: Buffer.from(value, "utf8"),
    memory: passwordPolicy.memory,
    iterations: passwordPolicy.iterations,
    parallelism: passwordPolicy.parallelism,
  });
  if (typeof result !== "string" || !parseArgon2id(result))
    throw Error("Password hashing unavailable.");
  return result;
}
export function passwordNeedsRehash(hash: string) {
  // Preserve stronger supported records instead of downgrading costs on login.
  const parsed = parseArgon2id(hash);
  return (
    !parsed ||
    parsed.memory < passwordPolicy.memory ||
    parsed.iterations < passwordPolicy.iterations ||
    parsed.expected.length < passwordPolicy.hashBytes ||
    parsed.salt.length < passwordPolicy.saltBytes
  );
}
export async function passwordVerify(hash: string, password: unknown) {
  if (!validPassword(password)) return false;
  if (validBcryptHash(hash))
    return (
      (await passwordWork({
        kind: "bcrypt",
        hash,
        password: Buffer.from(password, "utf8"),
      })) === true
    );
  const parsed = parseArgon2id(hash);
  if (!parsed) return false;
  return (
    (await passwordWork({
      kind: "verify",
      password: Buffer.from(password, "utf8"),
      ...parsed,
    })) === true
  );
}
function key(value: string) {
  const bytes = Buffer.from(value, "base64");
  if (bytes.length !== 32 || bytes.toString("base64") !== value)
    throw new Error("Encryption configuration unavailable.");
  return bytes;
}
export async function seal(value: string, secret: string, nonce?: Uint8Array) {
  await sodium.ready;
  const n = nonce ?? sodium.randombytes_buf(24);
  return Buffer.concat([
    Buffer.from(n),
    Buffer.from(sodium.crypto_secretbox_easy(value, n, key(secret))),
  ]).toString("base64");
}
export async function open(value: string, secret: string) {
  await sodium.ready;
  const bytes = Buffer.from(value, "base64");
  if (bytes.length < 40 || bytes.toString("base64") !== value)
    throw new Error("Encrypted payload unavailable.");
  return sodium.to_string(
    sodium.crypto_secretbox_open_easy(
      bytes.subarray(24),
      bytes.subarray(0, 24),
      key(secret),
    ),
  );
}
