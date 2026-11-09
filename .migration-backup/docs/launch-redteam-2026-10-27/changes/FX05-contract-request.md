# FX05 → identity-svc contract request (for Claude / backend)

FX05 (onboarding truth: exact grade + IEP) ships its frontend half. Two of its
inputs reach identity-svc but are **dropped** there today, because the create
schema doesn't accept them. Nothing in the frontend encodes them as
`diagnoses` (an IEP is not a diagnosis).

## 1. `POST /api/users/learners` — accept and persist

| Field | Type | Sent by | Today |
|---|---|---|---|
| `hasIep` | `"yes" \| "no" \| "unsure"` | parent onboarding BFF (`apps/web/src/app/api/parent/learners/route.ts`) and the provisioning wizard | ignored; audit hard-codes `hasIep: false` |
| `functioningLevelHint` | `"STANDARD" \| "SUPPORTED" \| "LOW_VERBAL" \| "NON_VERBAL" \| "PRE_SYMBOLIC"` (the `functioning_level` enum) | provisioning wizard only | ignored |
| `sensoryFlags` | `Array<"auditory" \| "visual" \| "tactile" \| "vestibular">` (the `sensory_profiles` channel columns) | provisioning wizard only | ignored |

All three are optional. They're **provisioning hints**: they seed
`learners.functioning_level` / `sensory_profiles` (flag → `"sensitive"`) and an
IEP-expected marker, and the parent assessment can always overwrite them. Each
one should be stored with its source (`provisioning_hint` vs `parent_assessment`)
so later reads can tell which source won.

`gradeLevel` now arrives as an **exact** grade: `"PreK"`, `"K"` or `"Grade N"`
(N = 1…12) from parent onboarding, and `"PreK" | "K" | "1".."12"` from the
wizard. Legacy band values (`Grade 1/4/7/10`) still come from older mobile builds.

## 2. Read back

Return `hasIep` (tri-state) on the learner read the onboarding projection uses,
so the official-record station can promote the IEP upload when the answer is
`yes`. Until then the web shows a static "upload it in the official record step"
note.

## Acceptance

- A create with `hasIep: "yes"` writes an audit row with `hasIep: "yes"` (not `false`).
- A create with `functioningLevelHint` / `sensoryFlags` persists them, and a
  later parent-assessment write overwrites them.
- Unknown values are rejected with 400 (zod enum), not silently stored.
