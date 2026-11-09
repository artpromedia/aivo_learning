/**
 * A07 (Child-Profile Adaptive Teaching pack): an approved-profile read
 * failure is NOT "no approved profile". The lookup keeps four outcomes
 * apart — approved / none_on_file / authority_withdrawn /
 * temporarily_unavailable — retries a transient failure once, and never
 * revives withdrawn authority as a last-known-good profile.
 *
 * Pure unit test over a scripted fake db (the failure modes are exactly
 * what a healthy real database cannot produce on demand).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { consents, learnerAdaptiveProfiles } from "@aivo/db";
import { lookupGoverningProfile, requiredAccommodationsOf } from "../src/services/governing-profile-lookup.js";

type Script = { revision?: unknown | Error; consent?: unknown | Error };

function fakeDb(scripts: Script[]) {
  // Each lookup attempt starts with the revision read; the consent read of
  // the same attempt uses the same script entry.
  let attempt = -1;
  const scriptFor = () => scripts[Math.min(Math.max(attempt, 0), scripts.length - 1)]!;
  const chain = (get: () => unknown) => {
    const c: any = {
      where: () => c,
      orderBy: () => c,
      limit: () => c,
      then: (res: any, rej: any) => {
        const v = get();
        return v instanceof Error ? Promise.reject(v).then(res, rej) : Promise.resolve(v === undefined ? [] : [v]).then(res, rej);
      },
    };
    return c;
  };
  return {
    select: () => ({
      from: (table: unknown) => {
        if (table === learnerAdaptiveProfiles) {
          attempt++;
          return chain(() => scriptFor().revision);
        }
        if (table === consents) return chain(() => scriptFor().consent);
        return chain(() => undefined);
      },
    }),
  };
}

const SCOPE = { tenantId: "t1", learnerId: "l1" };
const REVISION = {
  id: "rev-7",
  profileVersion: 7,
  guardianReviewStatus: "acknowledged",
  accommodations: [
    { accommodation: "read_aloud", required: true },
    { accommodation: "extended_time", required: true },
    { accommodation: "large_text", required: false },
  ],
};

test("approved: the governing revision and its REQUIRED accommodations (never the optional ones)", async () => {
  const r = await lookupGoverningProfile(fakeDb([{ revision: REVISION }]) as never, SCOPE);
  assert.equal(r.status, "approved");
  if (r.status === "approved") assert.deepEqual(r.requiredAccommodations, ["extended_time", "read_aloud"]);
});

test("none_on_file: truthfully no approved revision", async () => {
  const r = await lookupGoverningProfile(fakeDb([{ revision: undefined }]) as never, SCOPE);
  assert.equal(r.status, "none_on_file");
});

test("a transient read failure is retried once, then reported — never treated as 'no profile'", async () => {
  const recovered = await lookupGoverningProfile(fakeDb([{ revision: new Error("ECONNRESET") }, { revision: REVISION }]) as never, SCOPE);
  assert.equal(recovered.status, "approved");
  const down = await lookupGoverningProfile(fakeDb([{ revision: new Error("ECONNRESET") }]) as never, SCOPE);
  assert.equal(down.status, "temporarily_unavailable");
  if (down.status === "temporarily_unavailable") assert.match(down.error, /ECONNRESET/);
});

test("withdrawn authority is never revived: consent withdrawn / revoked / expired, guardian changes requested", async () => {
  const withdrawn = await lookupGoverningProfile(fakeDb([{ revision: REVISION, consent: { granted: false } }]) as never, SCOPE);
  assert.deepEqual(withdrawn, { status: "authority_withdrawn", reason: "consent_withdrawn", revisionId: "rev-7" });
  const revoked = await lookupGoverningProfile(fakeDb([{ revision: REVISION, consent: { granted: true, revokedAt: new Date() } }]) as never, SCOPE);
  assert.equal(revoked.status, "authority_withdrawn");
  const expired = await lookupGoverningProfile(
    fakeDb([{ revision: REVISION, consent: { granted: true, effectiveUntil: new Date("2020-01-01") } }]) as never,
    SCOPE,
    { now: new Date("2026-10-19") },
  );
  assert.equal(expired.status, "authority_withdrawn");
  if (expired.status === "authority_withdrawn") assert.equal(expired.reason, "consent_expired");
  const changes = await lookupGoverningProfile(fakeDb([{ revision: { ...REVISION, guardianReviewStatus: "changes_requested" } }]) as never, SCOPE);
  assert.equal(changes.status, "authority_withdrawn");
  if (changes.status === "authority_withdrawn") assert.equal(changes.reason, "guardian_changes_requested");
});

test("a consent withdrawal blocks processing even with no approved revision on file", async () => {
  const r = await lookupGoverningProfile(fakeDb([{ revision: undefined, consent: { granted: false } }]) as never, SCOPE);
  assert.equal(r.status, "authority_withdrawn");
});

test("requiredAccommodationsOf ignores malformed entries", () => {
  assert.deepEqual(requiredAccommodationsOf({ accommodations: [null, { accommodation: 3, required: true }, { accommodation: "aac", required: true }] }), ["aac"]);
  assert.deepEqual(requiredAccommodationsOf(null), []);
});
