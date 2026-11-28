---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# FD-2 mobile discovery fixtures

These flows are intentionally staged under
`apps/mobile/.maestro/pending-fixture/`. The current Mobile E2E lane, flow
selectors, and testID audits exclude that directory. Keep them out of `flows/`
until BD-1 is deployed to staging and the fixtures are available.

## Fixture contracts

All learners and accounts must be synthetic. The staging app binary and fixture
API base URL must target the same staging namespace.

| Journey | Required state |
| --- | --- |
| Assessment → discovery | Parent account can access a learner with guardian consent and no parent assessment. The flow completes the assessment in-app and reaches an active baseline item. |
| Consent → discovery | Parent account can access a learner with an already-completed parent assessment but no guardian consent. Consent is granted through the app UI, then discovery reaches an active baseline item. |
| Required teacher → parent waiting | Parent and accepted teacher are separate accounts for one learner. Teacher assessment is required and initially missing; parent assessment is also missing. Teacher submission counts as required input, but parent readiness continues to identify the parent's own outstanding assessment. |

## Environment variables

| Variable | Fixture |
| --- | --- |
| `MAESTRO_FD2_PARENT_EMAIL`, `MAESTRO_FD2_PARENT_PASSWORD` | Parent account used by all three journeys. |
| `MAESTRO_FD2_READY_LEARNER_ID` | Consented learner with no parent assessment. |
| `MAESTRO_FD2_NO_CONSENT_LEARNER_ID` | Learner with parent assessment complete and guardian consent absent. |
| `MAESTRO_FD2_REQUIRED_TEACHER_EMAIL`, `MAESTRO_FD2_REQUIRED_TEACHER_PASSWORD` | Accepted required teacher account for the third journey. |
| `MAESTRO_FD2_REQUIRED_TEACHER_LEARNER_ID` | Learner with required teacher relationship and no parent or teacher submission. |

The parent and teacher credentials must be injected through the staging secret
store; do not commit credential values. Build the mobile binary with Activation
V2 enabled for `act-check-assessment`.

## Promotion

After PR #397 is deployed to staging and fixture provisioning is confirmed,
move all three YAML files into `apps/mobile/.maestro/flows/`, run the mobile
E2E lane plus Maestro flow/testID audits, and only then treat the journeys as
active coverage. No functioning-level journey is requested for mobile because
the inspected parent-facing mobile profile surfaces do not render the raw
functioning level.
