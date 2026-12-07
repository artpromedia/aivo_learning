/**
 * Unit extraction: every string of a skill, placement item, lesson template,
 * content pack or scene, addressed by a stable field path and classified by
 * role (see FIELD_ROLES). The extractors take the English content as plain
 * data (structural types), so this package never imports the content
 * packages; scripts/i18n/content-variants-check.mjs feeds them.
 *
 * Classification is default-deny: a string is `translatable` only when a
 * rule names it. Anything no rule recognises is `unclassified`, and the
 * repository check fails until a rule covers it, so a new learner-visible
 * field cannot slip through unnoticed.
 */
import { TUTOR_SUBJECTS, canonicalizeSubject, type TutorKey } from "@aivo/aivo-intelligence-contracts";
import type {
  ContentDomain,
  ContentUnit,
  FieldContext,
  FieldRole,
  MarkingScope,
  ProtectedSpan,
  UnitField,
} from "../types.js";
import { fieldPathPattern, formatFieldPath, type PathSegment } from "../field-path.js";
import { sourceHash, unitSourceHash } from "./hash.js";
import type { SourceMarkerFile, UnitMarker } from "./markers.js";
import { DEFAULT_POLICY, type VariantPolicy } from "./policy.js";
import { detectProtectedSpans, mergeSpans } from "./protect.js";
import { isRecord } from "./util.js";

export interface ExtractOptions {
  /** Glossary do-not-translate terms (`glossaryTermsFrom`). */
  glossaryTerms: readonly string[];
  policy?: VariantPolicy;
  /** The source-marker file of the unit's domain. */
  markers?: SourceMarkerFile | null;
}

// ─────────────────────────────── walking ───────────────────────────────

interface Leaf {
  segments: PathSegment[];
  path: string;
  pattern: string;
  key: string;
  value: string;
  /** Plain objects on the way from the unit root to the leaf's parent. */
  objects: Record<string, unknown>[];
}

function idAddressable(items: readonly unknown[]): boolean {
  if (items.length === 0) return false;
  const ids = new Set<string>();
  for (const item of items) {
    if (!isRecord(item) || typeof item.id !== "string" || item.id.length === 0 || ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

function walk(
  value: unknown,
  segments: PathSegment[],
  objects: Record<string, unknown>[],
  out: Leaf[],
  skip: (pattern: string) => boolean,
): void {
  if (segments.length > 0) {
    const pattern = fieldPathPattern(segments);
    if (skip(pattern)) return;
    if (typeof value === "string") {
      const lastKey = [...segments].reverse().find((s) => s.type === "key") as { name: string } | undefined;
      out.push({ segments, path: formatFieldPath(segments), pattern, key: lastKey?.name ?? "", value, objects });
      return;
    }
  }
  if (Array.isArray(value)) {
    const byId = idAddressable(value);
    value.forEach((item, index) => {
      const segment: PathSegment = byId ? { type: "id", id: (item as { id: string }).id } : { type: "index", index };
      walk(item, [...segments, segment], objects, out, skip);
    });
    return;
  }
  if (isRecord(value)) {
    const nextObjects = [...objects, value];
    for (const [key, child] of Object.entries(value)) {
      if (child === undefined) continue;
      walk(child, [...segments, { type: "key", name: key }], nextObjects, out, skip);
    }
  }
}

function leavesOf(root: unknown, skip: (pattern: string) => boolean = () => false): Leaf[] {
  const out: Leaf[] = [];
  walk(root, [], [], out, skip);
  return out;
}

// ─────────────────────────────── unit context ───────────────────────────────

interface UnitContext {
  domain: ContentDomain;
  subject: string | null;
  scope: MarkingScope | null;
  /** The language learning text is in: "en" for option A literacy, the Lingua language, or null. */
  targetLanguage: string | null;
  literacy: boolean;
  worldLanguage: boolean;
  coding: boolean;
  mathLike: boolean;
}

interface Classification {
  role: FieldRole;
  reason?: string;
  audience?: "learner" | "adult";
  /** For learning text: the language, when it differs from the unit's. */
  lang?: string | null;
}

const translatable = (audience: "learner" | "adult" = "learner"): Classification => ({ role: "translatable", audience });
const fixed = (reason: string): Classification => ({ role: "fixed", reason });
const outOfScope = (reason: string): Classification => ({ role: "out_of_scope", reason, audience: "adult" });
const learning = (reason: string, lang?: string | null): Classification => ({ role: "learning_text", reason, lang });
const answerBound = (reason: string): Classification => ({ role: "answer_bound", reason });
const UNCLASSIFIED: Classification = { role: "unclassified", reason: "no_rule" };

const MATH_LIKE_SUBJECTS = new Set(["math", "science", "engineering", "coding"]);

function unitContext(domain: ContentDomain, subjects: readonly (string | null)[], policy: VariantPolicy): UnitContext {
  const canonical = subjects.map((s) => canonicalizeSubject(s)).filter((s): s is NonNullable<typeof s> => s !== null);
  const literacy = canonical.some((s) => policy.literacy.subjects.includes(s));
  const worldLanguage = canonical.includes("world-languages");
  const coding = canonical.includes("coding");
  const scope: MarkingScope | null = literacy ? "literacy" : worldLanguage ? "world_language" : coding ? "coding" : null;
  return {
    domain,
    subject: canonical[0] ?? null,
    scope,
    targetLanguage: literacy ? policy.literacy.targetLanguage : null,
    literacy,
    worldLanguage,
    coding,
    mathLike: canonical.some((s) => MATH_LIKE_SUBJECTS.has(s)),
  };
}

/** Base language of a BCP-47 tag, lowercased ("es-ES" → "es"). */
function baseLanguage(tag: unknown): string | null {
  return typeof tag === "string" && tag.length > 0 ? tag.split("-")[0].toLowerCase() : null;
}

const HAS_LETTER = /\p{L}/u;

// ─────────────────────────────── assembly ───────────────────────────────

// The seeded packs yield over two million fields, most of them short
// identifier-like values under a few hundred repeating field shapes. Sharing
// the hash string, the context record and the empty span list between fields
// that have the same one keeps an extraction's footprint down; no field's
// content changes, and nothing mutates these after extraction.
const SHARED_HASH_MAX_LENGTH = 64;
const SHARED_HASH_MAX_ENTRIES = 50_000;
const sharedHashes = new Map<string, string>();
function sourceHashOf(value: string): string {
  if (value.length > SHARED_HASH_MAX_LENGTH) return sourceHash(value);
  let hash = sharedHashes.get(value);
  if (hash === undefined) {
    hash = sourceHash(value);
    if (sharedHashes.size < SHARED_HASH_MAX_ENTRIES) sharedHashes.set(value, hash);
  }
  return hash;
}
const NO_SPANS: ProtectedSpan[] = [];

function buildUnit(args: {
  domain: ContentDomain;
  unitId: string;
  ctx: UnitContext;
  gradeBand: string | null;
  title: string | null;
  leaves: Leaf[];
  classify: (leaf: Leaf) => Classification;
  context?: (leaf: Leaf) => Partial<FieldContext>;
  options: ExtractOptions;
  sceneRefs?: string[];
}): ContentUnit {
  const policy = args.options.policy ?? DEFAULT_POLICY;
  const marker: UnitMarker | undefined = args.options.markers?.units?.[args.unitId];
  const ctx = { ...args.ctx };
  if (marker?.targetLanguage) ctx.targetLanguage = marker.targetLanguage;

  const sharedContexts = new Map<string, FieldContext>();
  const contextOf = (leaf: Leaf): FieldContext => {
    const context: FieldContext = { key: leaf.key, pattern: leaf.pattern, ...(args.context?.(leaf) ?? {}) };
    const id = JSON.stringify(context);
    const shared = sharedContexts.get(id);
    if (shared) return shared;
    sharedContexts.set(id, context);
    return context;
  };
  const fields: UnitField[] = args.leaves.map((leaf) => {
    const c: Classification = HAS_LETTER.test(leaf.value) ? args.classify(leaf) : fixed("no_text");
    const field: UnitField = {
      path: leaf.path,
      source: leaf.value,
      sourceHash: sourceHashOf(leaf.value),
      role: c.role,
      audience: c.audience ?? "learner",
      targetLanguage: c.role === "learning_text" ? (c.lang ?? ctx.targetLanguage) : null,
      protected: NO_SPANS,
      context: contextOf(leaf),
    };
    if (c.reason) field.reason = c.reason;
    return field;
  });

  const unitHash = unitSourceHash(
    fields.filter((f) => f.role === "translatable" || f.role === "learning_text" || f.role === "answer_bound"),
  );

  for (const field of fields) {
    const fieldMarker = marker?.fields?.[field.path];
    const pinned = fieldMarker && fieldMarker.sourceHash === field.sourceHash ? fieldMarker : undefined;
    if (pinned?.role && (field.role === "translatable" || field.role === "learning_text") && pinned.role !== field.role) {
      field.role = pinned.role;
      field.reason = `marker:${pinned.role}`;
      field.targetLanguage = pinned.role === "learning_text" ? (pinned.targetLanguage ?? ctx.targetLanguage) : null;
    }
    if (field.role !== "translatable") continue;
    let spans: ProtectedSpan[] = detectProtectedSpans(field.source, {
      glossaryTerms: args.options.glossaryTerms,
      mathLike: ctx.mathLike,
      codeLike: ctx.coding,
      targetLanguage: ctx.literacy || ctx.worldLanguage ? (ctx.targetLanguage ?? "und") : null,
      worldLanguage: ctx.worldLanguage,
      vocabEntry: field.context.key === "vocab",
    });
    if (pinned?.release?.length) spans = spans.filter((s) => !pinned.release!.includes(s.text));
    for (const span of pinned?.protect ?? []) {
      const start = field.source.indexOf(span.text);
      const lang = span.kind === "target_language" ? (span.lang ?? ctx.targetLanguage ?? undefined) : span.lang;
      spans.push({
        kind: span.kind,
        text: span.text,
        start,
        end: start >= 0 ? start + span.text.length : -1,
        ...(lang ? { lang } : {}),
        origin: "marker",
      });
    }
    field.protected = mergeSpans(spans);
  }

  const markingRequired = ctx.scope !== null && policy.markingRequired.includes(ctx.scope);
  const markingComplete = Boolean(marker?.markingComplete && marker.markingComplete.unitSourceHash === unitHash);
  const unit: ContentUnit = {
    domain: args.domain,
    unitId: args.unitId,
    subject: ctx.subject,
    gradeBand: args.gradeBand,
    title: args.title,
    scope: ctx.scope,
    targetLanguage: ctx.targetLanguage,
    markingRequired,
    markingComplete,
    draftable: !markingRequired || markingComplete,
    unitSourceHash: unitHash,
    fields,
  };
  if (args.sceneRefs) unit.sceneRefs = args.sceneRefs;
  return unit;
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

// ─────────────────────────────── skills ───────────────────────────────

/** A seed skill (`@aivo/skill-graphs` `Skill`). */
export interface SkillSource {
  id: string;
  title: string;
  description: string;
  adultDescription?: string;
  subject: string;
  gradeBand: string;
  [key: string]: unknown;
}

/**
 * @param unitId the catalogue id: `normalizeCurriculumSkillId(skill.id)`.
 */
export function extractSkillUnit(skill: SkillSource, unitId: string, options: ExtractOptions): ContentUnit {
  const policy = options.policy ?? DEFAULT_POLICY;
  const ctx = unitContext("skills", [skill.subject], policy);
  return buildUnit({
    domain: "skills",
    unitId,
    ctx,
    gradeBand: str(skill.gradeBand),
    title: str(skill.title),
    leaves: leavesOf(skill),
    options,
    classify: (leaf) => {
      switch (leaf.pattern) {
        case "title":
        case "description":
          return translatable("learner");
        case "adultDescription":
          return translatable("adult");
        case "evidenceStatements[]":
          return outOfScope("assessment_spec");
        case "frameworkRefs[].label":
          return outOfScope("standard_text");
        case "id":
        case "subject":
        case "gradeBand":
        case "subDomain":
        case "prerequisites[]":
        case "universeRefs[]":
        case "frameworkRefs[].framework":
        case "frameworkRefs[].code":
          return fixed("identifier");
        default:
          return UNCLASSIFIED;
      }
    },
  });
}

// ─────────────────────────────── items ───────────────────────────────

/** A placement item record of bank v1, v2 or v3 (plain JSON). */
export type ItemSource = Record<string, unknown> & { itemKey: string; subject: string; gradeBand?: string };

const ITEM_FIXED = new Set([
  "itemKey", "subject", "skillId", "gradeBand", "standardCode", "answerKey", "modalities[]",
  "calibrationMethod", "difficulty", "provenance", "reviewer", "measure", "response_modes[]",
  "content_language", "surface", "choices[].id", "response.kind", "assets[].id", "assets[].kind",
  "assets[].ref", "assets[].src", "assets[].type", "assets[].mimeType", "locale",
]);

/**
 * @param bankId the bank's `bankId` (`baseline-core`, `assessment-bank-v3`);
 *   the unit id is `<bankId>/<itemKey>`.
 */
export function extractItemUnit(item: ItemSource, bankId: string, options: ExtractOptions): ContentUnit {
  const policy = options.policy ?? DEFAULT_POLICY;
  const ctx = unitContext("items", [item.subject], policy);
  return buildUnit({
    domain: "items",
    unitId: `${bankId}/${item.itemKey}`,
    ctx,
    gradeBand: str(item.gradeBand),
    title: null,
    leaves: leavesOf(item),
    options,
    classify: (leaf) => {
      const p = leaf.pattern;
      if (ITEM_FIXED.has(p) || p.startsWith("irt.")) return fixed("identifier");
      if (p === "prompt" || p === "stem" || p === "hints[]" || p === "feedback") return translatable();
      if (p === "accessibility.altText" || p === "accessibility.captions" || p === "assets[].caption" || p === "assets[].alt") {
        return translatable();
      }
      if (p === "choices[].label") return ctx.literacy ? learning("literacy_answer_option") : translatable();
      if (p.startsWith("review.") || p.startsWith("rubric.")) return outOfScope("review_or_scoring");
      if (p === "response.exemplar" || p === "response.criteria[]") return outOfScope("scorer_facing");
      return UNCLASSIFIED;
    },
  });
}

// ─────────────────────────────── lessons ───────────────────────────────

/** A lesson-shell `LessonTemplate` (served copy, from `getAllTemplates()`). */
export type LessonTemplateSource = Record<string, unknown> & {
  id: string;
  tutorSlug: string;
  lesson: Record<string, unknown> & { title?: unknown; steps?: unknown };
  gradeBand?: string;
};

/** Step kinds graded by the scoring ladder (`isScoredKind` in @aivo/lesson-shell). */
const SCORED_STEP_KINDS = new Set(["mcq", "guided", "order", "speak", "exit", "manipulate"]);

const LESSON_TOP_FIXED = new Set(["id", "tutorSlug", "skillCode", "graphSkillIds[]", "evidenceRole", "difficultyBand", "gradeBand", "lesson.skillCode"]);
/**
 * `courseScope` says which course a lesson's target belongs to and why. It is
 * planner and educator metadata: no learner surface serves it. Its pathway
 * tokens, prerequisite skill ids and assignment status are identifiers; the
 * course names and the grade decision are prose for adults.
 */
const LESSON_COURSE_SCOPE_FIXED = new Set(["courseScope.pathways[]", "courseScope.prerequisiteSkillIds[]", "courseScope.courseAssignmentStatus"]);
const LESSON_COURSE_SCOPE_ADULT = new Set(["courseScope.courseNames[]", "courseScope.gradeDecision"]);
const LESSON_TOP_TRANSLATABLE = new Set(["lesson.title", "lesson.objective", "lesson.why", "lesson.byEnd", "lesson.nextUp", "lesson.homeworkTie", "lesson.already[]"]);
const STEP_TRANSLATABLE = new Set([
  "prompt", "simplePrompt", "title", "chunks[]", "vocab[]", "hints[]", "anotherWay", "feedbackRight", "brainWhy",
  "readAloud", "micLabel", "runLine", "mouthCue.tip", "visual.caption", "visual.bars[].label",
  "visual.numberline.fromLabel", "visual.numberline.toLabel", "visual.numberline.points[].label",
  "visual.terms[].gloss", "subjects[].t",
  // teaching-program/v1 worked models: the beat copy a learner reads or hears
  // (staticEquivalent is the figure's accessible text), a stimulus's letter tag
  // (it matches the step's visual.bars[].label) and the skin's nouns.
  "teachingModel.beats[].narration", "teachingModel.beats[].caption", "teachingModel.beats[].why",
  "teachingModel.beats[].staticEquivalent", "teachingModel.beats[].tag", "teachingModel.skin.wholeNoun",
  "teachingModel.skin.partNoun",
  // teaching-segment/v1 (teaching-first frontend): the demonstration's path
  // line, beat and reteach copy, the guided/fresh tries' prompt, hints,
  // option labels (scored by index, never by label) and confirmation, the
  // misconception check and its feedback, and each picture
  // variant's label, intro and the nouns its {whole}/{part} placeholders take.
  "teaching.path", "teaching.model.beats[].caption", "teaching.model.beats[].why",
  "teaching.model.guided.prompt", "teaching.model.guided.hints[]", "teaching.model.guided.right",
  "teaching.model.guided.choices[].label",
  "teaching.model.misconception.prompt", "teaching.model.misconception.feedbackYes",
  "teaching.model.misconception.feedbackNo", "teaching.model.misconception.reteach[].caption",
  "teaching.model.misconception.reteach[].why", "teaching.model.misconception.fresh.prompt",
  "teaching.model.misconception.fresh.hints[]", "teaching.model.misconception.fresh.right",
  "teaching.model.misconception.fresh.choices[].label",
  "teaching.model.variants[].label", "teaching.model.variants[].intro", "teaching.model.variants[].nouns.whole",
  "teaching.model.variants[].nouns.wholes", "teaching.model.variants[].nouns.part",
  "teaching.model.variants[].nouns.parts",
  // LJ WS4/WS6: guided worked-example prompts/hints and rubric review criteria.
  "guidedWorkedExample.tutorTurnPrompt", "guidedWorkedExample.learnerTurnPrompt",
  "guidedWorkedExample.blanks[].hint", "rubricReview.rubricCriteria[]", "unscoredReason",
]);
const STEP_FIXED = new Set([
  "id", "stage", "kind", "difficultyTier", "purpose", "constructId", "objectiveRole", "choices[].e", "items[].e",
  "subjects[].e", "visual.type", "visual.emoji", "visual.bars[].color", "visual.numberline.points[].color",
  "mouthCue.glyph", "speechTarget.lang", "speechTarget.voiceHint", "domainTask.schema", "domainTask.construct",
  "domainTask.itemRef.itemKey",
  // LJ WS4/WS6/WS7 step contract tokens (machine-read identifiers/enums, never translated).
  "workMode", "expectedAnswerForm", "studioToolKind",
  "rubricReview.subject", "rubricReview.modelReviewMode",
  "guidedWorkedExample.pattern", "guidedWorkedExample.blanks[].id", "guidedWorkedExample.blanks[].expectedAnswer",
  // Worked-model structure: the renderer draws from these semantic tokens, so
  // translating them would break the drawing.
  "teachingModel.schema", "teachingModel.mode", "teachingModel.programId", "teachingModel.nodeId",
  "teachingModel.representation", "teachingModel.skin.contextId", "teachingModel.skin.art",
  "teachingModel.beats[].id", "teachingModel.beats[].action", "teachingModel.beats[].focus[]",
  "teachingModel.beats[].state.shape",
  // teaching-segment/v1 structure: ids the runtime's cursor/ledger key on and
  // the semantic tokens the studio renders from.
  "teaching.version", "teaching.segmentId", "teaching.domain", "teaching.model.kind", "teaching.model.construct",
  "teaching.model.beats[].id", "teaching.model.beats[].action", "teaching.model.guided.id",
  "teaching.model.misconception.id", "teaching.model.misconception.reteach[].id",
  "teaching.model.misconception.reteach[].action", "teaching.model.misconception.fresh.id",
  "teaching.model.variants[].variant",
]);
const STEP_TARGET_TEXT = new Set(["visual.sentences[]", "visual.words[]", "visual.terms[].term"]);

function tutorSubjects(tutor: string): string[] {
  return [...((TUTOR_SUBJECTS as Record<string, readonly string[]>)[tutor] ?? [])];
}

export function extractLessonUnit(template: LessonTemplateSource, options: ExtractOptions): ContentUnit {
  const policy = options.policy ?? DEFAULT_POLICY;
  const ctx = unitContext("lessons", tutorSubjects(template.tutorSlug), policy);
  const steps = Array.isArray(template.lesson.steps) ? (template.lesson.steps as unknown[]) : [];
  const sceneRefs = steps
    .map((s) => (isRecord(s) && isRecord(s.scene) ? str(s.scene.sceneId) : null))
    .filter((id): id is string => id !== null);
  if (ctx.worldLanguage) {
    const tag = steps.map((s) => (isRecord(s) && isRecord(s.speechTarget) ? s.speechTarget.lang : null)).find((t) => typeof t === "string");
    ctx.targetLanguage = baseLanguage(tag);
  }
  const scoped = ctx.literacy || ctx.worldLanguage;
  // A misconception reteach holds whole steps: they are classified by the same
  // step rules, against the nested step (each nesting adds the reteach object
  // and the step to `objects`).
  const RETEACH_STEPS = "misconceptionReteach.steps[].";
  const classifyStep = (s: string, objects: Record<string, unknown>[], depth: number): Classification => {
    if (s === "misconceptionReteach.misconceptionId") return fixed("identifier");
    if (s.startsWith(RETEACH_STEPS)) return classifyStep(s.slice(RETEACH_STEPS.length), objects, depth + 2);
    const step = objects[depth] ?? {};
    if (STEP_FIXED.has(s) || s.startsWith("presentation.") || s.startsWith("taskUnderstanding.")) return fixed("identifier");
    if (s.startsWith("domainTask.payload.")) return outOfScope("banked_item_payload");
    if (STEP_TRANSLATABLE.has(s)) return translatable();
    if (STEP_TARGET_TEXT.has(s)) return scoped ? learning("target_language_text") : translatable();
    if (s === "choices[].t" || s === "items[].t") {
      return ctx.literacy && SCORED_STEP_KINDS.has(String(step.kind)) ? learning("literacy_answer_option") : translatable();
    }
    if (s === "micSeed") {
      const lang = isRecord(step.speechTarget) ? baseLanguage(step.speechTarget.lang) : null;
      return scoped || lang ? learning("modelled_utterance", lang) : answerBound("expected_utterance");
    }
    if (s === "mouthCue.sound") return learning("articulation_target");
    return UNCLASSIFIED;
  };
  return buildUnit({
    domain: "lessons",
    unitId: template.id,
    ctx,
    gradeBand: str(template.gradeBand),
    title: str(template.lesson.title),
    // Embedded scenes are scene units (they are seed copies).
    leaves: leavesOf(template, (pattern) => pattern === "lesson.steps[].scene"),
    options,
    sceneRefs,
    context: (leaf) => {
      const step = leaf.objects[2];
      if (!leaf.pattern.startsWith("lesson.steps[].") || !step) return {};
      return { stepId: str(step.id) ?? undefined, stepKind: str(step.kind) ?? undefined, stage: str(step.stage) ?? undefined };
    },
    classify: (leaf) => {
      const p = leaf.pattern;
      if (LESSON_TOP_FIXED.has(p) || LESSON_COURSE_SCOPE_FIXED.has(p)) return fixed("identifier");
      if (LESSON_COURSE_SCOPE_ADULT.has(p)) return outOfScope("course_scope_metadata");
      // teaching-program/v1 provenance (program, digests, realization): never copy.
      if (p.startsWith("teaching.") || p.startsWith("lesson.teaching.")) return fixed("identifier");
      if (LESSON_TOP_TRANSLATABLE.has(p)) return translatable();
      if (!p.startsWith("lesson.steps[].")) return UNCLASSIFIED;
      return classifyStep(p.slice("lesson.steps[].".length), leaf.objects, 2);
    },
  });
}

// ─────────────────────────────── packs ───────────────────────────────

/** A content-pack `ContentPack`. */
export type ContentPackSource = Record<string, unknown> & { id: string; subject: string; gradeBand?: string; title?: string };

const PACK_FIXED = new Set([
  "id", "version", "subject", "gradeBand", "skillGraphRefs[]", "license", "publishedAt", "publisher.name",
  "publisher.email", "assets[].id", "assets[].kind", "assets[].src", "assets[].checksum", "assets[].lang",
  "activities[].id", "activities[].skillId", "activities[].type", "activities[].difficulty", "activities[].phase",
  "activities[].assetRefs[]", "activities[].tags[]", "activities[].choices[].id", "activities[].choices[].value",
  "activities[].adaptations.functioningLevels[]", "activities[].evidenceClaim.demand",
  // D16 sensitive-topic tags: values from CONTENT_TOPICS, read by the
  // learner's topic exclusions and never shown or translated.
  "activities[].topics[]",
]);

export function extractPackUnit(pack: ContentPackSource, options: ExtractOptions): ContentUnit {
  const policy = options.policy ?? DEFAULT_POLICY;
  const ctx = unitContext("packs", [pack.subject], policy);
  const scoped = ctx.literacy || ctx.worldLanguage;
  return buildUnit({
    domain: "packs",
    unitId: pack.id,
    ctx,
    gradeBand: str(pack.gradeBand),
    title: str(pack.title),
    leaves: leavesOf(pack),
    options,
    context: (leaf) => {
      const level = /^activities\[\]\.adaptations\.variants\.([A-Z_]+)\./.exec(leaf.pattern);
      return level ? { functioningLevel: level[1] } : {};
    },
    classify: (leaf) => {
      const p = leaf.pattern;
      if (PACK_FIXED.has(p) || /^levelAdaptations\.[A-Z_]+\.responseModes\[\]$/.test(p)) return fixed("identifier");
      if (/^activities\[\]\.adaptations\.variants\.[A-Z_]+\.(responseMode|evidenceClaim\.demand)$/.test(p)) return fixed("identifier");
      // The variant's full set of accepted response modalities: an enum list,
      // like the singular `responseMode` above and `levelAdaptations` below.
      if (/^activities\[\]\.adaptations\.variants\.[A-Z_]+\.responseModes\[\]$/.test(p)) return fixed("identifier");
      // LevelVariant v2 (CC6, D4/D5): what the variant is served as and who
      // vouched for it. `type`, `scoring` and `authoredBy` are enums,
      // `assetRefs[]` and `choices[].id` are identifiers, and `agentReview`
      // names the writer run, the reviewer run, the batch and the review time.
      // None of them is shown to a learner.
      if (
        /^activities\[\]\.adaptations\.variants\.[A-Z_]+\.(type|scoring|authoredBy|assetRefs\[\]|choices\[\]\.id|agentReview\.(writer|reviewer|batch|reviewedAt))$/.test(p)
      ) {
        return fixed("identifier");
      }
      if (/^activities\[\]\.adaptations\.variants\.[A-Z_]+\.prompt$/.test(p)) return translatable();
      // A variant's answer options are read the same way as the activity's own.
      if (/^activities\[\]\.adaptations\.variants\.[A-Z_]+\.choices\[\]\.label$/.test(p)) {
        return ctx.literacy ? learning("literacy_answer_option") : translatable();
      }
      // The passage, scenario or data table that every functioning-level
      // variant keeps. In a literacy or world-language pack it is the text
      // being studied, as a scene's evidence passage is; elsewhere it is
      // learner-facing prose like the prompt.
      if (p === "activities[].stimulus") return scoped ? learning("reading_passage") : translatable();
      if (/^activities\[\]\.adaptations\.variants\.[A-Z_]+\.(supports\[\]|evidenceClaim\.note)$/.test(p)) return outOfScope("facilitator_metadata");
      if (p === "activities[].title" || p === "activities[].prompt" || p === "assets[].alt" || p === "assets[].label") return translatable();
      if (p === "activities[].choices[].label") return ctx.literacy ? learning("literacy_answer_option") : translatable();
      if (p === "activities[].expectedAnswer") return scoped ? learning("expected_utterance") : answerBound("expected_answer");
      // Machine-readable phoneme sequence (`/f/`, `/r/`): structured TTS and
      // accessibility metadata, never shown as prose and never translated.
      if (p === "activities[].targetPhonemes[]") return fixed("phoneme_notation");
      // `unclaimedLevels.<LEVEL>` is the author's reason a functioning level is
      // not claimed: pack metadata for adults, like `levelAdaptations`.
      if (
        p === "title" || p.startsWith("review.") || p.startsWith("levelAdaptations.") || p.startsWith("defaultAdaptations.") ||
        /^unclaimedLevels\.[A-Z_]+$/.test(p)
      ) {
        return outOfScope("pack_metadata");
      }
      if (p.startsWith("activities[].rubric.") || p === "activities[].evidenceClaim.note") return outOfScope("teacher_facing");
      return UNCLASSIFIED;
    },
  });
}

// ─────────────────────────────── scenes ───────────────────────────────

/** A content-pack `SceneSpec`. */
export type SceneSource = Record<string, unknown> & { sceneId: string; tutor: string; band?: string; answer?: unknown };

/** Literacy band activities (scene-spec `literacyActivityFields`: they carry `lang`). */
const LITERACY_ACTIVITY_KINDS = new Set(["compose", "organizer", "trace", "soundbox", "reader", "annotate", "listen", "rehearse", "converse"]);

/** Inside a literacy activity: the strings that ARE the learning text. */
const LITERACY_LEARNING = new Set([
  "tokens[].text", "draft[].text", "base", "dimensions[].options[].text", "passages[].text", "passages[].title",
  "passages[].sentences[].text", "cards[].text", "lines[][].text", "tiles[].text", "tiles[].say", "word", "picture",
  "chain[]", "say", "options[].label", "left[].label", "model.text", "model.sound", "turns[].line",
  "turns[].options[].text", "title", "board[].label", "glyph",
]);

/** Keys that are identifiers or enums wherever they appear in an activity. */
const ACTIVITY_FIXED_KEYS = new Set([
  "kind", "mode", "type", "id", "glyph", "pattern", "chart", "layout", "editor", "algorithm", "ask", "script",
  "direction", "task", "testVariable", "metric", "key", "labelKey", "outputKey", "output", "sentenceId", "lang",
  "template", "family", "facing", "trend", "central", "gene", "dominant", "sex", "start", "op", "name", "var",
  "dir", "event", "sense", "bin", "formula", "targetFormula", "targetUnit", "responseKeys", "slotIds", "inputs",
  "palette", "cells", "parents", "parentA", "parentB", "ligands", "from", "to", "seed", "sourceDate", "author",
  "source", "model",
]);

/** Keys that are support-layer copy wherever they appear in an activity. */
const ACTIVITY_TRANSLATABLE_KEYS = new Set([
  "label", "sublabel", "hint", "prompt", "claim", "claims", "sentences", "labels", "text", "options", "outcomeLabel",
  "xLabel", "yLabel", "describe", "body", "title", "line", "goal", "categories", "dominantLabel", "recessiveLabel",
  "origin", "say", "feedback", "cue", "question",
]);

const SCENE_TOP_FIXED = new Set(["sceneId", "tutor", "band", "theme", "skill", "primitive", "variant", "targetVoice", "celebration", "scaffolds[]"]);
const SCENE_TOP_TRANSLATABLE = new Set(["prompt", "greet", "nudge", "oops", "win", "another"]);

function collectStrings(value: unknown, out: Set<string>): void {
  if (typeof value === "string") out.add(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (isRecord(value)) for (const [k, v] of Object.entries(value)) if (k !== "question") collectStrings(v, out);
}

function classifyActivity(
  rel: string,
  key: string,
  activity: Record<string, unknown>,
  ctx: UnitContext,
  science: boolean,
): Classification {
  const kind = str(activity.kind) ?? "";
  if (LITERACY_ACTIVITY_KINDS.has(kind)) {
    const lang = baseLanguage(activity.lang) ?? ctx.targetLanguage;
    if (LITERACY_LEARNING.has(rel)) {
      if (rel === "glyph") return lang ? learning("literacy_glyph", lang) : fixed("identifier");
      return lang ? learning("literacy_activity_text", lang) : translatable();
    }
  }
  if (kind === "evidence" && (rel === "claim" || rel === "sentences[]") && ctx.literacy) return learning("reading_passage");
  if (science && (key === "unit" || rel === "question" || rel === "model" || rel === "template")) return fixed("science_notation");
  if (rel === "reactants[].label" || rel === "products[].label" || (science && (rel === "reactants[]" || rel === "products[]"))) {
    return fixed("science_notation");
  }
  if (key === "unit") return translatable();
  if (rel === "partner.name") return fixed("proper_name");
  if (ACTIVITY_FIXED_KEYS.has(key)) return fixed("identifier");
  if (ACTIVITY_TRANSLATABLE_KEYS.has(key)) return translatable();
  return UNCLASSIFIED;
}

export function extractSceneUnit(scene: SceneSource, options: ExtractOptions): ContentUnit {
  const policy = options.policy ?? DEFAULT_POLICY;
  const ctx = unitContext("scenes", tutorSubjects(scene.tutor), policy);
  const activity = isRecord(scene.bandActivity) ? scene.bandActivity : isRecord(scene.scienceActivity) ? scene.scienceActivity : null;
  if (ctx.worldLanguage) {
    const sources = Array.isArray(scene.sources) ? scene.sources : [];
    const sourceLang = sources.map((s) => (isRecord(s) ? s.lang : null)).find((l) => typeof l === "string");
    ctx.targetLanguage = baseLanguage(activity?.lang) ?? baseLanguage(scene.targetVoice) ?? baseLanguage(sourceLang);
  }
  const answerStrings = new Set<string>();
  collectStrings(scene.answer, answerStrings);

  return buildUnit({
    domain: "scenes",
    unitId: scene.sceneId,
    ctx,
    gradeBand: str(scene.band),
    title: str(scene.title),
    leaves: leavesOf(scene),
    options,
    classify: (leaf) => {
      const p = leaf.pattern;
      if (p.startsWith("answer.")) {
        if (p === "answer.question") return translatable();
        if (p === "answer.options[]" || p === "answer.correct") return answerBound("answer_option");
        return fixed("answer_key");
      }
      const c = classifyScenePath(p, leaf, ctx, activity);
      // Text an answer is checked against stays with the key.
      if (c.role === "translatable" && answerStrings.has(leaf.value)) return answerBound("equals_answer_value");
      return c;
    },
  });
}

function classifyScenePath(
  p: string,
  leaf: Leaf,
  ctx: UnitContext,
  activity: Record<string, unknown> | null,
): Classification {
  if (SCENE_TOP_FIXED.has(p)) return fixed("identifier");
  if (p === "title") return outOfScope("authoring_title");
  if (SCENE_TOP_TRANSLATABLE.has(p)) return translatable();
  if (p.startsWith("manipulatives[].") || p === "container.art") return fixed("identifier");
  if (p === "container.label") return translatable();
  if (p === "sources[].label") {
    // Word and letter chips: Lingua marks them with `lang`; in an option A
    // literacy scene the chips are the phonics or spelling targets.
    const source = leaf.objects[leaf.objects.length - 1];
    const lang = baseLanguage(source?.lang);
    if (lang) return learning("target_language_word", lang);
    return ctx.literacy ? learning("literacy_word_chip") : translatable();
  }
  if (p === "sources[].category" || p === "sources[].lang" || p === "zones[].accepts" || p === "zones[].emoji") return fixed("identifier");
  if (p === "zones[].label" || p === "zones[].sublabel") return translatable();
  if (p === "speech.word" || p === "speech.sound" || p === "speech.chips[]") return learning("speech_target");
  if (p === "speech.hint") return translatable();
  if (p === "code.seed[]") return fixed("identifier");
  if (p === "pads[].label" || p === "cards[].label") return translatable();
  if (p === "pads[].emoji" || p === "cards[].emoji") return fixed("identifier");
  for (const prefix of ["bandActivity.", "scienceActivity."]) {
    if (p.startsWith(prefix) && activity) {
      return classifyActivity(p.slice(prefix.length), leaf.key, activity, ctx, prefix === "scienceActivity.");
    }
  }
  return UNCLASSIFIED;
}

// ─────────────────────────────── helpers ───────────────────────────────

/** Index units by id; duplicate ids are returned for the caller to report. */
export function indexUnits(units: readonly ContentUnit[]): { byId: Map<string, ContentUnit>; duplicates: string[] } {
  const byId = new Map<string, ContentUnit>();
  const duplicates: string[] = [];
  for (const unit of units) {
    if (byId.has(unit.unitId)) duplicates.push(unit.unitId);
    else byId.set(unit.unitId, unit);
  }
  return { byId, duplicates };
}

/** Subjects of a tutor (lesson-shell and scene units), for callers mapping K-T0 records. */
export function subjectsForTutor(tutor: TutorKey | string): string[] {
  return tutorSubjects(tutor);
}
