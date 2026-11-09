# Lingua teaching foundation

## Delivery status

This is a partial foundation, not completion of batch 1. Only two catalogue rows have authored Spanish examples: `aivo.world-languages.1.ask-answer-names` and `aivo.world-languages.4.spoken-announcement-details`. The other 68 rows assigned to listening or interaction are explicitly unresolved because skill-specific examples have not been authored. No generic family template is substituted. The remaining 158 rows are pending studios.

Two studios implement captioned model beats, guided response selection, a misconception check, reteaching, a different fresh task, static all-steps mode, replay, manual navigation, reduced-motion handling and cursor resume. They acknowledge participation only. No microphone, audio asset, pronunciation scoring, external messaging, score or mastery update exists. The interaction example is a name exchange; branching repair, information gaps, multiple valid register choices and boundary scenarios still need authoring and engine support. Listening inference-versus-guess examples remain unauthored.

## Contract and boundary

`lingua-engine.ts` precomputes display messages, evidence text and register descriptions. Strict schemas verify these fields and guided labels against the engine, check exactly one satisfying guided choice, require named distractors and check the misconception claim. The app uses local structural types and displays these values without deriving answers or importing package domain modules in production. Spanish text lives only in package specs, never locale messages. Bridges change English context only. No Spanish speech recognition or accent judgment is claimed.

Attach runs only for Lingua, preserves existing teaching and structured scenes, resolves graph skill IDs before the skill code, and fails closed for unavailable specs, invalid scenes and scored-answer demo collisions.

## Crosswalk

All 228 catalogue skills are represented. Existing universe references are preserved verbatim and checked against the universe entries. Rows without references explicitly state that no equivalent has been inferred. Assignment overrides are data, not learner copy.

| Family | Rows | Mapped |
| --- | ---: | ---: |
| lingua-01 | 3 | 0 |
| lingua-02 | 23 | 0 |
| lingua-03 | 23 | 1 |
| lingua-04 | 16 | 0 |
| lingua-05 | 9 | 0 |
| lingua-06 | 27 | 0 |
| lingua-07 | 23 | 0 |
| lingua-08 | 21 | 0 |
| lingua-09 | 47 | 1 |
| lingua-10 | 36 | 0 |

### Assignment overrides

- `actfl.cultures.9` → `lingua-10`: Investigate source-grounded cultural perspectives rather than enact an exchange.
- `actfl.nl.compare.languages` → `lingua-01`: Compare the new language with a home language at entry.
- `actfl.world-languages.2.communication` → `lingua-04`: Recognizing isolated familiar words is lexical knowledge.
- `aivo.world-languages.1.label-picture-words` → `lingua-04`: Picture labels build word meanings rather than a writing genre.
- `aivo.world-languages.1.match-written-words` → `lingua-04`: Match an isolated word to its referent.
- `aivo.world-languages.1.name-show-tell` → `lingua-04`: Name two objects rather than develop an extended spoken message.
- `aivo.world-languages.1.number-words-math` → `lingua-04`: Connect number words to quantities.
- `aivo.world-languages.1.recognize-name-labels` → `lingua-04`: Recognize names and classroom labels as lexical items.
- `aivo.world-languages.1.sort-cognate-pairs` → `lingua-04`: Compare cognate word meanings.
- `aivo.world-languages.1.sort-culture-products` → `lingua-10`: Relay and compare source-grounded cultural information rather than enact a partner exchange.
- `aivo.world-languages.10.media-cultural-values` → `lingua-10`: Relay and compare source-grounded cultural information rather than enact a partner exchange.
- `aivo.world-languages.10.regional-diversity-explain` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.11.analyze-cultural-art` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.11.compare-rhetorical-conventions` → `lingua-10`: Compare public requests across sources and audiences rather than practise a partner exchange.
- `aivo.world-languages.11.history-shapes-institutions` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.12.insider-viewpoints-issue` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.2.holiday-symbols-identify` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.3.cognates-text-gist` → `lingua-04`: Use cognate vocabulary to infer topic.
- `aivo.world-languages.3.compare-plural-politeness` → `lingua-05`: Compare number and politeness forms.
- `aivo.world-languages.3.sort-words-categories` → `lingua-04`: Sort named vocabulary into semantic categories.
- `aivo.world-languages.4.find-borrowed-words` → `lingua-04`: Trace borrowed vocabulary in context.
- `aivo.world-languages.4.landmarks-foods-arts` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.5.famous-figures-match` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.5.guess-words-context` → `lingua-04`: Infer lexical meaning from sentence clues.
- `aivo.world-languages.6.observe-daily-practices` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.6.product-practice-link` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.7.analyze-formality-systems` → `lingua-05`: Compare address and grammar forms.
- `aivo.world-languages.7.compare-regional-holiday` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.7.infer-video-words` → `lingua-04`: Infer a new word rather than a discourse-level listening detail.
- `aivo.world-languages.7.infer-word-families` → `lingua-04`: Use word families to test lexical meaning.
- `aivo.world-languages.8.distinguish-time-frames` → `lingua-05`: Derive the time frame from forms and time words.
- `aivo.world-languages.8.geography-history-shapes` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.8.narrate-past-story` → `lingua-05`: Mark the past time of important events.
- `aivo.world-languages.8.narrative-time-frames` → `lingua-05`: Identify form-linked shifts in narrative time.
- `aivo.world-languages.8.past-event-narrative` → `lingua-05`: Keep event forms consistently in past time.
- `aivo.world-languages.8.set-proficiency-goal` → `lingua-01`: Set a language entry and practice goal.
- `aivo.world-languages.9.compare-time-expression` → `lingua-05`: Compare forms expressing ongoing time.
- `aivo.world-languages.9.correct-stereotypes-evidence` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.9.loanword-conventions` → `lingua-04`: Represent borrowed names using lexical conventions.
- `aivo.world-languages.9.multiparagraph-narratives` → `lingua-05`: Distinguish past, present and future forms.
- `aivo.world-languages.9.narrate-plans-paragraphs` → `lingua-05`: Contrast past experience with a future plan.
- `aivo.world-languages.9.products-practices-perspectives` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.k.count-colors-crossover` → `lingua-04`: Match number and color vocabulary to referents.
- `aivo.world-languages.k.match-culture-pictures` → `lingua-10`: Relay and compare source-grounded cultural information, not enact a partner exchange.
- `aivo.world-languages.k.point-named-pictures` → `lingua-04`: Recognize the meaning of an isolated named word.
- `aivo.world-languages.k.spot-language-around` → `lingua-01`: Notice where a new language appears in the learner environment.

## Checks

- Package build: `pnpm --filter @aivo/lesson-shell build`.
- Package tests: `pnpm --filter @aivo/lesson-shell exec vitest run tests/domains/lingua`.
- Dump: `LINGUA_DUMP=1 pnpm --filter @aivo/lesson-shell exec vitest run tests/domains/lingua-dump.test.ts`; writes `~/lingua-work/lingua-scripts-dump.txt`.
- Web: teaching directory Vitest plus `pnpm exec tsc --noEmit`.
- Native: explicit Jest `--testMatch` for the Lingua folder, TypeScript and `audit:copy`.
- Repository i18n audit and `git diff --check`.

Coverage checks distinguish missing authored content from pending studios. Passing tests do not mean all requested skill-specific examples or all ten state engines are complete. Visual verification has not been performed.
