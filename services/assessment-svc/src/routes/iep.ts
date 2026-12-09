/**
 * LEGACY IEP ROUTES — WRITE PATH SUNSET.
 *
 * The unreviewed write endpoints here (POST /api/iep/upload, /api/iep/parse,
 * /api/iep/upload-pdf) are RETIRED and answer a typed 410: they accepted
 * caller-supplied/LLM-parsed IEP content, persisted it as iep_documents /
 * iep_profiles / iep_goals with no human review, and — worst — wrote
 * learners.functioningLevel straight from parsed content. The replacement is
 * the hardened, human-in-the-loop source-document pipeline
 * (POST /api/iep/documents → review → finalize, see routes/iep-documents.ts),
 * whose finalize materializes reviewed items as canonical official
 * assessment_evidence. An imported document must never steer ability/level.
 *
 * The GET endpoints below (profile/goal/document reads, packet generation)
 * stay live as the compatibility read path, as do the exported helpers
 * (assertPdfSafety / authenticate / loadLearner / checkIepAccess) shared with
 * the sibling iep-documents routes.
 */
import { FastifyInstance } from "fastify";
import {
  iepDocuments,
  iepProfiles,
  iepGoals,
  learners,
  learnerFunctioningLevels,
  learnerTeachers,
  resolveTeacherLink,
  learnerTherapists,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { and, eq } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";

/** Browser-declared MIME types accepted for an IEP upload. Some browsers omit
 *  or generalize the type, so an empty / octet-stream value is tolerated and
 *  the magic-byte sniff below is the real gate. */
const PDF_CONTENT_TYPES = new Set([
  "application/pdf",
  "application/x-pdf",
  "application/octet-stream",
  "binary/octet-stream",
  "",
]);

export type PdfSafetyResult =
  | { ok: true }
  | { ok: false; status: number; error: string; code: string };

/**
 * In-code upload hardening for the IEP PDF intake (Sprint C-10 / D6). Pure +
 * exported so it is unit-testable without booting Fastify:
 *   - content-type allowlist (browser-declared MIME);
 *   - magic-byte sniff — the bytes MUST begin with the "%PDF-" signature;
 *   - reject encrypted PDFs (an /Encrypt dictionary in the trailer) and
 *     active-content PDFs (/JavaScript, /JS, /Launch, /EmbeddedFile, or an
 *     OpenAction auto-run), which are a malware-delivery vector and which the
 *     downstream text extraction cannot use anyway.
 * This is defense-in-depth that runs BEFORE the real antivirus scan
 * (`lib/av-scan.ts`, Decision D6): structural checks reject malformed/active
 * content cheaply, then clamd (when configured) scans the bytes for malware.
 */
export function assertPdfSafety(buffer: Buffer, mimetype?: string): PdfSafetyResult {
  const declared = (mimetype ?? "").toLowerCase().split(";")[0].trim();
  if (!PDF_CONTENT_TYPES.has(declared)) {
    return {
      ok: false,
      status: 415,
      error: "Only PDF uploads are accepted.",
      code: "unsupported_content_type",
    };
  }

  // Magic bytes: a real PDF starts with "%PDF-" (allowing a few leading bytes
  // of BOM / whitespace that some producers emit).
  const head = buffer.subarray(0, 1024).toString("latin1");
  const sig = head.indexOf("%PDF-");
  if (sig === -1 || sig > 8) {
    return {
      ok: false,
      status: 415,
      error: "That file is not a valid PDF (missing PDF signature).",
      code: "not_a_pdf",
    };
  }

  // Scan the raw bytes for encryption + active-content markers. PDF keywords
  // are ASCII tokens, so a latin1 scan of the whole buffer reliably finds them.
  const body = buffer.toString("latin1");
  if (/\/Encrypt\b/.test(body)) {
    return {
      ok: false,
      status: 422,
      error: "Encrypted/password-protected PDFs can't be processed. Please upload an unlocked PDF.",
      code: "pdf_encrypted",
    };
  }
  if (/\/JavaScript\b|\/JS\b|\/Launch\b|\/EmbeddedFile\b|\/OpenAction\b/.test(body)) {
    return {
      ok: false,
      status: 422,
      error: "This PDF contains active content (scripts or embedded files) and was rejected.",
      code: "pdf_active_content",
    };
  }

  return { ok: true };
}

/** Shared by the sibling iep-documents routes (WS7) — exported, same behavior. */
export async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

export async function loadLearner(db: any, learnerId: string) {
  if (typeof learnerId !== "string") return null;
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  return learner ?? null;
}

// IEP data is FERPA/IDEA-protected. Allow read/write only by the learner's
// parent of record, accepted teachers/therapists for that learner, district
// admins / SPED leads in the learner's tenant, or platform admin.
// Exported for the sibling iep-documents routes (WS7) — same policy, one copy.
export async function checkIepAccess(db: any, user: any, learner: any): Promise<boolean> {
  if (!user || !learner) return false;
  if (user.role === "PLATFORM_ADMIN") return true;
  if (user.role === "PARENT") return learner.parentId === user.sub;
  if (user.role === "LEARNER") return learner.userId === user.sub;
  if (user.tenantId && user.tenantId === learner.tenantId) {
    if (user.role === "DISTRICT_ADMIN" || user.role === "SPED_LEAD") return true;
    if (user.role === "TEACHER") {
      const rows = await db
        .select({ id: learnerTeachers.id })
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.tenantId, learner.tenantId),
            eq(learnerTeachers.learnerId, learner.id),
            eq(learnerTeachers.teacherUserId, user.sub),
            eq(learnerTeachers.status, "ACCEPTED"),
          ),
        )
        .limit(1);
      // Retain the IEP-specific accepted-link requirement. A stale roster
      // entry cannot override an expired, suspended or revoked grant.
      if (!rows.length) return false;
      return (await resolveTeacherLink(db, user, learner.id)).allow;
    }
    if (user.role === "THERAPIST") {
      const rows = await db
        .select({ id: learnerTherapists.id })
        .from(learnerTherapists)
        .where(
          and(
            eq(learnerTherapists.learnerId, learner.id),
            eq(learnerTherapists.therapistUserId, user.sub),
            eq(learnerTherapists.status, "ACCEPTED"),
          ),
        )
        .limit(1);
      return rows.length > 0;
    }
  }
  return false;
}

export async function registerIepRoutes(app: FastifyInstance) {
  // ==========================================================================
  // LEGACY WRITE-PATH SUNSET: the unreviewed ingestion endpoints are retired.
  // They persisted caller-supplied/LLM-parsed IEP content with no human
  // review and wrote learners.functioningLevel from it. Those write blocks
  // are DELETED (not just unreachable) — no code path in this service may
  // derive functioning level from parsed document content. Use the hardened
  // review pipeline: POST /api/iep/documents (routes/iep-documents.ts).
  // The stubs still authenticate (a retired surface is not an anonymous
  // one) and each refusal is audited — traffic here means a stale client.
  // ==========================================================================
  const recordLegacyIngestionRefusalEvent = async (req: any, reply: any) => {
    const db = (app as any).db;
    const body = (req.body ?? {}) as Record<string, unknown>;
    await emitAssessmentAudit({
      db,
      request: req,
      eventType: "LEGACY_IEP_INGESTION_REFUSED",
      tenantId: (req.user?.tenantId as string | undefined) ?? null,
      learnerId: typeof body.learnerId === "string" ? body.learnerId : "",
      resourceType: "iep_legacy_ingestion",
      details: { path: req.url },
    });
    return reply.status(410).send({
      error: "gone",
      message:
        "The unreviewed IEP ingestion API is retired. Upload the document to the reviewed pipeline instead: POST /api/iep/documents (multipart), then review and finalize the ingestion.",
      replacement: "/api/iep/documents",
    });
  };

  app.post(
    "/api/iep/upload",
    { schema: { tags: ["IEP"], deprecated: true }, preHandler: authenticate },
    async (req, reply) => recordLegacyIngestionRefusalEvent(req, reply),
  );

  app.post(
    "/api/iep/parse",
    { schema: { tags: ["IEP"], deprecated: true }, preHandler: authenticate },
    async (req, reply) => recordLegacyIngestionRefusalEvent(req, reply),
  );

  app.get(
    "/api/iep/learner/:learnerId",
    {
      schema: { tags: ["IEP"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as any;
      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await checkIepAccess(db, user, learner))) {
        return reply.status(403).send({ error: "Access denied" });
      }

      const profiles = await db
        .select()
        .from(iepProfiles)
        .where(eq(iepProfiles.learnerId, learner.id));
      const goals = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learner.id));
      const documents = await db
        .select()
        .from(iepDocuments)
        .where(eq(iepDocuments.learnerId, learner.id));

      return { profiles, goals, documents };
    },
  );

  /**
   * IEP packet generation (§9.3 Greenfield 6–8w).
   *
   * GET /api/iep/learner/:learnerId/packet[?format=md|html|json]
   *
   * Loads the learner, the most recent IEP profile, and all goals for the
   * learner; assembles them into a 7-section IEP packet via the pure
   * `buildIepPacket` builder; and returns the requested format.
   *
   * `format=json` is the default — it returns `{ markdown, html, sections }`
   * so the admin UI can render either side-by-side. `format=md` returns
   * raw markdown with `Content-Type: text/markdown`. `format=html` returns
   * a standalone html document for printing / PDF export.
   */
  app.get(
    "/api/iep/learner/:learnerId/packet",
    {
      schema: {
        tags: ["IEP"],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: "object",
          properties: {
            format: { type: "string", enum: ["json", "md", "html"], default: "json" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const { format = "json" } = (req.query as { format?: "json" | "md" | "html" }) ?? {};

      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await checkIepAccess(db, user, learner))) {
        return reply.status(403).send({ error: "Access denied" });
      }

      const profilesRows = await db
        .select()
        .from(iepProfiles)
        .where(eq(iepProfiles.learnerId, learnerId));
      // Use the most recent profile.
      const profile =
        profilesRows.sort((a: any, b: any) =>
          String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
        )[0] ?? {};

      const goals = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learnerId));

      const [fl] = await db
        .select()
        .from(learnerFunctioningLevels)
        .where(eq(learnerFunctioningLevels.learnerId, learnerId));

      const { buildIepPacket } = await import("../services/iep-packet.js");
      const packet = buildIepPacket({
        learner: {
          id: learner.id,
          fullName:
            (learner as any).fullName ??
            (`${(learner as any).firstName ?? ""} ${(learner as any).lastName ?? ""}`.trim() ||
              learner.id),
          dateOfBirth: (learner as any).dateOfBirth ?? undefined,
          gradeBand: (learner as any).gradeBand ?? undefined,
          studentId: (learner as any).studentId ?? undefined,
          schoolName: (learner as any).schoolName ?? undefined,
          functioningLevel: fl ? (fl as any).level : undefined,
        },
        profile: {
          presentLevels: (profile as any).presentLevels ?? undefined,
          accommodations: (profile as any).accommodations ?? undefined,
          modifications: (profile as any).modifications ?? undefined,
          assessmentAccommodations: (profile as any).assessmentAccommodations ?? undefined,
          services: (profile as any).services ?? undefined,
          participation: (profile as any).participation ?? undefined,
          effectiveAt: (profile as any).effectiveAt ?? undefined,
          nextReviewAt: (profile as any).nextReviewAt ?? undefined,
        },
        goals: goals.map((g: any) => ({
          id: String(g.id),
          statement: g.statement ?? g.text ?? "",
          alignment: g.alignment ?? g.skillId ?? undefined,
          benchmarks: g.benchmarks ?? undefined,
          progressNote: g.progressNote ?? undefined,
          domain: g.domain ?? undefined,
        })),
        meta: {
          preparedAt: new Date().toISOString(),
        },
      });

      if (format === "md") {
        reply.type("text/markdown; charset=utf-8");
        return packet.markdown;
      }
      if (format === "html") {
        reply.type("text/html; charset=utf-8");
        return packet.html;
      }
      return { learnerId, packet };
    },
  );


  // PDF intake is retired with the other write endpoints — same typed 410.
  // The reviewed pipeline accepts the identical multipart shape (file +
  // learnerId + fileName) at POST /api/iep/documents.
  app.post(
    "/api/iep/upload-pdf",
    { schema: { tags: ["IEP"], deprecated: true, consumes: ["multipart/form-data"] }, preHandler: authenticate },
    async (req, reply) => recordLegacyIngestionRefusalEvent(req, reply),
  );
}
