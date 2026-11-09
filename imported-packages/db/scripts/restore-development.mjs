// Development-only, resumable replay into an isolated schema. Never a deploy hook.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import postgres from "postgres";

if (process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT === "1") {
  throw new Error("Development restoration must never run against production.");
}
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const root = path.resolve(import.meta.dirname, "../drizzle");
const client = postgres(process.env.DATABASE_URL, { max: 1, onnotice() {} });
const namespace = "aivo_platform";
try {
  await client.unsafe(`CREATE SCHEMA IF NOT EXISTS ${namespace}`);
  await client.unsafe(`SET search_path TO ${namespace}, pg_catalog`);
  await client.unsafe(`CREATE TABLE IF NOT EXISTS _restore_statements
    (migration text NOT NULL, ordinal integer NOT NULL, hash text NOT NULL,
     applied_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(migration,ordinal))`);
  const journal = JSON.parse(fs.readFileSync(path.join(root, "meta/_journal.json"), "utf8"));
  const completed = await client`SELECT migration, ordinal, hash FROM _restore_statements`;
  const applied = new Map(completed.map(row => [`${row.migration}:${row.ordinal}`, row.hash]));
  for (const entry of journal.entries) {
    const sql = fs.readFileSync(path.join(root, entry.tag + ".sql"), "utf8")
      .replaceAll('"public".', `"${namespace}".`)
      .replace(/\bpublic\./g, `${namespace}.`)
      .replace(/(['"])public\1/g, `'${namespace}'`);
    const statements = sql.split("--> statement-breakpoint").map(item => item.trim()).filter(Boolean);
    for (const [ordinal, statement] of statements.entries()) {
      const hash = crypto.createHash("sha256").update(statement).digest("hex");
      const previous = applied.get(`${entry.tag}:${ordinal}`);
      if (previous) {
        if (previous !== hash) throw new Error(`Restored migration changed: ${entry.tag}:${ordinal}`);
        continue;
      }
      try {
        // Separate transactions permit PostgreSQL enum additions to become usable
        // by subsequent original statements. Statement + receipt commit together.
        await client.begin(async tx => {
          await tx.unsafe(statement);
          await tx`INSERT INTO _restore_statements(migration,ordinal,hash)
            VALUES (${entry.tag},${ordinal},${hash})`;
        });
      } catch (error) {
        throw new Error(`${entry.tag}:${ordinal}: ${error.message}`, { cause: error });
      }
    }
    console.log(`Restored ${entry.tag}`);
  }
  console.log(`Restoration complete: ${journal.entries.length} original migrations in ${namespace}; public application tables untouched.`);
} finally {
  await client.end({ timeout: 5 });
}
