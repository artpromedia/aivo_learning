# Testing & QA Checklist

A feature is not "done" until it clears the gate in [`06-BACKEND-DB-WIRING.md`](./06-BACKEND-DB-WIRING.md) §6.
This checklist operationalizes it.

## 1. RBAC & multi-tenancy isolation (highest priority)
- [ ] **School-scope:** a `SCHOOL_ADMIN` token for school A is **403/404** on every `:schoolId=B` route (overview, classes, learners, learner-import, notifications, reports). *(Currently fails for classrooms/learner-import/notifications/reports — IDOR.)*
- [ ] **District-scope:** a `DISTRICT_ADMIN` for tenant A cannot read tenant B via any `/api/district/*` route or `?tenantId=B`.
- [ ] **Platform-scope:** `PLATFORM_ADMIN` cross-tenant access works **and** is audited.
- [ ] **Provisioning gates:** a `TEACHER`/`PARENT` token is rejected by `tenant-svc` create/roster routes. *(Currently fails — no role auth.)*
- [ ] **Content gates:** unauthenticated/non-admin calls to `content-cms` are rejected. *(Currently fails — unauthenticated.)*
- [ ] **Role-grant limits:** a `DISTRICT_ADMIN` cannot grant `PLATFORM_ADMIN`; `SCHOOL_ADMIN` grants only within own school.
- [ ] **SCIM/SSO provisioning** cannot create `PLATFORM_ADMIN` (already enforced — keep the test).

## 2. Step-up / MFA
- [ ] Each destructive op (`role:change`, `user:delete`, `tenant:suspend`, `user:impersonate`, `district:create`, `district:admin-mgmt`, `data:export`) **requires** a valid step-up token.
- [ ] Step-up token is **single-use** (replay rejected) and **scope-bound** (wrong scope rejected).
- [ ] With `ADMIN_ENTERPRISE_STEP_UP_AUTH` off, a prod startup assertion fails the deploy.
- [ ] MFA lockout after N failures; recovery-code path works.

## 3. Audit & compliance
- [ ] Every admin mutation writes an `admin_audit_log`/`audit_events` row with actor, scope, before/after.
- [ ] Hash-chain `verify` passes; tamper (update/delete) is **blocked** by the SQL trigger on `audit_events_v2`.
- [ ] WORM S3 object-lock retention set (7yr) on exported audit anchors.
- [ ] DSAR fulfill produces a checksummed export; erasure fan-out returns per-service counts.
- [ ] Consent ledger **persists across restart** (regression test for the in-memory bug).
- [ ] k-anonymity: analytics/research exports refuse cohorts below the minimum size.

## 4. Data-wiring (anti-mock) regression
- [ ] **No `t.raw(...)` used as data** in any admin page (lint rule); `t.raw` allowed for copy only.
- [ ] **No hardcoded KPI literals** in admin pages (lint/grep gate on `= "[0-9,$%]` in metric cards).
- [ ] `district/page.tsx` and `school/page.tsx` call the real overview endpoints (contract test asserts the request).
- [ ] A `mock-cleanup.test.ts` (port from `web-platform-admin`) asserts removal of any `MOCK_*` fixtures.

## 5. End-to-end (Playwright, per role)
- [ ] Platform: impersonate a district admin → act → end impersonation → audit entries present.
- [ ] District: invite staff (temp pw) → assign to school → deactivate; roster import → enrollments persisted.
- [ ] School: view caseload → open IEP oversight → record intervention → see it in district rollup.
- [ ] Billing (Phase 4): quote → contract → invoice → seat allocation → reclaim.

## 6. Unit / integration
- [ ] Service methods: tenant/school scope filters present in every query (snapshot the generated SQL).
- [ ] BFF routes: auth + audit emitted for every write.
- [ ] Adapters in `@aivo/admin-api`: Zod validation rejects malformed upstream responses.

## 7. Frontend states & accessibility
- [ ] Every page renders **loading / error(+retry) / empty / permission-denied** (visual regression snapshots).
- [ ] Read-only roles (`SUPPORT`, `SPED_LEAD` off-IEP) see disabled/hidden mutating actions.
- [ ] Keyboard-only operation of tables, filters, modals (focus trap), nav.
- [ ] WCAG-AA contrast on all text + the branding color picker; screen-reader labels on tables/charts.
- [ ] Responsive: tables collapse to cards at mobile breakpoints.

## 8. Performance & resilience
- [ ] Overview pages first-paint within budget with server-component fetch + skeletons.
- [ ] Upstream-down: pages degrade to error states (not silent zeros); circuit-breaker/timeout on `viaService`.
- [ ] Roster sync mutation-cap (default 10%) blocks runaway imports; checkpoint-resume tested.
- [ ] HA: impersonation/step-up state survives a replica restart (no in-memory loss).

## 9. CI gates
- [ ] `next build` does **not** ignore TS/ESLint errors (fix the `web-platform-admin` caveat if porting its config).
- [ ] Isolation suite + step-up suite + anti-mock lint are **blocking** checks on the admin paths.
