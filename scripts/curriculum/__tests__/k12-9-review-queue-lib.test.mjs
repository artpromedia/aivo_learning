import test from "node:test";
import assert from "node:assert/strict";
import {
  ownerAttestationOf,
  reviewCountsOf,
  reviewFieldsOf,
} from "../k12-9-review-queue-lib.mjs";

const pack = (releaseNotes) => ({ review: { releaseNotes } });

test("a pack whose notes carry the owner attestation is owner_attested, with the date and no named reviewer", () => {
  const fields = reviewFieldsOf(
    pack(
      "Human review of record: recorded as the owner attestation owner-attested:2026-11-20. No reviewer is named.",
    ),
  );
  assert.deepEqual(fields, {
    status: "owner_attested",
    attestation: "owner-attested:2026-11-20",
    attestedOn: "2026-11-20",
    namedReviewers: [],
  });
});

test("a pack with no attestation, or with an impossible date, stays pending_human_review", () => {
  for (const notes of [
    "Sealed code attestation only, pending independent review.",
    "owner-attested:2026-02-31",
    "owner-directed:2026-11-20",
    "",
  ]) {
    assert.deepEqual(
      reviewFieldsOf(pack(notes)),
      {
        status: "pending_human_review",
        attestation: null,
        attestedOn: null,
        namedReviewers: [],
      },
      notes,
    );
  }
  assert.equal(ownerAttestationOf(undefined), null);
});

test("the latest valid attestation wins, and the summary counts each status and no reviewer records", () => {
  assert.equal(
    ownerAttestationOf(
      pack("owner-attested:2026-11-16 then owner-attested:2026-11-20"),
    ),
    "owner-attested:2026-11-20",
  );
  const records = [
    reviewFieldsOf(pack("owner-attested:2026-11-20")),
    reviewFieldsOf(pack("owner-attested:2026-11-20")),
    reviewFieldsOf(pack("pending")),
  ];
  assert.deepEqual(reviewCountsOf(records), {
    pendingHumanReviewCount: 1,
    ownerAttestedCount: 2,
    namedReviewerRecordCount: 0,
  });
});
