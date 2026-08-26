# Language is not one global field

AIVO must distinguish **many** language contexts in a single session. The canonical types live
in `@aivo/i18n-contract` (`LANGUAGE_CONTEXTS`, `UserLanguagePreferences`,
`LearnerLanguageContext`, `OrganizationLanguagePolicy`).

## The worked example

> A **parent** uses the app in **Spanish**. Their **learner** receives mathematics instruction in
> **English**. **Lingua** teaches the learner **French**. The learner's **teacher** uses the
> dashboard in **English**. The parent's upgrade **email** still arrives in **Spanish**.

Five different languages, one family — and none of them may overwrite another.

## The distinct contexts

| Context | Whose | Drives |
|---|---|---|
| `uiLocale` | each user | the UI chrome they see |
| `notificationLocale` | each user | their emails / SMS / push (defaults to `uiLocale`) |
| `preferredContentLocale` | each user | reports/articles they consume |
| `instructionalLanguage` | learner | the language a subject is taught in |
| `communicationLanguage` | learner | hints/encouragement to the learner |
| `assessmentLanguage` | learner | the language a scored assessment is administered in |
| `curriculumLanguage` | learner | the language of curriculum content |
| `targetLanguage` | learner | the language being **taught** (Lingua) — its examples stay verbatim |
| organization default | tenant | fills gaps; never overrides an explicit user preference |
| help-center locale | reader | independent of product UI locale |
| document/export locale | requester | snapshotted on the export |
| original free-text locale | author | the language a note/answer was written in |

## Two hard rules

1. **Never overwrite original free text** from a parent, teacher, caregiver, therapist, or
   learner with a translation. Preserve the original; store a translated _projection_ separately
   when translation is required (carry `LanguageProvenance`).

2. **A learner's lesson language is independent of the parent's UI/notification locale.** UI
   locale ≠ instructional language ≠ target language. Code that reads "the locale" must say
   _which_ locale.

## The seven scopes people actually choose

The twelve contexts above are the model. Seven of them are things a human sets in a control,
and those are the ones with storage and an API:

| Scope | Owner | Stored as |
|---|---|---|
| `interface` | user | `user_language_preferences.ui_locale` (required) |
| `notification` | user | `.notification_locale` (nullable — null follows `ui_locale`) |
| `content` | user | `.preferred_content_locale` (nullable — null follows `ui_locale`) |
| `instructional` | learner | `language_profiles.preferred_instruction_language` |
| `communication` | learner | `language_profiles.communication_language` |
| `assessment` | learner | `language_profiles.assessment_language` |
| `curriculum` | learner | `language_profiles.curriculum_language` |

**A nullable scope stores `null` to mean INHERIT, never a copy of the value it inherits.** This
is the single most important implementation rule in the whole surface, and it is not a
stylistic preference:

- A parent who never touched their notification language keeps *following* their interface
  language when they later switch it. One who explicitly chose English keeps English. Copying
  the value down erases the difference permanently.
- "This child has their own language" is `value !== null`. That stays true when the family
  later switches to the same language. A cascade that decided preservation by *comparing
  values* would silently convert a deliberate choice into inheritance the moment the two
  happened to agree.

`planCascade` in the contract is the one function that makes this decision. Preview and apply
both call it, so "preview and apply agree" is a property of the code rather than a promise.

## Resolution precedence

`EffectiveLanguageResolver` (`@aivo/i18n-contract/resolver`) owns precedence for every scope.
It is one class, shared by the web request pipeline, identity-svc, family-svc and the mobile
provider — before it, each had its own idea of the ordering and they disagreed in exactly the
place a family notices.

**UI** — the only scope a `/<locale>` URL may steer, and the only one that reads device signals:

```
explicit (URL/header) → user preference → org default → cookie/device → Accept-Language → English
```

**Notifications** — the account only. A URL, a cookie and an `Accept-Language` header are all
properties of a *device*, and a message sent tomorrow from a queue has no device. Callers
snapshot the result at enqueue time, not at send time.

**Learner scopes** — deliberately blind to `explicit`, the cookie and `Accept-Language`:

```
learner override → family default → org default → English
```

A Spanish-UI parent must not drag their English-instructed child's lesson into Spanish, and
opening a `/es/` link must not re-teach a lesson. That is hard rule 2 above, expressed as a
precedence table rather than a convention.

**Assessment** — resolves like curriculum, then applies a hard constraint: the locale must be
certified (`ASSESSMENT_READY_READINESS`). A locale whose source changed after approval is *not*
certified for scoring even though it still reads as certified elsewhere. On constraint the org
fallback wins, then English, and `constrainedBy` says so out loud.

### The `explicit` flag

An org default **fills a gap; it never overwrites a choice** — and `explicit` on the stored
record is what makes that enforceable rather than aspirational. A row seeded from a browser
hint or backfilled by a migration has `explicit: false` and ranks *below* the org default
(while still beating the raw device signal underneath). Without the flag, a first-run
`Accept-Language` guess would be indistinguishable from a deliberate choice and would outrank
every school policy for the lifetime of the account.

`explicit` only ratchets up: a device hint written after a real choice cannot demote it.

### Measuring the fallback

Every resolution returns `source`, `requestedLocale`, `fallbackApplied` and an optional
`constrainedBy`. `fallbackApplied` is the `locale.fallback.served` tripwire — on a certified
non-English journey it must be false.

## AI / tutor language provenance

Generated artifacts (tutor chat, hints, feedback, parent summaries) must carry
`LanguageProvenance { requestedLocale, generatedLocale, sourceLocale, translationApplied, model,
promptVersion }`, and the output language must be validated before display. On mismatch: retry
with a stricter constraint, run a controlled translation, or fail to a localized recovery
message — never show the wrong language. Do **not** translate standard identifiers, math, code,
proper names, user-entered responses, or a Lingua lesson's target-language examples.


## Two topologies, one interface

AIVO runs two deployments that each store a learner's language:

| Topology | Learner language | User preferences |
|---|---|---|
| Microservices | family-svc `language_profiles` (canonical) | identity-svc `user_language_preferences` |
| In-app web backend | `learners.preferred_language` + `language_locked` | `web_user_language_preferences` |

They are **separate databases**, not two writers of one table, so the fix for the drift
between them is not a shared table — it is a shared interface each implements once:

- `LearnerLanguageRepository` (contract) → `FamilyLearnerLanguageRepository` /
  `WebLearnerLanguageRepository`
- `UserLanguageRepository` (web) → `IdentitySvcUserLanguageRepository` /
  `LocalUserLanguageRepository`

`resolveUserLanguageRepository` picks exactly ONE implementation from configuration: if
`IDENTITY_SVC_URL` is set, identity-svc is the store of record and the local table is
untouched; if it is not, the local table is the only store present. There is deliberately no
"write both" branch — a preference has one writer at a time, which is what stops a parent's
Spanish depending on which tier answered their last request. This mirrors the seam the repo
already uses for learner PINs (`src/lib/auth/learner-pin-remote.ts`).

### Reading legacy rows

`normalizeToSupported` (strict, BCP-47 only) guards every **write**. `normalizeLegacyLocale`
(also accepts language names — "German", "Español") is used only on **reads** of pre-existing
columns, because the old write path stored whatever it was given. The two are separate
functions on purpose: an API boundary must keep rejecting "German" as a locale, since
accepting prose on the write path is how a column meant for BCP-47 came to hold prose. A
reader that dropped those values to `null` would report an override as inheritance and let the
next cascade overwrite the very language the compatibility path exists to protect.

### `language_locked` is the discriminator

In the web topology, `language_locked` — not `preferred_language` — decides whether a stored
value is a *choice*:

| `preferred_language` | `language_locked` | Reads as |
|---|---|---|
| `"de"` | `true` | an override (`instructionalLocale: "de"`) |
| `"de"` | `false` | inheritance (`instructionalLocale: null`) — the family's value, written down |
| `null` | `false` | never set |

Reading the column regardless of the flag would present every learner the old cascade ever
touched as carrying an override, and the first cascade under the new rules would preserve the
entire estate and change nothing.

## Locale tags

The platform stores **supported base codes** (`es`, `ar`, `pt`), not region-qualified tags.
The API normalizes `es-MX`, `PT_BR` and `zh-Hant` on the way in and rejects anything it cannot
map. Region-specific *formatting* still happens — `LOCALES[id].dateLocale` is region-qualified
(`pt-BR`, `zh-CN`) — because separators and calendars differ by region while the catalog does
not. See `@aivo/i18n-contract/format`.

## Stable error codes

No language API returns user-visible English. Every failure carries a code from
`LOCALE_ERROR_CODES`; the client renders the sentence from its own `language.error.*` catalog
in the reader's language. The one screen where a user must never meet an untranslated sentence
is the one where they are trying to fix their language.

`LOCALE_UNSUPPORTED` (AIVO does not ship it) and `LOCALE_NOT_ENABLED_FOR_ORG` (AIVO ships it,
this school has not enabled it) are deliberately distinct — the UI needs the difference to say
"not available for your school yet" against the row the person actually clicked.
