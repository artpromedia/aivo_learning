---
status: current
owner: red-team-verification
last_verified: 2026-11-27
---

# Phase 1 acceptance ledger

The platform does not yet work in staging. Of the 16 acceptance steps in `docs/redteam-handoff-2026-11-27.md` section 3, none is done. Two are done with a caveat (S6, S16). The other 14 are not done. One P0 security defect was found (D-01).

**Basis.** This is Prompt VERIFY run against `origin/release/completeness` at `ed3e9eef9`. S16 also covers the claims-gate fixes on branch `wip/claude-phase1`.

**Limits.**

- Staging was not reachable from the verification environment, so no e2e was run against it and no recording was watched. Under VERIFY step 1, no step can be "done" until its e2e passes on staging.
- Verdicts come from tracing each step from the page to the data store, reading its e2e spec, and running these targeted checks:
  - `scripts/check-public-claims.mjs`, with planted claims in a disposable copy;
  - `scripts/check-doc-hygiene.mjs --self-test`;
  - `scripts/ci/check-wiring-gate.mjs --base da1ead040`;
  - `scripts/ci/check-learning-svc-lesson-mode.mjs`;
  - `scripts/ops/seed-staging-personas.mjs --self-test`;
  - comms-svc template tests;
  - brain-svc pytest on the clone-input, worker and approval tests (30 passed, mocked database);
  - `scripts/run-all-audits.mjs`: 66 gates, 53 pass and 13 fail.

## 1. Verdicts

| Step | Verdict | What blocks it | Owner |
| --- | --- | --- | --- |
| S1 Family signup, consent, parent assessment | Not done | Persona seed endpoint missing (D-02). E2e waits for the sync badge, not for `synced`. The learner created in S1 is not the one S2-S3 use. | Antigravity, Codex |
| S2 Baseline, policy v2, placement recommendation | Not done | The default baseline UI (discovery player) never reaches the finalizer, policy v2 or the D2 consent builder (D-04). On the legacy path, v2 bands are served before consent (D-05). | Antigravity |
| S3 Placement approval, live Virtual Brain build | Not done | Worker now loads evidence, but the discovery path writes `brain_states` directly with template supports (D-06). No clone job on that path. RLS enabled, not forced. E2e "live" check is met by the replay timer. | Antigravity, Codex |
| S4 First math lesson through LearningStudioHost | Not done | Host flag never reaches the browser (D-03). Studio `/prepare` envelope hard-codes `allPassed: true` (D-07). No choice shuffle on the Studio path; templates still 156/178 answer-first. | Antigravity, Codex |
| S5 Verdict, feedback, revision on constructed work | Not done | Work-specific feedback only on compose steps with a subject key. `adult_review_pending` is still an end state. No scorer for sketch, ink or speak. | Devin |
| S6 Homework Helper with a photo | Done with caveat | Code and e2e present: photo read, guided help, parent oversight without the PIN gate, teacher view, fail-closed reviewer. Caveats: parent homework page has hard-coded English; a co-parent cannot see shared homework; e2e checks the word "minutes", not a value. | Antigravity, Codex |
| S7 Step-up recommendation, variation, auto-apply | Not done | Approve-with-variation is recorded but nothing outside recommendation-svc reads it, so variations never change lessons (D-08). UI offers 2 of 4 variation kinds. A later decline cannot be sent. | Antigravity, Codex |
| S8 Reserve lessons offline | Not done | Server side real (FORCE RLS, tenant context, sweep). Web and mobile never read the offline reserve (D-09). | Antigravity, Codex |
| S9 Narrated explainer with captions | Not done | Render worker image is never published or deployed. The narration provider calls `/api/ai/v1/speech/synthesize`, which no ai-svc route serves (D-10). | Antigravity |
| S10 District setup, rostering, teacher sees 30 | Not done | CSV roster import writes `school_learners` only: no learner, seat, plan or teacher link (D-11). SIS class sync links teachers to every learner at the school (D-12). Silent fallbacks to Free remain (D-13). | Antigravity, Codex |
| S11 District learner with no parent | Not done | Badge sign-in wired. brain-svc approval still requires a parent or an admin; no district-approver path (D-14). | Antigravity |
| S12 IEP on one canonical store | Not done | Cutover on in staging; minutes now written by iep-svc. tutor-svc and learning-svc decide the IEP plane only from the per-tenant override, so lessons can read legacy goals while staff read canonical (D-15). E2e lacks the report release step. | Backend, Codex |
| S13 AAC and switch learner | Not done | Web AAC board and scanning wrap the legacy Studio screen. Functioning level still not in ai-svc `CONTEXT_FIELDS`. The participation gate counts AAC selections as production. `strictUnknown` never passed. Mobile flow never runs. | Devin, Codex |
| S14 Sponsor voucher | Not done | Voucher redeem has an insecure direct object reference (D-01). No web caller for redeem; the coupon box path returns 500 for vouchers; `/redeem` page missing (D-16). | Antigravity, Codex |
| S15 Downgrade, cancel, delete one child | Not done | Downgrade and cancel done with caveat. Deletion worker, fan-out, legal holds and Stripe cancellation are real, but a receipt cannot be produced in one staging run (hard-coded 30-day window, manual operator steps). E2e needs a request id from an earlier run. | Antigravity, Codex |
| S16 Public pages and claims gate | Done with caveat | Gate scans `.jsx`, the shop, comms-svc templates and routes; planted claims fail it (tests in `scripts/release/__tests__/public-scope-claims.test.mjs`). On `wip/claude-phase1`: reworded offline, video, AI-lesson and Pad claims are caught; the web flag ConfigMap is read; Pad copy in Focus emails is conditional. | Claude (wip/claude-phase1) |

## 2. Failure modes

| Mode | Result | Where |
| --- | --- | --- |
| Model down | Mostly visible. OCR and reviewer failures return typed errors; homework chat holds with a 503. The learning-svc IEP resolver now fails closed. | tutor-svc `homework.ts`; `lesson-studio-plan.ts` |
| IEP read failing | Visible in iep-svc (typed 503). Silent in brain-svc: a missing IEP produces no "IEP unavailable" signal, and hydration reads only the legacy store. | `tenant-flags.ts`; `clone_inputs.py:147-161` |
| No parent on record | Unsafe: brain approval 403s for district staff; a teacher never sees that learner's homework. | `brain.py:646-659` |
| Second learner in a tenant | Silent fallback to Free: in `learner-plan.ts` (`catch {}`), when a seat claim returns `skipped` with no pool, when a seat error is swallowed in `school.ts`, and for family-svc teacher-added students. | `learner-plan.ts:185,208`; `school.ts:1416`; `collaboration.ts:3540` |
| Offline | Unsafe: Today shows a generic error; no reserve lesson opens. | web service worker; mobile `openNextOfflineEnvelope` unused |
| Switch-only input | Partial: web scanning works on the legacy Studio screen. A switch user cannot type a skip reason. Mobile acceptance flow does not run. | `StudioAccessRegion` |
| Spanish locale | Partial: parent assessment and family IEP translated. These are hard-coded English: brain-build narration, LearningStudioHost strings, Studio feedback, the parent homework page, and sponsor plan copy. | `narration.ts`; `LearnerPlanManager.tsx:144-165` |

## 3. Production flag drift

None. `git diff da1ead040 ed3e9eef9` over `values-production*.yaml`, the base enterprise ConfigMap, the web base ConfigMap and the production overlays is empty. All flag changes are in staging values and the web staging overlay.

## 4. Defects

| ID | Sev | Defect | Evidence | Owner |
| --- | --- | --- | --- | --- |
| D-01 | P0 | **Voucher redemption IDOR and tenant move.** Any PARENT can attach a sponsor seat to any learner id. If the caller's tenant is not B2C_FAMILY, the learner is moved into a newly created tenant. The learner's `parentId` is loaded and never compared with the caller. | `services/billing-svc/src/routes/sponsor-vouchers.ts:118-147`; `src/lib/sponsor-vouchers.ts:330-369` | Antigravity |
| D-02 | P0 | Persona seed endpoint `/api/__test__/personas/seed` has no handler, and seed learner ids are not UUIDs, which the deletion and placement-consent routes reject. No persona e2e can be set up. | `scripts/ops/seed-staging-personas.mjs:152,196`; `family-deletion.ts:39`; `internal-placement-consent.ts:97` | Antigravity |
| D-03 | P0 | Unified host flag is read as `process.env[CONSTANT]`. Next.js and Expo only inline literal `process.env.NEXT_PUBLIC_…` reads, so the browser always sees it off. In delegate mode the host also renders none of the test ids the e2e asserts. | `apps/web/src/components/learner/studio/LearningStudioHost.tsx:47-53` | Antigravity |
| D-04 | P0 | The default baseline (discovery player) bypasses the finalizer, policy v2, D2 placement consent and the hydrated clone worker. | `AdaptiveBaselineRunner.tsx:2214`; `discovery-player.ts:37-52` | Antigravity |
| D-05 | P1 | Under policy 2, v2 bands are served at finalize before parent consent. | `curriculum-alignment.ts:263`; `baseline-finalizer.ts:911` | Antigravity |
| D-06 | P1 | `approve_discovery_brain` writes `brain_states` directly with template supports and no interests or IEP data. There are still three brain writers. RLS is ENABLE, not FORCE. | `0433_discovery_brain_release.sql:222-235`; `0460_brain_states_rls_enable.sql` | Antigravity |
| D-07 | P1 | Studio `/prepare` builds a lesson envelope with `allPassed: true` and every accommodation `verified: true`, without running the checks. | `services/learning-svc/src/routes/lesson-studio.ts:620-672` | Antigravity |
| D-08 | P1 | Difficulty variations (smaller step, later start, same level with supports) keep the old band and write data nothing reads. Only 2 of 4 kinds are offered. Follow-up declines live in memory. The stretch limit uses a client-supplied enrolled band. | `recommendation-svc/src/services/apply-persistence.ts:528-540`; `routes/recommendations.ts:208,361,992` | Antigravity |
| D-09 | P1 | Offline reserve never read: `getCachedReserveEnvelopeFromWorker` (web) and `openNextOfflineEnvelope` (mobile) have no callers. Mobile flush sends `learnerId: accountId`. | `apps/mobile/src/lib/offline.ts:316` | Antigravity |
| D-10 | P1 | Explainer render worker not published or deployed; owned TTS endpoint `/api/ai/v1/speech/synthesize` not served. | `ci.yml:1987`; `packages/lesson-media-render/src/narration-provider.ts:180` | Antigravity |
| D-11 | P1 | CSV roster import creates no learner, seat, plan assignment or teacher link. The learner insert in `school.ts` happens outside the seat transaction. | `admin-svc learner-import-store.ts:257-326`; `identity-svc school.ts:1345-1415` | Antigravity |
| D-12 | P1 | SIS class sync links each teacher to every learner at the school. Non-UUID ids are dropped silently. | `roster-core.ts:629-690`; `roster-teacher-links.ts:113-116` | Antigravity |
| D-13 | P1 | Silent fallbacks to the Free plan (rule 3): `learner-plan.ts` `catch {}`, the `skipped` seat claim, swallowed seat errors, and teacher-added students with no seat. | see section 2 | Antigravity |
| D-14 | P1 | No district-approver path for brain approval of a learner without a parent. | `services/brain-svc/.../brain.py:646-659` | Antigravity |
| D-15 | P1 | tutor-svc and learning-svc pick the IEP plane only from the per-tenant override, ignoring the environment default; lessons and staff can read different stores. | `tutor-svc iep-plane.ts:24`; `learning-svc generation-learner-context.ts:211` | Backend |
| D-16 | P1 | No voucher redemption UI or `/redeem` page. Vouchers entered in the coupon box return 500 `invalid_coupon_duration`. Seat assigned before the single-use counter, outside a transaction. | `coupons.ts:917-919`; `sponsor-vouchers.ts:189,372-450` | Antigravity |
| D-17 | P1 | The e2e specs cannot prove the steps: they assert test ids live routes do not render; Playwright video and trace are off; mobile acceptance flows are excluded from Maestro config and every workflow; S3 "live" is met by a replay timer. | `e2e/persona/*`; `adaptive-persona.spec.ts`; Maestro `config.yaml:5` | Codex |
| D-18 | P1 | Participation and accommodation gates are softened: AAC selections count as production; legacy authored lessons pass below 40% on an advisory note; `not_run` shows as passed; `strictUnknown` never passed. | `participation-gate.ts:55,85`; `served-lesson-gate.ts:412`; `envelope-gate-runner.ts:840` | Devin |
| D-19 | P1 | The wiring gate diffs only against `HEAD~1`. Against `da1ead040` it fails with 11 unwired exports, including `choice-shuffle.ts`. | `.github/workflows/adaptive-persona-release-gate.yml:226` | Antigravity |
| D-20 | P1 | `audit:no-hosted-sdk-imports` fails at P0: "hosted-provider SDK imported in application code (only ai-svc's governed gateway may)" on the test bridge's `import anthropic`. The gate and decision D7 conflict: either route the bridge through the governed gateway module or register it as an allowed gateway. It is one of 13 gates failing in `run-all-audits`, unchanged before and after this lane's changes. | `services/ai-svc/src/ai_svc/services/anthropic_test_bridge.py:49` | Antigravity |
| D-21 | P2 | Test-bridge price table is wrong for current models: Opus 5.5 $5/$25 (actual $4/$20), Sonnet 5.5 $3/$15 (actual $2/$10), Haiku 5.5 $1/$5 (actual $0.10/$0.50). Cache tokens and fallback billing are excluded, and the ledger is per pod and in memory, so the cap is unreliable. `_VALID_EFFORTS` lacks `xhigh`. | `services/ai-svc/src/ai_svc/services/anthropic_test_bridge.py:79-87,299,605-608` | Antigravity |
| D-22 | P2 | Hard-coded English on Spanish-persona paths (brain-build narration, Studio host, feedback, parent homework, sponsor copy). | see section 2 | Antigravity |
| D-23 | P1 | Placement consent uses the D3 difficulty rule, so a district teacher, or a caregiver on a family or sponsored account, can approve a placement change. The owner decision (section 5) requires parent-only for placement. | `services/recommendation-svc/src/services/difficulty-approvers.ts:189-221` (`isPlacementConsent` only affects the fail-closed path) | Antigravity |

## 5. Owner decision (recorded 2026-11-27)

**Placement changes (D2) need a parent's consent in every enrollment type.** The owner confirmed that the red-team docs hold: the D3 rule (teacher or parent for district learners; parent or caregiver for family and sponsored learners) applies to difficulty changes only. The J4 fix prompt said placement "follows D3"; it is corrected on `wip/claude-phase1`, and so is the BACKEND prompt in the handoff.

**What follows for a learner with no parent on record:** placement stays where it is until a parent is linked and consents. District staff see "parent consent needed" with a way to invite the parent. Brain approval is a separate approval: such a learner is brain-approvable by their district approver (S11, D-14).

The code does not follow this yet: D-23.

## 6. Re-verification

Re-run this ledger when the owning agents report fixes for D-01 to D-19. A step moves to "done" only when its e2e passes on staging with a recording, the trace in this ledger still holds, and the failure modes in section 2 fail visibly. The platform is "works in staging" only when S1-S16 are done and the persona gate and Studio matrix are green on two consecutive runs.
