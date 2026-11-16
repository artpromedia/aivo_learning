# K12-7 placement bank inventory

**Source: local disposable PostgreSQL 16 with the committed v1 and v2 banks imported at d4c36e9e94054ec3c614f195da79e800829a0281.**

**This is NOT a staging or production inventory.** It describes one throwaway local database
(PostgreSQL 16.15) into which the two committed bank files were imported with the repository's own
commands. It says nothing about what any deployed environment holds: a deployment serves whatever
was imported into *its* database. The live answer for a deployment is the same command, run by an
operator against that deployment:

```
DATABASE_URL=<that deployment> pnpm assessment:bank:inventory [--json] [--require-servable]
```

Nothing in this file was executed against staging or production, and no such run is claimed.

- Machine-readable copy of both runs below: [`k12-7-placement-inventory.json`](./k12-7-placement-inventory.json).
- Banks imported with `pnpm assessment:bank:import` (v1.0.0, 12 items, content hash
  `sha256:1af80d39…e52c`) and `pnpm assessment:bank:import:v2` (v2.0.0, 321 items, content hash
  `sha256:3e29d98d…94aa`), both exit 0, at git `d4c36e9e94054ec3c614f195da79e800829a0281`.
- Inventory code: the K12-7 working tree of `services/assessment-svc` on top of
  `05478a50857271f63003fa9af4e822aef38bf3bb` (the bank files are byte-identical at both SHAs).
- Run on 2026-11-16. Exit code 0.

## Which version a new baseline is served from

| | |
|---|---|
| default rule | `coverage-monotonic/1` — over the approved, frozen versions oldest first, a newer version takes over only when it keeps every reach scope the current default validly serves (`selectServingBankVersion`, `bank-version-reach.ts`) |
| production / staging default | `v2.0.0` |
| dev / test default | `v2.0.0` |
| stored vs recomputed content hash | match (`sha256:3e29d98d49f1f03414f16fdaac48ee54c3e510c64b787052c167b6b2b23d94aa`) |
| versions NOT served to a new baseline | `v1.0.0` — `superseded`, 12 items |
| items excluded with their version, by reason | `superseded` 12 |

Version-level exclusion reasons the report can name, and what this database holds of each:

| reason | meaning | here |
|---|---|---|
| `unfrozen` | never frozen — not served anywhere, pinned or not | 0 versions |
| `unapproved` | frozen but not review-approved — never served in production/staging | 0 versions |
| `narrower_than_serving_default` | approved and frozen, newer than the default, but it would give up a pool the default serves — held | 0 versions |
| `superseded` | approved and frozen, older than the default — served only to a session that pinned it | v1.0.0 (12 items) |

## Eligible items of the served version (v2.0.0), per selection

Item counts are for the whole version. Which of them one learner meets is then decided per grade by
the grade window (see [`k12-7-placement-policy.md`](./k12-7-placement-policy.md)).

### Legacy selection — 321 of 321 items eligible

Eligible items by subject and grade:

| subject | K | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| math | 7 | 7 | 6 | 7 | 6 | 7 | 6 | 6 | 6 | 6 | 6 | 6 | 6 | 82 |
| reading | 7 | 6 | 7 | 6 | 6 | 6 | 7 | 6 | 6 | 6 | 6 | 6 | 6 | 81 |
| science | 0 | 4 | 4 | 5 | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 50 |
| writing | 0 | 0 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 45 |
| social_studies | 0 | 0 | 0 | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 41 |
| sel | 3 | 3 | 4 | 3 | 3 | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 22 |
| **all** | 17 | 20 | 25 | 29 | 29 | 29 | 28 | 24 | 24 | 24 | 24 | 24 | 24 | 321 |

Eligible items by subject and difficulty band (authored IRT b; the last band is served flattened to 3):

| subject | -3 <= b < -2 | -2 <= b < -1 | -1 <= b < 0 | 0 <= b < 1 | 1 <= b < 2 | 2 <= b <= 3 | b > 3 (served at 3) |
|---|---:|---:|---:|---:|---:|---:|---:|
| math | 6 | 12 | 11 | 11 | 13 | 10 | 19 |
| reading | 5 | 12 | 12 | 11 | 12 | 10 | 19 |
| science | 1 | 5 | 9 | 9 | 6 | 8 | 12 |
| writing | 0 | 2 | 8 | 9 | 6 | 8 | 12 |
| social_studies | 0 | 0 | 7 | 8 | 6 | 8 | 12 |
| sel | 2 | 7 | 5 | 6 | 2 | 0 | 0 |
| **all** | 14 | 38 | 52 | 54 | 45 | 44 | 74 |

| dimension | counts |
|---|---|
| content language | unrecorded 321 (unrecorded = served as `en`) |
| response mode | unrecorded 321 (no v2 item records a response mode; every item is multiple choice) |
| support mode (not exclusive) | support_prompt:hint 321, light_reading 93, auditory_path 50 |
| calibration method | authored_provisional 309, field_calibrated_2pl 12 |
| **excluded items of this version** | 0 — none |

### discovery-v1 selection — 230 of 321 items eligible

Eligible items by subject and grade:

| subject | K | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| math | 7 | 7 | 6 | 7 | 6 | 7 | 6 | 6 | 6 | 6 | 6 | 6 | 6 | 82 |
| reading | 7 | 6 | 7 | 6 | 6 | 6 | 7 | 6 | 6 | 6 | 6 | 6 | 6 | 81 |
| writing | 0 | 0 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 45 |
| sel | 3 | 3 | 4 | 3 | 3 | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 22 |
| **all** | 17 | 16 | 21 | 20 | 20 | 20 | 20 | 16 | 16 | 16 | 16 | 16 | 16 | 230 |

Eligible items by subject and difficulty band (authored IRT b; the last band is served flattened to 3):

| subject | -3 <= b < -2 | -2 <= b < -1 | -1 <= b < 0 | 0 <= b < 1 | 1 <= b < 2 | 2 <= b <= 3 | b > 3 (served at 3) |
|---|---:|---:|---:|---:|---:|---:|---:|
| math | 6 | 12 | 11 | 11 | 13 | 10 | 19 |
| reading | 5 | 12 | 12 | 11 | 12 | 10 | 19 |
| writing | 0 | 2 | 8 | 9 | 6 | 8 | 12 |
| sel | 2 | 7 | 5 | 6 | 2 | 0 | 0 |
| **all** | 13 | 33 | 36 | 37 | 33 | 28 | 50 |

| dimension | counts |
|---|---|
| content language | unrecorded 230 (unrecorded = served as `en`) |
| response mode | unrecorded 230 (no v2 item records a response mode; every item is multiple choice) |
| support mode (not exclusive) | support_prompt:hint 230, light_reading 78, auditory_path 40 |
| calibration method | authored_provisional 221, field_calibrated_2pl 9 |
| **excluded items of this version** | 91 — `out_of_blueprint` 91 (science 50, social_studies 41) |

Item-level exclusion reasons the report can name: `wrong_language`, `measure_mismatch`,
`out_of_blueprint`, `section_without_learner_tasks`, `uncalibrated_no_irt`. In this database the
only one that occurs is `out_of_blueprint` (science and social studies are outside the Discovery v1
blueprint: never administered by it, never counted).

**Uncalibrated policy.** frozen-bank rows always carry IRT parameters and are served whatever their calibration method (authored_provisional items back only a provisional claim); only an item with no IRT parameters (a bank JSON only) is excluded, as uncalibrated_no_irt. In this database 309 of 321 served items are
`authored_provisional` with no calibration responses behind them (n = 0) — they are served, and
nothing here is a field calibration of them.

## Gaps the report lists for the served version

- ela.writing: thin at grade(s) 1-5 (no_items_for_grade: fewer than 4 in-window items or a prerequisite-ladder grade missing)
- sel: unsupported at grade(s) 10-12 (no_age_appropriate_sel_tasks: no in-window item(s))
- sel: thin at grade(s) 9 (no_age_appropriate_sel_tasks: fewer than 4 in-window item(s))
- speech: unsupported at grade(s) K-12 (no_reviewed_speech_tasks: no learner tasks in discovery-coverage/1; governed external evidence only)
- serving clamp: 74 item(s) have authored |b| > 3 and are served flattened to ±3 (estimates at the clamp are floor/ceiling-bound)
- calibration: 309 of 321 item(s) are authored_provisional with sample size 0 (not field-calibrated)

## Full text output (imported banks)

```
Assessment bank inventory (bank-inventory/1) — source: database
bank: baseline-core
versions: v2.0.0 [approved, frozen, 321 items]; v1.0.0 [approved, frozen, 12 items]
winning (production/staging rule): v2.0.0; (dev/test rule): v2.0.0
winning before the semver rule (lexical order): v2.0.0; (dev/test rule): v2.0.0 — same
inspected: v2.0.0 (winning_production)
content hash: stored sha256:3e29d98d49f1f03414f16fdaac48ee54c3e510c64b787052c167b6b2b23d94aa; recomputed sha256:3e29d98d49f1f03414f16fdaac48ee54c3e510c64b787052c167b6b2b23d94aa (match)
serving digest: sha256:ce2e7ebbbbb15f5640ba08cece09b1d259fa950b461b840a28ebacd1a0a6117e
coverage blueprint: discovery-coverage/1 sha256:61e5c9dc5dbb577284b103beb70f5c690115ad0937d606045a3c2cfcedeb58c5 (provisional: IMPLEMENTATION-CONTRACT §9 Q4 (product + psychometrics))
items: 321 (math 82, reading 81, science 50, writing 45, social_studies 41, sel 22)
section x grade:
  section             K  1  2  3  4  5  6  7  8  9 10 11 12 ungraded total
  math                7  7  6  7  6  7  6  6  6  6  6  6  6        0    82
  ela.reading         7  6  7  6  6  6  7  6  6  6  6  6  6        0    81
  ela.writing         0  0  4  4  5  4  4  4  4  4  4  4  4        0    45
  sel                 3  3  4  3  3  3  3  0  0  0  0  0  0        0    22
  speech              0  0  0  0  0  0  0  0  0  0  0  0  0        0     0
  (science)           0  4  4  5  4  5  4  4  4  4  4  4  4        0    50
  (social_studies)    0  0  0  4  5  4  4  4  4  4  4  4  4        0    41
  (parenthesised rows are out of the Discovery blueprint: never administered, never counted)
surfaces: multiple_choice 321
measure: unrecorded 321 (unrecorded = academic_irt)
response modes: unrecorded 321
language: unrecorded 321 (unrecorded = served as "en")
rubric: 0 item(s); not served as scored academic items: 0
access paths: lightReading 93; modalities reading 273, visual 63, auditory 50, kinesthetic 1
calibration: authored_provisional 309 (sample size 0-0, 309 at 0); field_calibrated_2pl 12 (sample size 590-1105, 0 at 0); run ids: none
serving clamp |b| <= 3: 74 item(s) outside
per-grade blueprint coverage (A available, t thin, - unsupported; * = start blocked):
  grade         math ela.reading ela.writing         sel      speech
  K            A(27)       A(26)        A(8)       A(13)        -(0)
  1            A(33)       A(32)       t(13)       A(16)        -(0)
  2            A(40)       A(38)       t(17)       A(19)        -(0)
  3            A(46)       A(45)       t(21)       A(22)        -(0)
  4            A(45)       A(44)       t(25)       A(19)        -(0)
  5            A(44)       A(44)       t(29)       A(16)        -(0)
  6            A(44)       A(43)       A(29)       A(12)        -(0)
  7            A(43)       A(43)       A(29)        A(9)        -(0)
  8            A(43)       A(43)       A(28)        A(6)        -(0)
  9            A(42)       A(43)       A(28)        t(3)        -(0)
  10           A(36)       A(36)       A(24)        -(0)        -(0)
  11           A(30)       A(30)       A(20)        -(0)        -(0)
  12           A(24)       A(24)       A(16)        -(0)        -(0)
default rule: coverage-monotonic/1 (a newer approved version serves only when it keeps every pool the default serves)
versions NOT served to a new baseline (production/staging): v1.0.0 [superseded, 12 items]
  items excluded with their version, by reason: superseded 12
eligible items, legacy selection: 321 of 321
  by subject: math 82, reading 81, science 50, writing 45, social_studies 41, sel 22
  by grade: K 17, 1 20, 2 25, 3 29, 4 29, 5 29, 6 28, 7 24, 8 24, 9 24, 10 24, 11 24, 12 24
  by difficulty band: -3 <= b < -2 14, -2 <= b < -1 38, -1 <= b < 0 52, 0 <= b < 1 54, 1 <= b < 2 45, 2 <= b <= 3 44, b > 3 (served at 3) 74
  by content language: unrecorded 321 (unrecorded = served as "en")
  by response mode: unrecorded 321
  by support mode (not exclusive): support_prompt:hint 321, light_reading 93, auditory_path 50
  by calibration method: authored_provisional 309, field_calibrated_2pl 12
  excluded: 0
eligible items, discovery-v1 selection: 230 of 321
  by subject: math 82, reading 81, writing 45, sel 22
  by grade: K 17, 1 16, 2 21, 3 20, 4 20, 5 20, 6 20, 7 16, 8 16, 9 16, 10 16, 11 16, 12 16
  by difficulty band: -3 <= b < -2 13, -2 <= b < -1 33, -1 <= b < 0 36, 0 <= b < 1 37, 1 <= b < 2 33, 2 <= b <= 3 28, b > 3 (served at 3) 50
  by content language: unrecorded 230 (unrecorded = served as "en")
  by response mode: unrecorded 230
  by support mode (not exclusive): support_prompt:hint 230, light_reading 78, auditory_path 40
  by calibration method: authored_provisional 221, field_calibrated_2pl 9
  excluded: 91 — out_of_blueprint 91 (science 50, social_studies 41)
  uncalibrated policy: frozen-bank rows always carry IRT parameters and are served whatever their calibration method (authored_provisional items back only a provisional claim); only an item with no IRT parameters (a bank JSON only) is excluded, as uncalibrated_no_irt
gaps:
  - ela.writing: thin at grade(s) 1-5 (no_items_for_grade: fewer than 4 in-window items or a prerequisite-ladder grade missing)
  - sel: unsupported at grade(s) 10-12 (no_age_appropriate_sel_tasks: no in-window item(s))
  - sel: thin at grade(s) 9 (no_age_appropriate_sel_tasks: fewer than 4 in-window item(s))
  - speech: unsupported at grade(s) K-12 (no_reviewed_speech_tasks: no learner tasks in discovery-coverage/1; governed external evidence only)
  - serving clamp: 74 item(s) have authored |b| > 3 and are served flattened to ±3 (estimates at the clamp are floor/ceiling-bound)
  - calibration: 309 of 321 item(s) are authored_provisional with sample size 0 (not field-calibrated)
```

## Empty database

The same command against a second throwaway database created from the same migrated template, with
no bank version imported (`assessment_bank_versions` and `assessment_bank_items` both 0 rows):

- `pnpm assessment:bank:inventory` and `--json`: **exit 0**. The report is information, not a gate —
  the behaviour existing callers had is unchanged. It says `versions: none`,
  `winning (production/staging rule): none`, 0 eligible items in both selections, every grade
  `start blocked`, and its first gap is `no versions of bank baseline-core exist`.
- `--require-servable` (new, opt-in): the script exits **2** after printing the report, with
  `bank-inventory: no frozen, review-approved version of baseline-core is servable in
  production/staging (--require-servable)` on stderr. Through the root `pnpm assessment:bank:inventory`
  script the shell sees exit 1 (pnpm's `--filter … exec` reports a failed command as 1). Against the
  imported database the same flag exits 0.
- No `DATABASE_URL` and no `--file`: exit 1, `DATABASE_URL is required` (unchanged).

What the service itself does on that empty database is proved by
`services/assessment-svc/test/k12-7-placement-trust.test.ts`: in production/staging `POST /start`
answers `503 bank_unavailable` (reason `no_servable_bank`, `retryable: false`) and opens no session.

First lines of the empty-database text output (the remaining lines are the all-zero tables):

```
Assessment bank inventory (bank-inventory/1) — source: database
bank: baseline-core
versions: none
winning (production/staging rule): none; (dev/test rule): none
winning before the semver rule (lexical order): none; (dev/test rule): none — same
coverage blueprint: discovery-coverage/1 sha256:61e5c9dc5dbb577284b103beb70f5c690115ad0937d606045a3c2cfcedeb58c5 (provisional: IMPLEMENTATION-CONTRACT §9 Q4 (product + psychometrics))
items: 0 (none)
section x grade:
…
gaps:
  - no versions of bank baseline-core exist
  - start blocked (math/reading floors) at grade(s) K-12: …
```
