/**
 * Helpers for the release-certification full-stack launcher
 * (e2e/fullstack/launcher.ts). The launcher lives outside the pnpm
 * workspace, so it imports THIS file by relative path — every bare import
 * here (postgres) then resolves through packages/db's own dependency
 * graph, keeping the launcher free of duplicated drivers.
 */
import postgres from "postgres";

/** CREATE DATABASE IF NOT EXISTS, via the maintenance database. */
export async function ensureDatabase(pgBase: string, name: string): Promise<void> {
  const sql = postgres(`${pgBase}/postgres`, { max: 1 });
  try {
    const exists = await sql`SELECT 1 FROM pg_database WHERE datname = ${name}`;
    if (exists.length === 0) await sql.unsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await sql.end();
  }
}

/**
 * Pull identity-svc outbox rows that already FAILED back to "due now", so
 * the certification sidecar can walk the retry ladder deterministically
 * even when the service's own cron applied the production 30s backoff.
 * Timing lever only — attempt outcomes stay entirely real.
 */
export async function forceFailedIdentityOutboxDue(databaseUrl: string): Promise<number> {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const rows = await sql`
      UPDATE adaptive_event_outbox
      SET next_attempt_at = now()
      WHERE source_service = 'identity-svc' AND status = 'failed'
      RETURNING id`;
    return rows.length;
  } finally {
    await sql.end();
  }
}

/**
 * Enrol one certification staff member in the workforce authority with an
 * assignment scoped to exactly ONE open support case about `subjectId`
 * (the rows an administrator's access review would have produced). No
 * grant is inferred: the caller names every permission.
 */
export async function enrolWorkforceCase(
  databaseUrl: string,
  input: {
    staffId: string;
    issuer: string;
    workforceSubject: string;
    subjectId: string;
    tenantId: string;
    permissions: readonly string[];
    caseTitle: string;
  },
): Promise<{ caseId: string; assignmentId: string }> {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    return await sql.begin(async (tx) => {
      await tx`INSERT INTO workforce_identities (staff_id, issuer, subject, verified_at)
        VALUES (${input.staffId}::uuid, ${input.issuer}, ${input.workforceSubject}, now())
        ON CONFLICT (staff_id) DO NOTHING`;
      const [ticket] = await tx`INSERT INTO support_tickets (tenant_id, user_id, subject, status, assignee_id)
        VALUES (${input.tenantId}::uuid, ${input.subjectId}::uuid, ${input.caseTitle}, 'open', ${input.staffId}::uuid)
        RETURNING id`;
      const [assignment] = await tx`INSERT INTO workforce_assignments
          (staff_id, role_id, kind, scope_keys, permissions, starts_at)
        VALUES (${input.staffId}::uuid, 'support', 'permanent', ${[`case:${ticket.id}`]}::text[],
          ${[...input.permissions]}::text[], now())
        RETURNING id`;
      return { caseId: String(ticket.id), assignmentId: String(assignment.id) };
    });
  } finally {
    await sql.end();
  }
}

/**
 * Open a workforce login the way identity-svc's exchangeWorkforceSso does
 * after a verified, MFA-bound IdP assertion: a `workforce-sso` sessions row
 * plus its workforce_sessions row on the enrolled assignment and the
 * identity's current epoch. Returns the session id (the token `sid`).
 */
export async function openWorkforceLogin(
  databaseUrl: string,
  input: { staffId: string; assignmentId: string; refreshTokenHash: string },
): Promise<string> {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    return await sql.begin(async (tx) => {
      const [session] = await tx`INSERT INTO sessions
          (user_id, refresh_token, provider, expires_at, authenticated_at, mfa_at, acr, amr)
        VALUES (${input.staffId}::uuid, ${input.refreshTokenHash}, 'workforce-sso',
          now() + interval '8 hours', now(), now(), 'aal2', '["mfa"]')
        RETURNING id`;
      const opened = await tx`INSERT INTO workforce_sessions (id, staff_id, assignment_id, epoch, mfa_at)
        SELECT ${session.id}::uuid, i.staff_id, ${input.assignmentId}::uuid, i.epoch, now()
        FROM workforce_identities i WHERE i.staff_id = ${input.staffId}::uuid AND i.enabled
        RETURNING id`;
      if (opened.length !== 1) throw new Error("workforce identity is not enrolled");
      return String(session.id);
    });
  } finally {
    await sql.end();
  }
}
