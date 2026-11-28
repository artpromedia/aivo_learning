# F. Scrap pad, turn-in and feedback (red team lane F)

Repository at a663d9f0e (release/completeness b46ee2a07 plus two docs-only commits). No repository files were changed. Nothing was run; this is a static read of code, infra values and message catalogs. No screenshots.

Builds on README sections 2, 4, 6.1 and evidence D (homework) and C (lesson hosts). Taken as given: `AIVO_LESSON_SCRIPT_MODE: authored_only`, generation off, no `aivo-vision` in production, `AIVO_MASTERY_MODEL_ENABLED` off.

## Bottom line

The platform has two scratch pads, and they do not meet.

1. **The pad a learner actually sees in a lesson** (the support tray "Scratchpad" button on web and mobile) is a local doodle sheet. It is saved only on the device, never sent anywhere, and the screen says "never graded". It cannot be turned in.
2. **A durable scratch pad system** (`packages/scratch-pad`, learning-svc `/api/learning/scratch-pad/*`, the `ScratchPadCanvas` web component, the `scratch_pad_*` tables, a signed attempt receipt, and a lesson-shell answer field `scratchPad` that scores a confirmed reading against the step) is largely built on the server. No lesson host mounts it as the step's answer. No client calls its recognize or confirm routes. No client sends its receipt on a lesson answer. In production, its submit would also fail on the artifact write, because there is no storage bucket configured and the pod filesystem is read-only.

Nothing reads handwriting. The only recognizer, math-recognizer-svc, is a rule-based parser that says in its own code that it "cannot read ink". learning-svc also reads the wrong environment variable name for it, so it never reaches it in the cluster.

So the requirement fails at step one (turn in) and again at every later step (read, judge, feed back, write evidence, adapt). A learner today can scribble working beside a lesson step, then has to answer the step another way (tap or type). Their working is never seen by the system, a teacher or a parent.

## Journey walkthrough (production today)

1. **Lesson teaches, learner opens the pad.** Lesson shell on web, `LEARNER_STAGE_V1` off in production (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:248`), so the shell mounts `ScratchpadOverlay` (`apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:1881-1887`). It is a modal over the step with `CanvasInk`: two pen colours, eraser, answer-box tool, undo, keyboard cursor, switch-scan targets. There are no templates (grid, lined, number line), no pressure and no palm rejection. The footer says "Saves on this device · never graded" (`apps/web/messages/en.json:8018`). The strokes go to `localStorage` only (`ScratchpadOverlay.tsx:47`). On mobile, `TutorStage.tsx:1555-1561` mounts `HomeworkScratchpadSheet`, which is on-device only and never graded. With the stage flag on (staging), web and mobile mount `StageScratchpad` / `StageScratchpadNative`, which are memory only: "Scratch work is separate from your submitted answer." and "Work stays on this device while this problem is open." (`StageScratchpad.tsx:30,40`).
2. **Learner works the problem.** This works as a doodle surface. Closing the pad leaves the step unchanged.
3. **Learner wants to turn in the work.** There is no button for it. The step's own answer surface (MCQ, order, typed, evidence form) is the only way to answer. The `constructed-response/v1` evidence form takes typed fields only: `number`, `text`, `table`, `ordering`, `interval` (`packages/lesson-shell/src/constructed-response.ts:45`). The `ink` step kind is Muse's art canvas: "unscored, free-draw ... Nothing in this room gets a grade" (`apps/web/src/components/learner/stage/InkPanel.tsx:4-6`).
4. **System reads, judges and gives feedback.** Not reached.
5. **Evidence moves mastery, misconceptions or level, and the next lesson adapts.** Not reached from ink. Even the typed path moves no BKT/EWMA in production, because the mastery model flag is off.
6. **Teacher or parent looks at the work.** `/parent/learners/[id]/work` and `/teacher/students/[id]/work` list durable scratch pad sessions (`ScratchPadWorkReview.tsx`). Lesson scratch work never creates one, so these pages stay empty for lesson work.

Other hosts:
- **K stage**: `draw` items count strokes only, `onStrokes={(strokes) => onStrokesChange(strokes.length)}` (`apps/web/src/components/learner/kindergarten/KStageClient.tsx:333`). The K answer contract treats ink as unscored and never evidence (`services/tutor-svc/src/routes/kLessons.ts:29-36`).
- **Studio**: the `sketch` action keeps token placements and a typed description. The stroke count "is never evidence" (`packages/lesson-shell/src/studio-response.ts:22-27`).
- **Homework**: tutor-svc has `PUT /api/tutors/homework/session/:id/ink` (homework-ink/1, "Homework ink has no recognition step", `services/tutor-svc/src/lib/homework-ink.ts:33-35`), and the BFF allows it. Neither web nor mobile calls it. Both overlays say device-only (`HomeworkScratchpadOverlay.tsx:142`, `apps/mobile/src/components/homeworkJourney.tsx:607`).
- **Durable pad**: reachable only from the unlinked `/learner/surfaces` practice page (`ScratchPadPractice`), and from an agent `present_surface` of type scratchpad inside the lesson shell (`DomainSurfaceSlot`). That second path is model-chosen and is bound to a fake step id `agent-surface` (`DomainSurfaceSlot.tsx:81`).

## Verdict table

| Requirement element | Today in production | Built but not wired | Key evidence |
|---|---|---|---|
| Working area inside every lesson, every subject | Yes, but scratch only (local) | n/a | `LessonShellClient.tsx:1881`, `en.json:8018` |
| Stylus/finger: pressure, palm rejection, eraser, undo | Lesson pad: eraser and undo only | Full in `ScratchPadCanvas` (pressure, tilt, coalesced events, palm rejection, undo/redo) | `ScratchPadCanvas.tsx:191-253` |
| Templates (grid, lines, number line, graph) | No (lesson pad) | Yes in `ScratchPadCanvas` (`TemplateBackground`) | `ScratchPadCanvas.tsx:790-905` |
| Zoom | No | No | no zoom code in any canvas |
| Typed / keyboard / switch / AAC alternative | Lesson pad: keyboard cursor and switch scan; step answers have AAC | `ScratchPadCanvas` typed block | `CanvasInk.tsx:289-326`, `ScratchPadCanvas.tsx:580` |
| Turn in work as the answer | No | Server: `scratchPad` receipt on lesson answer, `learner-work/v1` ink artifact ref | `packages/lesson-shell/src/types.ts:1546-1551,1608`; `learning-svc/src/routes/lesson-shell.ts:6975` |
| Store work (tenant-scoped, private) | n/a | Tables plus object store; production storage not configured | `scratch-pad-storage.ts:19,26`; `values.yaml:57` |
| Read handwriting | No | math-recognizer-svc cannot read ink; no OCR model | `rule-based-recognizer.ts:166` |
| Learner confirms reading | No | Server `/confirm` with recourse modes; no client calls it | `routes/scratch-pad.ts:882`; `lib/api/index.ts:6841` |
| Judge against step objective | No | Server-held answer key check on a confirmed reading | `scratch-pad-policy.ts:169-180`; `lesson-shell.ts:6994-7010` |
| Learner feedback | No | Adult/tutor feedback route; tutor surface feedback | `routes/scratch-pad.ts:1181` |
| Mastery / misconception / level write-back | No (and mastery model off) | Via lesson answer pipeline; side route never fires (policy never "scored") | `recognition.ts:84`; `mode-registry.ts` all `assistive`/`none` |
| Supported vs independent | n/a | Lesson `workReceipt` distinguishes; scratch-pad mastery emit does not | `scratch-pad-mastery.ts:35-46` |
| Planner reads it next lesson | No | No reader of scratch pad evidence in recommendation-svc or brain | grep: no hits outside a surface-preference rule |
| Adults see work and judgement | Pages exist; empty for lesson work; preview from the wrong store | n/a | `ScratchPadWorkReview.tsx:25-26` |

## Findings

### INK-01 (P0) The in-lesson pad is scratch only; nothing can be turned in
- Evidence: `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx:7` "persist on THIS device per session (localStorage) and are never graded"; `:47` `window.localStorage.setItem(storageKey(sessionId), ...)`; `apps/web/messages/en.json:8018` "Saves on this device · never graded"; `apps/web/src/components/learner/stage/StageScratchpad.tsx:30` `t("separate")` = "Scratch work is separate from your submitted answer."; mobile `apps/mobile/src/screens/TutorStage.tsx:1552-1561` "On-device only, never graded, never synced."
- Learner impact: A child who works a long division or labels a diagram on the pad has to retype or re-pick the answer. The working is lost when they change device. Nobody sees how they got there.
- Fix: Give the lesson pad a "Use this as my answer" action on steps that allow it. It should open a durable learning-svc scratch pad session bound to `(lessonSessionId, step.id)`, autosave, submit, recognise, show the reading for confirmation, then send the answer with `scratchPad: { scratchPadSessionId, recognitionId, artifactRevision, receiptDigest }` (or a `learner-work/v1` `artifact` part of kind `ink`). Keep "scratch only" as the default for steps that do not allow ink answers.
- Lane: Codex (web/mobile hosts). Antigravity adds a per-step `inkAnswer` policy to the lesson schema (INK-06).

### INK-02 (P0) No client sends the scratch pad receipt or an ink artifact on a lesson answer, so the server path is dead code
- Evidence: the server accepts `scratchPad: scratchPadAnswerSchema.optional()` (`packages/lesson-shell/src/types.ts:1608`), verifies it (`services/learning-svc/src/routes/lesson-shell.ts:6975` `if (body.scratchPad) { scratchPadVerified = await verifyScratchPadReceiptInDb(...)`) and scores the resolved answer (`:6994-7010`). It also authorises ink refs in learner-work (`services/learning-svc/src/services/learner-work.ts:249-290`). A repo-wide search of `apps/web/src` and `apps/mobile/src` finds no `scratchPad:` answer field, no `receiptDigest` send, and no `kind: "artifact"` part. `recognizeScratchPad` and `confirmScratchPadRecognition` (`apps/web/src/lib/api/index.ts:6836,6841`) have no callers.
- Learner impact: Even a perfectly typed reading of ink cannot count as an answer.
- Fix: Wire INK-01. Add an e2e that goes from draw to submit to confirm to lesson answer and asserts a `scratchPadEvidence` block on the verdict and a mastery event (staging with the mastery flag on).
- Lane: Codex (client), Claude Code (e2e).

### INK-03 (P0) Production artifact storage is not configured; submit writes to a read-only filesystem
- Evidence: `services/learning-svc/src/lib/scratch-pad-storage.ts:19` `const S3_BUCKET = process.env.SCRATCH_PAD_S3_BUCKET || "";` and `:26` `LOCAL_DIR = ... ".data/scratch-pad"`; the local write at `:124-127`. `SCRATCH_PAD_S3_*` appears nowhere under `infra/` (not in `values-production.yaml`, `values-production-learning-svc.yaml` or the k8s base). The chart sets `readOnlyRootFilesystem: true` (`infra/helm/aivo-service/values.yaml:57`) and mounts only `/tmp` and `/home/nodejs/.cache` (`:262-273`). `values-production.yaml:274-277` records the same failure for syllabus storage: "/data/syllabi in the image (WORKDIR /app), which the chart's readOnlyRootFilesystem refuses (EROFS)". `/submit` calls `putScratchPadObject` before any DB write (`routes/scratch-pad.ts:560-561`), so it throws. The web client then shows "We couldn't save your work yet" on every retry. tutor-svc homework ink and K photos use the same `SCRATCH_PAD_S3_*` variables (`services/tutor-svc/src/lib/k-artifact-storage.ts:69-81`), so they are hit the same way.
- Learner impact: Any durable turn-in (practice page, agent surface, future lesson wiring) fails in production. K photo capture likely fails too.
- Fix: Add `SCRATCH_PAD_S3_BUCKET/ENDPOINT/REGION/FORCE_PATH_STYLE` to `values-production.yaml` and `values-staging.yaml` (MinIO, private, SSE-KMS like the evidence buckets). Add boot-env `s3-bucket` validation in learning-svc and tutor-svc that refuses an empty bucket in production. Add a deploy smoke that does a put/get round trip. Turn the 500 into a typed `artifact_store_unavailable` error.
- Lane: Claude Code (infra, boot-env, tutor-svc). Devin (learning-svc boot-env and typed error).

### INK-04 (P0) Nothing can read handwriting; the only recognizer cannot read ink and is not reachable
- Evidence: `services/math-recognizer-svc/src/services/rule-based-recognizer.ts:166` "This provider extracts stroke features only — it cannot read ink."; descriptor `strokes: "degraded", image: "unavailable"` (`:52-58`); the only registered provider is rule-based (`provider-registry.ts:18-20`). learning-svc reads `process.env.MATH_RECOGNIZER_URL ?? "http://localhost:3062"` (`services/learning-svc/src/services/scratch-pad-recognizer.ts:21,26`), but the cluster ConfigMap defines `MATH_RECOGNIZER_SVC_URL: "http://math-recognizer-svc:3000"` (`infra/k8s/web/base/svc-urls-configmap.yaml:41`), and tutor-svc reads that name (`services/tutor-svc/src/routes/homework.ts:232`). So learning-svc calls localhost and gets a network error, `providerUnavailable` (`scratch-pad-recognizer.ts:139-151`). Letters, words, sentences, labels and shapes drawn as ink get `confidence: 0.35` and `"ink_requires_confirmation"` from `packages/scratch-pad/src/local-recognition.ts:58-68`. The ai-svc vision route is homework OCR only and is off (HW-01). The stage `InkAssessor` is a stub that returns `confidence: 0` (`packages/stage-engine/src/ink.ts:39-43`; `packages/stage-runtime/src/learner/ink.ts:93-96`).
- Learner impact: A handwritten "12" is never read as 12. The best the system can do is ask the child to type what they wrote, which defeats the purpose for young or motor-diverse writers.
- Fix: (a) Rename to one variable (`MATH_RECOGNIZER_SVC_URL`) in learning-svc, with a boot-env `url` check. (b) Decide the recognizer: an on-device stroke recognizer (platform handwriting APIs) or an owned stroke-to-LaTeX/text model behind math-recognizer-svc's provider seam, evaluated on a K-12 handwriting set before binding. (c) Until then, the turn-in UI must lead with "Tell us what you wrote" (typed or AAC) and route to a teacher review queue for drawings and diagrams.
- Lane: Claude Code (math-recognizer-svc provider, ai-svc model, env). Antigravity (ml/evals handwriting fixtures).

### INK-05 (P1) Every scratch pad mode defaults to `assistive`, which can never score or write mastery
- Evidence: `packages/scratch-pad/src/recognition.ts:84` `usableForScoring: policy === "scored"`. In `packages/scratch-pad/src/mode-registry.ts`, every `defaultRecognitionPolicy` is `"assistive"` or `"none"` (lines 98-345). No caller in the repo creates a session with `recognitionPolicy: "scored"`. The side mastery emit only fires when `session.recognitionPolicy === "scored"` (`routes/scratch-pad.ts:1088-1100`) and never for lesson-bound sessions (`:843-858`).
- Learner impact: Even confirmed work on the practice pad never counts.
- Fix: Keep `assistive` for free practice. For lesson-bound turn-in, take policy from the step (INK-06) and score only through the lesson answer (INK-02). Delete the side `emitScratchPadMasteryObservation` route, or give it a supported flag (INK-10).
- Lane: Antigravity (registry policy), Devin (learning-svc).

### INK-06 (P1) The lesson schema has no way to say "this step accepts drawn or handwritten work"
- Evidence: `STEP_KINDS` has `ink` only as an unscored art canvas (`packages/lesson-shell/src/types.ts:115-116`; `InkPanel.tsx:4-6`). Evidence form field kinds are typed only (`constructed-response.ts:45`). The scratch pad binding guesses the step from `beatId` or the active step index (`services/learning-svc/src/services/scratch-pad-policy.ts:169-173`).
- Learner impact: Authors cannot ask for "show your working", "label the diagram" or "trace the letter" as a judged answer in any subject.
- Fix: Add an optional `workCapture` block on steps: allowed modes (ink, typed, AAC), scratch pad mode and template, `scoringConstruct` (`academic_equivalent` vs `handwriting_strokes_required`), a recognition policy, and review routing (auto, learner confirm, teacher review). Validate it in the schema `superRefine`. Seed one item per subject in content packs.
- Lane: Antigravity (schema, content-pack, item-bank).

### INK-07 (P1) The durable web pad shows stroke counts as "Aivo's reading", has no typed correction, and "Send it as it is" bypasses confirmation
- Evidence: the prompt is `td02("notSure", { description })` (`ScratchPadSurface.tsx:417`) with `description = result.data.description ?? describeSnapshot(snapshot)` (`:251`). `describeSnapshot` returns "Scratch pad with 3 strokes." (`packages/scratch-pad/src/stroke-model.ts:179-195`), and the copy is "We're not sure we read your work right. Aivo's reading: {description}" (`en.json` `redteamD02.scratchPad.notSure`). "Yes, that's it" and "Send it as it is" (`:445-460`) go straight to `onCapture` without calling `/confirm`, so the server's `correct_text`, `typed_fallback` and `switch_fallback` recourse (`routes/scratch-pad.ts:127-133`) is never offered. "Let me fix it" opens a new session (`:186`) and leaves the old submitted one behind, which duplicates entries in the adult history.
- Learner impact: The child is asked to confirm "3 strokes" as their answer. There is no box to type what they meant. Retries clutter what the teacher sees.
- Fix: Show `interpretedValue` (or "We couldn't read it") with an editable field that calls `/confirm` with `correct_text` or `typed_fallback`. Keep "rewrite" in the same session (`rewrite_ink` reopens it). Add a switch-scan and AAC path for the confirmation.
- Lane: Codex.

### INK-08 (P1) Process scoring marks any three scribbles "Correct — nice work!" and mints a correct receipt
- Evidence: `packages/scoring/src/index.ts:287-295` `const engaged = ink > 0 || geom > 0; ... return { correct: true, score }`. Every `draw` activity is served as `scoring: { mode: "process" }` (`services/tutor-svc/src/lib/tutorSurfaceResponseNormalizer.ts:355-358`), including summatives tied to a skill, for example `nova-k-summ-03`, `skillId: "ccss-math.K.G.B.6"`, `phase: "summative"` (`services/tutor-svc/src/content-packs/nova.pack.ts:755-760`). The receipt then becomes `origin: "deterministic_scorer", isCorrect: receipt.correct === true` in the plan outcome (`services/tutor-svc/src/lib/receipt-observation.ts:280-286`). This is latent in production: no client calls `surface-beats` and `TutorStageClient` is not imported anywhere.
- Learner impact: If this path is wired, a child gets praised and credited for a summative they did not do. That is false mastery.
- Fix: Process mode should return `correct: null` with verdict `participation` and never mint a correctness receipt. Score summative `draw` items by rubric through teacher review.
- Lane: Claude Code (tutor-svc), Antigravity (`@aivo/scoring` if treated as a package contract).

### INK-09 (P1) Adult review shows the preview from the web BFF store, not learning-svc; there is no adult confirm or judgement view
- Evidence: `apps/web/src/components/shared/ScratchPadWorkReview.tsx:25-26` `previewUrl = (sessionId) => "/api/learn/scratch-pad/sessions/.../preview"`. That route reads the web app's own `scratch_pad_*` tables through `getDb()` (`apps/web/src/app/api/learn/scratch-pad/sessions/[sessionId]/preview/route.ts`; `server/services/scratch-pad/service.ts:900-923`), while history and sessions come from learning-svc (`lib/api/index.ts:6814-6850`). The review shows a confidence band and "needs review" but has no control to confirm or correct a reading (the server allows adults to confirm at `routes/scratch-pad.ts:1062-1072`), and no link to the lesson step or verdict.
- Learner impact: A parent or teacher may see a broken image. They cannot see what was asked, how the work was judged, or fix a misread answer.
- Fix: Point the preview at the learning-svc `/preview` through the BFF. Add an adult "confirm or correct reading" action and the step prompt, verdict and support state beside each artifact.
- Lane: Codex (web), Devin (any learning-svc join to the lesson verdict).

### INK-10 (P1) Supported and independent work are not separated on the scratch pad side
- Evidence: the session stores `supportLevel` (default `"moderate"`, `routes/scratch-pad.ts:262-266`), but `emitScratchPadMasteryObservation` sends no `supported` or `support_level` (`services/learning-svc/src/lib/scratch-pad-mastery.ts:35-46`), while mastery-svc's `ObserveRequest` has `supported: bool = False` (`services/mastery-svc/src/mastery_svc/models/schemas.py:18-21`). The lesson G7 path does carry a `workReceipt`.
- Learner impact: Traced or heavily guided work could count as independent mastery.
- Fix: Remove the side emit, or pass `supported: supportLevel !== "independent"` and the support level. Route all ink evidence through the lesson answer path.
- Lane: Devin.

### INK-11 (P1) Mobile canvases have no stylus distinction or palm rejection; the lesson web pad has no templates or pressure
- Evidence: `apps/mobile/src/components/ScratchPadCanvasNative.tsx:76` `pointerType: "touch"` for every point (force is read at `:75`). There is no palm rejection, and the doc comment says pencils "report as touches". `StageScratchpadNative` shows `t("fingerOnly")`. `packages/learner-ui/src/CanvasInk.tsx` (the lesson pad) has pen, eraser, answer box and undo, but no template backgrounds, no pressure, no pointer capture (it ends strokes `onPointerLeave`, `:447`) and no zoom. No canvas anywhere has zoom or pan.
- Learner impact: An iPad learner resting a hand while writing gets stray marks. Working on grid or lined paper, or a number line, is not available in the lesson.
- Fix: Use `ScratchPadCanvas` (or its template layer) in the lesson pad. On mobile, use react-native-gesture-handler pointer type or Skia with stylus detection plus palm rejection. Add pinch zoom with a minimum target size.
- Lane: Codex.

### INK-12 (P2) Scratch pad data lifecycle, RLS and rate limiting
- Evidence: `packages/db/src/learner-lifecycle-inventory.ts:1115-1125` lists `scratch_pad_sessions` and `scratch_pad_review_events` as `"review_required"`. Pages, strokes, artifacts and recognition rows are keyed by session only and are not listed, and object-store keys are not covered by any deletion owner. `packages/db/drizzle/0152_scratch_pad.sql` enables no RLS (tenant enforcement is app-only, `requireScratchPadAccess`). The autosave limiter is an in-memory per-pod `Map` (`routes/scratch-pad.ts:95`). Stored artifacts carry the child's handwriting, which can include their name.
- Learner impact: Children's handwriting can outlive a deletion request. Tenant isolation depends on one code path.
- Fix: Add an erase subscriber for all `scratch_pad_*` tables and the `scratch-pad/<tenant>/<learner>/` prefix, set a retention window, enable RLS on `tenant_id` like the `web_*` tables, and move the limiter to Redis or the DB.
- Lane: Devin (migrations, erase), Claude Code (bucket lifecycle policy).

### INK-13 (P2) math-recognizer-svc deployment shape disagrees with itself
- Evidence: `infra/k8s/base/enterprise/math-recognizer-svc.yaml:19,23-24` port 3062, probes `/healthz`; `ci/components.json:329-344` port 3000, health `/health`, deploy `helm`, with no `values-production-math-recognizer-svc.yaml`.
- Learner impact: None today. It will matter when a real provider is bound.
- Fix: Pick one (helm, :3000), delete the stale kustomize manifest or align it, and add a capability probe to the readiness dashboard.
- Lane: Claude Code.

### INK-14 (P2) The durable practice pad is unreachable from navigation
- Evidence: `apps/web/src/app/learner/(app)/surfaces/page.tsx` exists, and no link to `/learner/surfaces` appears in `apps/web/src`.
- Learner impact: The best canvas in the product (templates, tracing guides with fading, typed alternative) is hidden.
- Fix: Either reuse it inside lessons (INK-01, INK-11) or link it from the learner home as practice. Do not do both without one shared session model.
- Lane: Codex.

## Ownership note for packages/scratch-pad

I recommend **Antigravity**. The package is pure TypeScript domain contracts with no React: mode and template registries, the recognition policy, receipt shape, autosave payload and local recognizer. learning-svc and tutor-svc import it as server authority, and changes to it are schema decisions (which modes may score, what counts as equivalent). The React canvases that render it (`apps/web/.../scratch-pad/*`, `ScratchPadCanvasNative`, `CanvasInk` in learner-ui) stay with Codex.

## Flags and deployments (question 7)

| Switch | Production | Effect on this journey |
|---|---|---|
| `AIVO_FEATURE_LEARNER_STAGE_V1` | `"false"` (`feature-flags-configmap.yaml:248`) | Lesson pad is `ScratchpadOverlay` (localStorage); staging with it on gets `StageScratchpad` (memory only). Neither turns in. |
| `AIVO_FEATURE_TUTOR_AGENTIC_MODE` | `"true"` (`:84`) | Agent may `present_surface` a scratchpad; the binding is not to a real step and no receipt is minted. |
| `SCRATCH_PAD_S3_*` | absent | Durable submit fails (INK-03). |
| `MATH_RECOGNIZER_URL` (learning-svc) | absent; ConfigMap has `MATH_RECOGNIZER_SVC_URL` | Recognizer never reached (INK-04). |
| `MATH_RECOGNIZER_PROVIDER` | unset, so `rule-based` | Cannot read ink. |
| `aivo-vision` | not served (HW-01) | No image or handwriting OCR. |
| `AIVO_MASTERY_MODEL_ENABLED` | off | Even a wired turn-in would not move BKT/EWMA in production. |

There is no dedicated scratch pad or ink-answer feature flag.

## Answers to the brief's questions, in short

1. **Pointer and stylus.** The rich support is in `ScratchPadCanvas` (web) only: pressure, tilt, coalesced events, palm rejection, eraser, undo/redo, 15+ templates, typed alternative and tap-to-place labels. The lesson pad (`CanvasInk`) has eraser, undo, keyboard cursor and switch scan only. Mobile has force but no stylus type or palm rejection. No canvas has zoom.
2. **Where the pad appears.** Every lesson step on web and mobile, through the support tray, for every subject. It is a side tool only. The only ink "answer" steps are Muse art (unscored) and K draw (stroke count, unscored).
3. **Turn-in.** No client path in lessons. The durable `/submit` exists (idempotent on status, revisioned artifact, tenant/learner-keyed private object key, tenant column, no RLS, lifecycle undecided). It fails in production on storage.
4. **Reading.** No handwriting reader is deployed. Typed text is matched exactly. The learner-confirm flow is server-only.
5. **Feedback loop.** Broken at turn-in. The server lesson path would score a confirmed reading against the step key and attach `scratchPadEvidence`. The planner has no scratch pad reader.
6. **Adults.** The review pages exist but show no lesson work, preview from the wrong store, and show no judgement.
7. **Flags.** See the table above.

## Could not verify

- Whether the `aivo-common-env` Secret (Vault) injects `SCRATCH_PAD_S3_*` or `MATH_RECOGNIZER_URL` at runtime. Neither appears in any ExternalSecret mapping in `infra/`, but the secret's contents are not in the repo.
- Whether web `DATABASE_URL` points at the same Postgres as learning-svc. If it does, the web BFF preview may find learning-svc rows but read a `preview_svg` column that learning-svc never writes. If it does not, it returns 404. Either way the image is wrong or missing (INK-09).
- Whether the tutor agent model in production ever emits `present_surface` with a scratchpad type. This needs live agent traces.
- Real-device behaviour of palm rejection and Apple Pencil on the web canvas. No device run was done.
- That the EROFS failure surfaces as HTTP 500 rather than being caught upstream. This was read from code, not observed.
