# SAGE teaching studios — batches one through three

## Boundary

These are English literacy demonstrations, not an assessment or a mastery signal.
Chrome is translated in ten locales; quoted English words and sound notation stay
fixed. Oral scenes use counters rather than graphemes. Captions are an explicit
access-supported representation, not independent listening evidence. No speech
production, speed, recording or pronunciation judgement is required.

Implemented kinds: `sound_boxes` (READ-01, READ-03, WRITE-02), `print_tracker`
(READ-02), `morpheme_builder` (READ-04), `phrase_reader` (READ-05),
`word_meaning` (READ-06), `text_evidence` (READ-07 through READ-12),
`letter_formation` (WRITE-01), `sentence_builder` (WRITE-03), `writing_planner`
(WRITE-04 through WRITE-11), and `revision_lab` (WRITE-12).
All ten kinds have registered strict state/model schemas. `PENDING_KINDS` is empty.

## Architecture

- `sage-content.ts`: bounded English lexicon, sound/grapheme mapping, syllables,
  verified morpheme constructions, and original fixed sentences. This is not a
  complete dictionary or a qualified pronunciation/dialect registry.
- `sage-engine.ts`: deterministic answers, word/letter segmentation, presentation
  units and real-construction membership checks. Unsupported words are rejected.
- `sage-content-reading.ts`, `sage-content-information.ts`, and
  `sage-content-fables.ts`: each of K–2, 3–5, 6–8 and 9–12 has four literary
  accounts, four informational accounts, paired qualifying accounts, four
  original fable counterparts, and four lexical contexts. Model/guided/fresh
  use distinct source identities. Fables are original teaching texts, not
  attributed ancient myths; planned screen adaptations are text storyboards,
  not claims that a film was watched.
- `sage-reading-engine.ts`: punctuation-derived phrase groups, exact lexical
  clue word indices, sentence-indexed evidence and two-source comparison. The
  second source qualifies a local result rather than manufacturing consensus.
- `sage-reading-generators.ts`: grade-banded teacher moves and deterministic
  example rotation from the crosswalk's variant. Quoted source text is immutable;
  word/sentence highlights are checked against the engine.
- `sage-content-writing.ts`: curated uppercase/lowercase stroke starts and
  paths, tagged sentence notes, and four original plans for each writing genre.
  Research cards are explicitly original practice sources, not external research.
- `sage-content-writing-bands.ts`: distinct 3–5, 6–8 and 9–12 projects for
  sentence, organizer and revision models, including each band's space theme.
  Senior models use reflective scenes, civic objections/rebuttals, and explicitly
  fictional source cards with author/title/date and faithful paraphrases.
  Grade-prefixed content IDs are checked against the model's grade; older models
  cannot silently fall back to the K–2 corpus. Senior revision also addresses
  unsupported consensus claims and ambiguous pronoun references.
- `sage-writing-engine.ts`: ordered strokes, spacing and input-tool functions,
  subject/predicate completeness, conventions, agreement, clause combination,
  organizer assembly, quotation/paraphrase/attribution, and revision operations
  with a derived before/after diff. Models are bounded examples, not a grammar
  checker for arbitrary learner prose.
- `sage-writing-generators.ts`: concrete plan → draft → reread demonstrations,
  named misconceptions, guided choices and fresh unscored draft actions.
- `sage-schema.ts`: strict kind-specific state schemas and scene factory with
  engine-checked answer/claim/derived units, unique IDs, a reason on the key beat,
  and distinct demonstration/guided/fresh stimuli.
- `sage-generators.ts`: worked example, guided choice, named misconception,
  repair and fresh choice. Unsafe/exhausted examples return null, never a score.
  Counters accumulate sound by sound; print tracking spotlights one word at a
  time. Choice positions vary deterministically rather than always placing the
  answer in one slot.
- `sage.ts`: immutable attachment to Sage's first eligible learn/teach step.
  A caller must provide a skill reference; context-free calls fail closed.
  Existing teaching and retry/reteach steps remain unchanged. Authored passage
  visuals take priority; safe complete sentences are excerpted without rewriting,
  retaining original sentence numbers. Sentence-level hot/clue visuals instead
  teach clue selection, not the scored definition. Unsafe excerpts fail closed.
- Owned web/native folders: model, guided, misconception, repair, fresh and Done
  stages, visible captions, replay/back/next, static steps, and cursor resume.
  Done acknowledges participation only. All four writing kinds offer an editable
  fresh practice copy; planning and revision use the assembled plan or unrevised
  copy respectively. Learner drafts are never compared with a stored answer.

### Drafts and themes

Web stores drafts, the stage and the theme together in `sessionStorage` under the
caller's `cursorKey`, guarded by `segmentId`; native uses a process-local cursor
map under the same caller contract. Empty drafts are retained, not replaced by
the seed on restore. Missing keys/storage leave editing usable but do not promise
restoration. Native drafts do not survive app process termination; browser drafts
do not promise cross-session or cross-device durability. The UI states that these
are local practice drafts, not submitted or reviewed work.

Only the fresh writing-planner task has themes. `plain` is mandatory; the current
interest option is `space`, enabled only when the caller supplies that interest.
Each theme has its own engine-derived plan, seed and checklist and a separate
saved draft. The switch never rewrites the demonstration, guided task, or quoted
reading source. Other interests fall back to plain.

## Telemetry and server cursor

Both studios use the shared teaching telemetry provider. They emit
`teaching_beat_viewed` for model/reteach beats (debounced per segment and beat),
`teaching_reteach_viewed` when repair begins, `teaching_skipped` on “Skip to my
turn”, `teaching_guided_attempt` for each guided or fresh choice pick (pick count,
correctness and hint index), and `teaching_misconception_answered` for each yes/no
claim press. Draft tasks have no check and emit no guided attempt. Without a
provider these calls are no-ops. Teaching events are unscored: they are not
assessment evidence, credit or mastery.

Native honours `initialCursor` when no matching in-memory cursor exists,
validates the stage and clamps the beat to that stage's beat list. In-memory
progress wins over server restoration. It reports subsequent stage/beat changes
through `onCursorChange`, without reporting the initial restored state or a
variant (Sage has none). Web resumes via `ServerCursorBridge`-seeded
`sessionStorage`. Neither server cursor contract makes practice drafts durable.

### Learner-journey delivery boundary

A journey counts as delivered only if a server lesson exists for that objective.
Repository inspection of `services/learning-svc` and `packages` found existing
Sage lesson templates (`sage.words-and-their-meanings.v1` and
`sage.reading-for-meaning.v1` in `packages/lesson-shell/src/templates/sage.ts`,
registered in `templates/index.ts`), plus handoff/catalogue templates. These are
not objective-wide READ-/WRITE- teaching programs. The teaching-program registry
currently registers Nova's unit-fractions program only
(`templates/nova-teaching.ts`, `teaching/programs/nova-unit-fractions.ts`).
No SAGE READ-/WRITE- server lesson program was found; all 795 crosswalk rows
still say `lessonProgram: unresolved`. The studio work therefore does not
establish delivered journeys for all SAGE objectives. Live database lesson
availability was not queried.

## Crosswalk

`sage-topic-map-data.ts` preserves all 795 canonical reading/writing IDs, grades,
subjects, universe references and framework codes. Each row has an explicit
subdomain/keyword/override basis and default worked-example specification.
`resolveSageTopic` accepts canonical, universe and framework references without
case sensitivity, preserving caller reference priority.

The reproducible generator is retained at `~/sage-work/generate-crosswalk.py`
(outside the repository, as requested). Subdomain defaults are refined by
subject/subdomain-gated label/summary keyword rules and canonical-ID overrides.
Oral rhyme rules cannot steal literary analysis rows; morphology rules cannot
steal oral phoneme tasks. Specific overrides distinguish single-syllable decoding
from multisyllabic division, and typing accuracy from spelling instruction.

Mapping is not qualification or full objective closure. All rows retain
`lessonProgram: unresolved`, `assessment: unresolved-backend`, and
`qualification: unreviewed`. A broad standards row can encompass more operations
than its default worked example; content qualification must resolve those
operations without changing the canonical denominator.

## Tests and self-audit

Coverage enumerates the actual catalogue, rejects missing/duplicate rows,
preserves universe references, parses every implemented segment through the
registered schema, checks renderability and lints learner copy. No future kinds
remain in `PENDING_KINDS`; the pending row count is zero. Engine/schema
tests cover normal, empty, invalid, unsafe, retry and attachment cases.

```
pnpm --filter @aivo/lesson-shell build
SAGE_DUMP=1 pnpm --filter @aivo/lesson-shell exec vitest run tests/domains
```

The dump writes every row, worked plan/revision, draft seed and checklist to
`~/sage-work/sage-scripts-dump.txt`. Self-review corrected repeated filler,
syllable chunks incorrectly described as meanings, and keyword collisions
between typing/spelling, literary rhyme/oral rhyme, and phonemes/syllables.
Final review also replaced letter-based oral splits with sound notation,
contrasted different rhyme families in fresh tasks, and made key-beat reasons
specific to the spelling pattern or print operation being modeled.
Batch two rejects self-glosses such as “fair” means “fair”; every morpheme base
has a real definition. K–2 phoneme captions pair slash notation with a plain
spelling/example cue. Both rules have negative and positive regression tests.
Reading tests cover every mode in all four grade bands, quote/highlight mutation,
distinct texts, blocked examples and both authored templates through composition.
The corpus is bounded instructional content, not a full qualified reading program.
There are 795 generated rows and zero pending rows. Earlier dump review shortened an
overlong senior phrase explanation, removed doubled feedback quotes, and used
plain K–2 instructions while keeping the cited source sentences unchanged.

The reading correction audits all READ-05..12 rows for three reasoning beats,
quoted clues, stock-copy rejection, genre, source-bound choices and consistent
slash readings. A deterministic 20-row sample (seed 31) was also inspected for
label/question fit; it prompted specific lookup, word-family, vocabulary,
author-purpose, camera-adaptation and fable/modern-story operations rather than
forcing everything into a problem or main-idea question. Broad catalogue
objectives still require qualification beyond these worked examples.

Writing tests exercise every operation with three example rotations at grades 1,
4, 7 and 11, plus lowercase strokes, missing slots, invalid modes, answer/claim and
source/diff mutation, unsafe demonstrations, and theme/seed integrity. Web/native
tests cover each kind's guided → repair → fresh draft → Done flow, empty/authored
draft restoration, theme isolation and per-theme drafts. Web additionally covers
unavailable storage and malformed cursor data. Browser/device appearance remains
visually unverified; renderer tests are not visual evidence.
Copy lint rejects the internal tutor acronym and quoted organizer enums in
learner text, including displayed source cards and checklists. A script-level
lint rejects any Why that is a verbatim copy of a beat caption; revision reasons
explain the effect on readers rather than repeat the editing request.

## Family status

P = catalogue row/schema/copy coverage plus engine/mode tests. W/N = web/native
kind-level renderer flow tests; this does not mean every row was visually tested.
Planner families share the organizer renderer; W/N directly exercise narrative,
opinion themes and research themes, while P covers every other organizer mode.
Mapped/implemented/tested never means qualified, assessed or program-complete.

| Family | Mapped | Studio implemented | Tested |
|---|---:|---|---|
| READ-01 | 13 | sound boxes, oral | P; W/N |
| READ-02 | 5 | print tracker | P; W/N |
| READ-03 | 16 | sound boxes, decoding | P; W/N |
| READ-04 | 30 | morpheme builder | P; W/N |
| READ-05 | 16 | phrase reader | P; W/N |
| READ-06 | 85 | word meaning | P; W/N |
| READ-07 | 74 | text evidence, literal/story | P; W/N kind flow |
| READ-08 | 24 | text evidence, literary reasoning | P; W/N kind flow |
| READ-09 | 92 | text evidence, informational | P; W/N kind flow |
| READ-10 | 7 | text evidence, claims/purpose | P; W/N kind flow |
| READ-11 | 20 | text evidence, two texts | P; W/N |
| READ-12 | 2 | text evidence, strategy | P; W/N kind flow |
| WRITE-01 | 22 | letter formation/transcription | P; W/N; draft restore |
| WRITE-02 | 20 | sound boxes, encoding | P; W/N |
| WRITE-03 | 126 | sentence builder | P; W/N; draft restore |
| WRITE-04 | 13 | planner, purpose/audience/order | P; shared planner W/N |
| WRITE-05 | 51 | planner, narrative | P; W/N; draft restore |
| WRITE-06 | 48 | planner, information/procedure | P; shared planner W/N |
| WRITE-07 | 49 | planner, opinion/argument | P; W theme/draft; shared N |
| WRITE-08 | 2 | planner, poetry/script | P; shared planner W/N |
| WRITE-09 | 44 | planner, source/quote/paraphrase/credit | P; N theme/draft; shared W |
| WRITE-10 | 1 | planner, functional request | P; shared planner W/N |
| WRITE-11 | 4 | planner, multimodal plan | P; shared planner W/N |
| WRITE-12 | 31 | revision lab | P; W/N; draft restore |

Total: 459 reading + 336 writing = 795 mapped and generated; zero pending kinds.

## Open scope and dependencies

| Open item / blocker | Owner | Current boundary / required work |
|---|---|---|
| Server cursor and reconciliation | Lesson runtime/backend | Delivered: shared server cursor restoration/reporting for native and ServerCursorBridge-seeded web sessionStorage. Still open: durable draft persistence, content-version migration and stale-content reconciliation; studio wiring alone does not close those. |
| Evidence recording | Assessment/evidence backend | Define consent, evidence contracts and provenance. Practice choices/drafts/Done create no evidence, scores, diagnosis or mastery. |
| Artifacts and draft persistence | Writing artifacts backend | Provide authorized save/load, versioning, conflicts, retention, deletion and offline reconciliation; no server submission exists. |
| Review queues | Educator workflow/backend | Provide assignment, permissions, review state, feedback and handback; no draft is submitted or reviewed here. |
| Complete lesson programs and qualification | Curriculum/content qualification team | Review every canonical objective and grade, dialect and accessibility profile. Bounded examples are not full objective closure. |
| Expanded handwriting/input coverage | SAGE content/accessibility owners | Current Latin block examples are L/T/I and l/t/i, plus QWERTY home-row examples. Full alphabet, cursive, other scripts/layouts, pen capture and real dictation integration remain open; there is no handwriting aesthetics judgement. |
| Extended source/media and writing genres | SAGE content/qualification owners | External provenance research, real audio/film comparison, longer texts, disciplinary reports and real collaboration need additional content/workflows. Current media are planned shots/slides and functional writing is a request. |
| Broader personalization | Interests/content owners | Only the fresh writing topic changes; current space theme is optional, plain always available. Other interests require reviewed plans. |
| Visual/device accessibility review | Frontend QA/accessibility owners | Real browser/device layout, screen reader and input review still required; automated render tests do not close it. |
| Picture variants beyond Nova's four | Claude backend | Extend qualified picture realizations beyond Nova's current four; no Sage variant contract is introduced here. |
| Web in-process prepare parity | Claude backend | Bring in-process web prepare onto the server teaching-program path. |
| Reviewer queues for teaching content | Claude backend | Provide governed teaching-content review queues, separate from learner draft review. |
| Invalidate stale evidence on content changes | Claude backend | Define version/provenance invalidation when teaching content changes. |
| Shared package entry-point/math audit failures | Lesson-shell registry owner | Entry-point export parity and Nova decimal-copy failures remain on base; no shared files changed. |
| Shared mobile audit/test discovery | Mobile teaching/design-system owners | Discover domain tests and remove existing raw colours in shared/Nova/Atlas native components. |

Owned renderer tests exercise each kind and assigned family through guided
choice, misconception, repair, fresh work and Done. Native's shared Jest
testMatch does not discover domain-owned tests; use this override:

```
npx jest --config jest.config.cjs --runInBand --testMatch '<rootDir>/src/components/teaching/domains/sage/__tests__/**/*.test.tsx'
```

## Shared-file requests (not changed here)

1. Include domain-owned native tests in shared Jest testMatch.
2. Reconcile client/root export parity for `teachingVariantSourceLabelKey`.
   The earlier export-allowlist/Nova registration-side-effect failures are no
   longer the failures observed; the entry-point gate still does not pass.
3. Replace pre-existing raw colours in shared/Nova native teaching components
   with tokens (including Atlas). Native's design audit reports 54 literals across six unchanged
   files; SAGE introduces none.

No shared registry, package export, CI, build, or shared schema files were edited.
Browser/device appearance is visually unverified.
