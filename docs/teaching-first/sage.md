# SAGE teaching studios — batches one and two

## Boundary

These are English literacy demonstrations, not an assessment or a mastery signal.
Chrome is translated in ten locales; quoted English words and sound notation stay
fixed. Oral scenes use counters rather than graphemes. Captions are an explicit
access-supported representation, not independent listening evidence. No speech
production, speed, recording or pronunciation judgement is required.

Implemented kinds: `sound_boxes` (READ-01, READ-03, WRITE-02), `print_tracker`
(READ-02), `morpheme_builder` (READ-04), `phrase_reader` (READ-05),
`word_meaning` (READ-06), and `text_evidence` (READ-07 through READ-12).
The four remaining writing kinds are explicitly pending. Schemas
are registered incrementally, only for implemented kinds.

## Architecture

- `sage-content.ts`: bounded English lexicon, sound/grapheme mapping, syllables,
  verified morpheme constructions, and original fixed sentences. This is not a
  complete dictionary or a qualified pronunciation/dialect registry.
- `sage-engine.ts`: deterministic answers, word/letter segmentation, presentation
  units and real-construction membership checks. Unsupported words are rejected.
- `sage-content-reading.ts`: original texts for K–2, 3–5, 6–8 and 9–12. Each
  band has four main accounts with four paired qualifying accounts, plus four
  lexical contexts. Different source identities are used for model/guided/fresh.
- `sage-reading-engine.ts`: punctuation-derived phrase groups, exact lexical
  clue word indices, sentence-indexed evidence and two-source comparison. The
  second source qualifies a local result rather than manufacturing consensus.
- `sage-reading-generators.ts`: grade-banded teacher moves and deterministic
  example rotation from the crosswalk's variant. Quoted source text is immutable;
  word/sentence highlights are checked against the engine.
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
  Done acknowledges participation only. These six kinds generate no draft task.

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
registered schema, checks renderability and lints learner copy. Four future kinds
are listed in `PENDING_KINDS`; their pending row count is printed. Engine/schema
tests cover normal, empty, invalid, unsafe, retry and attachment cases.

```
pnpm --filter @aivo/lesson-shell build
SAGE_DUMP=1 pnpm --filter @aivo/lesson-shell exec vitest run tests/domains
```

The dump writes every row, including explicit pending entries, to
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
There are 404 generated rows and 391 pending rows. Dump review shortened an
overlong senior phrase explanation, removed doubled feedback quotes, and used
plain K–2 instructions while keeping the cited source sentences unchanged.

Owned renderer tests exercise each kind and assigned family through guided
choice, misconception, repair, fresh work and Done. Native's shared Jest
testMatch does not discover domain-owned tests; use this override:

```
npx jest --config jest.config.cjs --runInBand --testMatch '<rootDir>/src/components/teaching/domains/sage/__tests__/**/*.test.tsx'
```

## Shared-file requests (not changed here)

1. Include domain-owned native tests in shared Jest testMatch.
2. Reconcile the package entry-point test's server-only export allowlist with the
   bootstrap domain-registry exports, and declare/refactor the bootstrap
   `registerNovaTeachingAttach` top-level side effect. Both existing shared source
   constructs fail the package entry-point test before SAGE's new modules.
3. Replace pre-existing raw colours in shared/Nova native teaching components
   with tokens. Native's design audit reports 49 literals across four unchanged
   files; SAGE introduces none.

No shared registry, package export, CI, build, or shared schema files were edited.
Browser/device appearance is visually unverified.
