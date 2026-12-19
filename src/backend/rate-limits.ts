import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { digest } from "./crypto.ts";
import { ApiError } from "./http.ts";
export async function rateLimit(c: PoolConnection, key: string, maximum = 10) {
  const time = Math.floor(Date.now() / 1000),
    bucket = digest(key);
  let count = 0;
  await c.beginTransaction();
  try {
    await c.execute(
      "INSERT IGNORE INTO be_rate_limits(bucket,attempts,window_start) VALUES (?,0,?)",
      [bucket, time],
    );
    const [rows] = await c.execute<RowDataPacket[]>(
      "SELECT * FROM be_rate_limits WHERE bucket=? FOR UPDATE",
      [bucket],
    );
    const row = rows[0]!;
    const reset = Number(row["window_start"]) < time - 900;
    count = reset ? 1 : Number(row["attempts"]) + 1;
    await c.execute(
      "UPDATE be_rate_limits SET attempts=?,window_start=? WHERE bucket=?",
      [count, reset ? time : row["window_start"], bucket],
    );
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  }
  if (count > maximum)
    throw new ApiError(
      429,
      "rate_limited",
      "Too many attempts. Try again later.",
    );
}
