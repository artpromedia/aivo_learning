/**
 * Readiness-center state mapping (mission 9a + 9b): banner state, gate-row
 * visuals/sync lines/actions across ALL 13 requirement statuses, and the
 * two-switches consequence-preview computation — all against canonical
 * baseline-readiness-2.0 fixtures.
 */
import { describe, it, expect } from "vitest";
import type { BaselineReadiness, BaselineReadinessEntry } from "@/lib/api";
import {
  ASSESSMENT_STATUSES,
  bannerStateFor,
  blockerKeyFor,
  blockingOrgSource,
  consequencePreviewFor,
  contributionSummaryFor,
  contributorRows,
  GUARDIAN_CONSENT_BLOCKER,
  guardianConsentHref,
  hasGuardianConsentBlocker,
  learnerDiscoveryReady,
  entryForMember,
  gateRowActionsFor,
  gateVisualFor,
  isOrgSource,
  sourceKindFor,
  syncDisplayFor,
  unmetRequiredCount,
} from "./model";

let seq = 0;
function entry(over: Partial<BaselineReadinessEntry> = {}): BaselineReadinessEntry {
  seq += 1;
  return {
    requirementId: `req-${seq}`,
    evidenceType: "teacher_assessment",
    scope: "member_specific",
    relationshipId: `rel-${seq}`,
    member: { id: `user-${seq}`, displayName: "Jamie Doe", role: "teacher" },
    relationshipStatus: "accepted",
    assessmentStatus: "not_invited",
    syncStatus: "none",
    completionStatus: "pending",
    dueAt: null,
    waiverAllowed: true,
    source: "parent",
    blockingReason: null,
    ...over,
  };
}

function readiness(over: Partial<BaselineReadiness> = {}): BaselineReadiness {
  return {
    learnerId: "learner-1",
    requirementSetId: "set-1",
    requirementSetVersion: 3,
    policyHash: "sha256:abc",
    canStart: false,
    canFinalize: false,
    status: "waiting_for_required_inputs",
    required: [],
    optional: [],
    blockers: [],
    nextActions: [],
    evaluatedAt: "2026-07-30T00:00:00.000Z",
    readinessVersion: "baseline-readiness-2.0",
    ...over,
  };
}

describe("bannerStateFor — 5 banner states", () => {
  it("passes ready and ready_optional_pending through", () => {
    expect(bannerStateFor(readiness({ status: "ready", canStart: true, canFinalize: true }))).toBe("ready");
    expect(bannerStateFor(readiness({ status: "ready_optional_pending", canStart: true }))).toBe(
      "ready_optional_pending",
    );
  });

  it("keeps waiting_for_required_inputs when only family-sourced rows are unmet", () => {
    const r = readiness({
      required: [entry({ source: "parent" }), entry({ source: "system", completionStatus: "completed", assessmentStatus: "completed", syncStatus: "canonical_complete" })],
    });
    expect(bannerStateFor(r)).toBe("waiting_for_required_inputs");
  });

  it("derives blocked_by_policy when an UNMET required row is district/school/programme-sourced", () => {
    for (const source of ["district", "school", "programme"]) {
      const r = readiness({ required: [entry({ source, waiverAllowed: false })] });
      expect(bannerStateFor(r)).toBe("blocked_by_policy");
      expect(blockingOrgSource(r)).toBe(source);
    }
  });

  it("does NOT derive blocked_by_policy from a MET district row", () => {
    const r = readiness({
      required: [
        entry({ source: "district", completionStatus: "completed", assessmentStatus: "completed", syncStatus: "canonical_complete" }),
        entry({ source: "parent" }),
      ],
    });
    expect(bannerStateFor(r)).toBe("waiting_for_required_inputs");
  });

  it("does NOT derive blocked_by_policy from a WAIVED district row", () => {
    const r = readiness({
      required: [entry({ source: "district", completionStatus: "waived", assessmentStatus: "waived" })],
      status: "needs_parent_decision",
    });
    expect(bannerStateFor(r)).toBe("needs_parent_decision");
  });

  it("upgrades needs_parent_decision to blocked_by_policy when the unmet row is org-owned", () => {
    const r = readiness({
      status: "needs_parent_decision",
      required: [entry({ source: "programme", assessmentStatus: "declined", waiverAllowed: false })],
    });
    expect(bannerStateFor(r)).toBe("blocked_by_policy");
  });

  it("counts unmet required rows for the banner number", () => {
    const r = readiness({
      required: [
        entry(),
        entry({ completionStatus: "completed", syncStatus: "canonical_complete", assessmentStatus: "completed" }),
        entry({ completionStatus: "waived", assessmentStatus: "waived" }),
        entry({ completionStatus: "invalid", assessmentStatus: "invalid" }),
      ],
    });
    expect(unmetRequiredCount(r)).toBe(2); // pending + invalid block; completed + waived don't
  });
});

describe("gateVisualFor — every one of the 13 assessment statuses maps deliberately", () => {
  const EXPECTED: Record<(typeof ASSESSMENT_STATUSES)[number], string> = {
    not_invited: "waiting",
    invited: "waiting",
    accepted: "waiting",
    in_progress: "waiting",
    submitted_sync_pending: "syncing",
    submitted_sync_failed: "attention",
    completed: "waiting", // canonical row w/o requirement-grade completion → still waiting, never fake-✓
    declined: "attention",
    expired: "attention",
    suspended: "attention",
    revoked: "attention",
    invalid: "attention",
    waived: "waiting", // assessmentStatus alone never waives — completionStatus owns that
  };

  it("covers all 13 statuses (pending completion)", () => {
    expect(ASSESSMENT_STATUSES).toHaveLength(13);
    for (const status of ASSESSMENT_STATUSES) {
      const e = entry({ assessmentStatus: status, completionStatus: "pending" });
      expect(gateVisualFor(e), status).toBe(EXPECTED[status]);
    }
  });

  it("completionStatus wins: completed → done, waived → waived, invalid → attention", () => {
    expect(
      gateVisualFor(entry({ completionStatus: "completed", assessmentStatus: "completed", syncStatus: "canonical_complete" })),
    ).toBe("done");
    expect(gateVisualFor(entry({ completionStatus: "waived", assessmentStatus: "waived" }))).toBe("waived");
    expect(gateVisualFor(entry({ completionStatus: "invalid", assessmentStatus: "revoked" }))).toBe("attention");
  });

  it("canonical_pending sync shows ◐ even when the member status looks idle", () => {
    expect(gateVisualFor(entry({ assessmentStatus: "completed", syncStatus: "canonical_pending" }))).toBe("syncing");
  });
});

describe("syncDisplayFor — 'Submitted — syncing' vs 'Confirmed — counted ✓'", () => {
  it("confirmed ONLY on canonical completion", () => {
    expect(
      syncDisplayFor(entry({ completionStatus: "completed", assessmentStatus: "completed", syncStatus: "canonical_complete" })),
    ).toBe("confirmed");
  });
  it("submitted_sync_pending → syncing (doesn't count until confirmed)", () => {
    expect(syncDisplayFor(entry({ assessmentStatus: "submitted_sync_pending" }))).toBe("syncing");
    expect(syncDisplayFor(entry({ assessmentStatus: "completed", syncStatus: "canonical_pending" }))).toBe("syncing");
  });
  it("submitted_sync_failed → sync_failed, idle rows claim nothing", () => {
    expect(syncDisplayFor(entry({ assessmentStatus: "submitted_sync_failed" }))).toBe("sync_failed");
    expect(syncDisplayFor(entry({ assessmentStatus: "invited" }))).toBe("none");
  });
});

describe("gateRowActionsFor", () => {
  it("waive only when waiverAllowed AND parent/system-sourced AND unmet", () => {
    expect(gateRowActionsFor(entry({ waiverAllowed: true, source: "parent" })).waive).toBe(true);
    expect(gateRowActionsFor(entry({ waiverAllowed: true, source: "system" })).waive).toBe(true);
    expect(gateRowActionsFor(entry({ waiverAllowed: false, source: "parent" })).waive).toBe(false);
    expect(gateRowActionsFor(entry({ waiverAllowed: true, source: "district" })).waive).toBe(false);
    expect(
      gateRowActionsFor(entry({ waiverAllowed: true, source: "parent", completionStatus: "completed" })).waive,
    ).toBe(false);
  });

  it("reinstate only on waived family rows", () => {
    expect(gateRowActionsFor(entry({ completionStatus: "waived" })).reinstate).toBe(true);
    expect(gateRowActionsFor(entry({ completionStatus: "waived", source: "district" })).reinstate).toBe(false);
    expect(gateRowActionsFor(entry()).reinstate).toBe(false);
  });

  it("remind for invited/accepted/in_progress/expired rows; replace needs a relationship", () => {
    for (const s of ["invited", "accepted", "in_progress", "expired"] as const) {
      expect(gateRowActionsFor(entry({ assessmentStatus: s })).remind, s).toBe(true);
    }
    expect(gateRowActionsFor(entry({ assessmentStatus: "not_invited" })).remind).toBe(false);
    expect(gateRowActionsFor(entry({ assessmentStatus: "declined" })).replace).toBe(true);
    expect(gateRowActionsFor(entry({ assessmentStatus: "declined", relationshipId: null })).replace).toBe(false);
    // derived optional rows (requirementId null) offer no requirement actions
    const derived = entry({ requirementId: null as unknown as string, assessmentStatus: "invited" });
    const acts = gateRowActionsFor(derived);
    expect(acts.remind || acts.replace || acts.waive || acts.reinstate).toBe(false);
  });
});

describe("source chips + blocker humanization", () => {
  it("maps sources to chip kinds", () => {
    expect(sourceKindFor("parent")).toBe("parent");
    expect(sourceKindFor("system")).toBe("system");
    for (const s of ["district", "school", "programme"]) {
      expect(sourceKindFor(s)).toBe("org");
      expect(isOrgSource(s)).toBe(true);
    }
    expect(sourceKindFor("anything_else")).toBe("system");
  });

  it("humanizes every server blocker code and falls back generically", () => {
    const known = [
      "required_member_not_invited",
      "required_invite_pending",
      "required_assessment_incomplete",
      "required_member_declined",
      "required_invite_expired",
      "required_relationship_suspended",
      "required_relationship_revoked",
      "required_document_missing",
    ];
    for (const code of known) expect(blockerKeyFor(code)).not.toBe("generic");
    expect(blockerKeyFor("some_future_code")).toBe("generic");
  });
});

describe("consequencePreviewFor — two-switches live preview (9b)", () => {
  it("turning an UNMET optional row required raises both counts", () => {
    const opt = entry({ requirementId: "opt-1" });
    const r = readiness({ required: [entry(), entry()], optional: [opt] });
    const p = consequencePreviewFor(r, "opt-1", true);
    expect(p).toMatchObject({ currentRequired: 2, nextRequired: 3, currentWaiting: 2, nextWaiting: 3, noop: false });
  });

  it("turning a MET optional row required raises required but not waiting", () => {
    const opt = entry({
      requirementId: "opt-2",
      completionStatus: "completed",
      assessmentStatus: "completed",
      syncStatus: "canonical_complete",
    });
    const r = readiness({ required: [entry()], optional: [opt] });
    const p = consequencePreviewFor(r, "opt-2", true);
    expect(p).toMatchObject({ currentRequired: 1, nextRequired: 2, currentWaiting: 1, nextWaiting: 1, noop: false });
  });

  it("turning an UNMET required row optional lowers the waiting count", () => {
    const req = entry({ requirementId: "req-x" });
    const r = readiness({ required: [req, entry()] });
    const p = consequencePreviewFor(r, "req-x", false);
    expect(p).toMatchObject({ currentRequired: 2, nextRequired: 1, currentWaiting: 2, nextWaiting: 1, noop: false });
  });

  it("waived rows don't count as active required rows", () => {
    const waived = entry({ requirementId: "req-w", completionStatus: "waived", assessmentStatus: "waived" });
    const r = readiness({ required: [waived, entry({ requirementId: "req-live" })] });
    const p = consequencePreviewFor(r, "req-live", false);
    expect(p.currentRequired).toBe(1);
    expect(p.nextRequired).toBe(0);
  });

  it("no-ops honestly: already-required stays put, unknown id changes nothing", () => {
    const req = entry({ requirementId: "req-y" });
    const r = readiness({ required: [req] });
    expect(consequencePreviewFor(r, "req-y", true).noop).toBe(true);
    expect(consequencePreviewFor(r, "missing", false).noop).toBe(true);
    expect(consequencePreviewFor(r, "missing", false).nextRequired).toBe(1);
  });
});

describe("hub joins — both hubs read the SAME canonical entry", () => {
  it("finds a member's entry (required first) and returns null for non-requirement members", () => {
    const req = entry({ member: { id: "u-1", displayName: "A", role: "teacher" } });
    const opt = entry({ member: { id: "u-2", displayName: "B", role: "caregiver" } });
    const r = readiness({ required: [req], optional: [opt] });
    expect(entryForMember(r, "u-1")).toEqual({ entry: req, required: true });
    expect(entryForMember(r, "u-2")).toEqual({ entry: opt, required: false });
    expect(entryForMember(r, "u-3")).toBeNull();
    expect(entryForMember(null, "u-1")).toBeNull();
  });

  it("contributorRows keeps stored requirement rows and drops derived optional entries", () => {
    const stored = entry({ requirementId: "opt-stored" });
    const derived = entry({ requirementId: null as unknown as string });
    const r = readiness({ required: [entry()], optional: [stored, derived] });
    const rows = contributorRows(r);
    expect(rows).toHaveLength(2);
    expect(rows[0].required).toBe(true);
    expect(rows[1]).toMatchObject({ required: false });
    expect(rows[1].entry.requirementId).toBe("opt-stored");
  });
});

describe("guardian consent blocker (FD-1)", () => {
  it("humanizes the consent code and detects it in the projection", () => {
    expect(blockerKeyFor(GUARDIAN_CONSENT_BLOCKER)).toBe("guardianConsent");
    expect(hasGuardianConsentBlocker(readiness({ blockers: [{ code: GUARDIAN_CONSENT_BLOCKER }] }))).toBe(true);
    expect(hasGuardianConsentBlocker(readiness({ blockers: [{ code: "required_invite_pending" }] }))).toBe(false);
  });

  it("deep-links to the consent step of the discovery runner", () => {
    expect(guardianConsentHref("l 1", "Ada & Co")).toBe(
      "/onboarding/baseline-adaptive?learnerId=l%201&name=Ada%20%26%20Co&step=consent",
    );
  });
});

describe("contributionSummaryFor — what a submitter's input counted toward (FD-1)", () => {
  const confirmed = { completionStatus: "completed" as const, assessmentStatus: "completed", syncStatus: "canonical_complete" as const };

  it("a confirmed required row counts toward discovery; ready only when the server says canStart", () => {
    const r = readiness({ canStart: true, status: "ready", required: [entry(confirmed)] });
    expect(contributionSummaryFor(r, "teacher")).toEqual({ counted: "required_confirmed", state: "ready" });
  });

  it("a syncing required row is not claimed as counted yet", () => {
    const r = readiness({ required: [entry({ assessmentStatus: "submitted_sync_pending" })] });
    expect(contributionSummaryFor(r, "teacher")).toEqual({ counted: "required_syncing", state: "waiting" });
  });

  it("a failed sync is flagged for attention", () => {
    const r = readiness({ required: [entry({ assessmentStatus: "submitted_sync_failed" })] });
    expect(contributionSummaryFor(r, "teacher").counted).toBe("required_attention");
  });

  it("an optional row and no row at all are told apart", () => {
    const optional = readiness({ optional: [entry({ member: { id: "u", displayName: "C", role: "caregiver" } })] });
    expect(contributionSummaryFor(optional, "caregiver").counted).toBe("optional");
    expect(contributionSummaryFor(readiness(), "therapist").counted).toBe("context_only");
  });

  it("never claims another adult's row for a full-access reader", () => {
    const r = readiness({ required: [entry({ ...confirmed, member: { id: "p", displayName: "P", role: "parent" } })] });
    expect(contributionSummaryFor(r, "teacher").counted).toBe("context_only");
  });

  it("maps needs_parent_decision to its own state", () => {
    expect(contributionSummaryFor(readiness({ status: "needs_parent_decision" }), "teacher").state).toBe("needs_decision");
  });

  describe("a requirement addressed to the whole role (no member row in readiness)", () => {
    const owed = { evidenceType: "teacher_assessment", required: true, completionStatus: "pending", counted: false };

    it("a required submission that has not been confirmed is syncing, never 'discovery doesn't wait for it'", () => {
      // The contributor's readiness has no row of their own: the requirement
      // belongs to no member until a submission is confirmed.
      expect(contributionSummaryFor(readiness(), "teacher", [owed])).toEqual({ counted: "required_syncing", state: "waiting" });
    });

    it("is counted only when the next action says the submission counted", () => {
      expect(contributionSummaryFor(readiness(), "teacher", [{ ...owed, completionStatus: "completed", counted: true }]).counted).toBe(
        "required_confirmed",
      );
      // Completed by someone else's submission: this adult's own did not count.
      expect(contributionSummaryFor(readiness(), "teacher", [{ ...owed, completionStatus: "completed", counted: false }]).counted).toBe(
        "required_syncing",
      );
    });

    it("an invalidated submission is flagged for attention", () => {
      expect(contributionSummaryFor(readiness(), "teacher", [{ ...owed, completionStatus: "invalid" }]).counted).toBe("required_attention");
    });

    it("another role's obligation, an optional one and a waived one are not claimed as required", () => {
      expect(contributionSummaryFor(readiness(), "teacher", [{ ...owed, evidenceType: "caregiver_assessment" }]).counted).toBe("context_only");
      expect(contributionSummaryFor(readiness(), "teacher", [{ ...owed, required: false }]).counted).toBe("context_only");
      expect(contributionSummaryFor(readiness(), "teacher", [{ ...owed, completionStatus: "waived" }]).counted).toBe("context_only");
    });

    it("the member's own readiness row still decides when there is one", () => {
      const r = readiness({ required: [entry(confirmed)] });
      expect(contributionSummaryFor(r, "teacher", [owed]).counted).toBe("required_confirmed");
    });

    it("without obligations the answer is what readiness alone gives", () => {
      expect(contributionSummaryFor(readiness(), "teacher", null).counted).toBe("context_only");
    });
  });
});

describe("learnerDiscoveryReady (FD-1)", () => {
  it("needs canStart AND an unfinished learner discovery state", () => {
    expect(learnerDiscoveryReady(readiness({ canStart: true, learnerDiscovery: { state: "not_started" } }))).toBe(true);
    expect(learnerDiscoveryReady(readiness({ canStart: true, learnerDiscovery: { state: "in_progress" } }))).toBe(true);
    expect(learnerDiscoveryReady(readiness({ canStart: true, learnerDiscovery: { state: "complete" } }))).toBe(false);
    expect(learnerDiscoveryReady(readiness({ canStart: false, learnerDiscovery: { state: "not_started" } }))).toBe(false);
  });

  it("fails closed without the learner discovery state or a projection", () => {
    expect(learnerDiscoveryReady(readiness({ canStart: true }))).toBe(false);
    expect(learnerDiscoveryReady(null)).toBe(false);
  });
});
