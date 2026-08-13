# Agentic Lesson Runtime — Design Program Status

> Implementation status for the six-spec design handoff ("AIVO Runtime IA & Routes",
> "AIVO Learner Shell", "AIVO Domain Surfaces", "AIVO Parent Educator Review",
> "AIVO Tutor Operations", "AIVO Handoff & Acceptance"), written against this repo.
> The handoff's build order is five shippable phases; this ledger records what each
> phase landed and what honestly remains. Spec names `present_approved_surface` /
> `bounded_tutor_message` map to the contract-frozen `present_surface` / `say`.

## Phase 1 — Typed action states in the web shell · LANDED

| Landed | Where |
|---|---|
| Approved status language for all 8 actions, pinned verbatim by tests | `packages/lesson-shell/src/agent-status.ts` + `learner.lesson.agent.*` (en + 9 locales) |
| Shell-wide `aria-live=polite` status line — announces only actions that actually applied | `apps/web/.../lesson-shell/AgentStatusLine.tsx` |
| `say` renders (tutor bubble, complete text, never steals focus) | `AgentSayBubble` in the same module |
| `offer_break` / `end_early` are confirm-first: two-button dialogs (≥48px, focus to "Keep going", Escape declines, decline honored without re-ask this step); agent can no longer force a break or exit | `BreakOfferDialog.tsx`, `EndEarlyDialog.tsx`, `useLessonSession.ts` |
| All 9 gate cards designed (per-state icon + warm copy + one primary CTA); resume moved into `LessonStateScreen`; offline card at prepare-time (in-lesson offline stays the continue-working banner) | `LessonStateScreen.tsx` + first test suite |
| Registry-driven identity: `shellName` (14/14) + `meterLabel` widened into `TutorShellIdentity`, hardcoded meter special-cases removed | `packages/lesson-shell/{registry,types}.ts`, both server identity builders |
| **`switch_modality` is structurally real (closes GAP TAP-12 for this action)**: a pure engine derives which alternate presentations GENUINELY exist from what the template authored (visual asset → visuals-first, speakable prompt/readAloud → auto read-aloud, differing simplePrompt → simpler words; kinesthetic deliberately never — no authored variant exists and the engine never generates), applies them as a re-presented copy of the SAME step (identity/scoring untouched), or refuses honestly (`no_step`/`unknown_modality`/`already_presented`/`no_variant`). Refusal → the action stays unannounced. | `packages/lesson-shell/src/agent-structural.ts` (+17 tests), `types.ts` step `presentation`, `useLessonSession.ts` (step-id-guarded apply), `identity.ts` (`stepPromptText`, `stepVisualsFirst`) |
| **`present_surface` is structurally real**: consent-first (a surface that captures real speech asks before opening — decline is honored as `consent_required`, never announced as applied), frame-first render with a shaped skeleton, announce-once on surface-ready, ≥48px "Back to my step", UnavailableCard on load failure; partial application reports `applied:'partial'` and is never announced as success | `useLessonSession.ts` (`agentSurface` view field, `dismissAgentSurface`), `DomainSurfaceSlot.tsx` |

Remains: nothing open in this phase. (Mobile rendering of these states landed in Phase 4.)

## Phase 2 — Shared pattern library · LANDED (9/9 patterns)

Landed earlier: `packages/learner-ui` (`@aivo/learner-ui`) with the truthful
**UnavailableCard** (full Spec 3 §2 contract) and canonical **useReducedMotion**
(OS ∪ renderProfile), adopted at three web sites and de-duplicating three local
reduced-motion implementations.

Landed this round — the remaining 8 patterns, each with the Spec 3 interaction
contract (announce-once, reduced-motion aware, ≥48px targets, switch-scan seam via
`registerScanTarget`, inline CSS-var styling with no Tailwind dependency):

| Pattern | Component |
|---|---|
| Canvas + ink | `CanvasInk` |
| Manipulative + drop zone (select-then-place, never drag-only) | `ManipulativeDropZone` + `useSelectThenPlace` |
| Sequence / timeline | `SequenceTimeline` |
| Evidence board | `EvidenceBoard` |
| Recording + consent (consent BEFORE capture, ever) | `RecordingConsent` |
| Playback + non-audio twin | `PlaybackNonAudioTwin` |
| Code / calc runner | `CodeCalcRunner` |
| Upload + privacy | `UploadPrivacy` |

137 tests in the package. Honest caveats: `UploadPrivacy` enforces the consent and
privacy *flow*; EXIF/metadata stripping is a documented caller duty (the component
does not re-encode images). Migrating existing Nova/Sage web surfaces onto the shared
patterns (the adoption proof) remains open — the new patterns are consumed by the
`present_surface` slot, not yet retrofitted into legacy domain surfaces.

## Phase 3 — Adult review extensions · LANDED (scoped)

| Landed | Where |
|---|---|
| Tutor memories page: list/inspect/delete with delete-everywhere confirm, honest receipts, quiet-surface + consent-shaped empty states | `/parent/learners/[id]/memories` + `lib/api/tutor-memories.ts` |
| Recommendation approvals: agent proposal types badged, **Amend…** flow, honest receipts | `RecommendationApprovalsCard.tsx`, `lib/api/recommendation-approvals.ts` |
| Per-session review page: SessionSummary centerpiece + provenance from real payload fields only (never provider names) | `/parent/learners/[id]/sessions/[sessionId]` + `getLessonShellSummary` dual transport |
| **Session-scoped adult trace reads** (the backend the timeline was waiting on): sanitized actions + evidence for one session, adult-guarded | tutor-svc `GET /api/tutor/agent/sessions/:sessionId/{actions,evidence}` |
| **Review panels on the session page**: tutor-actions timeline, evidence-filed, scaffold fading, independent-vs-supported, served-tier provenance — each panel renders an honest empty when its source has nothing | `SessionReviewPanels.tsx`, `lib/api/tutor-session-review.ts` |
| **Summary payload extensions** (additive, old payloads still parse): `agentActionCount`, `scaffoldsUsed`, `independent{solo,supported}`, `servedTier`, `templateId`, `profileVersion`, folded at complete-time | `packages/lesson-shell/src/types.ts`, learning-svc `lesson-shell.ts` |
| **Audience RBAC trimming in both summary read routes**: family full · teacher no memories · therapist gentle-only · district name-free; audience derived from verified server identity, never query params; unknown role → district (most-trimmed) | `packages/lesson-shell/src/summary.ts` (`projectSummaryForAudience`, `summaryAudienceForRole`), both read routes, `GentleLessonShellSummaries.tsx` |
| Mobile per-session review screen (real parity destination, param-consuming) | `apps/mobile/src/screens/SessionReview.tsx` |

Honest caveats: in the web-local topology (in-process PGlite store) the new summary
fields are absent — the panels render their honest empties rather than pretending.
Still open: flag/override write path and the tool-unavailability explanation panel.
Spec's `/family/*` routes remain reconciled onto the existing `/parent/*` namespace.

## Phase 4 — Mobile · LANDED

The spec's premise ("mobile keeps the legacy runner") was stale — mobile has run the
canonical shell since ADR 0004. Landed earlier: pinned ≥48px safe-area support bar,
condensed lesson header, phone stage counter + roadmap list in the More sheet,
switch-scan bar hoisted into sheet modals, AAC quick-words on phones, ≥48px chat
sheet targets, Maestro flows rewritten against the current shell UI.

Landed this round — the typed agent action states on phones:

| Landed | Where |
|---|---|
| **AgentOfferSheet** — ONE bottom sheet for both confirm-first offers (break / early wrap-up): both buttons ≥56px, hardware back and scrim both mean "Keep going", decline honored without re-offer this step, reduced motion (profile ∪ OS) turns slide into fade, sheet hosts its own inline scan bar (the modal-occlusion hoist pattern) | `apps/mobile/src/components/lessonShell.tsx` |
| **AgentStatusLine** — polite live region, announces only applied actions, once | same |
| **AgentSayBubble** — complete utterance under "{tutor} says:", never steals focus, activating it reads the line aloud through the accommodation-aware path | same |
| Stage wiring: all four agent hook fields consumed (offers, status, say, surface state) | `TutorStage.tsx` |

Honest caveat: "a11y focus lands on Keep going at open" is pinned by a source-contract
test (the RN test environment cannot observe real platform focus).

## Phase 5 — Tutor agent operations · CONSOLE + BACKEND INSTRUMENTATION LANDED

| Landed | Where |
|---|---|
| `/platform/tutor-ops` readiness matrix: sticky tutor column, icon+word lifecycle chips + legend, real signals only — uninstrumented columns render "—", derived status banner | `apps/platform-admin/.../platform/tutor-ops/` |
| `/platform/tutor-ops/[slug]`: profile & policy, decision traces, honestly-empty outcome tab, controls & audit; `/traces/[traceId]` + sanitized single-trace API | same + tutor-svc `agentOps.ts` |
| **Persisted per-tutor lifecycle + rollout store** (stage in the CONTRACT vocabulary, `rolloutPercent`, `recertRequired`), per-tool kill switches, incident model | `packages/db` migration `0217_tutor_agent_lifecycle.sql` (+down, round-trip verified against real PG16): `tutor_agent_lifecycle`, `tutor_agent_tool_controls`, `tutor_agent_incidents` |
| **The store is REALLY consumed at runtime** — not console theater: stage gates agentic session open; percentage rollout admits by deterministic FNV-1a learner hash (sticky per learner, no coin flips); a killed tool takes the tool-error alternate path in the orchestrator | tutor-svc `tutor-lifecycle.ts` (`admitByLifecycle`), orchestrator `executeTool` |
| **Step-up token enforcement** on destructive ops: `tutor_agent.kill` / `tutor_agent.stage.write` / `tutor_agent.tool.kill` added to `HIGH_RISK_OPERATIONS`; tutor-svc verifies `x-step-up-token` (single-use jti) — no more "no fake step-up claims" caveat, the claim is now real | `packages/security/src/platform.ts`, tutor-svc `src/lib/step-up.ts` |
| Guarded actions widened: lifecycle stage moves, per-tool kill/restore, incident open/resolve, recert flag — stage-based enablement map (an action a stage forbids isn't rendered enabled), 8-item confirm contract, reason ≥8 chars into the audited body, post-execution receipts | `TutorControlConfirm.tsx`, `agentOps.ts` |

Honest boundaries (by design, not omission): there is NO global-shutdown button
(no backend exists that could honor one); `rollback_model` / `retire_adapter` are
absent (no served per-tutor artifacts exist to roll back or retire); tool-failure
rate stays "—" (decision traces do not record per-tool results); the spec's
11-state stage vocabulary is reconciled ONTO the contract's vocabulary —
`eval_failed` / `fallback_only` persist as contract `disabled` with a stored reason
rather than inventing parallel states. Still open: blast-radius live-session counts
and p95/outcome aggregates in the readiness payload.

## Verification (this branch)

- `pnpm release:gate` 43/43 PASS (zero-tolerance P0–P3) · tutor-agent gates PASS
- turbo typecheck 66/66 · turbo test 123/123 tasks green
- apps/web 2040 tests (+ tsc) · platform-admin 235 (+ tsc) · lesson-shell 137
  · learner-ui 137 · tutor-svc 627 · learning-svc 191 · mobile 562 node + 91 jest (+ tsc)
- db: migration 0217 up/down round-trip verified against a real PG16
