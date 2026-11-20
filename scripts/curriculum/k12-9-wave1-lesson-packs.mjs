#!/usr/bin/env node
/**
 * K12-9 Wave 1: compile authored Kindergarten gap-closure and Grades 1–2
 * skill-lesson sources (`scripts/curriculum/w1-lessons/<shard>.mjs`) into
 * 33 exact-grade ContentPack seed modules under `packages/content-pack/src/seeds/`.
 *
 * Redteam-hardened invariants enforced at source-validation & compile time:
 *   - R11: Zero answer-revealing choice labels, zero ellipsis-truncated choices,
 *     unique distractor sets per pack, varied correct-key positions, and no
 *     independent prompt printing a >=3-word correct choice verbatim.
 *   - R12: Honest `evidenceClaim: { demand: "recognition", note }` attached to
 *     every scored digital activity in writing, speech, physical-education,
 *     world-languages, art, music, and social (SEL).
 *   - R13: Full base prompt preserved intact in every functioning-level variant;
 *     optional `stimulus` stored independently on `Activity.stimulus`.
 *   - R14: Full non-verbal access (`selection`, `pointing`, `aac_symbol`,
 *     `eye_gaze`, `switch_scan`, plus `manipulation` on `match`/`drag_drop`)
 *     via `remActivity` and `remLevelAdaptations`.
 *   - R15: Speech sorting tasks emit interactive `drag_drop` activities with
 *     optional `targetPhonemes`, never judging how a child's speech sounds.
 *   - R9: Review of record is the owner attestation `owner-attested:2026-11-20`
 *     (`K12_9_REVIEW_OF_RECORD` in remediation-shared.ts); no reviewer is named.
 *   - Bank hygiene: rejects reuse of any prompt in `assessment-bank-v3`.
 *
 * Usage:
 *   node scripts/curriculum/k12-9-wave1-lesson-packs.mjs                     # write packs
 *   node scripts/curriculum/k12-9-wave1-lesson-packs.mjs --check             # drift check
 *   node scripts/curriculum/k12-9-wave1-lesson-packs.mjs --validate-source X # validate one shard
 *   node scripts/curriculum/k12-9-wave1-lesson-packs.mjs --coverage          # progress summary
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBankV3 } from "./item-bank-v3.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOURCE_DIR = join(REPO_ROOT, "scripts/curriculum/w1-lessons");
const MANIFEST_PATH = join(SOURCE_DIR, "manifest.json");
const SEEDS_DIR = join(REPO_ROOT, "packages/content-pack/src/seeds");

export const PLACEHOLDER_RE =
  /\bTODO\b|\bTBD\b|lorem|\[insert|example item|sample (item|question|answer|stem|content|lesson|entry)/i;
export const SPEED_RE =
  /as fast as|how fast|beat the (timer|clock)|within \d+ seconds|\brace (the|to)\b|\bhurry\b/i;

// Mirrors R11 `ANSWER_REVEALING_PATTERNS` in packages/content-pack/src/validate.ts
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
  if (entry.grade === "K") return "k-gaps";
  if (entry.packSubject === "ela") return `reading-g${entry.grade}`;
  return entry.universeSubject;
}

export function packDescriptorFor(entry) {
  const meta = PACK_SUBJECT_META[entry.packSubject];
  if (!meta) throw new Error(`Unknown packSubject: ${entry.packSubject}`);
  if (entry.grade === "K") {
    const id = `${meta.slug}-k-gap-fall-2026`;
    return {
      ...meta,
      packId: id,
      exportName: `${camel(meta.slug)}KGapFall2026`,
      packSubject: entry.packSubject,
      gradeBand: "K",
      bandGroup: "K",
      title: `${meta.packTitle ?? meta.title} · Kindergarten · Gap Closure Lessons · Fall 2026`,
    };
  }
  const id = `${meta.slug}-g${entry.grade}-lessons-fall-2026`;
  return {
    ...meta,
    packId: id,
    exportName: `${camel(meta.slug)}G${entry.grade}LessonsFall2026`,
    packSubject: entry.packSubject,
    gradeBand: entry.grade,
    bandGroup: "1-2",
    title: `${meta.packTitle ?? meta.title} · Grade ${entry.grade} · Skill Lessons · Fall 2026`,
  };
}

function evidenceClaimFor(packSubject, skillTitle, grade) {
  const gLabel = grade === "K" ? "Kindergarten" : `Grade ${grade}`;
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

export function validateShard(shard, lessons, manifestEntries, bankBySkill) {
  const problems = [];
  const expectedByNorm = new Map(
    manifestEntries.map((e) => [e.catalogueSkillId.toLowerCase(), e]),
  );
  const authoredEntries = Object.entries(lessons);
  for (const [id] of authoredEntries) {
    if (!expectedByNorm.has(id.toLowerCase())) {
      problems.push(`${id}: not in Wave 1 manifest for shard "${shard}"`);
    }
  }
  for (const entry of manifestEntries) {
    const raw =
      lessons[entry.catalogueSkillId] ??
      lessons[entry.catalogueSkillId.toLowerCase()] ??
      lessons[entry.originalSkillId];
    if (!raw) {
      problems.push(`${entry.catalogueSkillId}: missing lesson in shard "${shard}"`);
    }
  }

  // Pack-scoped uniqueness checks (grouped by packId)
  const byPack = new Map();
  for (const entry of manifestEntries) {
    const raw =
      lessons[entry.catalogueSkillId] ??
      lessons[entry.catalogueSkillId.toLowerCase()] ??
      lessons[entry.originalSkillId];
    if (!raw) continue;
    const desc = packDescriptorFor(entry);
    if (!byPack.has(desc.packId)) byPack.set(desc.packId, []);
    byPack.get(desc.packId).push({ entry, raw });
  }

  for (const [packId, items] of byPack) {
    const seenPrompts = new Map();
    const distractorSets = new Map();
    const keyCounts = new Map();
    for (const { entry, raw } of items) {
      const bankSet =
        bankBySkill.get(entry.catalogueSkillId.toLowerCase()) ??
        bankBySkill.get(entry.originalSkillId.toLowerCase()) ??
        null;
      const parts =
        entry.grade === "K"
          ? Array.isArray(raw.parts)
            ? raw.parts
            : null
          : [raw];
      if (entry.grade === "K" && (!parts || parts.length < 3)) {
        problems.push(
          `${entry.catalogueSkillId}: K gap-closure skill must provide \`parts\` array with 3 distinct lesson arcs to satisfy PHASE_MINIMUMS`,
        );
        continue;
      }
      for (const [pIdx, part] of parts.entries()) {
        const label =
          parts.length > 1 ? `${entry.catalogueSkillId}[part ${pIdx + 1}]` : entry.catalogueSkillId;
        problems.push(...validateLessonPart(label, part, bankSet));

        const promptFields = [
          ["teach", part.teach],
          ["reteach", part.reteach],
          ["sort", part.sort?.prompt],
          ...KEYED_TASKS.map((t) => [t, part[t]?.prompt]),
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
          const t = part[task];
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
    }
    if (keyCounts.size < 3 && items.length >= 3) {
      problems.push(
        `${packId}: correct choice indices must vary across 0, 1, and 2 (found ${JSON.stringify(Object.fromEntries(keyCounts))})`,
      );
    }
  }
  return problems;
}

function buildCues(prompt, materials, kind, grade) {
  const full = prompt.trim();
  const isK = grade === "K";
  if (kind === "narration") {
    return [
      `${full} One step at a time: we look at one example first, then review the key idea together.`,
      `${full} Watch and listen; tap, point, or say one word when ready.`,
      `${full} Watch the board; select, point, switch-scan, or use AAC at your pace.`,
      `present real ${materials} mirroring the board while reading aloud one step at a time; no response required yet. Say: ${full}`,
    ];
  }
  if (kind === "match") {
    return [
      `${full} Match one pair at a time; I can read each card aloud as often as you need.`,
      `${full} Point, tap, or slide each card to its partner.`,
      `${full} Select, tap, switch-scan, or use AAC to pair each item; cards stay in fixed places.`,
      `with real ${materials} on the table, ${lower(full)} Placing, reaching, or handing one item beside its partner counts as the response.`,
    ];
  }
  return [
    `${full} ${isK ? "One step at a time with one modeled example first." : "Take your time; one step at a time with read-aloud available."}`,
    `${full} Point, tap, or say one word to answer.`,
    `${full} Select by tap, pointing, eye gaze, switch scan, or AAC symbol; choices stay in fixed places.`,
    `with real ${materials} on the table, ${lower(full)} Reaching, placing, switch selection, or handing over counts as the response.`,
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

function buildPackFile(desc, items, shardFileRel) {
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
  const ctx = `${desc.slug}-${desc.gradeBand === "K" ? "k-gap" : `g${desc.gradeBand}`}`;
  const isSpeech = desc.packSubject === "speech";

  const assets = [
    `  referenceCardsSvg("steps", "Lesson steps", [{ label: "Watch", fill: "#eef4f1" }, { label: "Try", fill: "#f3efe4" }, { label: "Match", fill: "#fff3b0" }, { label: "Show", fill: "#d4edda" }], "The four routine steps of each Wave 1 skill lesson: watch, try, match, show."),`,
    `  referenceCardsSvg("rubric-cards", "Check-in cards", [{ label: "Not yet", fill: "#eeeeee" }, { label: "Developing", fill: "#fff3b0" }, { label: "Demonstrated", fill: "#d4edda" }], "The three criterion rubric cards used on summative checks: not yet, developing, demonstrated."),`,
    `  referenceCardsSvg("help-cards", "Support cards", [{ label: "Independent", fill: "#d4edda" }, { label: "With one cue", fill: "#fff3b0" }, { label: "With modeling", fill: "#cfe3f5" }], "The three independence cards: independent, with one cue, with modeling."),`,
  ];

  const acts = [];
  const sampleMaterials = [];
  for (const { entry, raw } of sorted) {
    const slug = slugOf(entry.catalogueSkillId);
    const k = constOf[entry.catalogueSkillId];
    const title = entry.skillTitle;
    const board = `board-${slug}`;
    assets.push(
      `  skillDiagramSvg(${q(board)}, ${q(title)}, ${q(`${desc.title} · ${desc.gradeBand === "K" ? "Kindergarten" : `Grade ${desc.gradeBand}`}`)}, ["Learn", "Try", "Apply", "Show"], ${q(`Visual routine board for ${title}: learn, try, apply, show.`)}),`,
    );

    const claim = evidenceClaimFor(desc.packSubject, title, desc.gradeBand);
    const parts = desc.gradeBand === "K" ? raw.parts : [raw];
    const basePrefix = `${desc.slug}-${desc.gradeBand === "K" ? "k" : `g${desc.gradeBand}`}-${slug}`;

    for (const [pIdx, L] of parts.entries()) {
      const partTag = parts.length > 1 ? `-p${pIdx + 1}` : "";
      const partTitle = parts.length > 1 && L.partTitle ? `${title} (${L.partTitle})` : title;
      const base = `${basePrefix}${partTag}`;
      const mats = L.materials.trim();
      if (sampleMaterials.length < 3) sampleMaterials.push(mats);
      const stim = L.stimulus?.trim() || undefined;
      const phonemes = Array.isArray(L.targetPhonemes) && L.targetPhonemes.length
        ? L.targetPhonemes
        : Array.isArray(raw.targetPhonemes) && raw.targetPhonemes.length
          ? raw.targetPhonemes
          : undefined;

      acts.push(
        emitActivity(
          {
            id: `${base}-instruction`,
            title: `${partTitle}: watch and learn`,
            skillConst: k,
            type: "narration",
            phase: "instruction",
            difficulty: "intro",
            assetRefs: [board, "steps"],
            stimulus: stim,
            targetPhonemes: phonemes,
            prompt: L.teach.trim(),
          },
          buildCues(L.teach, mats, "narration", desc.gradeBand),
          desc.bandGroup,
          ctx,
        ),
      );

      acts.push(
        emitActivity(
          {
            id: `${base}-guided`,
            title: `${partTitle}: try it together`,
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
          buildCues(L.guided.prompt, mats, "task", desc.gradeBand),
          desc.bandGroup,
          ctx,
        ),
      );

      acts.push(
        emitActivity(
          {
            id: `${base}-independent`,
            title: `${partTitle}: your turn`,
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
          buildCues(L.practice.prompt, mats, "task", desc.gradeBand),
          desc.bandGroup,
          ctx,
        ),
      );

      acts.push(
        emitActivity(
          {
            id: `${base}-match`,
            title: `${partTitle}: sort and match`,
            skillConst: k,
            type: isSpeech ? "drag_drop" : "match",
            phase: "independent_practice",
            difficulty: "core",
            assetRefs: [board],
            stimulus: stim,
            targetPhonemes: phonemes,
            prompt: L.sort.prompt.trim(),
            pairs: L.sort.pairs,
            pairId: `${slug}${partTag}-pair`,
            evidenceClaim: claim,
          },
          buildCues(L.sort.prompt, mats, "match", desc.gradeBand),
          desc.bandGroup,
          ctx,
        ),
      );

      acts.push(
        emitActivity(
          {
            id: `${base}-check`,
            title: `${partTitle}: quick check`,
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
          buildCues(L.check.prompt, mats, "task", desc.gradeBand),
          desc.bandGroup,
          ctx,
        ),
      );

      acts.push(
        emitActivity(
          {
            id: `${base}-reteach`,
            title: `${partTitle}: another way in`,
            skillConst: k,
            type: "narration",
            phase: "reteach",
            difficulty: "intro",
            assetRefs: [board, "steps"],
            stimulus: stim,
            targetPhonemes: phonemes,
            prompt: L.reteach.trim(),
          },
          buildCues(L.reteach, mats, "narration", desc.gradeBand),
          desc.bandGroup,
          ctx,
        ),
      );

      acts.push(
        emitActivity(
          {
            id: `${base}-transfer`,
            title: `${partTitle}: ${lower(L.transfer.setting.trim())}`,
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
          buildCues(L.transfer.prompt, mats, "task", desc.gradeBand),
          desc.bandGroup,
          ctx,
        ),
      );

      acts.push(
        emitActivity(
          {
            id: `${base}-show`,
            title: `${partTitle}: show what you know`,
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
          buildCues(L.show.prompt, mats, "task", desc.gradeBand),
          desc.bandGroup,
          ctx,
        ),
      );
    }
  }

  const materialsSummary = sampleMaterials.join("; ") || "hands-on lesson cards and visual boards";
  const body = `/**
 * ${desc.title} (K12-9 Wave 1, ${desc.tutor}).
 *
 * GENERATED by scripts/curriculum/k12-9-wave1-lesson-packs.mjs from
 * ${shardFileRel}
 * — do not hand-edit; edit the lesson source and re-run the script
 * (\`node scripts/curriculum/k12-9-wave1-lesson-packs.mjs --check\`).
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
  sealWave1Pack,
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

export const ${desc.exportName}: ContentPack = sealWave1Pack(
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
        `${shard.padEnd(20)} ${String(count).padStart(3)} / ${String(entries.length).padStart(3)} ${count === entries.length ? "READY" : "TODO"}`,
      );
    }
    console.log(`TOTAL: ${authored} / ${manifest.length} unique Wave 1 skills authored`);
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
        console.error(`Missing source file: scripts/curriculum/w1-lessons/${shard}.mjs`);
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
          shardFileRel: `scripts/curriculum/w1-lessons/${shard}.mjs`,
        });
      }
      packBuckets.get(desc.packId).items.push({ entry, raw });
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
    .map((b) => buildPackFile(b.desc, b.items, b.shardFileRel))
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
      console.error(`k12-9-wave1-lesson-packs --check FAIL (${drifted.length} drifted): ${drifted.join(", ")}`);
      process.exit(1);
    }
    console.log(
      `k12-9-wave1-lesson-packs --check PASS: ${built.length} packs, ${totalSkills} skills, ${totalActs} activities.`,
    );
  } else {
    console.log(
      `Wrote ${built.length} Wave 1 packs (${totalSkills} skills, ${totalActs} activities).`,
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
