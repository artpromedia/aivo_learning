/**
 * Platform Admin copy, in one place.
 *
 * LANGUAGE POLICY — SUPERSEDED (unified language system, wave 6). Design
 * decision record 04.3 ("the control plane is English-only") is replaced: the
 * control plane now ships next-intl with the ten contract locales, resolved
 * from the PA-scoped `aivo_admin_locale` cookie (see src/i18n/request.ts).
 * The auth screens, shell chrome (banner, topbar, sidebar/rail/drawer,
 * command palette, notifications menu), the settings surface, the language
 * picker, and the shared authorization/error strings have MOVED to the
 * message catalogs in apps/platform-admin/messages/ under the `auth`, `shell`,
 * `settings`, `language`, and `errors` namespaces — none of those strings may
 * be reintroduced here.
 *
 * The namespaces below (permission, stepUp, audit, data, grid, lifecycle,
 * receipt, export, impersonation, destructive, env accessors beyond the badge)
 * are the REMAINING migration backlog for the ~40 console bodies: still
 * English, still centralized here so the sweep is enumerable. New console
 * copy belongs in the catalogs, not in this file.
 *
 * The customer admin app is unchanged: every string there is a next-intl key
 * under `admin.*` (doc 11). Nothing in this file may be imported by apps/web.
 *
 * Rules this file enforces by being the only source:
 *   · No claim the system cannot keep. The internal banner used to promise
 *     "Every action is audited" while audit emission was fire-and-forget; the
 *     truthful line is here and the per-action status rides on the receipt.
 *   · No silent absence. Every permission, freshness and audit state has copy
 *     that says what happened and what to do next.
 */

export const COPY = {
  /** The mandatory red band. */
  banner: {
    label: "AIVO INTERNAL CONTROL PLANE",
    body: "authorized platform staff only. Actions are recorded to the audit log.",
    /** Frameworks the control plane is operated under. */
    frameworks: "SOC 2 · FERPA · COPPA",
    breakGlass: (expiresAt: string, incidentRef: string) =>
      `BREAK-GLASS ACTIVE · expires ${expiresAt} · incident ${incidentRef}`,
    breakGlassNote: "Every action taken under break-glass is dual-logged and tagged on its receipt.",
  },

  /** Environment + scope chrome. */
  env: {
    production: "Production",
    staging: "Staging",
    sandbox: "Sandbox",
    regionLabel: (region: string) => `Region ${region}`,
    wrongEnvironmentTitle: "Not available in this environment",
    wrongEnvironmentBody: (operation: string, required: string, current: string) =>
      `${operation} runs only in ${required}. You are signed in to ${current}. Switch environments to continue — nothing was changed here.`,
  },

  /** Permission states (doc 12). */
  permission: {
    readOnlyTitle: "Read-only access",
    readOnlyBody: (grantor: string, grantedOn: string) =>
      `You have read-only access · granted by ${grantor} · ${grantedOn}`,
    readOnlyDisclosure: "What could Manage do?",
    narrowedChip: "Custom access",
    narrowedBody: (subtracted: number) =>
      `Your grant removes ${subtracted} console${subtracted === 1 ? "" : "s"} from the standard role. The full list is in Access & roles.`,
    deniedTitle: "You don't have access to this console",
    deniedBody: "Your operator role doesn't include it. Access & roles shows who can grant it.",
    revokedTitle: "Your access changed",
    revokedBody:
      "This console is no longer part of your grant, so its contents have been cleared from this page. Request renewal if you still need it.",
    revokedAction: "Request renewal",
    changedTitle: "Your permissions changed while this page was open",
    changedBody:
      "The server refused an action this page had already offered. Controls are disabled until you reload with your current access.",
    changedAction: "Reload with current access",
    expiredTitle: "This grant has expired",
    expiredBody: (expiredOn: string) => `Your time-boxed grant lapsed on ${expiredOn}.`,
  },

  /** Step-up (doc 10). */
  stepUp: {
    required: "Step-up required",
    chip: (minutes: number) => `Step-up ${minutes}m`,
    dialogTitle: (action: string) => `Verify to ${action}`,
    dialogBody: (scope: string) =>
      `This is a high-risk operation. Verification covers ${scope} for five minutes and is recorded with the action.`,
    expiredMidFlow: "Your verification expired. Verify again — your entries were kept.",
    passkey: "Use passkey",
    totp: "Use authenticator code",
    reasonLabel: "Reason (recorded)",
    ticketLabel: "Ticket / change reference",
  },

  /** Audit delivery status (doc 10 — replaces the old blanket claim). */
  audit: {
    pending: "Recording…",
    pendingHint: "Writing this action to the audit log.",
    confirmed: "Recorded",
    confirmedHint: (reference: string) => `Confirmed by the audit service · ${reference}`,
    delayed: "Recording delayed",
    delayedHint: "Recorded locally; delivery to the audit service is delayed and will retry.",
    failed: "Audit delivery failed",
    failedHint:
      "Operator attention required. Further high-risk operations are blocked for you until this is acknowledged; an ops incident has been opened.",
    acknowledge: "Acknowledge and open incident",
    blocked: "High-risk operations are blocked until the failed audit delivery above is acknowledged.",
  },

  /** Data honesty (doc 12 — a failed read is never a zero). */
  data: {
    live: "Live",
    stale: (asOf: string) => `As of ${asOf}`,
    partial: (missing: string) => `Partial — ${missing} unavailable`,
    estimated: "Estimated",
    unavailable: "Unavailable",
    unavailableHint: "This figure could not be read. It is not zero.",
    retry: "Retry",
    source: (service: string) => `Source: ${service}`,
    updated: (when: string) => `Updated ${when}`,
    methodology: "How this is calculated",
  },

  /** Grid (doc 14 §DataTable). */
  grid: {
    searchPlaceholder: (noun: string) => `Search ${noun}…`,
    addFilter: "Add filter",
    savedView: "Saved view",
    columns: "Columns",
    density: "Density",
    dense: "Dense",
    comfortable: "Comfortable",
    selected: (n: number) => `${n} selected`,
    selectRow: (name: string) => `Select ${name}`,
    openRow: (name: string) => `Open ${name}`,
    rowActions: (name: string) => `Actions for ${name}`,
    exportToWizard: "Export…",
    hiddenColumns: (columns: string[]) =>
      `${columns.length} column${columns.length === 1 ? "" : "s"} hidden by your access level (${columns.join(", ")}).`,
    range: (from: number, to: number, total: number | null) =>
      total === null
        ? `${from}–${to}`
        : `${from.toLocaleString()}–${to.toLocaleString()} of ${total.toLocaleString()}`,
    serverNote: "Server cursor · sorted and filtered server-side",
    perPage: (n: number) => `${n} / page`,
    previous: "Previous page",
    next: "Next page",
    emptyTitle: "Nothing here yet",
    emptyFiltered: "No records match your filters.",
    clearFilters: "Clear filters",
    errorTitle: "This list couldn't be loaded",
    permissionLimited: "Some rows are hidden by your access level.",
    partial: (missing: string) => `Showing partial results — ${missing} did not respond.`,
    loading: "Loading records",
  },

  /** Mutation lifecycle (doc 12). Success copy only after the server confirms. */
  lifecycle: {
    validating: "Checking…",
    submitting: "Saving…",
    accepted: "Started",
    acceptedHint: "The server accepted this. Track progress below.",
    succeeded: "Saved",
    partial: "Partly completed",
    failed: "Not saved",
    conflict: "Someone else changed this first",
    conflictActions: { review: "Review the difference", keep: "Keep mine", take: "Take theirs" },
    cancelled: "Cancelled",
    rolledBack: "Rolled back",
    timedOut: "No response yet",
    timedOutHint: "The operation may still have run. Check its status before retrying.",
    checkStatus: "Check status",
  },

  /** Operation receipt (doc 10). */
  receipt: {
    title: "Operation receipt",
    operationId: "Operation",
    action: "Action",
    resource: "Resource",
    scope: "Scope",
    actor: "Performed by",
    onBehalfOf: (name: string, org: string) => `Acting as ${name} · ${org}`,
    reason: "Reason",
    reference: "Reference",
    before: "Before",
    after: "After",
    result: "Result",
    at: "When",
    job: "Background job",
    followUp: "Next step",
    rollback: "Roll back",
    notReversible: (why: string) => `Not reversible — ${why}`,
    partialTable: "Per-item results",
    failedServices: "Services that did not respond",
    copyId: "Copy operation ID",
  },

  /** Export workflow (doc 10). */
  export: {
    title: "Export data",
    steps: [
      "Dataset",
      "Scope",
      "Fields",
      "Filters",
      "Estimate",
      "Reason",
      "Reference",
      "Handling",
      "Verify",
      "Submit",
    ],
    fieldRemoved: (policy: string) => `Removed by ${policy}`,
    estimate: (rows: number) => `About ${rows.toLocaleString()} rows`,
    estimateOverThreshold: (threshold: number) =>
      `This is above the ${threshold.toLocaleString()}-row review threshold — narrow the scope or the export will be held for review.`,
    retentionAck:
      "I understand this file contains regulated data, expires automatically, and that every download is recorded.",
    blocked: (policy: string) => `Blocked by ${policy}.`,
    jobQueued: "Queued",
    jobGenerating: "Generating",
    jobReady: "Ready",
    jobFailed: "Failed",
    jobExpired: "Expired",
    jobCancelled: "Cancelled",
    jobAwaitingReview: "Awaiting review",
    downloadExpires: (minutes: number) => `Download link expires in ${minutes} minutes`,
    downloadAudited: "Each download is recorded on the receipt.",
    reRequest: "Request again",
  },

  /** Impersonation (doc 05 + flows #9/#10). */
  impersonation: {
    chip: (name: string) => `Acting as ${name}`,
    band: (name: string, org: string, endsAt: string) =>
      `IMPERSONATING ${name} · ${org} · ends ${endsAt}`,
    end: "End session",
    startTitle: "Start an impersonation session",
    scopeReadOnly: "Read-only",
    scopeFull: "Full",
    durationLabel: "Duration (maximum 60 minutes)",
    caseRefLabel: "Support case reference",
    endedReceipt: (actions: number) =>
      `Session ended · ${actions} action${actions === 1 ? "" : "s"} taken while acting`,
  },

  /** Destructive confirmation (flow #1 pattern). */
  destructive: {
    typedNameLabel: (name: string) => `Type ${name} to confirm`,
    typedNameMismatch: "That doesn't match.",
    impactHeading: "What this does",
    recoveryHeading: "How to undo it",
    cancel: "Cancel",
  },
} as const;

export type PlatformCopy = typeof COPY;
