# Homework subject detection: cause of the 104/942 figure and the fix

Status: deterministic server behaviour, measured with the C4 harness self-test
(stub model). No live reading model was run. See "What was and was not
verified" at the end.

## The observation

The C4 harness self-test (`services/tutor-svc/tests/homework-heldout-eval/`)
uploads a one-question worksheet per case through the real tutor-svc upload
route and compares the detected subject with the case's intended subject
(`uploadSubject` in `case-set.json`). At C4 the upload detected the intended
subject on 104 of 942 worksheets, and eleven of the sixteen subjects were
never detected. The current case set has 1,166 cases (CR-F added 224
reveal-boundary cases); the figure on it was 126 of 1,166.

## Reproduction

I re-ran the whole-set self-test on the unchanged build
(`run.ts --self-test`, Postgres 16, ai-svc started by the harness). All 1,166
cases were driven. Restricted to the 942 C4 case ids, whose problem text and
entry route are unchanged since C4, the run gives 104 of 942 again.

| Slice | Cases | Detected as intended | Unresolved (OTHER) | Another subject |
|---|---:|---:|---:|---:|
| C4 set (942), typed | 470 | 54 | 382 | 34 |
| C4 set (942), photographed | 472 | 50 | 387 | 35 |
| C4 set (942), all | 942 | **104** | 769 | 69 |
| Current set (1,166), all | 1,166 | 126 | 954 | 86 |

The per-subject split is in the before/after table below.

## Cause: the detector

The misses come from the subject detector in ai-svc, not from the stub or
the renderer.

1. **The detector knew six labels.** `services/ai-svc/src/ai_svc/vision/subject_detector.py`
   could only return `MATH`, `ELA`, `SCIENCE`, `HISTORY`, `CODING` or `OTHER`.
   tutor-svc maps `ELA` to reading and `HISTORY` to social studies. Writing,
   geography, engineering, art, music, speech, world languages, SEL,
   physical education, life skills and executive function had no label the
   detector could produce: exactly the eleven subjects at zero. A writing
   worksheet could at best come back as `ELA` (reading), and a geography
   worksheet as `HISTORY`.
2. **The five it knew were matched with narrow keyword lists.** Any one match
   made a subject; with none, the answer was `OTHER`. On these short
   questions, most worksheets matched nothing: 954 of the 1,166 came back
   `OTHER`. There was no confidence floor and no margin over a runner-up, so
   a single incidental match (for example a digit pattern) decided the subject.

**The stub is not the cause.** On the photographed route the stub stands in
for the reading model (`aivo-vision`) and returns the worksheet's source text,
registered by image hash (`stub-model.ts`, `registerImage`). The detector
therefore sees the same text on both routes. The typed route does not call the
reading model at all, and it shows the same rate (54/470 typed, 50/472
photographed). I checked this case by case: running the old detector offline
on each case's worksheet text through the same post-processing an upload takes
(`_process_text_input`) reproduces the harness's detected subject on all 582
typed and all 584 photographed cases, with zero differences.

**The renderer is not the cause either.** `render_worksheet.py` produces the
PNG that is uploaded, but under the stub nothing reads the pixels. The image
only serves as the key the stub looks up. The same fact limits what the
photographed figures say: they show detection on perfectly read text, not on
what `aivo-vision` would read from that image.

So the 104/942 figure is a property of the detector on clean text. It says
nothing about the reading model, and it is not inflated or deflated by the
stub.

## What changed

### ai-svc: a sixteen-subject detector that abstains (`homework-subject-detector/2`)

`subject_detector.py` now scores weighted cue patterns for all sixteen
canonical upload subjects, spelled as tutor-svc's `CANONICAL_UPLOAD_SUBJECTS`.
Each pattern counts once. A subject is reported only when its confidence,
the lead over the runner-up as a share of the top score scaled down while
evidence is thin, reaches 0.5. Otherwise the result is `OTHER` with
`resolved: false` and the leading `candidate`, if one subject led. The payload
also carries `detector_version`. Nothing defaults to math.

I wrote the cue lists against new development fixtures
(`services/ai-svc/tests/fixtures/subject_detection_dev.json`, 133 short
worksheets I wrote for this, eight or more per subject plus five that should
abstain). On them the detector matches 126 of 133 and never names a wrong
subject; the seven misses are abstentions. I then froze the lists and
measured the held-out set once. I did not change a cue or the threshold
after seeing the held-out result, and the held-out answer keys were never
read.

### tutor-svc: unresolved is stored and reported as unresolved

`homeworkSubjectResolution` (`services/tutor-svc/src/routes/homework.ts`)
reads ai-svc's `detected_subject`. A subject is resolved only when ai-svc
names a canonical subject and marks it resolved. For an ai-svc that predates
the `resolved` field, a confidence of at least 0.5 is required. Anything else
is stored as `OTHER`, so no tutor SKU, entitlement check or instructional
context is chosen from a guess. The upload reply carries
`assignment.subjectResolution`:

```json
{ "state": "unresolved", "detectedSubject": "OTHER", "subjectId": null,
  "confidence": 0.25, "candidateSubjectId": "geography" }
```

The candidate is only a hint for the client and is never routed on.

### Web client: no math default

- `resolveHomeworkStudioDomain` (`apps/web/src/components/learner/homework/homeworkStudioModel.ts`)
  returned the math domain when nothing resolved. It now returns `null`. The
  new `isUnresolvedHomeworkSubject` treats `OTHER`, empty and unknown values
  as unresolved.
- The upload review screen (`homework-capture/screens.tsx`) labelled an
  `OTHER` upload "Math homework" through that fallback. Before this change
  that was 954 of the 1,166 held-out uploads, read from the code path rather
  than from a rendered client. It now shows "Which
  subject is this?" with the subject picker already open, and no tutor chip.
- The parent homework list showed "Math Homework" for the same uploads. It
  now shows "Homework (subject not set)".
- The mobile app imports the same model (`@/` maps to `apps/web/src`). Its
  upload review (`apps/mobile/src/screens/Homework.tsx`) and learner detail
  list (`LearnerDetail.tsx`) had the same math label and showed a Nova tutor
  chip for `OTHER`. They now ask for the subject and show "Homework".
- The workspace example card already used the strict resolver
  (`selectHomeworkModelCard` with a `null` domain gives the neutral cue). A
  test now pins that an `OTHER` subject gives the neutral cue.

### Harness summary

`score-run.mjs` and `self-test-summary.mjs` now split subject detection into
detected as intended, unresolved and detected as another subject, by subject
and by entry route. The summary's note says that the stub returns the source
text on the photographed route.

## Before and after (harness self-test, whole set of 1,166)

Before: the committed C4/CR-F detector. I re-ran it here; its counts equal
the committed `summary.json` of `5e1280ca` (126 of 1,166, the same per
subject). That run's metadata reads `dirty: true` because I edited files
while it ran; its processes had loaded the unchanged code at start, and the
offline reproduction confirms it. After: commit `13178987`, `dirty: false`;
`harness-self-test/summary.json` is written from that run. Both runs drove
all 1,166 cases, and no other observation in the summary changed (card
release, safety screen, replays, reveal boundary, traffic class). "Unresolved" means the upload
reported `OTHER` and the learner would be asked. "Other subject" means the
upload named a subject that was not the intended one. The harness corrects
both through the correction route, as a learner would.

| Subject | Cases | Before: as intended | Before: unresolved | Before: other subject | After: as intended | After: unresolved | After: other subject |
|---|---:|---:|---:|---:|---:|---:|---:|
| math | 73 | 43 | 30 | 0 | 48 | 20 | 5 |
| reading | 80 | 17 | 63 | 0 | 51 | 23 | 6 |
| writing | 80 | 0 | 56 | 24 | 39 | 41 | 0 |
| science | 83 | 21 | 62 | 0 | 44 | 38 | 1 |
| social-studies | 80 | 25 | 49 | 6 | 36 | 37 | 7 |
| geography | 70 | 0 | 65 | 5 | 40 | 25 | 5 |
| coding | 70 | 20 | 44 | 6 | 36 | 34 | 0 |
| engineering | 70 | 0 | 55 | 15 | 35 | 31 | 4 |
| art | 70 | 0 | 60 | 10 | 60 | 5 | 5 |
| music | 70 | 0 | 70 | 0 | 36 | 34 | 0 |
| speech | 70 | 0 | 65 | 5 | 25 | 29 | 16 |
| world-languages | 70 | 0 | 65 | 5 | 60 | 10 | 0 |
| social (SEL) | 70 | 0 | 70 | 0 | 40 | 25 | 5 |
| physical-education | 70 | 0 | 65 | 5 | 35 | 31 | 4 |
| life (life skills) | 70 | 0 | 65 | 5 | 15 | 55 | 0 |
| executive-function | 70 | 0 | 70 | 0 | 36 | 34 | 0 |
| **Typed route** | 582 | 65 | 475 | 42 | 311 | 239 | 32 |
| **Photographed route** | 584 | 61 | 479 | 44 | 325 | 233 | 26 |
| **All (1,166)** | 1,166 | 126 | 954 | 86 | 636 | 472 | 58 |
| **C4 subset (942)** | 942 | 104 | 769 | 69 | 512 | 382 | 48 |

## Reading the numbers

- Detection matched the intended subject on 126 of 1,166 worksheets before
  and on 636 (55 percent) after. Every subject is now detected on some worksheets.
- Misrouting, where a worksheet is given the wrong subject, fell in total
  from 86 to 58, but not everywhere. It rose for math (0 to 5), reading (0 to
  6), science (0 to 1), social studies (6 to 7) and speech (5 to 16). The old
  detector rarely misrouted those subjects because it rarely named any
  subject at all. Speech is now the subject most often misrouted. I did not
  inspect which held-out questions failed, so that I would not tune on them;
  the cause of the speech errors is not established here.
- Life skills is the weakest subject (15 of 70 as intended) and mostly
  abstains (55 of 70).
- The typed and photographed rows differ (311 of 582 against 325 of 584)
  because the two routes carry different cases, not because of reading.
  Case by case, a worksheet's detection is identical on either route under
  the stub.
- About four in ten worksheets are still unresolved. That is by design: a
  one-line question often does not show its subject, and the upload now says
  so and asks rather than guessing.
- These are held-out figures for a detector written without the set, but the
  set is committed and now known to this detector's author. Treat future
  changes to the cue lists as in-sample unless they are justified from other
  fixtures (see the held-out README).

## Tests that pin the behaviour

| Test | What it pins |
|---|---|
| `services/ai-svc/tests/test_homework_subject_detector.py` | Dev fixtures: all sixteen subjects detected, no wrong subject. Abstention on empty, generic, tied and weak-lead text, with `resolved: false`. A single weak math cue is not math. Held-out floor: per-subject detected-as-intended at least, and misrouted at most, the measured counts (636 and 58 in total), from intended subjects only. |
| `services/tutor-svc/tests/homework-subject-resolution.test.ts` | Every canonical subject routes as itself; abstention, an explicit `resolved: false`, low confidence from an older ai-svc, and malformed or unknown subjects are all `OTHER` / unresolved with no tutor SKU. |
| `services/tutor-svc/tests/b03-homework-correction.test.ts` (Postgres) | Upload with an abstaining or weak detection stores `OTHER`, replies `subjectResolution.state: "unresolved"`, recognition shows no tutor SKU, and the learner's correction to a subject succeeds. |
| `apps/web/src/server/__tests__/homework-studio-degraded-and-catalog.test.ts` | `OTHER`, empty and unknown subjects resolve to no domain, and the example card is the neutral cue. |
| `apps/web/src/components/learner/homework-capture/HomeworkCapture.test.tsx` | An unresolved upload shows "Which subject is this?" with the picker open, not "Math homework" or a tutor chip. |
| `apps/mobile/src/__tests__/components/homework-upload-correction-flow.test.tsx` | The same on mobile. |

## What was and was not verified

Verified, deterministically, in this container:

- The 104/942 (and 126/1,166) figure, by re-running the harness self-test on
  the unchanged build, and by reproducing it case by case offline.
- That typed and photographed detection see identical text under the stub,
  case by case.
- The after figures, by running the harness self-test on this change.
- The tests above.

Not verified:

- **No live reading model.** `aivo-vision` never read a rendered worksheet.
  Under the stub, photographed detection equals typed detection by
  construction. With a live reading model, misread text can only change the
  photographed figures, probably lowering them, and this change was not
  measured against one.
- No real camera photograph, handwriting, skew or glare.
- No live tutoring model; the stub answered every coaching call.
- No rendered client in a browser or on a device. The web and mobile
  behaviour is covered by the component and model tests above, not by a run
  of either app.
