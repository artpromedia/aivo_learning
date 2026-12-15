# Staff Role Journey Test Plan (D18)

- **Owner:** Antigravity (Playwright role journeys, contract tests, accessibility & denial verification)
- **Scope:** End-to-end Playwright test plan covering all **nine staff roles** in `BRIEF.md` §3.2 under the **14 owner-adopted D18 choices** (`DECISIONS.md` D18 "Answers", `one-console-plan.md` §10): **one sign-in** (password + MFA behind Cloudflare Access; Okta retired — **no Okta journey**), `OPS-13` Cloudflare Access email binding, passkey/security-key step-up for privileged actions, cross-store Activity Log verification (`BRIEF.md` §3.3), and least-privilege refusals (role-forbidden consoles + cross-tenant records).
- **Status:** Updated for all 14 adopted D18 choices; hermetic 9-role journey suite (`e2e/tests/plane/plane-role-journeys.plane.spec.ts`), T1 card-to-Stripe + plan-mismatch tests, and OPS-13 email-mismatch tests landed; staging journeys (`e2e/tests/staging/staff-journeys-*.spec.ts`) queue behind Gate B / Devin's fixture plan.
- **Fixture plan dependency:** Required staging fixture aliases below are named cleanly for Devin to map into `scripts/ops/staging-fixture-controller-core.mts` and `e2e/fixtures/required-state.yaml`. Per `SHARED-BRIEF.md` rule 5, **no Playwright spec creates its own prerequisites** — every staging test refuses to run if its leased fixture alias is missing or unverified.

---

## 1. Execution Split: Hermetic CI vs Staging-Only

### 1.1 Hermetic CI Lane (`.github/workflows/platform-admin-browser.yml`, job `platform-admin-browser`)
Runs on every pull request touching `apps/platform-admin/**`, `packages/admin-ui/**`, `packages/admin-contracts/**`, `packages/security/**`, `packages/design-tokens/**`, the six backend services, or `e2e/tests/plane/**`. Uses `e2e/playwright.plane.config.ts` with `--retries=0`, booting two local copies of `apps/platform-admin` (`plane` on `:3200` with `NEXT_PUBLIC_PLATFORM_FIXTURES=true`, and `plane-degraded` on `:3201` with fixtures off and no backends), zero external secrets, zero staging calls.

| Spec File (`e2e/tests/plane/`) | Project | What It Proves Hermetically |
| --- | --- | --- |
| `plane-shell.plane.spec.ts` *(existing)* | `plane` | Navigation ladder (`1440`/`1100`/`900`/`800`), server-filtered nav, skip link, zero overflow |
| `plane-overview.plane.spec.ts` *(existing)* | `plane` | Role-scoped homes, exception-first order, command palette, provenance |
| `plane-overview-degraded.plane.spec.ts` *(existing)* | `plane-degraded` | Honest `Unavailable` states everywhere when backends fail; never `0` (extended in Phase B with `/platform/system-health` + `/platform/support` tile truthfulness for `T12`) |
| `platform-error-boundary.plane.spec.ts` *(existing)* | `plane` | Render error boundary inside shell with focus on heading |
| `plane-denied.plane.spec.ts` *(landed Phase 0 T13)* | `plane` | All restricted roles opening forbidden `/platform/*` consoles get **real HTTP 403** in place, zero redirect, Codex's localized denial copy with focus on `<h1>`, intact nav |
| `plane-role-journeys.plane.spec.ts` *(landed D18)* | `plane` | All **9 role families** under the adopted single-sign-in matrix (`--retries=0`): Sales managing `/platform/pilots` & `/platform/leads`; Marketing read-only on `/platform/content` (Choice 5), maker on `/platform/coupons/campaigns`, 403 on `/platform/emails` & `/platform/coupons`; Finance issuing on `/platform/coupons`; Care reading `/platform/status` & `/platform/focus-ops` (Choice 7) with zero `/platform/impersonation` access; Support managing support + impersonation; DevOps on health/jobs/status; Security on security/audit/compliance; Engineering read-only; Super Admin across all operational consoles |
| `plane-patterns-a11y.plane.spec.ts` *(Phase B)* | `plane` | Keyboard-only, screen-reader semantics, `@axe-core/playwright` contrast (3:1 fields, neutral role chips, no red internal band per Choice 14), ≥ 44 px targets, and Arabic `dir="rtl"` mirroring across all 10 patterns from `interaction-spec.md` |
| `plane-patterns-behaviour.plane.spec.ts` *(Phase B)* | `plane` | Deterministic UI contracts against local fixtures + route-intercepted stubs: Compose & Log draft preservation + Retry on 500, Case Thread internal-vs-customer confirmation modal, Approval Step maker-checker self-approval block + USD 500 second-approver tracker + passkey step-up preservation + receipt, Picker combobox `"None found"` + retry, Wizard back-without-loss + `SJ-13` partial-success `"Resend invitation"`, Pipeline keyboard moves (`Space` + arrows) + reason modal, Read-only chrome withholding writes |
| `plane-auth-parity.plane.spec.ts` *(Phase B, Choice 2)* | `plane` | Single sign-in (password + MFA behind Cloudflare Access — zero Okta flow), verified Cloudflare Access email binding (`OPS-13` email mismatch refused fail-closed, paired with Vitest contract tests `ops13-cf-email-binding.test.ts` + `ops13-session-cf-binding.test.ts`), ≤ 8-hour session bound, passkey/security-key step-up cancellation/retry, and suspended-session refusal redirecting cleanly to `/login?reason=session_ended` |

### 1.2 Staging-Only Role Journey Lane (`e2e/tests/staging/staff-journeys-*.spec.ts`)
Runs ONLY on the lead's staging E2E workflow against `staging.aivolearning.com` + `admin.staging.aivolearning.com` + `help.staging.aivolearning.com` with leased staging fixtures and real services (`admin-svc`, `billing-svc`, `identity-svc`, `comms-svc`, `status-page-svc`, `audit-svc`, `data-governance-svc`, `help-center`, Stripe test mode).

**Why staging-only:** Real multi-service database writes, real step-up passkey/MFA assertions, real `comms-svc` email delivery + outbox verification, real Stripe test-mode discount checkout & refund ledgers, real `identity-svc` invitations/recovery/impersonation tokens, real cross-store Activity Log aggregation across all six audit stores, and real cross-tenant isolation enforced by Postgres + service authz.

**Global staging assertions applied to EVERY role spec:**
1. **Single sign-in & Cloudflare Access binding (`BRIEF` §3.1, Choices 1, 2 & 14):** Staff pass Cloudflare Access (company directory, MFA required, ≤ 8 h session, email one-time codes off) and sign in with password + MFA — **no Okta journey exists**. Assert landing in `PlatformShell` (with **no red internal band** per Choice 14) carrying the role's localized chip and filtered sidebar, and verify `OPS-13` rejects any session/sign-in whose staff email differs from `x-aivo-cf-access-email`.
2. **Write → Audit round-trip (`BRIEF` §3.3):** Every mutating step captures its returned record/receipt ID and verifies via Super Admin's cross-store Activity Log (or `admin-svc`/unified read) that an audit entry exists with exact `actorId`, `actorRole`, `action`, `resourceId`, `tenantId` (where scoped), `reason` (where required), `outcome: "success"`, and localized timestamp.
3. **Denied-page refusal (`T13`):** Open at least two forbidden consoles by direct URL and assert HTTP 403 in place, URL unchanged, focus on the localized denied heading (`Your role cannot open …`).
4. **Cross-tenant / out-of-scope refusal:** Attempt to open or mutate a record owned by a second isolated fixture tenant (`tenant_isolation_other`) or a forbidden endpoint through the BFF and assert HTTP 403/404 with zero data disclosure.

---

## 2. Shared Staging Fixture Catalog (Inputs to Devin's Fixture Plan)

All fixtures are leased from `staging-fixture-controller` (never created ad-hoc by tests):

| Alias | Purpose |
| --- | --- |
| `staff_super`, `staff_sales`, `staff_sales_peer`, `staff_marketing`, `staff_finance`, `staff_finance_second`, `staff_support`, `staff_care`, `staff_devops`, `staff_security`, `staff_engineering` | Dedicated staging operator accounts with MFA secrets (for real TOTP step-up) and clean baseline role grants; two Finance operators enable maker-checker & second-approver tests |
| `tenant_alpha` (district + school + parent + learner + active subscription) | Primary customer tenant for Support, Care, Sales, Finance, Security, and Super journeys |
| `tenant_isolation_other` (distinct district + learner + support case + order) | Out-of-scope / cross-tenant isolation target used to verify cross-tenant refusals (e.g., tenant-scoped reads, case-bound learner context B4, unauthorized impersonation) |
| `lead_fresh_discovery`, `lead_opted_out` | Unworked discovery enquiry with email/message/UTM (for Sales journey) and a lead marked opted-out/suppressed (for `SJ-14` email block) |
| `pilot_active_alpha` | Existing active pilot linked to a lead so check-in, extend, end, and convert are tested cleanly alongside new pilot creation |
| `parent_checkout_household` | Parent account on `tenant_alpha` without active paid plan for `MK-1` / `T1` discount checkout verification |
| `teacher_alpha`, `district_admin_alpha` | Tenant accounts for `MK-7` / `T8` provisioning-code role gate (teacher refused, district admin succeeds) and `CS-8` parent consent card |
| `mail_sink_staging` | Staging comms outbox / test mailbox inspection handle verifying sent quotes, support confirmations, support replies, and invite emails without sending to real external addresses |

---

## 3. Per-Role Playwright Journey Plans (All 9 Roles — `BRIEF.md` §3.2)

### 3.1 Sales (`e2e/tests/staging/staff-journeys-sales.spec.ts`)
- **Lane:** Hermetic nav/route/refusal journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + staging write/audit journey.
- **Adopted choices covered:** Sales manages `/platform/pilots` (`T3` / `50d73c1d` + `37058953`), one-at-a-time logged email honouring opt-outs (Choice 11, no bulk sends), 24-month lead retention / 30-day erasure once counsel confirms (Choice 12).
- **Actor fixtures:** `staff_sales`, `staff_sales_peer`, `staff_finance` (for order auth handoff verification), `lead_fresh_discovery`, `lead_opted_out`, `pilot_active_alpha`, `tenant_isolation_other`, `mail_sink_staging`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: SALES`) |
| --- | --- | --- | --- | --- |
| S1. New lead alert & inbox | Sign in as `staff_sales`; verify new-lead notification in `/platform/notifications` and lead visible on `/platform/leads` board/table with search & stage filter | `staff_sales`, `lead_fresh_discovery` | Read (notification mark-read optional) | *(read)* |
| S2. Open lead record & add contact | Open `/platform/leads/<id>`; assert requester email, message, source, and UTM render (`SJ-1`); add a secondary contact person | `lead_fresh_discovery` | `POST .../leads/:id/contacts` | `lead.contact_created`, target `lead:<id>`, actor `staff_sales` |
| S3. Log call, meeting, note & follow-up task | Use Compose & Log to record a call + meeting + note with outcome and next-step due date; verify timeline updates without reload and reminder appears in `/platform/notifications` (`SJ-2`) | `lead_fresh_discovery` | `POST .../leads/:id/activities`, `POST .../tasks` | `lead.activity_logged` (×3), `lead.task_created`, actor `staff_sales` |
| S4. Send outbound email & verify opt-out block (Choice 11) | Send one email at a time from the lead record (no bulk send); verify delivery in `mail_sink_staging` and entry on timeline; open `lead_opted_out` and assert email send is disabled/refused (`SJ-14`) | `lead_fresh_discovery`, `lead_opted_out`, `mail_sink_staging` | `POST .../leads/:id/email` (via `comms-svc`) | `lead.email_sent` with recipient masked/hashed per policy & delivery receipt |
| S5. Reassign & move stage via keyboard | Move lead from `New` → `Qualified` on D14 Board using keyboard (`Space` + `ArrowRight` + `Enter`) | `lead_fresh_discovery` | `PATCH .../leads/:id/status` | `lead.status_changed` (`new → qualified`) |
| S6. Open deal, quote, send document & record acceptance | Open deal setting org, payer, recipients, kind (`SJ-11`); draft quote; issue & send quote document with passkey/security-key step-up (`SJ-3`); verify quote email in `mail_sink_staging`; record customer acceptance | `lead_fresh_discovery`, `mail_sink_staging` | `POST .../deals`, `POST .../quotes`, `POST .../quotes/:id/issue`, `POST .../quotes/:id/accept` | `sales.deal.created`, `sales.quote.created`, `sales.quote.issued` (with step-up & receipt), `sales.quote.accepted` |
| S7. Create & manage pilot from lead (`T3` / `T4`) | Provision a pilot linked to the lead with goals (`ProvisionWizard`, step-up `pilot:create`); open `/platform/pilots` (now granted `manage` to Sales) and verify pilot appears in unmocked grid (`T3`/`T4`); trigger resend invitation on pilot (`SJ-13`) | `lead_fresh_discovery`, `mail_sink_staging` | `POST .../pilots`, `POST .../invitations/resend` | `pilot.created`, `invitation.resent`, actor `staff_sales` |
| S8. Pilot check-in, extend, end & convert | On `pilot_active_alpha`, log a check-in, extend end date, and convert to a deal (asserting paid engagement is distinct from pilot, `SJ-7`) | `pilot_active_alpha` | `POST .../pilots/:id/check-ins`, `PATCH .../pilots/:id/extend`, `POST .../pilots/:id/convert` | `pilot.checkin_logged`, `pilot.extended`, `pilot.converted` |
| S9. Sales home & pipeline reporting | Open `/platform`; verify Sales home shows active pilots, expiring pilots, leads by stage, quoted pipeline value, and own activity (`SJ-8`) | `staff_sales` | Read | *(read)* |
| **Refusals** | 1) Direct load `/platform/security`, `/platform/impersonation`, `/platform/access`, `/platform/emails` → **HTTP 403** in place (`T13`). 2) Attempt `POST .../orders/:id/authorize` (finance-only) → **HTTP 403**. 3) Attempt to read/modify `tenant_isolation_other`'s order or learner profile → **HTTP 403/404**. | `tenant_isolation_other` | Blocked | Refusal recorded (`outcome: "denied"`) |

---

### 3.2 Marketing (`e2e/tests/staging/staff-journeys-marketing.spec.ts`)
- **Lane:** Hermetic nav/route/read-only/refusal journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + card-to-Stripe contract tests (`T1`) + staging write/audit journey.
- **Adopted choices covered:** **Read-only on learning content** (Choice 5, UI granted `24b124d9`, server split pending Devin), **maker-checker for coupons** (Choice 4: Marketing requests on `/platform/coupons/campaigns`, Finance approves & issues on `/platform/coupons`), Stripe dashboard promotion codes off once Finance confirms none in use (Choice 13), and no family email access (`T2`).
- **Actor fixtures:** `staff_marketing`, `staff_finance` (approver), `parent_checkout_household`, `tenant_isolation_other`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: MARKETING`) |
| --- | --- | --- | --- | --- |
| M0. Learning content read-only (Choice 5) | Open `/platform/content`, `/platform/item-bank`, `/platform/curriculum-mappings`, `/platform/corrections`, `/platform/content/sufficiency`; verify read-only state with zero create/edit/publish controls, and direct server mutation returns **HTTP 403** once Devin splits `content:read` from `content:manage` | `staff_marketing` | Read (mutation refused) | *(read; blocked write `outcome: "denied"`)* |
| M1. Register campaign | Open `/platform/coupons/campaigns`; register a marketing campaign (valid options only, `MK-5`); verify server field validation on invalid input | `staff_marketing` | `POST .../campaigns` | `marketing.campaign.created` / `billing.price_campaign.drafted` |
| M2. Request discount code — maker side (Choice 4) | Submit a discount code request linked to the campaign (`MK-3`); attempt to open `/platform/coupons` → **HTTP 403** in place; attempt to approve own request → UI blocks self-approval & server returns `403 self_approval_forbidden` | `staff_marketing` | `POST .../coupon-requests` | `billing.coupon_request.created` |
| M3. Parent discount checkout — card → wire → Stripe body & plan mismatch (`T1` / `MK-1`, Choice 13) | After `staff_finance` approves code, sign in as `parent_checkout_household`, reserve a Pro-only code on `CouponRedemptionCard`: (a) attempting Premium checkout fails closed with **HTTP 422 `campaign.plan_not_eligible`**, zero Stripe session created, error shown in `role="alert"`; (b) starting Pro checkout sends `couponCode` (or auto-attaches live reservation), builds Stripe session with `discounts: [{ coupon }]` and `allow_promotion_codes` omitted, and consumes the reservation on webhook | `parent_checkout_household`, `staff_finance` | `POST .../coupons/redeem`, `POST .../checkout/session` | `billing.coupon.redeemed` (linked to campaign), Finance's `billing.coupon_request.approved` |
| M4. View redemptions & funnel analytics | Open Marketing home & analytics; verify campaign redemptions and site → sign-up → subscription funnel counts (`MK-8`, `MK-9`) with zero learner names | `staff_marketing` | Read | *(read)* |
| M5. Export consented audience | Open consented audience export flow (`MK-10`); request export for an opted-in audience; verify maker/reviewer separation and one-time signed export job | `staff_marketing` | `POST .../marketing/audiences/:id/exports` | `marketing.audience_export.requested` |
| M6. Public claims review | Verify overdue claims review indicator and review workflow (`MK-12`) | `staff_marketing` | Read / review sign-off | `marketing.claim.reviewed` |
| **Refusals** | 1) Direct load `/platform/emails` (`T2` / `MK-2`), `/platform/coupons` (Choice 4 issuer side), `/platform/learners`, `/platform/security`, `/platform/impersonation`, `/platform/billing` → **HTTP 403** in place. 2) Direct BFF `GET /api/bff/admin/api/admin-svc/settings/emails` → masked/refused (`T2`); zero family email addresses or learner names in any Marketing DOM or API response. 3) Direct mutation of learning content (Choice 5, `MK-11`) or `tenant_isolation_other` learner records → **HTTP 403**. | `tenant_isolation_other` | Blocked | Refusal recorded (`outcome: "denied"`) |

---

### 3.3 Finance (`e2e/tests/staging/staff-journeys-finance.spec.ts`)
- **Lane:** Hermetic nav/route/refusal journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + staging write/audit journey.
- **Adopted choices covered:** **Maker-checker for coupons** (Choice 4: Finance approves/refuses Marketing requests and issues on `/platform/coupons`) and **second-person threshold** (Choice 6: every 100% code, every provisioning batch, and refunds or code batches above **USD 500**).
- **Actor fixtures:** `staff_finance`, `staff_finance_second`, `staff_marketing`, `tenant_alpha`, `tenant_isolation_other`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: FINANCE`) |
| --- | --- | --- | --- | --- |
| F1. Approve & refuse Marketing code requests / price campaigns (Choice 4) | Open pending campaign/code request drafted by `staff_marketing`; refuse one with required reason (verify receipt); approve another with reason + passkey/security-key step-up + idempotency key (`MK-4`, `T14`) | `staff_finance`, `staff_marketing` | `POST .../campaigns/:id/publish` or `POST .../coupon-requests/:id/approve` | `billing.price_campaign.published` / `billing.coupon.created` (in unified Activity Log, NOT lost in unshown `audit_events`) |
| F2. Maker-checker & second-person threshold (Choice 6) | `staff_finance` drafts a 100% discount code, a provisioning batch, or a refund/code batch above USD 500 → cannot approve own draft; `staff_finance_second` completes second-person approval with step-up + reason; verify durable receipt ID | `staff_finance`, `staff_finance_second` | `POST .../coupons` (pending 2nd) → `POST .../approvals/:id/approve` | `billing.coupon.approval_requested` (`staff_finance`), `billing.coupon.approved` (`staff_finance_second`) |
| F3. Issue refund with step-up & receipt | Open Finance refunds on default `PlatformShell` path (`OPS-11`); issue a test refund on `tenant_alpha` invoice with reason, step-up, and idempotency key (retrying same key does not double-refund); verify receipt | `staff_finance`, `tenant_alpha` | `POST .../finance/refunds` | `billing.refund.issued` with receipt ID & currency |
| F4. Invoices & multi-currency revenue | Open `/platform/billing`; verify invoice list and revenue breakdown grouped by currency (never summing multi-currency totals under a single `$`, `OPS-12`) | `staff_finance`, `tenant_alpha` | Read | *(read)* |
| F5. Authorize sales order | Open pending accepted order on `/platform/billing` queue; verify Stripe invoice check; authorize with step-up + reason + receipt | `staff_finance`, `tenant_alpha` | `POST .../orders/:id/authorize` | `sales.order.authorized` with receipt ID |
| **Refusals** | 1) Direct load `/platform/leads`, `/platform/security`, `/platform/support`, `/platform/impersonation`, `/platform/access` → **HTTP 403** in place (`T13`). 2) Attempt `POST /api/bff/admin/api/admin-svc/security/controls` → **HTTP 403/404**. 3) Attempt to draft/issue a sales quote or mutate `tenant_isolation_other` outside billing scope → **HTTP 403**. | `tenant_isolation_other` | Blocked | Refusal recorded (`outcome: "denied"`) |

---

### 3.4 Customer Support (`e2e/tests/staging/staff-journeys-support.spec.ts`)
- **Lane:** Hermetic nav/route/refusal journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + hermetic `CS-2` contract test in `apps/help-center` (`support-intake-contract.test.ts`) + staging write/audit journey.
- **Adopted choices covered:** Own fixes (invite resend, sign-in recovery, MFA reset) + linked hand-offs for refunds, privacy requests, Focus releases, and content corrections (Choice 9); outbound customer replies via `comms-svc` logged on the case (Choice 10).
- **Actor fixtures:** `staff_support`, `tenant_alpha` (parent + learner), `tenant_isolation_other`, `mail_sink_staging`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: SUPPORT`) |
| --- | --- | --- | --- | --- |
| U1. Customer intake → case | Submit a help request on `help.staging.aivolearning.com/contact` AND via in-product "Contact support" (`CS-1`–`CS-3`); verify confirmation email in `mail_sink_staging`, persisted `ticketId`, and case appearing in `/platform/support` with case number, requester, account, and age (`CS-10`) | `tenant_alpha`, `mail_sink_staging` | `POST help-center/api/support/requests` → `admin-svc` intake | `support.ticket.created` (intake source recorded) |
| U2. Account lookup & assignee picker | Open the case detail; look up the requester's account via case-bound search (`B1`/`B4`, `CS-5`); assign case via searchable Operator Picker (no UUID typing, `SD-8`) | `staff_support`, `tenant_alpha` | `PATCH .../support/tickets/:id` | `support.ticket.assigned` |
| U3. Internal note vs Customer-visible reply (Choice 10) | Post an internal note (verify atomic comment+audit, `CS-17`, and NO email sent); switch to `"Reply to customer"`, complete confirmation dialog, send reply; verify email in `mail_sink_staging` and `"Visible to customer"` badge in thread (`CS-4`) | `staff_support`, `mail_sink_staging` | `POST .../tickets/:id/comments`, `POST .../tickets/:id/replies` | `support.ticket.comment_added`, `support.ticket.customer_replied` |
| U4. Support's own fixes (Choice 9) | Trigger resend invitation (`API036`), sign-in recovery, and MFA reset (`API037`) from the case (`CS-6`) | `staff_support`, `tenant_alpha` | `POST .../invitations/resend`, `POST .../recovery`, `POST .../mfa/reset` | `identity.invitation.resent`, `identity.recovery.initiated`, `identity.mfa.reset` |
| U5. Team hand-off linked to case (Choice 9) | Create a hand-off to Finance (refund), Security (privacy), Super (Focus release / content correction), or Engineering (bug escalation) linked to the case; verify owning team sees the linked hand-off (`CS-6`) | `staff_support`, `tenant_alpha` | `POST .../tickets/:id/handoffs` | `support.ticket.handed_off` |
| U6. Support view with parent consent (`CS-7`, `CS-8`) | Request support view from the case; sign in as `tenant_alpha` parent (web + mobile consent card) and **Accept**; open support view through `/api/support-view/...` (verify read-only enforcement + in-session banner on parent side); parent **Revokes** (or support clicks End) and verify immediate termination | `staff_support`, `tenant_alpha` | `POST .../consent-requests`, `POST .../consent/decide`, `POST .../impersonation/start`, `POST .../impersonation/stop` | `support_view.consent_requested`, `support_view.started` (with case ID + reason), `support_view.ended` |
| U7. Resolve & notify customer | Resolve case with required resolution note; verify customer resolution notice in `mail_sink_staging` and truthful tile counts (`T12`) | `staff_support`, `mail_sink_staging` | `PATCH .../tickets/:id` (`status: resolved`) | `support.ticket.resolved` |
| **Refusals** | 1) Direct load `/platform/coupons`, `/platform/billing`, `/platform/security`, `/platform/access`, `/platform/leads` → **HTTP 403** in place (`T13`). 2) Attempt case-bound learner context (`B4`) or support view for `tenant_isolation_other` (not linked to Support's case) → **HTTP 403/404**. 3) Attempt any write while inside a read-only support view session → **HTTP 403**. | `tenant_isolation_other` | Blocked | Refusal recorded (`outcome: "denied"`) |

---

### 3.5 Customer Care (`e2e/tests/staging/staff-journeys-care.spec.ts`)
- **Lane:** Hermetic nav/route/refusal journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + staging write/audit journey.
- **Adopted choices covered:** Support without support view, plus **read-only access to `/platform/status` and `/platform/focus-ops`** (Choice 7, granted in `24b124d9` and proven hermetically in `plane-role-journeys.plane.spec.ts`).
- **Actor fixtures:** `staff_care`, `tenant_alpha`, `tenant_isolation_other`, `mail_sink_staging`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: CUSTOMER_CARE`) |
| --- | --- | --- | --- | --- |
| C1. Support journey without support view | Open `/platform/support`, claim case via picker, look up requester account, post internal note + confirmed customer-visible reply (`mail_sink_staging`), trigger invite resend / recovery, create a Finance hand-off, resolve with note | `staff_care`, `tenant_alpha`, `mail_sink_staging` | Same support writes as U2–U5, U7 | `support.ticket.*`, `identity.*` under `actorRole: CUSTOMER_CARE` |
| C2. Status page & Focus Ops read-only (Choice 7, granted `24b124d9`) | Open `/platform/status` and `/platform/focus-ops`; verify both render HTTP 200 read-only with zero mutation controls (no incident post, no Focus quarantine/release) | `staff_care` | Read | *(read)* |
| **Refusals** | 1) Sidebar and DOM contain **zero** links to `/platform/impersonation`; direct load `/platform/impersonation`, `/platform/impersonation/support-view-state`, `/platform/coupons`, `/platform/security`, `/platform/access` → **HTTP 403** in place (`T13`). 2) Direct API `POST /api/impersonation/start` and `/api/support-view/...` → **HTTP 403** before any lookup. 3) Attempt to open `tenant_isolation_other`'s unlinked learner context or trigger a Focus release → **HTTP 403/404**. | `tenant_isolation_other` | Blocked | Refusal recorded (`outcome: "denied"`) |

---

### 3.6 DevOps / SRE (`e2e/tests/staging/staff-journeys-devops.spec.ts`)
- **Lane:** Hermetic nav/route/refusal journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + hermetic degraded test (`plane-overview-degraded.plane.spec.ts` for `T12` / `OPS-10`) + staging write/audit journey.
- **Adopted choices covered:** DevOps declares/updates incidents and **posts them to `/platform/status`** audited with the actor (Choice 8 + `T11`) — **gated on Devin's `status-page-svc` permission change** and the Lead's matching `status-page: "manage"` grant (today DevOps reads `/platform/status`).
- **Actor fixtures:** `staff_devops`, `tenant_isolation_other`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: DEVOPS`) |
| --- | --- | --- | --- | --- |
| D1. Honest System Health (`OPS-10`, `T12`) | Open `/platform/system-health`; verify real service checks render with timestamps and zone (and on `plane-degraded`, failed reads show `Unavailable`, never `0`) | `staff_devops` | Read | *(read)* |
| D2. Declare & update incident + post to Status Page (Choice 8, after Devin's `status-page-svc` change) | Once Devin widens `status-page-svc` to admit `DEVOPS` and Lead grants `status-page: "manage"`, open `/platform/status`; declare a staging maintenance/incident with reason + passkey/security-key step-up; post an update; resolve it; verify public status summary reflects it and `enterprise_audit_events` / Activity Log records `staff_devops` as the actor (`T11`) | `staff_devops` | `POST .../status/incidents`, `PATCH .../status/incidents/:id` | `status_page.incident_created`, `status_page.incident_updated`, `status_page.incident_resolved` with non-empty `actorId` (`T11`) |
| D3. Manage jobs & feature flags | Open `/platform/jobs` and trigger a safe staging job (`run-now`); open `/platform/feature-flags` (once unified session lands, `OPS-4`) and inspect/update a non-production staging flag with reason + receipt | `staff_devops` | `POST .../jobs/:id/run-now`, flag change | `jobs.run_now`, `feature_flags.updated` |
| **Refusals** | 1) Direct load `/platform/coupons`, `/platform/billing`, `/platform/leads`, `/platform/support`, `/platform/security`, `/platform/impersonation`, `/platform/access` → **HTTP 403** in place (`T13`). 2) Attempt to read `tenant_isolation_other`'s learner records or support tickets → **HTTP 403**. | `tenant_isolation_other` | Blocked | Refusal recorded (`outcome: "denied"`) |

---

### 3.7 Security & Trust (`e2e/tests/staging/staff-journeys-security.spec.ts`)
- **Lane:** Hermetic nav/route/refusal journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + Phase 0 `T6` unit/BFF tests (`security-registers-t6.test.ts`, `bff-route-allowlist.test.ts`) + staging write/audit journey.
- **Actor fixtures:** `staff_security`, `tenant_alpha`, `tenant_isolation_other`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: SECURITY`) |
| --- | --- | --- | --- | --- |
| X1. Read & work all four security registers (`OPS-9`, `T6` + Phase B writes) | Open `/platform/security`; read Controls (+ control detail), Risks, Vendors, and Vulnerabilities registers through BFF; create/update a staging risk or control review entry (Phase B) | `staff_security` | `GET .../security/{controls,risks,vendors,vulnerabilities}`; Phase B `POST`/`PATCH` | `security_control_updated` / `security_risk_created` |
| X2. Security incidents | Open a staging security incident, advance status (`investigating` → `resolved`) with summary | `staff_security` | `POST .../security/incidents`, `PATCH .../security/incidents/:id` | `security_incident_created`, `security_incident_updated` |
| X3. Access reviews & support-view oversight | Review an active/historical impersonation session on `/platform/impersonation` (with reason & consent evidence) and complete a staff access review (`OPS-4` unified console) | `staff_security`, `tenant_alpha` | `POST .../reviews/:id/complete` | `access_review.completed` |
| X4. Full cross-store Activity Log (`OPS-1`, `OPS-2`, `T7`) | Open `/platform/audit`; filter by `team=SALES`, `resourceId`, `tenantId=tenant_alpha`, `result`, and local date range (`from`/`to`); verify timestamps display local timezone and events from multiple stores appear | `staff_security`, `tenant_alpha` | Read | *(read)* |
| **Refusals** | 1) Direct load `/platform/coupons`, `/platform/billing`, `/platform/leads`, `/platform/support`, `/platform/access` → **HTTP 403** in place (`T13`). 2) Attempt billing refund or coupon create → **HTTP 403**. 3) Attempt to read `tenant_isolation_other`'s un-mandated learner profile without an active case/review mandate → **HTTP 403**. | `tenant_isolation_other` | Blocked | Refusal recorded (`outcome: "denied"`) |

---

### 3.8 Engineering (`e2e/tests/staging/staff-journeys-engineering.spec.ts`)
- **Lane:** Hermetic nav/route/refusal journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + staging journey.
- **Actor fixtures:** `staff_engineering`, `staff_support` (creates escalation), `tenant_alpha`, `tenant_isolation_other`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: ENGINEERING`) |
| --- | --- | --- | --- | --- |
| E1. Receive & acknowledge Support escalation | Open escalation handed off by `staff_support` (linked to case); post an engineering hand-off note / status update back to Support (`BRIEF` §3.2) | `staff_engineering`, `staff_support`, `tenant_alpha` | `POST .../escalations/:id/notes` | `engineering.escalation_updated` (linked to case ID) |
| E2. Read-only operational surfaces | Open `/platform/system-health`, `/platform/jobs`, `/platform/feature-flags`, `/platform/audit`; verify `Read-only` pill on every console, zero mutating controls, and localized audit timestamps + filters (`T7`) | `staff_engineering` | Read | *(read)* |
| **Refusals** | 1) Direct load `/platform/support`, `/platform/coupons`, `/platform/billing`, `/platform/leads`, `/platform/security`, `/platform/impersonation`, `/platform/access` → **HTTP 403** in place (`T13`). 2) Attempt `POST .../jobs/:id/run-now`, `POST .../security/controls`, or any flag toggle → **HTTP 403** (`missing_permission`). 3) Attempt to read `tenant_isolation_other` unlinked customer/learner records → **HTTP 403**. | `tenant_isolation_other` | Blocked | Refusal recorded (`outcome: "denied"`) |

---

### 3.9 Platform Super Admin (`e2e/tests/staging/staff-journeys-super.spec.ts`)
- **Lane:** Hermetic nav/route journey in `e2e/tests/plane/plane-role-journeys.plane.spec.ts` (landed, `--retries=0`) + staging journey (runs AFTER the 8 team specs in staging CI so it verifies all teams' writes in the unified Activity Log!).
- **Actor fixtures:** `staff_super`, plus the audit outputs of the 8 team journeys above, `tenant_alpha`, `tenant_isolation_other`.

| Step | User Action & Assertion | Fixture Needed | Write Made | Expected Activity Log Entry (`actorRole: PLATFORM_ADMIN`) |
| --- | --- | --- | --- | --- |
| A1. Cross-team Super Home | Sign in as `staff_super`; verify `/platform` renders panels for **all teams**: Support backlog & age, Sales pipeline & pilots, Marketing funnel, Security registers, DevOps incidents, and Finance approvals (`BRIEF` §3.2) | `staff_super` | Read | *(read)* |
| A2. Unified Cross-Store Activity Log (`BRIEF` §3.3, `OPS-1`, `OPS-2`) | Open `/platform/audit`; filter by each team (`SALES`, `MARKETING`, `FINANCE`, `SUPPORT`, `CUSTOMER_CARE`, `DEVOPS`, `SECURITY`, `ENGINEERING`), by person, by action, by `resourceId`, by `tenantId=tenant_alpha`, and by local date range; assert writes from **all six stores** (`admin_audit_log`, `audit_events`, `audit_events_v2`, `enterprise_audit_events`, `staff_audit_ledger`, `district_activity_log`) appear with non-empty actor + role + localized timezone | `staff_super`, outputs of S/M/F/U/C/D/X/E | Read | *(read)* |
| A3. Operator suspension immediate revocation (`OPS-5`, `T10`) | Suspend a disposable test staff account in `/platform/access` (with passkey/security-key step-up + reason); assert that account's existing session cookie is refused by the BFF within the stated bound and redirected to `/login?reason=session_ended` | `staff_super`, disposable staging staff fixture | `POST .../staff/:id/lifecycle` (`suspend`) | `staff.suspended` with reason & step-up receipt |
| A4. Super seat protection (Choice 3) | Attempt to grant `PLATFORM_ADMIN` directly through `/platform/access` UI/API → assert **HTTP 403** refusal (super seats require the offline two-super-admin privileged-seat script; one sealed break-glass account with its own alert) | `staff_super` | Blocked | Refusal recorded (`outcome: "denied"`) |
| **Refusals** | 1) Narrowed-permission `PLATFORM_ADMIN` session (`permissions: []`) opening `/platform/security` → **HTTP 403** in place (`T13`, pinned in `console-denied.test.ts`). 2) Self-approval of own Finance/Config draft → **HTTP 403** (`maker-checker` still binds Super Admin). 3) Cross-tenant read on `tenant_isolation_other` support case writes an explicit audit entry before body leaves (`routes/support.ts:446`). | `tenant_isolation_other` | Blocked / audited | `outcome: "denied"` or cross-tenant `support.ticket.read` |

---

## 4. Contract & Phase 0 Regression Matrix

| Item | Test File | Runs In | Status |
| --- | --- | --- | --- |
| **T1 (MK-1)** Card → wire → Stripe session body & plan-mismatch refusal | `apps/web/src/components/parent/__tests__/t1-discount-checkout.test.tsx` (4 cases incl. explicit + implicit plan mismatch) + `services/billing-svc/tests/t1-checkout-stripe-body.test.ts` (DB-free, captures Stripe `discounts` + 422 plan-mismatch refusal) + `services/billing-svc/tests/discount-lifecycle.test.ts` | Hermetic unit + component CI | **Landed (Phase 0 + follow-up)** |
| **T4 (SJ-5)** Unmocked pilots grid reads `{ pilots }` & Active/Expired tabs | `apps/platform-admin/src/app/platform/pilots/__tests__/pilots-grid-unmocked-t4.test.tsx` + `grid.test.ts` + `services/billing-svc/tests/pilot-status.test.ts` | Hermetic unit CI | **Landed (Phase 0)** |
| **T6 (OPS-9)** Security registers role + BFF read-only enforcement | `services/admin-svc/tests/security-registers-t6.test.ts` + `apps/platform-admin/src/app/api/bff/[svc]/[...path]/__tests__/bff-route-allowlist.test.ts` | Hermetic unit CI | **Landed (Phase 0)** |
| **T7 (OPS-1/2)** Audit filters & local timezone | `apps/platform-admin/src/app/platform/audit/__tests__/audit-t7.test.tsx` | Hermetic unit CI | **Landed (Phase 0)** |
| **T8 (MK-7)** Provisioning code refuses Teacher & Parent, admits Tenant Admin, validates catalogue | `services/billing-svc/tests/t8-t14-hermetic.test.ts` (DB-free) + `services/billing-svc/tests/coupon-hardening.test.ts` (Postgres) | Hermetic + Postgres CI | **Landed (Phase 0)** |
| **T12 (OPS-10, CS-11)** Failed health hides counts; Support tiles never misstate totals | `apps/platform-admin/src/app/platform/system-health/__tests__/t12-honest-counts.test.tsx` | Hermetic unit CI | **Landed (Phase 0)** |
| **T13 (SD-9)** In-place HTTP 403 denied state for every role | `apps/platform-admin/src/lib/auth/__tests__/console-denied.test.ts` + `DeniedState.test.tsx` + `e2e/tests/plane/plane-denied.plane.spec.ts` | Hermetic unit + `platform-admin-browser` CI | **Landed (Phase 0)** |
| **T14 (MK-4)** Coupon create/bulk step-up + idempotency + universal campaign gate + console contract | `services/billing-svc/tests/t8-t14-hermetic.test.ts` (DB-free) + `services/billing-svc/tests/coupon-hardening.test.ts` + `apps/platform-admin/src/app/platform/coupons/__tests__/t14-coupon-console-contract.test.ts` (`it.fails` until console client sends headers) | Hermetic + Postgres CI | **Landed (Phase 0; console client gap pinned)** |
| **OPS-13 (Choice 2)** Cloudflare Access email mismatch refused on sign-in & active sessions | `apps/platform-admin/src/app/api/auth/login/__tests__/ops13-cf-email-binding.test.ts` (live pass vs `cbc73c64`) + `apps/platform-admin/src/lib/auth/__tests__/ops13-session-cf-binding.test.ts` (`it.fails` pinning active-session read check in `session.ts`) | Hermetic unit CI | **Landed (login live; session-read pinned)** |
| **Hermetic 9-role journeys** All 9 adopted role journeys in Chromium (`--retries=0`) | `e2e/tests/plane/plane-role-journeys.plane.spec.ts` | `.github/workflows/platform-admin-browser.yml` (`--retries=0`) | **Landed (D18)** |
| **CS-2** Help-center → admin-svc intake contract | `apps/help-center/src/lib/__tests__/support-intake-contract.test.ts` (`it.fails` until Devin lands intake route) | Hermetic unit CI | **Landed (Phase 0)** |
| **Phase B regressions** | Atomic comment+audit (`CS-17`), paid vs pilot separation (`SJ-7`), suspended operator bound (`OPS-5`), campaign form options (`MK-5`), 44 px button (`SD-7`), table `scope` + logical direction (`SD-15`), parent consent card web + mobile (`CS-8`), DevOps status-page incident post (`Choice 8` / `T11`) | Hermetic unit + UI + Mobile CI | Queued for Phase B |
