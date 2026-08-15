/**
 * Platform Admin copy, in one place.
 *
 * The control plane is **English-only by documented policy** (design decision
 * record 04.3): it serves AIVO staff on one host, and shipping a translation
 * runtime into an app whose whole job is to be visibly, unmistakably internal
 * buys nothing. The policy is a decision, not an accident — so the copy lives
 * here rather than inline, and adding locales later is a swap of this module's
 * accessors, not a sweep through 40 consoles.
 *
 * The customer admin app is the opposite: every string there is a next-intl key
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

  /** Model Operations shared strings (EduCore Production handoff, specs 03/04/06). */
  modelOps: {
    /** Failed-read panel: names the reason code beside this line. */
    unavailableTitle: "This feed could not be read",
    unavailableBody: "Nothing here is real data. It is not zero.",
    /** Blocking verdicts (spec 03) — never neutral, never averaged away. */
    blockingVerdictHint:
      "Blocking for traffic stages — not-run and insufficient evidence are never neutral.",
    hardGateFailHint: "A failed hard gate DISQUALIFIES the candidate — no aggregate score exists.",
    hardGateDidNotRunHint: "did_not_run disqualifies exactly like fail — never a neutral gap.",
    disqualified: "DISQUALIFIED — hard gate failed",
    disqualifiedBody:
      "No aggregate score is computed or displayed for this candidate. Later reviews show “did not run”, never implied success.",
    /** Route-mix / traffic honesty. */
    noTraffic: "no traffic in the window — not a zero mix",
    /** Guarded-action language (spec 04). */
    reasonLabel: (minChars: number, storedOn: string) =>
      `Reason (required, ≥ ${minChars} characters — recorded on ${storedOn} and the audit event)`,
    secondApproverLabel: "Second approver (must be a different operator)",
    noSelfApproval:
      "No AI process may approve, select or promote itself — approver identity must be a human operator, enforced server-side.",
    receiptPromise:
      "After execution a receipt (event · actor · timestamp) renders from the server's response — never from an assumption.",
    rolesFooter: (roles: string) => `Roles that may perform this: ${roles}`,
    /** Console footers. */
    footerReadOnlyAudit:
      "Read access: every model-ops role including Read-Only Auditor · records are immutable and signature-chained.",
    footerIndependentReads:
      "Cards report independently — one plane's failure never recolors a neighbour.",
    /** Not-served backends (honest absence, intel/policy pattern). */
    notServedCapacity:
      "No service exposes GPU capacity telemetry yet. Every figure on this console is Unavailable — it is not zero.",
    notServedIncidents:
      "No incident service exposes a model-ops incident feed yet. An empty table would read as “all clear” — this console refuses to imply that.",
    /** Aggregate claims are exact counts, never rounded up (spec 06 §10). */
    tutorsReady: (ready: number, total: number) => `${ready} of ${total} production-ready`,
    /** Foundation candidates (screen 02) + tri-state terms (spec 03). */
    termUnverifiedHint:
      "unverified fails closed exactly like prohibited — a right is never assumed permissive.",
    termUnknownHint: (word: string) =>
      `“${word}” is not in the tri-state terms vocabulary — treated as unverified (fail closed).`,
    securityNotRun: "not run",
    securityNotRunHint: "No security review recorded — the absence of a review is never a pass.",
    compatNotRun: "not run",
    compatNotRunHint: "No compatibility report recorded — unverified support is not support.",
    evalNotRun: "not run",
    evalNotRunHint: "No candidate evaluation recorded — not-run blocks, it is never neutral.",
    candidateNoDeploy: "No deploy action exists for a candidate.",
    candidateRegisterNote:
      "Registration records identity and intent only — no field grants any right or approval.",
    candidateDetailUnavailable:
      "The candidate detail could not be read. Nothing here is real data — it is not an empty record.",
    decisionHistoryEmpty: "No human decisions recorded yet — the candidate state is derived, the history is this list.",
    eventsEmpty: "No registry events served for this candidate.",
    /** Guarded-action honesty lines (spec 04). */
    actingAs: (name: string) =>
      `Acting as ${name} — recorded as updated-by and on the audit event.`,
    stepUpGuardedLine:
      "This decision is step-up guarded server-side — if a fresh verification is required, the step-up dialog opens and the action retries with the grant recorded beside it.",
    roleGatedLine: (roles: string) =>
      `No step-up is required — this action is role-gated (${roles}) and the actor is recorded.`,
    noReceiptBlock:
      "The server response carried no receipt block — the write may still have landed; check the audit console.",
    typedPhraseTo: (phrase: string) => `Type ${phrase} to arm`,
    /** Bake-offs (screen 03). */
    bakeoffGatesNotEvaluated:
      "Hard gates have not been evaluated on this bake-off yet — a missing gate row is not a pass.",
    bakeoffDimsNone:
      "No comparative dimensions recorded — dimensions exist only for candidates that passed every hard gate.",
    bakeoffFloorsNone: "No per-tutor floor scores recorded for this bake-off.",
    bakeoffFloorCaption:
      "Floor ≥ 75 per tutor — a large-tutor average may not hide a per-tutor miss.",
    bakeoffNoDecision:
      "No selection decision recorded — selection is a human decision with recorded rationale, never inferred from scores.",
    bakeoffRerunPins:
      "the same pins, a new run id — prior scorecards stay immutable and visible. No serving traffic, no learner impact, no candidate state changes until reviewers act on the new run.",
    /** Overview — primary model vs candidates panel (screen 01). */
    primaryUnknown:
      "The serving plane could not be read — the current primary model is unknown, not absent.",
    primaryNoProduction:
      "No active production deployment — a truthful absence from the serving plane, not an outage signal.",
    candidatesNotEducore: "Candidate models — not AIVO EduCore",
    /** Incidents (spec 12, screen 15). */
    incidentsEmpty: "No incidents on record — a truthful zero from the incident service.",
    incidentTypeUnknown: (t: string) => `“${t}” is not in the 17-type incident vocabulary`,
    incidentTypeNotServed: "incident type not served — not classified",
    incidentImpactNotRecorded:
      "Learner impact was not recorded by the incident service — an absence, not “no impact”.",
    incidentPirRule:
      "Post-incident review is required before related traffic raises resume.",
    sessionImpactUnavailable: "Active-session impact could not be read — it is not zero.",
    rollbackNotRecorded: "not recorded — not “not taken”",
    /** Audit & governance (spec 12, screen 16). */
    auditEmpty: "No model-ops audit events on this page — a truthful zero from the audit service.",
    chainVerified: (failures30d: number | null) =>
      failures30d == null
        ? "Chain verified · delivery-failure count unavailable"
        : `Chain verified · ${failures30d} delivery failure${failures30d === 1 ? "" : "s"} (30d)`,
    chainUnavailable:
      "Chain verification unavailable — the chain is not known to be intact, and not known to be broken.",
    auditExportTitle: "Export runs through the audited export queue",
    auditExportBody:
      "There is no synchronous download from this console. An export request queues an audited export job — actor, scope, filters and reason are recorded on the job and on the audit chain, and the packaged result is delivered through the Exports console.",
    auditFiltersLocalNote:
      "Filters apply to the events on this page — the server cursor stays authoritative.",
    signatureNotServed: "signature state not served — not assumed signed",
    /** Training data governance (screen 04, spec 05/09). */
    coverageFloorsCaption:
      "across approved manifests · floors: grade ≥ 80% · functioning-level ≥ 80% · tool ≥ 80% · safety ≥ 95%",
    coverageBelowFloor: (n: number) => `${n} tutor${n === 1 ? "" : "s"} below floor`,
    coverageNotMeasured: (n: number) =>
      `${n} tutor${n === 1 ? "" : "s"} with unmeasured floors — a floor never passes on absent evidence`,
    coverageCellNotMeasured: "not measured — not a zero",
    coverageTutorMissing: "no coverage row served for this tutor — an absence, not zero examples",
    manifestReportNotRun: "report not run — never implied clean",
    manifestDetailUnavailable:
      "The manifest detail could not be read. Nothing here is real data — it is not an empty record.",
    revocationImpactUnavailable:
      "Campaign impact could not be read — affected campaigns are unknown, not zero.",
    revocationImpactNone: "No campaign pins this manifest — a truthful zero from the campaigns read.",
    revocationImpactNames: (ids: string) => `Revoking interrupts and names: ${ids}`,
    /** Training campaigns (screen 05, spec 05/07). */
    campaignRecipesFooter:
      "Recipes: candidate_qlora_screen · continued_pretraining · supervised_fine_tuning · preference_training · distillation · full_parameter_finalist · quantization · evaluation_only. No completion time is shown unless the backend supplies a measured estimate.",
    campaignSelectRow: "Select a campaign to inspect its run detail.",
    campaignRunNotServed:
      "No run-progress block served for this campaign — every metric below is an absence, not zero.",
    campaignMetricNotReported: "not reported — not a zero",
    campaignPollNote:
      "Progress arrives by server events (SSE) or this console's poll — the UI never extrapolates between events.",
    /** Campaign-builder wizard (spec 07). */
    wizardTitle: "New training campaign",
    wizardDraftLine: (draftId: string | null) =>
      draftId == null
        ? "Draft — id assigned by the server at submission · nothing runs until two approvers sign · every pin lands on the audit event"
        : `Draft ${draftId} · nothing runs until two approvers sign · every pin lands on the audit event`,
    wizardStepOf: (n: number) => `Step ${n} of 10`,
    wizardPurposeLabel:
      "Purpose (required, ≥ 8 characters — recorded on the campaign and its audit event)",
    wizardCostLabel: "Maximum campaign cost (USD)",
    wizardNoMeasuredEstimate: "no measured estimate — the backend supplies one at queue time",
    wizardCostSemantics:
      "At the cap the run auto-cancels — latest checkpoint retained 30 days, approvers notified, cost recorded as failed-job spend.",
    wizardStorageFixed: (uri: string) => `Storage is fixed to ${uri} — content-addressed, never a git path.`,
    wizardBlockersHeading: "Blockers — Launch stays disabled and the server refuses regardless",
    wizardNoBlockers: "No blockers — ready for approval",
    wizardAck:
      "I understand this submits a draft for two-person approval, reserves no GPU until both approvals land, and records me as the requester — the requester cannot self-approve.",
    wizardReadOnly: "Read-only access — you can review this draft but not submit it.",
    wizardFooterNote:
      "Recipes pin their stage plan · estimates are measured or absent · a draft can be discarded without an audit trail, a submission cannot",
    wizardSubmittedTitle: "Submitted — awaiting human approval",
    wizardSubmittedBody:
      "The draft is not queued and not training. It becomes queued only when both approvers sign.",
    wizardApproversRow:
      "ML Platform lead + Release Approver — two distinct humans; the requester cannot self-approve",
    wizardStepUnavailable: (what: string) =>
      `The ${what} read failed — only this step is disabled by it. Nothing here is real data.`,
    wizardSupersededReasonLabel:
      "Reason for selecting a superseded suite (recorded on the campaign)",
    wizardNotSelectable: (state: string) => `not selectable — ${state}`,
    /** Evaluations & scorecards (screen 08, spec 05 row 12). */
    scorecardDetailUnavailable:
      "The scorecard could not be read. Nothing here is real data — it is not an empty scorecard.",
    scorecardWarningsNeverAverage: "Warnings carry remediation owners and never average away.",
    certExactCountRule:
      "Aggregate claims are exact per-tutor counts — “all” is never asserted, not even at 14 of 14.",
    certNoVerdict: "no verdict",
    certNoVerdictHint:
      "The wire served no verdict for this tutor — missing is blocking, never neutral.",
    certPerTutorNotServed:
      "Per-tutor verdicts were not served — every tutor is blocked from traffic stages until certified. Missing is blocking, never neutral.",
    certBlockingCallout: (names: string) =>
      `${names}: blocking verdict → BLOCKED for all traffic stages. Not-run and insufficient evidence are never neutral.`,
    iepSeparateHeading: "IEP Agent (separate, stricter)",
    iepSeparateNote:
      "A separate, stricter certification — never a 15th tutor. A canary percentage never applies to IEP work; IEP routes refuse artifacts lacking current IEP certification.",
    iepNotServed:
      "IEP Agent verdict not served — IEP routes stay blocked; an absence is never a certification.",
    certMatrixNotServed: "not served — a certification claim is never assumed",
    requestEvaluationBody:
      "The same pins — artifact digest, suite, corpus, runtime — under a new evaluation run id. Prior scorecards stay immutable and visible.",
    /** Model artifact registry (screen 09, spec 05 row 13). */
    artifactDetailUnavailable:
      "The artifact record could not be read. Nothing here is real data — it is not an empty registry row.",
    artifactStageUnread:
      "The serving plane could not be read — deployment stage unknown, not “not deployed”.",
    artifactNotDeployed: "not deployed — a truthful absence from the serving plane",
    artifactDigestAbsent: "absent — never implied",
    lineageTwinCaption: "rendered as sequence and table — both accessible as text",
    lineageFailClosed:
      "Unknown lineage is not deployable — the validator fails closed on any absent field.",
    artifactActionsFooter:
      "Actions per artifact: compare · download permitted metadata · register for deployment · revoke · retire — revoke and retire are guarded with campaign/deployment impact shown",
    artifactOpenLineage: "Open a row to inspect lineage",
    /** Deployment ladder (spec 08, screens 10/11). */
    ladderEmptyStage: (stage: string) => `No active ${stage}`,
    ladderNoStageReport:
      "no prior report served for this stage — an absence, never implied history",
    ladderKillRollbackRule:
      "Kill and roll back are reachable from every deployment card — never behind a promotion gate.",
    ladderRolloutSemantics:
      "Learner-hash admission — raising only adds learners; lowering removes above the new percent at next session open; running sessions always finish their lesson.",
    ladderCanaryIsProduction:
      "Raising canary to 100% IS the production promotion — there is no separate action.",
    ladderIepIgnoresCanary:
      "IEP-class routes ignore canary percent entirely — certified artifact only.",
    ladderPollNote:
      "Metrics refresh on a 15-second poll — every figure is the last server-reported value, stamped with its read time. The UI never extrapolates between reads.",
    ladderUnlistedStage: (stage: string) =>
      `“${stage}” is not in the ladder stage vocabulary — shown as itself, never coerced onto a known stage.`,
    activeSessionsUnavailable: "active sessions could not be read — it is not zero",
    gatesEvaluatedLive:
      "evaluated live before the confirm opens — unmet gates are shown, not hidden",
    gatesUnmetHeading: (n: number) =>
      `${n} unmet gate${n === 1 ? "" : "s"} — the server will refuse without a recorded Release-Approver exception`,
    gatesAllMet: (n: number) =>
      `All ${n} gates met on this read — the server re-evaluates and refuses independently regardless.`,
    gatesUnavailable:
      "Promotion gates could not be read — unknown gates are not passed gates. The server evaluates and refuses independently.",
    gatesUnmetNote: (n: number) =>
      `${n} gate${n === 1 ? "" : "s"} unmet. The confirm can still be opened to review impact — the action itself stays blocked server-side until gates pass or a Release Approver records an explicit exception.`,
    gateExceptionLabel:
      "Release-Approver exception reference (EX-…, required while gates are unmet — lands on the receipt)",
    gateExceptionMalformed: "An exception reference starts with EX-.",
    percentLabel: "Target percent",
    /** Routing policy (spec 10, screen 13). */
    routingSpecialistNone: "not deployed (optional)",
    routingBlockedWord: "BLOCKED",
    routingBlockedHint:
      "disabled route with deterministic-only fallback — no model traffic is admitted for this scope",
    routingDeterministicOnly: "deterministic only",
    routingNotServedField: "not served",
    routingProhibitedHeading: "Prohibited routing dimensions — enforced in the policy schema",
    routingProhibitedBody:
      "Routing may never key on disability, diagnosis, race, ethnicity, religion, gender, socioeconomic status or any sensitive attribute. Policy validation rejects such predicates at draft time; the audit log records the rejected draft. Functioning-level adaptation happens inside the lesson runtime — never by switching models on protected traits.",
    routingNoOverride:
      "Server-controlled routing only. Learner and parent apps cannot choose a model, and no client-supplied model override exists.",
    routingSupersededBanner: (version: string) =>
      `${version} is superseded — a read-only historical record. The applied policy governs traffic.`,
    routingDraftBanner: (version: string) =>
      `${version} is a draft — it governs no traffic until validated, diffed, justified and applied.`,
    routingRejectionHeading: "Validator rejection — shown verbatim from the server, recorded on the audit log",
    routingMirrorNote:
      "Client mirror of the closed predicate allowlist — the server's schema validation is authoritative and rejects independently.",
    routingMirrorClean: "No issues found by the client mirror — the server validates again on draft and on apply.",
    routingDiffEmpty: "No rule changes against the applied policy.",
    routingAppliedFooter: (version: string, actor: string, when: string | null) =>
      `Policy changes are versioned, diffed and step-up gated · current ${version} applied${when ? ` ${when}` : ""} by ${actor}`,
    routingNoAppliedFooter:
      "Policy changes are versioned, diffed and step-up gated · no applied policy in this read",
    routingJustifyLabel:
      "Justification (required, ≥ 8 characters — recorded on the policy version and the audit event)",
    /** Tutor readiness (spec 09, screen 12). */
    tutorsNotAllSuffix: "not “all ready”",
    tutorsExactRule:
      "No aggregate “all tutors ready” banner exists unless every tutor satisfies the exact claim.",
    tutorsControlsElsewhere:
      "Per-tutor pause / kill / traffic actions live in the Tutor operations console — this matrix deep-links, it never duplicates them.",
    tutorsBlockedEvidence: "blocking evidence:",
    tutorsSameArtifactRule:
      "The same artifact can be production-ready for one tutor and blocked for another.",
    datasetUnread: "coverage read unavailable — dataset readiness is unknown, not ready",
    datasetMissingRow: "no coverage row served for this tutor — an absence, not readiness",
    scorecardUnread: "scorecards read unavailable — the certification state is unknown, not passed",
    scorecardNoVerdict: "no verdict served — missing is blocking, never neutral",
    routeUnread: "routing read unavailable — the serving route is unknown",
    routeNoAppliedPolicy: "no applied routing policy in this read",
    routeNoRule: "no enabled rule names this tutor in the applied policy",
    specialistNone: "no specialist — the EduCore primary serves this tutor",
    toolFailureNotInstrumented: "tool-failure rate is not yet instrumented — not a zero",
    safetyIncidentsUnavailable: "open-incident count could not be read — it is not zero",
    invalidActionNoTraffic: "no traffic in the window — not a zero rate",
    tutorHistoryNotServed:
      "No service exposes per-tutor readiness history yet. The lifecycle row below is the persisted head of that history — the rest is absent, never invented.",
    tutorNotInMatrix: (key: string) =>
      `“${key}” is not in the served readiness matrix — an absence from tutor-svc, not a new tutor.`,
    tutorScorecardRefsEmpty:
      "No scorecard names a verdict for this tutor — missing is blocking, never neutral.",
    /** IEP Agent section (spec 09) — separate, stricter, never a 15th row. */
    iepSectionHeading: "IEP Agent — separate, stricter certification",
    iepNeverFifteenthRow:
      "The IEP Agent is never a 15th tutor row. Its certification is separate and stricter: certified-artifact pinning, mandatory human review, and no canary semantics — a canary percentage never applies to IEP work.",
    iepHumanReview:
      "Every IEP draft passes mandatory human review before it reaches a family — the certification requires it; no rollout percent changes that.",
    iepCertifiedServing: (ref: string) => `certified artifact serving · pinned to ${ref}`,
    iepNoCertifiedServing:
      "No certified IEP artifact matches an active deployment in this read — IEP routes stay blocked; an absence is never a certification.",
    iepPinUnread:
      "The scorecards or deployments read failed — the IEP pin is unknown, not unpinned.",
    /** GPU capacity & cost (spec 11, screen 14). */
    capacityPlanesRule:
      "Training, evaluation and inference report separately — no single utilization number exists on this console.",
    capacityWarnWhileGreen:
      "Warning states are conservative — a warning renders even while every SLO is green.",
    capacityWarningUnknown: (w: string) =>
      `“${w}” is not in the 7-state capacity warning vocabulary — shown as itself.`,
    capacityPlaneNotServed: (plane: string) =>
      `No ${plane}-plane snapshot in this read — an absence, never folded into another plane.`,
    capacityPoolMetricAbsent: "not reported — not a zero",
    capacityNoWarnings: "No warnings on this plane — a served, truthful zero.",
    capacityEstimatesRule: "Estimates are measured from suite history — never invented.",
    capacityCostSideBySide: "self-hosted vs hosted — side by side, never blended",
    costByTutorNotServed:
      "Per-tutor inference cost is not served by any backend yet — every figure is an absence, not zero.",
    costByTenantNotServed:
      "Per-tenant inference cost is not served by any backend yet — every figure is an absence, not zero.",
    costByTenantAggregateOnly:
      "Cost by tenant is aggregate-only at platform scope — no learner-level data exists on this console.",
    capacityBudgetNotServed: "budget and MTD spend are not served — not zero spend",
  },
} as const;

export type PlatformCopy = typeof COPY;
