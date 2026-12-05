/**
 * Durable parent email for curriculum request/publication updates
 * (GEN-ED Curriculum Alignment, ADR 0013) — the F-20 fail-loud pattern:
 * a durable email_outbox row FIRST (dedupe-keyed), then the comms-svc
 * internal dispatch when its template supports the kind. Unknown kinds are
 * held terminally until their copy exists; published copy is never reused.
 * Minimal PII: learner first name + subject + kind.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, asc, desc, eq, inArray, like, sql } from "drizzle-orm";
import {
  curriculumDocuments,
  curriculumParseJobs,
  curriculumRequests,
  curriculumSources,
  curriculumVersions,
  emailOutbox,
  learners,
  users,
} from "@aivo/db";

const APP_URL = process.env.APP_URL || "http://localhost:3000";
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const REVIEW_REMINDER_LIMIT = 3;
const REVIEW_REMINDER_PREFIX = "curriculum-review-reminder";

type CurriculumUpdateKind = "published" | "declined" | "expired" | "needs_review" | "parse_failed" | "pacing_failed";

const COMMS_TEMPLATE_KINDS = new Set<CurriculumUpdateKind>([
  "published",
  "declined",
  "expired",
  "needs_review",
  "parse_failed",
  "pacing_failed",
]);

const SUBJECT_NAMES: Record<string, string> = {
  ela: "ELA",
  english_language_arts: "English Language Arts",
  math: "Math",
  mathematics: "Math",
  reading: "Reading",
  science: "Science",
  social_studies: "Social Studies",
};

function curriculumSubjectName(subject: string): string {
  const key = subject.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return (
    SUBJECT_NAMES[key] ??
    key
      .split("_")
      .filter(Boolean)
      .map((word) => `${word[0]!.toUpperCase()}${word.slice(1)}`)
      .join(" ")
  );
}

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
    learnerId?: string;
    learnerFirstName?: string;
    subject?: string;
    kind: CurriculumUpdateKind;
    tenantId?: string | null;
    dedupeKey?: string;
    actionUrl?: string;
    audience?: "uploader" | "requester";
    reminderNumber?: number;
    datedUnits?: number;
    totalUnits?: number;
    recipientId?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<{ status: "sent" | "pending" | "failed"; reason?: string }> {
  const templateAvailable = COMMS_TEMPLATE_KINDS.has(payload.kind);
  const actionUrl = payload.actionUrl ?? `${APP_URL.replace(/\/$/, "")}/parent/learners/${payload.learnerId ?? ""}/curriculum`;
  const dedupeKey =
    payload.dedupeKey ??
    `curriculum-update|${payload.learnerId ?? payload.recipientId ?? payload.to}|${payload.to}|${payload.subject}|${payload.kind}|${new Date().toISOString().slice(0, 10)}`;
  const templateModel = {
    kind: payload.kind,
    ...(payload.subject ? { subject: curriculumSubjectName(payload.subject) } : {}),
    ...(payload.learnerFirstName ? { learnerName: payload.learnerFirstName } : {}),
    ...(payload.audience ? { audience: payload.audience } : {}),
    ...(payload.reminderNumber !== undefined ? { reminderNumber: payload.reminderNumber } : {}),
    ...(payload.datedUnits !== undefined ? { datedUnits: payload.datedUnits } : {}),
    ...(payload.totalUnits !== undefined ? { totalUnits: payload.totalUnits } : {}),
    actionUrl,
  };

  try {
    const [created] = await db
      .insert(emailOutbox)
      .values({
        dedupeKey,
        sendKind: "template",
        toEmail: payload.to,
        templateAlias: "curriculum_update",
        templateModel,
        tag: "curriculum_update",
        metadata: { learnerId: payload.learnerId ?? null, recipientId: payload.recipientId ?? null, kind: payload.kind, ...payload.metadata },
        tenantId: payload.tenantId ?? null,
        status: templateAvailable ? "pending" : "superseded",
        lastError: templateAvailable ? null : `template_required:${payload.kind}`,
      } as any)
      .onConflictDoNothing()
      .returning({ id: emailOutbox.id });
    if (!created) {
      const [existing] = await db
        .select({ status: emailOutbox.status, lastError: emailOutbox.lastError })
        .from(emailOutbox)
        .where(eq(emailOutbox.dedupeKey, dedupeKey))
        .limit(1);
      if (existing?.status === "sent") return { status: "sent" };
      if (existing?.status === "failed" || existing?.status === "dead_letter") {
        return { status: "failed", reason: "already_attempted" };
      }
      if (existing?.lastError === `template_required:${payload.kind}`) {
        return { status: "pending", reason: "template_required" };
      } else {
        return { status: "pending", reason: "already_queued" };
      }
    }
  } catch (err: any) {
    log.warn({ err: err?.message }, "curriculum update outbox write failed");
    return { status: "failed", reason: "outbox_unavailable" };
  }

  if (!templateAvailable) {
    log.warn({ kind: payload.kind }, "curriculum email held until Comms template is available");
    return { status: "pending", reason: "template_required" };
  }
  const commsSvcUrl = (process.env.COMMS_SVC_URL || "").replace(/\/$/, "");
  if (!commsSvcUrl) {
    return { status: "pending", reason: "comms_unconfigured" };
  }
  try {
    const res = await fetch(`${commsSvcUrl}/api/comms/internal/curriculum-update`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey() },
      body: JSON.stringify({ ...templateModel, to: payload.to }),
      signal: AbortSignal.timeout(8000),
    });
    const body: any = res.ok ? await res.json().catch(() => ({})) : {};
    const okStatus = res.ok && body?.status !== "failed";
    const permanent = res.status === 400;
    await db
      .update(emailOutbox)
      .set({
        status: okStatus ? "sent" : permanent ? "dead_letter" : "failed",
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
    try {
      await db
        .update(emailOutbox)
        .set({
          status: "failed",
          failedAt: new Date(),
          lastError: "comms_unreachable",
          attempt: sql`${emailOutbox.attempt} + 1`,
        } as any)
        .where(and(eq(emailOutbox.dedupeKey, dedupeKey), eq(emailOutbox.status, "pending")));
    } catch {
      // The durable row remains for operational repair if this update also fails.
    }
    return { status: "failed", reason: "comms_unreachable" };
  }
}

export async function sendCurriculumPacingFailureNotice(
  db: any,
  log: { warn: (o: unknown, m?: string) => void },
  input: { versionId: string; reason: string; datedUnits: number; totalUnits: number },
): Promise<void> {
  const [version] = await db
    .select({
      id: curriculumVersions.id,
      tenantId: curriculumVersions.tenantId,
      createdBy: curriculumVersions.createdBy,
      subject: curriculumVersions.subject,
    })
    .from(curriculumVersions)
    .where(eq(curriculumVersions.id, input.versionId))
    .limit(1);
  if (!version) return;
  const [teacher] = await db
    .select({ id: users.id, role: users.role, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, version.createdBy))
    .limit(1);
  if (!teacher?.email || teacher.role !== "TEACHER") return;
  await sendCurriculumUpdateEmail(db, log, {
    to: teacher.email,
    recipientId: teacher.id,
    subject: version.subject,
    kind: "pacing_failed",
    tenantId: version.tenantId,
    dedupeKey: `curriculum-pacing-failed|${version.id}`,
    actionUrl: `${APP_URL.replace(/\/$/, "")}/teacher/curriculum/versions/${version.id}`,
    datedUnits: input.datedUnits,
    totalUnits: input.totalUnits,
    metadata: {
      versionId: version.id,
      reason: input.reason,
      datedUnits: input.datedUnits,
      totalUnits: input.totalUnits,
    },
  });
}

export async function sendCurriculumParseFailureNotices(
  db: any,
  log: { warn: (o: unknown, m?: string) => void },
  input: { documentId: string },
): Promise<void> {
  const [document] = await db
    .select({
      id: curriculumDocuments.id,
      tenantId: curriculumDocuments.tenantId,
      sourceId: curriculumDocuments.sourceId,
      uploadedBy: curriculumDocuments.uploadedBy,
    })
    .from(curriculumDocuments)
    .where(eq(curriculumDocuments.id, input.documentId))
    .limit(1);
  if (!document) return;

  const [source] = await db
    .select({ authorityType: curriculumSources.authorityType })
    .from(curriculumSources)
    .where(eq(curriculumSources.id, document.sourceId))
    .limit(1);
  const [parseJob] = await db
    .select({ resultMeta: curriculumParseJobs.resultMeta })
    .from(curriculumParseJobs)
    .where(eq(curriculumParseJobs.documentId, input.documentId))
    .orderBy(desc(curriculumParseJobs.createdAt))
    .limit(1);
  const resultMeta =
    parseJob?.resultMeta && typeof parseJob.resultMeta === "object"
      ? (parseJob.resultMeta as Record<string, unknown>)
      : {};
  const parentLearnerId =
    source?.authorityType === "parent_homeschool" && typeof resultMeta.learnerId === "string"
      ? resultMeta.learnerId
      : null;
  const [parentLearner] = parentLearnerId
    ? await db
        .select({ name: learners.name })
        .from(learners)
        .where(eq(learners.id, parentLearnerId))
        .limit(1)
    : [];
  const [uploader] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.id, document.uploadedBy))
    .limit(1);
  const [request] = await db
    .select()
    .from(curriculumRequests)
    .where(eq(curriculumRequests.linkedDocumentId, input.documentId))
    .limit(1);

  if (uploader?.email) {
    await sendCurriculumUpdateEmail(db, log, {
      to: uploader.email,
      recipientId: uploader.id,
      ...(parentLearner
        ? {
            learnerId: parentLearnerId!,
            learnerFirstName: String(parentLearner.name || "Your learner").split(/\s+/)[0]!,
          }
        : {}),
      kind: "parse_failed",
      audience: "uploader",
      tenantId: document.tenantId,
      dedupeKey: `curriculum-parse-failed|${input.documentId}|uploader`,
      actionUrl:
        source?.authorityType === "parent_homeschool"
          ? `${APP_URL.replace(/\/$/, "")}${
              parentLearnerId ? `/parent/learners/${parentLearnerId}/curriculum` : "/parent/curriculum"
            }`
          : `${APP_URL.replace(/\/$/, "")}/teacher/curriculum/documents/${input.documentId}`,
      metadata: { documentId: input.documentId },
    });
  }

  if (request) {
    const [parent] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, request.parentId))
      .limit(1);
    const [learner] = await db
      .select({ name: learners.name })
      .from(learners)
      .where(eq(learners.id, request.learnerId))
      .limit(1);
    if (parent?.email) {
      await sendCurriculumUpdateEmail(db, log, {
        to: parent.email,
        recipientId: parent.id,
        learnerId: request.learnerId,
        learnerFirstName: String(learner?.name || "Your learner").split(/\s+/)[0]!,
        subject: request.subject,
        kind: "parse_failed",
        audience: "requester",
        tenantId: request.tenantId,
        dedupeKey: `curriculum-parse-failed|${input.documentId}|parent|${request.parentId}`,
        actionUrl: `${APP_URL.replace(/\/$/, "")}/parent/learners/${request.learnerId}/curriculum`,
        metadata: { documentId: input.documentId, curriculumRequestId: request.id },
      });
    }
  }
}

export async function sweepCurriculumReviewReminders(
  db: any,
  log: { warn: (o: unknown, m?: string) => void },
  now: Date = new Date(),
  versionIds?: readonly string[],
): Promise<{ queued: number; skipped: number }> {
  const versions = await db
    .select({
      id: curriculumVersions.id,
      tenantId: curriculumVersions.tenantId,
      createdBy: curriculumVersions.createdBy,
      createdAt: curriculumVersions.createdAt,
      subject: curriculumVersions.subject,
    })
    .from(curriculumVersions)
    .where(
      and(
        eq(curriculumVersions.status, "NEEDS_REVIEW"),
        versionIds === undefined ? undefined : inArray(curriculumVersions.id, [...versionIds]),
      ),
    );
  let queued = 0;
  let skipped = 0;
  for (const version of versions) {
    const prefix = `${REVIEW_REMINDER_PREFIX}|${version.id}|`;
    const existing = await db
      .select({ dedupeKey: emailOutbox.dedupeKey, createdAt: emailOutbox.createdAt })
      .from(emailOutbox)
      .where(like(emailOutbox.dedupeKey, `${prefix}%`))
      .orderBy(asc(emailOutbox.createdAt));
    const reminderNumbers = existing
      .map((row: any) => Number(String(row.dedupeKey).slice(prefix.length)))
      .filter((number: number) => Number.isInteger(number) && number > 0)
      .sort((a: number, b: number) => a - b);
    const lastNumber = reminderNumbers.at(-1) ?? 0;
    if (lastNumber >= REVIEW_REMINDER_LIMIT) {
      skipped++;
      continue;
    }
    const [stillNeedsReview] = await db
      .select({ id: curriculumVersions.id, createdAt: curriculumVersions.createdAt })
      .from(curriculumVersions)
      .where(and(eq(curriculumVersions.id, version.id), eq(curriculumVersions.status, "NEEDS_REVIEW")))
      .limit(1);
    if (!stillNeedsReview) {
      skipped++;
      continue;
    }
    const dueAt =
      lastNumber === 0
        ? new Date(new Date(stillNeedsReview.createdAt).getTime() + DAY_MS)
        : new Date(new Date(existing[existing.length - 1]!.createdAt).getTime() + WEEK_MS);
    if (now < dueAt) {
      skipped++;
      continue;
    }
    const [teacher] = await db
      .select({ id: users.id, role: users.role, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, version.createdBy))
      .limit(1);
    if (!teacher?.email || teacher.role !== "TEACHER") {
      skipped++;
      continue;
    }
    const nextNumber = lastNumber + 1;
    const result = await sendCurriculumUpdateEmail(db, log, {
      to: teacher.email,
      recipientId: teacher.id,
      subject: version.subject,
      kind: "needs_review",
      tenantId: version.tenantId,
      dedupeKey: `${REVIEW_REMINDER_PREFIX}|${version.id}|${nextNumber}`,
      actionUrl: `${APP_URL.replace(/\/$/, "")}/teacher/curriculum/versions/${version.id}`,
      reminderNumber: nextNumber,
      metadata: { versionId: version.id, reminderNumber: nextNumber },
    });
    if (result.status === "failed") skipped++;
    else queued++;
  }
  return { queued, skipped };
}
