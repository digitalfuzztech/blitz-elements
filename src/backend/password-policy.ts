// PHC parsing/resource policy, not a password-hashing algorithm.
export const passwordPolicy = Object.freeze({
  memory: 65536,
  iterations: 3,
  parallelism: 1,
  saltBytes: 16,
  hashBytes: 32,
  maxMemory: 131072,
  maxIterations: 6,
  maxParallelism: 4,
  workers: 1,
  queue: 8,
  deadlineMs: 15000,
});
export function validPassword(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Buffer.byteLength(value, "utf8") > 0 &&
    Buffer.byteLength(value, "utf8") <= 1024 &&
    !value.includes("\0") &&
    Buffer.from(value, "utf8").toString("utf8") === value
  );
}
export function parseArgon2id(hash: unknown) {
  if (typeof hash !== "string" || hash.length > 512) return null;
  const fields =
    /^\$argon2id\$v=19\$m=([1-9]\d{0,5}),t=([1-9]\d?),p=([1-9]\d?)\$([A-Za-z0-9+/]{11,86})\$([A-Za-z0-9+/]{22,86})$/.exec(
      hash,
    );
  if (!fields) return null;
  const memory = Number(fields[1]),
    iterations = Number(fields[2]),
    parallelism = Number(fields[3]);
  // Accept the current policy and bounded stronger/default PHP/Node variants.
  if (
    memory < passwordPolicy.memory ||
    iterations < passwordPolicy.iterations ||
    memory > passwordPolicy.maxMemory ||
    iterations > passwordPolicy.maxIterations ||
    parallelism > passwordPolicy.maxParallelism ||
    memory < 8 * parallelism
  )
    return null;
  const salt = Buffer.from(fields[4]!, "base64"),
    expected = Buffer.from(fields[5]!, "base64");
  const encode = (bytes: Buffer) => bytes.toString("base64").replace(/=+$/, "");
  if (
    salt.length < 8 ||
    salt.length > 64 ||
    expected.length < 16 ||
    expected.length > 64 ||
    encode(salt) !== fields[4] ||
    encode(expected) !== fields[5]
  )
    return null;
  return { memory, iterations, parallelism, salt, expected };
}
export function validBcryptHash(hash: unknown): hash is string {
  return (
    typeof hash === "string" &&
    /^\$2[aby]\$(0[4-9]|1[0-6])\$[./A-Za-z0-9]{53}$/.test(hash)
  );
}
