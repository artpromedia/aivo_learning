/**
 * Mobile authoring on the canonical IEP record.
 *
 * The create wizard and the import review used to finish by writing the
 * legacy web-local draft. For a district on the canonical record those
 * writes are retired, so both finish here instead:
 *
 *   - `saveWizardToCanonical` opens the learner's canonical draft and saves
 *     what the wizard holds that the draft resource accepts — present levels,
 *     goals and accommodations — in one save bound to the draft's content
 *     hash, with a stable id per item so a retry is the same write.
 *   - `importReviewToCanonical` brings a fully reviewed import into that
 *     draft, exactly once.
 *
 * What the wizard collects that this resource does not hold is REPORTED,
 * never silently dropped: service lines, team members, eligibility and dates
 * are entered in the IEP workspace (services need session structure; the
 * team and eligibility are decisions with their own records).
 *
 * `not_enabled` means the district has not moved to the canonical record:
 * the caller keeps its existing path. Nothing here guesses that client-side.
 */
import {
  importIntoIepDraft,
  isCanonicalNotEnabled,
  resumeIepDraft,
  saveIepDraft,
  submitIepDraft,
} from "@mobile/lib/api/iepCanonical";

export interface WizardContent {
  learnerId: string;
  eligibilityPrimary: string;
  eligibilitySecondary: string;
  reviewDate: string;
  reevalDue: string;
  presentLevels: { area: string; text: string }[];
  goals: { domain: string; standard: string; text: string; baseline: string; target: string; measure: string }[];
  accommodations: { name: string; detail: string; kind: "accommodation" | "modification" }[];
  services: { name: string }[];
  signers: { personId: string; role: string }[];
}

/** Wizard content the canonical draft resource does not take. */
export type NotSavedHere = "services" | "team" | "eligibility" | "dates" | "modifications" | "goal_measures";

export type CanonicalAuthoringOutcome =
  | { kind: "not_enabled" }
  | { kind: "saved"; versionId: string; contentHash: string; submitted: boolean; notSavedHere: NotSavedHere[] }
  /** Items that lack a field the legal record requires; nothing was written. */
  | { kind: "incomplete"; gaps: string[] }
  | { kind: "refused"; code: "no_plan_head" | "not_case_manager" | "plan_in_force" | "draft_under_review" | "existing_draft" | "draft_incomplete" | "stale_version" | "failed"; issues?: string[] };

export type ItemIds = Record<string, string>;

/** iep-svc's draft-open refusals the wizard names; anything else is "failed". A 403 IEP_CAPABILITY_REQUIRED is a missing case-manager assignment, not a connection problem. */
function openRefusal(code: string | undefined): "no_plan_head" | "not_case_manager" | "plan_in_force" | "draft_under_review" | "failed" {
  if (code === "IEP_CAPABILITY_REQUIRED") return "not_case_manager";
  return code === "no_plan_head" || code === "plan_in_force" || code === "draft_under_review" ? code : "failed";
}

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/[x8]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const has = (v: string) => v.trim().length > 0;

/**
 * Save the wizard into the learner's canonical draft; `submit` also sends it
 * to team review. `ids` is the caller's map of stable item ids — keep it for
 * the life of the wizard so a retried save updates rather than duplicates.
 */
export async function saveWizardToCanonical(content: WizardContent, mode: "save" | "submit", ids: ItemIds): Promise<CanonicalAuthoringOutcome> {
  const opened = await resumeIepDraft(content.learnerId).catch(() => null);
  if (!opened || opened.status !== "success" || !opened.data) {
    if (isCanonicalNotEnabled(opened?.error)) return { kind: "not_enabled" };
    return { kind: "refused", code: openRefusal(opened?.error?.code) };
  }
  const draft = opened.data;
  const idFor = (slot: string) => (ids[slot] ??= uuid());

  const presentLevels = content.presentLevels.filter((p) => has(p.area) && has(p.text));
  const goals = content.goals.filter((g) => has(g.text));
  const accommodations = content.accommodations.filter((a) => has(a.name) && a.kind === "accommodation");

  // The legal record requires these on every new item. Name each gap; never fill one.
  const gaps: string[] = [];
  goals.forEach((g, i) => {
    for (const [field, value] of [["domain", g.domain], ["baseline", g.baseline], ["target", g.target]] as const) if (!has(value)) gaps.push(`goal ${i + 1}: ${field}`);
  });
  accommodations.forEach((a, i) => { if (!has(a.detail)) gaps.push(`accommodation ${i + 1}: detail`); });
  if (gaps.length > 0) return { kind: "incomplete", gaps };

  const sections = {
    presentLevels: presentLevels.map((p, i) => ({ id: idFor(`presentLevels:${i}`), area: p.area.trim(), narrative: p.text.trim() })),
    goals: goals.map((g, i) => ({ id: idFor(`goals:${i}`), statement: g.text.trim(), domain: g.domain.trim(), baselineStatement: g.baseline.trim(), targetStatement: g.target.trim() })),
    accommodations: accommodations.map((a, i) => ({ id: idFor(`accommodations:${i}`), name: a.name.trim(), description: a.detail.trim() })),
  };

  // Only ever write into a draft this wizard started, or one that is still
  // empty: a draft someone else has been authoring is continued in the
  // workspace, not appended to blindly from a phone.
  const mine = new Set(Object.values(ids));
  const foreign = ["presentLevels", "goals", "accommodations"].some((key) => (draft.content?.[key] ?? []).some((row) => !mine.has(String((row as { id?: unknown }).id))));
  if (foreign) return { kind: "refused", code: "existing_draft" };

  const saved = await saveIepDraft(draft.version.id, { expectedVersion: draft.contentHash, clientRequestId: idFor("save"), sections }).catch(() => null);
  if (!saved || saved.status !== "success" || !saved.data) {
    const code = saved?.error?.code;
    return { kind: "refused", code: code === "stale_version" || code === "draft_under_review" ? code : "failed" };
  }

  const notSavedHere: NotSavedHere[] = [];
  if (content.services.some((x) => has(x.name))) notSavedHere.push("services");
  if (content.signers.some((x) => has(x.personId))) notSavedHere.push("team");
  if (has(content.eligibilityPrimary) || has(content.eligibilitySecondary)) notSavedHere.push("eligibility");
  if (has(content.reviewDate) || has(content.reevalDue)) notSavedHere.push("dates");
  if (content.accommodations.some((a) => has(a.name) && a.kind === "modification")) notSavedHere.push("modifications");
  if (goals.some((g) => has(g.measure) || has(g.standard))) notSavedHere.push("goal_measures");

  if (mode === "save") return { kind: "saved", versionId: draft.version.id, contentHash: saved.data.contentHash, submitted: false, notSavedHere };

  const submitted = await submitIepDraft(draft.version.id, { expectedVersion: saved.data.contentHash }).catch(() => null);
  if (!submitted || submitted.status !== "success") {
    const code = submitted?.error?.code;
    if (code === "draft_incomplete") {
      const issues = (submitted?.error?.details as { issues?: string[] } | undefined)?.issues;
      return { kind: "refused", code: "draft_incomplete", issues: Array.isArray(issues) ? issues : [] };
    }
    // The save landed; only the hand-off to review did not.
    return { kind: "saved", versionId: draft.version.id, contentHash: saved.data.contentHash, submitted: false, notSavedHere };
  }
  return { kind: "saved", versionId: draft.version.id, contentHash: saved.data.contentHash, submitted: true, notSavedHere };
}

export type CanonicalImportOutcome =
  | { kind: "not_enabled" }
  | { kind: "imported"; imported: number; needsStructuredEntry: number }
  | { kind: "refused"; code: "no_plan_head" | "not_case_manager" | "plan_in_force" | "draft_under_review" | "review_incomplete" | "failed" };

/** Bring a reviewed import (`ingestionId`) into the learner's canonical draft. Idempotent on `clientRequestId`. */
export async function importReviewToCanonical(learnerId: string, ingestionId: string, clientRequestId: string): Promise<CanonicalImportOutcome> {
  const opened = await resumeIepDraft(learnerId).catch(() => null);
  if (!opened || opened.status !== "success" || !opened.data) {
    if (isCanonicalNotEnabled(opened?.error)) return { kind: "not_enabled" };
    return { kind: "refused", code: openRefusal(opened?.error?.code) };
  }
  const res = await importIntoIepDraft({ documentRef: ingestionId, versionId: opened.data.version.id, clientRequestId }).catch(() => null);
  if (!res || res.status !== "success" || !res.data) {
    return { kind: "refused", code: res?.error?.code === "review_incomplete" ? "review_incomplete" : "failed" };
  }
  return { kind: "imported", imported: res.data.imported, needsStructuredEntry: res.data.reviewItems.filter((i) => i.outcome === "needs_structured_entry").length };
}
