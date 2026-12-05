/**
 * D01 §3 / C07 — mobile parity for the consent binding states.
 *
 * `ParentIepReviewCanonical` renders waiting / stale / unreadable and the
 * refused decision from the SAME pure derivation the web consent page uses
 * (apps/web/src/lib/iep/consentBindingView.ts, imported through the `@`
 * alias like `@/lib/errors/presentation`). This suite runs that module
 * under node against the server contract's shapes, and then checks — in the
 * screen's source, the way `agent-decision-idempotency.test.ts` checks the
 * shared hook is wired — that the screen consumes it and renders each state
 * honestly (no optimistic decision, refusal as an alert with its code, the
 * safe return as a re-read that keeps the rows mounted).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { consentBindingView, refusalWarrantsReread, tagConsentsWithLearner } from "../../../web/src/lib/iep/consentBindingView.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const screenSource = readFileSync(path.resolve(here, "../screens/ParentIepReviewCanonical.tsx"), "utf8");
const en = JSON.parse(readFileSync(path.resolve(here, "../../../web/messages/en.json"), "utf8")) as {
  familyIep: { decide: { consent: { binding: Record<string, string>; decisionFailed: string; decisionDeniedHint: string } } };
};

const binding = (over: Partial<Parameters<typeof consentBindingView>[0]["binding"] & object> = {}) => ({
  planId: "p1",
  versionId: "v7",
  versionNumber: 7,
  activeVersionId: "v7",
  activeVersionNumber: 7,
  state: "waiting" as const,
  ...over,
});

test("waiting: the base version number is the server's `binding.versionNumber`", () => {
  assert.deepEqual(consentBindingView({ planId: "p1", versionId: "v7", binding: binding() }), { kind: "waiting", baseVersionNumber: 7 });
});

test("stale: base and current version numbers come from the server; content drift in place is still stale", () => {
  assert.deepEqual(
    consentBindingView({ planId: "p1", versionId: "v7", binding: binding({ state: "stale", activeVersionId: "v9", activeVersionNumber: 9 }) }),
    { kind: "stale", baseVersionNumber: 7, activeVersionNumber: 9 },
  );
  assert.deepEqual(consentBindingView({ planId: "p1", versionId: "v7", binding: binding({ state: "stale" }) }), {
    kind: "stale",
    baseVersionNumber: 7,
    activeVersionNumber: 7,
  });
});

test("unreadable: binding null on a row naming a reference — nothing is derived from the foreign ids", () => {
  assert.deepEqual(consentBindingView({ planId: "p-foreign", versionId: "v-foreign", binding: null }), { kind: "unreadable", reference: "invalid" });
  // A row that only names a change binds nothing on the server ("none") and stays decidable.
  assert.deepEqual(consentBindingView({ planId: null, versionId: null, linkedRecommendationId: "r1", binding: null }), { kind: "unreadable", reference: "none" });
});

test("none: plan-less rows, nothing outstanding, or a service older than the field", () => {
  assert.deepEqual(consentBindingView({ planId: null, versionId: null, binding: null }), { kind: "none" });
  assert.deepEqual(consentBindingView({ planId: "p1", versionId: "v7", binding: binding({ state: null }) }), { kind: "none" });
  assert.deepEqual(consentBindingView({ planId: "p1", versionId: "v7" }), { kind: "none" });
});

test("re-read after a refusal that changed the row's standing, not after a 403 denial", () => {
  assert.equal(refusalWarrantsReread("CONSENT_BINDING_STALE"), true);
  assert.equal(refusalWarrantsReread("CONSENT_REFERENCE_INVALID"), true);
  assert.equal(refusalWarrantsReread("already_decided"), true);
  assert.equal(refusalWarrantsReread("CONSENT_DECISION_DENIED"), false);
});

test("the mobile screen consumes the shared derivation and the shared family copy", () => {
  assert.match(screenSource, /import \{\s*CONSENT_STATES_WITH_LABEL,\s*consentBindingView,\s*refusalWarrantsReread,\s*tagConsentsWithLearner,\s*type LearnerConsents,\s*\} from "@\/lib\/iep\/consentBindingView"/);
  assert.match(screenSource, /const binding = consentBindingView\(consent\)/);
  // The consent-state pill's WORD is the shared catalog key (fix round 3), the glyph the token's.
  assert.match(screenSource, /const knownState = CONSENT_STATES_WITH_LABEL\.has\(consent\.state\);/);
  assert.match(screenSource, /knownState \? tc\(`control\.state\.\$\{consent\.state\}`\) : tc\("control\.state\.unknown"\)/);
  for (const state of ["pending", "granted", "declined", "revoked", "expired", "unknown"]) {
    assert.equal(typeof en.familyIep.decide.consent.control.state[state], "string", `en.json carries control.state.${state}`);
  }
  assert.match(screenSource, /useTranslations\("familyIep\.decide\.consent"\)/);
  for (const key of ["basePill", "waitingPill", "movedPill", "movedPillUnnumbered", "staleTitle", "staleBody", "staleRefresh", "unreadableTitle", "unreadableBody", "unreadableCorrectionBody", "unreadableDecidedBody"]) {
    assert.ok(screenSource.includes(`tc("binding.${key}"`), `screen renders binding.${key}`);
    assert.equal(typeof en.familyIep.decide.consent.binding[key], "string", `en.json carries binding.${key}`);
  }
  assert.ok(screenSource.includes('tc("decisionFailed")'));
  assert.ok(screenSource.includes('tc("decisionDeniedHint")'));
});

test("each state renders only from the server's verdict, and never as a number the server did not send", () => {
  assert.match(screenSource, /binding\.kind === "waiting"/);
  assert.match(screenSource, /binding\.kind === "stale"/);
  assert.match(screenSource, /binding\.kind === "unreadable"/);
  // The base pill is guarded by the server's number; the moved pill falls back to the unnumbered sentence.
  assert.match(screenSource, /binding\.baseVersionNumber !== null \? \(/);
  assert.match(screenSource, /binding\.activeVersionNumber !== null\s*\?\s*tc\("binding\.movedPill"/);
  // No client-side re-derivation of staleness from ids.
  assert.doesNotMatch(screenSource, /activeVersionId\s*!==\s*versionId|baseVersionId\s*!==/);
});

test("a refused decision is shown as the server's answer (alert + code), never as a recorded decision", () => {
  // Success path: only the server's response row updates the row.
  assert.match(screenSource, /if \(res\.status === "success" && res\.data\) onDecided\(res\.data\);\s*else refuse\(res, tc\("decisionFailed"\)\);/);
  // The refusal panel: an accessibility ELEMENT (`accessible`) with role alert
  // + an assertive live region (D01-iep-verify-0 F2 — without `accessible` the
  // role is not exposed), reviewed copy for the code, the code itself.
  assert.match(screenSource, /<View style=\{s\.refusalPanel\} accessible accessibilityRole="alert" accessibilityLiveRegion="assertive">/);
  // The stale explanation is one accessibility element too, with the return
  // button as a SIBLING so it stays individually focusable.
  assert.match(screenSource, /<View accessible accessibilityRole="text" accessibilityLiveRegion="polite" testID="consent-stale-notice">/);
  // The transferred-rights hint is gated by the SHARED permission-denied
  // policy (F4), never by a second, mobile-only list of codes.
  assert.match(screenSource, /import \{ isPermissionDenied \} from "@\/components\/family-iep\/decide\/shared"/);
  assert.match(screenSource, /\{isPermissionDenied\(refusal\) \? <Text style=\{s\.refusalPanelHint\}>/);
  assert.doesNotMatch(screenSource, /refusal\.code === "SVC_403"/);
  assert.match(screenSource, /\{refusal\.message\}/);
  assert.match(screenSource, /\{refusal\.code\}/);
  // The raw service message is never rendered (audit UI-STR-04): it goes through errorText.
  assert.doesNotMatch(screenSource, /\.error\??\.message/);
  assert.match(screenSource, /errorText\(res\.status === "error" \? res\.error : undefined, fallback\)/);
  // A standing-changing refusal re-reads the list.
  assert.match(screenSource, /if \(refusalWarrantsReread\(code\)\) onRefresh\(\);/);
});

test("the safe return re-reads the current record while the rows (and a half-written revoke reason) stay mounted", () => {
  assert.match(screenSource, /onRefresh=\{r\.reload\}/);
  assert.match(screenSource, /onPress=\{onRefresh\} accessibilityRole="button" accessibilityLabel=\{tc\("binding\.staleRefresh"\)\}/);
  // The rows render from `consents` state (the list tagged with this learner, fix round 4), independent of the loading branch, so a reload never unmounts them.
  assert.match(screenSource, /\{r\.status === "loading" \? <Loading \/> : null\}/);
  assert.match(screenSource, /\{\(rows \?\? \[\]\)\.map\(\(c\) => \(/);
  // The revoke reason lives in the row's own state, keyed by consent id.
  assert.match(screenSource, /<ConsentRow\s+key=\{c\.id\}/);
  assert.match(screenSource, /const \[revokeReason, setRevokeReason\] = React\.useState\(""\);/);
  // ≥44pt targets for the return and the decision buttons.
  assert.match(screenSource, /staleReturnBtn: \{[^}]*minHeight: 44/);
  assert.match(screenSource, /decisionBtn: \{[^}]*minHeight: 44/);
});

test("fix round 2: the exact change (from → to) renders from the row's own boundChange via the shared pure rule, above the verbatim text", () => {
  assert.match(screenSource, /import \{ patchChangeRows \} from "@\/lib\/iep\/patchChangeRows"/);
  assert.match(screenSource, /const boundChange = consent\.boundChange \?\? null;/);
  assert.match(screenSource, /patchChangeRows\(patch\)\.map\(\(row, j\) =>/);
  // The prior value is struck through (text + line-through). The arrow is text that points from the old
  // value to the new one, so it mirrors in right-to-left locales (RT-35: DirArrow, not a literal glyph).
  assert.match(screenSource, /changeFrom: \{ textDecorationLine: "line-through"/);
  assert.match(screenSource, /<Text style=\{s\.changeFrom\} testID="consent-change-from">\{row\.from\}<\/Text>\s*<Text>\{" "\}<DirArrow dir="forward" \/>\{" "\}<\/Text>/);
  // The change block is rendered BEFORE the verbatim consent text.
  assert.ok(screenSource.indexOf('testID="consent-bound-change"') < screenSource.indexOf('testID="consent-text">{consent.consentText}'));
  const enConsent = JSON.parse(readFileSync(path.resolve(here, "../../../web/messages/en.json"), "utf8")).familyIep.decide.consent as {
    change: Record<string, unknown>;
  };
  for (const key of ["proposedChange", "changeValue", "changeNew", "changeNone", "rationale", "impact", "evidence", "evidenceCount", "evidenceNone", "fromRecord", "notReadable", "askTeam"]) {
    assert.ok(screenSource.includes(`tc("change.${key}"`), `screen renders change.${key}`);
    assert.equal(typeof enConsent.change[key], "string", `en.json carries change.${key}`);
  }
});

test("fix round 2: a decision response is merged over the row (shared mergeConsentRow) and the list is re-read; one request in flight at a time", () => {
  assert.match(screenSource, /import \{ mergeConsentRow \} from "@\/lib\/iep\/consentBindingView"/);
  // Fix round 4: the list is tagged with the learner it was read for, so the
  // merge applies only to the list of the learner the decision was made on.
  assert.match(screenSource, /prev && prev\.learnerId === learnerId\s*\? \{ \.\.\.prev, rows: prev\.rows\.map\(\(x\) => \(x\.id === c\.id \? mergeConsentRow\(x, next\) : x\)\) \}/);
  assert.match(screenSource, /: prev,\s*\);\s*r\.reload\(\);/);
  // The in-flight lock is a ref set synchronously before the await (not the rendered `busy` state).
  assert.match(screenSource, /const inFlight = React\.useRef\(false\);/);
  assert.match(screenSource, /if \(inFlight\.current\) return;\s*inFlight\.current = true;/);
  assert.match(screenSource, /if \(inFlight\.current \|\| !revokeReason\.trim\(\)\) return;/);
  assert.doesNotMatch(screenSource, /if \(busy\) return;/);
});

test("fix round 4: the consent list is tagged with the learner it was read FOR inside the fetcher, and only a list tagged with the rendered learner is shown", () => {
  // Pure rule, shared with both web pages.
  assert.deepEqual(tagConsentsWithLearner("L1", { status: "success", data: [{ id: "c-A" }] }), { status: "success", data: { learnerId: "L1", rows: [{ id: "c-A" }] } });
  assert.deepEqual(tagConsentsWithLearner("L1", { status: "success" }), { status: "success", data: { learnerId: "L1", rows: [] } });
  assert.deepEqual(tagConsentsWithLearner("L1", { status: "loading" }), { status: "loading" });
  assert.deepEqual(tagConsentsWithLearner("L1", { status: "error", error: { code: "SVC_403", message: "no" } }), { status: "error", error: { code: "SVC_403", message: "no" } });
  // The screen tags inside the fetcher (the request's own identity, not the render's) and gates the rows on it.
  assert.match(screenSource, /Promise\.resolve\(listConsents\(learnerId\)\)\.then\(\(res\) => tagConsentsWithLearner\(learnerId, res\)\)/);
  assert.match(screenSource, /const rows: ConsentWire\[\] \| null = consents !== null && consents\.learnerId === learnerId \? consents\.rows : null;/);
  assert.match(screenSource, /\{\(rows \?\? \[\]\)\.map\(\(c\) => \(/);
  assert.doesNotMatch(screenSource, /\(consents \?\? \[\]\)\.map/);
});

test("fix round 4: an already-decided unreadable row gets the state-neutral body, never the correction claim", () => {
  assert.match(screenSource, /const awaitingDecision = consent\.state === "pending";/);
  assert.match(screenSource, /!awaitingDecision\s*\? tc\("binding\.unreadableDecidedBody"\)\s*: binding\.reference === "invalid"\s*\? tc\("binding\.unreadableCorrectionBody"\)\s*: tc\("binding\.unreadableBody"\)/);
  const body = en.familyIep.decide.consent.binding.unreadableDecidedBody;
  assert.equal(typeof body, "string");
  assert.doesNotMatch(body, /can't be decided/);
  assert.match(body, /stands as recorded/);
});
