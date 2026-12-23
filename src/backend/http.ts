export class ApiError extends Error {
  public status: number;
  public code: string;
  public fields: Record<string, string>;
  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
export async function requestBody(request: Request, maximumBytes = 65536) {
  if (
    !(request.headers.get("content-type") ?? "")
      .toLowerCase()
      .startsWith("application/json")
  )
    throw new ApiError(415, "json_required", "Use application/json.");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "invalid_json", "Invalid JSON.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > maximumBytes) {
        await reader.cancel();
        throw new ApiError(413, "body_too_large", "Request is too large.");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const value: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
    );
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new ApiError(400, "invalid_json", "Expected a JSON object.");
    const pending: { value: unknown; depth: number }[] = [{ value, depth: 1 }];
    const malformed = (s: string) =>
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(
        s,
      );
    while (pending.length) {
      const current = pending.pop()!;
      if (typeof current.value === "string") {
        if (malformed(current.value)) throw Error();
      } else if (current.value && typeof current.value === "object") {
        if (current.depth >= 32) throw Error();
        for (const [key, child] of Object.entries(current.value)) {
          if (malformed(key)) throw Error();
          pending.push({ value: child, depth: current.depth + 1 });
        }
      }
    }
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "invalid_json", "Invalid JSON.");
  }
}
