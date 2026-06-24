# 07. API and BFF contract

All endpoints below are served by `family-svc` and reachable from the web
client through `/api/bff/family-svc/...`. Every route authenticates via
`authenticateRequest` and authorizes via either an explicit ownership check
(invitation issuance, status changes) or the
`requireLearnerScopedPermission(action)` pre-handler.

## Invitations

| Method | Path                                                            | Auth                                          | Notes                                          |
| ------ | --------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------- |
| POST   | `/api/access/learner/:learnerId/invite/caregiver`               | parent ownership                              | preset or explicit permissions                 |
| POST   | `/api/access/learner/:learnerId/invite/therapist`               | parent ownership (`parent_invited`) or district admin (`district`) | source query field decides RBAC |
| GET    | `/api/access/invitations/me`                                    | authenticated                                 | invitations addressed to the caller            |
| GET    | `/api/access/learner/:learnerId/invitations`                    | parent ownership                              | invitations for one learner                    |
| POST   | `/api/access/invitations/:id/accept`                            | token + identity check                        | single-use; token hash cleared on accept       |
| POST   | `/api/access/invitations/:id/decline`                           | recipient identity                            |                                                |
| POST   | `/api/access/invitations/:id/resend`                            | original inviter                              | regenerates token + extends expiry             |
| DELETE | `/api/access/invitations/:id`                                   | original inviter                              | cancels a PENDING invitation                   |

## Grants

| Method | Path                                            | Auth                              | Notes                                         |
| ------ | ----------------------------------------------- | --------------------------------- | --------------------------------------------- |
| GET    | `/api/access/learner/:learnerId/grants`         | parent ownership                  | parent-side view of who has access            |
| PATCH  | `/api/access/grants/:id/permissions`            | granting parent                   | replaces permission set                       |
| POST   | `/api/access/grants/:id/suspend`                | granting parent                   | ACCEPTED → SUSPENDED                          |
| POST   | `/api/access/grants/:id/restore`                | granting parent                   | SUSPENDED → ACCEPTED                          |
| POST   | `/api/access/grants/:id/revoke`                 | granting parent                   | ACCEPTED/SUSPENDED/PENDING → REVOKED          |
| GET    | `/api/access/grants/:id/history`                | granter OR receiver               | append-only status history                    |

## Effective / Accessible

| Method | Path                                              | Auth          | Notes                                              |
| ------ | ------------------------------------------------- | ------------- | -------------------------------------------------- |
| GET    | `/api/access/learner/:learnerId/effective`        | authenticated | the caller's effective permission set for learner  |
| GET    | `/api/access/learners`                            | authenticated | learners the caller can see at all                 |

## Caseload

| Method | Path                          | Auth                                | Notes                                |
| ------ | ----------------------------- | ----------------------------------- | ------------------------------------ |
| POST   | `/api/access/caseload`        | district/school/platform admin      | assigns a learner to a therapist     |
| DELETE | `/api/access/caseload/:id`    | district/school/platform admin      | ends a caseload assignment           |
| GET    | `/api/access/caseload/me`     | authenticated therapist             | the caller's active caseload         |

## Catalogue

| Method | Path                       | Auth                | Notes                                                  |
| ------ | -------------------------- | ------------------- | ------------------------------------------------------ |
| GET    | `/api/access/catalogue`    | authenticated       | permission catalogue + presets — used by the invite UI |

## Pre-handler usage in protected reads/writes

Routes that read or mutate learner data should be migrated from explicit
`verifyParentOwnership` / `verifyTeacherAccess` checks to the new
pre-handler. Example:

```ts
app.get(
  "/api/family/iep/:learnerId/progress",
  {
    preHandler: requireLearnerScopedPermission("caregiver.support_plan.view", {
      resourceCategories: () => ["clinical"],
    }),
  },
  async (request, reply) => {
    // request.policy.grantId is the active grant, if any
    // ...read using runScoped(claims, ...) as today
  },
);
```

The pre-handler emits `ACCESS_DENIED` audit events on denial and stamps
`request.policy` on success.

## BFF surface

No BFF-level changes beyond the existing catch-all at
`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`. The web client uses
the existing identity injection — the new endpoints are reachable today
without any BFF code change.
