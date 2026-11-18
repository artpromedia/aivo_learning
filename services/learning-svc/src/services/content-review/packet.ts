/**
 * Renders the educator review packet from the registry, so the packet's
 * versions and digests are exactly what the server will accept. Reviewers
 * read the content in plain language (never JSON); the operator copies the
 * pre-filled recording payload after the reviewer signs.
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
    "3. Each item lists the reviewer qualifications it needs. One person can cover more than one item, but each listed group needs at least one approving reviewer with that qualification.",
    "4. Mark **Approve** or **Changes requested** (changes requested needs a note), then sign and date.",
    "5. Return the signed packet to the AIVO platform operator, who records each decision in the product. Recording it is what makes the item reviewed — nothing is applied until then, and an AI system can never record a review.",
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
        "| Reviewer name | |",
        "| Reviewer id (work email or SSO id) | |",
        "| Qualification (one of the codes above) | |",
        "| Qualification detail (e.g. subject, grade band, licence/registration) | |",
        "| Decision | ☐ Approve ☐ Changes requested |",
        "| Notes (required for changes requested) | |",
        "| Date | |",
        "| Signature | |",
        "",
      );
    }
    lines.push(
      "<details><summary>Operator: recording payload (POST /api/learning/content-reviews, platform admin)</summary>",
      "",
      "```json",
      JSON.stringify(
        {
          clientRequestId: `review-${item.key}-v${item.version}-<reviewer>`,
          contentKind: item.kind,
          contentKey: item.key,
          contentVersion: item.version,
          contentDigest: item.digest,
          reviewer: { id: "<reviewer email or SSO id>", name: "<name>", qualification: `<${item.requiredGroups.flatMap((g) => g.anyOf).filter((q, i, a) => a.indexOf(q) === i).join(" | ")}>`, qualificationDetail: "<subject, grade band, licence>" },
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
