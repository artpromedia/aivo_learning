/**
 * Test fixture: record an active guardian consent for a learner, the way the
 * real onboarding journey does (the web consent step mirrors to the
 * governance `consents` ledger). Baseline readiness fails closed without it
 * (BD-1 item 2), so every fixture that expects a startable baseline grants it
 * right after inserting the learner.
 */
import { consents } from "@aivo/db";

export async function grantGuardianConsent(
  db: any,
  args: { learnerId: string; tenantId?: string | null; parentId?: string | null },
): Promise<void> {
  await db.insert(consents).values({
    tenantId: args.tenantId ?? null,
    subjectId: args.learnerId,
    subjectType: "learner",
    consentType: "child_data_collection",
    granted: true,
    actorId: args.parentId ?? null,
    actorRole: "parent",
    method: "in_app_attestation",
  } as any);
}
