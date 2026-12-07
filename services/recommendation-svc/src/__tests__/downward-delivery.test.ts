/**
 * E2 — "Lower delivery level" built on evidence that IS recorded.
 *
 * The historic rule needed `long_text_abandon_rate`, which no producer
 * emits, so a downward delivery proposal could never be generated. The
 * rebuilt rule reads `adaptive_mastery_evidence` (one row per lesson
 * session x skill, with per-response attempted/correct counts) summarised
 * per subject session, under the owner-delegated, versioned
 * DOWNWARD_DELIVERY_POLICY:
 *
 *   independent success < 0.55 in EACH of the learner's last 3 sessions in
 *   the subject, each with >= 8 independently scored responses, no access
 *   barrier in those sessions (nor an open access_barrier finding), the
 *   current delivery band above the lowest band, and no delivery-level
 *   change applied / pending in the last 14 days -> propose ONE band lower.
 *
 * Supported outcomes and access barriers never count as failures.
 */
import { describe, expect, it } from "vitest";
import {
  DOWNWARD_DELIVERY_POLICY,
  DOWNWARD_DELIVERY_POLICY_VERSION,
  buildDownwardDeliveryCandidates,
  type DownwardDeliveryInput,
} from "../services/progression-candidates.js";
import {
  summarizeSubjectSessions,
  type LessonEvidenceRow,
} from "../services/lesson-evidence-window.js";
import { generateRecommendations } from "../services/recommendation-generator.js";
import type { ProfileRecommendation } from "../services/types.js";

const DAY_MS = 86_400_000;
const NOW = new Date("2026-11-03T12:00:00.000Z");

let rowSeq = 0;
interface RowSpec {
  session: number;
  subjectKey?: string;
  skillId?: string;
  outcome?: string;
  attempted?: number;
  correct?: number;
  supportLevel?: number;
  hintsUsed?: number;
}

/** Evidence rows; session N is N hours before NOW (higher = older). */
function rows(specs: RowSpec[]): LessonEvidenceRow[] {
  return specs.map((s) => {
    rowSeq += 1;
    return {
      id: `row-${rowSeq}`,
      skillId: s.skillId ?? "ccss-math.3.oa.a.1",
      subjectKey: s.subjectKey ?? "math",
      sessionId: `${s.subjectKey ?? "math"}-session-${s.session}`,
      outcome: s.outcome ?? "emerging",
      supportLevel: s.supportLevel ?? 1,
      hintsUsed: s.hintsUsed ?? 0,
      attempted: s.attempted ?? 10,
      correct: s.correct ?? 4,
      createdAt: new Date(NOW.getTime() - s.session * 3_600_000),
    };
  });
}

function input(
  evidence: LessonEvidenceRow[],
  overrides: Partial<DownwardDeliveryInput> = {},
): DownwardDeliveryInput {
  return {
    learnerId: "lrn-down-1",
    sessionsBySubject: summarizeSubjectSessions(evidence),
    currentProfile: { gradeBand: "4", deliveryLevel: "3", deliveryLevels: { math: "3" } },
    openAccessBarrierSubjects: new Set<string>(),
    existing: [],
    ...overrides,
  };
}

/** Three sustained-low independent sessions (4/10 correct each). */
const sustainedLow = () => rows([{ session: 3 }, { session: 2 }, { session: 1 }]);

function existingDeliveryRec(
  overrides: Partial<ProfileRecommendation>,
): ProfileRecommendation {
  const at = new Date(NOW.getTime() - 5 * DAY_MS).toISOString();
  return {
    id: "rec-existing",
    learnerId: "lrn-down-1",
    tenantId: "t",
    type: "delivery_level_change",
    title: "t",
    parentSummary: "s",
    currentValue: "2",
    proposedValue: { subjectId: "math", subjectKey: "math", from: "2", to: "3" },
    confidence: 0.7,
    evidenceSufficiency: "adequate",
    severity: "notice",
    evidence: [],
    safety: {
      requiresParentApproval: true,
      affectsIEP: false,
      affectsInstructionalAccess: true,
      reversible: true,
    },
    status: "APPLIED",
    dedupKey: "delivery_level_change:math",
    requiredRecipients: [{ role: "parent" }],
    createdAt: at,
    updatedAt: at,
    decidedAt: at,
    appliedAt: at,
    ...overrides,
  };
}

describe("DOWNWARD_DELIVERY_POLICY (VD9 owner-approved thresholds)", () => {
  it("carries exactly the owner-approved, versioned thresholds", () => {
    expect(DOWNWARD_DELIVERY_POLICY.version).toBe(DOWNWARD_DELIVERY_POLICY_VERSION);
    expect(DOWNWARD_DELIVERY_POLICY.maxIndependentSuccess).toBe(0.55);
    expect(DOWNWARD_DELIVERY_POLICY.sessionsConsidered).toBe(3);
    expect(DOWNWARD_DELIVERY_POLICY.minIndependentResponsesPerSession).toBe(8);
    expect(DOWNWARD_DELIVERY_POLICY.countingUnit).toBe("independent_responses");
    expect(DOWNWARD_DELIVERY_POLICY.cooldownDays).toBe(14);
    expect(DOWNWARD_DELIVERY_POLICY.bandsPerProposal).toBe(1);
    expect(DOWNWARD_DELIVERY_POLICY.approval.status).toBe("approved");
    expect(Object.isFrozen(DOWNWARD_DELIVERY_POLICY)).toBe(true);
  });
});

describe("summarizeSubjectSessions", () => {
  it("counts only independent responses; supported rows and barriers are tallied, never as failures", () => {
    const summary = summarizeSubjectSessions(
      rows([
        { session: 1, attempted: 6, correct: 2 },
        { session: 1, skillId: "s2", outcome: "mastered_independent", attempted: 5, correct: 5 },
        // Supported (rung 2) miss: never an independent failure.
        { session: 1, skillId: "s3", supportLevel: 2, attempted: 9, correct: 1 },
        // Hinted miss: supported.
        { session: 1, skillId: "s4", hintsUsed: 2, attempted: 9, correct: 1 },
        { session: 1, skillId: "s5", outcome: "access_barrier", attempted: 4, correct: 0 },
      ]),
    );
    const [session] = summary.get("math")!;
    expect(session.independentResponses).toBe(11);
    expect(session.independentCorrect).toBe(7);
    expect(session.supportedRows).toBe(2);
    expect(session.accessBarrierRows).toBe(1);
  });
});

describe("buildDownwardDeliveryCandidates", () => {
  it("fires on sustained low independent success: ONE band lower, same subject, parent approval", () => {
    const recs = buildDownwardDeliveryCandidates(input(sustainedLow()), NOW);
    expect(recs).toHaveLength(1);
    const rec = recs[0];
    expect(rec.type).toBe("delivery_level_change");
    expect(rec.status).toBe("PENDING");
    expect(rec.currentValue).toBe("3");
    expect(rec.proposedValue).toMatchObject({
      subjectId: "math",
      subjectKey: "math",
      from: "3",
      to: "2",
      direction: "lower",
      policyVersion: DOWNWARD_DELIVERY_POLICY_VERSION,
    });
    expect(rec.policyVersion).toBe(DOWNWARD_DELIVERY_POLICY_VERSION);
    expect(rec.dedupKey).toBe("delivery_level_change:math");
    expect(rec.safety).toMatchObject({
      requiresParentApproval: true,
      affectsIEP: false,
      affectsInstructionalAccess: true,
      reversible: true,
    });
    // Decision D3: step-up and step-down recommendations are visible to parents, teachers, and designated caregivers.
    expect(rec.requiredRecipients).toEqual([
      { role: "parent" },
      { role: "teacher" },
      { role: "caregiver" },
    ]);
    // One evidence item per session, citing the counts.
    expect(rec.evidence).toHaveLength(3);
    expect(rec.evidence.every((e) => e.metric === "independent_success_rate")).toBe(true);
    // Adult-facing plain words: why, what changes, what does not.
    expect(rec.parentSummary).toMatch(/12 of 30/);
    expect(rec.parentSummary).toMatch(/without help/);
    expect(rec.parentSummary).toMatch(/grade-level goal does not change/i);
    // The learner never sees it.
    expect(rec.learnerSummary ?? null).toBeNull();
  });

  it("does not fire on ONE bad session (even when the pooled rate is below the bar)", () => {
    const recs = buildDownwardDeliveryCandidates(
      input(
        rows([
          { session: 3, correct: 6 },
          { session: 2, correct: 6 },
          { session: 1, correct: 0 },
        ]),
      ),
      NOW,
    );
    // Pooled 12/30 = 0.4 < 0.55, but only one session is low.
    expect(recs).toEqual([]);
  });

  it("does not fire with fewer than 3 sessions", () => {
    expect(
      buildDownwardDeliveryCandidates(input(rows([{ session: 2 }, { session: 1 }])), NOW),
    ).toEqual([]);
  });

  it("does not fire on supported-only struggle", () => {
    const supported = rows([
      { session: 3, supportLevel: 2, correct: 1 },
      { session: 2, supportLevel: 3, correct: 1 },
      { session: 1, hintsUsed: 3, correct: 1 },
    ]);
    expect(buildDownwardDeliveryCandidates(input(supported), NOW)).toEqual([]);
    // Supported misses next to adequate independent work are not failures.
    const mixed = rows([
      { session: 3, correct: 7 },
      { session: 3, skillId: "s2", supportLevel: 2, correct: 0 },
      { session: 2, correct: 7 },
      { session: 2, skillId: "s2", outcome: "mastered_with_support", correct: 9 },
      { session: 1, correct: 7 },
      { session: 1, skillId: "s2", hintsUsed: 1, correct: 0 },
    ]);
    expect(buildDownwardDeliveryCandidates(input(mixed), NOW)).toEqual([]);
  });

  it("does not fire when a session has fewer than 8 independently scored responses", () => {
    const thin = rows([
      { session: 3 },
      { session: 2 },
      { session: 1, attempted: 7, correct: 1 },
    ]);
    expect(buildDownwardDeliveryCandidates(input(thin), NOW)).toEqual([]);
  });

  it("does not fire when any of those sessions carries an access barrier", () => {
    const barrier = [
      ...sustainedLow(),
      ...rows([{ session: 2, skillId: "s9", outcome: "access_barrier", attempted: 3, correct: 0 }]),
    ];
    expect(buildDownwardDeliveryCandidates(input(barrier), NOW)).toEqual([]);
  });

  it("does not fire while an access_barrier finding is open for the subject", () => {
    expect(
      buildDownwardDeliveryCandidates(
        input(sustainedLow(), { openAccessBarrierSubjects: new Set(["math"]) }),
        NOW,
      ),
    ).toEqual([]);
  });

  it("does not fire at the lowest band", () => {
    expect(
      buildDownwardDeliveryCandidates(
        input(sustainedLow(), {
          currentProfile: { gradeBand: "2", deliveryLevel: "K", deliveryLevels: { math: "K" } },
        }),
        NOW,
      ),
    ).toEqual([]);
  });

  it("does not fire without a known delivery band", () => {
    expect(
      buildDownwardDeliveryCandidates(input(sustainedLow(), { currentProfile: {} }), NOW),
    ).toEqual([]);
  });

  it("reads the SUBJECT's own band before the global one", () => {
    const [rec] = buildDownwardDeliveryCandidates(
      input(sustainedLow(), {
        currentProfile: { gradeBand: "5", deliveryLevel: "5", deliveryLevels: { math: "4" } },
      }),
      NOW,
    );
    expect(rec.proposedValue).toMatchObject({ from: "4", to: "3" });
  });

  it("does not fire within the 14-day cooldown of an applied delivery-level change", () => {
    expect(
      buildDownwardDeliveryCandidates(input(sustainedLow(), { existing: [existingDeliveryRec({})] }), NOW),
    ).toEqual([]);
    // A change applied to ANOTHER subject does not block this one.
    expect(
      buildDownwardDeliveryCandidates(
        input(sustainedLow(), {
          existing: [
            existingDeliveryRec({
              proposedValue: { subjectId: "ela", subjectKey: "ela", from: "2", to: "3" },
              dedupKey: "delivery_level_change:ela",
            }),
          ],
        }),
        NOW,
      ),
    ).toHaveLength(1);
    // Outside the window it may fire again.
    const old = new Date(NOW.getTime() - 15 * DAY_MS).toISOString();
    expect(
      buildDownwardDeliveryCandidates(
        input(sustainedLow(), {
          existing: [
            existingDeliveryRec({ createdAt: old, updatedAt: old, decidedAt: old, appliedAt: old }),
          ],
        }),
        NOW,
      ),
    ).toHaveLength(1);
  });

  it("does not fire while a delivery-level change is pending, nor within 14 days of a decline", () => {
    expect(
      buildDownwardDeliveryCandidates(
        input(sustainedLow(), {
          existing: [
            existingDeliveryRec({
              status: "PENDING",
              decidedAt: null,
              appliedAt: undefined,
              createdAt: new Date(NOW.getTime() - 30 * DAY_MS).toISOString(),
            }),
          ],
        }),
        NOW,
      ),
    ).toEqual([]);
    expect(
      buildDownwardDeliveryCandidates(
        input(sustainedLow(), {
          existing: [existingDeliveryRec({ status: "DECLINED", appliedAt: undefined })],
        }),
        NOW,
      ),
    ).toEqual([]);
    // A global (subject-less) delivery change also counts for every subject.
    expect(
      buildDownwardDeliveryCandidates(
        input(sustainedLow(), {
          existing: [existingDeliveryRec({ proposedValue: "4", dedupKey: "delivery_level_change" })],
        }),
        NOW,
      ),
    ).toEqual([]);
  });

  it("blocks a downgrade after an expired upgrade until exactly day 14", () => {
    const expiresAt = NOW.toISOString();
    const existing = [existingDeliveryRec({ status: "EXPIRED", appliedAt: undefined, decidedAt: null, expiresAt })];
    expect(buildDownwardDeliveryCandidates(input(sustainedLow(), { existing }), new Date(NOW.getTime() + 14 * DAY_MS - 1))).toEqual([]);
    expect(buildDownwardDeliveryCandidates(input(sustainedLow(), { existing }), new Date(NOW.getTime() + 14 * DAY_MS))).toHaveLength(1);
  });

  it("uses only the LAST 3 sessions in the subject", () => {
    // Three old low sessions, then a recent good one: the window is
    // [low, low, good] -> no proposal.
    const recovered = rows([
      { session: 5 },
      { session: 4 },
      { session: 3 },
      { session: 1, correct: 9 },
    ]);
    expect(buildDownwardDeliveryCandidates(input(recovered), NOW)).toEqual([]);
    // Another subject's sessions never fill the math window.
    const split = rows([
      { session: 3 },
      { session: 2 },
      { session: 1, subjectKey: "ela" },
    ]);
    expect(buildDownwardDeliveryCandidates(input(split), NOW)).toEqual([]);
  });
});

describe("dead long_text_abandon_rate rule", () => {
  it("is gone: no producer emits the metric, so no rule consumes it", () => {
    const recs = generateRecommendations({
      learnerId: "lrn-down-1",
      signals: [
        { source: "lesson", metric: "long_text_abandon_rate", value: 0.9, summary: "x" },
        { source: "lesson", metric: "long_text_abandon_rate", value: 0.8, summary: "y" },
      ],
      currentProfile: {},
    });
    expect(recs.filter((r) => r.type === "delivery_level_change")).toEqual([]);
  });
});
