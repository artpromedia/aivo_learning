import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { learners } from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  WebLearnerLanguageRepository,
  UnsupportedAxisError,
} from "../services/family/learner-language-repository";
import {
  LocalUserLanguageRepository,
  UserLanguageWriteError,
} from "../services/language/user-language-repository";
import { planCascade, hasLearnerOverride } from "@aivo/i18n-contract";

const sarah: Actor = { id: "sarah", role: "parent", tenantId: T };
const actor = { actorId: sarah.id, actorName: "", actorRole: sarah.role };

/**
 * The web topology's half of the repository seam.
 *
 * These tests exist for one subtlety that is easy to get wrong and expensive to get wrong:
 * `language_locked` is the read-through discriminator, NOT `preferred_language`. A learner
 * whose row carries a language with `locked = false` is carrying the FAMILY's value, written
 * down by the old cascade — under the new model that is inheritance and must read as `null`.
 * Reading the column regardless of the flag would present every learner the old cascade ever
 * touched as an override, and the first cascade under the new rules would then preserve the
 * entire estate and change nothing.
 */
describe("WebLearnerLanguageRepository — the legacy read-through", () => {
  let db: Db;
  let repo: WebLearnerLanguageRepository;

  beforeAll(async () => {
    db = await createTestDb();
    await seed(db);
  });

  beforeEach(async () => {
    repo = new WebLearnerLanguageRepository({ db, tenantId: T });
    // Reset the family to the legacy shape: no language anywhere.
    await db
      .update(learners)
      .set({ preferredLanguage: null, languageLocked: false })
      .where(eq(learners.tenantId, T));
  });

  it("reads an unset learner as inheriting", async () => {
    const record = await repo.get("liam");
    expect(record?.instructionalLocale).toBeNull();
    expect(record?.followFamilyDefault).toBe(true);
    expect(hasLearnerOverride(record!)).toBe(false);
  });

  it("reads an UNLOCKED legacy value as inheritance, not as an override", async () => {
    // This is the row the old cascade produced for every learner it touched.
    await db
      .update(learners)
      .set({ preferredLanguage: "de", languageLocked: false })
      .where(and(eq(learners.tenantId, T), eq(learners.id, "liam")));

    const record = await repo.get("liam");
    expect(record?.instructionalLocale).toBeNull();
    expect(record?.followFamilyDefault).toBe(true);

    // …so the next cascade is free to move them, which is the whole point.
    const plan = planCascade([record!], ["instructional"]);
    expect(plan[0].outcome).toBe("will_change");
  });

  it("reads a LOCKED legacy value as the learner's own choice", async () => {
    await db
      .update(learners)
      .set({ preferredLanguage: "fr", languageLocked: true })
      .where(and(eq(learners.tenantId, T), eq(learners.id, "liam")));

    const record = await repo.get("liam");
    expect(record?.instructionalLocale).toBe("fr");
    expect(record?.followFamilyDefault).toBe(false);
    expect(planCascade([record!], ["instructional"])[0].outcome).toBe("preserved");
  });

  it("normalizes a legacy free-text language name on read", async () => {
    // `preferred_language` is plain text and historically accepted "German" as readily as "de".
    await db
      .update(learners)
      .set({ preferredLanguage: "de-DE", languageLocked: true })
      .where(and(eq(learners.tenantId, T), eq(learners.id, "liam")));
    expect((await repo.get("liam"))?.instructionalLocale).toBe("de");
  });

  it("reads a legacy language NAME as its base code — the compat case that matters most", async () => {
    // The pre-cascade write path stored whatever it was given, so real rows hold "German".
    // Dropping those to null would report an override as inheritance and let the next cascade
    // overwrite the very language this read exists to preserve.
    await db
      .update(learners)
      .set({ preferredLanguage: "German", languageLocked: true })
      .where(and(eq(learners.tenantId, T), eq(learners.id, "liam")));
    const record = await repo.get("liam");
    expect(record?.instructionalLocale).toBe("de");
    expect(planCascade([record!], ["instructional"])[0].outcome).toBe("preserved");
  });

  it("reads an unresolvable stored value as inheriting rather than passing it through", async () => {
    // Corrupt data must not reach a tutor prompt as if it were a language, and must not make
    // the learner look like they carry an override.
    await db
      .update(learners)
      .set({ preferredLanguage: "klingon", languageLocked: true })
      .where(and(eq(learners.tenantId, T), eq(learners.id, "liam")));
    const record = await repo.get("liam");
    expect(record?.instructionalLocale).toBeNull();
    expect(record?.followFamilyDefault).toBe(true);
  });

  it("writing an axis sets the override flag; clearing it restores inheritance", async () => {
    await repo.setAxes("liam", { instructionalLocale: "es" }, actor);
    let record = await repo.get("liam");
    expect(record?.instructionalLocale).toBe("es");
    expect(record?.followFamilyDefault).toBe(false);

    await repo.followFamily("liam", actor);
    record = await repo.get("liam");
    expect(record?.instructionalLocale).toBeNull();
    expect(record?.followFamilyDefault).toBe(true);

    // The value stays in the column as the last-known language so a mid-session learner is
    // not dropped to English while the family default catches up.
    const [row] = await db
      .select({ preferredLanguage: learners.preferredLanguage })
      .from(learners)
      .where(and(eq(learners.tenantId, T), eq(learners.id, "liam")));
    expect(row.preferredLanguage).toBe("es");
  });

  it("refuses an axis this topology has no column for, loudly", async () => {
    // A silent no-op would let the UI show "read-aloud language: Spanish" that was never
    // stored, and the parent would discover it at the next lesson.
    await expect(
      repo.setAxes("liam", { communicationLocale: "es" }, actor),
    ).rejects.toBeInstanceOf(UnsupportedAxisError);
    await expect(repo.setAxes("liam", { assessmentLocale: "es" }, actor)).rejects.toThrow(
      /UNSUPPORTED_AXIS/,
    );
  });

  it("cascades only to learners who inherit, and only to named overrides otherwise", async () => {
    await repo.setAxes("liam", { instructionalLocale: "fr" }, actor);

    const first = await repo.cascade("sarah", "es");
    expect(first.preserved).toContain("liam");
    expect(first.updated).not.toContain("liam");
    expect((await repo.get("liam"))?.instructionalLocale).toBe("fr");
    // Everyone else moved, and moved as INHERITANCE — not as new overrides.
    const maya = await repo.get("maya");
    expect(maya?.followFamilyDefault).toBe(true);

    const second = await repo.cascade("sarah", "de", ["liam"]);
    expect(second.updated).toContain("liam");
    const after = await repo.get("liam");
    expect(after?.instructionalLocale).toBe("de");
    // An overridden learner still HAS a choice — the parent replaced its value, they did not
    // remove the child's exemption from future cascades.
    expect(after?.followFamilyDefault).toBe(false);
  });

  it("never reaches another tenant's learner", async () => {
    const foreign = new WebLearnerLanguageRepository({ db, tenantId: "tenant-does-not-exist" });
    expect(await foreign.get("liam")).toBeNull();
    expect(await foreign.listForFamily("sarah")).toEqual([]);
  });
});

/**
 * The user-preference half of the same seam, in its local (web-owned) implementation.
 */
describe("LocalUserLanguageRepository", () => {
  let db: Db;
  let repo: LocalUserLanguageRepository;

  beforeAll(async () => {
    db = await createTestDb();
    await seed(db);
    repo = new LocalUserLanguageRepository(db);
  });

  it("reports no record before anything is chosen", async () => {
    const state = await repo.get("nobody", T);
    expect(state.record).toBeNull();
  });

  it("stores a choice against the account and reads it back", async () => {
    const state = await repo.set("sarah", T, { uiLocale: "es" });
    expect(state.record?.uiLocale).toBe("es");
    expect(state.record?.explicit).toBe(true);
    expect((await repo.get("sarah", T)).record?.uiLocale).toBe("es");
  });

  it("keeps null on the other scopes — following is not the same as copying", async () => {
    const state = await repo.get("sarah", T);
    expect(state.record?.notificationLocale).toBeNull();
    expect(state.record?.preferredContentLocale).toBeNull();
  });

  it("a device hint does not demote an explicit choice", async () => {
    await repo.set("sarah", T, { uiLocale: "es" });
    const after = await repo.set("sarah", T, { uiLocale: "fr", source: "device_hint" });
    // The value follows the write, but the record stays explicit: a hint must not be able to
    // push a real choice below the organization default.
    expect(after.record?.uiLocale).toBe("fr");
    expect(after.record?.explicit).toBe(true);
  });

  it("a device hint on a fresh account is recorded as non-explicit", async () => {
    const state = await repo.set("brand-new-user", T, {
      uiLocale: "fr",
      source: "device_hint",
    });
    expect(state.record?.explicit).toBe(false);
    expect(state.record?.source).toBe("device_hint");
  });

  it("clearing a scope back to null restores following", async () => {
    await repo.set("sarah", T, { notificationLocale: "en" });
    expect((await repo.get("sarah", T)).record?.notificationLocale).toBe("en");
    await repo.set("sarah", T, { notificationLocale: null });
    expect((await repo.get("sarah", T)).record?.notificationLocale).toBeNull();
  });

  it("exports a typed write error so a failed write can be surfaced, not swallowed", () => {
    const err = new UserLanguageWriteError("NETWORK", 503);
    expect(err.code).toBe("NETWORK");
    expect(err.status).toBe(503);
  });
});
