# Family adaptive-learning journey — design-system foundation: implementation report

Branch `claude/aivo-adaptive-learning-journey-ekly36` · source package
`design_handoff_family_journey/` (hub + Stations 1–3, token map, 33-component
inventory, API mapping, acceptance criteria).

Every completeness claim below is backed by a command that ran in this session;
§9 lists the commands and their results verbatim, and §10 lists what remains.

---

## 1. Gap → change matrix

| # | Gap found by inspection | What changed | Proof |
|---|---|---|---|
| 1 | No token names for the handoff's role identity or status grammar. Half the drawn values existed only in the `native.color` block, which emits no CSS variable, so web could only reach them as raw hexes — the exact thing the handoff's slicing rule 1 forbids. | `root.journey` (62 entries) + `native.journey` (62) in `packages/design-tokens/tokens.json`, almost all `{refs}` to colours that already existed: this adds naming, not palette. Regenerated `tokens.css` (62 `--journey-*` vars) and `tokens.ts`; mirrored 1:1 into `apps/web/tailwind.config.ts` and exported as `JOURNEY` from `apps/mobile/src/theme.ts`. | `journey-tokens.test.ts` 8/8; `ci:design-system` PASS |
| 2 | Role vocabulary was 4 roles in one file (`CONTRIBUTOR_ROLES`) and 3 translated labels; nothing mapped the *server's* role spellings, so "co_parent" had no defined rendering. | `lib/journey/roles.ts`: 6 roles, glyphs, chip/accent classes, and a 30-entry server-role alias table that files every guardian spelling (`co_parent`, `legal_guardian`, `step_parent`, `grandparent`, …) as `parent` and returns **null** for anything unknown rather than guessing a permission claim. | grammar suite 27/27; native parity suite |
| 3 | Ten-state status grammar existed only in the artboards. Surfaces each invented their own chips (7 competing ones found). | `lib/journey/status-grammar.ts`: the ten states, their glyphs and token-bound classes, plus pure mappers from the canonical readiness/stage enums. Encodes the two hard rules — red only for a true failure, and status is never colour alone. | grammar suite; `journey-ds.test.tsx` 37/37 |
| 4 | The 15 invite states were split across three disjoint server enums and rendered as none of them; several had server truth that was lost in transit. | `lib/journey/invite-states.ts`: all 15, each with a grammar colour and an explicit recovery-action list, resolved by one documented precedence (pre-send blocks → in-flight → relationship decision → terminal invite status → delivery overlay → canonical assessment ladder). `INVITE_FAILURE_STATES` is asserted non-empty for every failure. | grammar suite; `journey-ds.test.tsx`; parity suite |
| 5 | **Three contradictory progress meters.** `ParentHomeV2`'s first-run card had five hand-written rows; every onboarding stepper was a hardcoded literal array with client-asserted done/active/todo; the mobile station bar painted dots by step index. | One `buildSetupChecklist()` projection feeds the stepper, the bar and the three groups; `brainStepStates()` derives the Brain ladder from the projection; `stationDotStates()` does the same for native. All three refuse to claim `done` without a server field. | `setup-checklist.test.ts` 18/18; `onboarding-stepper.test.ts` 5/5; `SetupHomeStation.test.tsx` 9/9; native 958/958 |
| 6 | `lib/onboarding/projection-model.ts` (the 7-stage vocabulary + next-action routing) was complete, tested — and imported by nothing. The projection itself was read in 2 places in the whole web app, neither of which drove navigation. | `StageStepper` consumes `stageLabelKey`; `SetupHomeStation`, the `/onboarding/setup` route, `ParentHomeV2`, `brain-review` and `brain-build` all now read the projection. | `pnpm --filter @aivo/web test` |
| 7 | No catalog behind any of it (`parent.onboarding.stages.*` was assumed by the model and did not exist). | `parent.journey` — 173 keys — authored in English and translated into all nine target locales, ICU arguments and glossary terms verified before merge by a refuse-to-merge script. | `i18n-audit` 0 findings (was 1512 missing) |
| 8 | Station 3's finalize receipt was built from the pre-finalize local ingestion, so it reported the last review state rather than what the append-only ledger recorded. | `onFinalized` now carries assessment-svc's own `officialEvidence { inserted, replayed, superseded, rejected }`, and the receipt renders that, falling back through review counts → projection count → a generic sentence. Added the "Imported support record" badge and the not-a-legal-IEP statement the handoff requires at finalize. | `tsc --noEmit` clean; web suite |
| 9 | Two bare disabled Continues (`RoleAssessmentRunner`, `IepIngestionFlow`) — the pattern the design replaces with explained cards. | `GateCard` replaces the baseline gate outright. The records Finalize is the ONE disabled control the handoff permits, so it now renders its blocker in text and points at it with `aria-describedby`. | `ReviewPhase.test.tsx` 6/6; `journey-ds.test.tsx` gate assertions |
| 10 | Two provably false claims in the records surface: a docstring promising a source pane that "renders verbatim" over a route that returns `sourceText: ""`, and `inReviewNote` telling a guardian to "choose it again to review its details now" on a station that cannot reopen an in-review ingestion. | The pane now says the text is not shown on this screen; the docstring says why; the copy says what the family actually can do, in all ten locales. | `ReviewPhase.test.tsx`; `i18n-audit` |
| 11 | Mobile could not paint a spec-correct chip at all (no `native.journey`), and imported none of the shared journey logic. | `native.journey` + `JOURNEY` export + `apps/mobile/src/components/journey/JourneyChips.tsx` (RoleBadge / StatusChip / RequirementChip / InviteStateChip) built on the SAME `@/lib/journey/*` modules. | `journey-parity.test.ts` 7/7 |
| 12b | `/onboarding/plan` claimed "Add learner ✓" unconditionally, and is reachable by URL without a learner. | The tick is now conditional on a real `learnerId`; the remaining hard-coded ✓ ("About you") is provable — the onboarding layout admits only an authenticated parent. | `tsc --noEmit` clean; `next lint` exit 0 |
| 12 | A countdown in production copy: "Take the 15-minute baseline together", in all ten locales. | Minutes removed everywhere; effort is a task size (`TaskSizeChip`). | `i18n-audit`; web suite |

## 2. Files changed

**New (web)** — `src/lib/journey/{roles,status-grammar,invite-states,setup-checklist,routes,onboarding-stepper}.ts` + 4 test files; `src/components/journey/{RoleBadge,StatusChip,EffortChips,StageStepper,JourneyProgressBar,Checklist,GateCard,PrivacyCard,Feedback,InviteStateChip,SetupHomeStation,index}` + 2 test files; `src/app/onboarding/setup/page.tsx`; `src/components/iep/ReviewPhase.test.tsx`.

**New (native)** — `src/components/journey/JourneyChips.tsx`; `src/__tests__/journey-parity.test.ts`.

**New (tokens/docs)** — `packages/design-tokens/src/journey-tokens.test.ts`; `docs/design-implementation/family-journey-design-system.md`; this report; `design_handoff_family_journey/**` (the design package itself).

**Modified** — `packages/design-tokens/tokens.json` (+ generated CSS/TS); `apps/web/tailwind.config.ts`; `apps/web/src/components/parent/ParentHomeV2.tsx`; `apps/web/src/components/onboarding/Stepper.tsx`; `apps/web/src/app/onboarding/{contributors,official-record,brain-review,brain-build}/page.tsx`; `apps/web/src/components/iep/IepIngestionFlow.tsx`; `apps/web/src/components/staff-iep/author/StaffIepImportReview.tsx`; `apps/mobile/src/{theme.ts,screens/Onboarding.tsx,components/onboarding/{onboardingProgress.ts,ContributorsStep.tsx}}`; all ten `apps/web/messages/*.json`; the generated `docs/journey-inventory.json`, `docs/completion/route-control-contract.{json,md}`, `docs/i18n/platform-i18n-matrix.json`.

## 3. Migrations and backfills

**None.** This change adds no schema, no data write and no backfill: everything
it renders already exists in `adaptive-onboarding-1.0` and
`baseline-readiness-2.0`. The only "migration" is the design-token build
(`build-tokens.mjs`), whose output is committed and CI-verified.

## 4. API and event contracts

No wire contract changed. One in-process component contract widened:
`IepIngestionFlow`'s `onFinalized(ing)` → `onFinalized(ing, evidence)`, where
`evidence` is assessment-svc's existing `officialEvidence` block (previously
returned by the service and discarded by the client) and is `null` on the
draft-IEP rail. No new endpoints, no new event kinds.

## 5. Security and privacy decisions

- `journeyRoleFor()` returns **null** for an unrecognised role rather than a
  default. A role chip is a visibility claim ("this person sees the guardian
  view"); guessing one is a privacy statement we have no basis for.
- The projection is never merged with a device cursor. `canStartBaseline` is
  copied verbatim; `SetupHomeStation` has no code path that can open a gate the
  server closed, and `setup-checklist.test.ts` pins that with a contradictory
  fixture (all rows complete, server says no → gate stays locked).
- No row is emitted without a server source, so no consent or device-check
  "✓" is fabricated (§4 of the design doc records both omissions).
- No claim text, learner name or document content enters any new log, metric or
  analytics call; the new components take already-localized strings and
  server-issued ids only.
- The staff import screen's source pane now states that the extracted text is
  not served on that path, which keeps the server's deliberate
  "stored bytes never re-enter read paths" decision intact and visible.

## 6. Psychometric decisions

Unchanged by this work, and deliberately so. The design system renders
placement facts; it does not compute them. Two guards were added at the
presentation layer: `ConfidenceChip` renders confidence as one of four words
and refuses to render at all for an unknown value, and `TaskSizeChip` refuses
to invent a size — both return `null` rather than a reassuring default.

## 7. Feature flags and production configuration

None added. No environment variable, no flag, no secret. The behaviour changes
are unconditional because each of them replaces a false claim with a true one;
gating "tell the truth about progress" behind a flag would leave the false
branch shippable.

## 8. Tests added

| Suite | Tests | What it locks |
|---|---|---|
| `packages/design-tokens/src/journey-tokens.test.ts` | 8 | 6 roles × 4 slots, 10 statuses × 3 slots present; every chip ink ≥ 4.5:1 on its own wash; no role wash collides with a status wash; required chip inverse; optional/waived on card white |
| `apps/web/src/lib/journey/journey-grammar.test.ts` | 27 | every guardian spelling files as `parent`; unknown roles return null; red only for a true failure; org rows read `blocked`; the 15 invite states, their precedence, seat and resend rules |
| `apps/web/src/lib/journey/setup-checklist.test.ts` | 18 | gate copied verbatim (incl. the contradictory fixture); one progress number over the rendered rows; guardian in the required group as a parent; no invented rows; blocker→row anchoring; every emitted action routes to a real surface; the care-team row keeps a route into the contributors station when nobody has been invited, and is never marked required |
| `apps/web/src/lib/journey/onboarding-stepper.test.ts` | 5 | a ✓ on the Brain ladder comes only from the projection; nothing complete without it; the four unmodelled steps can never be ✓ |
| `apps/web/src/components/journey/journey-ds.test.tsx` | 37 | icon + word in all ten states and all fifteen invite states; every failure state renders a real enabled recovery button; no disabled control in the gate; one tab stop + arrow traversal on the stepper; 44/48px targets with the design's 36px icon-button exception; reduced-motion collapse; a focus ring on every control; catalog keys resolve against the real `en.json` |
| `apps/web/src/components/journey/SetupHomeStation.test.tsx` | 9 | exactly ONE progressbar on the screen and its max equals the rendered rows; guardian in the required group; gate opens only because the server did; loading ≠ empty ≠ unavailable, and a service failure is `role="alert"`, not an empty list |
| `apps/web/src/components/iep/ReviewPhase.test.tsx` | 6 | the one permitted disabled control names its reason in text and is wired by `aria-describedby`; both blocker kinds; the source pane never renders an empty box |
| `apps/mobile/src/__tests__/journey-parity.test.ts` | 7 | native imports and exercises the SAME grammar modules; station dots claim `complete` only from the projection; plan/pin never claim complete; the screen no longer does index arithmetic |

## 9. Commands run, and their results

| Command | Result |
|---|---|
| `node packages/design-tokens/scripts/build-tokens.mjs` | wrote `tokens.css` + `tokens.ts` |
| `packages/design-tokens` vitest | **36 passed / 5 files** (incl. the 8 new) |
| `apps/web` `npx tsc --noEmit` | clean |
| `apps/web` `npx next lint` | exit 0 (no errors; the pre-existing react-hooks warnings touch none of the new files) |
| `apps/web` vitest (baseline, before any change) | **410 files / 3724 passed** |
| `apps/web` vitest (after the foundation commit) | **414 files / 3809 passed** |
| **`apps/web` vitest (final, whole suite)** | **416 files / 3826 passed / 0 failed, exit 0, 610s** — exactly +6 files and +102 tests over the baseline, matching the six new web suites |
| `apps/mobile` `npm test` | **958 passed / 0 failed** |
| `node scripts/i18n-audit.mjs --quiet` (before) | FAIL — 18 findings, P1=9, 1512 missing |
| `node scripts/i18n-audit.mjs --quiet` (after) | **PASS — 0 findings, 0 missing, 0 EN-identical** |
| `node scripts/ci/check-design-system.mjs` | PASS |
| `node scripts/generate-journey-inventory.mjs` | PASS (0 findings, docs regenerated) |
| `node scripts/ci/check-journey-manifest.mjs --quiet` | PASS |
| `node scripts/check-onboarding-audit.mjs --quiet` | PASS (0 findings) |
| `node scripts/check-mobile-web-parity.mjs` | PASS |
| `node scripts/check-mobile-parity-strict.mjs` | PASS (5 roles × 104 entries, 0 findings) |
| `node scripts/check-ux-parity.mjs` | PASS |
| `node scripts/check-route-audit.mjs` | PASS |
| `node scripts/check-forms-audit.mjs` | PASS |
| `node scripts/check-no-coming-soon.mjs` | PASS (3908 files) |
| `node scripts/check-source-hygiene.mjs` | PASS (8941 files) |
| `apps/web` `check-api-no-fabricated-success` | PASS (134 write sites, 0 new) |
| `apps/web` `check-admin-no-mock` | PASS (45 files) |
| **`node scripts/run-all-audits.mjs` (the release gate)** | **56 / 56 gates PASS, 0 findings, 130s** |

## 10. Remaining risks

Nothing here blocks the merge: the full web sweep landed green after this report
was first drafted, and the entry that named it as blocking has been removed.

| # | Risk | Owner | Blocking? |
|---|---|---|---|
| 1 | **15 of the handoff's 33 inventory entries ship here**; the other 18 belong to Station 2's assessment runtime/care team and Station 3's records pipeline, which already have working implementations whose equivalents live as private inner functions of `RoleAssessmentRunner` (884 lines) and `IepIngestionFlow` (404 lines). Those two surfaces were improved in place rather than rewritten — extraction into inventory entries is the next, mechanical step. | engineering | non-blocking |
| 2 | Stations 4–7 are not built. The handoff marks them "Queued" and ships no canvases for them; they compose from this foundation when they land. | design + engineering | non-blocking |
| 3 | Several design states have no server source and are therefore not rendered: `sending` is client-only optimism; `submitted_sync_pending` is declared in the readiness enum but never assigned; delivery-failure is not queryable (family-svc's `email_outbox` is insert-only and the legacy invite path writes no row at all); a revoke **hard-deletes** the row, so a revoked member reads as "Not invited". The grammar models all of them and will light up when the server does. | family-svc | non-blocking for this change; the revoke behaviour is a pre-existing defect worth its own fix |
| 4 | Six of the twelve records pipeline states exist only as terminal 4xx rejections, not as the recoverable states the design draws (resume-at-62 %, flatten-and-continue, enter-password), and claim source locations are character offsets with no page or section — so the design's bidirectional highlight has no data. | assessment-svc | non-blocking |
| 5 | Translations for the 173 new journey keys (plus 7 corrected records/review keys) are model-authored, machine-validated (ICU parity, glossary survival, non-identity), and not yet human-reviewed. `pnpm i18n:mt` is the repo's sanctioned path for a re-pass. | localization | non-blocking |
| 6 | No Playwright or Maestro flow exercises `/onboarding/setup` yet. The station is covered by unit tests at the composition level; an E2E flow needs a booted stack. | QA | non-blocking |
