/**
 * Single-source-of-truth guard.
 *
 * `@aivo/brand` owns presentation (avatars, colours, taglines) and carries
 * the learner-facing subject registry; this package owns entitlement
 * semantics. They MUST agree on the tutor keys and the subject→tutor
 * mapping. This test fails the build if the two drift, so nobody can add a
 * subject or rewire a tutor in one place without the other.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { LEARNER_SUBJECTS, TUTORS } from "@aivo/brand";
import {
  ALL_TUTOR_KEYS,
  SUBJECT_CATALOG,
  getTutorKeyForSubject,
  isSubjectId,
  type SubjectId,
} from "../src/index.js";

test("brand and billing-entitlements expose the same 14 tutor keys", () => {
  const brandKeys = Object.keys(TUTORS).sort();
  assert.deepEqual([...ALL_TUTOR_KEYS].sort(), brandKeys);
});

test("every brand learner-subject slug exists in the entitlement catalog with the same tutor", () => {
  for (const s of LEARNER_SUBJECTS) {
    assert.ok(isSubjectId(s.slug), `brand subject "${s.slug}" missing from entitlement catalog`);
    assert.equal(
      getTutorKeyForSubject(s.slug as SubjectId),
      s.tutorKey,
      `tutor mismatch for subject "${s.slug}"`,
    );
  }
});

test("the entitlement subject catalog and brand registry cover the same slug set", () => {
  const brandSlugs = LEARNER_SUBJECTS.map((s) => s.slug).sort();
  const catalogSlugs = Object.keys(SUBJECT_CATALOG).sort();
  assert.deepEqual(catalogSlugs, brandSlugs);
});
