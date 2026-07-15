import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { supportRequestSchema, validateAttachment, createSupportRequest, type AttachmentMeta } from "@/lib/support";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Contact Support submission. Validates, rate-limits, checks the attachment,
 * persists a durable request, creates a ticket, queues a confirmation email, and
 * audits — then returns the request ID. Duplicate submissions are idempotent.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const limited = await rateLimit(`support:${ip}`, 5, 10 * 60_000, Date.now());
  if (!limited.ok) {
    return Response.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ ok: false, message: "Invalid request." }, { status: 400 });
  }

  const raw = {
    name: str(form.get("name")),
    email: str(form.get("email")),
    role: str(form.get("role")),
    topic: str(form.get("topic")),
    subject: str(form.get("subject")),
    description: str(form.get("description")),
    orgId: str(form.get("orgId")),
    consent: form.get("consent") === "true" || form.get("consent") === "on",
    company: str(form.get("company")), // honeypot
  };

  const parsed = supportRequestSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const errors: Record<string, string> = {};
    for (const [k, v] of Object.entries(fieldErrors)) if (v && v[0]) errors[k] = v[0];
    return Response.json({ ok: false, errors }, { status: 422 });
  }

  // Honeypot tripped → pretend success without creating anything (don't tip off bots).
  if (parsed.data.company) {
    return Response.json({ ok: true, requestId: `AIVO-HC-${randomUUID().slice(0, 8).toUpperCase()}` });
  }

  // Attachment validation (type + size + executable guard). Files are never executed.
  let attachment: AttachmentMeta | null = null;
  const file = form.get("attachment");
  if (file && file instanceof File && file.size > 0) {
    attachment = { name: file.name, size: file.size, type: file.type };
    const check = validateAttachment(attachment);
    if (!check.ok) return Response.json({ ok: false, errors: { attachment: check.error } }, { status: 422 });
  }

  try {
    const result = await createSupportRequest(parsed.data, {
      uuid: randomUUID(),
      now: new Date().toISOString(),
      ip,
      attachment,
    });
    return Response.json({ ok: true, requestId: result.requestId, duplicate: result.duplicate });
  } catch (err) {
    console.error("[support] create failed", err);
    return Response.json({ ok: false, message: "We couldn't submit your request. Please try again." }, { status: 500 });
  }
}

function str(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v : "";
}
