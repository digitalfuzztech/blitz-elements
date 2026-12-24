import {
  createPool,
  type PoolConnection,
  type RowDataPacket,
} from "mysql2/promise";
import { configuration } from "./config.ts";
import { safeStatement } from "./migrations.ts";

export function database(config = configuration()) {
  const pool = createPool({
    ...config.connection,
    connectionLimit: 5,
    maxIdle: 5,
    idleTimeout: 60000,
    waitForConnections: true,
    queueLimit: 50,
    connectTimeout: 5000,
    charset: "utf8mb4",
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: true,
    multipleStatements: false,
  });
  async function connection() {
    const client = await pool.getConnection();
    try {
      await client.query("SET time_zone = '+00:00'");
      await client.query(
        "SET SESSION sql_mode = 'STRICT_ALL_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'",
      );
      const [identity] = await client.query<RowDataPacket[]>(
        "SELECT DATABASE() AS db",
      );
      if (identity[0]?.["db"] !== config.database)
        throw new Error("Connected database differs from DB_NAME.");
      if (config.isolatedTest) {
        return new Proxy(client, {
          get(target, property) {
            if (property === "query" || property === "execute")
              return (sql: string, ...args: unknown[]) => {
                const inspectedSql =
                  typeof sql === "string" &&
                  /^(?:ALTER TABLE |DROP TABLE )/.test(sql) &&
                  safeStatement(sql)
                    ? sql.replace(
                        /\b(?:ALTER|DROP)\b/g,
                        "REVIEWED_SCHEMA_CHANGE",
                      )
                    : sql;
                if (
                  typeof sql !== "string" ||
                  /\b(?:DROP|TRUNCATE|GRANT|REVOKE|REPAIR|USE|ALTER|CREATE\s+(?:DATABASE|USER)|SET\s+GLOBAL)\b/i.test(
                    inspectedSql,
                  ) ||
                  /\b(?:mysql|sys|performance_schema)\s*\./i.test(sql) ||
                  /`[^`]+`\s*\.\s*`/.test(sql) ||
                  /\b(?:FROM|JOIN|INTO|UPDATE|REFERENCES)\s+`?(?!information_schema\b)[a-z_][a-z0-9_-]*`?\s*\./i.test(
                    sql,
                  )
                )
                  throw Error("SQL outside isolated migration test boundary.");
                return Reflect.apply(target[property], target, [sql, ...args]);
              };
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
      }
      return client;
    } catch (error) {
      client.release();
      throw error;
    }
  }
  async function transaction<T>(
    work: (client: PoolConnection) => Promise<T>,
  ): Promise<T> {
    const client = await connection();
    try {
      await client.beginTransaction();
      const result = await work(client);
      await client.commit();
      return result;
    } catch (error) {
      await client.rollback();
      throw error;
    } finally {
      client.release();
    }
  }
  return { connection, transaction, close: () => pool.end() };
}
