# B14 — Baseline access-mode states and LearnerVoice states

Contract version: `baseline-access-states/1` (assessment-svc) and additive fields on
`learner-voice/v1` (family-svc). Companion to [contracts.md](./contracts.md); same conventions:
error bodies are `{ error: <stable snake_case code>, code?: <same>, ...detail }` (assessment-svc) or
`{ error: { code, message, retryable, currentVersion?, recovery? }, ...detail }` (family-svc);
version tokens are integers the client echoes.

ADR 0009 Rule A: everything here is PRESENTATION state and provenance. No field below is a
measurement input; no state moves theta, placement or mastery (pinned by
`services/assessment-svc/test/baseline-access-presentation-only.test.ts` and the Rule-A assertions in
`test/baseline-access-modes.test.ts`).

## 1. The problem this closes

The mobile access check offered touch / keyboard / speech / partner as plain chips and sent the choice
to start, which recorded it as provenance whatever the device, the learner's approved access profile or
the speech service could actually do: a learner who tapped "speech" on a device that never granted the
microphone got a run labelled "speech" that was typing; a partner/AAC mode was selectable with no adult
having confirmed it; two devices could overwrite each other's choice silently; a decoding item was read
aloud (or not) with nothing recorded either way.

## 2. States

| state | meaning | client renders |
|---|---|---|
| `available` | the mode may be the primary response mode now | enabled; `required:true` → "your grown-ups set this up" |
| `requires_permission` | the server side is ready but the DEVICE must grant a permission (`permission:"microphone"`) | tapping asks the OS; a grant selects the mode and is attested on the write/start; a denial is an explicit alert and the mode stays unselected — never a silent fall back to typing labelled speech |
| `unavailable` | the mode cannot be used; `retryable` says whether asking again can change it | disabled with the reason; retry button when `retryable` |
| `pending_review` | an adult must confirm the mode (AAC / partner) | disabled with the reason; `recovery.action = adult_confirm_access_profile` (+ `revisionId` when a revision is already awaiting review) |

Every entry: `{ mode, state, reason: string|null, source, retryable, required, permission?, recovery? }`.

`source` is the truth that produced the state: an access-context field source (`iep_official`,
`approved_revision`, `presentation_approved_revision`, `primary_parent`, `teacher`, `therapist`,
`caregiver`), `device_default`, `speech_eval_capability`, `deployment_config`, `pending_revision`,
`adult_review`.

Derivation (`services/assessment-svc/src/services/baseline-access-modes.ts`, pure, tested):

- `touch`, `keyboard`: always `available` (`device_default`).
- `readAloud`: `available`; `required:true` + the declaring source when adult/official evidence requires it.
- `speech`: speech-eval-svc `GET /api/speech-eval/capabilities?lang=<learner BCP-47>&learnerId=` (bearer forwarded; 1.5 s timeout).
  - `SPEECH_EVAL_SVC_URL` unset → `unavailable`, `speech_service_not_configured`, `deployment_config`, not retryable.
  - unreachable / non-2xx / bad shape → `unavailable`, `speech_service_unreachable`, retryable (`recovery.retry`).
  - service says capture unsupported → `unavailable` with the service's own reason: `consent_required` (not retryable, `recovery.record_speech_consent`), `provider_unbound` / `consent_unverifiable` (retryable), `language_unsupported` (not retryable).
  - service ready → `requires_permission` (`microphone_permission`, `permission:"microphone"`). The server never claims the device granted it.
- `partner`, `aac`: `available` (+`required:true`, source) when the loaded access context declares AAC (both) or a partner-type response mode (partner only); `pending_review` / `awaiting_adult_review` (`source: pending_revision`, `recovery.revisionId`) when a not-yet-approved adaptive-profile revision declares it; otherwise `pending_review` / `adult_confirmation_required` (`source: adult_review`).

Admissibility of a requested primary response mode (`responseModeAdmissible`): `available` passes;
`requires_permission` passes only with the client attestation `microphonePermission:"granted"`;
`unavailable` and `pending_review` never pass, whatever the client says.

## 3. Construct restrictions

Some items measure what a support would do for the learner. The policy
(`CONSTRUCT_SUPPORT_POLICY`, keyed by the bank AREA key of `baseline-bank.ts areaKeyForItem`) is
deliberately narrow: `letter_sounds` (CCSS RF / PreK letter sounds — decoding, phonics, word reading)
refuses `readAloud` (`construct_measures_decoding`). Comprehension constructs are NOT restricted.

`constructRestrictions` on the access-modes response is derived from the learner's resolved bank
(`source:"bank"`, with `itemCount` per construct); when the bank cannot be resolved the whole policy is
reported with `source:"policy"`.

Serving: when the run reads items aloud (`accessPreferences.readAloud` is `always`/`onRequest`, or
unset with adult evidence requiring read-aloud) and the item's construct refuses it, the served item
carries `readAloudSuppressed:"construct_restricted"` and `readAloudConstruct:"letter_sounds"`; the
frozen provenance row records the same under `accessibility_result`, and the payload hash covers the
marked payload (freeze / verify / resume stay consistent). The client must not read that item aloud
and shows the reason. The item, its key and theta are untouched.

## 4. assessment-svc routes

Authorization: bearer JWT. The GET is a read: `canAccessLearner` — the learner, a guardian with a seat,
tenant staff with a live relationship, PLATFORM_ADMIN. The PUT is a write on the learner's behalf and is
decided by `resolveBaselineRunAuthority`, like the run writes: the learner's own session, the primary
parent or a current guardian seat, a school proctor where the active policy permits proctoring,
PLATFORM_ADMIN. A teacher, therapist or caregiver who can only read the learner gets `403
assessment_capability_denied{reason:"input_only_contributor"|"school_proctoring_not_permitted"}`; a caller
with no relationship gets `403 access_denied`. A learner id that names nothing is `403
access_denied` for everyone except PLATFORM_ADMIN (`404 learner_not_found`) — no existence oracle.
Both answer `503 feature_disabled{feature:"adaptiveBaselineV2"}` when the kill-switch is explicitly off,
and `cache-control: private, no-store`.

### GET `/api/assessment/baseline/access-modes?learnerId=`
200
```json
{ "contract": "baseline-access-states/1", "learnerId": "uuid",
  "modes": [ { "mode": "touch", "state": "available", "reason": null, "source": "device_default", "retryable": false, "required": false },
             { "mode": "speech", "state": "requires_permission", "reason": "microphone_permission", "source": "speech_eval_capability", "retryable": false, "required": false, "permission": "microphone", "recovery": { "action": "grant_microphone_permission" } },
             { "mode": "partner", "state": "pending_review", "reason": "adult_confirmation_required", "source": "adult_review", "retryable": false, "required": false, "recovery": { "action": "adult_confirm_access_profile", "revisionId": null } },
             { "mode": "aac", "state": "unavailable", "reason": "speech_service_unreachable", "...": "…" },
             { "mode": "readAloud", "state": "available", "reason": null, "source": "iep_official", "retryable": false, "required": true } ],
  "constructRestrictions": { "source": "bank", "restrictions": [ { "construct": "letter_sounds", "refuses": ["readAloud"], "reason": "construct_measures_decoding", "itemCount": 3 } ] },
  "preferences": { "responseMode": "touch", "readAloud": "onRequest", "updatedAt": "…" } ,
  "preferencesVersion": 2,
  "speech": { "language": "en-US", "reachable": true, "configured": true, "mode": "live" },
  "accessContextSources": { "profileRevisionId": null, "profileVersion": null, "iepProfileIds": [], "officialEvidenceIds": [], "canonicalAssessmentIds": ["…"] },
  "evaluatedAt": "…" }
```
`preferences` is `null` and `preferencesVersion` is `0` when nothing is stored (never a default
pretending to be a choice). Non-success: `400` (missing `learnerId`, schema), `401 Unauthorized|Invalid token`,
`403 access_denied`, `404 learner_not_found` (platform admin only), `503 feature_disabled`.

### PUT `/api/assessment/baseline/access-preferences`
Headers: `If-Match: "<version>"` (or body `expectedVersion`; both present must agree). Body:
```json
{ "learnerId": "uuid", "expectedVersion": 2, "responseMode?": "touch|keyboard|speech|partner|aac", "readAloud?": "always|onRequest|off", "microphonePermission?": "granted|denied|undetermined" }
```
Concurrency: compare-and-set on `learner_accessibility_prefs.version` inside one transaction
(`SELECT … FOR UPDATE`, `UPDATE … WHERE version = expected`, a first write at version 0 inserts).
`0` = create. Every accepted write bumps the version by one; the legacy
`POST /api/assessments/accessibility-preferences` bumps the SAME version (and now returns it), so a
baseline writer holding an older version is stale after an accessibility-profile change.
A `responseMode` is admitted only when its state is admissible (§2); the write is refused before any
read otherwise. Every write AND every refusal is an `audit_events` row
(`BASELINE_ACCESS_PREFERENCES_UPDATED`, details: action created|updated|refused, versions, mode, state, source, attestation).

200
```json
{ "contract": "baseline-access-states/1", "learnerId": "uuid",
  "preferences": { "responseMode": "touch", "readAloud": "always", "updatedAt": "…" }, "preferencesVersion": 3, "previousVersion": 2,
  "modeState?": { "mode": "speech", "state": "requires_permission", "source": "speech_eval_capability", "microphonePermission": "granted" } }
```
plus `ETag: "3"`.

Non-success: `400 expected_version_required | if_match_invalid | expected_version_mismatch |
response_mode_invalid{allowed} | read_aloud_invalid{allowed} | microphone_permission_invalid{allowed} |
no_preference_fields`, `401`, `403 access_denied`, `404 learner_not_found` (platform admin),
`409 stale_version { currentVersion, expectedVersion, retryable:true, recovery:{action:"reload_preferences"} }`,
`409 mode_not_available { mode, state, reason, retryable, recovery?, source? }`, `503 feature_disabled`.

### POST `/api/baseline/:learnerId/start` (changed)
`accessPreferences.responseMode` gains `aac`; `accessPreferences.microphonePermission` is accepted.
A requested mode other than touch/keyboard is checked against the same states; a non-admissible mode is
`409 mode_not_available { error, code, mode, state, reason, retryable, recovery?, source? }` with NO
session row, audited as `BASELINE_START_BLOCKED{blocker:"mode_not_available"}`. The session state records
`admittedModeState {state, source}` and `readAloudRequested` as provenance. Served items (start,
respond, resume) may carry `readAloudSuppressed` / `readAloudConstruct` (§3).

## 5. Migration 0399 `baseline_access_preferences_version`
`learner_accessibility_prefs` gains `version integer NOT NULL DEFAULT 1` (`CHECK >= 1`),
`baseline_response_mode varchar(20)` (CHECK in touch|keyboard|speech|partner|aac),
`baseline_read_aloud varchar(20)` (CHECK in always|onRequest|off), `baseline_access_updated_by uuid`,
`baseline_access_updated_at timestamp`. Reviewed down file drops them (the `prefs` profile is untouched);
`destructive-exports.json` exports the dropped columns before a rollback. `db:check:down` 407/407.

## 6. family-svc — LearnerVoice states (`learner-voice/v1`, additive)

Already present and verified: `409 stale_version{currentVersion, retryable:true}` (goal PATCH, card
revision), `409 stale_version{retryable:true, recovery.preview_again}` (share), `409 idempotency_key_conflict`,
`409 audience_unavailable{recovery.choose_another_audience}`, `409 workload_conflict`, `409 illegal_transition`,
`503 authorization_unavailable{retryable:true}`, `503 temporarily_unavailable{retryable:true}` (adult inbox),
`503 feature_disabled{recovery.continue_existing_learning}`. Every envelope carries `retryable`.

Added:
- every share view (learner, adult inbox, acknowledge, revoke) carries
  `reviewState: "pending_review" | "acknowledged" | "routed_for_review" | "revoked"` — `pending_review` = active and no adult has acknowledged it;
- `GET /api/family/learner/voice` carries `supportCardRevision` (0 when no card) and
  `expressionModes: [{ mode, state: "available"|"requires_permission"|"unavailable", reason, source: "contract"|"device", retryable, permission? }]`
  — `speech_transcript` is `requires_permission`/`microphone` (voice has no audio shares: the only
  capability the server can name is the device microphone); `adult_scribed` is `unavailable`/`adult_assisted_only`
  for a learner token and `available` adult-assisted;
- the share `stale_version` refusal also carries `currentDigest` and `audienceAvailable`.

Clients: web `VoiceExperience` and mobile `LearnerVoice` now render each typed failure (stale → named
and the live card/goal reloaded, service unreachable, not allowed, generic) and advance the card
version from the server's answer after every accepted save (regression "LearnerVoice shows errors and
advances version after save": `apps/web/src/components/learning-experience/learning-experience.test.tsx`,
`apps/mobile/src/__tests__/components/learner-voice-states.test.tsx`).

## 7. Clients
- Shared client: `apps/web/src/lib/api/baseline-access-modes.ts` (`getBaselineAccessModes`,
  `saveBaselineAccessPreferences`, `accessModeErrorDetails`; relabels `stale_version` / `mode_not_available`);
  `baseline-new.ts` gains `aac`, `microphonePermission`, `BASELINE_MODE_NOT_AVAILABLE`, `RenderItem.readAloudSuppressed`.
  BFF allowlist: `GET /api/assessment/baseline/access-modes`, `PUT /api/assessment/baseline/access-preferences`.
- Mobile: `apps/mobile/src/components/BaselineAccessCheck.tsx` renders every state (disabled with
  reason, microphone permission path via `apps/mobile/src/lib/microphonePermission.ts` (expo-audio),
  retry, pending-review note, stale reload, start refusal), `Baseline.tsx` sends the attestation and
  shows the read-aloud suppression note. Tests: `apps/mobile/src/__tests__/components/baseline-access-states.test.tsx`.
- Web runner (`AdaptiveBaselineRunner.tsx`): speech asks `getUserMedia` and attests the grant; a
  denial is shown and speech stays unselected; `mode_not_available` returns to the access check with
  the reason; a `readAloudSuppressed` item is never spoken and says why.

## 8. Not done / separate gates
- The access-modes GET resolves the learner's bank to count restricted constructs; where no frozen bank
  exists for the grade it reports the policy (`source:"policy"`), which is the honest answer, not a gap.
- No new enterprise flag gates speech for the baseline: the state comes from speech-eval-svc's
  capability + consent verdict and the deployment's `SPEECH_EVAL_SVC_URL`. A tenant-level speech flag,
  if wanted, plugs into `deriveAccessModeStates` as another `unavailable` source.
- Live speech capture inside baseline items is unchanged (items are choice surfaces); the attested
  microphone grant is provenance for HOW the learner answered, as before.
