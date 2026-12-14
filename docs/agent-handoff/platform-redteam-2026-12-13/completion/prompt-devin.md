# Completion prompt for Devin (2026-12-14)

Hand this whole file to Devin.

---

Devin, the owner has changed your order (2026-12-14): **DV2-1 and DV2-2, the two P0 special-education items, now come ahead of the rest of the dashboard work.** Finish the commit you are on, push it, and start DV2-1.

Where your work stands. Finding 6 is closed and D11-R7 is accepted (`8a727c70`). Your shared dashboard types are accepted (`ac14fcca`). The lead has received and not yet checked: the built sponsor privacy rule (`b2d9a2a0`, `aba839d6`), on which finding 7 closes when it passes the reader test on the lead's run, and the Option 1 routes for items 1.1 to 1.3 and 1.6 (`5eb5c014` to `f89555c2`). Finding 7 is the one finding that still blocks the pull request to `main`.

This prompt is what is left for you to finish the wave. Pull `integration/platform-redteam-2026-12-13` first and read your row and the "D14" section in `lead-status.md`: they hold where this file and they differ.

## Rules, unchanged

Integration branch only, fast-forward against the tip you fetched. No pull request, workflow, staging or production; give the lead any query that must run against a real environment. No new runtime dependency, no migration, no index, no table. No flag or manifest. Change no role map, route guard or service role check: your sections 7.3 and 7.4 are with the owner. Your lane, plus the extensions the lead has written down for one item at a time. One commit per work item, Conventional Commits, `Lane: devin`, a commit body that says what changed and how it was tested. Never loosen or delete a check to pass.

## The work, in order

1. **Anything the lead sends back on finding 7 or on the delivered routes.** Finding 7 blocks the pull request, so a correction to the built rule comes before everything else. The bar is unchanged: the reader test is the gate, the reader sees the dashboard response as well as the report, a cohort whose count is withheld has no usage, and the acceptance covers one window and one read.
2. **DV2-1: lesson results reach IEP goals (P0).** As `handoff-devin.md` writes it: lesson-shell movements carry no `skillRefs`, so the mastery signal emitter skips them. Map lesson skill to the objective links that exist and emit `skillRefs` on completion. The test: completing a lesson for a learner with an IEP queues the iep-svc event with the linked objective, and it fails on the base.
3. **DV2-2: accommodation changes reach lessons (P0).** As `handoff-devin.md` writes it: produce the declared event on activation and amendment, consume it in assessment-svc into a new profile revision through the existing governance path, and test the round trip.
4. **D14 Phase B, the rest of your steps.** Step 2's item 1.4, the new sponsor fields: only after the lead accepts the built rule, each with its rule written into the proposal file and the reader test extended to it first. Step 3, the view-model builders: comparison, series and direction on every figure that has them and an explicit "none" with its reason on the rest; the sponsor home's own scope and builder, taking its scope from the verified tenant and the role in the token; no learner's name in the rebuilt school and special education view models, while the flag-off view model stays exactly as it is today; fixtures for every state. Nothing for the platform home may depend on what exists only when the control plane flag is on. Codex's homes and Antigravity's step 7 wait on step 3, so say in your report when you start it.
5. **Step 6, with Codex:** the read for the plan reviews queue page and the test that each tile's count equals the rows under the same filter.
6. **DV2-9**, with all seven of the lead's conditions under "Notes for Wave 2 items". You may edit `packages/lesson-shell/src/types.ts` for it. Antigravity's AG2-8 waits on it.
7. **The other special-education items of Wave 2:** DV2-3, DV2-4, DV2-6. For DV2-5 build only the data shape, the test that fails while the list is empty for a launch locale, and the fallback to the adult alert path: the list itself waits for the owner's decision D4.
8. **Proposals only, nothing built:** DV2-7, DV2-8, the band proposal in DV2-9 and the classic mastery proposal. Each goes to the owner under Gate B. "Reading twice" is with the owner, with the lead's recommendation; build nothing for it.
9. **Handwritten-math Phase 1 (HW-DV1)** on `integration/handwritten-math-2026-12-13`, from its own handoff.

**What the owner's decision does and does not change.** It changes an order. It approves nothing new: no migration, no index, no table, no new event type, and no change to a scoring or mastery rule (rule 11). If DV2-1 or DV2-2 needs one of those, stop, push what stands and write the need under "Requests for the lead" with the evidence. One commit per item, a test that fails on the base, exact counts before and after with and without a database.

## Two things the lead's checks found on earlier pushes

- A database suite added to `scripts/ci/db-certification-manifest.json` must also be pinned in `scripts/ci/candidate-evidence-policy.json`. The policy is the lead's file: name the suite and its case count under "Requests for the lead" and the lead adds the pin. Run this before you push; it fails until the pin is in:

```bash
node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs
```

- A suite that passes under the service's own runner can fail under certification, which sets no `LESSON_CHOICE_SHUFFLE`. Run a new or changed certified suite the way the certification job runs it, with no variable set by hand, on three runs in a row:

```bash
node scripts/ci/db-certification.mjs run --service learning-svc
```

## Report

Add a dated section to `report-devin-admin-dashboards.md` (D14) or `report-devin-wave2.md` (the rest): each commit, exact pass and fail counts before and after, with and without a database, what was not run, and requests for the lead. Push and stop at the end of each numbered item, and tell the owner the SHA.
