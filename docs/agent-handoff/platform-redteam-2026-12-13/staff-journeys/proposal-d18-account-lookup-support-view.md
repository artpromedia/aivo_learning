# Gate B Proposal 12 — Account Lookup & Support View (D18: CS-5, CS-7, CS-8, CS-9)

**Status:** Gate B proposal (no product code, no migration applied).
**Owner decisions applied:** Choice 1 (`PlatformShell` is the one console); Choice 7 (`CUSTOMER_CARE` has Support minus Support View); Choice 9 (Support View is case-bound with customer consent).

## 1. What the screen shows without it
- Support cannot search for a customer account/tenant/learner from a case inside `PlatformShell`.
- Starting a Support View is disconnected from the case, lacks the customer consent decision flow on the web/mobile customer surface, and does not enforce `CUSTOMER_CARE` exclusion end-to-end.

## 2. Smallest option (recommended) — building on open PRs B1, B4, B10g
- **Record search (B1):** Expose `GET /api/admin-svc/support/lookup?q=&type=account|tenant|learner` (`support.read` for `SUPPORT`, `CUSTOMER_CARE`, `PLATFORM_ADMIN`) returning minimal masked identity cards (account ID, role, tenant name, masked email unless `SUPPORT`/`PLATFORM_ADMIN` with an open `caseId`), reusing B1's indexed search query.
- **Case-bound learner context (B4):** Require `caseId` + `x-support-reason` on learner context reads (`GET /api/admin-svc/support/cases/:caseId/learner-context`), returning only the fields needed to resolve the case and logging the operator's actual reason (building on T9).
- **Support View + customer consent (B10g, CS-7, CS-8):**
  - `POST /api/admin-svc/support/cases/:caseId/support-view/request` (`impersonation.start` — `SUPPORT` & `PLATFORM_ADMIN` ONLY; `CUSTOMER_CARE` explicitly refused `403`) creates a time-boxed (30 min max) consent request bound to `caseId` + `subjectUserId` + `reason`.
  - Customer consent decision route `POST /api/family/support-consent/:requestId/decision` (`approve | deny`) verified against the authenticated parent/adult account, unlocking the read-only Support View proxy session only upon explicit approval.

## 3. Schema changes (Gate B)
- Reuse B10g's `support_consent_requests` table (or additive `case_id uuid FK -> support_tickets(id)` column if not yet linked to `support_tickets`).

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `GET /api/admin-svc/support/lookup` | `support.read` | Platform support | `MARKETING`/`SALES` -> `403`. |
| `POST /api/admin-svc/support/cases/:caseId/support-view/request` | `impersonation.start` + step-up (`impersonation:start`) | Single open case | `CUSTOMER_CARE` -> `403`; closed case -> `409`; missing step-up -> `401`. |
| `POST /api/family/support-consent/:requestId/decision` | Authenticated subject user | Own consent request only | Another user approving someone else's consent request -> `403`; expired request -> `410`. |

## 5. Audit & personal data
- **Audit:** Every lookup, learner context read, support-view request, customer decision, and support-view session start/end is audited in `audit_events` + `admin_audit_log` with `caseId`, `actor`, `reason`, `subjectUserId`, and outcome.
- **Personal data:** Learner names and family emails are returned ONLY when bound to an open case for a role holding `learner:read` / `support:read`, and never cached (`cache-control: no-store, private`).
