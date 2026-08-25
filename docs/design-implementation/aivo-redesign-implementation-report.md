# Aivo Redesign — Implementation Report

Living report for the pixel-perfect implementation of the W1–W6 design handoff
(`design_handoff_aivo_redesign/`). Updated at the end of every phase.

## A. Baseline

- **Starting SHA**: `00e047dd37adc0c45109534601114d8ea3538c0e`
- **Branch**: `claude/implement-prompts-fb1u9u` (session-designated; supersedes the prompt's suggested `feat/aivo-redesign-pixel-perfect` name)
- **Environment**: Linux sandbox, Node ≥22, pnpm 10.26.1, Playwright Chromium at `/opt/pw-browsers/chromium` (`E2E_CHROMIUM_PATH`)
- Handoff bundle committed at repo root in `4e1dc36` (`docs(design): add Aivo W1-W6 redesign handoff bundle`)

## Token / prototype reconciliation decisions (production token wins)

| Prototype literal | Production token | Decision |
|---|---|---|
| Purple wash `#F3EEFE` | `--brand-wash #F3EEFE` (design-tokens) / brand `primarySoft #EDE9FE` | design-tokens `--brand-wash` matches the prototype and is used on web; no new token |
| Learner body font "Nunito" | `--font-body-learner` = **Quicksand** (design-tokens); adult body = Nunito | Production token wins: learner body stays Quicksand; recorded as an intentional visual difference vs prototypes (affects text rendering in visual diffs — thresholded per-region, not silently absorbed) |
| Motion "300ms ease-out" | brand `motion.duration.slow 260ms` / design-tokens motion vars | Use existing motion tokens closest to spec (260ms standard-ease lift); no new 300ms literal |
| Teal/homework `#0D9488` | `--role-teacher` / `--role-learner #0D9488`, `HOMEWORK_SHELL.color` | matches; consume tokens |
| Focus ring "3px, 2px offset" | `--focus-ring-width 2px / offset 2px / color {aivo.primary}` global | Production token wins (2px ratified); recorded difference |
| State tints (success/warning/danger/info) | `status.*` in design-tokens + brand feedback tokens | Reuse existing; add only names proven missing during Phase 1 |
| Tutor identity hexes | `@aivo/brand` tutors.ts | Exact match with handoff — no change |

## Phase log

### Phase 0 — Baseline, inventory, and test harness

- W6 read in full (§§9–13 then 1–8). W1–W5 prototypes exhaustively extracted to
  working specs (screens, states, verbatim copy, palettes, rail state keys).
- Repo inventoried: route tree (239 pages), `@aivo/nav-registry` (65 rows),
  mobile route-parity contract (124 rows), two token systems
  (`design-tokens` live, `brand` SEMANTIC), lesson-shell runtime (6 stages,
  16 step kinds, agent ladder, surface protocol), three parallel homework
  stacks, canonical IEP plane (iep-contracts v1.0.0 + iep-svc), e2e harness
  (5 Playwright configs, `E2E_VISUAL=1` golden pattern, seeded tenant-demo).
- Control artifacts created: screen manifest (103 rows), component map,
  route migration map, backend dependency ledger, this report.
- Visual harness added under `e2e/visual-references/aivo-redesign/`
  (prototype reference capture) + `e2e/tests/ui/aivo-redesign-w1-visual.ui.spec.ts`
  (implementation capture, `E2E_VISUAL=1`-gated like the existing admin goldens).
- Key findings driving later phases:
  - 7-rung homework ladder + per-item homework states are design-only today.
  - No OCR review/confirm screen exists (upload jumps PROCESSING→READY/FAILED).
  - `/staff/*` role homes and `/family/:child` W5 home states are new IA over
    existing canonical data.
  - `packages/brand/src/tutors.ts` EXISTS (handoff's caution about a missing
    file was wrong); billing-entitlements owns TutorKeys; no duplicate registry
    will be created.

### Phase 0 baseline gates (starting SHA)

Recorded before any production change: see §G below.

## B. Implementation by phase

### Phase 2 — W1 learner home and tutor discovery (web + shared)

**Routes**: `/learner` (redesigned home), `/learner/stages` (redesigned
discovery), new `/learner/stages/[tutorId]` (preview + locked), W6 §9 aliases
`/learner/home`, `/learner/tutors[?all=1]`, `/learner/tutors/:id` (tested
redirects). New learner-self read `/api/learner/lesson-runs/:id`.

**Components**: `LearnerHomeV2` (mission card w/ exact-run deep link, saved
chip, homework card, made-for-you, journey strip, AAC strip, bespoke
Pre-Symbolic home), `StagesClient` (five prototype sections + truthful
registry-down recovery + weekly usage), `TutorPreviewClient` (preview +
real ask-my-grown-up machine), `LearnerNav` (registry-driven side/bottom +
pinned Calm; none for Pre-Symbolic/Non-Verbal), `LearnerAppShell`
recomposition.

**Shared contracts**: `learnerHomePresentation` / `lessonShellPresentation`
(five profiles × four age bands → composition + register vars; consumed
verbatim by web and native), `SUPPORT_PROFILE_BY_LEVEL`,
`ageBandFromGradeBand`. Nav registry: rewards → phone tab 4, calm → pinned
regulation control.

**Backend changes** (all narrowing/additive, F-15 learner-self):
`authorizeLearnerRead` gate; learner-self branches on
`/api/billing/learners/:id/plan`, `/usage`, `/api/parent/learners/:id`
(fixes the pre-existing defect where a learner could never resolve their own
tutor list — discovery permanently errored in the self-contained topology);
new `/api/learner/lesson-runs/:id` projecting REAL web-local lesson-shell
sessions into LessonRun (home resume works locally; F-10 pattern).

**Data truthfulness decisions** (ledger rows): stage meter + step/eta meta
render only when the wire carries them (today omitted); recommendation
"why" lines are tutor identity promises, never invented learner claims;
"unavailable tutor" renders only on a real wire signal (today never);
"sent" renders only on server confirmation.

**i18n**: 124 new keys × 10 locales (ES verbatim from handoff §10; other 8
drafted, flagged for translator ratification). i18n audit: 0 findings.

**Intentional differences vs prototype** (recorded): slim app header kept
(adult-release exit path H3 + Safe Space are production invariants); learner
body font Quicksand (production token); stage meter absent pending wire
data; `ink-faint` ratified darker for AA; chooseTutor mission state (no runs
at all) follows the mission-card grammar (state not present in prototype).

**Mobile**: mirrored by the Phase 2 mobile workstream (parity row for
stages/[tutorId], recomposed home/stages screens, pinned Calm in the tab
bar) — see its commit.

### Phase 3 — W2 common lesson shell (web + shared)

**What the shell became.** The lesson frame was recomposed around the W2 rule
that a lesson shows one task at a time: the header carries tutor identity
(avatar, subject pill, promise line), the live session state and a labelled
Save & exit; the rail is a plain six-stage roadmap; the step area is prompt →
visual → activity → feedback; and every support the learner might need sits
behind **one** consolidated Support control instead of a toolbar competing
with the work.

**Components**: `LessonHeader` (identity + `SessionChip`), `SupportTray`
(FAB → side panel on wide, bottom sheet on phone; eight supports in the
prototype's order, filtered by the shared presentation contract, labels
compacted for Low-Verbal), `TutorPromptBubble`, `FeedbackBanner`,
`LessonRoadmap`, `HintPanel` (now carrying the show-me block),
`PreSymbolicLesson` (per-tutor cause-and-effect screen, zero motion),
`ScratchpadOverlay`, plus `StateBanner` for offline/resumed.

**Removed from the learner shell**: `MasteryMeter` (a percentage aimed at a
child mid-task), `MadeForYouCard`, `CoachDock` and `SupportToolbar` — the
last two folded into the hint panel and the support tray respectively.

**Session state** is derived from the runtime, never guessed: offline when
the connection signal says so, saving/complete from the session status,
resumed only in the moment after a real resume, saved otherwise.

**Accessibility carried into the lesson, not just around it**: the learner's
saved reading preferences (dyslexia-friendly face, size, spacing, tint) stamp
the shell root as the canonical `--learner-*` CSS vars, so accommodations
apply to the content itself; the AAC quick-word bar mounts for the Non-Verbal
profile with real actions; the switch-scan seams and focus guard are
untouched.

**Truthfulness decisions** (ledger rows): no stage progress meter and no
step ETA — the wire carries neither, and a fabricated one is worse than none;
the scratchpad says it saves on this device and is never graded, because
that is exactly what it does; the hint ladder's final rung reviews the
attempt with the tutor rather than revealing an answer.

**i18n**: the full Phase 3 key delta translated into all nine locales
(35 keys × 9). i18n audit: 0 findings.

### Phase 4 — flagship workbenches (Nova, Sage, Echo)

**Shared visual layer** (landed ahead of the per-tutor work): the step visual
union gained a per-series bar color, an authored number line over the same
quantities with an in-place representation switch, and a `passage` visual for
continuous reading with narrator highlight, a dyslexia reading mode and
tap-to-hear glossed words. Speech steps gained an authored mouth cue.

**Nova (Mathematics).** The fraction-comparison steps author the design's
two-series colors and exact number lines (`at` = fill/den, pinned by a test
that re-derives every position from the step's own bars). Five new band
lessons (`nova-band.ts`) make the already-built grade-band math tools —
fraction line, balance algebra, angle tool, coordinate plane, function
grapher — reachable through real lessons; a 33-test suite re-derives each
authored answer from the activity's own geometry and proves it evaluates
`correct` through the real scorer, so none of them is winnable only in
theory.

**Sage (Reading & Writing).** Words-of-the-day chips are tap-to-hear
buttons wherever speech exists and stay plain text where it doesn't. New
`sage.reading-for-meaning.v1` carries the design's fox passage verbatim
(authored narration, child-voice glosses, the design's comprehension
question as an equal-status say-or-type step); the existing context-clues
lesson is untouched and still served first.

**Echo (Speech).** The mic permission error is surfaced for real
(`onerror` no longer swallowed); the mic-denied card is reachable only by a
real denial and its CTA shows the actual grown-up steps. The speak steps
carry the authored mouth cue, the no-timers reassurance renders only where
the learner can actually try, and a Type/Say-it choice keeps the type path
permanently mounted.

**Decisions and refusals recorded** (ledger rows where applicable):

- The prototype's "show another way" fired a message announcing that the
  fractions were now on a number line. Nothing changed on screen. The
  production version switches the representation for real, over the same
  authored quantities.
- The prototype's number-line endpoint labels use `#989084` at 11px —
  2.96:1, below AA even for large text. They render in `#6B6459`.
- The prototype's `demo: toggle mic permission` link, decorative sine
  waveform ("your sound wave" drawn from `sin(i×1.7)`), and
  first-record-press-counts-as-answered rule do not ship; the pre-existing
  five-bar fake equaliser was deleted with them. A waveform returns only
  when a real `AnalyserNode` can drive it.
- "Hear me" playback is withheld: no consent record exists for retaining
  audio, and `middleware.ts` sets `Permissions-Policy: microphone=()` on
  every response, so the app's own origin cannot capture. **Production
  finding:** real speech capture (`stageRealSpeechCapture`) cannot work
  anywhere in the web app until that header is revisited.
- Nova's second bar series uses `#0F766E` (the spec's teal *for text*) not
  `#0891B2` (the spec's teal *for fills*): the renderer paints label and
  cells with one token, and the fill teal is 3.09–3.68:1 as a label.
- Echo's workbench evidence runs as zoe (seeded Premium learner — a real
  `learner_plan_assignments` row) because liam's Free-plan Echo lock is
  itself the design story the W1 goldens pin.

**Evidence.** W2 a11y suite: 10/10 (axe serious/critical = 0 on all three
shells against real sessions; landmarks/h1; named supports; disclosure
semantics; keyboard + visible ring; text equivalents; nav absent
in-session). Goldens: W1 12/12 and W2 6/6 (four Nova viewports + Sage +
Echo), each verified deterministic across repeated runs after the
CSS-background image-settle fix. Unit/integration: lesson-shell package
18 files / 191 tests; web lesson-shell + lib 84 files / 940 tests; mobile
730/730 with strict parity gates green. The suite also caught and fixed
shell-chrome contrast debt (tutor-color-on-tint small text) that only
showed on Sage/Echo hues — see commit "make the shell chrome pass its own
accessibility bar".

**i18n**: Phase 4 delta translated ×9 locales (24 keys); audit 0 findings.

### Phase 5 — the remaining eleven workbenches

All eleven ship as lesson content over the shared W2 shell — no new
screens, no renderer forks; mobile inherits every lesson automatically
because templates are the shared contract. Each tutor's existing curated
lesson is untouched and still served first.

| Tutor | Lesson | Notable |
|---|---|---|
| Spark | sink-or-float-lab | predict step is a check-in (any prediction accepted — proven against the real scorer); notebook notes are modelled examples, never the learner's |
| Chrono | moving-west | both primary sources verbatim as passages; timeline as a real order step |
| Pixel | fix-the-bug-square | error-coach copy verbatim; the bug provably misses and the fix provably lands on the CodeGrid scene |
| Harmony | how-are-you-feeling | feelings unscored; the prototype's "never shared" claim verified FALSE against the persistence code (reflections surface to family/staff summaries) → ships as "never marked or scored", truth-guard tested |
| Atlas | match-place-to-clue | real answer-checked matching; the licensed map absent → truthful authored state, interactive-map claims test-banned |
| Cadence | eight-count-beat | design pattern taught + echoed through the real pads; "sound is captioned" does NOT ship because captions do not render |
| Lingua | cat-drinks-milk | sentence build deterministically checked (prototype checked nothing); es-ES voice on chips; speak-model locale override recorded as a renderer gap |
| Muse | morning-picture | truly unscored ink canvas so "No grades in art" is a true sentence; palette/camera claims test-banned (no such toolchain) |
| Vigor | march-at-your-pace | the 0:20 countdown does NOT ship — movement is counted, never timed (repo invariant; timer-field scan test); demo video truthful "on its way" |
| Forge | bridge-test-lab | the prefilled test log reframed as Forge's own example build (attribution test); log-a-test accepts every honest answer incl. "not yet" |
| Compass | study-plan-builder | design plan verbatim, minutes sum to exactly 40 (tested); "Save as my routine" absent — no routine persistence exists anywhere |

**Evidence**: lesson-shell 21 files / 297 tests; content-pack 8 files /
309 tests; web typecheck clean; i18n audit 0 findings (no new chrome keys
— workbench copy is lesson content, where it belongs; the reserved empty
namespaces were removed again); mobile-web parity + strict parity green.

**Renderer gaps recorded for later phases** (not faked in the interim):
Pixel's Middle/HS text-editor view and literal run/step/reset console;
Chrono's story/facts and perspective toggles as live flips; Cadence's 2×8
toggle sequencer + caption strip (needs PlaybackNonAudioTwin wired into
the pads); Muse's brush palette and clear-all in the ink toolchain; the
speak step's per-language model voice.

### Phase 6 — W3 Homework Helper

**Shared contract** (`@aivo/lesson-shell` homework-journey): per-item
working states as a pure reducer over real events, and the seven-step
help ladder whose closed kind vocabulary (reread / authored prompt / the
problem's own scaffolding / review conversation) makes "no direct answer
before step 7" structural — there is no answer-bearing kind to render.

**Persistence**: `web_homework_item_progress` (migration 0050) with
learner-self routes where the SERVER applies the reducer — the event
schema is strict, so arbitrary states are unwritable by construction;
hintStep is monotonic and ladder-capped. The web-local half of the
planned tutor-svc contract (F-10, as billing already does it).

**Capture (phases 1–2)**: the option grid over the shared
`homeworkCapturePresentation` resolver; photo/gallery/PDF through the
real tutor-svc OCR; typed/voice through the real local intake (voice only
where recognition exists); processing = the real upload in flight;
offline capture holds the File in memory and genuinely auto-resends on
`online`; recognition failure, service-absent and subscription states all
real (the sub-lock runs the actual ask-a-grown-up machine). The reading
check shows the wire's real subject + problem count — the upload response
carries counts only, and the single read returning problem texts is a
metered write that would double-start sessions. In-flight assignments
surface as continue entries via the real list read.

**Workspace (phases 4–5)**: one problem at a time over the real session;
state chips with glyph AND text; the shared ladder (scaffold rung only
with real scaffolding); the contextual chat panel; per-assignment
scratchpad; breaks; an exit screen that reports exactly what was already
saved; completion with `summarizeItems` counts only. **Central truth
decision**: "Check my thinking" never client-grades — OCR'd worksheets
carry no answer key, so the check sends the learner's draft into the real
chat and the tutor's real reply is the feedback; no verdict banner exists
in the code. Pre-Symbolic composes caregiver-guided views through the
shared profile.

**Not shipped, recorded**: in-app viewfinder/glare/permission-denied
(Permissions-Policy: camera=() — the OS-camera file input is the real
photo path); multi-page review (no append endpoint); OCR text editing (no
endpoint); the completion reflection chips and "what {tutor} noticed" (no
API to receive/notice — persisting nowhere while looking saved is
fabrication).

**Evidence**: journey contract 5 tests; persistence 14 route tests + 99
neighbors + the no-fabricated-success write audit (125 sites); capture 6
jsdom tests; workspace 10 jsdom tests; learner+home suites 25 files / 215
tests; browser: capture a11y axe-clean (2 states), real typed-intake →
homework-mode hand-off, deterministic goldens at 1440/390 (Next dev
overlay masked). Workspace browser evidence is pinned to the service
topology (tutor-svc absent locally) — recorded in the spec header.

### Phase 7 — W4 staff IEP platform

New IA over the one canonical plane; zero new writers; every legal state
from the server's mouth.

**Role homes**: `/staff/caseload`, `/staff/teacher`, `/staff/provider`
recompose the canonical caseload/roster/service reads under the W4
grammar — KPIs derive only from returned rows, failed reads render the
reason (never zero). `/staff/school` and `/staff/district` are tested
redirects to the existing canonical centers (the staff layout group
cannot admit their admin audiences; one destination per concept). Bulk
actions and per-school freshness truthfully absent — no endpoints.

**Case workspace** `/staff/iep/:learnerId`: five tabs over the canonical
reads with the mandatory version banner, separate signature and consent
ledgers (staff hold zero consent controls), the next action derived from
the wire's lifecycle state (all 15 states mapped and tested; an unknown
state renders verbatim, uncoerced), and a save chip that exists only when
a real surface reports saves — today none does, so none renders.

**Create & decide**: the authoring screen composes the CANONICAL
draft-section writers after the investigation found `IepCreateWizard`
writes the legacy plane; readiness/meetings/consent/signatures/activation
/compare all run on real endpoints with the legal safeguards intact —
signatures bind to the displayed content hash and a 409 renders the
server's words then re-reads (never "signed"); staff never sign for a
guardian; consent has no staff override and decline renders same-weight;
activation is gated by the server's dry-run; the version compare renders
two real payloads field-by-field, never a summarized diff.

**Evidence**: staff suites 36 tests + states/shell 47 — these are the
data-bearing coverage, mocking real canonical payloads and asserting the
rendered content; route:audit 0, iep:canonical 0 P0, rbac:audit PASS,
nav-registry 21/21 with mobile parity; browser: role-homes journey suite
7/7 live, the W4 a11y suite green. The browser goldens capture the
NOT-ENABLED state only (see §D): the self-contained topology has no
iep-svc and the cutover flag is off, so the designed data-bearing layouts
cannot render locally — that pixel evidence belongs to the service
topology. The scans forced real
fixes: shell-chrome contrast debt (sidebar group labels 2.58:1, topbar
role label, shared ErrorState/PermissionDenied body inks) moved to
compliant tokens, and every honest state now keeps the page's own h1 —
a user should always know where they are, even when the answer is "not
enabled here yet".

**i18n**: ~489 staff keys authored EN-first; the nine-locale
professional-register pass runs as its own workstream.

### Phase 8 — W5 family and student IEP experience

The wire's own honesty as the design constraint, throughout.

**Home & explanations**: `/family/:learnerId` is a state-router over the
real guardian overview. The wire carries no lifecycle detail, signature
status or recommendations, so the prototype's home states collapse into
the three wire-distinguishable phases — and the screen says plainly what
it cannot show yet. Progress renders the server's own worded records
verbatim (never invented numbers); documents ships the guardian-readable
record with a real, honestly-labeled data export. Spanish authored by
hand at full quality.

**Engagement**: the endpoint investigation found NO family-scoped
request-a-change or recommendation-response write anywhere in the plane
— so the request wizard is an honest prepare-and-bring surface (on-device
drafts that say so, printable output, the real family agent entry), and
no screen renders a fake submit or a dead decide button. Gaps recorded
in the ledger.

**Consent, signature, student**: exact stored consent text verbatim
inside the real ConsentControl; decline one click and same-weight
through the same endpoint (and its real server behavior — no reason
field, no follow-up workflow — recorded rather than promised around);
the signature screen found that guardians may legally sign but cannot
READ the content hash a signature must bind to (status reads are
staff-gated), so it ships with NO sign control until the server admits
families to that read — never a blind hash (ledger row). The student
plan view composes strictly within the transition authority.

**Copy sweep the evidence forced**: the shared not-enabled state said
"canonical IEP plane" to users in ten languages — implementation
vocabulary in UI, a hard failure. Rewritten everywhere as plain human
copy; the family home keeps its own h1 above it.

**Evidence**: family-iep suites 13 files / 59 tests — the data-bearing
coverage, mocking real overview payloads and asserting rendered
goals/versions/consents; route:audit 0, iep:canonical 0 P0, rbac:audit
PASS; browser: the W5 a11y suite green (axe clean on seven surfaces as
their real roles, the wrong-role honesty check). Its single golden
captures the not-enabled state only (see §D), same topology limit as W4 —
not the designed screens. i18n: staff 490 keys ×9 + family 329 ×8
translated, audit 0 findings, coverage suites 91/91.

## C. Screen/state parity

Every W1–W5 workstream's screens are implemented or truthfully
feature-gated; the per-screen decisions live in the phase entries above
and the specs/ledger. Deliberate non-parity is enumerated per phase
(each item recorded with its verified blocker): prototype states with no
wire source, controls with no endpoint, media that does not exist, and
the two Permissions-Policy findings. Mobile parity is enforced by gate
(mobile-web parity + strict parity, both green at final QA), with
lesson content shared by construction through the template contract.

Read this section precisely — the goldens do not all prove the same
thing, and it matters which is which.

**Pixel-verified against the frozen prototypes (W1, W2 only).** These are
the workstreams with committed prototype reference captures
(`e2e/visual-references/aivo-redesign/references/w1`, `.../w2`, 29
captures with vendored CDN assets). 18 implementation goldens diff the
real rendered surface at the reference viewports: W1 home + discovery at
six viewports (12), W2 shell at four viewports + the Sage/Echo
workbenches (6), at maxDiffPixelRatio 0.003 desktop / 0.005 phone.

**Real-content self-goldens, no prototype reference (W3).** 2 goldens
(homework capture at 1440/390) lock the real capture screen's rendered
output, but there is no W3 prototype reference to diff against — so they
guard against regression, they do not by themselves prove prototype
fidelity.

**Not-enabled-state goldens only (W4, W5).** This is the honest limit of
the local topology: there is no iep-svc and the canonical cutover flag is
off, so every staff/family/student surface renders the shared not-enabled
state — the data-bearing designed layouts CANNOT be produced here. The 4
W4 role-home goldens and the 1 W5 family-home golden therefore lock that
honest not-enabled state (each asserts the not-enabled marker before
snapshotting, so it can never silently drift into a mislabelled
data-bearing shot). They are named `-notenabled-` to say so. Earlier this
suite committed 3 W5 goldens; two of them were byte-identical renders of
the same shared card under different screen names — removed, because a
duplicate pixel of an empty state implies coverage that does not exist.
The DESIGNED W4/W5 content is covered instead by the jsdom composition
tests (`src/components/staff-iep/**`, `src/components/family-iep/**`),
which mock real canonical payloads and assert the rendered
versions/goals/consents/next-actions. Data-bearing pixel evidence for
W4/W5 belongs to the service topology and is out of scope for this
self-contained environment.

- Image settling covers fonts, `<img>` decode AND CSS background images;
  the Next dev overlay is masked as non-app chrome; every golden verified
  deterministic across repeated runs.
- Final battery: all five browser evidence suites in one run — green
  (the W2 visual-equivalent smoke check moved to a deterministic unit
  test, `StepVisualView.test.tsx`, that asserts the text equivalent for
  every visual variant).

## E. Accessibility

- axe WCAG 2.x A/AA (serious+critical = 0) verified live on: learner
  home + discovery (W1), all three flagship lesson shells over real
  prepared sessions (W2), homework capture + subject-check (W3), four
  staff surfaces as their real roles (W4), seven family/student
  surfaces (W5).
- Keyboard: mission CTA and the Support control reachable with a
  visible ≥2px ring; the Support FAB is a true disclosure (aria-expanded
  toggles, trigger never unmounts).
- The scans forced real fixes, all landed: session-token contrast
  ratification (ink-faint), tutor-color-as-small-text replaced by
  contrast-guarded accentInk in the shell chrome AND the home mission
  accents, shell roadmap/step-counter inks, staff shell sidebar/topbar/
  state-body inks, single h1 per page including honest states, WCAG
  2.5.3 label-in-name on Save & exit, and the ten-language removal of
  implementation vocabulary from the not-enabled state.
- AAC/switch: quick-word bar mounts by the shared contract; switch-scan
  seams and focus guard preserved; manual AT evidence remains the
  complement (packages/accessibility-evidence).

## F. Data and trust

- No fabricated learner data anywhere: states derive from wire fields
  or are absent; the no-fabricated-read-fallbacks and prod:no-demo
  gates are green; write sites audited (125) with zero fabricated
  success paths.
- Homework: the ladder cannot contain an answer by construction; "check
  my thinking" never client-grades; item states are server-authoritative
  with strict event schemas and FERPA audit rows.
- Speech: no fake permission toggles, no decorative waveforms, no
  pretend recording (AIVO-P1-14 upheld and extended); the
  Permissions-Policy findings (microphone=(), camera=()) recorded as
  production blockers for real capture.
- IEP: zero new writers; consent never inferred from signature;
  signatures bind to displayed content hashes with 409s rendered
  verbatim; no staff consent override; activation server-dry-run-gated;
  the guardian signature-read gap ships as an absent control, never a
  blind hash; implementation vocabulary removed from UI in all ten
  languages.
- Truthfulness ledger rows for every gap, each naming its verified
  blocker.

## G. Tests

| Command | Result | Classification |
|---|---|---|
| `pnpm install --frozen-lockfile` | PASS | baseline |
| `pnpm route:audit` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm check:mobile-web-parity` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm ci:design-system` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm route-intent:contract` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm ux:parity` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm no-fabricated-read-fallbacks` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm prod:no-demo` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm iep:canonical` | PASS (exit 0) | baseline @ 00e047dd |
| reference capture (`capture-references.mjs shots.w1.json`) | PASS — 15/15 W1 prototype states | Phase 0 harness |
| implementation capture (`aivo-redesign-w1-visual`, pre-redesign baseline) | home: 6/6 goldens at all W1 viewports; discovery: fails in the e2e env (tutors read errors → ErrorState; also no h1/main landmark) | Phase 0 harness — discovery data path + landmark fixed in Phase 2 |
| Final QA (Phase 9) @ HEAD | | |
| `pnpm release:gate` (45 gates incl. all audits) | PASS 45/45 | final |
| web `vitest run` | 330 files / 2792 tests green | final |
| mobile `npm test` + components + typecheck | 738/738 + 31 suites/186 + clean | final |
| `pnpm i18n:audit` | PASS 0 findings (10 catalogs, 12,658 keys, full parity) | final |
| browser evidence battery (W1–W5, 8 suites) | 66/66 in one run | final |
| package suites (lesson-shell, content-pack, nav-registry, learner-ui, brand) | green (297 / 309 / 21 / +) | final |

## H. Remaining external blockers

1. Atlas licensed East Africa map layer — truthful unavailable state ships (see ledger).
2. Vigor recorded standing/seated movement media — truthful unavailable state ships (see ledger).

## H2. Red-team self-review (post-completion)

An adversarial pass over this branch's own claims, hunting the gap
between what was reported and what the evidence proves. Findings and their
resolution:

1. **W4/W5 goldens overstated their coverage.** They capture only the
   not-enabled state (no local iep-svc), and two W5 goldens were
   byte-identical renders of the same shared card under different screen
   names. Fixed: duplicates removed; the remaining not-enabled goldens
   renamed `-notenabled-` and made self-documenting (each asserts the
   not-enabled marker before snapshotting); §D rewritten to state exactly
   which workstreams are pixel-verified against prototypes (W1/W2 only),
   which are real-content self-goldens (W3), and which are not-enabled-only
   (W4/W5), with the designed W4/W5 content covered by jsdom composition
   tests. The earlier "27 goldens against the prototype-reference harness"
   phrasing was wrong and is corrected.
2. **The visual layer had no unit test.** The Phase-4 visual widening
   (per-series bar color, the bars↔number-line switch, the reading
   passage) shipped with no test asserting its text equivalents; the only
   check was an e2e assertion that passed vacuously. Fixed:
   `StepVisualView.test.tsx` added (6 tests) pinning a non-empty correct
   aria-label for every variant, distinct per-series bar color, the
   representation switch over the same quantities, and the passage's
   tap-to-hear terms + dyslexia toggle; the vacuous e2e check retired.
3. **Claims that held under scrutiny** (verified, not just asserted):
   Echo's honesty (the fake sine-wave "sound wave" is gone; `useSpeech`
   surfaces real `not-allowed` permission codes); the homework ladder is
   answer-free by construction (test pins every rung kind ∈ {reread,
   prompt, scaffold, review_chat} — no "answer" kind exists); the W2
   Echo a11y test correctly runs through `zoe` (seeded Premium with Echo)
   because liam's plan truthfully locks Echo; the W4/W5 jsdom tests do
   exercise the data-bearing success paths, not only empty states.

## I. Changed files

46+ commits on `claude/implement-prompts-fb1u9u` from baseline
`00e047dd`: ~475 files changed. Grouped: design tokens + learner-ui
primitives; the shared presentation contract; W1 learner home/discovery
(web+mobile); the W2 shell recomposition (web+mobile) and its support
surfaces; the widened visual layer (+ its unit test); 14 tutor workbench
lesson sets + 5 Nova band lessons + 3 authored scenes; the W3 homework
journey (contract, persistence, capture, workspace, web+mobile); the W4
staff platform; the W5 family/student experience; ten full message
catalogs; the golden + browser-evidence suites (W1/W2 pixel-verified
against prototypes, W3 real-content, W4/W5 not-enabled-state); the
control artifacts and specs under docs/design-implementation.
