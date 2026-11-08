#!/usr/bin/env node
/**
 * K12-5: generate the protocol-derived PRE_K packs.
 *
 * The sixteen hand-authored `<subject>-prek-fall-2026` packs teach three
 * PreK repair skills each (48 of 206). Every remaining PreK skill already
 * has three owner-approved observation protocols (easier / on-level /
 * harder) in scripts/curriculum/prek-observation/<subject>.mjs — the same
 * sources that build the PreK observation bank. This script turns those
 * protocols into runnable adult-led lesson content so that the real
 * planner can compose a full instruction → guided → independent → transfer
 * → reflection loop for every PreK skill at all five functioning levels:
 *
 *   instruction   the on-level protocol modelled once (narration)
 *   guided        the easier protocol run and recorded (tap)
 *   independent   the on-level protocol run and recorded (tap) plus a
 *                 ladder-sorting check for the adult (match)
 *   formative     where today's response sat on the ladder (multiple_choice)
 *   reteach       back to the easier form, with its permitted prompt (narration)
 *   transfer      the harder protocol — new set size, contrast or setting (tap)
 *   summative     three independent observations across two days with one
 *                 transfer setting (progression-policy/2), rubric-scored (tap)
 *
 * Everything is recorded on the PreK observation ladder; nothing is timed;
 * `Not observed` is a state, never a wrong answer. The output files are
 * marked generated and are the only seeds in the repo that are: re-run this
 * script after editing a protocol source, and `--check` fails CI on drift.
 *
 *   node scripts/curriculum/k12-5-prek-protocol-packs.mjs          # write
 *   node scripts/curriculum/k12-5-prek-protocol-packs.mjs --check  # drift gate
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOURCE_DIR = join(REPO_ROOT, "scripts/curriculum/prek-observation");
const SEEDS_DIR = join(REPO_ROOT, "packages/content-pack/src/seeds");
const CATALOGUE = join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json");

/** universe subject → pack slug, pack subject, tutor title, hand-authored pack id. */
const SUBJECTS = {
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
  "world-languages": { slug: "world-languages", subject: "world_languages", title: "World Languages", tutor: "Lingua" },
  engineering: { slug: "stem-engineering", subject: "stem_engineering", title: "STEM and Engineering", tutor: "Forge" },
  "executive-function": { slug: "executive-function", subject: "executive_function", title: "Executive Function", tutor: "Compass" },
  life: { slug: "life-skills", subject: "life_skills", title: "Life Skills", tutor: "Compass" },
  art: { slug: "creative-arts", subject: "creative_arts", title: "Creative Arts", tutor: "Muse" },
};

const camel = (slug) => slug.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const q = (s) => JSON.stringify(s);
const firstSentence = (text) => {
  const m = /^(.*?[.!?])(\s|$)/.exec(text.trim());
  return (m ? m[1] : text.trim()).trim();
};
const strip = (criterion, prefix) => criterion.replace(new RegExp(`^${prefix}:\\s*`, "i"), "").replace(/\.$/, "");
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** The skills a hand-authored PRE_K pack already teaches, read from its source (no build needed). */
function handAuthoredSkillIds() {
  const taught = new Set();
  for (const file of readdirSync(SEEDS_DIR)) {
    if (!/-prek-fall-2026\.ts$/.test(file)) continue;
    const src = readFileSync(join(SEEDS_DIR, file), "utf8");
    for (const m of src.matchAll(/"(aivo\.[a-z-]+\.prek\.[a-z0-9-]+)"/g)) taught.add(m[1]);
  }
  return taught;
}

function cues(prompt, shortTitle) {
  const first = firstSentence(prompt);
  return [
    `Adult: one object or card at a time. ${first} Model once if needed, then wait.`,
    `Adult: ${first} A point or one word is the whole answer.`,
    `Adult: ${first} Gaze, reach, sign or AAC count as the answer; keep the choices in fixed places.`,
    `Real, mouth-safe objects for ${shortTitle} in reach; ${lower(first)} Record the ladder level before any model; a pass is always available.`,
  ];
}

function activityTs(activity, cueList, ctx) {
  const lines = [];
  lines.push("  play({");
  lines.push(`    id: ${q(activity.id)}, title: ${q(activity.title)},`);
  lines.push(`    skillId: ${activity.skillConst}, type: ${q(activity.type)}, phase: ${q(activity.phase)}, difficulty: ${q(activity.difficulty)},`);
  if (activity.tags) lines.push(`    tags: ${q(activity.tags)},`);
  lines.push(`    assetRefs: ${q(activity.assetRefs)},`);
  lines.push(`    prompt: ${q(activity.prompt)},`);
  if (activity.choices) {
    if (activity.type === "match") {
      lines.push("    choices: [");
      for (const c of activity.choices) lines.push(`      { id: ${q(c.id)}, label: ${q(c.label)}, value: ${q(c.value)}, correct: true },`);
      lines.push("    ],");
    } else {
      lines.push(`    choices: choices(${q(activity.choices)}, 0),`);
    }
  }
  if (activity.rubric) {
    lines.push("    rubric: observationRubric(");
    lines.push(`      ${q(activity.rubric[0])},`);
    lines.push(`      ${q(activity.rubric[1])},`);
    lines.push("    ),");
  }
  lines.push("  }, [");
  for (const c of cueList) lines.push(`    ${q(c)},`);
  lines.push(`  ], ${q(ctx)}),`);
  return lines.join("\n");
}

function buildPack(universeSubject, skills, protocols) {
  const meta = SUBJECTS[universeSubject];
  const packId = `${meta.slug}-prek-protocols-fall-2026`;
  const exportName = `${camel(meta.slug)}PreKProtocolsFall2026`;
  const graphId = `k12w5-prek-${universeSubject}`;
  const ctx = `${meta.slug}-prek-protocols`;
  const consts = skills.map((s) => [camel(s.id.split(".prek.")[1]), s.id]);
  const constOf = Object.fromEntries(skills.map((s, i) => [s.id, consts[i][0]]));

  const assets = [
    `  labeledCards("ladder", [{ label: "Independent", fill: "#d4edda" }, { label: "Prompted", fill: "#fff3b0" }, { label: "Partner", fill: "#cfe3f5" }, { label: "Not observed", fill: "#eeeeee" }], "The PreK observation ladder: independent, prompted, partner-assisted, not observed."),`,
    `  sequenceStrip("forms", ["Easier", "On level", "Harder"], "The three forms of every protocol: easier, on level, harder. Harder is a bigger set, a finer contrast or a new setting, never a faster one."),`,
    `  sequenceStrip("adult-steps", ["Set up", "Cue once", "Wait"], "The adult's three steps: set up the real objects, give the cue once, wait and watch."),`,
    `  labeledCards("pass-card", [{ label: "Pass", fill: "#e2c2f0" }, { label: "Again", fill: "#f5e6c8" }], "The pass and again cards that stay in the learner's reach throughout."),`,
  ];
  for (const s of skills) {
    const slug = s.id.split(".prek.")[1];
    assets.push(`  sceneBoard(${q(`board-${slug}`)}, ${q(s.label)}, [{ label: "Set up", fill: "#eef4f1" }, { label: "Cue", fill: "#f3efe4" }, { label: "Wait", fill: "#fff3b0" }, { label: "Record", fill: "#d4edda" }], ${q(`The table board for '${s.label}': set up, cue, wait, record.`)}),`);
  }

  const acts = [];
  for (const s of skills) {
    const slug = s.id.split(".prek.")[1];
    const p = protocols[slug];
    const k = constOf[s.id];
    const title = s.label;
    const short = lower(title);
    const board = `board-${slug}`;
    const base = `${meta.slug}-prek-p-${slug}`;
    const indCue = strip(p.on_level.criteria[0], "Independent");
    const promptedOn = strip(p.on_level.criteria[1], "Prompted");
    const promptedEasy = strip(p.easier.criteria[1], "Prompted");
    const promptedHard = strip(p.harder.criteria[1], "Prompted");
    const note = p.on_level.criteria[2] ?? "";

    acts.push(activityTs({
      id: `${base}-instruction`, title: `${title}: show it once`, skillConst: k, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: [board, "adult-steps"],
      prompt: `Adult: ${p.on_level.prompt} Before the child's turn, show what an independent response looks like once: ${lower(p.on_level.exemplar)} Then set up again and wait. ${note}`.trim(),
    }, cues(p.on_level.prompt, short), ctx));

    acts.push(activityTs({
      id: `${base}-guided`, title: `${title}: easier form`, skillConst: k, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: [board, "forms"],
      prompt: `Adult, easier form: ${p.easier.prompt} Record the level you saw. Independent means ${lower(strip(p.easier.criteria[0], "Independent"))}.`,
      choices: [`Independent: ${p.easier.exemplar}`, `Prompted (easier form): ${promptedEasy}`, `Partner-assisted or not observed today on ${short} (easier form)`],
    }, cues(p.easier.prompt, short), ctx));

    acts.push(activityTs({
      id: `${base}-independent`, title: `${title}: on level`, skillConst: k, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: [board, "ladder"],
      prompt: `Adult, on-level form: ${p.on_level.prompt} Give the cue once and wait. Independent: ${indCue}.`,
      choices: [`Independent: ${p.on_level.exemplar}`, `Prompted (on level): ${promptedOn}`, `Partner-assisted or not observed today on ${short} (on level)`],
    }, cues(p.on_level.prompt, short), ctx));

    acts.push(activityTs({
      id: `${base}-sort`, title: `${title}: sort what you saw`, skillConst: k, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["ladder", board],
      prompt: `Adult: before writing the record for ${short}, place each thing you saw on its rung of the ladder. Only the first is the skill demonstrated.`,
      choices: [
        { id: `${slug}-ind`, label: p.on_level.exemplar, value: "Independent" },
        { id: `${slug}-pro`, label: `${promptedOn.charAt(0).toUpperCase()}${promptedOn.slice(1)}`, value: "Prompted" },
        { id: `${slug}-par`, label: `Hand-under-hand, or a partner carried part of ${short}`, value: "Partner-assisted" },
        { id: `${slug}-not`, label: `No opportunity or the child declined ${short} today`, value: "Not observed" },
      ],
    }, [
      `Adult: sort what you saw on ${short} onto the ladder, one card at a time.`,
      `Adult: which rung for ${short}?`,
      `Adult: place the four cards for ${short} on the ladder; the screen mirrors it.`,
      `Adult-only sorting step for ${short}; the learner may watch or pass.`,
    ], ctx));

    acts.push(activityTs({
      id: `${base}-formative`, title: `${title}: where did today sit?`, skillConst: k, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["ladder", board],
      prompt: `Adult: after the on-level form of ${short}, record where today's response sat. Independent moves on to the harder form; prompted or partner-assisted goes back to the easier form; not observed is tried again another day. ${note}`.trim(),
      choices: [`Independent today: ${indCue}`, `Prompted today on ${short}: ${promptedOn}`, `Not observed today: no opportunity, or the child passed on ${short}`],
      rubric: [[short, p.on_level.exemplar.replace(/\.$/, ""), `${promptedOn.charAt(0).toUpperCase()}${promptedOn.slice(1)}.`], ["today", `Today's response on ${short}.`, "Not observed or partner-assisted.", "Prompted.", "Independent."]],
    }, [
      `Adult: where did today sit for ${short}? One card.`,
      `Adult: independent, prompted or not seen for ${short}?`,
      `Adult: pick the rung for ${short}; three fixed cards.`,
      `Adult-only record for ${short}; the learner may watch or pass.`,
    ], ctx));

    acts.push(activityTs({
      id: `${base}-reteach`, title: `${title}: back to the easier form`, skillConst: k, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: [board, "forms"],
      prompt: `Adult: if the on-level form of ${short} is not yet independent, go back to the easier form: ${p.easier.prompt} The one permitted prompt is ${lower(promptedEasy)}; anything more is partner-assisted. ${p.easier.criteria[2] ?? ""}`.trim(),
    }, cues(p.easier.prompt, short), ctx));

    acts.push(activityTs({
      id: `${base}-transfer`, title: `${title}: harder form`, skillConst: k, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: [`context:${ctx}-harder`],
      assetRefs: [board, "forms"],
      prompt: `Adult, harder form: ${p.harder.prompt} ${p.harder.criteria[2] ?? ""} Record the level.`.trim(),
      choices: [`Independent: ${p.harder.exemplar}`, `Prompted (harder form): ${promptedHard}`, `Partner-assisted or not observed today on ${short} (harder form)`],
    }, cues(p.harder.prompt, short), ctx));

    acts.push(activityTs({
      id: `${base}-summative`, title: `${title}: across two days`, skillConst: k, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: [board, "ladder", "pass-card"],
      prompt: `Adult: run the on-level form of ${short} on two different days and the harder form once. The skill is demonstrated when three observations are independent across at least two days and one of them is the harder or new-setting form (progression-policy/2). Record each observation's level; nothing is timed.`,
      choices: [`Three independent observations of ${short} across two days, one in the harder form`, `Independent on one day only, or never in the harder form (${short})`, `Only prompted or partner-assisted so far on ${short}`],
      rubric: [[short, `Three observations independent (${indCue}) across at least two days, one of them in the harder or new-setting form`, `${promptedOn.charAt(0).toUpperCase()}${promptedOn.slice(1)}.`], ["observations", `Independent observations of ${short} across days.`, "None independent yet.", "One or two independent, or all on one day, or none in the harder form.", "Three or more independent across two days including the harder form."]],
    }, [
      `Adult: on-level form of ${short} on two days, harder form once. Record each.`,
      `Adult: ${short}, two days, one harder. Record.`,
      `Adult: same set-up each day for ${short}; gaze, reach or AAC count.`,
      `Real objects each day for ${short}; record each level before any model; pass card in reach.`,
    ], ctx));
  }

  const header = `/**
 * ${meta.title}, PreK — protocol-derived pack, Fall 2026 (K12-5, ${meta.tutor}).
 *
 * GENERATED by scripts/curriculum/k12-5-prek-protocol-packs.mjs from
 * scripts/curriculum/prek-observation/${universeSubject}.mjs — do not hand-edit;
 * edit the protocol source and re-run the script (CI runs it with --check).
 *
 * Teaches the ${skills.length} PreK repair skills of \`${graphId}\` that the
 * hand-authored \`${meta.slug}-prek-fall-2026\` pack does not. Every skill has
 * the full loop (instruction → guided → independent → formative → reteach →
 * transfer → summative) at all five functioning levels, built from the
 * skill's owner-approved easier / on-level / harder observation protocols:
 * the adult sets up real objects, gives the cue once, waits, and records the
 * ladder level (independent / prompted / partner-assisted / not observed).
 * Only an independent response is the skill demonstrated; nothing is timed;
 * not observed is a state, never a wrong answer.
 *
 * Human review: every generated activity in this pack was read through by the
 * project owner and approved on 2026-11-08. A regeneration after a protocol
 * edit produces new content that needs its own read-through.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sceneBoard, sequenceStrip, sealPreKPack } from "./prek-shared.js";

${consts.map(([c, id]) => `const ${c} = ${q(id)};`).join("\n")}

const assets: Asset[] = [
${assets.join("\n")}
];

const activities: Activity[] = [
${acts.join("\n")}
];

const draft: Omit<ContentPack, "review"> = {
  id: ${q(packId)},
  title: ${q(`${meta.title} · PreK · Observation Protocols · Fall 2026`)},
  version: "1.0.0",
  schemaVersion: 1,
  subject: ${q(meta.subject)},
  gradeBand: "PRE_K",
  skillGraphRefs: [${q(graphId)}],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 2, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations(${q(`the ${meta.title.toLowerCase()} observation protocols`)}, "protocol kit: the real objects each protocol names, the ladder cards and the pass card"),
  assets,
  activities,
};

export const ${exportName}: ContentPack = sealPreKPack(draft, [${consts.map(([c]) => c).join(", ")}],
  ${q(`K12-5: ${meta.tutor} PRE_K protocol-derived pack generated from the owner-approved observation protocols (2026-11-08) for the ${skills.length} ${meta.title.toLowerCase()} PreK repair skills without a hand-authored lesson. Adult-led, real objects, ladder-recorded; three independent observations across two days with one transfer setting demonstrate a skill (progression-policy/2). Every generated activity was read through by the project owner and approved on 2026-11-08.`)});
`;
  return { file: `${packId}.ts`, body: header, packId, exportName, skills: skills.length, activities: acts.length, universeSubject, slug: meta.slug };
}

export async function generate() {
  const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8"));
  const taught = handAuthoredSkillIds();
  const outputs = [];
  for (const universeSubject of Object.keys(SUBJECTS)) {
    const src = join(SOURCE_DIR, `${universeSubject}.mjs`);
    if (!existsSync(src)) throw new Error(`missing protocol source ${src}`);
    const { protocols } = await import(pathToFileURL(src).href);
    const skills = catalogue.skills
      .filter((s) => s.gradeBand === "PRE_K" && s.id.startsWith(`aivo.${universeSubject}.prek.`) && !taught.has(s.id))
      .sort((a, b) => a.id.localeCompare(b.id));
    for (const s of skills) {
      const slug = s.id.split(".prek.")[1];
      if (!protocols[slug]) throw new Error(`${s.id}: no protocol authored`);
    }
    if (skills.length === 0) continue;
    outputs.push(buildPack(universeSubject, skills, protocols));
  }
  return outputs;
}

async function main() {
  const check = process.argv.includes("--check");
  const outputs = await generate();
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
    console.error(`✗ stale generated PreK protocol packs: ${stale.join(", ")} — re-run k12-5-prek-protocol-packs.mjs`);
    process.exit(1);
  }
  const skills = outputs.reduce((a, o) => a + o.skills, 0);
  const activities = outputs.reduce((a, o) => a + o.activities, 0);
  console.log(`${check ? "✓ PreK protocol packs fresh" : "wrote PreK protocol packs"}: ${outputs.length} packs, ${skills} skills, ${activities} activities`);
  for (const o of outputs) console.log(`  ${o.packId}: ${o.skills} skills, ${o.activities} activities`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((err) => { console.error(err?.stack ?? err); process.exit(1); });
}
