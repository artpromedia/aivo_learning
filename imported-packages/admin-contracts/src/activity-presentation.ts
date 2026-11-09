/**
 * Customer-safe district activity presentation (WS-H).
 *
 * The recent-activity feed used to pick a subtitle from ARBITRARY JSON
 * detail fields (`details.subtitle ?? details.schoolName ?? actorName`) and
 * prettify unknown action codes into title-case English. Two failure
 * modes: any writer's stray detail field walked straight onto a customer
 * dashboard (identifier/PII leak path), and internal/security actions were
 * one log-write away from a customer feed.
 *
 * This module is the ALLOWLIST — the single contract for what a district
 * administrator may see:
 *   - only actions present in {@link DISTRICT_ACTIVITY_PRESENTATIONS}
 *     appear in customer feeds; anything else (including future actions
 *     nobody classified) is EXCLUDED by default;
 *   - a subtitle can come only from that action's `subtitleFields`, in
 *     order, and must be a plain string — no other detail key can leak;
 *   - security/internal actions are structurally excludable via
 *     {@link EXCLUDED_ACTION_PATTERNS} even if someone adds them to the
 *     allowlist by mistake (patterns win);
 *   - customer-visible titles are localized by the WEB from the action
 *     code (`admin.dashboard.activity.action.<code>`); the English
 *     `fallbackTitle` here is the compat fallback for unlocalized codes
 *     and for non-web consumers — it contains no interpolated details.
 */

export interface ActivityPresentationRule {
  /** Stable glyph key the web maps to an icon. */
  icon: "sync" | "user" | "report" | "shield" | "school" | "default";
  /**
   * Detail fields that may surface as the subtitle, in preference order.
   * Values must be plain strings; everything else is ignored.
   */
  subtitleFields: readonly string[];
  /** English compat title — localization key is derived from the action code. */
  fallbackTitle: string;
}

/** Actions a district administrator may see, and exactly how. */
export const DISTRICT_ACTIVITY_PRESENTATIONS: Record<string, ActivityPresentationRule> = {
  "sis.sync.completed": {
    icon: "sync",
    subtitleFields: ["schoolName", "connectorLabel"],
    fallbackTitle: "SIS sync completed",
  },
  "sis.sync.failed": {
    icon: "sync",
    subtitleFields: ["schoolName", "connectorLabel"],
    fallbackTitle: "SIS sync needs attention",
  },
  "admin.invited": {
    icon: "user",
    // Deliberately none: the invitee's email/name is not dashboard copy.
    subtitleFields: [],
    fallbackTitle: "New admin invited",
  },
  "admin.invite.accepted": {
    icon: "user",
    subtitleFields: [],
    fallbackTitle: "Admin invitation accepted",
  },
  "report.generated": {
    icon: "report",
    subtitleFields: ["reportName"],
    fallbackTitle: "District report generated",
  },
  "compliance.check.passed": {
    icon: "shield",
    subtitleFields: [],
    fallbackTitle: "Compliance check passed",
  },
  "compliance.evidence.added": {
    icon: "shield",
    subtitleFields: ["controlLabel"],
    fallbackTitle: "Compliance evidence added",
  },
  "school.created": {
    icon: "school",
    subtitleFields: ["schoolName"],
    fallbackTitle: "School added",
  },
  "branding.updated": {
    icon: "report",
    subtitleFields: [],
    fallbackTitle: "Branding updated",
  },
  "learners.imported": {
    icon: "school",
    // Counts only — never names.
    subtitleFields: ["schoolName"],
    fallbackTitle: "Learner roster imported",
  },
  "settings.updated": {
    icon: "report",
    subtitleFields: [],
    fallbackTitle: "District settings updated",
  },
};

/**
 * Actions that must NEVER reach a customer feed, whatever the allowlist
 * says: security posture, impersonation traces, token/credential
 * lifecycle, platform-internal operations. Checked BEFORE the allowlist.
 */
export const EXCLUDED_ACTION_PATTERNS: readonly RegExp[] = [
  /^security\./,
  /^impersonation\./,
  /^scim\./,
  /^token\./,
  /^api[._-]?key/i,
  /^platform\./,
  /^internal\./,
  /^audit\./,
  /^step[._-]?up/i,
];

export interface SafeActivityRow {
  id: string;
  /** Machine code — the web localizes from it. */
  action: string;
  icon: ActivityPresentationRule["icon"];
  /** English compat title (no detail interpolation). */
  title: string;
  /** Allowlisted plain-string detail, or null. */
  subtitle: string | null;
  actorName: string | null;
  createdAt: string;
}

/** True when the action may appear in a customer feed at all. */
export function isCustomerVisibleActivity(action: string): boolean {
  if (EXCLUDED_ACTION_PATTERNS.some((p) => p.test(action))) return false;
  return Object.prototype.hasOwnProperty.call(DISTRICT_ACTIVITY_PRESENTATIONS, action);
}

/**
 * Project one raw activity row through the allowlist. Returns null when
 * the action is not customer-visible. Detail values pass only when they
 * are plain, non-empty strings under an allowlisted key for THIS action.
 */
export function presentDistrictActivity(row: {
  id: string;
  action: string;
  actorName?: string | null;
  details?: unknown;
  createdAt: string;
}): SafeActivityRow | null {
  if (!isCustomerVisibleActivity(row.action)) return null;
  const rule = DISTRICT_ACTIVITY_PRESENTATIONS[row.action];
  let subtitle: string | null = null;
  const details =
    row.details && typeof row.details === "object" && !Array.isArray(row.details)
      ? (row.details as Record<string, unknown>)
      : {};
  for (const field of rule.subtitleFields) {
    const value = details[field];
    if (typeof value === "string" && value.trim().length > 0) {
      subtitle = value.trim().slice(0, 120);
      break;
    }
  }
  return {
    id: row.id,
    action: row.action,
    icon: rule.icon,
    title: rule.fallbackTitle,
    subtitle,
    actorName: typeof row.actorName === "string" && row.actorName.trim() ? row.actorName : null,
    createdAt: row.createdAt,
  };
}

/** SQL-side exclusion list: allowlisted action codes, for bounded queries. */
export function customerVisibleActionCodes(): string[] {
  return Object.keys(DISTRICT_ACTIVITY_PRESENTATIONS).filter((a) => isCustomerVisibleActivity(a));
}
