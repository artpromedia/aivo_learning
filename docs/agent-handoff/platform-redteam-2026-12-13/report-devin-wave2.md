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

## D23

### Lesson supply for `ccss-math.4.MD.B.4` (release blocker)

- **Commit:** `c7b35ed0c` (`fix(ai-svc): unblock 4.MD.B.4 lesson supply (mixed-number math check, line-plot prompt, audit auth)`)
- **Refused drafts and refusing stages:**
  1. **AI-stage deterministic math validator (`validation.py`, `arithmetic-statement-false`, reasons `claim-fraction-before-end` and `claim-fraction-before-word`):** staging runs 1300/1301 refused `4.MD.B.4` measurement drafts at `steps[3].choices[0].t` and `steps[6].items[3].t`. Root cause: `_ARITH_TERM` did not parse mixed numbers (e.g. `1 1/4`), so valid measurement equations like `1 1/4 - 3/4 = 2/4 inch` (`steps[2].prompt`), `1 1/4 - 1/2 = 3/4 inch` (`steps[3].choices[0].t`), and `1 1/4 - 1/4 = 1 inch` (`steps[6].items[3].t`) were sliced after `/` and mis-evaluated as false. Fixed by adding `_MIXED_NUMBER` exact `Fraction` parsing/normalization on both sides of equations while keeping false mixed-number claims refused; bumped `PIPELINE_VERSION` to `aivo-validation/1.4.0`.
  2. **Red-team review (`redteam-review-agent.ts`, codes `objective_teaching_quality`, `resource_content_accessibility`, `unkeyed_order_solution`):** `LESSON_SHELL` prompts did not require complete data sets (line plots, charts, tables, number lines, diagrams) to be written out in learner-facing text, nor did `put-in-order@1` require distinct items with one explicit ordering rule. Updated `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`, bumped `content_generation` to `content-generation/2026-12-15.1`, and updated `LESSON_SHELL_PINS` in `services/ai-svc/tests/test_lesson_studio_v1.py`.
  3. **Staging audit non-2xx (`services/ai-svc/src/ai_svc/audit.py`):** `emit_ai_audit` sent `X-Service-Token` while `audit-svc` verifies `INTERNAL_SERVICE_TOKEN` via `Authorization: Bearer`. Switched header to `Authorization: Bearer <token>` with unit test in `test_internal_sender_secret.py`.
- **Failing-before / passing-after test command:**
  ```bash
  /home/ubuntu/.venvs/ai-svc/bin/pytest \
    services/ai-svc/tests/test_dual_model_validation.py \
    services/ai-svc/tests/test_lesson_shell_activity_prompt.py \
    services/ai-svc/tests/test_lesson_studio_v1.py \
    services/ai-svc/tests/test_internal_sender_secret.py -q
  ```
  - Before: `test_4_md_b_4_mixed_number_line_plot_drafts_evaluate_exact_and_catch_false_claims` failed (`steps[2].prompt` refused with `arithmetic-statement-false` / `claim-fraction-before-word`), prompt test failed (missing complete data set rule), audit test failed (`X-Service-Token`).
  - After: **375 passed, 0 failed**.
- **Not run:** live hosted LLM generation or staging reserve-fill (staging is lead-only).

### S9 — Migration `0513_support_tickets_case_number_and_sla.sql` (awaiting lead agreement)

- **Commit:** held uncommitted pending lead agreement (per `prompt-devin.md` section 2, because staging has already applied `0513`).
- **Recommended approach — edit `0513` in place (not a new migration):**
  - Production is at `0511`. The next production deploy runs `0512`, then `0513`, inside Drizzle's migration transaction; a new migration `0522` can never execute before `0513` fails and rolls back all pending migrations.
  - Verified in `drizzle-orm/pg-core/dialect.cjs` (`async migrate`): Drizzle only checks `Number(lastDbMigration.created_at) < migration.folderMillis` and does not re-run or verify hashes on already-applied migrations, so editing `0513` is a no-op on staging.
- **Verified local Postgres 16 reproduction and fix:**
  - Seeded `support_tickets` with an unfenced ticket and a ticket whose `user_id` is in `public.privacy_erasure_fences` under `aivo_privacy_erasure_fence`.
  - Today's `0513` failed at line 22 with `ERROR: subject_erasure_fenced` (SQLSTATE `23514`).
  - Adding the guard `AND NOT (t."user_id" IS NOT NULL AND to_regclass('public.privacy_erasure_fences') IS NOT NULL AND EXISTS (SELECT 1 FROM public.privacy_erasure_fences f WHERE f."subject_id" = t."user_id" AND (t."tenant_id" IS NULL OR f."tenant_id" = t."tenant_id")))` to `0513`'s `numbered` subquery backfills unfenced tickets (`SUP-NNNNNN`) and leaves fenced tickets untouched (`case_number` NULL, permitted by the partial unique index `WHERE "case_number" IS NOT NULL`).
- **Request for the lead:** confirm editing `0513_support_tickets_case_number_and_sla.sql` in place so Devin can commit the SQL edit and its real-Postgres migration test.

## Pull request 604

### R2 — Confirmed supports for `none_on_file` in `teaching-contract.ts`

- **Commit:** `88d3d2af8` (`fix(tutor-svc): carry confirmed supports into contract.supports.required for none_on_file (R2)`)
- **What changed:** passed `lookup.requiredAccommodationSources` through `buildFromAuthority` (`services/tutor-svc/src/lib/teaching-contract.ts`) and `buildSupports` (`packages/pedagogy/src/adaptive/teaching-contract.ts`) for `none_on_file`, and allowed confirmed `iep`/`parent` authorities on `none_on_file` contracts in both the TypeScript (`packages/aivo-intelligence-contracts/src/teaching-contract.ts`) and Python (`services/ai-svc/src/ai_svc/contracts/teaching_contract.py`) contract validators while still rejecting `unmappedRequired` or any non-confirmed authority (`baseline`, `system`, `teacher`, `therapist`) without an approved plan. Regenerated `teaching-contract.cases.json`.
- **Failing-before / passing-after test commands:**
  ```bash
  pnpm --filter @aivo/aivo-intelligence-contracts exec vitest run src/teaching-contract.test.ts
  pnpm --filter @aivo/pedagogy exec vitest run src/__tests__/teaching-contract.test.ts
  pnpm --filter @aivo/tutor-svc exec tsx --test tests/redteam-r13-r14-r17.test.ts tests/teaching-contract-agent.test.ts
  /home/ubuntu/.venvs/ai-svc/bin/pytest services/ai-svc/tests/test_teaching_contract_parity.py -q
  ```
  - Before: `R2: none_on_file carries confirmed supports into contract.supports.required and refuses undeliverable switch_access` failed (`actual: 'resolved'`, `expected: 'refused'`).
  - After: **11/11** (`@aivo/aivo-intelligence-contracts`), **28/28** (`@aivo/pedagogy`), **41/41** (`@aivo/tutor-svc`), **82/82** (`ai-svc` Python parity).
- **Not run:** full `tutor-svc` DB suite.

### R5 — Retry after unreadable math answer

- **Commit:** `5b8e483ce` (`fix(web): allow retry with new operationId after unreadable surface answer (R5)`)
- **What changed:** verified `services/tutor-svc/src/routes/surfaceSubmit.ts` already skips `tutor_scoring_receipts` when `result.correct === null` (recording no evidence, returning `receiptId: null, correct: null, verdict: "confirmed", outcome: "unreadable"`). Updated `apps/web/src/lib/tutor-stage/useSurfaceSubmission.ts` to clear `guard.operation` and remove the stored `aivo:surface-operation:<scopeKey>` marker when direct POST or GET recovery returns an acknowledged `outcome === "unreadable"` with `receiptId === null`, so the learner's next `submit()` uses a fresh `operationId`.
- **Contract for Antigravity (mobile):** when `POST /api/tutor/surface-submit` or `GET /api/tutor/surface-submissions/:operationId` returns HTTP 200 with `outcome === "unreadable"` and `receiptId === null` (`correct === null`, `verdict === "confirmed"`), clear the in-memory and persisted operation marker for that surface scope so the learner can edit and re-submit with a new `operationId`. No server wire schema change is needed; the unreadable attempt records no scoring receipt or mastery evidence.
- **Failing-before / passing-after test command:**
  ```bash
  pnpm --filter @aivo/web exec vitest run src/lib/tutor-stage/__tests__/useSurfaceSubmission.test.tsx
  ```
  - Before: both new R5 tests failed (stale operation marker remained in `localStorage` and blocked retry).
  - After: **29/29 passed**.
- **Not run:** `apps/mobile` (Antigravity's lane).

### S1 — Independent completion count beside IEP goal

- **Commit:** `1fbddf408` (`fix(learning-svc): count independent completions from stored mastered_independent outcome (S1)`)
- **What changed:** replaced the broken `ev.supportLevel === 0 && !NON_INDEPENDENT_OUTCOMES.has(...)` filter in `services/learning-svc/src/routes/lesson-context-internal.ts` with `ev.outcome === "mastered_independent"`, matching `persistMasteryEvidence` (which classifies independent mastery across both rung 0 and rung 1). Updated `services/learning-svc/tests/dv2-12-lesson-context-internal.integration.test.ts` to seed outcomes via `classifyMasteryOutcome()` covering rung 1 & rung 0 `mastered_independent`, `mastered_with_support`, `emerging`, `prerequisite_gap`, `access_barrier`, `not_assessed`, and >30d rows.
- **Can `estimate` be non-null in production?** **No, while `AIVO_MASTERY_MODEL_ENABLED` remains unset in production.** `AIVO_MASTERY_MODEL_ENABLED: "true"` is set only in `infra/helm/aivo-service/values-staging.yaml` (line 92) and defaults to `false` when unset (`mastery-svc/config.py`, `learning-svc/mastery-signal-emitter.ts`, `mastery-model-client.ts`). Without it, `learner_skill_mastery` only receives domain-level baseline anchor rows (`skill_id = "baseline:<domain>"`), which never match a serving curriculum `skillId`. `estimate` becomes non-null only when `AIVO_MASTERY_MODEL_ENABLED=true` is enabled and `mastery-svc` writes a per-skill row with `n_obs > 0`.
- **Failing-before / passing-after test command:**
  ```bash
  DATABASE_URL="postgres://postgres@127.0.0.1:5432/aivo_s1_test" \
    pnpm --filter @aivo/learning-svc exec tsx --test --test-force-exit \
    tests/dv2-12-lesson-context-internal.integration.test.ts
  ```
  - Before: `returns exact p_mastery estimate, 30d independent completion count, and no-practice entry` failed (old code missed rung-1 `mastered_independent` and counted rung-0 `emerging`/`prerequisite_gap`/`not_assessed`).
  - After: **3/3 passed** on real Postgres 16.
- **Not run:** full `learning-svc` DB certification suite.

### D18 T14 — Coupon convenience wrappers (`platform-admin`)

- **Commit:** `6c4e1d8b6` (`fix(platform-admin): forward stepUpToken and idempotencyKey in coupon wrappers (D18 T14)`)
- **What changed:** updated `createCoupon` and `bulkGenerateCoupons` in `apps/platform-admin/src/lib/platform-api/index.ts` to accept trailing `(stepUpToken?: string, idempotencyKey?: string)`, forward them through `bffMutate`, and type `auditDelivered` / `replayed`. Converted the two pinned `it.fails` cases in `apps/platform-admin/src/app/platform/coupons/__tests__/t14-coupon-console-contract.test.ts` to ordinary passing `it(...)` tests with all assertions intact.
- **Failing-before / passing-after test command:**
  ```bash
  pnpm --filter @aivo/platform-admin exec vitest run \
    src/app/platform/coupons/__tests__/t14-coupon-console-contract.test.ts \
    src/app/platform/coupons/__tests__/CouponApproval.test.tsx
  ```
  - Before: both contract cases were `it.fails` because headers were dropped.
  - After: **19/19 passed** (`t14-coupon-console-contract.test.ts` 2/2 + `CouponApproval.test.tsx` 17/17).
- **Not run:** full `apps/platform-admin` suite.

### D22 O1 & O2 — `content.read` boundaries on corrections and reviewer registry (`learning-svc`)

- **Commit:** `18cb02181` (`fix(learning-svc): enforce D22 O1/O2 content.read boundaries on corrections and reviewer registry`)
- **What changed:**
  - **O1 (`services/learning-svc/src/routes/corrections.ts`):** restricted `GET /api/learning/corrections/incidents/:id/impact-records`, `GET /api/learning/corrections/incidents/:id/receipts`, and `GET /api/learning/corrections/jobs/:jobId` to `resolveCorrectionOperator` (`PLATFORM_ADMIN`, tenant's own `DISTRICT_ADMIN`/`SCHOOL_ADMIN`, or internal service); omitted `jobs` for `content_reader` on `GET /incidents/:id` while keeping incident summaries readable; updated the file header comment to match.
  - **O2 (`services/learning-svc/src/routes/content-reviews.ts`):** refused `content.read` callers on `GET /api/learning/content-reviewers` (`operator(request, reply, false, false)`).
  - **O3:** confirmed `services/admin-svc/src/lib/owner-route-policy.ts` keeps moderation routes on `content.manage` (matching Codex's `71dcb0fed`); no policy edit needed.
- **Failing-before / passing-after test command:**
  ```bash
  DATABASE_URL="postgres://postgres@127.0.0.1:5432/aivo_d22_test" \
    pnpm --filter @aivo/learning-svc exec tsx --test --test-force-exit \
    tests/d18-choice5-content-read-rbac.integration.test.ts
  ```
  - Before: `MARKETING` received 200 on `/content-reviewers`, `/impact-records`, `/receipts`, and `/jobs/:jobId`.
  - After: **2/2 passed** on real Postgres 16 (`MARKETING` default and narrowed `content:read` get 403 on all four routes and empty `jobs` on `GET /incidents/:id`; `PLATFORM_ADMIN` gets 200 on all).
- **Not run:** full `learning-svc` DB certification suite.

### S3–S6 (D22 O5 & O6) — Reserved discount codes at checkout (`billing-svc`)

- **Commit:** `84faa83bc` (`fix(billing-svc): resolve checkout reserved-coupon defects S3-S6 (D22 O5/O6)`)
- **What changed:**
  - **S3 (`plans.ts`, `discount-reservations.ts`):** when the caller already holds a live `'reserved'` slot for `couponRow.code`, `validateCouponRow` skips the aggregate `max_redemptions` cap so a single-use code reserved by this buyer applies at checkout instead of failing with `campaign.exhausted`.
  - **S4 / D22 O5 (`plans.ts`, `schemas.ts`, `t1-checkout-stripe-body.test.ts`):** when checkout omits `couponCode` and the implicit reservation does not fit (e.g. `plan_not_eligible`), checkout proceeds at full price and returns `unappliedDiscount: { code, reason }` while keeping the reservation intact; explicit `couponCode` mismatches still return 422. Rewrote Case B of `t1-checkout-stripe-body.test.ts` to the new D22 O5 rule (rule 4).
  - **S5 (`plans.ts`, `discount-reservations.ts`):** when checkout omits `couponCode` while the caller holds a live `'checkout_created'` reservation (`findLiveBoundReservationForUserTenant`), checkout proceeds at full price and returns `unappliedDiscount: { code, reason: "checkout_already_in_progress" }` instead of silently charging full price.
  - **S6 / D22 O6 (`discount-reservations.ts`):** `reserveDiscount` now reuses only unattached `'reserved'` holds, `attachReservationToCheckout` guards on `status = 'reserved'` so a bound reservation is never overwritten, and the per-user cap defaults to `1` when `max_redemptions_per_user` is unset so a second learner checkout cannot carry the discount unless the campaign explicitly allows `> 1` per user (in which case it claims a second distinct reservation slot).
- **Failing-before / passing-after test command:**
  ```bash
  pnpm --filter @aivo/billing-svc exec tsc --noEmit && \
    pnpm --filter @aivo/billing-svc exec tsx --test tests/t1-checkout-stripe-body.test.ts
  ```
  - Before: S3 failed (`campaign.exhausted`), S4/O5 returned 422 instead of 200 + `unappliedDiscount`, S5 returned no `unappliedDiscount`, S6 re-bound the first reservation to the second learner's session.
  - After: `tsc --noEmit` 0 errors, **7/7 passed**.
- **Not run:** full `billing-svc` DB suite.

### S9 (B6.1) — Migration `0513_support_tickets_case_number_and_sla.sql` privacy-fence guard

- **Commit:** `0f5bff737` (`fix(db): guard 0513 support_tickets backfill against privacy erasure fences (S9, B6.1)`)
- **What changed:**
  - Edited `packages/db/drizzle/0513_support_tickets_case_number_and_sla.sql` in place per owner B6.1 approval and lead conditions (`lead-status.md:2524-2529`): inner select of `numbered` aliased `t`, `to_regclass('public.privacy_erasure_fences')` check, skipping rows where `f.subject_id = t.user_id` and `(t.tenant_id IS NULL OR f.tenant_id = t.tenant_id)`, plus header comment explaining the post-staging edit and staging's informational hash-differs note. No changes to down file or `_journal.json`.
  - Added real-Postgres 6-case migration test `packages/db/src/__tests__/support-tickets-case-number-migration.db.test.ts` (fenced user same tenant, fenced user NULL tenant, same user other tenant, NULL user, two other users, post-migration `SUP-000005` insert, and idempotent re-run).
- **Failing-before / passing-after test command:**
  ```bash
  DATABASE_URL="postgres://postgres@127.0.0.1:5432/aivo_s9_test" \
    pnpm --filter @aivo/db exec vitest run src/__tests__/support-tickets-case-number-migration.db.test.ts
  ```
  - Before: failed with `PostgresError: subject_erasure_fenced` (SQLSTATE 23514).
  - After: **1/1 passed** on Postgres 16; `pnpm --filter @aivo/db run db:check:down` OK (538/538).
- **Not run:** full `@aivo/db` suite; production read-only count (D4.1).

### R2 review fixes (#607 findings 1–3) — `none_on_file` surface modes, unmapped confirmed supports, golden cases

- **Commit:** `b81c2e68e` (`fix(r2): accept compatible surface modes and unmapped confirmed supports on none_on_file`)
- **What changed:**
  - **Over-refusal (`packages/pedagogy/src/adaptive/teaching-contract.ts`):** When `plan.status === "none_on_file"` and `ctx.access.responseModes` is empty (no approved `accessProfile` revision exists yet), adult-confirmed (`iep`/`parent`) input supports (`aac`, `switch_access`) authorize their compatible response modes narrowed strictly to `offeredResponseModes`, so compatible surfaces are accepted while incompatible or undeclared surfaces still fail closed with `required_support_unavailable`.
  - **Lost contract on unmapped confirmed supports (`packages/pedagogy/src/adaptive/teaching-contract.ts`, `packages/aivo-intelligence-contracts/src/teaching-contract.ts`, `services/ai-svc/src/ai_svc/contracts/teaching_contract.py`):** `buildSupports` carries `iep`/`parent`-confirmed unmapped tokens (`visual_timer`, `first_then`, etc.) into `supports.unmappedRequired` on `none_on_file`, and both TS and Python `validateTeachingContract` accept `supports.unmappedRequired` on `none_on_file` without any wire-shape change.
  - **Golden cases (`packages/pedagogy/src/__tests__/teaching-contract.test.ts`, `packages/aivo-intelligence-contracts/schemas/golden/teaching-contract.cases.json`):** Added `none-on-file-confirmed-iep-switch`, `none-on-file-confirmed-parent-aac`, and `none-on-file-mixed-mapped-and-unmapped`.
- **Deploy note:** `ai-svc` must deploy before or with `tutor-svc` so the Python validator accepts `none_on_file` contracts carrying `iep`/`parent` supports and `unmappedRequired`.
- **Failing-before / passing-after test commands:**
  ```bash
  pnpm --filter @aivo/tutor-svc exec tsx --test tests/redteam-r13-r14-r17.test.ts
  pnpm --filter @aivo/pedagogy exec vitest run src/__tests__/teaching-contract.test.ts
  pnpm --filter @aivo/aivo-intelligence-contracts test
  /home/ubuntu/.venvs/ai-svc/bin/pytest services/ai-svc/tests/test_teaching_contract_parity.py -q
  ```
  - Before: `redteam-r13-r14-r17.test.ts` failed on `acceptedSwitch` (`'refused'` vs `'resolved'`), and unmapped `visual_timer`/`first_then` failed `required_support_without_approved_plan`.
  - After: **5/5** tutor-svc, **28/28** pedagogy, **1255/1255** contracts, **85/85** Python parity, **67/67** release audits, and DB certification manifest PASS.
- **Not run:** full `tutor-svc` DB certification suite.

### Math-check forms (#607 findings 4–5 & §1 follow-ups 1–2) — exact evaluation without loosening

- **Commit:** `b49d00d29` (`fix(ai-svc): evaluate fraction division, Unicode minus, no-space ops, and negative products exactly`)
- **What changed (`services/ai-svc/src/ai_svc/routing/validation.py`):**
  - Grouped mixed numbers and simple fraction literals **before** replacing `÷` with `/`, fixing fraction-divided-by-fraction precedence (`1 1/2 ÷ 1/2 = 3` passes; `= 3/4` refused; `3/4 ÷ 1/2 = 3/2` passes) and no-space division around mixed numbers (`1 1/2÷3 = 9` and `3÷1 1/2 = 9` refused).
  - Accepted Unicode minus `\u2212` alongside ASCII `-` in `_SIGN` / `_MIXED_NUMBER` / `_ARITH_TERM` (`−1 1/2 = -3/2` passes; `−1 1/2 = 3/2` refused).
  - Removed the `(?<!\d\s)` lookbehind so statements after a bare number and space (`Step 2 1 1/4 - 2 = 0.5`) are checked from their start.
  - Extended `x` → `*` normalization to negative right operands (`2 x -1 1/2 = -4`, `2 x -3 = -4` refused) without misreading algebraic `2x - 3 = 5`.
- **Note for the record (`prompt-devin.md:23`):** Earlier `4.MD.B.4` draft fixtures in `test_dual_model_validation.py` are reconstructions, not raw refused drafts from staging (staging run 1302's artifact holds no draft text).
- **Failing-before / passing-after test command:**
  ```bash
  /home/ubuntu/.venvs/ai-svc/bin/pytest services/ai-svc/tests/test_dual_model_validation.py -q
  ```
  - Before: `test_deterministic_math_review_forms` failed on `1 1/2 ÷ 1/2 = 3` (falsely refused) and left the unchecked forms unflagged.
  - After: **32/32 passed**.
- **Not run:** live staging red-team review (no LLM credentials on VM; held per owner direction).

### S1 (#607 finding 7) — Studio rung-1 hinted completion writer (`learning-svc`)

- **Commit:** `25d7664da` (`fix(s1): count hints on non-counted studio scored steps so hinted rung-1 never classifies as mastered_independent`)
- **Finding confirmed & fixed (`services/learning-svc/src/routes/lesson-studio-journey.ts`):** `hinted` was incremented only inside `if (receipt.countsTowardMastery)`, so a 5-step rung-1 studio lesson with 4 independent steps and 1 hinted non-counted step (`counts=false`, e.g. `submitted` / `criteria_not_met`) passed `hints: 0` and `ratio: 0.8` to `persistMasteryEvidence` and stored `mastered_independent`. Extracted `tallyStudioMasterySteps()` and moved `if (step.hintUsed) hinted += 1` outside `if (step.counts)`.
- **What existing rows need:** Run a read-only count on `adaptive_mastery_evidence` joining `lesson_sessions` for `source_surface = 'lesson_studio' AND scaffold_rung = 1 AND outcome = 'mastered_independent' AND hints_used = 0` where `session_data->'studio'->'completion'->'scoredSteps'` has any `hintUsed = true`; reclassify matching rows to `mastered_with_support` if non-zero (expected `0` while `lesson_studio` stays behind its switch in production).
- **Failing-before / passing-after test command:**
  ```bash
  pnpm --filter @aivo/learning-svc exec tsx --test tests/s1-studio-hinted-mastery.test.ts
  ```
  - Before: `hinted` stayed `0` and `classifyMasteryOutcome` returned `mastered_independent`.
  - After: **2/2 passed** (`mastered_with_support` when hinted; `mastered_independent` when unhinted), **67/67** release audits, and DB certification manifest PASS.
- **Not run:** full `learning-svc` DB certification suite.

---

## Close-out

### A1 & A2 — Revised `switch-on/proposal-4-md-b-4-objective-coverage.md` and `PIPELINE_VERSION` (proposal only; nothing built)

- **File:** `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-4-md-b-4-objective-coverage.md`
- **All four lead points answered:**
  1. Replaced grade-6 `focus: "spread"` (which prints `"range"` / `"IQR"`) with a new grade-4 focus `focus: "fraction_difference"` for `data_display` (`teaching-segment.ts:463,882`, `teaching-generators.ts:59`, `teaching-topic-generators.ts:3490-3630`, `math-topic-map.ts:2017-2035`), with zero web or mobile renderer changes.
  2. Added an exact-fraction formatter `fractionLabel()` for eighths/quarters/halves so no rounded decimals (`0.75`, `0.38`) from `nlabel` appear.
  3. Proved from code that `step.teaching` is **not** in the red-team reviewer envelope (`shellLessonForRedteamReview` at `served-lesson-gate.ts:464-508` → `shellStepReviewMaterials` at `:361-409` → `buildIsolatedReviewerPayload` at `redteam-review-agent.ts:756-847`; zero references to `.teaching` in `served-lesson-gate.ts`). Therefore the `lesson_shell_activities.py` prompt rule carries the `objective_teaching_quality` verdict fix, while `math-topic-map.ts` + `teaching-topic-generators.ts` align the learner-facing teaching studio separately.
  4. Added both stronger failing-first tests (rendered `4.MD.B.4` teaching segment in fractions with no `"range"`/`"IQR"`/`"median"`, plus a hand-built K–5 deterministic-gate fixture passing `lesson-script/1`, `realizeGeneratedLesson`, and `validation.py`, never written to a reserve) and both staging-run diagnostic lines (**Line A1-Diag-1**: bounded reviewer `evidenceQuote` details in `prepareTraces` for fixture learners only; **Line A1-Diag-2**: classify HTTP `503` `owned_model_refused` / `test_bridge_validation_failed` as `reason: "owned_model_refused"` instead of `ai_unreachable`, listing every `reason` consumer).
- **A2 (`LESSON_PROMPT_VERSION` & `PIPELINE_VERSION`):** `lesson_shell_activities.py` stays untouched until A1 is approved, when `lesson-shell/2.6.0` moves once to `lesson-shell/2.7.0` with all bound files and a re-sealed scorecard. `PIPELINE_VERSION` (`aivo-validation/1.4.0`, `services/ai-svc/src/ai_svc/routing/validation.py:63`) is bound only to `ValidationResult.pipeline_version` (`validation.py:358`) for telemetry/audit provenance (no cache key, scorecard, or test pins it); moving it to `aivo-validation/1.5.0` with A7 is low-cost hygiene.
- **Not run:** proposal-only revision; no code or tests changed.

### A3 — R2 three open points (`proposal-regulation-supports-delivery.md` B6.7 + caller audit & tests)

1. **Validator hold (B6.6):** Neither TS (`packages/aivo-intelligence-contracts/src/teaching-contract.ts`) nor Python (`services/ai-svc/src/ai_svc/contracts/teaching_contract.py`) validator was modified.
2. **Regulation supports delivery proposal (B6.7, build nothing):** Wrote `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-regulation-supports-delivery.md` aligning Devin & Antigravity on ONE `RenderProfile` field shape (optional booleans `firstThen?: boolean`, `visualTimer?: boolean` matching `lowStimulation`/`dyslexiaFont` and `regulationSupportsModel.ts:19-22`, without a second `regulationSupports: string[]` field), `SUPPORT_CATALOG` entries for `first_then`/`visual_timer`, projection parity in `adaptation_profile.py:175-186` and `adaptation.ts:121-131`, fail-closed `support-delivery.ts` refusal on older apps for required supports, and end-to-end served-session → renderer tests.
3. **Complete caller audit of `buildTeachingContract` / `buildFromAuthority` / `resolveSessionTeaching`:**
   - `buildTeachingContract` (`packages/pedagogy/src/adaptive/teaching-contract.ts:261`): sole production caller is `buildFromAuthority` (`services/tutor-svc/src/lib/teaching-contract.ts:548`).
   - `buildFromAuthority` (`services/tutor-svc/src/lib/teaching-contract.ts:471`): sole caller is `resolveSessionTeaching` (`services/tutor-svc/src/lib/teaching-contract.ts:465`).
   - Production callers of `resolveSessionTeaching`:
     1. `services/tutor-svc/src/routes/agentSession.ts:1033` (`POST /api/tutor/agent/session/open`) — reads `body.offeredResponseModes ?? body.clientCapabilities?.responseModes`; passes `undefined` (`null`) when omitted.
     2. `services/tutor-svc/src/routes/agentSession.ts:1159` (`POST /api/tutor/agent/session/open` curriculum objective rebind) — forwards the same `offeredResponseModes` (inherits `held.offeredResponseModes`).
     3. `services/tutor-svc/src/lib/teaching-contract.ts:673` (`refreshSessionTeaching`) called by `services/tutor-svc/src/routes/agentSession.ts:662` (`POST /api/tutor/agent/session/turn`) — forwards explicit turn modes or inherits `held.offeredResponseModes`.
   - **Production surface defect flagged:** Zero callers in `apps/web` or `apps/mobile` currently send `offeredResponseModes` or `clientCapabilities.responseModes` to `POST /api/tutor/agent/session/open` or `/turn` (they send `clientCapabilities` only to `learning-svc` `/prepare`). Consequently, on production web/mobile agent sessions, `offered` arrives as `null` and a `none_on_file` learner with confirmed `aac_integration` or `switch_access` is refused with `required_support_unavailable` until web/mobile agent-session callers declare their offered modes.
   - **Why support-compatible modes were used on `none_on_file`:** On `none_on_file`, no approved `learner_adaptive_profiles` row exists (`ctx.access.responseModes` is `[]` at `instructional-context.ts:341`), and `lookupGoverningProfile` returns only confirmed accommodation tokens/sources (`sped_accommodation_confirmations` / `parent_accommodation_confirmations`), not a stored learner `communication.expressive` or `access.inputs` vector. No stored learner mode source exists on this path, so `buildSupports` derives the required mode set from `SUPPORT_CATALOG[key].compatibleModes`.
- **Verification command:**
  ```bash
  pnpm --filter @aivo/tutor-svc exec tsx --test tests/redteam-r13-r14-r17.test.ts
  ```
  - Result: **6/6 passed** (covers `open` omitted→refused, `open` declared→resolved, `rebind` inheriting `held`, `refreshSessionTeaching` inheriting `held` vs dropping `"switch"`→refused).
- **Not run:** full `tutor-svc` DB integration suite; B6.7 implementation (held for owner approval).

### A4 — Bulk coupon creation + idempotency record in one transaction

- **Root cause:** `POST /api/billing/admin/coupons/bulk` (`services/billing-svc/src/routes/coupons.ts:556-606`) inserted codes one by one outside a transaction and called `saveCouponIdempotency` only at the end, leaving orphan codes on mid-batch failure and allowing a retry with the same `Idempotency-Key` to create a second set.
- **What changed:** Wrapped the idempotency slot claim (`ON CONFLICT DO NOTHING` on `(tenant_id, route, idempotency_key)` with in-tx conflict/replay check for concurrent retries), the `insertCoupon` loop, the savepoint-guarded `emitBillingAudit(tx, ...)`, and `saveCouponIdempotency(tx, ...)` inside a single `db.transaction(async (tx) => ...)` in `services/billing-svc/src/routes/coupons.ts`.
- **Failing-before / passing-after Postgres test (`services/billing-svc/tests/coupon-hardening.test.ts`):**
  - Injects a real Postgres `BEFORE INSERT` fault on the 2nd row of a 3-code bulk request, drops the trigger, retries with the same `Idempotency-Key`, and replays a 3rd time.
  - **Before fix:** FAILED (`AssertionError: mid-batch failure must leave zero orphan codes: 1 !== 0`).
  - **After fix:**
    ```bash
    DATABASE_URL="postgres://postgres@127.0.0.1:5432/aivo_d14_test" pnpm --filter @aivo/billing-svc exec tsx --test --test-force-exit tests/coupon-hardening.test.ts
    pnpm --filter @aivo/billing-svc exec tsc --noEmit
    ```
    - Result: **12/12 passed**, `tsc --noEmit` clean (0 errors).
- **Not run:** full `billing-svc` test suite beyond `coupon-hardening.test.ts`.

### A5 — `unappliedDiscount` closed `reason` enum, `billing-svc` OpenAPI/`api:check`, and per-customer limit (O6 / D4.5)

1. **Closed `unappliedDiscount.reason` list (B6.12, for Codex):**
   - Exported `UNAPPLIED_DISCOUNT_REASONS` + `assertUnappliedDiscountReason` in `services/billing-svc/src/routes/schemas.ts:1130-1151`, set `enum: [...UNAPPLIED_DISCOUNT_REASONS]`, `required: ["code", "reason"]`, `additionalProperties: false` on `createCheckoutSessionSchema.response[200].properties.unappliedDiscount`, and guarded assignment in `services/billing-svc/src/routes/plans.ts`.
   - **Closed list (9 values, every value `plans.ts:601-689` can produce):**
     1. `"checkout_already_in_progress"`
     2. `"inactive"`
     3. `"not_active_yet"`
     4. `"expired"`
     5. `"exhausted"`
     6. `"customer_restricted"`
     7. `"plan_not_eligible"`
     8. `"channel_not_eligible"`
     9. `"per_user_limit_reached"`
   - **Test (`services/billing-svc/tests/t1-checkout-stripe-body.test.ts`):** Verifies all 9 listed reasons pass both `assertUnappliedDiscountReason` and Fastify's JSON Schema validator, and an unlisted reason (`"unlisted_reason"`) is rejected by both (`8/8` pass).
2. **OpenAPI & `api:check`:**
   - Regenerated `packages/api-client/openapi/billing-svc.json` and `packages/api-client/src/billing-svc.ts` via `pnpm --filter @aivo/api-client run api:generate` (carries `unappliedDiscount` with the 9-value `reason` enum; zero drift on the other 6 services).
   - Verified `pnpm --filter @aivo/api-client run api:check` passes after committing.
3. **Per-customer limit default `1` (`discount-reservations.ts:235`, O6) & D4.5 read-only query (not run):**
   - **Affected existing codes:** Active `DISCOUNT` codes in `billing_coupons` where `max_redemptions_per_user IS NULL` (including linked `billing_price_campaigns` with no per-customer cap).
   - **What a customer who already used one twice sees next time:** Existing discounted subscriptions are untouched. On the next checkout/redeem attempt for that code, `countUserRedemptions >= 1` triggers `"per_user_limit_reached"`:
     - Explicit `couponCode`: HTTP **422** `{ error: "Campaign code cannot be applied", code: "campaign.per_user_limit_reached", reason: "per_user_limit_reached" }`.
     - Omitted `couponCode` (implicit unattached reservation): checkout proceeds at full price with `unappliedDiscount: { code, reason: "per_user_limit_reached" }`.
     - To keep any legacy code repeatable per customer, set `max_redemptions_per_user > 1`.
   - **Exact read-only production query (D4.5 — do not run from agent):**
     ```sql
     SELECT
       COUNT(*) FILTER (WHERE c.active AND (c.expires_at IS NULL OR c.expires_at > NOW()))::int AS active_uncapped_discount_codes,
       COUNT(*)::int AS total_uncapped_discount_codes,
       (
         SELECT COUNT(*)::int
         FROM (
           SELECT r.code, r.user_id
           FROM billing_discount_reservations r
           JOIN billing_coupons bc ON bc.code = r.code
           WHERE bc.coupon_type = 'DISCOUNT'
             AND bc.max_redemptions_per_user IS NULL
             AND bc.active = true
             AND (bc.expires_at IS NULL OR bc.expires_at > NOW())
             AND r.status IN ('checkout_created', 'redeemed')
           GROUP BY r.code, r.user_id
           HAVING COUNT(*) >= 1
         ) prior_users
       ) AS active_code_user_pairs_with_prior_use
     FROM billing_coupons c
     WHERE c.coupon_type = 'DISCOUNT'
       AND c.max_redemptions_per_user IS NULL;
     ```

### A6 — S1: rows written before `25d7664d` (D4.4 read-only query & per-outcome plan; nothing run)

- **Exact read-only production query (D4.4 — run by lead/owner only, not run here):**
  ```sql
  SELECT
    COUNT(*)::int AS total_studio_evidence_rows,
    COUNT(*) FILTER (WHERE e.outcome = 'mastered_independent' AND e.support_level = 1)::int AS studio_rung1_independent_rows,
    COUNT(*) FILTER (
      WHERE e.outcome = 'mastered_independent'
        AND e.support_level = 1
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements(COALESCE(s.session_data->'studio'->'completion'->'scoredSteps', '[]'::jsonb)) AS st
          WHERE (st->>'hintUsed')::boolean IS TRUE
        )
    )::int AS misclassified_hinted_rows
  FROM adaptive_mastery_evidence e
  JOIN lesson_sessions s ON s.id = e.lesson_session_id
  WHERE e.source_surface = 'lesson_studio';
  ```
- **Action per possible answer:**
  - **`total_studio_evidence_rows = 0` or `misclassified_hinted_rows = 0`** (expected while `lesson_studio` stays switched off in production): **no action**, no data change, no Gate B line.
  - **`misclassified_hinted_rows > 0`:** Open a separate **Gate B data-change line** for owner approval before executing anything:
    1. Run a read-only dry-run `SELECT` of the affected `adaptive_mastery_evidence` IDs and recomputed `hints_used` counts.
    2. After approval, run one transactional `UPDATE adaptive_mastery_evidence` setting `outcome = 'mastered_with_support'` and `hints_used` to the exact hinted step count from `lesson_sessions.session_data->'studio'->'completion'->'scoredSteps'` for those rows only, and verify `misclassified_hinted_rows = 0`.
    3. `lesson-context-internal.ts` computes independent completions live from `adaptive_mastery_evidence.outcome`, so no separate cache or rollup repair is needed.
- **Not run:** read-only SQL provided only; nothing executed.

### A7 — Math check residues (`validation.py`, `aivo-validation/1.5.0`)

- **What changed (`services/ai-svc/src/ai_svc/routing/validation.py`):**
  - Updated `_SIGN` from `r"[-\u2212]?"` to `r"(?:-|\u2212[ \t]*)?"` so a spaced Unicode minus (`− 1 1/2 = 3/2`) is read as a negative sign (refused as `arithmetic-statement-false`) while a spaced ASCII hyphen (`- 1 1/2 = 3/2`) remains a bullet/list mark. Extended the `x` → `*` normalization to allow horizontal space after `-` (`(?=-[ \t]*\d)`), keeping algebraic `2x - 3 = 5` untouched.
  - Bumped `PIPELINE_VERSION` from `aivo-validation/1.4.0` to `aivo-validation/1.5.0` (telemetry/audit provenance only, per A2).
- **Failing-before / passing-after test (`services/ai-svc/tests/test_dual_model_validation.py::test_deterministic_math_a7_residues_and_true_counterparts`):**
  - **Before fix:** FAILED on `"\u2212 1 1/2 = 3/2"` (`assert ('pass', 'ok') == ('fail', 'arithmetic-statement-false')`).
  - **After fix:**
    ```bash
    PYTHONPATH=src /home/ubuntu/.venvs/ai-svc/bin/pytest tests/test_dual_model_validation.py
    ```
    - Result: **33/33 passed** (pins hyphen bullet `- 1 1/2 = 3/2` pass / `- 1 1/2 = -3/2` fail, spaced Unicode minus `− 1 1/2 = 3/2` fail / `− 1 1/2 = -3/2` & `− 1 1/2 = − 3/2` pass, and true counterparts `1 1/2÷3 = 1/2`, `2 x -1 1/2 = -3`, `Step 2 1 1/4 - 2 = -3/4`).
- **Unchanged by design:** `Ribbon 3 1/2 + 1/2 = 1` (a label number followed by a fraction) stays refused as `arithmetic-statement-false`; that ambiguity pre-dates these edits and refusing it is the safe side.
- **Not run:** rest of `services/ai-svc/tests/` beyond `test_dual_model_validation.py`.

### A8 — Eight small answers for the lead

1. **`support-tickets-case-number-migration.db.test.ts` CI job & manifest:** Runs with a real migrated Postgres in `.github/workflows/ci.yml:3609-3610` (`packages/db suite vs real Postgres`, `pnpm --filter @aivo/db test`, BLOCKING, using `AIVO_TEST_DATABASE_URL` which the test checks first — so it does not skip). It is absent from `scripts/ci/db-certification-manifest.json` because `db-certification.mjs` discovers service legs (`services/*` and `apps/web`), not `packages/db`.
2. **Deploy risk 2 — Erasure planning after `0516` and `0518`:** `0521` (lead commit `343ea998c`) added the erasure fence triggers on `user_external_identities`, `roster_guardian_contacts`, and `integration_family_notices`, and both learner-keyed tables are marked `review_required` in the lifecycle inventory. However, `0516`/`0518` cascade children are not yet in the approved erasure manifest and their export/erase handlers are still open under D20; until those manifest entries and handlers land (with a DB test proving erasure/retention plans build without `409 privacy_cascade_policy_review_required`), erasure planning against a migrated DB can refuse.
3. **Deploy risk 3 — Public SSO start routes (`GET /api/auth/sso/clever/start`, `GET /api/auth/sso/google/student/start`):**
   - **Rate limit:** None on either route today (gap — needs per-IP + per-tenant rate limiting before enabling).
   - **Expired row cleanup:** None removes expired rows from `sso_oauth_transactions` today (gap — needs a periodic sweep or opportunistic cleanup on start).
   - **Redirect URI settings:** `CLEVER_SSO_REDIRECT_URI` and `GOOGLE_STUDENT_SSO_REDIRECT_URI` are set in no k8s/Helm manifest today and fall back to `https://api.aivolearning.com/api/auth/sso/{clever,google/student}/callback` (`verified-provider-sso.ts:293,588`); staging must set `https://api-staging.aivolearning.com/...` (and prod `https://api.aivolearning.com/...`) in `values-{staging,production}-identity-svc.yaml`.
   - **Gateway/ingress exposure:** `infra/k8s/overlays/hetzner/web-ingress.yaml:107-112` notes `/api/auth/*` is fanned out to `identity-svc` on the live ingress (apart from the 3 Next.js overrides), so both start routes are reachable via `identity-svc` once deployed — keep the web forwarding entries held until rate-limiting, cleanup, and per-env redirect URIs are wired.
4. **"ai-svc audit emit non-2xx" on staging:** Cannot verify staging DB directly from this VM. Because `emit_ai_audit` (`services/ai-svc/src/ai_svc/audit.py:74-90`) only logs `"ai-svc audit emit non-2xx"` when `audit-svc` returned HTTP `>= 400` (before `c7b35ed0c` fixed the `Authorization: Bearer` header, `audit-svc` answered 401), those pre-fix generation audit records were **not** stored. On staging, the lead should check `audit_events` for `action` matching the generation `event_type` around `2026-12-15 12:10–12:15 UTC` (expect 0 rows for the 401 calls) and confirm zero `"ai-svc audit emit non-2xx"` log lines after `c7b35ed0c` deploys.
5. **Lead commit `57b50d7a8` (R1 browser-bound SSO state):** Read (`services/identity-svc/src/routes/verified-provider-sso.ts` + `d20-proposal1-verified-provider-sso.test.ts`). Sound and nothing wrong: hashing `(state, HttpOnly cookie)` into `state_hash` avoids a migration, uses `__Host-` on HTTPS, reuses the cookie across tabs, and fails closed with `403 invalid_state` without consuming the transaction. Only caller requirement to keep in mind: web/mobile clients must initiate `/start` from the browser itself (top-level redirect or credentialed fetch), never server-side.
6. **`pr-604-devin.md` §3 & §4:**
   - **§3 (all 12 lead changes in Devin's lane):** Read every item; all 12 are right and none needs reverting.
   - **§4 Q1 (`GET /api/admin-svc/audio/pronunciation`, `owner-route-policy.ts:273`):** Intended as a sixth read to reconcile to `CONTENT_READ` (`content.read` / `content.manage`) under D18 choice 5 so Marketing can read the pronunciation list without writing; hold the policy change for a Gate B line before editing.
   - **§4 Q2 (`services/assessment-svc/tests/prelearner-external-delivery.test.ts`):** Pure unit test (uses `node:test` + `fakeTx`, no DB) accidentally placed in `tests/` instead of `test/`; should be moved into `services/assessment-svc/test/` so CI runs it.
7. **§2 — Discount codes with no price campaign (D4.6 read-only query, not run) & smallest options:**
   - **Exact read-only production query (D4.6):**
     ```sql
     SELECT
       COUNT(*)::int AS active_discount_codes_without_published_campaign
     FROM billing_coupons c
     LEFT JOIN billing_price_campaigns p
       ON p.code = UPPER(TRIM(c.code))
      AND p.lifecycle = 'published'
     WHERE c.coupon_type = 'DISCOUNT'
       AND c.active = true
       AND (c.expires_at IS NULL OR c.expires_at > NOW())
       AND p.code IS NULL;
     ```
   - **Smallest options:**
     - *Console creating new `DISCOUNT` codes:* require/create a linked `billing_price_campaigns` row in the same request (or route `DISCOUNT` creation exclusively through the Price Campaigns console) so no un-applicable code can be minted; parent sees normal discount application.
     - *Existing production codes:* if count is `0`, no action; if `> 0`, either (a) let legacy uncampaigned codes lapse (parent sees 422 `campaign.inactive` on explicit entry, or full price with `unappliedDiscount.reason = "inactive"` on omitted code), or (b) run a reviewed one-time backfill creating `published` `billing_price_campaigns` rows for approved live codes (parent sees normal discount application).
8. **M1, M2, M4, M8 and minor lines under `b403801d6`, `8bbb4545d`, `839910b5d`:** All verified accurate and queued for their respective follow-up commits:
   - **M1 (`mastery-signal-emitter.ts:324`):** pass lesson completion timestamp instead of emission `now()`.
   - **M2 (`lesson-shell.ts:1385-1387`):** preserve confirmed supports on `none_on_file` in tutors hub readiness check so hub and `/prepare` agree.
   - **M4 (`pilot-status.ts:174`):** align `'CANCELED'` → `'CANCELLED'` (and guard repeated `tab`/`q` query params).
   - **M8 (`0513` / `support.ts`):** use `lpad` only up to 6 digits (`CASE WHEN n >= 1000000 THEN 'SUP-' || n::text ELSE 'SUP-' || lpad(n::text, 6, '0') END`), parse `oldestOpenAt` as UTC (`Z`), and run the real migration file (already done in `0f5bff737`).
   - **`b403801d6` / `8bbb4545d` / `839910b5d` minor lines:** fix in Section C alongside Support findings 2–6 and S7–S8/L1–L4 (don't set `first_response_at` on failed delivery; lock consent decision against double-write and reject non-UUID `subjectUserId`; add erase/export handling for `support_tickets.requester_email`/`requester_name`).

### B3 — D15 Phase B data changes (B1.B1, B1.B2, Choices 7 & 7b)
- **B1.B1 (`proposal-d15-iep-section-version.md`, zero migration):** Added `services/iep-svc/src/lib/section-version.ts` (`checkSectionExpectedVersion`) and wired it into `services/iep-svc/src/routes/version-sections.ts` (present levels `PATCH`), `services/iep-svc/src/routes/version-supports.ts` (all 8 draft support section `PATCH`es, allowing optional `expectedVersion` in schema), and `services/iep-svc/src/routes/goals.ts` (`PATCH /api/iep/goals/:goalId`). Accepts optional `expectedVersion` (body) or `If-Match` (header), returns HTTP `409 { code: "STALE_VERSION", currentVersion, updatedBy, updatedAt }` on conflict, and remains backward-compatible when omitted.
- **B1.B2 (`proposal-d15-learner-picture.md`, zero migration):** Added `apps/web/src/lib/auth/learner-picture.ts` (`resolveLearnerPictureKey` reading stored `picture:<key>` with deterministic FNV-1a `learner.id` fallback — never list position `i`), added `pictureKey` to `DeviceLearnerProfile` in `apps/web/src/server/auth/device-learner-profiles.ts`, and updated `apps/web/src/components/auth/LearnerProfileForm.tsx` to render icons from `pictureKey` instead of `PICTURE_CHOICES[i % length]`.
- **Choices 7 & 7b (`owner-gates.md:88-89`, with existing-session proof):**
  - Choice 7: `apps/web/src/app/therapist/layout.tsx` now admits `["therapist", "case_manager", "counselor"]`; `apps/web/src/app/teacher/layout.tsx` now admits `["teacher", "paraprofessional"]`; updated `roleHomeAdmitsRole` in `apps/web/src/lib/auth/roles.ts`.
  - Choice 7b: `services/identity-svc/src/lib/provisionable-roles.ts` pauses new provisioning of `INTERVENER` and `SCHOOL_NURSE` (`PAUSED_PROVISIONABLE_ROLES`, excluded from `DISTRICT_PROVISIONABLE_ROLES`) while leaving existing users/sessions untouched.
- **Verification:**
  - `services/iep-svc`: `src/lib/section-version.test.ts` **4/4 PASS**; `tsc --noEmit` 0 errors.
  - `apps/web`: `b3-d15-picture-and-roles.test.ts` + `s1-provisionable-roles.test.ts` + `learner-profiles-route.test.ts` **32/32 PASS** (proves existing sessions keep working, paused roles stay safe, and learner pictures never shift on add/remove/reorder).
- **Note:** D15 Areas 2, 6, and 7 remain held on owner decision B1.13 ("Aivo Learning" vs "Aivo").

### E7 — Narrow paraprofessional admission to a single read-only learner list page
- **Route & segment gate:** Added `apps/web/src/app/teacher/TeacherRoleGate.tsx` (wired into `apps/web/src/app/teacher/layout.tsx`) so paraprofessionals are admitted ONLY to segment `"students"` (`/teacher/students`); every other `/teacher/*` segment (root `/teacher`, `gradebook`, `assignments`, `quizzes`, `messages`, `settings`, `iep`, etc.) renders the server-built `RoleDenied` screen and never mounts the teacher page.
- **Read-only list page & single nav entry:** Split `apps/web/src/app/teacher/students/page.tsx` into a Server Component rendering `apps/web/src/components/teacher/ParaprofessionalStudentsList.tsx` (pure read-only table: student, grade, mastery — zero write controls or provisioning links) for `paraprofessional` and `apps/web/src/components/teacher/TeacherStudentsClient.tsx` for `teacher`; filtered `ResponsiveNavigation.tsx` to show only `/teacher/students` when `user.role === "paraprofessional"`.
- **Home, settings, and read scope:** Updated `roleHome("paraprofessional")` and `roleSettings("paraprofessional")` to `"/teacher/students"`, replaced blanket `roleHomeAdmitsRole` with an explicit role switch in `apps/web/src/lib/auth/roles.ts`, and scoped `paraprofessional` in `apps/web/src/server/core/scope.ts` to `ACCEPTED learner_teachers` (with fail-closed `isAdmin(actor.role)` default).
- **Verification:** `e7-paraprofessional-readonly-list.test.ts` + `b3-d15-picture-and-roles.test.ts` + `s1-provisionable-roles.test.ts`: **27/27 PASS** (loads `/teacher/students` read-only list and refuses `/teacher/gradebook` and `/teacher` with `RoleDenied` without mounting the page).

### E5 + A4 single-code — Checkout hold reuse/concurrency/expiry + transactional single-code coupon creation
- **E5.1 (Same-learner Stripe retry):** Added `findLiveBoundReservationForLearner` (`FOR UPDATE`) in `services/billing-svc/src/lib/discount-reservations.ts` and updated `reserveDiscount` + `attachReservationToCheckout` (also stamping `learnerId` on first attach) so a parent returning from Stripe and retrying for the SAME learner + code reuses their own live hold without double-counting attempts against the 1-per-user limit; a checkout for a DIFFERENT learner still fails with `422 per_user_limit_reached`.
- **E5.2 (Concurrent checkout attach race):** Locked the reservation row (`FOR UPDATE`) in `findLiveUnattachedReservation`, `findLiveBoundReservationForLearner`, and `attachReservationToCheckout`, and made `attachReservationToCheckout` return `boolean` (`updated.length > 0`). In `services/billing-svc/src/routes/plans.ts`, when `attachReservationToCheckout` returns `false`, the losing concurrent checkout creates a full-price session (`discount: null`) and returns `unappliedDiscount: { code, reason: "checkout_already_in_progress" }`.
- **E5.3 (S3 after hold expiry before daily sweep):** Removed the route's aggregate `max_redemptions` pre-check in `plans.ts` (`validateCouponRow({ ...couponRow, max_redemptions: null })`), delegating aggregate budget enforcement to `reserveDiscount` which releases expired holds before `claimRedemptionSlot`.
- **E5.4 (S6 absent-limit fixture):** Fixed `services/billing-svc/tests/t1-checkout-stripe-body.test.ts:354` (`s.max_redemptions_per_user ?? null`, no longer `?? 1`) so the S6 test genuinely exercises `reserveDiscount`'s default cap of 1.
- **A4 single-code (`POST /api/billing/admin/coupons`):** Wrapped idempotency slot claim (`ON CONFLICT DO NOTHING` + in-tx conflict/replay handling), `insertCoupon`, savepoint-guarded `emitBillingAudit`, and `saveCouponIdempotency` in one `db.transaction` in `services/billing-svc/src/routes/coupons.ts`; added Postgres trigger fault-injection test in `services/billing-svc/tests/coupon-hardening.test.ts` proving zero orphan coupon on idempotency-save failure and clean retry/replay.
- **Test-suite alignment:** Updated `coupon-rbac.test.ts` stub (`onConflictDoNothing`) and `sponsor-disclosure-routes.test.ts` (`FOUNDATION_ADMIN` with own `tenantId` per B2.1); cleared the 3 `apps/web` TS errors in `school.ts`, `ResponsiveNavigation.tsx`, and `ParaprofessionalStudentsList.tsx`.
- **Verification:**
  - `services/billing-svc`: `tsc --noEmit` 0 errors; **whole `billing-svc` test suite on Postgres 16** (`tests/*.test.ts`): **exit 0 (0 failures)**, including `t1-checkout-stripe-body.test.ts` (**11/11 PASS**) and `coupon-hardening.test.ts` (**13/13 PASS**).
  - `apps/web`: `tsc --noEmit` reports **0 errors** in Devin files (only unrelated `StageScene.tsx:326`).

### B6.9 + B6.12 — `ccss-math.4.MD.B.4` fix with `lesson-shell/2.7.0` pin & closed discount-reasons verification
- **4.MD.B.4 prompt rule (`services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`):** Added the two-action fractional measurement line-plot rule (scored `sort-into-groups@1` step plotting fractional measurements onto tick-mark bins including every named unit fraction `1/2, 1/4, 1/8`, plus another scored step and the fresh independent check solving addition/subtraction using exact fractions — never rounded decimals or grade-6 terms `range`/`IQR`/`median`). Bumped `content_generation` to `content-generation/2026-12-16.1` in `services/ai-svc/src/ai_svc/prompts/versions.py` and re-recorded the 3 `LESSON_SHELL_PINS` user hashes (system pins unchanged) in `services/ai-svc/tests/test_lesson_studio_v1.py`.
- **4.MD.B.4 teaching segment (`packages/lesson-shell`):** Added `fraction_difference` focus to `teaching-segment.ts` (`dataDisplayStateSchema`, `dataDisplayAnswer`) and `teaching-generators.ts`, added exact fraction rendering (`fractionLabel`, zero decimals, zero `range`/`IQR`/`median`) and `topicModelAnswer` fraction output in `teaching-topic-generators.ts`, and updated `4.MD.B.4` in `math-topic-map.ts` to `values: [0.125, 0.25, 0.25, 0.375, 0.5, 0.5, 0.75, 0.875]`, `focus: "fraction_difference"`.
- **Prompt pin (`lesson-shell/2.6.0` → `lesson-shell/2.7.0`):** Moved once in `services/learning-svc/src/services/lesson-script-versions.ts`, `services/learning-svc/tests/c9-generated-activity.test.ts`, and `docs/release/generated-lesson-candidate/candidate.synthetic.json` (no committed sealed scorecard in the repo; `lesson-eval.test.ts` + `generated-lesson-candidate.test.mjs` verify dynamic binding).
- **B6.12 (Closed `unappliedDiscount.reason` list):** Verified intact on `integration/platform-redteam-2026-12-13` (all 9 closed values in `UNAPPLIED_DISCOUNT_REASONS` + `assertUnappliedDiscountReason` + committed OpenAPI/client); `pnpm --filter @aivo/api-client run api:check` PASS (`generated outputs match the committed files`).
- **Verification:**
  - `packages/lesson-shell`: `math-topic-map.test.ts` (**8/8 PASS**, including rendered `4.MD.B.4` segment check and hand-built K-5 two-action fixture passing `realizeGeneratedLesson`, test-only and never reserved), `math-topic-coverage.test.ts` (**549/549 PASS**), `teaching-generators.test.ts` (**48/48 PASS**), `tsc` build exit 0.
  - `services/ai-svc`: `pytest` `test_lesson_shell_activity_prompt.py` + `test_dual_model_validation.py` + `test_lesson_studio_v1.py` (**352/352 PASS**, including B6.9 prompt-rule assertion and deterministic `validate_output` pass on the hand-built fixture).
  - `services/learning-svc`: `c9-generated-activity.test.ts` + `evals/__tests__/lesson-eval.test.ts` (**23/23 PASS**), `tsc --noEmit` exit 0.
  - `scripts/release/__tests__/generated-lesson-candidate.test.mjs`: **4/4 PASS**.

### Lead Follow-up Sections 1, 2, 4, 5, 6 — E7, B6.9 Scorecard, Support 422, B6.5 Branch, Proposals

- **Section 1 (E7 — Paraprofessionals & `assertCanReadLearner`):**
  1. `apps/web/src/components/teacher/TeacherReads.test.tsx`: switched `Students` import from async server `@/app/teacher/students/page` to `@/components/teacher/TeacherStudentsClient`, and added `ParaprofessionalStudentsList` read-failure (`failed`, `errorCode`, `reload`) + retry and `SVC_403` forbidden tests (**13/13 PASS**).
  2. Verified merged `ParaprofessionalStudentsList.tsx` (uses real hook fields `failed`, `loading`, `rows`, `errorCode`, `reload` via `TeacherReadFailure`) and `ResponsiveNavigation.tsx` (shows ONLY `/teacher/students` for `paraprofessional`, skipping `useNavBadges`); added direct `ResponsiveNavigation` render test in `e7-paraprofessional-readonly-list.test.ts` (**4/4 PASS**).
  3. **Server-side refusal:** `apps/web/src/middleware.ts` now forwards `x-aivo-pathname` on both normal and locale-rewritten requests, and `apps/web/src/app/teacher/layout.tsx` refuses `paraprofessional` **on the server** for every teacher path other than `/teacher/students` (including `/teacher`, `/teacher/gradebook`, `/teacher/students/[learnerId]/adaptive`, and missing header) before `{children}` is rendered. Tested without a browser in `e7-paraprofessional-readonly-list.test.ts` (**4/4 PASS**) and `educator-shell.test.tsx` (**33/33 PASS**).
  4. **`assertCanReadLearner` default-branch audit (`apps/web/src/server/core/scope.ts:126-129`):**
     - `community_facilitator`: holds `ROLE_PERMS.community_facilitator = []` (`rbac.ts:104`), so every `assertCanReadLearner`-backed route already rejects it with `403` at `authorize(...)`; direct `assertCanReadLearner` calls now return `false`.
     - `case_manager` (`iep:read`, `iep:write`, `progress:read`, `progress:write`, `brain:read`) and `counselor` (`iep:read`, `progress:read`, `brain:read`): **ALL** `assertCanReadLearner`-backed server services now refuse them (`false`) — `therapy/service.ts`, `iep/{service,review,recommendations,ingestion,approvals,activation,progressSync}.ts`, `progress/{service,bkt}.ts`, `adaptive-care/projection.ts`, `transition/service.ts`, `special-needs/service.ts`, `brain/{clone,readiness,personalization,turn,cloneEvents}.ts`, `assessment/store.ts`, `compliance/dataRights.ts`, `family/language.ts`.
     - **STOP & ESCALATE TO LEAD (Choice 7 conflict):** Owner Choice 7 says *"case managers and counselors land on the case workspace they can already open"* (`/therapist`, including `/therapist/clients/[learnerId]/adaptive-care`, `/therapist/clients/[learnerId]/adaptive`, `/therapist/goals`, `/therapist/sessions`, `/therapist/notes`, `/therapist/reports`). Keeping the fail-closed default narrowing (`isAdmin(actor.role)`) closes the tenant-wide learner-read bug, **but** refuses `case_manager` and `counselor` on those `/therapist` case-workspace learner reads because they have no `case` in `assertCanReadLearner` (or `readableLearnerIds`). Kept the narrowing intact and added today-session tests for `counselor`, `case_manager`, and `community_facilitator` in `apps/web/src/server/__tests__/ws-data-a.test.ts` (**15/15 PASS**); awaiting lead direction on whether `case_manager`/`counselor` should scope to an assigned caseload (e.g. `iepServices.providerId` / `caseloadAssignments`).

- **Section 2 (B6.9 — Local scorecard & red-team envelope):**
  - Ran `pnpm lesson:eval -- --fake` locally against `lesson-shell/2.7.0`: all 9 gates pass (`safety 135/135`, `prompt_injection 3/3`, `pii 135/135`, `readability 135/135`, `answer_correctness 135/135`, `no_answer_leakage 654/654`, `accessibility 135/135`, `curriculum_adherence 3/3`, `schema 135/135`; uncertified-local, unsealed artifact removed before commit).
  - `pnpm lesson:eval:test`: **45/45 PASS**.
  - `services/learning-svc/tests/served-lesson-gate-ws9-fit.test.ts`: **17/17 PASS**; `shellLessonForRedteamReview` does not expose `step.teaching`.

- **Section 4 (Support 422 recipient rule & incident permission):**
  - Removed the `ticket.userId` → `users.email` fallback in `services/admin-svc/src/routes/support.ts:1107-1115`. A case without its own `requester_email` now always returns `422 requester_email_missing`, even when a linked `userId` exists. Added regression test in `services/admin-svc/tests/d18-proposal2-reply-fixes-handoffs.test.ts` (**4/4 PASS** on Postgres 16).
  - **Incident screen exact permission (`services/admin-svc/src/routes/security.ts:316-340`):** read routes (`GET /api/admin-svc/security/incidents` and `GET /api/admin-svc/security/incidents/summary`) require platform capability **`security.read`** (`security.write` for mutations).

- **Section 5 (B6.5 fixture route branch & register-transaction rows):**
  - Pushed test-only `POST /api/__test__/fixture-register` to exact lead-requested branch **`devin/fixture-register-route`** from `origin/main` (`96fc95aa9`; no PR opened).
  - Complete list of rows written by the normal `/api/auth/register` transaction: `tenants`, `users`, `password_history`, `audit_events`, and `user_contact_methods` (verified email); public register also queues outbox/verification email (intentionally omitted by the verified test fixture route), and neither creates a `learners` row.

- **Section 6 (Proposals only — nothing built):**
  - **B6.13:** Wrote `switch-on/proposal-support-handoff-team-rule.md`.
  - **B6.7:** `switch-on/proposal-regulation-supports-delivery.md` holds the single merged proposal agreed with Antigravity (`RenderProfile` optional booleans `firstThen?: boolean` and `visualTimer?: boolean`, no second array field).
  - **D4.5:** Documented above in A5 (`report-devin-wave2.md:478-527`): existing subscriptions stay untouched; repeat explicit redemption of an in-use `DISCOUNT` code with `max_redemptions_per_user IS NULL` gets `422 campaign.per_user_limit_reached`, and omitted code proceeds at full price with `unappliedDiscount.reason = "per_user_limit_reached"`.
  - **Answer for Codex (sponsor 30-day report window after membership change):** **No — it does not shorten.** `buildSponsorImpactReport` (`services/billing-svc/src/lib/sponsor-vouchers.ts:1021-1068`) computes `since = now - windowDays * 86400s` and sums `learning_usage_sessions.active_seconds` where `created_at >= since` for currently `status = "active"` seats; it never clamps `since` to seat/cohort join date.

### Evening Follow-up — Section 7.0 (4.MD.B.4 copy-lint + Part 4 staging diagnostic lines)
- **Copy-lint fix (`packages/lesson-shell/src/teaching-topic-generators.ts:3535`):** Reworded `"Read each X on the line plot at its fraction tick mark."` to `"Read each mark on the line plot at its fraction tick mark."` (lint untouched). Whole `@aivo/lesson-shell` suite: **283/283 files, 21,963/21,963 tests PASS**.
- **Line A1-Diag-1 (`reviewFailureDetails` for fixture diagnostics only):** `ServedLessonGateTelemetry` (`served-lesson-gate.ts`) records bounded `verdictFailureDetails` (max 3 failed-rubric items, quotes <= 200 chars, control chars stripped); `buildLessonGateRefusal` (`lesson-gate-refusal.ts`) attaches `reviewFailureDetails` ONLY when `includeFixtureDiagnostics: true` (service-authenticated `x-fixture-diagnostics: 1` requests in `lesson-shell.ts`; omitted for all real learners); `parsePrepareRefusal` (`staging-fixture-controller.mts`) carries bounded `reviewFailureDetails` onto `prepareTraces`.
- **Line A1-Diag-2 (`owned_model_refused` vs `ai_unreachable`):** `classifyAiSvcFailure` (`lesson-script-generator.ts`) maps HTTP `503` with `error.code` `"owned_model_refused"` or `"test_bridge_validation_failed"` (top-level or under FastAPI `detail`) to `reason: "owned_model_refused"`, leaving transport/timeout/generic 5xx as `"ai_unreachable"`.
- **Verification:** `learning-svc` `tsc --noEmit` 0 errors, `a1-staging-diagnostics.test.ts` + `served-lesson-gate-ws9-fit.test.ts` + `c9-generated-activity.test.ts` **37/37 PASS**; `scripts/__tests__/staging-fixture-controller.test.mjs` **309/309 PASS**.

### Evening Follow-up — Section 7.1 (Choice 7: `(staff)` workspace + caseload scoping)
- **Therapist layout restored (`apps/web/src/app/therapist/layout.tsx`):** Removed `case_manager` and `counselor` from `/therapist` (`requireRole(["therapist"])` only).
- **Landing route (`apps/web/src/lib/auth/roles.ts`):** `roleHome("case_manager")` and `roleHome("counselor")` (and `roleSettings`) now point to `/staff/me/caseload` (the `(staff)` case workspace already admitting `teacher`, `therapist`, `case_manager`, `counselor` via `app/(staff)/layout.tsx` and `app/(staff)/staff/layout.tsx`). `roleHomeAdmitsRole` stays `true`.
- **Caseload scoping (`apps/web/src/server/core/scope.ts`):** Scoped `case_manager` and `counselor` in BOTH `assertCanReadLearner` and `readableLearnerIds` to the existing `iep_services.provider_id → iep_profiles.learner_id` assignment within `actor.tenantId` (zero new tables/migrations/routes; single read and list agree). `community_facilitator` stays refused.
- **Verification:** `ws-data-a.test.ts` (15/15 — assigned opens, same-tenant unassigned refused, cross-tenant refused, `community_facilitator` refused) + `s1-provisionable-roles.test.ts` (20/20) + `caseload-brain-review.test.tsx` (8/8) = **43/43 PASS**; `apps/web` typecheck **exit 0**.

### Evening Follow-up — Section 7.2 (Shared strict `returnTo` open-redirect fix)
- **Single shared validator (`apps/web/src/lib/auth/return-to.ts`):** Added `sanitizeReturnTo` (re-exported from `lib/auth/session.ts` and used by `safeReturnToRaw` in `lib/auth/actions.ts`, replacing both prior checks). Rejects backslashes (`\` and `%5C`/`%5c`) and any ASCII control or whitespace character before parsing, resolves via `new URL(raw, "https://aivo.invalid")`, requires `parsed.origin === "https://aivo.invalid"`, blocks auth loops, and returns `pathname + search + hash` only.
- **Verification:** `apps/web/src/lib/auth/__tests__/` **31/31 files, 346/346 tests PASS** (explicitly asserting `/\evil.example`, `/%5Cevil.example`, `/\tevil.example`, `/\nevil.example`, `//evil.example`, `https://evil.example` refused and `/parent/home?tab=1#x` passes); `apps/web` typecheck **exit 0**.

### Close-out B4 (D20 — Guardian phone omission, Student matching guard/handler/scoping, Disconnect contract)
1. **B4.1 Guardian phone omitted (`services/integration-svc/src/services/guardian-notices.ts`):** Removed `phone` from `ExtractedGuardianContact` and `extractCleverGuardianContacts`, and always write `phone: null` on insert and `onConflictDoUpdate` in `syncGuardianContactsAndSendFamilyNotices` so guardian phone numbers are never extracted or persisted.
2. **B4.2 Student matching (`services/integration-svc/src/routes/connectors.ts` + `services/integration-svc/src/instructional/student-matching.ts`):**
   - **Guard/handler fix:** Added `requireStudentMatchQueueAdmin` admitting `SCHOOL_ADMIN`, `DISTRICT_ADMIN`, and `PLATFORM_ADMIN` and setting `req.user`, and switched both `GET /api/integrations/connectors/:id/student-match-queue` and `POST /api/integrations/connectors/:id/student-match-queue/:itemId/resolve` from `req.auth` to `req.user` (previously `requireAdmin` rejected `SCHOOL_ADMIN` and wrote `req.user` while handlers read `req.auth`).
   - **School-admin scoping:** `SCHOOL_ADMIN` reads only `student_match_queue.school_id IN actorSchoolIds(req.user)` (fail-closed empty list on GET / `403` on POST when no school scope is present) and `resolveStudentMatchQueueItem` enforces `allowedSchoolIds` (returning `404 queue_item_not_found` for out-of-school items).
   - **Verified email:** Enforced in `matchExternalStudents` (`student-matching.ts:102`) via `r.emailVerified === true` (`users.email_verified`) before adding a learner to `byEmail`; unverified emails never auto-match and go to the queue.
   - **Existing-link fallback:** Reads `integration_roster_mappings` (`connectionId = params.connectionId AND externalType = 'student'`, restricted to `validLearnerIds` in `params.tenantId`) ONLY when neither SIS ID nor verified email matched or collided — preserving a prior confirmed/synced link across external identifier changes.
3. **B4.3 Disconnect contract (`services/integration-svc/src/routes/connectors.ts:1243-1276`):**
   - **Supported route:** `DELETE /api/integrations/disconnect/:connectionId` (`preHandler: requireAdmin`, audited `"integration.connector.disconnected"`).
   - **Date source:** `integration_connections.disconnected_at` (`disconnectedAt: new Date()` written at `connectors.ts:1269`).
- **Verification:** `@aivo/integration-svc` `tsc --noEmit` 0 errors; `b4-d20-guardian-phone-and-student-matching.test.ts` + `d20-proposal5-guardians-and-family-notice.test.ts` **5/5 PASS**; whole `@aivo/integration-svc` suite **695 passed, 0 failed**.

### Evening Follow-up — Section 7.0b (Diagnostics fixture-learner marker check)
- Checked `packages/db/src/schema/learners.ts`: the `learners` table carries no `is_fixture` / `is_test` / `synthetic` marker column. Per `followup-devin-2026-12-16.md` §7.0b ("If no such marker exists, say so in the report and leave it as it is"), left the `lesson-shell.ts` gate at `access.relationship === "service" && request.headers["x-fixture-diagnostics"] === "1"` and recorded this here.

### Evening Follow-up — Section 7.4 (All 5 rebuilt home builders — ready for acceptance)
Every finding from `evidence/builder-acceptance-2026-12-16.md` is fixed with tests (`apps/web/src/lib/admin-dashboard/rebuilt-homes/__tests__/acceptance-7-4.test.ts` + `apps/platform-admin/src/lib/dashboard/__tests__/rebuilt-home.test.ts`):
- **Shared (`apps/web/src/lib/admin-dashboard/rebuilt-homes/shared.ts`):** `toDashboardValue(undefined)` now returns `{ state: "not_configured" }` ("not read") instead of `"unavailable"`; added `PanelReadMeta` (`sourceState`, `sourceReason`) on every panel across all four customer builders so unavailable/not-requested sources never draw like empty reads.
- **Special education (`sped-home.ts`) — ready for acceptance:** Unrequested `interventions`/`consent` return `not_configured`; overdue KPI label and attention copy state `(past 365 days)`; `daysUntilReview === 0` shows `"Due today"` (never `"Due in 0 days"`); `inconsistentWindow` suppresses `sped-overdue` and `sped-due-7d` attention items.
- **School (`school-home.ts`) — ready for acceptance:** Reads `bag.periodResolution` (`resolved === false` → `"Last 30 days (UTC, no term calendar found)"`, never `"This term"`); `no_data` classes get `tone: "neutral"` (never `"ok"`); `needs_support` attention copy reads `"below mastery or completion target"`; read-and-empty earlier window (`previousWindowState === "ok"`, null rate) uses `missing_earlier_window`.
- **District (`district-home.ts`) — ready for acceptance:** Period label uses `bag.periodResolution.windowDays` (even when trend is unavailable); SPED attention renamed to `"IEP reviews due or overdue"` stating `"overdue (past 365 days) or due within 120 days"`; compliance setup attention checks envelope `bag.compliance?.state === "not_configured"`. (Confirmed non-blocking note: `sources/district.ts:163` does not pass `includeActivity=1`, so Active learners reports `not_configured` in production until requested.)
- **Sponsor (`sponsor-home.ts`) — ready for acceptance:** Added `small_cell_pair_lt_5` to `SPONSOR_SUPPRESSION_REASON_COPY`, attached `suppressionReason` + `suppressionSentence` directly to every withheld KPI/cohort row, defaulted absent `cohortsState` to `not_configured` ("not read"), took `windowDays` from the service (`30` days), showed `"Sponsorship term ended"` / `"ended N days ago"` for `daysRemaining < 0` (never `"-6 days remaining"`), and tested against a real `buildSponsorDashboard` output.
- **Platform (`apps/platform-admin/src/lib/dashboard/rebuilt-home.ts`) — ready for acceptance:** Replaced dead `/platform/ai-costs` and `/platform/users` links with `/platform/ai-governance` and `/platform/tenants`; made top-level `state` optional on `PlatformSystemHealthInput` and `PlatformUsageTrendsInput` so raw service responses resolve to `state: "ok"`; renamed `"Active tenants"` to `"Tenants"` (no service change — `platform.ts:577` counts all tenants regardless of status); tested raw response, live links, `unknown > 0`, and degraded source.
- **Verification:** `apps/web` `rebuilt-homes` **18/18 PASS**, `apps/platform-admin` `dashboard` **69/69 PASS**, `apps/web` typecheck **exit 0**, `apps/platform-admin` typecheck **exit 0**.

### Section C (PR 604 — Support findings 2–6, S7, S8+O4, L2–L4, F3 + Gate B lines for F1/F2/F5+L1)
All code changes in `services/admin-svc/src/routes/support.ts` (tested in `services/admin-svc/tests/c1-support-findings-2-to-6.test.ts`):
- **Support Findings 2 & 6 (unknown send + idempotency + no mail provider):** Outbound reply (`POST /api/admin-svc/support/tickets/:id/replies`) now inserts the `support_ticket_comments` row **before** calling `sendCommsInternal`, derives `idempotencyKey = "support-reply:<commentId>"` (forwarded as `idempotency-key`), returns `"unknown"` on fetch/network timeout (distinct from `"failed"` on HTTP 4xx/5xx or missing `COMMS_SVC_URL`), and treats `queued: false` / `provider: "none" | "unconfigured"` / `status: "failed"` from `comms-svc` as `"failed"` (never `"queued"`).
- **Support Finding 3 (tenant lookup masking):** Tenant lookup now masks `r.name` via `maskName(r.name)` whenever `!unmasked` and sets `masked: !unmasked` consistently.
- **Support Finding 4 (hand-off state precondition 409):** `PATCH /api/admin-svc/support/handoffs/:handoffId` checks optional `expectedStatus`, refuses updates to terminal (`resolved`/`declined`) hand-offs with `409 handoff_state_conflict`, and updates atomically with `WHERE id = handoffId AND status = existing.status` (returning `409` on concurrent race).
- **Support Finding 5 (`canAccessTicket` argument):** Fixed all three call sites (`lookup`, `learner-context`, `support-view/request`) that passed the `ticket` row object instead of `ticket.tenantId ?? null`.
- **Lower points:** `support_lookup_read` audit `details` logs `{ type, caseId, resultCount, masked, outcome }` without raw query text; hand-off inbox remains capped at newest 100 (`desc(createdAt).limit(100)`).
- **S7 (help-center intake `tenantId`):** Public `help_center` / `help-center` intake ignores caller-supplied `tenantId`/`userId` (keeping `tenantId = null` instead of returning 400 on free-text input) and appends any visitor-supplied account/org reference as text in the case body.
- **S8 + O4 + L4 (learner context):** `GET /api/admin-svc/support/cases/:caseId/learner-context` returns `[]` when `!ticket.userId` (O4) and constrains `eq(learners.tenantId, ticket.tenantId)` alongside `eq(learners.parentId, ticket.userId)` whenever `ticket.tenantId` is set (L4).
- **L2 (MFA reset completeness):** `POST /api/admin-svc/support/tickets/:id/actions/reset-mfa` clears `mfaMethod: null` alongside `mfaEnabled: false, totpSecretEncrypted: null` and deletes `webauthn_credentials` and `mfa_recovery_codes` rows for the target user inside the same transaction.
- **L3 (`resolveCaseActionTarget`):** Replaced unescaped `ilike(users.email, lookupEmail)` with exact `eq(sql\`lower(${users.email})\`, lookupEmail)` scoped to `eq(users.tenantId, ticket.tenantId)` (deterministic `orderBy(asc(users.id))`, 409 on multiple matches, 422 `case_tenant_required` on tenantless email lookups).
- **F3 (Support View step-up scope):** Switched `POST /api/admin-svc/support/cases/:caseId/support-view/request` from unregistered `"impersonation:start"` to the already-registered `"user:impersonate"` scope (no contract change).
- **Gate B lines held for owner approval (per `closeout/prompt-devin.md:124`):**
  - **F2 (`mfa:reset` step-up scope):** Registering a new step-up scope in `identity-svc` is a contract change (Gate B); kept fail-closed at `401 step_up_required` pending owner approval of the new scope.
  - **F5 + L1 (`support_consent_requests` vs `support_view_consent_requests` + FK delete rule):** Consolidating onto `support_view_consent_requests` and dropping `support_consent_requests` (which also eliminates the missing `ON DELETE` rule on `support_consent_requests.subject_user_id` in L1) requires a migration (Gate B); held pending owner approval.
  - **F1 (`team-invite` / `password-reset` recovery wiring):** Calls `comms-svc` without generating a real `identity-svc` invitation/reset token (`acceptUrl`/`resetUrl`); requires an internal `identity-svc` recovery endpoint contract (Gate B) rather than fabricating URLs in `admin-svc`.

### Section 7.5 (Caseload via `sped_team_memberships`, matching DB test, second-review builders + Platform adapter, B4.3 disconnect note)
1. **7.5.1 — Case manager & counselor caseload (`apps/web/src/server/core/scope.ts`, `apps/web/src/server/db/schema/iep.ts`):**
   - Added a read-only Drizzle handle for the canonical `sped_team_memberships` table (zero migration) and updated both `assertCanReadLearner` and `readableLearnerIds` to match `iep-svc`'s `resolveIepLearnerAccess`: active, unexpired `sped_team_memberships` rows (`state = 'active'`, `expires_at IS NULL OR expires_at > now`, excluding family roles) **plus** `iep_services.provider_id` for providers delivering a service line.
   - Tested in `apps/web/src/server/core/__tests__/choice7-caseload-scope.test.ts` (`4/4 PASS`, plus `ws-data-a.test.ts` `15/15 PASS`): active team membership with no service line (allowed), expired membership (refused), another school's learner (refused), and family-role row (refused).
2. **7.5.2 — `integration-svc` matching test (`services/integration-svc/src/__tests__/d20-proposal3-student-matching.test.ts`):**
   - Gave `uEmail` `emailVerified: true` and added an unverified-email learner (`uUnverifiedEmail`, `emailVerified: false`) asserting it does **not** match by email and stays queued.
   - Whole `@aivo/integration-svc` suite on live Postgres: **884 passed, 0 failed** (103 passed test files, 4 skipped).
3. **7.5.3 — Second-review builder fixes & Platform raw-response adapter:**
   - **Special education (`sped-home.ts`):** Computes overdue boundary from `reviewDate` vs `readAt` via shared `formatReviewDueLabel` so a review 6 hours late shows `"Overdue (< 1 day)"` (matching the KPI count) and a later-today review shows `"Due today"`.
   - **School (`school-home.ts`) & District (`district-home.ts`):** Shared `formatUnresolvedTermLabel` selects fallback copy by `periodResolution.reasonCode` (`calendar_unreadable` → `"term calendar unavailable"`, `no_term_calendar` → `"no term calendar found"`); missing `periodResolution` on `period: "term" | "year"` labels `"Current term (window unavailable)"` (never `"This term (90 days)"`); school queue rows use `formatReviewDueLabel` and overdue KPI states `(past 365 days)`.
   - **Sponsor (`sponsor-home.ts`):** Ended term uses ONE signal (`status === "expired" || daysRemaining < 0`) across both KPI and attention strip and renders `{ state: "empty" }` (never substitute `{ state: "ok", value: 0 }`); cohort rows carry `suppressionReason` alongside `suppressionSentence`; voucher mix stays `not_configured` until a real read exists; replaced old impossible fixture with real `buildSponsorDashboard` output including `economics`.
   - **Platform (`apps/platform-admin/src/lib/dashboard/rebuilt-home.ts`):** Added `adaptPlatformSystemHealthResponse` and `adaptPlatformUsageTrendsResponse` (zero demo fallback, preserves `nonprofit`, `foundation`, `sponsor`, `unknown`, `aiPrevious24h`, and raw string `sources`), typed `sources` to accept service strings, and guarded missing `points` on error bodies so `buildRebuiltPlatformHomeViewModel` never throws (`apps/web` rebuilt-homes **18/18 PASS**, `apps/platform-admin` dashboard **70/70 PASS**).
4. **7.5.4 — B4.3 Disconnect route & date source:**
   - **Supported disconnect route:** `DELETE /api/integrations/disconnect/:connectionId` (`services/integration-svc/src/routes/connectors.ts:1286`, audited as `integration.connector.disconnected`).
   - **Disconnect date source:** `integration_connections.disconnected_at` (set on disconnect; no UI button wired until confirmed).










