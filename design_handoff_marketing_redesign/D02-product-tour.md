# D02 — Product tour that demonstrates the actual value

> **Implementation status (2026-09-21):** shipped as `26ffdd40` — `/platform/tour` renders one synthetic learner through the real `ChoiceGrid` with a key-free fixture typed against the product contracts (§3), provenance labels, breaks/resume wording and a catalog test that pins the vocabulary in all 10 locales (§5). No efficacy or clinical claim.

Audit: 2026-09-21 (M06, A06). Scope: `app/(marketing)/platform/tour/page.tsx`.
Today the tour destination is prose plus an explanation about unavailable
approved footage; a visitor cannot inspect a convincing result → learning
sequence. Reuse the existing `ProfileToLessonExample` component and the real
product fields with clearly labeled synthetic data. Video and a live AI chat
are NOT requirements.

## 1. What the tour shows (a compact, accessible, synthetic sequence)
For a synthetic learner a parent can inspect before creating an account:
1. The existing **Free-plan choice** (real $0, no card).
2. **Parent input vs child learning activity** — clearly distinguished.
3. An **initial profile** with three explicit provenance states: **observed**,
   **adult-reported**, **not-yet-assessed** (never conflate them).
4. The **reason** a next activity is suggested (from the profile).
5. An **adapted lesson** with suitable access supports (AAC/audio/keyboard,
   readable hints) — reusing the real lesson-shell render, with **no answer
   keys in the rendered synthetic payload** (see A06 note below).
6. A **factual session summary** and what may change next.
7. A **second support configuration** to explain adaptation without implying
   stereotyped needs from a diagnosis.
8. Syllabus/weekly-plan alignment with clear provenance **only where the
   product actually supports it**.

## 2. Rendering + data contract
- Compose the tour inside `GtmSubPage` via its `children`/`afterSections` slot
  (light adaptation; keep the scaffold).
- Reuse `ProfileToLessonExample` (`components/marketing/home/ProfileToLessonExample.tsx`).
- Provide a **data fixture contract**: a typed synthetic profile + lesson using
  the real product field names, every field visibly labeled "Example".
- Remove the "why there is no video here yet" prose (`gtm.tour` i18n) and any
  "one sitting" / fixed-duration language; reframe to point at the
  profile → reason → adapted-lesson example with breaks/resume.

## 3. A06 dependency (why the synthetic payload must be key-free)
The tour must NOT ship real lesson scoring keys in any client-reachable
contract. This is the same invariant A06 (C04) now enforces for live lessons
(2026-09-21 remediation ledger): the wire `Lesson` is
`projectLessonForClient(stored)` and the right answer reaches a renderer only
through `AnswerResponse.reveal` on a solve-together verdict. The tour fixture
is authored WITHOUT correct-choice flags/answers/rubric — run it through
`projectLessonForClient` in a test so a future edit cannot reintroduce one —
and its "reveal the answer" affordance renders a synthetic `AnswerReveal`
through the same `ChoiceGrid`/`OrderList` `reveal` prop the live shell uses,
never a key read off the step.

## 4. States & a11y
Mobile/desktop layouts; captions/transcript if any media is used;
keyboard + screen-reader alternatives for the interactive walkthrough; reduced
motion; a clear return to the existing Free/signup path. No invented measured
progress, clinical result, mastery-from-assisted-work, testimonials, or
features absent from the backend.

## 5. Acceptance criteria
- A parent can inspect a result → recommendation → adapted-lesson sequence
  before account creation, with provenance labels visible.
- No fixed-duration/"everyone finishes in one sitting" claim; breaks/resume
  explained.
- A drift checklist keeps the demo from claiming capability the backend lacks
  (tie fixture fields to real product fields).
- Demonstration is product evidence, not clinical efficacy.
