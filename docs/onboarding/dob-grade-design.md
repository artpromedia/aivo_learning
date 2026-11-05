# Onboarding: date of birth and grade (Prompt 1, Gate A design note)

Base: `main` at `e050b9f7`. Nothing is pushed. This note covers the backend
contract, schema change, data sources, error codes, migration and backfill,
and tests. It uses the bracketed defaults for decisions 1 to 6.

## What the code does today (checked)

- `packages/db/src/schema/learners.ts:33`: `date_of_birth` is a `timestamp`.
- identity-svc `POST /api/users/learners`: `dateOfBirth` and `gradeLevel`
  are any string (`users.ts:355-356`); the insert runs
  `new Date(body.dateOfBirth)`, so an invalid date throws inside the
  transaction and the BFF reports `503 IDENTITY_UNAVAILABLE`.
- The under-13 rule (`users.ts:~690`) returns `true` when no date is given,
  so every child without a date counts as under 13.
- `apps/web/src/app/api/parent/learners/route.ts`: `LEGACY_DEFAULT_GRADE =
  "Grade 3"` when grade is missing; band codes map to a representative grade
  in `lib/onboarding/exact-grade.ts` (`k2` to Grade 1, `g35` to Grade 4,
  `g68` to Grade 7, `g912` to Grade 10); `age` is `gradeAge(grade)`; `hasIep`
  is forwarded and dropped; `schoolingMode` is accepted and not forwarded.
- No ZIP-to-state or school-entry cutoff data exists anywhere in the repo.
- The web app's own database has no date-of-birth column, but its local store
  is what the e2e journeys use, so it needs the same fields.

## 1. Wire contract (summary; full version goes to `docs/onboarding/dob-grade-wire-contract.md`)

**`POST /api/parent/learners`** (web BFF) and **`POST /api/users/learners`** (identity-svc)

Body additions:

| Field | Rule |
|---|---|
| `dateOfBirth` | `YYYY-MM-DD`, a real calendar date, not in the future, age 2 to 22 inclusive on the request day (bounds configurable) |
| `grade` | `PreK`, `K`, `1` to `12`; optional when `dateOfBirth` is present |
| `location` | `{ zip }` (US 5-digit) or `{ country }` (ISO 3166-1 alpha-2) |
| `schoolingMode` | forwarded and stored (enum of the values the web form sends today) |

- With a date and no grade, the server selects the grade automatically from
  the child's age on the state's cutoff (decision, 5 November) and records
  `gradeSource: "suggested_auto"`. The parent can change it at any time. When
  the suggestion is `near_cutoff` or `default_rule`, the learner is also
  flagged `needsGradeConfirmation` so the parent is asked once, without
  blocking. A grade derived from the child's date of birth is computed, not
  guessed; the Grade 3 default and range rounding are what this removes.
- A grade the parent sends that matches the suggestion is
  `suggested_confirmed`; within one grade of it, `parent_selected`; further
  away, `parent_override` (accepted, never blocked).
- Neither grade nor date: `400 GRADE_OR_DOB_REQUIRED`.

Response additions: `gradeSource`, `gradeSchoolYear`, `gradeRuleVersion`,
`ageYears`, `ageBand`, `needsGradeConfirmation`, `needsDateOfBirth`.
`dateOfBirth` is returned to the child's guardians only; every other role
gets `ageBand` and no date.

**`POST /api/parent/learners/grade-suggestion`** (new; no side effects)

- In: `{ dateOfBirth, location }`.
- Out: `{ suggestedGrade, alternatives[], confidence, ageYears, ageBand,
  schoolYear, ruleVersion, cutoff: { date, source, reviewBy } }`.
- `confidence` is `cutoff_rule`, `near_cutoff` (birthday within 30 days of
  the cutoff; `alternatives` holds the other likely grade), or `default_rule`
  (unknown location, or a state whose source leaves the cutoff to districts).
- Too young for PreK: `suggestedGrade: null`, `reason: "too_young"`. Past
  grade 12: `suggestedGrade: "12"`, `alternatives: ["transition"]`.

**`GET /api/parent/onboarding-context`** (new): what the parent already gave
(ZIP, country, state, district choice, schooling mode, and per learner the
grade, grade source, communication and response modes, and the two `needs*`
flags), so later forms prefill.

**`POST /api/parent/onboarding/confirmations`** (new): records the welcome
screen's terms and guardian attestation as separate, versioned rows
`{ kind, documentVersion, acceptedAt }`. Each consent stays its own record.

## 2. Grade suggestion rule (`packages/grade-placement`, new, pure)

- Expected grade for school year Y: the child's age on the state's cutoff
  date in Y. Age 5 on the cutoff is K, 5 + n is grade n, 4 is PreK, 3 is
  PreK with `alternatives: []` and a younger-PreK note, under 3 is too young.
- School year Y starts on a configured date (`08-01` by default); before it,
  the current school year is Y - 1.
- Leap-day births are treated as turning a year older on 1 March in common
  years. This is the conservative choice (younger), and it is documented
  and tested.
- `ruleVersion` combines the code version and the cutoff table version, so a
  stored grade can always be traced to the data that produced it.

## 3. Data sources (not invented; each row cites its source)

- **Kindergarten entry cutoffs, US states:** primary source NCES *State
  Education Reforms*, Table 5.3 (kindergarten entrance age by state),
  cross-checked against the Education Commission of the States 50-state
  comparison of kindergarten entrance age. I have not fetched either yet;
  I will at implementation, and record the URL and retrieval date on every
  row. A state whose source says "local option" gets the default rule and
  `reviewBy`.
- **Default rule:** age 5 on 1 September. This is the most common US cutoff,
  marked `default_rule` and flagged for review. It is not a claim about any
  specific state.
- **ZIP to state:** a 3-digit ZIP prefix table derived from the US Census
  Bureau's 2020 ZCTA relationship files (public domain), with the derivation
  script committed. A prefix that spans states maps to `default_rule` unless
  the 5-digit code is in the derived exceptions list.
- **Countries other than the US:** default rule in v1, `confidence:
  "default_rule"`. Country rows can be added later, each with a citation.

## 4. Schema and migration

- `learners.date_of_birth`: `timestamp` to `date`, converted with
  `((date_of_birth AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')::date`. Values are
  written today by `new Date("YYYY-MM-DD")`, which is UTC midnight, so this
  keeps the calendar day in any database session. (An earlier draft of this
  note used `(date_of_birth AT TIME ZONE 'UTC')::date`; that depends on the
  session time zone and turns 2018-06-15 into 2018-06-14 in a Los Angeles
  session, which the migration's down/up test now covers.) The backfill report lists rows whose stored time is not midnight UTC
  for manual review, since those could shift by a day.
- New columns: `grade_source` (the five values in the brief),
  `grade_school_year` (for example `2026-27`), `grade_rule_version`,
  `schooling_mode`.
- New tables:
  - `grade_rollovers(learner_id, school_year, from_grade, to_grade, offset,
    notified_at)`, unique on `(learner_id, school_year)`, which makes the
    yearly job idempotent;
  - `user_onboarding_confirmations` for the welcome confirmations.
- The same columns are added to the web app's local learners table (its own
  migration system), because the e2e journeys run on that store.
- Each migration ships with a down file. Numbering goes on top of `main`.
  If PR #374 merges first, these renumber after its 0382 to 0384.
- Existing grades stay unchanged. Rows created from a band code or the
  Grade 3 default are marked `legacy_band` or `legacy_default`. The audit
  events already record `gradeSource`, so the report can count them.

## 5. Error codes

| Code | Status | Retryable |
|---|---|---|
| `INVALID_DATE_OF_BIRTH` (`detail`: `format`, `not_a_date`, `in_future`, `too_young`, `too_old`) | 400 | no |
| `GRADE_OR_DOB_REQUIRED` | 400 | no |
| `INVALID_GRADE` | 400 | no |
| `GRADE_RANGE_NOT_ACCEPTED` (activation v2 codes; tells the client to send `dateOfBirth` or an exact grade) | 400 | no |
| `INVALID_LOCATION` | 400 | no |
| `COPPA_CONSENT_REQUIRED` (adds `action: "record_consent"`) | 409 | no |
| `IDENTITY_UNAVAILABLE` (identity 5xx or unreachable only) | 503 | yes |

Old band codes (`preK`, `k2`, `g35`, `g68`, `g912`) are still accepted for
old mobile builds. They store the band's lowest grade, with `legacy_band`
and `needsGradeConfirmation: true`, and are never rounded to a middle grade.

## 6. Other items

- **Age-based rules** use the date when present: under-13 consent, minor
  status, the presentation age band (`ageBandFromGradeBand` and the composer)
  and the displayed age. Without a date, the consent rule keeps its current
  safe default (treated as under 13), and `needsDateOfBirth` asks the parent.
- **AI and analytics:** only `ageBand` leaves identity-svc or the BFF. A test
  asserts that no outbound AI payload and no log line contains a date of
  birth, and the SEC-3 log-PII check is extended to `dateOfBirth`.
- **New school year job** (identity-svc script plus a CronJob manifest with
  `suspend: true`):
  - dry run by default, `--apply` to write;
  - keeps the child's offset from the age-expected grade, or adds one grade
    when there is no date;
  - stops at 12 and flags the transition track instead;
  - notifies the parent through comms-svc.
- **IEP answer:** keep `reportedIepStatus` as the single field and stop
  forwarding `hasIep`; the web already maps the answer onto it.
- **BFF errors:** identity-svc 4xx responses pass through with their code and
  `retryable: false`. Only 5xx and network failures become
  `503 IDENTITY_UNAVAILABLE`.
- **Baseline coverage (decision 5):** a script prints which grades the
  approved bank can measure, from `baseline-bank-readiness.ts`, and the report
  includes that table. For a grade it cannot measure, the `baseline_required`
  lesson gate becomes `placement_deferred`: the child gets a first lesson at
  the enrolled grade, and placement is retried when the bank covers that
  grade.

## 7. Tests (each fails before and passes after)

- **Unit:**
  - the suggestion at each cutoff boundary, the near-cutoff window, leap-day
    births, too young, past grade 12, default rule and an ambiguous ZIP
    prefix;
  - date validation;
  - a grade contract test covering every value any client can send;
  - the rollover job (dry run, idempotence, offset kept, cap at 12);
  - the age-band derivation.
- **Database:** create a learner with a date of birth and read it back under
  `TZ=America/Los_Angeles`, `UTC` and `Asia/Kolkata`; run the migration up and
  down; run the backfill report.
- **BFF:** an identity-svc 4xx becomes a typed non-retryable error, and an
  invalid date is a 400, not a 503.
- **End to end:** a new spec,
  `e2e/tests/onboarding-dob-grade.e2e.spec.ts`, creates a learner through the
  real BFF with only a name, a date of birth and a ZIP, then asserts the
  stored grade, grade source, consent rule and age band.
- **CI:** `baseline-readiness.e2e.spec.ts` gets a workflow job with
  `E2E_BASELINE_STACK=1`.
- **Commands:** `pnpm typecheck`, `pnpm lint`, the identity-svc and web
  suites, `pnpm db:check:down`, `pnpm db:verify:reversibility`, and
  `pnpm i18n:all` if any messages are added for Devin.

## Decisions recorded (5 November 2026)

1. Work goes on a separate branch, `claude/onboarding-dob-grade`, with its own
   draft PR.
2. The server selects the grade automatically from the date of birth; the
   parent can change it. `gradeSource` gains `suggested_auto` for this case,
   alongside the five values in the brief.
3. Old mobile builds that send a grade range (no date of birth) are still
   accepted: the server saves the lowest grade in the range, records
   `legacy_band`, and flags `needsDateOfBirth` and `needsGradeConfirmation`
   so the parent home asks for the date once and the grade is then chosen
   from it. Refusing those builds is the alternative; this is the default
   until decided otherwise.
