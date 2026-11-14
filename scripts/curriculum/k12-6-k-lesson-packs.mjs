#!/usr/bin/env node
/**
 * K12-6: generate the Kindergarten skill-lesson packs.
 *
 * The PreK program (K12-5) closed every PreK skill by generating a full
 * planner loop per skill from owner-approved protocol sources. Kindergarten
 * has the same shape of gap: the hand-authored `<subject>-k-fall-2026` packs
 * teach a few framework-graph skills each, while most of the 356 K universe
 * entries map to the reviewed `k12w1-*` / `k12w2-*` K-8 graphs (and the
 * remaining CCSS-K skills) that no pack teaches through the whole
 * instruction → guided → independent → transfer → reflection loop.
 *
 * This script turns the authored lesson sources in
 * scripts/curriculum/k-lessons/<subject>.mjs (see the README there) into one
 * `<subject>-k-lessons-fall-2026` pack per subject with EIGHT activities per
 * skill at all five functioning levels:
 *
 *   instruction          the authored teach script (narration)
 *   guided_practice      the easier task with its one hint (tap, keyed)
 *   independent_practice the on-level task (multiple_choice, keyed)
 *   independent_practice the matching task (match, keyed pairs)
 *   formative_check      a third instance (multiple_choice, keyed)
 *   reteach              the authored slower path (narration)
 *   transfer             the harder / new-setting task (tap, keyed)
 *   summative            keyed check + accuracy/independence rubric
 *
 * Everything is read to the child; nothing is timed; every scored step is
 * keyed. The output files are marked generated: re-run after editing a source
 * and `--check` fails CI on drift.
 *
 *   node scripts/curriculum/k12-6-k-lesson-packs.mjs                      # write
 *   node scripts/curriculum/k12-6-k-lesson-packs.mjs --check              # drift gate
 *   node scripts/curriculum/k12-6-k-lesson-packs.mjs --validate-source X  # author loop
 *   node scripts/curriculum/k12-6-k-lesson-packs.mjs --coverage           # which K skills still lack a source
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOURCE_DIR = join(REPO_ROOT, "scripts/curriculum/k-lessons");
const SEEDS_DIR = join(REPO_ROOT, "packages/content-pack/src/seeds");
const CATALOGUE = join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json");

/** universe subject → pack slug, pack subject, title, tutor. */
export const SUBJECTS = {
  math: { slug: "math", subject: "math", title: "Math", tutor: "Nova" },
  reading: { slug: "ela", subject: "ela", title: "Reading", tutor: "Sage" },
  writing: { slug: "writing", subject: "writing", title: "Writing", tutor: "Sage" },
  science: { slug: "science", subject: "science", title: "Science", tutor: "Spark" },
  "social-studies": { slug: "social-studies", subject: "social_studies", title: "Social Studies", tutor: "Chrono" },
  social: { slug: "sel", subject: "sel", title: "Social-Emotional Learning", tutor: "Harmony" },
  coding: { slug: "coding", subject: "coding", title: "Coding", tutor: "Pixel" },
  speech: { slug: "speech", subject: "speech", title: "Speech and Communication", tutor: "Echo" },
  geography: { slug: "geography", subject: "geography", title: "Geography", tutor: "Atlas" },
  music: { slug: "music", subject: "music", title: "Music", tutor: "Cadence" },
  "physical-education": { slug: "pe-health", subject: "pe_health", title: "PE and Health", tutor: "Vigor" },
  "world-languages": { slug: "world-languages", subject: "world_languages", title: "World Languages", packTitle: "World Languages (Spanish)", tutor: "Lingua" },
  engineering: { slug: "stem-engineering", subject: "stem_engineering", title: "STEM and Engineering", tutor: "Forge" },
  "executive-function": { slug: "executive-function", subject: "executive_function", title: "Executive Function", tutor: "Compass" },
  life: { slug: "life-skills", subject: "life_skills", title: "Life Skills", tutor: "Compass" },
  art: { slug: "creative-arts", subject: "creative_arts", title: "Creative Arts", tutor: "Muse" },
};

export const PLACEHOLDER_RE = /\bTODO\b|\bTBD\b|lorem|\[insert|example item|sample (item|question|answer|stem|content|lesson|entry)/i;
export const SPEED_RE = /as fast as|how fast|beat the (timer|clock)|within \d+ seconds|\brace (the|to)\b|\bhurry\b/i;

const camel = (slug) => slug.replace(/[^a-zA-Z0-9]+([a-zA-Z0-9])/g, (_, c) => c.toUpperCase()).replace(/^[^a-zA-Z]+/, "");
const q = (s) => JSON.stringify(s);
const slugOf = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const firstSentence = (text) => {
  const m = /^(.*?[.!?])(\s|$)/.exec(text.trim());
  return (m ? m[1] : text.trim()).trim();
};
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const strip = (s) => s.replace(/\.$/, "");
// A hint that already ends in "?" or "!" keeps its own mark (no "?." pairs).
const endSentence = (s) => (/[.?!]$/.test(s) ? s : `${s}.`);

// ─────────────────────────── catalogue ───────────────────────────
function loadCatalogue() {
  const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8"));
  const bySubject = new Map();
  for (const s of catalogue.skills) {
    if (s.gradeBand !== "K") continue;
    if (!SUBJECTS[s.subject]) continue;
    const original = /original id ([^\s)]+)/.exec(s.source ?? "")?.[1] ?? s.id;
    const graph = /\(seed ([a-z0-9-]+)/.exec(s.source ?? "")?.[1] ?? null;
    if (!bySubject.has(s.subject)) bySubject.set(s.subject, new Map());
    bySubject.get(s.subject).set(s.id, { ...s, originalId: original, graphId: graph });
  }
  return bySubject;
}

// ─────────────────────────── sources ─────────────────────────────
async function loadSource(universeSubject) {
  const single = join(SOURCE_DIR, `${universeSubject}.mjs`);
  const dir = join(SOURCE_DIR, universeSubject);
  const files = [];
  if (existsSync(single)) files.push(single);
  if (existsSync(dir) && statSync(dir).isDirectory()) {
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".mjs")).sort()) files.push(join(dir, f));
  }
  if (files.length === 0) return null;
  const lessons = {};
  for (const file of files) {
    let mod;
    try {
      mod = await import(pathToFileURL(file).href);
    } catch (err) {
      throw new Error(`${file.replace(REPO_ROOT + "/", "")}: cannot load (${err?.message ?? err})`);
    }
    if (!mod.lessons || typeof mod.lessons !== "object") throw new Error(`${file}: must export \`lessons\``);
    for (const [id, lesson] of Object.entries(mod.lessons)) {
      if (lessons[id]) throw new Error(`${file}: skill ${id} is authored twice`);
      lessons[id] = { ...lesson, __file: file };
    }
  }
  return lessons;
}

// ─────────────────────────── validation ──────────────────────────
function checkText(problems, where, text, min) {
  if (typeof text !== "string" || text.trim().length === 0) return problems.push(`${where}: missing text`);
  if (text.trim().length < min) problems.push(`${where}: too short (${text.trim().length} < ${min} characters)`);
  if (PLACEHOLDER_RE.test(text)) problems.push(`${where}: placeholder text ("${text.match(PLACEHOLDER_RE)[0]}")`);
  if (SPEED_RE.test(text)) problems.push(`${where}: speed-scored wording ("${text.match(SPEED_RE)[0]}")`);
}
function checkTask(problems, where, task, { hint = false } = {}) {
  if (!task || typeof task !== "object") return problems.push(`${where}: missing`);
  checkText(problems, `${where}.prompt`, task.prompt, 40);
  if (!Array.isArray(task.choices) || task.choices.length < 2 || task.choices.length > 4) problems.push(`${where}.choices: need 2–4 choices`);
  else {
    for (const [i, c] of task.choices.entries()) checkText(problems, `${where}.choices[${i}]`, c, 3);
    if (new Set(task.choices.map((c) => String(c).trim().toLowerCase())).size !== task.choices.length) problems.push(`${where}.choices: duplicate labels`);
    if (!Number.isInteger(task.correct) || task.correct < 0 || task.correct >= task.choices.length) problems.push(`${where}.correct: must index one of the choices`);
  }
  if (hint) checkText(problems, `${where}.hint`, task.hint, 15);
}
export function validateLesson(id, lesson, skill) {
  const problems = [];
  if (!skill) problems.push(`${id}: not a kindergarten skill of this subject in the catalogue`);
  checkText(problems, "materials", lesson.materials, 8);
  checkText(problems, "teach", lesson.teach, 120);
  checkTask(problems, "guided", lesson.guided, { hint: true });
  checkTask(problems, "practice", lesson.practice);
  if (!lesson.sort || !Array.isArray(lesson.sort.pairs)) problems.push("sort.pairs: missing");
  else {
    checkText(problems, "sort.prompt", lesson.sort.prompt, 40);
    if (lesson.sort.pairs.length < 3 || lesson.sort.pairs.length > 4) problems.push("sort.pairs: need 3–4 pairs");
    for (const [i, p] of lesson.sort.pairs.entries()) {
      if (!Array.isArray(p) || p.length !== 2) { problems.push(`sort.pairs[${i}]: need [left, right]`); continue; }
      checkText(problems, `sort.pairs[${i}][0]`, p[0], 3);
      checkText(problems, `sort.pairs[${i}][1]`, p[1], 3);
    }
    const lefts = lesson.sort.pairs.map((p) => String(p?.[0] ?? "").toLowerCase());
    const rights = lesson.sort.pairs.map((p) => String(p?.[1] ?? "").toLowerCase());
    if (new Set(lefts).size !== lefts.length) problems.push("sort.pairs: duplicate left items");
    if (new Set(rights).size < 2) problems.push("sort.pairs: the right-hand items must name at least two different answers");
  }
  checkTask(problems, "check", lesson.check);
  checkText(problems, "reteach", lesson.reteach, 120);
  checkTask(problems, "transfer", lesson.transfer);
  if (lesson.transfer) checkText(problems, "transfer.setting", lesson.transfer.setting, 4);
  checkTask(problems, "show", lesson.show);
  if (!lesson.show?.rubric) problems.push("show.rubric: missing");
  else {
    checkText(problems, "show.rubric.what", lesson.show.rubric.what, 10);
    for (const k of ["notYet", "partly", "yes"]) checkText(problems, `show.rubric.${k}`, lesson.show.rubric[k], 20);
    if (/\b(fail|fails|failed|wrong)\b/i.test(lesson.show.rubric.notYet ?? "")) problems.push("show.rubric.notYet: describes what the adult sees, never 'fails' or 'wrong'");
  }
  return problems.map((p) => `${id}: ${p}`);
}

const normText = (t) => String(t ?? "").trim().toLowerCase().replace(/\s+/g, " ");
/** The keyed tasks of a lesson, in the order the generator emits them. */
const KEYED_TASKS = ["guided", "practice", "check", "transfer", "show"];
/** The phases the content-pack validator treats as independent: the prompt may not print the answer. */
const INDEPENDENT_TASKS = new Set(["practice", "transfer", "show"]);

export function validateSource(universeSubject, lessons, skills) {
  const problems = [];
  const seenTexts = new Map();
  const distractorSets = new Map(); // sorted distractor labels -> "skill.task" (content-pack `template_distractors`)
  for (const [id, lesson] of Object.entries(lessons)) {
    problems.push(...validateLesson(id, lesson, skills.get(id)));
    for (const [field, text] of [["teach", lesson.teach], ["reteach", lesson.reteach], ["sort", lesson.sort?.prompt], ...KEYED_TASKS.map((t) => [t, lesson[t]?.prompt])]) {
      if (typeof text !== "string") continue;
      const key = normText(text);
      const prior = seenTexts.get(key);
      if (prior && prior.id !== id) problems.push(`${id}: ${field} repeats ${prior.id}.${prior.field} word for word (template clone)`);
      else if (prior) problems.push(`${id}: ${field} repeats ${prior.field} word for word (every activity needs its own prompt)`);
      seenTexts.set(key, { id, field });
    }
    for (const task of KEYED_TASKS) {
      const t = lesson[task];
      if (!t || !Array.isArray(t.choices) || !Number.isInteger(t.correct)) continue;
      const distractors = t.choices.filter((_, i) => i !== t.correct).map(normText).filter(Boolean).sort();
      if (distractors.length >= 2) {
        const key = distractors.join("\u0000");
        const prior = distractorSets.get(key);
        if (prior) problems.push(`${id}: ${task} shares an identical distractor set with ${prior} (${distractors.join(", ")}); distractors must be plausible wrong answers for their own prompt`);
        else distractorSets.set(key, `${id}.${task}`);
      }
      // Mirrors the content-pack `answer_supplied_in_prompt` rule, which only
      // fires for sentence-length answers (three words or more) printed verbatim.
      const answer = normText(t.choices[t.correct]);
      if (INDEPENDENT_TASKS.has(task) && answer.split(" ").length >= 3 && ` ${normText(t.prompt)} `.includes(` ${answer} `)) {
        problems.push(`${id}: ${task} prompt prints its own answer ("${t.choices[t.correct]}"); an independent task must elicit it`);
      }
    }
  }
  return problems;
}

// ─────────────────────────── generation ──────────────────────────
// Every level variant restates the WHOLE prompt (the question or the teaching
// script) and only adds the level's delivery cue. Taking just the first
// sentence dropped the actual question from most keyed activities (e.g. a
// "which number comes next?" item became "The pointer is on 29. Point to it or
// say one word."), and the lesson shell serves the variant in place of the base
// prompt, so a non-STANDARD learner would have been scored on an unanswerable
// prompt. variantPromptProblems() below fails generation if that regresses.
function cues(prompt, materials, kind) {
  const full = prompt.trim();
  if (kind === "narration") {
    return [
      `${full} One idea at a time: I show one example, then we look at it again together.`,
      `${full} Watch and listen; point to what I name.`,
      `${full} Watch the picture; point to or look at what I name.`,
      `show it with the real ${materials} while the words play, one object at a time; the learner watches, reaches or holds; nothing is asked yet. Say: ${full}`,
    ];
  }
  return [
    `${full} One step at a time: I show one, then you try one.`,
    `${full} Point to it or say one word.`,
    `${full} Point to, look at or tap your answer; the choices stay in the same places.`,
    `with the real ${materials} on the table, ${lower(full)} Reaching, placing or handing over is the answer; the screen mirrors the table.`,
  ];
}

const norm = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * A level variant must still ask what the base prompt asks: every variant
 * prompt has to contain the full source prompt (question or teaching script,
 * compared case-insensitively so "with the real beads on the table, count..."
 * still matches "Count..."). Returns one problem string per violation.
 */
export function variantPromptProblems(id, sourcePrompt, cueList) {
  const want = norm(sourcePrompt);
  const levels = ["SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];
  const problems = [];
  cueList.forEach((cue, i) => {
    if (!norm(cue).includes(want)) problems.push(`${id} ${levels[i]}: level-variant prompt does not carry the full question/script of the base prompt`);
  });
  return problems;
}

function activityTs(activity, cueList, ctx, sink, sourcePrompt) {
  if (sink) sink.push(...variantPromptProblems(activity.id, sourcePrompt, cueList));
  const lines = [];
  lines.push("  lesson({");
  lines.push(`    id: ${q(activity.id)}, title: ${q(activity.title)},`);
  lines.push(`    skillId: ${activity.skillConst}, type: ${q(activity.type)}, phase: ${q(activity.phase)}, difficulty: ${q(activity.difficulty)},`);
  if (activity.tags) lines.push(`    tags: ${q(activity.tags)},`);
  lines.push(`    assetRefs: ${q(activity.assetRefs)},`);
  lines.push(`    prompt: ${q(activity.prompt)},`);
  if (activity.pairs) {
    lines.push("    choices: [");
    for (const [i, [left, right]] of activity.pairs.entries()) lines.push(`      { id: ${q(`${activity.pairId}-${i + 1}`)}, label: ${q(left)}, value: ${q(right)}, correct: true },`);
    lines.push("    ],");
  } else if (activity.choices) {
    lines.push(`    choices: kChoices(${q(activity.choices)}, ${activity.correct}),`);
  }
  if (activity.rubric) {
    lines.push(`    rubric: kRubric(${q(activity.rubric.what)}, ${q(activity.rubric.notYet)}, ${q(activity.rubric.partly)}, ${q(activity.rubric.yes)}),`);
  }
  lines.push("  }, [");
  for (const c of cueList) lines.push(`    ${q(c)},`);
  lines.push(`  ], ${q(ctx)}),`);
  return lines.join("\n");
}

export function buildPack(universeSubject, skills, lessons) {
  const meta = SUBJECTS[universeSubject];
  const packId = `${meta.slug}-k-lessons-fall-2026`;
  const exportName = `${camel(meta.slug)}KLessonsFall2026`;
  const ctx = `${meta.slug}-k-lessons`;
  const consts = skills.map((s) => [`S_${camel(slugOf(s.id))}`, s.originalId]);
  const constOf = Object.fromEntries(skills.map((s, i) => [s.id, consts[i][0]]));
  const graphIds = [...new Set(skills.map((s) => s.graphId))].sort();

  const assets = [
    `  sequenceStrip("steps", ["Watch", "Try together", "Try alone", "Show"], "The four steps of every kindergarten skill lesson: watch, try together, try alone, show what you know."),`,
    `  labeledCards("yes-not-yet", [{ label: "Yes", fill: "#d4edda" }, { label: "Partly", fill: "#fff3b0" }, { label: "Not yet", fill: "#eeeeee" }], "The three rubric cards the adult uses on the show-what-you-know step: yes, partly, not yet."),`,
    `  labeledCards("help-cards", [{ label: "On my own", fill: "#d4edda" }, { label: "One hint", fill: "#fff3b0" }, { label: "With help", fill: "#cfe3f5" }], "The independence cards: on my own, after one hint, with help."),`,
    `  labeledCards("again-pass", [{ label: "Again", fill: "#f5e6c8" }, { label: "Pass", fill: "#e2c2f0" }], "The again and pass cards that stay in the learner's reach throughout."),`,
  ];
  for (const s of skills) {
    const slug = slugOf(s.id);
    assets.push(`  sceneBoard(${q(`board-${slug}`)}, ${q(s.label)}, [{ label: "Watch", fill: "#eef4f1" }, { label: "Try", fill: "#f3efe4" }, { label: "Match", fill: "#fff3b0" }, { label: "Show", fill: "#d4edda" }], ${q(`The lesson board for '${s.label}': watch, try, match, show.`)}),`);
  }

  const acts = [];
  const variantProblems = [];
  for (const s of skills) {
    const L = lessons[s.id];
    const slug = slugOf(s.id);
    const k = constOf[s.id];
    const title = s.label;
    const board = `board-${slug}`;
    const base = `${meta.slug}-k-${slug}`;
    const mats = L.materials;

    acts.push(activityTs({
      id: `${base}-instruction`, title: `${title}: watch and listen`, skillConst: k, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: [board, "steps"], prompt: L.teach.trim(),
    }, cues(L.teach, mats, "narration"), ctx, variantProblems, L.teach));

    acts.push(activityTs({
      id: `${base}-guided`, title: `${title}: try it together`, skillConst: k, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: [board, "steps"], prompt: `${L.guided.prompt.trim()} Hint: ${endSentence(L.guided.hint.trim())}`,
      choices: L.guided.choices, correct: L.guided.correct,
    }, cues(L.guided.prompt, mats, "task"), ctx, variantProblems, L.guided.prompt));

    acts.push(activityTs({
      id: `${base}-independent`, title: `${title}: your turn`, skillConst: k, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: [board], prompt: L.practice.prompt.trim(), choices: L.practice.choices, correct: L.practice.correct,
    }, cues(L.practice.prompt, mats, "task"), ctx, variantProblems, L.practice.prompt));

    acts.push(activityTs({
      id: `${base}-match`, title: `${title}: match them up`, skillConst: k, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: [board], prompt: L.sort.prompt.trim(), pairs: L.sort.pairs, pairId: `${slug}-pair`,
    }, [
      `${L.sort.prompt.trim()} One pair at a time: I slide one card over, then you slide the next.`,
      `${L.sort.prompt.trim()} Point to the two that go together.`,
      `${L.sort.prompt.trim()} Look at or touch the two that go together; the cards stay in place.`,
      `with the real ${mats} on the table, ${lower(L.sort.prompt.trim())} Placing one thing beside its partner is the answer.`,
    ], ctx, variantProblems, L.sort.prompt));

    acts.push(activityTs({
      id: `${base}-check`, title: `${title}: quick check`, skillConst: k, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: [board, "yes-not-yet"], prompt: L.check.prompt.trim(), choices: L.check.choices, correct: L.check.correct,
    }, cues(L.check.prompt, mats, "task"), ctx, variantProblems, L.check.prompt));

    acts.push(activityTs({
      id: `${base}-reteach`, title: `${title}: another way in`, skillConst: k, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: [board, "steps"], prompt: L.reteach.trim(),
    }, cues(L.reteach, mats, "narration"), ctx, variantProblems, L.reteach));

    acts.push(activityTs({
      id: `${base}-transfer`, title: `${title}: ${lower(L.transfer.setting.trim())}`, skillConst: k, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: [`context:${ctx}-transfer`], assetRefs: [board], prompt: L.transfer.prompt.trim(), choices: L.transfer.choices, correct: L.transfer.correct,
    }, cues(L.transfer.prompt, mats, "task"), ctx, variantProblems, L.transfer.prompt));

    acts.push(activityTs({
      id: `${base}-show`, title: `${title}: show what you know`, skillConst: k, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: [board, "yes-not-yet", "help-cards"], prompt: L.show.prompt.trim(), choices: L.show.choices, correct: L.show.correct,
      rubric: { what: strip(L.show.rubric.what.trim()), notYet: L.show.rubric.notYet.trim(), partly: L.show.rubric.partly.trim(), yes: L.show.rubric.yes.trim() },
    }, cues(L.show.prompt, mats, "task"), ctx, variantProblems, L.show.prompt));
  }

  const sourceFiles = [...new Set(skills.map((s) => lessons[s.id].__file.replace(REPO_ROOT + "/", "")))].sort();
  const header = `/**
 * ${meta.title}, Kindergarten — skill lessons, Fall 2026 (K12-6, ${meta.tutor}).
 *
 * GENERATED by scripts/curriculum/k12-6-k-lesson-packs.mjs from
 * ${sourceFiles.map((f) => ` *   ${f}`).join("\n").trimStart()}
 * — do not hand-edit; edit the lesson source and re-run the script (CI runs
 * it with --check).
 *
 * Teaches the ${skills.length} kindergarten skills of ${graphIds.map((g) => `\`${g}\``).join(", ")}
 * that the hand-authored \`${meta.slug}-k-fall-2026\` pack does not carry through a
 * complete planner loop. Every skill has eight activities (instruction →
 * guided → independent → match → formative check → reteach → transfer →
 * summative) at all five functioning levels; every scored step is keyed and
 * every summative check carries an accuracy + independence rubric. Every
 * prompt is read to the child; nothing requires reading; nothing is timed.
 *
 * Human review: the project owner stated on 2026-11-14 that they had reviewed
 * this generated kindergarten content and approved it. The release lead
 * recorded that statement as an owner attestation (owner-attested:2026-11-14).
 * The level-variant prompts were regenerated the same day, after that
 * statement, so that every variant restates the whole base prompt; the owner
 * directed that the content land as reviewed with that fix
 * (docs/backend-prek12-adaptive-2026-11-08/k-lessons-k12-6-variant-delta.md).
 * A regeneration after a lesson-source edit produces new content that needs
 * its own read-through.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { K_LESSONS_DATE, kChoices, kLevelAdaptations, kRubric, labeledCards, lesson, sceneBoard, sealKLessonPack, sequenceStrip } from "./k-shared.js";

${consts.map(([c, id]) => `const ${c} = ${q(id)};`).join("\n")}

const assets: Asset[] = [
${assets.join("\n")}
];

const activities: Activity[] = [
${acts.join("\n")}
];

const draft: Omit<ContentPack, "review"> = {
  id: ${q(packId)},
  title: ${q(`${meta.packTitle ?? meta.title} · Kindergarten · Skill Lessons · Fall 2026`)},
  version: "1.0.0",
  schemaVersion: 1,
  subject: ${q(meta.subject)},
  gradeBand: "K",
  skillGraphRefs: ${q(graphIds)},
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: K_LESSONS_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 8000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: kLevelAdaptations(${q(`the ${meta.title.toLowerCase()} kindergarten skill lessons`)}, "lesson kit: the real objects each lesson names, the yes / partly / not yet cards and the pass card"),
  assets,
  activities,
};

export const ${exportName}: ContentPack = sealKLessonPack(draft, [${consts.map(([c]) => c).join(", ")}],
  ${q(`K12-6: ${meta.tutor} kindergarten skill-lesson pack generated from the authored K lesson sources for the ${skills.length} ${meta.title.toLowerCase()} K skills without a complete planner loop. Read aloud to the child, keyed at every scored step, rubric-scored summatives, nothing timed. Human review: the project owner stated on 2026-11-14 that they had reviewed and approved the generated content (owner attestation owner-attested:2026-11-14, recorded by the release lead). The level-variant prompts were regenerated after that statement to restate the whole base prompt; the owner directed that the content land as reviewed with that fix.`)});
`;
  return { file: `${packId}.ts`, body: header, variantProblems, packId, exportName, skills: skills.length, activities: acts.length, universeSubject, slug: meta.slug, graphIds };
}

export async function generate({ strict = true } = {}) {
  const catalogue = loadCatalogue();
  const outputs = [];
  const problems = [];
  for (const universeSubject of Object.keys(SUBJECTS)) {
    let lessons;
    try {
      lessons = await loadSource(universeSubject);
    } catch (err) {
      problems.push(`${universeSubject}: ${err.message}`);
      continue;
    }
    if (!lessons) continue;
    const skills = catalogue.get(universeSubject) ?? new Map();
    const issues = validateSource(universeSubject, lessons, skills);
    if (issues.length) { problems.push(...issues.map((p) => `${universeSubject}: ${p}`)); if (strict) continue; }
    const taught = Object.keys(lessons).filter((id) => skills.has(id)).map((id) => skills.get(id)).sort((a, b) => a.id.localeCompare(b.id));
    if (taught.length === 0) continue;
    const built = buildPack(universeSubject, taught, lessons);
    if (built.variantProblems.length) problems.push(...built.variantProblems.map((p) => `${universeSubject}: ${p}`));
    outputs.push(built);
  }
  return { outputs, problems };
}

async function coverage() {
  const catalogue = loadCatalogue();
  for (const universeSubject of Object.keys(SUBJECTS)) {
    const lessons = (await loadSource(universeSubject)) ?? {};
    const skills = [...(catalogue.get(universeSubject) ?? new Map()).values()].filter((s) => (s.universeRefs ?? []).length > 0);
    const missing = skills.filter((s) => !lessons[s.id]);
    console.log(`${universeSubject}: ${skills.length - missing.length}/${skills.length} K skills with a lesson source${missing.length ? ` — missing: ${missing.map((s) => s.id).join(", ")}` : ""}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--coverage")) return coverage();
  const fIndex = args.indexOf("--validate-file");
  if (fIndex !== -1) {
    // One source file (a part) against its subject's catalogue — for authors working in parallel.
    const file = resolve(args[fIndex + 1] ?? "");
    const subject = args[fIndex + 2];
    if (!SUBJECTS[subject]) { console.error(`usage: --validate-file <path> <subject>; subject one of ${Object.keys(SUBJECTS).join(", ")}`); process.exit(2); }
    const mod = await import(pathToFileURL(file).href);
    if (!mod.lessons || typeof mod.lessons !== "object") { console.error(`${file}: must export \`lessons\``); process.exit(1); }
    const issues = validateSource(subject, mod.lessons, loadCatalogue().get(subject) ?? new Map());
    if (issues.length) { console.error(`✗ ${file}: ${issues.length} problem(s)`); for (const i of issues) console.error(`  - ${i}`); process.exit(1); }
    console.log(`✓ ${file}: ${Object.keys(mod.lessons).length} lessons valid`);
    process.exit(0);
  }
  const vIndex = args.indexOf("--validate-source");
  if (vIndex !== -1) {
    const subject = args[vIndex + 1];
    const subjects = subject ? [subject] : Object.keys(SUBJECTS);
    const catalogue = loadCatalogue();
    let bad = 0;
    for (const s of subjects) {
      if (!SUBJECTS[s]) { console.error(`unknown subject ${s}; one of ${Object.keys(SUBJECTS).join(", ")}`); process.exit(2); }
      let lessons;
      try {
        lessons = await loadSource(s);
      } catch (err) {
        bad += 1; console.error(`✗ ${s}: ${err.message}`); continue;
      }
      if (!lessons) { console.log(`${s}: no source yet`); continue; }
      const issues = validateSource(s, lessons, catalogue.get(s) ?? new Map());
      if (issues.length) { bad += issues.length; console.error(`✗ ${s}: ${issues.length} problem(s)`); for (const i of issues) console.error(`  - ${i}`); }
      else console.log(`✓ ${s}: ${Object.keys(lessons).length} lessons valid`);
    }
    process.exit(bad ? 1 : 0);
  }
  const check = args.includes("--check");
  const { outputs, problems } = await generate();
  if (problems.length) {
    console.error(`✗ invalid K lesson sources (${problems.length}) — ${check ? "nothing checked" : "their packs are not written; valid subjects still are"}:`);
    for (const p of problems) console.error(`  - ${p}`);
    if (check) process.exit(1);
  }
  const stale = [];
  for (const out of outputs) {
    const path = join(SEEDS_DIR, out.file);
    if (check) {
      if (!existsSync(path) || readFileSync(path, "utf8") !== out.body) stale.push(out.file);
    } else {
      writeFileSync(path, out.body);
    }
  }
  if (stale.length) {
    console.error(`✗ stale generated K lesson packs: ${stale.join(", ")} — re-run k12-6-k-lesson-packs.mjs`);
    process.exit(1);
  }
  const skills = outputs.reduce((a, o) => a + o.skills, 0);
  const activities = outputs.reduce((a, o) => a + o.activities, 0);
  console.log(`${check ? "✓ K lesson packs fresh" : "wrote K lesson packs"}: ${outputs.length} packs, ${skills} skills, ${activities} activities`);
  for (const o of outputs) console.log(`  ${o.packId}: ${o.skills} skills, ${o.activities} activities (${o.graphIds.join(", ")})`);
  if (problems.length) process.exit(1);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((err) => { console.error(err?.stack ?? err); process.exit(1); });
}
