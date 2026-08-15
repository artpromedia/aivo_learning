# Platform Admin — EduCore Production Acceptance Verification

Verification of `design_handoff_aivo_educore/06-ACCESSIBILITY-AND-ACCEPTANCE.md`,
"Claude Code acceptance checklist" items 1–12, against
`apps/platform-admin` as of this branch. Paths below are relative to
`apps/platform-admin/` unless prefixed. Verdicts:

- **IMPLEMENTED** — client behavior exists at the cited file:line, exercised by tests where noted.
- **SERVER-SIDE** — the guarantee can only be enforced by a backend; the client
  carries the honest mirror plus a code comment naming the enforcing server path.
- **OPEN** — not implemented and not excusable; listed honestly.

Suite status at verification: **505 tests / 49 files passing**
(`npx vitest run`), both tsconfigs clean (`pnpm typecheck`).

---

## Item 1 — Role-filtered nav; auditor sees ReadOnlyPill and zero mutation controls

**IMPLEMENTED (client) + SERVER-SIDE route gate.**

- Nav is filtered server-side before render: `src/lib/rbac/nav.ts:11`
  (`navForRole`), documented as the only entry at
  `src/components/nav/platform-admin-nav.ts:14` and
  `src/lib/auth/console.ts:17`.
- Route gate: `requireConsole` at `src/lib/auth/console.ts:71-77` redirects
  when the role cannot see the console or lacks the permission. Every one of
  the 22 model-ops pages calls it with its own navKey (verified page-by-page;
  all 13 navKeys match `src/components/nav/platform-admin-nav.ts:51-63`).
- Auditor: capability table pins auditor to `audit.read` only —
  `src/lib/rbac/__tests__/model-ops.test.ts:34-38` ("sees everything, mutates
  nothing"). Read-only rendering: `ReadOnlyPill`
  (`src/components/ui/StatStrip.tsx:87`) rendered when `!canManage`, e.g.
  `src/app/platform/model-ops/page.tsx:73`. Mutation affordances use the
  shared `GatedButton` (`src/components/intel/IntelActions.tsx:21`) —
  dim-never-hide per the conventions contract; arming/confirm is additionally
  capability-gated so a dimmed control never mutates.

## Item 2 — Source + read time on every metric; failed read renders "Unavailable — It is not zero." with Retry; unknown wire shape → unavailable, never empty table

**IMPLEMENTED.**

- Envelope: every model-ops read returns `OverviewSourceResult` via
  `readModelOps` (`src/lib/platform-api/model-ops.ts:92-118`): failed read →
  `unavailable` + reason code; adapter throw → `unavailable` /
  `adapter_error` ("unknown ≠ empty", line 115-117); true zero → `empty`.
- Adapters throw on unknown wire shapes:
  `src/lib/platform-api/model-ops-shared.ts:210,267,369,525,775` (and
  siblings) — never a silently empty table.
- Render: `UnavailableValue` with Retry —
  `src/components/ui/FreshnessBadge.tsx:103-118`; copy "This figure could not
  be read. It is not zero." at `src/copy.ts:104`. Source + read time via
  `SourceLine` (`src/components/ui/FreshnessBadge.tsx:75`) and
  `FreshnessBadge`, e.g. `src/components/model-ops/PrimaryModelPanel.tsx:93,209-210`.
- Tests: `src/lib/__tests__/model-ops-adapter*.test.ts`, render tests assert
  the unavailable state (e.g. `model-ops-consoles-render.test.tsx`).

## Item 3 — not_run / insufficient_evidence block promotion server-side AND render BLOCKING chips

**IMPLEMENTED (chips) + SERVER-SIDE (block).**

- BLOCKING chips: `src/components/model-ops/ModelOpsBits.tsx:80-110` —
  `not_run` / `insufficient_evidence` render icon + word + visible
  "· blocking" suffix, never neutral (`isTrafficBlockingVerdict`).
  Scorecard rollup: `src/components/model-ops/ScorecardDetail.tsx:96,144-147`
  ("N blocking" danger badge). Tests:
  `src/components/model-ops/__tests__/model-ops-bits.test.tsx`,
  `scorecard-detail-render.test.tsx`.
- Server-side block: promotion gates are evaluated live by model-serving-svc;
  code comment naming the enforcing path at
  `src/lib/platform-api/model-ops.ts:311-315` ("the server refuses regardless
  of what any client saw"). Client mirrors the block: unmet gates force the
  Release-Approver exception path
  (`src/components/model-ops/DeploymentsClient.tsx:368-400`,
  `ModelOpsConfirmDialog.tsx:61,111,295`), and a FAILED gates read renders
  "unknown gates are not passed gates"
  (`src/components/model-ops/DeploymentBits.tsx:219-236`), never an all-clear.

## Item 4 — DISQUALIFIED candidates show no aggregate score anywhere

**IMPLEMENTED.**

- `src/components/model-ops/BakeoffDetail.tsx:175` (disqualified banner:
  "remaining gates did not run · no aggregate") and `:285` (no column, no
  aggregate); `did_not_run` disqualifies exactly like fail
  (`ModelOpsBits.tsx:115,133`).
- Grep-style test: `src/components/model-ops/__tests__/bakeoff-detail-render.test.tsx:74-99`
  ("shows NO score for the disqualified candidate anywhere — grep-clean").

## Item 5 — Promotion confirm shows all 12 contract fields; confirm disabled until reason ≥8 + typed phrase + distinct second approver; server re-validates

**IMPLEMENTED (client) + SERVER-SIDE (re-validation).**

- 12 fields (spec 08 list) in the promotion confirm
  (`src/components/model-ops/DeploymentsClient.tsx:322-361` + gates block):
  current → proposed stage (body, :325-327), unmet gates listed FIRST red
  with measured values (`DeploymentBits.tsx:203-260`), scorecard ref (pin
  :333), soak evidence / incident count / SLOs
  (`DeploymentBits.tsx:239-246`), affected tenants (:344-346), affected
  tutors (:339-342), fallback behavior (`ACTION_COPY[action].impact` /
  recovery, :329-330), rollback target (pin :334), required approvers
  (`requireSecondApprover`, :353), resulting audit event (pin :335).
- Arming: reason floor `MODEL_OPS_REASON_MIN_CHARS = 8`
  (`src/lib/platform-api/model-ops-shared.ts:31,688`), typed phrase
  (`:692`), distinct second approver (`:702`,
  `second_approver_not_distinct`); confirm stays disabled until all blockers
  clear (`ModelOpsConfirmDialog.tsx`, tested in
  `model-ops-confirm-dialog.test.tsx`).
- Server re-validation: comment at `src/lib/platform-api/model-ops.ts:311-315`
  and `ModelOpsConfirmDialog.tsx:289` ("the server refuses self-approval");
  reason floor "server enforces 8" (`model-ops-shared.ts:30`).

## Item 6 — Every mutation writes an audit event (actor, role, before/after, reason, correlationId); receipt renders from response only

**IMPLEMENTED (receipt-from-response) + SERVER-SIDE (event write).**

- Receipt renders ONLY from the server response:
  `src/components/model-ops/DeploymentsClient.tsx:303-317` — receipt is
  `res.data?.receipt` or null; a response without a receipt block renders the
  honest "no receipt" copy (`src/copy.ts:306`), never a synthesized receipt.
  Same pattern in `ArtifactActionsClient` / `EvaluationActionsClient` /
  `CampaignsClient` / `RoutingClient`.
- The audit-event write itself is the backend's (model-serving-svc /
  audit-svc); the client contributes the named audit event (confirm pin,
  `DeploymentsClient.tsx:335`), the mandatory reason, and renders the
  service's events verbatim with actor/role/before→after/correlationId in the
  Audit console (`src/components/model-ops/AuditClient.tsx:195`,
  `model-ops-shared.ts:994-1033`). Platform-side high-risk audit machinery
  with before/after + ack contract: `src/lib/auth/audit.ts:43-44,81-82`.

## Item 7 — Kill/rollback reachable in ≤2 clicks from Overview and Deployments; never behind a promotion-gated path

**IMPLEMENTED.**

- Deployments: kill + rollback ride EVERY deployment card
  (`src/components/model-ops/DeploymentsClient.tsx:250`), and open the
  confirm directly with NO gates read (`:363-366` — "straight to the
  confirm"), vs promotions which fetch gates first (`:368`). Card-level rule
  documented at `src/components/model-ops/DeploymentBits.tsx:86` ("never
  behind a promotion gate") and in copy
  (`src/copy.ts` `ladderKillRollbackRule`).
- Overview: one click to Deployments
  (`src/app/platform/model-ops/page.tsx:214`), one click on the card's Kill —
  2 clicks total; the overview deployments tile also surfaces
  `killSwitchEngaged` state (`page.tsx:221`).

## Item 8 — Routing schema rejects sensitive-attribute predicates; no client-supplied model override parameter exists in any API

**IMPLEMENTED (client mirror + absence) + SERVER-SIDE (schema).**

- Closed predicate allowlist, sensitive attributes unrepresentable, unknown
  attributes fail closed:
  `packages/aivo-intelligence-contracts/src/educore-production.ts:764,1015-1019`
  (`ALLOWED_ROUTING_PREDICATE_ATTRIBUTES`, `validateModelRoutingPolicy`);
  client mirror `src/lib/platform-api/model-ops-shared.ts:2255,2279-2292`
  (`ROUTING_PREDICATE_ALLOWLIST`) so the rejection is visible before the
  round trip; the server validator's rejection renders verbatim
  (`src/components/model-ops/RoutingClient.tsx:41-45`).
- No model-override parameter: grep across
  `src/lib/platform-api/*.ts` and `src/app/api/**` finds no
  `modelOverride`/`force_model`/equivalent in any request builder — the
  invariant is stated at `RoutingClient.tsx:45-47` ("No client-supplied model
  override exists in any serving API"). The serving API surface itself is
  server-owned (services/model-serving-svc `routes/invoke.py` takes no model
  parameter from callers — binding rows decide).

## Item 9 — IEP-class task routes refuse artifacts lacking current IEP certification regardless of canary percent

**SERVER-SIDE, with honest client mirror.**

- Enforcing server path: `services/model-serving-svc/src/model_serving_svc/educore_contracts.py`
  (`IEP_TASK_CLASSES` :238, routing validation "IEP task classes can never
  name a specialist route" :20, :348) — the gateway routes IEP task classes
  only to a certified artifact.
- Client mirror: IEP task classes render "—" for specialist with the
  validator-enforced note (`src/components/model-ops/RoutingClient.tsx:91,123-126`);
  the ladder states "IEP-class routes ignore canary percent entirely —
  certified artifact only" (`src/copy.ts` `ladderIepIgnoresCanary`, rendered
  at `src/components/model-ops/DeploymentsClient.tsx:133,154,175`); the IEP
  Agent verdict is a separate, stricter certification — never a 15th tutor
  (`src/lib/platform-api/model-ops-shared.ts:1252-1254,1353`).

## Item 10 — "N tutors ready" computed from exact per-tutor states; 12/14 renders as "12 of 14"

**IMPLEMENTED.**

- Exact-count claim built from per-tutor verdicts only:
  `src/lib/platform-api/model-ops-shared.ts:1350-1387` ("12 of 14 pass" — the
  word "all" is never asserted, not even at 14 of 14; a tutor with no served
  verdict is blocking, not a gap). Banner:
  `src/components/model-ops/TutorReadiness.tsx:177-178`. Confirm dialog
  affected-tutors line uses `X of 14`
  (`src/components/model-ops/DeploymentsClient.tsx:340`).
- Tests: `src/components/model-ops/__tests__/tutor-readiness-capacity-render.test.tsx`.

## Item 11 — Learner/parent surfaces never receive provider names, digests, GPU or ranking data (response allowlist test)

**SERVER-SIDE — not enforceable from platform-admin; truthfully out of this app's reach.**

- platform-admin is the internal control plane served only at
  admin.aivolearning.com behind Cloudflare Access
  (`apps/platform-admin/package.json` description); it serves no learner or
  parent surface, so no client-side control here can satisfy this item.
- Code comment naming the enforcing server path added at
  `src/lib/platform-api/model-ops.ts:81-90`: the serving chain
  (`services/model-serving-svc/src/model_serving_svc/routes/invoke.py`
  returns plane-internal attribution only to calling backend services) and
  the learner-facing apps' own BFF response shaping. The response-allowlist
  test belongs to those surfaces. **The allowlist test itself does not exist
  in this repo's learner-facing apps as far as this verification could
  find — that residual gap is OPEN outside apps/platform-admin's scope.**

## Item 12 — Failed audit delivery blocks further high-risk operations until acknowledged

**IMPLEMENTED.**

- Delivery status machine: `src/lib/auth/audit.ts:14-24,97-135` —
  `confirmed` requires an audit-svc ack id; `failed` is "the state that
  blocks further high-risk ops until acknowledged" (:103), contract
  `highRiskAllowedAfter` in `@aivo/admin-contracts`
  (`src/lib/auth/receipts.ts:14` persists the block across sessions, not
  just the tab that saw the failure).
- Render: `src/components/ui/OperationReceipt.tsx:146-154` — "audit.failed
  is not a footnote: it blocks the operator's next high-risk action";
  blocking copy `src/copy.ts:94` (`COPY.audit.blocked`).
- Tests: `src/lib/auth/__tests__/audit-delivery.test.ts` (ack required — a
  202 without an id is `delayed`, not confirmed),
  `src/lib/auth/__tests__/receipts-delivery.test.ts`.

---

## Cross-cutting checks (task 4)

- **requireConsole navKeys**: all 22 model-ops pages call `requireConsole`
  with the navKey matching their route in
  `src/components/nav/platform-admin-nav.ts:51-63` (13 keys; detail pages
  reuse their console's key). No mismatches.
- **Z-index ladder** (audit doc: Drawer 95/96, ConfirmDialog 100, top-level
  confirms/menus 110/111): model-ops reuses `ui/Drawer` (95/96); overlays
  slot between — `AuditClient` verify dialog 100/101, `CampaignWizard`
  confirm 105, `ModelOpsConfirmDialog` 110. No overlay renders under a
  drawer it must cover; no new parallel drawer was forked.
- **No fixtures in model-ops feeds**: `grep -ri fixture
  src/lib/platform-api/model-ops*` matches only the prohibition comment
  (`model-ops.ts:78`). No fixture data path exists for any model-ops read.

## Verification environment note

Items marked SERVER-SIDE are asserted from contract + service source reading,
not from a running environment: in a node/vitest run the backends are absent,
so every feed truthfully resolves `unavailable`/`not_configured` — which the
render tests pin as the correct state.
