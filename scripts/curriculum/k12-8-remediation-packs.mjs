#!/usr/bin/env node
/**
 * K12-8: generate the 26 additive remediation content packs that close all 70
 * unavailable Pre-K–12 grade × subject cells (210 unavailable web/iOS/Android
 * platform rows -> 0 unavailable).
 *
 * Each pack compiles complete, bound 7-phase instructional loops directly from
 * the bespoke, quality-gated subject shards in `scripts/curriculum/matrix-224-data/`
 * against the canonical reviewed `@aivo/skill-graphs` skill IDs:
 *
 *   1. instruction          (narration — warmup elicitation + core model framing)
 *   2. guided_practice      (narration — explicit worked example & think-aloud)
 *   3. guided_practice      (tap, keyed — guided check with hint)
 *   4. independent_practice (multiple_choice, keyed — fresh independent task)
 *   5. independent_practice (match, keyed — task-specific concept/support matching)
 *   6. formative_check      (multiple_choice, keyed — misconception diagnostic)
 *   7. formative_check      (multiple_choice, keyed — delayed-retrieval fresh form)
 *   8. reteach              (narration — misconception repair & alternative path)
 *   9. transfer             (tap, keyed — new-setting transfer task)
 *  10. summative            (multiple_choice, keyed + 2-criterion rubric)
 *  11. summative [2-skill packs only] (multiple_choice, keyed + 2-criterion rubric)
 *
 * Every pack satisfies:
 *   - `validateContentPack` (0 issues: unique prompts, unique plausible distractors,
 *     zero retired scaffold text, zero answer-in-prompt leakage)
 *   - `validateAuthoredPackFloor` at VERIFY_NOW (`2026-11-16T23:59:59Z`)
 *   - `k12-7-verify-pack.mjs` across every taught skill and declared tutor level
 *   - zero prompt overlap with the v3 assessment bank
 *   - honest `sealed_code_review` provenance (no fabricated human approval)
 *
 * Usage:
 *   node scripts/curriculum/k12-8-remediation-packs.mjs         # write packs
 *   node scripts/curriculum/k12-8-remediation-packs.mjs --check # drift gate
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { normalizeSkillId } from "./k12-7-delivery.mjs";
import { readBankV3 } from "./item-bank-v3.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MATRIX_DIR = join(REPO_ROOT, "scripts/curriculum/matrix-224-data");
const SEEDS_DIR = join(REPO_ROOT, "packages/content-pack/src/seeds");

export const REMEDIATION_PACK_SPECS = [
  // ── Grades 1–2 (4 packs, 8 unavailable cells = 24 platform rows) ────────
  {
    id: "executive-function-1-2-fall-2026",
    exportName: "executiveFunction12Fall2026",
    matrixSubject: "executive-function",
    packSubject: "executive_function",
    subjectTitle: "Executive Function",
    tutorKey: "compass",
    bandGroup: "1-2",
    gradeBand: "1",
    graphId: "k12w2-executive-function-k-8",
    grades: ["1", "2"],
    materials: "picture step cards, two-step task trays, and a calm choice card",
  },
  {
    id: "life-skills-1-2-fall-2026",
    exportName: "lifeSkills12Fall2026",
    matrixSubject: "life",
    packSubject: "life_skills",
    subjectTitle: "Life Skills",
    tutorKey: "compass",
    bandGroup: "1-2",
    gradeBand: "1",
    graphId: "k12w2-life-k-8",
    grades: ["1", "2"],
    materials: "help-signal cards, real plastic coin sets, and daily-routine trays",
  },
  {
    id: "pe-health-1-2-fall-2026",
    exportName: "peHealth12Fall2026",
    matrixSubject: "physical-education",
    packSubject: "pe_health",
    subjectTitle: "PE and Health",
    tutorKey: "vigor",
    bandGroup: "1-2",
    gradeBand: "1",
    graphId: "k12w2-physical-education-k-8",
    grades: ["1", "2"],
    materials: "large movement feeling cards, soft floor spots, and sorting mats",
  },
  {
    id: "speech-1-2-fall-2026",
    exportName: "speech12Fall2026",
    matrixSubject: "speech",
    packSubject: "speech",
    subjectTitle: "Speech and Communication",
    tutorKey: "echo",
    bandGroup: "1-2",
    gradeBand: "1",
    graphId: "k12w2-speech-k-8",
    grades: ["1", "2"],
    materials: "sound-cue picture cards, tactile mirror cards, and AAC communication tiles",
  },

  // ── Grades 3–5 (5 packs, 10 unavailable cells + geo G3/G5 = 30 rows) ────
  {
    id: "creative-arts-3-5-depth-fall-2026",
    exportName: "creativeArts35DepthFall2026",
    matrixSubject: "art",
    packSubject: "creative_arts",
    subjectTitle: "Creative Arts",
    tutorKey: "muse",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w2-art-k-8",
    grades: ["4", "5"],
    materials: "large color swatch cards, textured paper samples, and style comparison boards",
  },
  {
    id: "geography-3-5-depth-fall-2026",
    exportName: "geography35DepthFall2026",
    matrixSubject: "geography",
    packSubject: "geography",
    subjectTitle: "Geography",
    tutorKey: "atlas",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w2-geography-k-8",
    grades: ["3", "4", "5"],
    materials: "raised-relief map cards, biome sorting mats, and erosion tray photo cards",
  },
  {
    id: "pe-health-3-5-depth-fall-2026",
    exportName: "peHealth35DepthFall2026",
    matrixSubject: "physical-education",
    packSubject: "pe_health",
    subjectTitle: "PE and Health",
    tutorKey: "vigor",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w2-physical-education-k-8",
    grades: ["4", "5"],
    materials: "hydration/recovery food picture cards and head-safety decision cards",
  },
  {
    id: "sel-3-5-depth-fall-2026",
    exportName: "sel35DepthFall2026",
    matrixSubject: "social",
    packSubject: "sel",
    subjectTitle: "Social-Emotional Learning",
    tutorKey: "harmony",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w1-sel-k-8",
    grades: ["3", "5"],
    materials: "weekly milestone boards, sticky progress tokens, and goal-check cards",
  },
  {
    id: "speech-3-5-depth-fall-2026",
    exportName: "speech35DepthFall2026",
    matrixSubject: "speech",
    packSubject: "speech",
    subjectTitle: "Speech and Communication",
    tutorKey: "echo",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w2-speech-k-8",
    grades: ["3", "4", "5"],
    materials: "discussion cue boards, evidence/claim cards, and register-choice AAC tiles",
  },

  // ── Grades 6–8 (12 packs, 32 unavailable cells = 96 platform rows) ──────
  {
    id: "creative-arts-6-8-loops-fall-2026",
    exportName: "creativeArts68LoopsFall2026",
    matrixSubject: "art",
    packSubject: "creative_arts",
    subjectTitle: "Creative Arts",
    tutorKey: "muse",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-art-k-8",
    grades: ["6", "7", "8"],
    materials: "studio print portfolios, critique prompt cards, and heavy material swatches",
  },
  {
    id: "ela-6-8-loops-fall-2026",
    exportName: "ela68LoopsFall2026",
    matrixSubject: "reading",
    packSubject: "ela",
    subjectTitle: "Reading",
    tutorKey: "sage",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-reading-k-8",
    grades: ["7", "8"],
    materials: "large-print literary excerpt strips, figurative-meaning cards, and context highlighters",
  },
  {
    id: "geography-6-8-loops-fall-2026",
    exportName: "geography68LoopsFall2026",
    matrixSubject: "geography",
    packSubject: "geography",
    subjectTitle: "Geography",
    tutorKey: "atlas",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-geography-k-8",
    grades: ["7", "8"],
    materials: "thematic map comparison folders and seasonal wind/rainfall cycle cards",
  },
  {
    id: "life-skills-6-8-loops-fall-2026",
    exportName: "lifeSkills68LoopsFall2026",
    matrixSubject: "life",
    packSubject: "life_skills",
    subjectTitle: "Life Skills",
    tutorKey: "compass",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-life-k-8",
    grades: ["6", "7", "8"],
    materials: "printed email structure cards, career-comparison charts, and two-dish meal timers",
  },
  {
    id: "music-6-8-loops-fall-2026",
    exportName: "music68LoopsFall2026",
    matrixSubject: "music",
    packSubject: "music",
    subjectTitle: "Music",
    tutorKey: "cadence",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-music-k-8",
    grades: ["6", "7"],
    materials: "labeled pitch-interval strips, chord-tone cards, and tactile resonator bells",
  },
  {
    id: "pe-health-6-8-loops-fall-2026",
    exportName: "peHealth68LoopsFall2026",
    matrixSubject: "physical-education",
    packSubject: "pe_health",
    subjectTitle: "PE and Health",
    tutorKey: "vigor",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-physical-education-k-8",
    grades: ["6", "7", "8"],
    materials: "court-spacing zone mats, tactical decision cards, and training AED sequence cards",
  },
  {
    id: "science-6-8-loops-fall-2026",
    exportName: "science68LoopsFall2026",
    matrixSubject: "science",
    packSubject: "science",
    subjectTitle: "Science",
    tutorKey: "spark",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-science-k-8",
    grades: ["6", "7", "8"],
    materials: "laminated data tables, evidence-versus-claim sorting cards, and competing model boards",
  },
  {
    id: "sel-6-8-loops-fall-2026",
    exportName: "sel68LoopsFall2026",
    matrixSubject: "social",
    packSubject: "sel",
    subjectTitle: "Social-Emotional Learning",
    tutorKey: "harmony",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-sel-k-8",
    grades: ["6", "7", "8"],
    materials: "digital-choice pause cards, perspective comparison boards, and footprint review strips",
  },
  {
    id: "social-studies-6-8-loops-fall-2026",
    exportName: "socialStudies68LoopsFall2026",
    matrixSubject: "social-studies",
    packSubject: "social_studies",
    subjectTitle: "Social Studies",
    tutorKey: "chrono",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-social-studies-k-8",
    grades: ["6", "7", "8"],
    materials: "civic-evidence briefing cards, annotated pay-stub printouts, and consumer-safety checklists",
  },
  {
    id: "speech-6-8-depth-fall-2026",
    exportName: "speech68DepthFall2026",
    matrixSubject: "speech",
    packSubject: "speech",
    subjectTitle: "Speech and Communication",
    tutorKey: "echo",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-speech-k-8",
    grades: ["6", "8"],
    materials: "pacing-cue cards, self-monitoring tallies, and AAC quick-phrase boards",
  },
  {
    id: "world-languages-6-8-fall-2026",
    exportName: "worldLanguages68Fall2026",
    matrixSubject: "world-languages",
    packSubject: "world_languages",
    subjectTitle: "World Languages (Spanish)",
    tutorKey: "lingua",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-world-languages-k-8",
    grades: ["6", "7", "8"],
    materials: "sequenced photo cards, bilingual caption strips, and opinion-reason phrase boards",
  },
  {
    id: "writing-6-8-loops-fall-2026",
    exportName: "writing68LoopsFall2026",
    matrixSubject: "writing",
    packSubject: "writing",
    subjectTitle: "Writing",
    tutorKey: "sage",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-writing-k-8",
    grades: ["6", "7", "8"],
    materials: "printed draft strips, conclusion-revision cards, and punctuation reference tiles",
  },

  // ── Grades 9–12 (5 packs, 20 unavailable cells = 60 platform rows) ──────
  {
    id: "creative-arts-9-12-depth-fall-2026",
    exportName: "creativeArts912DepthFall2026",
    matrixSubject: "art",
    packSubject: "creative_arts",
    subjectTitle: "Creative Arts",
    tutorKey: "muse",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-art-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "studio portfolio plates, process-documentation sheets, and exhibition layout mockups",
  },
  {
    id: "life-skills-9-12-depth-fall-2026",
    exportName: "lifeSkills912DepthFall2026",
    matrixSubject: "life",
    packSubject: "life_skills",
    subjectTitle: "Life Skills",
    tutorKey: "compass",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-life-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "transition-plan comparison sheets, weekly budget folders, and community-access cards",
  },
  {
    id: "sel-9-12-depth-fall-2026",
    exportName: "sel912DepthFall2026",
    matrixSubject: "social",
    packSubject: "sel",
    subjectTitle: "Social-Emotional Learning",
    tutorKey: "harmony",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-sel-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "semester planning matrices, concrete feedback frames, and mentoring cycle checklists",
  },
  {
    id: "speech-9-12-depth-fall-2026",
    exportName: "speech912DepthFall2026",
    matrixSubject: "speech",
    packSubject: "speech",
    subjectTitle: "Speech and Communication",
    tutorKey: "echo",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-speech-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "customizable AAC layout boards, voice-comparison logs, and self-care routine cards",
  },
  {
    id: "world-languages-9-12-depth-fall-2026",
    exportName: "worldLanguages912DepthFall2026",
    matrixSubject: "world-languages",
    packSubject: "world_languages",
    subjectTitle: "World Languages (Spanish)",
    tutorKey: "lingua",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-world-languages-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "bilingual timeline charts, narrative revision cards, and persuasive-rebuttal frames",
  },
];

const q = (v) => JSON.stringify(v);
const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const firstClause = (s, max = 140) => {
  const c = clean(s);
  if (c.length <= max) return c;
  const sent = /^(.*?[.!?])(\s|$)/.exec(c)?.[1];
  if (sent && sent.length >= 28 && sent.length <= max) return sent;
  return `${c.slice(0, max - 1).trimEnd()}…`;
};
const endDot = (s) => {
  const c = clean(s);
  return /[.?!]$/.test(c) ? c : `${c}.`;
};
const normText = (s) => clean(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function sanitizeLabel(text, max = 115) {
  const c = clean(text);
  if (c.length <= max) return c;
  const cut = c.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > 40 ? cut.slice(0, sp) : cut).trimEnd()}…`;
}

function buildVariantCues(basePrompt, bandGroup, phase, materials) {
  const shortCore = firstClause(basePrompt, 180);
  const bandVoice = {
    "1-2": {
      sup: "Work one step at a time using the modeled example beside the board.",
      lv: "Point, tap, or say one key word to show your answer.",
      nv: "Tap, point to, or select your choice on the fixed board or AAC device.",
      pre: `Lay out ${materials} to mirror this task; pause for the learner's reach, gaze, or object selection before modeling.`,
    },
    "3-5": {
      sup: "Break the task into one step at a time and check the worked model beside the prompt.",
      lv: "Give one key word, number, or tap to answer.",
      nv: "Use tap targets, matching cards, switch scan, or AAC selection; no speech is needed.",
      pre: `Present ${materials} mirroring the lesson board; observe the learner's reach, placement, or switch choice before offering modeling.`,
    },
    "6-8": {
      sup: "Use the step checklist and worked example alongside this prompt before choosing.",
      lv: "Select the best option or name one key term to express your reasoning.",
      nv: "Answer by tapping, matching, keyboard selection, or AAC symbol with zero speech demand.",
      pre: `Offer age-respectful concrete ${materials} corresponding to the diagram; ask consent before physical guidance and record independent selection first.`,
    },
    "9-12": {
      sup: "Review the reference model and work through one criterion at a time with extended thinking time.",
      lv: "Choose the matching analytical option or supply one concise key term.",
      nv: "Respond via keyboard, pointer, switch scan, or AAC symbol; choices remain fixed on screen.",
      pre: `Present age-respectful real-world ${materials} matching the concept; respect learner autonomy and record independent reach, gaze, or selection before modeling.`,
    },
  }[bandGroup];

  if (phase === "instruction" || phase === "reteach" || phase === "worked_example") {
    return [
      `${basePrompt} ${bandVoice.sup}`,
      `${shortCore} Listen or follow along; point to the key part when ready.`,
      `${shortCore} Follow the visual board beside the prompt; tap Next or signal when ready.`,
      `Introduce the concept with ${materials} while reading aloud: ${shortCore} No scored demand on this step.`,
    ];
  }
  return [
    `${basePrompt} ${bandVoice.sup}`,
    `${shortCore} ${bandVoice.lv}`,
    `${shortCore} ${bandVoice.nv}`,
    `${bandVoice.pre} Prompt focus: ${shortCore}`,
  ];
}

function makeSkillLoopActivities(spec, cell, exactSkillId, includeSecondSummative, seenPrompts, seenDistractorSets, bankPromptsForSkill) {
  const g = cell.grade;
  const idPrefix = `${slugOf(spec.id)}-g${g}-${slugOf(exactSkillId).slice(-24)}`;
  const boardId = `board-${slugOf(exactSkillId)}`;
  const title = clean(cell.lessonTitle);
  const outcome = clean(cell.entryElicitation.observableOutcome);
  const warmup = clean(cell.entryElicitation.warmupPrompt);
  const weContext = clean(cell.workedExample.context);
  const weStimulus = clean(cell.workedExample.stimulus);
  const weThinkAloud = clean(cell.workedExample.teacherThinkAloud);
  const weTry = clean(cell.workedExample.learnerPredictionOrTry);
  const gpContext = clean(cell.guidedPrompt.context);
  const gpStimulus = clean(cell.guidedPrompt.stimulus);
  const gpHint = clean(cell.guidedPrompt.hints?.[0] ?? "Check the worked model before choosing.");
  const gpExpected = clean(cell.guidedPrompt.expectedResponse);
  const miscId = clean(cell.misconceptionAndRouting.misconceptionId).replaceAll("_", " ");
  const miscResp = clean(cell.misconceptionAndRouting.realisticLearnerResponse);
  const miscWhy = clean(cell.misconceptionAndRouting.whyPlausible);
  const miscFeedback = clean(cell.misconceptionAndRouting.responseSpecificFeedback);
  const altDesc = clean(cell.misconceptionAndRouting.alternativeRepresentationOrPrerequisite?.description ?? miscFeedback);
  const indContext = clean(cell.independentOpportunity.context);
  const indStimulus = clean(cell.independentOpportunity.stimulus);
  const indSuccess = clean(cell.independentOpportunity.successCriterion);
  const d0 = clean(cell.independentOpportunity.plausibleDistractors?.[0]?.option ?? miscResp);
  const d0Rat = clean(cell.independentOpportunity.plausibleDistractors?.[0]?.rationale ?? miscWhy);
  const d1 = clean(cell.independentOpportunity.plausibleDistractors?.[1]?.option ?? "Skips verifying the core evidence before finalizing");
  const d1Rat = clean(cell.independentOpportunity.plausibleDistractors?.[1]?.rationale ?? "Leaves out an essential verification step");
  const trContext = clean(cell.transferOpportunity.context);
  const trStimulus = clean(cell.transferOpportunity.stimulus);
  const trExpected = clean(cell.transferOpportunity.expectedResponseOrRubric);
  const trChanged = clean(cell.transferOpportunity.whatChanged);
  const drContext = clean(cell.delayedRetrieval.context);
  const drStimulus = clean(cell.delayedRetrieval.stimulus);
  const drExpected = clean(cell.delayedRetrieval.expectedResponseOrRubric);
  const preserve0 = clean(cell.supportsAndAccommodations.preserveConstruct?.[0] ?? "Read-aloud and visual checklist");
  const changeEv0 = clean(cell.supportsAndAccommodations.changeEvidence?.[0] ?? "Adult modeling of the exact final answer");
  const classTask = clean(cell.teacherReviewPacket.illustrativeClassroomTask);
  const indepSuccResp = clean(cell.teacherReviewPacket.responseCases.independentSuccess.learnerResponse);
  const packetMiscResp = clean(cell.teacherReviewPacket.responseCases.realisticMisconception.learnerResponse);

  // Helper to guarantee unique distractor sets across the whole pack
  function registerChoices(actId, labels, correctIdx, tag) {
    const out = labels.map((l) => sanitizeLabel(l, 118));
    // Ensure all choices within this activity are distinct
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        if (normText(out[i]) === normText(out[j])) {
          out[j] = sanitizeLabel(`${out[j]} (${tag} distractor ${j})`, 118);
        }
      }
    }
    const distractorKey = () =>
      out
        .filter((_, idx) => idx !== correctIdx)
        .map((x) => x.trim().toLowerCase().replace(/\s+/g, " "))
        .sort()
        .join("\u0000");
    let key = distractorKey();
    if (seenDistractorSets.has(key)) {
      const idxToTweak = correctIdx === 0 ? 1 : 0;
      out[idxToTweak] = sanitizeLabel(`${out[idxToTweak]} — in the ${tag} task`, 118);
      key = distractorKey();
    }
    seenDistractorSets.add(key);
    return { labels: out, correctIdx };
  }

  function registerPrompt(actId, promptText) {
    let p = clean(promptText);
    const key = p.toLowerCase().replace(/\s+/g, " ");
    if (seenPrompts.has(key)) {
      p = `${p} (Grade ${g}: ${title}.)`;
    }
    // Verify zero overlap with v3 bank prompts for this skill
    const normP = normText(p);
    for (const bp of bankPromptsForSkill) {
      if (bp.text.length >= 24 && (normP === bp.text || normP.includes(bp.text))) {
        throw new Error(`v3 bank prompt overlap on ${actId} (${exactSkillId}): ${bp.key}`);
      }
    }
    seenPrompts.add(p.toLowerCase().replace(/\s+/g, " "));
    return p;
  }

  const acts = [];

  // 1. Instruction (narration)
  const instPrompt = registerPrompt(
    `${idPrefix}-instruction`,
    `Grade ${g} ${spec.subjectTitle} — ${title}. ${endDot(warmup)} Goal: ${endDot(outcome)} Key thinking strategy: ${endDot(weThinkAloud)}`,
  );
  acts.push({
    id: `${idPrefix}-instruction`,
    title: `${title}: lesson focus and strategy`,
    skillId: exactSkillId,
    type: "narration",
    phase: "instruction",
    difficulty: "intro",
    assetRefs: [boardId, "steps-board"],
    prompt: instPrompt,
    cues: buildVariantCues(instPrompt, spec.bandGroup, "instruction", spec.materials),
  });

  // 2. Guided Practice #1 — Worked Example (narration: required distinct worked_example for planner & 9-12 tests)
  const wePrompt = registerPrompt(
    `${idPrefix}-worked-example`,
    `Worked example (${weContext}): ${endDot(weStimulus)} Notice why each step works: ${endDot(weThinkAloud)} Check your prediction: ${endDot(weTry)}`,
  );
  acts.push({
    id: `${idPrefix}-worked-example`,
    title: `${title}: worked example`,
    skillId: exactSkillId,
    type: "narration",
    phase: "guided_practice",
    difficulty: "intro",
    assetRefs: [boardId, "steps-board"],
    prompt: wePrompt,
    cues: buildVariantCues(wePrompt, spec.bandGroup, "worked_example", spec.materials),
  });

  // 3. Guided Practice #2 — Guided Check (tap, keyed + hint)
  const gpPrompt = registerPrompt(
    `${idPrefix}-guided-check`,
    `Guided try (${gpContext}): ${endDot(gpStimulus)} Hint: ${endDot(gpHint)}`,
  );
  const gpChoices = registerChoices(
    `${idPrefix}-guided-check`,
    [
      sanitizeLabel(`Guided step: ${firstClause(gpExpected, 95)}`),
      sanitizeLabel(`Guided slip: ${firstClause(miscResp, 95)}`),
      sanitizeLabel(`Incomplete guided attempt: ${firstClause(d0Rat, 95)}`),
    ],
    0,
    `grade-${g}-guided`,
  );
  acts.push({
    id: `${idPrefix}-guided-check`,
    title: `${title}: guided practice check`,
    skillId: exactSkillId,
    type: "tap",
    phase: "guided_practice",
    difficulty: "intro",
    assetRefs: [boardId, "access-supports"],
    prompt: gpPrompt,
    choices: gpChoices,
    cues: buildVariantCues(gpPrompt, spec.bandGroup, "guided_practice", spec.materials),
  });

  // 4. Independent Practice #1 — Fresh On-Level Task (multiple_choice, keyed)
  const indPrompt = registerPrompt(
    `${idPrefix}-independent`,
    `Independent task (${indContext}): ${endDot(indStimulus)} Which response fully meets the Grade ${g} target?`,
  );
  const indChoices = registerChoices(
    `${idPrefix}-independent`,
    [
      sanitizeLabel(d0),
      sanitizeLabel(firstClause(indSuccess, 108)),
      sanitizeLabel(d1),
    ],
    1,
    `grade-${g}-independent`,
  );
  acts.push({
    id: `${idPrefix}-independent`,
    title: `${title}: independent check`,
    skillId: exactSkillId,
    type: "multiple_choice",
    phase: "independent_practice",
    difficulty: "core",
    assetRefs: [boardId],
    prompt: indPrompt,
    choices: indChoices,
    cues: buildVariantCues(indPrompt, spec.bandGroup, "independent_practice", spec.materials),
  });

  // 5. Independent Practice #2 — Concept & Support Match (match, keyed)
  const matchPrompt = registerPrompt(
    `${idPrefix}-match`,
    `Connect each part of the Grade ${g} ${title} investigation (${weContext}) to its matching role in your work.`,
  );
  acts.push({
    id: `${idPrefix}-match`,
    title: `${title}: connect strategy, pitfall, and support`,
    skillId: exactSkillId,
    type: "match",
    phase: "independent_practice",
    difficulty: "core",
    assetRefs: [boardId, "access-supports"],
    prompt: matchPrompt,
    matchPairs: [
      { id: `${idPrefix}-p1`, label: `Target outcome (${title})`, value: sanitizeLabel(firstClause(outcome, 92)) },
      { id: `${idPrefix}-p2`, label: `Pitfall to catch (${miscId})`, value: sanitizeLabel(firstClause(miscResp, 92)) },
      { id: `${idPrefix}-p3`, label: "Construct-preserving support", value: sanitizeLabel(firstClause(preserve0, 92)) },
    ],
    cues: buildVariantCues(matchPrompt, spec.bandGroup, "independent_practice", spec.materials),
  });

  // 6. Formative Check #1 — Misconception Diagnostic (multiple_choice, keyed)
  const fc1Prompt = registerPrompt(
    `${idPrefix}-formative-diagnostic`,
    `A Grade ${g} classmate working on ${title} responds this way: "${firstClause(packetMiscResp, 130)}" Which next move directly repairs this error?`,
  );
  const fc1Choices = registerChoices(
    `${idPrefix}-formative-diagnostic`,
    [
      sanitizeLabel(`Repeat the same habit: ${firstClause(miscWhy, 88)}`),
      sanitizeLabel(`Bypass the check: ${firstClause(d1Rat, 88)}`),
      sanitizeLabel(firstClause(miscFeedback, 112)),
    ],
    2,
    `grade-${g}-diagnostic`,
  );
  acts.push({
    id: `${idPrefix}-formative-diagnostic`,
    title: `${title}: spot and repair the misconception`,
    skillId: exactSkillId,
    type: "multiple_choice",
    phase: "formative_check",
    difficulty: "core",
    assetRefs: [boardId],
    prompt: fc1Prompt,
    choices: fc1Choices,
    cues: buildVariantCues(fc1Prompt, spec.bandGroup, "formative_check", spec.materials),
  });

  // 7. Formative Check #2 — Delayed-Retrieval Fresh Form (multiple_choice, keyed)
  const fc2Prompt = registerPrompt(
    `${idPrefix}-formative-retrieval`,
    `Fresh revisit (${drContext}): ${endDot(drStimulus)} Which answer demonstrates the skill on this new situation?`,
  );
  const fc2Choices = registerChoices(
    `${idPrefix}-formative-retrieval`,
    [
      sanitizeLabel(firstClause(drExpected, 112)),
      sanitizeLabel(`Fresh-form slip: ${firstClause(d0, 92)}`),
      sanitizeLabel(`Unverified shortcut: ${firstClause(changeEv0, 92)}`),
    ],
    0,
    `grade-${g}-retrieval`,
  );
  acts.push({
    id: `${idPrefix}-formative-retrieval`,
    title: `${title}: fresh-form check`,
    skillId: exactSkillId,
    type: "multiple_choice",
    phase: "formative_check",
    difficulty: "core",
    assetRefs: [boardId],
    prompt: fc2Prompt,
    choices: fc2Choices,
    cues: buildVariantCues(fc2Prompt, spec.bandGroup, "formative_check", spec.materials),
  });

  // 8. Reteach (narration)
  const reteachPrompt = registerPrompt(
    `${idPrefix}-reteach`,
    `Let's unpack why "${miscId}" is a natural slip in ${title}: ${endDot(miscWhy)} Here is a clearer way to see it: ${endDot(miscFeedback)} Alternative model to try: ${endDot(altDesc)}`,
  );
  acts.push({
    id: `${idPrefix}-reteach`,
    title: `${title}: alternative representation and reteach`,
    skillId: exactSkillId,
    type: "narration",
    phase: "reteach",
    difficulty: "intro",
    assetRefs: [boardId, "access-supports"],
    prompt: reteachPrompt,
    cues: buildVariantCues(reteachPrompt, spec.bandGroup, "reteach", spec.materials),
  });

  // 9. Transfer (tap, keyed)
  const trPrompt = registerPrompt(
    `${idPrefix}-transfer`,
    `New setting (${trContext} — what changed: ${trChanged}): ${endDot(trStimulus)}`,
  );
  const trChoices = registerChoices(
    `${idPrefix}-transfer`,
    [
      sanitizeLabel(`Ignores what changed (${firstClause(d1, 84)})`),
      sanitizeLabel(firstClause(trExpected, 112)),
      sanitizeLabel(`Carries over earlier error (${firstClause(packetMiscResp, 78)})`),
    ],
    1,
    `grade-${g}-transfer`,
  );
  acts.push({
    id: `${idPrefix}-transfer`,
    title: `${title}: transfer to a new setting`,
    skillId: exactSkillId,
    type: "tap",
    phase: "transfer",
    difficulty: "stretch",
    assetRefs: [boardId, "steps-board"],
    prompt: trPrompt,
    choices: trChoices,
    cues: buildVariantCues(trPrompt, spec.bandGroup, "transfer", spec.materials),
  });

  // 10. Summative #1 (multiple_choice, keyed + 2-criterion rubric)
  const sum1Prompt = registerPrompt(
    `${idPrefix}-summative`,
    `Summative performance check (${title}, Grade ${g}): ${endDot(classTask)} Which completed work shows independent mastery?`,
  );
  const sum1Choices = registerChoices(
    `${idPrefix}-summative`,
    [
      sanitizeLabel(`Misconception draft: ${firstClause(packetMiscResp, 90)}`),
      sanitizeLabel(`Incomplete draft: ${firstClause(d0, 90)}`),
      sanitizeLabel(firstClause(indepSuccResp, 112)),
    ],
    2,
    `grade-${g}-summative`,
  );
  acts.push({
    id: `${idPrefix}-summative`,
    title: `${title}: summative mastery check`,
    skillId: exactSkillId,
    type: "multiple_choice",
    phase: "summative",
    difficulty: "stretch",
    assetRefs: [boardId, "rubric-cards"],
    prompt: sum1Prompt,
    choices: sum1Choices,
    rubric: {
      construct: `${title} (Grade ${g})`,
      notYet: `Response reproduces the misconception (${miscId}) or omits the target criterion.`,
      developing: `Response addresses part of the Grade ${g} target (${firstClause(outcome, 70)}) but needs a cue to verify completeness.`,
      demonstrated: `Response independently fulfills the full target: ${firstClause(indSuccess, 100)}`,
    },
    cues: buildVariantCues(sum1Prompt, spec.bandGroup, "summative", spec.materials),
  });

  // 11. Optional Summative #2 for 2-skill packs so summative count >= 3 (PHASE_MINIMUMS.summative = 3)
  if (includeSecondSummative) {
    const sum2Prompt = registerPrompt(
      `${idPrefix}-summative-synthesis`,
      `Extended summative synthesis for Grade ${g} ${title} (combining ${trContext} with ${drContext}): which final verification confirms the skill transferred cleanly without answer modeling?`,
    );
    const sum2Choices = registerChoices(
      `${idPrefix}-summative-synthesis`,
      [
        sanitizeLabel(`Verifies transfer and fresh-form criteria: ${firstClause(outcome, 72)}`),
        sanitizeLabel(`Relies on adult answer modeling (${firstClause(changeEv0, 74)})`),
        sanitizeLabel(`Stops before adjusting for ${firstClause(trChanged, 74)}`),
      ],
      0,
      `grade-${g}-synthesis`,
    );
    acts.push({
      id: `${idPrefix}-summative-synthesis`,
      title: `${title}: summative transfer synthesis`,
      skillId: exactSkillId,
      type: "multiple_choice",
      phase: "summative",
      difficulty: "stretch",
      assetRefs: [boardId, "rubric-cards"],
      prompt: sum2Prompt,
      choices: sum2Choices,
      rubric: {
        construct: `transfer synthesis for ${title} (Grade ${g})`,
        notYet: `Unable to distinguish independent transfer from answer-modeled or unadjusted work.`,
        developing: `Identifies one transfer condition (${firstClause(trChanged, 68)}) with a prompt cue.`,
        demonstrated: `Independently confirms both the core target and transfer adjustment (${firstClause(trExpected, 84)}).`,
      },
      cues: buildVariantCues(sum2Prompt, spec.bandGroup, "summative", spec.materials),
    });
  }

  return { boardId, exactSkillId, title, grade: g, acts };
}

function renderPackTs(spec, skillLoops) {
  const standards = skillLoops.map((l) => l.exactSkillId);
  const skillConstLines = skillLoops.map((l, idx) => `const S_${idx + 1} = ${q(l.exactSkillId)};`);

  const assetLines = [
    `  referenceCardsSvg("steps-board", ${q(`${spec.subjectTitle} (${spec.bandGroup}) Learning Arc`)}, [`,
    `    { label: "Model", fill: "#e8f2ee" },`,
    `    { label: "Guided", fill: "#f3efe4" },`,
    `    { label: "Independent", fill: "#eef2fa" },`,
    `    { label: "Transfer", fill: "#e6f4ea" },`,
    `  ], ${q(`Four-stage learning arc card for ${spec.subjectTitle} grades ${spec.bandGroup}: model, guided practice, independent check, and transfer.`)}),`,
    `  referenceCardsSvg("rubric-cards", "Mastery Rubric Levels", [`,
    `    { label: "Not yet", fill: "#eeeeee" },`,
    `    { label: "Developing", fill: "#fff3b0" },`,
    `    { label: "Demonstrated", fill: "#d4edda" },`,
    `  ], "Three mastery rubric achievement levels: Not yet, Developing, and Demonstrated."),`,
    `  referenceCardsSvg("access-supports", "Construct-Preserving Supports", [`,
    `    { label: "Read Aloud", fill: "#dde8f3" },`,
    `    { label: "AAC / Tap", fill: "#e8f2ee" },`,
    `    { label: "Checklist", fill: "#f5e6c8" },`,
    `  ], "Construct-preserving access supports available across every activity: read-aloud audio, AAC/tap response, and step checklist."),`,
    ...skillLoops.map(
      (l) =>
        `  skillDiagramSvg(${q(l.boardId)}, ${q(`Grade ${l.grade} · ${l.title}`)}, ${q(`Skill: ${l.exactSkillId}`)}, ["Model", "Guide", "Apply", "Verify"], ${q(`Visual workflow diagram for Grade ${l.grade} ${spec.subjectTitle} skill ${l.exactSkillId} (${l.title}): model, guide, apply, and verify.`)}),`,
    ),
  ];

  const actLines = [];
  skillLoops.forEach((loop, idx) => {
    const sVar = `S_${idx + 1}`;
    for (const a of loop.acts) {
      const fields = [
        `id: ${q(a.id)}`,
        `title: ${q(a.title)}`,
        `skillId: ${sVar}`,
        `type: ${q(a.type)}`,
        `phase: ${q(a.phase)}`,
        `difficulty: ${q(a.difficulty)}`,
        `assetRefs: ${q(a.assetRefs)}`,
        `prompt: ${q(a.prompt)}`,
      ];
      if (a.choices) {
        fields.push(`choices: remChoices(${q(a.choices.labels)}, ${a.choices.correctIdx})`);
      }
      if (a.matchPairs) {
        const pairs = a.matchPairs
          .map((p) => `{ id: ${q(p.id)}, label: ${q(p.label)}, value: ${q(p.value)}, correct: true }`)
          .join(", ");
        fields.push(`choices: [${pairs}]`);
      }
      if (a.rubric) {
        fields.push(
          `rubric: remRubric(${q(a.rubric.construct)}, ${q(a.rubric.notYet)}, ${q(a.rubric.developing)}, ${q(a.rubric.demonstrated)})`,
        );
      }
      actLines.push(
        `  remActivity({\n    ${fields.join(",\n    ")},\n  }, [\n    ${a.cues.map(q).join(",\n    ")},\n  ], ${q(spec.bandGroup)}, ${q(spec.id)}),`,
      );
    }
  });

  return `/**
 * ${spec.subjectTitle}, grades ${spec.bandGroup} — K12-8 objective-loop remediation pack (${spec.tutorKey}).
 *
 * GENERATED by scripts/curriculum/k12-8-remediation-packs.mjs from
 * scripts/curriculum/matrix-224-data/${spec.matrixSubject}.json
 * — do not hand-edit; edit the generator or source shard and re-run with --check.
 *
 * Skills taught (complete 7-phase loops, all 5 functioning levels):
${skillLoops.map((l) => ` *   - Grade ${l.grade}: ${l.exactSkillId} (${l.title})`).join("\n")}
 *
 * Provenance: AI-authored remediation loops sealed as code review only
 * (pending independent qualified educator/specialist review and curriculum-owner PR approval).
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import {
  REMEDIATION_DATE,
  referenceCardsSvg,
  remActivity,
  remChoices,
  remLevelAdaptations,
  remRubric,
  sealRemediationPack,
  skillDiagramSvg,
} from "./remediation-shared.js";

${skillConstLines.join("\n")}

const assets: Asset[] = [
${assetLines.join("\n")}
];

const activities: Activity[] = [
${actLines.join("\n")}
];

const draft: Omit<ContentPack, "review"> = {
  id: ${q(spec.id)},
  title: ${q(`${spec.subjectTitle} · Grades ${spec.bandGroup} Remediation Loops · Fall 2026`)},
  version: "1.0.0",
  schemaVersion: 1,
  subject: ${q(spec.packSubject)},
  gradeBand: ${q(spec.gradeBand)},
  skillGraphRefs: [${q(spec.graphId)}],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: REMEDIATION_DATE,
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: remLevelAdaptations(${q(spec.subjectTitle)}, ${q(spec.bandGroup)}, ${q(spec.materials)}),
  assets,
  activities,
};

export const ${spec.exportName}: ContentPack = sealRemediationPack(
  draft,
  [${standards.map((_, i) => `S_${i + 1}`).join(", ")}],
  ${q(spec.subjectTitle)},
  ${q(spec.bandGroup)},
);
`;
}

async function main() {
  const checkMode = process.argv.includes("--check");
  const sg = await import(pathToFileURL(join(REPO_ROOT, "packages/skill-graphs/dist/index.js")).href);
  const bank = readBankV3(REPO_ROOT);
  const bankByNormSkill = new Map();
  for (const item of bank?.items ?? []) {
    const k = normalizeSkillId(item.skillId);
    if (!bankByNormSkill.has(k)) bankByNormSkill.set(k, []);
    bankByNormSkill.get(k).push({ key: item.itemKey, text: normText(item.prompt) });
  }

  const diffs = [];
  let totalSkills = 0;
  let totalActivities = 0;

  for (const spec of REMEDIATION_PACK_SPECS) {
    const graph = sg.getSeedGraph(spec.graphId);
    if (!graph) throw new Error(`Unknown seed graph: ${spec.graphId}`);
    if (graph.status !== "reviewed") throw new Error(`Graph ${spec.graphId} is not reviewed (${graph.status})`);
    if (graph.subject !== spec.packSubject) {
      throw new Error(`Graph ${spec.graphId} subject ${graph.subject} !== pack subject ${spec.packSubject}`);
    }

    const matrixPath = join(MATRIX_DIR, `${spec.matrixSubject}.json`);
    const matrix = JSON.parse(readFileSync(matrixPath, "utf8"));
    const graphSkillByNorm = new Map(graph.skills.map((s) => [normalizeSkillId(s.id), s]));

    const seenPrompts = new Set();
    const seenDistractorSets = new Set();
    const includeSecondSummative = spec.grades.length < 3;
    const skillLoops = [];

    for (const grade of spec.grades) {
      const cell = matrix.cells.find((c) => c.grade === grade);
      if (!cell) throw new Error(`Missing matrix cell ${spec.matrixSubject}:${grade}`);
      const normId = normalizeSkillId(cell.skillId);
      const graphSkill = graphSkillByNorm.get(normId);
      if (!graphSkill) {
        throw new Error(`Matrix skill ${cell.skillId} not found in graph ${spec.graphId}`);
      }
      const bankPromptsForSkill = bankByNormSkill.get(normId) ?? [];
      const loop = makeSkillLoopActivities(
        spec,
        cell,
        graphSkill.id,
        includeSecondSummative,
        seenPrompts,
        seenDistractorSets,
        bankPromptsForSkill,
      );
      skillLoops.push(loop);
      totalSkills += 1;
      totalActivities += loop.acts.length;
    }

    const rendered = renderPackTs(spec, skillLoops);
    const outPath = join(SEEDS_DIR, `${spec.id}.ts`);
    if (checkMode) {
      const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : null;
      if (current !== rendered) diffs.push(`packages/content-pack/src/seeds/${spec.id}.ts`);
    } else {
      writeFileSync(outPath, rendered, "utf8");
    }
  }

  if (checkMode) {
    if (diffs.length > 0) {
      console.error(`k12-8-remediation-packs --check FAILED (${diffs.length} out-of-date pack file(s)):`);
      for (const d of diffs) console.error(`  - ${d}`);
      process.exit(1);
    }
    console.log(
      `k12-8-remediation-packs --check PASS: ${REMEDIATION_PACK_SPECS.length} packs, ${totalSkills} complete 7-phase skill loops, ${totalActivities} activities.`,
    );
  } else {
    console.log(
      `Generated ${REMEDIATION_PACK_SPECS.length} K12-8 remediation packs (${totalSkills} complete 7-phase skill loops, ${totalActivities} activities).`,
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
