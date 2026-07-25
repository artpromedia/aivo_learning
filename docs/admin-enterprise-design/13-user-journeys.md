# 13 — Journey Boards (spec; visual spines on AdminEnterprise.dc.html)

IDs are canonical test names (mapped in 16). Format: step spine → key states → receipt/audit checkpoints.

## Platform Super Admin (PSA)
- **PSA-01 Login+MFA**: /login → credentials → MFA (OTP/passkey) → overview. States: validation.error, rate.limited, session establishment.
- **PSA-02 Platform health**: overview KPIs (freshness-labeled) → system-health matrix → degraded service detail. States: data.partial, data.unavailable (never zero).
- **PSA-03 Suspend tenant**: tenants → row kebab → suspend → scope+impact copy → reason → step-up → receipt (audit.confirmed) → tenant badge Suspended.
- **PSA-04 Create pilot**: pilots → new → org + expiry (real dates) → step-up → receipt → convert path visible.
- **PSA-05 Change seat limit**: seats → tenant → before/after diff + effective date → reason → step-up → receipt.
- **PSA-06 Export data**: exports → wizard 10-steps (fields-removed visible) → job queued→ready → short-lived download (download audited).
- **PSA-07/08 Impersonation start/end**: impersonation console → target + scope + duration + case ref → step-up → red band in customer app → act → end → receipt w/ actions-taken.
- **PSA-09 Review audit receipt**: global audit → filter actor/action → open receipt → verify before/after + audit.confirmed ref.

## DevOps / SRE (SRE)
- **SRE-01 Health** · **SRE-02 Failed job investigate** (log tail, error class) · **SRE-03 Run job w/ step-up** (reason → receipt w/ job link) · **SRE-04 Result + audit** · **SRE-05 Forbidden billing attempt**: billing absent from nav; direct URL → non-disclosing denied; nothing cached.

## Finance (FIN)
- **FIN-01 Billing review** (freshness labels) · **FIN-02 Modify entitlement** (diff → step-up → receipt) · **FIN-03 Seats/subscriptions state** · **FIN-04 Export financial report** (financial dataset policy) · **FIN-05 Forbidden learner-content access**: learners console shows metadata only; PII drawer absent; content console not in nav.

## Support (SUP)
- **SUP-01 Open case** · **SUP-02 Permitted metadata view** (tenantMeta only) · **SUP-03 Read-only impersonation** (banner, zero mutating controls while acting) · **SUP-04 Resolve case** (receipt) · **SUP-05 Forbidden platform-config change**: config console read-absent; palette lacks the action.

## District Admin (DA)
- **DA-01 Create school** (flow #21 → receipt) · **DA-02 Assign principal** (#22) · **DA-03 Invite staff** (invite states incl. invite.expired) · **DA-04 Configure SSO** (config → mappings → test green → enforcement w/ break-glass gate) · **DA-05 Issue SCIM token** (one-time display, copy-confirm) · **DA-06 District compliance review** (score → MethodologyDrawer → remediation link) · **DA-07 Export district learners** (policy fields removed, step-up, retention ack) · **DA-08 Review audit receipt** (org activity).

## School Admin (SA)
- **SA-01 Import roster** (#24: validate → preview diff → step-up commit → job → partial table) · **SA-02 Resolve validation errors** (#25 per-row) · **SA-03 Review classes** (unassigned queue) · **SA-04 Configure notifications** · **SA-05 IEP deadlines review** (#27 escalate) · **SA-06 Export school report**.

## SPED Lead (SPL)
- **SPL-01 Assigned school view** (switcher when multi-school) · **SPL-02 Upcoming IEPs** (deadline queue → review detail) · **SPL-03 Caseload open** (exceptions) · **SPL-04 Intervention review** · **SPL-05 Parent acknowledgement review** (resend rate-limited) · **SPL-06 Forbidden principal action**: staff-manage deep link → PermissionDenied w/ role explanation, no data leak.

Cross-cutting: ANAV-01 breakpoint sweep per app (nav never disappears) · ASTEP-01 step-up expiry mid-form (state preserved) · AAUD-01 audit.delayed → confirmed transition · AIMP-01 impersonation visibility (banner + receipts) in BOTH apps · APERM-01 permission changed while open.
