import type { PoolConnection, ResultSetHeader } from "mysql2/promise";
import { rows } from "./admin-common.ts";
import { ApiError } from "./http.ts";
import { digest } from "./crypto.ts";
export function normalizeIdentifier(value: string) {
  const normalized = value.trim().toLowerCase();
  if (
    Buffer.byteLength(normalized) > 254 ||
    !/^[a-z0-9][a-z0-9._+-]*@[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(normalized)
  )
    throw new ApiError(
      422,
      "invalid_identifier",
      "Enter a valid email or Business Login ID.",
    );
  return normalized;
}
export function identifierStem(name: string) {
  const transliterations: Record<string, string> = {
    ß: "ss",
    Æ: "AE",
    æ: "ae",
    Œ: "OE",
    œ: "oe",
    Ø: "O",
    ø: "o",
    Ð: "D",
    ð: "d",
    Þ: "TH",
    þ: "th",
    Ł: "L",
    ł: "l",
    Đ: "D",
    đ: "d",
  };
  let stem = name
    .replace(/[ßÆæŒœØøÐðÞþŁłĐđ]/g, (c) => transliterations[c]!)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 48);
  if (
    !stem ||
    [
      "admin",
      "administrator",
      "products",
      "blitz",
      "blitzelement",
      "blitzelements",
      "support",
      "security",
      "www",
      "root",
      "system",
    ].includes(stem)
  )
    stem = "business" + digest(name).slice(0, 12);
  return stem;
}
export async function reserveIdentifier(
  c: PoolConnection,
  user: string,
  kind: "email" | "business",
  identifier: string,
  membership: string | null = null,
) {
  const normalized = normalizeIdentifier(identifier);
  if (
    kind === "business" &&
    (
      await rows(c, "SELECT user_id FROM be_contacts WHERE email=?", [
        normalized,
      ])
    ).length
  )
    throw new ApiError(
      409,
      "reserved_identifier",
      "This identifier is reserved.",
    );
  const [r] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_login_identifiers(identifier,user_id,kind,membership_id) VALUES (?,?,?,?)",
    [normalized, user, kind, membership],
  );
  return String(r.insertId);
}
export async function allocateNamespace(
  c: PoolConnection,
  business: string,
  name: string,
) {
  const stem = identifierStem(name);
  for (let n = 1; n <= 10000; n++) {
    const candidate = stem + (n === 1 ? "" : n) + ".com";
    try {
      await c.execute(
        "INSERT INTO be_business_identity(business_id,namespace) VALUES (?,?)",
        [business, candidate],
      );
      return candidate;
    } catch (e) {
      if (
        !(e instanceof Error) ||
        !("errno" in e) ||
        e.errno !== 1062 ||
        (
          await rows(
            c,
            "SELECT business_id FROM be_business_identity WHERE business_id=?",
            [business],
          )
        ).length
      )
        throw e;
    }
  }
  throw new ApiError(409, "allocation_failed", "Unable to reserve identifier.");
}
export async function allocateMemberIdentifier(
  c: PoolConnection,
  user: string,
  membership: string,
  name: string,
) {
  const m = (
    await rows(
      c,
      "SELECT b.namespace FROM be_memberships m JOIN be_business_identity b ON b.business_id=m.business_id WHERE m.id=? AND m.user_id=?",
      [membership, user],
    )
  )[0];
  if (!m) throw new ApiError(403, "forbidden", "Membership unavailable.");
  const stem = identifierStem(name);
  for (let n = 1; n <= 10000; n++) {
    const candidate = stem + (n === 1 ? "" : n) + "@" + String(m["namespace"]);
    if (
      (
        await rows(c, "SELECT user_id FROM be_contacts WHERE email=?", [
          candidate,
        ])
      ).length
    )
      continue;
    try {
      return await reserveIdentifier(
        c,
        user,
        "business",
        candidate,
        membership,
      );
    } catch (e) {
      if (!(e instanceof Error) || !("errno" in e) || e.errno !== 1062) throw e;
    }
  }
  throw new ApiError(409, "allocation_failed", "Unable to reserve identifier.");
}
