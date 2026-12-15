# D18 Phase A — Lookup Reads for Staff Pickers (SD-8)

**Status:** Gate B proposal companion (no product code, no migration applied).
Replaces typed UUIDs and raw JSON inputs in Codex's staff forms with narrow, type-ahead, permission-scoped lookup endpoints.

| Picker | Route | Permission | Returned fields (minimal, zero unnecessary PII) | Refusal test |
| --- | --- | --- | --- | --- |
| Operators by role (case / lead assignment) | `GET /api/admin-svc/lookups/operators?role=SUPPORT,CUSTOMER_CARE&q=` | `support.read` or `sales.read` or `platform.read` | `{ items: [{ id, displayName, role, active }] }` (no email/phone) | Inactive/deactivated staff excluded; customer token -> `403`. |
| Tenants (districts / orgs) | `GET /api/admin-svc/lookups/tenants?q=&type=district\|family&limit=25` | `tenants.read` | `{ items: [{ id, name, slug, tier, status }] }` | Non-platform token -> `403`; `limit` capped at `50`. |
| Schools within a tenant | `GET /api/admin-svc/lookups/tenants/:tenantId/schools?q=&limit=25` | `tenants.read` | `{ items: [{ id, name, districtId, status }] }` | Unknown tenant -> `404`; cross-plane customer token -> `403`. |
| Contracts / quotes | `GET /api/admin-svc/lookups/contracts?tenantId=&status=active\|pending&q=` | `sales.read` or `billing.read` | `{ items: [{ id, reference, tenantId, tenantName, status, currency, amountCents }] }` | `SUPPORT`/`MARKETING` -> `403`. |
| Subscriptions (deployment form) | `GET /api/billing/admin/lookups/subscriptions?tenantId=&engagementType=pilot\|paid` | `billing.read` or `sales.read` | `{ items: [{ id, tenantId, planId, engagementType, status, currentPeriodEnd }] }` | `MARKETING`/`CUSTOMER_CARE` -> `403`. |

**Common rules:**
- Every lookup enforces `limit <= 50`, returns `{ items, asOf }`, sets `cache-control: no-store, private`, and returns `503` on DB failure (never an empty list on outage).
- No lookup exposes family emails, learner names, or credentials.
