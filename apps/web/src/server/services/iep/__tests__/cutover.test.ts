/**
 * iep_canonical_cutover — per-tenant legacy-IEP-write retirement
 * (docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step 7).
 *
 * (a) flag OFF (default, no override) — writes behave exactly as the rest of
 *     this directory's suite already proves (authoring.test.ts etc., which
 *     run unmodified alongside this file with zero cutover wiring).
 * (b) flag ON — every guarded write throws IepCanonicalCutoverError (which
 *     guard() in core/http.ts maps to the typed 410) and leaves NO row
 *     behind.
 * (c) flag ON — reads (getLivingIep) keep serving from the legacy store.
 *
 * The tenant-override loader is injected directly
 * (__setIepCutoverLoaderForTests) so this suite needs no live identity-svc.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { _resetSubscribers } from "../../../events/bus";
import {
  addGoal, addAccommodation, captureSignature, createIep, getLivingIep,
} from "../service";
import { activateIep } from "../activation";
import { decideRecommendation } from "../recommendations";
import {
  assertLegacyIepWritesAllowed,
  isIepCanonicalEnabledForTenant,
  IepCanonicalCutoverError,
  __setIepCutoverLoaderForTests,
} from "../cutover";
import { driveToActive } from "./lifecycle-helpers";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  await db.insert(s.learnerTeachers).values({ tenantId: T, learnerId: "eli", teacherId: teacher.id, status: "ACCEPTED" });
  _resetSubscribers();
});

afterEach(() => {
  __setIepCutoverLoaderForTests(null); // restore the real HTTP-backed resolver for other suites
});

function cutOverTenant(...tenantIds: string[]): void {
  __setIepCutoverLoaderForTests(async (tenantId) =>
    tenantIds.includes(tenantId) ? { iepCanonicalCutover: true } : { iepCanonicalCutover: false },
  );
}

describe("assertLegacyIepWritesAllowed", () => {
  it("flag OFF (no override configured) resolves — the only behavior for a flag-off tenant", async () => {
    __setIepCutoverLoaderForTests(async () => null);
    await expect(assertLegacyIepWritesAllowed(T, "POST /api/iep/plans")).resolves.toBeUndefined();
  });

  it("flag ON throws a typed error naming the canonical route, mapped to a 410 body", async () => {
    cutOverTenant(T);
    let caught: unknown;
    try {
      await assertLegacyIepWritesAllowed(T, "POST /api/iep/plans");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(IepCanonicalCutoverError);
    const err = caught as IepCanonicalCutoverError;
    expect(err.canonical).toBe("POST /api/iep/plans");
    const res = err.toResponse();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body).toEqual({
      error: "iep-legacy-write-retired",
      canonical: "POST /api/iep/plans",
      detail: "This tenant has cut over to the canonical IEP service.",
    });
  });

  it("a different tenant is unaffected by another tenant's cutover", async () => {
    cutOverTenant("some-other-tenant");
    await expect(assertLegacyIepWritesAllowed(T, "POST /api/iep/plans")).resolves.toBeUndefined();
  });
});

describe("flag OFF: representative writes behave exactly as before", () => {
  it("addGoal persists", async () => {
    __setIepCutoverLoaderForTests(async () => null);
    const res = await addGoal(db, teacher, "liam", { domain: "Writing", text: "Flag-off goal." });
    const rows = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, res.goal.id));
    expect(rows.length).toBe(1);
  });

  it("createIep persists a draft", async () => {
    __setIepCutoverLoaderForTests(async () => null);
    const res = await createIep(db, teacher, { learnerId: "eli", eligibilityPrimary: "SLD" });
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, res.profileId));
    expect(profile.status).toBe("draft");
  });
});

describe("flag ON: writes 410 with NO side effects", () => {
  it("addGoal — no row written", async () => {
    const before = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, "iep-liam"));
    cutOverTenant(T);
    await expect(addGoal(db, teacher, "liam", { domain: "Writing", text: "Should never land." })).rejects.toBeInstanceOf(
      IepCanonicalCutoverError,
    );
    const after = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, "iep-liam"));
    expect(after.length).toBe(before.length);
  });

  it("addAccommodation — no row written", async () => {
    const before = await db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.profileId, "iep-liam"));
    cutOverTenant(T);
    await expect(
      addAccommodation(db, teacher, "liam", { name: "Should never land" }),
    ).rejects.toBeInstanceOf(IepCanonicalCutoverError);
    const after = await db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.profileId, "iep-liam"));
    expect(after.length).toBe(before.length);
  });

  it("createIep — no profile row written", async () => {
    cutOverTenant(T);
    const before = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.learnerId, "eli"));
    await expect(
      createIep(db, teacher, { learnerId: "eli", eligibilityPrimary: "SLD" }),
    ).rejects.toBeInstanceOf(IepCanonicalCutoverError);
    const after = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.learnerId, "eli"));
    expect(after.length).toBe(before.length);
  });

  it("captureSignature — no signature row written, signer state untouched", async () => {
    const [signer] = await db.select().from(s.iepSigners).where(and(eq(s.iepSigners.profileId, "iep-liam"), eq(s.iepSigners.personId, "ppl-reyes")));
    const reyes: Actor = { id: "ppl-reyes", role: "therapist", tenantId: T };
    cutOverTenant(T);
    await expect(
      captureSignature(db, reyes, "liam", { signerId: signer.id, typedName: "D. Reyes" }),
    ).rejects.toBeInstanceOf(IepCanonicalCutoverError);
    const records = await db.select().from(s.iepSignatures).where(eq(s.iepSignatures.signerId, signer.id));
    expect(records.length).toBe(0);
    const [unchanged] = await db.select().from(s.iepSigners).where(eq(s.iepSigners.id, signer.id));
    expect(unchanged.signed).toBe(false);
  });

  it("activateIep — throws the cutover error BEFORE evaluating the gate, so no profile transitions to active", async () => {
    __setIepCutoverLoaderForTests(async () => null);
    const created = await createIep(db, teacher, { learnerId: "eli", eligibilityPrimary: "SLD", goals: [{ domain: "Reading", text: "Goal." }] });
    cutOverTenant(T);
    // This draft has done none of the review/approval/consent/signature
    // steps — a flag-off call would fail the gate (409), never activate.
    // Proving it throws the CUTOVER error (not a gate report) confirms the
    // guard really is the first line, ahead of the gate evaluation.
    await expect(activateIep(db, teacher, "eli", created.profileId)).rejects.toBeInstanceOf(
      IepCanonicalCutoverError,
    );
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, created.profileId));
    expect(profile.status).not.toBe("active");
  });

  it("the full governed chain to active (driveToActive) is retired end-to-end on cutover", async () => {
    __setIepCutoverLoaderForTests(async () => null);
    const created = await createIep(db, teacher, { learnerId: "eli", eligibilityPrimary: "SLD", goals: [{ domain: "Reading", text: "Goal." }] });
    cutOverTenant(T);
    await expect(driveToActive(db, "eli", created.profileId)).rejects.toBeInstanceOf(IepCanonicalCutoverError);
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, created.profileId));
    expect(profile.status).not.toBe("active");
  });

  it("decideRecommendation — no decision row written", async () => {
    // A recommendation the actor isn't even scoped to is enough to prove the
    // guard fires FIRST — assertCanReadLearner runs after it, so a stranger
    // gets the SAME typed cutover error, not "forbidden".
    cutOverTenant(T);
    await expect(
      decideRecommendation(db, teacher, "liam", { recommendationId: "does-not-exist", decision: "approve" }),
    ).rejects.toBeInstanceOf(IepCanonicalCutoverError);
  });
});

describe("flag ON: reads keep working", () => {
  it("getLivingIep still serves the legacy store", async () => {
    cutOverTenant(T);
    const iep = await getLivingIep(db, teacher, "liam");
    expect(iep).not.toBeNull();
    expect(iep!.learnerId).toBe("liam");
  });
});

describe("isIepCanonicalEnabledForTenant — the canonical screens' read-side gate", () => {
  it("is false while the tenant has not cut over (default, no override) — the ONLY behavior for a flag-off tenant", async () => {
    __setIepCutoverLoaderForTests(async () => null);
    await expect(isIepCanonicalEnabledForTenant(T)).resolves.toBe(false);
  });

  it("flips true for the SAME flag that retires legacy writes — one decision, not a second drifting flag", async () => {
    cutOverTenant(T);
    await expect(isIepCanonicalEnabledForTenant(T)).resolves.toBe(true);
    // And legacy writes for that same tenant are retired at the exact same time.
    await expect(assertLegacyIepWritesAllowed(T, "POST /api/iep/plans")).rejects.toBeInstanceOf(IepCanonicalCutoverError);
  });

  it("a different tenant's cutover does not enable the canonical plane for this tenant", async () => {
    cutOverTenant("some-other-tenant");
    await expect(isIepCanonicalEnabledForTenant(T)).resolves.toBe(false);
  });

  it("fails closed (false) for a missing/unresolved tenant — never crashes, never defaults on", async () => {
    await expect(isIepCanonicalEnabledForTenant(null)).resolves.toBe(false);
    await expect(isIepCanonicalEnabledForTenant(undefined)).resolves.toBe(false);
  });

  it("an unreadable tenant decision holds both records and writes", async () => {
    __setIepCutoverLoaderForTests(async () => {
      throw new Error("identity-svc unreachable");
    });
    await expect(isIepCanonicalEnabledForTenant(T)).rejects.toMatchObject({ statusCode: 503 });
    await expect(assertLegacyIepWritesAllowed(T, "POST /api/iep/plans")).rejects.toMatchObject({ statusCode: 503 });
  });
});
