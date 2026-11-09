/**
 * Normalization validation gates — every gate FAILS CLOSED. A draft that
 * trips any gate never becomes a curriculum_versions row; the run fails
 * with the full issue list so the failure is diagnosable, and nothing
 * partial is persisted.
 *
 * Grade-band resolution rides the SAME registry the rest of the platform
 * uses (@aivo/scoring resolveSchemeGradeBand, GL-A4-3): an unresolvable
 * native band is a gate failure here exactly as it is a build failure in
 * the snapshot compiler — unroutable content must not enter review.
 */
import { resolveSchemeGradeBand } from "@aivo/scoring";
import {
  licenseBlockers,
  type CurriculumSourceDescriptor,
} from "@aivo/curriculum-source-contract";
import type { CanonicalCurriculumDraft, ParsedAuthorityDocument } from "../types.js";

export interface GateIssue {
  code: string;
  detail: string;
}

export interface GateContext {
  descriptor: CurriculumSourceDescriptor;
  parsed: ParsedAuthorityDocument;
  /** Previous successful draft (content-comparison baseline); null on first sync. */
  previousDraft: CanonicalCurriculumDraft | null;
  nowIso: string;
  /** Shrink/growth tripwires, overridable per test. */
  thresholds?: { maxShrinkRatio?: number; maxGrowthRatio?: number };
}

const SUBJECT_RE = /^[a-z][a-z0-9-]{1,39}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Default tripwires: >50% shrink or >4x growth of statement count. */
const DEFAULT_MAX_SHRINK_RATIO = 0.5;
const DEFAULT_MAX_GROWTH_RATIO = 4;

function countObjectives(draft: CanonicalCurriculumDraft): number {
  let n = 0;
  for (const s of draft.subjects) for (const u of s.units) n += u.objectives.length;
  return n;
}

/**
 * Validate a normalized draft. Returns every problem; an empty list is the
 * only pass. Callers must treat ANY issue as terminal for the run.
 */
export function validateCanonicalDraft(
  draft: CanonicalCurriculumDraft,
  ctx: GateContext,
): GateIssue[] {
  const issues: GateIssue[] = [];
  const d = ctx.descriptor;

  // --- Schema + version drift --------------------------------------------
  if (draft.draftVersion !== 1) {
    issues.push({ code: "schema_drift", detail: `draftVersion=${String(draft.draftVersion)}` });
  }
  if (ctx.parsed.schemaVersion !== 1) {
    issues.push({ code: "schema_drift", detail: `parsed.schemaVersion=${String(ctx.parsed.schemaVersion)}` });
  }
  if (draft.parserVersion !== d.parserVersion) {
    issues.push({
      code: "parser_version_drift",
      detail: `draft=${draft.parserVersion} descriptor=${d.parserVersion}`,
    });
  }
  if (draft.normalizerVersion !== d.normalizerVersion) {
    issues.push({
      code: "normalizer_version_drift",
      detail: `draft=${draft.normalizerVersion} descriptor=${d.normalizerVersion}`,
    });
  }

  // --- Identity gates ------------------------------------------------------
  if (draft.frameworkCode !== d.frameworkCode) {
    issues.push({
      code: "framework_identity_mismatch",
      detail: `draft=${draft.frameworkCode} descriptor=${d.frameworkCode}`,
    });
  }
  if (draft.jurisdiction !== d.jurisdiction) {
    issues.push({
      code: "jurisdiction_mismatch",
      detail: `draft=${draft.jurisdiction} descriptor=${d.jurisdiction}`,
    });
  }
  if (!d.supportedLocales.includes(draft.locale)) {
    issues.push({ code: "unsupported_locale", detail: draft.locale });
  }

  // --- License (fail closed even though the engine gated earlier) ----------
  const licIssues = licenseBlockers(draft.license, ctx.nowIso);
  for (const b of licIssues) {
    issues.push({ code: `unlicensed_content:${b.code}`, detail: b.detail ?? "" });
  }

  // --- Subjects ------------------------------------------------------------
  if (draft.subjects.length === 0) {
    issues.push({ code: "empty_draft", detail: "no subjects" });
  }
  const seenSubjects = new Set<string>();
  const seenObjectiveKeys = new Set<string>();
  const seenUpstreamIds = new Set<string>();

  for (const subject of draft.subjects) {
    if (!SUBJECT_RE.test(subject.subject)) {
      issues.push({ code: "subject_not_canonical", detail: subject.subject });
    }
    if (!d.subjectScope.includes(subject.subject)) {
      issues.push({ code: "subject_out_of_scope", detail: subject.subject });
    }
    if (seenSubjects.has(subject.subject)) {
      issues.push({ code: "duplicate_subject", detail: subject.subject });
    }
    seenSubjects.add(subject.subject);

    if (subject.units.length === 0) {
      issues.push({ code: "empty_subject", detail: subject.subject });
    }
    if (subject.normalizedGradeBands.length === 0) {
      issues.push({ code: "invalid_grade_span", detail: `${subject.subject}: no normalized bands` });
    }
    for (const dateField of ["effectiveFrom", "effectiveTo"] as const) {
      const v = subject[dateField];
      if (v !== undefined && !DATE_RE.test(v)) {
        issues.push({ code: "invalid_effective_date", detail: `${subject.subject}.${dateField}=${v}` });
      }
    }
    if (
      subject.effectiveFrom !== undefined &&
      subject.effectiveTo !== undefined &&
      subject.effectiveTo <= subject.effectiveFrom
    ) {
      issues.push({ code: "invalid_effective_window", detail: subject.subject });
    }

    const unitKeys = new Set<string>();
    for (const unit of subject.units) {
      if (unitKeys.has(unit.unitKey)) {
        issues.push({ code: "duplicate_unit_key", detail: `${subject.subject}/${unit.unitKey}` });
      }
      unitKeys.add(unit.unitKey);
      if (!unit.title.trim()) {
        issues.push({ code: "empty_unit_title", detail: `${subject.subject}/${unit.unitKey}` });
      }

      for (const obj of unit.objectives) {
        if (!obj.upstreamId.trim()) {
          issues.push({ code: "missing_upstream_id", detail: obj.objectiveKey });
        } else if (seenUpstreamIds.has(obj.upstreamId)) {
          issues.push({ code: "duplicate_upstream_id", detail: obj.upstreamId });
        } else {
          seenUpstreamIds.add(obj.upstreamId);
        }
        if (seenObjectiveKeys.has(obj.objectiveKey)) {
          issues.push({ code: "duplicate_objective_key", detail: obj.objectiveKey });
        }
        seenObjectiveKeys.add(obj.objectiveKey);

        if (!obj.officialText.trim()) {
          issues.push({ code: "empty_statement", detail: obj.objectiveKey });
        }

        // Grade-scheme resolution: every native band must resolve, and the
        // stored normalized projection must MATCH the registry's answer.
        if (obj.nativeGradeBands.length === 0) {
          issues.push({ code: "missing_grade_band", detail: obj.objectiveKey });
        }
        const expectedBands = new Set<string>();
        for (const native of obj.nativeGradeBands) {
          const res = resolveSchemeGradeBand(native, d.nativeGradeScheme);
          if (res.status === "scheme-not-mapped") {
            issues.push({ code: "grade_scheme_not_mapped", detail: d.nativeGradeScheme });
          } else if (res.status === "label-not-recognized") {
            issues.push({
              code: "grade_band_unresolvable",
              detail: `${obj.objectiveKey}: '${native}' not in ${d.nativeGradeScheme}`,
            });
          } else {
            for (const b of res.bands) expectedBands.add(b);
          }
        }
        if (
          expectedBands.size > 0 &&
          (obj.normalizedGradeBands.length !== expectedBands.size ||
            !obj.normalizedGradeBands.every((b) => expectedBands.has(b)))
        ) {
          issues.push({
            code: "normalized_bands_mismatch",
            detail: `${obj.objectiveKey}: stored [${obj.normalizedGradeBands.join(",")}] != registry [${[...expectedBands].join(",")}]`,
          });
        }
      }
    }
  }

  // --- Referential integrity + cycles across the whole draft ---------------
  const allKeys = seenObjectiveKeys;
  const prereqGraph = new Map<string, string[]>();
  for (const subject of draft.subjects) {
    for (const unit of subject.units) {
      for (const obj of unit.objectives) {
        for (const p of obj.prerequisiteKeys) {
          if (!allKeys.has(p)) {
            issues.push({
              code: "unknown_prerequisite",
              detail: `${obj.objectiveKey} -> ${p}`,
            });
          }
        }
        prereqGraph.set(obj.objectiveKey, obj.prerequisiteKeys);
      }
    }
  }
  const cycle = findCycle(prereqGraph);
  if (cycle !== null) {
    issues.push({ code: "prerequisite_cycle", detail: cycle.join(" -> ") });
  }

  // --- Disappeared subjects -------------------------------------------------
  // A subject present in the previous sync but absent from the candidate
  // has no candidate draft to hang a removal diff on — the engine's
  // per-subject diff loop could not represent it, so it would vanish
  // SILENTLY. An authority dropping an entire subject is exactly the
  // "unexpected source change" a human must look at: fail closed.
  if (ctx.previousDraft !== null) {
    const candidateSubjects = new Set(draft.subjects.map((s) => s.subject));
    for (const prevSubject of ctx.previousDraft.subjects) {
      if (!candidateSubjects.has(prevSubject.subject)) {
        issues.push({ code: "subject_disappeared", detail: prevSubject.subject });
      }
    }
  }

  // --- Content shrink/growth tripwire vs the previous draft ----------------
  if (ctx.previousDraft !== null) {
    const prev = countObjectives(ctx.previousDraft);
    const next = countObjectives(draft);
    const maxShrink = ctx.thresholds?.maxShrinkRatio ?? DEFAULT_MAX_SHRINK_RATIO;
    const maxGrowth = ctx.thresholds?.maxGrowthRatio ?? DEFAULT_MAX_GROWTH_RATIO;
    if (prev > 0 && next < prev * maxShrink) {
      issues.push({
        code: "content_shrink_exceeded",
        detail: `${prev} -> ${next} objectives (floor ${Math.ceil(prev * maxShrink)})`,
      });
    }
    if (prev > 0 && next > prev * maxGrowth) {
      issues.push({
        code: "content_growth_exceeded",
        detail: `${prev} -> ${next} objectives (ceiling ${Math.floor(prev * maxGrowth)})`,
      });
    }
  }

  return issues;
}

/** First cycle found in the prerequisite graph, or null. Iterative DFS. */
function findCycle(graph: Map<string, string[]>): string[] | null {
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>();
  const parent = new Map<string, string>();
  for (const key of graph.keys()) color.set(key, WHITE);

  for (const start of graph.keys()) {
    if (color.get(start) !== WHITE) continue;
    const stack: Array<{ node: string; edgeIndex: number }> = [{ node: start, edgeIndex: 0 }];
    color.set(start, GRAY);
    while (stack.length > 0) {
      const frame = stack[stack.length - 1]!;
      const edges = graph.get(frame.node) ?? [];
      if (frame.edgeIndex >= edges.length) {
        color.set(frame.node, BLACK);
        stack.pop();
        continue;
      }
      const next = edges[frame.edgeIndex]!;
      frame.edgeIndex += 1;
      if (!graph.has(next)) continue; // unknown prereq reported separately
      const c = color.get(next);
      if (c === GRAY) {
        // Reconstruct the cycle from the stack.
        const cycle = [next];
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          cycle.push(stack[i]!.node);
          if (stack[i]!.node === next) break;
        }
        return cycle.reverse();
      }
      if (c === WHITE) {
        color.set(next, GRAY);
        parent.set(next, frame.node);
        stack.push({ node: next, edgeIndex: 0 });
      }
    }
  }
  return null;
}
