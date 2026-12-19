import { ApiError } from "./http.ts";
import { z } from "zod";
import { normalizeIdentifier } from "./identifiers.ts";
export function contactEmail(value: unknown) {
  const parsed = z.string().trim().max(254).email().safeParse(value);
  if (!parsed.success)
    throw new ApiError(422, "validation_failed", "Enter a valid email.", {
      email: "Invalid email.",
    });
  return normalizeIdentifier(parsed.data);
}
export function centralPassword(data: Record<string, unknown>) {
  const p = data["password"];
  if (
    typeof p !== "string" ||
    Buffer.byteLength(p) < 12 ||
    Buffer.byteLength(p) > 1024 ||
    p.includes("\0")
  )
    throw new ApiError(
      422,
      "invalid_password",
      "Use a password of 12 to 1024 bytes.",
    );
  if (
    data["passwordConfirmation"] != null &&
    data["passwordConfirmation"] !== p
  )
    throw new ApiError(422, "password_mismatch", "Passwords do not match.");
  return p;
}
