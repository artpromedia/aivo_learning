import { createHash } from "node:crypto";
import { withDocumentWrite, DocumentWriteFenced } from "../lib/document-write-fence.js";
import { deleteIepDocumentDurably } from "../jobs/iep-document-retention.js";
import { FastifyInstance } from "fastify";
import { and, asc, eq, isNull } from "drizzle-orm";
import { iepSourceDocuments, iepIngestions, iepIngestionItems } from "@aivo/db";
import { authenticate, loadLearner, checkIepAccess, assertPdfSafety } from "./iep.js";
import { scanUploadOrReject } from "../lib/av-scan.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  newIepDocumentKey,
  putIepDocumentObject,
  readIepDocumentObject,
} from "../lib/iep-document-storage.js";
import { ocrExtractText } from "../lib/ocr-client.js";
import {
  extractIep,
  overallConfidence,
  INGESTION_TYPE_LABEL,
  type IngestionItemKind,
  type Smart,
} from "../lib/iep-extract.js";
import { materializeOfficialEvidence } from "../services/official-evidence-materializer.js";
import { recomputeReadiness } from "../services/baseline-readiness.js";
import { assessmentRouteLog } from "../lib/route-log.js";

/**
 * Canonical IEP source-document pipeline (WS7). Replaces the retired web
 * base64-in-JSON ingestion path with the hardened primitives this service
 * already owns:
 *
 *   upload (multipart) → validate (ext+MIME+magic, PDF structural safety)
 *   → MANDATORY malware scan (fail-closed in prod/staging: unavailable ⇒ 503
 *   av_unavailable, upload HELD — never stored, never skipped; infected ⇒ 422
 *   + audit, never stored) → object storage (server-generated keys, SSE)
 *   → deterministic text extraction (pdf-parse / utf8 / hardened OCR contract)
 *   → ingestion review rows (accept / edit / reject — human-in-the-loop)
 *   → finalize marks the review done AND materializes every reviewed item as
 *   canonical official-record assessment_evidence (see
 *   services/official-evidence-materializer.ts — idempotent, append-only,
 *   rejected decisions persisted as review history) plus one bundle snapshot
 *   pinning the non-rejected set. The draft IEP profile itself stays
 *   WEB-LOCAL: apps/web's finalize route persists the accepted items into its
 *   own draft tables exactly as before (design choice documented there —
 *   assessment-svc returns the accepted payload and records the resulting
 *   draftProfileId as an informational pointer).
 *
 * extraction_status vocabulary (client-visible): "complete" (review-ready
 * text), "no_text" (stored, nothing extractable — paste text), "ocr_required"
 * (image/scan with no text layer and no OCR provider configured),
 * "unavailable" (OCR provider down — retry later), "skipped" (legacy rows /
 * never attempted). Encrypted and active-content PDFs are 422 REJECTIONS
 * before storage (assertPdfSafety), so they never appear as extraction
 * states.
 *
 * Every route: preHandler authenticate + checkIepAccess; every byte-touching
 * action audited via emitAssessmentAudit. NO source bytes and NO extracted
 * text ever reach logs or audit details. Document-id routes answer 404 (not
 * 403) on access denial so cross-tenant ids don't disclose existence.
 * Learners themselves can read review state but never upload/decide/finalize
 * (matching the retired web route's iep:write gating).
 */

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_TEXT_CHARS = 200_000;

// ── validation (mirrors apps/help-center/src/lib/attachments/validate.ts) ────

/** ext → acceptable declared MIME types (empty/octet-stream tolerated — magic is the gate). */
const ALLOWED: Record<string, string[]> = {
  pdf: ["application/pdf", "application/x-pdf"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  webp: ["image/webp"],
  txt: ["text/plain"],
};

const MAGIC: Record<string, Buffer[]> = {
  pdf: [Buffer.from("%PDF")],
  jpg: [Buffer.from([0xff, 0xd8, 0xff])],
  jpeg: [Buffer.from([0xff, 0xd8, 0xff])],
  png: [Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  webp: [Buffer.from("RIFF")],
};

export function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^\w.\- ]+/g, "_").slice(0, 160).trim();
  return cleaned || "document";
}

export type UploadValidation =
  | { ok: true; ext: string }
  | { ok: false; status: number; error: string; code: string };

/** Extension + declared-MIME + magic-byte agreement for pdf/jpg/jpeg/png/webp/txt. */
export function validateIepUpload(name: string, contentType: string, body: Buffer): UploadValidation {
  if (body.length === 0) {
    return { ok: false, status: 400, error: "Empty file.", code: "empty_file" };
  }
  if (body.length > MAX_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: "File must be at most 10 MB.", code: "file_too_large" };
  }
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const mimes = ALLOWED[ext];
  if (!mimes) {
    return {
      ok: false,
      status: 415,
      error: "Unsupported file type. Use PDF, JPG, PNG, WEBP, or TXT.",
      code: "unsupported_type",
    };
  }
  const declared = (contentType || "").toLowerCase().split(";")[0].trim();
  if (declared && declared !== "application/octet-stream" && !mimes.includes(declared)) {
    return {
      ok: false,
      status: 415,
      error: "The file's declared type doesn't match its extension.",
      code: "mime_mismatch",
    };
  }
  if (ext === "txt") {
    // Text files have no signature: reject NUL bytes in the first 8 KB (a
    // binary payload renamed .txt).
    if (body.subarray(0, 8192).includes(0)) {
      return {
        ok: false,
        status: 415,
        error: "This file's contents don't match its type.",
        code: "magic_mismatch",
      };
    }
  } else {
    const sigs = MAGIC[ext] ?? [];
    if (!sigs.some((sig) => body.subarray(0, sig.length).equals(sig))) {
      return {
        ok: false,
        status: 415,
        error: "This file's contents don't match its type.",
        code: "magic_mismatch",
      };
    }
  }
  return { ok: true, ext };
}

// ── contract shape (matches the web review UI's IepIngestion type) ───────────

/** A conditional finalize must see exactly the decisions and text the web
 * draft preflight validated, regardless of the order returned by Postgres. */
function reviewToken(items: any[]): string {
  const fields = items.map((item) => [item.id, item.kind, item.decision,
    item.decision === "amended" && item.editedText ? item.editedText : item.text]);
  fields.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return createHash("sha256").update(JSON.stringify(fields)).digest("hex");
}

function toIngestionContract(
  ing: any,
  items: any[],
  learnerName: string,
  sourceText: string,
): Record<string, unknown> {
  const itemsOut = items.map((it) => ({
    id: it.id,
    kind: it.kind as IngestionItemKind,
    type: INGESTION_TYPE_LABEL[it.kind as IngestionItemKind] ?? it.kind,
    text: it.decision === "amended" && it.editedText ? it.editedText : it.text,
    confidence: it.confidence,
    smart: it.smart as Smart,
    flag: it.flag,
    decision: it.decision,
    sourceStart: it.sourceStart,
    sourceEnd: it.sourceEnd,
  }));
  const accepted = itemsOut.filter((i) => i.decision === "accepted" || i.decision === "amended").length;
  const rejected = itemsOut.filter((i) => i.decision === "rejected").length;
  return {
    id: ing.id,
    learnerId: ing.learnerId,
    learnerName,
    fileName: ing.sourceFileName,
    status: ing.status,
    sourceText,
    reviewToken: reviewToken(items),
    items: itemsOut,
    counts: { accepted, pending: itemsOut.length - accepted - rejected, rejected },
    draftProfileId: ing.draftProfileId || undefined,
  };
}

const DECISIONS = new Set(["accepted", "amended", "rejected", "pending"]);
/** Task-vocabulary aliases (accept|edit|reject) map onto the web literals. */
const DECISION_ALIAS: Record<string, string> = { accept: "accepted", edit: "amended", reject: "rejected" };

/**
 * What an upload is for. `iep_import` (the default) is the document-import
 * pipeline: scan, store, extract, propose review items. A
 * `family_request_attachment` is supporting evidence a family member sends
 * with a request to the IEP team: the SAME validation, mandatory malware scan
 * and store, then nothing else — no extraction, no ingestion. iep-svc accepts
 * a reference to it on a family request only when it is scan-clean, was
 * uploaded for this purpose, and by the person sending the request.
 */
const UPLOAD_PURPOSES = new Set(["iep_import", "family_request_attachment", "private_family_import"]);
/** Kept until deleted by a person; the retention job has no clock for it. */
const RECORD_ATTACHMENT_RETENTION = "record_attachment";

/** Deletion is a parent/admin action; care-team viewers never destroy records. */
const DELETE_ROLES = new Set(["PARENT", "PLATFORM_ADMIN", "DISTRICT_ADMIN", "SPED_LEAD"]);

async function loadDocument(db: any, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [doc] = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, id)).limit(1);
  return doc ?? null;
}

// Every review writer locks the ingestion first, then reads the current
// claims. A finalizer must never publish decisions from a pre-lock snapshot.
async function lockReview(tx: any, id: string, user: any) {
  const [ing] = await tx.select().from(iepIngestions).where(eq(iepIngestions.id, id)).for("update");
  if (!ing || user.role === "LEARNER") return null;
  const learner = await loadLearner(tx, ing.learnerId);
  if (!learner || !(await checkIepAccess(tx, user, learner))) return null;
  const source = await loadDocument(tx, ing.sourceDocumentId);
  if (!source || (source.privateFamily && source.uploadedBy !== user.sub)) return null;
  return { ing, learner, source };
}

export async function registerIepDocumentRoutes(app: FastifyInstance) {
  // ── POST /api/iep/documents — multipart upload → scan → store → extract ────
  app.post(
    "/api/iep/documents",
    {
      schema: {
        tags: ["IEP"],
        security: [{ bearerAuth: [] }],
        consumes: ["multipart/form-data"],
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;

      if (!(req as any).isMultipart || !(req as any).isMultipart()) {
        return reply.status(400).send({ error: "Expected multipart/form-data." });
      }

      let learnerId: string | undefined;
      let fileNameOverride: string | undefined;
      let retentionMode = "transient_delete";
      let purpose = "iep_import";
      let pastedText: string | undefined;
      let fileName: string | undefined;
      let fileBuffer: Buffer | undefined;
      let fileMimetype: string | undefined;

      try {
        for await (const part of (req as any).parts()) {
          if (part.type === "file") {
            fileName = part.filename;
            fileMimetype = part.mimetype;
            try {
              fileBuffer = await part.toBuffer();
            } catch (err: any) {
              if (err?.code === "FST_REQ_FILE_TOO_LARGE" || err?.code === "FST_FILES_LIMIT") {
                return reply.status(413).send({ error: "File must be at most 10 MB.", code: "file_too_large" });
              }
              return reply.status(400).send({ error: "Could not read upload." });
            }
          } else if (part.fieldname === "learnerId") {
            learnerId = String(part.value);
          } else if (part.fieldname === "fileName") {
            fileNameOverride = String(part.value);
          } else if (part.fieldname === "retentionMode") {
            retentionMode = String(part.value);
          } else if (part.fieldname === "purpose") {
            purpose = String(part.value);
          } else if (part.fieldname === "text") {
            pastedText = String(part.value);
          }
        }
      } catch {
        return reply.status(400).send({ error: "Could not read upload." });
      }

      if (!learnerId) return reply.status(400).send({ error: "Missing learnerId field." });
      if (!UPLOAD_PURPOSES.has(purpose)) {
        return reply.status(400).send({ error: "Unknown IEP upload purpose.", code: "bad_purpose" });
      }
      const privateFamily = purpose === "private_family_import";
      if (privateFamily && user.role !== "PARENT") return reply.status(403).send({ error: "Only a guardian can create a private family import." });
      const isAttachment = purpose === "family_request_attachment";
      if (isAttachment) {
        // An attachment is part of the request it is sent with: it is kept
        // until a person deletes it, never purged on the import clocks. The
        // mode is set here, not by the client.
        retentionMode = RECORD_ATTACHMENT_RETENTION;
      } else if (retentionMode !== "transient_delete" && retentionMode !== "retain_30d") {
        return reply.status(400).send({ error: "retentionMode must be transient_delete or retain_30d.", code: "bad_retention_mode" });
      }

      // Pasted text rides the same pipeline as an uploaded .txt file so every
      // ingestion has ONE real stored source document.
      if (!fileBuffer && pastedText?.trim() && !isAttachment) {
        if (pastedText.length > MAX_TEXT_CHARS) {
          return reply.status(413).send({ error: "Pasted text is too long.", code: "text_too_long" });
        }
        fileBuffer = Buffer.from(pastedText, "utf8");
        fileName = fileName || "Pasted IEP.txt";
        fileMimetype = "text/plain";
      }
      if (!fileBuffer) return reply.status(400).send({ error: "No file provided." });

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await checkIepAccess(db, user, learner)) || user.role === "LEARNER") {
        // Uploading is a parent/staff action (the retired web route required
        // iep:write, which learners never held) — learner-self stays read-only.
        return reply.status(403).send({ error: "Access denied" });
      }

      const displayName = sanitizeFileName(fileNameOverride || fileName || "document");

      const validation = validateIepUpload(displayName, fileMimetype ?? "", fileBuffer);
      if (!validation.ok) {
        return reply.status(validation.status).send({ error: validation.error, code: validation.code });
      }
      if (validation.ext === "pdf") {
        const safety = assertPdfSafety(fileBuffer, fileMimetype);
        if (!safety.ok) {
          return reply.status(safety.status).send({ error: safety.error, code: safety.code });
        }
      }

      // ── MANDATORY malware scan BEFORE storing ─────────────────────────────
      // prod/staging (or IEP_AV_REQUIRED=true): unavailable ⇒ 503 HELD (never
      // stored, never skipped); infected ⇒ 422 (never stored) + audit. Dev
      // without a scanner proceeds but the row records the honest
      // pending_scan state, which keeps downloads blocked (clean-only).
      const av = await scanUploadOrReject(fileBuffer);
      if (!av.ok) {
        assessmentRouteLog.logger.warn(
          { event: "iep_document.av_reject", code: av.code, verdict: av.verdict.status, learnerId },
          "IEP document upload rejected by antivirus policy",
        );
        if (av.code === "av_infected") {
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "IEP_SOURCE_DOCUMENT_REJECTED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceId: null,
            resourceType: "iep_source_document",
            details: { fileName: displayName, sizeBytes: fileBuffer.length, code: av.code },
          });
        }
        return reply.status(av.status).send({ error: av.error, code: av.code });
      }
      const scanStatus = av.verdict.status === "clean" ? "clean" : "pending_scan";

      const storageKey = newIepDocumentKey(learner.tenantId ?? null);
      const now = new Date();
      // Commit the locator before touching the external store. A process crash
      // leaves an upload_pending row for the existing retention worker.
      let doc: any;
      try {
        doc = await withDocumentWrite(db, learner, async (tx) => {
          const [pending] = await tx.insert(iepSourceDocuments).values({
            tenantId: learner.tenantId ?? null, learnerId: learner.id,
            uploadedBy: typeof user.sub === "string" && /^[0-9a-f-]{36}$/i.test(user.sub) ? user.sub : null,
            fileName: displayName, mimeType: fileMimetype || "application/octet-stream",
            sizeBytes: fileBuffer.length, sha256: createHash("sha256").update(fileBuffer).digest("hex"), storageKey, privateFamily,
            scanStatus: "pending_scan", extractionStatus: "upload_pending", retentionMode,
            retainUntil: retentionMode === "retain_30d" ? new Date(now.getTime() + 30 * 86_400_000) : null,
          }).returning();
          return pending;
        });
        const stored = await withDocumentWrite(db, learner, async (tx) => {
          const [current] = await tx.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, doc.id)).for("update");
          if (!current || current.deletedAt) throw new DocumentWriteFenced("document_closed");
          try { await putIepDocumentObject(storageKey, fileBuffer, fileMimetype || "application/octet-stream"); }
          catch {
            await tx.update(iepSourceDocuments).set({ extractionStatus: "unavailable", deletionStatus: "retrying", deletionAttempts: 0, deletionNextRetryAt: new Date(), deletionLastError: "store_write_unconfirmed" }).where(eq(iepSourceDocuments.id, doc.id));
            return null;
          }
          const [confirmed] = await tx.update(iepSourceDocuments).set({ scanStatus, extractionStatus: "pending", scanAttempts: av.verdict.status === "skipped" ? 0 : 1, lastScanAt: av.verdict.status === "skipped" ? null : now }).where(eq(iepSourceDocuments.id, doc.id)).returning();
          return confirmed;
        });
        if (!stored) return reply.status(503).send({ error: "Document storage is unavailable right now.", code: "storage_unavailable", documentId: doc.id });
        doc = stored;
      } catch (error) {
        if (error instanceof DocumentWriteFenced) return reply.status(409).send({ error: "Document changes are closed for this request.", code: "document_write_fenced" });
        throw error;
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "IEP_SOURCE_DOCUMENT_UPLOADED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: doc.id,
        resourceType: "iep_source_document",
        details: {
          fileName: displayName,
          sizeBytes: doc.sizeBytes,
          scanStatus,
          retentionMode,
        },
      });

      // ── Extraction (data minimization: only extracted TEXT goes further) ──
      // Failure causes stay distinct (see the header vocabulary): a scan with
      // no text layer where no OCR provider is configured is "ocr_required";
      // a configured-but-down provider is "unavailable"; a document with
      // nothing extractable at all is "no_text".
      let documentText = "";
      let extractionStatus: "complete" | "skipped" | "no_text" | "ocr_required" | "unavailable" =
        "skipped";
      const ocrFailureStatus = (reason: "not_configured" | "invalid_url" | "unavailable") =>
        reason === "unavailable" ? "unavailable" : "ocr_required";
      if (isAttachment) {
        // Supporting evidence for a family request is read by people. It is
        // not an IEP to import: no text is extracted from it and no review
        // items are proposed from it.
        extractionStatus = "skipped";
      } else if (validation.ext === "txt") {
        documentText = fileBuffer.toString("utf8").replace(/\r\n/g, "\n");
        extractionStatus = documentText.trim() ? "complete" : "no_text";
      } else if (validation.ext === "pdf") {
        try {
          const pdfParseMod: any = await import("pdf-parse/lib/pdf-parse.js");
          const pdfParse = pdfParseMod.default ?? pdfParseMod;
          // The bundled pdf.js reads substreams from the view's UNDERLYING
          // ArrayBuffer, ignoring byteOffset — a pooled Buffer (any file
          // < 4 KiB) therefore parses pool garbage and every small PDF lands
          // in ocr_required. new Uint8Array(view) copies into a fresh,
          // aligned ArrayBuffer; Buffer.from would re-enter the pool.
          const parsed = await pdfParse(new Uint8Array(fileBuffer));
          documentText = String(parsed?.text ?? "").replace(/\r\n/g, "\n").trim();
        } catch {
          documentText = "";
        }
        if (documentText.length >= 50) {
          extractionStatus = "complete";
        } else {
          // Scanned PDF (no text layer) → the hardened OCR contract or an
          // honest failure state.
          const ocr = await ocrExtractText(fileBuffer, "application/pdf");
          if (ocr.ok) {
            documentText = ocr.text.replace(/\r\n/g, "\n");
            extractionStatus = "complete";
          } else {
            extractionStatus = ocrFailureStatus(ocr.reason);
          }
        }
      } else {
        // Images (mobile camera scans) go through the OCR provider (or the T0
        // test bridge for allow-listed bridge tenants when OCR_SVC_URL is absent).
        const ocr = await ocrExtractText(
          fileBuffer,
          fileMimetype || "application/octet-stream",
          fetch,
          { tenantId: learner.tenantId ?? null, learnerId: learner.id },
        );
        if (ocr.ok) {
          documentText = ocr.text.replace(/\r\n/g, "\n");
          extractionStatus = "complete";
        } else {
          extractionStatus = ocrFailureStatus(ocr.reason);
        }
      }
      if (extractionStatus === "complete" && !documentText.trim()) extractionStatus = "no_text";

      let ingestionContract: Record<string, unknown> | null = null;
      if (extractionStatus === "complete") {
        const extracted = extractIep(documentText);
        const [ing] = await db
          .insert(iepIngestions)
          .values({
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            sourceDocumentId: doc.id,
            sourceFileName: displayName,
            status: "review",
            overallConfidence: overallConfidence(extracted),
            createdBy: typeof user.sub === "string" && /^[0-9a-f-]{36}$/i.test(user.sub) ? user.sub : null,
          })
          .returning();
        if (extracted.length) {
          await db.insert(iepIngestionItems).values(
            extracted.map((e) => ({
              tenantId: learner.tenantId ?? null,
              ingestionId: ing.id,
              kind: e.kind,
              text: e.text,
              confidence: e.confidence,
              smart: e.smart ?? {},
              flag: e.flag,
              sourceStart: e.start,
              sourceEnd: e.end,
            })),
          );
        }
        const items = await db
          .select()
          .from(iepIngestionItems)
          .where(eq(iepIngestionItems.ingestionId, ing.id))
          .orderBy(asc(iepIngestionItems.createdAt));
        ingestionContract = toIngestionContract(ing, items, learner.name ?? learner.id, documentText);
      }

      await db
        .update(iepSourceDocuments)
        .set({ extractionStatus })
        .where(eq(iepSourceDocuments.id, doc.id));

      // Honest client-facing copy for the non-review outcomes (the web/mobile
      // UIs render these verbatim — the document IS stored, nothing is faked).
      const extractionMessage =
        extractionStatus === "unavailable"
          ? "The document was stored safely, but text extraction (OCR) isn't available right now — try again later, or paste the document text instead."
          : extractionStatus === "ocr_required"
            ? "The document was stored safely, but it has no readable text layer and no OCR service is set up — paste the document text to continue."
            : extractionStatus === "no_text"
              ? "The document was stored, but it contains no readable text to extract — paste the document text to continue."
              : undefined;

      return {
        document: {
          id: doc.id,
          fileName: displayName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          sha256: doc.sha256,
          scanStatus,
          extractionStatus,
          retentionMode,
          purpose,
        },
        ingestion: ingestionContract,
        ...(extractionMessage ? { extractionMessage } : {}),
      };
    },
  );

  // ── GET /api/iep/ingestions/:id — review state ─────────────────────────────
  app.get(
    "/api/iep/ingestions/:id",
    { schema: { tags: ["IEP"], security: [{ bearerAuth: [] }] }, preHandler: authenticate },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { id } = req.params as { id: string };
      if (!/^[0-9a-f-]{36}$/i.test(id)) return reply.status(404).send({ error: "Not found" });
      const [ing] = await db.select().from(iepIngestions).where(eq(iepIngestions.id, id)).limit(1);
      if (!ing) return reply.status(404).send({ error: "Not found" });
      const learner = await loadLearner(db, ing.learnerId);
      if (!learner || !(await checkIepAccess(db, user, learner))) {
        return reply.status(404).send({ error: "Not found" }); // non-disclosing
      }
      const sourceDoc = await loadDocument(db, ing.sourceDocumentId);
      const { resumeScope } = req.query as { resumeScope?: string };
      if (resumeScope !== undefined) {
        // A local pointer is only a hint. Recheck the signed-in uploader,
        // current grant, learner and source before returning any claim.
        const scope = createHash("sha256").update(JSON.stringify([
          "official-review-v1", user.tenantId, user.sub, user.role, learner.id,
        ])).digest("hex");
        if (resumeScope !== scope || !["PARENT", "TEACHER"].includes(user.role) ||
          !user.tenantId || user.tenantId !== learner.tenantId || ing.tenantId !== learner.tenantId ||
          ing.createdBy !== user.sub || ing.status !== "review" || !sourceDoc ||
          sourceDoc.tenantId !== learner.tenantId || sourceDoc.learnerId !== learner.id ||
          sourceDoc.uploadedBy !== user.sub || sourceDoc.privateFamily || sourceDoc.deletedAt ||
          sourceDoc.scanStatus !== "clean" || sourceDoc.extractionStatus !== "complete") {
          return reply.status(404).send({ error: "Not found" });
        }
        reply.header("Cache-Control", "private, no-store");
      }
      const items = await db
        .select()
        .from(iepIngestionItems)
        .where(eq(iepIngestionItems.ingestionId, ing.id))
        .orderBy(asc(iepIngestionItems.createdAt));
      if (sourceDoc?.privateFamily && sourceDoc.uploadedBy !== user.sub) return reply.status(404).send({ error: "Not found" });
      // sourceText is returned only by the upload response (the web engine
      // behaved the same) — the stored bytes never re-enter read paths here.
      return {
        ...toIngestionContract(ing, items, learner.name ?? learner.id, ""),
        // The source document's specific extraction outcome (header vocabulary).
        extractionStatus: sourceDoc?.extractionStatus ?? "unavailable",
        ...(resumeScope !== undefined ? { resumeVerified: true } : {}),
      };
    },
  );

  // ── POST /api/iep/ingestions/:id/items/:itemId/decision ────────────────────
  app.post(
    "/api/iep/ingestions/:id/items/:itemId/decision",
    {
      schema: {
        tags: ["IEP"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["decision"],
          properties: {
            decision: { type: "string" },
            editedText: { type: "string", maxLength: 20_000 },
            editedValue: { type: "string", maxLength: 20_000 },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { id, itemId } = req.params as { id: string; itemId: string };
      const body = req.body as { decision: string; editedText?: string; editedValue?: string };
      const decision = DECISION_ALIAS[body.decision] ?? body.decision;
      if (!DECISIONS.has(decision)) {
        return reply.status(400).send({ error: "decision must be accepted|amended|rejected|pending" });
      }
      if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(itemId)) {
        return reply.status(404).send({ error: "Not found" });
      }
      const result = await db.transaction(async (tx: any) => {
        const review = await lockReview(tx, id, user);
        if (!review) return null;
        const { ing, learner, source } = review;
        if (source.privateFamily && ing.status === "done") return { saved: true };

        const match = and(eq(iepIngestionItems.id, itemId), eq(iepIngestionItems.ingestionId, id));
        const [item] = await tx.select().from(iepIngestionItems).where(match).for("update");
        if (!item) return null;
        const editedText = body.editedText ?? body.editedValue;
        await tx
          .update(iepIngestionItems)
          .set({
            decision,
            editedText: decision === "amended" ? (editedText?.trim() || item.text) : item.editedText,
            decidedBy:
              decision === "pending"
                ? null
                : typeof user.sub === "string" && /^[0-9a-f-]{36}$/i.test(user.sub)
                  ? user.sub
                  : null,
            decidedAt: decision === "pending" ? null : new Date(),
          })
          .where(match);
        const items = await tx.select().from(iepIngestionItems)
          .where(eq(iepIngestionItems.ingestionId, id))
          .orderBy(asc(iepIngestionItems.createdAt));
        return { ing, learner, items };
      });
      if (!result) return reply.status(404).send({ error: "Not found" });
      if (result.saved) return reply.status(409).send({ code: "family_review_saved", error: "This private review has already been saved." });
      const { ing, learner, items } = result;

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "IEP_INGESTION_ITEM_DECIDED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: id,
        resourceType: "iep_ingestion",
        details: { itemId, decision },
      });

      return toIngestionContract(ing, items, learner.name ?? learner.id, "");
    },
  );

  // ── POST /api/iep/ingestions/:id/finalize ──────────────────────────────────
  // Marks the review done, materializes every REVIEWED item as canonical
  // official-record assessment_evidence (+ one bundle snapshot), and returns
  // the accepted payload. The DRAFT profile stays web-local: apps/web's
  // finalize route persists it and reports the resulting draftProfileId back
  // here as an informational pointer. Idempotent — a retried finalize replays
  // every materialization key and returns the same shape.
  app.post(
    "/api/iep/ingestions/:id/finalize",
    {
      schema: {
        tags: ["IEP"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          properties: { draftProfileId: { type: "string", maxLength: 64 }, expectedReview: { type: "string", pattern: "^[a-f0-9]{64}$" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { id } = req.params as { id: string };
      const body = (req.body ?? {}) as { draftProfileId?: string; expectedReview?: string };
      if (!/^[0-9a-f-]{36}$/i.test(id)) return reply.status(404).send({ error: "Not found" });
      const result = await db.transaction(async (tx: any) => {
        const review = await lockReview(tx, id, user);
        if (!review || review.source.privateFamily) return null;
        // Retention tombstones preserve the source id and digest for replay.
        const { ing, learner, source: sourceDocument } = review;
        const items = await tx.select().from(iepIngestionItems)
          .where(eq(iepIngestionItems.ingestionId, id))
          .orderBy(asc(iepIngestionItems.id))
          .for("update");
        if (body.expectedReview && body.expectedReview !== reviewToken(items)) {
          return { code: "review_changed" };
        }
        if (items.some((item: any) => !["accepted", "amended", "rejected"].includes(item.decision))) {
          return { code: "review_incomplete" };
        }
        const accepted = items.filter((i: any) => i.decision === "accepted" || i.decision === "amended");
        if (accepted.length === 0) return { code: "no_accepted_items" };

        const alreadyFinalized = ing.status === "done";
        const draftProfileId =
          ing.draftProfileId || (body.draftProfileId ? String(body.draftProfileId).slice(0, 64) : "");
        const reviewerId =
          typeof user.sub === "string" && /^[0-9a-f-]{36}$/i.test(user.sub) ? user.sub : null;
        await tx
          .update(iepIngestions)
          .set({
            status: "done",
            draftProfileId,
            completedAt: ing.completedAt ?? new Date(),
            updatedAt: new Date(),
          })
          .where(eq(iepIngestions.id, id));
        const officialEvidence = await materializeOfficialEvidence(tx, {
          ingestion: ing,
          sourceDocument,
          items,
          reviewerId,
          tenantId: learner.tenantId,
          learnerId: learner.id,
        });
        return { ing, learner, accepted, alreadyFinalized, draftProfileId, officialEvidence };
      });
      if (!result) return reply.status(404).send({ error: "Not found" });
      if (result.code === "review_changed") {
        return reply.status(409).send({ code: result.code, error: "The ingestion review changed. Reload it before creating a draft." });
      }
      if (result.code === "review_incomplete") {
        return reply.status(409).send({ code: result.code, error: "Review every item before creating a draft." });
      }
      if (result.code === "no_accepted_items") {
        return reply.status(400).send({ code: result.code, error: "Accept at least one item first." });
      }
      const { ing, learner, accepted, alreadyFinalized, draftProfileId, officialEvidence } = result;

      if (!alreadyFinalized) {
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "IEP_INGESTION_FINALIZED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceId: id,
          resourceType: "iep_ingestion",
          details: {
            acceptedCount: accepted.length,
            sourceDocumentId: ing.sourceDocumentId,
            evidenceInserted: officialEvidence.inserted,
            evidenceReplayed: officialEvidence.replayed,
            evidenceSuperseded: officialEvidence.superseded,
            evidenceRejected: officialEvidence.rejected,
            bundleSnapshotId: officialEvidence.bundleSnapshotId,
          },
        });
      }

      // New official evidence can flip an iep_document readiness requirement —
      // re-derive best-effort; the finalize itself is already committed.
      try {
        await recomputeReadiness(db, {
          learner: { id: learner.id, tenantId: learner.tenantId },
          trigger: "event_recompute",
          persist: "on_flip",
        });
      } catch (err) {
        assessmentRouteLog.logger.warn(
          { event: "iep_ingestion.readiness_recompute_failed", message: (err as Error).message },
          "readiness recompute after ingestion finalize failed",
        );
      }

      return {
        learnerId: ing.learnerId,
        alreadyFinalized,
        draftProfileId: draftProfileId || undefined,
        acceptedItems: accepted.map((i: any) => ({
          id: i.id,
          kind: i.kind,
          text: i.decision === "amended" && i.editedText ? i.editedText : i.text,
        })),
        officialEvidence,
      };
    },
  );

  // ── GET /api/iep/documents/:id/download — clean verdicts only ──────────────
  app.get(
    "/api/iep/documents/:id/download",
    { schema: { tags: ["IEP"], security: [{ bearerAuth: [] }] }, preHandler: authenticate },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { id } = req.params as { id: string };
      const doc = await loadDocument(db, id);
      if (!doc || doc.deletedAt || (doc.privateFamily && doc.uploadedBy !== user.sub)) return reply.status(404).send({ error: "Not found" });
      const learner = await loadLearner(db, doc.learnerId);
      // Cross-tenant / unauthorized ids answer the SAME 404 — no existence oracle.
      if (!learner || !(await checkIepAccess(db, user, learner))) {
        return reply.status(404).send({ error: "Not found" });
      }
      if (doc.scanStatus !== "clean") return reply.status(404).send({ error: "Not found" });

      let bytes: Buffer;
      try {
        bytes = await readIepDocumentObject(doc.storageKey);
      } catch {
        return reply.status(410).send({ error: "Gone" });
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "IEP_SOURCE_DOCUMENT_DOWNLOADED",
        tenantId: doc.tenantId ?? null,
        learnerId: doc.learnerId,
        resourceId: doc.id,
        resourceType: "iep_source_document",
        details: { fileName: doc.fileName, sizeBytes: doc.sizeBytes },
      });

      reply.header("content-type", doc.mimeType || "application/octet-stream");
      reply.header("content-length", String(bytes.length));
      reply.header("content-disposition", `attachment; filename="${doc.fileName.replace(/[^\w.\- ]+/g, "_")}"`);
      reply.header("x-content-type-options", "nosniff");
      reply.header("cache-control", "no-store, private");
      reply.header("x-checksum-sha256", doc.sha256);
      return reply.send(bytes);
    },
  );

  // ── DELETE /api/iep/documents/:id — parent/admin; respects legal hold ──────
  app.delete(
    "/api/iep/documents/:id",
    { schema: { tags: ["IEP"], security: [{ bearerAuth: [] }] }, preHandler: authenticate },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { id } = req.params as { id: string };
      const doc = await loadDocument(db, id);
      if (!doc || doc.deletedAt || (doc.privateFamily && doc.uploadedBy !== user.sub)) return reply.status(404).send({ error: "Not found" });
      const learner = await loadLearner(db, doc.learnerId);
      if (!learner || !(await checkIepAccess(db, user, learner))) {
        return reply.status(404).send({ error: "Not found" }); // non-disclosing
      }
      if (!DELETE_ROLES.has(user.role)) {
        return reply.status(403).send({ error: "Deleting an IEP source document is a parent/admin action." });
      }
      if (doc.legalHold) {
        return reply.status(409).send({ error: "This document is under a legal hold and cannot be deleted.", code: "legal_hold" });
      }

      const deletion = await deleteIepDocumentDurably(db, doc.id);
      if (deletion !== "completed") return reply.status(deletion === "retrying" ? 202 : 409).send({ deleted: false, status: deletion, code: `document_deletion_${deletion}` });

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "IEP_SOURCE_DOCUMENT_DELETED",
        tenantId: doc.tenantId ?? null,
        learnerId: doc.learnerId,
        resourceId: doc.id,
        resourceType: "iep_source_document",
        details: { fileName: doc.fileName },
      });

      return { deleted: true };
    },
  );
}
