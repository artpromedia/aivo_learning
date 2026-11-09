# P6 Gate A pattern cards

All cards use the existing `BandActivity` dispatch and the web/native production
components. `prek2`, `g35`, `g68`, and `g912` target sizes and spacing come from
the matching register token; gallery density remains `STANDARD` unless the
caller selects another supported density. Each component exposes authored
options rather than hiding answer-bearing choices.

Shared Gate A states: valid/loading, checking, saved/right, wrong with retained
work and a textual “tried” marker, offline/unverified, reconnecting/resumed,
partial, and unavailable for invalid payloads. Presentation variants are
STANDARD, LOW_VERBAL (short labels and picture/audio-first where authored),
NON_VERBAL (single-switch Next/Select and partner note), and learner-paced
chunking. PRE_SYMBOLIC remains on the existing PreSymbolicLesson route. All
targets meet the register target; keyboard, tap-tap and switch paths are
supported; status and state descriptions are exposed to assistive technology;
RTL follows the target language, while interface direction follows the page.
No answer is graded in the client.

| Pattern | Purpose and mapped sub-items | Phases and response | Exact answer rule | Exemplars and skills |
| --- | --- | --- | --- | --- |
| Compose | Build or revise written/language output: PK-2 sentence/AAC/dictation; 6-8 and 9-12 revision; world-language sentence construction. | Model, compose, check, reflect. Sentence/expand submit `{sequence}`; revise submits `{assignments}`; dictate submits an ungraded draft/participation snapshot. | `sequence`: exactly equals one accepted sequence in length and order. `assignments`: every accepted key is an own property with an accepted value; extra keys fail unless `allowExtra`. `drafts` are ignored. | `literacy-compose-sentence-k5`, `literacy-compose-dictate-k5`, `literacy-compose-revise-68`, `literacy-compose-revise-912`, `literacy-compose-sentence-es-912`; `ccss.writing.11.w.5`, `actfl.il.present.10`. |
| Organizer | Plan, sort, compare, and structure ideas: story map, paragraph/story plan/opinion, essay/citation, argument/research, and tense timeline. | Read/model, select/place or draft, check, reflect. Card work submits `{assignments}`; text slots are ungraded `{drafts}`. | Assignment maps are checked by `evaluateSceneAnswer`; draft text never changes the verdict. | `literacy-organizer-story-k5`, `literacy-organizer-essay-68`, `literacy-organizer-research-912`, `literacy-organizer-timeline-tense-68`; `actfl.nl.com.ask`. |
| Trace | Handwriting and writing-system practice: Latin letter formation, CJK stroke order, Arabic RTL. | Watch is learner-stepped; trace ink is optional/unscored; order quiz submits `{sequence}`. | Ink is never scored. Ordered stroke IDs must exactly match an accepted sequence. | `literacy-trace-latin-k5`, `literacy-trace-cjk-68`, `literacy-trace-arabic-68`, `literacy-trace-cjk-912`; `actfl.nl.com.greet`. |
| Soundbox | Phonological awareness: segment, blend, syllables, onset-rime, word chains. | Hear/model, manipulate or count, check. Segment/onset-rime/chain submit `{sequence}`; blend submits `{value}`; syllables submit `{value}`. | Exact accepted sequence or choice/count value, evaluated by `evaluateSceneAnswer`. | `literacy-soundbox-segment-k5`; `ccss.ela.k.rf.2`. |
| Reader | Independent reading: print, decodable, HFW, fluency, learner-paced pacing, culture. | Read/tap word, optional settings, reflect. Print/HFW submit `{value}`; decodable/fluency/pacing/culture are ungraded interaction snapshots. | Print/HFW value must be accepted by the authored answer; all other modes use `kind: none`. Fluency is never timed and pacing advances only on learner action. | `literacy-reader-print-k5`, `literacy-reader-decodable-es-68`, `literacy-reader-culture-912`; `ccss.ela.k.rf.3`, `ccss.ela.2.rf.4`, `actfl.nl.cultures.product`. |
| Annotate | Interpret one to three passages: main idea, context clues, text features, theme, figurative language, claim, rhetoric, literary layers, evidence. | Read, select sentence/tag, toggle layers if authored, check. Submit `{assignments}`. | Each accepted sentence key must map to an accepted tag; `evaluateSceneAnswer` governs verdict. | `literacy-annotate-context-k5`, `literacy-annotate-theme-68`, `literacy-annotate-literary-912`; `ccss.ela.k.rl.1`, `ccss.ela.3.rl.2`, `ccss.ela.rl.9-10.4`. |
| Listen | Interpret spoken input: pick, minimal pair, directions, matching; world-language word-picture and two-speed listening. | Hear at normal/slower pace, optional transcript, choose/order/match, check. Submit `{value}`, `{sequence}`, or `{assignments}`. | Exact accepted choice, sequence, or assignment map; slower speed and transcript visibility never affect grading. | `literacy-listen-pick-k5`, `literacy-listen-minimal-68`, `literacy-listen-match-es-k5`, `literacy-listen-match-es-912`; `ccss.ela.k.rf.2`, `actfl.nl.interp.menu`. |
| Rehearse | Speech practice only: mirror, retell, present, interview; model playback, self-check, adult-check, and plan notes; no recording. | Hear model, rehearse, self/partner check. Retell submits `{sequence}`; other modes submit `{drafts, values}` as participation only. | Retell picture IDs must exactly equal an accepted sequence. Other modes use `kind: none`; speech is not diagnosed or assessed by recognition. | `literacy-rehearse-mirror-k5`, `literacy-rehearse-retell-k5`, `literacy-rehearse-present-912`, `literacy-rehearse-interview-912`; `asha.early.vocab.core`, `asha.early.narrate.event`, `asha.school.narr.expos`, `asha.speech.9.audience`. |
| Converse | Practice interpersonal turn-taking and world-language conversation with transcript, cue, goal, and fill-only progress. | Read turn, select/change reply before submit, reflect. Submit `{assignments}`. | Turn-ID-to-option-ID assignments are graded by `evaluateSceneAnswer`; no option is pre-labelled by register. | `literacy-converse-turns-68`, `literacy-converse-conversation-fr-68`; `asha.early.convo.turn`, `actfl.il.inters.10`. |

### P1b defect fixes

- ECHO-COMM duplicated board label: native regression is
  `apps/mobile/src/__tests__/components/d03-surfaces.test.tsx` —
  `EchoComm AAC board sends joined message`. Web regression is
  `apps/web/src/components/learner/lesson-shell/domain/surfaces.test.tsx` —
  `EchoComm: AAC board toggles symbols + sends message`.
- prek2 duplicated outer Listen/Show-typing controls: the existing matrix
  regression is `apps/mobile/src/__tests__/components/lessonShellDomainMatrix.test.tsx`
  — `renders every domain-task schema with valid payload` (the web counterpart
  is `apps/web/src/components/learner/lesson-shell/domain/DomainTaskMatrix.test.tsx`
  — `renders every domain-task schema with valid payload`). These are broad
  render regressions, not dedicated duplicate-control assertions.

The approved `TutorStage.tsx` `DomainTaskPanel` two-prop diff near line 991
(`register` and `presentationMode`) was **not consumed** by P6.

### H4 visual updates (0a–0d)

- Literacy option, token, tag, sentence, box, and secondary controls use
  register-sized bordered tile styling on web and native; the primary Check
  action retains its kit button styling. Selected and tried states preserve a
  text/state cue, opacity for tried work, and visible keyboard focus.
- Compose sequence trays, Organizer slots, Soundbox boxes, Listen match targets,
  and Trace ordering expose labeled, target-sized dashed drop areas and an
  empty-state message.
- The gallery renders one literacy answer-rule line from the fixture scene's
  server-side answer kind. Localized `sequence`, `assignments`, `choice`, and
  `none` rules replace the generic review message; literacy cards no longer
  repeat the answer-rule label as state text.
- P6 coverage IDs use `P-LIT-<KIND>[-<MODE>]`, including `P-LIT-COMPOSE-WL`.

### Slower Listen playback

Web uses the Stage speech callback sequentially when it returns a Promise;
without a completion signal it speaks one word at a time with a
`300ms + 60ms × character count` gap. Cancellation clears timers on a new
playback, choice selection, and unmount. The current web callback has no
`onEnd` argument. Native reuses `speakStageText` and sets its supported speech
rate, so no word-gap timer is needed there.
