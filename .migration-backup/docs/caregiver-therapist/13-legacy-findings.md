# 13. Legacy and current-repo findings

## Current-repo audit (this repo, `AIVO-LEARNING-ENTERPRISE-READY`)

| Subsystem                             | State          | Action                                           |
| ------------------------------------- | -------------- | ------------------------------------------------ |
| `learner_caregivers` table            | production     | Keep; new grants reference it via `legacy_invite_id`. |
| `learner_therapists` table            | production     | Keep; same as caregivers.                        |
| `learner_teachers.source`             | production     | Keep; add `source` to caregivers/therapists for parity (done in 0129). |
| `collaboration.ts` invite endpoints   | production     | Keep, mark deprecated after `/api/access/*` adoption. |
| `family-svc/auth.ts` ownership checks | production     | Keep, extend with the new resolver pre-handler.  |
| Parent web views                      | production     | Keep, add `/parent/team`.                        |
| Caregiver web views                   | partial        | Replaced with permission-gated parity surfaces.  |
| Therapist web views                   | partial        | Replaced with dual-context + caseload.           |
| Mobile caregiver screens              | mock-only      | New AccessHub screen + access client.            |

## Legacy repo references (other AIVO repos)

| Repo                              | Caregiver/therapist artefacts                                                    | Migration recommendation                       |
| --------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------- |
| `aivo-virtual-brain`              | No caregiver UI; therapist endpoints live in `family-svc` only.                  | n/a                                            |
| `aivo-platform`                   | `services/parent-svc` had a legacy invite endpoint at `/parents/invite`.         | Discard — the new `/api/access/*` supersedes.  |
| `aivo-ai-learning`                | Caregiver / therapist routes are conceptual; no concrete implementations.        | n/a                                            |
| `aivo-lms`                        | Teacher provisioning via classroom roster only; no caregiver model.              | n/a                                            |
| `aivo-pro`                        | Marketing surfaces — no implementation.                                          | n/a                                            |

We did NOT find a deeper legacy caregiver/therapist invitation system that
needs to be salvaged or merged. The collaboration-invite system in
`family-svc` (this repo) is the canonical existing implementation. The
new access-grant tables and routes extend it without replacing it; the
existing collaboration tables stay so the deprecation path can run a full
rolling window.

## Classification of features

| Feature                                                  | Classification                                |
| -------------------------------------------------------- | --------------------------------------------- |
| Caregiver invitation create / list / accept / decline   | partial → now fully implemented and wired     |
| Caregiver permission editing                             | missing → fully implemented                   |
| Caregiver feature parity surfaces                        | frontend-only / mocked → permission-gated now |
| Therapist district-vs-parent context                     | partial → fully implemented                   |
| Therapist caseload                                       | missing → fully implemented                   |
| Sensitivity gate                                         | missing → fully implemented                   |
| Suspension state                                         | missing → fully implemented                   |
| Status history                                           | missing → fully implemented                   |
| Audit (caregiver/therapist lifecycle)                    | partial → fully wired                         |
| Mobile parity                                            | partial → AccessHub + access client added     |
| Real-time / file URL revocation                          | partial → policy resolver in place; gap doc'd |
| Notification re-resolve                                  | follow-up                                     |
