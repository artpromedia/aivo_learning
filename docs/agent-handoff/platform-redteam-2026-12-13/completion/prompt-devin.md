# Completion prompt for Devin (2026-12-14)

Hand this whole file to Devin.

---

Devin, your four pushes are checked (`72596e97`). Finding 6 is closed: `8a727c70` passes three runs of three the way the certification job runs it, and D11-R7 is accepted. Your shared dashboard types (`ac14fcca`, step 1 of D14 Phase B) are accepted. The second written version of the sponsor privacy rule (`caed7657`, `d6f03030`) is accepted for building, with four conditions. One finding still blocks the pull request to `main`, and it is yours: 7, which closes when the built rule passes the reader test on the lead's run.

This prompt is what is left for you to finish the wave. Pull `integration/platform-redteam-2026-12-13` first and read your row and the "D14" section in `lead-status.md`: they hold where this file and they differ.

## Rules, unchanged

Integration branch only, fast-forward against the tip you fetched. No pull request, workflow, staging or production; give the lead any query that must run against a real environment. No new runtime dependency, no migration, no index, no table. No flag or manifest. Change no role map, route guard or service role check: your sections 7.3 and 7.4 are with the owner. Your lane, plus the extensions the lead has written down for one item at a time. One commit per work item, Conventional Commits, `Lane: devin`, a commit body that says what changed and how it was tested. Never loosen or delete a check to pass.

## The work, in order

1. **Finding 7, the sponsor privacy rule: build section 1.4a now.** One function that every sponsor read goes through, with the reader test as `evidence/wave2-followup-2026-12-13.md` defines it and the other tests listed in finding 7. Read the lead's four conditions first (`lead-status.md`, "D14", "Phase B is open"): the reader test is the gate, and if your port finds a leak the build stops and the rule goes back to the proposal file; the reader sees the dashboard response as well as the report; a cohort whose count is withheld has no usage, and a test says so; and the acceptance covers one window and one read, so each new sponsor field of Option 1 (the earlier 30 days, the trend's buckets, the earlier overall figure) gets its rule written and the reader test extended before it is built. One definition of "active" on both sponsor reads, more than 0 seconds, is accepted, with a test on a real database. Only after the lead accepts the built rule do the 1.4 fields go in, through that function. "Reading twice" is with the owner, with the lead's recommendation; build nothing for it.
2. **Finding 6 is closed.** If the D11 exploration suite or any certified suite changes again, the bar is the same: it passes the way the certification job runs it, with no variable set by hand, on three runs in a row:

```bash
node scripts/ci/db-certification.mjs run --service learning-svc
```

3. **D14 Phase B, step 2, the items that do not wait:** Option 1 items 1.1 to 1.3 and 1.6, route by route. One commit per route, a hermetic test that fails on the base, every new field optional, and the plan and timing of each new query in your report. If a query needs an index, it comes back as its own Gate B item with the measurement.
4. **Step 3: the view-model builders.** Comparison, series and direction on every figure that has them and an explicit "none" with its reason on the rest; the sponsor home's own scope and builder, taking its scope from the verified tenant and the role in the token; no learner's name in the rebuilt school and special education view models, while the flag-off view model stays exactly as it is today; fixtures for every state. Nothing for the platform home may depend on what exists only when the control plane flag is on. Codex and Antigravity wait on steps 2 and 3.
5. **Step 6, with Codex:** the read for the plan reviews queue page and the test that each tile's count equals the rows under the same filter.
6. **DV2-9**, with all seven of the lead's conditions under "Notes for Wave 2 items". You may edit `packages/lesson-shell/src/types.ts` for it. Antigravity's AG2-8 waits on it.
7. **The special-education items of Wave 2, P0 first:** DV2-1 (lesson results reach IEP goals) and DV2-2 (accommodation changes reach lessons), then DV2-3, DV2-4, DV2-6. For DV2-5 build only the data shape, the test that fails while the list is empty for a launch locale, and the fallback to the adult alert path: the list itself waits for the owner's decision D4.
8. **Proposals only, nothing built:** DV2-7, DV2-8, the band proposal in DV2-9 and the classic mastery proposal. Each goes to the owner under Gate B.
9. **Handwritten-math Phase 1 (HW-DV1)** on `integration/handwritten-math-2026-12-13`, from its own handoff.

## Two things the lead's checks found on earlier pushes

- A database suite added to `scripts/ci/db-certification-manifest.json` must also be pinned in `scripts/ci/candidate-evidence-policy.json`. The policy is the lead's file: name the suite and its case count under "Requests for the lead" and the lead adds the pin. Run this before you push; it fails until the pin is in:

```bash
node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs
```

- A suite that passes under the service's own runner can fail under certification, which sets no `LESSON_CHOICE_SHUFFLE`. Run a new or changed certified suite the way step 2 shows.

## Report

Add a dated section to `report-devin-admin-dashboards.md` (D14) or `report-devin-wave2.md` (the rest): each commit, exact pass and fail counts before and after, with and without a database, what was not run, and requests for the lead. Push and stop at the end of each numbered item, and tell the owner the SHA.
