#!/usr/bin/env node
/**
 * K12-9 Wave 4: compile authored Grades 9–12 skill-lesson sources
 * (`scripts/curriculum/w4-lessons/<shard>.mjs`) into 46 exact-grade ContentPack
 * seed modules under `packages/content-pack/src/seeds/`.
 *
 * Enforces all R9/R11–R15 redteam quality gates, bank-prompt hygiene, and
 * cross-shard pack uniqueness (e.g. math-hs-algebra + math-hs-number, math-hs-geometry + math-hs-stats, science-g9a + science-g9b, social-studies-g9a + social-studies-g9b).
 *
 * Usage:
 *   node scripts/curriculum/k12-9-wave4-lesson-packs.mjs                     # write packs
 *   node scripts/curriculum/k12-9-wave4-lesson-packs.mjs --check             # drift check
 *   node scripts/curriculum/k12-9-wave4-lesson-packs.mjs --validate-source X # validate one shard
 *   node scripts/curriculum/k12-9-wave4-lesson-packs.mjs --coverage          # progress summary
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBankV3 } from "./item-bank-v3.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOURCE_DIR = join(REPO_ROOT, "scripts/curriculum/w4-lessons");
const MANIFEST_PATH = join(SOURCE_DIR, "manifest.json");
const SEEDS_DIR = join(REPO_ROOT, "packages/content-pack/src/seeds");

export const PLACEHOLDER_RE =
  /\bTODO\b|\bTBD\b|lorem|\[insert|example item|sample (item|question|answer|stem|content|lesson|entry)/i;
export const SPEED_RE =
  /as fast as|how fast|beat the (timer|clock)|within \d+ seconds|\brace (the|to)\b|\bhurry\b/i;

export const ANSWER_REVEALING_RE = [
  /^\s*(?:misconception|wrong|incorrect|erroneous|flawed|incomplete)\b[^:]*:/i,
  /^\s*(?:partial\s+or\s+incomplete|common\s+error)\b/i,
  /^\s*(?:verifies\s+transfer|directly\s+demonstrates|correctly\s+(?:applies|shows|identifies))\b/i,
  /^\s*(?:authorized\s+pe\s+educator\s+directly\s+observes)\b/i,
  /\u2026\s*$|\.\.\.\s*$/,
];

export const PACK_SUBJECT_META = {
  math: { slug: "math", title: "Math", tutor: "Nova" },
  ela: { slug: "ela", title: "Reading and Language Arts", tutor: "Sage" },
  writing: { slug: "writing", title: "Writing", tutor: "Sage" },
  science: { slug: "science", title: "Science", tutor: "Spark" },
  social_studies: { slug: "social-studies", title: "Social Studies", tutor: "Chrono" },
  sel: { slug: "sel", title: "Social-Emotional Learning", tutor: "Harmony" },
  coding: { slug: "coding", title: "Coding", tutor: "Pixel" },
  speech: { slug: "speech", title: "Speech and Communication", tutor: "Echo" },
  geography: { slug: "geography", title: "Geography", tutor: "Atlas" },
  music: { slug: "music", title: "Music", tutor: "Cadence" },
  pe_health: { slug: "pe-health", title: "PE and Health", tutor: "Vigor" },
  world_languages: {
    slug: "world-languages",
    title: "World Languages",
    packTitle: "World Languages (Spanish)",
    tutor: "Lingua",
  },
  stem_engineering: { slug: "stem-engineering", title: "STEM and Engineering", tutor: "Forge" },
  executive_function: { slug: "executive-function", title: "Executive Function", tutor: "Compass" },
  life_skills: { slug: "life-skills", title: "Life Skills", tutor: "Compass" },
  creative_arts: { slug: "creative-arts", title: "Creative Arts", tutor: "Muse" },
};

const q = (s) => JSON.stringify(s);
const camel = (slug) =>
  slug
    .replace(/[^a-zA-Z0-9]+([a-zA-Z0-9])/g, (_, c) => c.toUpperCase())
    .replace(/^[^a-zA-Z]+/, "");
const slugOf = (id) =>
  id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const lower = (s) => (s.length ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const strip = (s) => s.replace(/\.$/, "");
const endSentence = (s) => (/[.?!]$/.test(s) ? s : `${s}.`);
const normText = (t) => String(t ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function shardNameFor(entry) {
  return entry.shard;
}

export function packDescriptorFor(entry) {
  const meta = PACK_SUBJECT_META[entry.packSubject];
  if (!meta) throw new Error(`Unknown packSubject: ${entry.packSubject}`);
  const id = entry.packId ?? `${meta.slug}-g${entry.grade}-lessons-fall-2026`;
  let title = `${meta.packTitle ?? meta.title} · Grade ${entry.grade} · Skill Lessons · Fall 2026`;
  if (id === "math-g9-algebra-lessons-fall-2026") {
    title = "Math · Grade 9 · Algebra & Number · Skill Lessons · Fall 2026";
  } else if (id === "math-g9-functions-lessons-fall-2026") {
    title = "Math · Grade 9 · Functions · Skill Lessons · Fall 2026";
  } else if (id === "math-g9-geometry-stats-lessons-fall-2026") {
    title = "Math · Grade 9 · Geometry & Statistics · Skill Lessons · Fall 2026";
  } else if (id.startsWith("writing-")) {
    title = `Writing · Grade ${entry.grade} · Skill Lessons · Fall 2026`;
  }
  return {
    ...meta,
    packId: id,
    exportName: camel(id),
    packSubject: entry.packSubject,
    gradeBand: entry.grade,
    bandGroup: "9-12",
    title,
  };
}

function evidenceClaimFor(packSubject, skillTitle, grade) {
  const gLabel = `Grade ${grade}`;
  switch (packSubject) {
    case "writing":
      return {
        demand: "recognition",
        note: `Digital writing-criterion recognition check for ${gLabel} ${skillTitle}. Original written composition is evaluated separately with the activity rubric.`,
      };
    case "speech":
      return {
        demand: "recognition",
        note: `Digital auditory and communication strategy awareness check for ${gLabel} ${skillTitle}. Spoken speech or motor articulation is never scored digitally and requires credentialed SLP observation.`,
      };
    case "pe_health":
      return {
        demand: "recognition",
        note: `Digital movement-strategy and safety check for ${gLabel} ${skillTitle}. Physical motor performance mastery requires live observation by an authorized PE educator with seated or adapted options honored.`,
      };
    case "world_languages":
      return {
        demand: "recognition",
        note: `Digital comprehension and expression recognition check for ${gLabel} ${skillTitle}. Live spoken oral communication requires educator observation and never implies a certified proficiency rating.`,
      };
    case "creative_arts":
      return {
        demand: "recognition",
        note: `Digital artistic-concept and critique recognition check for ${gLabel} ${skillTitle}. Original studio artwork production is evaluated separately with the activity rubric.`,
      };
    case "music":
      return {
        demand: "recognition",
        note: `Digital musical-concept recognition check for ${gLabel} ${skillTitle}. Original vocal or instrumental performance is evaluated separately with educator observation and rubric.`,
      };
    case "sel":
      return {
        demand: "recognition",
        note: `Digital strategy-recognition check for ${gLabel} ${skillTitle}. Personal feelings and self-reflection remain private and are never graded as wrong.`,
      };
    default:
      return null;
  }
}

function loadManifest() {
  return JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
}

function loadBankPromptsBySkill() {
  const bank = readBankV3(REPO_ROOT);
  const bySkill = new Map();
  for (const item of bank?.items ?? []) {
    const id = String(item.skillId ?? "").toLowerCase();
    if (!bySkill.has(id)) bySkill.set(id, new Set());
    bySkill.get(id).add(normText(item.prompt));
  }
  return bySkill;
}

async function loadShard(shard) {
  const file = join(SOURCE_DIR, `${shard}.mjs`);
  if (!existsSync(file)) return null;
  const mod = await import(pathToFileURL(file).href);
  if (!mod.lessons || typeof mod.lessons !== "object") {
    throw new Error(`${file}: must export \`lessons\``);
  }
  return { file, lessons: mod.lessons };
}

function checkText(problems, where, text, min) {
  if (typeof text !== "string" || text.trim().length === 0) {
    problems.push(`${where}: missing text`);
    return;
  }
  if (text.trim().length < min) {
    problems.push(`${where}: too short (${text.trim().length} < ${min} chars)`);
  }
  if (PLACEHOLDER_RE.test(text)) {
    problems.push(`${where}: placeholder text ("${text.match(PLACEHOLDER_RE)[0]}")`);
  }
  if (SPEED_RE.test(text)) {
    problems.push(`${where}: speed-scored wording ("${text.match(SPEED_RE)[0]}")`);
  }
}

function checkChoiceLabel(problems, where, label) {
  checkText(problems, where, label, 2);
  if (typeof label !== "string") return;
  for (const re of ANSWER_REVEALING_RE) {
    if (re.test(label)) {
      problems.push(`${where}: answer-revealing or ellipsis-truncated label (${JSON.stringify(label)})`);
      break;
    }
  }
}

function checkTask(problems, where, task, { hint = false } = {}) {
  if (!task || typeof task !== "object") {
    problems.push(`${where}: missing`);
    return;
  }
  checkText(problems, `${where}.prompt`, task.prompt, 35);
  if (!Array.isArray(task.choices) || task.choices.length < 2 || task.choices.length > 4) {
    problems.push(`${where}.choices: need 2–4 choices`);
  } else {
    for (const [i, c] of task.choices.entries()) {
      checkChoiceLabel(problems, `${where}.choices[${i}]`, c);
    }
    if (new Set(task.choices.map((c) => normText(c))).size !== task.choices.length) {
      problems.push(`${where}.choices: duplicate labels`);
    }
    if (!Number.isInteger(task.correct) || task.correct < 0 || task.correct >= task.choices.length) {
      problems.push(`${where}.correct: must index one of the choices`);
    }
  }
  if (hint) checkText(problems, `${where}.hint`, task.hint, 15);
}

const KEYED_TASKS = ["guided", "practice", "check", "transfer", "show"];
const INDEPENDENT_TASKS = new Set(["practice", "transfer", "show"]);

function validateLessonPart(label, part, bankSet) {
  const problems = [];
  checkText(problems, "materials", part.materials, 8);
  if (part.stimulus !== undefined) checkText(problems, "stimulus", part.stimulus, 20);
  checkText(problems, "teach", part.teach, 120);
  checkTask(problems, "guided", part.guided, { hint: true });
  checkTask(problems, "practice", part.practice);
  if (!part.sort || !Array.isArray(part.sort.pairs)) {
    problems.push("sort.pairs: missing");
  } else {
    checkText(problems, "sort.prompt", part.sort.prompt, 35);
    if (part.sort.pairs.length < 3 || part.sort.pairs.length > 4) {
      problems.push("sort.pairs: need 3–4 pairs");
    }
    for (const [i, p] of part.sort.pairs.entries()) {
      if (!Array.isArray(p) || p.length !== 2) {
        problems.push(`sort.pairs[${i}]: need [left, right]`);
        continue;
      }
      checkChoiceLabel(problems, `sort.pairs[${i}][0]`, p[0]);
      checkChoiceLabel(problems, `sort.pairs[${i}][1]`, p[1]);
    }
    const lefts = part.sort.pairs.map((p) => normText(p?.[0]));
    const rights = part.sort.pairs.map((p) => normText(p?.[1]));
    if (new Set(lefts).size !== lefts.length) problems.push("sort.pairs: duplicate left items");
    if (new Set(rights).size < 2) problems.push("sort.pairs: rights must name at least 2 distinct answers");
  }
  checkTask(problems, "check", part.check);
  checkText(problems, "reteach", part.reteach, 120);
  checkTask(problems, "transfer", part.transfer);
  if (part.transfer) checkText(problems, "transfer.setting", part.transfer.setting, 4);
  checkTask(problems, "show", part.show);
  if (!part.show?.rubric) {
    problems.push("show.rubric: missing");
  } else {
    checkText(problems, "show.rubric.what", part.show.rubric.what, 10);
    for (const k of ["notYet", "partly", "yes"]) {
      checkText(problems, `show.rubric.${k}`, part.show.rubric[k], 20);
    }
    if (/\b(fail|fails|failed|wrong)\b/i.test(part.show.rubric.notYet ?? "")) {
      problems.push("show.rubric.notYet: describe observable behavior, never 'fails' or 'wrong'");
    }
  }
  if (bankSet && bankSet.size > 0) {
    for (const task of [...KEYED_TASKS, "sort"]) {
      const prompt = normText(part[task]?.prompt);
      if (prompt && bankSet.has(prompt)) {
        problems.push(`${task}.prompt reuses an assessment-bank-v3 prompt verbatim`);
      }
    }
  }
  return problems.map((p) => `${label}: ${p}`);
}

function validatePackItems(packId, items, bankBySkill) {
  const problems = [];
  const seenPrompts = new Map();
  const distractorSets = new Map();
  const keyCounts = new Map();

  for (const { entry, raw } of items) {
    const bankSet =
      bankBySkill.get(entry.catalogueSkillId.toLowerCase()) ??
      bankBySkill.get(entry.originalSkillId.toLowerCase()) ??
      null;
    const label = entry.catalogueSkillId;
    problems.push(...validateLessonPart(label, raw, bankSet));

    const promptFields = [
      ["teach", raw.teach],
      ["reteach", raw.reteach],
      ["sort", raw.sort?.prompt],
      ...KEYED_TASKS.map((t) => [t, raw[t]?.prompt]),
    ];
    for (const [field, text] of promptFields) {
      if (typeof text !== "string") continue;
      const key = normText(text);
      const prior = seenPrompts.get(key);
      if (prior) {
        problems.push(`${packId} ${label}.${field} repeats ${prior} word for word`);
      } else {
        seenPrompts.set(key, `${label}.${field}`);
      }
    }

    for (const task of KEYED_TASKS) {
      const t = raw[task];
      if (!t || !Array.isArray(t.choices) || !Number.isInteger(t.correct)) continue;
      keyCounts.set(t.correct, (keyCounts.get(t.correct) ?? 0) + 1);
      const distractors = t.choices
        .filter((_, i) => i !== t.correct)
        .map(normText)
        .filter(Boolean)
        .sort();
      if (distractors.length >= 2) {
        const dKey = distractors.join("\u0000");
        const prior = distractorSets.get(dKey);
        if (prior) {
          problems.push(
            `${packId} ${label}.${task} shares identical distractors with ${prior} (${distractors.join(" | ")})`,
          );
        } else {
          distractorSets.set(dKey, `${label}.${task}`);
        }
      }
      const ans = normText(t.choices[t.correct]);
      if (
        INDEPENDENT_TASKS.has(task) &&
        ans.split(" ").length >= 3 &&
        ` ${normText(t.prompt)} `.includes(` ${ans} `)
      ) {
        problems.push(
          `${packId} ${label}.${task} prompt prints its own >=3-word answer (${JSON.stringify(t.choices[t.correct])})`,
        );
      }
    }
  }
  if (keyCounts.size < 3 && items.length >= 3) {
    problems.push(
      `${packId}: correct choice indices must vary across 0, 1, and 2 (found ${JSON.stringify(Object.fromEntries(keyCounts))})`,
    );
  }
  return problems;
}

export function validateShard(shard, lessons, manifestEntries, bankBySkill) {
  const problems = [];
  const expectedByNorm = new Map(
    manifestEntries.map((e) => [e.catalogueSkillId.toLowerCase(), e]),
  );
  for (const [id] of Object.entries(lessons)) {
    if (!expectedByNorm.has(id.toLowerCase())) {
      problems.push(`${id}: not in Wave 4 manifest for shard "${shard}"`);
    }
  }
  const byPack = new Map();
  for (const entry of manifestEntries) {
    const raw =
      lessons[entry.catalogueSkillId] ??
      lessons[entry.catalogueSkillId.toLowerCase()] ??
      lessons[entry.originalSkillId];
    if (!raw) {
      problems.push(`${entry.catalogueSkillId}: missing lesson in shard "${shard}"`);
      continue;
    }
    const desc = packDescriptorFor(entry);
    if (!byPack.has(desc.packId)) byPack.set(desc.packId, []);
    byPack.get(desc.packId).push({ entry, raw });
  }
  for (const [packId, items] of byPack) {
    problems.push(...validatePackItems(packId, items, bankBySkill));
  }
  return problems;
}

function buildCues(prompt, materials, kind) {
  const full = prompt.trim();
  if (kind === "narration") {
    return [
      `${full} Follow the worked example step by step; replay or pause any part before continuing.`,
      `${full} Listen or read along; use a key word, tap, or card when ready.`,
      `${full} Review the visual board; respond via tap, pointing, switch scan, or AAC symbol when prompted.`,
      `present concrete, age-respectful ${materials} mirroring the lesson board while reading aloud; no response is required yet. Say: ${full}`,
    ];
  }
  if (kind === "match") {
    return [
      `${full} Pair one card at a time; read-aloud audio and highlighted anchor terms stay available.`,
      `${full} Tap, slide, or name each matching pair.`,
      `${full} Pair items via tap, pointing, eye gaze, switch scan, or AAC symbol; cards stay in fixed places.`,
      `with age-respectful ${materials} on the desk, ${lower(full)} Placing, reaching, or switch-selecting a matching pair counts as the response.`,
    ];
  }
  return [
    `${full} Work one step at a time with read-aloud audio and the worked anchor visible.`,
    `${full} Answer with a single key word, number, tap, or card choice.`,
    `${full} Select by tap, pointing, eye gaze, switch scan, or AAC symbol; choices stay in fixed positions.`,
    `with age-respectful ${materials} on the desk, ${lower(full)} Independent reach, placement, gaze, or switch choice counts as the response.`,
  ];
}

function emitActivity(activity, cues, bandGroup, ctx) {
  const lines = [];
  lines.push("  remActivity({");
  lines.push(`    id: ${q(activity.id)}, title: ${q(activity.title)},`);
  lines.push(
    `    skillId: ${activity.skillConst}, type: ${q(activity.type)}, phase: ${q(activity.phase)}, difficulty: ${q(activity.difficulty)},`,
  );
  if (activity.tags) lines.push(`    tags: ${q(activity.tags)},`);
  lines.push(`    assetRefs: ${q(activity.assetRefs)},`);
  if (activity.stimulus) lines.push(`    stimulus: ${q(activity.stimulus)},`);
  if (activity.targetPhonemes?.length) {
    lines.push(`    targetPhonemes: ${q(activity.targetPhonemes)},`);
  }
  lines.push(`    prompt: ${q(activity.prompt)},`);
  if (activity.pairs) {
    lines.push("    choices: [");
    for (const [i, [left, right]] of activity.pairs.entries()) {
      lines.push(
        `      { id: ${q(`${activity.pairId}-${i + 1}`)}, label: ${q(left)}, value: ${q(right)}, correct: true },`,
      );
    }
    lines.push("    ],");
  } else if (activity.choices) {
    lines.push(`    choices: remChoices(${q(activity.choices)}, ${activity.correct}),`);
  }
  if (activity.rubric) {
    lines.push(
      `    rubric: remRubric(${q(activity.rubric.what)}, ${q(activity.rubric.notYet)}, ${q(activity.rubric.partly)}, ${q(activity.rubric.yes)}),`,
    );
  }
  if (activity.evidenceClaim) {
    lines.push(
      `    evidenceClaim: { demand: ${q(activity.evidenceClaim.demand)}, note: ${q(activity.evidenceClaim.note)} },`,
    );
  }
  lines.push("  }, [");
  for (const c of cues) lines.push(`    ${q(c)},`);
  lines.push(`  ], ${q(bandGroup)}, ${q(ctx)}),`);
  return lines.join("\n");
}

function buildPackFile(desc, items, shardFilesRel) {
  const sorted = [...items].sort((a, b) =>
    a.entry.catalogueSkillId.localeCompare(b.entry.catalogueSkillId),
  );
  const consts = sorted.map(({ entry }) => [
    `S_${camel(slugOf(entry.catalogueSkillId))}`,
    entry.originalSkillId,
  ]);
  const constOf = Object.fromEntries(
    sorted.map(({ entry }, i) => [entry.catalogueSkillId, consts[i][0]]),
  );
  const graphIds = [...new Set(sorted.map(({ entry }) => entry.graphId))].sort();
  const ctx = `${desc.slug}-g${desc.gradeBand}`;
  const isSpeech = desc.packSubject === "speech";

  const assets = [
    `  referenceCardsSvg("steps", "Lesson steps", [{ label: "Learn", fill: "#eef4f1" }, { label: "Practice", fill: "#f3efe4" }, { label: "Apply", fill: "#fff3b0" }, { label: "Show", fill: "#d4edda" }], "The four routine steps of each Wave 4 skill lesson: learn, practice, apply, show."),`,
    `  referenceCardsSvg("rubric-cards", "Criterion cards", [{ label: "Not yet", fill: "#eeeeee" }, { label: "Developing", fill: "#fff3b0" }, { label: "Demonstrated", fill: "#d4edda" }], "The three criterion rubric cards used on summative checks: not yet, developing, demonstrated."),`,
    `  referenceCardsSvg("help-cards", "Independence cards", [{ label: "Independent", fill: "#d4edda" }, { label: "With one cue", fill: "#fff3b0" }, { label: "With modeling", fill: "#cfe3f5" }], "The three independence cards: independent, with one cue, with modeling."),`,
  ];

  const acts = [];
  const sampleMaterials = [];
  for (const { entry, raw: L } of sorted) {
    const slug = slugOf(entry.catalogueSkillId);
    const k = constOf[entry.catalogueSkillId];
    const title = entry.skillTitle;
    const board = `board-${slug}`;
    assets.push(
      `  skillDiagramSvg(${q(board)}, ${q(title)}, ${q(`${desc.packTitle ?? desc.title} · Grade ${desc.gradeBand}`)}, ["Learn", "Try", "Apply", "Show"], ${q(`Visual routine board for ${title}: learn, try, apply, show.`)}),`,
    );

    const claim = evidenceClaimFor(entry.universeSubject === "writing" ? "writing" : desc.packSubject, title, desc.gradeBand);
    const base = `${desc.slug}-g${desc.gradeBand}-${slug}`;
    const mats = L.materials.trim();
    if (sampleMaterials.length < 3) sampleMaterials.push(mats);
    const stim = L.stimulus?.trim() || undefined;
    const phonemes = Array.isArray(L.targetPhonemes) && L.targetPhonemes.length
      ? L.targetPhonemes
      : undefined;

    acts.push(
      emitActivity(
        {
          id: `${base}-instruction`,
          title: `${title}: worked example`,
          skillConst: k,
          type: "narration",
          phase: "instruction",
          difficulty: "intro",
          assetRefs: [board, "steps"],
          stimulus: stim,
          targetPhonemes: phonemes,
          prompt: L.teach.trim(),
        },
        buildCues(L.teach, mats, "narration"),
        desc.bandGroup,
        ctx,
      ),
    );

    acts.push(
      emitActivity(
        {
          id: `${base}-guided`,
          title: `${title}: guided practice`,
          skillConst: k,
          type: "tap",
          phase: "guided_practice",
          difficulty: "intro",
          assetRefs: [board, "steps"],
          stimulus: stim,
          targetPhonemes: phonemes,
          prompt: `${L.guided.prompt.trim()} Hint: ${endSentence(L.guided.hint.trim())}`,
          choices: L.guided.choices,
          correct: L.guided.correct,
        },
        buildCues(L.guided.prompt, mats, "task"),
        desc.bandGroup,
        ctx,
      ),
    );

    acts.push(
      emitActivity(
        {
          id: `${base}-independent`,
          title: `${title}: independent check`,
          skillConst: k,
          type: "multiple_choice",
          phase: "independent_practice",
          difficulty: "core",
          assetRefs: [board],
          stimulus: stim,
          targetPhonemes: phonemes,
          prompt: L.practice.prompt.trim(),
          choices: L.practice.choices,
          correct: L.practice.correct,
          evidenceClaim: claim,
        },
        buildCues(L.practice.prompt, mats, "task"),
        desc.bandGroup,
        ctx,
      ),
    );

    acts.push(
      emitActivity(
        {
          id: `${base}-match`,
          title: `${title}: sort and match`,
          skillConst: k,
          type: isSpeech ? "drag_drop" : "match",
          phase: "independent_practice",
          difficulty: "core",
          assetRefs: [board],
          stimulus: stim,
          targetPhonemes: phonemes,
          prompt: L.sort.prompt.trim(),
          pairs: L.sort.pairs,
          pairId: `${slug}-pair`,
          evidenceClaim: claim,
        },
        buildCues(L.sort.prompt, mats, "match"),
        desc.bandGroup,
        ctx,
      ),
    );

    acts.push(
      emitActivity(
        {
          id: `${base}-check`,
          title: `${title}: formative check`,
          skillConst: k,
          type: "multiple_choice",
          phase: "formative_check",
          difficulty: "core",
          assetRefs: [board, "rubric-cards"],
          stimulus: stim,
          targetPhonemes: phonemes,
          prompt: L.check.prompt.trim(),
          choices: L.check.choices,
          correct: L.check.correct,
          evidenceClaim: claim,
        },
        buildCues(L.check.prompt, mats, "task"),
        desc.bandGroup,
        ctx,
      ),
    );

    acts.push(
      emitActivity(
        {
          id: `${base}-reteach`,
          title: `${title}: another way in`,
          skillConst: k,
          type: "narration",
          phase: "reteach",
          difficulty: "intro",
          assetRefs: [board, "steps"],
          stimulus: stim,
          targetPhonemes: phonemes,
          prompt: L.reteach.trim(),
        },
        buildCues(L.reteach, mats, "narration"),
        desc.bandGroup,
        ctx,
      ),
    );

    acts.push(
      emitActivity(
        {
          id: `${base}-transfer`,
          title: `${title}: ${lower(L.transfer.setting.trim())}`,
          skillConst: k,
          type: "tap",
          phase: "transfer",
          difficulty: "stretch",
          tags: [`context:${ctx}-transfer`, `band:${desc.bandGroup}`],
          assetRefs: [board],
          stimulus: stim,
          targetPhonemes: phonemes,
          prompt: L.transfer.prompt.trim(),
          choices: L.transfer.choices,
          correct: L.transfer.correct,
          evidenceClaim: claim,
        },
        buildCues(L.transfer.prompt, mats, "task"),
        desc.bandGroup,
        ctx,
      ),
    );

    acts.push(
      emitActivity(
        {
          id: `${base}-show`,
          title: `${title}: show what you know`,
          skillConst: k,
          type: "multiple_choice",
          phase: "summative",
          difficulty: "core",
          assetRefs: [board, "rubric-cards", "help-cards"],
          stimulus: stim,
          targetPhonemes: phonemes,
          prompt: L.show.prompt.trim(),
          choices: L.show.choices,
          correct: L.show.correct,
          rubric: {
            what: strip(L.show.rubric.what.trim()),
            notYet: L.show.rubric.notYet.trim(),
            partly: L.show.rubric.partly.trim(),
            yes: L.show.rubric.yes.trim(),
          },
          evidenceClaim: claim,
        },
        buildCues(L.show.prompt, mats, "task"),
        desc.bandGroup,
        ctx,
      ),
    );
  }

  const materialsSummary = sampleMaterials.join("; ") || "hands-on high-school reference cards and visual boards";
  const body = `/**
 * ${desc.title} (K12-9 Wave 4, ${desc.tutor}).
 *
 * GENERATED by scripts/curriculum/k12-9-wave4-lesson-packs.mjs from
 * ${shardFilesRel.join(", ")}
 * — do not hand-edit; edit the lesson source and re-run the script
 * (\`node scripts/curriculum/k12-9-wave4-lesson-packs.mjs --check\`).
 *
 * Covers ${sorted.length} skill(s) in ${graphIds.map((g) => `\`${g}\``).join(", ")}
 * with full 7-phase loops across all five functioning levels, AAC + switch_scan
 * access, independent stimulus preservation, and honest recognition evidenceClaims.
 *
 * Review status: human review of record is the owner attestation
 * owner-attested:2026-11-20 (the project owner stated that human educator and
 * accessibility reviews are complete; no individual reviewer is named).
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import {
  REMEDIATION_DATE,
  referenceCardsSvg,
  remActivity,
  remChoices,
  remLevelAdaptations,
  remRubric,
  sealWave4Pack,
  skillDiagramSvg,
} from "./remediation-shared.js";

${consts.map(([c, id]) => `const ${c} = ${q(id)};`).join("\n")}

const assets: Asset[] = [
${assets.join("\n")}
];

const activities: Activity[] = [
${acts.join("\n")}
];

const draft: Omit<ContentPack, "review"> = {
  id: ${q(desc.packId)},
  title: ${q(desc.title)},
  version: "1.0.0",
  schemaVersion: 1,
  subject: ${q(desc.packSubject)},
  gradeBand: ${q(desc.gradeBand)},
  skillGraphRefs: ${q(graphIds)},
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: REMEDIATION_DATE,
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
    reducedMotion: true,
  },
  levelAdaptations: remLevelAdaptations(${q(desc.title)}, ${q(desc.bandGroup)}, ${q(materialsSummary)}),
  assets,
  activities,
};

export const ${desc.exportName}: ContentPack = sealWave4Pack(
  draft,
  [${consts.map(([c]) => c).join(", ")}],
  ${q(desc.title)},
  ${q(desc.gradeBand)},
);
`;

  return {
    file: `${desc.packId}.ts`,
    packId: desc.packId,
    exportName: desc.exportName,
    tutor: desc.tutor.toLowerCase(),
    gradeBand: desc.gradeBand,
    skills: sorted.length,
    activities: acts.length,
    body,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const coverage = args.includes("--coverage");
  const valIdx = args.indexOf("--validate-source");
  const onlyShard = valIdx >= 0 ? args[valIdx + 1] : null;

  const manifest = loadManifest();
  const bankBySkill = loadBankPromptsBySkill();
  const byShard = new Map();
  for (const entry of manifest) {
    const s = shardNameFor(entry);
    if (!byShard.has(s)) byShard.set(s, []);
    byShard.get(s).push(entry);
  }

  if (coverage) {
    let authored = 0;
    for (const [shard, entries] of [...byShard.entries()].sort()) {
      const loaded = await loadShard(shard);
      const count = loaded
        ? entries.filter(
            (e) =>
              loaded.lessons[e.catalogueSkillId] ||
              loaded.lessons[e.catalogueSkillId.toLowerCase()] ||
              loaded.lessons[e.originalSkillId],
          ).length
        : 0;
      authored += count;
      console.log(
        `${shard.padEnd(22)} ${String(count).padStart(3)} / ${String(entries.length).padStart(3)} ${count === entries.length ? "READY" : "TODO"}`,
      );
    }
    console.log(`TOTAL: ${authored} / ${manifest.length} unique Wave 4 skills authored`);
    return;
  }

  const targetShards = onlyShard ? [onlyShard] : [...byShard.keys()].sort();
  const allProblems = [];
  const packBuckets = new Map();

  for (const shard of targetShards) {
    const entries = byShard.get(shard);
    if (!entries) {
      console.error(`Unknown shard "${shard}". Valid shards: ${[...byShard.keys()].sort().join(", ")}`);
      process.exit(1);
    }
    const loaded = await loadShard(shard);
    if (!loaded) {
      if (onlyShard) {
        console.error(`Missing source file: scripts/curriculum/w4-lessons/${shard}.mjs`);
        process.exit(1);
      }
      continue;
    }
    const problems = validateShard(shard, loaded.lessons, entries, bankBySkill);
    allProblems.push(...problems);
    if (problems.length) continue;

    for (const entry of entries) {
      const raw =
        loaded.lessons[entry.catalogueSkillId] ??
        loaded.lessons[entry.catalogueSkillId.toLowerCase()] ??
        loaded.lessons[entry.originalSkillId];
      const desc = packDescriptorFor(entry);
      if (!packBuckets.has(desc.packId)) {
        packBuckets.set(desc.packId, {
          desc,
          items: [],
          shardFilesRel: new Set(),
        });
      }
      const bucket = packBuckets.get(desc.packId);
      bucket.items.push({ entry, raw });
      bucket.shardFilesRel.add(`scripts/curriculum/w4-lessons/${shard}.mjs`);
    }
  }

  // When running full compile/check, also validate merged multi-shard packs (e.g. multi-shard Grade 9 packs)
  if (!onlyShard) {
    for (const [packId, bucket] of packBuckets) {
      if (bucket.shardFilesRel.size > 1) {
        allProblems.push(...validatePackItems(packId, bucket.items, bankBySkill));
      }
    }
  }

  if (allProblems.length) {
    console.error(`FAIL (${allProblems.length} issue(s)):`);
    for (const p of allProblems.slice(0, 80)) console.error(`  - ${p}`);
    if (allProblems.length > 80) console.error(`  … and ${allProblems.length - 80} more`);
    process.exit(1);
  }

  if (onlyShard) {
    console.log(
      `PASS: shard "${onlyShard}" validated (${byShard.get(onlyShard).length} skill(s), 0 issues).`,
    );
    return;
  }

  const built = [...packBuckets.values()]
    .map((b) => buildPackFile(b.desc, b.items, [...b.shardFilesRel].sort()))
    .sort((a, b) => a.packId.localeCompare(b.packId));

  let totalSkills = 0;
  let totalActs = 0;
  const drifted = [];
  for (const pack of built) {
    totalSkills += pack.skills;
    totalActs += pack.activities;
    const outPath = join(SEEDS_DIR, pack.file);
    if (check) {
      const cur = existsSync(outPath) ? readFileSync(outPath, "utf8") : null;
      if (cur !== pack.body) drifted.push(pack.file);
    } else {
      writeFileSync(outPath, pack.body);
    }
  }

  if (check) {
    if (drifted.length) {
      console.error(`k12-9-wave4-lesson-packs --check FAIL (${drifted.length} drifted): ${drifted.join(", ")}`);
      process.exit(1);
    }
    console.log(
      `k12-9-wave4-lesson-packs --check PASS: ${built.length} packs, ${totalSkills} skills, ${totalActs} activities.`,
    );
  } else {
    console.log(
      `Wrote ${built.length} Wave 4 packs (${totalSkills} skills, ${totalActs} activities).`,
    );
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err?.stack ?? err);
    process.exit(1);
  });
}
