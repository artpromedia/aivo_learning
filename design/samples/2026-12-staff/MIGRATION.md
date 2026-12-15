# Staff console migration

The integration branch at `c1b7db2c` has 80 staff pages under `apps/platform-admin/src/app/platform`, one test fixture and two sign-in pages under `app/login`. The sequence below covers all 82 staff-facing pages. It follows the team order in section 6.3 of the [staff brief](../../../docs/agent-handoff/platform-redteam-2026-12-13/staff-journeys/BRIEF.md). Phase A leaves product pages, routes and grants unchanged.

## How to use the list

Start each group after the owner approves the samples and the matching data is available. The linked sample illustrates a pattern for that row. It does not represent a live route or imply that every page has its own approved mockup.

- The **local presentation** column identifies what to replace inside the named component or page. Keep data reads, mutation guards, receipts, access checks and interaction logic. Retire a shared implementation only after its final caller moves.
- The **shared parts** column uses the public exports of `@aivo/admin-ui` and the proposed additions `Field`, `Dialog`, `RecordHeader`, `Timeline`, `ComposeLog`, `ApprovalStep` and `DeniedState`. Extend the existing `StatusPill` with an icon in Phase B. `TableHeader` supplies the toolbar. The host app renders semantic tables with scoped headings, sorting and equivalent phone rows.
- Every row also uses `DashboardState` for loading, empty, unavailable and partial data, and the shared permission treatment. Preserve visible, localized retry actions. A denied page contains no protected record. A read-only page keeps permitted information. Use [the staff glossary](GLOSSARY.md) in the host catalogue.
- Use 16 px body text, 14 px metadata, targets at least 44 px on both axes, field edges with at least 3:1 contrast and a 3 px focus ring offset by 3 px. Check keyboard order, focus return, error announcements and Arabic layout at 1440, 1024, 768 and 390 px. Use logical CSS properties, the official logo and the selected item as the only interface use of violet. Follow the approved D14 header without the red internal band.

## Shared layout and sign-in

The [adopted sign-in plan](../../../docs/agent-handoff/platform-redteam-2026-12-13/staff-journeys/one-console-plan.md) follows section 10. Staff pass Cloudflare Access and sign in with their password and MFA to reach `PlatformShell`. Use one shared sign-in frame, with a language picker and no internal band. The current SSO control stays until the service owner confirms route retirement. Do not change production identity settings from the screen.

Route changes belong to the approved build. Before retiring `PlaneFrame`, preserve the records, scoped notifications and restricted stages. Before retiring `WorkforceConsole`, account for access requests, assignments, sessions, refunds, reports, exports, cases, reviews, audit evidence, announcements, holds and connector changes. Keep the staff routes and check authorization for the password session as each area moves. Never grant access through visual changes.

The dashboard home and evidence page must follow the D14 releases. Reuse any completed D14 parts. Do not create a competing home or a second list. The rows below describe work at existing URL patterns. A lead detail page, a full case page, an organization record and new finance or reporting pages require separate routing and data approval.

## 1. Support and Care

| Order | Current route | Local presentation to replace | Shared parts | Pattern | What to preserve or change |
| ---: | --- | --- | --- | --- | --- |
| 01 | `/platform/support` | `AdminDataGrid`, `StatStrip`, `NewCaseDialog`, `CaseDrawer` | `CountTiles`, `TableHeader`, `Field`, `Dialog`, `RecordHeader`, `Timeline`, `ComposeLog` | [Support](index.html?page=support) | Show case number, age and assignee. Separate replies from internal notes. Keep the case version, resolution note and hand-off destination. |
| 02 | `/platform/tenants` | `AdminDataGrid`, `EditOrgDialog`, `TenantDrawer`, `Records` | `TableHeader`, `RecordHeader`, `Field`, `Dialog`, `Timeline` | [Organization](index.html?page=tenant) | Scope account search to the case. Carry the organization context into the record. Hide unavailable panes until their reads exist. |
| 03 | `/platform/learners` | `LearnerBoundary`, `LearnerProfileDrawer`, `LearnerProfileRevisions` | `DeniedState`, `RecordHeader`, `Field`, `ApprovalStep` | [Consent](index.html?page=consent) | Keep retired reads closed. Show learner context only within an authorized case. Preserve revision checks. |
| 04 | `/platform/impersonation` | `AdminDataGrid`, `StatStrip`, `ConfirmDialog` | `TableHeader`, `Field`, `Dialog`, `ApprovalStep` | [Consent](index.html?page=consent) | Start a support view from an eligible case. Preserve the reason, consent decision, expiry and audit. Care has no support view. |
| 05 | `/platform/impersonation/support-view-state` | `ConsoleNote`, `SupportSessionFacts`, `ConsentFacts` | `RecordHeader`, `StatusPill`, `Timeline` | [Consent](index.html?page=consent) | Show who can end a session and when it expires. Keep revocation failures visible. |
| 06 | `/platform/denied` | `DeniedState` | `DeniedState` | [Denied](index.html?page=denied) | Keep the original context. Name the page, the blocked role and who grants access. Omit protected details. Retain the fallback for unmapped roles. |

## 2. Sales and pilots

| Order | Current route | Local presentation to replace | Shared parts | Pattern | What to preserve or change |
| ---: | --- | --- | --- | --- | --- |
| 07 | `/platform/leads` | `Filters`, `LeadRow`, `SessionEndedCard` | `Field`, `Board`, `BoardCard`, `TableHeader`, `RecordHeader`, `Timeline`, `ComposeLog` | [Sales](index.html?page=sales) | Add search, assignment and a non-drag move action. Follow a lead to its contact, outreach and next step. |
| 08 | `/platform/leads/[leadId]/deal` | `QuoteBuilder`, `QuoteCard`, `OrderPanel`, `ReadFailure` | `RecordHeader`, `Field`, `Board`, `BoardCard`, `Timeline`, `ApprovalStep` | [Pipeline](index.html?page=pipeline) | Keep quote versions and acceptance evidence. Only a confirmed delivery can be marked sent. |
| 09 | `/platform/provision` | `Stepper`, `ProvisionResult` | `Field`, `RecordHeader`, `ApprovalStep` | [Provision](index.html?page=provision) | Select an organization. Show pilot creation and invitation delivery as separate outcomes. Check before retrying. |
| 10 | `/platform/pilots` | `AdminDataGrid`, `NewPilotDialog`, `PilotDrawer`, `SupportReasonDialog` | `CountTiles`, `TableHeader`, `RecordHeader`, `Timeline`, `Field`, `Dialog` | [Pilot](index.html?page=pilot) | Sales manages pilots. Connect the lead, goals, check-ins, invitation and conversion. Retain authorization for changes. |
| 11 | `/platform/leads/district-launch` | `ContractRegister`, `PageHeader` | `TableHeader`, `Field`, `StatusPill` | [Pipeline](index.html?page=pipeline) | Replace the internal step marker with a localized Contracts heading. Keep signature and hand-off status distinct. |
| 12 | `/platform/leads/district-launch/[dealId]/[orderId]` | `OrderHandoff`, `Provision` | `RecordHeader`, `Field`, `ApprovalStep` | [Provision](index.html?page=provision) | Replace the typed account ID with an eligible district picker. Preserve the signed quote check and prevent duplicate submissions. |
| 13 | `/platform/leads/district-launch/[dealId]/[orderId]/readiness` | `OrderHandoff`, `Readiness` | `RecordHeader`, `Timeline`, `StatusPill` | [Organization](index.html?page=tenant) | Show milestones and invitation evidence. Readiness stays read-only. |
| 14 | `/platform/tenants/deployments` | `DeploymentsClient` | `Field`, `Board`, `BoardCard` | [Deployment](index.html?page=deployment) | Use pickers for organization, school, owner, contract and subscription. Replace JSON blocks with named fields. |
| 15 | `/platform/tenants/deployments/[deploymentId]` | `DeploymentDetailClient`, `ConfirmDialog` | `RecordHeader`, `Timeline`, `Field`, `Dialog`, `ApprovalStep` | [Deployment](index.html?page=deployment) | Preserve review evidence, preview version and execution outcome. |

## 3. Oversight, security, operations and sign-in

| Order | Current route | Local presentation to replace | Shared parts | Pattern | What to preserve or change |
| ---: | --- | --- | --- | --- | --- |
| 16 | `/platform/audit` | `AdminDataGrid`, `StatStrip`, `Badge` | `TableHeader`, `Field`, `StatusPill`, `SourceLine` | [Activity](index.html?page=activity) | Show role, outcome, local time and zone. Keep the scope notice until all six sources and team filtering are verified. |
| 17 | `/platform` | `CommandHome`, `PrimaryKpiGrid`, `AttentionCenter`, `RoleWorkQueue` | `KpiRow`, `KpiCard`, `AttentionStrip`, `TrendChart`, `TableHeader`, `SourceLine` | [Activity](index.html?page=activity) | Extend the D14 home with each authorized team’s panel. Keep source, time and withheld values. Exclude family data from Marketing. |
| 18 | `/platform/security` | `AdminDataGrid`, `NewIncidentDialog`, `ConfirmDialog` | `Tabs`, `TableHeader`, `Field`, `Dialog`, `ApprovalStep` | [Security](index.html?page=security) | Separate controls, risks, vendors, vulnerabilities and incidents. A read grant alone never enables a write. |
| 19 | `/platform/compliance` | `StatStrip`, `UnavailablePanel`, `DataProvenance` | `TableHeader`, `StatusPill`, `SourceLine` | [Security](index.html?page=security) | Keep release evidence and policy dependencies. Distinguish uncovered controls from missing results. |
| 20 | `/platform/system-health` | `StatStrip`, `Badge`, `Card` | `KpiRow`, `KpiCard`, `StatusPill`, `DashboardState` | [Incident](index.html?page=incident) | Show health counts only after a successful read. Never turn an outage in reporting into zeros. |
| 21 | `/platform/status` | `ComponentsSection`, `IncidentsSection`, `MaintenanceSection` | `Tabs`, `Field`, `RecordHeader`, `Timeline` | [Incident](index.html?page=incident) | Care has read access. Separate an internal incident from its public update. Keep previews private until an authorized post succeeds. |
| 22 | `/platform/access` | `Records`, `AdminDataGrid`, `ReasonDialog`, `InviteDialog`, `LifecycleDialog`, `InvitationDialog` | `TableHeader`, `RecordHeader`, `Field`, `Dialog`, `ApprovalStep` | [Approval](index.html?page=approval) | Keep staff assignment and session receipts. Retain existing privileged access controls and keep invitation status distinct from account state. |
| 23 | `/platform/exports` | `ExportWizard`, `ExportJobCard`, `StepUpDialog` | `Field`, `Dialog`, `ApprovalStep`, `StatusPill` | [Export](index.html?page=export) | Preserve dataset limits, verification, expiry and approval evidence. Use Case number consistently for a support case. |
| 24 | `/platform/privacy/requests` | `ReadFailure`, `ConsoleNote`, `Badge` | `TableHeader`, `StatusPill`, `DashboardState` | [Support](index.html?page=support) | Show assigned requests without exposing case details to other teams. |
| 25 | `/platform/privacy/requests/[id]` | `DetailView`, `ReadFailure`, `ConsoleNote` | `RecordHeader`, `Timeline`, `DashboardState` | [Support](index.html?page=support) | Keep the authorized evidence and request history separate from customer correspondence. |
| 26 | `/platform/privacy/jobs` | `PrivacyJobDetails`, `PrivacyProposedDetails`, `ReadFailure` | `TableHeader`, `RecordHeader`, `Field`, `DashboardState` | [Activity](index.html?page=activity) | Label proposed operations clearly. Keep eligibility checks, policy selection and audit results. |
| 27 | `/platform/config` | `History`, `Notice`, `ConfirmDialog`, `DiffViewer` | `Field`, `Dialog`, `Timeline`, `ApprovalStep` | [Approval](index.html?page=approval) | Show the proposed change beside its prior value. Keep verification and rollback receipts. |
| 28 | `/platform/feature-flags` | `AdminDataGrid`, `StatStrip`, `ConfirmDialog` | `TableHeader`, `Field`, `Dialog`, `ApprovalStep` | [Approval](index.html?page=approval) | Show environment and scope before confirmation. Preserve rollout state and role checks. |
| 29 | `/platform/jobs` | `AdminDataGrid`, `Badge`, `ConfirmDialog` | `TableHeader`, `StatusPill`, `Dialog` | [Activity](index.html?page=activity) | Retain retry scope, confirmation and final job status. |
| 30 | `/platform/ai-governance` | `AdminDataGrid`, `StatStrip`, `UnavailablePanel` | `TableHeader`, `KpiCard`, `DashboardState` | [Security](index.html?page=security) | Keep incident and cost sources distinct. Preserve access checks on holds. |
| 31 | `/platform/integrations` | `FleetHealth`, `IntegrationPosture`, `ReadFailure` | `TableHeader`, `KpiCard`, `Field`, `DashboardState` | [Deployment](index.html?page=deployment) | Keep provider coverage separate from connection failures. |
| 32 | `/platform/integrations/providers` | `ProviderCatalog`, `ReadFailure`, `MutationReceiptPanel` | `TableHeader`, `Field`, `ApprovalStep`, `DashboardState` | [Deployment](index.html?page=deployment) | Retain restricted creation and show the saved receipt separately from connection results. |
| 33 | `/platform/integrations/providers/[id]` | `ProviderEditor`, `ReadFailure`, `MutationReceiptPanel` | `RecordHeader`, `Field`, `Timeline`, `ApprovalStep` | [Deployment](index.html?page=deployment) | Keep version checks, test results and pending changes distinct. Never display secrets. |
| 34 | `/login` | `AuthScreenFrame`, `SignInForm` | `Field`, `DashboardState` | [Sign in](index.html?page=signin) | Preserve server-enforced access, locale selection and the safe return path on the single sign-in frame. |
| 35 | `/login/mfa` | `AuthScreenFrame`, `MfaForm` | `Field`, `DashboardState` | [Sign in](index.html?page=signin) | Use the server-selected challenge on the shared frame. Preserve passkey, code, language selection and recovery behavior. |

## 4. Marketing and finance

| Order | Current route | Local presentation to replace | Shared parts | Pattern | What to preserve or change |
| ---: | --- | --- | --- | --- | --- |
| 36 | `/platform/coupons/campaigns` | `CampaignDraftForm`, `SnapshotGrid`, `ConfirmDialog` | `RecordHeader`, `Field`, `TableHeader`, `Dialog`, `ApprovalStep` | [Marketing](index.html?page=marketing) | Offer only supported draft options. Keep a failed template read distinct from an empty list and show localized field errors. |
| 37 | `/platform/coupons` | `NewCouponDialog`, `BulkGenerateDialog`, `CouponDrawer`, `AdminDataGrid` | `Field`, `Dialog`, `TableHeader`, `RecordHeader`, `ApprovalStep` | [Approval](index.html?page=approval) | Separate request, review and issue. Block self-approval. Protect generated codes and show redemption evidence. |
| 38 | `/platform/billing` | `OrdersQueuePanel`, `AdminDataGrid`, `StatStrip` | `TableHeader`, `KpiCard`, `Field`, `ApprovalStep` | [Approval](index.html?page=approval) | Group revenue by currency. Separate invoices, refund receipts and order authorizations. |
| 39 | `/platform/billing/recovery` | `SnapshotGrid`, `ConfirmDialog`, `StatStrip` | `TableHeader`, `Field`, `Dialog`, `Timeline`, `ApprovalStep` | [Approval](index.html?page=approval) | Keep the replay limit, eligible jobs and recorded outcome. Distinguish retryable jobs from those needing review. |
| 40 | `/platform/billing/service-cost` | `SnapshotGrid`, `StatStrip`, `UnavailablePanel` | `TableHeader`, `Field`, `SourceLine`, `DashboardState` | [Activity](index.html?page=activity) | Show period, currency and availability per cost report. |
| 41 | `/platform/billing/service-cost/[periodId]` | `Metric`, `SnapshotGrid`, `ConfirmDialog` | `RecordHeader`, `TableHeader`, `Field`, `Dialog`, `ApprovalStep` | [Approval](index.html?page=approval) | Keep component-level uncertainty, review history and approval receipts. |
| 42 | `/platform/subscriptions` | `AdminDataGrid`, `ProvisionDialog`, `StatStrip` | `TableHeader`, `Dialog`, `Field`, `ApprovalStep` | [Plan](index.html?page=plan) | Keep subscription changes separate from pilot provisioning. Show the effective date and verification outcome. |
| 43 | `/platform/seats` | `AdminDataGrid`, `AdjustCapDialog`, `UtilBar` | `TableHeader`, `Field`, `Dialog`, `StatusPill` | [Organization](index.html?page=tenant) | Distinguish assigned seats from the limit. Preserve the reason and updated cap. |
| 44 | `/platform/pad-waitlist` | `PadRefundDialog`, `PadStatusChip`, `Drawer` | `TableHeader`, `RecordHeader`, `Field`, `Dialog`, `ApprovalStep` | [Approval](index.html?page=approval) | Retain refund receipts. Separate waiting-list membership from permission to send marketing email. |
| 45 | `/platform/emails` | `AdminDataGrid`, `UnavailablePanel`, `ConfirmDialog` | `TableHeader`, `StatusPill`, `DashboardState`, `Dialog` | [Activity](index.html?page=activity) | Mask recipients and subjects on the server and keep the outbox closed to Marketing. |

## 5. Remaining pages

| Order | Current route | Local presentation to replace | Shared parts | Pattern | What to preserve or change |
| ---: | --- | --- | --- | --- | --- |
| 46 | `/platform/notifications` | `NotificationsPageClient` | `Tabs`, `Timeline`, `Dialog` | [Activity](index.html?page=activity) | Keep source filters and the unread count. Confirm before marking every item read. |
| 47 | `/platform/settings` | `SimpleTable`, `CreateKeyDialog`, `ReadFailure` | `Tabs`, `TableHeader`, `Dialog`, `Field`, `DashboardState` | [Organization](index.html?page=tenant) | Preserve language settings, secret masking and per-section recovery. |
| 48 | `/platform/collaboration-limits` | `CollabRoleField`, `ConfirmDialog`, `MutationReceiptPanel` | `Field`, `Dialog`, `ApprovalStep` | [Organization](index.html?page=tenant) | Keep role limits and the saved contract revision visible together. |
| 49 | `/platform/focus-ops` | `FocusSummary`, `AdminDataGrid`, `ReadSourceStatus`, `ConfirmDialog` | `CountTiles`, `TableHeader`, `Field`, `Dialog`, `Timeline` | [Activity](index.html?page=activity) | Care has read access. Keep device, session, entitlement and release status separate. Do not broaden release authority. |
| 50 | `/platform/learning/evidence` | `StatStrip`, `EvidenceContent` | `KpiCard`, `SourceLine`, `DashboardState` | [Activity](index.html?page=activity) | Distinguish exclusions from observed events. Keep source and generation times separate. Coordinate with D14 before retiring any existing entry. |
| 51 | `/platform/content` | `ImportPackDialog`, `SnapshotGrid`, `ReviewStepView` | `TableHeader`, `Field`, `Dialog`, `ApprovalStep` | [Content seat](index.html?page=content) | Marketing can read. Separate import from review. Localize prompts and keep qualification evidence. |
| 52 | `/platform/content/[packId]` | `ContentActionInputs`, `ConfirmDialog`, `Badge` | `RecordHeader`, `Field`, `Dialog`, `ApprovalStep` | [Content seat](index.html?page=content) | Marketing can read. Show the revision under review, required reason and recorded outcome. |
| 53 | `/platform/content/sufficiency` | `ForecastFilters`, `StatusCard`, `SnapshotGrid` | `TableHeader`, `Field`, `StatusPill` | [Content seat](index.html?page=content) | Marketing can read. Label the forecast period and distinguish missing evidence from no outstanding work. |
| 54 | `/platform/content/sufficiency/[scopeId]` | `ScenarioFields`, `StatusCard`, `SnapshotGrid` | `RecordHeader`, `Field`, `TableHeader`, `Timeline` | [Content seat](index.html?page=content) | Marketing can read. Keep scenario inputs separate from approved tasks. |
| 55 | `/platform/curriculum-mappings` | `MappingDialog`, `PreviewPanel`, `AdminDataGrid` | `TableHeader`, `Field`, `Dialog` | [Content seat](index.html?page=content) | Marketing can read. Give each mapping field a visible label and preserve the preview before saving. |
| 56 | `/platform/curriculum-ops` | `CurriculumOpsGrid`, `ReadSourceStatus`, `StatStrip` | `TableHeader`, `StatusPill`, `Field`, `ApprovalStep` | [Activity](index.html?page=activity) | Show registry decisions with source status and reasons. |
| 57 | `/platform/item-bank` | `StatStrip`, `ConfirmDialog`, `ItemBankClient` | `TableHeader`, `Field`, `Dialog`, `ApprovalStep` | [Content seat](index.html?page=content) | Marketing can read. Keep the item version, review evidence and independent decision. |
| 58 | `/platform/continuity` | `BatchFiveSurface`, `ConfirmDialog` | `Tabs`, `Field`, `TableHeader`, `Dialog` | [Organization](index.html?page=tenant) | Keep each scope distinct and hide unsupported actions. |
| 59 | `/platform/continuity/transitions/[transitionId]` | `BatchFiveSurface`, `StatusCard`, `ConfirmDialog` | `RecordHeader`, `Timeline`, `Field`, `ApprovalStep` | [Approval](index.html?page=approval) | Preserve the guardian or admin decision and its evidence. Report partial results separately. |
| 60 | `/platform/corrections` | `BatchFiveSurface`, `SnapshotGrid`, `StatusLabel` | `TableHeader`, `StatusPill`, `Field`, `Dialog` | [Content seat](index.html?page=content) | Marketing can read. Keep create and confirm as separate steps with only one active dialog. |
| 61 | `/platform/corrections/[incidentId]` | `ImpactRecordsTable`, `ResolvePanel`, `ReceiptsPanel` | `RecordHeader`, `Timeline`, `TableHeader`, `Field`, `ApprovalStep` | [Content seat](index.html?page=content) | Marketing can read. Keep impact, containment, review and resolution receipts distinct. |
| 62 | `/platform/generation-health` | `StatStrip`, `FamilyCard`, `ScorecardCard`, `ConfirmDialog` | `KpiCard`, `StatusPill`, `TableHeader`, `Dialog`, `ApprovalStep` | [Incident](index.html?page=incident) | Show each readiness result with its source. Keep rollback confirmation separate. |
| 63 | `/platform/model-readiness` | `CapacityPosture`, `ModelMatrix`, `StatStrip` | `KpiCard`, `TableHeader`, `StatusPill`, `SourceLine` | [Security](index.html?page=security) | Keep capacity and readiness evidence independent. Do not infer readiness from missing values. |
| 64 | `/platform/tutor-ops` | `ReadinessChip`, `ControlChip`, `TutorControlConfirm` | `TableHeader`, `StatusPill`, `ApprovalStep` | [Activity](index.html?page=activity) | Show controls and readiness separately. Preserve the second reviewer. |
| 65 | `/platform/tutor-ops/[slug]` | `IncidentDialog`, `TutorControlConfirm`, `ReadFailure` | `RecordHeader`, `Field`, `Dialog`, `Timeline`, `ApprovalStep` | [Incident](index.html?page=incident) | Group incidents and control history without merging their actions. Preserve required reasons. |
| 66 | `/platform/tutor-ops/[slug]/traces/[traceId]` | `FieldList`, `MonoCode`, `ReadFailure` | `RecordHeader`, `Timeline`, `DashboardState` | [Activity](index.html?page=activity) | Use a plain summary and permission-limited diagnostic details. |
| 67 | `/platform/intel` | `IntelligencePipeline`, `HealthCard`, `PostureTile` | `Board`, `BoardCard`, `KpiCard`, `DashboardState` | [Pipeline](index.html?page=pipeline) | Show each source independently and keep restricted stages closed. |
| 68 | `/platform/intel/adaptive-health` | `IntelTabs`, `PlanRetentionHealth`, `IntelGap` | `Tabs`, `KpiCard`, `DashboardState` | [Activity](index.html?page=activity) | Keep retention measures distinct from unavailable observations. |
| 69 | `/platform/intel/alerts` | `EvidenceTable`, `IntelBadge`, `MonoCode` | `TableHeader`, `StatusPill`, `Timeline` | [Incident](index.html?page=incident) | Explain the affected work and available action. Hide internal codes by default. |
| 70 | `/platform/intel/campaigns` | `PipelineHeader`, `StatStrip`, `RestrictedStage` | `TableHeader`, `KpiCard`, `DeniedState` | [Pipeline](index.html?page=pipeline) | Distinguish operational campaigns from price campaigns by name and stage. |
| 71 | `/platform/intel/campaigns/[campaignId]` | `ExecutionDetailClient`, `IntelConfirmDialog`, `IntelReceiptHost` | `RecordHeader`, `Timeline`, `Dialog`, `ApprovalStep` | [Approval](index.html?page=approval) | Retain prerequisites, budget checks, checkpoints and action receipts. |
| 72 | `/platform/intel/capabilities` | `CapabilityMatrixClient`, `IntelTabs`, `IntelGap` | `TableHeader`, `Tabs`, `DashboardState` | [Security](index.html?page=security) | Keep restricted capabilities distinct from those not yet configured. |
| 73 | `/platform/intel/datasets` | `PipelineHeader`, `IntelBadge`, `RestrictedStage` | `TableHeader`, `StatusPill`, `DeniedState` | [Activity](index.html?page=activity) | Show dataset provenance and usage limits. |
| 74 | `/platform/intel/deployments` | `PipelineHeader`, `IntelBadge`, `RestrictedStage` | `TableHeader`, `StatusPill`, `DeniedState` | [Deployment](index.html?page=deployment) | Separate software deployments from school launches. Keep environment and active binding visible. |
| 75 | `/platform/intel/evals` | `EvidenceList`, `IntelGap`, `IntelBadge` | `TableHeader`, `StatusPill`, `DashboardState` | [Activity](index.html?page=activity) | Label evaluation evidence and missing measures separately. |
| 76 | `/platform/intel/licenses` | `FactPill`, `IntelConfirmDialog`, `IntelReceiptHost` | `TableHeader`, `StatusPill`, `Dialog`, `ApprovalStep` | [Approval](index.html?page=approval) | Preserve rights, revocation checks and evidence. |
| 77 | `/platform/intel/policy` | `FreshnessBadge`, `UnavailableValue`, `IntelGap` | `TableHeader`, `StatusPill`, `SourceLine`, `DashboardState` | [Security](index.html?page=security) | Show which policy is current and which evidence is unavailable. |
| 78 | `/platform/intel/review` | `PipelineHeader`, `IntelBadge`, `StatStrip` | `TableHeader`, `StatusPill`, `CountTiles` | [Support](index.html?page=support) | Link only to authorized review items. Never infer a total from one page. |
| 79 | `/platform/intel/review/[diffId]` | `IntelConfirmDialog`, `GatedButton`, `IntelReceiptHost` | `RecordHeader`, `Field`, `Dialog`, `ApprovalStep` | [Approval](index.html?page=approval) | Keep comparison evidence and the review decision together. |
| 80 | `/platform/intel/sources` | `Drawer`, `IntelConfirmDialog`, `IntelReceiptHost` | `TableHeader`, `RecordHeader`, `Dialog`, `Field`, `ApprovalStep` | [Organization](index.html?page=tenant) | Preserve usage rights and source provenance during review. |
| 81 | `/platform/intel/state-gallery` | `StateGallery`, `ExecutionStateGallery`, `IntelBadge` | `DashboardState`, `DeniedState`, `StatusPill` | [Denied](index.html?page=denied) | Retain the reference states as examples. Do not turn them into live records. |
| 82 | `/platform/intel/sync` | `StagePills`, `Drawer`, `FieldList` | `TableHeader`, `StatusPill`, `Timeline`, `Dialog` | [Activity](index.html?page=activity) | Show run progression and retry history. Keep the last completed run separate from the current attempt. |

## Test fixture

`/platform/e2e-render-error` stays outside the staff sequence. Its only job is to throw in the fixture harness and return a 404 elsewhere. Leave that behavior intact. Verify the containing `app/platform/error.tsx` failure state and its retry control after migrating the shared boundary. The parallel loading state in `app/platform/loading.tsx` should use the same shell geometry.

## Field styles

The original review found 21 named field styles under `app/platform`. T7 adds `fieldClass` for audit filters, bringing the migration list to 22. Replace their styling with `Field` at the first listed step. Retain the label, error association, required state, autocomplete behavior and validation. Replace typed identifiers with authorized pickers and structured input as data becomes available. Unnamed inline inputs move with their pages too.

| Order | File relative to app/platform | Declaration |
| ---: | --- | --- |
| 01 | `support/SupportClient.tsx` | `FIELD` |
| 02 | `tenants/TenantsClient.tsx` | `FIELD` |
| 07 | `leads/LeadsInboxClient.tsx` | `FIELD` |
| 08 | `leads/[leadId]/deal/DealWorkspaceClient.tsx` | `FIELD` |
| 09 | `provision/ProvisionWizard.tsx` | `FIELD` |
| 10 | `pilots/PilotsClient.tsx` | `FIELD` |
| 11 | `leads/district-launch/OrderHandoff.tsx` | `field` |
| 14 | `tenants/deployments/DeploymentsClient.tsx` | `inputClass` |
| 15 | `tenants/deployments/[deploymentId]/DeploymentDetailClient.tsx` | `inputClass` |
| 16 | `audit/AuditClient.tsx` | `fieldClass` |
| 21 | `status/StatusPageClient.tsx` | `FIELD` |
| 22 | `access/AccessClient.tsx` | `FIELD` |
| 22 | `access/OperatorLifecyclePanels.tsx` | `FIELD` |
| 27 | `config/ConfigClient.tsx` | `inputClass` |
| 36 | `coupons/campaigns/CampaignsClient.tsx` | `FIELD` |
| 37 | `coupons/CouponsClient.tsx` | `FIELD` |
| 38 | `billing/OrdersQueuePanel.tsx` | `FIELD` |
| 42 | `subscriptions/SubscriptionsClient.tsx` | `FIELD` |
| 43 | `seats/SeatsClient.tsx` | `FIELD` |
| 47 | `settings/SettingsClient.tsx` | `FIELD` |
| 52 | `content/[packId]/ContentActionInputs.tsx` | `fieldClass` |
| 55 | `curriculum-mappings/CurriculumMappingsClient.tsx` | `FIELD` |

## Local dialogs

There are 22 declarations in 15 route files. These include the conditional dialog in Corrections and two alert dialogs. Use `Dialog` for modal frames. Retain the inline notification confirmation, alert semantics, focus restoration, Escape behavior, validation and pending states. For a long record, move its contents to a record page after routing approval. Use `ApprovalStep` only for operations that require approval. Keep a single active focus trap when a confirmation overlays a drawer.

| Order | File relative to app/platform | Count | Current use |
| ---: | --- | ---: | --- |
| 01 | `support/SupportClient.tsx` | 1 | Create a case |
| 02 | `tenants/TenantsClient.tsx` | 1 | Edit an organization |
| 10 | `pilots/PilotsClient.tsx` | 3 | New pilot, pilot drawer and support reason |
| 18 | `security/SecurityClient.tsx` | 1 | Report an incident |
| 22 | `access/AccessClient.tsx` | 2 | Reason and invitation |
| 22 | `access/OperatorLifecyclePanels.tsx` | 2 | Staff lifecycle and invitation |
| 37 | `coupons/CouponsClient.tsx` | 4 | New code, generated codes, bulk creation and code drawer. Give bulk creation a focus trap. |
| 42 | `subscriptions/SubscriptionsClient.tsx` | 1 | Set up a subscription |
| 43 | `seats/SeatsClient.tsx` | 1 | Change the seat limit |
| 46 | `notifications/NotificationsPageClient.tsx` | 1 | Mark all read. Preserve the inline alert confirmation. |
| 47 | `settings/SettingsClient.tsx` | 1 | Create a key |
| 51 | `content/ContentClient.tsx` | 1 | Import content pack |
| 55 | `curriculum-mappings/CurriculumMappingsClient.tsx` | 1 | Create or edit a mapping |
| 60 | `corrections/CorrectionsClient.tsx` | 1 | Create correction. Its role changes during confirmation. |
| 65 | `tutor-ops/[slug]/TutorDetailClient.tsx` | 1 | Report an incident. Preserve the alert dialog. |

Shared dialogs are outside this route-file count. Move `ui/Drawer`, `ui/ConfirmDialog`, `intel/IntelConfirmDialog`, `tutor-ops/TutorControlConfirm`, `export/ExportWizard` and the presentation in `auth/StepUpDialog` onto the same frame. Preserve the server challenge, second-person checks, operation keys and receipts. Retain the navigation and command palette keyboard contracts separately.

## Failed reads

Both exports below live under `apps/platform-admin/src/components`. Migrate the failure state to `DashboardState` with the `unavailable` variant. Keep the last confirmed values only where the source explicitly returns partial or stale data.

| Source | Replacement and behavior |
| --- | --- |
| `platform-admin-b/ReadFailure.tsx` | Replace the local panel at its ten route file callers. Preserve its retry callback, authorized retry destination or refresh, in that order, plus the live announcement. |
| `platform-admin-b/CrossServiceRead.tsx` | Remove the duplicate `ReadFailure` export after checking consumers. Keep a retry link or action when supported. The separate `CrossServiceRead` data loader still owns pagination, retry state and permissions. |

The first export has ten callers across the deal workspace, integrations, provider list and editor, privacy jobs, request list and detail, settings, tutor detail and trace detail. Check that each failed read remains distinct from an empty list and a denied state. Do not remove a loader as part of the presentation change.

## Reproduce the inventory

Run `node design/samples/2026-12-staff/verify-inventory.mjs` from a checkout with platform admin source. The check compares the route rows with the source tree, verifies local style and dialog coverage, checks both failure exports and validates ten matching sets of glossary labels. Run it again when a page moves. Once the build begins, update the remaining-work tables alongside each migration.
