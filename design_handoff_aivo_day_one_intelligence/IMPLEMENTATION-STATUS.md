# Implementation status — 2026-08-27 (branch `claude/handoff-implementation-a6d7oi`)

This file is the in-repo authority on what of this handoff is actually
implemented; it supersedes the status tables in `code-slices/README.md`
(which describe the state at handoff time, before any in-repo work).

Base SHA at implementation start: `195371d9e8e6baf42db1f0d94833ba5e7b6f5dc5`
(current `origin/main` — not a stale design branch).

## Status vocabulary (v3 brief)

DESIGNED ONLY · CODED, NOT VERIFIED · VERIFIED AGAINST MOCK/FIXTURE ONLY ·
VERIFIED AGAINST PRODUCTION-SHAPED SERVICES · BLOCKED BY REAL DEPENDENCY ·
DAY-ONE READY

## Slice status

| Slice | Status | Where it landed |
|---|---|---|
| 00-FOUNDATIONS | **VERIFIED** (package unit tests + web typecheck + web vitest suite green) | `packages/adaptive-states/`, `apps/web/src/components/adaptive/{StateChip,ReceiptToast}.tsx`, `apps/web/src/lib/api/adaptive-plan.ts`, `apps/web/messages/en.json` (namespaces `states.data`, `states.skill`, `learner.today`, `learner.whyThis`, `learner.review`) |
| LEARNER-TODAY-01 | **CODED + DB-verified composer; UI component tests green; e2e journey VERIFIED-AGAINST-MOCK when run against a booted app** | `apps/web/src/app/learner/(app)/page.tsx`, `apps/web/src/components/learner/today/{TodayGate,TodayScreen,TodayPlanCard}.tsx` |
| LEARNER-WHYTHIS-02 | same as TODAY-01 | `apps/web/src/components/learner/WhyThisDrawer.tsx` |
| LEARNER-RETENTION-03 | same as TODAY-01, plus DB-backed scheduler/scoring tests | `apps/web/src/app/learner/(app)/review/[checkId]/page.tsx`, `apps/web/src/components/learner/review/ReviewCheck.tsx`, `e2e/tests/ui/learner-today-review.ui.spec.ts` |
| Backend deps 1–2 (plan + retention services) | **IMPLEMENTED as the web-local self-contained-topology seam** — real data, real receipts, deterministic policies; the platform services (learning-svc / recommendation-svc / mastery-svc) remain OPEN | `apps/web/src/server/db/schema/adaptive_plan.ts`, migration `0053_adaptive_plan` (+ down), `apps/web/src/server/services/adaptive-plan/composer.ts`, routes under `apps/web/src/app/api/learn/{plan,retention}/**` |
| All other slices (design-slices.json) | **DESIGNED ONLY** — the interactive prototypes in `designs/` remain the approved reference | — |

## Deliberate adaptations (differences documented, not silently accepted)

1. **The learner home was NOT replaced.** The handoff's TARGET-PATHS said the
   learner `(app)/page.tsx` was a 532-byte static mount. In this tree it is
   `LearnerHomeV2` — the W1 real-lesson-state home with support-level
   presentation, pre-symbolic composition and the AAC strip. Replacing it
   would regress those learners, and the v3 brief itself forbids duplicating
   or forking existing surfaces. Instead `TodayGate` layers the Day-One Today
   plan on top: it renders when the plan service serves a real plan with
   items, and falls back to the unchanged W1 home otherwise — which is
   exactly the "deterministic safe plan" fallback the design requires.
2. **No client-side correctness.** The handoff mirror's `outcomeForChoice`
   mapped choice index → outcome on the client (and its fixtures put the
   correct answer first). That leaks the answer key to the client and lets a
   client mint outcomes — both banned by the acceptance matrix ("hidden
   assessment help", "incorrect answer accepted because asserted"). The
   server scores every response against the stored check step; choices on
   the wire carry no correctness flags; the queued (offline) state claims no
   outcome.
3. **No embedded user-facing English in server-composed VMs.** Where the
   mirror sent prose from the server, the shipped view models carry either
   REAL authored lesson content (`title`, `byEnd`, `why`, tutor `promise`)
   or catalog keys (`bodyKey`/`titleKey`) resolved by next-intl — matching
   the repo's i18n architecture (English catalog is source of truth; other
   locales deep-merge).
4. **House envelopes.** Routes answer the repo's `Result` transport with the
   adaptive `SourceEnvelope` as payload; the client adapter maps transport
   failures to typed `unavailable`/`degraded` — never mock success.
5. **Tutor identity from the registry.** Cards render the registry PNG via
   the house `TutorAvatar` with `@aivo/lesson-shell` colors/tints — no
   hand-written emoji/hex identity map.
6. **`@aivo/adaptive-states` vs `@aivo/state-contract`.** The existing
   state-contract names the 22 surface/UI states; the new package names the
   adaptive DATA/learner-state vocabulary (doc 03). The distinction is
   documented in both package headers; neither duplicates the other.

## Production capture parity (deliverable 35)

Captures in `production-captures/` come from the PRODUCTION implementation
(booted app, real routes/components); plan/retention payloads are stated
fixtures (see the capture spec header for provenance). Frame references are
the `designs/AIVO Day One.dc.html` learner boards.

| Capture | Slice | Route | Component | Viewport | Data provenance |
|---|---|---|---|---|---|
| 01-today-plan-{1440,768,390}.png | LEARNER-TODAY-01 | /learner | TodayGate → TodayScreen → TodayPlanCard | 1440/768/390 | fixture plan (live envelope) |
| 02-why-this-drawer-1440.png | LEARNER-WHYTHIS-02 | /learner | WhyThisDrawer | 1440 | retired 2026-12-17: no planner rationale on the learner home (learner design sweep D9); the capture now checks the button is absent |
| 03-review-question-1440.png | LEARNER-RETENTION-03 | /learner/review/rc1 | ReviewCheck (question) | 1440 | fixture check |
| 04-review-remembered-1440.png | LEARNER-RETENTION-03 | /learner/review/rc1 | ReviewCheck (server-scored result) | 1440 | fixture verdict |
| 05-real-seeded-state-1440.png | fallback path | /learner | TodayGate → LearnerHomeV2 | 1440 | REAL seeded state, no mocks |

## Verification evidence (exact commands)

See `docs/aivo-day-one-intelligence/` (CURRENT_STATE_AUDIT, GAP_LEDGER,
FINAL_REPORT) for the audit trail and exact command results.

## Not claimed

Oral reading, math work studio, idea checks, parent/teacher/care-team/admin
surfaces, mobile parity, RTL certification, retention calibration (Brier),
and every platform-service backend dependency (items 3–10 in
`28-CLAUDE-CODE-BACKEND-DEPENDENCIES.md`) remain open. Nothing in this
branch presents a mock as a production capability: with no plan service data
the learner sees the real W1 home, and review checks exist only where a real
completed scored lesson donated a real check step.

---

# Wave 2 update (2026-08-27, same branch)

The second implementation wave moved these slices out of DESIGNED ONLY:

| Slice | Status | Where |
|---|---|---|
| TEACHER-CLASS-01 / TEACHER-QUEUE-02 / TEACHER-REPORTS-07 | **CODED + VERIFIED** (16/16 targeted tests; real dismiss receipts, approve honest-unavailable pending the platform action ledger) | `/staff/teacher/adaptive` (+`/reports`), `apps/web/src/{server/services/adaptive-teacher,app/api/teach/adaptive,components/teacher-adaptive}` |
| PARENT-OVERVIEW-01 / PARENT-TIMELINE-04 / PARENT-DIGEST-05 | **CODED + VERIFIED** (13/13; digest is web-render only — email not claimed) | `/parent/learners/[id]/{this-week,plan-changes,digest}`, `adaptive-family` projection + routes |
| CARE-OVERVIEW-01 / CARE-EVIDENCE-02 | **CODED + VERIFIED** (11/11; contribute-evidence is the designed honest-unavailable mutation — no durable store yet) | `/caregiver/adaptive`, `/therapist/clients/[id]/adaptive-care` |
| ADMIN-CAP-01 / ADMIN-GALLERY-11 / adaptive-health | **CODED + VERIFIED** (platform-admin 300/300; never-green-by-default enforced; health console renders the honest cross-plane unavailable state) | `platform/intel/{capabilities,state-gallery,adaptive-health}` |
| MOBILE-PARITY-01 | **CODED + VERIFIED** (Jest 245/245; same wire contracts and catalog as web; Maestro not run — no device) | `apps/mobile/src/{components/today,screens/ReviewCheck.tsx}` |
| Backend deps 3–10 | Platform engineering closed in the owning services (see docs/aivo-day-one-intelligence/GAP_LEDGER.md wave-2 table); externally-gated evidence items remain HOLD and are named there | services/* |

Still DESIGNED ONLY (design exists, no code claimed): LEARNER-IDEA-04,
LEARNER-ORAL-READING-05, LEARNER-MATH-06 (learner-facing studios — their
BACKEND evidence planes landed this wave; the learner UIs remain to be
built), LEARNER-SUPPORTS-07, LEARNER-PROGRESS-08, LEARNER-FALLBACK-09
(partially covered by TodayGate's honest fallback), PARENT-PROFILE-02,
PARENT-SUPPORTS-03, PARENT-PRIVACY-06, TEACHER-EVIDENCE-03, TEACHER-COPLAN-04,
TEACHER-STUDIO-05, TEACHER-MEDIA-06, CARE-CHANGE-03, and the remaining
ADMIN-02..10 consoles (their canonical data planes now exist where the
gap-ledger says so; consoles render honest unavailable until wired).
