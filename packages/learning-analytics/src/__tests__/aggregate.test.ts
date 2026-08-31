import { describe, it, expect } from "vitest";
import {
  firstMeaningfulActivity,
  lessonCompletionByChannel,
  returnFromBreak,
  focusSafety,
  accessibilityOutcomes,
  helpUse,
  interestOptOutHonored,
  voluntaryReturn,
} from "../aggregate.js";
import { SUPPRESSED_TOKEN, type CohortDimensions } from "../cohorts.js";
import type { LearningEventRow, ServerOutcomeRecord } from "../events.js";

const COHORT: CohortDimensions = {
  ageBand: "g3_5",
  profile: "supported",
  inputMethod: "touch",
  locale: "en",
  deviceClass: "ios_tablet",
  context: "home",
};

function row(name: string, o: Partial<LearningEventRow> & { sessionKey: string; cohortKey: string }): LearningEventRow {
  return {
    name,
    occurredAt: o.occurredAt ?? "2026-08-01T10:00:00.000Z",
    serverAt: o.serverAt ?? "2026-08-01T10:00:01.000Z",
    sessionKey: o.sessionKey,
    cohortKey: o.cohortKey,
    cohort: o.cohort ?? COHORT,
    props: o.props ?? {},
  };
}

function outcome(kind: ServerOutcomeRecord["kind"], o: Partial<ServerOutcomeRecord> & { sessionKey: string; cohortKey: string }): ServerOutcomeRecord {
  return {
    kind,
    confirmedAt: o.confirmedAt ?? "2026-08-01T10:05:00.000Z",
    sessionKey: o.sessionKey,
    cohortKey: o.cohortKey,
    cohort: o.cohort ?? COHORT,
    attributes: o.attributes ?? {},
  };
}

describe("M2 first meaningful activity — server authority", () => {
  it("counts only server-confirmed completions, never a client event", () => {
    // 10 learners, each a first session. 7 have a SERVER-confirmed completion.
    const sessions: LearningEventRow[] = [];
    const confirmed: ServerOutcomeRecord[] = [];
    for (let i = 0; i < 10; i++) {
      const s = `sess-${i}`;
      const c = `cohort-${i}`;
      sessions.push(row("learner_session_started", { sessionKey: s, cohortKey: c }));
      if (i < 7) confirmed.push(outcome("lesson_completed", { sessionKey: s, cohortKey: c }));
    }
    // Learner 9 emits a CLIENT lesson_completed event — it must NOT count.
    sessions.push(row("lesson_completed", { sessionKey: "sess-9", cohortKey: "cohort-9" }));

    const agg = firstMeaningfulActivity(sessions, confirmed);
    expect(agg.overall.numerator).toBe(7);
    expect(agg.overall.denominator).toBe(10);
    expect(agg.overall.value).toBeCloseTo(0.7);
  });

  it("suppresses a cell grounded in fewer than k learners", () => {
    const sessions: LearningEventRow[] = [];
    const confirmed: ServerOutcomeRecord[] = [];
    for (let i = 0; i < 3; i++) {
      const s = `s${i}`;
      const c = `c${i}`;
      sessions.push(row("learner_session_started", { sessionKey: s, cohortKey: c }));
      confirmed.push(outcome("lesson_completed", { sessionKey: s, cohortKey: c }));
    }
    const agg = firstMeaningfulActivity(sessions, confirmed);
    expect(agg.overall.value).toBe(SUPPRESSED_TOKEN);
    expect(agg.cells[0].value).toBe(SUPPRESSED_TOKEN);
  });
});

describe("M5 lesson completion — evidence channels never merged", () => {
  it("reports independent and supported channels separately", () => {
    const starts: LearningEventRow[] = [];
    const confirmed: ServerOutcomeRecord[] = [];
    for (let i = 0; i < 12; i++) {
      const s = `s${i}`;
      const c = `c${i}`;
      starts.push(row("lesson_started", { sessionKey: s, cohortKey: c, props: { item: "lesson_a" } }));
      // even learners complete independently; odd learners complete supported
      const channel = i % 2 === 0 ? "independent" : "supported";
      if (i < 10) {
        confirmed.push(outcome("lesson_completed", { sessionKey: s, cohortKey: c, attributes: { item: "lesson_a", evidenceChannel: channel } }));
      }
    }
    const { independent, supported } = lessonCompletionByChannel(starts, confirmed);
    // The two aggregates are distinct objects and never combined.
    expect(independent.overall.numerator).toBeGreaterThan(0);
    expect(supported.overall.numerator).toBeGreaterThan(0);
    expect(independent.overall.numerator + supported.overall.numerator).toBe(10);
  });
});

describe("M10 successful return from break", () => {
  it("counts returned/completed over all break ends, excluding final-2-min", () => {
    const rows: LearningEventRow[] = [];
    for (let i = 0; i < 10; i++) {
      rows.push(row("break_completed", { sessionKey: `s${i}`, cohortKey: `c${i}`, props: { outcome: i < 8 ? "returned" : "exited" } }));
    }
    rows.push(row("break_completed", { sessionKey: "sx", cohortKey: "cx", props: { state: "session_end", outcome: "exited" } }));
    const agg = returnFromBreak(rows);
    expect(agg.overall.denominator).toBe(10); // final-2-min excluded
    expect(agg.overall.value).toBeCloseTo(0.8);
  });
});

describe("M19 Focus safety", () => {
  it("computes exit-honored rate and counts false releases", () => {
    const rows: LearningEventRow[] = [];
    for (let i = 0; i < 10; i++) {
      rows.push(row("focus_release", { sessionKey: `s${i}`, cohortKey: `c${i}`, props: { bucket: i < 9 ? "lt_30s" : "lt_2m", reason: "learner_action" } }));
    }
    rows.push(row("focus_release", { sessionKey: "sq", cohortKey: "cq", props: { reason: "quarantine", bucket: "lt_2m" } }));
    const { exitHonored, falseReleases } = focusSafety(rows);
    expect(exitHonored.overall.numerator).toBe(9);
    expect(falseReleases).toBe(1);
  });
});

describe("accessibility outcomes — never infers disability", () => {
  it("reports per-AT session coverage and failure hotspots", () => {
    const rows: LearningEventRow[] = [];
    for (let i = 0; i < 11; i++) {
      rows.push(row("at_active", { sessionKey: `s${i}`, cohortKey: `c${i}`, props: { method: "switch" } }));
    }
    rows.push(row("at_failure", { sessionKey: "s0", cohortKey: "c0", props: { method: "switch", id: "lesson" } }));
    const out = accessibilityOutcomes(rows);
    const sw = out.find((o) => o.inputMethod === "switch");
    expect(sw?.sessionsUsing).toBe(11);
    expect(sw?.failures).toBe(1);
    expect(sw?.suppressed).toBe(false);
  });
});

describe("M8 help use — capability, success = found and resolved", () => {
  it("computes findability and efficacy", () => {
    const rows: LearningEventRow[] = [];
    for (let i = 0; i < 10; i++) {
      rows.push(row("support_shown", { sessionKey: `s${i}`, cohortKey: `c${i}`, props: { foundVia: i < 9 ? "persistent_button" : "search" } }));
      rows.push(row("support_used", { sessionKey: `s${i}`, cohortKey: `c${i}`, props: { outcome: i < 8 ? "continued" : "exited" } }));
    }
    const { findability, efficacy } = helpUse(rows);
    expect(findability.overall.value).toBeCloseTo(0.9);
    expect(efficacy.overall.value).toBeCloseTo(0.8);
  });
});

describe("M13 interest opt-out honoring — zero tolerance", () => {
  it("computes the honored share", () => {
    const rows: LearningEventRow[] = [];
    for (let i = 0; i < 10; i++) {
      rows.push(row("interest_opt_out", { sessionKey: `s${i}`, cohortKey: `c${i}`, props: { honored: i < 10 ? "immediate" : "not_honored" } }));
    }
    const agg = interestOptOutHonored(rows);
    expect(agg.overall.value).toBe(1);
  });
});

describe("M14 voluntary return — via cohort key only", () => {
  it("links weeks by the pseudonymous cohort key", () => {
    const weekOf = (iso: string) => iso.slice(0, 7); // YYYY-MM as a coarse bucket
    const rows: LearningEventRow[] = [];
    for (let i = 0; i < 12; i++) {
      const c = `c${i}`;
      rows.push(row("learner_session_started", { sessionKey: `w1-${i}`, cohortKey: c, occurredAt: "2026-07-05T10:00:00.000Z", props: { entry: "self" } }));
      if (i < 6) rows.push(row("learner_session_started", { sessionKey: `w2-${i}`, cohortKey: c, occurredAt: "2026-08-05T10:00:00.000Z", props: { entry: "self" } }));
    }
    const agg = voluntaryReturn(rows, weekOf);
    expect(agg.overall.denominator).toBe(12);
    expect(agg.overall.numerator).toBe(6);
  });
});
