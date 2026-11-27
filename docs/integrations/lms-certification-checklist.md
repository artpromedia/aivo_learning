---
status: current
owner: integrations-team
last_verified: 2026-11-27
---

# LMS Enablement & 1EdTech LTI 1.3 Certification Checklist (PR2)

> **Production flag posture (unchanged):**
> - `AIVO_FEATURE_LTI_13: "false"`
> - `AIVO_FEATURE_CLASSROOM_SYNC: "false"`
> - `AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS: "false"`
>
> Do **not** flip these flags in production until every blocking item below is
> completed and signed off.

## 1. LTI 1.3 Core & Advantage Security (BX11 Forged-Launch Gate)

- [x] Registration-pinned JWKS verification in `services/integration-svc/src/routes/lti.ts` (`POST /api/lti/launch`).
- [x] Request body pinning (`platform_jwks_url`, `issuer`, `audience`) rejected fail-closed with `400 platform_pinning_in_body`.
- [x] Asymmetric signatures only (`RS256` / `ES256`); symmetric/unsigned tokens refused.
- [x] Single-use signed `state` and `nonce` bound to `(issuer, clientId)`.
- [x] LIS Administrator role ceiling enforced (`TEACHER` max — never grants AIVO `DISTRICT_ADMIN` or `PLATFORM_ADMIN`).
- [x] Live student-data consent check enforced on `LEARNER` launch (`lti.ts`).
- [x] Automated forged-launch regression suite green (`services/integration-svc/__tests__/lti-launch.test.ts` and `lti-server-composition.test.ts`).

## 2. LTI 1.3 Deep Linking 2.0 & AGS Grade Passback

- [x] Teacher-authenticated activity catalog (`GET /api/lti/deeplinking/activities`).
- [x] Deep-link response signing (`RS256` `LtiDeepLinkingResponse` via `POST /api/lti/deeplinking/select`) refusing body pinning.
- [x] AGS score endpoint (`POST /api/lti/ags/score`) guarded by `requireAgsScoreAccess` + tenant feature gate + deployment origin check.
- [x] Durable passback outbox & drain worker (`services/integration-svc/src/passback/worker.ts`) covered by `src/__tests__/ags-passback.test.ts` and `passback-journey.test.ts`.
- [ ] Execute 1EdTech LTI 1.3 Advantage Conformance Test Suite (Core + Deep Linking 2.0 + AGS 2.0 + NRPS 2.0) against staging and record certification ID.

## 3. Google Classroom & Canvas Instructional Sync

- [x] Google Classroom roster & coursework connectors (`services/integration-svc/src/connectors/google_classroom/`, `instructional/google-classroom.ts`) covered by `ix04-journey-google-classroom.test.ts` and `google-classroom-connector.test.ts`.
- [x] Canvas roster & coursework connectors (`services/integration-svc/src/connectors/canvas/`, `instructional/canvas.ts`) covered by `canvas-http-safety.test.ts` and `classroom-sync-routes.test.ts`.
- [ ] Complete Google Workspace OAuth verification for Classroom scopes (`classroom.courses.readonly`, `classroom.rosters.readonly`, `classroom.coursework.students`) in production project.
- [ ] Register Canvas Developer Key for each pilot district and verify OAuth redirect allow-list + grade passback round-trip in staging.

## 4. Rollout Gate Before Flipping Flags

1. Staging E2E (`e2e/tests/district-learner-adoption.spec.ts` + `e2e/tests/lms-passback.spec.ts`) green on exact release SHA.
2. All integration-svc LTI/Classroom tests green in CI on release SHA.
3. Operator approval recorded in district rollout tracker before enabling `AIVO_FEATURE_LTI_13` or `AIVO_FEATURE_CLASSROOM_SYNC` per pilot tenant.
