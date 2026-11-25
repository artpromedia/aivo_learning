/**
 * Renders the educator review packet from the registry, so the packet's
 * versions and digests are exactly what the server will accept. Reviewers
 * read the content in plain language (never JSON) and record their own
 * decision with the pre-filled payload, signed in as themselves (0451).
 */
import { QUALIFICATION_LABELS, REVIEWER_QUALIFICATIONS, type ReviewableItem } from "./registry.js";

const KIND_LABELS: Record<ReviewableItem["kind"], string> = {
  project_template: "Project template",
  project_rubric: "Project rubric",
  co_learning_followup: "Co-learning follow-up activity (for parents)",
  co_learning_cue_set: "Co-learning coaching cues (for parents)",
  explanation_extension: "Expanded-explanation material (narrated to learners)",
  cross_domain_relation: "Cross-domain relation (between two subjects)",
  cross_domain_no_bridge: "No-valid-bridge decision (one skill)",
  studio_practice_wrapper: "Studio practice lessons: shared lesson frame (shown to learners)",
  studio_practice_lessons: "Studio practice lessons: one tutor's lesson list (shown to learners)",
  scored_lesson_forms: "Scored lesson: the lesson and every form it is assessed with (shown to learners; scored once approved)",
  concept_bundle: "Concept instruction bundle (target lesson + prerequisite bridge)",
  objective_teaching_pack: "Objective teaching pack (worked example, check, post-help & delayed forms)",
};

const STEP_KIND_LABELS: Record<string, string> = {
  teach: "Teaching step",
  mcq: "Multiple-choice question",
  guided: "Guided question",
  exit: "End-of-lesson check",
  order: "Put-in-order task",
  speak: "Speaking task",
  manipulate: "Hands-on / move-the-pieces task",
  reflect: "Reflection",
};

const METHOD_LABELS: Record<string, string> = {
  writing: "writing",
  drawing: "drawing",
  diagram: "diagram",
  audio: "audio recording",
  photo_of_physical_work: "photo of physical work",
  selection: "choosing from options",
  aac: "AAC symbols",
  scribed: "an adult writes the learner's own words",
};

function esc(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function renderContent(item: ReviewableItem): string[] {
  const c = item.content as any;
  const out: string[] = [];
  switch (item.kind) {
    case "project_template": {
      out.push(`**Driving question:** ${c.drivingQuestion}`, "");
      out.push(`**Subjects:** ${c.subjectKeys.length ? c.subjectKeys.join(", ") : "none (objectives come only from the learner's own assignments)"}`, "");
      if (c.objectiveRefs.length) {
        out.push("**Objectives:**", "");
        for (const o of c.objectiveRefs) out.push(`- ${o.label} (\`${o.ref}\`) — ${o.applicability === "illustrative" ? "an *example* public standard, never shown as the learner's school standard" : "the concept the project teaches"}`);
        out.push("");
      }
      out.push("**Milestones:**", "", "| # | Milestone | Estimated time |", "|---|---|---|");
      c.milestones.forEach((m: any, i: number) => out.push(`| ${i + 1} | ${esc(m.title)} | ${m.estimatedMinutes ? `${m.estimatedMinutes} min` : "not estimated"} |`));
      out.push("", `**Ways the learner can respond:** ${c.responseMethods.map((m: string) => METHOD_LABELS[m] ?? m).join(", ")}`, "");
      out.push(`**Rubrics used:** ${c.rubricKeys.join(", ")}`, "");
      out.push(`**Note shown to the adult:** "${c.adultNote}"`, "");
      break;
    }
    case "project_rubric": {
      for (const cr of c.criteria) {
        out.push(`**Criterion: ${cr.label}** — subject: ${cr.subjectKey ?? "none"}; objective: ${cr.objectiveRef ? `\`${cr.objectiveRef}\`` : "none (feedback only — never learning evidence)"}`, "");
        out.push("| Level | Description |", "|---|---|");
        for (const [level, text] of Object.entries(cr.levels as Record<string, string>)) out.push(`| ${level.replace("_", " ")} | ${esc(text)} |`);
        out.push("");
      }
      break;
    }
    case "co_learning_followup": {
      out.push(`**Ages:** ${c.ageBand.min}–${c.ageBand.max} · **Time:** about ${c.minutes} minutes · **Subject family:** ${c.subjectFamily}`, "");
      out.push(`**Materials:** ${c.materials.length ? c.materials.join("; ") : "none needed"}`, "", "**Steps (shown to the parent or caregiver):**", "");
      c.steps.forEach((step: string, i: number) => out.push(`${i + 1}. ${step}`));
      out.push("");
      break;
    }
    case "co_learning_cue_set": {
      out.push("| Kind of lesson step | Cue shown to the adult |", "|---|---|");
      for (const [kind, cue] of Object.entries(c.cuesByStepKind as Record<string, string>)) out.push(`| ${STEP_KIND_LABELS[kind] ?? kind} | ${esc(cue)} |`);
      out.push(`| Any other step (default) | ${esc(c.defaultCue)} |`, "");
      break;
    }
    case "explanation_extension": {
      out.push(`**Lesson:** \`${c.templateId}\` (version ${c.lessonVersion})`, "");
      if (c.connections.length) out.push("**Real-world connections:**", "", ...c.connections.map((t: string) => `- ${t}`), "");
      for (const idea of c.ideas) {
        out.push(`**Idea: ${idea.title}**`, "", ...idea.chunks.map((t: string) => `- ${t}`), "");
      }
      c.workedExamples.forEach((ex: any, i: number) => {
        out.push(`**Worked example ${i + 1}:** ${ex.prompt}`, "", ...ex.steps.map((t: string, n: number) => `${n + 1}. ${t}`), "", `Answer said aloud: "${ex.answer}"${ex.check ? ` — then: "${ex.check}"` : ""}`, "");
      });
      out.push("**Misconceptions contrasted:**", "", "| Mix-up | Correction |", "|---|---|");
      for (const m of c.misconceptions) out.push(`| ${esc(m.mistake)} | ${esc(m.correction)} |`);
      out.push("");
      break;
    }
    case "cross_domain_relation": {
      out.push(`**Kind:** ${String(c.kind).replace(/_/g, " ")} · **From:** \`${c.source.skillId}\` (${c.source.subject}) **to:** \`${c.target.skillId}\` (${c.target.subject})`, "");
      out.push(`**Why these skills connect:** ${c.rationale}`, "");
      out.push(`**When it applies:** ${c.applicability.triggerEvidence} (source evidence needed: at least ${c.applicability.sourceRequirement.minIndependentCorrect} independent correct answers within ${c.applicability.sourceRequirement.maxAgeDays} days)`, "");
      if (c.applicability.exclusions.length) out.push("**Never applies when:**", "", ...c.applicability.exclusions.map((t: string) => `- ${t}`), "");
      out.push(`**What may change in the target lesson:** ${c.permittedChange}`, "");
      out.push(`**Supports it may use:** ${c.supports.length ? c.supports.join(", ") : "none"}`, "");
      out.push(`**Fresh target check:** ${c.targetCheck.description}`, "", `**How that check is scored:** ${c.targetCheck.scoring}`, "");
      out.push(`**Must never be inferred:** ${c.forbiddenInference}`, "");
      out.push(`**Credit across subjects:** none (fixed). **Can block the target lesson:** ${c.blocking ? "only as advice to the target's own prerequisite rules" : "no"}`, "");
      if (c.bridge) {
        out.push(`**Bridge shown to the learner — "${c.bridge.title}":** "${c.bridge.learnerCue}"`, "", ...c.bridge.modelChunks.map((t: string, n: number) => `${n + 1}. ${t}`), "");
        if (c.bridge.tool) out.push(...bridgeToolLines(c.bridge.tool));
      } else out.push("**Bridge shown to the learner:** none authored yet — this relation will NOT be served until bridge wording is written and reviewed.", "");
      out.push(`**Origin:** ${c.provenance.origin.replace(/_/g, " ")} (${c.provenance.reference})`, "");
      break;
    }
    case "studio_practice_wrapper": {
      out.push("`{tutor}`, `{title}` and `{description}` are filled from each lesson.", "");
      out.push(`**Lesson card.** Title: "${c.lesson.title}" · Goal: "${c.lesson.objective}" · Why: "${c.lesson.why}" · By the end: "${c.lesson.byEnd}" · Next: "${c.lesson.nextUp}"`, "");
      c.steps.forEach((step: any, i: number) => {
        if (!step.prompt && !step.chunks && !step.choices) return;
        out.push(`**Step ${i + 1} (${step.stage}).**${step.title ? ` ${step.title}.` : ""} ${step.prompt ? `"${step.prompt}"` : ""}`.trim(), "");
        if (step.chunks) out.push(...step.chunks.map((t: string) => `- ${t}`), "");
        if (step.choices) out.push(`Choices: ${step.choices.map((t: string) => `"${t}"`).join(" · ")}`, "");
        if (step.feedbackRight) out.push(`After any choice: "${step.feedbackRight}"`, "");
        if (step.why) out.push(`"Why this step" note: "${step.why}"`, "");
      });
      break;
    }
    case "studio_practice_lessons": {
      out.push(`**Tutor:** ${c.tutorName} · **Subject:** ${c.subject} · **Lessons:** ${c.lessons.length}`, "");
      out.push("| Title | Description | Skill | Grade band | Studio |", "|---|---|---|---|---|");
      for (const l of c.lessons) out.push(`| ${esc(l.title)} | ${esc(l.description)} | \`${l.skillId}\` | ${l.gradeBand} | ${String(l.studio).replace(/_/g, " ")} |`);
      out.push("");
      // A pinned studio: the reviewer reads the example the learner is shown.
      for (const l of c.lessons.filter((lesson: any) => lesson.pinnedStudio)) {
        const model = l.pinnedStudio.segment?.model ?? {};
        out.push(`**Pinned studio for "${l.title}"** (${String(l.studio).replace(/_/g, " ")}, values from ${l.pinnedStudio.source}): \`${JSON.stringify(l.pinnedStudio.spec)}\``, "");
        for (const b of model.beats ?? []) out.push(`- "${b.caption}"${b.why ? ` (why: "${b.why}")` : ""}`);
        if (model.guided) out.push(`- Guided try: "${model.guided.prompt}" · Choices: ${(model.guided.choices ?? []).map((choice: any) => `"${choice.label}"`).join(" · ")}`);
        out.push("");
      }
      break;
    }
    case "scored_lesson_forms": {
      out.push(...scoredLessonLines(c));
      break;
    }
    case "cross_domain_no_bridge": {
      out.push(`**Skill:** ${c.label} (\`${c.skillId}\`, ${c.subject}, grade band ${c.gradeBand})`, "");
      out.push(`**Relations currently naming this skill:** ${c.relationsNamingSkill.length ? c.relationsNamingSkill.join(", ") : "none"}`, "");
      out.push("**Decision being recorded:** no valid cross-domain bridge exists for this skill in the current relation catalogue.", "");
      break;
    }
    case "concept_bundle": {
      out.push(`**Concept:** \`${c.conceptId}\` · **Subject:** ${c.subjectKey} · **Target skill:** \`${c.targetSkillId}\``, "");
      out.push(`**Target lesson:** "${c.template.lesson.title}" — ${c.template.lesson.objective}`, "");
      for (const s of c.template.lesson.steps ?? []) {
        if (!s.prompt) continue;
        out.push(`- [${s.stage}/${s.kind}] ${s.prompt}`);
      }
      out.push("");
      const prereqEntries = Object.entries(c.prerequisiteTemplates ?? {}) as Array<[string, any]>;
      if (prereqEntries.length) {
        out.push("**Prerequisite bridge lessons:**", "");
        for (const [skillId, tpl] of prereqEntries) {
          out.push(`- \`${skillId}\` — "${tpl.lesson.title}": ${tpl.lesson.objective}`);
        }
        out.push("");
      }
      out.push(`**Fresh post-help checks:** ${(c.freshChecks ?? []).length} · **Delayed review forms:** ${(c.delayedReviewForms ?? []).length}`, "");
      break;
    }
    case "objective_teaching_pack": {
      out.push(`**Skill:** \`${c.skillId}\` (\`${c.standardCode}\`) · **Tutor:** ${c.tutorSlug} · **Subject:** ${c.subjectKey} · **Grade band:** ${c.gradeBand}${c.expectedStudioKind ? ` · **Studio:** \`${c.expectedStudioKind}\`` : ""}`, "");
      out.push(`**Lesson:** "${c.template.lesson.title}" — ${c.template.lesson.objective}`, "");
      for (const s of c.template.lesson.steps ?? []) {
        if (!s.prompt) continue;
        out.push(`- [${s.stage}/${s.kind}] ${s.prompt}`);
      }
      out.push("");
      out.push(`**Fresh post-help forms:** ${(c.freshChecks ?? []).map((f: any) => `"${esc(f.prompt)}"`).join(" | ")}`, "");
      out.push(`**Equivalent delayed-review forms:** ${(c.delayedReviewForms ?? []).map((f: any) => `"${esc(f.prompt)}"`).join(" | ")}`, "");
      break;
    }
  }
  return out;
}

export function renderReviewPacketMarkdown(items: readonly ReviewableItem[]): string {
  const lines: string[] = [];
  lines.push(
    "# AIVO instructional content — review packet",
    "",
    "<!-- GENERATED by `pnpm --filter @aivo/learning-svc content-review:packet` from services/learning-svc/src/services/content-review/registry.ts. Do not edit by hand: regenerate after any content change (CI check: `content-review:packet --check`). -->",
    "",
    "**For:** qualified educators reviewing new AIVO learning content before it can be presented as reviewed.",
    "",
    `**Items:** ${items.length} · **Content fingerprints:** each item below carries a fingerprint (sha256 digest) of its exact wording. Your approval applies to that wording only; if the content is edited later, it returns to draft and needs a new review.`,
    "",
    "## How this works",
    "",
    "1. Read each item in the context described under *Where it is used*.",
    "2. Work through its checklist.",
    "3. Each item lists the reviewer qualifications it needs. One person can cover more than one item, but each listed group needs its own approving reviewer with that qualification: one person never gives two approvals for the same item, even if they hold both qualifications.",
    "4. Mark **Approve** or **Changes requested** (changes requested needs a note), then sign and date.",
    "5. Record each decision yourself in the product, signed in with your own account (an AIVO platform admin first registers that account as a reviewer, with your qualifications). Recording it is what makes the item reviewed — nothing is applied until then. Nobody can record a decision for you, and an AI system can never record a review.",
    "",
    "Until every listed group has approved an item, the product keeps showing it as **draft**: project work assessed with a draft rubric can never count as learning evidence, and parents see draft activities labelled as suggestions.",
    "",
    "## Reviewer qualifications",
    "",
    ...REVIEWER_QUALIFICATIONS.map((q) => `- \`${q}\` — ${QUALIFICATION_LABELS[q]}`),
    "",
    "## Contents",
    "",
    ...items.map((i, idx) => `${idx + 1}. ${KIND_LABELS[i.kind]}: **${i.title}** (\`${i.key}\` v${i.version})`),
    "",
  );
  items.forEach((item, idx) => {
    lines.push("---", "", `## ${idx + 1}. ${KIND_LABELS[item.kind]}: ${item.title}`, "");
    lines.push(`\`${item.kind}\` · key \`${item.key}\` · version ${item.version} · fingerprint \`${item.digest}\``, "");
    lines.push(`**Where it is used:** ${item.intendedUse}`, "");
    lines.push("### Content", "", ...renderContent(item));
    lines.push("### Checklist", "", ...item.checklist.map((c) => `- [ ] ${c}`), "");
    lines.push("### Sign-off", "");
    for (const g of item.requiredGroups) {
      lines.push(
        `**${g.label}** (qualification: ${g.anyOf.map((q) => `\`${q}\``).join(" or ")}) — ${g.why}`,
        "",
        "| Field | Entry |",
        "|---|---|",
        "| Reviewer name (as registered) | |",
        "| Qualification (one of the codes above, held in your registration) | |",
        "| Decision | ☐ Approve ☐ Changes requested |",
        "| Notes (required for changes requested) | |",
        "| Date | |",
        "| Signature | |",
        "",
      );
    }
    lines.push(
      "<details><summary>Recording payload (POST /api/learning/content-reviews, sent by the reviewer's own signed-in account; name and qualification detail come from the reviewer registry)</summary>",
      "",
      "```json",
      JSON.stringify(
        {
          clientRequestId: `review-${item.key}-v${item.version}-<reviewer>`,
          contentKind: item.kind,
          contentKey: item.key,
          contentVersion: item.version,
          contentDigest: item.digest,
          reviewer: { qualification: `<${item.requiredGroups.flatMap((g) => g.anyOf).filter((q, i, a) => a.indexOf(q) === i).join(" | ")}>` },
          decision: "<approved | changes_requested>",
          notes: "<required for changes_requested>",
          reviewedAt: "<YYYY-MM-DD from the signature>",
        },
        null,
        2,
      ),
      "```",
      "",
      "</details>",
      "",
    );
  });
  return lines.join("\n");
}

/** The try-it tool as a reviewer reads it: what the learner sees, and the model answer. */
function bridgeToolLines(tool: any): string[] {
  const out = [`**Try-it tool (${String(tool.kind).replace(/_/g, " ")}, unscored):** "${tool.instruction}"`, ""];
  if (tool.kind === "evidence_highlighter") {
    out.push(`Claim: "${tool.claim}"`, "", ...tool.sentences.map((t: string, i: number) => `${i + 1}. ${t}${tool.supportingIndexes.includes(i) ? " — **supports the claim (model answer)**" : ""}`), "");
  } else if (tool.kind === "given_unknown_sorter") {
    const label: Record<string, string> = { given: "what we know", asked: "what is asked", extra: "not needed" };
    out.push("| Statement | Model answer |", "|---|---|", ...tool.statements.map((st: { text: string; role: string }) => `| ${st.text} | ${label[st.role] ?? st.role} |`), "");
  } else if (tool.kind === "observation_table") {
    out.push(
      `Claim: "${tool.claim}"`,
      "",
      `| ${tool.columns.join(" | ")} | Model answer |`,
      `|${tool.columns.map(() => "---|").join("")}---|`,
      ...tool.rows.map((r: string[], i: number) => `| ${r.join(" | ")} | ${i === tool.supportingRowIndex ? "**backs the claim**" : ""} |`),
      "",
    );
  }
  out.push(`Shown after "Check my thinking": "${tool.explanation}"`, "");
  return out;
}


// ---------------------------------------------------------------------------
// scored-lesson/v1: a scored lesson as its reviewers read it.
// ---------------------------------------------------------------------------

const FORM_ROLE_LABELS: Record<string, string> = {
  guided: "Guided item (worked with the tutor; never evidence)",
  guided_reteach: "Fresh supported item at the end of the reteach (never evidence)",
  practice: "Scored practice (credit, never an independent observation)",
  independent: "INDEPENDENT CHECK (a first-try, unhinted answer is independent evidence)",
  transfer: "Transfer item (same skill, new setting)",
  recheck: "RESERVE: fresh equivalent check for the return after a reteach",
  delayed: "RESERVE: delayed form for a later check of the same skill",
};

/** What a learner sees on a step, in words: the sentence, bars, line or scene. */
function stimulusLines(step: any): string[] {
  const out: string[] = [];
  const v = step.visual;
  if (v?.type === "sentence") {
    const hot = new Set<number>(v.hot ?? []);
    const clue = new Set<number>(v.clue ?? []);
    out.push(`Sentence the learner reads: "${v.words.map((w: string, i: number) => (hot.has(i) ? `**${w}**` : w)).join(" ")}" (bold = the highlighted word)`);
    if (clue.size) out.push(`Clue words lit on a hint or the answer: ${v.words.filter((_: string, i: number) => clue.has(i)).map((w: string) => `"${w}"`).join(", ")}`);
  }
  if (v?.type === "bars") {
    out.push(`Picture: same-size bars: ${v.bars.map((b: any) => `"${b.label}" (${b.fill} of ${b.den} equal parts shaded)`).join("; ")}`);
    if (v.numberline) out.push(`Number line from ${v.numberline.fromLabel} to ${v.numberline.toLabel} with a point marked "${v.numberline.points.map((pt: any) => pt.label).join('", "')}"`);
  }
  if (v?.type === "scene") out.push(`Picture described as: "${v.caption}"`);
  const a = step.scene?.bandActivity;
  if (a?.kind === "fracline") {
    out.push(`Number-line tool: a line from 0 to 1 cut into ${a.denominator} equal parts. The fraction shown to place is ${a.numerator}/${a.displayDenominator ?? a.denominator}. The learner taps a tick and presses Check.`);
  }
  return out;
}

function scoredStepLines(step: any, heading: string): string[] {
  const out: string[] = [`**${heading}**${step.title ? ` ${step.title}.` : ""}`, ""];
  if (step.prompt) out.push(`Directions: "${step.prompt}"`, "");
  if (step.readAloud && step.readAloudScope === "directions_only") out.push(`Read aloud (directions only; the sentence and the choices are never spoken): "${step.readAloud}"`, "");
  else if (step.readAloud) out.push(`Read aloud: "${step.readAloud}"`, "");
  const stimulus = stimulusLines(step);
  if (stimulus.length) out.push(...stimulus.map((l) => `- ${l}`), "");
  if (step.vocab?.length) out.push(`Words explained: ${step.vocab.map((t: string) => `"${t}"`).join(" · ")}`, "");
  if (step.chunks?.length) out.push("What the tutor says, one idea at a time:", "", ...step.chunks.map((t: string, i: number) => `${i + 1}. ${t}`), "");
  if (step.choices?.length) {
    const scored = step.choices.some((ch: any) => ch.correct);
    out.push(scored ? "| Choice | Right answer? | What a wrong pick shows | Reply the learner gets |" : "| Choice (any answer is accepted; nothing is scored) |", scored ? "|---|---|---|---|" : "|---|");
    for (const ch of step.choices) {
      out.push(scored ? `| ${esc(ch.t)} | ${ch.correct ? "**yes**" : "no"} | ${ch.misconception ? `\`${ch.misconception.id}\`` : ""} | ${ch.misconception ? esc(ch.misconception.feedback) : ""} |` : `| ${esc(ch.t)} |`);
    }
    out.push("");
  }
  if (step.scene?.answer?.kind === "count") {
    out.push(`Right answer: tick **${step.scene.answer.target}** (counting hops from 0).`, "");
    if (step.responseMisconceptions?.length) {
      out.push("| Wrong tick | What it shows | Reply the learner gets |", "|---|---|---|");
      for (const m of step.responseMisconceptions) out.push(`| ${m.value} | \`${m.id}\` | ${esc(m.feedback)} |`);
      out.push("");
    }
    if (step.scene.oops) out.push(`Any other wrong tick: "${step.scene.oops}"`, "");
  }
  const hints: string[] = step.hints?.length ? step.hints : step.scene?.nudge ? [step.scene.nudge] : [];
  if (hints.length) out.push(`Hints, in order: ${hints.map((h) => `"${h}"`).join(" → ")}`, "");
  const another = step.anotherWay ?? step.scene?.another;
  if (another) out.push(`Another way to explain it: "${another}"`, "");
  const right = step.feedbackRight ?? step.scene?.win;
  if (right) out.push(`After a right answer: "${right}"`, "");
  if (step.misconceptionReteach) {
    out.push(`If the learner does not get this on the first try, the lesson reteaches (\`${step.misconceptionReteach.misconceptionId}\`) and then asks a fresh item:`, "");
    step.misconceptionReteach.steps.forEach((r: any, i: number) => out.push(...scoredStepLines(r, `Reteach ${i + 1} of ${step.misconceptionReteach.steps.length} (${r.kind === "teach" ? "re-model" : "fresh supported item"}).`).map((l) => (l ? `> ${l}` : ">"))));
    out.push("");
  }
  return out;
}

function scoredLessonLines(c: any): string[] {
  const out: string[] = [];
  out.push(`**Skill:** \`${c.targetSkillId}\` (${c.standardCode}), written for grade ${c.gradeBand} ${c.subject}, language ${c.locale}.`, "");
  out.push(`**Learner's goal:** "${c.goal.learner}"`, "");
  out.push("**What the skill graph says counts as evidence of this skill:**", "", ...c.goal.evidenceStatements.map((t: string, i: number) => `${i}. ${t}`), "");
  out.push(`**How the idea is shown.** Worked model: ${c.representations.model}. Reteach: ${c.representations.reteach}.`, "");
  out.push(`**Lesson card.** Title: "${c.lesson.title}" · Goal: "${c.lesson.objective}" · Why: "${c.lesson.why}" · By the end: "${c.lesson.byEnd}" · Next: "${c.lesson.nextUp}"`, "");
  const formOf = new Map<string, any>(c.forms.map((f: any) => [f.formId, f]));
  let n = 0;
  for (const step of c.lesson.steps) {
    if (step.kind === "welcome") continue;
    n += 1;
    const form = formOf.get(step.id);
    const label = form ? FORM_ROLE_LABELS[form.role] : step.kind === "teach" ? "Worked model" : step.kind === "checkin" ? "Check-in (not scored)" : step.kind === "reflect" ? "Reflection (not scored)" : step.kind;
    out.push(...scoredStepLines(step, `Step ${n} (${step.stage}). ${label}.`));
  }
  out.push("**Reserve forms (never shown during the lesson):**", "");
  for (const step of [...c.reserve.recheck, ...c.reserve.delayed]) out.push(...scoredStepLines(step, `${FORM_ROLE_LABELS[formOf.get(step.id)?.role] ?? "Reserve form"}.`));
  out.push("**Forms and how each is scored:**", "", "| Form | Role | Evidence statement | Item family | What varies | Setting | Scoring rule |", "|---|---|---|---|---|---|---|");
  for (const f of c.forms) {
    out.push(`| \`${f.formId}\` | ${f.role} | ${f.evidenceStatement} | \`${f.family}\` | ${esc(Object.entries(f.parameters).map(([k, v]) => `${k}: ${v}`).join("; "))} | ${esc(f.context)} | ${esc(f.scoring.description)}${f.scoring.acceptableVariants.length ? ` Also accepted: ${esc(f.scoring.acceptableVariants.join("; "))}` : ""} |`);
  }
  out.push("", "The independent check, the reserve recheck and the delayed form are in one item family. Whether the values under \"What varies\" make them equally hard is for the subject reviewer to judge.", "");
  out.push("**Misconceptions and what the lesson does next:**", "", "| Id | What the learner appears to be doing | Next action |", "|---|---|---|");
  for (const m of c.misconceptions) out.push(`| \`${m.id}\` | ${esc(m.description)} | ${esc(m.nextAction)} |`);
  out.push("", "**Aids that leave the response the learner's own:**", "", ...c.aids.preserveIndependence.map((a: any) => `- ${a.aid}. ${a.effect}`), "");
  out.push("**Help that changes the evidence:**", "", ...c.aids.changeEvidence.map((a: any) => `- ${a.aid}. ${a.effect}`), "");
  out.push(`**Ways to answer every scored form:** ${c.responseMethods.supported.join("; ")}.`, "");
  out.push("**Not available, or would change what is measured:**", "", ...c.responseMethods.notSupported.map((r: any) => `- ${r.method}: ${r.reason}`), "");
  if (c.replacesStudioPractice) out.push(`Once approved, this lesson stands in for the unscored practice lesson \`${c.replacesStudioPractice}\` for the same skill.`, "");
  return out;
}
