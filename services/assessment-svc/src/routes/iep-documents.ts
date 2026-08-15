import { FastifyInstance } from "fastify";
import { and, asc, eq, isNull } from "drizzle-orm";
import { iepSourceDocuments, iepIngestions, iepIngestionItems } from "@aivo/db";
import { authenticate, loadLearner, checkIepAccess, assertPdfSafety } from "./iep.js";
import { scanUploadOrReject } from "../lib/av-scan.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  deleteIepDocumentObject,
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
 *   → finalize marks the review done. The draft IEP profile itself stays
 *   WEB-LOCAL: apps/web's finalize route persists the accepted items into its
 *   own draft tables exactly as before (design choice documented there —
 *   assessment-svc returns the accepted payload and records the resulting
 *   draftProfileId as an informational pointer).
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
    items: itemsOut,
    counts: { accepted, pending: itemsOut.length - accepted - rejected, rejected },
    draftProfileId: ing.draftProfileId || undefined,
  };
}

const DECISIONS = new Set(["accepted", "amended", "rejected", "pending"]);
/** Task-vocabulary aliases (accept|edit|reject) map onto the web literals. */
const DECISION_ALIAS: Record<string, string> = { accept: "accepted", edit: "amended", reject: "rejected" };

/** Deletion is a parent/admin action; care-team viewers never destroy records. */
const DELETE_ROLES = new Set(["PARENT", "PLATFORM_ADMIN", "DISTRICT_ADMIN", "SPED_LEAD"]);

async function loadDocument(db: any, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [doc] = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, id)).limit(1);
  return doc ?? null;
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
          } else if (part.fieldname === "text") {
            pastedText = String(part.value);
          }
        }
      } catch {
        return reply.status(400).send({ error: "Could not read upload." });
      }

      if (!learnerId) return reply.status(400).send({ error: "Missing learnerId field." });
      if (retentionMode !== "transient_delete" && retentionMode !== "retain_30d") {
        return reply.status(400).send({ error: "retentionMode must be transient_delete or retain_30d.", code: "bad_retention_mode" });
      }

      // Pasted text rides the same pipeline as an uploaded .txt file so every
      // ingestion has ONE real stored source document.
      if (!fileBuffer && pastedText?.trim()) {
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
        req.log?.warn?.(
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
      let stored;
      try {
        stored = await putIepDocumentObject(storageKey, fileBuffer, fileMimetype || "application/octet-stream");
      } catch (err) {
        req.log?.error?.({ event: "iep_document.store_failed", message: (err as Error).message });
        return reply.status(503).send({ error: "Document storage is unavailable right now.", code: "storage_unavailable" });
      }

      const now = new Date();
      const [doc] = await db
        .insert(iepSourceDocuments)
        .values({
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          uploadedBy: typeof user.sub === "string" && /^[0-9a-f-]{36}$/i.test(user.sub) ? user.sub : null,
          fileName: displayName,
          mimeType: fileMimetype || "application/octet-stream",
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
          storageKey: stored.storageKey,
          scanStatus,
          scanAttempts: av.verdict.status === "skipped" ? 0 : 1,
          lastScanAt: av.verdict.status === "skipped" ? null : now,
          extractionStatus: "pending",
          retentionMode,
          retainUntil: retentionMode === "retain_30d" ? new Date(now.getTime() + 30 * 86_400_000) : null,
        })
        .returning();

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
          sizeBytes: stored.sizeBytes,
          scanStatus,
          retentionMode,
        },
      });

      // ── Extraction (data minimization: only extracted TEXT goes further) ──
      let documentText = "";
      let extractionStatus: "complete" | "unavailable" | "skipped" = "skipped";
      if (validation.ext === "txt") {
        documentText = fileBuffer.toString("utf8").replace(/\r\n/g, "\n");
        extractionStatus = documentText.trim() ? "complete" : "skipped";
      } else if (validation.ext === "pdf") {
        try {
          const pdfParseMod: any = await import("pdf-parse/lib/pdf-parse.js");
          const pdfParse = pdfParseMod.default ?? pdfParseMod;
          const parsed = await pdfParse(fileBuffer);
          documentText = String(parsed?.text ?? "").replace(/\r\n/g, "\n").trim();
        } catch {
          documentText = "";
        }
        if (documentText.length >= 50) {
          extractionStatus = "complete";
        } else {
          // Scanned PDF (no text layer) → the hardened OCR contract or an
          // honest "unavailable".
          const ocr = await ocrExtractText(fileBuffer, "application/pdf");
          if (ocr.ok) {
            documentText = ocr.text.replace(/\r\n/g, "\n");
            extractionStatus = "complete";
          } else {
            extractionStatus = "unavailable";
          }
        }
      } else {
        // Images (mobile camera scans) go through the OCR provider ONLY.
        const ocr = await ocrExtractText(fileBuffer, fileMimetype || "application/octet-stream");
        if (ocr.ok) {
          documentText = ocr.text.replace(/\r\n/g, "\n");
          extractionStatus = "complete";
        } else {
          extractionStatus = "unavailable";
        }
      }
      if (extractionStatus === "complete" && !documentText.trim()) extractionStatus = "skipped";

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
          : extractionStatus === "skipped"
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
      const items = await db
        .select()
        .from(iepIngestionItems)
        .where(eq(iepIngestionItems.ingestionId, ing.id))
        .orderBy(asc(iepIngestionItems.createdAt));
      // sourceText is returned only by the upload response (the web engine
      // behaved the same) — the stored bytes never re-enter read paths here.
      return toIngestionContract(ing, items, learner.name ?? learner.id, "");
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
      const [ing] = await db.select().from(iepIngestions).where(eq(iepIngestions.id, id)).limit(1);
      if (!ing) return reply.status(404).send({ error: "Not found" });
      const learner = await loadLearner(db, ing.learnerId);
      if (!learner || !(await checkIepAccess(db, user, learner)) || user.role === "LEARNER") {
        return reply.status(404).send({ error: "Not found" }); // non-disclosing
      }
      const [item] = await db
        .select()
        .from(iepIngestionItems)
        .where(and(eq(iepIngestionItems.id, itemId), eq(iepIngestionItems.ingestionId, id)))
        .limit(1);
      if (!item) return reply.status(404).send({ error: "Not found" });

      const editedText = body.editedText ?? body.editedValue;
      await db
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
        .where(eq(iepIngestionItems.id, itemId));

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

      const items = await db
        .select()
        .from(iepIngestionItems)
        .where(eq(iepIngestionItems.ingestionId, id))
        .orderBy(asc(iepIngestionItems.createdAt));
      return toIngestionContract(ing, items, learner.name ?? learner.id, "");
    },
  );

  // ── POST /api/iep/ingestions/:id/finalize ──────────────────────────────────
  // Marks the review done and returns the accepted payload. The DRAFT profile
  // stays web-local: apps/web's finalize route persists it and reports the
  // resulting draftProfileId back here as an informational pointer. Idempotent.
  app.post(
    "/api/iep/ingestions/:id/finalize",
    {
      schema: {
        tags: ["IEP"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          properties: { draftProfileId: { type: "string", maxLength: 64 } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { id } = req.params as { id: string };
      const body = (req.body ?? {}) as { draftProfileId?: string };
      if (!/^[0-9a-f-]{36}$/i.test(id)) return reply.status(404).send({ error: "Not found" });
      const [ing] = await db.select().from(iepIngestions).where(eq(iepIngestions.id, id)).limit(1);
      if (!ing) return reply.status(404).send({ error: "Not found" });
      const learner = await loadLearner(db, ing.learnerId);
      if (!learner || !(await checkIepAccess(db, user, learner)) || user.role === "LEARNER") {
        return reply.status(404).send({ error: "Not found" }); // non-disclosing
      }

      const items = await db
        .select()
        .from(iepIngestionItems)
        .where(eq(iepIngestionItems.ingestionId, id));
      const accepted = items.filter((i: any) => i.decision === "accepted" || i.decision === "amended");
      if (accepted.length === 0) {
        return reply.status(400).send({ error: "Accept at least one item first.", code: "no_accepted_items" });
      }

      const alreadyFinalized = ing.status === "done";
      const draftProfileId =
        ing.draftProfileId || (body.draftProfileId ? String(body.draftProfileId).slice(0, 64) : "");
      await db
        .update(iepIngestions)
        .set({
          status: "done",
          draftProfileId,
          completedAt: ing.completedAt ?? new Date(),
          updatedAt: new Date(),
        })
        .where(eq(iepIngestions.id, id));

      if (!alreadyFinalized) {
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "IEP_INGESTION_FINALIZED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceId: id,
          resourceType: "iep_ingestion",
          details: { acceptedCount: accepted.length, sourceDocumentId: ing.sourceDocumentId },
        });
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
      if (!doc || doc.deletedAt) return reply.status(404).send({ error: "Not found" });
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
      if (!doc || doc.deletedAt) return reply.status(404).send({ error: "Not found" });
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

      await deleteIepDocumentObject(doc.storageKey).catch(() => {});
      await db
        .update(iepSourceDocuments)
        .set({ deletedAt: new Date(), scanStatus: "deleted" })
        .where(and(eq(iepSourceDocuments.id, doc.id), isNull(iepSourceDocuments.deletedAt)));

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
