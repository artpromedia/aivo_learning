# Localization

## Ten locales, one catalog

`src/i18n.tsx` reads the **same** `apps/web/messages/*.json` the web app uses,
through the canonical `@aivo/i18n-contract` registry: `en, es, fr, de, pt, zh,
ja, ko, ar, hi`. Device language is detected on first launch via `Intl`; a
stored preference overrides it. Lookup falls back to English **per key**, the
same deep-merge semantics next-intl gives the web.

`useTranslations(ns)` returns an ICU-lite `t(key, vals)` supporting `{var}` and
`{n, plural, one {…} other {…}}`, plus `t.raw`.

## What was actually wrong

Every screen imported `useTranslations`, which made the status look finished.
It wasn't: **83 user-visible strings were English literals**, including
Billing, Care team, Caregiver home, the entire learner home voice, the error
boundary, the switch-scanning bar, and the caregiver "not shared" explanations.

A Spanish-speaking parent read their plan, their child's care team and their
own access restrictions in English. A learner using read-aloud heard an English
greeting whatever their device language, because the string passed to TTS was a
literal too.

*The file imports the translator* is not the same claim as *the screen is
localized*, and only a check that reads the rendered strings can tell them
apart.

## The gate

`npm run audit:copy` (blocking in the Mobile workflow) scans:

- text inside `<Text>`, **including mixed content** — `<Text>Step {n} of
  {total}</Text>` is just as untranslated as a bare literal, and more likely to
  be grammatically wrong once translated, because word order differs;
- string literals inside JSX expressions — `{done ? "Continue Quest" : "Browse
  tutors"}` renders copy;
- props that reach a screen reader or the screen: `accessibilityLabel`,
  `accessibilityHint`, `placeholder`, `label`, `title`, `body`.

It uses real scanners, not regexes, for template literals, JSX open tags and
nested calls. The naive versions truncated findings into unreadable fragments
and hid the Main Brain visual's English screen-reader description entirely.

It does **not** flag: message keys (camelCase / dotted tokens), comparison
operands (`status === "trialing"`), call arguments (`t("emptyToday")`), or
fixtures under `__tests__`.

## Grammar-safe interpolation

Two patterns were removed because they produce broken sentences in translation:

1. `ScopeGate` took an English fragment (`label="the calendar"`) and
   interpolated it into a translated sentence. The prop is now a message
   **key** (`sectionKey`), so each locale supplies its own grammar and article.
2. `{name.toUpperCase()} AT A GLANCE` uppercased a name in code — wrong in
   Turkish, meaningless in scripts without case. It is now a key with `{name}`,
   so casing and word order live in the catalog.

Cheer buttons in Caregiver home resolve their key for **both** the button label
and the message body that is sent, so the family receives the encouragement in
the caregiver's language rather than an English literal.

## RTL

`I18nManager` mirroring with an explicit restart signal when the native flip
needs a reload. Directional icons mirror; symbolic ones do not. Locale
selection lives in mobile Settings.
