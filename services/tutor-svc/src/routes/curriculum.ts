import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import {
  curriculumUploads,
  isTenantContextId,
  learners,
  resolveLearnerAccess,
  withTenantContext,
} from "@aivo/db";
import { verifyJWT, JWTPayload, matchesLegacyInternalSecret } from "@aivo/security";
import { createCounter, createLogger } from "@aivo/observability";
import { emitTutorAudit } from "../lib/audit.js";
import {
  checkServiceDelegation,
  logServiceLearnerDecision,
  supportReasonFrom,
} from "../lib/scope.js";
import { legacyUploadsFallbackEnabled } from "../lib/curriculum-context.js";
import {
  tutorsCurriculumParsePreviewSchema,
  tutorsCurriculumUploadSchema,
  getTutorsCurriculumLearnerByLearnerIdSchema,
  getTutorsCurriculumMineSchema,
  getTutorsCurriculumLearnerByLearnerIdActiveSchema,
  deleteTutorsCurriculumByIdSchema,
} from "./schemas.js";

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`tutor-svc: ${name} must be set in production`);
  return devDefault;
}
const AI_SVC_URL = requireUrl("AI_SVC_URL", "http://localhost:3004");
if (IS_PROD && !process.env.INTERNAL_AI_TOKEN) {
  throw new Error(
    "INTERNAL_AI_TOKEN must be set in production (shared secret between tutor-svc and ai-svc).",
  );
}
const INTERNAL_AI_TOKEN = internalSenderSecret("INTERNAL_AI_TOKEN");

// ── Legacy-write sunset (syllabus-sync WS7) ─────────────────────────────
// The 2026-06-30 sunset has PASSED. By default the curriculum_uploads
// write APIs now answer the documented terminal response (410 Gone with
// the canonical-workspace migration pointer). A tenant still running its
// reconciliation window (curriculum-legacy-reconcile.mjs) opts back in
// explicitly with AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK=on — the same
// flag that keeps the resolver's legacy read tier alive — and then the
// routes stay functional with RFC 8594 Deprecation/Sunset headers and
// per-call counters. DELETE stays available either way: removing legacy
// rows is cleanup, never new legacy authority.
const logger = createLogger("tutor-svc.curriculum");
const legacyCurriculumWrites = createCounter("legacy_curriculum_write_requests_total", ["route"]);
const LEGACY_WRITE_SUNSET = "Tue, 30 Jun 2026 00:00:00 GMT";
const LEGACY_WRITE_DEPRECATION_LINK =
  '<docs/curriculum-sync-holiday-learning/target-architecture.md>; rel="deprecation"';

function markLegacyCurriculumWrite(reply: FastifyReply, route: string): void {
  reply.header("Deprecation", "true");
  reply.header("Sunset", LEGACY_WRITE_SUNSET);
  reply.header("Link", LEGACY_WRITE_DEPRECATION_LINK);
  legacyCurriculumWrites.increment(1, { route });
  logger.warn("deprecated legacy curriculum_uploads write API called", {
    route,
    sunset: LEGACY_WRITE_SUNSET,
  });
}

/**
 * The documented terminal response (target-architecture.md §6): after the
 * sunset the write APIs are gone for every caller — auth adds nothing, so
 * the notice is answered before authentication. Returns true when the
 * request was terminated.
 */
function sunsetLegacyCurriculumWrite(reply: FastifyReply, route: string): boolean {
  if (legacyUploadsFallbackEnabled()) return false;
  legacyCurriculumWrites.increment(1, { route: `${route}:sunset` });
  reply.code(410).send({
    error: "legacy_curriculum_uploads_sunset",
    message:
      "The legacy curriculum upload API was sunset on 2026-06-30. Use the canonical " +
      "teacher workspace flow: POST /api/teacher/curriculum/documents (intake) → review → " +
      "POST /api/teacher/curriculum/versions/:id/publish. Existing rows migrate via " +
      "packages/db/scripts/curriculum-legacy-reconcile.mjs (--report, then --migrate).",
    sunset: LEGACY_WRITE_SUNSET,
  });
  return true;
}

const VALID_SUBJECTS = new Set([
  "math",
  "ela",
  "science",
  "history",
  "coding",
  "speech",
  "sel",
  "art",
  "other",
]);

// Shared secret for trusted inter-service calls (e.g. the web-v2 BFF, which
// has already enforced session + role + learner-scope before proxying here).
const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "";
if (process.env.NODE_ENV === "production" && !INTERNAL_SERVICE_TOKEN) {
  throw new Error(
    "tutor-svc: INTERNAL_SERVICE_TOKEN must be set in production (shared secret for inter-service calls).",
  );
}

/** Synthetic principal for a trusted service-to-service caller. */
const SERVICE_ROLE = "SERVICE";

async function extractAuth(request: FastifyRequest): Promise<JWTPayload | null> {
  // Trusted inter-service caller: a valid shared service token authenticates
  // the transport. Delegation context (which service, acting in which tenant)
  // rides the canonical service-call headers and is enforced per learner by
  // verifyLearnerOwnership — the token alone is not authority over any child.
  const serviceToken = request.headers["x-service-token"];
  // Constant-time compare; an unset token never matches (SEC-2).
  if (matchesLegacyInternalSecret(serviceToken, INTERNAL_SERVICE_TOKEN)) {
    const tenantHeader = request.headers["x-tenant-id"];
    return {
      sub: "service",
      role: SERVICE_ROLE,
      tenantId: typeof tenantHeader === "string" ? tenantHeader.trim() : "",
    } as JWTPayload;
  }

  const authHeader = request.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    const cookieHeader = request.headers.cookie || "";
    const match = cookieHeader.match(/access_token=([^;]+)/);
    if (!match) return null;
    try {
      return await verifyJWT(match[1]);
    } catch {
      return null;
    }
  }
  try {
    return await verifyJWT(authHeader.slice(7));
  } catch {
    return null;
  }
}

/**
 * The single-learner ownership decision (same shape as routes/homework.ts,
 * X29/X30). `audit_unavailable`: an admitted admin drilldown whose durable
 * TUTOR_SUPPORT_ACCESS_READ row could not be written. The access is served
 * only as an AUDITED access, so every caller answers 503 "Audit trail
 * unavailable" and serves (or writes) nothing.
 */
type OwnershipDecision =
  | { decision: "allowed"; tenantId?: string }
  | { decision: "denied" }
  | { decision: "audit_unavailable" };

/** The 503 a curriculum route sends when an admin access cannot be audited. */
function sendAuditUnavailable(reply: FastifyReply) {
  return reply.code(503).send({ error: "Audit trail unavailable" });
}

async function verifyLearnerOwnership(
  db: any,
  learnerId: string,
  authUser: JWTPayload,
  request: FastifyRequest,
): Promise<OwnershipDecision> {
  // Service principal: the shared token authenticates the transport only —
  // the caller must name itself and a tenant scope that covers the learner
  // (lib/scope.ts checkServiceDelegation). Decisions are logged.
  if (authUser.role === SERVICE_ROLE) {
    const [learner] = await db
      .select({ tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, learnerId));
    if (!learner) return { decision: "denied" };
    const delegation = checkServiceDelegation(request, learner.tenantId);
    logServiceLearnerDecision(request, delegation, learnerId);
    return delegation.allowed ? { decision: "allowed", tenantId: learner.tenantId } : { decision: "denied" };
  }

  // Everyone else goes through the canonical relationship resolver:
  // guardian/self/ACCEPTED links, tenant-matched; district/platform admins
  // need an explicit audited x-support-reason for child-level access, and
  // a learner the district has released (left or graduated) is no longer
  // the district's (resolver reason learner_released).
  const supportReason = supportReasonFrom(request);
  const resolve = (q: any) =>
    resolveLearnerAccess(q, {
      actorId: authUser.sub,
      actorRole: typeof authUser.role === "string" ? authUser.role.toLowerCase() : undefined,
      actorTenantId: authUser.tenantId,
      learnerId,
      supportReason,
    });
  // X29 class: a DISTRICT_ADMIN's lookups run inside the admin's own tenant
  // context (learners has row-level security, 0106; under app_runtime a
  // lookup with no context reads nothing). Another tenant's learner is
  // invisible there, which the resolver refuses. A tenant claim that is not
  // a tenant id matches nobody and never reaches the database.
  let decision: Awaited<ReturnType<typeof resolveLearnerAccess>>;
  if (authUser.role === "DISTRICT_ADMIN") {
    if (!isTenantContextId(authUser.tenantId)) return { decision: "denied" };
    decision = await withTenantContext(db, authUser.tenantId, (tx: any) => resolve(tx));
  } else {
    decision = await resolve(db);
  }

  // Legacy learner-token shape whose verified sub IS the learners-row id.
  if (!decision.allow && authUser.sub === learnerId && decision.learner) {
    return { decision: "allowed", tenantId: decision.learner.tenantId };
  }
  if (!decision.allow || !decision.learner) return { decision: "denied" };
  const tenantId = decision.learner.tenantId;
  const adminDrilldown =
    decision.reason === "granted_support_access" ||
    decision.relationship === "district_admin" ||
    decision.relationship === "sponsor_admin";
  if (adminDrilldown) {
    // X30 class: fail closed. A drilldown whose durable, hash-chained row
    // cannot be written is not served. Attribution only — never content.
    try {
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_SUPPORT_ACCESS_READ",
        tenantId: tenantId ?? null,
        learnerId,
        sessionId: null,
        resourceType: "learner_scope",
        details: { route: request.url, supportReason, relationship: decision.relationship },
        strict: true,
      });
    } catch {
      return { decision: "audit_unavailable" };
    }
  }
  return { decision: "allowed", tenantId };
}

function parseDateOrNull(input: unknown): Date | null {
  if (!input || typeof input !== "string") return null;
  const d = new Date(input);
  return isNaN(d.getTime()) ? null : d;
}

function normalizeSubject(s: any): string {
  const v = String(s || "other")
    .toLowerCase()
    .trim();
  return VALID_SUBJECTS.has(v) ? v : "other";
}

function clampTitle(s: any, fallback: string): string {
  const v = (typeof s === "string" ? s : "").trim();
  return (v || fallback).slice(0, 255);
}

interface ParsedFocus {
  title?: string | null;
  subject?: string;
  weekStart?: string | null;
  weekEnd?: string | null;
  topics?: string[];
  keywords?: string[];
  standards?: string[];
  skills?: string[];
  summary?: string;
  confidence?: number;
}

async function parseWithAI(args: {
  text?: string;
  imageBase64?: string;
  mimeType?: string;
  hintedSubject?: string;
  hintedWeekStart?: string;
  hintedWeekEnd?: string;
  /** CC-07 follow-up: the verified tenant ai-svc charges the OCR/parse
   *  spend to. ai-svc refuses the call without one (typed 400). */
  tenantId?: string | null;
}): Promise<{ parsed: ParsedFocus; rawText: string }> {
  const res = await fetch(`${AI_SVC_URL}/api/ai/curriculum/parse`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Auth": INTERNAL_AI_TOKEN,
    },
    body: JSON.stringify({
      text: args.text || null,
      image_base64: args.imageBase64 || null,
      mime_type: args.mimeType || "image/jpeg",
      hinted_subject: args.hintedSubject || null,
      hinted_week_start: args.hintedWeekStart || null,
      hinted_week_end: args.hintedWeekEnd || null,
      tenant_id: args.tenantId || null,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`ai-svc parse failed (${res.status}): ${detail.slice(0, 200)}`);
  }
  const data: any = await res.json();
  return {
    parsed: data,
    rawText: data.raw_text || args.text || "",
  };
}

const MAX_TEXT_LEN = 32000;
const MAX_BASE64_LEN = 7_000_000; // ~5 MB raw

const ALLOWED_MIME_PREFIXES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/heic",
  "image/heif",
];
const ALLOWED_MIME_EXACT = new Set(["application/pdf", "text/plain"]);
function isAllowedMimeType(mt: unknown): boolean {
  if (typeof mt !== "string" || mt.length === 0) return false;
  const lower = mt.toLowerCase().split(";")[0].trim();
  if (ALLOWED_MIME_EXACT.has(lower)) return true;
  return ALLOWED_MIME_PREFIXES.some((p) => lower === p);
}

export async function getActiveCurriculumFocus(
  db: any,
  learnerId: string,
  subject?: string,
): Promise<Record<string, unknown> | null> {
  const conditions = [
    eq(curriculumUploads.learnerId, learnerId),
    eq(curriculumUploads.status, "ACTIVE"),
  ];
  if (subject) {
    conditions.push(
      or(
        eq(curriculumUploads.subject, normalizeSubject(subject)),
        eq(curriculumUploads.subject, "other"),
      )!,
    );
  }
  const rows = await db
    .select()
    .from(curriculumUploads)
    .where(and(...conditions))
    .orderBy(desc(curriculumUploads.createdAt))
    .limit(20);

  const now = Date.now();
  // Pick the most recent ACTIVE row whose week window contains "now" (null
  // edges are treated as "always started" / "never expires"). This way an
  // uploaded future-dated plan does not displace the current focus.
  const current = rows.find((r: any) => {
    const startMs = r.weekStart ? new Date(r.weekStart).getTime() : -Infinity;
    const endMs = r.weekEnd ? new Date(r.weekEnd).getTime() + 24 * 3600 * 1000 : Infinity;
    return startMs <= now && now <= endMs;
  });
  const row = current || rows.find((r: any) => !r.weekStart && !r.weekEnd);
  if (!row) return null;

  const focus = (row.parsedFocus as Record<string, unknown>) || {};
  return {
    ...focus,
    title: row.title || (focus as any).title,
    subject: row.subject,
    weekStart: row.weekStart || (focus as any).weekStart,
    weekEnd: row.weekEnd || (focus as any).weekEnd,
    uploadId: row.id,
  };
}

export function registerCurriculumRoutes(app: FastifyInstance, db: any) {
  // POST /api/tutors/curriculum/parse-preview
  // Parses raw text or an image with the AI and returns the structured focus
  // WITHOUT persisting anything. The client then lets the user edit the
  // result and POSTs the cleaned-up focus to /upload to actually save it.
  app.post(
    "/api/tutors/curriculum/parse-preview",
    { schema: tutorsCurriculumParsePreviewSchema },
    async (request, reply) => {
      markLegacyCurriculumWrite(reply, "parse-preview");
      if (sunsetLegacyCurriculumWrite(reply, "parse-preview")) return reply;
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const body = (request.body || {}) as any;
      const text: string | undefined =
        typeof body.text === "string" ? body.text.slice(0, MAX_TEXT_LEN) : undefined;
      const imageBase64: string | undefined =
        typeof body.imageBase64 === "string" ? body.imageBase64 : undefined;
      if (!text && !imageBase64) {
        return reply.code(400).send({ error: "Provide either text or imageBase64" });
      }
      if (imageBase64 && imageBase64.length > MAX_BASE64_LEN) {
        return reply.code(413).send({ error: "Uploaded file is too large (max 5 MB)" });
      }
      if (imageBase64 && !isAllowedMimeType(body.mimeType)) {
        return reply.code(415).send({
          error:
            "Unsupported file type. Please upload an image (PNG/JPG/WebP), PDF, or plain text.",
        });
      }
      try {
        const { parsed, rawText } = await parseWithAI({
          text,
          imageBase64,
          mimeType: body.mimeType,
          hintedSubject: body.subject ? normalizeSubject(body.subject) : undefined,
          hintedWeekStart: body.weekStart,
          hintedWeekEnd: body.weekEnd,
          // The caller's verified tenant (JWT claim); service callers carry
          // no tenant and ai-svc refuses their preview rather than guessing.
          tenantId: authUser.tenantId ?? null,
        });
        return {
          parsed: {
            ...parsed,
            subject: normalizeSubject(parsed.subject || body.subject),
          },
          rawText,
        };
      } catch (err: any) {
        return reply
          .code(502)
          .send({ error: "Failed to parse curriculum content", detail: err.message });
      }
    },
  );

  // POST /api/tutors/curriculum/upload
  // Body: { learnerId? | applyToLearnerIds?, subject, title?, text?, imageBase64?,
  //         mimeType?, fileName?, weekStart?, weekEnd?, notes? }
  app.post(
    "/api/tutors/curriculum/upload",
    { schema: tutorsCurriculumUploadSchema },
    async (request, reply) => {
      markLegacyCurriculumWrite(reply, "upload");
      if (sunsetLegacyCurriculumWrite(reply, "upload")) return reply;
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const body = (request.body || {}) as any;
      const subject = normalizeSubject(body.subject);
      const text: string | undefined =
        typeof body.text === "string" ? body.text.slice(0, MAX_TEXT_LEN) : undefined;
      const imageBase64: string | undefined =
        typeof body.imageBase64 === "string" ? body.imageBase64 : undefined;
      const hasParsed = body.parsedFocus && typeof body.parsedFocus === "object";

      // When the client sent a reviewed parsedFocus from /parse-preview, raw
      // text/image are optional (already consumed during preview). Otherwise
      // the server has to parse, so we need raw input.
      if (!hasParsed && !text && !imageBase64) {
        return reply
          .code(400)
          .send({ error: "Provide either text or imageBase64 (or parsedFocus from preview)" });
      }
      if (imageBase64 && imageBase64.length > MAX_BASE64_LEN) {
        return reply.code(413).send({ error: "Uploaded file is too large (max 5 MB)" });
      }
      if (imageBase64 && !isAllowedMimeType(body.mimeType)) {
        return reply.code(415).send({
          error:
            "Unsupported file type. Please upload an image (PNG/JPG/WebP), PDF, or plain text.",
        });
      }

      const isTeacher = authUser.role === "TEACHER";
      const uploaderRole = isTeacher ? "TEACHER" : authUser.role || "PARENT";
      const learnerIdsRaw: string[] = Array.isArray(body.applyToLearnerIds)
        ? body.applyToLearnerIds
        : body.learnerId
          ? [body.learnerId]
          : [];
      if (learnerIdsRaw.length === 0) {
        return reply.code(400).send({ error: "learnerId or applyToLearnerIds required" });
      }
      if (learnerIdsRaw.length > 100) {
        return reply.code(400).send({ error: "Cannot apply to more than 100 learners at once" });
      }

      // Verify access to each learner.
      const allowed: { id: string; tenantId?: string }[] = [];
      for (const lid of learnerIdsRaw) {
        const ownership = await verifyLearnerOwnership(db, lid, authUser, request);
        // An admin write whose drilldown cannot be audited writes nothing.
        if (ownership.decision === "audit_unavailable") return sendAuditUnavailable(reply);
        if (ownership.decision === "allowed") allowed.push({ id: lid, tenantId: ownership.tenantId });
      }
      if (allowed.length === 0) {
        return reply
          .code(403)
          .send({ error: "You do not have access to the specified learner(s)" });
      }

      let parsed: ParsedFocus;
      let rawText: string;
      // Path A: client did parse-preview, edited the result, and POSTed it back.
      // Trust the structured fields but normalize and clamp them.
      if (body.parsedFocus && typeof body.parsedFocus === "object") {
        const pf = body.parsedFocus as any;
        parsed = {
          title: typeof pf.title === "string" ? pf.title.slice(0, 200) : undefined,
          subject: normalizeSubject(pf.subject || subject),
          weekStart: typeof pf.weekStart === "string" ? pf.weekStart : undefined,
          weekEnd: typeof pf.weekEnd === "string" ? pf.weekEnd : undefined,
          topics: Array.isArray(pf.topics) ? pf.topics.slice(0, 50).map(String) : [],
          keywords: Array.isArray(pf.keywords) ? pf.keywords.slice(0, 100).map(String) : [],
          standards: Array.isArray(pf.standards) ? pf.standards.slice(0, 50).map(String) : [],
          skills: Array.isArray(pf.skills) ? pf.skills.slice(0, 50).map(String) : [],
          summary: typeof pf.summary === "string" ? pf.summary.slice(0, 2000) : "",
          confidence: typeof pf.confidence === "number" ? pf.confidence : 1,
        };
        rawText = (text || "").slice(0, MAX_TEXT_LEN);
      } else {
        // Path B: server-side parse (legacy / shortcut path).
        try {
          const result = await parseWithAI({
            text,
            imageBase64,
            mimeType: body.mimeType,
            hintedSubject: subject !== "other" ? subject : undefined,
            hintedWeekStart: body.weekStart,
            hintedWeekEnd: body.weekEnd,
            // The learner's tenant from the ownership check (authoritative
            // learners.tenant_id), else the caller's verified claim.
            tenantId: allowed.find((a) => a.tenantId)?.tenantId ?? authUser.tenantId ?? null,
          });
          parsed = result.parsed;
          rawText = result.rawText;
        } catch (err: any) {
          return reply
            .code(502)
            .send({ error: "Failed to parse curriculum content", detail: err.message });
        }
      }

      const finalSubject = normalizeSubject(parsed.subject || subject);
      const fallbackTitle = `${finalSubject.toUpperCase()} focus · ${new Date().toLocaleDateString()}`;
      const title = clampTitle(body.title || parsed.title, fallbackTitle);

      const weekStartStr = parsed.weekStart || body.weekStart || null;
      const weekEndStr = parsed.weekEnd || body.weekEnd || null;
      const weekStartDate = parseDateOrNull(weekStartStr);
      const weekEndDate = parseDateOrNull(weekEndStr);

      const classGroupId = allowed.length > 1 ? crypto.randomUUID() : null;

      const inserts = allowed.map((l) => ({
        tenantId: l.tenantId,
        learnerId: l.id,
        uploadedBy: authUser.sub,
        uploaderRole,
        subject: finalSubject,
        title,
        sourceType:
          typeof body.sourceType === "string" &&
          (body.sourceType === "file" || body.sourceType === "text")
            ? body.sourceType
            : imageBase64
              ? "file"
              : "text",
        fileName: body.fileName || null,
        mimeType: body.mimeType || null,
        rawText: rawText.slice(0, MAX_TEXT_LEN),
        parsedFocus: {
          title: parsed.title,
          subject: finalSubject,
          weekStart: weekStartDate ? weekStartDate.toISOString().slice(0, 10) : null,
          weekEnd: weekEndDate ? weekEndDate.toISOString().slice(0, 10) : null,
          topics: parsed.topics || [],
          keywords: parsed.keywords || [],
          standards: parsed.standards || [],
          skills: parsed.skills || [],
          summary: parsed.summary || "",
          confidence: parsed.confidence ?? 0,
        },
        weekStart: weekStartDate,
        weekEnd: weekEndDate,
        status: "ACTIVE",
        notes: body.notes || null,
        classGroupId,
      }));

      // Atomically archive prior ACTIVE rows for each (learner, subject) and
      // insert the new ACTIVE rows so concurrent uploads can't leave duplicates.
      //
      // Smart archival: if the new upload is FUTURE-dated (weekStart > today),
      // do NOT archive a still-current plan — both can coexist as ACTIVE and
      // getActiveCurriculumFocus picks the one whose window contains "now".
      const todayMs = Date.now();
      const newIsFuture = !!(weekStartDate && weekStartDate.getTime() > todayMs);
      const created = await db.transaction(async (tx: any) => {
        for (const ins of inserts) {
          if (newIsFuture) {
            // Only archive prior ACTIVE rows that have already expired or end
            // before the new plan starts; leave a current plan in place.
            const newStartMs = (ins.weekStart as Date).getTime();
            const existing = await tx
              .select()
              .from(curriculumUploads)
              .where(
                and(
                  eq(curriculumUploads.learnerId, ins.learnerId),
                  eq(curriculumUploads.subject, ins.subject),
                  eq(curriculumUploads.status, "ACTIVE"),
                ),
              );
            for (const row of existing as any[]) {
              const endMs = row.weekEnd
                ? new Date(row.weekEnd).getTime() + 24 * 3600 * 1000
                : Infinity;
              if (endMs <= newStartMs) {
                await tx
                  .update(curriculumUploads)
                  .set({ status: "ARCHIVED", updatedAt: new Date() })
                  .where(eq(curriculumUploads.id, row.id));
              }
            }
          } else {
            await tx
              .update(curriculumUploads)
              .set({ status: "ARCHIVED", updatedAt: new Date() })
              .where(
                and(
                  eq(curriculumUploads.learnerId, ins.learnerId),
                  eq(curriculumUploads.subject, ins.subject),
                  eq(curriculumUploads.status, "ACTIVE"),
                ),
              );
          }
        }
        return tx.insert(curriculumUploads).values(inserts).returning();
      });

      for (const row of created as any[]) {
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_CURRICULUM_UPLOADED",
          tenantId: row.tenantId ?? null,
          learnerId: row.learnerId,
          sessionId: null,
          details: {
            uploadId: row.id,
            subject: row.subject,
            title: row.title,
            classGroupId,
            uploaderRole,
          },
        });
      }

      return reply.code(201).send({
        uploads: created.map((row: any) => ({
          id: row.id,
          learnerId: row.learnerId,
          subject: row.subject,
          title: row.title,
          status: row.status,
          weekStart: row.weekStart,
          weekEnd: row.weekEnd,
          parsedFocus: row.parsedFocus,
          createdAt: row.createdAt,
        })),
        classGroupId,
        learnerCount: allowed.length,
      });
    },
  );

  // GET /api/tutors/curriculum/learner/:learnerId?subject=&status=
  app.get(
    "/api/tutors/curriculum/learner/:learnerId",
    { schema: getTutorsCurriculumLearnerByLearnerIdSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { learnerId } = request.params as any;
      const ownership = await verifyLearnerOwnership(db, learnerId, authUser, request);
      if (ownership.decision === "audit_unavailable") return sendAuditUnavailable(reply);
      if (ownership.decision !== "allowed") return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });

      const q = (request.query || {}) as any;
      const conds = [eq(curriculumUploads.learnerId, learnerId)];
      if (q.subject) conds.push(eq(curriculumUploads.subject, normalizeSubject(q.subject)));
      if (q.status) conds.push(eq(curriculumUploads.status, String(q.status)));

      const rows = await db
        .select()
        .from(curriculumUploads)
        .where(and(...conds))
        .orderBy(desc(curriculumUploads.createdAt))
        .limit(50);

      return {
        uploads: rows.map((r: any) => ({
          id: r.id,
          learnerId: r.learnerId,
          subject: r.subject,
          title: r.title,
          status: r.status,
          sourceType: r.sourceType,
          fileName: r.fileName,
          weekStart: r.weekStart,
          weekEnd: r.weekEnd,
          parsedFocus: r.parsedFocus,
          uploaderRole: r.uploaderRole,
          notes: r.notes,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
      };
    },
  );

  // GET /api/tutors/curriculum/mine?limit= — recent uploads by the
  // authenticated user (teacher upload history). Each row includes
  // learnerId so the UI can display which learners received it.
  app.get(
    "/api/tutors/curriculum/mine",
    { schema: getTutorsCurriculumMineSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const limit = Math.min(50, Math.max(1, parseInt((request.query as any)?.limit, 10) || 20));
      const rows = await db
        .select()
        .from(curriculumUploads)
        .where(eq(curriculumUploads.uploadedBy, authUser.sub))
        .orderBy(desc(curriculumUploads.createdAt))
        .limit(limit);
      return {
        uploads: rows.map((r: any) => ({
          id: r.id,
          learnerId: r.learnerId,
          subject: r.subject,
          title: r.title,
          status: r.status,
          weekStart: r.weekStart,
          weekEnd: r.weekEnd,
          classGroupId: r.classGroupId,
          createdAt: r.createdAt,
        })),
      };
    },
  );

  // GET /api/tutors/curriculum/learner/:learnerId/active?subject=
  app.get(
    "/api/tutors/curriculum/learner/:learnerId/active",
    { schema: getTutorsCurriculumLearnerByLearnerIdActiveSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { learnerId } = request.params as any;
      const ownership = await verifyLearnerOwnership(db, learnerId, authUser, request);
      if (ownership.decision === "audit_unavailable") return sendAuditUnavailable(reply);
      if (ownership.decision !== "allowed") return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });

      const subject = (request.query as any)?.subject as string | undefined;
      const focus = await getActiveCurriculumFocus(db, learnerId, subject);
      return { focus };
    },
  );

  // DELETE /api/tutors/curriculum/:id
  app.delete(
    "/api/tutors/curriculum/:id",
    { schema: deleteTutorsCurriculumByIdSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { id } = request.params as any;
      const [row] = await db.select().from(curriculumUploads).where(eq(curriculumUploads.id, id));
      if (!row) return reply.code(404).send({ error: "Upload not found" });

      // No bare-role admin bypass: an admin deletes through the audited
      // learner-scope path (x-support-reason) like any other child-level
      // access — a role claim alone is not authority over another tenant's
      // (or even own-tenant's) learner rows.
      const ownership = await verifyLearnerOwnership(db, row.learnerId, authUser, request);
      const isUploader = row.uploadedBy === authUser.sub;
      if (ownership.decision !== "allowed" && !isUploader) {
        // An admin delete whose drilldown cannot be audited deletes nothing.
        if (ownership.decision === "audit_unavailable") return sendAuditUnavailable(reply);
        return reply.code(403).send({ error: "You cannot delete this upload" });
      }

      await db.delete(curriculumUploads).where(eq(curriculumUploads.id, id));

      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_CURRICULUM_DELETED",
        tenantId: (row as any).tenantId ?? null,
        learnerId: (row as any).learnerId,
        sessionId: null,
        details: { uploadId: id, subject: (row as any).subject, title: (row as any).title },
      });

      return { ok: true, id };
    },
  );
}
