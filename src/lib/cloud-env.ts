/**
 * Zero-dependency check for whether Cloud SQL environment variables are
 * configured in the current server runtime. Keeping this free of `pg` and
 * `firebase-admin` imports ensures serverless routes can fast-fail with HTTP
 * 503 before loading heavy native/admin modules.
 */
export function isCloudSqlConfigured(): boolean {
  return Boolean(
    process.env.SQL_HOST && process.env.SQL_DB_NAME && process.env.SQL_USER,
  );
}
