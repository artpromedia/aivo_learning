# 12 — State Models

Extends the unified 22-state taxonomy (design_handoff_unified/04) — admin surfaces reuse those ids and add the admin-specific set below. One `packages/state-contract` const list covers both.

## Admin permission states (gap A)

| id | Trigger | Presentation | Exit |
|---|---|---|---|
| `perm.baseline` | Full role access | Normal chrome | — |
| `perm.narrowed` | Grant subtracts navKeys | "Custom access" chip + self-view list | Grant change |
| `perm.readOnly` | Read access level | ReadOnlyNotice + zero mutating controls (absent, not disabled) + "What could Manage do?" | Role change |
| `perm.noConsole` | No access | Console absent from nav; direct URL → non-disclosing denied page (platform) / PermissionDenied (customer) | — |
| `grant.expired` | Time-boxed grant lapsed | AccessRevoked panel + "Request renewal" | Re-grant |
| `grant.revoked` | Revoked mid-session | Next request 403 → cached sensitive content replaced by AccessRevoked | — |
| `perm.changedWhileOpen` | 403 on previously-OK call | Inline banner + controls disabled + "Reload with current access" | Reload |
| `stepup.required` | High-risk op w/o proof | Shield-marked button → StepUpDialog | Verify |
| `stepup.active` | Valid proof | Topbar chip + countdown | Expiry |
| `stepup.expired` | Proof lapsed mid-flow | Dialog reopens, form preserved | Re-verify |
| `env.wrong` | Op not valid in this environment | Blocking explain panel w/ env chips | Switch env |
| `impersonating` | Operator acting as user | Persistent red band (both apps) + acting-for on every receipt | End session |
| `actingFor` | Support acting on behalf (non-session) | Amber "on behalf of {org}" chip on the action + receipt | Complete |
| `breakGlass` | Emergency access | Global amber band + incident ref + dual-logging note | Expiry |

## Data honesty states (gap B)

`data.live` · `data.stale {asOf}` · `data.partial {missing sources}` · `data.estimated {methodology}` · `data.unavailable {retry}` — rendered by FreshnessBadge/DataQualityBadge + per-widget states; a failed read is NEVER a zero; estimated never unlabeled.

**IMPLEMENTED end-to-end on the customer dashboards** as the shared 8-state
read contract `AdminReadState` in `packages/admin-contracts/src/dashboard.ts`:
`ok` · `empty` · `stale` · `partial` · `estimated` · `not_configured` ·
`permission_limited` · `unavailable`. Every source read resolves to an
`AdminSourceResult` envelope (state, data-null-when-unreadable, source name,
`readAt` vs `sourceAsOf`, missingSources, reasonCode); the backend read
models emit per-source envelopes (`services/admin-svc/src/lib/source-read.ts`,
district/school overview `sources` maps) and the web dashboard projects them
through to every KPI/panel/queue card (`AdminProvenance` renders the state
word + source + read time + data age). Binding rules, all test-pinned
(`services/admin-svc/tests/overview-honesty.test.ts`,
`apps/web/src/lib/admin-dashboard/__tests__/registry.test.ts`): a failed read
renders its state word, never 0; no observations ≠ 0% (`empty`, gated);
`permission_limited` data stays null; derived figures inherit the weakest
input state (`worstState`) and carry methodology; read time is never passed
off as data time. Mapping to this taxonomy: `data.live`→`ok`,
`data.stale`→`stale`, `data.partial`→`partial`, `data.estimated`→`estimated`,
`data.unavailable`→`unavailable`, plus the two states this vocabulary lacked
— `empty` (successful zero, still countable) and
`not_configured`/`permission_limited` (identifiably absent vs refused, both
number-free). Full contract: `docs/customer-admin-dashboard.md` §2.

## Mutation lifecycle (gap L)

idle · validating · stepup-required · stepup-in-progress · submitting · server-accepted · background-processing · succeeded · partially-succeeded · failed · conflict · rolled-back · cancelled · timed-out — rules in 10; receipts on every terminal state.

## Job states (imports/exports/syncs/background jobs)

queued · running {progress} · ready/succeeded · failed {errorClass, retry} · partial {per-item table} · cancelled · expired (exports) · awaiting-review (policy-flagged exports).

## Audit states (gap K)

audit.pending · audit.confirmed {ref} · audit.delayed · audit.failed {operator attention, high-risk ops blocked}.

## Reuse from unified taxonomy

loading.initial/skeleton · empty (+role-specific empties: empty roster, no schools yet, no tokens yet) · offline (customer tablet use) · stale · retry.pending · saving · sync.pending · validation.error · server.error · conflict · partial.success · success.confirm · confirm.destructive · rate.limited · session.expired (restore intended admin destination after re-auth) · invite.expired (operator + staff invites) · access.revoked.

Every console spec (05–08) names its states from THIS vocabulary; every component contract (14) lists which it renders; 16 maps each to tests.
