# Migration notes — language preference authority (WS1)

Operational notes for migration **0234_language_preferences_authority** (`packages/db`) and
**0051_user_language_preferences** (`apps/web`). Read alongside
[`language-contexts.md`](./language-contexts.md), which describes the model these tables serve.

## What the migrations do

### `packages/db/drizzle/0234_language_preferences_authority.sql`

Creates four tables and adds seven columns:

| Object | Purpose |
|---|---|
| `user_language_preferences` | the user's own three scopes, keyed by `user_id` |
| `organization_language_policies` | tenant default / allow list / fallback |
| `language_cascade_batches` | one family cascade and the values it replaced |
| `learner_language_change_requests` | the request path behind a policy-locked scope |
| `language_profiles.communication_language` etc. | the three additional learner axes, nullable |
| `language_profiles.follow_family_default` | derived flag, `true` by default |

Fully idempotent (`IF NOT EXISTS` throughout), so it is safe alongside the hand-numbered
companion in either order. The down file is `drizzle/down/0234_….down.sql`; `pnpm db:check:down`
covers it.

### `apps/web/src/server/db/migrations/0051_user_language_preferences.sql`

Creates `web_user_language_preferences` — the same record for the in-app web backend, which
runs against its own database. Only one of the two stores is live per deployment; see
"Which store is live" below.

## The backfill, and why it goes this way

0234 ends with:

```sql
UPDATE "language_profiles"
   SET "follow_family_default" = false
 WHERE "preferred_instruction_language" IS NOT NULL
   AND "preferred_instruction_language" <> '';
```

Before 0234 there was no way to record "this child has their own language". The only evidence
is a non-null `preferred_instruction_language`, because the old cascade wrote it — so those
rows are marked as overrides and the first cascade under the new rules preserves them.

**Defaulting the other way would have been worse in both directions.** Marking every legacy
learner an override freezes the whole estate against the first cascade — a parent chooses
Spanish, nothing changes, and nothing explains why. Marking none of them an override discards
every per-learner choice the old `language_locked` path had protected.

The backfill is idempotent (re-running changes nothing) and touches no clinical field.
`services/family-svc/test/language-legacy-migration.test.ts` asserts both properties against
rows rebuilt with the pre-0234 column set.

## What is NOT rewritten

`language_profiles` carries a speech-language profile a clinician owns — `primary_language`,
`secondary_languages`, `dominance_by_domain`, `processing_speed`, `code_switching_frequency`.
**No migration or write path in this workstream modifies any of them.** Setting a learner's
lesson language is not a clinical assessment, and the two live side by side in one table only
for historical reasons.

Legacy values are also never rewritten in place. `preferred_instruction_language` is a
`varchar(50)` that historically accepted a language NAME ("German") as readily as a code; the
repositories normalize on **read** (`normalizeLegacyLocale`) rather than migrating the column,
so nothing is lost if the mapping ever needs revisiting.

## Which store is live

`resolveUserLanguageRepository` (`apps/web/src/server/services/language/`) picks exactly one
implementation per deployment:

- `IDENTITY_SVC_URL` set → identity-svc is the store of record; `web_user_language_preferences`
  stays empty.
- unset → the local table is the only store present.

There is no "write both" branch. If you are moving a deployment from one topology to the
other, the preferences do not migrate themselves — export and re-import, or accept that users
re-choose. The column shapes are identical between the two tables specifically so that an
export is a straight copy.

## Rolling back

`drizzle/down/0234_….down.sql` restores the pre-0234 **schema** exactly. It does not restore
data, and the loss is real:

- every account-scoped language preference is dropped (users fall back to the cookie /
  `Accept-Language` path that existed before);
- every organization language policy is dropped;
- cascade batches are dropped, so any in-flight 24-hour Undo window is lost;
- the three extra learner axes are dropped.

`preferred_instruction_language` — the only learner language signal that existed before 0234 —
is **not** touched, so no learner loses the instruction language they had before the migration
ran. The `follow_family_default` backfill needs no separate reversal: the column it wrote to is
itself dropped, and it read `preferred_instruction_language` without modifying it.

## Verifying an upgrade

```bash
pnpm --filter @aivo/db run db:migrate         # applies 0234
pnpm db:check:down                            # every migration has a down file
DATABASE_URL=… pnpm --filter @aivo/family-svc test    # includes the legacy-migration suite
DATABASE_URL=… pnpm --filter @aivo/identity-svc test
pnpm i18n:contract:test
pnpm --filter @aivo/web typecheck
pnpm mobile:i18n-consumption
pnpm i18n:audit                               # P0/P1 must be zero
```

Spot-check on a migrated database:

```sql
-- Legacy learners with a language are overrides; the rest inherit.
SELECT follow_family_default, count(*)
  FROM language_profiles GROUP BY 1;

-- No clinical field was emptied.
SELECT count(*) FROM language_profiles
 WHERE primary_language IS NULL OR primary_language = '';
```

## Reconciliations with the design handoff

The design specification and this repository's contract disagreed in three places. Each was
resolved toward the repository, and each is worth knowing when reading the spec:

| Handoff | Shipped | Why |
|---|---|---|
| Region tags (`es-US`, `fr-CA`) | Supported **base** codes (`es`, `fr`) | The platform ships one catalog per language; `@aivo/i18n-contract` normalizes region variants by design, and the brief requires locale-bearing fields to be normalized to base locales. Region-specific *formatting* is unaffected. |
| `/v1/me/preferences/locale` | `/api/users/me/language-preferences` | The service's own route convention, and the path the brief names. |
| `interfaceLocale` / `contentLocale` | `uiLocale` / `preferredContentLocale` | The brief's field names. The handoff's SCOPE ids (`interface`, `content`) are kept for cascade requests and lock keys; `USER_SCOPE_FIELD` maps between the two vocabularies in one place so a third spelling cannot appear at a call site. |

Two further deviations are behavioural rather than naming:

- **`assessment` is excluded from the family cascade.** A scored benchmark may only run in a
  certified locale, and no translated locale is certified today, so sweeping it along with a
  family preference would quietly change the language a child is measured in. It stays a
  per-learner decision, and setting it to an uncertified locale is refused with
  `LOCALE_NOT_CERTIFIED_FOR_SCOPE`.
- **`partially_preserved` is a third cascade outcome**, not in the handoff's two-way split. A
  child who chose their own lesson language but has no read-aloud language set is neither
  changing nor preserved; rounding them into either bucket makes the review screen lie in one
  direction or the other.

## Readiness is derived, not asserted

`readinessForLocale` reports English as `certified` (it is the authored source — there is no
translation to certify) and every other shipped locale as `lessons_only`. That is read from
`docs/i18n/i18n-release-certification.md`, which records that "runtime English fallback = 0 on
certified journeys" is not yet met for any translated locale.

It is one function so the certification gate has one place to change. Returning an optimistic
`certified` would have made the assessment constraint a no-op and let a learner be scored
against an unreviewed translation.
