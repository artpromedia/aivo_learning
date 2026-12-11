# Red-team review: staging journey evidence, 2026-12-11

Scope: the `journey-evidence` job of Deploy - Staging (fixture lane `staging-fixture-chromium`, Clerk lanes `staging-clerk-exchange-chromium` and `staging-clerk-chromium`), plus two product questions raised for launch: dropping Clerk for the legacy identity service, and turning Focus off on web and mobile.

Everything below was checked against this repository at `89efd6fb`. Nothing was run against staging and no staging service logs were available. Where a statement is an inference rather than something read in code, it says so.

## Verdict

This build is not certifiable, and neither of the two proposed shortcuts would change that. Dropping Clerk would not fix any of the four root causes, and turning Focus off would not fix any of them either. Two of the causes are test defects, one is a fixture gap, and one is a real product defect in lesson generation that affects learners whether or not Focus exists.

| Failing journey | What the log shows | Root cause | Class | Prompt |
|---|---|---|---|---|
| Focus strict mode (1 failed, 4 skipped behind it) | 503 `schema_invalid`, then 503 `lesson_gate_failed objective_drift role=target`, `contract:decimals / lesson:fractions` | The served-lesson gate reads skill 4.NF.C.5 "Tenths meet hundredths" as decimals only, so a correct fractions lesson for that skill is refused. The fixture also counts reserve rows the journey cannot claim. | Product defect (learning-svc) + fixture honesty | P1, P2 |
| Collaboration invite accept (2 tests x 2 attempts) | No POST `/api/auth/clerk/session` within 200 s; page shows "We couldn't reach the invitation service" | The recipient's existing account is never linked to its Clerk user, so accept-invite returns 409 (inferred `identity_review`). The helper only waits for a session exchange that cannot start. | Fixture gap + helper + misleading UX | P3 |
| J10 district staff step-up | "nothing happened at start within 30 s", 6.8 min per attempt | Commit `612c68d3` (12-09) changed the step-up heading to "Set up your authenticator" on the enrolment step. The helper finds the form by the heading "Confirm it's you", so every locator went blank. Diagnostics then waited until the test timeout. | Test defect | P4 |
| Exchange lane, 18 skipped | "OK (PARTIAL - operator waiver) ... skipped on missing credentials" | These are `test.fixme` deferred rows, by design. No waiver was in effect (this run took the full-certification branch). The message is wrong. | Evidence labelling | P6 |

## Decision 1: drop Clerk and use the legacy identity service?

My recommendation is no. Clerk is not what failed: 20 of 21 adult journeys passed, J10 failed on a test locator, and the invite failure is a fixture that never links its Clerk user. Removing Clerk now would trade a test fix for a migration with user lockouts and security regressions.

What dropping Clerk would cost, from the code:

- **Clerk-only users get locked out.** Production has run `AUTH_PROVIDER: "dual"` with parent signup on since 2026-08-17 (`infra/helm/aivo-service/values-production.yaml:116-158`). Parents created through Clerk signup and adults created by Clerk invitation acceptance have no legacy password hash (`services/identity-svc/src/services/clerk-account-resolution.ts:824-835`). `clerk-migrate.ts` only moves legacy to Clerk; nothing moves users back. Their only route back would be a password-reset email. The repository cannot say how many such users exist.
- **New family signup stops, or D1 is reversed.** Account entry v2 returns 410 `use_family_signup` from legacy `/api/auth/register` (`services/identity-svc/src/routes/auth.ts:1019`) and `clerk_required` for new Google users (`auth.ts:1795`). Legacy with v2 on means no new families. Legacy with v2 off undoes the hardened account-entry decision.
- **Mobile needs a new store build.** The production EAS profile bakes in `AUTH_PROVIDER=dual`, the live Clerk key and v2 (`apps/mobile/eas.json`), v2 is part of the runtime fingerprint, and the OTA workflow refuses a bundle without a Clerk key. An over-the-air update cannot remove Clerk.
- **Security regressions.** Legacy invitation acceptance needs only the link token and a new password (`auth.ts:3101-3110`), so anyone holding a forwarded link can claim the account. Under v2 the invited address must be verified. Legacy has no bot protection (CAPTCHA lives in the Clerk components), and legacy registration accepts admin and teacher roles, which `SECURITY_MODEL.md` already flags as unverified (X2). Legacy does keep breached-password checks and per-IP and per-account rate limits.
- **It would not make the gate green.** The 21 Clerk journeys and 4 v2 invitation journeys are enumerated as required in `e2e/fixtures/staging-journeys.expected.json`. Retiring them is the gate relaxation the workflow tells you not to make.
- **The rollback runbook is stale.** `docs/auth/clerk-rollback-runbook.md` says "hashes were retained" (line 81) and does not mention account entry v2. It holds for migrated adults, not for Clerk-only ones. Keep it as the incident path, but update it (P7).

The Clerk risks that actually matter for launch are operational, not the test results. Staging runs on a Clerk development instance, so it never rehearses the production domain, OAuth credentials or bot protection. The repository cannot confirm that `clerk.aivolearning.com` has its DNS records in place (`deploy-production.yml:733-736` and gap G-102 say it did not at the time). P7 covers this.

## Decision 2: turn Focus off on web and mobile and ship it later?

Focus is already off in the production configuration on both surfaces. Turning it off does not fix the failing journeys, because they failed before Focus did anything.

**Mobile is already excluded.** The preview and production EAS profiles pin `EXPO_PUBLIC_FOCUS_ENABLED="false"`, the native module is not autolinked, the iOS Family Controls stack and the Android lesson lock are added only by the `production-focus-future` profile, and `scripts/ci/check-release-scope.mjs` enforces all of it, including store metadata. Shipping Focus later on mobile means a store build from `production-focus-future`. It cannot go out as an OTA update, and it still waits on Apple's Family Controls distribution entitlement (`granted:false` in `docs/release/focus-external-requirements.json`) and physical device certification.

**Web production is already off in config.** `AIVO_FEATURE_FOCUS_SESSIONS` is `"false"` in `infra/k8s/web/base/feature-flags-configmap.yaml:78`, `"true"` only in the staging overlay, and `scripts/ci/__tests__/staging-focus-flag-lockstep.test.mjs` fails CI if production turns it on. Per-tenant overrides can still turn it on for one tenant; `AIVO_KILL_FOCUS` beats those. The live deployed state and tenant overrides need a read-back, which the repository cannot do.

**Turning Focus off in staging, or removing its journeys, would hide a real defect.** The Focus spec is the only staging web journey that opens a lesson. The 503 it hit comes from learning-svc and applies to any learner whose Nova target is 4.NF.C.5 (inferred from the gate code and the skill graph; the Maestro `learner-lesson-*` flows use the same learner and tutor). Removing the Focus journeys removes the only canary for a core learning failure. It would also lower the fixture lane below its floor of 20, which the gate treats as relaxation.

**Web surfaces still advertise Focus.** These need gating before a Focus-off launch (P5):

- the shared nav registry lists `/parent/focus` for parents (`packages/nav-registry/src/registry.ts:205`), and the investigation found no flag check on the web side;
- `FocusAddonCard` on billing surfaces may show a price and purchase action that the server then refuses (verify in P5);
- `/parent/focus` renders whatever the flag says. Keep it reachable, because notifications and Stripe return URLs point there, but show a paused state with the release controls intact.

**The production certificate blocks launch on Focus regardless of the flag.** `focus.candidate-certification` is `waivable: false` in `docs/release/production-certificate-requirements.json`, and the launch-ledger producer always writes `inclusive: true` (`scripts/release/produce-launch-ledger-block.mjs:327`). `check-evidence-launch.mjs` already understands `inclusive: false`, but nothing produces it, and the certificate has no scope exemption. Until the scope decision is approved and wired, production sign-off demands physical Focus evidence that cannot exist yet. `docs/focus/rollout.md:42-49` says a narrower scope needs product, legal and accessibility approval. This is a governance task, not a flag.

So: yes, launch with Focus off in production (it already is), close the web leaks, and record the scope decision. Do not turn Focus off in staging and do not retire its journeys.

## Other findings

- **The previous Focus lead predicted this outcome.** `docs/agent-handoff/aivo-focus-2026-12-10/lead-status.md:55` says a refusal ending `role=target` means the run 1286 reading was wrong and the open L-1 items are the fix. This run ends `role=target`.
- **The drift vocabulary has a hole.** In `services/learning-svc/src/services/objective-alignment-gate.ts:55-70`, "hundredths" is a strong decimals marker, while "tenths" counts as fractions only after a number word ("three tenths"). "Tenths meet hundredths" therefore classifies as decimals only, while the skill's own evidence statements ("Rewrites a fraction with denominator 10 ...", `packages/skill-graphs/src/seeds/k12w1-math-k-8.ts:1647-1660`) classify as fractions. Other skills may have the same title-versus-evidence split; P1 asks for a sweep.
- **`schema_invalid` is unexplained.** The 503 body does not name the failing stage (shape, activity realisation or zod schema). The answer is in learning-svc log events `lesson_gen.schema_invalid` for correlation ids `ac2ccaf589f7bc164384e24e86a132bb` and `492dc8caa927ad98102ae9f6a7a971be`. Recent suspects are `612c68d3` (activity planner and realizer) and `e0e8c83e` (ai-svc activity-slot checks). It recovered on the retry, so it looks intermittent, but a lesson that fails validation one time in two is still a learner-facing outage.
- **The invite UX lies about a permanent refusal.** `apps/web/src/components/auth/clerk/AccessInvitation.tsx:202` shows "We couldn't reach the invitation service. Try again in a moment." for any unexpected status, including a 409 that will fail identically on every retry.
- **The collaboration-invite sign-in driver does not arm the Clerk testing token.** Every other Clerk driver in `e2e/utils/clerk-journey.ts` does. This is a latent Turnstile wedge.
- **Time budget.** Four collaboration attempts at 3.8 min and two J10 attempts at 6.8 min spent about 29 minutes waiting on outcomes that were visible within seconds. The job limit is 50 minutes, and the fixture converge can wait up to 20 minutes on a lease. Fail-fast helpers (P3, P4) matter for whether the next run finishes at all.
- **Deferred exchange rows are proven only hermetically.** The 18 `test.fixme` rows rely on vitest suites and the isolated fault harness, which runs only when `STAGING_EXCHANGE_FAULT_ISOLATED=1`. Worth enabling for the launch candidate; not a blocker.

## Fix prompts

Run P4 and P6 first: they are small and test-only. P3 next. P1 and P2 together. P5 can run in parallel. P7 is for whoever holds the Clerk dashboard and staging access.

Every prompt carries the same ground rule: do not relax `scripts/ci/assert-journeys-ran.mjs`, `e2e/fixtures/staging-journeys.expected.json` floors, the served-lesson gate, or any certification marker to get green.

### P1. learning-svc: stop refusing correct lessons for 4.NF.C.5 (objective drift, role=target)

```text
Repository: aivo_learning. Service: services/learning-svc (plus services/ai-svc only if noted).

Evidence. Deploy - Staging journey-evidence, fixture lane, focus-browser-strict-lock.spec.ts openFreshLesson:
  attempt 1: 503 code=lesson_generation_unavailable reason=schema_invalid (correlation ac2ccaf589f7bc164384e24e86a132bb)
  retry:     503 code=lesson_gate_failed failedGates=objective_drift verdict=none(not_invoked)
             driftFamilies=contract:decimals/lesson:fractions role=target (correlation 492dc8caa927ad98102ae9f6a7a971be)
The previous lead wrote that role=target means the open L-1 items are the fix
(docs/agent-handoff/aivo-focus-2026-12-10/lead-status.md:28,55; LEAD-INTEGRATION.md L-1).

Diagnosis to confirm first (read, then reproduce in a unit test):
- Skill ccss-math.4.NF.C.5 (packages/skill-graphs/src/seeds/k12w1-math-k-8.ts:1647-1660) has title "Tenths meet hundredths",
  description "I can rename tenths as hundredths so I can add tenths and hundredths together", and evidence statements that
  are about fractions with denominator 10 and 100.
- services/learning-svc/src/services/objective-alignment-gate.ts:55-70: "hundredths" is a strong decimals marker; bare
  "tenths" matches no fractions marker. With no class bound, the role=target contract text is the skill title
  (packages/pedagogy/src/adaptive/curriculum-target.ts ~341; services/learning-svc/src/services/served-lesson-gate.ts ~857-942).
  So the contract reads decimals-only and a correct fractions lesson is refused.
- The generation-time check only uses the bound objective when usesContractTopic holds
  (services/learning-svc/src/services/lesson-script-generator.ts ~693-699; lesson-generation-topic.ts:9-19), so drifting
  scripts are stored and only refused at serve time. Reserve fills go through the same serve gate, so the current
  objective never gets stocked.

Task:
1. Contract side: derive the contract's concept families from the skill's own curriculum texts (title, description,
   standard description, evidence statements), not the title alone, through ONE shared function used by both
   servedObjectiveContextOf (served-lesson-gate.ts) and the generation-topic path, including the graphSkillIds match the
   gate uses. For 4.NF.C.5 this must yield {fractions, decimals}.
2. Generation side: run objectiveDriftOf against the same served text in the generation-time gate for every validated
   target, not only when usesContractTopic holds, so a drifting script fails before it is stored and the reserve can stock.
3. Sweep: write a script or test that runs every skill in the seeded math graphs (at least everything reachable from the
   staging fixture syllabus in scripts/ops/staging-fixture-controller-core.mts ~1643, 1898-1908 and the g3-5 Nova graph)
   through the family classifier using title only vs title+description+evidence, and list every skill where they disagree.
   Fix the classifier or the data for each, and pin them in a table test.
4. Do NOT change services/ai-svc prompt_builder.py target-role wording unless you also bump LESSON_PROMPT_VERSION, and a
   bump is an owner decision (it invalidates cached cells and the sealed scorecard; see lead-status.md "Prompt version").
   If you think the prompt change is needed, write it up as a proposal instead of committing it.

Constraints:
- Never relax objectiveDriftOf into a check that cannot fail. Never skip the gate for a fixture learner.
- A real drift must still be refused: fractions contract with a geometry lesson, decimals contract with a whole-number
  lesson. Add these as tests.
- Add a corpus of legitimate rewordings for 4.NF.C.5 and neighbours (4.NF.C.6, 4.NF.C.7, 4.NF.B.3b) that must pass.

Separately, for schema_invalid: the 503 body does not name the failing stage. Add the stage (shape | activity | schema)
and the first zod/realizer problem path to the refusal envelope as an enum plus a path, with no lesson content and no
learner data, so the next CI log says which stage failed. Check recent changes in 612c68d3 (activity planner/realizer) and
e0e8c83e (ai-svc activity-slot checks) for a mismatch between what ai-svc emits and what parseGeneratedTemplate
(lesson-script-generator.ts ~763-796, ~1113-1123) accepts.

Done when: learning-svc tests pass, typecheck is clean, the new table, sweep and drift tests fail on the base commit and
pass on yours, and the PR description lists every skill the sweep flagged.
```

### P2. Fixture honesty: `lesson.servable` must count only lessons the journey can claim

```text
Repository: aivo_learning. Files: services/learning-svc/src/routes/test-helpers.ts (POST /api/__test__/lesson-reserve-depth),
services/learning-svc/src/services/lesson-reserve.ts, scripts/ops/staging-fixture-controller-core.mts (~1395, 1545,
4983-5060), scripts/ops/staging-fixture-controller.md.

Problem: the converge marked lesson.servable verified, then the Focus journey got a 503 because no reserve row matched.
The depth read counts every ready row for the learner and tutor. A claim requires an exact match on objectiveId, grade
target, profile revision, learner-context digest, prompt/model/safety versions and groundingKey
(lesson-reserve.ts ~909-926). A fill stocks up to 3 rows for the current objective and 2 for the next, and the next-objective
fill runs even after the current one is refused twice. So LESSON_SERVABLE_FLOOR = 2 can be met entirely by next-objective
rows while the current objective has none.

Task:
1. Make the depth read return claimable rows for the learner's CURRENT plan: same objectiveId and the same match key the
   shell claim uses (reuse the claim's predicate; do not restate it). Return both counts, e.g. {claimable, readyTotal},
   so diagnostics stay useful.
2. The controller's lesson.servable alias must compare the floor against claimable, and on failure name the last refusal
   code from the fill (for example lesson_gate_failed objective_drift) in its diagnostics.
3. Update the controller doc and the fixture schema files that describe the alias.
4. Tests: a case with 2 next-objective rows and 0 current-objective rows must report not servable.

Constraints: the test route stays behind its existing fixture auth. Do not lower LESSON_SERVABLE_FLOOR. Do not let the
alias write reserve rows directly; it must go through the existing fill request and the served-lesson gate.

Done when: unit tests for the route and the controller pass, and a converge against a learner whose current objective
cannot be stocked fails at converge with the refusal named, instead of passing and failing later in the journey.
```

### P3. Collaboration invitation acceptance: link the fixture recipient, fail fast, and stop showing "try again" for a permanent 409

```text
Repository: aivo_learning.

Evidence. invitation-collaboration-acceptance.spec.ts tests at ~266 and ~323 fail with
"no terminal POST /api/auth/clerk/session response within 200000ms" (e2e/utils/clerk-journey.ts:327). At failure the
invite page shows "We couldn't reach the invitation service. Try again in a moment." Console shows a 409. Clerk sign-in
itself succeeded (the card offers "Accept invitation / Use a different account").

Diagnosis (verify each):
- acceptInvitationWithClerkEmailCode (e2e/utils/clerk-journey.ts ~940-971) signs in, clicks Accept, and waits only for
  POST /api/auth/clerk/session. An invitation sign-in only refreshes the card (apps/web/src/components/auth/clerk/AccessEntry.tsx
  ~70-74); the exchange runs only after accept-invite returns 200 (AccessInvitation.tsx ~220).
- accept-invite reaches services/identity-svc/src/services/clerk-collaboration-invite.ts. With no identity_links row for
  the Clerk subject and an existing account holding the invited address, it returns review (409) at ~118-126 by design:
  an existing account is never adopted on email possession.
- The fixture seeds the CAREGIVER account through the test seed route without any identity link, and
  e2e/utils/clerk-fixture-users.ts creates the Clerk user with no external_id. So this fails on every run.
- Confirm the 409 body is identity_review and not invitation_changed (apps/web/src/app/api/auth/clerk/accept-invite/route.ts
  ~58 and ~117). Add a test-side capture of the accept-invite response body (error code only) to prove it.

Task A (test and fixture; required for a green run):
1. In acceptInvitationWithClerkEmailCode, after clicking Accept, wait for the POST /api/auth/clerk/accept-invite response.
   On any non-2xx, reject immediately with the status and the error code. Map 409 identity_review to the existing named
   refusal CollaborationRecipientRefusal("collab-recipient-not-linked") in e2e/utils/collab-recipient-exchange.ts.
2. Arm the Clerk testing token in this driver (armClerkTestingToken), as the other drivers already do.
3. Link the recipient the way a migrated adult is linked, standing in for the release import: after the OTP step read
   {iss, sub} with clerkTokenClaims(page), call seedCohort(api, {kind: "identity_link", email, clerkUserId: sub, issuer: iss}),
   and assert with clerkState({subject}) that the link points at recipient.userId with role CAREGIVER. Only then click Accept.
   If you find a cleaner place (for example setting external_id in ensureClerkFixtureUser and running the controlled
   pre-link the J10 journey uses), use it, but the link must target the converged recipient account, never a new account.
4. The test must still prove: accept happens once, the learner grant reads back, the ID-based replay is rejected, and a
   lost success response resolves to the accepted state.

Task B (product UX; small, ship with A):
5. In AccessInvitation.tsx, route 409 identity_review to the IdentityReview surface, as ExchangeRunner already does, and
   give invitation_changed its own state. Keep "couldn't reach the invitation service" for network failures and 5xx only.
   Add component tests for each status.

Task C (product decision; write up, do NOT implement without owner sign-off):
6. A pre-Clerk adult whose first v2 sign-in comes through a collaboration invitation hits this same dead end, because the
   invite path never runs the ordinary exchange that JIT-links pre-Clerk parents (J2). Write a short proposal: should
   bootstrapClerkCollaborationInvite honour an explicit pre-link (a clerk_migration_ledger row, or a UUID external_id whose
   user holds the invited address with the invited role) using the same createLinkIdempotent path resolveClerkIdentity uses?
   Email possession alone must never link. State the security argument both ways.

Constraints: do not change the identity-svc review rule in this PR. Do not loosen any assertion in the spec. Do not reduce
OTP_EXCHANGE_BUDGET_MS; fail fast on visible refusal instead.

Done when: both tests pass locally against a stubbed accept-invite (409 and 200 paths), the 409 path fails in seconds
with the named refusal, and the next staging run shows both tests passing.
```

### P4. J10: find the step-up form by a stable hook, not its heading

```text
Repository: aivo_learning.

Evidence. clerk-adult-journeys.spec.ts:564 J10 times out at 390 s on both attempts with
"[J10 staff controlled pre-link] step-up: nothing happened at start within 30 s"; diagnostics show formVisible:false,
continue button absent, no Clerk dialog, 0 exchange responses.

Diagnosis (verify): commit 612c68d3 (2026-12-09) made apps/web/src/components/auth/clerk/PrivilegedVerification.tsx
render "Set up your authenticator" (apps/web/messages/access/en.json:55) as the heading on the enroll step, instead of
"Confirm it's you". completePrivilegedStepUp in e2e/utils/clerk-journey.ts (~1146-1300) locates everything through
page.locator("form").filter({ has: heading "Confirm it's you" }) (STEP_UP_TITLE, ~1122). Once the form moves to enrolment,
that locator matches nothing. The error path then calls proceed.isDisabled() and getAttribute("aria-busy") on an empty
locator with no actionTimeout, so each attempt waits out the full 390 s test timeout.

Task:
1. Add data-testid="auth-step-up" and data-step={step} to the <form> in PrivilegedVerification.tsx. Pin both headings
   (challenge and enroll) in its component test.
2. In completePrivilegedStepUp: keep the assertion that the refused staff session opens "Confirm it's you", but scope all
   later locators to getByTestId("auth-step-up"). When the enrolment outcome is detected, assert data-step="enroll" and the
   heading "Set up your authenticator". At the enrolment-to-challenge transition, require data-step for the challenge, the
   "Confirm it's you" heading, the code field, and no setup key.
3. Give every diagnostic read a short timeout (isDisabled, getAttribute, refused()'s innerText: { timeout: 1_000 }) and
   record the visible h1 text and data-step in the diagnostics snapshot.
4. Check the landing assertion after a successful step-up (spec ~631, regex /\/(admin|context)/) against c81a0b1b, which
   turned the district and school workspace on by default. If the landing route changed, update the regex to the real
   route and say why in the commit.

Constraints: J10 must still require 403 mfa_required, a real TOTP enrolment read from the page, a fresh challenge, and a
200 exchange linked to DISTRICT_ADMIN. Do not add retries or longer budgets.

Staging prerequisite to confirm with the owner (not code): authenticator-app (TOTP) MFA must be enabled on the staging
Clerk instance, otherwise the form shows "enrollment unavailable" and J10 fails as refused.

Done when: the component test pins both headings, e2e typecheck passes, and the helper fails within about 30 s (not
390 s) when the form is genuinely missing.
```

### P5. Focus: keep production off on web without advertising it, and wire the scope decision

```text
Repository: aivo_learning. Mobile needs no change: eas.json preview and production already pin
EXPO_PUBLIC_FOCUS_ENABLED="false" and scripts/ci/check-release-scope.mjs enforces it. Staging keeps Focus ON
(scripts/ci/__tests__/staging-focus-flag-lockstep.test.mjs); do not change staging and do not remove any Focus journey from
e2e/fixtures/staging-journeys.expected.json.

Task A (web leaks):
1. Verify, then gate on the tenant-resolved Focus rollout (resolveFocusTenantRollout or the existing equivalent):
   - the parent nav entry for /parent/focus (packages/nav-registry/src/registry.ts ~205 feeding
     apps/web/src/components/shell/nav-config.tsx). Do not break mobile release-scope-nav tests;
   - apps/web/src/components/parent/FocusAddonCard.tsx on settings and plan surfaces: no price and no purchase action
     when Focus is off for the tenant. Check what canOfferWebPurchase already covers before adding a second check;
   - apps/web/src/app/parent/focus/page.tsx: when Focus is off, render a "Focus is paused" state that still lists any
     active session with its release control and history. Do not 404 it: notifications and Stripe return URLs point here.
2. Tests for each surface with the flag on and off.

Task B (config):
3. Do NOT edit production config in this PR. Instead, add a read-only ops script or runbook step that prints the
   production value of AIVO_FEATURE_FOCUS_SESSIONS and every tenant feature override that enables focusSessions, so an
   operator can confirm the live state before launch.

Task C (scope decision mechanism; implement, but leave it inert):
4. The production certificate requires focus.candidate-certification (waivable: false,
   docs/release/production-certificate-requirements.json) and scripts/release/produce-launch-ledger-block.mjs:327 always
   writes inclusive: true, although scripts/ci/check-evidence-launch.mjs already accepts inclusive: false. Add an explicit,
   recorded scope input to the ledger producer (for example a committed decision file naming the approvers and an approval
   reference, per docs/focus/rollout.md:42-49) that sets inclusive: false only when that record is present and complete.
   Make the certificate's Focus condition apply only to a Focus-inclusive ledger. With no decision record, behaviour must
   be exactly as today. Add tests for: no record (unchanged), incomplete record (fails closed), complete record (Focus
   condition not applicable, recorded in the certificate output).
5. Do not create the decision record yourself. It needs product, legal and accessibility approval.

Done when: web tests pass for flag on and off, the ledger/certificate tests cover the three cases, and
check-release-scope, check-flag-parity and check-web-feature-flags still pass.
```

### P6. Evidence labelling: deferred rows are not a waiver

```text
Repository: aivo_learning. File: scripts/ci/assert-journeys-ran.mjs (~540-555), with its tests under scripts/ci/__tests__.

Problem: under ALLOW_SKIPS=1 the assert prints "OK (PARTIAL - operator waiver): N ran, M skipped on missing credentials"
whenever anything skipped. In the latest staging run the exchange lane took the FULL certification branch (no waiver
variable), and all 18 skips were test.fixme rows the script already records as deferredIds (~356-358). The log therefore
claims a waiver and missing credentials that did not exist.

Task:
1. Split skips into deferred (fixme-annotated) and other skips. Print deferred rows as "deferred (test.fixme), proven
   hermetically" and print "operator waiver" only when a waiver is actually in effect. Pass that fact explicitly (for
   example --waiver operator|none, set by .github/workflows/deploy-staging.yml in each branch); do not infer it from
   ALLOW_SKIPS.
2. Non-fixme skips under ALLOW_SKIPS keep today's wording and behaviour.
3. Keep the lane summary JSON backward compatible; add fields rather than renaming.
4. Tests: fixme-only skips with no waiver, credential skips with a waiver, and a mix.

Constraints: no change to what passes or fails. This is wording and recorded fields only.
```

### P7. Clerk production readiness and rollback truth (operators; dashboard access needed)

```text
This is an ops checklist, not a code change. Record each result with a date and who checked it.

1. Staging Clerk instance: authenticator-app (TOTP) MFA enabled (J10 depends on it). Confirm STAGING_CLERK_TEST_MODE=1,
   STAGING_FIXTURE_AUTH_TOKEN, CLERK_SECRET_KEY and NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY are present in the staging
   environment, and that STAGING_CLERK_MATRIX_WAIVER is unset so the run mints the clean staging-certified marker.
2. Production Clerk instance: DNS records for clerk.aivolearning.com (and the accounts/email records Clerk lists) are live
   and verified in the Clerk dashboard; production Google, Apple and Microsoft OAuth credentials are the instance's own,
   not shared development ones; TOTP enabled; bot protection on; enumeration protection on.
3. Run seed-clerk-vault.yml with mode=check against production and confirm live (sk_live_/pk_live_) keys are what Vault
   serves. identity-svc already refuses sk_test_ at boot; confirm the production pods started.
4. Count production users who are Clerk-only: users with an active Clerk identity link and no password hash. This number
   is what any legacy rollback would lock out.
5. Update docs/auth/clerk-rollback-runbook.md for account entry v2: which doors v2 closes regardless of provider, what
   happens to Clerk-only users, and that mobile rollback needs a store build.
6. Optional for the launch candidate: set STAGING_EXCHANGE_FAULT_ISOLATED=1 so the isolated exchange fault harness proves
   the 18 deferred exchange rows against the deployed build.
```

## Status of the fixes

Tracked in `docs/agent-handoff/staging-evidence-2026-12-11/lead-status.md`. What has landed on the lead branch so far, verified locally only (no staging run yet):

- **P6 (L-2).** `assert-journeys-ran.mjs` takes `--waiver operator|policy|none`. Deferred `test.fixme` rows print as deferred; "operator waiver" appears only when the workflow passes `--waiver operator` (Clerk Case C). Pass and fail behaviour is unchanged.
- **P1 (L-1), drift.** The contract side of the drift check now reads the bound skill's own curriculum texts (title, description, evidence statements). A family from those texts counts only when at least two of them name it. 4.NF.C.5 now reads fractions and decimals, so a lesson stating its own evidence passes. Generation applies the same check to every bound cell, so a drifting script is refused before it is cached or stocked in the reserve.
- **P1 sweep.** Across the 4,691 serving skills, this rule widens 6: 4.NF.C.5 (adds fractions), 4.MD.A.2 (adds decimals), 5.NBT.A.3a, 5.NF.B.7a and 6.NS.B.3 (add whole-number operations), and HSG.C.B.5 (adds fractions). Counting any single mention would have widened 24, most of them fraction skills that would then accept a whole-number lesson; I rejected that rule. Skills whose title the lexicon cannot read stay unchecked, as before. A table test pins the six.
- **P1, `schema_invalid`.** The 503 body now carries `generationFailure`: the parse stage and first refused path (for example `stage=activity@steps.count`), or the failed gate keys for `grounding_gate_failed`. The Focus spec prints it. Codes and paths only.

No prompt change was needed, so O-2 stays unasked.

## Predicted next staging run

If P1 to P4 and P6 land and the P7 staging items are confirmed:

- fixture lane: 20 of 20, with the Focus setup claiming a reserve row for the current objective;
- Clerk matrix: 21 of 21, exchange lane 3 live plus 18 deferred, labelled as deferred;
- clean `staging-certified-<sha>` marker, no Clerk waiver needed to promote.

Residual risks, in order:

1. `schema_invalid` is intermittent and unexplained until the stage is logged (P1). It can still fail a single prepare.
2. The P1 sweep found five other widened skills, listed above. A skill whose title names one concept while its evidence names another only once is still judged on the title. A learner fixture that moves to such a skill could fail the same way.
3. The J10 landing route may have moved with `c81a0b1b` (P4 step 4).
4. Production promotion still needs the Focus scope decision (P5 Task C plus approvals), or the certificate will refuse.
