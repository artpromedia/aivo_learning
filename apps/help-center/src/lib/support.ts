/**
 * Contact Support workflow. A submission is validated, rate-limited (in the
 * route), persisted durably TOGETHER with its attachment associations, turned
 * into a support ticket, acknowledged by email, and audited. When the backend
 * services are configured it uses them (admin-svc tickets + comms-svc email);
 * otherwise it persists locally and logs — it never just shows a success
 * screen without a durable record. Attachment BYTES are stored by the
 * upload-first flow (lib/attachments) before submit; this module claims the
 * uploaded ids transactionally with the request insert, so a returned
 * requestId always reflects the full durable state.
 */
import { z } from "zod";
import { appendRecord, findRecord, hasDatabase } from "./store";
import { hasDb } from "./db/client";
import {
  dbFindSupportRequestByDedupe,
  dbFindSupportRequestById,
  dbInsertSupportRequest,
  dbInsertSupportRequestWithAttachments,
} from "./db/repos";
import {
  CLAIMED_RETENTION_MS,
  fileAssociateAttachments,
  getAttachment,
  listAttachmentsForRequest,
  toSummary,
  type AttachmentSummary,
} from "./attachments/service";
import { emitAudit } from "./audit";
import { SUPPORT_TOPICS, SUPPORT_ROLES, SUPPORT_TOPIC_IDS, SUPPORT_ROLE_IDS } from "./support-constants";

export { SUPPORT_TOPICS, SUPPORT_ROLES };
export type { AttachmentSummary };

const topicIds = SUPPORT_TOPIC_IDS as [string, ...string[]];
const roleIds = SUPPORT_ROLE_IDS as [string, ...string[]];

/**
 * We deliberately collect ONLY what's needed. There is no field for passwords,
 * payment card numbers, medical records, or sensitive disability details.
 */
export const supportRequestSchema = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(120),
  email: z.string().trim().email("Enter a valid email").max(200),
  role: z.enum(roleIds),
  topic: z.enum(topicIds),
  subject: z.string().trim().min(3, "Add a short subject").max(160),
  description: z.string().trim().min(10, "Tell us a bit more (at least 10 characters)").max(5000),
  orgId: z.string().trim().max(120).optional().or(z.literal("")),
  consent: z.literal(true, { errorMap: () => ({ message: "Please confirm to submit your request" }) }),
  // Honeypot — accepted by the schema, but a non-empty value flags a bot and the
  // route silently drops it (validating here would just leak the trap).
  company: z.string().max(200).optional(),
});

export type SupportRequestInput = z.infer<typeof supportRequestSchema>;

/** Legacy single-attachment metadata kept for pre-D-07 rows. */
export interface AttachmentMeta { name: string; size: number; type: string }

export interface SupportRequestRecord {
  requestId: string;
  dedupeKey: string;
  status: "received" | "ticket_created";
  ticketId?: string;
  name: string;
  email: string;
  role: string;
  topic: string;
  subject: string;
  description: string;
  orgId?: string;
  /** Legacy pre-D-07 rows only; new rows carry `attachments`. */
  attachment?: AttachmentMeta;
  attachments?: AttachmentSummary[];
  createdAt: string;
}

function makeRequestId(uuid: string): string {
  return `AIVO-HC-${uuid.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

function dedupeKey(input: SupportRequestInput): string {
  return `${input.email.toLowerCase()}|${input.subject.toLowerCase()}|${input.description.slice(0, 64).toLowerCase()}`;
}

export interface CreateContext {
  uuid: string;
  now: string;
  requestId?: string;
  ip?: string;
  /** Uploaded attachment ids to claim transactionally with the insert. */
  attachmentIds?: string[];
}

export type CreateSupportRequestResult =
  | {
      ok: true;
      requestId: string;
      status: SupportRequestRecord["status"];
      duplicate: boolean;
      attachments: AttachmentSummary[];
    }
  | { ok: false; reason: "attachments_not_associable" };

/**
 * Create (or idempotently return) a durable support request + ticket, claiming
 * the uploaded attachments in the same transaction. Duplicate submissions
 * (same email+subject+description) return the original request; attachments
 * uploaded for the duplicate stay unassociated and expire via the orphan TTL.
 */
export async function createSupportRequest(
  input: SupportRequestInput,
  ctx: CreateContext,
): Promise<CreateSupportRequestResult> {
  const key = dedupeKey(input);
  const existing = hasDb()
    ? await dbFindSupportRequestByDedupe(key)
    : await findRecord<SupportRequestRecord>("support_requests", (r) => r.dedupeKey === key);
  if (existing) {
    const attachments = existing.attachments ?? (await listAttachmentsForRequest(existing.requestId)).map(toSummary);
    return { ok: true, requestId: existing.requestId, status: existing.status, duplicate: true, attachments };
  }

  const attachmentIds = [...new Set(ctx.attachmentIds ?? [])];
  // Pre-flight: every id must exist, be unclaimed, unexpired, and not
  // infected. The transactional claim below re-checks; this just fails fast
  // BEFORE a ticket is created.
  for (const id of attachmentIds) {
    const rec = await getAttachment(id);
    if (!rec || rec.requestId || rec.scanStatus === "infected" || (rec.expiresAt && rec.expiresAt < ctx.now)) {
      return { ok: false, reason: "attachments_not_associable" };
    }
  }

  const requestId = ctx.requestId ?? makeRequestId(ctx.uuid);
  const ticketId = await createTicket(input, requestId, attachmentIds.length);

  const record: SupportRequestRecord = {
    requestId,
    dedupeKey: key,
    status: ticketId ? "ticket_created" : "received",
    ticketId,
    name: input.name,
    email: input.email,
    role: input.role,
    topic: input.topic,
    subject: input.subject,
    description: input.description,
    orgId: input.orgId || undefined,
    createdAt: ctx.now,
  };

  // Claimed attachments follow the published 90-day support-data retention,
  // anchored at claim time (support requests have no terminal state transition
  // in this app — see WS8).
  const retentionIso = new Date(new Date(ctx.now).getTime() + CLAIMED_RETENTION_MS).toISOString();
  let attachments: AttachmentSummary[] = [];
  if (hasDb()) {
    // Real transaction: request insert + attachment claims commit together or
    // roll back together.
    try {
      const rows = await dbInsertSupportRequestWithAttachments(record, attachmentIds, ctx.now, retentionIso);
      attachments = rows.map(toSummary);
    } catch (err) {
      console.error("[support] transactional insert failed", (err as Error).message);
      return { ok: false, reason: "attachments_not_associable" };
    }
  } else {
    // File backend: claim first (compensated on failure), then append the
    // request record carrying the claimed summaries.
    try {
      const rows = attachmentIds.length ? await fileAssociateAttachments(attachmentIds, requestId, ctx.now) : [];
      attachments = rows.map(toSummary);
    } catch (err) {
      console.error("[support] attachment association failed", (err as Error).message);
      return { ok: false, reason: "attachments_not_associable" };
    }
    await appendRecord("support_requests", { ...record, attachments } as unknown as Record<string, unknown>);
  }

  await sendConfirmationEmail(record);
  await emitAudit({
    action: "help_center.support_request.created",
    entityType: "support_request",
    entityId: requestId,
    outcome: "success",
    details: {
      topic: input.topic,
      role: input.role,
      attachmentCount: attachments.length,
      ticketCreated: !!ticketId,
      persistedTo: hasDatabase() ? "database" : "file_store",
    },
    requestId,
    occurredAt: ctx.now,
  });

  return { ok: true, requestId, status: record.status, duplicate: false, attachments };
}

/** Create a ticket via admin-svc when configured. Returns ticketId or undefined. */
async function createTicket(
  input: SupportRequestInput,
  requestId: string,
  attachmentCount: number,
): Promise<string | undefined> {
  const url = process.env.SUPPORT_SVC_URL;
  if (!url) return undefined;
  try {
    const attachmentNote =
      attachmentCount > 0
        ? `\nAttachments: ${attachmentCount} file(s) — retrieve via help-center GET /api/support/attachments/{id}/download (internal service token or requester session).`
        : "";
    const res = await fetch(`${url.replace(/\/$/, "")}/api/admin-svc/internal/support/intake`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-service": "help-center",
        ...(process.env.INTERNAL_SERVICE_TOKEN ? { "x-internal-key": process.env.INTERNAL_SERVICE_TOKEN } : {}),
      },
      body: JSON.stringify({
        subject: `[${input.topic}] ${input.subject}`,
        body: `From: ${input.name} <${input.email}> (role: ${input.role})\nRequest: ${requestId}${attachmentNote}\n\n${input.description}`,
        requesterEmail: input.email,
        requesterName: input.name,
        requesterRole: input.role,
        role: input.role,
        sourceChannel: "help_center",
        sourceRequestId: requestId,
        requestId,
        topic: input.topic,
        ...(input.orgId ? { tenantId: input.orgId } : {}),
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn("[support] ticket create returned", res.status, "- request will persist as 'received'");
      return undefined;
    }
    const json = (await res.json()) as { id?: string; ticket?: { id?: string } };
    return json.ticket?.id ?? json.id;
  } catch (err) {
    console.warn("[support] ticket create failed; request still persisted", (err as Error).message);
    return undefined;
  }
}

/** Queue a confirmation email via comms-svc when configured. Best-effort, but
 * the HTTP status is CHECKED — a resolved fetch is not success. comms-svc
 * renders the `help_center_support_ack` template and dedupes on the request
 * id, so a retried submit never mails twice. */
export async function sendConfirmationEmail(
  record: Pick<SupportRequestRecord, "requestId" | "name" | "email" | "subject">,
): Promise<void> {
  const url = process.env.COMMS_SVC_URL;
  if (!url) {
    if (process.env.NODE_ENV !== "production") console.info("[support] confirmation email (dev):", record.requestId);
    return;
  }
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/api/comms/internal/support-ack`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.INTERNAL_SERVICE_TOKEN ? { "x-internal-key": process.env.INTERNAL_SERVICE_TOKEN } : {}),
      },
      body: JSON.stringify({
        to: record.email,
        requestId: record.requestId,
        name: record.name,
        subject: record.subject,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn("[support] confirmation email rejected by comms-svc", res.status, await res.text().catch(() => ""));
    }
  } catch (err) {
    console.warn("[support] confirmation email failed", (err as Error).message);
  }
}

/** Fetch a request WITH its attachments for status display. Authorization:
 * caller must own the email. */
export async function getOwnSupportRequest(
  requestId: string,
  viewerEmail: string | undefined,
): Promise<SupportRequestRecord | "forbidden" | undefined> {
  const rec = hasDb()
    ? await dbFindSupportRequestById(requestId)
    : await findRecord<SupportRequestRecord>("support_requests", (r) => r.requestId === requestId);
  if (!rec) return undefined;
  if (!viewerEmail || rec.email.toLowerCase() !== viewerEmail.toLowerCase()) return "forbidden";
  return withAttachments(rec);
}

/** Fetch a request for the post-submit confirmation page. Authorization: a
 * signed owner token minted by the submit route (httpOnly cookie) — the
 * requestId alone never unlocks the record. */
export async function getRequestForConfirmation(requestId: string): Promise<SupportRequestRecord | undefined> {
  const rec = hasDb()
    ? await dbFindSupportRequestById(requestId)
    : await findRecord<SupportRequestRecord>("support_requests", (r) => r.requestId === requestId);
  return rec ? withAttachments(rec) : undefined;
}

async function withAttachments(rec: SupportRequestRecord): Promise<SupportRequestRecord> {
  if (rec.attachments && rec.attachments.length > 0) return rec;
  const list = await listAttachmentsForRequest(rec.requestId);
  return list.length > 0 ? { ...rec, attachments: list.map(toSummary) } : rec;
}
