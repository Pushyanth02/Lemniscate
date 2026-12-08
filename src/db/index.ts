import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { isCloudSqlConfigured as checkCloudSqlConfigured } from "../lib/cloud-env";
import * as schema from "./schema";

export const isCloudSqlConfigured = checkCloudSqlConfigured();

declare global {
  var _postgresPool: Pool | undefined;
}

let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getPool(): Pool {
  if (!global._postgresPool) {
    const pool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
    });
    pool.on("error", (err) => {
      console.error("Unexpected Cloud SQL idle client error:", err.message);
    });
    global._postgresPool = pool;
  }
  return global._postgresPool;
}

export const db: ReturnType<typeof drizzle<typeof schema>> = new Proxy(
  {} as ReturnType<typeof drizzle<typeof schema>>,
  {
    get(_target, prop, receiver) {
      if (!_db) {
        _db = drizzle(getPool(), { schema });
      }
      const value = Reflect.get(_db, prop, receiver);
      return typeof value === "function" ? value.bind(_db) : value;
    },
  },
);

