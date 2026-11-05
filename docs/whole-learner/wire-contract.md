# Whole-learner (health & SEL) wire contract

Status: live in identity-svc, family-svc and learning-svc (SEC-4,
red team 4 November 2026). The release flag
`AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL` stays OFF everywhere, so nothing
sensitive is served yet. The design is
`docs/redesign/whole-learner-district-policy.md`. The client is
`apps/web/src/lib/api/whole-learner-policy.ts`.

The shared vocabulary and wire types are in `@aivo/lesson-shell`
(`packages/lesson-shell/src/whole-learner/contract.ts`). The apps should
import them from there instead of redeclaring them:
`WHOLE_LEARNER_TOPICS`, `WHOLE_LEARNER_CONSENT_MODES`,
`WHOLE_LEARNER_GRADE_BANDS`, the `*Wire` interfaces, the error-code unions
and `WHOLE_LEARNER_PLACEHOLDER_CODES`. The server copy is in `@aivo/db`
(`whole-learner-policy.ts`), and a learning-svc test checks that the two
lists stay identical.

**Not available yet.** Read [what cannot be honoured yet](#not-honoured-yet)
before you turn a screen on. Some of these gaps mean a screen must stay
hidden.

## 1. Errors

| Shape | Used by | Client mapping (`viaServiceWrite`, `contractErrors: true`) |
|---|---|---|
| `{ "error": { "code", "message", "retryable", ...details } }` | every typed refusal in §2 and §3 | `r.error.code` = `code` (e.g. `policy.same_approver`) |
| `{ "error": "Step-up required", "code": "STEP_UP_REQUIRED", "scope": "config:update" }` (403) | missing, invalid, expired, replayed, wrong-scope or wrong-session step-up token | `r.error.code` = `STEP_UP_REQUIRED` |
| `{ "error": string }` | unauthenticated (401), the district console gate (`district_admin_required`), internal routes | `SVC_<status>` |

## 2. District policy: identity-svc

The base path is `/api/district/whole-learner/policy`. Every route is
behind the `/api/district/*` tenant scope. Each request needs a verified
bearer, and the tenant always comes from the token, never from a header,
query or body. The district console roles are `DISTRICT_ADMIN`,
`NONPROFIT_ADMIN` and `FOUNDATION_ADMIN`. A `PLATFORM_ADMIN` cannot reach
these routes.

### 2.1 Step-up and the two-person rule

- Every write needs `x-step-up-token`, minted with scope
  `config:update` through `POST /api/auth/step-up/initiate` and
  `POST /api/auth/step-up/verify`. This is enforced whatever
  `ADMIN_ENTERPRISE_STEP_UP_AUTH` says. A token is single use. It is bound
  to the caller, to the caller's tenant and role, and to the caller's
  login session (`sid`).
- Only `DISTRICT_ADMIN` can write; other roles get 403
  `policy.district_admin_required`. An impersonated session gets 403
  `policy.impersonation_refused`.
- A proposal is a pending change request. It records the proposer, the
  value and an optional reason, and it writes nothing to the district's
  settings.
- Only an approval by a **different** district admin of the same tenant,
  with their own step-up, activates the version and writes
  `district_settings.feature_overrides.wholeLearnerSensitiveContent`. A
  table CHECK also enforces this: `decided_by` must differ from
  `proposed_by`.
- A revoke needs one admin with a step-up, because switching content off
  is always allowed.
- Every write leaves a hash-chained `admin_audit_log` row. The action is
  `district.whole_learner_policy.{proposed,approved,rejected,revoked}`,
  and `details.value` holds the proposed value or the written setting.
  Every write also leaves a `district_activity_log` row.
- `PUT /api/district/settings` refuses `wholeLearnerSensitiveContent`
  with 403 `{ error: "platform_governed_flag", keys, detail }`, whatever
  the value. If the body leaves the key out, the stored value is kept,
  inside the UPDATE itself.

### 2.2 Routes

| Method & path | Body | Success | Typed refusals |
|---|---|---|---|
| `GET /policy` | — | 200 `WholeLearnerPolicyViewWire` | — |
| `GET /policy/history` | — | 200 `{ versions: WholeLearnerPolicyVersionWire[] }`, newest first | — |
| `POST /policy/proposals` | `WholeLearnerPolicyProposalInputWire` plus optional `reason` | 201 `WholeLearnerPolicyVersionWire` (`state: "proposed"`) | 400 `policy.invalid_proposal`; 422 `policy.attestation_required`, `policy.board_policy_required`, `policy.looser_than_floor` (`topic`, `ruleId`, `citation`, `citations`), `policy.crisis_protocol_required`, `policy.dpia_required`; 409 `policy.jurisdiction_unknown`, `policy.pack_not_active`, `policy.version_conflict` (a proposal is already pending; carries `pendingId`); 403 `tenant_verification_pending`, `policy.district_admin_required`, `policy.impersonation_refused`, `STEP_UP_REQUIRED` |
| `POST /policy/proposals/:id/approve` | `{ approverName, reason? }` | 200 version (`state: "active"`) | 400 `policy.approver_name_required`; 403 `policy.same_approver`; 404 `policy.proposal_not_found`; 409 `policy.version_conflict` (no longer pending), `policy.jurisdiction_unknown`, `policy.pack_not_active`; 422 floor refusals (the floors are checked again at approval); 403 `STEP_UP_REQUIRED` |
| `POST /policy/proposals/:id/reject` | `{ approverName?, reason? }` | 200 version (`state: "rejected"`) | 403 `policy.same_approver`; 404; 409 `policy.version_conflict`; 403 `STEP_UP_REQUIRED` |
| `POST /policy/revoke` | `{ reason? }` | 200 version (`state: "revoked"`) | 409 `policy.no_active_version`; 403 `STEP_UP_REQUIRED` |

Notes on the view:

- `jurisdiction` is `null` when the tenant has no jurisdiction on record.
- `pack` is the most specific pack on record for the jurisdiction, and
  `null` when there is none.
- `floors` always lists all six topics. A topic that has no active pack
  layer, or that the pack does not mention, reads `allowed: false`.
- When a national pack and a subdivision pack are both active, the
  effective floor is the strictest of the two. That means the strictest
  consent mode, the intersection of grade bands, the largest notice lead,
  and every citation from both.
- `viewerId` is the caller's id. The screen uses it to hide "approve" on
  the caller's own proposal.

Rules on a proposal:

- Topics the proposal does not mention are stored as disabled.
- An enabled topic's choice must satisfy all of these:
  - its consent mode is at least as strict as the floor's;
  - its grade bands are a non-empty subset of the floor's;
  - its `noticeLeadDays` is at least the floor's.
- With `titleIvFunded`, `feelings_checkin` needs at least
  `parent_opt_in_written`.
- A check-in topic, or any topic whose floor says so, needs a full crisis
  protocol: responder role, hours and after-hours fallback.

### 2.3 What approval writes

`feature_overrides.wholeLearnerSensitiveContent`:

```json
{
  "approved": true,
  "version": 3,
  "policyId": "<district_whole_learner_policies.id>",
  "crisisProtocolOnFile": true,
  "decidedAt": "2026-11-04T23:00:00.000Z",
  "topics": {
    "feelings_checkin": { "enabled": true, "gradeBands": ["g68"], "consentMode": "parent_opt_in_written", "noticeLeadDays": 14, "binding": "<policy version id>" }
  }
}
```

- `approved` is true when at least one topic is enabled.
- A revocation writes `approved: false` with `topics: {}`.
- The retired `{ "approved": true }` boolean reads as **not approved**,
  everywhere.
- **Binding:** each topic's `binding` is the id of the policy version
  whose terms a parent consent must name.
  - A topic whose terms did not change from the previously active version
    keeps the old binding, so its consents stay valid.
  - A changed or newly enabled topic binds to the new version, so older
    consents for it lapse.
  - The terms are `enabled`, `consentMode`, `gradeBands` and
    `noticeLeadDays`.

## 3. Parent consent: family-svc

| Method & path | Who | Body | Success | Typed refusals |
|---|---|---|---|---|
| `GET /api/family/learners/:learnerId/whole-learner/consents` | a guardian of record of the learner (owner, or an ACCEPTED co-parent seat or guardian grant) in the caller's verified tenant | — | 200 `{ topics: WholeLearnerTopicConsentWire[] }` (all six topics) | 403 `consent.guardian_required` (any other caller, or a learner of another tenant); 503 `consent.store_unavailable` |
| `PUT /api/family/learners/:learnerId/whole-learner/consents` | same | `{ topic, granted, policyVersion }` | 200 the topic's `WholeLearnerTopicConsentWire` | 400 `consent.unknown_topic`, `consent.invalid_body`; 403 `consent.guardian_required`; 409 `consent.not_required` (the topic is not offered to this learner), `consent.rights_transferred`, `consent.policy_version_stale` (with the current `policyVersion`); 503 `consent.store_unavailable` |
| `GET /api/family/internal/learners/:learnerId/whole-learner/consents` | learning-svc only, through `callInternalService` (service token, audience `family-svc`, tenant scope). The tenant comes from the service identity. | — | 200 `{ learnerId, tenantId, rightsTransferred, consents: [{ topic, granted, policyVersion, decidedAt, effectiveUntil }] }` (the latest live decision per topic) | 401 `service_identity_required` (no or invalid service identity, or a caller other than learning-svc), 400 `tenant_scope_required`, 404 `learner_not_found`, 503 |

How each topic is filled in:

- `offered`: the district's approved policy enables the topic for the
  learner's grade band. The band comes from `learners.grade_level`; an
  unknown grade offers nothing.
- `consentMode` and `policyVersion`: the topic's mode and its binding.
- `state`:
  - `rights_transferred` once the learner is 18 or older (from their date
    of birth);
  - `granted` when the latest live decision is a grant naming the current
    binding;
  - `opted_out` when a `notice_opt_out` topic's latest decision is a
    refusal;
  - `not_granted` otherwise;
  - `null` when the topic is not offered.
- `materialsHref` is always `null` for now (see §6).

Storage and audit:

- A decision is a row in the canonical `consents` ledger:
  - `consent_type` is `whole_learner.<topic>`;
  - `method` is `family_whole_learner_consent`;
  - `policy_version` is the binding;
  - `actor_id` is the guardian.
- Writing a decision revokes the earlier live row, so there is one live
  decision per topic.
- Each write is audited as `WHOLE_LEARNER_CONSENT_CHANGED`.
- data-governance-svc refuses to record grants in the `whole_learner.`
  namespace (403 `consent_type_owned_by_family_svc`), so no decision
  without a binding can be written around family-svc. A revocation
  through data-governance-svc is still allowed.

## 4. What learning-svc serves

A sensitive step is served only when all of these hold. Sensitive steps
are `HAR-CHECK@v1`, `VIG-FEEL@v1`, and a `VIG-LIT@v1` card whose
`sensitivity` is not `general`. The check runs at every wire exit and
again at answer time.

1. The release flag is on.
2. The district's approved setting (§2.3) enables the step's topic for
   the learner's grade band.
   - The check-ins are `feelings_checkin`. A check-in also needs
     `crisisProtocolOnFile`.
   - A sensitive VIG-LIT card names its topic in the new optional
     `payload.consentTopic`, which takes one of the five literacy topics.
     A card without one is never served.
3. family-svc reports a granted consent for that topic:
   - naming the topic's **current** binding;
   - not expired;
   - for a learner whose rights have not transferred.

When anything fails, the step is withheld:

- The consent is missing, refused, revoked, expired or bound to another
  version.
- family-svc fails: any non-200, a timeout, a network error, an answer
  about another learner, or no `FAMILY_SVC_URL` in production.

Answer-time `reasonCode` (unchanged contract, one new value):
`feature_disabled`, `district_approval_required`,
`parent_consent_required`.

### Withheld-step placeholder

A withheld HAR-* or VIG-* step reaches the client as:

```json
{ "id": "…", "stage": "practice", "kind": "teach", "placeholderCode": "whole_learner.unavailable",
  "title": "Not available right now", "prompt": "This activity isn't available right now. Tap next to keep going.", "hintCount": 0 }
```

- `placeholderCode` is `WholeLearnerPlaceholderCode` from the contract.
  The apps translate it.
- There is one neutral code on purpose. The reason (flag, district or
  parent) stays server-side, in the audit row and the answer's
  `reasonCode`, so the card never tells a child what their district or
  parent decided.
- `title` and `prompt` are **deprecated**. They stay for one release for
  older clients and are then removed.

## 5. Service configuration

- learning-svc reads family-svc at `FAMILY_SVC_URL`, defaulting to
  `http://localhost:3007` outside production. In production an unset URL
  means nothing sensitive is served. The learning-svc deployment needs
  this variable before the release flag is turned on. That is an infra
  step and is not part of this change.
- The web BFF has to forward `x-step-up-token` to identity-svc for the
  policy writes, as it does for the other step-up routes. Any
  header-allowlist change (SEC-1) must keep it.

<a id="not-honoured-yet"></a>
## 6. What cannot be honoured yet: hide or adjust these screens

1. **There are no policy packs and no pack console.** Nothing loads
   reviewed packs into `whole_learner_policy_packs`, and the platform
   routes to import, legal-review and activate a pack (design §6, last
   row) are not built. For every district `pack` is `null` and every
   floor reads `allowed: false`. The admin screen therefore shows "pack
   pending" or "region not supported", and proposals are refused with
   `policy.pack_not_active`.
2. **The jurisdiction is set by the platform only.**
   `tenants.jurisdiction_country` and `jurisdiction_subdivision` are
   recorded when the platform approves a self-registered tenant's
   verification (`docs/security/tenant-verification.md`). No existing
   tenant has one, so `jurisdiction` is `null`. The screen's "no
   jurisdiction" action links to `/admin/district/settings`, which has no
   jurisdiction field. **Hide that action**, or point it to support.
3. **The materials route is not built.**
   `GET /api/family/learners/:learnerId/whole-learner/materials` (the
   PPRA inspection view) answers 404 and `materialsHref` is always
   `null`. Hide any "see what your child will see" entry point that does
   not come from `materialsHref`.
4. **There is no notice delivery.** Nothing records the annual or
   lead-time parent notice, so a `notice_opt_out` topic is never
   `included_unless_opted_out`. It reads `not_granted` and is served only
   after an explicit parent grant. Copy that promises "included unless
   you opt out" must not be shown.
5. **A student cannot give their own consent yet.** A learner aged 18 or
   older reads `rights_transferred` and nothing sensitive is served to
   them.
6. **There is no `district.compliance_approve` role.** Any second
   `DISTRICT_ADMIN` of the tenant may approve. Design §5's dedicated
   approver role is not modelled yet.
7. **Several design §5 proposal fields are not captured:** share
   recipients, notice template languages, effective date, the board
   policy PDF upload, and IEP/504 team exclusions. Design §4.6 (an
   IEP/504 exclusion check) is not enforced.
8. **There is no audit export for the policy.** The rows are in
   `admin_audit_log`, but there is no dedicated export route.

## 7. Storage

- Migration `0382_whole_learner_district_policy` (with a down file):
  `district_whole_learner_policies` (versions and pending requests),
  `whole_learner_policy_packs`, and `tenants.jurisdiction_*`.
- Consents use the existing `consents` ledger. No new learner-keyed table
  is added.
