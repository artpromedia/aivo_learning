# Red-team review: district, sponsor, parent, assessment, IEP and Virtual Brain journeys

Branch reviewed: `release/completeness` at `da1ead040`. The review was static: no dependencies installed, nothing run against a deployment. Status is judged against production configuration:

- `infra/helm/aivo-service/values-production*.yaml`
- `infra/k8s/base/enterprise/feature-flags-configmap.yaml`
- the web flag overlays

Every P0 below was re-checked in code after the audit tracks reported.

Companion reports on this branch:

- `docs/redteam-adaptive-lesson-generation-2026-11-27.md`
- `docs/redteam-learning-studio-participation-2026-11-27.md`
- `docs/redteam-product-readiness-2026-11-27.md`

## 1. Verdict

None of the seven journeys is complete end to end in production. Most surfaces exist, but the handoffs between them are broken. Five defects stop the product from working for its main customers:

1. **District and sponsored learners get the Free plan.** `loadLearnerPlan` (`packages/entitlement-runtime/src/learner-plan.ts:113-198`) checks a per-learner assignment first. It falls back to the tenant subscription only when the tenant has 0 learners, or exactly 1 learner who is this learner. Otherwise the learner gets Free.
   - The only writer of per-learner assignments is `reconcileLearnerAssignment` (`services/billing-svc/src/lib/learner-assignments.ts`), called from Stripe, Apple and Google webhooks.
   - No district, seat or sponsor code writes one. `enterprise_seat_assignments` has no writer at all.
   - So from the second learner in a district or sponsor tenant, every child gets 60 minutes a week, then a consumer paywall. The same learners get zero teacher, therapist and caregiver seats.
2. **The Virtual Brain built in production ignores the assessments.** The clone job worker builds `BrainCloneRequest(learner_id, tenant_id)` plus an approved-revision pin and nothing else (`services/brain-svc/.../clone_job_worker.py:354`). `clone_brain` reads parent assessment, baseline results, informant assessments and functioning level only from that request (`clone_pipeline.py:624-711`). `functioning_level` defaults to `"STANDARD"` (`schemas.py:53`).
   - Every brain therefore starts from the STANDARD template with empty disability, sensory and IEP profiles.
   - Tutors read this brain (`services/tutor-svc/src/lib/brain.ts:47`).
   - The lesson planner reads the separate adaptive profile, so baseline placement still reaches lessons.
3. **The brain-building animation does not play on the default path.**
   - "Approve this version for learning" in `DiscoveryReview.tsx:398-406` approves in place.
   - The only route to `/onboarding/brain-build` is from the legacy review page (`apps/web/src/app/onboarding/brain-review/page.tsx:137`), which renders only when no discovery report exists.
4. **Production runs on the legacy IEP stack, and it has three stores that do not sync.** `AIVO_FEATURE_IEP_CANONICAL_CUTOVER: "false"` (configmap `:250`) turns off every canonical IEP surface. The legacy pages for SPED leads and school admins already redirect into those canonical pages, so those roles have no working workspace. Parent progress reports read a different store from the one teachers edit. Delivered service minutes are written only by the development seed (`apps/web/src/server/db/seed.ts:239`).
5. **Account deletion requests are never processed.** Only the web app and the Clerk webhook write `account_deletion_requests`; nothing reads them. The erasure fan-out also leaves out these data owners: tutor, homework, problem-session, comms, brain, IEP, mastery, recommendation and recognizer.

**Platform-wide.** With production config as written, ai-svc now refuses to boot (`anthropic_fallback.py:197`, called from `main.py:210`). The fallback is enabled with no tenant list and no owned model binding. The behaviour is correct, but Homework Helper and tutoring stay down until someone injects the tenant list or brings an owned model live. Run Prompt T0 (the interim Anthropic test bridge, in `docs/redteam-adaptive-lesson-generation-2026-11-27.md`) first, so the journeys below can be tested end to end before owned models are live.

## 2. District: platform staff, district admin, school admin, teacher, support staff

| Role / step | Status | Evidence and UX issue |
| --- | --- | --- |
| Platform staff create the tenant | Partial | The only create path is the pilot wizard (`apps/platform-admin/.../provision/ProvisionWizard.tsx`). It has no B2B_SCHOOL tenant and no contract step. The result link points to an `/admin` route the platform-admin host lacks. |
| Seats and entitlements | Broken | Four seat counts disagree (see the list below this table). Learner entitlements fall to Free (section 1). |
| District admin first login | Partial | Setup endpoints `/api/district/setup` and `/settings/complete` (`services/identity-svc/src/routes/district.ts:415`, `:484`) have no web caller. Readiness Center is off. No guided first run covers SSO, rostering, data agreement, seats and staff. |
| Add schools, invite staff | Partial | A school admin or SPED lead can be invited with no school: a bad school id is silently dropped (`district.ts:1280-1292`). Therapists and SPED leads get the teacher invite email (`:1350`). |
| SSO, SCIM, SIS | Partial | Pages exist and SIS sync is on. LTI and Classroom Sync are off. Learners cannot sign in through SAML or OIDC (`sso.ts:56`). |
| Seat allocation to schools | Partial | Advisory only. Nothing enforces per-school allocation. |
| Seat requests | Broken | Stored and emailed (`district.ts:3443`). Nothing approves or denies them. |
| District SPED home | Flag off | `/staff/district` redirects to `/admin/district/sped`, which says "not enabled". |
| School admin invites staff | Partial | Teachers only (`identity-svc/src/routes/school.ts:534-603`). Cannot invite therapists, paraprofessionals or counselors. The therapist directory lists every therapist in the tenant. |
| Classes and rosters → teacher access | Broken handoff | Teacher access to a learner comes only from `learner_access_grants` or `learner_teachers` (`packages/db/src/learner-policy/action-policy.ts:332-373`). School-admin classrooms (`admin_classrooms`, JSON id lists) and SIS-rostered classes write neither. A teacher assigned to a class can therefore miss its learners. |
| Learner provisioning | Partial | The tenant-wide cap is checked without a lock (`users.ts:690-705`). The PIN is set by the parent only, so a learner with no guardian has no sign-in path. |
| Teacher views, assign, monitor, message | Present | Correctly limited to linked learners. Standards-aligned adaptive assignment has no create flow (see the product readiness report). |
| Therapist invite | Partial | District-issued therapist invitations are refused at acceptance (`family-svc/src/routes/access-grants.ts:401`). |
| Therapist caseload | Partial, duplicated | Three surfaces: `/therapist/caseload`, `/staff/caseload`, and `/staff/me/caseload` (flag off). |
| IEP goals, service minutes for providers | Flag off | `/providers/me/services` and `/staff/iep/*` need the cutover. |
| SPED lead, case manager, counselor, paraprofessional | Missing | There is no counselor, paraprofessional or case-manager role (`packages/db/src/schema/enums.ts`). Unknown roles become parent at login (`apps/web/src/lib/auth/identity.ts:36`). SPED leads cannot assign caseloads. |
| Mobile admin | Handoff only | Opens web `/admin` in a browser without the session. |

**The four seat counts:**

- `tenants.seatLimit`, which is the one enforced;
- `seat_pools.total` and `hardCap`, shown but not enforced;
- `settings.subscription.limits`, which fall back to made-up defaults (500 users, 200 learners) when unset (`district.ts:2128-2133`);
- seat requests, which are compared against staff limits instead of learner seats.

`POST /api/district/classrooms` accepts any `teacherId` without checking its role or tenant (`district.ts:2018-2029`).

## 3. Sponsor (foundation or nonprofit)

| Step | Status | Evidence and UX issue |
| --- | --- | --- |
| Sell and provision | Partial | Lead, quote, order and fulfilment exist (`services/admin-svc/src/routes/sales.ts`, `lib/sales/fulfillment.ts`). Sales-created sponsor admins are made `DISTRICT_ADMIN` (`identity-svc/src/routes/internal-sales-tenants.ts:131`). Pilot-created `FOUNDATION_ADMIN`s cannot allocate seats (`billing-svc/src/routes/seats.ts:118-136`). |
| Sponsor dashboard | Partial | Sponsors reuse the district console. It has no sponsor view: no seats bought, assigned, active and dormant; no cost per active learner; no term countdown. |
| Issuing licenses | Partial | No license, voucher or code model. "Issuing" means inviting a parent into the sponsor's tenant, one at a time or by CSV (`identity-svc/src/routes/parents.ts:365`, `:518`). No eligibility check, shareable link or waitlist. |
| Cohorts and facilitators | Broken | Cohorts and facilitator invites exist (`family-svc/src/routes/community-facilitator.ts`). But nothing inserts `sponsor_cohort_learners`, the invite email alias is undefined, and invited facilitators get no account activation. |
| Family redemption | Missing | The family joins the sponsor's tenant. No per-learner assignment is written, so the child gets Free (section 1). |
| Sponsored family invites by the sponsor's tier | Broken | Collaboration seats resolve from per-learner assignments only (`family-svc/src/lib/collaboration-seats.ts:163-221`). With none, the caps are Free's: zero caregivers, therapists and teachers. The sponsored parent is shown consumer upgrades. |
| Add another child | Works | Counts against `tenants.seat_limit`, with no sponsor approval. |
| Sponsorship end | Broken | On a non-family tenant, an expired sponsorship denies every lesson, Free included (`packages/billing-entitlements/src/stored-plan.ts:128-158`). No notice to families. The child's data sits in the sponsor's tenant with no path to the family's own account. |
| Privacy | At risk | A sponsor admin can switch on per-learner drill-down themselves (`PUT /api/district/settings`). `/api/district/learners/:id` then returns IEP records, sensory profile, interventions and parent email (`district.ts:913-975`). iep-svc also grants sponsor roles scope (`iep-svc/src/lib/authz.ts:482`, `:547`). |
| Impact reporting | Partial | Only abandonment outcomes (`engagement-svc/src/routes/cohort-outcomes.ts`). No funder report. |

**Recommended model.** The sponsor is the payer, not the owner of the child's data:

- families keep their own family account;
- the sponsor buys a pool of licenses at a tier;
- each redeemed license writes a per-learner assignment with the sponsor's contract id and tier, including the collaboration caps;
- sponsors see aggregate, suppressed outcomes by default;
- child-level sharing requires each family's consent and shows the family exactly what the sponsor can see;
- at expiry, families get 60-, 30- and 7-day notices, then fall back to Free or a discounted offer, and keep all their data.

## 4. Parent platform

### Dashboard

- **Works:** per-child overview for several children, mastery and progress, upcoming lessons, IEP goal progress (legacy), recommendations awaiting approval, notification settings, and profile editing.
- **Missing:**
  - Parent-started messages: messaging is reply only (`MessagesView.tsx`).
  - Weekly time on task: today's minutes only.
  - Screen-time controls: Focus flags off.
  - Removing a single child.
  - A complete data export: the export uses the web database only.
- **Placement and difficulty decisions:** the enrollment-based approver rule (D3) is not wired. `server.ts:108` does not inject `loadTenantEnrollment`. Approve-with-variation has no UI.

### Cancel subscription (built)

- **Works:**
  - Cancel at period end with an impact preview and no dark patterns.
  - Restore within the stated window.
  - Stripe is updated first, and cancellation fails closed on provider error.
  - App Store and Google Play subscriptions are deep-linked to the store.
- **Gaps:**
  - No Premium-to-Pro downgrade (`LearnerPlanManager.tsx:100-106`).
  - The modal does not say what happens to progress and data, or that the child drops to Free.
  - No focus trap in the modal.
  - Hard-coded English.

### Delete a child's data (partly built)

| Area | Status | Detail |
| --- | --- | --- |
| Account deletion request | Built | Type-to-confirm, 30-day window with self-cancel, audit. |
| Processing | Broken | Nothing processes the request (section 1). |
| Deleting one child | Missing | Parents are told to email privacy@ (`privacy/delete/page.tsx:15-19`). |
| Erasure coverage | Partial | Misses nine data owners, so homework photos and tutor transcripts survive. |
| Model providers, backups, confirmation | Missing | No deletion at model providers, no statement on backup expiry, no confirmation email. |
| Subscriptions | Not cancelled | Deletion does not cancel Stripe, and the page gives no warning that store subscriptions keep renewing. |
| District-owned records | Unexplained | They are correctly kept, but the parent is not told why. |

### Homework Helper

- **Works:**
  - Mobile camera, library and file capture, with a typed fallback.
  - Answer withholding with a tracked reveal.
  - Plan limits enforced, failing closed.
- **Gaps:**
  - **Down in production:** depends on ai-svc booting (section 1).
  - **Parent oversight:** parents see subject, question count, status and "solution viewed" only. They cannot see the problem, the help given, the date or the minutes left, and opening a session sends them through the learner's PIN gate.
  - **Teachers:** they cannot see homework at all.
  - **Fail-open on safety:** when the responsible-AI evaluator is unavailable, replies pass with only the answer-leak guard (`tutor-svc/src/routes/homework.ts:370-378`).
  - **Errors shown as empty:** a service error shows as "no homework".

## 5. Assessments: parent, teacher and discovery baseline

```
Parent questionnaire → learner_assessments + parent_assessments + learners.functioning_level   WORKS
   → profile synthesis (interests, access, informant conflicts)                                 WORKS
   → iep-svc evidence, family-svc, brain adaptation (reads)                                     WORKS
   → Virtual Brain build ──────────────────────────────── X never loaded by the worker          BROKEN
Teacher instrument and staff-proctored baseline                                                  WORKS
Discovery baseline → baseline-finalizer → learner_adaptive_profiles (default approved)
   → delivery_levels applied under policy v1 with no parent consent                             D2 VIOLATED
   → brain_clone_jobs → STANDARD template                                                       BROKEN
   → parent approval (only learners.parent_id) → lessons                                        WORKS for families
D2 placement-consent builder (progression-candidates.ts:711)    no caller                       MISSING
D3 enrollment approver rule                                     not injected                    NOT WIRED
```

**Further gaps:**

- **Learners without a parent are stuck.** Brain approval accepts only the parent in `learners.parent_id` or an admin (`brain.py:680-693`). A district learner with no parent stays `pending_parent_review` and cannot reach lessons. A second guardian or caregiver cannot approve either.
- **No alternative for pre-symbolic learners in K-12.** Only PreK goes to the observational route (`baseline-run.ts:1076`). A PRE_SYMBOLIC K-12 learner is given scored multiple-choice items.
- **Baseline access is thin:**
  - switch access is sent as `keyboard`, with no scanning and no mobile option;
  - read-aloud is not set from the parent's answers;
  - speech placement is unsupported.
- **Placement is certified for English only.** English-language learners' math is measured in English.
- **The parent report and the baseline are never compared.**
- **Placement probes and re-baseline bypass consent.**
- **The item bank is thin.** About 4-7 items sit at each exact grade, and the grade ladder is authored, not field-calibrated.

## 6. IEP platform

The canonical plane (iep-svc, 44 `sped_*` tables) is thorough. It covers objectives, measurement plans, placement and LRE, prior written notice, consents, meetings, transfer and report schedules. But it is off in production, and the legacy stack runs instead.

| Lifecycle step | Production status |
| --- | --- |
| Family uploads an IEP | Partial. Text PDFs only, extracted by regex with no model. Photos and scans need `OCR_SVC_URL`, which no infra file sets. |
| Parent confirms extracted items | Missing. Parents lack `iep:write`, so their upload becomes evidence, not goals or accommodations. |
| Referral, evaluation, eligibility | Missing |
| Drafting and present levels from baseline | Partial (legacy drafter with evidence snapshot) |
| Measurable goals, short-term objectives | Goals are free text. Objectives exist only in canonical (off). |
| Accommodations | Works (legacy) |
| Related services and delivered minutes | Planned minutes only. Delivered minutes have no production writer, so compliance and Medicaid exports read 0%. |
| Placement / LRE, transfer | Canonical only (off) |
| Team, meetings, prior written notice | Partial. Prior written notice is a generated document, not a record. |
| Parent signature | Partial. One typed name covers consent, right to withdraw, and receipt of notice (`ParentIepReview.tsx:202-206`). English only. |
| Versions and amendments | Works (legacy) |
| Annual review and re-evaluation reminders | Partial. Dashboard counts only; no reminder job. |
| Mastery to goal progress | Mastery is matched to goals by subject-name substring (`progressSync`) and banded at a fixed 80/50. |
| Parent progress reports | Read a different store from the one teachers edit (`family-svc/src/lib/parent-iep-reports.ts:232-239`) |

**Where each surface runs:**

- **Legacy:** `/learners/:id/iep`, `/parent/learners/:id/iep` and `/teacher/iep`.
- **"Not enabled":** `/staff/iep/:id`, `/family/:id/iep`, `/admin/school/:id/sped`, `/admin/district/sped` and mobile.
- **Mixed:** the same parent sees the legacy IEP on web and "not enabled" on mobile.

**Access.** Legacy role-based access lets any rostered teacher or therapist write, and school and district admins do everything. That includes activating the legal record.

## 7. Virtual Brain ("brain clone")

| What | Status | Evidence |
| --- | --- | --- |
| Animation after the assessments | Not shown on the default path | Section 1. It is reachable only as a replay from the parent's brain-profile page. |
| What the animation shows | Partly real | Fixed seven-stage storyboard on a 3.4 s timer (`BrainCloneWatch.tsx:249-254`). The cards use the child's strengths, comfort levels, supports, sensory needs, motivators and tutor persona. The brain's look is a hash of the learner id, not the child's data. |
| Live build progress, failure and stall states | Unreachable | Readiness maps only approval states (`readiness.ts:39-50`). A failed build reads as "ready to build". |
| Parent correction | Misleading | The "Adjust details" note is stored and never read, so the "AIVO will re-review" toast is untrue. Chips the parent removes are approved before the removal is applied. |
| Accessibility | Good on web | Reduced motion, pause, skip, replay, read-as-text and live narration work. Defects: nested `<main>` landmarks and hard-coded English. |
| Mobile | Partial | No Build button when ready, no Adjust option, not wired into onboarding. |
| What "clone" creates | A profile row | `brain_states`: one of five functioning-level templates with overrides. It is not a per-learner model or adapter (per-student LoRA is retired), and not a per-learner tenant. |
| Isolation | Partial | No row-level security policy on `brain_states` in any migration. Tenant checks are app-level only. Three code paths write the table. |
| Inputs | Broken | Section 1: the production build ignores the assessments. |

**Honesty.** The product promise of "a unique tenant that teaches them" is not accurate. Each child gets a governed learning profile read by shared tutors and shared models. The approved public term is "Virtual Brain" (`packages/public-terminology`), and the UI disclosure ("an Aivo learning profile, not a medical or neurological model") is honest. Three strings are not:

- `en.json` ~12887: "Each learner clone is tenant-isolated";
- ~3178: "rebuilds the model … The clone returns to review";
- ~2255: "Pre-Clone Review".

**Recommended framing:** "AIVO builds your child's Virtual Brain, a private learning profile that every tutor reads and that keeps learning with them." Make it true: real inputs, row-level security, one writer.

## 8. Fix prompts

Each prompt stands alone and can be pasted into a fresh coding-agent session on this repository. Prerequisite: Prompt T0 (the interim Anthropic test bridge) from `docs/redteam-adaptive-lesson-generation-2026-11-27.md`. Run the e2e checks in J1-J5 on a bridge tenant in staging until the owned models are live.

### Prompt J1: enterprise and sponsor entitlements, seats and licenses

```
You are working in the AIVO monorepo on branch release/completeness. Goal: every learner covered by
a district or sponsor contract gets the plan and collaboration caps the contract bought, through
one seat model, and sponsors can issue licenses to families who keep their own data.

Facts established (verify first):
- packages/entitlement-runtime/src/learner-plan.ts ~113-198 (loadLearnerPlan): per-learner
  assignment first; tenant subscription only if the tenant has 0 learners or exactly this 1;
  else Free. billing-svc learner-assignments.ts ~431-445 mirrors it.
- The only writer of learner_plan_assignments is reconcileLearnerAssignment
  (services/billing-svc/src/lib/learner-assignments.ts), called from the Stripe, Apple and Google
  webhooks. enterprise_seat_assignments (packages/db/src/schema/learner-billing.ts ~404) has no
  writer.
- family-svc/src/lib/collaboration-seats.ts ~163-221 resolves care-team caps from assignments
  only (Free = 0).
- Four seat counts disagree: tenants.seatLimit (enforced, identity-svc users.ts ~690-705, no
  lock), seat_pools (not enforced), settings.subscription.limits (made-up defaults,
  district.ts ~2128-2133), and seat requests (compared against staff limits; no approval route).
- Sales-provisioned sponsor admins become DISTRICT_ADMIN (internal-sales-tenants.ts ~131).
  Pilot FOUNDATION_ADMINs cannot allocate seats (billing-svc seats.ts ~118-136).
- stored-plan.ts ~128-158: an expired sponsorship on a non-family tenant denies everything,
  including Free.
- Sponsor admins can self-enable perLearnerDrilldown and read IEP and sensory data
  (identity-svc district.ts ~913-975; iep-svc authz.ts ~482, ~547).

Do:
1. One seat model: a seat pool per contract (district, school or sponsor), with tier, term and
   collaboration caps. Assigning a learner to the pool writes a per-learner assignment with
   enterpriseContractId and the tier, in a transaction with a row lock on the pool. Retire
   tenants.seatLimit and settings limits as sources of truth. Keep them derived for display only.
   Add the seat-request approve/deny flow.
2. loadLearnerPlan, billing-svc and collaboration-seats resolve contract learners from that
   assignment. Rostering (SIS, CSV, district provisioning) and sponsor redemption must create
   it. Add a test: a district with 300 learners gives every learner the contract plan and caps.
3. Sponsor licenses: vouchers (single-use codes and links, optional eligibility attestation, and
   waitlist). Redemption keeps or creates the family's own family-type account and writes the
   per-learner assignment with the sponsor as payer. Seats can be revoked and reassigned. Sponsor
   roles (FOUNDATION_ADMIN, NONPROFIT_ADMIN) are created by sales provisioning and can allocate
   their own pool.
4. Sponsor privacy: aggregate-only by default with small-cell suppression. Child-level sharing only
   with per-family consent, shown to the family as "what your sponsor sees", and logged. Remove
   the self-enable of perLearnerDrilldown for sponsor tenants, and drop sponsor roles from iep-svc
   scope.
5. Sponsorship end: 60/30/7-day notices to sponsor and families, a grace period, then floor to
   Free (or a configured discounted offer) for every tenant type. Data stays with the family.
6. Sponsor dashboard: seats bought, assigned, active and dormant; cost per active learner; term
   countdown; renewal request; funder impact report (minutes, mastery growth, attendance by
   cohort, suppressed, exportable). Fix cohort learner enrolment and facilitator activation, or
   remove facilitators until they work.
7. Copy: sponsored parents see the sponsor's name and the sponsor's tier limits, never consumer
   upgrade prompts.

Done when a sponsored family and a district class of 30 learners each get the contract plan and
caps in staging, and a sponsor sees aggregates only.
```

### Prompt J2: district roles, rosters and first run

```
You are working in the AIVO monorepo on branch release/completeness. Goal: a district can set up,
invite every role it needs, roster classes, and have the right people see the right learners.

Facts established (verify first):
- Teacher access comes only from learner_access_grants or learner_teachers
  (packages/db/src/learner-policy/action-policy.ts ~332-373). School-admin classrooms
  (admin_classrooms JSON ids; admin-svc routes/classrooms.ts ~554) and SIS-rostered classes do not
  write either.
- identity-svc district.ts: setup endpoints (~415, ~484) have no web caller. A bad school id is
  silently dropped on invite (~1280-1292). Therapists and SPED leads get the teacher email (~1350).
  POST /api/district/classrooms accepts any teacherId (~2018-2029).
- school.ts ~534-603: school admins can invite teachers only.
- No counselor, paraprofessional or case-manager role (packages/db/src/schema/enums.ts). Unknown
  roles become parent at login (apps/web/src/lib/auth/identity.ts ~36). SPED leads cannot assign
  caseloads (family-svc access-grants.ts ~1572). District therapist invitations are refused at
  accept (~401).
- Three caseload surfaces and two district homes. Learners without a guardian have no sign-in
  path.

Do:
1. Class rosters are the source of teacher access. Every roster write (school admin, district,
   SIS/OneRoster sync) creates and removes learner_teachers links in the same transaction, with
   source recorded. Validate teacherId role and tenant. Add a test: a teacher assigned to a
   rostered class sees exactly its learners.
2. Add the roles COUNSELOR, PARAPROFESSIONAL and CASE_MANAGER, with scoped capabilities in
   packages/security. Unknown roles fail closed with an explanation, never become parent. SPED
   leads assign caseloads. Case managers and providers see only their caseload.
3. Invites: per-role templates and landing pages. School admins can invite all school staff
   roles. Reject invites whose school id is invalid. District-issued therapist invitations are
   accepted.
4. One caseload surface and one district home. Redirect the others.
5. First-run checklist for district admins (SSO, rostering, data agreement, seats, schools,
   staff, learner credentials), wired to the existing setup endpoints and the web proxy.
6. Learner credentials without a parent: teacher-issued badges/QR, and SSO via J-series or PR2
   from docs/redteam-product-readiness-2026-11-27.md.
7. e2e: a district admin sets up, a school admin rosters a class, the teacher sees the class, a
   speech therapist sees only their caseload, and a counselor role works.
```

### Prompt J3: parent platform, deletion and Homework Helper

```
You are working in the AIVO monorepo on branch release/completeness. Goal: parents can see, steer,
cancel and delete with confidence, and Homework Helper is visible and safe.

Facts established (verify first):
- Nothing reads account_deletion_requests (written by
  apps/web/src/server/services/compliance/accountDeletion.ts and identity-svc clerk-webhooks.ts).
  data-governance-svc orchestrator/subscribers.ts ~58-146 omits tutor-svc, homework-svc,
  problem-session-svc, comms-svc, brain-svc, iep-svc, mastery-svc, recommendation-svc and
  math-recognizer-svc. Per-child deletion tells parents to email privacy@
  (privacy/delete/page.tsx ~15-19). Deletion does not cancel subscriptions.
- MessagesView.tsx is reply-only. There is no Premium->Pro downgrade
  (LearnerPlanManager.tsx ~100-106). The cancel modal has no focus trap and no data statement.
- Parent homework view (parent/learners/[id]/homework/page.tsx) shows counts and status only.
  Errors render as an empty list (lib/api/index.ts ~1134). No teacher homework surface.
  tutor-svc routes/homework.ts ~370-378 passes replies when the responsible-AI evaluator is
  unavailable.
- D3 approver rule not injected (recommendation-svc server.ts ~108). Approve-with-variation has
  no UI.

Do:
1. Deletion worker: consume account_deletion_requests through data-governance-svc after the
   30-day window. Fan out to every data owner (add the missing services, including object storage
   for homework photos and transcripts). Honour legal holds. Request deletion from model
   providers where their terms allow. Send a confirmation email. Show status to the parent.
   Alert when the SLA is near.
2. Per-child deletion in product: verification, grace period and status. Explain that school
   records stay with the school for district-owned learners. On account or child deletion,
   cancel Stripe and tell the parent how to cancel store subscriptions.
3. Cancel and downgrade: add downgrade, state what happens to data and access, fix modal focus,
   and translate billing copy.
4. Parent-started messages to the care team, with role-scoped recipients.
5. Homework oversight: parents see date, the problem (image or text), the hints and help given,
   whether a solution was revealed, and minutes left, without the learner PIN gate. Teachers see
   homework for their linked learners when the family allows it. Show service errors as errors.
6. Fail closed in homework chat when the responsible-AI evaluator is unavailable: give a safe
   holding reply and alert.
7. Wire D3: inject loadTenantEnrollment in recommendation-svc. Add approve / approve-with-variation
   / decline UI with context on web and mobile.

Done when a staging deletion removes the child from every service and object store with a
recorded receipt, and a parent can review a homework session end to end.
```

### Prompt J4: assessments and the Virtual Brain

```
You are working in the AIVO monorepo on branch release/completeness. Goal: the parent assessment,
teacher input and discovery baseline all shape the learner's Virtual Brain and placement, with
consent, and the brain-building visualisation shows the child's real data on the default path.

Facts established (verify first):
- services/brain-svc .../clone_job_worker.py ~354 builds BrainCloneRequest(learner_id, tenant_id)
  and an approved-revision pin only. clone_pipeline.py ~624-711 reads parent_assessment_data,
  discovery_results, informant_assessments and functioning_level only from the request.
  schemas.py ~53 defaults functioning_level to STANDARD. discovery_results come only from the
  retired assessment_attempts table.
- assessment-svc baseline-finalizer.ts ~904-956 applies policy v1 delivery levels with no parent
  consent. buildPlacementV2ConsentCandidates (recommendation-svc progression-candidates.ts ~711)
  has no caller. AIVO_DELIVERY_POLICY is unset.
- Brain approval only by learners.parent_id or admin (brain.py ~680-693).
- PRE_SYMBOLIC K-12 learners get scored MCQ (baseline-run.ts ~1076). Switch is aliased to
  keyboard. Read-aloud is not seeded from the access profile.
- DiscoveryReview.tsx ~398-406 approves without going to /onboarding/brain-build. Live, failed and
  stalled states are unreachable (readiness.ts ~39-50). The "Adjust details" note is never read.
  Legacy chip removals are approved before they are applied. The brain visual is a hash of
  learnerId (brain-visual.ts ~66-69), while brain-svc computes visual_identity. Provenance tags
  in adapt.ts ~70, ~106 are not real.
- brain_states has no row-level security policy. Three writers: brain-svc clone_brain, web
  createBrainClone, and SQL approve_discovery_brain.

Do:
1. The worker loads the full evidence for the pinned revision: parent assessment,
   learners.functioning_level, the baseline θ and per-subject results from the current baseline
   tables, informant and teacher assessments, the approved IEP accommodations, and the sensory
   profile. Pass them to clone_brain. Test: a NON_VERBAL learner with an IEP yields a NON_VERBAL
   brain with those supports.
2. One writer: brain-svc owns brain_states. Web and SQL paths call it. Add a FORCE row-level
   security migration and run every access in tenant context.
3. Placement consent (D2): finalize stores the v1 and v2 projections and creates a placement
   recommendation instead of applying it silently. Placement probes go through the same consent.
   Only a parent can approve a placement change, in every enrollment type (D2; owner decision
   confirmed 2026-11-27). Do not apply the D3 difficulty-change rule to placement. A learner
   with no parent on record keeps their current placement, and district staff see "parent
   consent needed" with a way to invite the parent. Brain approval is separate: a learner
   without a parent is brain-approvable by their district approver (S11).
4. Compare the parent report with the baseline result, and show any disagreement to the approver.
5. Baseline access: an observational route for PRE_SYMBOLIC learners at every grade; real switch
   scanning on web and mobile; read-aloud seeded from the access profile.
6. Visualisation on the default path: after discovery approval, show the build with live states
   from brain-svc job events (queued, gathering, building, review, approved, failed, stalled). Use
   brain-svc visual_identity for the brain's look. Use real provenance per card. Make "Adjust
   details" open a real amendment that brain-svc applies before approval. Apply chip removals
   before approval. Translate all strings, fix the nested main landmark, and add the Build and
   Adjust actions on mobile.
7. Copy: remove "tenant-isolated clone", "rebuilds the model" and "Pre-Clone Review". Use
   "Virtual Brain" consistently.

Done when the persona from WS8 sees their real supports and strengths in the visualisation on
web and mobile, and the resulting brain carries them.
```

### Prompt J5: IEP platform cutover

```
You are working in the AIVO monorepo on branch release/completeness. Goal: one IEP system of
record, used by every surface and role, covering the IEP lifecycle schools need.

Facts established (verify first):
- AIVO_FEATURE_IEP_CANONICAL_CUTOVER=false (infra/k8s/base/enterprise/feature-flags-configmap.yaml
  :250). The canonical plane is iep-svc + packages/db/drizzle/0218_canonical_sped_iep.sql. Three
  stores have live writers: the web Living IEP database (infra/k8s/web/base/web-learner.yaml
  ~86-99), @aivo/db iep_* tables (assessment-svc iep-authoring.ts ~696, iep-updates.ts ~880;
  family-svc therapist.ts ~1337), and canonical sped_*.
- Legacy SPED pages 308-redirect to canonical pages that say "not enabled", so SPED leads and
  school admins have no workspace.
- family-svc parent-iep-reports.ts ~232-239 reads store #2. Teachers edit store #1.
- Delivered service minutes are written only by apps/web/src/server/db/seed.ts:239.
- progressSync matches mastery to goals by subject-name substring and bands at 80/50.
- Imports set reviewDate to now+30 days and store "30 min daily" as 30/week
  (apps/web/.../iep/ingestion.ts ~71-87). Photos need OCR_SVC_URL (unset). Parents cannot finalize
  their own upload.
- ParentIepReview.tsx ~202-206 bundles consent, withdrawal rights and notice receipt in one
  signature, English only. Legacy rbac.ts gives teachers and therapists iep:write and admins
  everything.

Do:
1. Until cutover: stop retiring legacy pages before canonical is on. Restore working SPED-lead
   and school-admin pages, or enable canonical for those tenants.
2. Cutover plan: backfill canonical from store #1 and store #2 with reconciliation reports per
   learner. Run dual-read comparison in staging. Make every surface, including mobile and family-svc
   reports, read canonical. Make legacy writers read-only, then remove them. Per-tenant flag with
   rollback.
3. Service delivery logging for providers: sessions, minutes, missed and make-up sessions, with
   reasons. Feed compliance and Medicaid exports from it.
4. Goal progress from goal-specific data (trials, probes, rubric scores) linked to lessons by goal
   id, graphed against baseline and target. Mastery may inform but never auto-set goal status.
5. Imports: take dates and service frequency from the document, flag low-confidence fields for
   review, and add OCR for photos (owned or approved provider). Parents can confirm their upload
   into a draft the school can adopt.
6. Separate consent, rights and notice receipt into distinct acknowledgements. Structured prior
   written notice records. Translate parent IEP surfaces (Spanish first). Interpreter flag on
   meetings.
7. Compliance calendar with reminders: annual review, re-evaluation, progress-report dates and
   meeting notice lead times. Add referral, consent to evaluate, evaluation timeline and
   eligibility records.
8. Access: canonical per-action authorization everywhere. Only the case manager and authorized
   roles can activate the legal record.

Done when a staging district completes: draft, meeting, parent consent, activation, service
logging, a progress report the parent receives, and an amendment, all on one store, on web and
mobile.
```
