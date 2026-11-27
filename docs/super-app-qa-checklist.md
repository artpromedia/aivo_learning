---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Super-app QA checklist

Manual + automated checks for web↔super-app parity. Run against a backend with the
`*_SVC_URL` services configured (otherwise mobile serves the same fixtures web
does). Items marked **(gap)** depend on backlog work in the
[parity matrix](./super-app-web-parity-matrix.md).

## Learner
- [ ] PIN login on mobile lands in the correct tenant.
- [ ] Wrong PIN fails safely; lockout matches identity-svc.
- [ ] Regenerated PIN invalidates the old one (web regen → mobile login).
- [ ] Learner cannot reach another learner's data.
- [ ] Baseline started on web continues on mobile, and vice-versa.
- [ ] Inactive entitlement / missing curriculum show the correct blocked/fallback.

## Parent
- [ ] Same learners appear on web and mobile.
- [ ] Subscription/seat state identical across clients.
- [ ] Create learner is plan-limited identically (4th over a 3-seat plan blocked).
- [ ] Invite teacher / caregiver / therapist from mobile; appears on web.
- [ ] Accept/revoke reflected on both clients.
- [ ] **(gap)** View/regenerate a learner PIN from mobile.

## Caregiver
- [ ] Accept invite (via deep link **(gap)** or web link) → sees only that learner.
- [ ] No billing / no PIN regen / no inviting others unless granted.
- [ ] Complete assessment as invited assessor; stored with caregiver role.
- [ ] Revoked access removes learner visibility immediately.

## Teacher
- [ ] Caseload matches web.
- [ ] **(gap)** Provision a learner via the same flow as web (guardian onboarding
      + curriculum + caseload **and** classroom enrollment); guardian reaches the
      assessment.
- [ ] Cannot provision beyond license/seat limits.
- [ ] Cannot see unassigned learners or a parent's other children.
- [ ] **(gap)** Invite parent/caregiver/therapist from mobile.

## Therapist
- [ ] Assigned learners match web; no unrelated siblings.
- [ ] Goals/sessions/assessment summaries render.
- [ ] **(gap)** Write session notes; **(gap)** invite collaborators.
- [ ] No billing access; revocation enforced.

## Cross-client
- [ ] Invite sent on web accepted on mobile (and vice-versa).
- [ ] Baseline handoff both directions.
- [ ] Curriculum assigned in one client appears in the other.
- [ ] Subscription state identical across clients.
- [ ] Revoked access enforced across clients.
- [ ] **(gap)** Email/notification deep link opens the correct mobile screen.
- [ ] **(gap)** Role / learner-tenant switch without sign-out.

## Automated gates (must stay green)
- [ ] `pnpm release:gate` (23/23) — includes `check-mobile-web-parity`,
      `check-mobile-role-audit`, `check-mobile-parity-strict`, `check-ux-parity`.
- [ ] Web typecheck + identity-svc typecheck clean.
- [x] Mobile unit + shared-contract tests — `pnpm --filter @aivo/mobile test`
      (Node native type-stripping, no deps): `jwt`, `linking` (deep-link parsing),
      and `contract` (asserts the super-app re-exports web's `@/lib/api`, the §17
      endpoint surface exists, push targets the real comms backend, role-switch
      header matches `@aivo/security`, deep-link/provisioning glue is wired). 17
      tests, green.
- [ ] **(dep-gated)** Component / acceptance / E2E tests
      (`pnpm --filter @aivo/mobile run test:components`, jest-expo + RN Testing
      Library) — harness (`jest.config.cjs`, `jest.setup.ts`, smoke test +
      per-persona templates) is committed; install the dev deps to run (they don't
      resolve through this env's registry). See `jest.config.cjs`.

## Security spot-checks
- [ ] Bearer token in SecureStore, cleared on logout.
- [ ] Mobile token scoped to tenant A is rejected on tenant B resources.
- [ ] No plaintext PIN/invite token persisted or logged.
- [ ] Admin consoles unreachable from mobile.
