# Learner experience: service → UI state table

Status: implemented frontend contract `learner-outcome/1`; backend requests below are **not shipped contracts**.
Source of truth: `apps/web/src/lib/lesson-shell/learnerOutcome.ts`, shared by web and mobile.
This document describes code and automated assertions, not live-service or device certification.

## Reading the table

Priority: interrupted → unavailable → Pre-K not observed → bridge → phase → limited evidence → ready.
Rows are evaluated in resolver order; the support equivalent row is a documented pass-through.
A bridge role wins over phase (the output still preserves `phase`). A gate wins over bridge.
Unknown readiness reason strings fail closed **before** recognized gates; all raw reasons remain adult-only.
For recognized gate reasons, the first matching reason in service order wins.

Message cells are relative to `learnerOutcome.`; `<reason>`, `<status>` and `<purpose>`
mean the exact service string listed in that row. Multiple alternatives pair in order.
Actions are the exact closed `LearnerAction` union names; secondary actions are parenthesized.
Every row's adult reason is `learnerOutcome.adult.<reason>` (the message suffix), plus
the role/section noted. Adult explainers consume **SessionAdaptiveSummary separately**,
not a locally synthesized summary from the learner outcome.

The English wording is defined in `apps/web/messages/en.json#learnerOutcome` and
`apps/mobile/src/messages/en.json#learnerOutcome`, with matching translations in all ten locales.
**The same message/action keys apply to all four registers today**; there are no invented
register-specific translations. The four explicit columns record that fact, not four distinct copy sets.
Pre-K/K–2 add an icon and ≥64 target; g38 is standard; g912 uses quieter actions.
Unknown enrolled grade → null register, not a guessed age. Enrolled PRE_K/K–2/3–8/9–12
map through the existing presentation parser; ADULT → null.

Component aliases (each row uses the pair in its Component column):
- **L**: web `apps/web/src/components/learner/lesson-shell/LearnerNextStep.tsx`;
  mobile `apps/mobile/src/components/LearnerNextStepNative.tsx`.
- **P**: web `apps/web/src/components/learner/lesson-shell/LessonPhaseStrip.tsx`;
  mobile `apps/mobile/src/components/LessonPhaseStripNative.tsx`.
- **A**: web `apps/web/src/components/adaptive/LessonEvidenceExplainer.tsx`;
  mobile `apps/mobile/src/components/LessonEvidenceExplainerNative.tsx`.
L is the reusable renderer, **not a claim that every row has a mounted host action**.
Hosts pass supported actions only. Live phase/evidence uses P; all adult sections use A.

Test aliases:
- **U**: `apps/web/src/lib/lesson-shell/__tests__/learnerOutcome.test.ts`
  (all versioned JSON files plus explicit unit overrides).
- **S**: `apps/web/src/components/learner/lesson-shell/LearnerOutcomeSurfaces.test.tsx`.
- **J**: `apps/web/src/components/learner/lesson-shell/learner-experience-journeys.test.tsx`.
- **A-test**: `apps/web/src/components/adaptive/LessonEvidenceExplainer.test.tsx`.
- **N**: `apps/mobile/src/__tests__/components/learner-outcome-native.test.tsx`.
- **N-adult**: `apps/mobile/src/__tests__/components/lesson-evidence-native.test.tsx`.

Fixture names below are relative to `docs/adaptive-learning/fixtures/learner-experience/`.
An explicitly stated **override** is test input derived from that base file, not an additional JSON
file or an assertion that every parameter combination has a dedicated journey.
Some U cases construct equivalent service slices directly rather than reading the named base file.
All adult sections also have A-test/N-adult coverage; J seeds independent typed adult summaries.

## Resolver decision branches

| Service field/value (after earlier branches) | Kind | Pre-K message / action | K–2 message / action | 3–8 message / action | 9–12 message / action | Adult reason suffix / section | Web + mobile | Fixture file / override | Test file alias |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sync=offline  /  syncing | interrupted | `interrupted.offline / syncing` / `keep_place_and_retry` | `interrupted.offline / syncing` / `keep_place_and_retry` | `interrupted.offline / syncing` / `keep_place_and_retry` | `interrupted.offline / syncing` / `keep_place_and_retry` | `adult.offline / syncing`; — | L + A | offline-mid-answer.json | U, S, J (offline) |
| resume.status=unavailable; reason=completed | interrupted | `interrupted.completed` / `continue` | `interrupted.completed` / `continue` | `interrupted.completed` / `continue` | `interrupted.completed` / `continue` | `adult.completed`; — | L + A | resume-completed.json | U, S, J |
| resume.status=unavailable; reason=ended  /  expired  /  not_found  /  different_tutor  /  different_mode | interrupted | `interrupted.<reason>` / `start_fresh` | `interrupted.<reason>` / `start_fresh` | `interrupted.<reason>` / `start_fresh` | `interrupted.<reason>` / `start_fresh` | `adult.<reason>`; — | L + A | paused-saved-session.json + refusal override (no dedicated refusal JSON) | U; J (expired, grades 9/12) |
| resume.status=paused | interrupted | `interrupted.paused` / `resume (+ start_fresh)` | `interrupted.paused` / `resume (+ start_fresh)` | `interrupted.paused` / `resume (+ start_fresh)` | `interrupted.paused` / `resume (+ start_fresh)` | `adult.paused`; — | L + A | paused-saved-session.json | U, S, J (Pre-K) |
| readinessV2.reasons contains unknown string (before recognized gates) | unavailable | `unavailable.unknown_reason` / `check_later` | `unavailable.unknown_reason` / `check_later` | `unavailable.unknown_reason` / `check_later` | `unavailable.unknown_reason` / `check_later` | `adult.unknown_reason`; raw reasons retained, no responsible role | L + A | unknown-readiness-reason.json | U, S |
| supports.readiness.status=blocked_recoverable | unavailable | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `adult.required_accommodation_unavailable`; educator; accommodations/access barrier | L + A | ready-with-activity.json + support override | U, J (Grade 5) |
| readinessV2.reasons includes baseline_required | unavailable | `unavailable.baseline_required` / `baseline` | `unavailable.baseline_required` / `baseline` | `unavailable.baseline_required` / `baseline` | `unavailable.baseline_required` / `baseline` | `adult.baseline_required`; — | L + A | baseline-required.json | U, S |
| readinessV2.reasons includes consent_required  /  not_entitled | unavailable | `unavailable.consent_required / not_entitled` / `request_adult_help` | `unavailable.consent_required / not_entitled` / `request_adult_help` | `unavailable.consent_required / not_entitled` / `request_adult_help` | `unavailable.consent_required / not_entitled` / `request_adult_help` | `adult.consent_required / not_entitled`; family | L + A | consent-required.json; not_entitled is a U override | U, S; J (consent) |
| readinessV2.reasons includes support_not_ready | unavailable | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `adult.required_accommodation_unavailable`; educator; accommodations/access barrier | L + A | grade7-bridge-removed-support-missing.json | U, S |
| prepareStatus=baseline_required (derived not_assessed) | unavailable | `unavailable.baseline_required` / `baseline` | `unavailable.baseline_required` / `baseline` | `unavailable.baseline_required` / `baseline` | `unavailable.baseline_required` / `baseline` | `adult.baseline_required`; — | L + A | ready-with-activity.json + prepare override | U |
| prepareStatus=tutor_unavailable (derived model_outage) | unavailable | `unavailable.tutor_unavailable` / `keep_place_and_retry` | `unavailable.tutor_unavailable` / `keep_place_and_retry` | `unavailable.tutor_unavailable` / `keep_place_and_retry` | `unavailable.tutor_unavailable` / `keep_place_and_retry` | `adult.tutor_unavailable`; operator | L + A | ready-with-activity.json + prepare override | U, J |
| prepareStatus=empty_curriculum (derived curriculum_missing) | unavailable | `unavailable.empty_curriculum` / `request_adult_help` | `unavailable.empty_curriculum` / `request_adult_help` | `unavailable.empty_curriculum` / `request_adult_help` | `unavailable.empty_curriculum` / `request_adult_help` | `adult.empty_curriculum`; educator | L + A | ready-with-activity.json + prepare override | U |
| prepareStatus=resume, without saved progress slice (derived gated) | unavailable | `unavailable.resume` / `check_later` | `unavailable.resume` / `check_later` | `unavailable.resume` / `check_later` | `unavailable.resume` / `check_later` | `adult.resume`; operator | L + A | empty-input.json + prepare override | U |
| prepareStatus=subscription_needed  /  weekly_limit_reached  /  learner_inactive | unavailable | `unavailable.<status>` / `request_adult_help` | `unavailable.<status>` / `request_adult_help` | `unavailable.<status>` / `request_adult_help` | `unavailable.<status>` / `request_adult_help` | `adult.<status>`; family | L + A | ready-with-activity.json + prepare override | U |
| prepareStatus=support_unavailable | unavailable | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `unavailable.required_accommodation_unavailable` / `request_adult_help` | `adult.required_accommodation_unavailable`; educator; accommodations/access barrier | L + A | ready-with-activity.json + prepare override | U |
| prepareStatus=content_variant_unavailable | unavailable | `unavailable.content_variant_unavailable` / `request_adult_help` | `unavailable.content_variant_unavailable` / `request_adult_help` | `unavailable.content_variant_unavailable` / `request_adult_help` | `unavailable.content_variant_unavailable` / `request_adult_help` | `adult.content_variant_unavailable`; educator | L + A | ready-with-activity.json + prepare override | U |
| prepareStatus=missing_brain | unavailable | `unavailable.missing_brain` / `request_adult_help` | `unavailable.missing_brain` / `request_adult_help` | `unavailable.missing_brain` / `request_adult_help` | `unavailable.missing_brain` / `request_adult_help` | `adult.missing_brain`; operator | L + A | ready-with-activity.json + prepare override | U |
| readinessV2.state=preparing | unavailable | `unavailable.preparing` / `check_later` | `unavailable.preparing` / `check_later` | `unavailable.preparing` / `check_later` | `unavailable.preparing` / `check_later` | `adult.preparing`; — | L + A | preparing.json | U, S |
| readinessV2.state=unavailable / locked; reasons empty | unavailable | `unavailable.unavailable / locked` / `check_later` | `unavailable.unavailable / locked` / `check_later` | `unavailable.unavailable / locked` / `check_later` | `unavailable.unavailable / locked` / `check_later` | `adult.unavailable / locked`; — | L + A | ready-with-activity.json + state/reasons override (suggested input, not a standalone fixture) | No dedicated assertion; U/S cover related gates |
| readinessV2.state=unavailable  /  locked; recognized reasons remain (e.g. no_inventory, objective_unaligned, model_unqualified; not placement_deferred alone) | unavailable | `unavailable.<first reason>` / `request_adult_help` | `unavailable.<first reason>` / `request_adult_help` | `unavailable.<first reason>` / `request_adult_help` | `unavailable.<first reason>` / `request_adult_help` | `adult.<first reason>`; educator | L + A | ready-with-activity.json + state/reasons override | U |
| prekLevel=not_observed | prek_not_observed | `prek_not_observed.not_observed` / `try_another_play (+ end_activity)` | `prek_not_observed.not_observed` / `try_another_play (+ end_activity)` | `prek_not_observed.not_observed` / `try_another_play (+ end_activity)` | `prek_not_observed.not_observed` / `try_another_play (+ end_activity)` | `adult.not_observed`; not_observed, no score | L + A | prek-not-observed.json | U, S, J; native N (not mounted from a learner event) |
| lessonGoal.role=bridge OR step.objectiveRole=bridge; no step | bridge | `bridge.bridge` / `start_bridge` | `bridge.bridge` / `start_bridge` | `bridge.bridge` / `start_bridge` | `bridge.bridge` / `start_bridge` | `adult.bridge`; why: bridge/prerequisites; no target credit | L + P + A | grade7-science-bridge.json | U, S, J |
| lessonGoal.role=bridge OR step.objectiveRole=bridge; step present | bridge | `bridge.bridge` / `continue` | `bridge.bridge` / `continue` | `bridge.bridge` / `continue` | `bridge.bridge` / `continue` | `adult.bridge`; why: bridge/prerequisites; no target credit | L + P + A | grade7-science-bridge.json + step override | U, J |
| step.purpose present; answer access barrier | phase | `phase.access_barrier` / `keep_place_and_retry` | `phase.access_barrier` / `keep_place_and_retry` | `phase.access_barrier` / `keep_place_and_retry` | `phase.access_barrier` / `keep_place_and_retry` | `adult.access_barrier`; educator callout in summary; resolver role remains null | L + P + A | grade5-access-barrier.json | U, S, J |
| step.purpose=entry_check  /  teaching  /  practice  /  independent_check  /  retention  /  transfer  /  reflection; target goal + previousRole=bridge | phase | `phase.<purpose>` / `return_to_goal` | `phase.<purpose>` / `return_to_goal` | `phase.<purpose>` / `return_to_goal` | `phase.<purpose>` / `return_to_goal` | `adult.<purpose>`; purpose; explicit target, never inferred | L + P + A | grade7-science-bridge-reentry.json + step override | U purpose and re-entry separately; no dedicated combined journey |
| step.purpose=entry_check  /  teaching  /  practice  /  independent_check  /  retention  /  transfer  /  reflection; otherwise | phase | `phase.<purpose>` / `continue` | `phase.<purpose>` / `continue` | `phase.<purpose>` / `continue` | `phase.<purpose>` / `continue` | `adult.<purpose>`; purpose + evidence sections | L + P + A | guided-phase.json; grade1-pair-assisted.json; grade1-pair-independent.json; grade9-course-transfer.json | U (all seven); S; J (practice, independent, transfer) |
| prepareStatus=placement_deferred OR readinessV2.reasons includes placement_deferred after earlier gates | limited_evidence | `limited_evidence.placement_deferred` / `start_lesson` | `limited_evidence.placement_deferred` / `start_lesson` | `limited_evidence.placement_deferred` / `start_lesson` | `limited_evidence.placement_deferred` / `start_lesson` | `adult.placement_deferred`; estimate pending; no measured placement | L + A | placement-deferred.json | U, S |
| readinessV2.state=practice_only after gates/phase (objective_unaligned may explain availability) | limited_evidence | `limited_evidence.practice_available` / `practice` | `limited_evidence.practice_available` / `practice` | `limited_evidence.practice_available` / `practice` | `limited_evidence.practice_available` / `practice` | `adult.practice_available`; practice is available rather than an objective lesson; no assessment inference | L + A | practice-only.json | U, S |
| answer not counted, no higher branch; accessBarrier present OR validity=access_barrier | limited_evidence | `limited_evidence.access_barrier` / `keep_place_and_retry` | `limited_evidence.access_barrier` / `keep_place_and_retry` | `limited_evidence.access_barrier` / `keep_place_and_retry` | `limited_evidence.access_barrier` / `keep_place_and_retry` | `adult.access_barrier`; access barrier, counted=false | L + A | grade5-access-barrier.json minus step (unit override) | U, S evidence; J live phase |
| answer counted=false / unscored / guided or supported; no higher branch | limited_evidence | `limited_evidence.not_counted` / `practice` | `limited_evidence.not_counted` / `practice` | `limited_evidence.not_counted` / `practice` | `limited_evidence.not_counted` / `practice` | `adult.not_counted`; not independent mastery | L + A | unscored-answer.json; grade1-pair-assisted.json minus step | U, S |
| lessonGoal.role=target AND previousRole=bridge; no higher branch | ready | `ready.return_to_goal` / `return_to_goal` | `ready.return_to_goal` / `return_to_goal` | `ready.return_to_goal` / `return_to_goal` | `ready.return_to_goal` / `return_to_goal` | `adult.return_to_goal`; why: service serves target again | L + A | grade7-science-bridge-reentry.json | U, S, J |
| prepareStatus=ready OR readinessV2.state=ready (including placement probes with no objective) | ready | `ready.ready` / `start_lesson` | `ready.ready` / `start_lesson` | `ready.ready` / `start_lesson` | `ready.ready` / `start_lesson` | `adult.ready`; objective/why when supplied; evidence may still be pending | L + A | ready-with-activity.json + null objective override; prek-independent.json | U, S; TutorPreviewClient.test.tsx |
| supports.readiness.status=ready_with_equivalent with ready objective (pass-through, not an extra gate) | ready | `ready.ready` / `start_lesson` | `ready.ready` / `start_lesson` | `ready.ready` / `start_lesson` | `ready.ready` / `start_lesson` | `adult.ready`; accommodations did not lower independence | L + A | ready-with-activity.json + required read_aloud/equivalent override | J (Grade 5) |
| No preceding branch; missing readiness/objective (including empty input) | unavailable | `unavailable.pending` / `check_later` | `unavailable.pending` / `check_later` | `unavailable.pending` / `check_later` | `unavailable.pending` / `check_later` | `adult.pending`; explicit pending/unavailable, never zero | L + A | empty-input.json | U, S |

### Evidence subbranches (orthogonal to the winning state)

These run before the decision table; answer evidence takes priority over a Pre-K observation.
They do not manufacture a new score, objective or placement. Message/action remain those of
the winning row for **all four registers**, except the explicit access-barrier override below.
P suppresses an unscored answer's line even if a simultaneous accessBarrier field makes
the resolver report access-barrier evidence; the retry action can still be retained.

| Service field/value, in order | Adult evidence / counted | Learner line/action | Web + mobile | Fixture / test |
| --- | --- | --- | --- | --- |
| answer.validity=access_barrier OR answer.accessBarrier present | access_barrier / false | `evidence.access_barrier`; bridge/phase/limited action becomes keep_place_and_retry | P + L + A | grade5-access-barrier.json; U/S/J/N |
| answer.validity=unscored | none / false | P renders no evidence line | P + A | unscored-answer.json; U/S/N |
| answer.independence=guided / supported | guided / supported; false | `evidence.supported` | P + A | guided-phase.json / grade1-pair-assisted.json; U/S/J/N |
| answer.practice=guided | guided / false | `evidence.supported` | P + A | grade1-pair-assisted.json + practice override; U |
| countsTowardMastery=true AND independence=independent AND validity=valid | independent / true | `evidence.independent` | P + A | grade1-pair-independent.json; U/S/J/N |
| Any other answer | none / false only if explicitly false, otherwise null | no counted claim | P + A | unscored-answer.json + inconclusive override; U/S |
| No answer; prekLevel=not_observed | not_observed / null | neutral another-play/end; never a wrong answer | L + A | prek-not-observed.json; U/S/J/N |
| No answer; prekLevel=prompted / partner_assisted | supported / null | winning message, no counted claim | L + A | prek-prompted.json / prek-partner-assisted.json; U/S |
| No answer; prekLevel=independent | independent / null | winning message, **not counted=true** | L + A | prek-independent.json; U/S |
| No answer or observation | pending / null | winning message | L + P + A | ready-with-activity.json; U/S |

### Adult evidence sections

A/A-test/N-adult cover: official target/enrolment grade/standards; working band/bridge
skills/kind/planned range; bridge no-credit and service-controlled return; independent vs
supported (hint_or_scaffold/access_barrier/prerequisite_gap/emerging) vs uncertain observations;
separate accommodations (“did not lower independence”); policy version; served role and
explicit not-yet-verified state; localized completion date; nextChanges; transfer/retention
tracked:false with server note; educator-owned access-barrier callout and not-counted attempt.
Missing optional values remain pending/unavailable, not fabricated zeros; null contract says
“No instruction contract recorded for this session”.

## Mounted journeys and host boundaries

- Web StagesClient/TutorPreviewClient and mobile Tutors/TutorPreview render non-ready V2 states.
  Baseline uses the existing baseline route; start/practice use existing prepare/start controls.
  Unsupported actions are omitted, not dead buttons. Web has existing help-center wiring;
  mobile does not invent a learner help route.
- Web LessonShellClient and mobile TutorStage host P beside existing goal/why content.
  They suppress duplicate bridge copy. Completion uses the completed-resume continuation and
  existing summary.nextUp text; neither host fabricates a target role.
- Web adult pages: parent learner/session review and teacher student adaptive view.
  Parent role + guardian relationship and teacher role + service learner access remain existing gates.
  Mobile: parent SessionReview and GuardianProgress's LatestSessionEvidenceSection in AdaptiveDomain.
  No new data route or authorization mechanism was introduced.
- J exercises the reusable real components and action callbacks with service slices, **not**
  a new player, route navigation, network transport or persisted multi-session simulation.
  Existing host tests remain the mounting/flow evidence (StagesClient, TutorPreviewClient,
  LessonShellHonesty; mobile tutor-discovery-w1, entry-check-offer, lessonShellHostWiring,
  session-review, TeachingStudioNative, readiness-states-flows).

## Accessible combinations verified (automated tests, not assistive-device certification)

| Combination | What tests actually assert | Evidence / limits |
| --- | --- | --- |
| Every versioned outcome × prek/k2/g38/g912 on web | Heading/section association, status role + polite live region; supported action callbacks; focus-visible and motion-reduce classes; young min-h-16 | S; callback uses click(), **not Tab/Enter/Space** |
| Changing web outcome | Live-region content changes without missing translations | S; no real screen reader exercised |
| Pre-K saved play → not-observed component | Resume/start-fresh callbacks, young targets, neutral another-play/end copy and no score/wrong text | J; not-observed input is a fixture, not a shipped learner event |
| Same-grade supported vs independent | Different evidence lines with unchanged enrolled grade; independent/support sections remain separate | J |
| Mobile all four registers + not-observed; seven kinds | Header role/polite region; available-action filtering and press callback; young minHeight ≥64; maxFontSizeMultiplier absent on header | N; native Pressable code also sets minWidth; no device measurement or OS font-size exercise |
| Reduced motion | Web motion-reduce classes; native component exercised with useReducedMotion mocked true | S/N; no OS preference-toggle or animation timing assertion |
| Read-aloud | Provided callback receives translated message; unsupported speech control omitted when no callback | S/N; no audible playback verification |
| Keyboard/focus | Native web button semantics and visible-focus class contract only | S; focus order, focus restoration and actual keyboard operation **not tested** |
| Font scaling | No explicit header maxFontSizeMultiplier in native assertion; implementation does not disable scaling | N; large-font layout, clipping and dynamic text sizing **not visually/device verified** |
| Adult explanations | Semantic headings/sections; separate barrier callout label; true missing/null/failed-read states | A-test/N-adult; no screen reader traversal test |

Run J: `cd apps/web && pnpm exec vitest run src/components/learner/lesson-shell/learner-experience-journeys.test.tsx`.
Full web check: `cd apps/web && pnpm exec vitest run`.
Mobile command references (phase 4): `cd apps/mobile && npm test && npm run test:components`.

## Known limits

1. No structured prerequisite re-entry receipt, and nextUp is display text. The resolver needs
   target role + explicit previousRole=bridge; completion hosts cannot infer either from prose.
   A-test's service-controlled return wording is not a scheduling prediction.
2. No learner-side Pre-K not_observed event. Adult observations and K-step skip are not evidence
   of a wrong response or automatic non-observation. The neutral outcome is fixture/component
   tested but not speculatively mounted from skips.
3. Register copy is currently shared across registers; visual treatment/target size differs.
   Read-aloud requires a host callback; it is not universally mounted.
4. Adult evidence and learner outcome are separate service projections. Tests seed both; they
   do not prove live consistency, authorization enforcement or API availability.
5. No new retention/transfer evidence is calculated. tracked:false stays “pending — not tracked yet”.
   Null fields do not mean zero; independent labels without valid counted evidence do not prove mastery.
6. Not every resolver parameter combination has a dedicated fixture/journey; explicit overrides
   and uncovered combinations are labeled above. The named suite is component integration, not E2E.
7. No browser/device screenshots, keyboard traversal, actual screen reader, OS font scaling,
   audible speech or live-service checks have been performed in these phases.
8. See [backend requests](contract-requests/learner-experience-backend.md) for proposed contracts;
   they must not be treated as current capabilities.
