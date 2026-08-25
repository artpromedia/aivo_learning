# Handoff: AIVO Learning — Full Product Redesign (W1–W6)

## Overview
Complete redesign of the AIVO Learning platform across six workstreams: learner home + tutor discovery (W1), the adaptive lesson shell with 14 tutor workbenches (W2), Homework Helper (W3), the staff/school/provider IEP platform (W4), the parent/family/student IEP experience (W5), and the cross-platform QA audit + matrices (W6). Target repo: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` (main).

## About the Design Files
The `.dc.html` files in this bundle are **design references created in HTML** — interactive prototypes showing intended look and behavior, NOT production code to copy. Your task is to **recreate these designs inside the existing AIVO codebase**: `apps/web` (Next.js + Tailwind), `apps/mobile` (Expo/React Native), reusing `packages/brand` tokens, `packages/learner-ui` primitives, and `packages/lesson-shell` registry. Do not ship the HTML, its inline styles, or its `support.js` runtime.

Each prototype has a **left control rail** (design-review chrome — do not implement it) that switches screens, devices (1440/1280/1194/834/390/360), support profiles (Standard / Supported / Low Verbal / Non-Verbal / Pre-Symbolic), age bands, session/data states, and accessibility QA overlays. Everything inside the device frame IS the product spec.

## Fidelity
**High-fidelity.** Colors, type, spacing, radii, copy, and interaction states are final. Recreate pixel-perfectly using the codebase's existing token system — where a value below differs from a `packages/brand` token, the token wins; flag the diff instead of hard-coding.

## How to run this with Claude Code (exact-execution contract)
Paste this as the kickoff prompt (after placing this bundle at the repo root):

```
You are implementing a completed, audited design. The bundle design_handoff_aivo_redesign/
contains six interactive HTML prototypes (open them in a browser) and this README.
Rules, in priority order:
1. RECREATE the prototypes in apps/web and apps/mobile using packages/brand tokens,
   packages/learner-ui primitives, and the canonical tutor registry (packages/brand/src/tutors.ts).
   Never invent colors, spacing, or copy — read them from the prototype files' inline styles and text.
2. HARD FAILURES (revert the change if violated): exposing implementation terms
   (canonical/legacy/iep-svc/Main Brain/cutover) in UI copy; merging consent and signature;
   rendering unavailable data as 0 or fabricating values/dates; letting the IEP Agent apply,
   consent, sign, approve, or activate; giving any signer another person's signature control;
   homework revealing an answer before hint rung 7; tutor colors used as primary action color.
3. Work in this order, one PR per step, each PR ending with the acceptance checks below:
   W1 home+discovery → W2 shell → Nova, Sage, Echo workbenches → remaining 11 workbenches →
   W3 homework → W4 staff → W5 family → parity/a11y sweep.
4. ACCEPTANCE per PR: (a) every screen/state reachable in the matching prototype's rail
   exists and matches at 1440, 834, and 390 widths; (b) all five support profiles change
   density exactly as the prototype does; (c) keyboard-only pass; (d) axe/WCAG 2.2 AA clean;
   (e) the W6 document's §1–§8 checklists for that surface all pass.
5. When the prototype and this README disagree, the prototype wins. When the prototype and
   packages/brand disagree, packages/brand wins — and report the diff.
Start by opening "W6 QA Audit & Handoff.dc.html" and reading §§9–13 (routes, permissions,
handoff buckets), then implement W1.
```

## Screens / Views
Full per-screen specs live in the prototypes; the authoritative indexes are in `W6 QA Audit & Handoff.dc.html`: §9 route-to-screen map, §10 role/permission matrix, §8 state matrix, §13 component inventory. Summary:

- **W1** (12 screens): home resume/empty/homework/offline, discovery personalized/all/loading/registry-down, tutor preview, locked tutor + request-sent/failed, Pre-Symbolic home, high-school home. EN/ES learner chrome.
- **W2** (14 workbenches × states): shared shell (identity header, 6-stage roadmap, support tray with 4-rung lesson hints, session states saved/saving/offline/reconnecting/resumed/complete) + per-tutor primitives (see W6 §4 matrix). Working scratchpad overlay (pen/eraser/clear), Muse freehand canvas, asset slots for Atlas map + Vigor demos. Early register: Pixel blocks-only, Chrono story-first.
- **W3** (16 screens): capture (6 modes) → review (pages, OCR confirm, recognition error) → plan → one-problem workspace (7-rung ladder, contextual chat, live scratchpad, break) → truthful completion. Pre-Symbolic caregiver-mediated mode. Camera/permission/offline/subscription states.
- **W4** (25 screens): 5 role homes (bulk select-mode on school queues), case workspace (5 sections), import review with confidence + bulk-accept audit, authoring with evidence-beside-field, goals with honest missing-data states, meetings, consent≠signature, gated activation, version compare, PWN, Agent panel (rail ≥1100px, bottom sheet below), 8 data/recovery states.
- **W5** (21 screens): 8 home states on a 4-step plain-language journey, goal/progress explainers, request-a-change (5 steps) + tracking, recommendation decision, meeting prep, consent → decline → signature (3 affirmations gate, own line only) → confirmation, documents, student mode, large-text/ES/loading/offline/error.

## Interactions & Behavior
- Primary CTA: violet gradient `#7C3AED→#6D28D9`, hover `→#5B21B6`, `active:scale(0.98)` (learner surfaces only), purple-tinted shadow `rgba(91,33,182,0.35)`.
- Focus: 3px `#7C3AED` `focus-visible` ring, 2px offset, everywhere.
- Motion: 300ms ease-out lifts; honor `prefers-reduced-motion` + in-app toggle; Pre-Symbolic motion budget = 0.
- Drag alternatives always: ↑↓ buttons (Pixel blocks, Compass steps), tap-to-place (Lingua, Atlas).
- Hint ladders: lesson = 4 rungs; homework = 7 rungs (restate → what's known → what's asked → representation → first step → worked example → review attempt). Direct answers never.
- Feedback: strengths-based, specific, amber retry (never red screens), one "next step" button.
- Deep links: home mission → exact lesson run (tutor, mode, saved step); homework routes via the canonical registry only.

## State Management
Per-surface state contracts are enumerated in W6 §5 (homework item state machine: not_seen→viewed→attempted→completed / completed_with_help / skipped / saved_for_later; session capturing→reviewing→planned→in_progress⇄paused→summarized) and §6 (IEP lifecycle → allowed actions per role). Session states (saved/saving/offline/reconnecting/resumed/complete) surface in the shell header chip + banner. Data/recovery states in W4: saving, offline (queue edits), upstream-unavailable (last-good timestamp, never zeros), conflict (field-level merge), stale version (rebase), session expired (local restore), read-only (amendment path).

## Design Tokens
- Violet primary `#7C3AED` / hover `#6D28D9` / active `#5B21B6`; teal `#0891B2`; navy `#1A1A2E`; warm surface `#FAF7F4` (learner/family), `#FAFAFC` (staff); card `#FFFFFF`; ink `#1F1B16` (learner), slate `#1E293B/#0F172A` (staff).
- State tints: success `#ECFDF5`/`#A7F3D0`/`#047857`; warning `#FFF7E6|#FFFBEB`/`#F4D9A6|#FDE68A`/`#8A5A00|#92400E`; danger `#FEF2F2`/`#FECACA`/`#B91C1C`; info `#ECFEFF`/`#A5F3FC`/`#0E7490` — ratify as semantic tokens.
- Tutor identity hexes: exactly `packages/brand/src/tutors.ts` (Nova `#7C3AED`, Sage `#10B981`, Spark `#F59E0B`, Chrono `#6366F1`, Pixel `#06B6D4`, Echo `#EC4899`, Harmony `#8B5CF6`, Atlas `#14B8A6`, Cadence `#D946EF`, Vigor `#22C55E`, Lingua `#0EA5E9`, Forge `#EF4444`, Compass `#F97316`, Muse `#A855F7`) — accents only, never primary actions.
- Type: Fredoka 400–700 display + Nunito 400–800 body (learner/family); Inter 400–800 (staff); JetBrains Mono (code/console). Learner body ≥13.5px, headings 20–34px by age band; staff body 12–13px.
- Radii: learner/family cards 20–28px (Pre-K larger, HS 16px), staff 12–16px, CTAs pill (999px). Touch targets ≥48px (60–96px at higher support levels).
- Spacing: 4px base; screen padding 14px (≤700px width) / 22–26px otherwise.

## Assets
- `apps/web/public/assets/`: production logos (purple/white/dark — use verbatim, never redraw, one wordmark per lockup), cloud-coach mascot, learner avatars (ava/jay/maya/noah).
- `packages/brand/assets/tutors/`: 14 tutor avatars (PNG + reduced SVG) — use verbatim.
- Needed from you (drop-in slots exist in W2): licensed East Africa map tile / interactive geo layer for Atlas; recorded movement-demo stills or video for Vigor (standing + seated variants).

## Files
- `W1 Learner Home & Tutor Discovery.dc.html` … `W5 Family IEP Experience.dc.html` — the five surface prototypes.
- `W6 QA Audit & Handoff.dc.html` — audit + matrices; §11 lists which behavior is backend-supported vs frontend-only vs new primitives vs data-contract work; treat §§1–8 as the acceptance suite.
- `support.js`, `doc-page.js`, `image-slot.js` — prototype runtime only; do not port.
- `apps/`, `packages/`, `_ds/` — assets + design-system CSS the prototypes load; tokens mirror `packages/brand`.
