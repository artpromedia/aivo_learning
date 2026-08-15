/**
 * Email-outbox report — runs INSIDE a service pod (cwd /app) via
 * `kubectl exec -i … sh -c 'cd /app && node --input-type=module - "$1"' sh <filter-email>`.
 *
 * Prints, with recipient addresses masked:
 *   - row counts per status (+ last activity timestamp)
 *   - the most recent verification-email rows (status, attempts, provider
 *     message id present?, last_error)
 *   - rows claiming `sent` without provider proof
 *   - optional: every row for one recipient (argv[2]), newest first
 *
 * If this service's database has no email_outbox table, says so explicitly —
 * that means this service's DATABASE_URL is NOT the outbox database, so any
 * durable rows written here are never drained by the comms worker.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

function resolvePostgres() {
  const bases = ["/app/package.json", "/app/node_modules/@aivo/db/package.json"];
  for (const b of bases) {
    try {
      return createRequire(b).resolve("postgres");
    } catch {
      /* next candidate */
    }
  }
  throw new Error(`cannot resolve the postgres driver from ${bases.join(" or ")}`);
}

const mask = (e) =>
  typeof e === "string" && e.includes("@")
    ? `${e.slice(0, 2)}***@${e.split("@").pop()}`
    : String(e);

const { default: postgres } = await import(pathToFileURL(resolvePostgres()).href);
const sql = postgres(process.env.DATABASE_URL ?? "", {
  max: 1,
  idle_timeout: 3,
  connect_timeout: 10,
});

const filterEmail = (process.argv[2] ?? "").trim().toLowerCase();

try {
  const counts = await sql`
    SELECT status, count(*)::int AS n, max(updated_at) AS last_activity
    FROM email_outbox GROUP BY status ORDER BY status`;
  console.log("== outbox rows by status ==");
  if (counts.length === 0) console.log("  (table is empty)");
  for (const r of counts) console.log(`  ${r.status.padEnd(12)} ${String(r.n).padStart(6)}  last activity ${r.last_activity?.toISOString?.() ?? r.last_activity}`);

  const recent = await sql`
    SELECT to_email, send_kind, template_alias, tag, status, attempt,
           provider_message_id IS NOT NULL AS has_pmid,
           left(coalesce(last_error, ''), 300) AS last_error, created_at
    FROM email_outbox
    WHERE tag = 'verify_email' OR template_alias = 'verify_email'
    ORDER BY created_at DESC LIMIT 8`;
  console.log("\n== recent verification-email rows ==");
  if (recent.length === 0) console.log("  (none)");
  for (const r of recent) {
    console.log(
      `  ${r.created_at.toISOString()} ${mask(r.to_email)} kind=${r.send_kind} status=${r.status} attempt=${r.attempt} provider_message_id=${r.has_pmid ? "YES" : "no"}${r.last_error ? `\n      last_error: ${r.last_error}` : ""}`,
    );
  }

  const [ghost] = await sql`
    SELECT count(*)::int AS n FROM email_outbox
    WHERE status = 'sent' AND provider_message_id IS NULL`;
  console.log(`\n== sent WITHOUT provider proof: ${ghost.n} row(s) ==`);

  if (filterEmail) {
    const rows = await sql`
      SELECT send_kind, template_alias, tag, status, attempt,
             provider_message_id IS NOT NULL AS has_pmid,
             left(coalesce(last_error, ''), 300) AS last_error,
             created_at, updated_at, next_retry_at
      FROM email_outbox WHERE lower(to_email) = ${filterEmail}
      ORDER BY created_at DESC LIMIT 10`;
    console.log(`\n== rows for ${mask(filterEmail)} ==`);
    if (rows.length === 0) console.log("  NO ROWS — nothing was ever enqueued for this address in THIS database");
    for (const r of rows) {
      console.log(
        `  ${r.created_at.toISOString()} kind=${r.send_kind} alias=${r.template_alias ?? "-"} tag=${r.tag ?? "-"} status=${r.status} attempt=${r.attempt} provider_message_id=${r.has_pmid ? "YES" : "no"} next_retry=${r.next_retry_at?.toISOString?.() ?? "-"}${r.last_error ? `\n      last_error: ${r.last_error}` : ""}`,
      );
    }
  }
} catch (err) {
  if (String(err?.code) === "42P01" || /email_outbox.*does not exist/i.test(String(err?.message))) {
    console.log("EMAIL_OUTBOX TABLE NOT PRESENT in this service's database.");
    console.log("This service's DATABASE_URL is not the outbox database — durable email rows written here are NEVER drained by the comms worker.");
  } else {
    console.error("outbox report failed:", err?.message ?? err);
    process.exitCode = 1;
  }
} finally {
  await sql.end({ timeout: 3 });
}
