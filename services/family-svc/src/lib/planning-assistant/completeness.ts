/**
 * Planning Assistant — deterministic publication-completeness checker
 * (WS7). The AI may PHRASE the question; THIS module decides what is
 * missing. Every required publication fact resolves to exactly one of the
 * closed statuses (mirrors the FactStatus vocabulary in ai-svc and the
 * design's Stage-2 fact stamps):
 *
 *   present · inferred_needs_confirmation · missing · conflicting ·
 *   invalid · not_applicable
 *
 * Inputs are the REAL persisted rows (version + units + confirmations
 * recorded on the assistant session's context snapshot) — never model
 * claims.
 */

export type FactStatusValue =
  | "present"
  | "inferred_needs_confirmation"
  | "missing"
  | "conflicting"
  | "invalid"
  | "not_applicable";

export interface FactCheck {
  fact: string;
  status: FactStatusValue;
  detail: string | null;
}

export interface CompletenessInput {
  version: {
    title: string | null;
    subject: string | null;
    gradeLevel: string | null;
    academicYear: string | null;
    termCount: number | null;
    status: string;
  } | null;
  units: Array<{
    title: string | null;
    termNumber: number | null;
    durationWeeks: number | null;
    objectives: Array<{ text: string; standards: Array<{ code: string; validationStatus: string }> }>;
    pacingStart: string | null;
    pacingEnd: string | null;
  }>;
  /** Facts the teacher explicitly confirmed in this session (fact keys). */
  confirmedFacts: readonly string[];
  /** Facts the parser INFERRED (from parse hints/provenance), by key. */
  inferredFacts: readonly string[];
  /** Whether an effective school calendar exists for pacing checks. */
  calendarAvailable: boolean;
}

export const PUBLICATION_FACTS = [
  "title",
  "subject",
  "grade_range",
  "academic_year",
  "term_count",
  "units",
  "objectives",
  "standards",
  "pacing_dates",
  "school_calendar",
] as const;
export type PublicationFact = (typeof PUBLICATION_FACTS)[number];

const SUBJECTS = new Set([
  "math", "reading", "writing", "science", "social-studies", "social_studies",
  "ela", "history", "coding", "speech", "sel", "art", "other",
]);

function scalarFact(
  fact: PublicationFact,
  value: string | number | null,
  input: CompletenessInput,
  opts: { validate?: (v: string) => string | null } = {},
): FactCheck {
  const confirmed = input.confirmedFacts.includes(fact);
  const inferred = input.inferredFacts.includes(fact);
  if (value === null || value === undefined || String(value).trim() === "") {
    return { fact, status: "missing", detail: null };
  }
  const problem = opts.validate ? opts.validate(String(value)) : null;
  if (problem) return { fact, status: "invalid", detail: problem };
  if (confirmed) return { fact, status: "present", detail: String(value) };
  if (inferred) {
    return {
      fact,
      status: "inferred_needs_confirmation",
      detail: String(value),
    };
  }
  return { fact, status: "present", detail: String(value) };
}

/**
 * Classify every publication fact. Pure and exhaustive: exactly one entry
 * per PUBLICATION_FACTS key, always in that order.
 */
export function checkCompleteness(input: CompletenessInput): FactCheck[] {
  const v = input.version;
  const out: FactCheck[] = [];

  out.push(scalarFact("title", v?.title ?? null, input));
  out.push(
    scalarFact("subject", v?.subject ?? null, input, {
      validate: (s) =>
        SUBJECTS.has(s.toLowerCase()) ? null : `"${s}" is not a recognized subject`,
    }),
  );
  out.push(
    scalarFact("grade_range", v?.gradeLevel ?? null, input, {
      validate: (g) =>
        /^(K|[0-9]|1[0-2])(\s*[-–]\s*(K|[0-9]|1[0-2]))?$/i.test(g.trim())
          ? null
          : `"${g}" is not a K-12 grade or range`,
    }),
  );
  out.push(scalarFact("academic_year", v?.academicYear ?? null, input));
  out.push(
    scalarFact("term_count", v?.termCount ?? null, input, {
      validate: (t) => {
        const n = Number(t);
        return Number.isInteger(n) && n >= 1 && n <= 12
          ? null
          : `term count ${t} is out of range (1..12)`;
      },
    }),
  );

  // Units: existence + term consistency with the declared term count.
  if (input.units.length === 0) {
    out.push({ fact: "units", status: "missing", detail: null });
  } else {
    const declared = Number(v?.termCount ?? 0);
    const maxTerm = Math.max(...input.units.map((u) => Number(u.termNumber ?? 1)));
    if (declared >= 1 && maxTerm > declared) {
      out.push({
        fact: "units",
        status: "conflicting",
        detail: `units reference term ${maxTerm} but the version declares ${declared} term(s)`,
      });
    } else {
      out.push({
        fact: "units",
        status: "present",
        detail: `${input.units.length} unit(s)`,
      });
    }
  }

  // Objectives: every unit needs at least one.
  const unitsWithoutObjectives = input.units.filter(
    (u) => u.objectives.filter((o) => o.text.trim()).length === 0,
  );
  if (input.units.length === 0) {
    out.push({ fact: "objectives", status: "missing", detail: null });
  } else if (unitsWithoutObjectives.length > 0) {
    out.push({
      fact: "objectives",
      status: "missing",
      detail: `${unitsWithoutObjectives.length} unit(s) have no learning objective`,
    });
  } else {
    const total = input.units.reduce((n, u) => n + u.objectives.length, 0);
    out.push({ fact: "objectives", status: "present", detail: `${total} objective(s)` });
  }

  // Standards: publication-blocking when any code is catalogue-invalid;
  // pending codes need confirmation (the PublishSheet ack policy).
  const allStandards = input.units.flatMap((u) =>
    u.objectives.flatMap((o) => o.standards),
  );
  if (allStandards.length === 0) {
    out.push({
      fact: "standards",
      status: input.confirmedFacts.includes("standards")
        ? "not_applicable"
        : "inferred_needs_confirmation",
      detail:
        "no standard codes are mapped — confirm the curriculum intentionally has none",
    });
  } else if (allStandards.some((s) => s.validationStatus === "invalid")) {
    const bad = allStandards.filter((s) => s.validationStatus === "invalid");
    out.push({
      fact: "standards",
      status: "invalid",
      detail: `${bad.length} code(s) failed catalogue validation`,
    });
  } else if (allStandards.some((s) => s.validationStatus !== "valid")) {
    const pending = allStandards.filter((s) => s.validationStatus !== "valid");
    out.push({
      fact: "standards",
      status: "inferred_needs_confirmation",
      detail: `${pending.length} code(s) await catalogue validation`,
    });
  } else {
    out.push({
      fact: "standards",
      status: "present",
      detail: `${allStandards.length} code(s) catalogue-valid`,
    });
  }

  // Pacing dates: optional overall, but a partial range is conflicting.
  const dated = input.units.filter((u) => u.pacingStart || u.pacingEnd);
  const halfDated = dated.filter((u) => !u.pacingStart || !u.pacingEnd);
  if (dated.length === 0) {
    out.push({
      fact: "pacing_dates",
      status: input.confirmedFacts.includes("pacing_dates")
        ? "not_applicable"
        : "missing",
      detail: "no unit carries pacing dates",
    });
  } else if (halfDated.length > 0) {
    out.push({
      fact: "pacing_dates",
      status: "conflicting",
      detail: `${halfDated.length} unit(s) have only one of start/end`,
    });
  } else {
    out.push({ fact: "pacing_dates", status: "present", detail: `${dated.length} unit(s) dated` });
  }

  out.push(
    input.calendarAvailable
      ? { fact: "school_calendar", status: "present", detail: "effective calendar resolved" }
      : {
          fact: "school_calendar",
          status: input.confirmedFacts.includes("school_calendar")
            ? "not_applicable"
            : "missing",
          detail: "no effective school calendar — pacing simulation is unavailable",
        },
  );

  return out;
}

/** Facts that must be `present`/`not_applicable` before READY_FOR_REVIEW. */
export function blockingFacts(checks: readonly FactCheck[]): FactCheck[] {
  return checks.filter(
    (c) => c.status === "missing" || c.status === "conflicting" || c.status === "invalid",
  );
}
