import { defineConfig } from "drizzle-kit";

/**
 * Drizzle migrations config. Schema is authored in TypeScript (source of truth);
 * `drizzle-kit generate` emits journaled SQL into src/server/db/migrations, applied at
 * runtime by src/server/db/client.ts. Dialect is Postgres (PGlite dev / Postgres 16 prod).
 */
export default defineConfig({
  schema: "./src/server/db/schema/index.ts",
  out: "./src/server/db/migrations",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://localhost:5432/aivo" },
});
