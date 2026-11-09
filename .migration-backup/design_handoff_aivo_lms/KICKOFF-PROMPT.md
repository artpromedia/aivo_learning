# Kickoff Prompt — AIVO Frontend Rebuild (Phase 1)

> Paste this to Claude Code, running inside the **new (empty) repo** for the AIVO frontend,
> with this `design_handoff_aivo_lms/` folder present at the repo root.

---

You are rebuilding the **AIVO Learning** frontend from scratch in this repo. The folder
`design_handoff_aivo_lms/` is the **complete, binding source of truth** — designs, contract,
mock data, states, i18n, and tokens. Where anything is ambiguous, the design files win.

## Read these first, in order
1. `design_handoff_aivo_lms/PHASE-1-PLAN.md` — the build plan you are executing.
2. `design_handoff_aivo_lms/README.md` — screen → route mapping, design tokens, asset list.
3. `design_handoff_aivo_lms/frontend-starter/README.md` — the contract + mock layer (copy it in).
4. `design_handoff_aivo_lms/BACKEND-WIRING.md` — data mapping + net-new backend.
5. `design_handoff_aivo_lms/STATE-COVERAGE.md` — which states each surface needs.
6. The specific `designs/*.dc.html` for whatever screen you build (and `StateKit.dc.html` for state UI).

## How to read the design files (.dc.html)
They are **design references, not code to ship.** Markup between `<x-dc>…</x-dc>` is the JSX to
reproduce (convert inline `style=` → Tailwind/tokens; `{{ x }}` = bound data; `<sc-if>` =
conditional render; `<sc-for>` = `.map()`; `onClick="{{ h }}"` toasts mark where a real
mutation belongs). Do NOT import `support.js` or copy the HTML — recreate in idiomatic Next.js.

## Do exactly this, in order (stop after each numbered step for review)

**Step 1 — Foundations.**
- Scaffold Next.js (App Router, TypeScript, Tailwind).
- Wire `design_handoff_aivo_lms/colors_and_type.css` tokens (the 85 `--*` vars) as the theme; load Fredoka + Nunito + JetBrains Mono. Nothing hardcoded — every color/space/radius resolves to a token.
- Install `next-intl`; load `design_handoff_aivo_lms/i18n/en.json`; wire the provider + `t()`.
- Copy `design_handoff_aivo_lms/frontend-starter/lib/` into the app (`contracts` + `api`).
- Build the primitive + **state** components from `StateKit.dc.html`: Button, Card, Input, Badge, Eyebrow, Avatar, Toast, Modal, Tabs + Loading/Skeleton, EmptyState, ErrorState, PermissionDenied, FieldError, ConfirmDialog.
- Copy `design_handoff_aivo_lms/designs/assets/` into `public/`.
**→ Show me the running app shell with tokens + a demo of each state component before continuing.**

**Step 2 — Auth + role routing.** Implement `designs/Auth.dc.html` (role-based sign-in routing to each role app); add `requireRole()` guards + the PermissionDenied state for wrong-role; parent-scoped access in the mock layer. **→ Show me sign-in routing to all five role shells.**

**Step 3 — Parent Home.** Implement `designs/ParentApp.dc.html` (the `isHome` view) in `app/parent/home`. Recipe: wire the `lib/api` calls (`listLearnersForParent`, `getLearnerEngagement`, `getMasteryMap`, `getActivityFeed`, …) → match the layout to the design → wire interactions → render all states (use `NEXT_PUBLIC_MOCK_SCENARIO=empty|error` to verify) → key every string to `parent.home.*` → diff against the `.dc.html`. **→ Show me Parent Home in all three scenarios.**

**Then** continue through the build order in PHASE-1-PLAN.md (Onboarding → LearnerProfile → Learner app → rest of Parent → Team invite → Teacher/Therapist/Caregiver → Admin → Marketing → Mobile), one screen at a time, same recipe.

## Non-negotiables
- Pixel-faithful to the designs, mapped onto the tokens. Components import data **only** from `lib/api`. Every string via `next-intl`. Every data surface renders loading/empty/error/permission per STATE-COVERAGE. WCAG 2.2 AA (focus rings, `motion-reduce`, functioning-level hit targets). Never edit `lib/contracts/types.ts` shapes without flagging it — they are the API contract for the backend port.

Begin with **Step 1** and stop for review.
