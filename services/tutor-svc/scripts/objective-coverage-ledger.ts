/**
 * PF03 — objective-coverage ledger for the 14 canonical tutors.
 *
 * For every tutor, every content pack the agent planner may use (tutor
 * defaults + starter, the same order the plan route tries), and every
 * declared functioning level: can the objective-bound planner teach a skill
 * through instruction → guided → independent → transfer → reflection with
 * content this learner can respond to? It prints the ledger as Markdown so
 * the coverage claim is regenerated from source, never hand-edited:
 *
 *   npx tsx scripts/objective-coverage-ledger.ts > ../../docs/adaptive-learning/tutor-objective-coverage-ledger.md
 *
 * Two content bases are reported SEPARATELY and never merged into one claim:
 *   - reviewed only — the sealed, human-reviewed packs (unchanged semantics);
 *   - draft-inclusive — the same packs with their agent-authored draft
 *     supplements layered on (src/content-packs/draft-supplements.ts). That
 *     content is "draft — pending human review": it is served only when
 *     AIVO_DRAFT_TUTOR_CONTENT allows, and never counts as reviewed coverage.
 *
 * Objective counts call `composeLearningPlan` with `objectiveSkillIds:
 * [skillId]` for every skill a pack carries and keep only plans that
 * succeed. Two objectives are "unrelated" when neither is in the other's
 * transitive prerequisite closure across the tutor's skill graphs.
 *
 * The adaptive state uses level-default response methods (no individual
 * profile) — a learner with documented individual methods can see a
 * different (usually narrower) result. Nothing here is a learner outcome
 * or a model qualification; it is a content-sufficiency fact.
 */
import { getSeededPack, type ContentPack } from "@aivo/content-pack";
import type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";
import { getStarterContentPack } from "../src/content-packs/index.js";
import {
  DRAFT_PACK_SUPPLEMENTS,
  withDraftSupplements,
  type DraftSupplementProvenance,
} from "../src/content-packs/draft-supplements.js";
import { DRAFT_COVERAGE_NOTES } from "../src/content-packs/drafts/coverage-notes.js";
import { listTutorDefinitions } from "../src/modes/registry.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { composeLearningPlan, graphsForDefinition, PlannerError } from "../src/agent/planner.js";

const LEVELS: TutorFunctioningLevel[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];
const ABBR: Record<string, string> = {
  STANDARD: "STD",
  SUPPORTED: "SUP",
  LOW_VERBAL: "LV",
  NON_VERBAL: "NV",
  PRE_SYMBOLIC: "PS",
};
const OWNER = "Curriculum review (content authoring)";
const NOW = () => new Date("2026-10-19T00:00:00Z");
/** Distinct, unrelated complete objectives the product spec asks for. */
const REQUIRED_OBJECTIVES = 2;

interface Cell {
  ok: boolean;
  detail: string;
  /** The plan cites draft (pending-review) activities. */
  usesDraft: boolean;
}

function tryPlan(
  tutorKey: string,
  def: TutorDefinition,
  pack: ContentPack,
  level: TutorFunctioningLevel,
  draft: DraftSupplementProvenance | null,
  objectiveSkillIds?: string[],
): Cell {
  if (!def.functioningLevels.includes(level)) return { ok: false, detail: "level not declared", usesDraft: false };
  const pedagogyPack = getPedagogyPack(tutorKey);
  if (!pedagogyPack) return { ok: false, detail: "no pedagogy pack", usesDraft: false };
  try {
    const adaptiveState = buildAdaptiveStateV2({
      brainContext: { grade_band: pack.gradeBand, functioning_level_profile: { level } },
      functioningLevel: level,
      def,
      aiPersonalizationConsent: false,
      now: NOW,
    });
    const plan = composeLearningPlan({
      tutorKey: tutorKey as never,
      def,
      pedagogyPack,
      contentPack: pack,
      adaptiveState,
      tenantId: "ledger",
      learnerId: "ledger",
      tutorProfileVersion: "ledger",
      // Scaffold bands are listed as such below; the content question is the same.
      allowScaffold: true,
      objectiveSkillIds,
      draftSupplement: draft,
      now: NOW,
      idFactory: () => "ledger",
    });
    return {
      ok: true,
      detail: plan.objective.skillIds.join(", "),
      usesDraft: Boolean(plan.provenance.contentPackRefs[0]?.draftSupplement),
    };
  } catch (err) {
    if (err instanceof PlannerError) return { ok: false, detail: err.code, usesDraft: false };
    return { ok: false, detail: err instanceof Error ? err.message.slice(0, 60) : String(err), usesDraft: false };
  }
}

/** Transitive prerequisite closure of every skill in the tutor's graphs. */
function prerequisiteClosure(def: TutorDefinition): Map<string, Set<string>> {
  const direct = new Map<string, string[]>();
  for (const graph of graphsForDefinition(def)) {
    for (const skill of graph.skills) direct.set(skill.id, [...skill.prerequisites]);
  }
  const closure = new Map<string, Set<string>>();
  const visit = (id: string): Set<string> => {
    const known = closure.get(id);
    if (known) return known;
    const out = new Set<string>();
    closure.set(id, out);
    for (const p of direct.get(id) ?? []) {
      out.add(p);
      for (const q of visit(p)) out.add(q);
    }
    return out;
  };
  for (const id of direct.keys()) visit(id);
  return closure;
}

function related(a: string, b: string, closure: Map<string, Set<string>>): boolean {
  return a === b || (closure.get(a)?.has(b) ?? false) || (closure.get(b)?.has(a) ?? false);
}

function hasUnrelatedPair(skills: readonly string[], closure: Map<string, Set<string>>): boolean {
  for (let i = 0; i < skills.length; i++) {
    for (let j = i + 1; j < skills.length; j++) {
      if (!related(skills[i]!, skills[j]!, closure)) return true;
    }
  }
  return false;
}

function meets(skills: readonly string[], closure: Map<string, Set<string>>): boolean {
  return skills.length >= REQUIRED_OBJECTIVES && hasUnrelatedPair(skills, closure);
}

function short(skillId: string): string {
  return `\`${skillId}\``;
}

interface PackEntry {
  base: ContentPack;
  merged: ContentPack;
  draft: DraftSupplementProvenance | null;
  source: string;
}

interface TutorRow {
  key: string;
  def: TutorDefinition;
  packs: PackEntry[];
  closure: Map<string, Set<string>>;
  /** Distinct complete objectives per level. */
  reviewed: Map<TutorFunctioningLevel, Set<string>>;
  draftInclusive: Map<TutorFunctioningLevel, Set<string>>;
  /** Objectives per level that are complete only with draft content. */
  draftOnly: Map<TutorFunctioningLevel, Set<string>>;
}

// ── Compute ──────────────────────────────────────────────────────────────
const rows: TutorRow[] = [];
for (const [key, def] of listTutorDefinitions()) {
  const packs: PackEntry[] = [];
  const add = (base: ContentPack, source: string) => {
    const { pack: merged, draft } = withDraftSupplements(base, { serve: true });
    packs.push({ base, merged, draft, source });
  };
  for (const ref of def.defaultContentPackRefs ?? []) {
    const p = getSeededPack(ref);
    if (p) add(p, "default");
  }
  const starter = getStarterContentPack(key);
  if (starter) add(starter, "starter");

  const row: TutorRow = {
    key,
    def,
    packs,
    closure: prerequisiteClosure(def),
    reviewed: new Map(),
    draftInclusive: new Map(),
    draftOnly: new Map(),
  };
  for (const level of LEVELS) {
    row.reviewed.set(level, new Set());
    row.draftInclusive.set(level, new Set());
    row.draftOnly.set(level, new Set());
    if (!def.functioningLevels.includes(level)) continue;
    for (const entry of packs) {
      for (const skillId of new Set(entry.merged.activities.map((a) => a.skillId))) {
        const reviewedCell = entry.base.activities.some((a) => a.skillId === skillId)
          ? tryPlan(key, def, entry.base, level, null, [skillId])
          : { ok: false, detail: "", usesDraft: false };
        const draftCell = tryPlan(key, def, entry.merged, level, entry.draft, [skillId]);
        if (reviewedCell.ok) row.reviewed.get(level)!.add(skillId);
        if (draftCell.ok) row.draftInclusive.get(level)!.add(skillId);
      }
    }
    for (const skillId of row.draftInclusive.get(level)!) {
      if (!row.reviewed.get(level)!.has(skillId)) row.draftOnly.get(level)!.add(skillId);
    }
  }
  rows.push(row);
}

// ── Render ───────────────────────────────────────────────────────────────
const lines: string[] = [];
const draftActivityCount = DRAFT_PACK_SUPPLEMENTS.reduce((n, s) => n + s.activities.length, 0);
lines.push("# Tutor objective-coverage ledger (PF03)");
lines.push("");
lines.push("Generated by `services/tutor-svc/scripts/objective-coverage-ledger.ts` — do not hand-edit.");
lines.push("");
lines.push(
  "Question per cell: can the objective-bound planner (`tutor-learning-planner@3.0.0`) teach ONE skill " +
    "through instruction → guided → independent → transfer → reflection from this pack, with items " +
    "the learner can respond to at this functioning level (level-default response methods)? " +
    "A ❌ means the agent plan is NOT bound and the session continues on deterministic tutoring — it is a " +
    "content-authoring task, never a reason to fill a phase with another skill's activity.",
);
lines.push("");
lines.push(
  `Two content bases are reported separately. **Reviewed only** is the sealed, human-reviewed packs. ` +
    `**Draft-inclusive** adds the agent-authored draft supplements (${DRAFT_PACK_SUPPLEMENTS.length} supplements, ` +
    `${draftActivityCount} activities, \`src/content-packs/draft-supplements.ts\`) — **draft — pending human review**: ` +
    "served only when `AIVO_DRAFT_TUTOR_CONTENT` allows (unset → denied in production), recorded on any plan " +
    "that cites them (`provenance.contentPackRefs[].draftSupplement`), and never counted as reviewed coverage.",
);
lines.push("");

const levelHeader = `| ${LEVELS.map((l) => ABBR[l]).join(" | ")} |`;
const levelRule = `|${LEVELS.map(() => "---").join("|")}|`;

// 1. Default plan per pack — reviewed only (unchanged semantics)
lines.push("## 1. Default plan per pack — reviewed only");
lines.push("");
lines.push("✅ = the planner binds a plan (the chosen objective is listed); ❌ = coverage gap for that level.");
lines.push("");
lines.push(`| Tutor | Subject | Pack (band) | Coverage ${levelHeader}`);
lines.push(`|---|---|---|---${levelRule}`);
for (const row of rows) {
  for (const entry of row.packs) {
    const cells = LEVELS.map((level) => tryPlan(row.key, row.def, entry.base, level, null));
    lines.push(
      `| ${row.key} | ${row.def.subjects.join(", ")} | \`${entry.base.id}@${entry.base.version}\` (${entry.base.gradeBand}, ${entry.source}) | ${row.def.coverageMatrix?.[entry.base.gradeBand] ?? "undeclared"} | ` +
        cells.map((c) => (c.ok ? `✅ ${c.detail}` : `❌ ${c.detail}`)).join(" | ") +
        " |",
    );
  }
}
lines.push("");

// 2. Default plan per pack — draft-inclusive
lines.push("## 2. Default plan per pack — draft-inclusive (draft — pending human review)");
lines.push("");
lines.push(
  "Same question over the pack plus its draft supplement (only packs that HAVE a supplement are listed). " +
    "📝 = the bound plan cites draft activities and carries `draftSupplement` provenance; ✅ = reviewed content only.",
);
lines.push("");
lines.push(`| Tutor | Pack (band) | Draft activities ${levelHeader}`);
lines.push(`|---|---|---${levelRule}`);
for (const row of rows) {
  for (const entry of row.packs) {
    if (!entry.draft) continue;
    const cells = LEVELS.map((level) => tryPlan(row.key, row.def, entry.merged, level, entry.draft));
    lines.push(
      `| ${row.key} | \`${entry.base.id}@${entry.base.version}\` (${entry.base.gradeBand}) | ${entry.draft.activityIds.length} | ` +
        cells.map((c) => (c.ok ? `${c.usesDraft ? "📝" : "✅"} ${c.detail}` : `❌ ${c.detail}`)).join(" | ") +
        " |",
    );
  }
}
lines.push("");

// 3. Distinct complete objectives per tutor × level
const countCell = (row: TutorRow, level: TutorFunctioningLevel, set: Set<string>): string => {
  if (!row.def.functioningLevels.includes(level)) return "—";
  const skills = [...set];
  const flag = meets(skills, row.closure) ? "✅" : skills.length >= REQUIRED_OBJECTIVES ? "⚠️ related" : "❌";
  return `${skills.length} ${flag}`;
};
lines.push("## 3. Distinct complete objectives per tutor × level");
lines.push("");
lines.push(
  `Count of distinct skills with a complete loop (any of the tutor's packs). ✅ = at least ${REQUIRED_OBJECTIVES} ` +
    "objectives including an unrelated pair (neither in the other's prerequisite closure); ⚠️ related = enough " +
    "objectives but all on one prerequisite chain; ❌ = fewer than two; — = level not declared.",
);
lines.push("");
lines.push("### 3a. Reviewed only (before the draft supplements; the sealed packs are unchanged)");
lines.push("");
lines.push(`| Tutor ${levelHeader}`);
lines.push(`|---${levelRule}`);
for (const row of rows) {
  lines.push(`| ${row.key} | ${LEVELS.map((l) => countCell(row, l, row.reviewed.get(l)!)).join(" | ")} |`);
}
lines.push("");
lines.push("### 3b. Draft-inclusive (draft — pending human review)");
lines.push("");
lines.push(`| Tutor ${levelHeader}`);
lines.push(`|---${levelRule}`);
for (const row of rows) {
  lines.push(`| ${row.key} | ${LEVELS.map((l) => countCell(row, l, row.draftInclusive.get(l)!)).join(" | ")} |`);
}
lines.push("");

// 4. Per-subject coverage report
lines.push("## 4. Per-subject coverage report");
lines.push("");
lines.push(
  `Every remaining gap is owned by **${OWNER}**. Reason codes: \`pending_human_review\` — the requirement ` +
    `(${REQUIRED_OBJECTIVES} unrelated complete objectives) is met only with draft content; \`no_objective\` / ` +
    "`single_objective` — fewer than two complete objectives even with drafts; `related_objectives_only` — " +
    "enough objectives but all on one prerequisite chain; authoring notes explain levels deliberately not " +
    "claimed. Levels a tutor does not declare are not gaps.",
);
lines.push("");
for (const row of rows) {
  lines.push(`### ${row.key} — ${row.def.subjects.join(", ")}`);
  lines.push("");
  lines.push("| Level | Reviewed objectives | Draft objectives (pending human review) | Draft-inclusive status |");
  lines.push("|---|---|---|---|");
  const gaps: Array<{ level: string; code: string; detail: string }> = [];
  for (const level of LEVELS) {
    if (!row.def.functioningLevels.includes(level)) {
      lines.push(`| ${ABBR[level]} | — | — | level not declared |`);
      continue;
    }
    const reviewed = [...row.reviewed.get(level)!];
    const draftOnly = [...row.draftOnly.get(level)!];
    const all = [...row.draftInclusive.get(level)!];
    const reviewedMeets = meets(reviewed, row.closure);
    const allMeets = meets(all, row.closure);
    lines.push(
      `| ${ABBR[level]} | ${reviewed.map(short).join(", ") || "none"} | ${draftOnly.map(short).join(", ") || "none"} | ` +
        `${allMeets ? (reviewedMeets ? "✅ met (reviewed)" : "📝 met with drafts") : all.length >= REQUIRED_OBJECTIVES ? "⚠️ related only" : `❌ ${all.length} objective${all.length === 1 ? "" : "s"}`} |`,
    );
    if (!allMeets) {
      gaps.push({
        level: ABBR[level]!,
        code: all.length === 0 ? "no_objective" : all.length === 1 ? "single_objective" : "related_objectives_only",
        detail:
          all.length === 0
            ? "no complete objective loop, even with draft content"
            : `complete objectives (draft-inclusive): ${all.map(short).join(", ")}`,
      });
    } else if (!reviewedMeets) {
      gaps.push({
        level: ABBR[level]!,
        code: "pending_human_review",
        detail: `review and seal draft activities for ${draftOnly.map(short).join(", ")}`,
      });
    }
  }
  lines.push("");
  const notes = DRAFT_COVERAGE_NOTES.filter((n) => n.tutorKey === row.key);
  if (gaps.length === 0 && notes.length === 0) {
    lines.push("Remaining gaps: none.");
  } else {
    lines.push("| Level | Reason code | Gap | Owner |");
    lines.push("|---|---|---|---|");
    for (const gap of gaps) lines.push(`| ${gap.level} | \`${gap.code}\` | ${gap.detail} | ${OWNER} |`);
    for (const note of notes) {
      lines.push(`| ${note.level ? ABBR[note.level] : "all"} | \`${note.code}\` | ${note.note} | ${OWNER} |`);
    }
  }
  lines.push("");
}

lines.push("Legend: — = level not declared by the tutor definition.");
process.stdout.write(`${lines.join("\n")}\n`);
