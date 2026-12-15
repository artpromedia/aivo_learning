/**
 * DV2-2-3 (Condition 2): Verify tutor-svc readers apply confirmed supports when
 * lookupGoverningProfile returns `none_on_file` (no adaptive profile row written).
 *
 * Covers:
 *  - services/tutor-svc/src/lib/instructional-context.ts (`resolveGovernedInstructionalContext`)
 *  - services/tutor-svc/src/routes/kLessons.ts (K-lesson support profile from `none_on_file` lookup)
 *  - services/tutor-svc/src/routes/agentSession.ts (fallback requiredAccommodations from `none_on_file` lookup)
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveGovernedInstructionalContext } from "../src/lib/instructional-context.js";

function fakeDbWithConfirmedSupports(supports: Array<{ supportToken: string; source: "parent" }>) {
  const tenantId = randomUUID();
  const learnerId = randomUUID();
  const fake: any = {
    select() {
      return {
        from() {
          const c: any = {
            where: () => c,
            orderBy: () => c,
            limit: () => Promise.resolve([]),
            then: (res: any, rej: any) => Promise.resolve([]).then(res, rej),
          };
          return c;
        },
      };
    },
    execute: async () => ({
      rows: supports.map((s) => ({
        supportToken: s.supportToken,
        source: s.source,
        planId: null,
        accommodationText: "Parent confirmed support",
      })),
    }),
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(fake),
  };
  return { db: fake, tenantId, learnerId };
}

test("DV2-2-3 reader 3 (instructional-context.ts): resolveGovernedInstructionalContext carries confirmed supports for none_on_file", async () => {
  const { db, tenantId, learnerId } = fakeDbWithConfirmedSupports([
    { supportToken: "read_aloud", source: "parent" },
    { supportToken: "extended_time", source: "parent" },
  ]);
  const res = await resolveGovernedInstructionalContext(db, {
    tenantId,
    learnerId,
    subject: "math",
    brainFetch: async () => ({ state: "usable", context: {} }) as any,
  });
  assert.equal(res.status, "governed");
  if (res.status === "governed") {
    assert.equal(res.profileStatus, "none_on_file");
    assert.deepEqual(res.requiredAccommodations, ["extended_time", "read_aloud"]);
  }
});

test("DV2-2-3 readers 4 & 5 (kLessons.ts & agentSession.ts): never gate requiredAccommodations on status === 'approved'", () => {
  const kLessonsSrc = readFileSync(fileURLToPath(new URL("../src/routes/kLessons.ts", import.meta.url)), "utf8");
  const agentSessionSrc = readFileSync(fileURLToPath(new URL("../src/routes/agentSession.ts", import.meta.url)), "utf8");

  assert.doesNotMatch(
    kLessonsSrc,
    /governingLookup\.status === "approved" \? governingLookup\.requiredAccommodations : \[\]/,
    "kLessons.ts resolveKBand must pass requiredAccommodations for none_on_file too",
  );
  assert.doesNotMatch(
    kLessonsSrc,
    /kSupportProfile\(lookup\.status === "approved" \? lookup\.requiredAccommodations : \[\]\)/,
    "kLessons.ts /steps must pass requiredAccommodations for none_on_file too",
  );
  assert.doesNotMatch(
    agentSessionSrc,
    /governLookup\.status === "approved" \? \[\.\.\.governLookup\.requiredAccommodations\] : \[\]/,
    "agentSession.ts fallback must pass requiredAccommodations for none_on_file too",
  );
});
