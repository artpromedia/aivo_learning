# Aivo Learning · Operator journeys

**Gate P2 · Design review · 10 December 2026**

These 16 walkthroughs cover 107 steps. Each row shows the operator’s next decision, the source or operation, how to recover and what remains visible with less access. The paths describe a design against `artpromedia/aivo_learning` at `05f14d466326d62e0383aab9560ea9437d6628f5`. No live operation was performed.

## How to read the walkthroughs

- **Authority.** Check the console, effective grants and owner policy independently. A platform account and a workforce assignment use separate credentials. A handoff requires the recipient to reopen the record with their own authority. When there is no default read-only role, the last column shows a supported narrower grant or the closest permitted view. Omit forbidden controls, hotkeys and protected payloads. Clear stale data on revocation.
- **Availability.** B1, B2, B3, B7 and B10 proposals need owner approval. Show `not_configured` for missing capabilities. A denied read is `permission_limited`. A failed read offers retry. A stale source keeps its age and blocks decisions that depend on freshness. An empty result is valid only after a successful authorized read.
- **Requests.** Paths name the owning service behind the authorized gateway. They never grant browser access to internal services. Local form steps name the schema they prepare. Preserve the target and non-secret inputs across verification, compare the latest revision and cancel on changed scope. Each high-risk decision requires its own valid grant. Preserve the same idempotency key for the same request where supported. Reconcile an unknown result before retrying.
- **Receipts.** Display only evidence returned by the owner. Include operation or request ID, target, actor, acting-for identity when applicable, time, result, audit status and delivery where available. Separate accepted requests, completed work and delivery. Show failed audit delivery as an attention item. Keep an absent receipt unconfirmed. Never manufacture an audit ID from a local success state.
- **Precision.** Typed text is case-sensitive. J9 uses Sage as a specific example. Profile rollback is a separate operation, `tutor_agent.stage.write` with `config:update`, an eight-character minimum reason and `ROLLBACK SAGE`. J11 uses the source ID exactly as supplied. For proposed B10 operations, apply the corresponding request, proof, version and receipt rules in the backend build list. A proposed key remains disabled until registered and bound.

## Journey index


- [J1 · Morning triage](#j1)
- [J2 · Provision a district](#j2)
- [J3 · Manage a pilot](#j3)
- [J4 · Lead to district launch](#j4)
- [J5 · Recover a past-due account](#j5)
- [J6 · Resolve a case with consent](#j6)
- [J7 · Publish an incident update](#j7)
- [J8 · Stage a feature flag](#j8)
- [J9 · Pause or withdraw a tutor](#j9)
- [J10 · Review model readiness](#j10)
- [J11 · Follow the intelligence pipeline](#j11)
- [J12 · Fulfil a privacy request](#j12)
- [J13 · Export sensitive data](#j13)
- [J14 · Grant and revoke operator access](#j14)
- [J15 · Correct and republish content](#j15)
- [J16 · Find a tenant and return](#j16)

<a id="j1"></a>

## J1 · Morning triage

**Operator** DevOps  
**Reader** Engineering · Jobs read

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Sign in** | Enter the work account and password on Sign in. Continue with the session type issued by Identity. | `POST /api/auth/login` | Keep the account on a failed attempt. Clear secrets and honour the retry delay. | Engineering signs in with its own identity. No operator data appears yet. |
| 2. **Verify identity** | Complete the requested code or registered security key challenge. Continue to the authorized console. | `POST /api/auth/mfa or /api/auth/mfa/webauthn/options → /verify` | An expired challenge offers a new challenge. Cancellation leaves the console locked. | The same challenge applies. MFA leaves the reader’s permissions unchanged. |
| 3. **Check Attention** | Open Overview. For this shift the first visible item is Failed jobs. Check count, severity and source time before opening it. | `DashboardViewModel · admin GET /api/admin-svc/jobs · lib/dashboard/registry.ts` | Show the source error and Retry when the count is unknown. Leave the all-clear message off. | See permitted job signals and the same link into Jobs. |
| 4. **Inspect the last failure** | Open Jobs → Failed. Match job name, owning service and last reported error before deciding to rerun. | `/platform/jobs?tab=Failed · GET /api/admin-svc/jobs` | A refreshed row that is running or recovered replaces the stale alert. Stop the retry. | Open the same job details with Run now omitted. |
| 5. **Run once** | Confirm the selected job and service. Complete verification if challenged. Submit Run now once and keep the request in view. | `jobs.destructive · config:update when challenged · jobs.manage · POST /api/admin-svc/jobs/:jobName/run-now` | A recording failure blocks dispatch. For a remote error or timeout, reconcile the request before another attempt. | Read the last reported run. No confirmation or submit control is rendered. |
| 6. **Verify the receipt** | Match the run request ID and outcome to the job. Compare the refreshed run with the audit entry. Distinguish a skipped run from completion. | `runRequest · GET /api/admin-svc/jobs · job.run_now in GET /api/admin-svc/audit-log` | If the terminal record or audit is missing, flag it as unconfirmed and keep the request ID for investigation. | See the refreshed job and permitted audit feed. The submitter’s private response stays private. |

<a id="j2"></a>

## J2 · Provision a district

**Operator** Super Admin · pilot provisioning  
**Reader** Finance · Tenants read

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Choose the engagement** | In Customers → Provision select District and Pilot. A signed contract goes to District launch in J4. | `ProvisionWizard · /platform/provision · tenants.manage` | If provisioning access changed, close the wizard and refresh the authorized menu. | Tenants opens in read mode. Provision has no reader route. |
| 2. **Enter tenant and seats** | Enter district name, whole seat limit of at least one and duration in days from 1 to 3650. Review the displayed values. | `ProvisionWizard draft · identity POST /api/admin/pilots schema` | Focus the invalid field and preserve other entries. No district exists yet. | Only existing tenant summaries appear. The draft is private. |
| 3. **Invite the first admin** | Enter admin name and email. Check spelling, district, seat cap and term together on Review. | `POST /api/admin/pilots · adminName, adminEmail, districtName, seatLimit, durationDays` | On email conflict, return to the email field with the server message. Verify a different address before continuing. | No invite address, review screen or draft appears. |
| 4. **Authorize creation** | Confirm the named district and complete fresh verification. Send the single reviewed request. | `pilot.create · pilot:create · identity POST /api/admin/pilots` | An expired proof requires a new challenge. If the response cuts out, check for the district before resubmitting. | No challenge or create action. A copied wizard link fails closed. |
| 5. **Check delivery** | Read the returned district ID, pilot expiry, seat limit, invite ID and delivery separately. Keep the IDs for follow-up. | `identity pilots.ts · district, pilot, invite · district.created` | Billing failure triggers compensation. If only delivery failed, retain the provisioned district and refer the existing invite for resend. | The newly visible tenant may appear after refresh. Invitation and pilot evidence stay restricted. |
| 6. **Inspect launch readiness** | Match the tenant to its deployment. Open Readiness and inspect unfinished milestones before reporting launch. | `GET /api/admin-svc/platform/deployments?tenantId=:id → GET /api/admin-svc/deployments/:id/readiness` | With no matching deployment show Awaiting deployment. A failed read offers Retry and never implies ready. | See only deployment data allowed by the owner. No milestone changes or launch controls. |

<a id="j3"></a>

## J3 · Manage a pilot

**Operator** Super Admin  
**Reader** Finance · tenant context only

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Create the pilot** | Confirm pilot organisation, administrator, seats and term in Provision. Complete verification and retain district ID and expiry. | `pilot.create · pilot:create · POST /api/admin/pilots` | If invitation delivery alone fails, follow the existing invite in J2. Avoid creating another pilot. | Finance can read tenants. Pilots and Provision are withheld. |
| 2. **Match the subscription** | Open Customers → Pilots. Match the tenant ID and check that the latest subscription still represents this pilot. | `billing GET /api/billing/admin/pilots → GET /api/billing/admin/pilots/:tenantId` | If the latest plan differs, return to the list and reconcile the subscription before changing it. | No pilot rows or direct pilot detail. A copied URL returns a permission state. |
| 3. **Monitor the term** | Read the reported status, seat limit and expiry. Compare with the last successful read and open expiring pilots. | `GET /api/billing/admin/pilots · lib/dashboard/thresholds.ts` | Keep a missing expiry unknown. Refresh stale data before acting on an alert. | The authorized tenant summary remains available without pilot dates or counts. |
| 4. **Review expiry** | At the 14-day watch window, confirm current entitlement and any signed order. Choose Convert or End only when lifecycle checks are available. | `B10d proposed GET /api/billing/admin/tenants/:tenantId/pilot-lifecycle` | Until approved, show Not configured. An expired or replaced pilot needs a new eligibility check. | No warning, eligibility lookup or lifecycle menu is exposed. |
| 5. **Convert or end** | Review consequences and enter a reason. Confirm an authorized same-tenant order for conversion or the loss of access for ending. Verify afresh with config:update. | `B10d proposed pilot.convert or pilot.end · POST /api/billing/admin/tenants/:tenantId/pilot-lifecycle` | A changed version or missing commercial authority stops the action. Refresh terms and review again. | Neither branch is offered. Billing visibility alone grants no lifecycle access. |
| 6. **Verify the outcome** | Match the proposed receipt and audit reference to the pilot. Re-read lifecycle state and subscription before closing. | `B10d proposed PilotState · GET /api/billing/admin/pilots/:tenantId` | A pending change stays pending. Reconcile by request ID before another submission. | Only independently permitted billing or tenant changes appear after refresh. |

<a id="j4"></a>

## J4 · Lead to district launch

**Operator** Sales → Finance → authorized fulfilment operator  
**Reader** Finance · sales read grant with Leads withheld

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Triage the inbox** | Open Leads → Unassigned. Check submission and handoff status. Assign the owner and set the appropriate status. | `GET /api/admin-svc/leads · PATCH /api/admin-svc/leads/:id/owner and /status` | If another owner claimed the lead, reload it and review the new assignment. | Finance has no Leads console. Only an independently authorized order view can open. |
| 2. **Open a deal** | Check existing deals for the lead. Create a new deal with contracting organisation, payer and recipients. | `GET /api/admin-svc/leads/:id/deals · sales.quote.create · POST /api/admin-svc/deals` | For a duplicate or stale lead, reopen the linked deal before retrying. | No lead, private deal draft or create action appears. |
| 3. **Price the offer** | Review the deal version and quote terms. Save a draft and inspect the returned pricing before issue. | `sales.quote.create · POST /api/admin-svc/deals/:dealId/quotes · expectedVersion` | A version conflict returns to the latest deal for a fresh comparison. | No quote editor or private draft. Review only a separately permitted order. |
| 4. **Issue the quote** | Confirm recipient, priced version and delivery. Verify identity to freeze and issue the offer. Inspect delivery on the receipt. | `sales.quote.issue · quote:issue · POST /api/admin-svc/quotes/:quoteId/issue` | If delivery fails, keep the issued ID. Check the delivery state before any further send. | No Issue button or verification prompt. |
| 5. **Record acceptance** | Check signatory and acceptance reference against the issued version. Record acceptance and copy the returned order ID. | `sales.order.create · POST /api/admin-svc/quotes/:quoteId/accept` | A superseded or invalid offer stays blocked. Reopen the current issued version. | Read the resulting order only if the order queue admits the session. No acceptance controls. |
| 6. **Authorize the order** | Finance opens Billing → Orders. Match order ID and select verified payment or approved net terms. Enter the reference and optional note, then verify and confirm. | `GET /api/admin-svc/orders · sales.order.authorize · order:authorize · POST /api/admin-svc/orders/:orderId/authorize` | A rejected payment reference blocks fulfilment. Verify the payment or approved terms and reopen the order. | A Finance session narrowed to sales:read and billing:read can inspect the order. Without billing:manage it cannot authorize. |
| 7. **Request fulfilment** | An authorized operator confirms the exact tenant or supplies the new district details. Inspect each returned fulfilment step. | `sales.fulfillment.request · POST /api/admin-svc/orders/:orderId/fulfillment · tenants.manage for new tenant` | If a step fails, review its error and retry only that step via sales.fulfillment.retry. Keep the original order. | Finance sees authorized order progress where admitted. No tenant provisioning or retry action. |
| 8. **Check the launch** | Open District launch, match the resulting district and deployment, and review unresolved readiness checks before handoff. | `/platform/leads/district-launch · GET /api/admin-svc/deployments/:id/readiness` | If no linked deployment exists, retain the order reference and show Awaiting deployment. | District launch is withheld. Finance may open permitted tenant details without launch controls. |

<a id="j5"></a>

## J5 · Recover a past-due account

**Operator** Finance → Super Admin for restricted recovery  
**Reader** Sales · Billing read

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Find the account** | Open Billing → Past due. Check account name, currency, status and recurring amount. Select by stable ID. | `/platform/billing?tab=Past%20due · GET /api/admin-svc/billing/accounts` | If the adapter drops the ID or currency, withhold the link or amount. Never match by display name. | Read the permitted account rows. No recovery action appears. |
| 2. **Confirm the balance** | Check the exact account and subscription against the tenant. Hand restricted recovery inspection to Super Admin. | `B2 proposed tenant summary · billing GET /api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery` | The recovery owner requires PLATFORM_ADMIN. On denial stop at the billing summary and hand off the IDs. | Sales sees the permitted summary only. Protected recovery fields stay hidden. |
| 3. **Prepare a notice** | Check notice eligibility. Select an approved billing template, enter the reason and save the draft. The owner verifies the billing contact. | `B10e proposed billing.recovery.draft · POST /api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery-notice` | Without the notice contract show Not configured. Suppress the draft when the account is current or the billing contact unverifiable. | No draft text, recipient or delivery history appears. |
| 4. **Review and send** | Recheck arrears, template version and draft ID. Enter the reason and verify with config:update. The owner rechecks the contact and preferences before dispatch. | `B10e proposed billing.recovery.send · POST /api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery-notice` | A changed balance invalidates the draft. For uncertain delivery reconcile the request before another send. | No send control or challenge. The reader stays on Billing. |
| 5. **Track the outcome** | Compare notice status and audit reference with the next account read. Mark recovered only when Billing reports the account current. | `B10e proposed GET recovery-notice · GET /api/admin-svc/billing/accounts` | A bounce needs address review. A delivered notice with an unpaid balance stays past due. | Only the latest permitted billing status is visible. A notice receipt is never inferred. |

<a id="j6"></a>

## J6 · Resolve a case with consent

**Operator** Support · assigned workforce case  
**Reader** Support · narrowed support:read only

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Confirm the case** | Open Support and check the active case ID, subject, tenant and assignment. Revalidate scope under the workforce credential before proceeding. | `GET /api/admin-svc/support/tickets/:id · GET /api/staff/v1/support/users/:userId/cases` | If closed, reassigned or outside the mandate, remove subject data and return to the authorized queue. | See only the admitted case. No assignment change or view-as action. Care has no impersonation surface. |
| 2. **Request consent** | Choose reason code and duration. Verify the subject and request consent once with a unique request key. Wait for the eligible adult or guardian. | `viewAs.create · POST /api/staff/v1/support/cases/:caseId/consent-requests · GET /api/staff/v1/support/consent-requests/:requestId` | Pending, denied, expired or revoked consent blocks entry. Check the existing request before requesting again. | Read the permitted case summary only. No request form or consent details without viewAs.view. |
| 3. **Authorize the view** | Review the case, consent reference, time limit and read-only scope. Enter an 8–500 character reason for the proposed session and verify under the workforce mandate. | `impersonation.start · user:impersonate · identity POST /api/impersonation/start · B10g proposed API038` | A legacy token fails workforce_case_session_required. Keep Start unavailable until the verified case flow is bound. | No subject switch or challenge. A direct session link returns a permission state. |
| 4. **Inspect with the banner** | Keep the operator, acting-for indicator, case, remaining time and End session visible. The proposed projection confirms session status only. Subject reads need independent authorization. | `packages/security/src/support-read.ts · B10g proposed API080 · read-only session` | Revocation, reassignment or expiry immediately clears protected views. Return to the operator context after session revalidation. | Stay in the operator’s case view. Never receive the impersonated credential or subject screen. |
| 5. **End the session** | Choose End session. Confirm the server ended the correct session, discard subject state and restore the operator’s case. | `POST /api/impersonation/stop · B10g proposed API039 · viewAs.delete` | If ending is uncertain, lock the view and verify session state. Authorized remote end uses impersonation.remote_end with user:impersonate. | No session to end and no remote termination control. |
| 6. **Verify case evidence** | Reopen the case. Compare returned operation references, actor, outcomes and audit state with the start and end events. Keep private reasons out of evidence. | `B10g proposed GET /api/staff/v1/support/cases/:caseId/view-receipts · CaseReceipts` | Show Not configured until the case read exists. A missing end event needs investigation. Never infer it from navigation. | See only case fields permitted by the mandate. Receipt details require separate authority. |

<a id="j7"></a>

## J7 · Publish an incident update

**Operator** Super Admin  
**Reader** Engineering · System health and Status page read

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Investigate degradation** | In System health inspect the failing database check and its age. Compare Status page preview with confirmed customer impact. | `GET /api/admin-svc/platform/system-health · GET /api/statuspage/preview` | If a probe times out, mark that check unavailable. Confirm service impact independently before publishing. | Read both permitted sources with unknowns intact. A database check alone cannot establish service availability. |
| 2. **Open the incident** | For an incident with a security dimension, record an internal title, summary, severity from sev1 to sev4 and customer impact. Otherwise proceed to Status page. | `security_incident_created · POST /api/admin-svc/security/incidents` | Before retrying an uncertain create, check GET /api/admin-svc/security/incidents for the matching record. | The Security console and private incident details are withheld. |
| 3. **Post to Status page** | Preview a public title and message, impact and affected components. Remove private details. Confirm publication and retain the separate public incident ID. | `status-page POST /api/statuspage/incidents · investigating` | If the component list is stale, refresh preview and review the public text again. Never copy the private summary automatically. | Review visible incident and component status after publication. No editor appears. |
| 4. **Report progress** | Open the public incident. Record verified updates and move through Identified and Monitoring when supported by evidence. | `POST /api/statuspage/incidents/:id/updates · PATCH /api/statuspage/incidents/:id` | A version conflict reopens the latest timeline. Compare messages before sending another update. | Read the refreshed timeline without update or lifecycle controls. |
| 5. **Resolve both records** | Confirm recovery, publish the resolved message and optional postmortem link. Separately close any linked internal record with a reason and current proof. | `PATCH /api/statuspage/incidents/:id · security.policy.write · config:update · PATCH /api/admin-svc/security/incidents/:id` | If either write fails, show its outstanding status. Reconcile only that record before retrying. | See public resolution. Internal closure and verification stay withheld. |
| 6. **Review the trail** | Recheck public components and timestamps, then compare permitted internal audit events with each incident ID. | `GET /api/statuspage/preview · GET /api/admin-svc/audit-log · status-page emitStatusAudit` | If the status event is absent from the admin feed, retain both references and request owner verification. | Open preview and authorized audit entries only. No public recovery is inferred from private closure. |

<a id="j8"></a>

## J8 · Stage a feature flag

**Operator** DevOps · verified workforce authority required  
**Reader** Engineering · Flags read where admitted

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Inspect the flag** | Filter Feature flags by key. Check surface, risk band, default and effective value using the audited inventory. | `GET /api/admin-svc/feature-flags · withAuditedFlagInventory` | If workforce inventory access fails, show the denial. The legacy PATCH is retired. | Only an admitted workforce reader can see inventory. A console grant alone may return a permission state. |
| 2. **Compare the diff** | Compare current and proposed values, intended scope and staged exposure. Identify the previous value for reversal. | `B10f proposed GET /api/staff/v1/operations/flags/:key/rollout · FlagState` | Without rollout support show Not configured. A changed baseline forces a fresh comparison. | See the current value where admitted. No draft editor or private change details. |
| 3. **Reference the change** | Enter the approved change reference, rationale and rollout plan. Review the target and expected revision. | `B10f proposed feature_flags.propose · POST /api/staff/v1/operations/flags/:key/rollout` | A missing reference or invalid exposure blocks the proposal. Return focus to the first invalid field. | No proposal, reference field or submit control. |
| 4. **Authorize a stage** | An independent sys reviewer checks the proposed stage and digest. The authorized sys operator rechecks the target and verifies the exact approved change. | `B10f proposed feature_flags.advance · existing feature_flags.write scope config:update` | Wrong environment, stale proof or a missing workforce assignment blocks submission. Reload the approved revision. | No confirmation or verification prompt. A copied action URL is denied. |
| 5. **Verify exposure** | Compare reported stage, effective value, revision and evidence time. Advance only after reviewing results and obtaining new proof for the next change. | `B10f proposed GET rollout and POST feature_flags.advance · GET /api/admin-svc/feature-flags` | If a stage is unconfirmed or its checks fail, stop progression. Keep the prior revision in view. | Read permitted observed values. No advance or override action appears. |
| 6. **Roll back and verify** | Review the prior revision, record the reason, obtain independent approval and verify again. Confirm reversal and compare the receipt with the refreshed value. | `B10f proposed feature_flags.rollback · POST /api/staff/v1/operations/flags/:key/rollout · config:update` | If reversal is uncertain, hold the rollout and reconcile the revision with its owner. Avoid a second blind toggle. | See only the resulting value and permitted audit evidence. No rollback control. |

<a id="j9"></a>

## J9 · Pause or withdraw a tutor

**Operator** Super Admin  
**Reader** Engineering · ai:read

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Choose a tutor** | Open Tutor ops and select Sage, English and Reading, from the 14 tutors. Check the gate, stage, current switches and seven-day window. | `tutor GET /api/tutor/agent/ops/readiness` | Missing metrics stay unknown. If the tutor is absent, refresh the matrix before choosing another row. | Read the same admitted readiness matrix without action menus. |
| 2. **Review the traces** | Open Sage’s recent traces. Match a trace ID, inspect sanitized decision details and compare open incidents. | `GET /api/tutor/agent/ops/:tutorKey/traces → /traces/:traceId · /incidents` | If the trace is unavailable, return to the list. No raw rationale or learner content replaces it. | Read the same sanitized evidence. No private rationale or control actions. |
| 3. **Choose the intervention** | For a temporary pause enter a reason of at least eight characters and confirm the platform-wide effect. For withdrawal continue to the typed confirmation. | `POST /api/tutor/agent/ops/:tutorKey/pause · alternative /kill` | An invalid reason keeps the form open. If state changed, review the current switch before proceeding. | See current stage and switch state. No intervention form. |
| 4. **Confirm withdrawal** | For a hard stop enter a reason of at least eight characters, type DISABLE SAGE exactly and complete fresh verification. Confirm the tutor and scope. | `tutor_agent.kill · config:update · POST /api/tutor/agent/ops/:tutorKey/kill` | A phrase mismatch blocks submission. Expired proof requires a new challenge after rechecking the target. | Read the published status only. Typed confirmation and verification are absent. |
| 5. **Check the stop** | Match event, actor and time from the receipt to the audit trail. Recheck whether Sage is paused or withdrawn. | `GET /api/tutor/agent/ops/readiness · GET /api/tutor/agent/ops/:tutorKey/audit` | If the switch disagrees with the receipt, keep the incident open and reconcile before changing anything else. | Read permitted audit and readiness data with the latest source time. |
| 6. **Restore carefully** | After remediation, enter a new reason of at least eight characters. Resume a pause. For a kill type RESTORE SAGE and verify again. Recheck the gate. | `POST /api/tutor/agent/ops/:tutorKey/resume or /restore · restore uses tutor_agent.kill · config:update` | A recertification block requires a second approver before stage advancement. Restoring a switch alone cannot prove readiness. | See the resulting switch and any remaining blockers. No resume or restore action. |

<a id="j10"></a>

## J10 · Review model readiness

**Operator** Super Admin · authorized human decision makers  
**Reader** Engineering · model reads

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Inspect the matrix** | Choose a model. Compare servability, stage ceiling, active traffic, latest scorecard and reason codes. Decisions open on the relevant Intelligence record. | `model-serving GET /api/model-serving/readiness` | Show Never deployed when observed is null. A malformed matrix needs Retry with no readiness verdict. | Read the same matrix. No decision actions appear here for any role. |
| 2. **Verify evidence** | Match the candidate, model version and campaign ID. Check evidence origin, age and evaluation result. Distinguish synthetic from measured evidence. | `GET /api/model-serving/model-program/status/candidates and /campaigns/:id` | If the campaign cannot be linked or evidence is stale, return to Evals and request fresh evidence. | Read permitted campaign evidence and blockers without transition controls. |
| 3. **Qualify or reject** | For an evaluating campaign choose Qualified or Rejected, record the rationale, verify and confirm the selected transition. | `model_program.qualify · config:update · POST /internal/model-program/campaigns/:id/transition` | A disallowed transition or changed state stops the decision. Reopen the latest campaign summary. | View the returned qualification state. No decision or challenge. |
| 4. **Review release approval** | Where a related dataset release is established, an authorized approver reviews its version and evidence and confirms a separate approval. Campaign draft approval belongs before evaluation. | `model_program.dataset_release.approve · model_program.approve · config:update · POST /internal/model-program/dataset-releases/**/approvals` | If no release is linked, omit this action. Qualification creates no authority to approve production. | Read only evidence exposed by model-program reads. No approval or activation controls. |
| 5. **Revoke a source decision** | When rights change, open the exact source card and version. Review descendant impact, enter a reason, type REVOKE followed by a space and the exact source ID, then verify. | `model_program.source_card.revoke · model_program.revoke · config:update · POST /internal/model-program/source-cards/:cardId/revoke` | If identity, card version or typed text differs, stop and reload. A production withdrawal needs the release owner. | See permitted source status. No revocation or production controls. |
| 6. **Recheck consequences** | Inspect returned descendant IDs, withdrawn sources and flagged manifests. Reopen readiness and compare the active deployment binding separately. | `GET /model-program/source-cards · GET /api/model-serving/readiness` | Missing impact evidence stays unconfirmed. Escalate any conflicting active binding to the release owner. | Read admitted readiness changes only. Restricted descendant data stays withheld. |

<a id="j11"></a>

## J11 · Follow the intelligence pipeline

**Operator** Super Admin · release owner for production  
**Reader** Engineering · Intelligence reads where admitted

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Choose the source** | Open Intelligence → Sources. Match connector ID, source code, last run and current state. Select the connector for this review. | `identity GET /api/platform/curriculum-sync/connectors · B7 proposed stage summaries` | If the pipeline summary fails, retain permitted stage reads. Suppress a global count when coverage is unknown. | The tab may open. Identity’s administrator-only curriculum data is withheld on refusal. |
| 2. **Run and monitor sync** | Select Run now, then match the run ID in Sync. Check state and errors before opening the candidate changes. | `POST /api/platform/curriculum-sync/connectors/:id/run-now · GET /api/platform/curriculum-sync/runs` | Only retry an eligible failed run through POST /api/platform/curriculum-sync/runs/:id/retry. Recheck pending runs first. | No run or retry control. Show only rows admitted by Identity. |
| 3. **Review the diff** | Compare current and candidate documents. Inspect additions and removals, then submit an accepted or rejected decision with review notes for the whole diff. | `GET /api/platform/curriculum-sync/diffs/:id · POST /api/platform/curriculum-sync/diffs/:id/review` | If the candidate changed, discard stale decisions and reopen the new diff. Rejection stops publication. | Read an allowed comparison only. The review worksheet and submission are withheld on refusal. |
| 4. **Decide licence rights** | Confirm rights holder, licence and attribution for the exact version. For training rights review the linked source card separately. Type GRANT followed by a space and its exact source ID when granting. | `PATCH /api/platform/curriculum-sources/:id/licensing · model_program.source_card.decide · model_program.approve · config:update` | Missing or expired rights block dependent use. Updated metadata alone cannot authorize training. | Read admitted licence evidence only. No metadata change, grant or revoke controls. |
| 5. **Approve and publish** | Approve the candidate with a reason and check second approval. Review district, school, assignment and learner impact. Enter the summary and type PUBLISH ON. | `POST /api/platform/curriculum-sync/versions/:id/approve then /publish` | A rejected diff or missing approval blocks publication. Review rollback separately with ROLLBACK ON only if authorized. | See a published version only when admitted. No approval, publish or rollback action. |
| 6. **Build the dataset** | Select eligible training sources and create the manifest. Build it, inspect reports and send the identified version for a verified human decision. | `model_program.manifest.create, .build, .report, .decide · POST /internal/model-program/manifests · approval uses config:update` | If rights changed or the build failed, mark the manifest blocked. Rebuild from eligible sources before review. | Read authorized manifests and reports. No build or decision controls. |
| 7. **Evaluate the campaign** | Check the approved manifest and base model. Approve a draft with fresh proof, queue it and wait for evaluator evidence before the J10 qualification decision. | `model_program.campaign.transition.approved · model_program.approve · config:update · transition.queued · GET /api/model-serving/model-program/status/campaigns` | A failed or missing scorecard blocks progression. The evaluator owns the run state. | See permitted campaign state and evidence origin. No queue or qualification action. |
| 8. **Verify deployment** | Open Deployments. Compare the artifact digest, stage and traffic binding. Review the release owner’s decision separately from the campaign. | `GET /api/model-serving/model-program/status/deployments · GET /api/model-serving/readiness` | A binding mismatch requires release-owner review. The admin console cannot register or promote a production deployment. | Read permitted deployment evidence. Production controls remain absent. |
| 9. **Escalate a kill switch** | On unsafe serving, give the release owner the deployment ID, digest and observed evidence through the approved incident process. Recheck the binding and active traffic after owner action. | `GET /api/model-serving/readiness · model-program-operations.ts excludes kill and deployment rollback` | Without owner confirmation show Awaiting verification. No switch, service credential or synthetic receipt is exposed. | Read only refreshed binding evidence. A changed campaign state cannot certify a stop. |

<a id="j12"></a>

## J12 · Fulfil a privacy request

**Operator** Super Admin · separate live privacy mandate required  
**Reader** Assigned privacyCases.view only

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Check intake** | Open assigned Privacy requests. Match the exact case and requested operation. Proposed intake needs an independently verified intake reference and purpose. | `GET /api/staff/v1/privacy/cases · B10h proposed API070 privacy.intake · governance POST /dsar exists separately` | Until intake is bound, show Not configured and use the established intake channel. A missing mandate clears the case. | Read assigned case metadata within the live case scope only. No intake action. |
| 2. **Verify identity** | Check verified identity evidence and subject authority. Enter the reason and verify for the exact case type with data:erase or data:export. A checkbox cannot establish identity. | `B10h proposed API078 privacy.verify · owner POST /dsar/:id/verify-identity` | An unresolved identity keeps execution blocked. Route the evidence back for review without exposing identity documents. | See only returned verification status fields. No proof documents or verification action. |
| 3. **Preview the scope** | Check the proposed operation, verification status, hold and full or scoped coverage. Confirm the preview digest. Keep a scoped policy job separate from full request fulfilment. | `B10h proposed API071 · GET /api/governance/execution/catalog and /policies under separate authority` | A hold or unknown scope blocks destructive execution. Resolve policy questions before approving. | A verified case reader can review the proposed scoped preview when bound. No execution control appears. |
| 4. **Approve the request** | An independent reviewer checks the verified identity, purpose and scope. Require proof bound to the exact action with data:erase or data:export. Self-approval is barred. | `B10h proposed privacy.approve · API022 with exact action binding · governance owner POST /dsar/:id/approve` | If evidence changed or approval is missing, return to review. Existing owner routes alone do not enable staff writes. | No approval controls. See only the state returned by the assigned queue. |
| 5. **Execute with fresh proof** | Confirm erase or export against the approved case. Require a fresh, action-bound challenge before execution. Keep the guarded staff action unavailable until bound. | `B10h proposed API072 · dsar.erase with data:erase or compliance.export with data:export` | If proof fails, scope changes or a hold appears, stop. Never fall back to an unguarded export or generic job. | No execution or verification prompt. A copied action link cannot confer execution authority. |
| 6. **Check completion evidence** | Read the returned outcome, scope, evidence reference and audit status. Check full coverage with the owner before marking a request complete. | `B10h proposed GET /api/staff/v1/privacy/cases/:caseId/receipt · PrivacyEvidence` | If only a scoped job finished, retain partial status. Missing full-request evidence prevents closure. | A verified case reader with privacyCases.view may see only the authorized evidence when bound. No artifact credentials. |

<a id="j13"></a>

## J13 · Export sensitive data

**Operator** Security or Super Admin  
**Reader** Finance · Exports read

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Choose a dataset** | Open Trust → Exports → New. Select platform.audit for a ticketed audit extract. Review the available datasets for this operator. | `EXPORT_POLICIES and mayExport · packages/admin-contracts/src/export-policy.ts · GET /api/governance/exports` | If the policy or current role disallows the dataset, remove it and clear the selection. | View only permitted job history. No new export wizard or audit dataset appears. |
| 2. **Review fields and scope** | Select needed fields from actor, action, resource and timestamp. Exclude unsupported Result. Review policy exclusions and request a server estimate for this platform-wide source. | `POST /api/governance/exports/estimate · export-jobs.ts TABLE_DATASETS` | Block an empty field intersection or unsupported filter. If the estimate fails, retry before accepting the scope. | No field selector, estimate or audit data. The operator stays on the permitted job list. |
| 3. **Record the purpose** | Enter a reason of at least five characters and the required ticket reference. Verify fields and estimated volume on Review. | `platform.audit policy · POST /api/governance/exports request schema` | If the ticket is missing or reason too short, identify that field and keep the rest of the draft. | No purpose form. Ticket and private reason are withheld. |
| 4. **Verify and queue** | Complete fresh export verification, submit once and retain the returned job and audit reference. The job begins in the queue. | `data.export · data:export · POST /api/governance/exports` | Expired proof returns to verification. For an uncertain result, check job history before submitting again. | No verification, submit or retry action. A direct write is denied. |
| 5. **Track the job** | Open the job card and check state, completion time, row count, checksum and expiry when available. | `GET /api/governance/exports · ExportJob` | Failed jobs show the reported reason. Resolve unavailable generators before retry. No download until Ready. | See only job cards admitted by the owner. The audit export stays outside Finance’s dataset scope. |
| 6. **Download securely** | Recheck the ready job and current authority. Request a short-lived signed link and use it without persisting the URL. | `POST /api/governance/exports/:id/download-sign · owner-issued URL` | If the link expires, request a fresh signature for a valid artifact. An expired artifact needs a new authorized job. | No signing action or URL is rendered for this dataset. |
| 7. **Verify the audit** | Compare the submission audit reference and completed download record with the job ID and checksum. Keep signing distinct from retrieval. | `GET /api/governance/exports · auditRef and downloads · GET /api/admin-svc/audit-log` | If retrieval has no matching record, flag it for review. A signed URL alone proves no download. | Finance has no platform Audit console. Only permitted job metadata remains visible. |

<a id="j14"></a>

## J14 · Grant and revoke operator access

**Operator** Super Admin → independently authorized workforce sys  
**Reader** Narrowed directory reader · separate sys read mandate

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Check the directory** | Open Access and roles. Match the account by directory ID, check invitation state and inspect eligible roles. Keep privileged seats outside this invitation path. | `identity GET /api/admin/staff?contract=v1 and /api/admin/staff/assignable-roles` | If the identity is ambiguous or the directory refuses access, stop. Never use the customer directory to resolve it. | A narrowed Super Admin with user:read sees only admitted directory fields. No default reader family exists. |
| 2. **Invite the operator** | Enter work email, name and an eligible operator role. Verify the target, complete role-change verification and submit one invitation with a request key. | `platform.staff.invite_create · role.change · role:change · POST /api/admin/staff/invitations` | A conflict reopens the existing account. If email is queued or failed, track the existing invitation instead of issuing a duplicate. | See permitted directory status. No Invite command, credential or delivery action. |
| 3. **Confirm the role** | Check invitation ID, delivery and account state. If a different platform role is needed, compare before and after, provide a reason and verify again. | `GET /api/admin/staff/operations/:idempotencyKey · POST /api/admin/staff/:id/lifecycle · role_change · role.change · role:change` | A changed row version or prohibited role blocks the change. Refresh eligible roles and review again. | Read the assigned role where permitted. No role selector or verification form. |
| 4. **Verify workforce identity** | Separately open the verified workforce staff ID. Compare role permissions and active assignments. Continue only for an independently established workforce principal. | `GET /api/staff/v1/staff · GET /api/staff/v1/roles · GET /api/staff/v1/staff/:staffId/assignments` | API012 and API013 lack a gateway binding. Without an established staff ID stop here. Never infer one by email. | A sys assignment needs staff.view, roles.view and assignments.view for the respective reads. Hide each ungranted panel. |
| 5. **Request a temporary grant** | Select the workforce role, permitted capabilities, scope keys, reason code and start and end. Choose Temporary for at most eight hours and review the target epoch. | `accessRequests.create · POST /api/staff/v1/access/requests · operation grant` | An excessive window, invalid scope or stale target returns to review. Do not switch to emergency access. | Only an admitted assignments reader sees existing scopes and expiry. No request form. |
| 6. **Obtain independent approval** | The maker verifies the exact action digest. A separate eligible sys reviewer checks the beneficiary, duration and scope, verifies and approves or denies within 15 minutes. | `role:change · API092/093 and API009 · POST /api/staff/v1/approvals → POST /api/staff/v1/approvals/:id/decision` | Self-grant, expiry, denial or an altered digest stops execution. Rebuild a changed request for new approval. | No decision controls. Existing grants stay unchanged while the proposal is pending. |
| 7. **Apply the assignment** | Submit the approved request ID with the current epoch in If-Match. Match the resulting grant, effective window and audit evidence to the operator. | `assignments.create · POST /api/staff/v1/staff/:staffId/assignments · B5 reads` | An epoch mismatch requires a fresh target and approval check. A recorded request alone establishes no grant. | See a returned grant only when assignments.view and target scope permit it. No Apply control. |
| 8. **Revoke the grant** | Choose the exact assignment, enter a revocation reason and repeat request, verification and independent approval for revoke. Confirm against the current epoch. | `API015 → API074 → API022 · assignments.delete · DELETE /api/staff/v1/staff/:staffId/assignments/:assignmentId` | If the grant expired or changed, refresh and check effective access before proceeding. Never reuse the grant approval. | Read the current assignment state when admitted. No revocation or session action. |
| 9. **Check the capability matrix** | Compare the role catalogue with live assignments, expiry and scope. Read sessions and recent actions independently for the selected operator. | `API081 roles.view · B5 API016 assignments, API085 sessions, API026 audit` | Label a 100-row assignment page as potentially partial. A missing session or audit mandate affects only that panel. | Read permitted matrix cells. Withhold cross-operator sessions and events without their individual mandates. |

<a id="j15"></a>

## J15 · Correct and republish content

**Operator** Super Admin · separate reviewer and publisher  
**Reader** Engineering · Audit read only

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Open the incident** | In Corrections check for an existing incident. Enter a unique key, kind, affected reference, serving window, authoritative correction references and reason. | `GET and POST /api/learning/corrections/incidents` | An invalid window or duplicate key returns to the existing evidence. Verify the actual serving period before submission. | No default read-only Corrections role exists. Engineering can view permitted audit entries only. |
| 2. **Identify affected packs** | Preview impact using the current incident version. Match each explicit affected pack ID and version to the content register. Distinguish affected evidence from pack count. | `POST /api/learning/corrections/incidents/:id/impact-preview · GET /api/admin/content-cms/packs/:id` | If references cannot establish a pack match, flag the unresolved reference for owner review. Never infer a link by title. | No impact records, pack data or learner information. Only independently admitted events may appear. |
| 3. **Contain the issue** | Review the serving impact and saved-work policy. Confirm quarantine of the affected version, then recheck incident version and scope. | `POST /api/learning/corrections/incidents/:id/quarantine · expectedVersion` | On a stale version, reload the incident and compare its current quarantine state before acting. | No quarantine action. Audit visibility cannot authorize containment. |
| 4. **Repair the pack** | Open the content task, prepare the corrected version and validate its payload. Import the verified version and compare its digest with the review candidate. | `POST /api/admin/content-cms/packs/:id/tasks · POST /api/admin/content-cms/packs/validate · POST /api/admin/content-cms/packs` | Validation errors return to the responsible editor. Preserve the published version and correct a new candidate. | Authoring and draft content stay withheld. No import control. |
| 5. **Record the evidence decision** | Review the incident’s authoritative references. Adjudicate the impacted records and follow recomputation and reconciliation jobs through completion. | `POST /api/learning/corrections/incidents/:id/adjudications, /recompute and /reconcile · GET /api/learning/corrections/jobs/:jobId` | Missing authoritative references block adjudication. Review failed jobs and resume only eligible work. | No evidence-level records or job controls. Keep learner details out of audit summaries. |
| 6. **Obtain independent review** | A reviewer other than the author compares the exact version and digest. Choose Approved or Changes requested and record a review note. | `GET /api/admin/content-cms/packs/:id/workflow · content.review · POST /api/admin/content-cms/packs/:id/reviews` | Self-review is refused. A changed digest or requested change returns the corrected candidate for fresh review. | No review worksheet, draft or decision controls. An audit entry is visible only within the existing audit scope. |
| 7. **Publish the fix** | A publisher other than the approving reviewer confirms the review ID and immutable version. Complete fresh verification and check the publication receipt. | `content.publish · content:publish · POST /api/admin/content-cms/packs/:id/publications` | If the reviewer is also the publisher or the approval is stale, stop and route the current version to an eligible operator. | Only permitted content_pack.published evidence may appear in Audit. No publication action. |
| 8. **Close after reconciliation** | Confirm publication, completed jobs and visible review evidence. Close the current incident version and inspect the returned receipts. | `POST /api/learning/corrections/incidents/:id/close · GET /api/learning/corrections/incidents/:id/receipts` | If a job is still pending or evidence is incomplete, leave the incident open and return to that item. | Read only authorized events via GET /api/admin-svc/audit-log. Incident receipts remain restricted. |

<a id="j16"></a>

## J16 · Find a tenant and return

**Operator** Super Admin  
**Reader** Finance · Tenants read

| Step | Operator path | Contract or operation | Failure and recovery | Reader path |
|---|---|---|---|---|
| 1. **Preserve the view** | Open Tenants and apply a safe status filter and sort. Retain the current row and focus for return. Use a private saved view only when configured. | `GET /api/admin-svc/tenants · B3 proposed GET /api/staff/v1/me/saved-views` | Until B3 is available use validated URL filters and local density. Discard stale or unauthorized fields. | Finance can filter its permitted rows. Personal view preferences confer no tenant write access. |
| 2. **Submit a search** | Open the palette, choose Tenants and enter 2–128 characters. Submit explicitly and compare typed matches. Keep search text out of the URL. | `B1 proposed POST /api/staff/v1/search · kinds includes tenant` | Without B1 use the authorized Tenants directory. For unavailable sources show Retry separately from no matches. | See only permitted results and destinations under the current scope. Restricted entity counts are withheld. |
| 3. **Open Tenant 360** | Select a verified record ID. Recheck access before rendering the header, status and plan. Preserve unknown region and health as unavailable. | `B2 proposed GET /api/admin-svc/platform/tenants/:tenantId/summary?section=overview` | If scope changed or the ID fails verification, clear the record and restore the list. Never substitute a same-name match. | Finance sees the permitted overview. Actions requiring tenant:write are omitted. |
| 4. **Compare seats and billing** | Open Seats and licences, then Billing. Confirm the tenant ID stays fixed. Check usage, cap, currency and account status within each authorized source. | `B2 proposed GET /api/admin-svc/platform/tenants/:tenantId/summary · section=seats or billing` | An unconfigured section stays local to its tab. Do not derive exact tenant figures from a fleet page. | Finance may read authorized seat and billing data. This record offers no tenant write controls. |
| 5. **Inspect deployments and audit** | Review linked deployments and the tenant-scoped audit trail. Keep each source’s timestamp and coverage visible as tabs change. | `GET /api/admin-svc/platform/deployments?tenantId=:id · GET /api/admin-svc/audit-log?tenantId=:id` | Reject mismatched scope and retain other authorized tabs. A partial feed cannot establish that an event never happened. | See admitted deployment information. Audit and Pilots are omitted for Finance. |
| 6. **Confirm a suspension** | For a separately authorized suspension, open Actions, verify the exact tenant and impact, enter the reason and complete fresh verification. Check returned ID and before/after audit. | `tenant.suspend · tenant:suspend · POST /api/admin-svc/tenants/:id/suspend · GET /api/admin-svc/audit-log?tenantId=:id` | If proof expires, verify again. If the outcome is unclear, re-read status and audit before considering another request. | Only current status is shown. No suspension item, shortcut, challenge or mutation intent. |
| 7. **Return to the view** | Use Back to results. Restore permitted filters and sort, refresh the list and focus the original row. If it left the filter, announce that and focus the grid heading. | `GET /api/admin-svc/tenants · B3 proposed GET /api/staff/v1/me/saved-views` | An expired view or changed grant falls back to the permitted default list. Avoid restoring protected cached rows. | Return to Finance’s own filtered list with independently refreshed status and focus. |

## Verification references

Read the console rules in `apps/platform-admin/src/lib/rbac/roles.ts` and `lib/auth/console.ts` alongside `packages/security/src/permissions.ts`, `packages/security/src/platform.ts`, `lib/platform-api/bff-allowlist.ts`, `lib/platform-api/staff-gateway.ts` and `lib/platform-api/model-program-operations.ts`. The owner paths in the tables distinguish mounted reads from proposals and service-only handoffs. The companion role matrix, Intelligence register, record specifications and backend build list govern narrower owner decisions.
