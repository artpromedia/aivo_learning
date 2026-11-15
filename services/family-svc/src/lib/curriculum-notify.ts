/**
 * Durable parent email for curriculum request/publication updates
 * (GEN-ED Curriculum Alignment, ADR 0013) — the F-20 fail-loud pattern:
 * a durable email_outbox row FIRST (dedupe-keyed), then the comms-svc
 * internal dispatch; the outbox row records sent/failed so delivery is
 * never silently lost. Minimal PII: learner first name + subject + kind.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, eq, sql } from "drizzle-orm";
import { emailOutbox } from "@aivo/db";

const COMMS_SVC_URL = process.env.COMMS_SVC_URL || "";
const APP_URL = process.env.APP_URL || "http://localhost:3000";

function internalKey(): string {
  return (
    internalSenderSecret("INTERNAL_SERVICE_KEY")
  );
}

export async function sendCurriculumUpdateEmail(
  db: any,
  log: { warn: (o: unknown, m?: string) => void },
  payload: {
    to: string;
    learnerId: string;
    learnerFirstName: string;
    subject: string;
    kind: "published" | "declined" | "expired";
    tenantId?: string | null;
  },
): Promise<{ status: "sent" | "pending" | "failed"; reason?: string }> {
  const actionUrl = `${APP_URL}/parent/learners/${payload.learnerId}/curriculum`;
  const dedupeKey = `curriculum-update|${payload.learnerId}|${payload.to}|${payload.subject}|${payload.kind}|${new Date().toISOString().slice(0, 10)}`;
  const templateModel = {
    learnerName: payload.learnerFirstName,
    subject: payload.subject,
    kind: payload.kind,
    actionUrl,
  };

  try {
    await db
      .insert(emailOutbox)
      .values({
        dedupeKey,
        sendKind: "template",
        toEmail: payload.to,
        templateAlias: "curriculum_update",
        templateModel,
        tag: "curriculum_update",
        metadata: { learnerId: payload.learnerId, kind: payload.kind },
        tenantId: payload.tenantId ?? null,
        status: "pending",
      } as any)
      .onConflictDoNothing();
  } catch (err: any) {
    log.warn({ err: err?.message }, "curriculum update outbox write failed");
  }

  if (!COMMS_SVC_URL) {
    return { status: "pending", reason: "comms_unconfigured" };
  }
  try {
    const res = await fetch(`${COMMS_SVC_URL}/api/comms/internal/curriculum-update`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey() },
      body: JSON.stringify({ ...templateModel, to: payload.to }),
      signal: AbortSignal.timeout(8000),
    });
    const body: any = res.ok ? await res.json().catch(() => ({})) : {};
    const okStatus = res.ok && body?.status !== "failed";
    await db
      .update(emailOutbox)
      .set({
        status: okStatus ? "sent" : "failed",
        sentAt: okStatus ? new Date() : null,
        failedAt: okStatus ? null : new Date(),
        lastError: okStatus ? null : `comms ${res.status}`,
        providerMessageId: body?.messageId ?? null,
        attempt: sql`${emailOutbox.attempt} + 1`,
      } as any)
      .where(and(eq(emailOutbox.dedupeKey, dedupeKey), eq(emailOutbox.status, "pending")));
    return okStatus ? { status: "sent" } : { status: "failed", reason: "comms_rejected" };
  } catch (err: any) {
    log.warn({ err: err?.message }, "curriculum update email dispatch failed");
    return { status: "failed", reason: "comms_unreachable" };
  }
}
