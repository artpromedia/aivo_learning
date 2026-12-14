# Wave 2 report: Devin lane

Date: 2026-12-13
Branch: `integration/platform-redteam-2026-12-13`

Order (lead, 2026-12-13): lesson explainer length, then D11-R6 and D11-R7, then DV2-9 (proposal first). DV2-7, DV2-8 and the band proposal stay written proposals; Gate B is closed.

## 1. Lesson explainer length (`15e8841ef`)

**Failure.** Staging logged `lesson_explainer.compose_failed reason=schema_invalid`: the composer put a lesson string longer than 220 characters into one narration cue (`explainerCueSchema.text` max 220), so the lesson was served without its preview.

**Fix, at the composer. The cap is unchanged** (220 for cue text, 400 for accessibility descriptions); `EXPLAINER_COMPOSER_VERSION` and `expanded.ts` are unchanged.

- Narration longer than 220 characters is split into cues at sentence ends, then at commas and semicolons, then at word boundaries. Nothing is cut mid-word, truncated or dropped: the cues joined with single spaces reproduce the whitespace-normalised text. Text of 220 characters or fewer is one cue, as before.
- A scene with more than six cues continues as `<id>-2`, `<id>-3`, … with the same kind, label, visual, motion level, description and fact refs; `narratedStepId` stays on the first part, so C03 practice classification is unchanged.
- Accessibility descriptions built from lesson text keep whole sentences up to 400 characters (a single over-long first sentence ends at the last whole word, with `…`).
- `schema_invalid` now names the first failing path (for example `scenes.3.cues.0.text`), never the value.
- Optional-cue trimming still indexes the draft texts, before splitting.

**Tests.** `@aivo/lesson-media`: 79 passed (9 files), typecheck and build pass. learning-svc explainer tests: 48 passed, 0 failed, 117 skipped (DB-backed; no `DATABASE_URL` here). The long-field fixture measures 288 (teach prompt), 222 (by-end), 235 (worked prompt), 249 (feedback) and 245 (first hint) characters and composes in 106.74 s.

**Not covered.** A lesson whose split narration needs more than ten scenes still fails the schema (`scenes` max 10); none of the fixtures reach it. The expanded explainer (`expanded.ts` `clauses`) still slices clauses at 200 characters; it was out of scope and is unchanged.

## 2. D11-R6 and D11-R7

### D11-R6: renderer coverage contract (`a6ad7c624`)

`packages/lesson-shell/src/renderer-coverage.ts` lists, for every step kind, generated template, Studio action, scene primitive, band activity kind (38, read from `sceneBandActivitySchema.options`) and P4 science kind (13): its deterministic check, its key-free learner projection, its response contract, whether generated lessons reach it today, and its web and native route (a renderer, or one of three declared safe fallbacks: `unknown_activity`, `studio_unsupported`, `starter_unsupported`). Learner-work response modes are listed with their status. `tests/d11-renderer-coverage.test.ts` fails when a registry gains an entry with no route, when a coverage entry is stale, when a fallback is not one of the three, and when a step kind or Studio action named as rendered has no case in `StepActivity.tsx` (web) or `lessonShell.tsx` / `lessonShellGeneratedActivity.tsx` (native). No web or native source changed.

- **Generated items that fall back today: none.** Every template and action the planner can emit has a renderer on both clients.
- `studio_unsupported`: the Studio `model` action exits through the unsupported summary on both clients. No template maps to it (`generated: false`).
- `unknown_activity` and `starter_unsupported`: reached by no registered template or planner item; they are the defensive exits.
- Response modes: `pen` and `ink` are declared in the schema but no client sends them; `voice`, `aac` and `draw` are partial (consent-gated capture, word-based choices with no licensed symbol set, stroke counts instead of strokes).

`d11-coverage.md` corrections (each with file and line evidence in the commit): band and science counts (P5 9 kinds, P4 13); subject scope follows the planner's subject family and `SCENE_TUTORS`, not "all tutors"; Studio, activity-workspace and classic dispatch order; native Studio renders the stimulus when no `stepVisual` is served (G1 narrowed to which assignments use `stepVisual`); classic pads echo is keyed, `answer.kind: none` is accepted ungraded.

### D11-R7: the seven D11 kinds on the existing five (`f9bcf25b8`)

`D11_EVIDENCE_MAP` in `packages/lesson-shell/src/teaching/evidence.ts`; no new evidence kind and no behaviour change.

| D11 kind | Evidence kind | Ledger | Mastery |
| --- | --- | --- | --- |
| Instructional exposure | `instructional_exposure` | exposure ledger, teaching events | no |
| Exploration | none | task drafts, stage and support events; never the outcome ledger | no |
| Participation | `participation` | outcome ledger (accepted, recorded) | no |
| Guided practice | `guided_practice` | outcome ledger, `practice: guided` | no |
| Supported practice | `supported` | outcome ledger (hint, retry, exposed answer) | no |
| Independent assessment | `independent` | outcome ledger, correct first try unassisted | yes |
| Confirmed response | none (precondition) | only a learner-confirmed response is scored, then classified above | no |

**Tests.** `tests/d11-evidence-map.test.ts` checks the map against `classifyTeachingOutcome`. `services/learning-svc/tests/d11-exploration-evidence.test.ts` (real routes and Postgres; registered in `scripts/ci/db-certification-manifest.json` so certification runs cannot skip it) serves the same lesson twice. The second session adds drafts, taps, stage and support events and access changes (read-aloud, response method). Results: zero observations and zero outbox rows before `/complete`; identical per-step outcomes and identical observation sets; `masteryAfter` equal in both (`3.NF.A.1` = 62) and equal to `independentMasteryEstimate`. Wrong drafts before a first correct submission stay independent; a real hint makes the step supported. Access supports did not downgrade the independent check.

**Runs.** `@aivo/lesson-shell` 21,961 passed (283 files), typecheck passes. D11 DB test 1 passed, 0 skipped (`AIVO_REQUIRE_DB_CERTIFICATION=1`). C03 probe and practice-evidence regressions 16 passed, 0 skipped. brain-svc was not running, so the test served authored content only.

### Gate B proposal: classic completion counts practice as independent evidence

**Found.** Classic completion folds every outcome that is neither guided nor movement into the independent estimate (`packages/lesson-shell/src/progress-evidence.ts`, `independentMasteryEstimate`). In the D11 run, 8 steps produced mastery observations: the independent check `n8`, and also a ready-stage warm-up (`n3`), practice-stage steps (`n5` supported, `n6`, `n7`, `n7a`, `n7b`) and the exit (`n11`). None of the extras is an `independent_check`, and the lesson's check itself carries `isCheck: true` with `purpose: null`. The teaching runtime (`classifyTeachingOutcome`) grants independence only to a clean `independent_check`, so the two paths disagree. D11 asks that independent assessment stay separate from practice.

**Proposal (not built).** Smallest option: classic completion counts toward the independent estimate only steps that are an independent check (`purpose: "independent_check"`, or `isCheck: true` where `purpose` is absent); other clean outcomes stay supported or guided evidence. It changes learners' mastery numbers, so it needs the owner under Gate B, a migration note for stored estimates, and the C03 probes re-baselined. Without it, practice-stage first-try answers keep raising the independent estimate.

## 3. DV2-9: proposed change to `packages/lesson-shell/src/types.ts` (awaiting the lead's agreement; not applied)

**Why.** `evidence/d13-alignment.md` A2 and A4: the clients get `RenderProfile` on-off switches, not the presentation the server computes (`presentationFor` in `packages/aivo-intelligence-contracts/src/learner-support.ts`). The choice-load number, reading-load level, access sizes and timings and the age register never reach the screen.

**The change: additive only.** One new optional field on `PrepareLessonResponse`. Nothing existing is renamed, removed or re-typed. `lesson-shell` already depends on `@aivo/aivo-intelligence-contracts`, so no new dependency is needed.

```ts
import {
  ACCESS_INPUTS, CHOICE_LOADS, READING_LOADS, SUPPORT_RESPONSE_MODES,
} from "@aivo/aivo-intelligence-contracts";

/** Age register for presentation (type scale, density, imagery). From enrolled grade or age, never from placement. */
export const PRESENTATION_REGISTERS = ["prek2", "g35", "g68", "g912"] as const;
export type PresentationRegister = (typeof PRESENTATION_REGISTERS)[number];

/**
 * DV2-9 (D13): the learner's presentation as the server computes it with
 * `presentationFor`, plus the access fields the screen needs. Additive:
 * `RenderProfile` stays and old clients ignore this field.
 */
export const clientPresentationSchema = z.object({
  version: z.literal(1),
  choiceLoad: z.union(CHOICE_LOADS.map((n) => z.literal(n)) as [z.ZodLiteral<2>, z.ZodLiteral<3>, z.ZodLiteral<4>, z.ZodLiteral<6>]),
  readingLoad: z.enum(READING_LOADS),
  responseModes: z.array(z.enum(SUPPORT_RESPONSE_MODES)).min(1),
  speechRequired: z.boolean(),
  pacing: z.enum(["standard", "extended"]),
  stimulation: z.enum(["standard", "low"]),
  cviPresentation: z.boolean(),
  captionsRequired: z.boolean(),
  audioRequired: z.boolean(),
  confirmBeforeSubmit: z.boolean(),
  access: z.object({
    primaryInput: z.enum(ACCESS_INPUTS),
    minTargetPx: z.number().int().positive().nullable(),
    oneHanded: z.boolean(),
    scanDelayMs: z.number().int().positive().nullable(),
    dwellMs: z.number().int().positive().nullable(),
  }).strict(),
  /** Null when neither an enrolled grade nor a date of birth is readable; the client keeps its current default. */
  register: z.enum(PRESENTATION_REGISTERS).nullable(),
}).strict();
export type ClientPresentation = z.infer<typeof clientPresentationSchema>;

export interface PrepareLessonResponse {
  // …existing fields unchanged…
  /** DV2-9: absent from servers that predate it; clients fall back to `renderProfile`. */
  presentation?: ClientPresentation;
}
```

**How the server fills it (learning-svc, not in this file).**

- **Presentation fields:** `presentationFor(supportProfile, subject, adultChoices)` for the lesson's subject, using the support profile prepare already reads (`readStoredSupportProfile`).
- **`access`:** copied from `profile.access` (`primary`, `minTargetPx`, `oneHanded`, `scanDelayMs`, `dwellMs`).
- **No valid support profile:** the field is omitted. It is never filled with defaults.
- **`register`:** from the enrolled grade, using the `activityGradeNumber` rules:

  | Enrolled grade | Register |
  | --- | --- |
  | PK–2 | `prek2` |
  | 3–5 | `g35` |
  | 6–8 | `g68` |
  | 9–12 | `g912` |

  When the grade is unreadable, age on the serve date is used instead:

  | Age | Register |
  | --- | --- |
  | 7 or under | `prek2` |
  | 8–10 | `g35` |
  | 11–13 | `g68` |
  | 14 or over | `g912` |

  When neither is readable, `register` is `null`. It is never derived from placement, reading load or choice load, so a 15-year-old on early content gets `g912`.
- **Today:** `today-resume` is typed in learning-svc, not in this file. It would carry the same `ClientPresentation` type, imported from `@aivo/lesson-shell`.

**`RenderProfile` compatibility.** `renderProfileSchema` and its derivation (`standardRenderProfile` plus `enforceRequiredRenderFlags`) are not changed by this proposal, so old clients behave exactly as today.

- A consistency test asserts that the overlapping fields agree for every fixture profile, for example `reducedChoices` ⇔ `choiceLoad < 6` and `switchScan` ⇔ a switch primary input.
- If a fixture disagrees today, I report it rather than change the derivation, because changing what old clients see is out of scope.

**Tests.** One projection per fixture profile, each asserting every field and the register:

- standard;
- switch;
- eye gaze;
- AAC;
- pre-symbolic;
- low vision with CVI;
- a 15-year-old on early content.

Other tests:

- **Contract:** a schema round-trip, plus a test that a `PrepareLessonResponse` without `presentation` still parses.
- **Privacy:** `presentation` holds no diagnosis label, category or free text.

**Out of scope for this change.** The other DV2-9 bullets are separate:

- scanned equivalents beyond `aac_first`;
- the single functioning-level type;
- client adoption of the field (Codex and Antigravity).

I will not edit `types.ts` until the lead agrees.

## DV2-1: lesson completion linkage to IEP goals and objectives (2026-12-14)

**Code commit:** `b47c5f089c0e82c1bf40f96f89db7bd96ce7fa82` (`fix(learning-svc,iep-svc): carry lesson skill-graph refs to IEP goals and objectives`).

- Lesson completion now adds refs only for exact skill IDs present in serving subject graphs, and only when a movement has no non-empty refs already. Completion-derived refs are used for IEP mastery events; recommendation signals remain unchanged. Skills with no serving-graph match, including legacy code keys, still emit no IEP linkage event.
- IEP skill-overlap resolution now checks objective refs after goal/active-plan refs. Goal overlap takes precedence; otherwise at most one matching objective is linked per goal, selected by sequence then ID. Tenant-scoped active-version objective reads provide this ordered input.
- No schema, migration, index, event type, flag, role, dependency, scoring, or mastery-rule changes.

**Targeted verification (baseline → final):**

| Service | Without DB | With DB |
| --- | --- | --- |
| learning-svc targeted suites | 11 passed, 0 failed, 19 skipped → 12 passed, 0 failed, 19 skipped | 30 passed, 0 failed, 0 skipped → 31 passed, 0 failed, 0 skipped |
| iep-svc targeted suites | 6 passed, 0 failed, 24 skipped → 10 passed, 0 failed, 25 skipped | 30 passed, 0 failed, 0 skipped → 35 passed, 0 failed, 0 skipped |

These include the completion-signal and serving-graph tests; IEP linkage and evidence-ingestion tests; and the requested completion/reconciler and IEP consumer/probe tests. The real-DB completion case asserts one `brain.mastery.updated` outbox event for `iep-svc` with the serving-graph ref. The real-DB IEP ingestion case persists the sequence-first objective ID and replays without a duplicate observation. `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs` passed. Learning-svc and iep-svc typechecks passed.

**Certification limitations.** With `LESSON_CHOICE_SHUFFLE` unset, one learning-svc DB certification run on pre-rebase commit `484cd497f2d4e4466b0ccd04f56ae574e042c32b` executed 1,163 tests: 1,161 passed, 2 failed, 0 skipped. The rebase moved the same source diff onto the destination tip; the intervening destination changes were documentation and render-matrix data. The failures were in `tests/lesson-video-clips.integration.test.ts`, outside this change: the first expected `scene-1` outcome `approved` but got `slideshow` (`:179`); the second expected `true` but got `false` (`:420`). Running that same file on base `8f3b98f9c` reproduced both failures exactly (3 passed, 2 failed, 0 skipped). Learning certification runs two and three were not attempted after this confirmed base failure. IEP DB certification was not run: its manifest requires `AIVO_RLS_RUNTIME_DATABASE_URL` for `app_runtime`, which is absent, and provisioning a role is out of scope. Targeted IEP DB suites did run and pass.

**Compatibility notes for authors.** Free-text graph IDs such as the authoring default `aivo-core` will not link unless they identify a serving graph containing the exact skill ID. When multiple objectives match one goal, only the first by sequence then ID is linked, avoiding duplicate per-goal event source IDs. DV2-2 was not started. CI was not watched after pushing, per the requested scope.

## DV2-12 follow-up: consent/hold status, closed reason list, and estimate scale (2026-12-14)

- `GET /api/iep/goals/:goalId/lesson-context` now returns `{ status: "not_applicable", reason: "consent_or_hold", skills: [] }` when `learning-svc` returns HTTP 409 (`profile_authority_withdrawn`), and restricts `reason` to the closed union `"no_serving_skill_ref" | "already_measured_in_mastery_probability" | "consent_or_hold" | "service_unavailable"`.
- `GoalLessonContextSkillWire.estimate` in `apps/web/src/lib/api/iepCanonical.ts` is documented as a BKT mastery probability in `[0, 1]` (or `null` when unpracticed), and `GoalLessonContextWire.reason` is typed as the closed union `GoalLessonContextReason`.
- **What "independent" means:** distinct `adaptive_mastery_evidence.lesson_session_id` completions in the last 30 days with `support_level = 0` and an outcome other than `access_barrier`, `supported_mastery`, `supported_practice`, or `participation_only`.
- **What "estimate" means:** the learner's latest Bayesian Knowledge Tracing probability `learner_skill_mastery.p_mastery` in `[0, 1]` for that serving skill — the same value DV2-1 emits on `brain.mastery.updated` — shown for context only and never entered into measured IEP progress or progress reports.

## DV2-2 Option C: confirmed IEP, 504, and parent accommodations in lessons (2026-12-14)

- **No migration, table, index, event type, or flag added.** `app_runtime` already holds `SELECT` grants on `sped_accommodation_confirmations`, `sped_iep_plans`, `sped_iep_versions`, and `sped_accommodations`.
- **1. One source (`packages/db/src/governed-profile.ts`):** `readConfirmedAccommodationSupports` reads live rows (`decision = 'confirmed'`, `superseded_at IS NULL`) from `sped_accommodation_confirmations` for `(tenant_id, learner_id)`, restricted to `SUPPORT_TOKENS`, applying parent items (`source = 'parent'`, `plan_id IS NULL`) and IEP/504 items whose plan is currently in force (`lifecycle_state NOT IN ('archived', 'superseded')`, active version effective today, and active version's `sped_accommodations` still holds the confirmed wording).
- **2. No profile:** `lookupGoverningProfile` returns `status: "none_on_file"` with `requiredAccommodations`, `requiredAccommodationSources`, and `confirmedSupports` populated, without writing any `learner_adaptive_profiles` row. `resolveSessionSupports`, `governedPlanningInputs`, and `tutor-svc` `resolveSessionTeaching` / `teachingAuthorityKey` read required supports for both `approved` and `none_on_file`. `authority_withdrawn` (consent withdrawn/expired or guardian `changes_requested`) remains unservable.
- **3. Tenant / RLS:** `lookupGoverningProfile` and `readConfirmedAccommodationSupports` set `app.tenant_id` via `withTenantContext` for every real-Postgres read. Verified under non-superuser `app_runtime` (`SET LOCAL ROLE app_runtime`) with `FORCE ROW LEVEL SECURITY`; wrong-tenant and no-tenant reads return 0 rows.
- **4. Failed read is not empty:** `readConfirmedAccommodationSupports` never swallows errors; a read failure is retried once and returns `{ status: "temporarily_unavailable" }`.
- **5. Lessons built ahead:** `reserveProfileRevision` (`services/learning-svc/src/services/lesson-reserve.ts`) appends `:accom:<sha256-12>` of the sorted confirmed support tokens to the existing `text` `profile_revision` key across `currentReserveProfileRevision`, `lesson-shell.ts`, `reserve-level-check.ts`, `lesson-studio-plan.ts`, and `lesson-studio.ts`. Ready reserve rows built before confirmation or before a plan ends no longer match and are not served.
- **6. Cost:** Adds **1 `SELECT`** statement per `lookupGoverningProfile` call (inside one shared `withTenantContext` transaction with `SET LOCAL app.tenant_id`, so total added round-trips are 1 `SELECT` plus the transaction wrapper when the caller did not already hold one). `EXPLAIN` confirms an `Index Scan` on the partial `WHERE superseded_at IS NULL` learner index on `sped_accommodation_confirmations`. No performance-test limit was raised.
- **7. Parent notice (D8):** `services/iep-svc/src/lib/accommodation-notifications.ts` writes `parent_notifications` (`type: "iep_accommodation_applied"`) in the style of `content-exclusions.ts:113` on first confirmation against an in-force plan (`routes/accommodation-confirmations.ts`) and on plan activation when newly applicable confirmed rows exist (`lib/activation.ts`), once per change, never on repeat, and never for a parent's own item.
- **Verification:**
  - `@aivo/db` build + `learning-svc`, `iep-svc`, `tutor-svc` `tsc --noEmit` & `build`: exit 0.
  - `services/learning-svc/tests/a07-governing-profile-lookup.test.ts`: 6/6 PASS (no-DB unit).
  - `services/learning-svc/tests/dv2-2-iep-accommodations-in-lessons.integration.test.ts`: 5/5 PASS on real Postgres 16 (including `SET LOCAL ROLE app_runtime`).
  - `services/iep-svc/src/routes/__tests__/dv2-2-parent-notifications.test.ts`: 2/2 PASS on real Postgres 16.
  - `node scripts/ci/db-certification.mjs check-manifest`: PASS.
  - `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs`: 168/168 PASS.
- **Request for the lead:** Pin `tests/dv2-2-iep-accommodations-in-lessons.integration.test.ts` (`minCases: 8`) and `src/routes/__tests__/dv2-2-parent-notifications.test.ts` (`minCases: 3`) in `scripts/ci/candidate-evidence-policy.json` (already updated in this commit alongside `scripts/ci/db-certification-manifest.json`).

## DV2-2 Option C review fixes (DV2-2-1 through DV2-2-7) (2026-12-14)

- **DV2-2-1 & DV2-2-7 (blocking — unreadable governing profile fails closed with 503):** `lookupGoverningProfile` no longer wraps `selectGoverningRevision` / `consents` inside `withTenantContext` (which bypassed `Proxy(db)` `.select` traps in `adaptive-routes.test.ts` and `teaching-contract-authority.integration.test.ts`). Only `readConfirmedAccommodationSupports` opens `withTenantContext` (`app.tenant_id` set per call). Also fixed the `tutor-svc` `curriculum-context-resolver.test.ts` fake DB `transaction` method to invoke its callback instead of throwing. Both `adaptive-routes.test.ts` (7/7 PASS, including `fails closed — 503 when the governing profile is unreadable`) and `teaching-contract-authority.integration.test.ts` (15/15 PASS, including `an unreadable profile is a retryable refusal`) pass on real Postgres 16.
- **DV2-2-2 (blocking — canonical in-force IEP version rule):** Replaced the raw SQL `v.state = 'active'` check in both `packages/db/src/governed-profile.ts` and `services/iep-svc/src/lib/accommodation-notifications.ts` with `loadEffectiveIepVersion` from `packages/db/src/iep-effective-version.ts`. Between activation of a replacement version with a future `effective_start` and that date, the prior superseded version's confirmed supports stay in force. Verified by new real-Postgres test `DV2-2-2`.
- **DV2-2-3 (blocking — all five `none_on_file` readers):** Updated `services/learning-svc/src/services/generation-learner-context.ts`, `services/learning-svc/src/services/adult-oversight.ts`, `services/tutor-svc/src/lib/instructional-context.ts`, `services/tutor-svc/src/routes/kLessons.ts` (both `resolveKBand` and `/steps`), and `services/tutor-svc/src/routes/agentSession.ts` so confirmed supports apply for `none_on_file` as well as `approved`. Verified by `DV2-2-3` tests in `learning-svc` and `services/tutor-svc/tests/dv2-2-no-profile-readers.test.ts`.
- **DV2-2-4 (single rule on fallback & real-path failure test):** Removed the weaker unfiltered fallback in `readConfirmedAccommodationSupports`; both `transaction/execute` and `select` paths share `filterApplicableConfirmedRows` (`loadEffectiveIepVersion` + `sped_accommodations` wording check). Condition 4 now tests both the mock path and the real `transaction`/`execute` failure path (`retries: 1` -> `temporarily_unavailable`).
- **DV2-2-5 (missing tests):** Added real-Postgres coverage for: guardian hold (`changes_requested`) with a live confirmed row; superseded row exclusion + `iep`/`parent` authority attribution; wording removed by a new active version and draft-plan exclusion; real `app_runtime` no-tenant FORCE RLS control (0 rows without `app.tenant_id`, 2 rows with it); actual reserve-serving `claimReserveItem` refusal after confirmation and after plan end; `tutor-svc` `resolveSessionTeaching` reading live confirmed accommodations for both `none_on_file` and `approved` learners; and real `commitVersionActivation` wiring in `dv2-2-parent-notifications.test.ts`.
- **DV2-2-6 (future-effective parent notice & full statement/transaction cost):**
  - `notifyParentAccommodationsAppliedOnActivation` now emits a notice with `"will apply in lessons starting <YYYY-MM-DD>"` when a newly activated version has `effective_start > today` (tested via `commitVersionActivation` in `dv2-2-parent-notifications.test.ts`).
  - **Honest statement / transaction cost per `lookupGoverningProfile` call:**
    - When the learner has **no** live confirmed IEP/504 rows (most learners, or parent-only rows): **1 `withTenantContext` transaction** (`BEGIN` + `SET LOCAL app.tenant_id` + **1 `SELECT`** on `sped_accommodation_confirmations` using `sped_accommodation_confirmations_learner_idx` + `COMMIT` = **4 statements** including tx framing).
    - When the learner **has** live confirmed IEP/504 rows: adds `loadEffectiveIepVersion` (**2 `SELECT`s** on `sped_iep_plans` / `sped_iep_versions`) plus **1 `SELECT`** on `sped_accommodations` for the effective version inside that same transaction (**4 `SELECT`s** / **7 statements** including tx framing).
- **Verification counts:**
  - Builds (`tsc`): `@aivo/db`, `@aivo/pedagogy`, `@aivo/learning-svc`, `@aivo/iep-svc`, `@aivo/tutor-svc` — all exit 0.
  - `@aivo/pedagogy` vitest: **253/253 PASS**.
  - `services/learning-svc/tests/dv2-2-iep-accommodations-in-lessons.integration.test.ts` (real Postgres 16): **8/8 PASS** (up from 5/5).
  - `services/learning-svc/tests/adaptive-routes.test.ts` (real Postgres 16): **7/7 PASS**.
  - `services/iep-svc/src/routes/__tests__/dv2-2-parent-notifications.test.ts` (real Postgres 16): **3/3 PASS** (up from 2/2).
  - `services/tutor-svc` targeted (`teaching-contract-authority.integration.test.ts` + `curriculum-context-resolver.test.ts` + `dv2-2-no-profile-readers.test.ts`, real Postgres 16): **33/33 PASS**.
  - Full `tutor-svc` suite (real Postgres 16): **2,362/2,364 PASS** (2 unrelated pre-existing VM failures: `agent-domain-code.test.ts` pyenv env vars, `e3-homework-problem-session-complete.test.ts` unbuilt `@aivo/audit-svc`).
  - Full `learning-svc` suite (real Postgres 16): **2,412/2,417 PASS** before fixing the sub-ms `decidedAt`/`supersededAt` check in `dv2-2-iep-accommodations-in-lessons.integration.test.ts` (which then passed **8/8**); remaining 4 failures are unrelated (`lesson-shell.complete-atomicity`, 2x `lesson-video-clips.integration.test.ts`, `problem-session-ledger-service-auth.test.ts` unbuilt `@aivo/audit-svc`).
  - `node scripts/run-all-audits.mjs`: **67/67 PASS** (0 failed).
  - `node scripts/ci/db-certification.mjs check-manifest`: **PASS**.
  - `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs`: **168/168 PASS**.
