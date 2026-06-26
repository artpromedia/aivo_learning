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

## Resolution precedence (UI locale)

`resolveLocale()` in the contract implements:

```
explicit (URL/header) → user preference → org default → cookie/device → Accept-Language → English
```

An org default only **fills the gap** when the user has expressed no preference — it does not
override an explicit choice (unless a documented org policy requires it). `resolveLocale` returns
the `source` so a fallback to English can be emitted as a metric (a defect on a supported-locale
journey, per the observability brief).

## AI / tutor language provenance

Generated artifacts (tutor chat, hints, feedback, parent summaries) must carry
`LanguageProvenance { requestedLocale, generatedLocale, sourceLocale, translationApplied, model,
promptVersion }`, and the output language must be validated before display. On mismatch: retry
with a stricter constraint, run a controlled translation, or fail to a localized recovery
message — never show the wrong language. Do **not** translate standard identifiers, math, code,
proper names, user-entered responses, or a Lingua lesson's target-language examples.
