# Red-team handoff: making the AIVO platform work end to end

For: UI/UX engineering, backend (AI/ML and platform services), and infrastructure.
Branch: `release/completeness` at `da1ead040`.
Date: 2026-11-27.

This document consolidates five red-team reviews into one plan. The detailed findings and the original prompts stay in those reviews; this handoff tells each team what to do, in what order, and how the work is proven. The five source reports, all in `docs/`:

| Report | Covers |
| --- | --- |
| `redteam-adaptive-lesson-generation-2026-11-27.md` | Placement, leveling, model serving, IEP-aware generation, lookahead reserve, review agent, test bridge (WS1-WS9, T0) |
| `redteam-learning-studio-participation-2026-11-27.md` | Learning Studio: subject coverage, functioning levels, participation (LS1-LS5) |
| `redteam-product-readiness-2026-11-27.md` | Public promises, district basics, documentation cleanup (PR1-PR3) |
| `redteam-journeys-district-sponsor-parent-iep-2026-11-27.md` | District, sponsor, parent, assessment, IEP and Virtual Brain journeys (J1-J5) |
| `doc-hygiene/doc-manifest-2026-11-27.tsv` | File-by-file documentation manifest |

## 1. Goal and scope

**Phase 1 (this handoff): see the platform work.** Every journey runs end to end in staging, through real pages, on a live model. Until the owned Qwen and Omni-Edu models are serving, the live model is the interim Anthropic test bridge (Prompt T0).

**Phase 2 (deployment, later): not part of this handoff.** It covers:

- owned-model serving and certification;
- review-agent independence;
- the Anthropic data agreement and the subprocessor list;
- the production flag cutover;
- store release;
- SOC 2 and the accessibility conformance report (VPAT).

Phase 1 must not change production flag values. Staging and test-tenant configuration may change.

## 2. Where the platform stands

Every item below was traced in code and re-checked. These are the reasons the platform does not work end to end today.

| # | Defect | Effect | Evidence |
| --- | --- | --- | --- |
| 1 | ai-svc refuses to boot with production config | No tutoring, homework or generation | `services/ai-svc/src/ai_svc/services/anthropic_fallback.py:197`, `main.py:210` |
| 2 | Lesson generation is blocked three ways | Only authored lessons | `AIVO_LESSON_SCRIPT_MODE=authored_only`; `lesson-studio-generation.ts:181-183`; `is_lesson_generation_purpose` |
| 3 | District and sponsored learners after the first resolve to Free | 60 min/week, then a paywall; zero care-team seats | `packages/entitlement-runtime/src/learner-plan.ts:142-198` |
| 4 | The Virtual Brain is built without the assessments | Every child gets the STANDARD template; tutors teach a non-verbal child as standard | `services/brain-svc/.../clone_job_worker.py:354`; `clone_pipeline.py:624-711` |
| 5 | Placement uses policy v1 with no parent consent | A grade-7 learner at grade-4 ability is placed at grade 6 | `packages/scoring/src/delivery-level.ts`; `baseline-finalizer.ts:904`; consent builder has no caller |
| 6 | The unified Learning Studio is never mounted | Its fixes never reach learners | `LearningStudioHost.tsx` imported by no page |
| 7 | 87% of keyed questions put the answer first, and nothing shuffles them | Tapping first wins | `packages/lesson-shell/src/templates/*.ts` |
| 8 | Class rosters do not grant teacher access | Teachers cannot see their class | `packages/db/src/learner-policy/action-policy.ts:332-373` |
| 9 | The IEP cutover is off, and three stores have live writers | SPED leads have no workspace; parent reports read the wrong store; service minutes always read 0 | configmap `:250`; `parent-iep-reports.ts:232-239`; `seed.ts:239` |
| 10 | Account deletion requests are never processed | Data is never deleted | Only writers of `account_deletion_requests`, no reader |
| 11 | Most WS1-WS9 code from commit `367984a6e` is not wired | Code exists only in tests | Review agent, accommodation verifier, envelope gate runner, D2 consent builder, D3 approver rule, story/game renderers |
| 12 | The brain-building animation is skipped on the default path | The promised visualisation never plays | `DiscoveryReview.tsx:398-406`; `brain-review/page.tsx:137` |

The general lesson from item 11: **code merged under a workstream name is not proof that the workstream is done.** Section 4 sets rules so this does not happen again.

## 3. What "the platform works" means: the staging acceptance scenario

All three teams build toward one scenario. It runs in staging on a test-bridge tenant through real web and mobile pages. Each step is an automated end-to-end check, extending `e2e/tests/adaptive-persona.spec.ts` and the matrix in LS5. A step passes only when it passes through the user interface, not through a direct API call.

**Personas** (seeded synthetic data):

- **P1, family:** Spanish-speaking guardian. Child in grade 7 working at grade-4 math, with an IEP (read-aloud, extended time), interested in soccer. Pro trial.
- **P2, district:** one district admin, one school admin, one teacher with a rostered class of 30, one speech therapist with a 5-learner caseload, one SPED lead.
- **P3, sponsored family:** a foundation buys a Pro-tier pool and issues a voucher. The family redeems it and invites a caregiver.
- **P4, high-support learner:** NON_VERBAL, AAC symbol board and switch access, enrolled in P2's district.
- **P5, family leaving:** downgrades, cancels and deletes one child.

| # | Step | Pass condition | Owner |
| --- | --- | --- | --- |
| S1 | P1 signs up, consents, adds the child and completes the parent assessment | Data stored; functioning level and interests recorded | UI, Backend |
| S2 | The child completes the discovery baseline | Math placed at grade 4, ELA at 7 (policy v2); a placement recommendation appears for the parent | Backend |
| S3 | The parent approves the placement and watches the Virtual Brain build | The animation plays live from brain-svc job states and shows the child's real supports; the brain carries functioning level, IEP supports and interests | UI, Backend |
| S4 | The child opens the first math lesson from Today | Rendered through LearningStudioHost. Grade-7 objective at grade-4 readability. Read-aloud on every text block; no timers. A soccer context. At least 40% of practice steps need the learner to produce something. Choices shuffled. | UI, Backend |
| S5 | The child submits constructed work and answers wrongly once | Automatic verdict, specific feedback, revision allowed | Backend, UI |
| S6 | The child uses Homework Helper with a photo | Photo read; guided help without the answer; the parent sees the problem, help given and minutes left | Backend, UI |
| S7 | Mastery builds | Step-up recommendation shown to parent, teacher and caregiver. Approve-with-variation works. Applied automatically after approval. | Backend, UI |
| S8 | Model and network cut for the child | Three lessons open from the reserve on mobile and web | Backend, Infra, UI |
| S9 | A narrated explainer video plays with captions in English and Spanish | Render worker deployed; no "pending forever" | Infra, Backend, UI |
| S10 | P2: district admin sets up, school admin rosters, teacher signs in | Teacher sees exactly the 30 learners; each learner gets the contract plan, not Free | Backend, UI |
| S11 | P2 learner signs in at school without a parent | Badge/QR or SSO sign-in; reaches lessons; brain approvable by the district approver | Backend, UI |
| S12 | P2 IEP: draft, meeting, parent consent, activation | All on the canonical store. Therapist logs service minutes. Parent receives a progress report showing the same goals the teacher edited. | Backend, UI |
| S13 | P4 completes a lesson | AAC symbol-board responses and switch scanning on every tool, on web and mobile; level-specific lesson | UI, Backend |
| S14 | P3 voucher redemption | Child gets Pro; caregiver invite succeeds under the sponsor's tier; sponsor sees aggregates only | Backend, UI |
| S15 | P5 downgrades, cancels and deletes one child | Downgrade works; data and access stated; deletion runs through every service and object store, with a receipt | Backend, UI |
| S16 | Public pages | No claim whose feature is off for that environment; claims gate scans `.jsx` pages | UI, Backend |

## 4. Rules that make the fixes last

These apply to every team and every pull request.

1. **Reachable or it does not exist.** A pull request names the page, screen or route that uses the change, and includes a test that goes through it:
   - React Testing Library or React Native Testing Library for components;
   - Playwright or the mobile e2e harness for journeys;
   - an HTTP test through the real route for services.

   A test that reads source files and checks for strings does not count.
2. **Verify, wire, then build.** Commit `367984a6e` added code for many of these fixes. Before writing new code, find what exists, read its tests, and wire it into the live path. Rebuild only what is wrong, and say so in the pull request.
3. **No silent fallbacks.** Where a fallback is necessary, it must:
   - be typed, logged and counted;
   - be visible to the person affected ("Your plan could not be loaded", not Free; "IEP unavailable", not a generic lesson).

   This applies to plans, IEP reads, placement, brain inputs, the model, the reviewer and homework errors.
4. **One source of truth per concept.** One seat model, one IEP store, one brain writer, one Learning Studio host, one caseload surface. Pull requests that add a second one are rejected.
5. **Production flags are not changed in Phase 1.** Staging and test-tenant configuration lives in the staging values and Vault (section 6, INFRA-0).
6. **Evidence in every pull request:**
   - the acceptance-scenario step it advances;
   - the test that proves it;
   - a screenshot or recording for any UI change, light and dark, at 375 px and at desktop width;
   - the accessibility check result for any UI change.
7. **Gates in CI, required on `release/*`:**
   - the persona gate (WS8);
   - the Studio matrix (LS5);
   - the claims gate extended to `.jsx` (PR1);
   - doc hygiene (PR3);
   - axe on learner pages;
   - a new **wiring gate**: every export added under `packages/*/src` or `services/*/src` must have at least one non-test importer, or an explicit allowlist entry with a reason.
8. **The red team re-verifies before a step is called done.** Section 6, VERIFY.
9. **Docs follow code.** Any behaviour change updates its canonical doc in the same pull request, per the PR3 index.

## 5. Ownership, order and critical path

### Teams

| Team | Owns |
| --- | --- |
| **Infrastructure** | Staging environment, secrets, test-bridge configuration, workers (render, media, deletion), observability, CI gates, data stores and RLS migrations in staging, backups |
| **Backend: AI/ML** | Model gateway and test bridge, generation and leveling, placement, Virtual Brain inputs, review agent, scorers and checkers, reserve, homework model path |
| **Backend: platform services** | Entitlements and seats, rosters and roles, sponsor licenses, IEP cutover, deletion fan-out, recommendations and approvals, sign-in |
| **UI/UX** | Learning Studio host and step renderers, accessibility (AAC, switch, gaze, read-aloud), the Virtual Brain visualisation, parent, district, sponsor and IEP surfaces, copy and claims, onboarding |

The backend prompt below covers both backend groups. Split it by section if they are separate teams.

### Order

```
Week 1 (unblock)   INFRA-0 staging bring-up ─┬─> T0 test bridge (AI/ML + Infra)
                                              └─> wiring gate in CI (Infra)
Week 1-2           J1 entitlements & seats (Platform)    J4 brain inputs + D2 consent (AI/ML)
                   LS1 mount Learning Studio host (UI)    LS4 shuffle (AI/ML)
Week 2-3           J2 rosters & roles (Platform)          WS2 / WS4 leveling + IEP enforcement (AI/ML)
                   LS3 access (UI)                         WS9 review agent on serve path (AI/ML)
                   J4 visualisation (UI)                   LS2 / LS4 checkers & scoring (AI/ML)
Week 3-4           J5 IEP cutover (Platform + UI)          WS6 reserve + offline (AI/ML + UI + Infra)
                   J3 parent: deletion, homework, D3 UI    J1 sponsor vouchers & dashboard (Platform + UI)
                   WS7 explainer video (Infra + AI/ML + UI) PR1 claims (UI + Platform)
Week 4             LS5 + WS8 gates green; VERIFY red-team pass; PR3 doc cleanup in parallel
```

**Critical path:** INFRA-0, then T0, then J4 and WS1/D2, then LS1, then the remaining LS and WS work, then the acceptance scenario steps S4-S9. Entitlements (J1) block S10, S11 and S14. The IEP cutover (J5) blocks S12.

## 6. Prompts

Each prompt stands alone and can be pasted into a fresh coding-agent session on this repository. The team prompts sequence the detailed prompts in the source reports. Read the named prompt in the named file and carry it out within the rules of section 4.

### Prompt INFRA-0: staging environment that runs the whole platform

```
You are the infrastructure engineer on the AIVO monorepo, branch release/completeness. Goal: a
staging environment where every journey in docs/redteam-handoff-2026-11-27.md section 3 can run
through real pages on a live model. Production flag values must not change.

Context:
- ai-svc refuses to boot when the Anthropic fallback is enabled with no tenant list and no owned
  binding (services/ai-svc/src/ai_svc/services/anthropic_fallback.py ~197, main.py ~210). The
  interim Anthropic test bridge is specified in Prompt T0 in
  docs/redteam-adaptive-lesson-generation-2026-11-27.md. Pair with the AI/ML team on it.
- Staging values live in infra/helm/aivo-service/values-staging*.yaml and the flag configmaps
  under infra/k8s. Verify each flag name in the configmaps before setting it; do not invent names.
- Workers with images but no staging deployment: explainer render worker
  (docker/Dockerfile.explainer-render-worker; values-staging-explainer-render-worker.yaml exists
  but check it is deployed) and media worker (docker/Dockerfile.media-worker,
  values-staging-media-worker.yaml).

Do:
1. Stand up staging from release/completeness. Every service healthy, migrations applied, including
   0458 FORCE RLS. Record image digests.
2. Secrets in Vault for staging:
   - the Anthropic API key, and the test-bridge tenant list (T0);
   - AIVO_REDTEAM_VERDICT_SECRET;
   - Stripe test mode and the Apple/Google sandbox ids;
   - Postmark or SendGrid sandbox;
   - the S3/MinIO buckets.
   Nothing secret goes in values files.
3. A "staging: platform works" flag profile in the staging values, as one documented block. For
   each capability, verify the key in the configmap, then set it for staging only:
   - test bridge on for the test tenants, and lesson script mode llm_test_bridge (T0);
   - generated lessons;
   - unified Learning Studio host (NEXT_PUBLIC_ and EXPO_PUBLIC_ AIVO_UNIFIED_LEARNING_STUDIO);
   - lesson explainers with AIVO_LESSON_EXPLAINER_MODE=deterministic_video;
   - AIVO_DELIVERY_POLICY=2;
   - IEP canonical cutover;
   - offline learning packages;
   - scored lessons;
   - learner voice and real speech capture;
   - mastery model;
   - projects portfolio;
   - classroom live sessions;
   - LTI 1.3 and classroom sync against sandbox providers where available.
   Leave Focus flags off unless device testing is scheduled.
4. Deploy the explainer render worker, media worker and the deletion worker (from J3) to staging,
   with queue depth, timeouts and dead-letter queues.
5. Seed the personas P1-P5 from handoff section 3 as synthetic data, with a reset job that
   restores them.
6. Observability:
   - install Sentry (or the repo's chosen equivalent) on web and mobile, including native crash
     capture;
   - alert on client errors and on ai-svc boot failures;
   - dashboards for test-bridge traffic, spend, refusals and errors per tenant;
   - lesson reserve depth per learner;
   - deletion SLA.
7. CI:
   - make the persona gate (WS8) and the Studio matrix (LS5) run against staging on release/*;
   - add the wiring gate from handoff section 4 rule 7;
   - extend the claims gate to .jsx (PR1 step 2, with the UI team).
8. Write docs/runbooks/staging-platform-works.md: how to deploy, reset personas, turn the bridge on
   and off per tenant, and read the dashboards.

Done when every service is healthy in staging, the T0 smoke script passes, and the persona gate
runs (it may still fail on steps owned by other teams; record which).
```

### Prompt BACKEND: AI/ML and platform services

```
You are the backend engineer (AI/ML and platform services) on the AIVO monorepo, branch
release/completeness. Goal: the backend half of every step in the staging acceptance scenario in
docs/redteam-handoff-2026-11-27.md section 3 passes, under the rules in section 4. Rule 2 matters
most: verify, wire, then build. Commit 367984a6e added code for many of these fixes that nothing
calls yet.

Work in this order. For each item, open the named prompt in the named file, verify its "facts
established" against the code first (the code may have changed), then carry it out. Each item
ends with its own "Done when" plus the scenario steps listed here.

AI/ML:
1. T0 (docs/redteam-adaptive-lesson-generation-2026-11-27.md): the interim Anthropic test bridge,
   with Infrastructure. Scenario: unblocks all.
2. J4 (docs/redteam-journeys-district-sponsor-parent-iep-2026-11-27.md): the Virtual Brain worker
   loads the real evidence. One brain writer, FORCE RLS on brain_states. Placement consent (D2):
   the finalizer creates a recommendation; probes use the same consent; only a parent approves a
   placement change, in every enrollment type. Learners without a parent are brain-approvable by
   the district approver (placement stays put until a parent consents). Observational baseline
   for PRE_SYMBOLIC learners.
   Scenario: S2, S3, S11.
3. WS1 (adaptive report): wire the existing D2 builder and D3 approver rule (inject
   loadTenantEnrollment in recommendation-svc server.ts), grade-aware mastery, and ramp from the
   governed overlay. Scenario: S2, S7.
4. LS4 steps 1, 2, 4-8 (docs/redteam-learning-studio-participation-2026-11-27.md):
   - shuffle choices server-side;
   - participation gate;
   - automated constructed-response scorer;
   - work-specific feedback;
   - rapid-guess detection.
   Scenario: S4, S5.
5. WS2 and WS4 (adaptive report): enrolled-grade target with bridge skills; certified leveled
   variants through the review agent; fail-closed IEP context (including the catch-to-null bug);
   accommodation verifier on the serve path with strictUnknown=true. Scenario: S4.
6. WS9 (adaptive report): the red-team review agent on the serve path for generated lessons,
   variants and clips, failing closed. Scenario: S4.
7. LS2 (Studio report): subject capability registry, the subject-native checkers you own (math
   recognizer, science solver, code runner sandbox, speech expected utterances), and key
   verification. Remove the silent "expressive" fallback. Scenario: S4 for each subject in LS5.
8. LS3 steps 1, 2, 8 (Studio report): functioning level and response modes in the generation
   context; level profiles. Scenario: S13.
9. WS6 (adaptive report): the reserve fills in every mode, depth 3 lessons, tenant context, and the
   mobile and web offline sync with the UI team. Scenario: S8.
10. WS7 (adaptive report): narration in English and Spanish, render timeouts and the storyboard
    fallback. Scenario: S9.
11. J3 steps 5-6 (journeys report): homework oversight data for parents and teachers; fail closed
    when the responsible-AI evaluator is down. Scenario: S6.

Platform services:
12. J1 (journeys report): one seat model; per-learner assignments for district and sponsor
    learners; sponsor vouchers; aggregate-only sponsor privacy; the expiry floor. Scenario: S10,
    S14.
13. J2 (journeys report): rosters create teacher links; new roles (COUNSELOR, PARAPROFESSIONAL,
    CASE_MANAGER); invites; the setup endpoints; learner credentials without a parent; and PR2
    learner SSO (docs/redteam-product-readiness-2026-11-27.md). Scenario: S10, S11.
14. J5 (journeys report): IEP canonical backfill and dual-read, then cutover in staging; service
    delivery logging; goal-linked progress; parent reports from the canonical store; separated
    consents. Scenario: S12.
15. J3 steps 1-4, 7 (journeys report): the deletion worker and fan-out to every data owner;
    per-child deletion; cancelling on deletion; downgrade; parent-started messages; the D3
    approval API. Scenario: S15, S7.
16. PR1 steps 1, 4-7 (readiness report): fail-closed verdict secret; flag-backed claims table (with
    UI); email copy; draft subprocessor list for the owner. Scenario: S16.

For every item:
- write the route-level test and the e2e step;
- update the canonical doc;
- list in the pull request which exported functions became wired, and which existing code you
  replaced and why.
Do not change production flag values.
```

### Prompt UI: UI/UX engineering

```
You are the UI/UX engineer on the AIVO monorepo (apps/web Next.js, apps/mobile Expo, packages/*
UI), branch release/completeness. Goal: the user-facing half of every step in the staging
acceptance scenario in docs/redteam-handoff-2026-11-27.md section 3 passes on web and mobile,
under the rules in section 4. Every change ships with:
- a component test that renders it (React Testing Library or React Native Testing Library);
- an e2e step;
- screenshots in light and dark at 375 px and desktop width;
- an axe result;
- translated strings (English and Spanish at minimum).

Work in this order. For each item, open the named prompt in the named file, verify its "facts
established" against the code first, then carry it out.

1. LS1 (docs/redteam-learning-studio-participation-2026-11-27.md): mount LearningStudioHost on
   the live Learning Studio route and the lesson-shell stage, on web and mobile. It delegates
   every step to the existing renderers. "Next" is disabled until there is a submission. Add story
   and game renderers. Replace the string-grep test with render tests. Scenario: S4.
2. LS3 steps 3-7, 9 (Studio report):
   - AAC symbol board response component and speech input;
   - switch-scan targets on every Studio tool on web;
   - eye-gaze dwell;
   - native accessibility parity;
   - read-aloud for every learner, dyslexia font, reduced motion and high contrast;
   - an alternative activity instead of the error loop;
   - axe and Playwright specs per functioning level.
   Scenario: S13, S4.
3. LS4 UI parts (Studio report): feedback and revision UI, effort and revision rewards, the
   rapid-guess slow-down prompt, a self-explanation input in any mode. Scenario: S5.
4. J4 step 6-7 (docs/redteam-journeys-district-sponsor-parent-iep-2026-11-27.md): the Virtual
   Brain build plays on the default path after discovery approval.
   - Live states come from brain-svc job events; there are failed and stalled states.
   - The brain's look comes from brain-svc visual_identity, with real provenance per card.
   - "Adjust details" is a real amendment.
   - Fix the nested main landmark and translate every string.
   - Add the mobile Build and Adjust actions and wire it into mobile onboarding.
   - Fix the copy that says "tenant-isolated clone" or "rebuilds the model".
   Scenario: S3.
5. J3 UI parts (journeys report):
   - approve / approve-with-variation / decline UI with context, for parents, teachers and
     caregivers (D3 rules);
   - parent homework review without the learner PIN gate;
   - the teacher homework view;
   - parent-started messages;
   - downgrade, plus a cancel modal with a focus trap and a statement about data;
   - the per-child deletion flow with status;
   - service errors shown as errors.
   Scenario: S6, S7, S15.
6. J2 UI parts (journeys report): the district first-run checklist; per-role invite landing pages;
   one caseload surface and one district home (redirect the others); the teacher-issued badge/QR
   sign-in screen; the shared-device profile picker. Scenario: S10, S11.
7. J1 UI parts (journeys report): the sponsor dashboard (seats bought, assigned, active, dormant;
   cost per active learner; term; impact report); voucher issue and redeem; "what your sponsor
   sees" for families; sponsor name and tier in family plan copy. Scenario: S14.
8. J5 UI parts (journeys report): one IEP surface per role on canonical, on web and mobile; separate
   consent, rights and notice acknowledgements; Spanish parent IEP pages; provider service log
   screens; the compliance calendar. Scenario: S12.
9. WS6 / WS7 UI parts (docs/redteam-adaptive-lesson-generation-2026-11-27.md): offline lesson
   opening from the encrypted reserve on mobile and the web service-worker cache; the explainer
   video player with captions and the storyboard fallback. Scenario: S8, S9.
10. PR1 copy (docs/redteam-product-readiness-2026-11-27.md): rewrite or hide every claim whose
    feature is off. The Focus add-on and Aivo Pad offers are hidden while their flags are off.
    Fix the language switcher wording. Scenario: S16.
11. Onboarding: move profile steps after the first lesson where possible, so a family reaches a
    first lesson in about 5 minutes. Measure it in the e2e.

Use the design tokens in packages/design-tokens. Do not add a second component where one exists.
```

### Prompt VERIFY: red-team re-check before a step is called done

```
You are the red-team verifier on the AIVO monorepo, branch release/completeness. You do not write
product code. Goal: decide, with evidence, whether each step of the staging acceptance scenario in
docs/redteam-handoff-2026-11-27.md section 3 is done, and catch fixes that exist in code but do
not reach users.

For each step S1-S16 that a team marks done:
1. Run its e2e check against staging, and watch the recording. Confirm it ran through the UI, on
   web and mobile where the step says so.
2. Trace the path in code from the page to the data store. Confirm that every function the
   pull request claims to have wired is called on that path in production-like config. Use the
   wiring-gate report.
3. Probe the failure modes named in the source report for that step:
   - model down;
   - IEP read failing;
   - no parent on record;
   - second learner in a tenant;
   - offline;
   - switch-only input;
   - Spanish locale.
   Confirm each fails visibly and safely, never silently.
4. Check that no production flag value changed.
5. Check that the canonical doc was updated, and that no new contradicting doc was added (doc
   hygiene gate).

Record the result in docs/qa/acceptance-ledger.md: step, verdict (done / not done / done with
caveat), evidence links, and defects found. Re-open the step and assign the owning team for any
defect. Mark the platform "works in staging" only when S1-S16 are all done, the persona gate and
the Studio matrix are green on two consecutive runs, and the bots in LS5 behave as specified.
```

## 7. Deferred to the deployment phase

Recorded so they are not lost. None blocks Phase 1.

- **Owned models:** Qwen and Omni-Edu acquisition, license review, serving bindings and certification. Retire the test bridge tenant by tenant (WS3 step 8).
- **Review agent:** independence from the generator, and whether bridge-era verdicts count toward certification.
- **Data:** the Anthropic data agreement and the published subprocessor list for real families. Verifiable parental consent method (B4 in the readiness report).
- **Production cutover:** flag values, store release (iOS purchase configuration), SOC 2 Type II, accessibility conformance report, state data agreements.
- **Pricing and packaging decisions** (readiness report section 5).
