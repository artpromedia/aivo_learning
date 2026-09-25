# AIVO Subject-Level Learning Profile (D01) — Design Handoff v1

**Interactive reference (canonical):** `designs/Learning Profile Four Areas.dc.html` (desktop, phone native, care team, states) and `designs/Learning Profile Responsive.dc.html` (tablet + phone web, native tablet) — open directly in a browser (self-contained copy; the working file also lives at the project root). Canvas of labeled artboards; every id below is a real element id (`#1a` … `#1l`, `#0a`).

| Board | What it shows |
|---|---|
| **0a** | Current production parent web tab, recreated from `FamilyLearningProfileView.tsx` @ main with its unit-test fixture (band math 3-5, point reading 4.2). Baseline for the diff. |
| **1a** | Parent web, full shell, **point-calibrated fixture (test-only contract)**: Math 5.5 (±0.4), ELA 4.0 with Reading 4.2 (point) + Writing 3–5 (range), Speech communication profile, SEL strengths/skills/supports. Approved governing revision v3, acknowledged. |
| **1b** | Parent web, **band-only production shape**: Math range 4–6, Reading range 3–5, Writing not yet measured, Speech **deferred** (audio unsupported → AAC path), SEL **assessing**; Discovery paused after section 3; guardian ack pending. |
| **1c** | Governance & evidence-quality states in context: newer pending revision v4 banner, changes requested + receipt, **stale** Math evidence (Jul 2025), **conflicting** SEL sources kept side by side. |
| **1d** | `SubjectEvidenceDrawer` — ELA: reading vs writing, alone vs with support, what the numbers mean, evidence list, "How Aivo uses this" with backend field anchors. |
| **1e** | Native `LearningProfile` detail (deep-link target), point fixture, full scroll. |
| **1f** | Native — offline last-synced banner, band-only fixture, deferred Speech. |
| **1g** | Native deep-link failures — wrong learner · access revoked. |
| **1h** | Teacher `RoleScopedPlacementSummary` (compact table: class target · start practice at · supports in class · evidence). |
| **1i** | Therapist (SLP) discipline-scoped variant — Speech in full, academics only as access context, locked rows for fields outside the grant. |
| **1j** | Caregiver supports-only variant — supports, strengths, coverage state; no measured levels. |
| **1k** | State gallery — loading, no baseline, service unavailable + retry, pending newer revision, changes requested, superseded (409), access revoked/narrowed, stale, access barrier, conflicting evidence, offline, wrong learner, all three `PlacementPrecisionLabel` variants. |
| **1l** | Learner-facing Discovery progress — age-respectful, no grades, no gap badges. |
| **2a** | Parent web at tablet portrait (834): top bar + bottom tab bar shell, two-column cards. `designs/Learning Profile Responsive.dc.html` |
| **2b** | Parent web at phone width (390): single column, stacked facts, scrolling tabs, full-width CTA. |
| **2c** | Native tablet (iPad landscape 1024): two-pane — section rail with coverage chips + two-column content; same revisionId as web. |
| **2d** | Teacher summary at tablet (768): the 5-column table becomes one tile per area. |

## Non-negotiables carried through every screen
1. **Exactly four top-level Discovery areas**: Math, ELA (reading + writing inside), Speech/language, SEL. Science and social studies never appear as baseline progress or completion requirements.
2. **Enrolled grade ≠ curriculum target ≠ measured level ≠ instructional starting point.** All four are labeled, separate facts. The aggregate `normalizedAssessmentBand` header fact is retired in favor of per-area truth (see 20-DATA-CONTRACT-MAP).
3. **Math/ELA use academic scales; Speech and SEL use their own measures.** Speech shows communication dimensions + access mode + supports; SEL shows strengths, skills, sources/context, date, supports. No grade equivalent, emotional age, IQ or diagnostic label is ever rendered for them.
4. **Precision is honest.** `PlacementPrecisionLabel` renders *Point* only when `calibration === "point"` with finite uncertainty from a pinned calibration artifact (fixtures are explicitly marked *test-only contract*); otherwise *Range · provisional band* or *Not yet measured*. Item-count confidence is never shown as an interval.
5. **Independent vs with supports** are separate values; supported success never renders as independent mastery and never implies a whole-grade gain.
6. **Missing, sparse, deferred, inaccessible, stale, conflicting evidence stays visible** as a designed state — never a blank, a zero, a red score, or a fabricated value.
7. **Guardian acknowledgement ≠ measured placement ≠ professional/IEP review.** Parents can never type a level. Care-team input is a sourced observation, never an edit.
8. **Role projections are server-side.** Locked rows on 1i/1j mark fields the server omitted — the UI never receives-then-hides.
9. Age-respectful learner surfaces: no grade-gap badges, no shame labels.

## Source of truth
- Visual + interaction truth: `designs/Learning Profile Four Areas.dc.html` (inline styles use `packages/design-tokens` values — theme-warm parent tokens, Fredoka/Nunito, tutor colors for the four areas: Nova `#7C3AED`, Sage `#10B981`, Echo `#EC4899`, Harmony `#8B5CF6`).
- Logo: real asset `designs/assets/aivo-logo-purple.png` (from `apps/web/public/assets`).
- Contracts & slicing: this folder. Implementation targets are real paths from `artpromedia/AIVO-LEARNING-ENTERPRISE-READY@main` (reviewed against `118063bcaad1f24d44b0fc852e621af66652694c`).
- Copy: 17-COPY-DECK. Existing `parent.learningProfile.*` keys are reused where they exist; new keys are listed with proposed English.

## Reading order
01-INFORMATION-ARCHITECTURE → 03-STATE-VOCABULARY → 20-DATA-CONTRACT-MAP → 16-COMPONENT-SPECS → 21-DESIGN-SLICE-MANIFEST (+ design-slices.json) → 22-FRONTEND-ARCHITECTURE-AND-FILE-MAP → 24-ACCESSIBILITY → 26-IMPLEMENTATION-SESSIONS → 28-CLAUDE-CODE-BACKEND-DEPENDENCIES → **code-slices/README.md** → **CLAUDE-CODE-PROMPT.md** (paste-ready).

## Honest status
Design: complete and prototype-verified across parent web, native, teacher, therapist, caregiver and learner surfaces, with the full state matrix. Code: **SLICED, NOT MERGED** — `code-slices/` holds drop-in TypeScript/React/React Native for every slice (types, model + tests, 9 web components, care-team summary, native screen + components, copy fragment) mirrored to repo paths, plus `*.patch.md` for the three files that must be edited by hand. None of it has been compiled or run against the repository; `code-slices/README.md` lists what to verify first. `CLAUDE-CODE-PROMPT.md` is the implementation brief (P06 of the 23 Sep review, sliced). Backend fields marked ✱ in 20-DATA-CONTRACT-MAP depend on P01–P03/P05 landing first; until they do, components must render the typed pending/unknown states shown on 1b/1k — never simulated data.

## Caveats on the recreation (0a)
Layout, spacing, tokens and structure are copied from source. Copy strings were verified where the unit test asserts them (band range label, band explainer, "Target grade", "Current independent level", explainer titles, acknowledge outcomes, empty/unavailable titles). Header labels ("Enrolled grade", "Assessment band", "Target curriculum grade", "Version 3", "Effective …", subtitle) follow the i18n key names and should be checked against `apps/web/messages/en.json` before use as visual baselines. The sidebar encouragement copy and language-switcher control are approximations of `ParentEncouragement` / `LanguageSwitcher`.
