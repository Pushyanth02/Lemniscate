import { defineConfig } from "drizzle-kit";
import dotenv from "dotenv";

dotenv.config();

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    host: process.env.SQL_HOST ?? "",
    database: process.env.SQL_DB_NAME ?? "",
    user: process.env.SQL_ADMIN_USER ?? "",
    password: process.env.SQL_ADMIN_PASSWORD ?? "",
    ssl: false,
  },
});
