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
import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Find the `postgres` driver in whatever layout this image uses. pnpm deploy
 * does NOT hoist transitive deps to the top-level node_modules, so normal
 * resolution from /app can fail even though the driver is present in the
 * virtual store — scan `.pnpm` (and, as a last resort, a bounded walk) before
 * giving up, and print layout hints when nothing works so the next run of
 * this playbook is informed.
 */
function resolvePostgres() {
  const roots = [...new Set([process.cwd(), "/app"])];
  for (const r of roots) {
    try {
      return createRequire(path.join(r, "package.json")).resolve("postgres");
    } catch {
      /* next strategy */
    }
  }
  for (const r of roots) {
    const store = path.join(r, "node_modules", ".pnpm");
    let entries = [];
    try {
      entries = fs.readdirSync(store);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.startsWith("postgres@")) continue;
      try {
        return createRequire(
          path.join(store, entry, "node_modules", "_resolve_anchor.js"),
        ).resolve("postgres");
      } catch {
        /* keep scanning */
      }
    }
  }
  // Last resort: bounded breadth-first search for node_modules/postgres.
  const queue = roots.slice();
  let visited = 0;
  while (queue.length > 0 && visited < 4000) {
    const dir = queue.shift();
    visited++;
    const direct = path.join(dir, "node_modules", "postgres", "package.json");
    if (fs.existsSync(direct)) {
      return createRequire(
        path.join(dir, "node_modules", "_resolve_anchor.js"),
      ).resolve("postgres");
    }
    let children = [];
    try {
      children = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const c of children) {
      if (
        c.isDirectory() &&
        !c.isSymbolicLink() &&
        c.name !== ".git" &&
        c.name !== "dist"
      ) {
        queue.push(path.join(dir, c.name));
      }
    }
  }
  const hint = (d) => {
    try {
      return fs.readdirSync(d).slice(0, 40).join(", ");
    } catch (e) {
      return `<unreadable: ${e.message}>`;
    }
  };
  throw new Error(
    `cannot locate the postgres driver.\n  layout hints:\n  cwd=${process.cwd()}\n  /app: ${hint("/app")}\n  /app/node_modules: ${hint("/app/node_modules")}`,
  );
}

const mask = (e) =>
  typeof e === "string" && e.includes("@")
    ? `${e.slice(0, 2)}***@${e.split("@").pop()}`
    : String(e);

const { default: postgres } = await import(
  pathToFileURL(resolvePostgres()).href
);
const sql = postgres(process.env.DATABASE_URL ?? "", {
  max: 1,
  idle_timeout: 3,
  connect_timeout: 10,
});

const filterEmail = (process.env.OUTBOX_FILTER_EMAIL ?? process.argv[2] ?? "")
  .trim()
  .toLowerCase();

try {
  const counts = await sql`
    SELECT status, count(*)::int AS n, max(updated_at) AS last_activity
    FROM email_outbox GROUP BY status ORDER BY status`;
  console.log("== outbox rows by status ==");
  if (counts.length === 0) console.log("  (table is empty)");
  for (const r of counts)
    console.log(
      `  ${r.status.padEnd(12)} ${String(r.n).padStart(6)}  last activity ${r.last_activity?.toISOString?.() ?? r.last_activity}`,
    );

  // provider_message_id encodes WHICH provider accepted: bare = Postmark,
  // "sendgrid:<id>" = SendGrid. Surface it — a sendgrid-accepted row will
  // never show up in the Postmark delivery-events step.
  const providerOf = (pmid) =>
    pmid == null
      ? ""
      : String(pmid).startsWith("sendgrid:")
        ? "(sendgrid)"
        : "(postmark)";

  const recent = await sql`
    SELECT to_email, send_kind, template_alias, tag, status, attempt,
           provider_message_id,
           left(coalesce(last_error, ''), 300) AS last_error, created_at
    FROM email_outbox
    WHERE tag = 'verify_email' OR template_alias = 'verify_email'
    ORDER BY created_at DESC LIMIT 8`;
  console.log("\n== recent verification-email rows ==");
  if (recent.length === 0) console.log("  (none)");
  for (const r of recent) {
    console.log(
      `  ${r.created_at.toISOString()} ${mask(r.to_email)} kind=${r.send_kind} status=${r.status} attempt=${r.attempt} provider_message_id=${r.provider_message_id ? `YES${providerOf(r.provider_message_id)}` : "no"}${r.last_error ? `\n      last_error: ${r.last_error}` : ""}`,
    );
  }

  const [ghost] = await sql`
    SELECT count(*)::int AS n FROM email_outbox
    WHERE status = 'sent' AND provider_message_id IS NULL`;
  console.log(`\n== sent WITHOUT provider proof: ${ghost.n} row(s) ==`);

  if (filterEmail) {
    const rows = await sql`
      SELECT send_kind, template_alias, tag, status, attempt,
             provider_message_id,
             left(coalesce(last_error, ''), 300) AS last_error,
             created_at, updated_at, next_retry_at
      FROM email_outbox WHERE lower(to_email) = ${filterEmail}
      ORDER BY created_at DESC LIMIT 10`;
    console.log(`\n== rows for ${mask(filterEmail)} ==`);
    if (rows.length === 0)
      console.log(
        "  NO ROWS — nothing was ever enqueued for this address in THIS database",
      );
    for (const r of rows) {
      console.log(
        `  ${r.created_at.toISOString()} kind=${r.send_kind} alias=${r.template_alias ?? "-"} tag=${r.tag ?? "-"} status=${r.status} attempt=${r.attempt} provider_message_id=${r.provider_message_id ? `YES${providerOf(r.provider_message_id)}` : "no"} next_retry=${r.next_retry_at?.toISOString?.() ?? "-"}${r.last_error ? `\n      last_error: ${r.last_error}` : ""}`,
      );
    }
  }
} catch (err) {
  if (
    String(err?.code) === "42P01" ||
    /email_outbox.*does not exist/i.test(String(err?.message))
  ) {
    console.log("EMAIL_OUTBOX TABLE NOT PRESENT in this service's database.");
    console.log(
      "This service's DATABASE_URL is not the outbox database — durable email rows written here are NEVER drained by the comms worker.",
    );
  } else {
    console.error("outbox report failed:", err?.message ?? err);
    process.exitCode = 1;
  }
} finally {
  await sql.end({ timeout: 3 });
}
