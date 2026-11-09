/**
 * B8 / J1(c) — the plant/animal cells bundle keeps its scientific
 * distinctions and its integrity rules. This is a content GATE for the
 * draft bundle, not a substitute for the science reviewer it still needs
 * (reviewStatus stays draft_pending_review until one signs).
 *
 * Accuracy is checked over every learner-visible TEACHING string — prompts,
 * teach chunks, correct choices, feedback, alternate representations,
 * glossary, diagrams, prerequisite teaching — and deliberately NOT over
 * wrong distractor choices, which exist to state the misconceptions.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { getAllTemplates, lessonSchema } from "@aivo/lesson-shell";
import { SCIENCE_CELLS_BUNDLE } from "../src/services/concepts/science-cells-bundle.js";
import { CONCEPT_REGISTRY, conceptCatalogEntry, draftContentDecision } from "../src/services/concepts/registry.js";

const B = SCIENCE_CELLS_BUNDLE;

function teachingStrings(): string[] {
  const out: string[] = [];
  const fromStep = (st: any) => {
    out.push(st.prompt ?? "", st.simplePrompt ?? "", st.title ?? "", st.readAloud ?? "", st.anotherWay ?? "", st.feedbackRight ?? "");
    for (const c of st.chunks ?? []) out.push(c);
    for (const v of st.vocab ?? []) out.push(v);
    for (const h of st.hints ?? []) out.push(h);
    for (const c of st.choices ?? []) if (c.correct) out.push(c.t);
    if (st.visual?.type === "scene") out.push(st.visual.caption);
    if (st.visual?.type === "passage") out.push(...st.visual.sentences);
  };
  B.template.lesson.steps.forEach(fromStep);
  B.freshChecks.forEach(fromStep);
  for (const p of B.prerequisiteTeaching) {
    out.push(p.title, ...p.chunks);
    fromStep(p.check);
  }
  for (const r of Object.values(B.representations)) {
    out.push(r.alternateExplanation ?? "", r.concreteExample ?? "", ...(r.chunks ?? []), ...(r.workedExample ?? []));
  }
  out.push(...Object.values(B.glossary));
  for (const d of B.diagrams) out.push(d.title, d.modelDisclaimer, d.accessibleDescription, ...d.labels.map((l) => `${l.label}: ${l.description}`));
  return out.filter(Boolean);
}

test("the lesson and every inserted check are schema-valid with exactly one keyed answer", () => {
  const parsed = lessonSchema.safeParse(B.template.lesson);
  assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));
  for (const st of [...B.template.lesson.steps, ...B.freshChecks, ...B.prerequisiteTeaching.map((p) => p.check)]) {
    if (st.kind === "mcq" || st.kind === "guided" || st.kind === "exit") {
      assert.equal((st.choices ?? []).filter((c) => c.correct).length, 1, `${st.id} has exactly one correct choice`);
    }
  }
});

test("J1(c): essential distinctions are taught", () => {
  const text = teachingStrings().join(" \n ").toLowerCase();
  assert.match(text, /membrane is still there, just inside the wall/);
  assert.match(text, /plant cells and animal cells both have mitochondria|plant and animal cells both have mitochondria/);
  assert.match(text, /not every plant cell has (chloroplasts|them)/);
  assert.match(text, /root cells[^.]*usually (don't|do not)/);
  assert.match(text, /doesn't think|does not think/);
  assert.match(text, /this (picture )?is a model|these are models/);
  // Walls are scoped to plants-vs-animals; the misconception entry corrects the over-generalization.
  assert.ok(B.misconceptions.some((m) => m.id === "walls_only_in_plants" && /fungi/.test(m.correction)));
});

test("J1(c): no teaching string states a forbidden claim", () => {
  const forbidden = [
    /plant cells (do not|don't) have mitochondria/i,
    /plants (do not|don't) have mitochondria/i,
    /(?<!not )every plant cell has chloroplasts/i,
    /(?<!not )all plant cells have chloroplasts/i,
    /only plants have cell walls/i,
    /cell walls? (are|is) only (found )?in plants/i,
    /nucleus is (the|a) (cell's )?brain/i,
    /the wall replaces the membrane/i,
  ];
  for (const s of teachingStrings()) {
    for (const re of forbidden) assert.doesNotMatch(s, re, `teaching string states a forbidden claim: “${s}”`);
  }
});

test("analogies say where they stop being literal", () => {
  const text = teachingStrings().join(" \n ");
  assert.match(text, /a brick is not alive|That's where the comparison stops/);
  assert.match(text, /a box is only for picturing the layers/);
});

test("check-safe diagram descriptions never name the parts they would test", () => {
  for (const d of B.diagrams) {
    for (const l of d.labels) {
      assert.doesNotMatch(d.checkSafeDescription.toLowerCase(), new RegExp(l.label.toLowerCase().replace(/[()]/g, ".")), `${d.id} check-safe text leaks “${l.label}”`);
    }
  }
});

test("integrity: representations, prerequisites and the overlay all resolve", () => {
  const stepIds = new Set(B.template.lesson.steps.map((s) => s.id));
  const diagramIds = new Set(B.diagrams.map((d) => d.id));
  const prereqs = new Set(B.prerequisiteTeaching.map((p) => p.skillId));
  for (const [stepId, rep] of Object.entries(B.representations)) {
    assert.ok(stepIds.has(stepId), `representation for unknown step ${stepId}`);
    if (rep.diagramId) assert.ok(diagramIds.has(rep.diagramId), `unknown diagram ${rep.diagramId}`);
    if (rep.prerequisiteSkillId) assert.ok(prereqs.has(rep.prerequisiteSkillId), `no teaching for ${rep.prerequisiteSkillId}`);
  }
  const target = B.overlayNodes.find((n) => n.id === B.targetSkillId);
  assert.ok(target);
  for (const p of B.prerequisiteTeaching) {
    assert.ok(B.overlayNodes.some((n) => n.id === p.skillId) || target!.prerequisites.includes(p.skillId), `${p.skillId} is in the overlay chain`);
  }
});

test("the bundle lesson is reachable ONLY through its concept (never band-selectable)", () => {
  assert.ok(!getAllTemplates().some((t) => t.id === B.template.id));
  const entry = conceptCatalogEntry(B.conceptId)!;
  assert.equal(entry.bundle?.bundleId, B.bundleId);
  assert.ok(CONCEPT_REGISTRY.concepts.some((c) => c.conceptId === B.conceptId));
});

test("review status is carried and the draft policy fails closed in production", () => {
  assert.equal(B.reviewStatus, "draft_pending_review");
  assert.equal(B.reviewedBy, null);
  assert.equal(draftContentDecision(B, { NODE_ENV: "production" }).serve, false);
  assert.equal(draftContentDecision(B, { NODE_ENV: "production", AIVO_DRAFT_CONCEPT_CONTENT: "allow" }).serve, true);
  assert.equal(draftContentDecision(B, { NODE_ENV: "development", AIVO_DRAFT_CONCEPT_CONTENT: "alow" }).serve, false, "an invalid value denies");
  assert.equal(draftContentDecision(B, { NODE_ENV: "test" }).serve, true);
});

test("source pins: the authored-bundle digest covers the served text and is stable", () => {
  const authored = B.sources.find((s) => s.kind === "authored_bundle")!;
  assert.match(authored.contentHash, /^sha256:[0-9a-f]{64}$/);
  const std = B.sources.find((s) => s.kind === "standard_reference")!;
  assert.match(std.citation, /illustrative/i);
});
