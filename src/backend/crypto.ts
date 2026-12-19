import argon2 from "argon2";
import sodium from "libsodium-wrappers";
import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
export const randomHex = (bytes = 32) => randomBytes(bytes).toString("hex");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const passwordHash = (value: string) =>
  argon2.hash(value, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
export function passwordNeedsRehash(hash: string) {
  try {
    return (
      !hash.startsWith("$argon2id$") ||
      argon2.needsRehash(hash, {
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 1,
      })
    );
  } catch {
    return true;
  }
}
export async function passwordVerify(hash: string, password: unknown) {
  if (
    typeof password !== "string" ||
    Buffer.byteLength(password) > 1024 ||
    password.includes("\0")
  )
    return false;
  try {
    if (/^\$2[aby]\$/.test(hash)) return await bcrypt.compare(password, hash);
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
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
