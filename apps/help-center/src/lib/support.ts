/**
 * Contact Support workflow. A submission is validated, rate-limited (in the
 * route), attachment-checked, persisted durably, turned into a support ticket,
 * acknowledged by email, and audited. When the backend services are configured
 * it uses them (admin-svc tickets + comms-svc email); otherwise it persists
 * locally and logs — it never just shows a success screen without a durable record.
 */
import { z } from "zod";
import { appendRecord, findRecord, hasDatabase } from "./store";
import { hasDb } from "./db/client";
import { dbFindSupportRequestByDedupe, dbFindSupportRequestById, dbInsertSupportRequest } from "./db/repos";
import { emitAudit } from "./audit";
import { SUPPORT_TOPICS, SUPPORT_ROLES, SUPPORT_TOPIC_IDS, SUPPORT_ROLE_IDS } from "./support-constants";

export { SUPPORT_TOPICS, SUPPORT_ROLES };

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

export interface AttachmentMeta { name: string; size: number; type: string }

const ALLOWED_ATTACHMENT_TYPES = new Set([
  "image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf", "text/plain",
]);
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateAttachment(file: AttachmentMeta | null): { ok: true } | { ok: false; error: string } {
  if (!file) return { ok: true };
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: "Attachment is too large (max 10 MB)." };
  if (!ALLOWED_ATTACHMENT_TYPES.has(file.type)) {
    return { ok: false, error: "Unsupported file type. Use PNG, JPG, GIF, WEBP, PDF, or TXT." };
  }
  // Executable-extension guard (defense in depth; uploads are never executed).
  if (/\.(exe|js|mjs|sh|bat|cmd|com|scr|msi|dll|jar|app|php|py)$/i.test(file.name)) {
    return { ok: false, error: "That file type isn't allowed." };
  }
  return { ok: true };
}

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
  attachment?: AttachmentMeta;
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
  attachment?: AttachmentMeta | null;
}

/**
 * Create (or idempotently return) a durable support request + ticket.
 * Duplicate submissions (same email+subject+description) within the store return
 * the original request instead of creating a second ticket.
 */
export async function createSupportRequest(
  input: SupportRequestInput,
  ctx: CreateContext,
): Promise<{ requestId: string; status: SupportRequestRecord["status"]; duplicate: boolean }> {
  const key = dedupeKey(input);
  const existing = hasDb()
    ? await dbFindSupportRequestByDedupe(key)
    : await findRecord<SupportRequestRecord>("support_requests", (r) => r.dedupeKey === key);
  if (existing) {
    return { requestId: existing.requestId, status: existing.status, duplicate: true };
  }

  const requestId = ctx.requestId ?? makeRequestId(ctx.uuid);
  const ticketId = await createTicket(input, requestId);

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
    attachment: ctx.attachment ?? undefined,
    createdAt: ctx.now,
  };
  if (hasDb()) await dbInsertSupportRequest(record);
  else await appendRecord("support_requests", record as unknown as Record<string, unknown>);

  await sendConfirmationEmail(record);
  await emitAudit({
    action: "help_center.support_request.created",
    entityType: "support_request",
    entityId: requestId,
    outcome: "success",
    details: { topic: input.role, hasAttachment: !!ctx.attachment, ticketCreated: !!ticketId, persistedTo: hasDatabase() ? "database" : "file_store" },
    requestId,
    occurredAt: ctx.now,
  });

  return { requestId, status: record.status, duplicate: false };
}

/** Create a ticket via admin-svc when configured. Returns ticketId or undefined. */
async function createTicket(input: SupportRequestInput, requestId: string): Promise<string | undefined> {
  const url = process.env.SUPPORT_SVC_URL;
  if (!url) return undefined;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/api/admin-svc/support/tickets`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.INTERNAL_SERVICE_TOKEN ? { authorization: `Bearer ${process.env.INTERNAL_SERVICE_TOKEN}` } : {}),
      },
      body: JSON.stringify({
        subject: `[${input.topic}] ${input.subject}`,
        body: `From: ${input.name} <${input.email}> (role: ${input.role})\nRequest: ${requestId}\n\n${input.description}`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { id?: string };
    return json.id;
  } catch (err) {
    console.warn("[support] ticket create failed; request still persisted", (err as Error).message);
    return undefined;
  }
}

/** Queue a confirmation email via comms-svc when configured. */
async function sendConfirmationEmail(record: SupportRequestRecord): Promise<void> {
  const url = process.env.COMMS_SVC_URL;
  const subject = `We received your request (${record.requestId})`;
  const text = `Hi ${record.name},\n\nThanks for contacting AIVO support. Your request ID is ${record.requestId}. We usually reply within a few hours.\n\nSubject: ${record.subject}\n\n— AIVO Support`;
  if (!url) {
    if (process.env.NODE_ENV !== "production") console.info("[support] confirmation email (dev):", record.email, subject);
    return;
  }
  try {
    await fetch(`${url.replace(/\/$/, "")}/api/comms/send`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.INTERNAL_SERVICE_TOKEN ? { authorization: `Bearer ${process.env.INTERNAL_SERVICE_TOKEN}` } : {}),
      },
      body: JSON.stringify({
        to: record.email,
        subject,
        textBody: text,
        tag: "help_center_support_ack",
        dedupeKey: `support-ack-${record.requestId}`,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    console.warn("[support] confirmation email failed", (err as Error).message);
  }
}

/** Fetch a request for status display. Authorization: caller must own the email. */
export async function getOwnSupportRequest(requestId: string, viewerEmail: string | undefined): Promise<SupportRequestRecord | "forbidden" | undefined> {
  const rec = hasDb()
    ? await dbFindSupportRequestById(requestId)
    : await findRecord<SupportRequestRecord>("support_requests", (r) => r.requestId === requestId);
  if (!rec) return undefined;
  if (!viewerEmail || rec.email.toLowerCase() !== viewerEmail.toLowerCase()) return "forbidden";
  return rec;
}
