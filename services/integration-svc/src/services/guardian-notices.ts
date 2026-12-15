/**
 * D20 Phase B Proposal 5: Clever contacts / guardians import & idempotent family notice.
 *
 * Per owner choice #7:
 * - Sends an informational family notice naming which district system (e.g. Clever, Canvas)
 *   feeds Aivo — NOT a new consent change; relies on the district's recorded consent basis.
 * - Strictly tenant-scoped; requires live `tenant_student_data_consent` before syncing or
 *   sending notices.
 * - Idempotent per (tenantId, connectionId, learnerId, recipientEmail) and records honest
 *   delivery_status ('sent' | 'failed').
 */
import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import {
  integrationFamilyNotices,
  learners,
  rosterGuardianContacts,
  tenantStudentDataConsent,
} from "@aivo/db";

export interface ExtractedGuardianContact {
  externalContactId: string;
  externalStudentId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  relationship: string | null;
}

export interface FamilyNoticePayload {
  tenantId: string;
  connectionId: string;
  learnerId: string;
  recipientEmail: string;
  guardianName: string;
  providerDisplayName: string;
  subject: string;
  body: string;
}

export type SendFamilyNoticeFn = (payload: FamilyNoticePayload) => Promise<{ ok: boolean }>;

/**
 * Extract guardian-student pairs from Clever v3.0 `/v3.0/users` payloads
 * (`roles.contact.student_relationships`).
 */
export function extractCleverGuardianContacts(
  cleverUsers: Array<Record<string, any>>,
): ExtractedGuardianContact[] {
  const out: ExtractedGuardianContact[] = [];
  for (const u of cleverUsers) {
    const contactRole = u?.roles?.contact;
    if (!contactRole || typeof contactRole !== "object") continue;
    const rels = Array.isArray(contactRole.student_relationships)
      ? contactRole.student_relationships
      : [];
    const nameObj = u.name ?? {};
    const fullName =
      [nameObj.first ?? u.first_name, nameObj.last ?? u.last_name]
        .filter((s) => typeof s === "string" && s.trim().length > 0)
        .join(" ")
        .trim() || "Guardian";
    const email = typeof u.email === "string" && u.email.trim() ? u.email.trim().toLowerCase() : null;
    const phone =
      typeof contactRole.phone === "string" && contactRole.phone.trim()
        ? contactRole.phone.trim()
        : typeof u.phone === "string" && u.phone.trim()
          ? u.phone.trim()
          : null;

    for (const rel of rels) {
      const studentId = typeof rel?.student === "string" ? rel.student.trim() : "";
      if (!studentId || !u.id) continue;
      out.push({
        externalContactId: String(u.id),
        externalStudentId: studentId,
        fullName,
        email,
        phone,
        relationship:
          typeof rel.relationship === "string"
            ? rel.relationship
            : typeof rel.type === "string"
              ? rel.type
              : null,
      });
    }
  }
  return out;
}

function noticeIdempotencyKey(
  tenantId: string,
  connectionId: string,
  learnerId: string,
  recipientEmail: string,
): string {
  return crypto
    .createHash("sha256")
    .update(`d20:family_notice:${tenantId}:${connectionId}:${learnerId}:${recipientEmail.toLowerCase()}`)
    .digest("hex");
}

export async function syncGuardianContactsAndSendFamilyNotices(
  db: any,
  params: {
    tenantId: string;
    connectionId: string;
    provider: string;
    providerDisplayName: string;
    contacts: ExtractedGuardianContact[];
    /** Map of externalStudentId -> learnerId (strictly verified inside tenantId). */
    learnerByExternalStudentId: Map<string, string>;
    sendNoticeFn: SendFamilyNoticeFn;
  },
): Promise<{
  skippedNoConsent: boolean;
  upsertedContacts: number;
  noticesSent: number;
  noticesFailed: number;
  noticesSkippedDuplicate: number;
}> {
  // Enforce live district student-data consent basis
  const [consent] = await db
    .select({ basis: tenantStudentDataConsent.basis })
    .from(tenantStudentDataConsent)
    .where(
      and(
        eq(tenantStudentDataConsent.tenantId, params.tenantId),
        isNull(tenantStudentDataConsent.revokedAt),
      ),
    )
    .limit(1);

  if (!consent) {
    return {
      skippedNoConsent: true,
      upsertedContacts: 0,
      noticesSent: 0,
      noticesFailed: 0,
      noticesSkippedDuplicate: 0,
    };
  }

  let upsertedContacts = 0;
  let noticesSent = 0;
  let noticesFailed = 0;
  let noticesSkippedDuplicate = 0;
  const now = new Date();

  for (const c of params.contacts) {
    const candidateLearnerId = params.learnerByExternalStudentId.get(c.externalStudentId) ?? null;
    // Verify learner belongs to params.tenantId (strict tenant isolation)
    let verifiedLearnerId: string | null = null;
    if (candidateLearnerId) {
      const [lr] = await db
        .select({ id: learners.id })
        .from(learners)
        .where(and(eq(learners.id, candidateLearnerId), eq(learners.tenantId, params.tenantId)))
        .limit(1);
      verifiedLearnerId = lr?.id ?? null;
    }

    const [saved] = await db
      .insert(rosterGuardianContacts)
      .values({
        tenantId: params.tenantId,
        provider: params.provider,
        externalContactId: c.externalContactId,
        externalStudentId: c.externalStudentId,
        learnerId: verifiedLearnerId,
        fullName: c.fullName,
        email: c.email,
        phone: c.phone,
        relationship: c.relationship,
        status: "active",
        lastSyncedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          rosterGuardianContacts.tenantId,
          rosterGuardianContacts.provider,
          rosterGuardianContacts.externalContactId,
          rosterGuardianContacts.externalStudentId,
        ],
        set: {
          learnerId: verifiedLearnerId,
          fullName: c.fullName,
          email: c.email,
          phone: c.phone,
          relationship: c.relationship,
          status: "active",
          lastSyncedAt: now,
          updatedAt: now,
        },
      })
      .returning();

    upsertedContacts++;

    if (!verifiedLearnerId || !c.email) continue;

    const idemKey = noticeIdempotencyKey(
      params.tenantId,
      params.connectionId,
      verifiedLearnerId,
      c.email,
    );

    const [existingNotice] = await db
      .select()
      .from(integrationFamilyNotices)
      .where(eq(integrationFamilyNotices.idempotencyKey, idemKey))
      .limit(1);

    if (existingNotice && existingNotice.deliveryStatus === "sent") {
      noticesSkippedDuplicate++;
      continue;
    }

    const payload: FamilyNoticePayload = {
      tenantId: params.tenantId,
      connectionId: params.connectionId,
      learnerId: verifiedLearnerId,
      recipientEmail: c.email,
      guardianName: c.fullName,
      providerDisplayName: params.providerDisplayName,
      subject: `Your school district connected ${params.providerDisplayName} to Aivo`,
      body:
        `Hello ${c.fullName}, your school district has connected ${params.providerDisplayName} to Aivo ` +
        `to keep classroom rosters and coursework in sync under the district's authorization. ` +
        `This is an informational notice; no action is required.`,
    };

    let delivered = false;
    try {
      const res = await params.sendNoticeFn(payload);
      delivered = Boolean(res?.ok);
    } catch {
      delivered = false;
    }

    const status = delivered ? "sent" : "failed";
    if (existingNotice) {
      await db
        .update(integrationFamilyNotices)
        .set({ deliveryStatus: status, sentAt: delivered ? new Date() : null })
        .where(eq(integrationFamilyNotices.id, existingNotice.id));
    } else {
      await db.insert(integrationFamilyNotices).values({
        tenantId: params.tenantId,
        connectionId: params.connectionId,
        learnerId: verifiedLearnerId,
        guardianContactId: saved?.id ?? null,
        recipientEmail: c.email,
        providerDisplayName: params.providerDisplayName,
        noticeKind: "district_system_notice",
        deliveryStatus: status,
        idempotencyKey: idemKey,
        sentAt: delivered ? new Date() : null,
      });
    }

    if (delivered) noticesSent++;
    else noticesFailed++;
  }

  return {
    skippedNoConsent: false,
    upsertedContacts,
    noticesSent,
    noticesFailed,
    noticesSkippedDuplicate,
  };
}
