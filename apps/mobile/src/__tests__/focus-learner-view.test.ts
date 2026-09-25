/**
 * Drift-lock + behavior contract for the mobile mirror of the D8
 * learner-facing Focus vocabulary (src/focusLearnerView.ts) against the
 * CANONICAL apps/web/src/lib/focus/guard.ts.
 *
 * The mirror exists because apps/mobile cannot import the canonical module at
 * runtime (it value-imports @aivo/focus-contract, which has no Metro alias;
 * babel.config.js is toolchain-owned and frozen). This suite imports the
 * canonical TypeScript source by relative path (node strip-types resolves the
 * @aivo/focus-contract import through apps/web/node_modules) and fails the
 * moment any value or behavior diverges. Change the canonical module FIRST,
 * then the mirror.
 *
 * It also pins the scope-truth copy rule: a tab-scope session must never
 * render device-lock language, in any of the eight states.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as mirror from "../focusLearnerView.ts";
import * as canonical from "../../../web/src/lib/focus/guard.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EN = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../web/messages/en.json"), "utf8"),
) as Record<string, unknown>;

function enValue(dotted: string): string {
  let node: unknown = EN;
  for (const part of dotted.split(".")) {
    node = (node as Record<string, unknown> | undefined)?.[part];
  }
  assert.equal(typeof node, "string", `en.json missing string at ${dotted}`);
  return node as string;
}

/* ------------------------------------------------------------------ */
/* Value drift-locks                                                    */
/* ------------------------------------------------------------------ */

test("state, scope, reason and role vocabularies match the canonical module exactly", () => {
  assert.deepEqual([...mirror.LEARNER_FOCUS_STATES], [...canonical.LEARNER_FOCUS_STATES]);
  assert.deepEqual([...mirror.LEARNER_FOCUS_SCOPES], [...canonical.LEARNER_FOCUS_SCOPES]);
  assert.deepEqual(
    [...mirror.LEARNER_FOCUS_DEGRADED_REASONS],
    [...canonical.LEARNER_FOCUS_DEGRADED_REASONS],
  );
  assert.deepEqual([...mirror.ENDED_FOCUS_STATES], [...canonical.ENDED_FOCUS_STATES]);
  assert.equal(mirror.LEARNER_FOCUS_STATES.length, 11);
  assert.equal(mirror.ENDED_FOCUS_VISIBLE_MS, canonical.ENDED_FOCUS_VISIBLE_MS);
});

test("label-key maps match the canonical module exactly", () => {
  assert.deepEqual({ ...mirror.FOCUS_STATE_LABEL_KEYS }, { ...canonical.FOCUS_STATE_LABEL_KEYS });
  assert.deepEqual({ ...mirror.FOCUS_SCOPE_LABEL_KEYS }, { ...canonical.FOCUS_SCOPE_LABEL_KEYS });
  assert.deepEqual({ ...mirror.FOCUS_SCOPE_DETAIL_KEYS }, { ...canonical.FOCUS_SCOPE_DETAIL_KEYS });
});

test("every label key resolves to a real en.json string", () => {
  for (const key of Object.values(mirror.FOCUS_STATE_LABEL_KEYS)) enValue(`learner.focus.${key}`);
  for (const key of Object.values(mirror.FOCUS_SCOPE_LABEL_KEYS)) enValue(`learner.focus.${key}`);
  for (const key of Object.values(mirror.FOCUS_SCOPE_DETAIL_KEYS)) enValue(`learner.focus.${key}`);
});

/* ------------------------------------------------------------------ */
/* Behavior drift-locks                                                 */
/* ------------------------------------------------------------------ */

const NOW = Date.parse("2026-08-29T12:00:00Z");
const mins = (n: number) => new Date(NOW + n * 60_000).toISOString();

function wire(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    state: "engaged",
    scope: "tab",
    engagedAt: mins(-10),
    expiresAt: mins(20),
    releasedBy: null,
    degradedReason: null,
    settledAt: null,
    ...overrides,
  };
}

const WIRE_MATRIX: Array<Record<string, unknown> | null | undefined> = [
  null,
  undefined,
  {},
  { state: "engaged" },
  ...mirror.LEARNER_FOCUS_STATES.flatMap((state) =>
    mirror.LEARNER_FOCUS_SCOPES.map((scope) => wire({ state, scope })),
  ),
  // Ended states, dated and undated, fresh and stale.
  wire({ state: "released", settledAt: mins(-5) }),
  wire({ state: "released", settledAt: mins(-45) }),
  wire({ state: "adult_release", settledAt: mins(-1), releasedBy: "parent" }),
  wire({ state: "offline_expiry", settledAt: "not-a-date" }),
  wire({ state: "released", settledAt: null, expiresAt: mins(-1) }),
  // Live state past its own window: never keeps claiming focus is on.
  wire({ state: "engaged", expiresAt: mins(-1) }),
  wire({ state: "engaged", expiresAt: "garbage" }),
  // Unknown vocabulary from a newer backend renders NOTHING.
  wire({ state: "hyperfocus" }),
  wire({ scope: "solar_system" }),
  // Unknown detail values drop to null without losing the state.
  wire({ state: "degraded", degradedReason: "battery_low" }),
  wire({ state: "degraded", degradedReason: "capability_downgraded" }),
  wire({ state: "released", releasedBy: "sibling" }),
  wire({ state: "released", releasedBy: "teacher", settledAt: mins(-2) }),
  wire({ state: "break", engagedAt: 42, expiresAt: mins(3) }),
];

test("learnerFocusView narrows byte-identically to the canonical module", () => {
  for (const entry of WIRE_MATRIX) {
    assert.deepEqual(
      mirror.learnerFocusView(entry as never),
      canonical.learnerFocusView(entry as never),
      `learnerFocusView diverged for ${JSON.stringify(entry)}`,
    );
  }
});

test("focusStateChip derives byte-identically to the canonical module", () => {
  for (const entry of WIRE_MATRIX) {
    const ours = mirror.focusStateChip(mirror.learnerFocusView(entry as never), NOW);
    const theirs = canonical.focusStateChip(canonical.learnerFocusView(entry as never), NOW);
    assert.deepEqual(ours, theirs, `focusStateChip diverged for ${JSON.stringify(entry)}`);
  }
});

test("chip labels, scope claimability and change reasons match the canonical module", () => {
  for (const state of mirror.LEARNER_FOCUS_STATES) {
    for (const scope of mirror.LEARNER_FOCUS_SCOPES) {
      assert.equal(
        mirror.focusChipLabelKey(state, scope),
        canonical.focusChipLabelKey(state, scope),
      );
    }
    assert.equal(mirror.focusScopeIsClaimable(state), canonical.focusScopeIsClaimable(state));
    const view = mirror.learnerFocusView(wire({ state }) as never);
    const canonicalView = canonical.learnerFocusView(wire({ state }) as never);
    assert.ok(view && canonicalView);
    assert.equal(
      mirror.focusStateChangeReason(view),
      canonical.focusStateChangeReason(canonicalView),
    );
    // released with an evidenced adult names adult_release; without, null.
    const releasedBy = mirror.learnerFocusView(
      wire({ state, releasedBy: "parent" }) as never,
    );
    const canonicalReleasedBy = canonical.learnerFocusView(
      wire({ state, releasedBy: "parent" }) as never,
    );
    assert.ok(releasedBy && canonicalReleasedBy);
    assert.equal(
      mirror.focusStateChangeReason(releasedBy),
      canonical.focusStateChangeReason(canonicalReleasedBy),
    );
  }
});

test("minutes are offered only while protection genuinely runs (engaged/break/reconnecting)", () => {
  for (const state of mirror.LEARNER_FOCUS_STATES) {
    const view = mirror.learnerFocusView(wire({ state }) as never);
    assert.ok(view);
    const chip = mirror.focusStateChip(view, NOW);
    assert.ok(chip, `live ${state} must chip`);
    if (state === "engaged" || state === "break" || state === "reconnecting") {
      assert.equal(chip.minutesLeft, 20);
    } else {
      assert.equal(chip.minutesLeft, null, `${state} must carry no countdown`);
    }
  }
});

/* ------------------------------------------------------------------ */
/* Scope truth: tab-scope words never claim a device lock               */
/* ------------------------------------------------------------------ */

const CARD_COPY_KEYS = [
  "learner.focus.scope.tab",
  "learner.focus.scope.detail.tab",
  "learner.focus.degraded",
  "learner.focus.card.break.title",
  "learner.focus.card.break.body",
  "learner.focus.card.released.title",
  "learner.focus.card.released.body",
  "learner.focus.card.degraded.title",
  "learner.focus.card.degraded.keepGoing",
  "learner.focus.card.recovery.title",
  "learner.focus.card.recovery.body",
  "learner.focus.card.quarantine.title",
  "learner.focus.card.quarantine.body",
  "learner.focus.card.offlineExpiry.title",
  "learner.focus.card.offlineExpiry.body",
  "learner.focus.card.adultRelease.title",
  "learner.focus.card.adultRelease.body",
  "learner.focus.card.unknown.title",
  "learner.focus.card.unknown.body",
];

test("a tab-scope session renders no device-lock language in any of the eight states", () => {
  const rendered: string[] = [];
  for (const state of mirror.LEARNER_FOCUS_STATES) {
    rendered.push(enValue(`learner.focus.${mirror.focusChipLabelKey(state, "tab")}`));
  }
  for (const key of CARD_COPY_KEYS) rendered.push(enValue(key));
  for (const text of rendered) {
    assert.ok(!/lock/i.test(text), `device-lock language in tab-scope copy: "${text}"`);
    assert.ok(!/whole device|entire device/i.test(text), `device claim in tab-scope copy: "${text}"`);
    // Banned learner-surface vocabulary never reaches this copy either.
    assert.ok(
      !/locked down|falling behind|last chance|deficit|disorder|functioning/i.test(text),
      `banned vocabulary in learner focus copy: "${text}"`,
    );
    assert.ok(!text.includes("—"), `em-dash in learner focus copy: "${text}"`);
  }
  // The engaged chip is named by its verified scope, and for a tab session
  // that is the tab-only wording, verbatim.
  assert.equal(
    enValue(`learner.focus.${mirror.focusChipLabelKey("engaged", "tab")}`),
    "Focus on, this tab only",
  );
});
