---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Handoff: Recovery & Access States (D01)

## Overview
This package specifies the **missing recovery and access states** for the AIVO Learning web app, per design prompt **D01** in the 21 Sep 2026 recheck pack. It covers five domains — Learning evidence sync, Messaging access/draft safety, IEP exact-change binding, Safety operations, and Enquiries + sales inbox.

These states sit on top of the durability/authorization contracts produced by the backend prompts **C02, C04, C07, C09, C12**. The goal is **only the missing states** — not a new brand, pricing, marketing composition, or application shell. Those exist already and must be preserved.

Repository: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`, pinned at `main @ 7718f65e1019487dcd40af540616ff2fd46b6feb`.

## About the Design Files
The bundled `Recovery & Access States.dc.html` is a **design reference created in HTML** — an annotated state board (a "spec board"), not production code to copy. It renders every state in a faithful mock of the real component and pairs it with a spec panel (state name, trigger, server evidence field, a11y notes).

**Your task is to implement these states in the existing codebase** — the Next.js 15 / React 19 web app (`apps/web`) and, where parity applies, the Expo/React Native app (`apps/mobile`) — using the app's established patterns: `next-intl` translation keys (no hardcoded copy), the existing `Result`/`useResult` data layer, the `states/` primitives (`EmptyState`, `ErrorState`, `Loading`, `FieldError`), `ThreadBanner`, `ConsentControl`/`AmendmentChangeCard`, and the design tokens in `packages/design-tokens`. **Do not ship the HTML.** Reuse the existing components and server reason codes; extend them for the missing states rather than building parallel ones.

The board opens directly in a browser (it is a self-contained Design Component); open `Recovery & Access States.dc.html` to see all states. It is a visual/annotation reference — there are no live transitions.

## Fidelity
**High-fidelity for visual language and copy intent; specification-level for behavior.** Colors, type, radii, spacing, and tone match the AIVO design system exactly and can be reused verbatim. The state *logic* (triggers, evidence fields, transitions) is specified in prose and must be wired to the real contracts from C02/C04/C07/C09/C12 — the board does not call live services.

## Guiding principles (apply to every state)
- **No invented success.** A state renders as done/verified/delivered **only** from a server-confirmed field — never optimistically from a click.
- **Honest distinctions.** Revoked ≠ expired; duplicate ≠ conflict; delivered ≠ acknowledged; awaiting-verification ≠ verified mastery.
- **Calm, brief, blame-free copy**, sentence case, second person to parents. No medical/diagnostic claims; no model/provider internals in customer copy.
- **Never leak private data.** No crisis text, no another-recipient's state, no foreign plan metadata, no learner data on the marketing/sales path. Infrastructure diagnostics are gated to support/operator roles only.
- **Accessibility.** `role="status"`/`role="alert"` as noted, focus management on failure, meaning never by color alone (glyph + word), reduced-motion honored, ≥44px hit targets.

---

## Screens / States

### 1 · Learning — lesson evidence sync
Component: `apps/web/src/lib/lesson-shell/useLessonSession.ts` (+ lesson-shell render). Contract: **C04**.

| State | Trigger | Server evidence | Copy | A11y |
|---|---|---|---|---|
| Received / saved | Attempt + state + receipt committed together | `answer.status="committed"`, `receiptId` present | "Your answer is safely saved. You can keep going." | `role="status"` `aria-live="polite"`; glyph + word |
| Awaiting verification | Offline / unverified work | `verdict=null`, `awaiting_verification=true` | "Saved on this device. We'll confirm it once you're back online." | Static glyph (no spinner under reduced-motion); never canonical mastery |
| Retryable sync failure | Lost response | stable `attemptKey`; replay returns original receipt | "Your work is safe — we couldn't sync it. Try again when you're ready." + **Try again** | `role="alert"` once; focus to retry button (≥44px); calm copy |
| Verified learning evidence | Server verdict + receipt resolved | `verdict.credited=true`, `receiptId` resolved | "Verified · counts toward mastery" | Pulse dot decorative (`aria-hidden`), honors reduced-motion |
| Infrastructure diagnostic (operator only) | Any internal failure | `role ∈ {SUPPORT, PLATFORM_ADMIN}` | mono diagnostic (session/attempt/receipt/outbox) | Never rendered for learner/family |

Rule: a dropped response never loses the child's work and never double-counts an attempt (idempotency key reused across transport retries).

### 2 · Messaging — access & draft safety
Component: `apps/web/src/components/parent/views/MessagesView.tsx` (`Thread`, `ThreadBanner`). Contract: **C02**.

| State | Trigger | Server evidence | Copy intent | A11y |
|---|---|---|---|---|
| Access revoked | A person removed the relationship | `403 access_revoked` → phase `blocked`, reason `"revoked"` | "Access to this conversation ended… you can't send new ones." | Composer disabled; focus moves to banner; input `aria-describedby` banner id |
| Access expired | A date passed (or absence-only) | `expiresAt < now` / absent grant → reason `"expired"` | "This conversation has expired… earlier messages stay visible." | Distinct copy from revoked; live SSE stream terminates on revoke/expiry |
| Draft preserved (learner mismatch) | Thread no longer about the composed-for child | `409 learner_mismatch` → phase `"mismatch"`, `composedFor` snapshot | "We didn't send that — it's still here. This conversation isn't about **{child}** anymore." | `role="alert"`; child name captured at send time (re-read can't rewrite it) |

Rules: no message/preview created after authority ended is shown; an unsent draft stays only in its original authorized context (composer keyed on child+scope+conversation, remounts only on a real child switch).

### 3 · IEP — exact-change & base-version binding
Component: `apps/web/src/components/family-iep/decide/FamilyConsent.tsx` + `components/iep-canonical/ConsentControl.tsx`, `AmendmentChangeCard.tsx`. Contract: **C07**.

| State | Trigger | Server evidence | Notes |
|---|---|---|---|
| Waiting (bound amendment) | Pending amendment consent | `boundChange.state="waiting"`, `base_version_number=7` | Exact change (from→to) above verbatim consent text; two equal buttons → one route; no default |
| Stale reference | Base version no longer active | `boundChange.state="stale"`, `baseVersionId ≠ activeVersion.id` | Explain + safe return to current record; preserve half-written revoke reason across refresh |
| Invalid / foreign reference | Unbound / foreign / older service | `boundChange = null`; version number omitted, never guessed | "The change isn't readable here" — verbatim consent text still governs; no foreign metadata |
| Decision denied | Rights transferred (e.g. 34 CFR 300.520) | `POST /consents/:id/decision` → refusal `message` + `code` | Server refusal verbatim; page never claims which case applies; never softened to fake success |

Rule: a signature is bound to one version hash — never imply a signature applied a different change. No routine lesson-approval flow.

### 4 · Safety operations — duty & delivery
Components: operator queue (map to `safety_notifications`); `apps/web/src/app/safety/notice/[reviewId]/page.tsx`, `AcknowledgeNotice.tsx`, `load.ts`. Contract: **C09**.

Operator queue row → server status: `Queued` (`status="queued"`), `Claimed · retrying` (lease held, `attempt=n`), `Provider accepted` (`status="accepted"`), `Delivered` (`status="delivered"`), `Acknowledged` (`acknowledgedAt` set), `Suppressed access` (cancelled + reason logged after authority loss → recompute recipient), `Overdue` (SLA breached → escalate), `Failed` (`status="failed"` → reconcile/retry).

Each row names the **responsible recipient** and the **next action**. Guardian notice acknowledge "done" renders only from server-confirmed `acknowledgedAt` (from the row or the ack route), never from the click.

Rules: **delivered ≠ acknowledged** (acknowledgment is an adult action; a provider 2xx alone is not proof of delivery). Authority is re-resolved at enqueue, send, notice load and acknowledge (a stored row is provenance, not a perpetual grant). Atomic lease/claim before network I/O; two drainers call the provider once; a late failure can't erase an accepted/acknowledged fact. No crisis text or reason in the notice; each delivery line is the caller's own row only; neutral page title (learner name out of browser history).

### 5 · Enquiries + sales inbox
Components: `apps/web/src/components/marketing/intake/IntakeForm.tsx`; `services/admin-svc/src/routes/leads.ts`. Contract: **C12**.

Public form:
| State | Trigger | Server evidence | Copy intent |
|---|---|---|---|
| Received | New enquiry accepted | `reference` returned, `duplicate=false` | "Request received" + reference (never "meeting booked") |
| Duplicate | Same key + same fingerprint | `200 duplicate` → original reference | "We already have this one… we didn't create a second one." |
| Changed-request conflict | Same key + changed payload | `409` conflict | "This request changed" + **Restore original** / **Send as new** |
| Timeout / unavailable | Bounded upstream timeout | `COMMS_UNREACHABLE` / `RATE_LIMITED(retryAfter)` | Inputs retained; **Try again**; email fallback only while pipeline down (no infinite spinner) |

Sales inbox extension (roles `PLATFORM_ADMIN` / `SALES` only): show **type** (Discovery / Partner), **reference**, **owner**, forward-only **lifecycle** `new → contacted → qualified → pilot → won|lost` (see `LEAD_STATUSES` / `LEAD_TRANSITIONS`), and **handoff/delivery state** (CRM handoff failed → recoverable row + retry/DLQ, never a lost lead). Edge states: **empty** (no enquiries), **unauthorized** (not sales), **unavailable** (load failed), **delivery needs attention** (failed CRM handoff queued). Empty ≠ unavailable ≠ unauthorized. Internal queue works even when the external CRM is disabled; no child data on this path.

---

## Interactions & Behavior
- **Retry / idempotency:** Learning and Enquiries reuse a stable idempotency key across transport retries; a lost response returns the *original* receipt/reference, never a second attempt/lead.
- **Focus management:** on a blocked messaging composer, focus moves to the banner; on a retryable failure, focus lands on the retry button.
- **SSE / live:** messaging streams re-validate on revoke/expiry and terminate; no later body arrives via list, poll, SSE or notification.
- **Motion:** only two subtle animations (verified pulse dot, keyframes `aivo-pulse`); both decorative and gated by the `calmMotion` tweak / `prefers-reduced-motion`.
- **Responsive:** every specimen uses `grid` with `repeat(auto-fit, minmax(...))`, so state + spec stack on narrow viewports.

## State Management
Use the existing app patterns — do not add a new store:
- Learning: `useLessonSession` phases (idle → pending → committed/awaiting/failed/verified) keyed by stable `attemptKey`.
- Messaging: `SendPhase` union (`idle | pending | failed | mismatch | blocked`) + `useStaleFallback`; selection reset on child/scope switch.
- IEP: `ConsentWire` rows via `useResult`; decisions applied only from the server response row (`applyServerRow`), then chain re-read.
- Safety: `safety_notifications` status transitions + lease/claim; ack from server-confirmed timestamp.
- Enquiries: `Phase` union (`idle | sending | received{reference,duplicate} | failed | rateLimited | unavailable`) + one idempotency key per mounted form; add a `conflict` arm for C12's 409.

## Design Tokens
From `_ds/.../colors_and_type.css` (mirror of `packages/design-tokens`):
- **Primary** `#7C3AED` (violet), primary-dark `#5B21B6`, gradient `linear-gradient(135deg,#7C3AED,#5B21B6)`
- **Secondary** cyan `#06B6D4` · **accent/warning** amber `#F59E0B` · **success** emerald `#10B981` · **error** `#EF4444` · **info** `#3B82F6`
- **Neutrals** slate 50–900; text `#0F172A`/`#1E293B`, secondary `#64748B`, muted `#94A3B8`; borders subtle `#F1F5F9`, default `#E2E8F0`
- **State tints** emerald `#ECFDF5`/`#A7F3D0`; amber `#FFFBEB`/`#FDE68A`; red `#FEF2F2`/`#FECACA`; violet `#F5F3FF`/`#DDD6FE`
- **Type** headings **Fredoka** 400–700; body **Nunito** 400–800; mono **JetBrains Mono**
- **Radii** cards 16–24px, pills/CTAs 999px, inputs 12–13px · **shadow-sm** `0 1px 2px rgba(15,23,42,.05)` · **shadow-purple** `0 25px 50px -12px rgba(88,28,135,.4)`
- **Spacing** 4px base (4/8/16/24/32/48)

## Assets
None external. UI glyphs are simple inline marks / the codebase's lucide + inline stroke SVGs (Check, Clock3, Lock, Send, AlertCircle, Info, ShieldCheck, RefreshCw). Fonts load from Google Fonts (Fredoka, Nunito, JetBrains Mono). No images.

## Files
- `Recovery & Access States.dc.html` — the annotated state board (open in a browser).
- `_ds/aivo-learning-design-system-.../` + `support.js` — the design-system bundle the board loads (tokens, type, runtime). Reference for token values; in the app, use `packages/design-tokens` instead.
- Source components to extend (in the repo, not this bundle) are listed per domain above.
