# IEP client route × role × device ledger

Scope: the React (web) and React Native (mobile) IEP surfaces touched by the
prompt-02 lane. "Verified" means a committed unit/component test exercises the
real client against the named contract with mocked transport; it is **not**
end-to-end evidence against a deployed `iep-svc`. Integration certification
(prompt 03) owns live-write evidence.

Legend — State: `wired` (canonical read + write + readback), `read-only`,
`fail-closed` (explicit unavailable, no write), `pending-backend`.

| Route / screen | Device | Role(s) | Endpoint(s) | Action | State | Receipt / readback | Test evidence |
|---|---|---|---|---|---|---|---|
| `/family/[learnerId]/signature` (`FamilySignature`) | web | guardian, eligible student (`relationship: self`) | `GET /versions/:id/family-signature-status`, `POST /versions/:id/signatures` | sign typed, bound to served `contentHash`; no `consentEstablishing` | wired | re-read must list the new id in `mySignatures`; stale receipt → re-sign | `FamilySignature.test.tsx` (8) |
| `iep-review` → `FamilySignatureCard` (`ParentIepFamilyActions`) | mobile | guardian, eligible student | same as above | same; hash mismatch / not-signable → re-read | wired (offline: read-only notice) | same re-read rule | `parent-iep-family-actions.test.tsx` (2) |
| ParentHome `iepSignature` CTA | mobile | guardian | — (routes to `iep-review` with learner detail) | navigate | wired | — | existing ParentHome specs |
| `/family/[learnerId]/request` (`RequestChangeWizard`) | web | guardian, eligible student | `POST /learners/:id/family-requests` | create, one `clientRequestId` per draft | wired | redirects to persisted request id; draft cleared only on success | `RequestChangeWizard.test.tsx` (5) |
| `/family/[learnerId]/requests/[requestId]` (`FamilyRequestTracker`) | web | guardian, eligible student | `GET /family-requests/:id`, `POST …/reply\|amend\|withdraw` | reply / amend / withdraw / print | wired | `expectedVersion`; `409 stale_version` → reload | `FamilyRequestTracker.test.tsx` (5) |
| `iep-review` → `FamilyRequestsCard` | mobile | guardian, eligible student | list / create / detail / reply / withdraw | create + track | wired (offline: no send) | same | `parent-iep-family-actions.test.tsx` (2) |
| `/iep/family-requests` (`FamilyRequestQueue`) | web | case manager, authorized school staff | `GET /family-requests/queue`, `POST …/acknowledge\|start-review\|respond\|close` | triage | wired | `expectedVersion`, re-read detail + queue | `FamilyRequestQueue.test.tsx` (3) |
| Teacher implementation → record observation | web + mobile | classroom teacher | `POST /observations` | value, setting, **channel, quality, instrument, support** (no defaults) | wired | full persisted observation id; `{ linked: false }` → "held for review", not a receipt | `TeacherImplementation.test.tsx` (web 8); mobile staff-caregiver specs |
| `IepCreate` draft | mobile | case manager | `POST /learners/:id/draft`, `PATCH /versions/:id/draft`, `POST /versions/:id/submit`; legacy `createIepDraft` only when the proxy answers `IEP_CANONICAL_NOT_ENABLED` | save / submit present levels, goals, accommodations; one save bound to the draft hash, stable item ids | wired (canonical-first) | saved card lists what this screen could not save (services, team, eligibility, dates, modifications, goal measures); never appends to a draft someone else is authoring; device copy still actor/tenant/role-scoped | `iep-canonical-authoring.test.tsx` (9), `iep-vertical.test.tsx` (8) |
| `IepImport` finish | mobile | case manager | `POST /learners/:id/draft` + `POST /imports`; legacy finalize only on `IEP_CANONICAL_NOT_ENABLED` | bring the reviewed import into the canonical draft once (`clientRequestId` = import id) | wired (canonical-first) | shows count imported and service lines needing structured entry | `iep-canonical-authoring.test.tsx` |
| Canonical overview cache | mobile | all IEP audiences | family / learner overview | offline snapshot | wired | snapshot keyed by actor/tenant/role/learner/audience; new scope drops older | `iep-canonical-cache.test.ts` (8) |
| `/therapist/iep-input/[requestId]` (+ mobile web-handoff) | web (mobile hands off) | therapist / provider | `GET/POST /learners/:id/provider-contributions`, `PATCH /provider-contributions/:id`, `POST …/submit` | save a draft, edit, send; the server completes the task request on submit | wired (fail-closed on `IEP_CANONICAL_NOT_ENABLED`) | shows the row the server returned; `expectedVersion`; a version changed elsewhere is shown, not overwritten; never writes empty text | `IepInputRequestClient.test.tsx` (11) |
| `/family/[learnerId]/reports` (`FamilyReleasedReports`) | web | guardian | `GET /family/:id/progress-reports`, `POST /progress-reports/:id/acknowledge`, `GET /progress-reports/:id/download` | list, download, confirm receipt of the listed `contentHash` | wired | receipt shown only after re-read; `content_hash_mismatch` → re-read and offer the corrected copy | `FamilyReleasedReports.test.tsx` (6) |
| `iep-review` → `FamilyReportsCard` | mobile | guardian | list + acknowledge (document is read on the web) | confirm receipt | wired (offline: read-only notice) | same re-read rule | `parent-iep-family-actions.test.tsx` (3) |

Contract requests C1–C6: `docs/iep/claude-contract-requests-iep-clients.md`.
