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
      if (config.localXampp) {
        const [rows] = await client.query<RowDataPacket[]>(
          "SELECT DATABASE() AS db,CURRENT_USER() AS account,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@port AS port",
        );
        const r = rows[0];
        const normalize = (value: unknown) =>
          String(value).replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
        if (
          !r ||
          r["db"] !== config.database ||
          r["account"] !== "root@localhost" ||
          r["version"] !== "10.4.32-MariaDB" ||
          String(r["port"]) !== "3306" ||
          normalize(r["base"]) !== "c:/xampp/mysql" ||
          normalize(r["data"]) !== "c:/xampp/mysql/data"
        )
          throw new Error("Local database identity mismatch.");
      }
      if (config.isolatedMigrationTest) {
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
                  /\b(?:mysql|sys|performance_schema|blitz-new-dev-testing)\s*\./i.test(
                    sql,
                  ) ||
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
