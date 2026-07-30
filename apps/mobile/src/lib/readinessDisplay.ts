/**
 * Baseline-readiness display seams for the mobile screens (ADR 0014, boards
 * 1b/1d/1j). PURE and alias-free — no React, no native imports, no path
 * aliases — so the whole mapping runs under plain `node --test`
 * (src/__tests__/baseline-readiness-parity.test.ts), exactly like
 * lib/assessmentSubmission.
 *
 * Behavioural readiness logic (banner state, gate visuals, waive
 * eligibility, consequence previews) deliberately does NOT live here: the
 * screens import the SHARED web view-model (@/lib/readiness/model) so web and
 * mobile can never disagree about what a requirement means. This module owns
 * only the mobile presentation lookups — i18n key ids and the 🔒/★/🏛 source
 * glyphs — plus the due-date input parsing for the invite form. The
 * source-kind mapping is duplicated from the web model by necessity (this
 * file must stay alias-free for node type-stripping) and is pinned against it
 * by a parity test, so drift fails CI instead of shipping.
 */

export type ReadinessSourceKind = "system" | "parent" | "org";

/** Requirement sources an organization (not the family) owns — mirror of the web model's ORG_SOURCES. */
export const ORG_REQUIREMENT_SOURCES = ["district", "school", "programme"] as const;

export function sourceKindFor(source: string): ReadinessSourceKind {
  if (source === "parent") return "parent";
  if ((ORG_REQUIREMENT_SOURCES as readonly string[]).includes(source)) return "org";
  return "system";
}

/** Board-notation source glyph: 🔒 system | ★ parent | 🏛 district/school/programme. */
export function sourceGlyphFor(kind: ReadinessSourceKind): string {
  return kind === "parent" ? "★" : kind === "org" ? "🏛" : "🔒";
}

/** i18n leaf (under parent.readiness) naming the blocking organization. */
export function orgLabelKeyFor(source: string): "banner.orgSchool" | "banner.orgProgramme" | "banner.orgDistrict" {
  if (source === "school") return "banner.orgSchool";
  if (source === "programme") return "banner.orgProgramme";
  return "banner.orgDistrict";
}

export interface RequirementChipMeta {
  /** i18n key under parent.readiness (chip.*). */
  labelKey: "chip.waived" | "chip.optional" | "chip.requiredParent" | "chip.requiredOrg" | "chip.requiredSystem";
  /** Source glyph rendered beside the label (never color-only). */
  glyph: string;
  /** Set when labelKey needs an {org} value: i18n key under parent.readiness. */
  orgLabelKey: "banner.orgSchool" | "banner.orgProgramme" | "banner.orgDistrict" | null;
  /** Whether the due-date second line renders (dueAt present, not waived). */
  showDue: boolean;
}

/**
 * Requirement chip derivation (design doc 05) — the same precedence the web
 * RequirementChip renders: waived > optional > required-by-source.
 */
export function requirementChipMetaFor(
  entry: { source: string; dueAt: string | null; completionStatus: string },
  required: boolean,
): RequirementChipMeta {
  const kind = sourceKindFor(entry.source);
  const waived = entry.completionStatus === "waived";
  const labelKey = waived
    ? "chip.waived"
    : !required
      ? "chip.optional"
      : kind === "parent"
        ? "chip.requiredParent"
        : kind === "org"
          ? "chip.requiredOrg"
          : "chip.requiredSystem";
  return {
    labelKey,
    glyph: sourceGlyphFor(kind),
    orgLabelKey: labelKey === "chip.requiredOrg" ? orgLabelKeyFor(entry.source) : null,
    showDue: Boolean(entry.dueAt) && !waived,
  };
}

/** The 5 banner states (board 1a/1d) → their parent.readiness title/body key ids. */
export const READINESS_BANNER_KEYS: Record<
  "ready" | "ready_optional_pending" | "waiting_for_required_inputs" | "needs_parent_decision" | "blocked_by_policy",
  { titleKey: string; bodyKey: string }
> = {
  ready: { titleKey: "banner.ready", bodyKey: "banner.readyBody" },
  ready_optional_pending: { titleKey: "banner.readyOptionalPending", bodyKey: "banner.readyOptionalPendingBody" },
  waiting_for_required_inputs: { titleKey: "banner.waiting", bodyKey: "banner.waitingBody" },
  needs_parent_decision: { titleKey: "banner.needsDecision", bodyKey: "banner.needsDecisionBody" },
  // Mobile surfaces no policy-owner directory, so the no-owner variant is the
  // honest title (never an invented name — web parity for the ownerless case).
  blocked_by_policy: { titleKey: "banner.blockedByPolicyNoOwner", bodyKey: "banner.blockedByPolicyBody" },
};

/**
 * Due-date input parsing for the invite form. RN ships no date picker here, so
 * the field is a plain `YYYY-MM-DD` input: empty is a valid "no due date";
 * anything else must be a REAL calendar date (round-trip checked, so
 * 2026-02-31 is rejected rather than silently rolling into March).
 */
export function parseDueDateInput(raw: string): { ok: true; iso: string | null } | { ok: false } {
  const value = raw.trim();
  if (value === "") return { ok: true, iso: null };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return { ok: false };
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  const roundTrips =
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(m) - 1 &&
    date.getUTCDate() === Number(d);
  if (!roundTrips) return { ok: false };
  return { ok: true, iso: date.toISOString() };
}
