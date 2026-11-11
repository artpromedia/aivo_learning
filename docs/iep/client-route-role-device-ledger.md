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
| `/family/[learnerId]/decide/sign/[versionId]` (`FamilySignature`) | web | guardian, eligible student (`relationship: self`) | `GET /versions/:id/family-signature-status`, `POST /versions/:id/signatures` | sign typed, bound to served `contentHash`; no `consentEstablishing` | wired | re-read must list the new id in `mySignatures`; stale receipt → re-sign | `FamilySignature.test.tsx` (8) |
| `iep-review` → `FamilySignatureCard` (`ParentIepFamilyActions`) | mobile | guardian, eligible student | same as above | same; hash mismatch / not-signable → re-read | wired (offline: read-only notice) | same re-read rule | `parent-iep-family-actions.test.tsx` (2) |
| ParentHome `iepSignature` CTA | mobile | guardian | — (routes to `iep-review` with learner detail) | navigate | wired | — | existing ParentHome specs |
| `/family/[learnerId]/requests/new` (`RequestChangeWizard`) | web | guardian, eligible student | `POST /learners/:id/family-requests` | create, one `clientRequestId` per draft | wired | redirects to persisted request id; draft cleared only on success | `RequestChangeWizard.test.tsx` (5) |
| `/family/[learnerId]/requests/[requestId]` (`FamilyRequestTracker`) | web | guardian, eligible student | `GET /family-requests/:id`, `POST …/reply\|amend\|withdraw` | reply / amend / withdraw / print | wired | `expectedVersion`; `409 stale_version` → reload | `FamilyRequestTracker.test.tsx` (5) |
| `iep-review` → `FamilyRequestsCard` | mobile | guardian, eligible student | list / create / detail / reply / withdraw | create + track | wired (offline: no send) | same | `parent-iep-family-actions.test.tsx` (2) |
| `/iep/family-requests` (`FamilyRequestQueue`) | web | case manager, authorized school staff | `GET /family-requests/queue`, `POST …/acknowledge\|start-review\|respond\|close` | triage | wired | `expectedVersion`, re-read detail + queue | `FamilyRequestQueue.test.tsx` (3) |
| Teacher implementation → record observation | web + mobile | classroom teacher | `POST /observations` | value, setting, **channel, quality, instrument, support** (no defaults) | wired | full persisted observation id; `{ linked: false }` → "held for review", not a receipt | `TeacherImplementation.test.tsx` (web 8); mobile staff-caregiver specs |
| `IepCreate` draft | mobile | case manager | legacy `createIepDraft` | local resume | pending-backend (C3) | draft stamped with actor/tenant/role; other scope → discarded; purged on sign-out | mobile tsc; `iep-canonical-cache.test.ts` |
| Canonical overview cache | mobile | all IEP audiences | family / learner overview | offline snapshot | wired | snapshot keyed by actor/tenant/role/learner/audience; new scope drops older | `iep-canonical-cache.test.ts` (8) |
| `/therapist/iep-input/[requestId]` (+ mobile web-handoff) | web (mobile hands off) | therapist / provider | none (legacy contribute removed) | — | fail-closed (C1) | none claimed | `IepInputRequestClient.test.tsx` (6) |
| Family released reports | web + mobile | guardian | none canonical | — | pending-backend (C2) | — | — |

Contract requests C1–C5: `docs/iep/claude-contract-requests-iep-clients.md`.
