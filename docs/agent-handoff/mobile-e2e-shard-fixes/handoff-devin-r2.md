# Handoff — Devin, round 2, PR 2 (`devin/e2e-pr2-iep-client`)

Bug 2 (canonical IEP) client, web and CI half. **Depends on PR 1
(`devin/e2e-pr1-iep-backend`) being merged and live on staging** before this
branch's Mobile E2E run.

- Base: `origin/main` @ `195069a37ec1934a574f7953c2ea06310e38470e`
- Implementation commit: `eaba4d8b9`. The branch head is this handoff commit; its SHA is reported in chat.
- Tested with PR 1 merged locally (branch `local/pr2-on-pr1`, never pushed).
- No PR opened, no workflow dispatched, no staging route called.

## Files changed (one line each)

- `apps/mobile/.maestro/flows/iep-lifecycle.yaml` — taps `iep-create-learner-${MAESTRO_IEP_LEARNER_ID}` (the canonical per-platform learner) instead of learner.alpha.
- `apps/mobile/scripts/e2e-journey-groups.mjs` — iep group mutates `learner.iep_canonical.iep`; the iep lane preflight selects `learner.iep_canonical` (blocks that lane only).
- `apps/mobile/src/__tests__/e2e-journey-groups.test.ts` — asserts the alias/lease above and that no other lane selects it.
- `apps/mobile/src/lib/iepCanonicalAuthoring.ts` — 403 `IEP_CAPABILITY_REQUIRED` maps to its own `notCaseManager` refusal.
- `apps/mobile/src/screens/IepCreate.tsx`, `apps/mobile/src/screens/IepImport.tsx` — render that refusal instead of "That wasn't saved".
- `apps/mobile/src/__tests__/components/iep-canonical-authoring.test.tsx` — 403 mapping tests.
- `.github/workflows/mobile-e2e.yml` — `MAESTRO_IEP_LEARNER_ID` in the seed-preflight env and its controller-resolved presence case.
- `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json` — `iep.mobile.canonical.refusal.notCaseManager` (round 1) and new `staffIep.author.edit.refusal.{noPlanHead,planInForce,underReview,notAuthorized}`.
- `apps/web/src/server/services/iep/canonical-caseload.ts` (+ `__tests__/canonical-caseload.test.ts`) — on a canonical tenant, narrows authorable learners to the staff member's active case-manager caseload.
- `apps/web/src/app/api/iep/authorable-learners/route.ts` — applies that narrowing.
- `apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx` — `AUTHORING_REFUSAL_KEYS` maps the four iep-svc refusals to their own copy; `version_not_draft` behavior unchanged.
- `apps/web/src/components/staff-iep/author/StaffIepAuthoring.test.tsx` — new: one test per refusal, unmapped fallback, all-locale key presence.
- `apps/web/src/components/staff-iep/author/StaffIepChooser.test.tsx` — narrowed caseload renders only those learners; empty caseload shows the empty state.
- `scripts/ops/staging-fixture-controller-core.mts` — removes transitional `learner.alpha.iep` (`REPEATABLE_LEASE_RESOURCES = {}`).
- `scripts/__tests__/staging-fixture-controller.test.mjs` — drops `learner.alpha.iep` from the released-lease list.
- `e2e/fixtures/required-state.yaml` — drops `learner.alpha.iep` from `mutableLeases.resources`. This is outside the listed PR 2 files, but the exactly-one-map guard requires it alongside the controller removal.

## Refusal codes confirmed in iep-svc

| Code | HTTP | Source | Web key |
|---|---|---|---|
| `no_plan_head` | 404 | `routes/drafts.ts:201` | `refusal.noPlanHead` ("…A school admin or SPED lead must assign a case manager first.") |
| `plan_in_force` | 409 | `routes/drafts.ts:202` | `refusal.planInForce` |
| `draft_under_review` | 409 | `routes/drafts.ts:205,298` | `refusal.underReview` |
| `IEP_CAPABILITY_REQUIRED` | 403 | `lib/iep-actions.ts:374,390,433,472` | `refusal.notAuthorized` |

`StaffIepChooser.tsx` needs no change. It renders whatever `listAuthorableLearners()` returns and already has the "No learners are available for IEP authoring on your caseload." empty state. The two new tests cover the narrowed list and the empty list.

## Commands and results (PR 2 + PR 1 merged locally)

| Command | Result |
|---|---|
| `node --experimental-strip-types --test scripts/__tests__/staging-fixture-controller.test.mjs` | 273/273 pass |
| `node --experimental-strip-types --test scripts/e2e/__tests__/adopt-fixture-manifest.test.mjs` | 13/13 pass |
| `node scripts/ci/check-journey-manifest.mjs` | exit 0 |
| `cd apps/mobile && node --experimental-strip-types --test src/__tests__/e2e-flow-contracts.test.ts src/__tests__/e2e-plan.test.ts src/__tests__/e2e-journey-groups.test.ts` | 105/105 pass |
| `cd apps/mobile && npx tsc --noEmit` | exit 0 |
| `cd apps/mobile && npx jest src/__tests__/components/iep-canonical-authoring.test.tsx` | 11/11 pass |
| `cd apps/web && npx vitest run src/server/__tests__/bff-allowlist.test.ts src/server/services/iep/__tests__/canonical-caseload.test.ts src/components/staff-iep/author/StaffIepAuthoring.test.tsx src/components/staff-iep/author/StaffIepChooser.test.tsx src/components/staff-iep/author/StaffIepReadiness.test.tsx` | 5 files, 40/40 pass |
| `cd apps/web && NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` | exit 0 |

The full iep-svc and family-svc suites were run on PR 1 (PR 2 does not touch services); see PR 1's handoff.

## Not verified

- No staging or device run (forbidden). The Mobile E2E run needs PR 1 deployed first.
- The non-English refusal strings are Devin translations, not reviewed by a native speaker.
- PR 2 alone on `origin/main` is not a valid state: the journey group names `learner.iep_canonical.iep`, which only PR 1 declares.

## Shared-file hunks (quoted)

`.github/workflows/mobile-e2e.yml`
```diff
           MAESTRO_CLASSROOM_ID: ${{ env.RESOLVED_MAESTRO_CLASSROOM_ID }}
+          MAESTRO_IEP_LEARNER_ID: ${{ env.RESOLVED_MAESTRO_IEP_LEARNER_ID }}
@@
-                MAESTRO_LESSON_TUTOR_SLUG|…|MAESTRO_CLASSROOM_ID|MAESTRO_CURRICULUM_DIRTY_VERSION_ID|…)
+                MAESTRO_LESSON_TUTOR_SLUG|…|MAESTRO_CLASSROOM_ID|MAESTRO_IEP_LEARNER_ID|MAESTRO_CURRICULUM_DIRTY_VERSION_ID|…)
```

`apps/mobile/scripts/e2e-journey-groups.mjs`
```diff
-    mutates: ["learner.alpha.iep"],
+    mutates: ["learner.iep_canonical.iep"],
@@
-  if (names.includes("iep-lifecycle")) aliases.push("teacher.primary", "quiz.assigned_unsubmitted");
+  if (names.includes("iep-lifecycle")) aliases.push("teacher.primary", "quiz.assigned_unsubmitted", "learner.iep_canonical");
```

`e2e/fixtures/required-state.yaml`
```diff
-    - learner.alpha.iep
```

`scripts/ops/staging-fixture-controller-core.mts`
```diff
-export const REPEATABLE_LEASE_RESOURCES: Readonly<Record<string, string>> = Object.freeze({
-  // Verified: … "learner.alpha.iep": "iep-lifecycle creates a NEW draft IEP each run; …",
-});
+export const REPEATABLE_LEASE_RESOURCES: Readonly<Record<string, string>> = Object.freeze({});
```

`apps/web/messages/en.json` (same shape in every locale)
```json
"refusal": {
  "noPlanHead": "This learner has no IEP plan yet. A school admin or SPED lead must assign a case manager first.",
  "planInForce": "This learner's IEP is in force. Change it through a recommendation or amendment, not a new draft.",
  "underReview": "This draft is with the team for review. Reopen it before editing.",
  "notAuthorized": "You aren't authorized to edit this IEP. Only the learner's active case manager can author it — ask your school's SPED lead."
}
```

## Requests for the lead

1. Merge and deploy PR 1 first. Then update this branch from `main`. It conflicts in three places, all the transitional `learner.alpha.iep` block: `required-state.yaml`, `staging-fixture-controller-core.mts` and `staging-fixture-controller.test.mjs`. Resolve by deleting that block, which leaves `- learner.iep_canonical.iep`, `REPEATABLE_LEASE_RESOURCES = Object.freeze({})`, and no `"learner.alpha.iep"` in the released list. That resolution produced every result above. I can push it on request.
2. Have a native speaker review the 9 non-English refusal strings.

## Open questions

- Should `draft_under_review` on a save also flip the editor to read-only, as `version_not_draft` does? Today it shows the message only.
