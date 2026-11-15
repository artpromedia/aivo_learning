# Onboarding: date of birth and grade, wire contract

This is the contract between clients, the web BFF (`apps/web`) and
identity-svc for the date-of-birth and grade fix described in
`docs/onboarding/dob-grade-design.md`. Every grade and age rule comes from
`@aivo/grade-placement` (`resolveGradeForCreate`, `suggestGrade`,
`parseDateOfBirth`, `isUnder13`, `ageBandForAge`, `toStoredGradeLevel`). The
BFF and identity-svc both run it, so they cannot disagree about what a date
of birth means.

The web BFF section below is complete. The identity-svc section records only
what the BFF relies on.

## Error envelope

Every typed error from these routes has this shape:

```json
{
  "status": "error",
  "error": {
    "code": "INVALID_DATE_OF_BIRTH",
    "message": "The date of birth cannot be in the future.",
    "detail": "in_future",
    "retryable": false,
    "ref": "AIVO-400-INVALID_DATE_OF_BIRTH"
  }
}
```

- `retryable` is always present on these errors.
  - `false`: the server refused for certain and wrote nothing. Fix the input,
    or take `action` first, then submit a new operation.
  - `true`: the outcome is unknown or the failure is transient. Retry the
    same operation with the same `Idempotency-Key`.
- `detail` narrows the code. It is present only where the table below lists
  it.
- `action` names the step that clears the error. Today the only value is
  `record_consent`.
- `message` is plain English for logs and support. Clients show their own
  translated copy, chosen by `code` and `detail`.

## Retryable table

| Code | Status | `retryable` | `detail` | Source |
|---|---|---|---|---|
| `INVALID_NAME` | 400 | (not sent, legacy `fail`) | | BFF (first name missing) |
| `INVALID_NAME` | 400 | false | `too_long` (over 255 characters) | BFF and identity-svc |
| `INVALID_DATE_OF_BIRTH` | 400 | false | `format`, `not_a_date`, `in_future`, `too_young`, `too_old` | BFF and identity-svc |
| `GRADE_OR_DOB_REQUIRED` | 400 | false | | BFF and identity-svc |
| `INVALID_GRADE` | 400 | false | | BFF and identity-svc |
| `GRADE_RANGE_NOT_ACCEPTED` | 400 | false | the range code, for example `g3_5` | BFF and identity-svc |
| `INVALID_LOCATION` | 400 | false | `zip_format`, `country_format`, `location_shape` | BFF and identity-svc |
| `INVALID_SCHOOLING_MODE` | 400 | false | | BFF and identity-svc |
| `INVALID_CONFIRMATION_KIND` | 400 | false | `duplicate` only for the BFF list shape (one kind twice) | BFF and identity-svc |
| `INVALID_DOCUMENT_VERSION` | 400 | false | | BFF and identity-svc |
| `PARENT_ONLY` | 403 | false | | BFF and identity-svc (confirmations) |
| `IDEMPOTENCY_KEY_REQUIRED` | 428 | (not sent, legacy `fail`) | | BFF |
| `IDEMPOTENCY_CONFLICT` | 409 | (not sent, legacy `fail`) | | identity-svc 409 `idempotency_conflict` |
| `LEARNER_LIMIT` | 409 | (not sent, legacy `fail`) | | identity-svc 409 seat limit |
| `COPPA_CONSENT_REQUIRED` | 409 | false, with `action: "record_consent"` and `learnerId` | | BFF consent gates |
| any other identity-svc 4xx | same status | false | identity-svc's `detail`, when it is a lowercase token | identity-svc, passed through |
| `IDENTITY_UNAVAILABLE` | 503 | true | | identity-svc 5xx, unreachable, or a 2xx without a readable learner |
| `RATE_LIMITED` | 429 | (not sent) | | BFF per-actor budget, with `retry-after` |

How an identity-svc answer is passed through:

- **4xx.** identity-svc refused for certain and wrote nothing. The status
  passes through, and `retryable` is `false`. The code is
  identity-svc's `code`; if that is missing, its `error` when that is a code;
  otherwise `IDENTITY_REJECTED_<status>`. A `retry-after` header on a 429
  passes through. This is never a 503. A 503 made the client retry a request
  that could never succeed: an invalid date of birth threw inside
  identity-svc's transaction, the BFF reported it as `IDENTITY_UNAVAILABLE`,
  and the client looped.
- **409.** `idempotency_conflict` and the seat limit keep their own typed
  codes. Any other 409 passes through like any other 4xx.
- **5xx, a network failure, no service token, or a 2xx whose body has no
  learner id.** The learner may or may not exist, so the answer is
  `503 IDENTITY_UNAVAILABLE` with `retryable: true`.

### What `retryable: false` means for `apps/web/src/lib/api/learner-create-operation.ts`

That file is not changed here; its retry fix has a separate owner. What it
reads today:

- `isUncertainLearnerCreate` treats a result as uncertain when the code is
  `NETWORK`, `REQUEST_TIMEOUT` or `IDENTITY_UNAVAILABLE`, or when
  `error.details.retryable === true`.
- On an uncertain result it keeps the pending operation key and retries with
  the same key. On a certain failure it drops the key, so the next submit
  mints a new one.

With this contract:

- Every 400 above, and every passed-through identity-svc 4xx, is a certain
  failure. The client drops the key, and the parent's corrected submit is a
  new operation. That is the intended behaviour. Before this fix, an
  identity-svc 4xx arrived as `IDENTITY_UNAVAILABLE`, so the client kept
  retrying the same doomed request.
- The only `retryable: true` answer this route sends is
  `IDENTITY_UNAVAILABLE`, and the client already matches it by code. Its
  classification is therefore correct today.
- The BFF sends `retryable` at the top level of `error`, not inside
  `error.details`. The retry fix should read `error.retryable` (now typed on
  `Result.error` in `lib/contracts/types.ts`), so that any future retryable
  code is honoured without a code list.

## Routes (web BFF)

All routes need a signed-in session and are rate limited per actor and per
tenant, like every parent route (`authorize`).

### `POST /api/parent/learners`

Permission: `brain:write`. Header: `Idempotency-Key`, matching
`^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$`; without it the route answers 428.

Body:

| Field | Rule |
|---|---|
| `firstName` | required |
| `lastName` | optional, local store only |
| `dateOfBirth` | `YYYY-MM-DD`: a real date, not in the future, age 2 to 22 today (UTC) |
| `grade` | exact `PreK`, `K`, `1`…`12`; or the stored spelling `Grade 6`; or a legacy band `preK`, `k2`, `g35`, `g68`, `g912`. Activation v2 ranges (`preK_k`, `g1_2`, `g3_5`, `g6_8`, `g9_12`, `unsure`) are refused. Optional when `dateOfBirth` is present. |
| `location` | `{ zip }` or `{ country }`, strict: a wrong shape is `INVALID_LOCATION`/`location_shape`, a malformed value `zip_format` or `country_format`. A ZIP wins over a country. |
| `zipCode` (or `zip`), `country` | The add-learner form's fields, used when there is no `location`. As in identity-svc, they count only when they are a US ZIP (5 digits or ZIP+4) or a two-letter country code; otherwise they are ignored for the grade (the default rule applies) and still forwarded for the curriculum lookup. |
| `iep` | `yes`, `no` or `unsure`; mapped to `reportedIepStatus` |
| `reportedIepStatus` | optional override, sent as-is |
| `schoolingMode` | `in_school`, `homeschool`, `hybrid`, `not_in_school` or `unknown`. `unknown` is forwarded as given and stored as NULL, as identity-svc stores it. |
| `supportPreferences`, `region` | forwarded unchanged |

Order of checks:

1. The name.
2. `resolveGradeForCreate({ dateOfBirth, grade, location })`.
3. The schooling mode.
4. The idempotency key.
5. Only then is either store written.

Grade outcomes:

| Input | Stored grade | `gradeSource` | `needsGradeConfirmation` | `needsDateOfBirth` |
|---|---|---|---|---|
| date only | the cutoff rule's grade | `suggested_auto` | true when the suggestion is `near_cutoff`, `default_rule`, has a `reason`, or the cutoff has `districtMayVary` | false |
| date and the same exact grade | as given | `suggested_confirmed` | false | false |
| date and an exact grade within one grade, or a listed alternative | as given | `parent_selected` | false | false |
| date and an exact grade further away | as given (never blocked) | `parent_override` | false | false |
| exact grade, no date | as given | `parent_selected` | false | true |
| legacy band, no date | the band's lowest grade | `legacy_band` | true | true |
| legacy band with a date | the date's grade | `suggested_auto` | as for date only | false |
| neither | 400 `GRADE_OR_DOB_REQUIRED` | | | |

There is no default grade any more: the old `Grade 3` default is gone. A
band is never rounded to its middle grade (the old mapping turned `k2` into
Grade 1, `g35` into Grade 4, and so on).

Response: `200 { status: "success", data: Learner }`. The fields this fix
adds are:

| Field | Meaning |
|---|---|
| `gradeLevel` | stored spelling: `PreK`, `K`, `Grade 6` |
| `gradeSource` | see the table above |
| `gradeSchoolYear` | for example `2026-27` |
| `gradeRuleVersion` | for example `grade-placement/1+us-cutoffs/…+zip3/…` |
| `ageYears` | completed years from the date of birth; `null` without a date |
| `ageBand` | `prek2`, `g35`, `g68` or `g912`, from `ageYears`; `null` without a date (never guessed from the grade) |
| `age` | legacy field: `ageYears` when a date is on file, otherwise the grade estimate (grade + 5) |
| `gradeBand` | content band from the grade (`K-2`, `3-5`, `6-8`, `9-12`), unchanged |
| `needsGradeConfirmation`, `needsDateOfBirth` | ask the parent once; never blocking |
| `requiresParentConsent` | `isUnder13(dateOfBirth)`; `true` when no date is on file (safe default). On the identity-svc path it is also `true` if identity-svc says so. |

The response never contains `dateOfBirth`.

What is forwarded to identity-svc (`POST /api/users/learners`):

- `name`, `reportedIepStatus`, and `dateOfBirth` (normalized `YYYY-MM-DD`).
- `location: { zip } | { country }` and `schoolingMode`.
- `supportPreferences`, plus `zipCode`, `country` and `region` unchanged for
  curriculum resolution.
- `gradeLevel`, as the parent gave it:
  - an exact grade is sent as its stored spelling;
  - a legacy band is sent as its band code;
  - a date-only create sends no `gradeLevel` at all.

  identity-svc reruns `resolveGradeForCreate`. Forwarding the BFF's chosen
  grade would turn `suggested_auto` into `suggested_confirmed`, a
  confirmation the parent never gave. Forwarding a band's lowest grade
  would drop `legacy_band`.
- `hasIep` is no longer forwarded. `reportedIepStatus` is the single field
  for the IEP answer: identity-svc dropped `hasIep`, and the web already maps
  the answer (`yes`/`no`, else `unknown`) onto `reportedIepStatus`.

The local mirror is written in both topologies. When identity-svc is
configured, the learner is also written to the web's local `learners` table,
with the same id, the date of birth, `grade_source`, `grade_school_year`,
`grade_rule_version`, `grade_needs_confirmation`, `schooling_mode`,
`postal_code` and `country`. identity-svc's returned values win when it sends
them. When identity-svc is not configured (dev and e2e), the local table is
the only store. In production with no identity-svc the route answers
`503 IDENTITY_UNAVAILABLE`, as before.

### `POST /api/parent/learners/grade-suggestion`

Permission: `brain:write`. This route has no side effects: nothing is
stored, audited or logged.

Body: `{ dateOfBirth, zipCode | zip | country | location }`.

Response:

```json
{
  "suggestedGrade": "1",
  "alternatives": [],
  "confidence": "cutoff_rule",
  "ageYears": 6,
  "ageBand": "prek2",
  "schoolYear": "2026-27",
  "ruleVersion": "grade-placement/1+…",
  "cutoff": {
    "jurisdiction": "US-CA",
    "date": "2026-09-01",
    "source": "…",
    "reviewBy": "…",
    "districtMayVary": false
  }
}
```

- `reason` (`too_young` or `past_grade_12`) is added when it applies.
- `confidence` is `cutoff_rule`, `near_cutoff` (`alternatives` holds the
  other likely grade) or `default_rule` (no location, or a jurisdiction
  without a cited statewide cutoff).

Errors: `INVALID_DATE_OF_BIRTH` (a missing date is `detail: "format"`) and
`INVALID_LOCATION`, both 400 with `retryable: false`. The location is read
exactly as for the create.

### `GET /api/parent/onboarding-context`

Permission: `progress:read`. The route reads only the signed-in guardian's
own learners.

```json
{
  "zip": "90210",
  "country": "US",
  "jurisdiction": "US-CA",
  "schoolingMode": "homeschool",
  "district": { "districtId": "…", "districtName": "…", "schoolId": null, "externalSchool": null },
  "learners": [{
    "id": "…",
    "firstName": "Mila",
    "grade": "1",
    "gradeLevel": "Grade 1",
    "gradeSource": "suggested_auto",
    "needsGradeConfirmation": false,
    "needsDateOfBirth": false,
    "schoolingMode": "homeschool",
    "zip": "90210",
    "country": "US",
    "jurisdiction": "US-CA",
    "district": null,
    "affiliation": "ok",
    "communicationMode": "aac_device",
    "responseMethod": "touch_select",
    "deviceInteraction": "with_prompts"
  }]
}
```

- **Learners.** Newest first. Each top-level value comes from the newest
  learner that has it.
- **Place, schooling mode and grade.** These come from the web `learners`
  table (migration 0070). The grade, its source and the two `needs*` flags
  are read back from identity-svc onto that row first, exactly as the roster
  does (see "Reading the placement back"), so they are those of the last
  save. With no canonical answer the row is read as it is.
- **Modes.** `communicationMode`, `responseMethod` and `deviceInteraction`
  come from the parent assessment answers (`communicationMode.mode`,
  `responseMethod.method`, `deviceInteraction.mode`). The actor's own
  answers come first.
- **District and school.** These come from identity-svc
  `GET /api/users/learners/:id/affiliation`, read on a best-effort basis.
  `affiliation` is `ok`, `unavailable` (the read failed, so the district
  shows as `null` and is never guessed) or `unconfigured` (no identity-svc).
- **No date of birth.** The context never includes the date, only
  `needsDateOfBirth`.
- **`canonicalGradeSources`** (optional). The grade source of each of the
  guardian's own learners exactly as identity-svc answered it on this
  request, by learner id, from the same one canonical read and with the
  same tenant and parent scope:
  `{ "<learnerId>": "parent_override" | … | null }`. It also covers a
  learner that has no local row (known only to family-svc), which `learners`
  cannot list. `null` means identity-svc records no source. A record that
  states no source, or one this build does not know, has no entry. The
  field is absent when identity-svc gave no canonical answer. No entry means
  the source is **not known**, whatever a row's `gradeSource` says (a row
  can hold the source of an earlier save); it never means "not an override"
  (see "Editing later").

### `GET /api/parent/learners`: reading the placement back

Permission: `progress:read`. The roster is the guardian's local rows unioned
with family-svc's roster (`503 ROSTER_UNAVAILABLE` when family-svc cannot be
read; a local copy is never presented as the whole roster), with the
onboarding stage attached where assessment-svc answered.

Every edit (child settings, the grade confirmation card, the school-year
rollover) is written to identity-svc only, and the local row is inserted
once at create. So on each request the route reads identity-svc's
`GET /api/users/learners` once, whether or not the guardian has local rows,
and uses the answer twice:

- **Local rows.** The name, the grade, its provenance (`gradeSource`,
  `gradeSchoolYear`, `gradeRuleVersion`, `needsGradeConfirmation`) and the
  date of birth are copied onto the guardian's local row where they differ,
  and the list is built from the row as it then stands.
- **Family-only learners** (in family-svc's roster, no local row). They get
  `gradeLevel`, `gradeBand`, the grade provenance, `ageYears`, `ageBand`,
  `age`, `needsDateOfBirth` and `requiresParentConsent` from the canonical
  record: the age from its `ageYears`, never from a date. No local row is
  created for them.

Rules:

| Case | Result |
|---|---|
| identity-svc unconfigured, unreachable, slower than 4 s, answering other than 200, or answering a body that is not a list | No canonical answer: local rows are served unchanged, `200`. |
| identity-svc answers `200 []` (also its answer on an internal error), or its list has no record for a learner | The same: "could not be read", never "has no placement". Nothing local is cleared or overwritten. |
| A canonical record in another tenant, or whose `parentId` is not the caller (for a parent the list also carries learners they are only connected to as a caregiver, teacher or therapist) | Never used, for a local row or a family-only learner. The local write also names the row id, the tenant and the caller as a guardian of the row. |
| The caller is not a parent | identity-svc is not asked. |
| A "View As" session (platform staff acting as the parent; read-only, `lib/auth/impersonation-policy.ts`) | The canonical record is read and shown in the response, and nothing is written: the local row stays as stored. The same holds for the onboarding context, whose rows are then read as stored. A session that cannot be read is treated the same way. |
| A canonical value that cannot be read (unknown grade spelling, impossible or malformed date, a `null` or absent date of birth) | That value is left as it is locally. |
| `gradeSource: "parent_override"` (or any other source) | Copied as it is. The grade is never recomputed from the date of birth. |
| The grade changed and identity-svc sent no source, school year or rule version for it | Those become `null` locally: the old values described the old grade. With an unchanged grade they are kept. |
| A canonical name with a first name only | The local last name is kept (never emptied). |
| A family-only learner with no usable canonical record (no readable grade and no age) | `placementUnavailable: true`, with the placeholders `age: 0` and `gradeBand: ""` and no placement fields. |

`placementUnavailable` is an optional `Learner` field. When it is true,
`age` and `gradeBand` are placeholders the contract requires, not facts:
print "Age and grade not available right now"
(`mobile.components.learnerMeta.placementUnavailable`) and infer nothing from
them. More generally an `age` of 0 or less and an empty `gradeBand` are
"not known" on every surface: the web parent pages use
`apps/web/src/lib/family/learner-placement-text.ts` and the app uses
`apps/mobile/src/learnerMeta.ts`, which print "Age not provided" and leave
the grade out. The response still never contains `dateOfBirth`.

Not covered: the local detail read `GET /api/parent/learners/:learnerId`
(used when family-svc cannot serve the learner) returns the local row
without this read-back, so it is current only after a roster or
onboarding-context read; and a co-guardian who is not the learner's
`parentId` in identity-svc gets no canonical record of their own (the shared
local row is refreshed when the owning parent reads the roster).

### `POST /api/parent/onboarding/confirmations` and `GET` on the same path

Permissions: `brain:write` for POST, `progress:read` for GET.

Body: `{ kind, documentVersion }` or
`{ confirmations: [{ kind, documentVersion }, …] }`.

- `kind` is `terms` or `guardian_attestation`; anything else is
  `400 INVALID_CONFIRMATION_KIND`.
- `documentVersion` matches `^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}$` after
  trimming (identity-svc's rule); anything else is
  `400 INVALID_DOCUMENT_VERSION`.
- Each kind may appear at most once per request
  (`INVALID_CONFIRMATION_KIND`, `detail: "duplicate"`).
- Only a signed-in parent records or reads confirmations: any other role is
  `403 PARENT_ONLY`, on both stores.

Each kind is its own record. Recording the same user, kind and version again
is idempotent; a new version is a new record.

Response: `{ confirmations: [{ kind, documentVersion, acceptedAt }] }`.

Where the records live:

- **identity-svc configured.** Each kind is one
  `POST /api/users/me/onboarding-confirmations { kind, documentVersion }`,
  which answers `201 { confirmation, created: true }` the first time and
  `200` with the same record on a repeat. GET reads
  `GET /api/users/me/onboarding-confirmations` (`{ confirmations: [{ id,
  kind, documentVersion, acceptedAt }] }`; the BFF answer leaves out `id`).
  A 4xx passes through with `retryable: false`. A 5xx or no answer is the
  retryable 503. Retrying is safe because the records are idempotent. The
  BFF calls identity-svc server-side, so no generic BFF allowlist entry is
  involved.
- **identity-svc not configured (dev and e2e).** The records live in the web
  table `user_onboarding_confirmations` (migration 0071), audited as
  `onboarding_confirmation_recorded`. In production this case is
  `503 IDENTITY_UNAVAILABLE`.

### Consent before baseline: `action: "record_consent"`

These child-data writes are refused while no active guardian consent exists:

- the BFF child-data gate (`/api/bff/assessment/api/baseline/:learnerId/start`);
- `POST /api/learners/:learnerId/baseline`.

Both answer `409 COPPA_CONSENT_REQUIRED` with `action: "record_consent"`,
`retryable: false` and `learnerId`, so the client opens the consent step for
that learner instead of retrying. The baseline readiness gate
(`baseline_required`) is owned elsewhere and is not changed here.

## Age, presentation and consent in the web

- `age` and `ageYears` come from the date of birth when one is on file.
  `gradeAge(grade)` is the fallback only when there is no date.
- The look follows age, and content follows grade:
  - `presentationAgeBand(learner)` and `presentationCatalogueBand(learner)`
    in `components/home/contract.ts` use the DTO's `ageBand` when present.
    `useLearnerPresentation` feeds `presentationCatalogueBand` to the
    presentation resolver.
  - The adaptive-plan composer uses `planAgeBand`, which is age-based with a
    date, and keeps its grade rule without one.
  - `ageBandFromGradeBand` and every content read of `gradeBand` are
    unchanged.
- The under-13 rule: the DTO's `requiresParentConsent` uses `isUnder13` on
  the real date, and is `true` with no date. The web's consent gates
  themselves require an active guardian consent for every learner whatever
  the age, which is stricter and unchanged.

## Privacy

- The date of birth is stored in the web `learners.date_of_birth` column (a
  calendar `date`, read and written as `YYYY-MM-DD`, never through a JS
  `Date`) and in identity-svc.
- It leaves the BFF only as `dateOfBirth` in the identity-svc create.
- No AI payload, analytics event, audit detail or log line carries it:
  - the audit log redacts `dob`, `dateOfBirth`, `date_of_birth`,
    `birthDate` and `birthdate`;
  - the learner-create audit records grade provenance only, with no date and
    no ZIP;
  - a store failure is logged with its SQLSTATE only, because the driver's
    error message embeds the query parameters;
  - the IEP evidence snapshot (the AI drafter's input) picks
    `id`, `grade`, `functioningLevel` and `schoolYear` only;
  - product analytics rejects any `birth`, `dob` or `age` key by design.
- Tests: `apps/web/src/server/__tests__/learner-dob-privacy.test.ts`.

## Web database (apps/web journal)

- `0070_learner_dob_grade_provenance`: adds these columns to `learners`:
  - `date_of_birth date`;
  - `grade_source text`, with a check on the six values;
  - `grade_school_year text` and `grade_rule_version text`;
  - `grade_needs_confirmation boolean NOT NULL DEFAULT false`;
  - `schooling_mode text`, `postal_code text` and `country text`.

  Existing rows keep their grade, with `grade_source` null (the provenance is
  unknown).
- `0071_user_onboarding_confirmations`: a new table, unique on
  `(tenant_id, user_id, kind, document_version)`, with a check on `kind`.
- Both have generated down files
  (`packages/db/scripts/generate-web-down-migrations.mjs --check` passes).
- Test: `apps/web/src/server/db/__tests__/learner-dob-grade-migration.test.ts`
  runs up, down and up, and reads the date back unchanged under
  `America/Los_Angeles`, `UTC` and `Asia/Kolkata`.

## identity-svc (what the BFF relies on)

- `POST /api/users/learners` reads the `idempotency-key` header. Its body
  takes `dateOfBirth`, `gradeLevel` (an exact grade, the stored spelling
  `Grade 6` or a legacy band code), `location { zip } | { country }`,
  `schoolingMode` (`in_school`, `homeschool`, `hybrid`, `not_in_school` or
  `unknown`; `unknown` is stored as NULL) and `reportedIepStatus` (`hasIep`
  is ignored). It runs `resolveGradeForCreate` itself. On bad input it
  answers `400 { code, error, detail?, retryable: false }` with
  `INVALID_DATE_OF_BIRTH`, `GRADE_OR_DOB_REQUIRED`, `INVALID_GRADE`,
  `GRADE_RANGE_NOT_ACCEPTED` (detail: the range code), `INVALID_LOCATION`
  (`zip_format`, `country_format` or `location_shape`) or
  `INVALID_SCHOOLING_MODE`. The BFF passes all of them through. The response
  is `{ learner, requiresParentConsent, … }`.
- `PUT /api/users/learners/:id` (there is no PATCH) also accepts
  `dateOfBirth`, `gradeLevel` and `location`, with the same validation, and
  answers `{ success, learnerId, learner }`. The web BFF has no route of its
  own for this update yet. The existing `updateLearner` client call goes
  through the generic BFF proxy and writes identity-svc only; the web's
  local mirror catches up on the next roster or onboarding-context read
  ("Reading the placement back").
- Learner objects carry `gradeSource`, `gradeSchoolYear`,
  `gradeRuleVersion`, `ageYears` and `ageBand` (both null without a date),
  and `needsGradeConfirmation` and `needsDateOfBirth`. `dateOfBirth` is
  included for guardians only.
- `POST /api/users/me/onboarding-confirmations { kind, documentVersion }`
  answers `201 { confirmation, created: true }` the first time and `200`
  with the same record on a repeat. `GET` answers
  `{ confirmations: [{ id, kind, documentVersion, acceptedAt }] }`. Errors:
  `400 INVALID_CONFIRMATION_KIND`, `400 INVALID_DOCUMENT_VERSION` and
  `403 PARENT_ONLY`.
- Platform migration 0382 changed `learners.date_of_birth` to a `date`,
  read as `YYYY-MM-DD` strings.

## For the screens (Prompt 2, Part B)

### Grade picker rules

The add-learner screen calls `POST /api/parent/learners/grade-suggestion` once
the date and the ZIP (or country) are valid, then shows the result:

| Response | What to show |
|---|---|
| `confidence: "cutoff_rule"` | "{name} is likely in Grade {suggestedGrade} this school year", with Confirm and Change. |
| `confidence: "near_cutoff"` | Both grades as choices: `suggestedGrade` first, then `alternatives[0]`. |
| `confidence: "default_rule"` | The same line, plus a short "check this" note: there is no cited cutoff for the place given. |
| `cutoff.districtMayVary: true` | The same "check this" note: districts in NJ, VT and MO may use a different date. |
| `reason: "too_young"` | PreK is offered; say the child is younger than most PreK children. |
| `reason: "past_grade_12"` | Grade 12 and the transition track (`alternatives: ["transition"]`). |

**Submitting:**
- If the parent confirms, send the date and `grade` equal to `suggestedGrade`
  (stored as `suggested_confirmed`). Sending the date with no `grade` also
  works: the server selects the same grade (`suggested_auto`).
- If the parent picks another grade, send it as `grade`. More than one grade
  away is accepted and recorded as `parent_override`; show the gentle note
  from the brief, never a block.
- Do not send range codes. `preK_k`, `g1_2`, `g3_5`, `g6_8`, `g9_12` and
  `unsure` get `400 GRADE_RANGE_NOT_ACCEPTED`.

### Editing later (child settings)

- Updates go through the generic BFF to identity-svc:
  `PUT /api/bff/identity/api/users/learners/:learnerId`, with any of
  `dateOfBirth`, `gradeLevel` and `location`. The validation and error codes
  are the same as for the create.
- The response is `{ success, learnerId, learner }`.
- Adding a date to an existing child clears `needsDateOfBirth` and recomputes
  `needsGradeConfirmation`. A grade change records `suggested_confirmed`,
  `parent_selected` or `parent_override` against the date on file.
- The `updateLearner` helper in `apps/web/src/lib/api/index.ts` accepts the
  exported `LearnerProfileUpdate` type: `name`, `gradeLevel`, `dateOfBirth`
  and `location: { zip } | { country }` (not `location.zipCode`). Web and
  mobile learner-create retries use this same contract for corrections.
  The save writes identity-svc only; the web's local learner copy catches up
  on the next roster or onboarding-context read ("Reading the placement
  back"), so re-read the roster after a save.
- Child settings use the shared day/month/year fields and exact-grade picker
  (web `DobGradeFields`, app `DobGradeNative`, both with
  `followDobSuggestion`). The stored grade is preselected; legacy grades
  needing confirmation retain their reminder. Saving sends the stored
  spelling (`Grade 3`, `K`, or `PreK`), and omits the date of birth unless
  the parent enters one.
- **A date of birth entered in child settings moves the grade.** identity-svc
  treats a `gradeLevel` sent with the date as the parent's choice, and keeps
  the grade when only the date is sent, so the client has to send the grade
  the date suggests. When the suggestion for the entered date arrives, the
  picker shows the suggestion card with that grade selected (saved as
  `suggested_confirmed`). A date near the cutoff selects nothing and asks
  the parent to pick one of the two grades. "Change grade" opens the full
  list, where any grade can be kept, with the gentle note when it is far
  from the suggestion.
- **The grade on file is selected whenever the suggestion for the entered
  date is not on screen:** while the lookup is pending, when it fails, and
  when the date is changed or taken out again after an earlier suggestion
  was followed. A suggestion that belonged to a previous date is never left
  selected, and a failed lookup never leaves the picker empty.
- **The parent's own choice is never replaced by a suggestion.** A grade
  picked from the full list in this visit stays through later date edits and
  through a suggestion that answers afterwards. An explicit override on file
  (`gradeSource: "parent_override"`) is not replaced either: the suggestion
  is only offered, through "Use the suggested grade", and is selected when
  the parent presses it. The app's full list has that link too.
- **A grade whose source is not known is kept like an override.** Whether
  the grade on file is an override is taken only from
  `canonicalGradeSources` of the onboarding context, that is, from what
  identity-svc answered on that request. A context row's `gradeSource` and
  the learner record are not used for this: they can hold the source of an
  earlier save, and family-svc's detail read carries none. So the source is
  not known while the context is loading, when it could not be read, when
  identity-svc gave no canonical answer (which includes the
  identity-unconfigured topology, where no edit can be saved anyway), and
  for a learner it did not answer for (a co-guardian who is not the
  learner's `parentId` gets no canonical record). In each case the pickers
  (`keepGradeOnFile`) leave the grade on file selected and offer the
  suggestion through "Use the suggested grade"; they do not apply it. When
  the context arrives after the suggestion and says the grade is not an
  override, the suggestion already on screen is selected then.

### One-time cards for existing children

- Every learner in `GET /api/parent/learners` (and in
  `GET /api/parent/onboarding-context`) carries `needsDateOfBirth` and
  `needsGradeConfirmation`.
- When either is true, show one card on the parent home that asks for the date
  of birth and confirms the grade, using the picker above.
- Never block lessons on it. After a successful `PUT`, the flags turn false.

### New school year notice

- The yearly job queues an in-app notice through comms-svc.
- **Templates:** `grade_rollover` ("{name} is now in {toGrade} for
  {schoolYear}") and `grade_rollover_at_top` ("{name} stays in Grade 12").
- **Payload:** `learnerId`, `link: /parent/learners/{learnerId}/edit` and
  `eventKey: grade_rollover:{learnerId}:{schoolYear}`.
- The `title` and `body` strings are English fallbacks. Localise from
  `template` and show a one-tap "change grade" that opens the edit page.

### Lessons without placement

- When the question bank cannot measure a child's grade, the lesson prepare
  answers `status: "placement_deferred"`, but only to clients that send
  `acceptsStatuses: ["placement_deferred"]`. Older builds get `ready` with the
  same lesson.
- Both answers carry `placementDeferral`:
  - `version: "placement-deferral/1"`;
  - `state`: `deferred`, `baseline_due` once the bank covers the grade, or
    `resolved` after a baseline.
- The contract is in `packages/lesson-shell/src/types.ts`
  (`OPT_IN_PREPARE_STATUSES`, `PlacementDeferral`). The shared
  `useLessonSession` already opts in and exposes `view.placementDeferral`.
- **Suggested copy** (all 10 locales):
  - Learner, as a light note on the welcome card with no grade label:
    "Let's start here. We'll find your just-right level a bit later."
    (`learner.lesson.placementDeferred.note`).
  - Parent home or tutor hub, when `readinessV2.reasons` includes
    `placement_deferred`: "We can't check {name}'s starting level for {grade}
    yet, so lessons begin at the start of {grade}. We'll ask for the level
    check as soon as it's ready."
  - Optional, on `baseline_due`: "The level check for {grade} is now
    available."
- The approved v2 bank measures every grade, so this path matters only on a
  deployment that serves the v1 bank alone (`docs/onboarding/baseline-coverage.md`).

### Consent before baseline

`409 COPPA_CONSENT_REQUIRED` now carries `action: "record_consent"`,
`retryable: false` and `learnerId`. Open the consent step; never show
"try again". The mobile wizard should record consent before the baseline
step (Part A, item 1).

### Welcome confirmations

- Send one `POST /api/parent/onboarding/confirmations` per checkbox:
  `{ kind: "terms", documentVersion }` and
  `{ kind: "guardian_attestation", documentVersion }`. They are separate
  records; never merge them.
- A repeat returns the same record with `200`.
