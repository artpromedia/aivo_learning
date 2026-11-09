/**
 * F3 — forecast engine (pure, no DB).
 *
 *   F3-B1  seeded scenario exposes a genuine shortage at the right cell/day;
 *          expired / quarantined / generated-unreviewed items are excluded
 *          with their reason; access modes and accommodations are respected;
 *          an approved replenishment changes the NEXT forecast's assumptions
 *          and shortage without touching `eligible`.
 *   F3-B3  partial coverage when an inventory source is unavailable.
 *   F3-B4  determinism: same input ⇒ same digest; a changed input ⇒ a
 *          different digest.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ENGINE_VERSION,
  computeForecast,
  dailyDemand,
  replenishmentDedupKey,
  shortCells,
  type ContentKind,
  type InventoryItem,
  type InventorySnapshot,
  type ScopeInput,
} from "../src/lib/content-sufficiency/engine.js";

const SKILL = "ccss.math.3.NF.A.1";
const AS_OF = "2026-10-16T00:00:00.000Z";

function scope(overrides: Partial<ScopeInput> = {}): ScopeInput {
  return {
    scopeKey: "district-x-math-g3-en",
    name: "District X — Grade 3 fractions",
    targetSkills: [{ skillId: SKILL, subject: "math", gradeBand: "3" }],
    language: "en",
    responseModes: ["selection"],
    requiredAccommodations: [],
    scenario: {
      learners: 100,
      sessionsPerWeek: 3,
      itemsPerSession: { teaching: 2, practice: 5, independent_check: 1, delayed_transfer_probe: 1 },
      maxExposuresPerItem: 2,
      spacedRepetitionShare: 0.2,
      note: "pilot cohort, declared by the district",
    },
    ...overrides,
  };
}

function items(n: number, kind: ContentKind, overrides: Partial<InventoryItem> = {}): InventoryItem[] {
  return Array.from({ length: n }, (_, i) => ({
    ref: `${kind}-${i}`,
    skillId: SKILL,
    kind,
    language: "en",
    responseModes: ["selection"],
    accommodations: [],
    eligible: true,
    source: "content_packs",
    ...overrides,
  }));
}

function seededSnapshot(): InventorySnapshot {
  return {
    sources: [
      { source: "quarantine_registry", status: "available", asOf: AS_OF, version: null, counted: 2 },
      { source: "item_bank", status: "empty", asOf: AS_OF, version: null, counted: 0 },
      { source: "assessment_bank", status: "available", asOf: AS_OF, version: "baseline-core@v1.0.0", counted: 2000 },
      { source: "content_packs", status: "available", asOf: AS_OF, version: "g3-fractions@1.2.0", counted: 1 },
      { source: "authored_variants", status: "empty", asOf: AS_OF, version: null, counted: 0 },
      { source: "generated_scripts", status: "available", asOf: AS_OF, version: null, counted: 3 },
    ],
    items: [
      // teaching: 1000 eligible → supply 2000 exposures vs 68.57/day ⇒ short on day 30.
      ...items(1000, "teaching"),
      ...items(3, "teaching", { source: "generated_scripts", eligible: false, excludedReason: "unreviewed_generation" }),
      ...items(2, "teaching", { eligible: false, excludedReason: "license_expired" }),
      ...items(1, "teaching", { eligible: false, excludedReason: "quarantined" }),
      // practice: 5000 eligible → supply 10000 vs 171.43/day ⇒ short on day 59.
      ...items(5000, "practice"),
      ...items(4, "practice", { language: "es" }),
      ...items(6, "practice", { responseModes: ["verbal"] }),
      // independent check: 2000 eligible → supply 4000 vs 34.29/day ⇒ never short in 90 days.
      ...items(2000, "independent_check", { source: "assessment_bank" }),
      // held-out probes: 1600 eligible → supply 3200 vs 34.29/day ⇒ never short in 90 days.
      ...items(1600, "delayed_transfer_probe", { source: "assessment_bank" }),
    ],
  };
}

function cell(result: ReturnType<typeof computeForecast>, kind: ContentKind, mode = "selection") {
  const c = result.cells.find((x) => x.kind === kind && x.responseMode === mode && x.skillId === SKILL);
  assert.ok(c, `cell ${kind}/${mode} present`);
  return c;
}

test("F3-B1 seeded scenario: the first genuine shortage lands on the right cell and day", () => {
  const result = computeForecast({ scope: scope(), snapshot: seededSnapshot() });

  assert.equal(result.engineVersion, ENGINE_VERSION);
  assert.equal(result.coverage, "complete");
  assert.equal(result.confidence, "low", "no declared confidence ⇒ low, never computed");
  assert.equal(result.cells.length, 4, "one skill × four kinds × one mode");

  // Demand formula, exactly as the contract states it (SRS-corrected).
  assert.equal(dailyDemand(scope().scenario, "teaching"), (100 * 3 * 2 * 0.8) / 7);
  const teaching = cell(result, "teaching");
  assert.equal(teaching.eligible, 1000);
  assert.equal(teaching.pendingSupply, 0);
  assert.equal(teaching.demand30, Math.ceil((100 * 3 * 2 * 0.8 * 30) / 7)); // 2058
  assert.equal(teaching.sufficient30, false);
  assert.equal(teaching.sufficient60, false);
  assert.equal(teaching.sufficient90, false);
  assert.equal(teaching.firstInsufficientDay, 30);
  assert.equal(teaching.shortfall, Math.ceil((teaching.demand90 - 2000) / 2));

  const practice = cell(result, "practice");
  assert.equal(practice.eligible, 5000);
  assert.equal(practice.sufficient30, true);
  assert.equal(practice.sufficient60, false);
  assert.equal(practice.firstInsufficientDay, 59);

  const check = cell(result, "independent_check");
  assert.equal(check.eligible, 2000);
  assert.equal(check.sufficient90, true);
  assert.equal(check.firstInsufficientDay, null);
  assert.equal(check.shortfall, 0);

  const probe = cell(result, "delayed_transfer_probe");
  assert.equal(probe.eligible, 1600);
  assert.equal(probe.firstInsufficientDay, null);

  assert.deepEqual(result.firstShortage, {
    skillId: SKILL,
    kind: "teaching",
    language: "en",
    responseMode: "selection",
    day: 30,
    planningWindowDays: 30,
    shortfall: teaching.shortfall,
  });
  assert.deepEqual(
    shortCells(result.cells).map((c) => c.kind),
    ["teaching", "practice"],
  );
  assert.equal(replenishmentDedupKey("scope-1", teaching), `scope-1:${SKILL}:teaching:en:selection`);

  // Declared scenario is recorded verbatim; nothing probabilistic is invented.
  const declared = result.assumptions.find((a) => a.kind === "declared_scenario");
  assert.ok(declared);
  assert.equal(declared.learners, 100);
  assert.equal(declared.note, "pilot cohort, declared by the district");
  assert.ok(result.assumptions.some((a) => a.kind === "confidence_default"));
  assert.ok(result.assumptions.some((a) => a.kind === "spaced_repetition_declared"));
  assert.equal(result.unknowns.length, 0);
});

test("F3-B1 exclusions: expired, quarantined and generated-unreviewed items are listed, never counted", () => {
  const result = computeForecast({ scope: scope(), snapshot: seededSnapshot() });
  const teaching = cell(result, "teaching");
  assert.deepEqual(teaching.excluded, [
    { reason: "license_expired", count: 2 },
    { reason: "quarantined", count: 1 },
    { reason: "unreviewed_generation", count: 3 },
  ]);
  assert.equal(teaching.eligible, 1000, "excluded items never reach the count");

  // Risks on the short cells only.
  const kinds = (k: string) => result.risks.filter((r) => r.kind === k).map((r) => r.kind_cell);
  assert.deepEqual(kinds("accidental_repetition"), ["teaching", "practice"]);
  assert.deepEqual(kinds("unqualified_generator"), ["teaching"], "unreviewed generated items exist for the short teaching cell");
  assert.deepEqual(kinds("held_out_leakage"), ["practice"], "probes would be consumed as practice when practice is short");
  const leak = result.risks.find((r) => r.kind === "held_out_leakage");
  assert.equal(leak?.count, 1600);
});

test("F3-B1 access modes and accommodations: incompatible items are excluded per cell", () => {
  const result = computeForecast({ scope: scope(), snapshot: seededSnapshot() });
  const practice = cell(result, "practice");
  assert.deepEqual(practice.excluded, [
    { reason: "language_mismatch", count: 4 },
    { reason: "response_mode_unsupported", count: 6 },
  ]);

  // A scope that requires a response mode the items lack ⇒ nothing eligible in that cell.
  const verbal = computeForecast({ scope: scope({ responseModes: ["verbal"] }), snapshot: seededSnapshot() });
  const verbalPractice = cell(verbal, "practice", "verbal");
  assert.equal(verbalPractice.eligible, 6, "only the six verbal items qualify");
  assert.equal(verbalPractice.excluded.find((e) => e.reason === "response_mode_unsupported")?.count, 5000);

  // Two modes ⇒ two cells per kind, each counted on its own.
  const both = computeForecast({ scope: scope({ responseModes: ["selection", "verbal"] }), snapshot: seededSnapshot() });
  assert.equal(both.cells.length, 8);
  assert.equal(cell(both, "practice", "selection").eligible, 5000);
  assert.equal(cell(both, "practice", "verbal").eligible, 6);

  // Required accommodation: an item not qualified for it is not eligible.
  const snap = seededSnapshot();
  snap.items.push(...items(10, "independent_check", { accommodations: ["captions", "reduced_choices"] }));
  const acc = computeForecast({ scope: scope({ requiredAccommodations: ["captions"] }), snapshot: snap });
  const check = cell(acc, "independent_check");
  assert.equal(check.eligible, 10);
  assert.equal(check.excluded.find((e) => e.reason === "accommodation_unqualified")?.count, 2000);

  // "any"-mode items serve every requested mode; an "any" scope accepts every item.
  const anyItems: InventorySnapshot = { sources: [], items: items(3, "teaching", { responseModes: ["any"] }) };
  assert.equal(cell(computeForecast({ scope: scope({ responseModes: ["aac_symbol"] }), snapshot: anyItems }), "teaching", "aac_symbol").eligible, 3);
  // (the four Spanish items stay a language mismatch: 5000 selection + 6 verbal)
  assert.equal(cell(computeForecast({ scope: scope({ responseModes: [] }), snapshot: seededSnapshot() }), "practice", "any").eligible, 5006);
});

test("F3-B1 approved replenishment feeds the next forecast as an assumption, not as inventory", () => {
  const before = computeForecast({ scope: scope(), snapshot: seededSnapshot() });
  const after = computeForecast({
    scope: scope(),
    snapshot: seededSnapshot(),
    pendingReplenishments: [
      {
        taskId: "task-1",
        skillId: SKILL,
        kind: "teaching",
        language: "en",
        responseMode: "selection",
        approvedSupply: 100,
        confidence: 0.8,
      },
    ],
  });
  const teachingBefore = cell(before, "teaching");
  const teachingAfter = cell(after, "teaching");
  assert.equal(teachingAfter.eligible, teachingBefore.eligible, "eligible never includes promised supply");
  assert.equal(teachingAfter.pendingSupply, 100);
  assert.equal(teachingBefore.firstInsufficientDay, 30);
  assert.equal(teachingAfter.firstInsufficientDay, 33, "(1000 + 100) × 2 exposures last 32 days");
  assert.ok(teachingAfter.shortfall < teachingBefore.shortfall);
  assert.equal(after.firstShortage?.day, 33);

  const assumption = after.assumptions.find((a) => a.kind === "approved_replenishment_pending");
  assert.ok(assumption, "the approval is a declared assumption");
  assert.equal(assumption.taskId, "task-1");
  assert.equal(assumption.approvedSupply, 100);
  assert.equal(assumption.confidence, 0.8);
  assert.ok(!before.assumptions.some((a) => a.kind === "approved_replenishment_pending"));

  // A fully covering approval removes the shortage from that cell.
  const covered = computeForecast({
    scope: scope(),
    snapshot: seededSnapshot(),
    pendingReplenishments: [
      { taskId: "task-2", skillId: SKILL, kind: "teaching", language: "en", responseMode: "selection", approvedSupply: 5000, confidence: null },
    ],
  });
  assert.equal(cell(covered, "teaching").firstInsufficientDay, null);
  assert.equal(covered.firstShortage?.kind, "practice");
});

test("F3-B3 partial coverage: an unavailable source is reported, never counted as zero", () => {
  const snap = seededSnapshot();
  snap.sources[1] = { source: "item_bank", status: "unavailable", asOf: AS_OF, version: null, reason: "package_not_linked" };
  const result = computeForecast({ scope: scope(), snapshot: snap });
  assert.equal(result.coverage, "partial");
  const unknown = result.unknowns.find((u) => u.kind === "inventory_source_unavailable");
  assert.ok(unknown);
  assert.equal(unknown.source, "item_bank");
  assert.equal(unknown.reason, "package_not_linked");
  assert.deepEqual(
    result.inventorySources.map((s) => s.status),
    ["available", "unavailable", "available", "available", "empty", "available"],
  );

  // A declared prerequisite band with no resolved skills is an unknown, not a guess.
  const prereq = computeForecast({ scope: scope({ prerequisiteBand: "2", prerequisiteSkillIds: [] }), snapshot: snap });
  assert.ok(prereq.unknowns.some((u) => u.kind === "prerequisite_band_unresolved"));
  assert.equal(prereq.cells.length, 4);
  const resolved = computeForecast({ scope: scope({ prerequisiteBand: "2", prerequisiteSkillIds: ["ccss.math.2.NF.A.0"] }), snapshot: snap });
  assert.equal(resolved.cells.length, 8, "prerequisite skills get their own cells");
  assert.ok(!resolved.unknowns.some((u) => u.kind === "prerequisite_band_unresolved"));
});

test("F3-B4 determinism: the same input yields the same digest; any change yields another", () => {
  const a = computeForecast({ scope: scope(), snapshot: seededSnapshot() });
  const b = computeForecast({ scope: scope(), snapshot: seededSnapshot() });
  assert.equal(a.digest, b.digest);
  assert.match(a.digest, /^sha256:[0-9a-f]{64}$/);
  assert.deepEqual(a.cells, b.cells);

  // Shuffled item order ⇒ same cells ⇒ same digest.
  const shuffled = seededSnapshot();
  shuffled.items.reverse();
  assert.equal(computeForecast({ scope: scope(), snapshot: shuffled }).digest, a.digest);

  // Re-reading the same inventory later (new asOf) is the same forecast.
  const later = seededSnapshot();
  later.sources = later.sources.map((s) => ({ ...s, asOf: "2026-10-17T00:00:00.000Z" }));
  assert.equal(computeForecast({ scope: scope(), snapshot: later }).digest, a.digest);

  // One more eligible item ⇒ a different digest.
  const changed = seededSnapshot();
  changed.items.push(...items(1, "teaching"));
  assert.notEqual(computeForecast({ scope: scope(), snapshot: changed }).digest, a.digest);

  // A source that becomes unavailable ⇒ a different digest.
  const partial = seededSnapshot();
  partial.sources[2] = { ...partial.sources[2], status: "unavailable", reason: "table_missing" };
  assert.notEqual(computeForecast({ scope: scope(), snapshot: partial }).digest, a.digest);
});

test("declared confidence is reported as declared; zero demand never flags a shortage", () => {
  const declared = computeForecast({
    scope: scope({ scenario: { ...scope().scenario, confidence: "medium" } }),
    snapshot: seededSnapshot(),
  });
  assert.equal(declared.confidence, "medium");
  assert.ok(!declared.assumptions.some((a) => a.kind === "confidence_default"));

  const idle = computeForecast({
    scope: scope({ scenario: { ...scope().scenario, learners: 0 } }),
    snapshot: { sources: [], items: [] },
  });
  assert.equal(idle.firstShortage, null);
  assert.ok(idle.cells.every((c) => c.sufficient90 && c.firstInsufficientDay === null && c.demand90 === 0));
  assert.equal(idle.risks.length, 0);
});
