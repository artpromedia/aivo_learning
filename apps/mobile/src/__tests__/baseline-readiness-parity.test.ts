import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  bannerStateFor,
  blockingOrgSource,
  gateRowActionsFor,
  gateVisualFor,
  isOrgSource,
  sourceKindFor as webSourceKindFor,
  unmetRequiredCount,
} from "../../../web/src/lib/readiness/model.ts";
import {
  ORG_REQUIREMENT_SOURCES,
  READINESS_BANNER_KEYS,
  orgLabelKeyFor,
  parseDueDateInput,
  requirementChipMetaFor,
  sourceGlyphFor,
  sourceKindFor,
} from "../lib/readinessDisplay.ts";
import { WEB_TO_MOBILE_ROUTE_PARITY, resolveDeepRoute } from "../routeParity.ts";

/**
 * Mobile readiness/care-team parity (task phase 10 mobile; boards 1b/1d/1j).
 *
 * The behavioural readiness logic is the SHARED web view-model
 * (@/lib/readiness/model) — these tests pin (a) the 5-state banner mapping,
 * (b) the requirement-chip derivation the mobile ReadinessKit renders,
 * (c) the waive-eligibility rule (NEVER waivable for org policy, whatever the
 * row claims), (d) that the mobile-local display seam cannot drift from the
 * web model, (e) nav registration of the Readiness Center, (f) the screens'
 * wiring contracts (source assertions, contract.test.ts style), and (g) that
 * every message key the new surfaces reference exists in the shared catalog.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
// Normalize CRLF so literal-\n matchers work on Windows checkouts.
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8").replace(/\r\n/g, "\n");

const careTeamSrc = read("apps/mobile/src/screens/CareTeam.tsx");
const readinessScreenSrc = read("apps/mobile/src/screens/BaselineReadiness.tsx");
const parentHomeSrc = read("apps/mobile/src/screens/ParentHome.tsx");
const readinessKitSrc = read("apps/mobile/src/components/ReadinessKit.tsx");
const appSrc = read("apps/mobile/App.tsx");
const en = JSON.parse(read("apps/web/messages/en.json"));

/** Minimal canonical readiness entry with overridable fields. */
function entry(over: Partial<Record<string, unknown>> = {}) {
  return {
    requirementId: "req-1",
    evidenceType: "teacher_assessment",
    scope: "member_specific",
    relationshipId: "rel-1",
    member: { id: "u-1", displayName: "Ms Rivera", role: "teacher" },
    relationshipStatus: "accepted",
    assessmentStatus: "invited",
    syncStatus: "none",
    completionStatus: "pending",
    dueAt: null,
    waiverAllowed: true,
    source: "parent",
    blockingReason: null,
    ...over,
  } as never;
}

function readiness(over: Partial<Record<string, unknown>> = {}) {
  return {
    learnerId: "l-1",
    requirementSetId: "set-1",
    requirementSetVersion: 2,
    policyHash: "h",
    canStart: false,
    canFinalize: false,
    status: "waiting_for_required_inputs",
    required: [entry()],
    optional: [],
    blockers: [],
    nextActions: [],
    evaluatedAt: "2026-07-30T12:00:00.000Z",
    readinessVersion: "baseline-readiness-2.0",
    ...over,
  } as never;
}

// ─────────────────────────────────────────────────────────────────────────────
// (a) readiness → banner-state mapping — all 5 states.
// ─────────────────────────────────────────────────────────────────────────────

test("(a) the four canonical statuses map through 1:1 when no org policy blocks", () => {
  assert.equal(bannerStateFor(readiness({ status: "ready", canStart: true, required: [entry({ completionStatus: "completed" })] })), "ready");
  assert.equal(
    bannerStateFor(readiness({ status: "ready_optional_pending", canStart: true, required: [entry({ completionStatus: "completed" })], optional: [entry({ requirementId: "req-2" })] })),
    "ready_optional_pending",
  );
  assert.equal(bannerStateFor(readiness({ status: "waiting_for_required_inputs" })), "waiting_for_required_inputs");
  assert.equal(bannerStateFor(readiness({ status: "needs_parent_decision", required: [entry({ assessmentStatus: "declined" })] })), "needs_parent_decision");
});

test("(a) an UNMET org-sourced required row upgrades waiting/decision to blocked_by_policy", () => {
  const district = readiness({ required: [entry({ source: "district", waiverAllowed: false })] });
  assert.equal(bannerStateFor(district), "blocked_by_policy");
  assert.equal(blockingOrgSource(district), "district");
  // A COMPLETED org row does not block — the canonical status stands.
  const done = readiness({ status: "ready", canStart: true, required: [entry({ source: "district", completionStatus: "completed" })] });
  assert.equal(bannerStateFor(done), "ready");
  // ready/ready_optional_pending are never downgraded by the upgrade rule.
  const readyOpt = readiness({ status: "ready_optional_pending", canStart: true, required: [], optional: [entry({ source: "school" })] });
  assert.equal(bannerStateFor(readyOpt), "ready_optional_pending");
});

test("(a) every banner state has i18n keys and they exist in the catalog", () => {
  const states = ["ready", "ready_optional_pending", "waiting_for_required_inputs", "needs_parent_decision", "blocked_by_policy"] as const;
  for (const state of states) {
    const keys = READINESS_BANNER_KEYS[state];
    assert.ok(keys, `no banner keys for ${state}`);
    for (const keyPath of [keys.titleKey, keys.bodyKey]) {
      const value = keyPath.split(".").reduce<unknown>((obj, k) => (obj as Record<string, unknown>)?.[k], en.parent.readiness);
      assert.equal(typeof value, "string", `parent.readiness.${keyPath} missing`);
    }
  }
  // The waiting count the banner interpolates is the unmet REQUIRED count.
  assert.equal(unmetRequiredCount(readiness({ required: [entry(), entry({ requirementId: "r2", completionStatus: "completed" }), entry({ requirementId: "r3", completionStatus: "waived" })] })), 1);
});

// ─────────────────────────────────────────────────────────────────────────────
// (b) requirement-chip derivation — source / required / due.
// ─────────────────────────────────────────────────────────────────────────────

test("(b) chip label precedence: waived > optional > required-by-source", () => {
  assert.equal(requirementChipMetaFor(entry({ completionStatus: "waived" }), true).labelKey, "chip.waived");
  assert.equal(requirementChipMetaFor(entry(), false).labelKey, "chip.optional");
  assert.equal(requirementChipMetaFor(entry({ source: "parent" }), true).labelKey, "chip.requiredParent");
  assert.equal(requirementChipMetaFor(entry({ source: "system" }), true).labelKey, "chip.requiredSystem");
  const org = requirementChipMetaFor(entry({ source: "school" }), true);
  assert.equal(org.labelKey, "chip.requiredOrg");
  assert.equal(org.orgLabelKey, "banner.orgSchool");
});

test("(b) source glyphs are the board notation and the due line hides when waived", () => {
  assert.equal(requirementChipMetaFor(entry({ source: "parent" }), true).glyph, "★");
  assert.equal(requirementChipMetaFor(entry({ source: "system" }), true).glyph, "🔒");
  assert.equal(requirementChipMetaFor(entry({ source: "district" }), true).glyph, "🏛");
  assert.equal(requirementChipMetaFor(entry({ dueAt: "2026-09-01T00:00:00.000Z" }), true).showDue, true);
  assert.equal(requirementChipMetaFor(entry({ dueAt: "2026-09-01T00:00:00.000Z", completionStatus: "waived" }), true).showDue, false);
  assert.equal(requirementChipMetaFor(entry({ dueAt: null }), true).showDue, false);
});

test("(b) every chip/org label key the derivation can emit exists in the catalog", () => {
  for (const key of ["waived", "optional", "requiredParent", "requiredOrg", "requiredSystem"]) {
    assert.equal(typeof en.parent.readiness.chip[key], "string", `chip.${key} missing`);
  }
  for (const source of ["district", "school", "programme", "anything-else"]) {
    const leaf = orgLabelKeyFor(source).split(".")[1];
    assert.equal(typeof en.parent.readiness.banner[leaf], "string", `org label for ${source} missing`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// (c) waive eligibility — NEVER for org policy rows.
// ─────────────────────────────────────────────────────────────────────────────

test("(c) org-sourced rows are never waivable, even when the row claims waiverAllowed", () => {
  for (const source of ORG_REQUIREMENT_SOURCES) {
    const actions = gateRowActionsFor(entry({ source, waiverAllowed: true }));
    assert.equal(actions.waive, false, `${source} row must not offer waive`);
  }
});

test("(c) family-controlled waive rules: waiverAllowed + unmet only; reinstate is the reverse", () => {
  assert.equal(gateRowActionsFor(entry({ source: "parent", waiverAllowed: true })).waive, true);
  assert.equal(gateRowActionsFor(entry({ source: "system", waiverAllowed: true })).waive, true);
  assert.equal(gateRowActionsFor(entry({ waiverAllowed: false })).waive, false);
  assert.equal(gateRowActionsFor(entry({ completionStatus: "completed" })).waive, false);
  assert.equal(gateRowActionsFor(entry({ requirementId: null })).waive, false);
  // Reinstate: waived family rows only — an org waiver is not the parent's to undo.
  assert.equal(gateRowActionsFor(entry({ completionStatus: "waived" })).reinstate, true);
  assert.equal(gateRowActionsFor(entry({ completionStatus: "waived", source: "district" })).reinstate, false);
});

test("(c) gate visuals stay on the truth ladder — a waived row is never a fake ✓", () => {
  assert.equal(gateVisualFor(entry({ completionStatus: "completed" })), "done");
  assert.equal(gateVisualFor(entry({ completionStatus: "waived" })), "waived");
  assert.equal(gateVisualFor(entry({ assessmentStatus: "submitted_sync_pending" })), "syncing");
  assert.equal(gateVisualFor(entry({ assessmentStatus: "declined" })), "attention");
  assert.equal(gateVisualFor(entry({ assessmentStatus: "invited" })), "waiting");
});

// ─────────────────────────────────────────────────────────────────────────────
// (d) the alias-free mobile seam cannot drift from the shared web model.
// ─────────────────────────────────────────────────────────────────────────────

test("(d) sourceKindFor parity: mobile display seam === web model for every source", () => {
  for (const source of ["parent", "district", "school", "programme", "system", "custom-unknown", ""]) {
    assert.equal(sourceKindFor(source), webSourceKindFor(source), `drift on source "${source}"`);
    assert.equal(sourceKindFor(source) === "org", isOrgSource(source), `org drift on "${source}"`);
  }
  // Every kind has a glyph.
  for (const kind of ["system", "parent", "org"] as const) {
    assert.ok(sourceGlyphFor(kind).length > 0);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// (e) nav registration — the Readiness Center is a real, resolvable route.
// ─────────────────────────────────────────────────────────────────────────────

test("(e) the parent parity table declares the readiness route and it resolves at runtime", () => {
  const row = WEB_TO_MOBILE_ROUTE_PARITY.parent["learners/[learnerId]/readiness"];
  assert.deepEqual(row, { mobileScreen: "readiness", component: "BaselineReadiness" });
  const resolved = resolveDeepRoute("parent", ["parent", "learners", "l-9", "readiness"]);
  assert.ok(resolved && resolved.status === "match");
  assert.equal(resolved.intent.screen, "readiness");
  assert.equal(resolved.intent.params.learnerId, "l-9");
  assert.equal(resolved.intent.learnerContext, "l-9");
});

test("(e) no other role's table routes to the readiness screen (child never sees it)", () => {
  for (const [role, table] of Object.entries(WEB_TO_MOBILE_ROUTE_PARITY)) {
    if (role === "parent") continue;
    for (const [pattern, row] of Object.entries(table)) {
      assert.notEqual(row.mobileScreen, "readiness", `${role}/${pattern} must not reach the readiness center`);
    }
    // Fail-closed (ADR 0021): never a match — the readiness path resolves to a
    // named recovery state for every non-parent role, not another surface.
    const resolved = resolveDeepRoute(role, ["learners", "l-9", "readiness"]);
    assert.ok(resolved == null || resolved.status !== "match", `${role} must not open the readiness center`);
    if (resolved && resolved.status !== "match") assert.equal(resolved.intent.screen, "link-recovery");
  }
});

test("(e) App.tsx gates the readiness screen behind the PARENT role", () => {
  assert.match(appSrc, /role === "parent" && screen === "readiness" \? <BaselineReadiness/);
  // Exactly one dispatch site — no ungated duplicate.
  assert.equal((appSrc.match(/<BaselineReadiness/g) ?? []).length, 1);
});

// ─────────────────────────────────────────────────────────────────────────────
// (f) screen wiring contracts (source assertions).
// ─────────────────────────────────────────────────────────────────────────────

test("(f) the readiness screen renders from the canonical projection and never overrides the gates", () => {
  assert.match(readinessScreenSrc, /api\.getBaselineReadiness\(/);
  assert.match(readinessScreenSrc, /api\.waiveBaselineRequirement\(/);
  assert.match(readinessScreenSrc, /api\.reinstateBaselineRequirement\(/);
  assert.match(readinessScreenSrc, /api\.remindBaselineContributor\(/);
  assert.match(readinessScreenSrc, /api\.getBaselineReadinessHistory\(/);
  // Mutations apply only the SERVER's refreshed readiness — no local flips.
  assert.match(readinessScreenSrc, /res\.data\?\.readiness/);
  assert.ok(!/canStart\s*[:=]\s*true/.test(readinessScreenSrc), "screen must not fabricate canStart");
  // Actions render from the shared eligibility model, not ad-hoc conditions.
  assert.match(readinessScreenSrc, /gateRowActionsFor\(entry\)/);
});

test("(f) CareTeam joins the canonical readiness and invites through the saga with required + dueAt", () => {
  assert.match(careTeamSrc, /api\.getBaselineReadiness\(/);
  assert.match(careTeamSrc, /entryForMember\(readiness, m\.id\)/);
  // No role cast: TeamMember["teamRole"] now includes "parent", so guardian
  // invites pass straight through the saga input type.
  assert.match(careTeamSrc, /api\.inviteBaselineContributor\(id, \{\s*role,\s*email: to,\s*required: inviteRequired,\s*dueAt: due\.iso,\s*\}\)/);
  // The legacy generic invite is gone from the send path.
  assert.ok(!careTeamSrc.includes("api.sendInvite("), "invites must go through the invite-and-require saga");
  // Requirement toggle: policy PATCH + live consequence preview; org rows get the note.
  assert.match(careTeamSrc, /api\.updateBaselineContributorRequirement\(/);
  assert.match(careTeamSrc, /consequencePreviewFor\(readiness, requirementId, nextRequired\)/);
  assert.match(careTeamSrc, /orgManaged/);
  // Saga results classify through the shared sagaOutcome: a true partial
  // keeps the form for the idempotent retry; a plan/policy refusal shows the
  // denial copy (nothing was created) and re-reads the seat snapshot.
  const sendSrc = careTeamSrc.slice(careTeamSrc.indexOf("const send = async"), careTeamSrc.indexOf("const remind = async"));
  assert.match(sendSrc, /sagaOutcome\(/);
  assert.match(sendSrc, /outcome\.kind === "partial"[\s\S]*invitePartialRetry/);
  assert.match(sendSrc, /outcome\.kind === "denied"[\s\S]*thub\(outcome\.denialKey\)/);
  // …unless an upgrade would add the role: then it is the upgrade prompt
  // (into Billing), never an error flash.
  assert.match(sendSrc, /denialUpgradePrompt\(outcome\.denialKey, role, outcome\.recommendedPlanId\)[\s\S]*setSendUpgrade\(/);
  assert.match(careTeamSrc, /testID="care-team-invite-upgrade"[\s\S]*goUpgrade\(upgrade\.plan\)/);
  assert.match(careTeamSrc, /resolveDeepRoute\("parent", \["billing", "upgrade"\]/);
  assert.ok(!sendSrc.includes(".partial"), "a raw partial flag must not decide the invite copy");
  // Seat gating unchanged.
  assert.match(careTeamSrc, /seatBlocked \?/);
});

test("(f) ParentHome's waiting composition routes the PARENT to the readiness center", () => {
  assert.match(parentHomeSrc, /waiting_for_required_inputs/);
  // Slice ends at the first-run card's eyebrow — the composition AFTER the
  // waiting state — so the JSX shape (testIDs etc.) can evolve freely.
  const start = parentHomeSrc.indexOf("const waitingForInputs");
  const end = parentHomeSrc.indexOf('eyebrow={tp("firstRun.eyebrow")}');
  assert.ok(start >= 0 && end > start, "waiting composition anchors must resolve");
  const waiting = parentHomeSrc.slice(start, end);
  // Discovery preparation is optional (owner decision) and never the start
  // gate, so the waiting CTA opens the Readiness Center (which names the
  // missing required inputs), not the preparation workspace.
  assert.match(waiting, /navigate\("readiness", \{ detail: activeDetail \}\)/);
  assert.ok(!waiting.includes('navigate("discovery-preparation"'), "preparation is a side path, not the waiting CTA");
  assert.match(waiting, /baselineWaitingTitle/);
  // The learner-facing Baseline waiting screen is untouched by this branch —
  // it still routes to the readiness center for the PARENT only.
  assert.ok(!waiting.includes('navigate("onboarding"'), "waiting state must not offer a start CTA");
});

test("(f) ReadinessKit renders from shared enums only (no local readiness math)", () => {
  assert.match(readinessKitSrc, /from "@\/lib\/readiness\/model"/);
  assert.match(readinessKitSrc, /bannerStateFor\(readiness\)/);
  assert.match(readinessKitSrc, /syncDisplayFor\(entry\)/);
  assert.match(readinessKitSrc, /requirementChipMetaFor\(entry, required\)/);
  // The Ready CTA only renders when the SERVER says canStart.
  assert.match(readinessKitSrc, /readiness\.canStart && Boolean\(onStartBaseline\)/);
});

// ─────────────────────────────────────────────────────────────────────────────
// (g) i18n — every key the new surfaces reference exists (no hardcoded copy).
// ─────────────────────────────────────────────────────────────────────────────

test("(g) new mobile.pages keys exist", () => {
  const careTeam = en.mobile.pages.careTeam;
  for (const key of ["duePlaceholder", "dueInvalid", "invitePartialRetry", "requirementSaved", "requirementFailed"]) {
    assert.equal(typeof careTeam[key], "string", `mobile.pages.careTeam.${key} missing`);
  }
  const rd = en.mobile.pages.readiness;
  for (const key of ["pickLearnerTitle", "pickLearnerBody", "backHome", "backTo", "openCareTeam", "historyBlockersIntro", "waiveReasonA11y"]) {
    assert.equal(typeof rd[key], "string", `mobile.pages.readiness.${key} missing`);
  }
  const home = en.mobile.pages.parentHome;
  for (const key of ["baselineWaitingEyebrow", "baselineWaitingTitle", "baselineWaitingBody", "baselineWaitingCta", "baselineWaitingReassurance"]) {
    assert.equal(typeof home[key], "string", `mobile.pages.parentHome.${key} missing`);
  }
});

test("(g) reused shared namespaces carry every leaf the mobile screens reference", () => {
  const pr = en.parent.readiness;
  for (const key of ["title", "subtitle", "asOf", "error", "actionFailed"]) {
    assert.equal(typeof pr[key], "string", `parent.readiness.${key} missing`);
  }
  for (const key of ["requiredTitle", "optionalTitle", "optionalNeverBlocks", "emptyRequired", "dueBy", "documentRow", "unnamedMember"]) {
    assert.equal(typeof pr.gates[key], "string", `parent.readiness.gates.${key} missing`);
  }
  for (const key of ["remind", "reminded", "waive", "reinstate", "working"]) {
    assert.equal(typeof pr.actions[key], "string", `parent.readiness.actions.${key} missing`);
  }
  for (const key of ["title", "reasonLabel", "reasonUnavailable", "reasonEnough", "reasonOther", "noteLabel", "consequence", "reversible", "confirm", "cancel"]) {
    assert.equal(typeof pr.waiveSheet[key], "string", `parent.readiness.waiveSheet.${key} missing`);
  }
  for (const key of ["title", "show", "hide", "empty", "canStartYes", "canStartNo", "canFinalizeYes", "canFinalizeNo", "policyVersion", "error"]) {
    assert.equal(typeof pr.history[key], "string", `parent.readiness.history.${key} missing`);
  }
  // Member-status enum labels — one per design-doc-03 status.
  for (const status of ["not_invited", "invited", "accepted", "in_progress", "submitted_sync_pending", "submitted_sync_failed", "completed", "declined", "expired", "suspended", "revoked", "invalid", "waived"]) {
    assert.equal(typeof pr.memberStatus[status], "string", `parent.readiness.memberStatus.${status} missing`);
  }
  for (const key of ["submittedSyncing", "submittedSyncingNote", "confirmedCounted", "syncFailed"]) {
    assert.equal(typeof pr.evidence[key], "string", `parent.readiness.evidence.${key} missing`);
  }
  // Blocker humanization — the history list renders these leaves.
  for (const key of ["notInvited", "invitePending", "assessmentIncomplete", "declined", "inviteExpired", "suspended", "revoked", "documentMissing", "generic"]) {
    assert.equal(typeof pr.blockers[key], "string", `parent.readiness.blockers.${key} missing`);
  }
  // Care-team shared leaves (invite fields, toggle, readiness link).
  const ct = en.parent.careTeam;
  for (const key of ["requiredToggle", "requiredNote", "dueLabel", "sending", "invited", "invitedRequired"]) {
    assert.equal(typeof ct.step[key], "string", `parent.careTeam.step.${key} missing`);
  }
  for (const key of ["requirementLabel", "requirementDesc", "previewChange", "previewNoChange", "save", "saving", "orgManaged"]) {
    assert.equal(typeof ct.twoSwitches[key], "string", `parent.careTeam.twoSwitches.${key} missing`);
  }
  assert.equal(typeof ct.readinessLink, "string");
  for (const role of ["teacher", "caregiver", "therapist"]) {
    assert.equal(typeof en.team.roles[role], "string", `team.roles.${role} missing`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// due-date input parsing (invite form seam).
// ─────────────────────────────────────────────────────────────────────────────

test("parseDueDateInput: empty is a valid no-due-date; real dates round-trip; junk rejects", () => {
  assert.deepEqual(parseDueDateInput(""), { ok: true, iso: null });
  assert.deepEqual(parseDueDateInput("   "), { ok: true, iso: null });
  assert.deepEqual(parseDueDateInput("2026-09-01"), { ok: true, iso: "2026-09-01T00:00:00.000Z" });
  assert.deepEqual(parseDueDateInput("2026-02-31"), { ok: false }); // no silent roll-over into March
  assert.deepEqual(parseDueDateInput("2026-13-01"), { ok: false });
  assert.deepEqual(parseDueDateInput("tomorrow"), { ok: false });
  assert.deepEqual(parseDueDateInput("2026/09/01"), { ok: false });
});
