# Echo teaching studio — final frontend scope

All 261 canonical speech skills are mapped to implemented studios, with zero pending_studio or binding-unresolved rows. The 33 missing universe references remain explicitly unresolved, independently of studio mapping. Coverage asserts all ten families, zero pending rows and schema-valid renderable generation for every skill. Mapping and automated renderability are not independent mastery or complete clinical implementation.

| Family | Kind | Mapped | Studio | Tested |
| --- | --- | ---: | --- | --- |
| echo-01 | aac_board | 34 | Web/native | Package + guided web/native |
| echo-02 | direction_scene | 1 | Web/native | Package + guided web/native |
| echo-03 | semantic_map | 4 | Web/native | Package + guided web/native |
| echo-04 | sentence_builder | 5 | Web/native | Package + guided web/native |
| echo-05 | listening_timeline | 21 | Web/native | Package + guided web/native |
| echo-06 | conversation_map | 65 | Web/native | Package + guided web/native |
| echo-07 | story_sequence | 37 | Web/native | Package + guided web/native |
| echo-08 | sound_contrast | 34 | Web/native | Package + guided web/native |
| echo-09 | phrase_contour | 52 | Web/native | Package + guided web/native |
| echo-10 | message_composer | 8 | Web/native | Package + guided web/native |
| Total | Ten kinds | 261 | Web/native | One guided render case per kind/platform |

## teaching-runtime/v1 telemetry and cursor

Echo uses one player for all ten kinds on each platform, so web and native each wire `useTeachingTelemetry()` once, and that covers all ten studio kinds (see [TELEMETRY.md](TELEMETRY.md) and [teaching-runtime-v1.md](../learning-experience/teaching-runtime-v1.md)). Every event is unscored:

| Learner action | Event payload |
| --- | --- |
| A model or reteach beat is shown in the player | `beatViewed({ segmentId, beat, beatId, stage })` |
| A guided or fresh choice is picked | `guidedAttempt({ segmentId, taskId: guided.id, pickedCount, correct, hintIndex })`. `pickedCount` counts picks for this task. `hintIndex` is 1 once the single hint has been shown, otherwise 0. |
| Yes / No on the misconception claim | `misconceptionAnswered({ segmentId, claimId: misconception.id, correct })` |
| Reteach begins | `reteachViewed({ segmentId })` |
| "Skip to my turn" (new, model stage) or "Skip together" (guided/fresh comparisons) | `skipped({ segmentId, stage })` |

- **Native cursor.** The native player implements `TeachingCursorProps`. The in-memory cursor for this `cursorKey` wins. If there is none, a valid `initialCursor` (a known stage and an integer beat of 0 or more) restores the same stage and beat. Anything else starts at model beat 0. The mount cursor is not reported back; each later move is reported through `onCursorChange({ stage, beat })`.
- **Web cursor.** The web player keeps its `{ stage, beat }` sessionStorage cursor, which `ServerCursorBridge` seeds and syncs.
- **No variant.** Echo sends no `variant`: its interest bridges (`trains`, `space`, `dinosaurs`) are not among the server's four pictures.
- **Payloads.** Payloads carry only ids, counts, stages and booleans for unscored teaching choices. No scored item, key or answer is read or sent. Without a provider every call is a no-op.
- **Tests.** Per kind on both platforms, the tests check exactly one event per action with the exact payload, no network or event calls without a provider, and (native) server-cursor restore, invalid-cursor fallback, in-memory precedence and move reporting. Segments come from the root `getTeachingDomain("echo").attach`. The tests no longer import `packages/lesson-shell/src` by relative path.

### Learner journeys delivered

A journey counts as delivered only if a server lesson exists for that objective. Three server templates attach an Echo segment, and all of them serve `asha.early.artic.initial` (echo-08, `sound_contrast`): `echo.the-s-sound.v1`, `echo.stage-handoff.v1` and `echo.all-tutors.v1`. That one objective is delivered. The other 260 mapped skills have renderable, tested studios but no server lesson, so they are **not** delivered learner journeys.

### Still open on the backend (owner: Claude backend)

- Picture variants beyond Nova's four. Echo bridges and the "Use plain" choice are not persisted server-side.
- Web in-process prepare parity: starting picture and `resumeOutcome`.
- Reviewer queues for teaching content, including the SLP review items below.
- Invalidating stale teaching evidence and cursors when content changes.

## Final batch: awareness, choice and privacy

The remaining 94 labels, summaries and evidence statements were rechecked without changing assignments: sound/word awareness and clarity in echo-08; fluency, voice and prosody choices in echo-09; mock calls, transactions and post-school support messages in echo-10. Historical production-oriented ASHA labels do not authorize this frontend to judge articulation, fluency or voice identity.

Sound models use the bounded ECHO_REVIEWED_WORDS inventory in echo-awareness-engine.ts. The existing repository inventory, apps/web/src/server/services/special-needs/phonemes.ts, supplies fourteen exemplars from moon through thumb. These are reused as local text data with descriptive rather than imperative mouth cues. Its acquisition ages, errors, scoring, mastery and ASR hooks are not imported. Supplemental words, phonemic segmentations, syllable chunks and descriptions are authored and text-reviewed for this teaching implementation because that inventory lacks blends and course vocabulary: bath, chip, jam, stop, frog, plane, banana, butterfly, dinosaur, telescope, volcano, habitat, computer, vocabulary, refrigerator, information, evaporation and photosynthesis. These illustrative English models allow variation in rhoticity, vowels and syllabification. They are not dialect norms or an assertion of external SLP approval. Clinical use requires content-review sign-off below.

The sound engine derives target positions, segment differences (including the ship/chip contrast) and syllable counts from that inventory, never from a recording. Written words, syllable dots/chunks, phoneme labels and mouth descriptions provide a complete non-audio path. Repair examples compare intended written words, not the learner's pronunciation. Optional production rehearsal is unobserved and unscored; neither a microphone nor hearing is required.

Phrase models derive stress-associated example meanings, written pause groups and rise/fall labels from explicit plans. Context can support other interpretations. Other rows teach a fictional speaker's stated access or comfort preference, including declining a technique, taking time, keeping a check-in private, using text/AAC or requesting SLP guidance. Voice-care information is optional. Discomfort leads to rest/access choices or qualified advice, not diagnosis or a prescribed exercise. Nothing scores or attempts to fix stuttering, voice identity, speed, accent or visible behaviors. Technique exploration is SLP-guided and assent-based; declining is valid.

Message models have fictional role recipients, a purpose, required slots, parts and private flags. Engines derive previews, missing slots and selected privacy flags. Schemas require simulation=true, privacy=fictional_only and delivery=preview_only; contact details are rejected. A private placeholder remains flagged even if its boolean is tampered with. No network delivery, microphone, contact lookup or send operation exists. Optional free-text rehearsal stays in component state, is not persisted as an artifact or attached as evidence, and displays the fictional-information warning. Do not enter real personal information. Guided and fresh comparisons can be skipped without penalty.

The full 261-script dump is self-audited for concrete examples, demo/guided/fresh separation, explanations, autonomy and privacy; schemas and copy checks complement that review. Browser/device visual verification, including 390px readability, remains open. Automated rendering is not visual sign-off.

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

## Backend dependencies, open scope and blockers

| Area | Current boundary / blocker | Owner |
| --- | --- | --- |
| Server cursor | Server cursor storage and resume ship in teaching-runtime/v1. Native Echo honours `initialCursor`/`onCursorChange`, and web syncs through `ServerCursorBridge`. Stale-cursor invalidation when content changes is still open. | Claude backend |
| Evidence | Teaching completion is acknowledgement and a practice tap is participation, not speech evidence. Independent accessible evidence needs a separate authorized contract. | Evidence/assessment backend owners |
| Artifacts | No recordings or uploads; future optional artifacts need consent, private access, retention/deletion. Preview drafts must never be sent or silently persisted. | Artifact/privacy backend owners |
| Review queues | Supplemental word models, dialect alternatives, mouth cues, care information and individual strategy suitability need qualified review; teaching-content reviewer queues are still open. Clinical production assessment stays outside this UI. | Claude backend, SLP/content-review owners |
| Curriculum identifiers | 33 missing universe references remain unresolved rather than guessed. | Skill-graph/content owners |
| Shared APIs/types | Direct tutor-owned imports and Echo casts remain; registered-validator imports cause an initialization cycle. | Shared lesson-shell owners |
| Existing gates | Native Jest still needs an explicit Echo test-match override. On base 54166ffff (no Echo change involved), these fail: lesson-shell `entry-points` (`teachingVariantSourceLabelKey` is on the client but not the root), lesson-shell `math-topic-coverage` (Nova 6.RP.A.3a decimals), and web `tsc` (`teacherTeachingPreview` is missing from `EnterpriseFeatureFlags`). | Mobile harness, lesson-shell, Nova and web flag owners |
| Visual/accessibility sign-off | No browser/device screenshots, 390px visual sign-off or hardware/assistive-technology verification. | Frontend QA/accessibility owners |

Specialized AAC device navigation, prediction, editable layouts and phrase libraries remain open. Media creation, independent research, unconstrained multi-turn role-play and opt-in private sample review are not replaced by bounded choices. Standards requesting production accuracy, disfluency reduction or clinical measurements require qualified separate assessment, never teaching scores. No blocker is hidden by the zero-pending studio count.

## Final shared-file request list

- Shared lesson-shell owners: export Echo model types, engines, generators and topic map through supported client/root APIs; generalize shared teaching-model types and provide a cycle-safe registered-schema accessor. Until then, retain tutor-owned imports, casts and local strict validation plus registered-schema coverage tests.
- Mobile test-harness owners: include tutor-owned Echo test paths in Jest discovery; until then, use the explicit Echo test-match override.
- TeachingTelemetry owners (web and native): add `stage` to the beat-view debounce key. With `(segmentId, beat)` alone, reteach beat N is dropped after model beat N has been viewed. The Echo tests document the current behaviour.
- Lesson runtime/backend owners: provide versioned, idempotent server cursor storage with stale-version recovery for cross-device continuation; never store optional practice drafts in the cursor.
- Evidence/assessment backend owners: keep teaching acknowledgement and practice participation separate from independent accessible evidence and mastery; production judgments require a separately authorized qualified assessment path.
- Artifact/privacy backend owners: define opt-in consent, private artifact access, retention and deletion before adding recording or uploads; simulated message previews must never be sent or silently persisted.
- SLP/content-review owners: provide approval queues and provenance/versioning for supplemental word models, dialect alternatives, mouth cues, optional voice-care information and assent-based strategies before clinical use.
- Skill-graph/content owners: resolve the 33 missing speech universe references without inventing crosswalk identifiers.

The same list is retained in ~/echo-work/shared-file-requests.md. No shared implementation files were edited for these requests.


Run `ECHO_DUMP=1 pnpm --filter @aivo/lesson-shell exec vitest run tests/domains/echo-dump.test.ts` to write `~/echo-work/echo-scripts-dump.txt` for review.
