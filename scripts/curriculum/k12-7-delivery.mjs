/**
 * K12-7 work order, delivery layer.
 *
 * The work order's first version answered "does a reviewed loop exist for
 * this objective?". A graph row, a renderer, a pack, a digest or a passing
 * unit test does not say what a learner receives. This layer adds, per
 * objective, four things kept apart:
 *
 *   inventory   what exists for the objective's skills on each route: pack
 *               loops (tutor planner, kindergarten lessons, Pre-K
 *               observation), lesson-shell lessons (authored, studio
 *               practice, scored), their versions and reviews of record;
 *   eligible    whether the committed policy lets that route serve it to a
 *               learner enrolled at the objective's grade, and which gate
 *               decides (never a declared value: read from the policy
 *               manifest and the content registries);
 *   served      what an executed run recorded. A committed receipt from a
 *               local, synthetic route run or a planner audit is listed as
 *               exactly that. No executed learner journey exists, so
 *               `executedJourney` is "none" on every row;
 *   evidence    what a completion on that route records under the committed
 *               policy: scored graph evidence, adult observation, rubric
 *               work, practice only, or nothing.
 *
 * It also gives each row ONE status and one access status, both computed:
 *
 *   qualified_scored_teaching   a route serves reviewed, scored teaching inside a qualified serving cell
 *   scored_teaching_unqualified a reviewed-of-record scored path exists; the qualification it still owes is listed
 *   observed_or_rubric          evidence is an adult observation (Pre-K) or a rubric judgement, by design
 *   review_pending              content is authored and waits for a human review decision
 *   policy_held                 content exists and a committed policy keeps it from serving
 *   unscored_practice           only practice that records nothing reaches the skill
 *   missing_content             nothing teaches the skill, or teaching exists but is not bound at the grade
 *
 *   access: all_declared_levels_bound | inaccessible_response_method | not_applicable
 *
 * A scored lesson's review. The human decisions live in the review table of
 * the environment where reviewers recorded them, which this generator cannot
 * read. They reach the work order through one committed file, exported from
 * that table by `services/learning-svc/scripts/scored-lesson-review-record.ts`
 * (`SCORED_REVIEW_RECORD_PATH`). A lesson counts as reviewed only when that
 * record is from a deployed environment, names the lesson's CURRENT version
 * and digest, and shows both reviewer groups satisfied with no change
 * requested. Anything else, including no record, is `draft_pending_review`.
 * A review moves a row out of `review_pending`; it never makes it qualified.
 *
 * Pure functions over loaded inputs; `loadDeliveryInputs` is the only reader.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const ROW_STATUSES = [
  "qualified_scored_teaching",
  "scored_teaching_unqualified",
  "observed_or_rubric",
  "review_pending",
  "policy_held",
  "unscored_practice",
  "missing_content",
];
export const ACCESS_STATUSES = ["all_declared_levels_bound", "inaccessible_response_method", "not_applicable"];
export const DELIVERY_ROUTES = ["prek_observation", "k_lesson_session", "tutor_agent_plan", "lesson_shell_prepare"];
export const GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
export const SCORED_REVIEW_RECORD_KIND = "aivo.k12-7.scored-lesson-review-record/1";
export const SCORED_REVIEW_RECORD_PATH = "docs/curriculum/k12-7/scored-lesson-review-record.json";
/** The reviewer groups a scored lesson needs (`scoredLessonReviewItem` in the review registry). */
export const SCORED_REVIEW_GROUPS = ["subject_teacher", "access_specialist"];

/** Catalogue spelling of a skill id ("ccss-ela.1.RF.4c" → "ccss.ela.1.rf.4c"). */
export const normalizeSkillId = (id) => String(id).trim().toLowerCase().replace(/^([a-z0-9]+)-/, "$1.");

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const readJsonIf = (p) => (existsSync(p) ? readJson(p) : null);

/** An empty context: every join is absent. Used by callers (and tests) that build rows without the delivery inputs. */
export function emptyDeliveryContext() {
  return {
    present: false,
    templatesById: new Map(),
    templatesBySkill: new Map(),
    studioPracticeBySkill: new Map(),
    scoredLessonsBySkill: new Map(),
    studioPracticeReview: { attested: null, attestedCount: 0, pendingKeys: [] },
    reviewDigests: new Map(),
    scoredReviewRecord: null,
    flags: new Map(),
    routes: new Map(),
    registerCells: new Map(),
    receiptsBySkill: new Map(),
    hsCourses: new Map(),
    hsCourseStatus: null,
  };
}

/** Every string leaf of a JSON value. */
function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) strings(v, out);
  return out;
}

/**
 * Index committed receipts by the catalogue skills they name. A receipt is
 * listed with its own evidence class; nothing here upgrades one.
 */
export function indexReceipts(files, knownSkillIds) {
  const bySkill = new Map();
  for (const { path, route, kind, json } of files) {
    const evidenceClass = json.evidenceClass ?? null;
    const named = new Set();
    for (const s of strings(json)) {
      // A skill id can sit inside a longer string (a rationale, a reason).
      for (const token of s.split(/[\s"“”(),;]+/)) {
        const id = normalizeSkillId(token.replace(/[.:]+$/, ""));
        if (knownSkillIds.has(id)) named.add(id);
      }
    }
    for (const id of named) {
      const list = bySkill.get(id) ?? [];
      list.push({ path, route, kind, evidenceClass });
      bySkill.set(id, list);
    }
  }
  for (const list of bySkill.values()) list.sort((a, b) => a.path.localeCompare(b.path));
  return bySkill;
}

/** Read every delivery input from the repository. */
export async function loadDeliveryInputs(repoRoot, knownSkillIds) {
  const ctx = emptyDeliveryContext();
  ctx.present = true;
  const ls = await import(pathToFileURL(join(repoRoot, "packages/lesson-shell/dist/index.js")).href);

  for (const t of ls.getAllTemplates()) {
    ctx.templatesById.set(t.id, {
      id: t.id, tutor: t.tutorSlug, version: t.version, gradeBand: t.gradeBand ?? null, evidenceRole: t.evidenceRole ?? "graph",
      teachingProgram: t.teaching ? `${t.teaching.programId}@${t.teaching.programVersion}` : null,
      scoredSteps: t.lesson.steps.filter((s) => ls.isScoredKind(s.kind) && s.kind !== "exit").length,
      checks: t.lesson.steps.filter((s) => s.isCheck).length,
    });
    // The runtime binds a lesson to an objective by its declared graph skill
    // ids (`graphSkillIdsMatchSkill`). The objective-depth ledger matches by
    // the lesson's display code, which misses a lesson whose code is not the
    // standard's own ("3.NF.d"), so the binding is read here as well.
    for (const id of t.graphSkillIds ?? []) {
      const key = normalizeSkillId(id);
      ctx.templatesBySkill.set(key, [...(ctx.templatesBySkill.get(key) ?? []), t.id]);
    }
  }
  for (const entry of ls.STUDIO_PRACTICE_MANIFEST) {
    const key = normalizeSkillId(entry.skillId);
    const list = ctx.studioPracticeBySkill.get(key) ?? [];
    list.push({ id: ls.studioPracticeTemplateId(entry), tutor: entry.tutor, kind: entry.kind, version: ls.STUDIO_PRACTICE_VERSION, gradeBand: entry.gradeBand, pinnedStudio: Boolean(entry.pinnedStudio) });
    ctx.studioPracticeBySkill.set(key, list);
  }
  const refused = new Set(ls.getRefusedScoredLessons().map((r) => r.key));
  for (const def of ls.SCORED_LESSON_DEFINITIONS) {
    const key = normalizeSkillId(def.targetSkillId);
    const roles = {};
    for (const form of def.forms) roles[form.role] = (roles[form.role] ?? 0) + 1;
    const list = ctx.scoredLessonsBySkill.get(key) ?? [];
    list.push({
      // The content-review key: version 1 by the lesson key, a later version
      // by its template id (`<key>.v<version>`), as the review packet lists it.
      id: def.template.id, key: def.key, reviewKey: def.version === 1 ? def.key : def.template.id, version: def.version, tutor: def.tutorSlug, gradeBand: def.gradeBand, locale: def.locale,
      passedCompletenessGate: !refused.has(def.key), forms: roles,
      responseMethods: def.responseMethods.supported, responseMethodsNotSupported: def.responseMethods.notSupported.map((m) => m.method),
      replacesStudioPractice: def.replacesStudioPractice,
    });
    ctx.scoredLessonsBySkill.set(key, list);
  }

  // The owner's attestation of the studio practice wrapper copy, and what it does not cover.
  const checklist = readJsonIf(join(repoRoot, "docs/teaching-studios/studio-kind-checklist.json"));
  const review = checklist?.practice_copy_review ?? null;
  ctx.studioPracticeReview = {
    attested: review?.reviewer ?? null,
    attestedCount: review?.lesson_count ?? 0,
    pendingKeys: (review?.pending_review ?? []).map((p) => p.key),
    pendingCount: (review?.pending_review ?? []).reduce((n, p) => n + (p.lessons ?? 0), 0),
  };

  // Review fingerprints, read from the generated educator packet so the
  // work order and the review route name the same digest.
  const packetPath = join(repoRoot, "docs/learning-experience/content-review-packet.md");
  if (existsSync(packetPath)) {
    const re = /`([a-z_]+)` · key `([^`]+)` · version (\d+) · fingerprint `([0-9a-f]{64})`/g;
    for (const m of readFileSync(packetPath, "utf8").matchAll(re)) ctx.reviewDigests.set(`${m[1]}:${m[2]}`, { version: Number(m[3]), digest: m[4] });
  }

  // The exported review record for scored lessons, when one has been committed.
  ctx.scoredReviewRecord = readJsonIf(join(repoRoot, SCORED_REVIEW_RECORD_PATH));

  const policy = readJsonIf(join(repoRoot, "docs/release/adaptive-runtime-policy.json"));
  for (const f of policy?.flags ?? []) ctx.flags.set(f.flag, { production: f.production?.value ?? null, staging: f.staging?.value ?? null });
  for (const r of policy?.routes ?? []) ctx.routes.set(r.route, { production: r.production ?? null, staging: r.staging ?? null });

  const register = readJsonIf(join(repoRoot, "docs/release/lesson-coverage-register.json"));
  for (const c of register?.cells ?? []) ctx.registerCells.set(`${c.domain}|${c.grade}`, c);

  const receiptFiles = [];
  const addDir = (rel, route, kind) => {
    const dir = join(repoRoot, rel);
    if (!existsSync(dir)) return;
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
      const json = readJson(join(dir, f));
      const service = json.service ?? "";
      const resolved = typeof route === "function" ? route(f, service) : route;
      receiptFiles.push({ path: `${rel}/${f}`, route: resolved, kind, json });
    }
  };
  addDir("docs/adaptive-learning/fixtures/scored-lessons", "lesson_shell_prepare", "local_route_receipt");
  addDir("docs/adaptive-learning/fixtures/k12-7", (file, service) => (service === "learning-svc" ? "lesson_shell_prepare" : /k-lesson/.test(file) ? "k_lesson_session" : service === "assessment-svc" ? "prek_observation" : "tutor_agent_plan"), "local_route_receipt");
  addDir("docs/curriculum/k12-7/fixtures", "tutor_agent_plan", "planner_audit");
  ctx.receiptsBySkill = indexReceipts(receiptFiles, knownSkillIds);

  const hs = readJsonIf(join(repoRoot, "docs/curriculum/k12-7/hs-math-course-inventory.json"));
  ctx.hsCourseStatus = hs?.status ?? null;
  for (const o of hs?.objectives ?? []) ctx.hsCourses.set(o.id, { traditional: o.traditional?.course ?? null, integrated: o.integrated?.course ?? null, assignmentState: o.assignmentState ?? null });
  return ctx;
}

/**
 * A scored lesson's review status, from the committed record and the current
 * digest. Never `reviewed` unless every condition holds; each refusal says why.
 */
/** The content-review key of a scored lesson entry: version 1 by its key, a later version by its template id. */
export const scoredLessonReviewKey = (lesson) => lesson.reviewKey ?? lesson.key;

export function scoredLessonReviewFor(lesson, current, record) {
  const pending = (reason, recordedReviews = 0, source = null) => ({ status: "draft_pending_review", recordedReviews, reason, source });
  if (!record) return pending("no review record is committed for scored lessons");
  if (record.kind !== SCORED_REVIEW_RECORD_KIND) return pending("the committed file is not a scored-lesson review record");
  const source = { environment: record.source?.environment ?? null, class: record.source?.class ?? null, exportedAt: record.source?.exportedAt ?? null };
  if (source.class !== "deployed") return pending("the committed record comes from a synthetic run, which is not a review", 0, source);
  if (!source.environment || !source.exportedAt) return pending("the committed record does not say which environment it was exported from, or when", 0, source);
  const item = (record.items ?? []).find((i) => i.kind === "scored_lesson_forms" && i.key === scoredLessonReviewKey(lesson)) ?? null;
  if (!item) return pending("the committed record holds no decision for this lesson", 0, source);
  const approvals = Array.isArray(item.approvals) ? item.approvals.length : 0;
  if (!current?.digest) return pending("the lesson's current digest cannot be read from the review packet", approvals, source);
  if (item.version !== current.version || item.digest !== current.digest) return pending("the decisions on record are for other content: the lesson changed after it was reviewed, so the current version has no review", approvals, source);
  const satisfied = new Set(item.satisfiedGroups ?? []);
  const missing = SCORED_REVIEW_GROUPS.filter((g) => !satisfied.has(g));
  if (missing.length) return pending(`no approval is on record from: ${missing.join(", ")}`, approvals, source);
  if ((item.changesRequested ?? 0) > 0) return pending("a reviewer's latest decision requests changes", approvals, source);
  if (item.status !== "reviewed" || (item.missingGroups ?? []).length) return pending("the record does not derive `reviewed` for the lesson", approvals, source);
  return { status: "reviewed", recordedReviews: approvals, reason: "both reviewer groups approved the current digest and no change is requested", source };
}

const flagIs = (ctx, flag, wanted) => String(ctx.flags.get(flag)?.production ?? "").toLowerCase().startsWith(wanted);

/** What a pack loop's scored work is: keyed, rubric only, or neither. */
function loopEvidenceKind(scorers) {
  if (!scorers) return "unknown";
  if ((scorers.choiceKeyed ?? 0) + (scorers.voiceKeyed ?? 0) > 0) return "scored";
  if ((scorers.rubric ?? 0) > 0) return "rubric";
  return "unscored";
}

/** The course an objective belongs to, as far as the repository records one. */
function courseOf(row, ctx) {
  const hs = ctx.hsCourses.get(row.id);
  if (hs) {
    return {
      kind: "high_school_course",
      traditional: hs.traditional,
      integrated: hs.integrated,
      // No approved course map exists; a learner record carries a grade, never a course.
      assignment: hs.assignmentState ?? ctx.hsCourseStatus ?? "draft_pending_review",
    };
  }
  if (row.anchor?.bandFlag) return { kind: "grade_band", bandGrades: row.anchor.bandGrades ?? [], sequencedGrades: row.anchor.sequencedGrades ?? [], assignment: "band_sequence" };
  return { kind: "grade", grade: row.grade, assignment: "grade" };
}

/**
 * The delivery record of one row.
 * `row` is the work-order row built so far; `d` is its objective-depth row.
 */
export function deliveryFor(row, d, ctx) {
  const isPreK = row.grade === "PreK";
  const loops = d.teaching?.boundPackLoops ?? [];
  const standardLoops = loops.filter((l) => (l.plannerLoopLevels ?? []).includes("STANDARD"));
  const skillIds = (d.skills ?? []).map((s) => s.id);
  const reviewOf = (packId) => row.review.packs.find((p) => p.id === packId)?.reviewOfRecord ?? null;
  const paths = [];

  // ── Pre-K adult observation ──────────────────────────────────────────
  if (isPreK) {
    paths.push({
      route: "prek_observation",
      inventory: standardLoops.map((l) => ({ kind: "observation_protocol_pack", id: l.packId, version: row.serving.packs.find((p) => p.id === l.packId)?.version ?? null, reviewOfRecord: reviewOf(l.packId) })),
      eligibleToServe: standardLoops.length > 0,
      gate: ["an authorized adult observer (parent, teacher or therapist with a relationship to the learner)", "effective guardian consent (child_data_collection)"],
      heldBy: standardLoops.length > 0 ? null : "no PRE_K-labelled pack binds a loop for the skill",
      evidenceUnderCommittedPolicy: "adult_observation",
      evidenceNote: "four states (independent, prompted, partner_assisted, not_observed); only independent counts as demonstrated, and no numeric placement is produced",
      responseMethods: [...new Set(standardLoops.flatMap((l) => l.responseModes ?? []))].sort(),
    });
  }

  // ── Kindergarten lesson route ────────────────────────────────────────
  if (row.grade === "K") {
    const kLoops = standardLoops.filter((l) => l.packGradeBand === "K");
    const laterLoops = standardLoops.filter((l) => l.packGradeBand !== "K");
    paths.push({
      route: "k_lesson_session",
      inventory: standardLoops.map((l) => ({ kind: "pack_loop", id: l.packId, gradeLabel: l.packGradeBand, version: row.serving.packs.find((p) => p.id === l.packId)?.version ?? null, reviewOfRecord: reviewOf(l.packId) })),
      eligibleToServe: kLoops.length > 0,
      gate: ["no rollout flag", "the objective is chosen by rotation over the kindergarten-labelled packs, or assigned by a service caller"],
      heldBy: kLoops.length > 0 ? null : laterLoops.length > 0 ? "the reviewed loop is in a grade-1 or grade-2 pack; the kindergarten route reaches it only through a service-assigned objective and no committed caller assigns one" : "no kindergarten-labelled pack binds a loop for the skill",
      evidenceUnderCommittedPolicy: kLoops.length > 0 ? "practice_evidence" : "none",
      evidenceNote: "lesson evidence is practice evidence until an assessment item is accepted for the objective",
      responseMethods: [...new Set(kLoops.flatMap((l) => l.responseModes ?? []))].sort(),
    });
  }

  // ── Tutor planner (agentic tutor surface) ────────────────────────────
  if (!isPreK || standardLoops.length > 0) {
    const route = ctx.routes.get("tutor_agent_plan")?.production ?? null;
    const kinds = standardLoops.map((l) => loopEvidenceKind(l.scorers));
    const evidence = kinds.includes("scored") ? "scored" : kinds.includes("rubric") ? "rubric" : standardLoops.length ? "unscored" : "none";
    paths.push({
      route: "tutor_agent_plan",
      inventory: standardLoops.map((l) => ({
        kind: "pack_loop", id: l.packId, gradeLabel: l.packGradeBand, exactGrade: l.exactGrade === true, version: row.serving.packs.find((p) => p.id === l.packId)?.version ?? null,
        contentDigest: row.serving.packs.find((p) => p.id === l.packId)?.contentDigest ?? null, reviewOfRecord: reviewOf(l.packId),
        scorers: l.scorers ? { keyed: (l.scorers.choiceKeyed ?? 0) + (l.scorers.voiceKeyed ?? 0), rubric: l.scorers.rubric ?? 0, freeForm: l.scorers.freeForm ?? 0, activities: l.scorers.activities ?? 0 } : null,
      })),
      eligibleToServe: d.classification === "complete",
      gate: ["the agentic tutor surface flags are set in the committed configuration", "a sealed scorecard bound to the running image is required at boot (fails closed without one)"],
      routeEnabledInCommittedConfig: route ? route.enabled === true : null,
      heldBy: d.classification === "complete" ? null : standardLoops.length ? "the bound loop is not complete (see `missing`)" : (d.missing ?? [])[0] ?? "no reviewed loop is bound for the skill at this grade",
      evidenceUnderCommittedPolicy: d.classification === "complete" ? evidence : "none",
      evidenceNote: "0 v3 assessment items are accepted for import, so lesson evidence is not yet backed by an accepted assessment item",
      responseMethods: [...new Set(standardLoops.flatMap((l) => l.responseModes ?? []))].sort(),
    });
  }

  // ── Lesson shell ─────────────────────────────────────────────────────
  const authoredIds = [...new Set([...(d.templates ?? []), ...skillIds.flatMap((id) => ctx.templatesBySkill.get(id) ?? [])])].sort();
  const authored = authoredIds.map((id) => ctx.templatesById.get(id) ?? { id, tutor: row.tutor, version: null, gradeBand: null, evidenceRole: "graph", teachingProgram: null, scoredSteps: null, checks: null });
  const practice = skillIds.flatMap((id) => ctx.studioPracticeBySkill.get(id) ?? []);
  const scored = skillIds.flatMap((id) => ctx.scoredLessonsBySkill.get(id) ?? []);
  const scoredDigest = (s) => ctx.reviewDigests.get(`scored_lesson_forms:${scoredLessonReviewKey(s)}`) ?? null;
  const scoredReviews = new Map(scored.map((s) => [scoredLessonReviewKey(s), scoredLessonReviewFor(s, scoredDigest(s), ctx.scoredReviewRecord)]));
  // Reviewed AND through the completeness gate: the only scored lessons whose completion can be evidence.
  const reviewedScored = scored.filter((s) => s.passedCompletenessGate && scoredReviews.get(scoredLessonReviewKey(s)).status === "reviewed");
  let servesReviewedScoredLesson = false;
  if (authored.length || practice.length || scored.length) {
    const teachingProgramsOn = flagIs(ctx, "AIVO_FEATURE_TEACHING_PROGRAMS", "true");
    const studioPracticeOn = flagIs(ctx, "AIVO_FEATURE_STUDIO_PRACTICE_LESSONS", "true");
    const scoredOn = flagIs(ctx, "AIVO_FEATURE_SCORED_LESSONS", "true");
    const enforcement = String(ctx.flags.get("AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT")?.production ?? "record");
    const servableAuthored = authored.filter((t) => t.evidenceRole === "graph" && (!t.teachingProgram || teachingProgramsOn));
    const inventory = [
      ...authored.map((t) => ({
        kind: t.teachingProgram ? "teaching_program_lesson" : "authored_lesson", id: t.id, version: t.version, gradeBand: t.gradeBand, evidenceRole: t.evidenceRole,
        ...(t.teachingProgram ? { teachingProgram: t.teachingProgram, gate: "AIVO_FEATURE_TEACHING_PROGRAMS", gateOpenInCommittedConfig: teachingProgramsOn } : {}),
        scoredSteps: t.scoredSteps, checks: t.checks, reviewOfRecord: null,
      })),
      ...scored.map((s) => {
        const digest = scoredDigest(s);
        const review = scoredReviews.get(scoredLessonReviewKey(s));
        return {
          kind: "scored_lesson", id: s.id, version: s.version, gradeBand: s.gradeBand, locale: s.locale, passedCompletenessGate: s.passedCompletenessGate,
          gate: "AIVO_FEATURE_SCORED_LESSONS", gateOpenInCommittedConfig: scoredOn,
          review: { kind: "scored_lesson_forms", key: scoredLessonReviewKey(s), contentVersion: digest?.version ?? s.version, contentDigest: digest?.digest ?? null, status: review.status, requiredGroups: ["subject_teacher (registered for the subject)", "access_specialist"], recordedReviews: review.recordedReviews, basis: review.reason, record: review.source },
          forms: s.forms, responseMethods: s.responseMethods, responseMethodsNotSupported: s.responseMethodsNotSupported,
        };
      }),
      ...practice.map((p) => ({
        kind: "studio_practice_lesson", id: p.id, version: p.version, gradeBand: p.gradeBand, evidenceRole: "practice_only",
        gate: "AIVO_FEATURE_STUDIO_PRACTICE_LESSONS", gateOpenInCommittedConfig: studioPracticeOn,
        reviewOfRecord: p.pinnedStudio
          ? { kind: "pending", note: "pinned-studio lesson added after the owner attestation; reviewed by no one" }
          : { kind: "owner_attested", attestation: ctx.studioPracticeReview.attested, note: "wrapper copy only; names no individual reviewer and is not a qualified-educator review" },
      })),
    ];
    const servesScored = servableAuthored.length > 0;
    const servesScoredLesson = scored.some((s) => s.passedCompletenessGate) && scoredOn;
    servesReviewedScoredLesson = reviewedScored.length > 0 && scoredOn;
    const servesPractice = practice.length > 0 && studioPracticeOn;
    paths.push({
      route: "lesson_shell_prepare",
      inventory,
      eligibleToServe: servesScored || servesScoredLesson || servesPractice,
      gate: ["AIVO_LESSON_SCRIPT_MODE = authored_only", `instruction-contract enforcement = ${enforcement}`, "a lesson is selected for the learner's objective: target first, then a bridge skill, then a practice lesson for the exact skill"],
      heldBy: servesScored || servesScoredLesson || servesPractice
        ? null
        : scored.length
          ? reviewedScored.length
            ? "the scored lesson's review is on record; its rollout gate is off in the committed configuration"
            : "the scored lesson's rollout gate is off in the committed configuration and its forms have no review of record"
          : authored.some((t) => t.teachingProgram)
            ? "the teaching-program gate is off in the committed configuration"
            : "the studio practice gate is off in the committed configuration",
      // What a completion records today, never what it could record.
      evidenceUnderCommittedPolicy: servesScored || servesReviewedScoredLesson ? "scored_unqualified_practice" : servesScoredLesson ? "practice_only" : servesPractice ? "practice_only" : "none",
      evidenceNote: servesScored
        ? "graph evidence is recorded, and the serve is labelled unqualified_practice because no serving coverage cell is `supported`"
        : servesReviewedScoredLesson
          ? "the scored lesson's review is on record for its current digest, so a completion records graph evidence; the serve is labelled unqualified_practice because no serving coverage cell is `supported`"
        : reviewedScored.length
          ? "the scored lesson's review is on record; with its gate off in the committed configuration the skill keeps its studio practice lesson, and a tenant whose override opens the gate is served the scored lesson"
        : scored.length
          ? "with the gate on the scored lesson is served as practice only until both reviewer groups approve the current digest; with it off the skill keeps its studio practice lesson"
          : "a studio practice lesson records no skill-graph evidence and moves no level",
      responseMethods: [...new Set(scored.flatMap((s) => s.responseMethods))],
    });
  }

  // ── Served ───────────────────────────────────────────────────────────
  const receipts = [...new Map(skillIds.flatMap((id) => ctx.receiptsBySkill.get(id) ?? []).map((r) => [r.path, r])).values()];
  const served = {
    executedJourney: "none",
    localRouteReceipts: receipts.filter((r) => r.kind === "local_route_receipt").map((r) => ({ path: r.path, route: r.route, evidenceClass: r.evidenceClass })),
    plannerAudits: receipts.filter((r) => r.kind === "planner_audit").map((r) => ({ path: r.path, evidenceClass: r.evidenceClass })),
  };

  // ── Equivalent forms ─────────────────────────────────────────────────
  const best = standardLoops[0] ?? null;
  const scoredForms = scored.reduce((acc, s) => {
    for (const [role, n] of Object.entries(s.forms)) acc[role] = (acc[role] ?? 0) + n;
    return acc;
  }, {});
  const forms = {
    packLoop: best
      ? { pack: best.packId, independentPractice: best.phases.includes("independent_practice"), transfer: best.phases.includes("transfer"), summative: best.phases.includes("summative"), keyedActivities: (best.scorers?.choiceKeyed ?? 0) + (best.scorers?.voiceKeyed ?? 0), rubricActivities: best.scorers?.rubric ?? 0 }
      : null,
    scoredLesson: scored.length ? { independent: scoredForms.independent ?? 0, transfer: scoredForms.transfer ?? 0, reserveRecheck: scoredForms.recheck ?? 0, reserveDelayed: scoredForms.delayed ?? 0 } : null,
    // A fresh, unexposed form held for a later check of the same skill.
    delayedFormAvailable: (scoredForms.delayed ?? 0) > 0,
    assessmentItemsAcceptedForImport: row.evidence.acceptedForImport,
  };

  // ── Status ───────────────────────────────────────────────────────────
  const shell = paths.find((p) => p.route === "lesson_shell_prepare") ?? null;
  const tutor = paths.find((p) => p.route === "tutor_agent_plan") ?? null;
  const cell = ctx.registerCells.get(`${row.subject}|${row.grade}`) ?? null;
  const cellSupported = cell?.serving?.effective === "supported";
  let status;
  let statusReason;
  const owes = [];
  if (row.evidence.acceptedForImport === 0) owes.push("no assessment item is accepted for import for the objective");
  if (!cellSupported) owes.push("no serving coverage cell is `supported` for the subject and grade");
  owes.push("no executed learner journey is recorded");
  if (isPreK) {
    if (d.classification === "complete") {
      status = "observed_or_rubric";
      statusReason = "an authorized adult records what the child did in a play routine; the evidence is an observation on a four-state ladder, by design";
    } else {
      status = "missing_content";
      statusReason = (d.missing ?? [])[0] ?? "no observation protocol binds the skill";
    }
  } else if (!row.review.graphServable) {
    status = "policy_held";
    statusReason = "the covering skill lives only in a draft graph, which the committed policy does not serve";
  } else if (d.classification === "complete" && tutor?.evidenceUnderCommittedPolicy === "scored" && cellSupported && row.evidence.acceptedForImport > 0) {
    status = "qualified_scored_teaching";
    statusReason = "a reviewed scored loop is bound, an assessment item is accepted and the serving cell is supported";
  } else if (d.classification === "complete" && tutor?.evidenceUnderCommittedPolicy === "scored") {
    status = "scored_teaching_unqualified";
    statusReason = `a reviewed-of-record loop with keyed scoring is bound by the planner; still owed: ${owes.join("; ")}`;
  } else if (shell?.evidenceUnderCommittedPolicy === "scored_unqualified_practice" && servesReviewedScoredLesson && !authored.some((t) => t.evidenceRole === "graph")) {
    status = "scored_teaching_unqualified";
    statusReason = `a scored lesson whose current digest has a review of record binds the skill and records graph evidence; still owed: ${owes.join("; ")}`;
  } else if (shell?.evidenceUnderCommittedPolicy === "scored_unqualified_practice") {
    status = "scored_teaching_unqualified";
    statusReason = `an authored lesson-shell lesson binds the skill and records graph evidence; still owed: a content review of record for the lesson; ${owes.join("; ")}`;
  } else if (d.classification === "complete" && tutor?.evidenceUnderCommittedPolicy === "rubric") {
    status = "observed_or_rubric";
    statusReason = "the bound loop is judged by rubric only (no keyed activity), by design of the objective";
  } else if (reviewedScored.length) {
    status = "policy_held";
    statusReason = "the scored lesson's review is on record for its current digest; AIVO_FEATURE_SCORED_LESSONS is off in the committed configuration, so the lesson reaches only a tenant whose override opens it";
  } else if (scored.length) {
    status = "review_pending";
    const basis = [...new Set(scored.map((s) => scoredReviews.get(scoredLessonReviewKey(s)).reason))].join("; ");
    statusReason = ctx.scoredReviewRecord
      ? `a scored lesson is authored and passed the completeness gate; it has no review of record (${basis}), so it is disabled by default and practice only when its gate is opened`
      : "a scored lesson is authored and passed the completeness gate; its forms have no recorded human review, so it is disabled by default and practice only when its gate is opened";
  } else if ((d.teaching?.draftPhases ?? []).length && d.classification !== "complete") {
    status = "review_pending";
    statusReason = "the only teaching for the skill is an agent-authored draft supplement pending human review, which the committed policy denies";
  } else if (d.classification === "complete") {
    status = "unscored_practice";
    statusReason = "the bound loop carries no keyed or rubric-scored activity";
  } else if (authored.some((t) => t.teachingProgram) && !flagIs(ctx, "AIVO_FEATURE_TEACHING_PROGRAMS", "true") && !practice.length) {
    status = "policy_held";
    statusReason = "the only lesson for the skill is a teaching program whose rollout gate is off in the committed configuration";
  } else if (practice.length) {
    status = "unscored_practice";
    statusReason = "only a studio practice lesson reaches the skill: it is intentionally unscored and records no skill-graph evidence";
  } else {
    status = "missing_content";
    statusReason = (d.missing ?? [])[0] ?? "no reviewed teaching exists for the covering skill";
  }

  // ── Access ───────────────────────────────────────────────────────────
  const notBound = row.loop.declaredLevelsNotBound ?? [];
  const access = standardLoops.length === 0
    ? { status: "not_applicable", levelsNotBound: [], note: "no loop is bound, so no response method is served at any level" }
    : notBound.length
      ? { status: "inaccessible_response_method", levelsNotBound: notBound, note: `the tutor declares ${notBound.join(", ")} but no loop for this objective binds there: a learner working at that level gets no lesson for it, because no activity has a variant the planner serves at that level (a template variant is not served at NON_VERBAL or PRE_SYMBOLIC, D4) or the level cannot show the construct, so the work is kept and no scored inference is made` }
      : { status: "all_declared_levels_bound", levelsNotBound: [], note: null };

  // ── Work still owed, by kind ─────────────────────────────────────────
  const work = [];
  const missing = d.missing ?? [];
  if (status === "missing_content") {
    const binding = missing.some((m) => /no runtime-bound pack at grade/.test(m));
    work.push({ type: binding ? "runtime" : "content", reason: missing[0] ?? "author and review a teaching loop for the covering skill" });
  }
  if (d.classification === "partial_loop" && status !== "missing_content") work.push({ type: "content", reason: missing[0] ?? "complete the planner loop for the covering skill" });
  if (status === "review_pending" && scored.length) {
    for (const s of scored) work.push({ type: "review", reason: `record the subject reviewer's and the access specialist's decisions on ${s.key}@${s.version} (digest ${scoredDigest(s)?.digest?.slice(0, 12) ?? "see the review packet"}) through the review route, export the record, then open AIVO_FEATURE_SCORED_LESSONS for a pilot tenant${ctx.scoredReviewRecord ? ` (${scoredReviews.get(scoredLessonReviewKey(s)).reason})` : ""}` });
  }
  if (status === "review_pending" && !scored.length) work.push({ type: "review", reason: "a human review of the draft supplement, or reviewed replacement content" });
  if (status === "policy_held") work.push({ type: "runtime", reason: statusReason });
  if (status === "unscored_practice" && practice.length) work.push({ type: "content", reason: "author a scored lesson with a real check for the skill (the studio practice lesson's own header names this as its replacement)" });
  if (access.status === "inaccessible_response_method") work.push({ type: "content", reason: `author level variants for ${notBound.join(", ")}, or declare the level unclaimed with a construct reason` });
  if (!isPreK && row.evidence.acceptedForImport === 0 && (status === "scored_teaching_unqualified")) work.push({ type: "review", reason: "subject-specialist and assessment-reviewer reads of the objective's v3 items (0 accepted)" });
  if (status === "scored_teaching_unqualified" || status === "observed_or_rubric") work.push({ type: "device", reason: "an executed learner journey on a supported client; none is recorded" });

  return { course: courseOf(row, ctx), delivery: { paths, served }, forms, status, statusReason, access, work };
}

/**
 * The 224 grade × subject cells. Every cell is present, including the cells
 * in which the universe anchors no objective at that exact grade: those are
 * resolved to the band standards that cover the grade, or recorded as
 * missing coverage. Nothing here records an applicability decision; that is
 * a curriculum owner's to make.
 */
export function buildCells(rows, subjects, ctx) {
  const cells = [];
  for (const subject of subjects) {
    const subjectRows = rows.filter((r) => r.subject === subject);
    const tutor = subjectRows[0]?.tutor ?? null;
    for (const grade of GRADES) {
      const anchored = subjectRows.filter((r) => r.grade === grade);
      const statusCounts = Object.fromEntries(ROW_STATUSES.map((s) => [s, anchored.filter((r) => r.status === s).length]));
      const band = subjectRows.filter((r) => r.grade !== grade && r.anchor?.bandFlag && (r.anchor.bandGrades ?? []).includes(grade));
      const taughtHere = band.filter((r) => (r.anchor.sequencedGrades ?? []).includes(grade));
      const register = ctx.registerCells.get(`${subject}|${grade}`) ?? null;
      let resolution;
      if (anchored.length > 0) {
        resolution = { kind: "exact_grade_objectives", note: null };
      } else if (taughtHere.length > 0) {
        resolution = {
          kind: "resolved_to_band_sequence",
          note: `${band.length} band standard(s) anchored at grade ${[...new Set(band.map((r) => r.grade))].join(", ")} cover this grade; the reviewed skill graph teaches ${taughtHere.length} of them at exactly this grade`,
          bandAnchorGrades: [...new Set(band.map((r) => r.grade))],
          bandStandardsCoveringGrade: band.length,
          taughtAtThisGrade: taughtHere.length,
          taughtAtThisGradeByStatus: Object.fromEntries(ROW_STATUSES.map((s) => [s, taughtHere.filter((r) => r.status === s).length]).filter(([, n]) => n > 0)),
          objectiveIds: taughtHere.map((r) => r.id).sort(),
        };
      } else if (band.length > 0) {
        resolution = {
          kind: "missing_coverage",
          note: `${band.length} band standard(s) anchored at grade ${[...new Set(band.map((r) => r.grade))].join(", ")} cover this grade, and the reviewed skill graph places none of them at exactly this grade. No course or grade assignment is recorded, so what a learner enrolled at this grade is taught is undecided`,
          bandAnchorGrades: [...new Set(band.map((r) => r.grade))],
          bandStandardsCoveringGrade: band.length,
          taughtAtThisGrade: 0,
        };
      } else {
        resolution = { kind: "missing_coverage", note: "the universe anchors no objective here and no band standard covers this grade" };
      }
      cells.push({
        subject, grade, tutor,
        objectivesAnchored: anchored.length,
        statusCounts,
        accessGaps: anchored.filter((r) => r.access?.status === "inaccessible_response_method").length,
        withDelayedForm: anchored.filter((r) => r.forms?.delayedFormAvailable).length,
        withLocalRouteReceipt: anchored.filter((r) => (r.delivery?.served.localRouteReceipts ?? []).length > 0).length,
        executedJourneys: 0,
        resolution,
        lessonShell: register
          ? { authoredLessonsInSpan: register.authored?.count ?? 0, servingCell: register.serving?.effective ?? null, measuredPrepare: register.measuredPrepare ?? null }
          : null,
      });
    }
  }
  return cells;
}
