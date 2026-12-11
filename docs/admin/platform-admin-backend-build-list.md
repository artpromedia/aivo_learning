# Platform Admin backend build list

**Gate P2 · Final design proposals · 10 December 2026**  
Review base: `artpromedia/aivo_learning@05f14d466326d62e0383aab9560ea9437d6628f5`. The proposals below have no implementation approval. They are a design dependency list for the internal app. There are no new endpoints, registered schemas, permissions or migrations in this change. P1 approved the design direction only. Each row below is pending its own decision. Approval of a design does not activate a permission, authorize a migration or start Phase 4.

## Recommended order

P0 blocks a journey or a safe release of its entry point. P1 improves a journey. P2 is optional. Sizes express relative effort. Durations, retention periods and rate limits identified as proposed are design targets, without production measurements.

| Rank | ID and size | Owner | What waits | Recommendation for P2 |
|---|---|---|---|---|
| P0 | B10a · M | admin-svc, Security | Scoped notifications. J1 and the bell must withhold unscoped content. Security must separately review the existing endpoint. | Approve a source-filtered feed. |
| P0 | B2 · L | admin-svc | Tenant 360. Without exact projections, J2, J4, J5 and J16 use only existing individually scoped reads. | Approve exact tenant projections. |
| P0 | B4 · L | identity-svc | Learner case context. J6 and J16 cannot disclose a learner record without an assigned case and a live mandate. | Approve only with a verified case and subject binding. |
| P0 | B1 · L | admin-svc, entity owners | Record search. J16 otherwise retains console navigation only. Each kind waits for an eligible record destination. | Approve explicit submission and authorized record links. |
| P0 | B10d · L | billing-svc | Pilot conversion and end. J3 otherwise stops after provisioning and verified monitoring. | Approve only for verified pilot subscriptions. |
| P0 | B10e · L | billing-svc | Account recovery notice. J5 otherwise has no customer notice or delivery evidence. Recovery replay stays separate. | Approve a governed draft and send flow. |
| P0 | B10f · L | admin-svc | Staged flag rollout. J8 remains inventory only where the runtime cannot enforce rollout or rollback. | Condition approval on owner readback and independent review. |
| P0 | B10g · L | identity-svc | Support session receipts. J6 otherwise lacks a verified start, projection and case-linked receipt in the new shell. | Approve only with a durable case mandate and existing consent rules. |
| P0 | B10h · L | data-governance-svc | Privacy case evidence. J12 retains only authorized reads and separately valid scoped jobs. Full fulfillment stays blocked. | Defer execution until a valid mapping and scope-specific proofs exist. |
| P1 | B3 · M | admin-svc | Private workspace storage. J16 can use safe URLs and local density without storage. No team sharing or inherited grant. | Approve private saved views, preferences and opt-in history only. |
| P1 | B10b · M | admin-svc, policy owners | Policy status. J11 and B7 otherwise have no live policy count. Keep the guardrail specification. | Approve only if both policy owners can attest deployment. |
| P1 | B10i · M | admin-svc, model-serving | Evaluation registry. J11 can still use candidate outcomes. Suite and holdout evidence needs the owner projection. | Approve redacted evidence only. |
| P1 | B7 · L | admin-svc, identity, model-serving | Intelligence pipeline. J11 otherwise retains stage navigation without aggregate totals. The policy stage depends on B10b. | Approve independent summaries per authorized stage. |
| P1 | B8 · M | admin-svc | Workspace counts. Omit rail, palette and bell totals when counts cannot match authorized lists. | Approve one bounded read with B10a filters. |
| P2 | B6 · L | admin-svc, alerts-proxy | Service objectives. Home and System health show database checks only. No new registry entry. | Omit pending period-specific measurement. |
| P2 | B10c · L | admin-svc, telemetry owner | Plan and retention health. Adaptive health omits live counts. No cross-app access. | Defer pending an approved, privacy-safe aggregate. |
| Reuse | B5 · Existing | identity-svc, audit-svc | Operator record. J14 requires authorization on each panel. No backend change or new mandate. | Reuse the three existing reads only. |

### Decision boundary

The shell intentionally routes attention back to each source console. It introduces no assign, snooze or resolve action on an attention item. B10a through B10i are separately reviewable. Exclude a rejected item from the slice. Keep authorized but unbuilt panels in `not_configured` only after that item is approved. B5 is a reuse decision and requires no backend PR. Do not treat a reserved route, an ORM table or a client adapter as evidence of a usable service. Withhold denied features entirely. Where the operator holds the surface but a source is missing, render `not_configured` with a purpose statement. An actual refusal is `permission_limited`.

Two session paths coexist. Read `apps/platform-admin/src/app/platform/layout.tsx:20–40`, `lib/auth/session.ts:64–81` and `lib/auth/workforce-session.ts:20–52` under that app. A workforce session cannot acquire a legacy permission by rendering its shell. No role comparison or new route in this design changes that rule. New admin-svc handlers require platform isolation, `requirePlatformPermissionPolicy`, a named permission and owner-route registration. If the current guard cannot validate the caller's credential family without widening it, the design must remain unconfigured pending an approved, independently verifiable owner solution. Other services must retain their own equally strict gates. Keep both BFF registries closed outside the exact approved operation.

### Proposed common contract

For a later, standalone contracts PR, use `packages/admin-contracts/src/platform-source.ts` with the existing eight-state vocabulary from `dashboard.ts:28–54`. `services/admin-svc/src/lib/source-read.ts:1–40` models a smaller set and separates the metadata from its payload. Do not alter that existing contract. Translate at the new boundary. Use the shared `z`, `instant` and `envelope` imports in each proposal. Put B6, B7, B8 and B10a in separate modules under `packages/admin-contracts/src/` named `platform-service-levels.ts`, `platform-pipeline.ts`, `platform-badges.ts` and `platform-notifications.ts`. The code blocks here are design specifications for Zod 3. They do not change the package.

```ts
import { z } from "zod"

const sourceState = z.enum(["ok","empty","stale","partial","estimated",
  "not_configured","permission_limited","unavailable"])
const instant = z.string().datetime({offset:true})
const sourceKey = z.string().min(1).max(96)
const envelope = <T extends z.ZodTypeAny>(payload: T) => z.object({
  state: sourceState,
  data: payload.nullable(),
  source: sourceKey,
  readAt: instant,
  sourceAsOf: instant.nullable(),
  missingSources: z.array(sourceKey).max(32),
  reasonCode: sourceKey.nullable()
}).strict().superRefine((v, ctx) => {
  const denied = ["permission_limited","not_configured","unavailable"].includes(v.state)
  const issue = (message: string) => ctx.addIssue({code:"custom", message})
  if (denied && (v.data !== null || !v.reasonCode)) issue("Unreadable source must give a reason and null data")
  if (!denied && v.state !== "empty" && v.data == null) issue("Readable source lacks data")
  if (v.state === "stale" && !v.sourceAsOf) issue("Stale source needs a verified timestamp")
  if (v.state === "partial" && !v.missingSources.length) issue("Partial source must name the gap")
  if (v.state === "estimated" && !v.reasonCode) issue("Estimate needs a method reference")
})
```

Use one envelope per independently authorized source. A successful empty result means no observations. Permit zero only for an explicit, verified count. Empty lists contain no items. Suppress undefined rates and values. Set `sourceAsOf` to null if unknown. The server derives data age, coverage and period from the underlying source. Use machine codes and authorized source names only. A refusal never includes cached content. Never substitute an unavailable source with a fixture. Validate empty-result semantics for each payload separately.

**Common proof.** Before any release, exercise Super Admin, DevOps, Engineering, Finance, Sales, Marketing, Security, Support and Customer Care with full, reduced, expired, revoked and absent grants. Reject customer credentials, tenant mismatch, forged actor and wrong environment. Check direct owner calls, BFF calls and serialized markup. For each source inject all eight states, including one failed sibling, and check null payloads, timestamps, hidden data, fresh authorization and audit failure. Reject unknown fields, unsafe links and wrong query/body shapes. Log decisions with request ID, actor, applicable acting-for identity, time, action, environment, scoped resource, result and safe reason. Never log raw search text, learner names or secrets.

**Sequence.** Obtain P2 approval per item. Land the agreed types in their own draft PR. Use the existing platform app and a proposed server-side `AIVO_PLATFORM_CONTROL_PLANE_V2` flag, unset or false by default. Block all new paths when off. P3 must precede owner implementations. Each approved item gets a separate draft PR with tests, UI wiring and rollback notes. No new service is requested. Roll back by disabling exposure and retaining any forward-only schema. No change to session duration, cookies, existing step-up scopes or existing role permissions.

## B10a · Source-filtered operator notifications | P0 · M · To build

**Why this is separate from B8.** A safe total does not make a feed safe. The platform handler in `services/admin-svc/src/routes/platform.ts:97–114,1279–1336,1377–1445` builds incident and audit rows under platform checks. The owner map in `services/admin-svc/src/lib/owner-route-policy.ts:458–459` does not show an incident or audit-specific grant there. The school preference routes in `routes/notifications.ts:1–40` serve a different audience. `apps/platform-admin/src/app/platform/layout.tsx:27–41` reads the feed for the top bar. This is a source-code finding. Live exposure was not tested.

**Owner and target.** Propose admin-svc GET `/api/admin-svc/platform/notifications?filter=unread&tone=warn&cursor=…&limit=20`. No body, tenant override or operator parameter. Bind the actor and environment to the session. Use `Permission.PlatformRead` plus the exact console and source permission before selection. Super and Security can qualify for security incidents with `SecurityRead`. Super, Security, DevOps and Engineering can qualify for audit with `AuditRead`. Finance, Sales, Marketing, Support and Care have no eligible source in this initial projection. Omit forbidden source names and counts. Apply tighter grants before ordering, paging or reading personal state.

```ts
const FeedQuery = z.object({
  filter: z.enum(["all","unread"]).default("all"),
  tone: z.enum(["danger","warn","info","ok"]).optional(),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20)
}).strict()
const Notice = z.object({
  ref: z.string().min(1).max(128), at: instant,
  tone: z.enum(["danger","warn","info","ok"]),
  messageKey: z.enum(["incident.open","audit.review"]),
  read: z.boolean(), target: z.enum(["security","audit"]).nullable()
}).strict()
const Feed = z.object({
  incidents: envelope(z.array(Notice).max(50)).optional(),
  audit: envelope(z.array(Notice).max(50)).optional(),
  nextCursor: z.string().max(512).nullable()
}).strict()
```

**Evidence, data and limits.** Read `security_incidents` from `packages/db/src/schema/security.ts:62–86`, `admin_audit_log` and `platform_operator_notification_reads` from `packages/db/src/schema/admin.ts:20–56,111–132`. Reuse the actor/notification key and time indexes. Review plans for a time plus ID index before proposing a migration. Exclude inaccessible events before fetching rows. Derive localised copy from safe keys. No titles, actor email, customer text, learner data or raw payloads. Bind the signed cursor to grants, environment, filters and snapshot. Return at most the requested limit across groups in total, newest event first with stable ID tiebreaker. Proposed p95 250 ms, deadline 800 ms, 20 reads per minute per actor. No shared cache.

Read-only. No change permission, operation key, step-up or mutation receipt. Do not expose mark-read or dismissal actions from this design. Audit `platform.notifications.read` without generating new feed entries from that event. Test the common matrix plus per-source exclusion, revocation between pages, stable ties, one unavailable source, title and email suppression, counts matching B8 and self-only read state. Security should separately review the existing path. Adding this read does not remediate legacy access.

## B2 · P0 · L · Tenant detail and missing tenant filters

**Decision requested.** Approve a narrow tenant read for J16. Reuse each already scoped source independently. The account and seat list handlers do not accept an exact tenant ID. The apparent tenant detail route forwards the caller's bearer to a district-only directory. Never weaken that directory or download an entire fleet to find one tenant.

| Area | Evidence on main | Disposition |
|---|---|---|
| Tenant header | `services/admin-svc/src/routes/platform.ts:121–148,2033–2056,2075–2082` and `services/identity-svc/src/routes/admin.ts:126–145,632–638` | Directory works by name. The detail proxy cannot supply platform detail. Add a projection of directory fields by ID. Keep region and health unconfigured until an authoritative source and definition are approved. |
| Seats, billing | `services/admin-svc/src/routes/platform.ts:2221–2268,2381–2387,2421–2456` | Seat limit is a PATCH with separate authority. Scope seat usage and account reads by ID before aggregation. Preserve nulls and pool-only accounts. |
| Limits, flags | `services/admin-svc/src/routes/collaboration-limits.ts:166–205`, `services/admin-svc/src/routes/feature-flags.ts:89–96`, `services/identity-svc/src/routes/feature-flags.ts:67–96` | Resolve contract IDs by tenant, then use the existing limits read with verified contract ownership. Global inventory cannot establish a tenant override. The district flag reader explicitly denies platform access. Defer tenant flags pending owner authority for that projection. |
| Support, deployments, audit | `services/admin-svc/src/routes/support.ts:260–285`, `school-deployments.ts:409–434`, `audit.ts:128–180` in that directory | Reuse GET `/api/admin-svc/support/tickets?tenantId=`, `/api/admin-svc/platform/deployments?tenantId=`, and `/api/admin-svc/audit-log?tenantId=`. Reject an invalid ID or mismatch with the caller's pinned scope before any read. Verify returned scope. |
| Pilot, integrations | `services/billing-svc/src/routes/pilot-status.ts:80–97,133–145,185–193`, `services/integration-svc/src/routes/platform-integrations.ts:362–364,389–445` | Reuse GET `/api/billing/admin/pilots/:tenantId` and `/api/platform/integrations/tenants/:tenantId`. Pilot detail uses the latest active subscription without proving it is a pilot. Require an authoritative pilot link before labelling it one. Preserve integration truncation as partial. |
| Learners | `services/admin-svc/src/routes/platform.ts:1026–1039` | The alias is retired. B4 can resolve a permitted case. No bulk identifiable learner roster follows from tenant access. |

**Proposed contract.** admin-svc, GET `/api/admin-svc/platform/tenants/:tenantId/summary?section=overview|seats|billing|contracts&cursor=&limit=`, no body. The query selects one source. Return only the matching branch. The server combines it with separately authorized existing reads as individual envelopes. Cursor and limit are for contracts only. Validate section equality on decode. Define these types in `packages/admin-contracts/src/platform-records.ts` and import the common envelope.

```ts
const tenantRef = z.string().uuid()
const recordCursor = z.string().min(1).max(512)
const recordCode = z.string().min(1).max(96)
const seatQuantity = z.number().int().nonnegative()
const tenantParams = z.object({ tenantId: tenantRef }).strict()
const tenantQuery = z.union([
  z.object({ section: z.enum(["overview", "seats", "billing"]) }).strict(),
  z.object({ section: z.literal("contracts"), cursor: recordCursor.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(25) }).strict()
])
const tenantSection = z.discriminatedUnion("section", [
  z.object({ section: z.literal("overview"), result: envelope(z.object({
    id: tenantRef, name: z.string().max(255), type: recordCode,
    licensingTier: recordCode.nullable(), status: recordCode.nullable()
  }).strict()) }).strict(),
  z.object({ section: z.literal("seats"), result: envelope(z.object({
    used: seatQuantity, allocated: seatQuantity.nullable(), cap: seatQuantity.nullable(),
    capMode: z.enum(["limited", "unlimited", "unknown"])
  }).strict()) }).strict(),
  z.object({ section: z.literal("billing"), result: envelope(z.object({
    subscriptionId: tenantRef.nullable(), plan: recordCode.nullable(),
    paymentStatus: recordCode.nullable(), status: recordCode.nullable()
  }).strict()) }).strict(),
  z.object({ section: z.literal("contracts"), result: envelope(z.object({
    items: z.array(z.object({ id: tenantRef, status: recordCode }).strict()).max(50),
    nextCursor: recordCursor.nullable()
  }).strict()) }).strict()
])
```

**Who may read.** Enforce `Permission.TenantRead` and the tenant console on the server. Super, Finance, Sales, Marketing, Support and Care are the family ceiling. DevOps has a baseline tenant permission but no tenant console. Engineering and Security also lack that console. Apply any narrower live grant, scope and service policy. Seats additionally need the seats console, billing and contracts require `BillingRead` and the relevant console, limiting all three sections to Super, Finance and Sales. For existing sources intersect the corresponding console with the source policy. Support requires `SupportRead` and case scope. Audit requires `AuditRead`. Pilot access from this record is Super only under the current UX matrix. Enforce deployment and integration capabilities on their owners. See `apps/platform-admin/src/lib/rbac/roles.ts:74–186,358–411`, `apps/platform-admin/src/lib/auth/console.ts:45–81` and `packages/security/src/permissions.ts:160,246–362`. No write permission, operation key, step-up or mutation receipt is added. Existing seat-limit changes still require `TenantWrite` and `config:update`.

**Data and limits.** Use `packages/db/src/schema/tenants.ts:4–36`, `billing.ts:18–29,147–148,238–255`, `learners.ts:21–32,122–126` and `learner-billing.ts:315–370` in that directory. Match the seats handler's population and exclusion of released learners. Use the existing tenant, subscription, pool and contract indexes. Label licensing tier separately from a billing plan. No schema migration proposed. Test execution plans before adding an index. Return contract IDs in deterministic keyset order, bind the cursor to caller, scope and tenant. Proposed p95 under 350 ms for a section, deadline 1.5 s. Reuse existing source deadlines for independent tabs. Return no learner identifiers, credential fields, contacts, raw settings, card fragments or processor IDs. Log `platform.tenant.section.read` with request ID, actor, permitted acting-for reference if applicable, tenant, section, outcome and reason code. Withhold sensitive data if audit fails.

**Dependencies and proof.** Contracts first, then platform route policy, reviewed route register, BFF allowlist and owner tests. Test all nine families with baseline, narrowed and empty grants. Cover duplicate tenant names, a mismatched ticket scope, invalid UUIDs, cursor substitution, multiple contracts, pool-only billing, no cap versus unknown cap, and a non-pilot subscription. Parse every response branch. Inject a single billing failure and confirm null billing data with unaffected seat facts. No tenant-specific flag or learner list from this item.

## B4 · P0 · L · Case-bound learner record

**Decision requested.** Limit the first read to verified case metadata for J6 and J16. The seeded learner endpoint assumptions do not hold on this revision. Do not re-enable them or automatically transfer a platform role into a workforce assignment.

- The list, detail and profile handlers in `services/admin-svc/src/routes/platform.ts:1026–1080` use `retiredStaffAlias`, which returns 403 with `governed_workflow_required` in `services/admin-svc/src/lib/legacy-staff-boundary.ts:9–11`. The profile BFF still calls that upstream in `apps/platform-admin/src/app/api/platform/learners/[id]/profile/route.ts:149–183`. A separate placement-review read in `profile-revisions/route.ts:36–95` under the same learner directory requires `LearnerProfileReview` and a support reason. Keep that narrower check.
- Identity already offers GET `/api/staff/v1/support/users/:userId/cases` for **assigned** open or recent cases. See `services/identity-svc/src/routes/workforce-support.ts:100–104,150–192`. A learner ID and a user ID have different meanings. The reporter in `support_tickets.user_id` cannot establish a guardian's case concerns a particular child. `learning_support_cases` belongs to a separate educational workflow (`packages/db/src/schema/support-cases.ts:1–18,76–84`). Do not combine those queues or infer the intended child.
- GET `/dsar` filters status, type and free text in `services/data-governance-svc/src/routes/dsar/index.ts:190–242`. GET `/api/staff/v1/privacy/cases` allows only a cursor and a live assigned privacy case in `services/data-governance-svc/src/routes/workforce-privacy.ts:17–85`. Neither supplies a learner-specific list. Preserve both owner boundaries. Audit has exact resource filters in `services/admin-svc/src/routes/audit.ts:128–180` and `services/audit-svc/src/routes/staff-audit.ts:18–26,42–66,94–105`. Reuse only direct, authorized events with a verified resource identifier. Do not imply that related records are covered.
- The aggregate in `services/admin-svc/src/routes/platform-learning-evidence.ts:57–94` has no learner selector. The identified routes in `services/reports-svc/src/workforce/reports.ts:322–330` explicitly fail without a verified projection. Keep identified evidence unavailable. There is no request here to collect additional learning content.

**Proposed contract.** In `packages/admin-contracts/src/platform-records.ts`, specify identity-svc GET `/api/staff/v1/support/cases/:caseId/learners/:learnerId/context?state=open|recent&cursor=&limit=`, no body. Resolve the verified ticket first, then compare the learner's user ID and tenant to its subject and tenant. Reject ambiguous, transferred, released or unverified relationships. Apply the same owner checks before looking up any subject, even when the request comes directly from a service client. Reuse the assigned-case predicate and the existing open or 30-day recent window. No lookup by name. This depends on the owner being able to verify a current relationship for this purpose. Without it, defer the read.

```ts
const caseParams = z.object({ caseId: z.string().uuid(), learnerId: z.string().uuid() }).strict()
const caseQuery = z.object({
  state: z.enum(["open", "recent"]).default("open"),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25)
}).strict()
const caseContext = envelope(z.object({
  items: z.array(z.object({
    caseRef: z.string().uuid(), status: z.enum(["open", "in_progress", "escalated", "resolved", "closed"]),
    priority: z.enum(["low", "normal", "high", "urgent"]), updatedAt: z.string().datetime()
  }).strict()).max(50), nextCursor: z.string().min(1).max(512).nullable()
}).strict())
```

**Authority.** The platform ceiling for the learner console is Super, Security, Support and Care with `Permission.LearnerRead`. The proposed case read also needs `SupportRead`, a verified non-emergency workforce support assignment with `learners.view` and `supportCases.view`, live case scope and a permitted purpose. Support and Care are the only candidate families under the current migration mapping. Validate Care's actual grant independently and never send view-session eligibility, links, evidence or controls. Super, Security, DevOps, Engineering, Sales, Marketing and Finance cannot use this case projection by family. No implicit grant for a wildcard. The shadow comparator is not a source of authorization. See `packages/security/src/staff-policy-catalog.ts:39–46,65–69,85–86,109–113`, `staff-migration.ts:25–44,69–91` and `permissions.ts:128–130,160,278–293,349–358` in that directory. Require the existing fresh MFA and verified purpose for learner reads. No mutation, added step-up, high-risk key or mutation receipt.

**Data and proof.** Recheck tenant and subject on every returned ticket, including recent cases. Use exact ID, tenant and user bindings in `packages/db/src/schema/learners.ts:21–32,122–126`, `support.ts:11–34`, and current workforce context. Return only authorized case metadata. Suppress names, titles, text, guardian data, diagnostics, IEP and academic content. No migration proposed. Use existing ticket IDs and the tenant index, validate plans against broad case assignments. Bind the keyset to case, caller, assignment epoch and state. Proposed p95 400 ms, deadline 1.5 s. Record `support.learner_context.read` with actor, assignment, epoch, purpose, scoped subject reference, case, tenant, request ID and outcome before disclosure. Never put the reason text in logs. Require a reviewed staff manifest entry, identity gateway binding, current policy and object-level authorization. Test all nine families, stale grants, disabled sessions, same-parent siblings, another tenant, reused case cursors, unverified subjects, Care field minimization, contract strictness and failed audit or failed read yielding no disclosed data.

**Deferred scope.** Keep learner-specific privacy history out until a valid privacy mandate intersects an authorized learner record. No such nine-family mapping is established by the shadow comparator. The governance owner would need an exact `tenant_id + subject_type = learner + subject_id` predicate on assigned cases in `packages/db/src/schema/data-governance.ts:76–114`. Do not expose a generic compliance query or introduce a new permission. Evidence requires a verified producer and revocation feed before a separate proposal. Neither belongs in the current build authorization.

## B1 · Search and record lookup | P0 · L · To build

**J16, shell and command palette.** The proposed owner is `admin-svc`.

The existing GET `/api/admin-svc/search` has a misleading role check. `services/admin-svc/src/routes/search.ts:8–25,32–69` names both administrators, searches users by name or email and learners and tenants by name, and returns up to five per group. In the normal mount, `services/admin-svc/src/index.ts:165–176` first applies the platform namespace wall. `lib/namespace-guards.ts:4–27,52–64` explains the historical shared guard. `lib/owner-route-policy.ts:92,504,720–747` independently limits this route to PLATFORM_ADMIN. **The district role cannot pass those checks.** Keep both protections. Log the redundant local check for separate cleanup and test district denial against the mounted server. Never use this endpoint as fallback.

The palette filters translated navigation and actions locally (`apps/platform-admin/src/components/shell/CommandPalette.tsx:35–66`). The staff manifest reserves GET search and saved views, but declarations confer no access (`packages/admin-contracts/src/staff-route-manifest.ts:1–5,34–37`). API003–006 are absent from the installed gateway owners (`apps/platform-admin/src/lib/platform-api/staff-gateway.ts:3–24`) and mounted staff routes (`services/admin-svc/src/lib/legacy-route-register.ts:1–7`).

### Shared decision for B1 and B3

The nine console families and eight workforce roles have different authority. The migration comparison maps Support and Care to one workforce role and Engineering and DevOps to another. It has no Security entry (`packages/security/src/staff-migration.ts:25–43`). A workforce session deliberately has an empty legacy permission set (`apps/platform-admin/src/lib/auth/workforce-session.ts:38–49`). The current platform policy decoder verifies a different bearer family (`services/admin-svc/src/lib/owner-route-policy.ts:579–602`, `packages/security/src/workforce-token-family.ts:2–7`).

**Recommendation for owner review.** Reserve the staff paths below for new platform-only registrations. Require a route-specific, additive authority check under `requirePlatformPermissionPolicy` that can verify a current workforce assignment, its approved platform permission ceiling and the destination owner's decision together. Prove the identity and assignment binding before any read. Keep every existing route, token acceptance rule and cookie unchanged. No automatic role translation, no restoration of legacy permissions, no blanket bearer acceptance. If the owner cannot satisfy both policies, leave the affected capability unconfigured. Add only approved methods to the platform BFF and admin registry binding (`apps/platform-admin/src/lib/platform-api/service-registry.ts:7–15`). No new service.

### Request, result and access

Propose **POST `/api/staff/v1/search`** as a read with a JSON body and no URL query. A new method keeps identifiers and search text out of URL histories. Leave the reserved GET unmounted. Use explicit submission for sensitive searches. Do not send keystrokes for learner lookups.

| Entity | Console family ceiling before owner checks | Permission and additional scope |
|---|---|---|
| Tenant | Super, Sales, Marketing, Finance, Support, Care | `TenantRead` and a matching district, school or family grant for the specific tenant type |
| Learner | Super, Security, Support, Care | `LearnerRead` and `learners.view`, exact reference, active assigned case scope, verified subject, reason and fresh MFA |
| Operator | Super | `UserRead` and a permitted `staff.view` directory projection |
| Case | Super, Support, Care | `SupportRead` and `supportCases.view` for the assigned case |
| Account | Super, Finance, Sales | `BillingRead` and `subscriptions.view` within the billing owner's projection |
| Invoice | Super, Finance, Sales at the Billing console | `BillingRead` and `invoices.view`. The staff policy restricts invoice data to Finance |
| Job | Super, DevOps, Engineering | `JobsRead` and owner-approved operational scope for the environment and service |
| Operation ID or audit event | Super, DevOps, Engineering, Security | `AuditRead` and `auditEvents.view` for an allowed audit projection |

These **upper bounds** still require effective grants. See `apps/platform-admin/src/lib/rbac/roles.ts:75–185,343–415`, `lib/auth/console.ts:71–76`, `packages/security/src/permissions.ts:246–367,420–462` and `packages/security/src/staff-policy-catalog.ts:14,39–45,56–58,65,85,97`. In particular, `sys` alone cannot read learners and a role holding `UserRead` without Access cannot search operators. Evaluate current assignments before querying and each candidate before serialization. The proposed initial learner flow requires both the verified case and the B4 mandate, which leaves only potentially eligible Support and Care assignments. Do not activate privacy lookup by analogy. Use a supplied tenant only to narrow server-derived scope. Deny customer, impersonated and support-session bearers. Omit unauthorized groups, counts and links. A learner query must use an exact opaque UUID, never a name. An inaccessible exact ID and a nonexistent ID must be indistinguishable. No change permission, mutation, mutation receipt or new step-up scope. Preserve `staff-policy.ts:152,172–193` including the five-minute MFA boundary for learner reads.

Proposed Zod in `packages/admin-contracts/src/platform-search.ts`. Each authorized group carries an independent source envelope. Import `isSafeRecordId` and `safeReturnPath` from `record-links.ts:31–73`.

```ts
const Kind = z.enum(["tenant","learner","operator","case","account","invoice","job","operation","audit"])
const Ref = z.string().refine(isSafeRecordId)
const Cursor = z.string().min(1).max(1024)
const SearchBody = z.object({
  q: z.string().trim().min(2).max(128),
  kinds: z.array(Kind).min(1).max(9),
  tenantId: z.string().uuid().optional(),
  caseRef: Ref.optional(), reasonRef: Ref.optional(),
  cursor: Cursor.optional(), limit: z.number().int().min(1).max(25).default(15)
}).strict().refine(v => new Set(v.kinds).size === v.kinds.length).refine(v => !v.kinds.includes("learner") ||
  (v.kinds.length === 1 && z.string().uuid().safeParse(v.q).success && !!v.caseRef && !!v.reasonRef))
const Hit = z.object({
  ref: Ref, label: z.string().min(1).max(120),
  href: z.string().refine(p => safeReturnPath(p, ["/platform"]) === p)
}).strict()
const SearchResult = z.object({
  groups: z.array(z.object({kind: Kind, result: envelope(z.array(Hit).max(25))}).strict()).max(9),
  nextCursor: Cursor.nullable()
}).strict()
```

Only the owner may derive a link from the exact kind-to-console allowlist, after that console can open the reference. The Support page already validates this pattern (`apps/platform-admin/src/app/platform/support/page.tsx:16–30`). Withhold unsupported destinations. Use an opaque case-scoped learner reference and a neutral case label, never a name, email, grade, IEP, evidence snippet, payment detail or raw case text. Respect billing-owner reason challenges. Recheck on open.

**Sources and indexes.** Read through the owning services. In `packages/db/src/schema/`, verify tenant and learner keys (`tenants.ts:4–7`, `learners.ts:21–32`), ticket IDs and scope (`support.ts:11–33`), subscriptions and distinct invoice stores (`billing.ts:18–29,147–148,192–224,319–350`), job registry and ledgers (`jobs.ts:20–24,142–145`), receipts (`operation-receipts.ts:23–28`) and audit rows (`admin.ts:20–56`). The current Billing account read includes seat-only accounts (`services/admin-svc/src/routes/platform.ts:2421–2455,2497–2501`). Require billing-svc to resolve canonical invoice and account references. Use the identity staff directory, never the general users search. Bind case IDs to the owner's authorized case source before joining ticket data. No global search copy. Reuse exact-key indexes. Add a forward-only normalized tenant-name prefix index with stable ID tiebreaker only if query plans justify it. Disable the route to roll back.

**Limits and audit.** Target p95 ≤450 ms, 600 ms per owner, 1.2 s overall. Proposed cap of 30 submissions per operator per minute, five learner lookups per minute, HTTP 429 with Retry-After. Use a signed cursor bound to actor, grant epoch, environment, scope and query digest. Return at most 25 total, exact matches first, then stable kind and ID. No shared cache. Record `platform.search.read` and `platform.search.learner` with request, actor, assignment, purpose reference, scoped resource reference, time, decision and outcome including zero matches and denials. Exclude raw queries from logs. Commit learner audit before disclosure. A failed audit blocks that group.

**Acceptance and dependencies.** Test all nine families × nine kinds with full, empty, narrowed, expired and revoked assignments. Include district denial, wildcard escaping, cross-tenant attempts, changed grants between pages, cursor tampering, no repeated hits, rate limits and no PII in URLs or logs. Validate both sides of the Zod contract, all eight states per group, timeout with null data beside a good group, and failed-audit nondisclosure. Require authority approval and verified destinations including B2, B4 and B5. The current learner list, detail and profile aliases explicitly return a governed-workflow denial (`services/admin-svc/src/routes/platform.ts:1029,1066,1080`, `lib/legacy-staff-boundary.ts:9–10`).

## Shared requirements for B10d through B10h

Each decision below covers a separate owner workflow. Keep the proposed schemas in separate `packages/admin-contracts/src/platform-*.ts` modules named for the workflow, with these shared types in `platform-operation.ts`. Import the common source envelope. These proposed reads and writes do not confer a grant.

```ts
const Uid = z.string().uuid()
const Justification = z.string().trim().min(8).max(500)
const Revision = z.string().regex(/^[A-Za-z0-9_.:-]{1,128}$/)
const ProofHeaders = z.object({
  idempotencyKey:z.string().regex(/^[a-zA-Z0-9_.:-]{16,128}$/),
  expectedVersion:Revision
}).strict()
const OperatorRef = z.object({ id:Revision, displayName:z.string().max(100).nullable() }).strict()
const OperationEvidence = z.object({
  operationId:Revision, actionKey:Revision, actor:OperatorRef,
  impersonator:OperatorRef.nullable(), at:instant,
  result:z.enum(["ok","partial","blocked","error"]),
  auditStatus:z.enum(["pending","confirmed","delayed","failed"]),
  deliveryStatus:z.enum(["none","queued","delivering","delivered","partial","failed"])
}).strict()
const MutationOutcome = z.object({
  resourceRef:Revision, version:Revision, receipt:OperationEvidence
}).strict()
const NoQuery = z.object({}).strict()
```

- All listed singleton reads use `NoQuery`, no body and no pagination unless specified. Writes use `NoQuery`, the specified body and the normalized `Idempotency-Key` and `If-Match` headers above. Use a verified source revision for initial creation. Bind any proof to operation, environment, actor, session, target and body digest. Use only the verified credential family and existing single-use verification mechanism. Do not accept a client assertion of role, tenant ownership, recipient, identity verification or approval.
- Return `MutationOutcome` for each accepted command including its immutable receipt, with `impersonator` carrying the applicable acting identity under the existing wire convention (`apps/platform-admin/src/lib/platform-api/mutation-receipt.ts:4–16`). Project the operator and acting-for identity explicitly. Carry the target separately. Refusals before a permitted target is known return a neutral status without a resource reference. Audit every attempt by operation key with the common fields. Save the operation record and audit intent atomically, avoid duplicate side effects on replay, and fail closed when required audit cannot commit. A failed audit triggers a persistent attention block. Show queued delivery separately from completion.
- Before activating a proposed high-risk key, register it additively in `packages/security/src/platform.ts` under `HIGH_RISK_OPERATIONS` with its named primary permission and scope below. Always enforce the other permissions, owner mandate, reason, confirmation and fresh proof in the owner service. Keep workforce approval, action hash and step-up handle independent of the legacy exchange. No exchange between token families. Where current authority cannot express the required binding, withhold the action pending separate approval. Never widen an existing scope or turn a disabled rollout check into proof.
- Proposed defaults per item are 16 KiB body maximum, 30 reads and five commands per operator per minute, read p95 400 ms and 1.5 s deadline, command acknowledgement p95 800 ms and 3 s deadline. External effects continue in owner-managed jobs. On timeout reconcile by operation ID before retry. No retries with a new key until reconciled. Disable entry and drain accepted operations on rollback. Keep forward-only schema and audit history.
- Apply the common nine-family suite to each method. Exercise every operation key, payload variant, grant and tenant boundary, stale revision, invalid proof, duplicate request, audit refusal, withheld links, malformed receipt, owner timeout and independent failed reads with null payloads. Tests must show no mutation in read-only markup. Use the effective permission names in `packages/security/src/permissions.ts:13–41,60–84,246–368`, family ceilings in `apps/platform-admin/src/lib/rbac/roles.ts:74–185,343–416` and workforce assignments in `packages/security/src/staff-policy-catalog.ts:56–73,90–93,109–113`. Deny all families outside each named ceiling.

## B10d · Pilot conversion and end | P0 · L · To build

**J3 and Tenant 360.** Provisioning exists in `services/identity-svc/src/routes/pilots.ts:63–93`. `services/billing-svc/src/routes/pilot-provisioning.ts:61–62,126–159` marks the entitlement as a pilot. The list in `pilot-status.ts:163–181` also accepts enterprise and district plans, while detail takes an active subscription without checking its origin. Neither is sufficient authority to end or convert it. The BFF exposes creation and reads in `apps/platform-admin/src/lib/platform-api/bff-allowlist.ts:181–182,235`. No terminal decision is wired.

Propose billing-svc GET and POST `/api/billing/admin/tenants/:tenantId/pilot-lifecycle`. Use the specified path and an exact verified pilot subscription. GET returns `PilotState`. POST accepts `PilotDecision` and returns `MutationOutcome`.

```ts
const PilotParams = z.object({tenantId:Uid}).strict()
const PilotState = envelope(z.object({
  subscriptionId:Uid, version:Revision, expiresAt:instant.nullable(),
  state:z.enum(["active","expired","converted","ended"])
}).strict())
const PilotDecision = z.discriminatedUnion("action",[
  z.object({action:z.literal("convert"), subscriptionId:Uid, orderId:Uid, reason:Justification}).strict(),
  z.object({action:z.literal("end"), subscriptionId:Uid, reason:Justification}).strict()
])
```

- Super only under current Pilots visibility. Read with `TenantRead` and any required audited support reason. Change requires `TenantWrite` and `BillingManage`. Proposed high-risk `pilot.convert` and `pilot.end` use primary `BillingManage`, scope `config:update`, with independent fresh approval of the exact consequence. Never reuse a creation grant. Conversion requires a previously authorized order for that same tenant. Never create an order, collect payment or cancel a customer subscription through this decision.
- Match the pilot origin and entitlement in `packages/db/src/schema/billing.ts:18–29,147–148,238–255,409–449` and the sales owner's order evidence in `sales.ts:191–225`. Add a forward-only transition ledger unique on tenant and pilot subscription for the terminal decision, with a unique operation ID. Reject ambiguous active subscriptions, stale order evidence and double conversion. Audit `pilot.lifecycle.read` plus both operation keys. No learner or contact details. Test ordinary enterprise subscriptions, competing end/convert requests, expired entitlements, partial provisioning, and unchanged paid access. Without B10d, keep creation and verified monitoring only.

## B10e · Account recovery notice | P0 · L · To build

**J5, Billing → Recovery.** `services/billing-svc/src/routes/admin-subscriptions.ts:142–170` reads a subscription or revokes access. `routes/ops-recovery.ts:4–16,168–175` replays provider events. Neither prepares a customer reminder. Keep provider replay and revocation separate from this flow.

Propose billing-svc GET and POST `/api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery-notice`. GET returns `RecoveryState`. POST accepts `RecoveryCommand` and returns `MutationOutcome`. The returned resource reference identifies the draft or send operation. Only a confirmed provider outcome may be called delivered.

```ts
const RecoveryParams = z.object({tenantId:Uid, subscriptionId:Uid}).strict()
const RecoveryState = envelope(z.object({
  version:Revision, draftId:Uid.nullable(), template:Revision.nullable(),
  state:z.enum(["eligible","draft","queued","sent","delivered","failed","ineligible"]),
  deliveryAt:instant.nullable()
}).strict())
const RecoveryCommand = z.discriminatedUnion("action",[
  z.object({action:z.literal("draft"), template:Revision, reason:Justification}).strict(),
  z.object({action:z.literal("send"), draftId:Uid, reason:Justification}).strict()
])
```

- The billing console ceiling is Super, Finance and Sales with `BillingRead` and the exact account scope. The existing recovery handler restricts the upstream read to Super (`services/billing-svc/src/routes/admin-subscriptions.ts:85–86,142–149`). Preserve that stricter gate for this workflow. Only Super with `BillingManage` can draft or send against this source. Finance and Sales retain authorized account facts only. No new right to recovery details. Keep workforce Finance scope where required. Operation `billing.recovery.draft` stores an approved template reference with no external effect and no additional step-up. Proposed high-risk `billing.recovery.send` requires `BillingManage`, `config:update`, refreshed arrears evidence and the verified billing contact. Recheck contact preferences and outstanding balance immediately before dispatch. No arbitrary recipients, free-text messages or charge attempts.
- Use subscriptions and canonical invoices in `packages/db/src/schema/billing.ts:18–29,147–148,192–224`. Add forward-only `billing_recovery_notices` keyed by tenant, subscription and draft ID, with unique send operation and a pending-delivery index. Require an approved billing-owned template, transactional outbox and reconciled delivery provider. No direct access to an unregistered communications service. Audit `billing.recovery.read` and the operation keys. No learner data, email addresses, payment instruments or message bodies cross the boundary. Test paid-between-draft-and-send, stale recipient, missing delivery integration, rate limits and duplicate provider callbacks. Without this item, omit customer messaging.

## B10f · Governed flag rollout | P0 · L · To build

**J8, Feature flags.** The current inventory resolves static keys and emergency overrides. The legacy PATCH is retired (`services/admin-svc/src/routes/feature-flags.ts:61–96`). API064 handles bounded configuration domains under `settings.edit`, with an approval digest and version check (`services/admin-svc/src/routes/workforce-config-change.ts:10–18,95–150,271–315`). That route cannot establish percentage rollout or a flag-specific grant.

Propose admin-svc GET and POST `/api/staff/v1/operations/flags/:key/rollout`. GET returns `FlagState`. POST accepts `FlagIntent` and returns `MutationOutcome`. Resolve the static key and environment before creating a proposal. Return at most the last 20 stages and label the history as partial when truncated. Derive the cohort inside the owner. Do not accept a tenant selector, create action, new flag name or emergency override.

```ts
const FlagParams = z.object({key:z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,95}$/)}).strict()
const Percent = z.number().int().min(0).max(100)
const FlagState = envelope(z.object({
  version:Revision, enabled:z.boolean(), share:Percent,
  observedShare:Percent.nullable(), verifiedAt:instant.nullable(),
  state:z.enum(["pending","applying","verified","blocked","rolled_back"]),
  history:z.array(z.object({version:Revision, share:Percent,
    appliedAt:instant, verifiedAt:instant.nullable()}).strict()).max(20),
  truncated:z.boolean()
}).strict())
const FlagIntent = z.discriminatedUnion("action",[
  z.object({action:z.literal("propose"), enabled:z.boolean(), percent:Percent,
    changeRef:Revision, reason:Justification}).strict(),
  z.object({action:z.literal("advance"), approvalId:Uid, digest:Revision, reason:Justification}).strict(),
  z.object({action:z.literal("rollback"), approvalId:Uid, restoreVersion:Revision,
    digest:Revision, reason:Justification}).strict()
])
```

- Read requires `FeatureFlagsRead`, flag console and `featureFlags.view` for Super, Engineering and DevOps. The family write ceiling is Super and DevOps with `FeatureFlagsWrite`. The workforce check further requires a verified sys assignment with `featureFlags.edit`, plus another sys reviewer with `featureFlags.approve`. An ops assignment cannot edit. No write by family alone. A proposal freezes the exact forward or recovery diff without changing runtime. API022 is an existing owner operation. The new route never receives a self-asserted approval. For recovery, propose the prior version's values and record that version in the approval digest. Use existing API022 only where its owner can enforce the flag-specific decision. Otherwise hold execution.
- Audit `feature_flags.rollout.read`, `feature_flags.propose` (no runtime effect or extra elevation), high-risk `feature_flags.advance` and `feature_flags.rollback` with primary `FeatureFlagsWrite`, existing `config:update` scope and independent digest-bound review per stage. No use of the retired PATCH. Store forward-only rollout revisions and verification records keyed by environment, key and version with a unique approval digest. Keep `packages/db/src/schema/admin.ts:60–94` history intact. Depend on an opt-in consumer capable of deterministic cohort evaluation and readback. Without that producer, defer writes. No learner or tenant lists leave the evaluator. Test unknown keys, forced kill priority, self-approval rejection, stale digest, unverifiable rollout and rollback recovery.

## B10g · Case-bound support session and receipt | P0 · L · To build

**J6, Support → case.** The identity owner already checks durable sessions, capability, workforce bearer, consent and read-only mode (`services/identity-svc/src/routes/impersonation.ts:203–241,277–344`). `lib/durable-impersonation.ts:116–130,168–177,212` in that service requires an assigned open or in-progress case for the exact subject and tenant and stores a justification ticket ID. History filters by actor and cursor, without a case selector (`routes/impersonation.ts:484–526`). Consent requests exist in `routes/workforce-support.ts:198–310`. The declared API038, API039 and API080 paths in `packages/admin-contracts/src/staff-route-manifest.ts:69–70,111` are absent from `apps/platform-admin/src/lib/platform-api/staff-gateway.ts:4–11`. A consent request is not a live view session.

Propose identity-svc bindings under `/api/staff/v1/support`. All operations must preserve the identity owner's current durable checks. A projection may summarize session status only. Do not create a new way to read subject data.

| Method and suffix | Inputs → response | Authority and operation |
|---|---|---|
| POST `/cases/:caseId/view-sessions` | CasePath, StartView → MutationOutcome | API038, `viewAs.create`, high-risk `impersonation.start`, `ImpersonationStart` and `user:impersonate`. Bind consent, purpose and actor, never return a bearer in a receipt. |
| GET `/view-sessions/:sessionId/projection` | SessionPath → ViewProjection | API080 status only under `viewAs.view`, live session and matching case. Audit `support.view.status.read`. |
| DELETE `/view-sessions/:sessionId` | SessionPath, no body → MutationOutcome | API039, `viewAs.delete` for the actor's own session. No extra elevation for stop. Keep the existing bearer stop path available even after authority narrows. |
| GET `/cases/:caseId/view-receipts` | CasePath, ReceiptPage query → CaseReceipts | `supportCases.view` and `viewAs.view`. Audit `support.case.view_receipts.read` before disclosure. |

```ts
const CasePath = z.object({caseId:Uid}).strict()
const SessionPath = z.object({sessionId:Uid}).strict()
const StartView = z.object({consentRequestId:Uid, reason:Justification}).strict()
const ViewProjection = envelope(z.object({
  caseRef:Uid, expiresAt:instant, mode:z.literal("read_only"),
  state:z.enum(["active","ended","expired","revoked"])
}).strict())
const ReceiptPage = z.object({
  limit:z.coerce.number().int().min(1).max(25).default(10),
  cursor:z.string().min(1).max(512).optional()
}).strict()
const CaseReceipts = envelope(z.object({
  items:z.array(OperationEvidence).max(25),
  nextCursor:z.string().min(1).max(512).nullable()
}).strict())
```

- Support only with verified `SupportRead`, `ImpersonationStart`, active non-emergency support assignment and exact case mandate. Recheck on every call. Super and Security permissions alone do not satisfy the workforce gate. Customer Care receives no traces of this flow, including labels and receipts. All other roles denied. Do not transfer any support bearer to a new URL. API080 stays unconfigured unless its owner can verify both session and case without expanding `packages/security/src/support-read.ts:6–40`. Do not change duration or cookie rules. Keep remote termination separate under `impersonation.remote_end` and `user:impersonate`.
- Resolve the subject only from the verified case. No client-supplied learner ID, account data, consent contents or reason text in returned evidence. Use `packages/db/src/schema/support.ts:11–34`, `impersonation.ts:15–41,56–86` and `operation-receipts.ts:23–28`. Add a forward-only relation between verified ticket, session and receipt, unique per operation, indexed on tenant, ticket, event time and operation ID. Never reconstruct history from free-text reasons. Page using a signed case-bound cursor, newest first. Test closed and reassigned cases, same-tenant wrong subject, revoked guardian consent, persistent band through navigation, replayed starts, immediate stop, remote-end proof and Care denial. Without this item withhold control-plane start and case receipts where checks cannot be proven.

## B10h · Privacy case verification and execution evidence | P0 · L · Conditional

**J12, Privacy requests and Privacy jobs.** Legacy intake, verification, approval and fulfillment already exist at `services/data-governance-svc/src/routes/dsar/index.ts:138–178,315–335,350–369,392–424`. Legacy fulfillment explicitly checks fresh erasure proof in that branch. Do not infer equivalent export authorization. The platform allowlist at `apps/platform-admin/src/lib/platform-api/bff-allowlist.ts:211–231` exposes GET for the DSAR pair. Separately, the scoped execution owner requires `data:erase` for job writes (`services/data-governance-svc/src/routes/privacy-execution.ts:36–55`). A scoped job cannot certify a complete DSAR. Both existing contracts stay unchanged.

The workforce queue exists at `services/data-governance-svc/src/routes/workforce-privacy.ts:17–85`. API070–072, API078 and API079 are declared in `packages/admin-contracts/src/staff-route-manifest.ts:101–103,109–110` without bindings in `apps/platform-admin/src/lib/platform-api/staff-gateway.ts:4–11`. Propose data-governance-svc owner bindings under `/api/staff/v1/privacy/cases`. All case-specific paths take `CasePath`. The owner resolves tenant, case, subject and scope from the mandate. No direct subject selector.

| Method and suffix | Input → response | Additional authority, operation and proof |
|---|---|---|
| POST collection | Intake → MutationOutcome | `privacyCases.create`, `privacy.intake`. Reference an authenticated, verified intake channel. No execution authority. |
| PATCH `/:caseId` | Verification → MutationOutcome | `privacyCases.edit`, `privacy.verify`. Validate the evidence at the owner. A checkbox cannot assert identity. |
| POST `/:caseId/preview` | Empty JSON object → PrivacyPreview | Read only, `privacyCases.view`, audit `privacy.preview.read`. No mutation headers. |
| POST `/:caseId/execute` | Execute → MutationOutcome | `privacyCases.approve`, separate approved action and fresh proof. Use `dsar.erase` with `data:erase` or `compliance.export` with `data:export` for the actual operation. |
| GET `/:caseId/receipt` | No body → PrivacyEvidence | `privacyCases.view`, audit `privacy.receipt.read`. Only verified scope and evidence. |

```ts
const PreviewInput = z.object({}).strict()
const Intake = z.object({intakeRef:Uid, purpose:Justification}).strict()
const Verification = z.object({evidenceRef:Uid, reason:Justification}).strict()
const PrivacyPreview = envelope(z.object({
  digest:Revision, action:z.enum(["erase","export"]), hold:z.boolean(),
  scope:z.enum(["scoped","full"]), verified:z.boolean()
}).strict())
const Execute = z.object({
  action:z.enum(["erase","export"]), approvalId:Uid, digest:Revision, reason:Justification
}).strict()
const PrivacyEvidence = envelope(z.object({
  scope:z.enum(["scoped","full"]), state:z.enum(["pending","blocked","partial","complete"]),
  receipt:OperationEvidence, evidenceRef:Revision.nullable()
}).strict())
```

- Require `ComplianceRead` and Compliance visibility for the legacy ceiling of Super, Security and Finance. Restrict all writes to effective `ComplianceManage` and Super or Security at the family layer. The legacy DSAR processor narrows this further to Super through this app (`services/data-governance-svc/src/routes/context.ts:29–30,55–63`). For any step that relies on the legacy owner, keep that restriction. A separate live privacy mandate is mandatory on the workforce path. No automatic admission. The migration comparator has no mapping to privacy and no Security mapping. In particular, sys alone cannot create or verify. **Recommend deferral where the authority intersection is empty.** Never remove a mandate to complete the journey.
- Require independent, non-self approval through API022 only when it verifies the exact action. For proposed high-risk `privacy.verify` and `privacy.approve`, require primary `ComplianceManage` and retain `data:erase` for the existing workforce privacy decision (`services/identity-svc/src/routes/workforce.ts:21–24,206–222`). An export also requires its own fresh `data:export` proof at execution. Withhold execution unless both gates can be met. Keep `privacy.intake` a reasoned intake without additional elevation. Do not reuse a verification or approval proof for execution. No downgrade of the separate scoped jobs policy.
- Preserve owner audit by operation, signed approval digest and coverage of holds and all required sources. No learner data, proof documents, download credentials or case notes in the control-plane response. Use `packages/db/src/schema/data-governance.ts:76–138,218–309` for requests, events, artifacts, erasure fences and holds. Add only a forward-only evidence binding keyed by tenant, case, operation and digest if the existing receipt store cannot provide that link. Index by case and operation. Require legal-hold enforcement and complete owner attestations before marking full completion. Test changed identity evidence, attempts to self-approve, swapped subjects, wrong operation scopes, partial owner failures, erased subjects, hold races and suppression of download secrets. Without this item retain only existing owner-authorized reads and independently valid scoped operations.

## B3 · Operator preferences and saved views | P1 · M private · To build

**J16, grids, palette and operator menu.** The proposed owner is `admin-svc`.

The grid defines cursor-free saved queries and URL serialization (`packages/admin-contracts/src/grid.ts:39–53,96–121,183–184`). Access generates role presets (`apps/platform-admin/src/app/platform/access/AccessClient.tsx:1011–1017`), and grid density is local component state (`components/ui/AdminDataGrid.tsx:188–207`). The persisted `admin_saved_views` table requires both tenant and school (`packages/db/src/schema/admin-saved-views.ts:23–34,41–75`). Platform notification preferences have a different purpose (`packages/db/src/schema/admin.ts:98–108`). Neither should be repurposed. Until approval use validated, non-sensitive URL filters and local density only.

### Proposed routes

Paths below follow `/api/staff/v1/me`. List and delete requests have no body. Write requests have no query. Derive the owner from the session. Reject caller-supplied owner and team membership. Use an idempotency key on writes and If-Match on revisions or removal.

| Method and path | Query or body → response | Operation key and additional authority |
|---|---|---|
| GET `/saved-views` | List → Views | `savedViews.view`, self and authorized surface |
| POST `/saved-views` | View → Change | `workspace.view.save`, `savedViews.create` for new, `savedViews.edit` for owned revisions |
| DELETE `/saved-views/:viewId` | UUID path → Change | `workspace.view.remove`, `savedViews.delete`, owner only |
| GET `/workspace` | WorkspaceQuery → Workspace | Own preferences, pins and recent references with fresh destination checks |
| POST `/workspace` | Edit → Change | `workspace.preferences.set`, `workspace.pin.set`, `workspace.recent.record` or `workspace.recent.clear`, strictly self-only |

**Permissions and targeting.** Require `Permission.PlatformRead` plus the effective destination permission on reads. All nine families are potential self-readers. The workforce catalog `packages/security/src/staff-policy-catalog.ts:121–124` permits only personal scope, and audit may only read. Super, DevOps, Finance, Sales, Marketing, Support and Care may request self writes only with a verified assignment and an explicit applicable write grant. Engineering remains read-only. Security needs an approved mapping. Propose a separate, initially unassigned `workspace:self:write` for preferences, pins and history only, because `PlatformRead` cannot authorize a write and customer self-service grants are unrelated. No automatic assignment. Keep those writes absent unless the owner independently authorizes a named grant. Continue to use `savedViews.create/edit/delete` for personal view mutations. No read permission authorizes a write. Server-recheck access to each surface and referenced object, tenant, environment and scope on every read, write and replay.

**Team sharing stays outside this design.** Scope `I` binds the owner to the individual staff ID (`packages/security/src/staff-policy.ts:159–169`). A team membership source and an independently approved distribution policy are missing. Reject team visibility, team filters and team mutation bodies. Private changes require no additional step-up. Personal views inherit no access to records.

Proposed Zod in `packages/admin-contracts/src/operator-workspace.ts`. Reuse only the search reference and cursor validators.

```ts
const Key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/)
const List = z.object({surface: Key.optional(), cursor: Cursor.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25)}).strict()
const WorkspaceQuery = List.pick({surface:true})
const Scalar = z.union([Key, z.number().finite(), z.boolean()])
const Filter = z.object({field: Key, op: z.enum(["eq","neq","contains","gt","lt","gte","lte","in","between"]),
  value: z.union([Scalar, z.array(z.union([Key,z.number().finite()])).min(1).max(20)])}).strict()
const View = z.object({
  id: z.string().uuid().optional(), surface: Key, label: z.string().trim().min(1).max(80),
  visibility: z.literal("private"), columns: z.array(Key).max(40),
  query: z.object({pageSize: z.union([z.literal(25),z.literal(50),z.literal(100)]),
    sort: z.object({columnKey: Key, dir: z.enum(["asc","desc"])}).strict().nullable(),
    filters: z.array(Filter).max(12), search: z.literal(""), tab: z.union([Key,z.literal("")])}).strict()
}).strict()
const Stored = View.extend({id: z.string().uuid(), revision: z.number().int().positive()})
const Prefs = z.object({density: z.enum(["dense","comfortable"]), theme: z.literal("light"), trackRecent: z.boolean().default(false)}).strict()
const LinkRef = z.object({kind: Kind.exclude(["learner"]), ref: Ref}).strict()
const Edit = z.discriminatedUnion("action", [
  z.object({action:z.literal("preferences"), value:Prefs}).strict(),
  z.object({action:z.literal("pin"), target:LinkRef, pinned:z.boolean()}).strict(),
  z.object({action:z.literal("recent"), target:LinkRef}).strict(),
  z.object({action:z.literal("clear")}).strict()
])
const DeleteView = z.object({viewId:z.string().uuid()}).strict()
const Views = envelope(z.object({items:z.array(Stored).max(50), nextCursor:Cursor.nullable()}).strict())
const Workspace = z.object({preferences:envelope(Prefs), pins:envelope(z.array(LinkRef).max(20)),
  recents:envelope(z.array(LinkRef).max(20))}).strict()
const Actor = z.object({id:Ref, displayName:z.string().nullable()}).strict()
const Change = z.object({id:Ref, revision:z.number().int().positive(), receipt:z.object({
  operationId:Ref, actionKey:Key, actor:Actor, impersonator:Actor.nullable(), at:z.string().datetime(),
  result:z.enum(["ok","partial","blocked","error"]),
  auditStatus:z.enum(["pending","confirmed","delayed","failed"]),
  deliveryStatus:z.enum(["none","queued","delivering","delivered","partial","failed"])
}).strict()}).strict()
```

**Storage and privacy.** Add platform-only `operator_views`, `operator_preferences` and `operator_record_refs` in a forward migration, scoped by environment, operator and assignment. Index views on that scope plus surface, updated time and ID. Make owner/surface/label unique within scope. Key preferences by scope. Make scope/kind/reference/list unique for records and index recency by scope and timestamp. Apply owner isolation in storage. Keep team distribution separate and deferred. No raw URLs, free-text queries, learner identifiers, case text, personal labels or copied records. Allowlist filter fields, operators, values and columns per surface. Default recent tracking off, require an explicit opt-in before writing permitted references, clear on request, expire after 30 days. Disable writes and reads for rollback, retain isolated rows pending approved retention cleanup.

**Limits and evidence.** Use keyset pagination for saved views only, 25 default, 50 maximum, 100 private views per operator, 20 pins and 20 recent entries. Workspace accepts only the optional surface filter, reject cursor or limit there. Proposed p95 ≤200 ms for reads and ≤400 ms for writes, 1 s hard timeout, 16 KiB body cap. Persist audit and receipt atomically with each change. Use the operation key as the audit event and include actor, assignment, environment, object reference, revision, outcome and time. Audit sensitive reference reads as `workspace.references.read`. Keep acting-for identity nullable as in `apps/platform-admin/src/lib/platform-api/mutation-receipt.ts:4–16`. Block writes during impersonation. A failed audit requires an attention block.

**Acceptance and dependencies.** Test nine families, empty grants, read-only markup, scope changes, cross-owner access, conflicting revisions, duplicate submissions, expiring recents, malicious labels, unsupported filter combinations, blocked team access and revoked targets. Validate Zod against BFF and owner responses, round-trip URL views without credentials or personal data, exercise all eight states independently and prove an unreadable list returns null. Private storage depends on the B1 authority decision and forward migration. Pins and recents additionally depend on owner-verified record links. Team distribution waits for explicit policy approval.

## B10b · Adaptive policy status | P1 · M · To build

**J11, Intelligence → Policy and B7.** `apps/platform-admin/src/app/platform/intel/page.tsx:51–52` and `intel/policy/page.tsx:10–31` under the same platform directory substitute an explicit missing read. The guardrails are specifications. A row in `packages/db/src/schema/adaptive.ts:496–526` identifies a historical decision outcome and policy version. It cannot establish which policy is active.

Propose admin-svc GET `/api/admin-svc/platform/intel/policy` with no query or body. Request the current environment's two signed deployment summaries from the policy owners through an approved service projection. Do not query learner history or infer active status from the latest event. The model-serving and learning owners must attest surface, mode, revision and observation time before activation. No proxy to an unregistered service. B7 depends only on this row for Policy.

```ts
const PolicyQuery = z.object({}).strict()
const PolicyStatus = envelope(z.object({
  revision: z.string().regex(/^[A-Za-z0-9._-]{1,96}$/),
  mode: z.enum(["serving","shadow","disabled"]),
  verifiedAt: instant,
  decision: z.enum(["clear","hold","blocked"])
}).strict())
const PolicyResponse = z.object({planner: PolicyStatus, ranker: PolicyStatus}).strict()
```

Require the Intelligence Policy console plus `platform:read` and `ai:read` for Super, Engineering, DevOps or Security, narrowed by the owner. No tenant selector or learner information. Two fixed results, no pagination, 20 reads/minute/operator, target p95 400 ms, deadline 1 s. Prefer live owner projections without migration or index. Require matching deployment and environment attestations before showing either metric. Audit `platform.intel.policy.read`. No write, step-up or receipt. Test shadow versus serving, wrong revision, missing signature, one unconfigured surface with null data, and the common role and contract suite. If omitted, retain only the labelled guardrail specification and remove the live claim.

## B10i · Evaluation registry | P1 · M · To build

**J11, Intelligence → Evals.** The adapter expects suite versions, holdouts, benchmarks and contamination checks in `apps/platform-admin/src/app/platform/intel/evals/registry-read.ts:5–17,46–55,118–134`. The routers included by `services/model-serving-svc/src/model_serving_svc/main.py:69–88` do not expose this evaluation registry. The existing candidate evaluation read serves a different question. Benchmark admission has no verified owner projection here. Omit that subsection until one exists.

Propose admin-svc GET `/api/admin-svc/platform/intel/evaluation-registry?section=suites&limit=25&cursor=…`, no body. Require the Evals console, `platform:read`, `ai:read` and the existing model-program read decision. Super, Security, DevOps and Engineering are the ceiling. No tenant arguments. The model-serving owner supplies a redacted, versioned projection. No assessment items, fingerprints, benchmark contents, reviewer or learner IDs. No approval or qualification control derives from this read.

```ts
const EvaluationSection = z.enum(["suites","holdouts","checks"])
const EvaluationQuery = z.object({
  section:EvaluationSection, cursor:z.string().min(1).max(512).optional(),
  limit:z.coerce.number().int().min(1).max(50).default(25)
}).strict()
const EvalCode = z.string().regex(/^[A-Za-z0-9_.-]{1,96}$/)
const EvaluationResponse = z.object({
  section:EvaluationSection,
  result:envelope(z.object({
    items:z.array(z.object({
      ref:EvalCode, version:EvalCode.nullable(), state:EvalCode,
      signed:z.boolean().nullable(), checkedAt:instant.nullable()
    }).strict()).max(50),
    nextCursor:z.string().min(1).max(512).nullable()
  }).strict())
}).strict()
```

Use the owner's `evaluation_suites`, `holdout_authorship` aggregated by set, and `contamination_checks` projections in `packages/db/src/schema/model-program.ts:592–621,681–724,733–760`. Reuse their suite, coverage and subject indexes. No migration proposed. Page by stable owner key under a signed section and grant-bound snapshot. Return only allowlisted codes. Target p95 400 ms, deadline 1.2 s, 20 reads/minute/operator. Audit `platform.intel.evaluation_registry.read`. No write, step-up or receipt. Test section substitution, cursor replay, hidden holdout details, unsigned versus unknown, malformed rows, source failure and the common suite.

## B7 · Intelligence pipeline summary | P1 · L · To build

**Evidence.** `apps/platform-admin/src/app/platform/intel/page.tsx:37–69,170–221` combines ten reads and computes several card counts while rendering. The runs feed caps at 200 rows and the review queue at 100 (`services/identity-svc/src/routes/platform-curriculum-sync.ts:521–542,1192–1200`). Campaign and candidate reads request 100 and deployments 200 (`apps/platform-admin/src/lib/platform-api/operator-status.ts:38–45`). Those page lengths cannot serve as totals. Policy currently calls `notServed` (`app/platform/intel/policy/page.tsx:10–24` under the same app's `src`). The ten-stage summary is missing.

**Read.** `admin-svc` owns `GET /api/admin-svc/platform/intel/pipeline` for the Intelligence header and J11. No query, body, tenant selector or pagination. Depend on independently authorised, complete aggregates from identity and model-serving. B10b is the only proposed owner projection for Policy. B10i covers suite evidence separately from candidate outcomes. A bounded page without a trustworthy total leaves the count unknown. Use the approved read channel for each owner or withhold the affected stage. Never elevate a user through service credentials.

```ts
const PipelineQuery = z.object({}).strict()
const PipelineStage = z.enum(["sources", "sync", "review", "licenses",
  "datasets", "campaigns", "evals", "deployments", "policy", "alerts"])
const StageValue = z.object({
  count: z.number().int().nonnegative(),
  worst: z.enum(["critical", "high", "medium", "info", "clear"]).nullable()
}).strict().refine(v => (v.count === 0) === (v.worst === null))
const PipelineResponse = z.object({
  stages: z.array(z.object({
    stage: PipelineStage, result: envelope(StageValue)
  }).strict()).length(10).refine(rows =>
    rows.every((row, i) => row.stage === PipelineStage.options[i]))
}).strict()
```

| Stage | Proposed complete count and highest operational risk |
| --- | --- |
| Sources | Registered connectors. Revoked or repeatedly failing sources are critical. |
| Sync | Pending, running, blocked, failed or dead-letter runs. Dead letters are critical. |
| Review | Diffs awaiting review. Pending work is informational. |
| Licences | Non-current decisions using the existing 30-day horizon. Expiry is critical. |
| Datasets | Manifests. A blocked manifest is high risk. |
| Campaigns | Campaigns. Failed runs are high risk. |
| Evals | Campaign candidates with an evaluation record. Failed evaluations are high risk. |
| Deployments | Active bindings. A binding refused by serving policy is critical. |
| Policy | Active versions only if a policy owner supplies a read. Until then use `not_configured` and null data. |
| Alerts | Distinct active conditions using the existing connector, licence and dead-letter rules. Preserve critical, map warning to high. |

- Read state and operational risk are independent. A successful empty set has count 0 and no worst risk. Never emit clear for an incomplete set. Return a failed stage's own state and null data. For Alerts, withhold the total on any missing dependency. Derivation rules are in `apps/platform-admin/src/lib/platform-api/intel.ts:156–174,685–765`. Only link to a list with matching filters and coverage.
- Require `platform:read` and Intelligence visibility for Super Admin, DevOps, Engineering and Security. Reject the other five families. Check `ai:read` for model data. Identity also requires super-only `curriculumSources.manage` (effective wildcard) and `compliance:read` for licences. Denied sources return `permission_limited` with no count. A Security navigation grant alone cannot release licensing data. See `apps/platform-admin/src/lib/rbac/roles.ts:103–123,151–177,417–431`, `packages/security/src/platform-capabilities.ts:288–292,383–388` and `services/identity-svc/src/routes/platform-curriculum-sync.ts:110–112,1044–1048`.
- Owners aggregate connector, run and diff records in `packages/db/src/schema/curriculum-source-sync.ts:53,117,215` and manifests and campaigns in `packages/db/src/schema/model-program.ts:119,337`. Use candidate and deployment semantics in `services/model-serving-svc/src/model_serving_svc/operator_status.py:1481–1525,1637–1672`. No direct cross-service table reads, migration or index proposed. No learner content, descriptors, licences, prompts or model artifacts cross the boundary.
- No writes, step-up or receipt. Audit `platform.intel.pipeline.read` with actor, request ID, permitted stages and outcomes. Proposed p95 600 ms, 700 ms per owner, 1.5 s total, 30 reads per operator per minute. Test the nine-role matrix, empty explicit grants, source denial, invalid stage order, duplicate stages, over-cap queues, deduplication, missing policy, timeouts and response validation.

## B8 · Workspace counts and scoped notifications | P1 · M · To build

**Evidence and release condition.** The layout loads the operator feed (`apps/platform-admin/src/app/platform/layout.tsx:27–41`). `services/admin-svc/src/routes/platform.ts:97–114,1279–1336,1377–1436` builds items with security titles, audit actor emails and links under a platform-role check. The owner catalog at `services/admin-svc/src/lib/owner-route-policy.ts:458–459` names no per-source permission for those two reads. The separate unread counter at `platform.ts:1440–1489` covers open incidents among the latest 30 and the latest 60 qualifying audit events, less personal dismissals. It does not provide workspace counts. Do not pass the global feed or its total to the new shell for operators without those source rights. Review legacy exposure separately with Security. An additive route alone cannot close an existing access path.

**Read.** `admin-svc` owns `GET /api/admin-svc/platform/workspace-badges`. One bounded read shared by rail, palette and bell. No body, query, pagination, tenant or operator parameter. Resolve eligibility before reading each source. Reuse the same source filter for any notification drill-in. Leave links out where the destination cannot reproduce the restricted set.

```ts
const BadgeQuery = z.object({}).strict()
const BadgeCount = envelope(z.object({ count: z.number().int().nonnegative() }).strict())
  .refine(v => v.state !== "empty" || v.data?.count === 0)
const BadgeResponse = z.object({
  notificationsUnread: BadgeCount.optional(),
  jobsFailed: BadgeCount.optional(),
  supportEscalated: BadgeCount.optional(),
  securityOpen: BadgeCount.optional()
}).strict()
```

| Permitted subset after effective `platform:read` | Source predicate and additional authority |
| --- | --- |
| All nine families may request the shell. Finance, Sales and Marketing may get an empty map. | Include unread only for permitted sources after applying the matching console and permission checks. Use the current operator's read and dismissal rows. Exclude forbidden sources entirely, including their labels. |
| Super Admin, DevOps, Engineering | Failed jobs by `jobs:read` and the Jobs tab predicate in `services/admin-svc/src/routes/jobs.ts:175–191,265–279`. |
| Super Admin, Support, Care | Escalated tickets by `support:read`. Force the same token tenant scope as `services/admin-svc/src/routes/support.ts:64–79,267–295`. |
| Super Admin, Security | Open incidents by `security:read` excluding resolved and post-mortem, per `services/admin-svc/src/routes/security.ts:335–340,373–391`. These roles also qualify for security notices. |
| Super Admin, Security, DevOps, Engineering | Audit notices require the Audit console and `audit:read`. Apply record restrictions before counting. |

- Match `apps/platform-admin/src/lib/rbac/roles.ts:74–185,343–401` and `packages/security/src/permissions.ts:25–41,78,246–368`. No new permission. Omit inaccessible keys. A failed eligible counter carries null data and its reason. If an eligible notification source or personal read state fails, do not issue a partial unread number. Never aggregate overlapping counts into a workspace total.
- Use local projections over `packages/db/src/schema/admin.ts:20–21,120–132`, `jobs.ts:20–30,142`, `support.ts:11–35` and `security.ts:62–86` in that schema directory. Existing operator, status and tenant indexes plus the job-name key suffice for this design. No migration proposed. Test query plans before rollout. No subjects, emails, learner data, raw events or IDs returned.
- No writes, step-up or receipt. Record `platform.workspace_badges.read` with actor, request ID, eligible source keys and outcome only. Do not feed this operational event back into the bell. Proposed p95 200 ms, 500 ms total deadline, 12 reads per operator per minute. No shared cache. Reuse a single request-local result and avoid a request per console.
- Test all nine roles and reduced grants, disjoint tenant scopes, suppression of forbidden keys, read and dismissal boundaries, exact filtered totals, one failed source, strict response parsing, no cross-operator reuse and one shell request for all three consumers.

## B6 · Service objectives | P2 · L · Recommend omission

**Exists, needs change.** The premise that no objective data exists is too broad. `services/alerts-proxy-svc/src/routes.ts:55–61,179–223` exposes definitions and error budgets. The latter accepts service, tenant or SLO ID, with no requested period. Its observation lookup uses a service and tenant key, so it cannot distinguish two indicators for the same pair. Missing observations become zero events and the current math treats zero events as an observed ratio of 1 (`services/alerts-proxy-svc/src/slo/repository.ts:229–244`, `slo/slo-math.ts:52–65`). Example objectives are development seeds only (`slo/repository.ts:343–376`). No production coverage was verified.

Keep the target panel off Overview and System health. Label the available metric **Database checks passing**. The five entries are timings and outcomes of database reads for tenants, users, learners, lesson runs and AI usage (`services/admin-svc/src/routes/platform.ts:526–560,639–670`). They cannot establish service uptime. The registry at `apps/platform-admin/src/lib/platform-api/service-registry.ts:7–41` excludes alerts-proxy. Do not call it from the control plane.

**Only if approved later.** Proposed `admin-svc` read through the existing `admin` registry key, `GET /api/admin-svc/platform/service-levels?period=7d&limit=20&cursor=…`, no body. The alerts-proxy owner must first provide an approved period projection with independent indicators. Hold the read if that dependency cannot be met inside the approved boundary. No registry change is assumed.

```ts
const ServicePeriod = z.enum(["24h", "7d", "30d", "90d"])
const ServiceQuery = z.object({
  period: ServicePeriod,
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(512).optional()
}).strict()
const Objective = z.object({
  targetRatio: z.number().gt(0).lt(1),
  measuredRatio: z.number().min(0).max(1).nullable(),
  remainingBadEvents: z.number().finite().nullable(),
  events: z.number().int().nonnegative()
}).strict()
const ServiceResponse = envelope(z.object({
  period: ServicePeriod,
  rows: z.array(z.object({
    service: z.string().min(1),
    availability: envelope(Objective),
    latency: envelope(Objective.extend({ thresholdMs: z.number().positive() }))
  }).strict()).max(50),
  nextCursor: z.string().max(512).nullable()
}).strict())
```

- Require `platform:read` and System health access. Super Admin, DevOps and Engineering qualify. Exclude the other six, customer roles and tenant arguments. Read platform-wide definitions only. No learner fields or raw telemetry. No mutation, step-up or receipt. Log `platform.service_levels.read` with actor, period, request ID and outcome.
- Use `packages/db/src/schema/slo.ts:38–114` for definitions, effective targets and observation history. The existing event index is by service, tenant and time. If the owner cannot supply separate series, propose a forward-only projection keyed by objective ID and UTC interval, with indicator kind, threshold, good and bad deltas, and an index on objective ID and interval. Disable the reader and writer on rollback. Never assign old undifferentiated events to both series.
- Report latency as the fraction meeting the stated milliseconds threshold. Keep negative remaining budgets. Zero observations yield `empty` with null measurement and budget. Missing definitions yield `not_configured`. Suppress comparisons across changed targets without comparable history. Page by service using a signed period-bound cursor. Proposed p95 500 ms, deadline 1.5 s, 30 requests per operator per minute.
- Test all nine roles, narrowed grants, tenant rejection, period edges, target changes, missing samples, negative budgets, pagination, and one failed indicator with null data and its sibling intact. Validate requests and responses against the proposed schemas.

## B10c · Plan and retention health | P2 · L · Recommend deferral

**Adaptive health.** `apps/platform-admin/src/lib/adaptive-intel/readers.ts:45–89` has no exported source for either panel. The plan and retention tables exist in `apps/web/src/server/db/schema/adaptive_plan.ts:27–43,96–114,129–193`, outside the control plane. No import, connection to the web database, cross-app call or new registry entry is proposed. This depends on a separately authorized producer that supplies privacy-reviewed aggregate snapshots. Without that producer, omit live counts.

Propose admin-svc GET `/api/admin-svc/platform/intel/adaptive-health?period=7d`, no body. Require the Intelligence overview, `platform:read` and `ai:read` with an independently authorized fleet scope for Super, DevOps, Engineering or Security. Exclude the other five roles. Reject tenant, subject and free-form window arguments. Count distinct plans created and distinct retention checks scheduled in the same completed UTC window. Show counts separately. Neither count measures completion.

```ts
const AdaptiveHealthQuery = z.object({period:z.enum(["24h","7d","30d","90d"])}).strict()
const AdaptiveWindow = envelope(z.object({
  from:instant, to:instant, count:z.number().int().nonnegative()
}).strict().refine(v => Date.parse(v.from) < Date.parse(v.to)))
const AdaptiveHealthResponse = z.object({
  plansCreated: AdaptiveWindow, retentionChecksScheduled: AdaptiveWindow
}).strict()
```

The producer must suppress small groups and prevent reconstruction by differencing windows. Do not release any number until Privacy approves that rule. Never transmit IDs, raw events, progress or plan contents. The proposed `packages/db` migration adds an aggregate-only `platform_adaptive_windows` table with a unique key on environment, series, period and window end. No raw event staging. Disable the consumer and stop ingestion to roll back. Two fixed results without pagination. Target p95 250 ms, timeout 800 ms, 12 reads/minute/operator. Audit `platform.intel.adaptive_health.read`. No operator write, step-up or receipt. Test suppressed groups, missing producer, duplicate snapshots, UTC boundaries, period mismatch, independent source failure with null data, and the common suite.

## B5 · Existing reads · No new backend item recommended

The three requested operator reads already exist. Keep the separate workforce BFF path from `apps/platform-admin/src/lib/platform-api/staff-gateway.ts:4–11,83–110`. Never substitute a platform bearer or a customer-directory lookup. J14 needs server-side wiring and independent mandate checks. The Access console ceiling is Super with `Permission.UserRead` in `apps/platform-admin/src/lib/rbac/roles.ts:89,411`. That family alone does not supply the following workforce mandates.

| Existing GET, no body | Owner evidence | Constraints |
|---|---|---|
| `/api/staff/v1/staff/:staffId/assignments` | identity-svc, `services/identity-svc/src/routes/workforce.ts:253–258` | `assignments.view`, sys and platform scope. Newest 100 only, no cursor. At the limit label the response as potentially partial and never claim a complete grant history. |
| `/api/staff/v1/auth/sessions?owner=:staffId&cursor=&limit=` | identity-svc, `services/identity-svc/src/routes/workforce-sessions.ts:18–40,68–99` | `sessions.view`, sys and explicit target mandate for another operator. Default 25, maximum 100. Preserve owner audit and masked fields. |
| `/api/staff/v1/audit/events?actorId=:staffId&cursor=&limit=` | audit-svc, `services/audit-svc/src/routes/staff-audit.ts:18–26,42–66,94–105,119–133` | `auditEvents.view` plus a live scope and period mandate. Default 50, maximum 100. Label as actions visible under that mandate. |

The admin audit log separately supports `actorId` under `AuditRead` in `services/admin-svc/src/routes/audit.ts:128–180`. Keep its source distinct. Verify cross-operator refusal, revocation while open, masked fields, the 100-assignment boundary, missing mandate and failure with null data. No additional grant, role, session policy, migration or endpoint is justified by these reads.

## Excluded or retained capabilities

| Surface | Boundary in the approved direction |
|---|---|
| Intelligence deployment, promotion, rollback and kill switch | Keep human governance decisions separate from service-only deployment controls. `apps/platform-admin/src/lib/platform-api/model-program-operations.ts:10–29,94–115` denies those paths. J11 ends at an approved handoff and observed owner readback. No operator credential expansion. |
| Capability, dataset release, source card and manifest reads | Existing owners are mounted at `services/model-serving-svc/src/model_serving_svc/main.py:69–88`. Check prefix consistency with `apps/platform-admin/src/lib/platform-api/server.ts:131–151`, `intel.ts:523,590` and `app/platform/intel/datasets/release-families-read.ts:15` under that app's src. Fix adapters against the mounted path in P3. Never count a 404 as an empty dataset. |
| Hosted fallback, gateway and recent lesson detail | Omit the unserved fallback percentage, raw gateway probe and recent-serves panel. `apps/platform-admin/src/lib/serve-mode/server.ts:28–55,99–116` identifies the unregistered AI host and missing platform-scoped lesson read. Use permitted aggregate sources only. |
| Tenant and learner gaps | No tenant flag override, estimated tenant health, unsupported region, identified bulk roster, learner-specific privacy history or identified evidence. B2 and B4 identify the proof needed. Do not substitute a parent or reporting contact as the learner. |
| Unverified writes and receipts | `services/admin-svc/src/routes/platform.ts:2089–2152` returns status fields on tenant changes. A success boolean alone cannot prove an audit or delivery outcome. Withhold record actions without canonical receipt evidence. Use existing governed flows only after confirming the complete chain. |
| Workforce and role boundaries | Retain the separate workforce shell. API033, API040 and API044 remain declarations without gateway owners in `apps/platform-admin/src/lib/platform-api/staff-gateway.ts:4–11`. No changes to these workflows or new specialist roles. No Finance or Sales pilot grant. No team-sharing migration or attention mutations. |
| Release authority | No backend item has approval yet. A later negative decision removes the feature and corresponding controls. Reuse of a read does not authorize a new write. Repeat all proposed permission checks at the owner and guard direct requests, deep links, palette actions and serialized output. |
