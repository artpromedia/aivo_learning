/**
 * Mobile authoring on the canonical IEP record (iepCanonicalAuthoring): what
 * the wizard and the import review write, what they refuse to write, and
 * what they report instead of dropping.
 */
const mockResume = jest.fn();
const mockSave = jest.fn();
const mockSubmit = jest.fn();
const mockImport = jest.fn();
jest.mock("@mobile/lib/api/iepCanonical", () => ({
  resumeIepDraft: (...a: unknown[]) => mockResume(...a),
  saveIepDraft: (...a: unknown[]) => mockSave(...a),
  submitIepDraft: (...a: unknown[]) => mockSubmit(...a),
  importIntoIepDraft: (...a: unknown[]) => mockImport(...a),
  isCanonicalNotEnabled: (e: { code?: string } | undefined) => e?.code === "IEP_CANONICAL_NOT_ENABLED",
}));

import { importReviewToCanonical, saveWizardToCanonical, type ItemIds, type WizardContent } from "@mobile/lib/iepCanonicalAuthoring";

const ok = (data: unknown) => Promise.resolve({ status: "success", data });
const err = (code: string, details?: unknown) => Promise.resolve({ status: "error", error: { code, message: code, details } });
const DRAFT = { plan: { id: "p1", learnerId: "l1", lifecycleState: "draft" }, version: { id: "v1", versionNumber: 1, state: "draft" }, contentHash: "hash-0", content: { presentLevels: [], goals: [], accommodations: [] }, created: true };
const wizard = (over: Partial<WizardContent> = {}): WizardContent => ({
  learnerId: "l1",
  eligibilityPrimary: "",
  eligibilitySecondary: "",
  reviewDate: "",
  reevalDue: "",
  presentLevels: [{ area: "reading", text: "Reads at a second-grade level." }, { area: "", text: "" }],
  goals: [{ domain: "reading", standard: "", text: "Read 60 wcpm.", baseline: "30 wcpm", target: "60 wcpm", measure: "" }],
  accommodations: [{ name: "Extended time", detail: "Time and a half.", kind: "accommodation" }],
  services: [],
  signers: [],
  ...over,
});

beforeEach(() => {
  for (const m of [mockResume, mockSave, mockSubmit, mockImport]) m.mockReset();
  mockResume.mockReturnValue(ok(DRAFT));
  mockSave.mockReturnValue(ok({ versionId: "v1", contentHash: "hash-1", idempotent: false }));
  mockSubmit.mockReturnValue(ok({ planId: "p1", versionId: "v1", lifecycleState: "team_review", contentHash: "hash-1" }));
});

describe("saveWizardToCanonical", () => {
  it("saves present levels, goals and accommodations in one write bound to the draft's hash", async () => {
    const ids: ItemIds = {};
    const out = await saveWizardToCanonical(wizard(), "save", ids);
    expect(out).toEqual({ kind: "saved", versionId: "v1", contentHash: "hash-1", submitted: false, notSavedHere: [] });
    expect(mockResume).toHaveBeenCalledWith("l1");
    const [versionId, input] = mockSave.mock.calls[0];
    expect(versionId).toBe("v1");
    expect(input.expectedVersion).toBe("hash-0");
    expect(input.sections.presentLevels).toEqual([{ id: ids["presentLevels:0"], area: "reading", narrative: "Reads at a second-grade level." }]);
    expect(input.sections.goals[0]).toMatchObject({ statement: "Read 60 wcpm.", domain: "reading", baselineStatement: "30 wcpm", targetStatement: "60 wcpm" });
    expect(input.sections.accommodations[0]).toMatchObject({ name: "Extended time", description: "Time and a half." });
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it("a retry reuses the same item ids and request id, so it is the same write", async () => {
    const ids: ItemIds = {};
    mockSave.mockReturnValueOnce(err("SERVICE_UNREACHABLE"));
    expect(await saveWizardToCanonical(wizard(), "save", ids)).toEqual({ kind: "refused", code: "failed" });
    await saveWizardToCanonical(wizard(), "save", ids);
    const [first, second] = mockSave.mock.calls.map((c) => c[1]);
    expect(second.clientRequestId).toBe(first.clientRequestId);
    expect(second.sections.goals[0].id).toBe(first.sections.goals[0].id);
  });

  it("reports what this screen cannot save instead of dropping it", async () => {
    const out = await saveWizardToCanonical(
      wizard({
        eligibilityPrimary: "autism",
        reviewDate: "2027-01-10",
        services: [{ name: "Speech" }],
        signers: [{ personId: "person-1", role: "case_manager" }],
        accommodations: [{ name: "Extended time", detail: "Time and a half.", kind: "accommodation" }, { name: "Shortened assignments", detail: "", kind: "modification" }],
        goals: [{ domain: "reading", standard: "RF.2.4", text: "Read 60 wcpm.", baseline: "30 wcpm", target: "60 wcpm", measure: "CBM probe" }],
      }),
      "save",
      {},
    );
    expect(out).toMatchObject({ kind: "saved", notSavedHere: ["services", "team", "eligibility", "dates", "modifications", "goal_measures"] });
    expect(mockSave.mock.calls[0][1].sections.accommodations).toHaveLength(1); // the modification is reported, not sent as an accommodation
  });

  it("writes nothing when a goal or accommodation lacks what the record requires, and names the gaps", async () => {
    const out = await saveWizardToCanonical(wizard({ goals: [{ domain: "", standard: "", text: "Read 60 wcpm.", baseline: "", target: "60 wcpm", measure: "" }], accommodations: [{ name: "Extended time", detail: "", kind: "accommodation" }] }), "save", {});
    expect(out).toEqual({ kind: "incomplete", gaps: ["goal 1: domain", "goal 1: baseline", "accommodation 1: detail"] });
    expect(mockSave).not.toHaveBeenCalled();
  });

  it("never appends to a draft someone else has been authoring", async () => {
    mockResume.mockReturnValue(ok({ ...DRAFT, created: false, content: { presentLevels: [], goals: [{ id: "someone-elses-goal" }], accommodations: [] } }));
    expect(await saveWizardToCanonical(wizard(), "save", {})).toEqual({ kind: "refused", code: "existing_draft" });
    expect(mockSave).not.toHaveBeenCalled();
    // …but its own earlier items are fine: that is a resumed wizard.
    const ids: ItemIds = { "goals:0": "my-goal" };
    mockResume.mockReturnValue(ok({ ...DRAFT, created: false, content: { presentLevels: [], goals: [{ id: "my-goal" }], accommodations: [] } }));
    expect((await saveWizardToCanonical(wizard(), "save", ids)).kind).toBe("saved");
  });

  it("submit sends the saved content to review; a draft that is not ready stays saved and says so", async () => {
    expect(await saveWizardToCanonical(wizard(), "submit", {})).toMatchObject({ kind: "saved", submitted: true });
    expect(mockSubmit).toHaveBeenCalledWith("v1", { expectedVersion: "hash-1" });
    mockSubmit.mockReturnValue(err("draft_incomplete", { issues: ["goals:none"] }));
    expect(await saveWizardToCanonical(wizard(), "submit", {})).toEqual({ kind: "refused", code: "draft_incomplete", issues: ["goals:none"] });
    mockSubmit.mockReturnValue(err("SERVICE_UNREACHABLE"));
    expect(await saveWizardToCanonical(wizard(), "submit", {})).toMatchObject({ kind: "saved", submitted: false });
  });

  it("maps the service's refusals, and leaves a district that has not moved over on its existing path", async () => {
    for (const code of ["no_plan_head", "plan_in_force", "draft_under_review"] as const) {
      mockResume.mockReturnValue(err(code));
      expect(await saveWizardToCanonical(wizard(), "save", {})).toEqual({ kind: "refused", code });
    }
    mockResume.mockReturnValue(ok(DRAFT));
    mockSave.mockReturnValue(err("stale_version"));
    expect(await saveWizardToCanonical(wizard(), "save", {})).toEqual({ kind: "refused", code: "stale_version" });
    mockResume.mockReturnValue(err("IEP_CANONICAL_NOT_ENABLED"));
    expect(await saveWizardToCanonical(wizard(), "save", {})).toEqual({ kind: "not_enabled" });
    expect(mockSave).toHaveBeenCalledTimes(1);
  });
});

describe("a teacher who is not the learner's case manager", () => {
  it("a 403 IEP_CAPABILITY_REQUIRED is reported as the missing case-manager assignment, never a connection failure", async () => {
    mockResume.mockReturnValue(err("IEP_CAPABILITY_REQUIRED"));
    expect(await saveWizardToCanonical(wizard(), "save", {})).toEqual({ kind: "refused", code: "not_case_manager" });
    expect(await importReviewToCanonical("l1", "ing-1", "req-1")).toEqual({ kind: "refused", code: "not_case_manager" });
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockImport).not.toHaveBeenCalled();
  });

  it("an unrecognised failure still reads as failed", async () => {
    mockResume.mockReturnValue(err("SOMETHING_ELSE"));
    expect(await saveWizardToCanonical(wizard(), "save", {})).toEqual({ kind: "refused", code: "failed" });
  });
});

describe("importReviewToCanonical", () => {
  it("brings the reviewed import into the learner's draft and counts what needs entry by hand", async () => {
    mockImport.mockReturnValue(ok({ importId: "ing-1", state: "materialized", contentHash: "hash-2", imported: 3, idempotent: false, reviewItems: [{ itemId: "a", kind: "goal", decision: "accepted", outcome: "imported" }, { itemId: "b", kind: "service", decision: "accepted", outcome: "needs_structured_entry" }] }));
    expect(await importReviewToCanonical("l1", "ing-1", "import-ing-1")).toEqual({ kind: "imported", imported: 3, needsStructuredEntry: 1 });
    expect(mockImport).toHaveBeenCalledWith({ documentRef: "ing-1", versionId: "v1", clientRequestId: "import-ing-1" });
  });

  it("refuses an import with undecided items, and falls back only when the district has not moved over", async () => {
    mockImport.mockReturnValue(err("review_incomplete"));
    expect(await importReviewToCanonical("l1", "ing-1", "k")).toEqual({ kind: "refused", code: "review_incomplete" });
    mockResume.mockReturnValue(err("no_plan_head"));
    expect(await importReviewToCanonical("l1", "ing-1", "k")).toEqual({ kind: "refused", code: "no_plan_head" });
    mockResume.mockReturnValue(err("IEP_CANONICAL_NOT_ENABLED"));
    expect(await importReviewToCanonical("l1", "ing-1", "k")).toEqual({ kind: "not_enabled" });
    expect(mockImport).toHaveBeenCalledTimes(1);
  });
});
