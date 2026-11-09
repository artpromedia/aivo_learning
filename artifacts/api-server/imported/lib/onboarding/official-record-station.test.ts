/**
 * Official-record station display logic — honesty rules:
 *   • typed upload rejections map to per-code copy; unknown codes keep the
 *     SERVER's message (never invented copy);
 *   • non-reviewable extraction states carry the server's extractionMessage
 *     VERBATIM plus the machine status;
 *   • the projection's importedOfficialRecord drives the on-file state.
 */
import { describe, it, expect } from "vitest";
import type { Result } from "@/lib/contracts/types";
import type { IepDocumentUploadResult } from "@/lib/api";
import {
  UPLOAD_REJECTION_KEYS,
  classifyUploadOutcome,
  officialRecordStationUrl,
  stationStateFromProjection,
} from "./official-record-station";

const doc = (extractionStatus: string): IepDocumentUploadResult["document"] => ({
  id: "d1",
  fileName: "iep.pdf",
  mimeType: "application/pdf",
  sizeBytes: 10,
  sha256: "x",
  scanStatus: "clean",
  extractionStatus,
  retentionMode: "transient_delete",
});

const success = (data: IepDocumentUploadResult): Result<IepDocumentUploadResult> => ({
  status: "success",
  data,
});

const failure = (code: string, message?: string): Result<IepDocumentUploadResult> => ({
  status: "error",
  error: { code, message: message ?? "", ref: "AIVO-TEST" },
});

describe("classifyUploadOutcome", () => {
  it("is null for a review-ready upload (ingestion present)", () => {
    const ing = { id: "i1" } as unknown as NonNullable<IepDocumentUploadResult["ingestion"]>;
    expect(classifyUploadOutcome(success({ document: doc("complete"), ingestion: ing }))).toBeNull();
  });

  it("surfaces non-reviewable extraction states with the server message VERBATIM", () => {
    const message = "No readable text was found in this document. Paste the text instead.";
    for (const status of ["no_text", "ocr_required", "unavailable"]) {
      const outcome = classifyUploadOutcome(
        success({ document: doc(status), ingestion: null, extractionMessage: message }),
      );
      expect(outcome).toEqual({ kind: "not_reviewable", extractionStatus: status, message });
    }
  });

  it("keeps a missing extractionMessage as null — the UI falls back, never invents", () => {
    const outcome = classifyUploadOutcome(success({ document: doc("no_text"), ingestion: null }));
    expect(outcome).toEqual({ kind: "not_reviewable", extractionStatus: "no_text", message: null });
  });

  it("maps every known typed rejection code to a copy leaf", () => {
    for (const [code, leaf] of Object.entries(UPLOAD_REJECTION_KEYS)) {
      const outcome = classifyUploadOutcome(failure(code, "server says no"));
      expect(outcome).toEqual({
        kind: "rejected",
        code,
        copyKey: leaf,
        serverMessage: "server says no",
      });
    }
    // The full 415/422 vocabulary from the service is covered.
    for (const code of [
      "MAGIC_MISMATCH",
      "MIME_MISMATCH",
      "UNSUPPORTED_TYPE",
      "PDF_ENCRYPTED",
      "PDF_ACTIVE_CONTENT",
      "FILE_TOO_LARGE",
      "EMPTY_FILE",
      "AV_INFECTED",
      "AV_UNAVAILABLE",
    ]) {
      expect(UPLOAD_REJECTION_KEYS[code]).toBeTruthy();
    }
  });

  it("keeps the server's message for unknown machine codes instead of inventing copy", () => {
    const outcome = classifyUploadOutcome(failure("SOME_FUTURE_CODE", "A brand-new refusal."));
    expect(outcome).toEqual({
      kind: "rejected",
      code: "SOME_FUTURE_CODE",
      copyKey: null,
      serverMessage: "A brand-new refusal.",
    });
  });

  it("classifies auth failures as denied", () => {
    expect(classifyUploadOutcome(failure("FORBIDDEN"))).toEqual({ kind: "denied" });
    expect(classifyUploadOutcome(failure("UNAUTHENTICATED"))).toEqual({ kind: "denied" });
  });

  it("falls back to a generic error carrying the server message", () => {
    expect(classifyUploadOutcome(failure("weird code!", "boom"))).toEqual({
      kind: "error",
      serverMessage: "boom",
    });
  });
});

describe("stationStateFromProjection", () => {
  const projected = (status: "none" | "in_review" | "reviewed", reviewedEvidenceCount = 0) => ({
    importedOfficialRecord: { status, reviewedEvidenceCount },
  });

  it("reports on-file with the reviewed evidence count", () => {
    expect(stationStateFromProjection(projected("reviewed", 4))).toEqual({
      kind: "on_file",
      reviewedEvidenceCount: 4,
    });
  });

  it("reports in-review and none honestly", () => {
    expect(stationStateFromProjection(projected("in_review"))).toEqual({ kind: "in_review" });
    expect(stationStateFromProjection(projected("none"))).toEqual({ kind: "none" });
    expect(stationStateFromProjection(null)).toEqual({ kind: "none" });
    expect(stationStateFromProjection(undefined)).toEqual({ kind: "none" });
  });
});

describe("officialRecordStationUrl", () => {
  it("carries the learner and name, encoded", () => {
    expect(officialRecordStationUrl("l 1", "Sam K")).toBe(
      "/onboarding/official-record?learnerId=l%201&name=Sam%20K",
    );
  });
});
