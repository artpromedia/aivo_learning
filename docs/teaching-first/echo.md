# Echo teaching studio — batches 1–3

The speech crosswalk preserves 261 canonical skills and source universe references. Missing references remain unresolved independently of family assignment. Families echo-01 through echo-07 generate models; other families have `pending_studio` bindings and null specs, not substitute lessons. Counts: 34 AAC, 1 direction, 4 semantic, 5 sentence, 21 listening, 65 conversation, 37 story; 167 mapped, 94 pending. All 33 missing universe references remain explicitly unresolved.

## Batch 3 assignment review and autonomy

Reviewed the 102 conversation/story labels and summaries. `ccss.ela.k.sl.6` moves from story to conversation because it asks a partner to identify a thought or feeling, including communication repair. `asha.speech.9.audience` moves from conversation to story/academic discourse because it concerns audience-driven wording and detail. These swaps leave family counts at 65 and 37. Discussion/source turns remain conversation; presentation, narrative, register and media organization remain story.

Conversation state records partner turns, what each participant knows, a breakdown flag, candidate next turns with explicit partner branches and a chosen communicative goal. The engine checks topic, reference, fact contribution and function, not a person's social style. Boundary-setting, requests for support and repair are valid functions. Examples are fictional and permit pausing or skipping. They never require eye contact, sociability, compliance, personal disclosure, a particular accent or dialect, or speech. The comparison is whether a message supplies information for this stated goal, not whether it is a correct way to be social. Negative schema tests reject normative delivery constraints.

Story state records event cards, order constraints, causal links, claims with required evidence and audience-specific plans. Engines derive the displayed sequence, selected organizer, evidence coverage and causal-link validity. Register examples retain shared meaning and explicitly say that both styles are valid in their settings; home language varieties are not errors. Captioned media cards stand for reviewed visual/text evidence without requiring hearing or production judgments. The web/native players expose these states through accessible cards and the existing guided/reteach/fresh flow. All new chrome is translated in twenty locale files.

## Batch 2 assignment review

The incoming crosswalk contained **28**, not 33, rows in families 02–05. Labels and summaries for those rows, adjacent expressive-language rows, and discussion rows were rechecked against catalogue evidence. Three full-sentence skills move from echo-07 to echo-04: `ccss.ela.1.sl.6`, `ccss.ela.2.sl.6`, and `ccss.ela.3.sl.6`. These ask for complete sentences with a relevant detail or explanation, rather than a multi-event narrative. Later register/adaptation skills stay in echo-07; SL.2/SL.3 source and speaker-comprehension skills stay in echo-05. No echo-06 discussion row was moved merely because it mentions a question.

The four new strict state schemas and engines cover direction references, action order and clarification; semantic category/features and reviewed opposite pairs; sentence assembly, regular plurals, reviewed verb forms and clause links; and timeline evidence, sequencing, idiom meanings, inference rules and checked-source support. Every mapped row has separate concrete demonstration, guided and transfer examples. Choice labels and misconception claims are engine-derived; changed response context, invalid references and correctness markers are rejected. Demonstrations fail closed when their visible content overlaps a scored-answer avoidance token.

Web and native present object/instruction cards, semantic feature comparisons, sentence-unit pools and captioned source timelines. Neutral tasks show no answer index or computed support highlight. Support is shown only for an already-selected meaning in worked examples or misconception review. Each uses the same guided/reteach/fresh player as AAC. New chrome is translated in all ten web and ten mobile locale files.

The strict AAC board has deterministic message/function/goal engines, named misconception distractors, worked beats, guided meaning choices, a concrete misconception comparison, reteach, and a different transfer task. Unknown topics and avoided demonstration answers fail closed without changing the lesson.

Teaching is unscored. Optional AAC composition, typing and optional spoken rehearsal are separate modes. Participation never records or judges speech. No microphone is opened, no message is sent, and no diagnosis is inferred. Practice drafts stay local.

Web provides keyboard buttons, session-storage cursor resume, captions, static steps, replay/back/next and reduced-motion-aware playback. Native provides accessible tap targets, platform reduced motion and in-process cursor resume. Bridges use existing `trains`, `space` and `dinosaurs` slugs; Use plain removes the bridge. Cross-device resume remains a server responsibility.

## Review boundaries

The board models message meaning for echo-01. It does **not** emulate a personal device's folder navigation, editable page layout, prediction, spelling keyboard or stored-phrase library. Related scenarios describe those actions but do not yet provide their specialized interactions. These rows must not be called curriculum-complete solely because they generate a renderable model. Clinical review, individual device integration and assessment evidence remain outside unscored teaching.

Language examples are bounded teaching models, not automatic natural-language graders. Semantic features, factual annotations and inference rules are authored data; the engine computes matches and support from those data, not from arbitrary prose. Listening/source tasks teach one manageable part of compound standards; they do not capture every subsequent learner-created question, multi-claim research map or independent source verification. Sentence building uses reviewed verb forms and standard-English examples without judging a learner's dialect. Optional writing and spoken rehearsal are unscored; the new kinds do not simulate a personal AAC device. Audio is not required; captions and replayable visual steps are available on both platforms. These bounds must not be represented as independent mastery evidence.

Conversation and story examples likewise teach bounded planning decisions, not unconstrained role-play grading. Partner replies and evidence annotations are authored, and engines select/check them deterministically. Media examples use captioned cards rather than a recording editor or generated artwork. Extended standards may require independent source research, multi-turn contributions or learner-created recordings beyond these unscored examples. Renderability is not a claim of curriculum mastery.

Public exports and native Jest discovery requests are in `~/echo-work/shared-file-requests.md`; shared files were not edited. Studios currently import tutor-owned source modules directly.

Run `ECHO_DUMP=1 pnpm --filter @aivo/lesson-shell exec vitest run tests/domains/echo-dump.test.ts` to write `~/echo-work/echo-scripts-dump.txt` for review.
