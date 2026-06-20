# AIVO — Design Integration Prompt (for Claude Code)

Build the AIVO frontend surfaces in `designs/` into the app. They are the **source of truth** for
layout, tokens, copy, interaction, and state. The backend is the existing pnpm/turbo monorepo —
extend, don't rebuild. Golden rule: discover before you build; no mock data, no stub, no `TODO` in a PR.

## How to read a `.dc.html`
Design reference, not shippable code. Markup between `<x-dc>…</x-dc>` = the JSX to reproduce in the
app's stack (convert inline `style="…"` to Tailwind/tokens from the design system's `colors_and_type.css`).
`<sc-if value="{{flag}}">` = a route/conditional screen (enumerate them before starting a file);
`<sc-for list="{{arr}}" as="x">` = `.map()`; `{{ x }}` = bound data; the
`class Component extends DCLogic { renderVals() }` block is **mock state/data to replace with real
service calls**; `onClick="{{ act }}"` / `{{ ack }}` / toast handlers mark where a **real
mutation/navigation** belongs — wire them, don't keep the placeholder. Do NOT import `support.js` or copy HTML.

## Per-surface workflow
1. Open the `.dc.html`; list its `<sc-if>` screens and the data each binds.
2. Map each datum to a real service call (see the `*-MAP.md` / `BACKEND-WIRING.md` docs). Flag anything net-new.
3. Build: wire data → match layout (AIVO tokens, Fredoka/Nunito, purple `#7C3AED`) → wire interactions
   to real actions/routes → render loading/empty/error/permission (StateKit) → key strings to next-intl.
4. Diff against the design side-by-side. Stop for review. Next surface.

## Priority order
1. **IepIngestion** + **IEPLifecycle** + **AivoBrain** (the special-ed + adaptive-engine moat)
2. **SpecialNeeds** + **LearnerSurfaces** (learner intervention + work surfaces — accessibility-critical)
3. **DeviceBilling** (device/MDM + international payments), **TrustSafety**, **ContentStudio**, **Integrations**
4. Core apps + onboarding + marketing if not already wired.

## Non-negotiables
- Accessibility: WCAG 2.2 AA; 5 functioning levels; reduced-motion; switch/eye-gaze/keyboard/AAC
  parity on learner surfaces; dignity-first, no dark patterns.
- Every child-record read/write is audit-logged + tenant-scoped + role-gated.
- The recommendation loop (ParentApp / AivoBrain) never auto-applies — approve/**amend**/deny is the
  gate, and an amend stores the parent's edited value as the applied change.
- IEP ingestion never auto-finalizes — extracted items land as a reviewable draft.

Start with `IepIngestion.dc.html`: enumerate its 4 phases (upload → extracting → review → draft),
propose the data model + the extraction service contract, then build. Stop for review.
