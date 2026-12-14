# Prompt for Devin: fixture state, store data and store claims (D19)

Hand this whole file to Devin.

---

You are Devin on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. Push only to that branch. Never open a pull request or start a workflow; the lead does both.

**What the owner wants.** Mobile E2E failed Android shards 1 and 5 in the exact-release run after staging (run 49390751469). The owner wants:

- the run green on both platforms;
- the app released to the stores;
- new store images in the one-product design.

**Your part.** You own:

- the fixture lease state check;
- the data the store screenshots show;
- the check that every store caption and listing line is backed by a current claims record.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`
2. `store-release/BRIEF.md`, above all sections 4 and 6
3. `evidence/mobile-e2e-49390751469.md`, the shard 5 section
4. `DECISIONS.md` D5 (fixture isolation), D15 (answers 14 and 17) and D19
5. `apps/mobile/scripts/e2e-shard-fixtures.mjs`, `apps/mobile/scripts/e2e-exclusive-gate.mjs`, the fixture lease preflight in `.github/workflows/mobile-e2e.yml`, `scripts/ops/provision-review-accounts.mts`, `packages/public-claims-registry/src/records.json`, `apps/mobile/store/*/LISTING.md`

If the `store-release` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## M2 (state): canonical state for shared readers

- **Why.** Android shard 5 held a shared (reader) lease on `parent.language-preferences`. Shard 2's exclusive segment restored that domain to canonical later in the run. iOS shard 5 ran after the restore and passed; Android shard 5 ran before it and failed. The lead will read the artifacts and say whether the domain's state caused the failure.
- **Whatever the answer.**
  1. Make the lease preflight check that each shared domain is in its canonical state before a reader starts. If it is not, refuse by name (domain, field, expected and found) rather than letting a flow meet it.
  2. Make sure an exclusive segment restores the domain even when one of its flows fails or times out.
  3. Add tests for both, with a fixture that leaves the domain non-canonical.
- **If the lead's reading shows the state caused the failure,** also fix what left it non-canonical.

## I3: store fixture data (after Gate S1)

1. **What the store screens show.** A seed script, refused against production (check the environment and refuse by name), that creates:
   - **people:** one family with one or two learners, using fixture names only (no real child's name or photo), a teacher and a therapist;
   - **learning:** progress with a few recent wins, two or three IEP goals with evidence, a lesson in progress with the Cloud Coach, and a homework question in homework help;
   - **settings:** accessibility settings that show read aloud and reduced motion.
2. **Deterministic.** Running it twice gives the same screens: fixed dates relative to the capture day, fixed names and fixed scores.
3. **Accounts.** Build on `scripts/ops/provision-review-accounts.mts` where it fits; the store reviewer accounts and the capture accounts may be the same tenant. Say which you chose and why.
4. **Locales.** Fixture text for English, and for Arabic for the mirrored panel.

## R4: claims check for the listing and captions

1. **Map the claims.** Map every caption in Codex's approved samples and every claim line in `apps/mobile/store/appstore/LISTING.md` and `playstore/LISTING.md` to a record in `records.json`. Each record must:
   - list `app_store` or `play_store` in `surfaces`;
   - be past no review date at upload;
   - describe a feature in the certified build.
2. **`tutor-count`.** It lists both stores and says "14 specialized tutors covering 16 subjects". D15 answer 14 keeps the tutors but describes them as subject help behind the Aivo Cloud Coach. Draft the new `publicText` and `localizedText`, and the matching captions, for product approval. Do not mark it verified yourself.
3. **`virtual-brain-governance`.** Check its review state. If it is past review, the caption that uses it is dropped unless the record is reviewed first.
4. **The script.** Add a script, runnable in CI, that fails when a store caption or listing line maps to no record, to a record without a store surface, or to a record past review.
5. **Focus.** The script also fails on any Focus claim in this release's listing (D17).

## Report

Write `report-devin-store-release.md` (sections as in SHARED-BRIEF) with:

- each item's commit and tests;
- the claim map as a table;
- the drafted `tutor-count` wording.

Push, and tell the owner the SHA.

## Not yours

- **Lead:** artifacts, workflows, shard balance and runs.
- **Antigravity:** flows and store-capture flows.
- **Codex:** the frames, captions' look and the export.
- **The owner:** claim approvals.

## You are done when

- A shared reader cannot start against a non-canonical domain without a named refusal, and an exclusive segment always restores its domain.
- The store fixture data gives the same screens every run and cannot run in production.
- Every store caption and listing line maps to a current record with a store surface, and the claims script passes.
