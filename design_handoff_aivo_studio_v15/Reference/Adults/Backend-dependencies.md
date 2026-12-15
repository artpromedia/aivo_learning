# Service questions before implementation

These are integration requirements to verify. They are not claims that the repository lacks every capability. The Gate A authority notes identify the earlier source revision and relevant access checks.

| Area | Required behavior | Acceptance check |
| --- | --- | --- |
| Identity and access | Verify the adult, role, learner, active relationship, permitted fields and expiry on every read, mutation and download. | Pause a caregiver while a thread is open. A fresh read and reply must both fail without returning the thread. |
| Setup and consent | Record the assessment submission separately from one versioned enrollment consent covering data processing, AI tutoring and third-party AI. Honor any active grant. | A declined choice never silently becomes approval. A withdrawn grant stops new AI processing, including queued work. |
| Discovery | Return real preparation status, failure reasons safe for the family, retry and the exact version to approve. | Block lessons before approval. Reject a stale approval if the draft changes during review. |
| Skills and evidence | Keep adult reports apart from measured outcomes. Return support used, later recall, dates and the distinction between missing and zero. | A missing science observation displays no numeric result. Subject placement can differ from age register without exposing grade labels to the learner. |
| Changes and trials | Carry proposal version, evidence references, reviewer, consent, effective session, outcome and expiry. | Retrying a decision applies it once. The next lesson restores the prior preference. Formal accommodations remain unchanged. |
| Plans and documents | Distinguish outside-provider records from school plans. Bind translated notices, decisions, signatures and history to a document version. | A family record cannot activate a school accommodation. A superseded notice cannot be signed. |
| Help requests | Resolve home and school recipients on the server. Track queued, sent, delivered, answered and closed separately with authorized receipts. | Offline retry creates one event. No successful delivery is shown before receipt. A response alone does not close the event. |
| Family controls | Verify support precedence, message ordering, non-speaking routes, exclusions, optional breaks and cross-device persistence. | Two learners in one family retain different choices. Private exclusions never appear in the learner response. |
| Account and privacy | Resolve household entitlements and local prices. Authenticate export and deletion requests again. Show retention, actual job status and any legal hold. | A canceled review has no effect. A submitted deletion request is never described as completed until confirmed. |
| Delivery readiness | Repeat staging and native lesson-preparation journeys against the candidate build. Verify the placement policy in each environment with a per-subject test fixture. | Record the build and evidence separately for web and mobile. A working design example cannot count as a passing production test. |

## Decisions still needed

Confirm the recipients and closure rights for a school-linked learner at home, the re-entry path after a consent pause, and who verifies translated records. The preview shows explicit waiting or sample states where service confirmation is unavailable.
