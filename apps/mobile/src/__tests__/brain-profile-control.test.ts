import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  CORRECTABLE_FIELDS,
  CORRECTABLE_FIELD_LABEL_KEYS,
  FIELD_DECISION_IDS,
  classifyCorrectionSubmit,
  confidenceLabelKey,
  freshnessLabelKey,
  isCorrectableField,
  latestChangeDateForField,
  latestExplainabilitySessionId,
  revisionStatusToken,
  subjectLabelKey,
  type ResultShape,
} from "../lib/brainProfileControl.ts";

/**
 * Virtual Brain Control Center (design AIVO-TR-004) — pure decision layer +
 * static source-contract assertions for the mobile ParentBrainProfile screen.
 *
 * The invariant under test everywhere: a correction is a REVIEW REQUEST. It
 * is rendered as under-review (server-recorded) or device-pending (queued
 * offline) — NEVER as the new profile value, and a queued entry never claims
 * to be under review (the server has not seen it).
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

const screenSrc = read("apps/mobile/src/screens/ParentBrainProfile.tsx");
const insightsSrc = read("apps/mobile/src/screens/BrainInsights.tsx");
const offlineSrc = read("apps/mobile/src/lib/offline.ts");
const familySvcSrc = read("services/family-svc/src/routes/brain-corrections.ts");
const webPageSrc = read("apps/web/src/app/parent/learners/[learnerId]/brain-profile/page.tsx");
const en = JSON.parse(read("apps/web/messages/en.json"));

const lookup = (obj: unknown, dotted: string): unknown =>
  dotted.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);

// ─────────────────────────────────────────────────────────────────────────────
// (a) The correctable field list is CLOSED and mirrors both sources of truth.
// ─────────────────────────────────────────────────────────────────────────────

test("(a) CORRECTABLE_FIELDS mirrors family-svc's server-side allowlist exactly (11 paths)", () => {
  assert.equal(CORRECTABLE_FIELDS.length, 11);
  // Every mobile path is accepted server-side…
  for (const field of CORRECTABLE_FIELDS) {
    assert.ok(familySvcSrc.includes(`"${field}"`), `family-svc must accept "${field}"`);
  }
  // …and the server set is no larger: its CORRECTABLE_FIELDS block contains
  // exactly the same eleven quoted entries.
  const block = familySvcSrc.slice(
    familySvcSrc.indexOf("const CORRECTABLE_FIELDS"),
    familySvcSrc.indexOf("]", familySvcSrc.indexOf("const CORRECTABLE_FIELDS")),
  );
  const serverFields = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...serverFields].sort(), [...CORRECTABLE_FIELDS].sort());
});

test("(a) every field is a row the web brain-profile page actually renders", () => {
  for (const field of CORRECTABLE_FIELDS) {
    assert.ok(webPageSrc.includes(`"${field}"`), `web page must render field("${field}", …)`);
  }
});

test("(a) isCorrectableField is closed — no invented fields pass", () => {
  assert.ok(isCorrectableField("tutorPersona"));
  assert.ok(!isCorrectableField("superpowers"));
  assert.ok(!isCorrectableField(""));
  assert.ok(!isCorrectableField("sensory"));
});

test("(a) every field has a real catalog label key in parent.learnerProfile.brain", () => {
  for (const field of CORRECTABLE_FIELDS) {
    const key = CORRECTABLE_FIELD_LABEL_KEYS[field];
    assert.ok(key, `label key missing for ${field}`);
    const value = lookup(en, `parent.learnerProfile.brain.${key}`);
    assert.equal(typeof value, "string", `en catalog missing parent.learnerProfile.brain.${key}`);
  }
});

test("(a) inference labeling pairs fields with the SAME decision ids the web page checks", () => {
  for (const [field, decisionId] of Object.entries(FIELD_DECISION_IDS)) {
    if (decisionId === null) continue;
    assert.ok(
      webPageSrc.includes(`"${decisionId}"`),
      `web page must derive isInference("${decisionId}") for ${field}`,
    );
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// (b) Correction submit classification — no fake success, honest offline.
// ─────────────────────────────────────────────────────────────────────────────

test("(b) classifyCorrectionSubmit maps the envelope faithfully", () => {
  const ok: ResultShape<{ id: string }> = { status: "success", data: { id: "corr-1" } };
  assert.deepEqual(classifyCorrectionSubmit(ok), { kind: "recorded" });
  // A success envelope with no data is NOT a recorded review request.
  assert.deepEqual(classifyCorrectionSubmit({ status: "success" }), { kind: "failed" });
  // The transport's network-failure code (fetch never reached the server).
  const offline: ResultShape<never> = {
    status: "error",
    error: { code: "SERVICE_UNREACHABLE", message: "Could not reach \"family\"" },
  };
  assert.deepEqual(classifyCorrectionSubmit(offline), { kind: "offline" });
  // family-svc unconfigured is NOT offline — queueing would promise a delivery
  // nobody can make. It fails honestly.
  const unconfigured: ResultShape<never> = {
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: "Corrections are served by the family service." },
  };
  assert.deepEqual(classifyCorrectionSubmit(unconfigured), { kind: "failed" });
  const rejected: ResultShape<never> = { status: "error", error: { code: "SVC_400", message: "bad field" } };
  assert.deepEqual(classifyCorrectionSubmit(rejected), { kind: "failed" });
});

// ─────────────────────────────────────────────────────────────────────────────
// (c) Receipt label helpers map ONLY the closed contract enums.
// ─────────────────────────────────────────────────────────────────────────────

test("(c) confidence/freshness map to real catalog keys; off-contract values yield null", () => {
  for (const c of ["high_confidence", "early_signal", "needs_more_evidence"]) {
    const key = confidenceLabelKey(c);
    assert.ok(key, `confidence key missing for ${c}`);
    assert.equal(typeof lookup(en, `parent.adaptationExplainability.${key}`), "string");
  }
  for (const f of ["fresh", "aging", "insufficient"]) {
    const key = freshnessLabelKey(f);
    assert.ok(key, `freshness key missing for ${f}`);
    assert.equal(typeof lookup(en, `parent.adaptationExplainability.${key}`), "string");
  }
  assert.equal(confidenceLabelKey("very_confident"), null);
  assert.equal(freshnessLabelKey("stale"), null);
});

test("(c) latestExplainabilitySessionId takes the newest session WITH a decision, or null", () => {
  assert.equal(latestExplainabilitySessionId([]), null);
  assert.equal(latestExplainabilitySessionId([{ lessonSessionId: null }]), null);
  assert.equal(
    latestExplainabilitySessionId([
      { lessonSessionId: null },
      { lessonSessionId: "s-2" },
      { lessonSessionId: "s-1" },
    ]),
    "s-2",
  );
});

test("(c) subject labels reuse the web card's closed map; unknown subjects are raw data", () => {
  assert.equal(subjectLabelKey("math"), "subjectMath");
  assert.equal(typeof lookup(en, "parent.adaptationExplainability.subjectMath"), "string");
  assert.equal(subjectLabelKey("underwater-basket-weaving"), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// (d) Revision + change helpers stay honest (no invented copy, no invented dates).
// ─────────────────────────────────────────────────────────────────────────────

test("(d) revisionStatusToken maps only statuses with real localized copy", () => {
  assert.equal(revisionStatusToken("approved"), "approved");
  assert.equal(revisionStatusToken("pending_review"), "awaitingReview");
  assert.equal(revisionStatusToken("superseded"), "superseded");
  assert.equal(revisionStatusToken("rejected"), null); // renders the raw value
  assert.equal(revisionStatusToken(""), null);
});

test("(d) latestChangeDateForField: newest recorded change or null — never a fabricated date", () => {
  const changes = [
    { fields: ["supports"], createdAt: "2026-08-01T00:00:00Z" },
    { fields: ["supports", "motivators"], createdAt: "2026-08-10T00:00:00Z" },
    { fields: ["tutorPersona"], createdAt: "" },
  ];
  assert.equal(latestChangeDateForField(changes, "supports"), "2026-08-10T00:00:00Z");
  assert.equal(latestChangeDateForField(changes, "motivators"), "2026-08-10T00:00:00Z");
  assert.equal(latestChangeDateForField(changes, "tutorPersona"), null); // blank date = no claim
  assert.equal(latestChangeDateForField(changes, "sensory.pattern"), null);
  assert.equal(latestChangeDateForField([], "supports"), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// (e) Screen source contract — the invariants are wired, not just documented.
// ─────────────────────────────────────────────────────────────────────────────

test("(e) a submitted correction renders as under review / queued — never as the value", () => {
  // The write is the review-request wire, classified with no fake success.
  assert.match(screenSrc, /submitBrainProfileCorrection\(learnerId, \{/);
  assert.match(screenSrc, /classifyCorrectionSubmit\(res\)/);
  // The rendered field value comes ONLY from the governed profile read.
  assert.match(screenSrc, /const fieldValue = \(path: CorrectableFieldPath\): string/);
  assert.ok(
    !/fieldValue[\s\S]{0,400}correctedValue/.test(screenSrc.slice(screenSrc.indexOf("const fieldValue"))),
    "fieldValue must never read a correction's correctedValue",
  );
  // Server rows render through the under-review copy; queued rows through the
  // device-pending badge — distinct states, neither replaces the value.
  assert.match(screenSrc, /correction\.yoursUnderReview/);
  assert.match(screenSrc, /correction\.teamUnderReview/);
  assert.match(screenSrc, /SyncPendingBadge/);
});

test("(e) the write path is offered only when the corrections read was served", () => {
  assert.match(screenSrc, /correctionsServed = corrections\.status === "success"/);
  assert.match(screenSrc, /\{correctionsServed \? \(\s*<Pressable onPress=\{\(\) => openSheetFor\(row\)\}/);
});

test("(e) offline submits queue durably and the auto-flush that redeems the promise is armed", () => {
  assert.match(screenSrc, /outcome\.kind === "offline"/);
  assert.match(screenSrc, /brainCorrectionOutbox\.enqueue\(\{/);
  assert.match(screenSrc, /startOutboxAutoFlush\(\)/);
  // offline.ts really flushes the corrections queue on foreground.
  assert.match(offlineSrc, /flushBrainCorrections/);
  assert.match(offlineSrc, /void flushBrainCorrections\(\);/);
});

test("(e) the state line reuses the web page's pure segment logic and real inputs", () => {
  assert.match(screenSrc, /stateLineSegments\(/);
  assert.match(screenSrc, /correctionsUnderReview\(correctionRows\)/);
  // Revision comes from the corrections anchor first, clone state as fallback —
  // the same derivation as the web page.
  assert.match(screenSrc, /corrections\.data\?\.profile\?\.revision \?\? cloneState\.data\?\.version/);
});

test("(e) independent vs supported mastery render as SEPARATE labeled values, never blended", () => {
  assert.match(screenSrc, /countMasteredIndependent/);
  assert.match(screenSrc, /countMasteredWithSupport/);
  assert.ok(
    !/masteredIndependent\s*\+\s*[a-zA-Z.]*masteredWithSupport/.test(screenSrc),
    "independent and supported counts must never be summed",
  );
});

test("(e) deep-link contract consumption: learner param + ?change highlight", () => {
  assert.match(screenSrc, /useRouteIntent\("brain-profile"\)/);
  assert.match(screenSrc, /intent\?\.params\.learnerId/);
  assert.match(screenSrc, /intent\?\.query\.change/);
});

test("(e) the screen calls the SAME reads as the web brain-profile page (strict-parity set)", () => {
  for (const readCall of [
    "api.getBrainProfile(",
    "api.getMasteryMap(",
    "api.getLearner(",
    "api.getBrainCloneReadiness(",
    "api.getBrainCloneState(",
    "api.listBrainProfileChanges(",
  ]) {
    assert.ok(screenSrc.includes(readCall), `screen must call ${readCall}…)`);
    assert.ok(webPageSrc.includes(readCall), `web page must still call ${readCall}…)`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// (f) BrainInsights receipt — quiet on absence, parent-only dispute pathway.
// ─────────────────────────────────────────────────────────────────────────────

test("(f) the receipt renders only from a persisted decision and links parents to brain-profile", () => {
  assert.match(insightsSrc, /latestExplainabilitySessionId\(/);
  assert.match(insightsSrc, /getAdaptationExplanation\(learnerId, latestSessionId\)/);
  assert.match(insightsSrc, /if \(!receipt\) return null;/);
  assert.match(insightsSrc, /receiptDispute/);
  // The dispute pathway is parent-only (the brain-profile route is parent-only).
  assert.match(insightsSrc, /role === "parent" \? \(\s*<Pressable onPress=\{openBrainProfile\}/);
  assert.match(insightsSrc, /canonicalPath: `\/parent\/learners\/\$\{learnerId\}\/brain-profile`/);
});

test("(f) receipt copy keys exist in the catalog (adult register, AIVO-TR-005)", () => {
  for (const key of ["receiptTitle", "receiptPins", "receiptPinUnknown", "receiptDispute"]) {
    assert.equal(typeof lookup(en, `parent.adaptationExplainability.${key}`), "string", key);
  }
});
