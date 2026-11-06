# @aivo/i18n-contract

The **canonical, single-source internationalization contract** for AIVO Learning. Every app
(`apps/web`, `apps/help-center`, `apps/mobile`), every service, and the build-time translation
tooling consume this instead of hardcoding their own locale arrays, name maps, RTL sets, or
BCP-47 tables. Before this package those existed in **eight** drifting copies.

## Entries

| Import | Contains | Deps |
|---|---|---|
| `@aivo/i18n-contract` | `SupportedLocale` + `LocaleDefinition` registry, validation, direction/RTL, fallback chain, BCP-47 normalization (`zh-TW`→`zh`, `pt-PT`→`pt`, …), `Accept-Language` negotiation, `resolveLocale` precedence, cookie/storage keys, namespace manifest, glossary (`DO_NOT_TRANSLATE`/`PROPER_NOUNS`/`glossaryViolations`), language-context types | **none** (RN-safe) |
| `@aivo/i18n-contract/format` | Intl formatters: number, currency (minor-unit), percent, unit, date, time, relative time, list, plural category, `withLatinDigits` | none (Intl) |
| `@aivo/i18n-contract/numerals` | Typed-answer numerals per locale (K-T3): decimal comma and thousands separators, Arabic-Indic / full-width / Devanagari digits, ambiguity; read in the EXPECTED answer's locale | none |
| `@aivo/i18n-contract/response-language` | Deterministic check that a model reply is in the requested language (script + function words; documented limits) | none |
| `@aivo/i18n-contract/schema` | Zod schemas for locale, user language preferences, org policy, the stable-error envelope | `zod` |
| `@aivo/i18n-contract/locales.json` | the registry mirrored for non-TS consumers (Python `ai-svc`) | — |

## Rules

- **`zh` = Simplified Chinese** (`zh-Hans` / `zh-CN`). Traditional normalizes to `zh` today.
- **`defaultTimeZone` is unset by design** — time zone is a user/org property, not a language one.
- **Store canonical values** (ISO dates, minor-unit money, USD) and format at the edge via `./format`.
- Adding a locale: extend `LOCALES`, run `pnpm --filter @aivo/i18n-contract gen:json`, update Crowdin.
- `locales.json` is generated — never hand-edit it; the test suite fails if it drifts from `index.ts`.

## Commands

```bash
pnpm --filter @aivo/i18n-contract test      # unit tests (registry, BCP-47, negotiation, format)
pnpm --filter @aivo/i18n-contract build     # tsc → dist
pnpm --filter @aivo/i18n-contract gen:json  # regenerate locales.json from the TS registry
pnpm --filter @aivo/i18n-contract eval:model-language   # model-language eval sets: DRY RUN by default
```

The model-language evaluation sets (`evals/model-language/<locale>.json`) are machine-drafted
and unreviewed. The runner never calls a model unless a person passes `--execute --endpoint`,
writes results only outside the repository, and changes no locale certification record.

Platform audit + gates that consume this contract: `pnpm i18n:audit` (see
`docs/i18n/platform-i18n-audit.md`).
