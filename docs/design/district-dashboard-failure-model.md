# District dashboard failure model (2026-08 redesign)

Reference for the redesigned `/admin` failure model in apps/web — the
frontend companion to `docs/perf/district-overview-rebuild.md` (backend)
and `docs/runbooks/district-dashboard-outage.md` (flag/deployment
incidents). Screenshots: `district-dashboard-failure-model/` next to this
file (before = the warning-wall UI this redesign removed).

## The model in one paragraph

Source reads still resolve to per-source envelopes (`ok / empty / stale /
partial / estimated / not_configured / permission_limited / unavailable`,
@aivo/admin-contracts). What changed is what the CUSTOMER sees when reads
fail: results that failed for one shared reason group by `failureDomain`
into ONE parent operational incident (`deriveIncidents`), rendered as one
compact data-status banner with a real retry, a details drawer, and a
customer-safe support reference. Business priorities never carry service
failures; page health is four customer phrases, never a source census; raw
source identity (service/table names) never renders — only the
customer-safe category taxonomy.

## Where things live

| Concern | Module |
| --- | --- |
| Incident derivation, cause taxonomy, page health | `packages/admin-contracts/src/incidents.ts` |
| Envelope fields (failureDomain, retryAfterMs, contractVersion, customerSafeCategory, snapshotAt) | `packages/admin-contracts/src/dashboard.ts` |
| Customer category vocabulary (per source key) | `apps/web/src/lib/admin-dashboard/source-categories.ts` |
| Customer-safe banner projection (signature, friendly areas) | `apps/web/src/lib/admin-dashboard/view-helpers.ts` |
| Verified header identity (identity-svc memberships) | `apps/web/src/lib/admin-dashboard/tenant-identity.ts` |
| Banner + drawer + retry + live region | `apps/web/src/components/admin/dashboard/AdminDataStatusIsland.tsx` |
| Shared refresh/retry pending state | `AdminRefreshScope.tsx` |
| Health line (Current / Some data delayed / …) | `AdminPageHealthLine.tsx` |
| Per-state card semantics | `AdminPrimaryKpiCard.tsx`, `AdminPrimaryKpiGrid.tsx`, `AdminInsightPanel.tsx` |

## Decisions worth knowing

- **Deployment defects present as outages.** `capability_missing` (404
  routes), `feature_disabled` (kill switch) and `service_url_unset` reach
  the cards as `unavailable` + a non-retryable incident with a support
  reference (`failedSource` remaps them; `reasonCode` keeps the machine
  truth). A tenant capability that is genuinely not started (compliance
  evidence, seat limits, term calendar) keeps the violet setup treatment
  and never degrades page health.
- **Access is not an outage.** `permission_limited` renders access copy,
  joins no incident, and never counts against health or the drawer census.
- **Stale is visible.** A `stale` envelope renders its value with the
  amber "Data from {time}" stamp; deltas are suppressed; the banner claims
  the newest verified time. Past the backend max-stale window sections turn
  honestly unavailable.
- **The header is identity, not analytics** — resolved from identity-svc
  memberships, refined (never replaced) by the overview; the real district
  name survives an admin-svc outage.
- **Announce discipline.** One polite live region, deduped by a
  server-minted non-reversible incident signature: unchanged incidents are
  silent across refreshes; retry start/outcome announce exactly once.
- **Retry is real.** `router.refresh()` in a transition — the server
  re-executes the owning reads in place (URL + scroll preserved). One
  shared pending state disables every retry surface; cooldown honors
  upstream Retry-After (default 15 s) against click storms.
- **Diagnostics stayed.** The per-source census (`snapshotOf`) still logs
  server-side (`admin_dashboard_health` line) and rides the view model for
  telemetry/tests; the drawer shows a section-level "Sections reporting"
  count that excludes setup/access items.

## Test map

- Contracts: `packages/admin-contracts/src/incidents.test.ts`.
- Builders / scenario matrix: `apps/web/src/lib/admin-dashboard/__tests__/failure-model.test.ts`
  (+ `registry.test.ts`, `tenant-identity.test.ts`).
- Rendered-DOM hard assertions (one banner, zero warning rows, no internal
  identifiers, "No observations" never on failed panels, 7d label under
  failure): `apps/web/src/components/admin/dashboard/__tests__/dashboard-failure-ui.test.tsx`.
- Retry/announce/cooldown interaction: `.../__tests__/data-status-retry.test.tsx`.
- E2E controlled faults + axe (WCAG 2.2 AA) + viewports + retry journeys:
  `e2e/tests/ui/district-failure-model.ui.spec.ts` — run with
  `ADMIN_SVC_URL=http://127.0.0.1:4610 IDENTITY_SVC_URL=http://127.0.0.1:4610 E2E_PORT=3100`
  (the spec self-skips without the stub env; `JWT_PRIVATE_KEY` must be set
  so the BFF can mint service tokens).
- Visual goldens (16-scenario ladder subset × widths + RTL):
  `e2e/tests/ui/admin-dashboard-visual.ui.spec.ts` (E2E_VISUAL=1).

## Known limits — closed 2026-08-25

All three limits from the first cut are now implemented:

- **Offline (state 15):** `AdminDataStatusIsland` swaps to the slate
  offline banner while `navigator.onLine` is false (no retry — the control
  would be a lie), announces once, and on reconnect announces "Back online"
  and re-runs the server read automatically. The toolbar refresh disables
  while offline (`useOnline` in `AdminRefreshScope.tsx`).
- **Session expiry (state 16):** `AdminSessionGuard` polls the cache-proof
  `/api/auth/session/status` probe (90 s + on visibility/online) and mounts
  a focus-trapped `role="dialog"` over an inert page; the CTA signs back in
  with `?returnTo=` to the exact URL. Tests: `__tests__/offline-session.test.tsx`.
- **`--fg-4` contrast:** darkened `#A8A092 → #78715F` (4.85:1 on white,
  4.58:1 on the warm canvas) at the token source alongside the earlier
  `--fg-3` fix.
