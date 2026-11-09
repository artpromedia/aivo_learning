# Web–Mobile Semantic Parity — Production Handoff

**Design canvas:** `MobileParity.dc.html` (boards 1a–1l). **Docs:** `docs/mobile-parity-design/00–14`. Repo grounding: main @ 2026-07-30 (doc 00). Companions: curriculum-alignment and baseline-readiness packages (this project) — their mobile boards are reused where cited.

## Contract
A route is a destination plus an intent. Mobile must open the correct record, tab/mode, preserve params/query/fragment, expose the same essential reads and writes, enforce server truth, show equivalent states, and preserve context through cold start, auth, role switch, backgrounding, notification taps, and Back. Native adaptation is allowed; capability loss is not — except through the declared exception matrix (doc 03).

## Board map
1a route-intent model + gap map (P-01…P-16) · 1b link recovery & wrong-account states (11 cards) · 1c learner subviews + real gradebook + edit · 1d homework assignment session + pinned PIN handoff · 1e learner quiz by id · 1f teacher quiz workspace · 1g assignments & grade entry (tablet grid / phone cards) · 1h curriculum editor · 1i resource detail · 1j reports · 1k native onboarding (8 steps, server cursor) · 1l admin Option A/B decision + platform-exception matrix.

## Invariants (block merge if violated)
1. No deep link is silently dropped — every resolution ends in the requested record or a named recovery state.
2. No screen substitutes the first available learner/assignment/quiz/article; missing params → recovery.
3. intent.subview/mode is honored visibly or the recovery state shows; hidden tab defaults never stand in.
4. Learner identity is pinned through the homework PIN gate.
5. Status claims (Opened/Submitted/Saved/Published/Downloaded/Graded/Shared/Synced/Completed) render only from server truth (doc 08).
6. Optional adaptation, mandatory capability: creation/editing/grading/publishing/report access exist natively or carry a declared PE-x exception in nav-registry.
7. /quiz/[id] and all global routes are role-checked table entries, covered by the runtime parity audit.
8. Onboarding steps complete only on their service's truth; the cursor is server-held.
9. Grade preview is always labeled preview; conflicts are shown, never auto-resolved.
10. Recommendation adopted: admin roles ship Option B (secure web handoff) with the SPED approvals inbox as the only phase-2 native admin surface.

## Build order
P1 intent+honesty → P2 parent completeness → P3 learner destinations → P4 teacher writes → P5 admin contract (doc 14; APIs doc 12; states doc 06; truth doc 08; copy doc 10; a11y doc 09; analytics doc 11; migration doc 13).

## Acceptance
- [x] Every dynamic web route has a defined native intent; every param a consumer; query/fragment behavior defined (docs 01, 05)
- [x] Global /quiz/[id] handled (1e; doc 01)
- [x] Mapped screens open the requested record/subview; no silent substitution (1c, 1d, invariant 2)
- [x] Essential teacher writes native (1f, 1g, 1h)
- [x] Reports actionable on mobile (1j)
- [x] Native and web onboarding share the service sequence (1k)
- [x] Platform differences explicit and enforced (1l; doc 03)
- [x] Every state backed by persisted/server truth (doc 08)
