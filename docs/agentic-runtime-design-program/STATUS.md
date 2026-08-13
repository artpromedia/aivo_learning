# Agentic Lesson Runtime — Design Program Status

> Implementation status for the six-spec design handoff ("AIVO Runtime IA & Routes",
> "AIVO Learner Shell", "AIVO Domain Surfaces", "AIVO Parent Educator Review",
> "AIVO Tutor Operations", "AIVO Handoff & Acceptance"), written against this repo.
> The handoff's build order is five shippable phases; this ledger records what each
> phase landed and what honestly remains. Spec names `present_approved_surface` /
> `bounded_tutor_message` map to the contract-frozen `present_surface` / `say`.

## Phase 1 — Typed action states in the web shell · LANDED (scoped)

| Landed | Where |
|---|---|
| Approved status language for all 8 actions, pinned verbatim by tests | `packages/lesson-shell/src/agent-status.ts` + `learner.lesson.agent.*` (en + 9 locales) |
| Shell-wide `aria-live=polite` status line — announces only actions that actually applied | `apps/web/.../lesson-shell/AgentStatusLine.tsx` |
| `say` renders (tutor bubble, complete text, never steals focus) | `AgentSayBubble` in the same module |
| `offer_break` / `end_early` are confirm-first: two-button dialogs (≥48px, focus to "Keep going", Escape declines, decline honored without re-ask this step); agent can no longer force a break or exit | `BreakOfferDialog.tsx`, `EndEarlyDialog.tsx`, `useLessonSession.ts` |
| All 9 gate cards designed (per-state icon + warm copy + one primary CTA); resume moved into `LessonStateScreen`; offline card at prepare-time (in-lesson offline stays the continue-working banner) | `LessonStateScreen.tsx` + first test suite |
| Registry-driven identity: `shellName` (14/14) + `meterLabel` widened into `TutorShellIdentity`, hardcoded meter special-cases removed | `packages/lesson-shell/{registry,types}.ts`, both server identity builders |

Remains: `switch_modality` / `present_surface` stay `applied:false` (`server_plan_only`) —
their status strings exist but are never announced because nothing structural happens
client-side yet (TAP-12); mobile renders no offer dialogs yet (see Phase 4).

## Phase 2 — Shared pattern library · FOUNDATION SLICE LANDED

Landed: `packages/learner-ui` (`@aivo/learner-ui`) with the truthful **UnavailableCard**
(full Spec 3 §2 contract: names the thing in child terms, alternate-first CTA, honest
non-looping retry, announce-once, cause routed to ops only) and the canonical
**useReducedMotion** (OS ∪ renderProfile), adopted at three web sites (SpeakPanel
voice-unavailable, ScratchPadSurface local mode, TutorSurfaceRenderer fallback beats)
and de-duplicating three local reduced-motion implementations.

Remains: the other 8 patterns (canvas+ink, manipulative+drop-zone, sequence/timeline,
evidence board, recording+consent, playback+non-audio twin, code/calc runner, choice
board extraction, upload+privacy) and the Nova/Sage migration proof. Known gap the
audit sharpened: only the choice board registers switch-scan targets today.

## Phase 3 — Adult review extensions · SLICE LANDED

| Landed | Where |
|---|---|
| Tutor memories page: list/inspect/delete with delete-everywhere confirm, honest receipts, quiet-surface + consent-shaped empty states | `/parent/learners/[id]/memories` + `lib/api/tutor-memories.ts` (over the existing tutor-svc memories API) |
| Recommendation approvals: agent proposal types badged, **Amend…** flow against the existing `/amend` route, honest receipts (`profile_recommendation_*` + server actor/time when present) | `RecommendationApprovalsCard.tsx`, `lib/api/recommendation-approvals.ts` |
| Per-session review page: SessionSummary centerpiece + provenance from real payload fields only (never provider names), linked from the parent sessions list | `/parent/learners/[id]/sessions/[sessionId]` + `getLessonShellSummary` dual transport |

Remains (needs backend work first): tutor-actions timeline (session-scoped adult trace
read API does not exist), SessionSummary payload extensions (scaffold fading,
independent-vs-supported, evidence refs, served tier), 5-audience RBAC trimming in the
summary read routes (therapist gentle-only, district name-free DOM), evidence-filed
panel, tool-unavailability explanation, flag/override write path. Spec's `/family/*`
routes reconciled onto the existing `/parent/*` namespace.

## Phase 4 — Mobile · PREMISE CORRECTED, POLISH LANDED

The spec's premise ("mobile keeps the legacy runner") was stale — mobile has run the
canonical shell since ADR 0004. Landed: pinned ≥48px safe-area support bar in a
non-scrolling footer slot, condensed single lesson header, phone stage counter with
the full roadmap as a described list in the More sheet, **switch-scan bar hoisted into
sheet modals** (the known RN occlusion issue), AAC quick-words on phones, ≥48px chat
sheet targets, dead legacy homework pre-open removed, Maestro lesson flows rewritten
against the current shell UI (the old ones asserted retired "Beat" copy), parity
matrix row corrected.

Remains: mobile UI for the new agent break/end-early offers (the shared hook now sets
pending offers; mobile renders no dialog yet, so an unanswered offer is honored as a
decline-by-silence — matching the parity checklist's "typed action states: mobile
planned"), and typed action status/say rendering on mobile.

## Phase 5 — Tutor agent operations · CONSOLE MVP LANDED

| Landed | Where |
|---|---|
| `/platform/tutor-ops` readiness matrix: sticky tutor column, icon+word lifecycle chips (13 contract states + legend), real signals only — uninstrumented columns render "—", derived status banner, honest note that global gates are env-controlled | `apps/platform-admin/.../platform/tutor-ops/` |
| `/platform/tutor-ops/[slug]`: profile & policy, decision traces (linked rows), honestly-empty outcome tab, controls & audit | same |
| `/platform/tutor-ops/[slug]/traces/[traceId]` + new sanitized single-trace API | tutor-svc `agentOps.ts` (`TRACE_NOT_FOUND` typed 404) |
| Guarded actions for the 4 real controls (pause/resume/kill/restore): reason ≥8 chars into the audited body, typed-phrase arming for kill/restore, post-execution receipts, no fake step-up claims | `TutorControlConfirm.tsx` |
| Control-plane wiring (`tutor` service entry), nav + RBAC registration with pinned tests updated | `service-registry.ts`, nav/roles + tests |

Remains (backend first): the other 8 guarded actions (shadow/canary/traffic/rollbacks/
retire/incident/recert) need a persisted per-tutor lifecycle + rollout store (stage is
a compile-time constant today), per-tool kill switches, incident model, blast-radius
reads (live session counts), step-up token enforcement on tutor-svc ops routes, and
p95/tool-fail/outcome aggregates in the readiness payload. The spec's 11-state stage
vocabulary also needs reconciling with the contract's 13 readiness states.

## Verification (this branch)

- turbo typecheck 66/66 · turbo test 123/123 tasks green
- apps/web 1988 tests · platform-admin 226 (+ tsc) · lesson-shell 110 · learner-ui 22
  · tutor-svc 602 · learning-svc 185 · mobile 545 node + 75 jest (+ tsc)
- Guards: tutor-agent gates, adaptive no-bypass, mobile parity strict, i18n audit — all PASS
