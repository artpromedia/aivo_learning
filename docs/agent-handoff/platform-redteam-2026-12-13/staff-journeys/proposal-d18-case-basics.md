# Gate B Proposal 3 — Case Basics & Support Counts (D18: CS-10, CS-11, CS-13)

**Status:** Gate B proposal (no product code, no migration applied).
**Phase 0 baseline:** T12 (`c1b7db2ca`) already exposes `admin-svc`'s `total` from `adaptPage` and `readSupportPageSource`.

## 1. What the screen shows without it
- Support stat strip counts by status/priority (`open`, `escalated`, `urgent`, `closed`) are computed from the first page only rather than the whole queue.
- Cases show raw UUIDs instead of human-readable case numbers (`SUP-000123`), have no `first_response_at` / age SLA metric, and require typing raw operator UUIDs to assign a case.
- The super-admin home has no aggregated support panel read.

## 2. Smallest option (recommended)
- Add `case_number` (Postgres sequence `SUP-NNNNNN`) and `first_response_at timestamptz` to `support_tickets` (set automatically on the first customer-visible reply or staff comment).
- Add one aggregated summary read `GET /api/admin-svc/support/tickets/summary` returning `{ total, byStatus: { open, in_progress, escalated, resolved, closed }, byPriority: { low, normal, high, urgent }, oldestOpenAt, medianFirstResponseSec, asOf }`.
- Reuse the SD-8 operator lookup (`GET /api/admin-svc/lookups/operators?role=SUPPORT,CUSTOMER_CARE`) for the assignee picker.

## 3. Schema changes (Gate B)
- Sequence `support_ticket_number_seq` + additive columns on `support_tickets`: `case_number text UNIQUE`, `first_response_at timestamptz`.
- Backfill existing rows deterministically by `created_at, id` in the migration.

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `GET /api/admin-svc/support/tickets/summary` | `support.read` (`SUPPORT`, `CUSTOMER_CARE`, `PLATFORM_ADMIN`, `SECURITY`, `ENGINEERING`) | Platform-wide (counts only, zero PII) | `MARKETING`/`SALES` -> `403`; DB read error returns `503`, never zero-filled counts. |

## 5. Audit, personal data, and PR fit
- **Audit:** Read-only aggregate; no PII exposed.
- **Personal data:** None in summary endpoint (counts and aggregate durations only).
- **Fit with open PRs:** Feeds super-admin home panel (CS-13) and Codex's `SupportPage` stat strip.
