/**
 * Shared review-status logic for the four K12-9 wave review queues
 * (`docs/curriculum/k12-9/wave{1..4}-review-queue.json`).
 *
 * A record's status is computed from the pack it describes, never declared
 * here: the pack's release notes either carry the owner's dated attestation in
 * the one owner form `attestation-rule.mjs` accepts, or the pack is still
 * pending human review. This file names no reviewer and records no approval;
 * `namedReviewerRecordCount` counts reviewer records stored in the repository,
 * which stays 0 until a person supplies them.
 */
import { parseAttestation } from "./attestation-rule.mjs";

const OWNER_TOKEN_RE = /owner-attested:\d{4}-\d{2}-\d{2}/g;

/** The latest valid owner attestation in the pack's release notes, or null. */
export function ownerAttestationOf(pack) {
  const notes = String(pack?.review?.releaseNotes ?? "");
  const valid = [...notes.matchAll(OWNER_TOKEN_RE)]
    .map((m) => m[0])
    .filter((token) => parseAttestation(token)?.form === "owner")
    .sort();
  return valid.length ? valid[valid.length - 1] : null;
}

/** The review fields of one queue record. */
export function reviewFieldsOf(pack) {
  const attestation = ownerAttestationOf(pack);
  return attestation
    ? {
        status: "owner_attested",
        attestation,
        attestedOn: attestation.slice("owner-attested:".length),
        namedReviewers: [],
      }
    : {
        status: "pending_human_review",
        attestation: null,
        attestedOn: null,
        namedReviewers: [],
      };
}

/** The review counts of a queue's summary block. */
export function reviewCountsOf(records) {
  return {
    pendingHumanReviewCount: records.filter(
      (r) => r.status === "pending_human_review",
    ).length,
    ownerAttestedCount: records.filter((r) => r.status === "owner_attested")
      .length,
    namedReviewerRecordCount: records.reduce(
      (a, r) => a + r.namedReviewers.length,
      0,
    ),
  };
}

/** One line for the generator's console output. */
export function reviewCountsLine(queue) {
  const s = queue.summary;
  return `${s.packCount} records: ${s.ownerAttestedCount} owner_attested, ${s.pendingHumanReviewCount} pending_human_review, ${s.namedReviewerRecordCount} named reviewer records`;
}
