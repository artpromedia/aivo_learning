/**
 * bindRealApi — the activation-v2 ↔ production-contract seam.
 *
 * What MUST hold (and what each test pins):
 *   1. CONSENT ORDER: createConsentedLearner calls the real createLearner and
 *      then the real grantConsent — one logical operation — and the grant
 *      records exactly the scope the adult agreed to on B2: the ONE
 *      enrollment consent, `ai_tutoring,data_processing,third_party_ai`
 *      (owner decision 2026-12-03), with the disclosure text version.
 *   2. RETRY IDEMPOTENCY: a failed grant retried does NOT mint a second
 *      learner; it finishes the grant on the one already created.
 *   3. DUPLICATE GUARD: an existing same-named learner on the real roster
 *      short-circuits to duplicateOf — no create call at all.
 *   4. HONEST PREVIEW: an empty derived profile keeps "generating"; a profile
 *      with content maps superpowers/supports verbatim; transport-class
 *      errors poll on, hard errors fail.
 *   5. SNAPSHOT WRITES land on the canonical `${section}.${field}` key.
 */
import { bindRealActivationApi } from "@mobile/features/activation-v2/api/bindRealApi";
import { AlreadyCoveredError } from "@mobile/features/activation-v2/api/activationApi";
import { api } from "@mobile/shared";

jest.mock("@mobile/shared", () => ({
  api: {
    listLearnersForParent: jest.fn(),
    createLearner: jest.fn(),
    grantConsent: jest.fn(),
    patchAssessmentSection: jest.fn(),
    submitAssessment: jest.fn(),
    getBrainProfile: jest.fn(),
    activateFreePlan: jest.fn(),
    getLearnerPlan: jest.fn(),
  },
}));

const mocked = api as jest.Mocked<typeof api>;

const AFFIRMATION = {
  affirmationId: "affirmation-test-1",
  policyVersion: "August 26, 2026",
  coppaVersion: "August 15, 2026",
  authority: "parent" as const,
  scope: "ai_tutoring,data_processing,third_party_ai",
  disclosureVersion: "enrollment-ai-disclosure/2026-12-04",
  affirmedAt: "2026-08-26T00:00:00.000Z",
};

function bind() {
  return bindRealActivationApi({ tenantId: "t-1", userId: "u-1" });
}

beforeEach(() => {
  jest.resetAllMocks();
  (mocked.listLearnersForParent as jest.Mock).mockResolvedValue({ status: "success", data: [] });
});

describe("createConsentedLearner", () => {
  it("creates then grants as one operation, with exactly the enrollment scope (third-party AI included)", async () => {
    (mocked.createLearner as jest.Mock).mockResolvedValue({ status: "success", data: { id: "l-1" } });
    (mocked.grantConsent as jest.Mock).mockResolvedValue({ status: "success", data: { id: "c-1", status: "active" } });

    const res = await bind().createConsentedLearner({
      nickname: "Alex",
      grade: "3",
      affirmation: AFFIRMATION,
    });

    expect(res).toEqual({ learnerId: "l-1", consentRowId: "c-1" });
    expect(mocked.createLearner).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: "Alex",
        grade: "3",
        idempotencyKey: expect.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/),
      }),
    );
    const [learnerId, guardianId, method, opts] = (mocked.grantConsent as jest.Mock).mock.calls[0];
    expect(learnerId).toBe("l-1");
    expect(guardianId).toBeUndefined();
    // M06: the guardian's on-screen affirmation is recorded honestly.
    expect(method).toBe("in_app_attestation");
    expect(opts.scope).toBe("ai_tutoring,data_processing,third_party_ai");
    // The evidence reference binds the row to the exact policy and the exact
    // AI-use disclosure text the adult saw.
    expect(opts.evidenceRef).toBe(
      "activation-v2:affirmation-test-1:coppa=August 15, 2026;policy-text=enrollment-ai-disclosure/2026-12-04",
    );
  });

  it("records the disclosure version captured at agreement, not whatever is current at grant time", async () => {
    (mocked.createLearner as jest.Mock).mockResolvedValue({ status: "success", data: { id: "l-1" } });
    (mocked.grantConsent as jest.Mock).mockResolvedValue({ status: "success", data: { id: "c-1", status: "active" } });

    await bind().createConsentedLearner({
      nickname: "Alex",
      grade: "3",
      affirmation: { ...AFFIRMATION, disclosureVersion: "enrollment-ai-disclosure/earlier" },
    });

    const opts = (mocked.grantConsent as jest.Mock).mock.calls[0][3];
    expect(opts.scope).toBe("ai_tutoring,data_processing,third_party_ai");
    expect(opts.evidenceRef).toBe(
      "activation-v2:affirmation-test-1:coppa=August 15, 2026;policy-text=enrollment-ai-disclosure/earlier",
    );
  });

  it("the local affirmation itself carries the enrollment scope and the disclosure version", async () => {
    const affirmation = await bind().recordConsentAffirmation({ authority: "parent" });
    expect(affirmation.scope).toBe("ai_tutoring,data_processing,third_party_ai");
    expect(affirmation.disclosureVersion).toBe("enrollment-ai-disclosure/2026-12-04");
    expect(affirmation.authority).toBe("parent");
    // Local only: nothing is transmitted before a learner exists.
    expect(mocked.grantConsent).not.toHaveBeenCalled();
    expect(mocked.createLearner).not.toHaveBeenCalled();
  });

  it("retries a failed grant WITHOUT minting a second learner", async () => {
    (mocked.createLearner as jest.Mock).mockResolvedValue({ status: "success", data: { id: "l-1" } });
    (mocked.grantConsent as jest.Mock)
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } })
      .mockResolvedValueOnce({ status: "success", data: { id: "c-2", status: "active" } });

    const bound = bind();
    await expect(
      bound.createConsentedLearner({ nickname: "Alex", grade: "3", affirmation: AFFIRMATION }),
    ).rejects.toThrow(/grantConsent/);

    const res = await bound.createConsentedLearner({
      nickname: "Alex",
      grade: "3",
      affirmation: AFFIRMATION,
    });

    expect(res).toEqual({ learnerId: "l-1", consentRowId: "c-2" });
    expect(mocked.createLearner).toHaveBeenCalledTimes(1); // never a duplicate
    expect(mocked.grantConsent).toHaveBeenCalledTimes(2);
  });

  it("reuses the create key when learner creation has an uncertain outcome", async () => {
    (mocked.createLearner as jest.Mock)
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } })
      .mockResolvedValueOnce({ status: "success", data: { id: "l-1", firstName: "Alex" } });
    (mocked.grantConsent as jest.Mock).mockResolvedValue({ status: "success", data: { id: "c-1", status: "active" } });
    const bound = bind();
    const input = { nickname: "Alex", grade: "3", affirmation: AFFIRMATION };

    await expect(bound.createConsentedLearner(input)).rejects.toThrow(/createLearner/);
    await bound.createConsentedLearner(input);

    expect(mocked.createLearner).toHaveBeenCalledTimes(2);
    expect(mocked.createLearner.mock.calls[0]).toEqual(mocked.createLearner.mock.calls[1]);
    expect(mocked.createLearner.mock.calls[0]?.[0].idempotencyKey).toMatch(
      /^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/,
    );
  });

  it("reports an existing same-named learner as duplicateOf without creating", async () => {
    (mocked.listLearnersForParent as jest.Mock).mockResolvedValue({
      status: "success",
      data: [{ id: "l-existing", firstName: "alex", lastName: "R" }],
    });

    const res = await bind().createConsentedLearner({
      nickname: "Alex",
      grade: "3",
      affirmation: AFFIRMATION,
    });

    expect(res.duplicateOf).toBe("l-existing");
    expect(mocked.createLearner).not.toHaveBeenCalled();
    expect(mocked.grantConsent).not.toHaveBeenCalled();
  });

  it("fails closed when creation fails — no grant call, error surfaces", async () => {
    (mocked.createLearner as jest.Mock).mockResolvedValue({
      status: "error",
      error: { code: "VALIDATION", message: "bad" },
    });
    await expect(
      bind().createConsentedLearner({ nickname: "Alex", grade: "3", affirmation: AFFIRMATION }),
    ).rejects.toThrow(/createLearner/);
    expect(mocked.grantConsent).not.toHaveBeenCalled();
  });
});

describe("starter preview (getBrainProfile mapping)", () => {
  it("keeps generating while the derived profile is empty (never fake-ready)", async () => {
    (mocked.getBrainProfile as jest.Mock).mockResolvedValue({
      status: "success",
      data: { superpowers: [], supports: [], tutorPersona: "" },
    });
    const res = await bind().getStarterPreview("l-1");
    expect(res).toEqual({ status: "generating" });
  });

  it("maps server strengths/supports verbatim when ready", async () => {
    (mocked.getBrainProfile as jest.Mock).mockResolvedValue({
      status: "success",
      data: { superpowers: ["Pattern spotting"], supports: ["read_aloud"], tutorPersona: "nova" },
    });
    const res = await bind().getStarterPreview("l-1");
    expect(res.status).toBe("ready");
    if (res.status === "ready") {
      expect(res.preview.strengths).toEqual(["Pattern spotting"]);
      expect(res.preview.supports).toEqual(["read_aloud"]);
      expect(res.preview.firstActivity.tutorKey).toBe("nova");
      expect(res.preview.provisional).toBe(true);
    }
  });

  it("polls on for transport-class errors, fails for hard errors", async () => {
    (mocked.getBrainProfile as jest.Mock).mockResolvedValueOnce({
      status: "error",
      error: { code: "FAMILY_SERVICE_UNREACHABLE", message: "down" },
    });
    expect((await bind().getStarterPreview("l-1")).status).toBe("generating");

    (mocked.getBrainProfile as jest.Mock).mockResolvedValueOnce({
      status: "error",
      error: { code: "FORBIDDEN", message: "no" },
    });
    expect((await bind().getStarterPreview("l-1")).status).toBe("failed");
  });
});

describe("assessment writes", () => {
  it("snapshot answers land on the canonical section/field", async () => {
    (mocked.patchAssessmentSection as jest.Mock).mockResolvedValue({ status: "success", data: { saved: true } });
    await bind().submitSnapshotAnswer({
      learnerId: "l-1",
      section: "comfort",
      field: "reading_comfort",
      value: "buildingLevel",
    });
    expect(mocked.patchAssessmentSection).toHaveBeenCalledWith("l-1", "comfort", {
      reading_comfort: "buildingLevel",
    });
  });

  it("access prefs map to canonical accommodation option ids", async () => {
    (mocked.patchAssessmentSection as jest.Mock).mockResolvedValue({ status: "success", data: { saved: true } });
    await bind().setLearnerAccessPrefs("l-1", {
      reducedMotion: true,
      readAloud: true,
      softAudio: false,
      extraTime: true,
    });
    expect(mocked.patchAssessmentSection).toHaveBeenCalledWith("l-1", "accommodations", {
      known: ["read_aloud", "visual_supports", "extended_time"],
    });
  });
});

describe("plan truth", () => {
  it("an explicit entitlement resolves the plan; source none does not", async () => {
    // The per-learner plan read always carries the status (LearnerPlanInfo).
    (mocked.getLearnerPlan as jest.Mock).mockResolvedValueOnce({
      status: "success",
      data: { planId: "premium", status: "active", source: "assignment" },
    });
    expect(await bind().getResolvedPlan("l-1")).toBe("premium");

    (mocked.getLearnerPlan as jest.Mock).mockResolvedValueOnce({
      status: "success",
      data: { planId: "free", source: "none" },
    });
    expect(await bind().getResolvedPlan("l-1")).toBeNull();
  });

  it("activateFree surfaces server failure — never a synthesized ok", async () => {
    (mocked.activateFreePlan as jest.Mock).mockResolvedValue({
      status: "error",
      error: { code: "BILLING_SERVICE_UNCONFIGURED", message: "down" },
    });
    await expect(bind().activateFree("l-1")).rejects.toThrow(/activateFreePlan/);
    // The learner rides with the choice: coverage is decided per child (P05).
    expect(mocked.activateFreePlan).toHaveBeenCalledWith("t-1", "l-1");
  });

  /*
   * h4 (P05 review): getResolvedPlan treated ANY non-"none" source as an
   * existing subscriber — a lapsed/canceled Pro, which the resolver serves as
   * Free, skipped the explicit plan choice. Only an explicit Free or a LIVE
   * paid/sponsored plan resolves the step (the PlanStep / billing-svc rule).
   */
  it.each([
    [{ planId: "pro", status: "canceled", source: "tenant" }, null],
    [{ planId: "premium", status: "incomplete_expired", source: "assignment" }, null],
    [{ planId: "pro", status: "expired", source: "tenant" }, null],
    [{ planId: "enterprise", status: "expired", source: "tenant" }, null],
    [{ planId: "pro", status: "trialing", source: "assignment" }, "pro"],
    [{ planId: "premium", status: "past_due", source: "tenant" }, "premium"],
    [{ planId: "enterprise", status: "active", source: "assignment" }, "enterprise"],
    [{ planId: "free", status: "active", source: "assignment" }, "free"],
    [{ planId: "free", status: "active", source: "none" }, null],
  ])("resolved plan for %j is %p", async (data, expected) => {
    (mocked.getLearnerPlan as jest.Mock).mockResolvedValueOnce({ status: "success", data });
    expect(await bind().getResolvedPlan("l-1")).toBe(expected);
  });

  it("a typed SUBSCRIPTION_ACTIVE naming THIS learner is an AlreadyCoveredError with the plan — not a failure", async () => {
    (mocked.activateFreePlan as jest.Mock).mockResolvedValue({
      status: "error",
      error: { code: "SUBSCRIPTION_ACTIVE", message: "covered", ref: "r", details: { plan: "premium", status: "active", source: "assignment", learnerId: "l-1" } },
    });
    const err = await bind().activateFree("l-1").then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(AlreadyCoveredError);
    expect((err as AlreadyCoveredError).plan).toBe("premium");
  });

  it("a verdict about ANOTHER learner is a plain failure — never 'this child is covered'", async () => {
    (mocked.activateFreePlan as jest.Mock).mockResolvedValue({
      status: "error",
      error: { code: "SUBSCRIPTION_ACTIVE", message: "covered", ref: "r", details: { plan: "pro", learnerId: "l-other" } },
    });
    const err = await bind().activateFree("l-1").then(() => null, (e: unknown) => e);
    expect(err).not.toBeInstanceOf(AlreadyCoveredError);
    expect(String(err)).toMatch(/activateFreePlan/);
  });

  it("a TENANT-level verdict re-reads this learner's plan: live coverage there resolves, a lapsed plan does not", async () => {
    const tenantVerdict = {
      status: "error",
      error: { code: "SUBSCRIPTION_ACTIVE", message: "tenant", ref: "r", details: { plan: "pro", status: "active", source: "tenant" } },
    };
    (mocked.activateFreePlan as jest.Mock).mockResolvedValue(tenantVerdict);
    (mocked.getLearnerPlan as jest.Mock).mockResolvedValueOnce({ status: "success", data: { planId: "pro", status: "active", source: "tenant" } });
    const covered = await bind().activateFree("l-1").then(() => null, (e: unknown) => e);
    expect(covered).toBeInstanceOf(AlreadyCoveredError);

    (mocked.getLearnerPlan as jest.Mock).mockResolvedValueOnce({ status: "success", data: { planId: "pro", status: "canceled", source: "tenant" } });
    const lapsed = await bind().activateFree("l-1").then(() => null, (e: unknown) => e);
    expect(lapsed).not.toBeInstanceOf(AlreadyCoveredError);
    expect(String(lapsed)).toMatch(/activateFreePlan/);
  });
});
