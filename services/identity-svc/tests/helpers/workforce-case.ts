import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { sessions, supportTickets } from "@aivo/db";

/**
 * Durable support access only exists inside a live workforce case session
 * (lib/durable-impersonation.ts assertWorkforceCase): the operator signed in
 * through the workforce SSO door (a `workforce-sso` login with fresh
 * authentication), holds a non-emergency `support` assignment carrying
 * viewAs.create and scoped to EXACTLY this case, and the case is an open
 * support ticket naming this subject, tenant and assignee. The same rows
 * tests/durable-support-access.test.ts provisions.
 */
export async function openWorkforceSupportCase(
  db: any,
  input: { operatorId: string; subjectId: string; tenantId: string; caseTitle: string },
): Promise<{ loginId: string; caseId: string }> {
  const [login] = await db
    .insert(sessions)
    .values({
      userId: input.operatorId,
      refreshToken: randomUUID(),
      expiresAt: new Date(Date.now() + 3600000),
      provider: "workforce-sso",
      authenticatedAt: new Date(),
    })
    .returning();
  const caseId = randomUUID();
  const assignmentId = randomUUID();
  await db.execute(
    sql`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${input.operatorId}::uuid,'https://workforce.invalid',${"support-case-" + randomUUID()},now()) ON CONFLICT (staff_id) DO NOTHING`,
  );
  await db.execute(
    sql`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at) VALUES(${assignmentId}::uuid,${input.operatorId}::uuid,'support','permanent',ARRAY[${"case:" + caseId}],ARRAY['viewAs.create'],now())`,
  );
  await db.execute(
    sql`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) SELECT ${login.id}::uuid,staff_id,${assignmentId}::uuid,epoch,now() FROM workforce_identities WHERE staff_id=${input.operatorId}::uuid`,
  );
  await db.insert(supportTickets).values({
    id: caseId,
    tenantId: input.tenantId,
    userId: input.subjectId,
    subject: input.caseTitle,
    status: "open",
    assigneeId: input.operatorId,
  });
  return { loginId: login.id, caseId };
}
