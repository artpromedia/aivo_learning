# Content-Pack Production-Authoring Contract

Every pack exported from `@aivo/content-pack` seeds and every tutor-svc
starter pack MUST clear `validateAuthoredPackFloor` — the seed registry
throws at module load otherwise, and tutor-svc refuses to boot. There is no
runtime allowlist of "real" packs (the old `REAL_AUTHORED_PACK_IDS` /
`isRealAuthoredPack` mechanism is deleted).

The reference implementation is
`packages/content-pack/src/seeds/math-k-fall-2026.ts` — read it in full
before authoring. Validate any single pack while authoring with:

```bash
cd packages/content-pack
node scripts/author-validate.mjs src/seeds/<pack>.ts          # seeds
node scripts/author-validate.mjs ../../services/tutor-svc/src/content-packs/<tutor>.pack.ts
```

(Never run the package-wide build while other packs are mid-authoring; the
wrapper compiles just your file.)

## Hard requirements (enforced by the floor)

1. **Complete instructional sequence.** Every activity declares `phase`.
   Minimums (`PHASE_MINIMUMS`): instruction 2, guided_practice 3,
   independent_practice 4, formative_check 3, reteach 2, transfer 2,
   summative 3 (≥ 19 activities). The FIRST activity must be
   `instruction`; at least one `formative_check` **and** one
   `independent_practice` must appear before the first `summative`.
2. **Explicit adaptations — absence never implies support.**
   - Every activity declares `adaptations.functioningLevels` explicitly.
   - EACH of the five levels (STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL,
     PRE_SYMBOLIC) must be served by ≥ 3 activities.
   - Every activity that declares LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC
     must author `adaptations.variants.<LEVEL>` with a re-written `prompt`,
     a `responseMode`, and ≥ 1 `supports`. NON_VERBAL / PRE_SYMBOLIC
     variants must use non-verbal response modes (`selection`, `pointing`,
     `aac_symbol`, `eye_gaze`, `gesture`, `manipulation`, `drawing`);
     LOW_VERBAL additionally allows `single_word`.
   - The pack declares `levelAdaptations` for ALL FIVE levels: a real
     `description`, ≥ 2 `supports`, ≥ 1 `responseModes`.
3. **Rubrics.** Every `summative` activity, every `freeForm: true`
   activity, and every `draw` activity carries a `rubric` with ≥ 2
   criteria × ≥ 3 levels (unique numeric scores, non-empty labels and
   observable descriptors).
4. **Assets.** ≥ 4 assets (inline SVG with real drawn content is the
   default — its checksum is computed by `sealAuthoredPack` and verified by
   the floor); every visual asset (including `inline_svg`) has meaningful
   `alt`; ≥ 6 activities reference assets; ≥ 4 distinct activity `type`s.
   `video`/`audio` activities require a referenced `captions` asset.
5. **Skills & standards.** Every `skillId` must exist in the declared
   `skillGraphRefs` graphs (read the graph file under
   `packages/skill-graphs/src/seeds/` and use exact ids). `review.standards`
   must (a) each resolve to a skill id or framework code in those graphs and
   (b) cover every skill taught by the activities.
6. **Identities & dates.** Publisher:
   `{ name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" }`.
   Reviewer: `reviewerId: "curriculum-review@aivolearning.com"`,
   `reviewerName: "AIVO Curriculum Review Board"`. Reserved domains
   (`.local`, `example.*`, `.test`, `localhost`) are rejected.
   `publishedAt` / `reviewedAt` must NOT be in the future
   (use `2026-07-01T00:00:00Z` for the Fall-2026 seed wave).
7. **Structural rules** (`validateContentPack`) still apply: unique
   activity ids and prompts, exactly one correct `multiple_choice` answer,
   non-empty `expectedAnswer` on assessed `voice` activities (or
   `freeForm: true` + rubric), NO two choice-driven activities sharing an
   identical distractor set, no template scaffold strings.

## Authoring quality bar (reviewed by humans, not just the validator)

- Questions, distractors, and expected answers must be subject-specific and
  grade-appropriate; distractors represent real misconceptions.
- Instruction activities actually TEACH (model the skill, name the
  strategy); reteach activities re-explain differently (slower pacing, a
  different representation), not repeat verbatim.
- Transfer activities apply the skill in a genuinely new context (home,
  playground, another subject).
- PRE_SYMBOLIC variants describe facilitator-mediated, real-object
  interactions with an observable response — not watered-down text.
- SVG assets must depict what the activity needs (countable objects,
  shapes, diagrams) and match their `alt` text.

## Versioning / review state / import-migration tooling

- Bump `version` (semver) on ANY content change; `sealAuthoredPack`
  re-computes `review.contentDigest`, and the floor rejects
  version/digest mismatches (re-review required).
- CMS lifecycle (draft → in_review → published) lives in
  `services/admin-svc` content-cms; the publish route enforces this same
  floor server-side.
- `packages/content-pack/scripts/pack-tool.mjs` imports/validates/seals
  external pack JSON and migrates legacy (pre-sequence) packs.
