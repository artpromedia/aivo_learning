# AIVO Day-One Adaptive Learning — Design Handoff v3

**Interactive references (canonical, self-contained copies in `designs/` — open `designs/AIVO Day One.dc.html` directly in a browser):**
- `AIVO Day One.dc.html` — desktop 1440 super-app, all five roles behind the role switcher, every screen fully wired (states, receipts, drawers).
- `AIVO Day One Mobile.dc.html` — phone 390 + AIVO Pad compositions of the critical flows.

**Mission.** One intelligent learning companion — never 14 unrelated chatbots. The Adaptive Intelligence Engine is the pedagogical brain; models are replaceable workers behind governed aliases. No UI ever implies a model decides mastery, diagnosis, eligibility, placement, or entitlement.

## Non-negotiables carried through every screen
1. Never shame the learner ("Let's test an idea", "We added a little more support", never wrong/low/misconception).
2. Access ≠ ability — curriculum target, reading demand, and mastery are visually separate everywhere.
3. Uncertainty is visible — enough-evidence / early-signal / checking / not-enough / stale / unavailable / degraded are designed states, never 0%, red, or blank.
4. Explain without exposing internals — no provider names, digests, rankings, raw IEP text, keystrokes.
5. Every action has a real state + durable receipt (OP-/PR-/IQ-/CE-… ids in the prototype).
6. Learner agency within safe bounds — choice slots, response modes, interests; required work and supports are not removable.

## Source of truth
- Visual + interaction truth: the two .dc.html files (inline styles use AIVO tokens from `packages/brand` values: primary #7C3AED, Fredoka/Nunito, slate neutrals, rounded-3xl cards).
- Logo: real asset `assets/aivo-logo-{purple,white,dark}.png` (from brand package) — never a redrawn mark.
- Contracts & slicing: this folder. Implementation targets are real paths from artpromedia/AIVO-LEARNING-ENTERPRISE-READY@main.

## Reading order
01-INFORMATION-ARCHITECTURE → 03-STATE-VOCABULARY → 20-DATA-CONTRACT-MAP → 21-DESIGN-SLICE-MANIFEST (+ design-slices.json) → 22-FRONTEND-ARCHITECTURE-AND-FILE-MAP → 26-IMPLEMENTATION-SESSIONS → 28-CLAUDE-CODE-BACKEND-DEPENDENCIES → 29-RELEASE-GO-HOLD-MATRIX.

## Honest status
Design: complete and prototype-verified across all five roles. Code: `code-slices/` ships 00-FOUNDATIONS + LEARNER-TODAY-01 + LEARNER-WHYTHIS-02 + LEARNER-RETENTION-03 as complete, patch-ready repo mirrors (**CODED, NOT VERIFIED** — run TEST-COMMANDS in-repo); every other slice is **DESIGNED ONLY** with its coding order in 26-IMPLEMENTATION-SESSIONS. Backend blockers live in 28-…; no check is claimed that hasn't run.
