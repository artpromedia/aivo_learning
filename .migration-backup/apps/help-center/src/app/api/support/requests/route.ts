import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { supportRequestSchema, createSupportRequest } from "@/lib/support";
import { createAttachment, runAttachmentMaintenance } from "@/lib/attachments/service";
import { validateAttachmentCount, ATTACHMENT_REJECT_COPY, MAX_ATTACHMENT_COUNT } from "@/lib/attachments/validate";
import { sealHcToken } from "@/lib/cookie-crypto";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const OWNER_COOKIE = "aivo_hc_request_owner";
const OWNER_TTL_SECONDS = 60 * 60; // success page shows attachment detail for 1h

/**
 * Contact Support submission. Validates, rate-limits, claims the pre-uploaded
 * attachments TRANSACTIONALLY with the durable request insert, creates a
 * ticket, queues a confirmation email, audits — then returns the request ID
 * plus the attachments that are actually persisted. Duplicate submissions are
 * idempotent. Success is never returned before the durable state is complete;
 * a failed attachment claim fails the whole submit honestly (422), it never
 * silently drops files.
 *
 * Progressive enhancement: a raw `attachment` File in the form (no-JS submit)
 * goes through the same validate → scan → store pipeline inline before the
 * claim, so no path exists where bytes are discarded.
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

  void runAttachmentMaintenance();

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
    return Response.json({ ok: true, requestId: `AIVO-HC-${randomUUID().slice(0, 8).toUpperCase()}`, attachments: [] });
  }

  // Pre-uploaded attachment ids (upload-first flow, D-06).
  const attachmentIds: string[] = [];
  const idsRaw = str(form.get("attachmentIds"));
  if (idsRaw) {
    try {
      const arr = JSON.parse(idsRaw);
      if (!Array.isArray(arr) || arr.some((v) => typeof v !== "string")) throw new Error("bad shape");
      attachmentIds.push(...(arr as string[]));
    } catch {
      return Response.json({ ok: false, errors: { attachment: "Attachment reference is invalid — re-add your files." } }, { status: 422 });
    }
  }

  // No-JS fallback: a raw file rides the same full pipeline inline.
  const file = form.get("attachment");
  if (file instanceof File && file.size > 0) {
    const body = Buffer.from(await file.arrayBuffer());
    const created = await createAttachment({ name: file.name, contentType: file.type, body });
    if (!created.ok) {
      if (created.status === 503) {
        return Response.json(
          { ok: false, errors: { attachment: "Attachments are temporarily unavailable — remove the file to submit without it, or try again later." } },
          { status: 503 },
        );
      }
      const msg =
        "infected" in created && created.infected
          ? "This file was removed by our safety scan. Remove it to submit the rest of your request."
          : ("validation" in created ? created.validation.error : undefined) ?? ATTACHMENT_REJECT_COPY.unsupported_type;
      return Response.json({ ok: false, errors: { attachment: msg } }, { status: 422 });
    }
    attachmentIds.push(created.record.id);
  }

  const countCheck = validateAttachmentCount(attachmentIds.length);
  if (!countCheck.ok) {
    return Response.json({ ok: false, errors: { attachment: countCheck.error ?? `You can attach up to ${MAX_ATTACHMENT_COUNT} files.` } }, { status: 422 });
  }

  try {
    const result = await createSupportRequest(parsed.data, {
      uuid: randomUUID(),
      now: new Date().toISOString(),
      ip,
      attachmentIds,
    });
    if (!result.ok) {
      // The claim failed (expired / already-claimed / scan-removed id) — the
      // submit fails HONESTLY instead of succeeding without the files.
      return Response.json(
        { ok: false, errors: { attachment: "One of your attachments is no longer available — remove it and re-add the file." } },
        { status: 422 },
      );
    }

    const res = Response.json({
      ok: true,
      requestId: result.requestId,
      duplicate: result.duplicate,
      attachments: result.attachments,
    });
    // Signed owner cookie lets the success page read the persisted record —
    // the requestId in the URL alone never unlocks it.
    const token = await sealHcToken({ purpose: "hc-request-owner", rid: result.requestId }, OWNER_TTL_SECONDS);
    if (token) {
      res.headers.append(
        "set-cookie",
        `${OWNER_COOKIE}=${token}; Path=/; Max-Age=${OWNER_TTL_SECONDS}; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
      );
    }
    return res;
  } catch (err) {
    console.error("[support] create failed", err);
    return Response.json({ ok: false, message: "We couldn't submit your request. Please try again." }, { status: 500 });
  }
}

function str(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v : "";
}
