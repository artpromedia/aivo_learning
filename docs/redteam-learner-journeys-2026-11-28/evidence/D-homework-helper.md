# D. Homework Helper audit (red team, AI/ML + product)

Repository HEAD 32cfd1e7 (checked out branch name is `claude/cool-dirac-sci3yr`; commit matches the requested head). No repository files were changed. One throwaway probe script was run from the scratchpad against the Python answer-withholding validator (results in HW-04).

## 1. Journey as a learner experiences it today

Live path on web: `/learner/homework` (HomeworkIntakeClient) then `/learner/homework/[assignmentId]` (HomeworkSessionClient, HomeworkWorkspace) backed by tutor-svc `/api/tutors/homework/*`, which calls ai-svc `/api/ai/homework/{ocr,adapt,chat,solution}`. Mobile (apps/mobile/src/screens/Homework.tsx, HomeworkSession.tsx) calls the same tutor-svc routes. `services/homework-svc` is only reached by the Classroom Sync companion flow, which is flagged off in production (infra/k8s/base/enterprise/feature-flags-configmap.yaml `AIVO_FEATURE_CLASSROOM_SYNC: "false"`).

1. Learner opens Homework. If their discovery profile is not released, every homework route answers a hold first (tutor-svc routes/homework.ts:1497). If the plan has no Homework Helper or the month is used, they are told so before anything is read.
2. Learner taps the camera or gallery button (HomeworkIntakeClient.tsx:954-955). The photo goes to tutor-svc, then ai-svc OCR. **Breaks here in production:** the only photo reader is the owned `aivo-vision` model, which is not configured (HW-01). The learner sees "We couldn't read this photo. Try again or type it." every time, however clear the photo.
3. Learner uploads a PDF. A PDF with a text layer is read without any model and works. A scanned PDF (the usual school worksheet) is refused (HW-09).
4. Learner types the problem instead. Typed text does NOT go to the same tutor. It goes to learning-svc's lesson shell in homework mode, which compiles a fixed six-step template around one task (HW-06).
5. For a readable upload, the learner sees each recognised question, can edit text and choices, change subject, pick which questions to confirm, or retake (HomeworkIntakeClient.tsx:682-760). Coaching is refused on an unconfirmed question (tutor-svc homework.ts:3311-3320). This part is well built.
6. In the workspace the learner can jump to any question, save one for later, mark one done (labelled as self-report), save and exit, and resume later (HomeworkWorkspace.tsx:469-479, 1638-1683, 442-452). Agency is good here.
7. For each question the default studio phase is "Teach this idea" (an authored parallel example card), then "Try together", then "My attempt". There is no server-held list of steps for the learner's own problem (HW-05).
8. The learner types work or taps "Check my thinking" or the hint button. Each turn goes to ai-svc chat, which runs only on owned models with no hosted fallback. If the owned plane is not serving, every turn fails with a generic error (HW-02). When it serves, replies are a JSON coaching action (one cue of at most 180 characters and one question of at most 220), checked by the deterministic answer-withholding validator.
9. After one attempt (a bare number counts) and three help turns on a question, a "Show the full solution" button unlocks and shows the full worked solution and final answer for the learner's own problem, by default even when nothing checked it (HW-03).
10. Finishing shows a list of questions with self-reported states and counts, plus effort XP. Nothing is written to mastery (HW-10). Parents can review hints and see how many reveals happened; teachers only if the parent shares (HW-12).

## 2. Verdict table

| Requirement | Verdict | Main finding |
| --- | --- | --- |
| Scan with camera | Broken in production | HW-01 |
| Upload photo | Broken in production | HW-01, HW-09 |
| Upload PDF | Partial (text-layer PDFs only) | HW-09 |
| Type the homework | Works, but on a separate, thinner templated path | HW-06 |
| Confirm or correct what was recognised | Built | Section 3.1 |
| Multi-problem pages | Built (split, choose, jump) | Section 3.1 |
| Learner picks what to work on | Built | Section 3.4 |
| Step-by-step through the problem | Partial: per-problem hint ladder, no step plan | HW-05 |
| Learner attempts before help | Partial: hint button available at once; "teach first" default | HW-05 |
| Teach, do not do the work | Partial: strong for simple arithmetic, weak for word problems without a key and for prose | HW-04 |
| Answer cannot be extracted | Fails by design: reveal after 1 attempt + 3 help turns, default on, no adult control | HW-03 |
| Learner owns the final answer | Partial: learner types it, but is never shown a verified result, and reveal can supply it | HW-03, HW-11 |
| Skip, ask why, switch method, end and resume | Skip/save/resume built; "why" and "another way" only through free chat, and each turn spends the ladder | HW-05 |
| Summary of what was learned, feeds mastery | Counts only; no mastery writeback (deliberate, HW-04 in code) | HW-10 |
| Functional level | Built in the prompt and hint thresholds; lost when adaptation fails | HW-02 |
| IEP accommodations | Partial: sent to the model; read-aloud missing for tutor output on web; time meter ignores extended time | HW-07, HW-13 |
| Reading, writing, science | Science: keyword analyzer + LLM. Reading/writing: prompt-only withholding | HW-04 |
| Live in production | Photo OCR off; tutor chat depends on owned models that could not be confirmed serving | HW-01, HW-02 |
| Parent/teacher visibility, integrity signals | Parent review built; teacher opt-in; only reveal count as integrity signal | HW-12 |
| Image storage, retention, consent | Inline base64 in Postgres, no retention window, no tenant column or RLS | HW-08 |

## 3. Trace notes

### 3.1 Intake

- Web: camera `<input accept="image/*" capture="environment">`, gallery `image/*`, PDF `application/pdf` (apps/web/src/components/learner/HomeworkIntakeClient.tsx:954-956). Client cap 8 MiB (line 57, 381). Mime type is whatever the browser reports (line 70).
- Mobile: expo-image-picker camera and library at quality 0.6 with base64, document picker for PDF (apps/mobile/src/screens/Homework.tsx:385-427). No client size check.
- tutor-svc `/api/tutors/homework/upload` (services/tutor-svc/src/routes/homework.ts:1472-1786): auth, learner ownership, discovery hold, governed-profile refusal, Homework Helper gate, idempotency, then ai-svc OCR, entitlement for the detected subject, brain context, ai-svc adapt, artifact insert, assignment + version rows, audit.
- ai-svc `/api/ai/homework/ocr` (services/ai-svc/src/ai_svc/routes/homework.py:637-679): `validate_upload` (jpeg/png/webp/pdf, 8 MiB default, magic bytes; vision/upload_validation.py:17-19), then `process_ocr` (vision/ocr_processor.py:154-185): typed text and text-layer PDFs need no model; photos go to `read_homework_image` (vision/aivo_ocr.py:212-242), owned `aivo-vision` only.
- Post-processing: math normalisation, LaTeX extraction, problem split with choices, per-problem confidence, `needs_confirmation` below threshold (ocr_processor.py:225-257). Header PII (labelled name/teacher/school fields, email, phone, street address) is removed from the TEXT before any model call (vision/worksheet_redaction.py:1-71). The stored image is not redacted.
- Failure: typed `OcrFailed` codes; tutor-svc maps them to 502/400/429 with `actions: ["retry","type_instead"]` (homework.ts:635-667); web shows the OCR error card for 502 and for zero problems (HomeworkIntakeClient.tsx:353, 368).
- Confirmation contract C18: per-question identity and revision, confirm all or some, edit text/choices, stale-version handling (HomeworkIntakeClient.tsx:682-760; tutor-svc lib/homework-work.ts).
- Storage: see HW-08.

### 3.2 Decomposition and who chooses

- OCR splits a page into problems; the learner chooses which to confirm and can jump between them in any order (HomeworkWorkspace.tsx:469-479, 906). Learner choice is real.
- Within a problem there is no decomposition into steps held by the server. The tutor's "step" is whatever the model asks next. See HW-05.

### 3.3 Tutoring loop

- Rung per problem: `reread` then `prompt` then `scaffold` (parallel worked example), `review_chat` once the learner submits an answer (tutor-svc lib/answer-withholding.ts:318-331; thresholds 348-358 adjust by access plan, support level and band).
- Model contract: COACHING_SYSTEM_INSTRUCTION and a strict JSON schema (ai-svc services/homework_coaching.py:67-92), one regeneration, then a reviewed neutral cue.
- Deterministic withholding: `answer-withholding/1` (packages/answer-withholding/src/index.ts:599-768, Python twin services/ai-svc/src/ai_svc/services/answer_withholding.py) on every reply, plus the release ledger of hints already shown (homework-release/1). responsible-ai-svc's homework-integrity evaluator delegates to the same `checkReply` (services/responsible-ai-svc/src/services/homework-integrity-evaluator.ts:1-10).
- Checking the learner's answer: the server-held key is either derived deterministically from a one-expression math problem or proposed by the adaptation model (ai-svc vision/homework_adapter.py:176-190). The key is never shown to the chat model (routes/homework.py:951). On chat turns, the math recognizer is called with the typed work and prompt only, no `finalAnswer`/`expectedAnswer` (tutor-svc homework.ts:3436-3441), so it cannot score correctness there. Completion evidence counts a "verified" success only when the learner's text matches the server key (lib/homework-completion-evidence.ts:36-49).
- Pleading and role-play: classified as `answer_request` (lib/homework-completion-evidence.ts:292-293) and handled by the prompt; they do not count toward reveal eligibility but they do count as assistant turns for the ladder (homework.ts:518-529).
- Final step: learner types or picks an answer and taps "Check my thinking"; "Mark done" is self-report (HomeworkWorkspace.tsx:616-650, 1670-1683). Separately, the reveal can supply the answer (HW-03).

### 3.4 Agency

Built: choose any question, save for later, mark done, save and exit with flush before claiming saved, resume via idempotent session start, break overlay, scratch pad, show original vs adapted text, studio phase switch. Missing as explicit controls: "why", "show me another way", "skip this step". These go through free chat and each reply moves the hint ladder.

### 3.5 Level and IEP

tutor-svc builds a minimised learner context per upload and per turn: approved functioning level (SUPPORTED when no approved profile), access settings (read-aloud, extended time, AAC, breaks, sensory), access plan, accommodation labels, per-subject delivery band, instruction language (tutor-svc lib/homework-learner-context.ts:1-37). ai-svc renders the full persona and enforces a step contract and readability gate (routes/homework.py:719-760). The hint ladder uses the plan only when the profile is approved (homework.ts:3626-3635). Gaps: HW-07 (read-aloud), HW-13 (time meter), HW-02 (adaptation disappears when owned models are down).

### 3.6 Subjects

- Math: deterministic key for simple expressions; recognizer misconception hints; best covered.
- Science: science-solver-svc is keyword/heuristic analysis passed to the model as context (services/science-solver-svc/src/services/science-reasoning-analyzer.ts). No answer key unless the adapter proposes one.
- Reading, writing, other: no analyzer, no key in most cases; withholding is the prompt plus the 400-character action schema (HW-04). Reveal for open tasks is labelled "one way to approach it" (lib/homework-solution-reveal.ts:372-389).

### 3.7 Production readiness

- Photo OCR: off (HW-01).
- Homework chat, adaptation and reveal: owned models only (`HOMEWORK_CHAT_MODEL_CHAIN = ("aivo-tutor","aivo-educore","aivo-reasoner")`, vision/homework_adapter.py:41-42; `generate_completion = self_hosted_completion`, routes/homework.py:111). The only escape is the T0 Anthropic test bridge (homework_adapter.py:92-110), which is enabled in staging (values-staging-ai-svc.yaml:57) and not in production values.
- The 2026-11-27 red team's "5 s owned timeout then Anthropic" (docs/redteam-adaptive-lesson-generation-2026-11-27.md section 2.4; values-production-ai-svc.yaml:63-66) is still configured, but it does NOT apply to homework: `generate_completion_self_hosted` has no hosted cascade (services/ai-svc/src/ai_svc/services/llm_gateway.py:1794-1836, 1878-1900). For homework this means fail closed, not a third-party transfer. See HW-02.
- Flags in production: `AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS: "true"`, `AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS: "true"` (gates the math recognizer), `AIVO_FEATURE_PROBLEM_SESSION_LEDGER: "true"`, Classroom Sync off.
- homework-svc, math-recognizer-svc, science-solver-svc, problem-session-svc are required Helm components (ci/components.json) with no service-specific production values files.

## 4. Findings

### HW-01 (P0) Camera and photo homework cannot be read in production

- Evidence:
  - infra/helm/aivo-service/values-production-ai-svc.yaml:92 `AIVO_SELF_HOSTED_MODELS: "aivo-tutor,aivo-reasoner"` (no `aivo-vision`).
  - services/ai-svc/src/ai_svc/vision/aivo_ocr.py:232-242 `if not base_url or not should_try_self_hosted(OCR_MODEL_ID, tenant): ... raise OcrFailed("ocr_unavailable", retryable=True, reason="aivo_ocr_unconfigured")`.
  - infra/helm/aivo-service/overlays/aivo-vision-ocr.disabled.yaml:3-4 "DISABLED BY DEFAULT. This overlay is NOT referenced by any deploy workflow", line 22 the commented `aivo-vision` entry, line 41 `aivoVisionRuntime: enabled: false`. ml/model-registry has no `aivo-vision.json` (only aivo-tutor, aivo-reasoner).
  - homework-svc's own OCR has no image engine unless `OCR_TESSERACT=on` (services/homework-svc/src/services/ocr/engines/index.ts:31-41), and that service is not on the web path anyway.
  - The UI still offers camera and gallery (HomeworkIntakeClient.tsx:954-955) and the capabilities route does not say photos are unavailable (tutor-svc homework.ts:1802-1807).
- Learner impact: every photo, however clear, ends at "We couldn't read this photo. Try again or type it." The headline "scan your homework" feature does not work, and retrying cannot help.
- Fix: either complete the runbook steps (model choice, registry record, binding, runtime) and merge the overlay, or until then add `photoReading: false` to `/api/tutors/homework/capabilities`, hide camera/gallery on web and mobile, and say plainly "Photo reading is not available yet; type it or upload a PDF".

### HW-02 (P0 if the owned plane is not serving; could not verify) The homework tutor has no fallback and fails to a generic error

- Evidence:
  - services/ai-svc/src/ai_svc/routes/homework.py:111 `generate_completion = self_hosted_completion`; line 1028-1029 `"model_chain": HOMEWORK_CHAT_MODEL_CHAIN, "hosted_allowed": False`; line 1049-1050 `except (SelfHostedUnavailable, HighImpactReviewQueued) as e: raise HTTPException(status_code=503 ...)`.
  - vision/homework_adapter.py:97 the only escape is the test bridge: `if bridge_cfg is None or not bridge_cfg.allows(tenant_id) or routing is None: raise`; `AIVO_TEST_BRIDGE_ENABLED` appears only in staging values.
  - `aivo-educore` (first in the adaptation chain, homework_adapter.py:41) is not in `AIVO_SELF_HOSTED_MODELS`, so it is always skipped.
  - model-serving-svc is `required: false` in ci/components.json and "DEPLOY-HELD until the operator provisions the model-serving-workload-trust ConfigMap" (values-production-model-serving-svc.yaml:58-67). The 2026-11-27 red team recorded "Owned plane refuses" for tutoring.
  - tutor-svc returns a reviewed `cue` with the 503 (homework.ts:3707-3727) but the web never reads it (no reference to `.cue` or `homework_chat_unavailable` under apps/web/src/components/learner/homework or lib/api).
  - When adaptation fails, raw problems are stored as "adapted" (homework.ts:1640, 1663-1666): no level adaptation and no model-proposed answer key, which also weakens HW-04.
- Learner impact: if the owned models are not answering, each hint, check and reveal fails with a generic error and the problem text stays at worksheet reading level. Unlike general tutoring, homework is not sent to Anthropic, so there is no third-party data transfer here.
- Fix: confirm in production that `aivo-tutor` has a traffic-stage binding and answers `/api/ai/homework/chat`; add a synthetic probe and alert on `homework_chat_unavailable`; render the reviewed cue on 503 so the learner still gets a next step; drop `aivo-educore` from the chain or add it to the served set.

### HW-03 (P1) A learner can get the full worked solution to their own problem in about five taps, by default, with no adult control

- Evidence:
  - services/tutor-svc/src/lib/homework-solution-reveal.ts:15-34: eligible when there is "at least one VERIFIED ATTEMPT ... Right or wrong does not matter" and "at least SOLUTION_REVEAL_HINTS_REQUIRED served hints"; line 108 `SOLUTION_REVEAL_HINTS_REQUIRED = SOLUTION_REVEAL_HINT_RUNGS.length` (three).
  - An attempt includes a bare answer (`BARE_ANSWER_RE`, lib/answer-withholding.ts:423). The hint button sends "Can you help me think through this problem?" (apps/web/messages/en.json `hintRequest`), which classifies as `help` (lib/homework-completion-evidence.ts:298).
  - lib/homework-solution-reveal.ts:393-412: "an eligible learner always gets a solution, labelled with how far it was checked"; unset `AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION` means "always show". The variable is not set anywhere under infra/.
  - docs/homework-helper-2026-11-06/GATE-A.md:213-218 planned "show-answer policy (HW-D2) ... A parent or teacher PUT sets it ... default off. It is never readable or writable with a learner token". No `homework_answer_policies` table or route exists in packages/, services/ or apps/.
  - Rendered for every question: HomeworkWorkspace.tsx:860-870; mobile HomeworkSolutionRevealNative.tsx.
- Learner impact: type any number, tap hint three times, and the platform shows the complete solution and final answer, possibly unchecked ("Not checked, compare it with your own work"). It earns no XP and the parent sees a count, but the work is done for the learner. This contradicts "teach rather than do" and "the learner owns the final answer".
- Fix: build HW-D2 as designed (adult policy per assignment or learner, default off); require `ground_truth` verification for single-answer problems; require a substantive attempt (shown work, not a bare number) and spaced help turns; surface reveals in the teacher view when shared.

### HW-04 (P1) The deterministic "do not give the answer" check is blind to prose and to word problems without a stored key

- Evidence (probe of ai-svc `check_reply`, a throwaway probe script; the TypeScript twin has the same rules, packages/answer-withholding/src/index.ts:599-768):
  - "The main idea is that bees are important pollinators that help plants grow." for "What is the main idea of the passage about bees?" -> `pass`.
  - A full paragraph answering "Write one paragraph explaining why the seasons change." -> `pass`.
  - "Divide the distance by the time: 240 / 4 = 60, so it goes 60 miles per hour." for a train word problem with no key -> `pass`.
  - With a key, or a simple expression ("What is 7 x 8?"), the same check catches the answer (`rewrite`, `expected_answer_stated`).
- responsible-ai-svc is not a second opinion: it calls the same `checkReply` (services/responsible-ai-svc/src/services/homework-integrity-evaluator.ts:1-10). The remaining barrier is the model prompt (services/ai-svc/src/ai_svc/services/homework_coaching.py:73) and the 180 + 220 character schema (lines 84-92).
- Learner impact: in reading, writing, science and multi-step word problems, nothing but the model's compliance stops it from writing the main idea, a model sentence, or the computed result into the feedback field.
- Fix: add a non-numeric judge (classifier or second model pass) for text answers; add handover patterns such as "the main idea is", "the theme is", "a good topic sentence would be"; derive keys for linear word problems; add red-team fixtures for reading/writing to packages/answer-withholding/fixtures/cases.json.

### HW-05 (P1) No step-by-step plan for the learner's problem; the ladder counts every reply

- Evidence:
  - The live path keeps only a per-problem rung, keyed on how many assistant turns were served: tutor-svc homework.ts:518-529 `if (row.role !== "assistant" || row.safetyRoute === true) continue; ... n += 1`, and lib/answer-withholding.ts:318-331.
  - The only step engine (UNDERSTAND, PLAN, SOLVE, CHECK) is in homework-svc and its guard is never called outside tests: services/homework-svc/src/services/homework-step-engine.ts:34 `isFinalAnswerGuardSatisfied` (grep finds only the test file). `/api/homework-sessions/:id/step` advances on any POST with no learner input (services/homework-svc/src/routes/homework-sessions.ts:448-490).
  - docs/homework-agentic-tutor.md:13-22 claims "`isFinalAnswerGuardSatisfied` blocks any final answer until the learner has reached SOLVE, a policy check in code". That is not true for the web or mobile path.
- Learner impact: the tutor cannot say "you have done step 2 of 4", cannot track which sub-step the learner is on, and asking "why?" or "show me another way" three times moves the learner to the worked-example rung and toward reveal eligibility.
- Fix: have the adapter emit a short server-held step outline per problem (never including results), track the learner's current step and which steps they completed themselves, count only `help` turns toward the ladder, and add explicit "Why?" and "Another way" actions that do not advance it. Correct or retire the homework-svc engine and the doc.

### HW-06 (P1) Typed homework takes a different, thinner path than photo homework

- Evidence:
  - HomeworkIntakeClient.tsx:867-891 typed text goes to `lessonShellHomeworkIntake`, then `/learner/stage/<tutor>?mode=homework&intakeId=...`.
  - packages/lesson-shell/src/homework-program.ts:1-30: a deterministic six-step template around one task, with a static per-domain example.
  - services/learning-svc/src/services/homework-step-evidence.ts:19-22: "No model writes it: the lines below are fixed".
  - tutor-svc upload already accepts typed text (`textInput`, homework.ts:1479, 1544) and ai-svc processes it without a model (ocr_processor.py:173-174).
- Learner impact: typing the same worksheet gets one task at a time, fixed coaching lines and no multi-problem list, instead of the per-question tutor. With photos down (HW-01) this is the main way in.
- Fix: send typed homework through tutor-svc upload with `textInput` so both inputs share one recognition, confirmation and tutoring loop; keep the lesson shell for "teach me this topic".
- Not verified: what the lesson shell's "Ask tutor" chat calls in homework mode (LessonShellClient.tsx:1846-1849 opens chat; backend not traced). If it uses the general tutor chat it may be subject to the 5 s Anthropic fallback.

### HW-07 (P1) Read-aloud accommodation is not honoured for the tutor's words on web

- Evidence: read-aloud buttons exist only for problem text and the reveal (HomeworkWorkspace.tsx:290 `const readAloud = speechSupported ? () => speak(text) : null;` where `text` is the problem, lines 1058-1062, 1445-1480; HomeworkSolutionReveal.tsx:173). The served-hint panel (HomeworkWorkspace.tsx:1615-1630) and HomeworkChatPanel.tsx have no speech control. `access_settings.read_aloud` is sent to ai-svc (lib/homework-learner-context.ts:86-94) but no web homework component reads it.
- Learner impact: a learner with a read-aloud IEP accommodation hears the question but not the hint or question the tutor asks back.
- Fix: add a read-aloud control to each tutor message and hint, and auto-read when `access_settings.read_aloud` is true. Not verified on mobile.

### HW-08 (P1) Homework photos of minors are kept indefinitely, unredacted, inline in Postgres

- Evidence:
  - tutor-svc homework.ts:1647-1660 inserts `storage: "inline", contentBase64: String(imageBase64)` for every photo.
  - packages/db/src/schema/homework.ts:56-79 "Inline storage (base64) is the v1 transport"; no `tenant_id` column; drizzle/0356 creates the table with no RLS, and no RLS migration covers homework tables.
  - Kept on cancel ("cancel keeps it", schema comment line 61). Erasure exists only through learner lifecycle (services/learning-svc/src/services/learning-data-lifecycle.ts:112). No time-based retention found.
  - Redaction applies to OCR text only (vision/worksheet_redaction.py:1-12); the image keeps name, school and teacher.
  - The image is served to parents and, when shared, teachers (homework.ts:2293-2320).
  - No capture-specific consent check: upload is gated by discovery release and `refusalForLookup`, which only refuses withdrawn authority or a temporary outage (lib/instructional-context.ts:162-166).
- Learner impact: a child's worksheet with their name and school sits in the primary database for as long as the account exists, isolated only by application checks.
- Fix: move images to an object store bucket with a lifecycle rule (for example 30 to 90 days after the assignment closes), add `tenant_id` and RLS, crop or blur the header region before storage, and record parental consent for photo capture.

### HW-09 (P2) File type and page handling surprises

- Evidence: OCR image types are jpeg/png/webp/gif (vision/aivo_ocr.py:62) while upload validation allows jpeg/png/webp/pdf (vision/upload_validation.py:17), so GIF is refused before OCR and HEIC is refused everywhere; the web passes `file.type` through unchanged (HomeworkIntakeClient.tsx:70). Scanned PDFs are refused (ocr_processor.py:209 `pdf_without_text`). Capabilities say `multiPage: false, maxPages: 1` (tutor-svc homework.ts:1805-1806) while PDFs read up to 10 pages (ocr_processor.py:195).
- Learner impact: an iPhone HEIC file picked on desktop, or a scanned worksheet PDF, gets the same generic "couldn't read" message with no hint why.
- Fix: convert HEIC/GIF client-side or server-side, give file-type-specific messages, rasterise scanned PDFs into the photo path once OCR is live, and make the capabilities match.

### HW-10 (P2) Session summary is counts only and does not feed mastery

- Evidence: tutor-svc homework.ts:4291 "HW-04: no mastery writeback, homework session completion is participation evidence only"; the summary screen lists per-question self-reported states, counts and XP (HomeworkWorkspace.tsx:726-780). homework-svc's comment says the opposite, "which writes mastery back to the learning-svc gradebook directly" (homework-sessions.ts:711-716). Problem-session ledger emits recommendation signals (services/problem-session-svc/src/services/recommendation-signal-emitter.ts).
- Learner impact: no "here is what you practised and what to try next"; the learner profile does not learn from homework except through recommendation signals.
- Fix: show skills touched and one next step per question; decide and document whether verified independent demonstrations should update the learner model; fix the homework-svc comment.

### HW-11 (P2) The learner is never shown a verified result for their final answer

- Evidence: the math recognizer is called on chat turns without `finalAnswer` or `expectedAnswer` (tutor-svc homework.ts:3436-3441), so it cannot score; the model is told "When the learner offers an answer, ask how they can check it ... Never confirm guesses in sequence" (homework_coaching.py:73-76); no web homework component renders a verified or correct state (no `verified`/`correct` references in HomeworkWorkspace.tsx). Correctness is computed only for completion evidence.
- Learner impact: after doing the work, the learner may not learn whether their answer is right unless the model chooses to say so.
- Fix: when the learner's submitted answer matches a deterministic or verified key, show "Checked: this matches" (no key shown on a miss); pass `finalAnswer` and `expectedAnswer` to the recognizer for check turns.

### HW-12 (P2) Weak academic-integrity signals for adults

- Evidence: the oversight view returns hint texts and a reveal count (tutor-svc homework.ts:2459-2468); `answerRequests` is computed in completion evidence (lib/homework-completion-evidence.ts:340-350) but not surfaced; teachers see nothing unless a parent shares (homework.ts:2409-2431, 2443-2445).
- Learner impact: none directly; teachers cannot tell help-seeking from answer-seeking.
- Fix: surface per-question answer requests, reveals and independent demonstrations in the oversight payload.

### HW-13 (P2) Time-metered allowance ignores extended-time accommodations

- Evidence: Pro plan gets `PRO_HOMEWORK_HELPER_MONTHLY_SECONDS = 2 * 60 * 60` (packages/billing-entitlements/src/offers.ts:136), charged by active server time (packages/entitlement-runtime/src/homework-helper-ledger.ts:10-17); no accommodation input in the entitlement.
- Learner impact: a learner who needs extended time runs out of monthly help sooner than a peer doing the same work.
- Fix: scale the allowance or the charge rate by the approved extended-time accommodation, or meter by questions rather than seconds.

### HW-14 (P2) homework-svc is mostly inert and its docs mislead

- Evidence: upload problems never get `expectedAnswer`, so `/answer` always records `participation_only` (services/homework-svc/src/routes/uploads.ts:73-88; homework-sessions.ts:575-584); image OCR is text-only unless Tesseract is opted in; the step engine guard is unused (HW-05). The service is only reached by Classroom Sync companion sessions (apps/web/src/lib/api/classroom-sync.ts:583), flagged off.
- Learner impact: none today; risk is that reviewers trust its tests and docs as evidence for the live path.
- Fix: retire it or fold it into tutor-svc as planned (HW-D5), and update docs/homework-agentic-tutor.md.

## 5. What works well

- Recognition confirmation and correction (C18) is thorough: per-question identity and revision, partial confirm, stale-version and artifact-mismatch recovery, and coaching refused on unconfirmed questions.
- Learner agency in the workspace: free navigation, save for later, honest "self-reported" label on done, save and exit that waits for the flush, idempotent resume.
- Minimised learner context with a key allowlist and forbidden keys (lib/homework-learner-context.ts:50-84).
- Answer key never shown to the chat model; hints already shown are judged together (release ledger); prompt-injection lines dropped.
- Typed OCR failures instead of silent empty pages.
- No hosted vendor sees homework photos or homework chat in production config.

## 6. Could not verify

- Whether `aivo-tutor`/`aivo-reasoner` actually serve `/api/ai/homework/chat` in production (needs live model-serving bindings and the workload-trust ConfigMap). HW-02 severity depends on this.
- Whether `AIVO_TEST_BRIDGE_ENABLED`, `AIVO_TEST_BRIDGE_TENANTS` or `AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION` are injected in production through Vault-backed secrets (`aivo-common-env`) rather than values files.
- What the lesson shell "Ask tutor" chat calls for typed homework, and whether it uses the general tutoring path with the 5 s Anthropic fallback.
- Mobile parity for read-aloud of tutor messages and for the 503 cue.
- Unit tests were not run: packages/answer-withholding has no installed node_modules (vitest failed with ERR_MODULE_NOT_FOUND). The Python validator was exercised directly instead.
