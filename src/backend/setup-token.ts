import { timingSafeEqual } from "node:crypto";
import { randomHex, digest } from "./crypto.ts";
// Public selector plus 192 random bits. Binding the issued contact into the
// stored hash invalidates a mailed link if that contact is subsequently changed.
export function setupToken(user: string, email: string) {
  const id = BigInt(user);
  if (id <= 0n || id > 18446744073709551615n)
    throw Error("Invalid setup identity.");
  const token = id.toString(16).padStart(16, "0") + randomHex(24);
  return { token, hash: setupHash(token, email) };
}
export function setupIdentity(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const id = BigInt("0x" + token.slice(0, 16));
  return id > 0n ? id.toString() : null;
}
export function setupHash(token: string, email: string) {
  return digest(token + "|" + email.trim().toLowerCase());
}
export function setupMatches(token: string, email: string, stored: string) {
  const expected = Buffer.from(setupHash(token, email));
  const actual = Buffer.from(stored);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
