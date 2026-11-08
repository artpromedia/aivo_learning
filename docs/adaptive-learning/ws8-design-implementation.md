# Workstream 8 — design handoff implementation (web · mobile · admin)

Source: the design handoff package (`HANDOFF.md` + the five boards: web,
mobile, tablet, admin, package) supplied after PR 1. This document maps every
drawn surface to the route, component and **stored read model** it renders,
lists what was deliberately not built, and records what was verified.

The rule from the handoff is kept everywhere: **views render stored truth
only.** No surface scores, infers, blends or estimates on its own. Every value
on screen is labelled by what it is (measured / reported / inferred /
provisional / not assessed; target / bridge / unbound; independent /
supported), and nothing introduces a global level, a mental age or a single
mastery percentage.

The five release states stay separate (see
[operator-handoff-pr1.md](./operator-handoff-pr1.md)): everything below is
**source implemented** and **unit / integration tested on this branch**. None
of it is serving-qualified, production-authorized, or outcome-measured.

---

## 1 · Read models added to learning-svc (the only source the views use)

| Endpoint | Builder | Returns |
|---|---|---|
| `GET /api/learning/learners/:learnerId/adaptive/domains` | `buildDomainSummary` | one row per tutor domain: evidence class + basis, independent/supported skill counts, `targetStatus`, target grade, objective grade band, `entryCheck: not_applicable \| planned_not_available`; invariants block (`noGlobalLevel`, `noMentalAge`, `noMasteryPercent`) |
| `GET /api/learning/learners/:learnerId/adaptive/domains/:tutorSlug` | `buildDomainDetail` | target card (status, authority, version, unit, bridge skills, bound skill, reading demand, required accommodations, language, contract digest), independent vs supported skill tiles, estimate (`confidenceTier`, evidence volume vs `PROGRESSION_POLICY`, `exactGradeEquivalent.shown: false` with reason), next checks (`scheduled: false`), the evidence ledger (`counted: true` per row), recent sessions, stored explanations |
| `GET /api/learning/learners/:learnerId/sessions/:sessionId/adaptive-summary` | `buildSessionAdaptiveSummary` | independent / supported (with reason) / uncertain triad, `nextChanges` (keep · fade_reversible · restore · check · unchanged), `lastingVsDone` (`retention`/`transfer` are `tracked: false`), recent changes incl. regression lines, contract + conformance |
| `GET /api/learning/learners/:learnerId/adaptive/sessions/latest-summary?tutor=` | same | latest completed session for the learner (optionally per tutor); 404 code when none |
| `GET /api/learning/admin/adaptive/conformance?days=` | `summarizeConformance` | tenant-scoped counts: sessions served, contract-bound, served role split, fully verified, hard failures, by source, by fallback reason, cache hits with original receipt; `webLocalPrepareUses.observable: false` and `crossTenantCacheReads.byConstruction: 0` are reported as such, never as measured zeros |

Files: `services/learning-svc/src/services/adaptive-domain-view.ts`,
`services/learning-svc/src/routes/adaptive.ts` (tenant-scoped, role-guarded),
tests `services/learning-svc/tests/adaptive-domain-view.test.ts`.

The learner lesson goal (design E) rides the existing prepare response:
`PrepareLessonResponse.lessonGoal = { goal, warmUp, role, supports }` built in
`services/learning-svc/src/routes/lesson-shell.ts` from the bound
`CurriculumTarget` and the conformance verdict. The type lives in
`packages/lesson-shell/src/types.ts`.

Policy inputs used by the estimate confidence tiers were added to
`PROGRESSION_POLICY` (`estimateModerateMinIndependentItems`,
`estimateConfidentMinIndependentItems`) and remain pending owner approval like
the rest of the K-12 thresholds (now carried in `progression-policy/2`, whose only addition is the owner-approved PreK observation rule).

Shared API clients (web and mobile both import them):
`apps/web/src/lib/api/adaptive-learning.ts` →
`listAdaptiveDomains`, `getAdaptiveDomain`, `getSessionAdaptiveSummary`,
`getLatestSessionAdaptiveSummary`, `getAdaptiveConformance`.

---

## 2 · Screen → route → component map

### Web (`apps/web`)

| Design | Route | Components | Reads |
|---|---|---|---|
| A · Parent intake (split note: what parents report vs what AIVO measures) | `/onboarding/assessment` | `onboarding/assessment/page.tsx` `splitNote` block above both runners | copy only; no new reads |
| B · Care-team status (privacy rule, "did not wait" for optional invitees) | `/parent/learners/[learnerId]/team` | `team/page.tsx` | existing team reads |
| D · Virtual Brain by domain (list) | `/parent/learners/[learnerId]/brain-profile` | `components/adaptive/BrainDomainListCard.tsx` above `BrainProfileSummary` | `listAdaptiveDomains` |
| D · Domain detail | `/parent/learners/[learnerId]/brain-profile/[domain]` (new) | `brain-profile/[domain]/page.tsx` → `DomainPanels.tsx` (`TargetObjectiveCard`, `SkillTilesPanel`, `EstimateCard`, `NextChecksList`, `WhyPanel`) + `chips.tsx` | `getAdaptiveDomain` |
| E · Learner lesson goal card + warm-up chip | `/learner/stage/[tutorId]` (lesson shell) | `learner/lesson-shell/GoalCard.tsx` rendered by `LessonShellClient.tsx`; `useLessonSession.ts` exposes `lessonGoal` | `lessonGoal` on prepare |
| E · Contract sidecar (QA / internal) | same | `learner/lesson-shell/ContractSidecar.tsx`, off unless `NEXT_PUBLIC_AIVO_CONTRACT_SIDECAR=1` | prepare response |
| F · Adult progress (last lesson evidence) | `/parent/learners/[learnerId]/progress` | `components/adaptive/LatestSessionEvidence.tsx` → `SessionPanels.tsx` (`SessionHeader`, `EvidenceTriad`, `NextChangeList`, `LastingVsDone`, `RecentChanges`, `PermissionLanes`) above the mastery grid in `ProgressView.tsx`; `?session=` opens a specific session | `getLatestSessionAdaptiveSummary` / `getSessionAdaptiveSummary` |
| G · Recovery / access | lesson shell | `LessonStateScreen.tsx`: `empty_curriculum` + `reason: objective_unverified` and `tutor_unavailable` + `reason: learning_service_unavailable` get honest reason-specific copy | existing state payloads |
| Admin 1 · Coverage matrix | `/admin/district/adaptive` | `components/admin/adaptive/CoverageMatrix.tsx` | `@aivo/serving-coverage` (CI-synced copies of the governed matrix, `MODEL_PROGRAM_TRUTH`, release evidence) |
| Admin 2 · Cell evidence | `/admin/district/adaptive?cell=<tutor>` | `CellEvidenceDetail` | same |
| Admin 2 · Conformance | same page | `ConformancePanel.tsx` (7-day window) | `getAdaptiveConformance` |
| Admin 4 · Release evidence | `/admin/evidence?program=adaptive-promise` | `ReleaseEvidencePanel.tsx` | `ADAPTIVE_PROMISE_RELEASE_EVIDENCE` (unexecuted rows render as not run, never as passed) |

Chip vocabulary (`components/adaptive/chips.tsx`): `EvidenceClassChip`,
`LessonRoleChip`, `TargetStatusChip`, `ConfidenceTierChip`,
`EvidenceVolumeMeter`, `ContentSourceChip`. Each chip reads one stored field
and nothing else.

### Mobile (`apps/mobile`, shared `lib/api` + shared message catalog)

| Design | Screen | Component | Reads |
|---|---|---|---|
| D · By-domain section + expand-in-place detail | `ParentBrainProfile` ("brain-profile"; deep link `learners/[learnerId]/brain-profile/[domain]` opens that tutor) | `components/AdaptiveDomain.tsx` → `AdaptiveDomainSection` | `listAdaptiveDomains`, `getAdaptiveDomain` |
| E · Goal card + warm-up chip; reason-specific recovery copy | `TutorStage` → `lessonShell.tsx` `WelcomeCard` / `SystemStateCard` | `lessonGoal` prop threaded from the session | prepare response |
| F · Last-lesson evidence above the mastery grid | `GuardianProgress` | `LatestSessionEvidenceSection` | `getLatestSessionAdaptiveSummary` |

Route parity: `routeParity.ts` carries the new dynamic route and
`navigation/destinationContracts.ts` declares that `ParentBrainProfile`
consumes `params.domain` (the strict parity audit and the runtime route
contract test both pass).

### Tablet

Per HANDOFF §tablet rules the medium-class layouts are the responsive
web/mobile layouts; no tablet-specific code was added.

---

## 3 · i18n

160 new keys under `adaptive.*`, `learner.lesson.goal.*`,
`learner.lesson.states.{objectiveUnverified*,serviceUnavailable*}`,
`team.hub.{didNotWait,privacyRule}` and `onboarding.assessment.split.*`, added
to all ten catalogs (`en, es, fr, de, pt, ar, hi, ja, ko, zh`) with real
translations. Three ICU-only templates (`{authority}`, `{unit}`, `{n} min`)
were added to `identicalAllowed` in `packages/i18n-contract/locales.json`.
`node scripts/i18n-audit.mjs` → PASS, 0 findings, 0 EN-identical backlog.

---

## 4 · Deliberately not built (HANDOFF §12 and scope)

| Item | Why |
|---|---|
| Admin 3 · teacher objective pinning write path (`/teacher/students/[id]` Curriculum tab) | the write path (pin / unpin an objective, audited) is a curriculum-service change outside the "views render stored truth" scope of this handoff; the read side (authority, version, "pinned via", "AIVO default sequence · not yet pinned by a teacher") is rendered on D |
| Entry-check learner screen for an unassessed domain | not drawn (§12.1); surfaces report `entryCheck: planned_not_available` honestly instead |
| Lingua language-pair lesson UI | not drawn (§12.2); contract `instructionLanguage` is shown on D and F |
| Nine further tutor interaction surfaces | not drawn (§12.3) |
| Caregiver / therapist lenses of B, D, F | same components; scoped review per role still owed (§12.4) |
| Homework / teacher-assigned entry wording | §12.5, pending wording confirmation |
| Tablet frames, avatar art, adult bridge wording | §12.6–§12.8 |
| Delayed retention / transfer checks | rendered as `scheduled: false` / `tracked: false`; the sequencer does not schedule them yet |

---

## 5 · Verification run on this branch (15 Oct 2026)

| Check | Result |
|---|---|
| `apps/web` `tsc --noEmit` | clean |
| `apps/mobile` `tsc --noEmit` (after `npm ci` in `apps/mobile`) | clean |
| `services/learning-svc` `tsc --noEmit` | clean |
| `apps/web` vitest: lesson-shell, adaptive, parent, serve-policy suites | 111 files · 995 tests pass |
| `packages/pedagogy`, `packages/lesson-shell`, `packages/serving-coverage` vitest | 74 · 377 · 3 pass |
| `services/learning-svc` (`tsx --test`, local Postgres 16): adaptive-domain-view, r02/r03/r04/r07, instruction-contract, all `lesson-shell-*` | 35 + 77 pass |
| `apps/mobile` `npm test` (node test runner, incl. strict read-parity and route-contract audits) | 1271 pass |
| `apps/mobile` jest: brain-profile-center, lesson-chrome, lesson-shell-w2, agent-experience, secure-store outbox | 65 pass |
| `node scripts/i18n-audit.mjs` | PASS |
| `node scripts/check-adaptive-no-bypass.mjs` | PASS |
| `node scripts/ci/check-serving-coverage-sync.mjs` | PASS |
| `node scripts/check-mobile-parity-strict.mjs` | PASS |

**Not done here:** screenshots / screen recordings of the rendered surfaces
(no browser session against a running stack in this environment), the
per-role review pass for caregiver / therapist lenses, and any serving
qualification. Those remain open and are not marked as passed anywhere.
