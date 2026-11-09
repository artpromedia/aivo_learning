/**
 * Adult-console follow-up contracts:
 *   - the per-tutor readiness grid never invents a healthy state,
 *   - the personalization-consent roll-up suppresses small cells,
 *   - the district content-certification card never invents a version.
 *
 * Everything under test is pure: aggregates fold REAL summary rows, and the
 * builders turn a source result into a view without touching a store.
 */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { AdminSourceResult } from "@aivo/admin-contracts";
import {
  buildConsentRollup,
  buildTutorReadinessGrid,
  tutorServeState,
} from "../school-builders";
import { buildContentCertificationCard } from "../district-builders";
import {
  aggregateTutorServes,
  tallyApprovalStatus,
  type PersonalizationConsentRead,
  type TutorReadinessRead,
} from "../sources/serve-provenance";
import {
  composeCertification,
  resolveServeMode,
  verifySealedScorecard,
  type LessonCertificationRead,
} from "../sources/lesson-certification-verify";

const READ_AT = "2026-08-09T12:00:00.000Z";
const WINDOW = { days: 30, since: "2026-07-10T12:00:00.000Z" };

const TUTORS = [
  { slug: "nova", name: "Nova", emoji: "🔢", subject: "Math" },
  { slug: "sage", name: "Sage", emoji: "📚", subject: "Reading & ELA" },
  { slug: "cadence", name: "Cadence", emoji: "🎵", subject: "Music" },
];

function ok<T>(data: T, source = "test"): AdminSourceResult<T> {
  return { state: "ok", data, source, readAt: READ_AT };
}
function unavailable<T>(source = "test"): AdminSourceResult<T> {
  return { state: "unavailable", data: null, source, readAt: READ_AT, retryable: true };
}

describe("serve-provenance aggregation", () => {
  it("folds the persisted provenance triple per tutor", () => {
    const read = aggregateTutorServes(
      [
        {
          tutorSlug: "nova",
          createdAt: "2026-08-08T09:00:00.000Z",
          summary: { contentSource: "generated", generationMode: "llm_preferred" },
        },
        {
          tutorSlug: "nova",
          createdAt: "2026-08-09T09:00:00.000Z",
          summary: { contentSource: "generated_reviewed", generationMode: "llm_preferred" },
        },
        {
          tutorSlug: "cadence",
          createdAt: "2026-08-09T10:00:00.000Z",
          summary: {
            contentSource: "authored_fallback",
            generationMode: "llm_preferred",
            fallbackReason: "schema_invalid",
          },
        },
      ],
      WINDOW,
    );
    const nova = read.tutors.find((t) => t.tutorSlug === "nova")!;
    expect(nova.sessions).toBe(2);
    expect(nova.bySource.map((s) => s.contentSource).sort()).toEqual(["generated", "generated_reviewed"]);
    expect(nova.generationModes).toEqual(["llm_preferred"]);
    expect(nova.fallbackReason).toBeNull();
    expect(nova.lastServedAt).toBe("2026-08-09T09:00:00.000Z");

    const cadence = read.tutors.find((t) => t.tutorSlug === "cadence")!;
    expect(cadence.fallbackReason).toBe("schema_invalid");
    expect(read.latestAt).toBe("2026-08-09T10:00:00.000Z");
  });

  it("counts a summary without provenance as UNSTAMPED — never as authored", () => {
    const read = aggregateTutorServes(
      [{ tutorSlug: "sage", createdAt: "2026-08-09T09:00:00.000Z", summary: { stars: 3 } }],
      WINDOW,
    );
    const sage = read.tutors.find((t) => t.tutorSlug === "sage")!;
    expect(sage.sessions).toBe(1);
    expect(sage.unstamped).toBe(1);
    expect(sage.bySource).toEqual([]);
    expect(tutorServeState(sage)).toBe("unstamped");
  });

  it("keeps the MOST RECENT fallback reason", () => {
    const read = aggregateTutorServes(
      [
        {
          tutorSlug: "cadence",
          createdAt: "2026-08-01T09:00:00.000Z",
          summary: { contentSource: "authored_fallback", fallbackReason: "model_unavailable" },
        },
        {
          tutorSlug: "cadence",
          createdAt: "2026-08-08T09:00:00.000Z",
          summary: { contentSource: "authored_fallback", fallbackReason: "safety_gate_failed" },
        },
      ],
      WINDOW,
    );
    expect(read.tutors[0].fallbackReason).toBe("safety_gate_failed");
  });
});

describe("tutorServeState — honesty ordering", () => {
  const base = { sessions: 0, unstamped: 0, bySource: [] as Array<{ contentSource: string; count: number }>, fallbackReason: null as string | null };

  it("no sessions is never a healthy state", () => {
    expect(tutorServeState(base)).toBe("no_recent_sessions");
  });

  it("one fallback outranks a wall of clean generated serves", () => {
    expect(
      tutorServeState({
        ...base,
        sessions: 50,
        bySource: [
          { contentSource: "generated", count: 49 },
          { contentSource: "authored_fallback", count: 1 },
        ],
      }),
    ).toBe("fallback");
  });

  it("distinguishes generated, authored and mixed serves", () => {
    expect(tutorServeState({ ...base, sessions: 3, bySource: [{ contentSource: "generated", count: 3 }] })).toBe("generated");
    expect(tutorServeState({ ...base, sessions: 3, bySource: [{ contentSource: "authored", count: 3 }] })).toBe("authored");
    expect(
      tutorServeState({
        ...base,
        sessions: 4,
        bySource: [
          { contentSource: "generated", count: 2 },
          { contentSource: "authored", count: 2 },
        ],
      }),
    ).toBe("mixed");
  });

  it("an authored serve carrying a failure reason is a fallback, not authored", () => {
    expect(
      tutorServeState({
        ...base,
        sessions: 1,
        bySource: [{ contentSource: "authored", count: 1 }],
        fallbackReason: "generation_timeout",
      }),
    ).toBe("fallback");
  });

  it("an enum this build does not classify is reported unstamped, never guessed", () => {
    expect(tutorServeState({ ...base, sessions: 1, bySource: [{ contentSource: "mystery_mode", count: 1 }] })).toBe(
      "unstamped",
    );
  });
});

describe("per-tutor readiness grid", () => {
  const read: TutorReadinessRead = aggregateTutorServes(
    [
      {
        tutorSlug: "nova",
        createdAt: "2026-08-09T09:00:00.000Z",
        summary: { contentSource: "generated", generationMode: "llm_preferred" },
      },
      {
        tutorSlug: "cadence",
        createdAt: "2026-08-09T10:00:00.000Z",
        summary: {
          contentSource: "authored_fallback",
          generationMode: "llm_preferred",
          fallbackReason: "schema_invalid",
        },
      },
    ],
    WINDOW,
  );

  it("gives EVERY canonical tutor a row and marks the silent ones honestly", () => {
    const grid = buildTutorReadinessGrid(ok(read), TUTORS)!;
    expect(grid.rows).toHaveLength(TUTORS.length);
    const sage = grid.rows.find((r) => r.tutorSlug === "sage")!;
    expect(sage.state).toBe("no_recent_sessions");
    expect(sage.sessions).toBe(0);
    expect(sage.lastServedAt).toBeNull();
    expect(sage.tone).not.toBe("ok");
    expect(grid.tutorsWithActivity).toBe(2);
  });

  it("carries the served serve-mode and the typed fallback reason", () => {
    const grid = buildTutorReadinessGrid(ok(read), TUTORS)!;
    const nova = grid.rows.find((r) => r.tutorSlug === "nova")!;
    expect(nova.state).toBe("generated");
    expect(nova.detail.params?.modes).toBe("llm_preferred");
    const cadence = grid.rows.find((r) => r.tutorSlug === "cadence")!;
    expect(cadence.state).toBe("fallback");
    expect(cadence.fallbackReason).toBe("schema_invalid");
    expect(cadence.tone).toBe("warn");
  });

  it("an unreadable source claims nothing for any tutor", () => {
    const grid = buildTutorReadinessGrid(unavailable<TutorReadinessRead>(), TUTORS)!;
    expect(grid.state).toBe("unavailable");
    for (const row of grid.rows) {
      expect(row.state).toBe("no_recent_sessions");
      expect(row.sessions).toBe(0);
    }
  });

  it("is absent entirely when the source is not in the bag", () => {
    expect(buildTutorReadinessGrid(undefined, TUTORS)).toBeNull();
  });
});

describe("personalization-consent roll-up", () => {
  it("buckets learning-profile approval statuses", () => {
    const counts = tallyApprovalStatus([
      { approvalStatus: "approved" },
      { approvalStatus: "amended" },
      { approvalStatus: "pending_parent_review" },
      { approvalStatus: "declined" },
      { approvalStatus: "something_else" },
      { approvalStatus: null },
    ]);
    expect(counts).toEqual({ learnersTotal: 6, active: 2, pending: 1, declined: 1, other: 2 });
  });

  it("renders real counts once the population clears the threshold", () => {
    const data: PersonalizationConsentRead = {
      learnersTotal: 268,
      active: 252,
      pending: 11,
      declined: 5,
      other: 0,
    };
    const view = buildConsentRollup(ok(data), 10)!;
    expect(view.rows.map((r) => r.value)).toEqual(["252", "11", "5"]);
    expect(view.suppressedCells).toEqual([]);
    expect(view.learnersTotal).toBe(268);
    expect(view.unclassified).toBe(0);
  });

  it("discloses profiles whose status is none of the three buckets", () => {
    const data: PersonalizationConsentRead = {
      learnersTotal: 40,
      active: 30,
      pending: 4,
      declined: 2,
      other: 4,
    };
    const view = buildConsentRollup(ok(data), 10)!;
    // The three rows do not sum to the population, and the card says so
    // rather than letting the reader assume they do.
    expect(view.unclassified).toBe(4);
  });

  it("withholds every subgroup below the threshold but keeps the population", () => {
    const data: PersonalizationConsentRead = {
      learnersTotal: 7,
      active: 5,
      pending: 1,
      declined: 1,
      other: 0,
    };
    const view = buildConsentRollup(ok(data), 10)!;
    expect(view.rows.every((r) => r.value === null && r.suppressed)).toBe(true);
    expect(view.suppressedCells).toEqual(["active", "pending", "declined"]);
    expect(view.learnersTotal).toBe(7);
    expect(view.unclassified).toBeNull();
    expect(view.smallCellThreshold).toBe(10);
  });

  it("an unreadable source yields NULL values, never zeros", () => {
    const view = buildConsentRollup(unavailable<PersonalizationConsentRead>(), 10)!;
    expect(view.state).toBe("unavailable");
    expect(view.rows.map((r) => r.value)).toEqual([null, null, null]);
    expect(view.rows.every((r) => r.suppressed)).toBe(false);
    expect(view.learnersTotal).toBeNull();
  });
});

describe("serve-mode resolution", () => {
  it("defaults to authored_only when nothing is configured", () => {
    expect(resolveServeMode({})).toEqual({ mode: "authored_only", raw: null, killSwitch: false });
  });

  it("an explicitly falsy kill switch forces authored_only", () => {
    expect(
      resolveServeMode({ AIVO_LESSON_SCRIPT_MODE: "llm_preferred", AIVO_FEATURE_GENERATED_LESSONS: "0" }),
    ).toEqual({ mode: "authored_only", raw: "llm_preferred", killSwitch: true });
  });

  it("an unknown value is NOT normalized away", () => {
    const resolved = resolveServeMode({ AIVO_LESSON_SCRIPT_MODE: "llm_someday" });
    expect(resolved.mode).toBeNull();
    expect(resolved.raw).toBe("llm_someday");
  });
});

// A sealed card, built exactly the way the platform seals one.
function sealed(body: Record<string, unknown>): string {
  const sortKeys = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) out[k] = sortKeys((v as Record<string, unknown>)[k]);
      return out;
    }
    return v;
  };
  const sha256 = createHash("sha256").update(JSON.stringify(sortKeys(body))).digest("hex");
  return JSON.stringify({ ...body, sha256 });
}

const CARD_BODY = {
  schemaVersion: 1,
  status: "certified",
  boundModelPolicy: "lesson-model-policy/1.0.0",
  promptVersion: "lesson-shell/1.1.0",
  lessonSchemaVersion: "lesson-script/1",
  evaluatorVersion: "lesson-eval/4",
  sealedAt: "2026-08-01T00:00:00.000Z",
};

describe("sealed scorecard verification", () => {
  it("accepts a correctly sealed card and reads its identity", () => {
    const verdict = verifySealedScorecard(sealed(CARD_BODY));
    expect(verdict.ok).toBe(true);
    expect(verdict.identity).toEqual({
      modelPolicy: "lesson-model-policy/1.0.0",
      promptFamily: "lesson-shell/1.1.0",
      schema: "lesson-script/1",
      evaluator: "lesson-eval/4",
    });
    expect(verdict.sealedAt).toBe("2026-08-01T00:00:00.000Z");
  });

  it("rejects a card edited after sealing and reveals NO versions", () => {
    const tampered = JSON.parse(sealed(CARD_BODY)) as Record<string, unknown>;
    tampered.evaluatorVersion = "lesson-eval/9";
    const verdict = verifySealedScorecard(JSON.stringify(tampered));
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toBe("seal_mismatch");
    expect(verdict.identity).toEqual({ modelPolicy: null, promptFamily: null, schema: null, evaluator: null });
  });

  it("rejects an unsealed document", () => {
    expect(verifySealedScorecard(JSON.stringify(CARD_BODY)).reason).toBe("seal_missing");
    expect(verifySealedScorecard("{not json").reason).toBe("invalid_json");
    expect(verifySealedScorecard(null).reason).toBe("unreadable");
  });
});

describe("district content-certification card", () => {
  function cardFor(env: Record<string, string | undefined>, raw: string | null | undefined) {
    const resolved = resolveServeMode(env);
    const verdict = raw === undefined ? null : verifySealedScorecard(raw);
    const data: LessonCertificationRead = composeCertification(resolved, verdict);
    return buildContentCertificationCard(ok(data))!;
  }

  it("says NOT YET CERTIFIED (never a version) when no scorecard is mounted", () => {
    const card = cardFor({ AIVO_LESSON_SCRIPT_MODE: "llm_preferred" }, undefined);
    expect(card.certification).toBe("not_certified");
    expect(card.fields.map((f) => f.value)).toEqual([null, null, null, null]);
    expect(card.reasonLabel?.key).toBe("admin.district.certification.reason.path_unset");
  });

  it("an authored_only deployment needs no scorecard and still shows the rollback rule", () => {
    const card = cardFor({}, undefined);
    expect(card.certification).toBe("not_required");
    expect(card.serveModeLabel.key).toBe("admin.district.certification.mode.authored_only");
    expect(card.rollbackNote.key).toBe("admin.district.certification.rollback");
  });

  it("renders the sealed identity when — and only when — the seal verifies", () => {
    const card = cardFor({ AIVO_LESSON_SCRIPT_MODE: "llm_preferred" }, sealed(CARD_BODY));
    expect(card.certification).toBe("certified");
    expect(card.fields.map((f) => f.value)).toEqual([
      "lesson-model-policy/1.0.0",
      "lesson-shell/1.1.0",
      "lesson-script/1",
      "lesson-eval/4",
    ]);
    expect(card.sealedAt).toBe("2026-08-01T00:00:00.000Z");
    expect(card.reasonLabel).toBeNull();

    const tampered = JSON.parse(sealed(CARD_BODY)) as Record<string, unknown>;
    tampered.promptVersion = "lesson-shell/9.9.9";
    const broken = cardFor({ AIVO_LESSON_SCRIPT_MODE: "llm_preferred" }, JSON.stringify(tampered));
    expect(broken.certification).toBe("not_certified");
    expect(broken.fields.map((f) => f.value)).toEqual([null, null, null, null]);
  });

  it("shows an unrecognized serve mode verbatim instead of claiming authored_only", () => {
    const card = cardFor({ AIVO_LESSON_SCRIPT_MODE: "llm_someday" }, undefined);
    expect(card.serveModeLabel.key).toBe("admin.district.certification.mode.unrecognized");
    expect(card.serveModeRaw).toBe("llm_someday");
  });

  it("is absent entirely when the source is not in the bag", () => {
    expect(buildContentCertificationCard(undefined)).toBeNull();
  });
});
