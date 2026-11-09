# Translation pipeline

How AIVO Learning scales UI translation beyond hand-authoring, across all supported locales.

English (`apps/web/messages/en.json`) is the **single source of truth**. Every other catalog
is **deep-merged over English at runtime** (`src/i18n/request.ts`), so a missing or rejected
translation silently falls back to the English string — there is **no parity gate**. That one
design choice is what makes everything below safe: machine translation can be *best-effort* and
can never render `undefined` or break a build.

## Two pipelines, one ownership rule

```
                 ┌─────────────────────────────────────────────┐
   en.json ────► │ Crowdin (TMS)         human-reviewed truth   │ ──► PR: l10n/crowdin
   (source)      │   • translators + translation memory         │
                 │   • authority for any key it has             │
                 └─────────────────────────────────────────────┘
        │
        │        ┌─────────────────────────────────────────────┐
        └──────► │ Claude MT (i18n:mt)   additive backfill      │ ──► PR: l10n/machine-translation
                 │   • fills only keys Crowdin hasn't delivered  │
                 │   • ICU + glossary validated, else → English  │
                 └─────────────────────────────────────────────┘
```

**Ownership rule:** `i18n:mt` is **additive-only** — it writes a key only if that key is
**absent or blank** in the target catalog. A human/TMS translation is never overwritten by
machine output. Claude is the **only** machine engine (Crowdin's auto-MT is disabled), so the
glossary- and ICU-validated output is never silently replaced by a weaker one.

**Self-healing:** when a Crowdin PR merges, it may leave some keys untranslated. The push to
`main` re-triggers `i18n:mt`, which backfills those gaps. Steady state: every key is either
human-reviewed (Crowdin) or machine-translated-and-validated (Claude) or English (fallback).

**Two surfaces — flat strings vs. structured lists.** `i18n:mt` operates on the *flat string
surface* (~2,800 keyed strings: the learner stage, tutors, nav, onboarding, auth, …). It does
**not** translate array/list values (~150 paths: `parent.resources.list`, `teacher.calendar.events`,
weekday names, …) because the runtime fallback replaces arrays *wholesale*, so a partial machine
translation would corrupt them. **Arrays are TMS-owned** — Crowdin translates the string values
inside JSON arrays/objects natively while preserving structure and non-text fields. The MT
dry-run prints the count of excluded array paths so the boundary is never silent.

## Guardrails (why MT is safe here)

Each candidate is gated by `validate.ts` before it is written:

| Check | Module | Failure behaviour |
|---|---|---|
| **ICU placeholder parity** — same `{name}`, `{count, plural …}`, `<tags>` as the source | `icu.ts` (same parser next-intl uses) | key dropped → English |
| **Invalid ICU syntax** — would throw at format time | `icu.ts` | key dropped → English |
| **Glossary / do-not-translate** — `AIVO`, `IEP`, `504`, `SSO`, `PIN`, … survive verbatim | `glossary.ts` | key dropped → English |
| **Non-empty** | `validate.ts` | key dropped → English |

`glossary.ts` also carries `PROPER_NOUNS` (tutor/mascot names like *Cloud*, *Nova*, *Sage*) that
are passed to the model as a hint but **not** hard-checked, because they are ordinary words too.

## Commands

```bash
# Preview the delta — no API calls, no writes (works with no API key):
pnpm --filter @aivo/web i18n:mt -- --dry-run

# Calibrate quality cheaply on one surface (e.g. compare MT vs. the hand-authored learner strings):
ANTHROPIC_API_KEY=… pnpm --filter @aivo/web i18n:mt -- --namespaces learner --locales de --limit 10

# Full backfill, all locales / namespaces:
ANTHROPIC_API_KEY=… pnpm --filter @aivo/web i18n:mt

# Validate the translations already committed (ICU + glossary parity):
pnpm --filter @aivo/web i18n:check            # advisory, exit 0
pnpm --filter @aivo/web i18n:check -- --strict # exit non-zero on any issue
```

Flags: `--locales de,ja` · `--namespaces learner,common` · `--model claude-…` · `--limit N` ·
`--overwrite` (re-translate existing keys) · `--chunk N` (keys per request, default 40).

## Models & cost

Per-namespace model selection (`config.ts`): tone-critical, human-facing surfaces
(`learner`, `marketing`, `mobile`, `onboarding`, `auth`, `common`, `homeworkHelper`) use
**`claude-opus-4-8`**; the long tail uses **`claude-sonnet-4-6`**. Override with `--model`.

A complete first pass over all ~4,500 source strings × 9 locales is roughly **1M input /
750K output tokens** — single-digit dollars (and cheaper on the Message Batches API at 50%).
Incremental runs (only the keys you just changed in `en.json`) cost pennies. The real
constraint is human review of tone-critical strings, not money — which is exactly what the
Crowdin half of the pipeline is for.

## CI

| Workflow | Trigger | Effect | Inert until |
|---|---|---|---|
| `ci.yml` → *i18n parity (advisory)* | every push/PR | reports ICU/glossary drift, **non-blocking** | — |
| `i18n-mt.yml` | push to `main` touching `en.json`, or manual | Claude backfill → PR | `ANTHROPIC_API_KEY` secret |
| `crowdin.yml` | push to `en.json`, weekly, or manual | upload source / download translations → PR | `CROWDIN_*` secrets |

Both PR-producing workflows are **inert until their secrets exist**, so they can live on `main`
with no effect until you wire up the Crowdin project / Anthropic key.

## Adding a locale

1. Add the base code to `locales` in `src/i18n/request.ts` (and RTL set if needed).
2. Add it to `TARGET_LOCALES` + the name maps in `config.ts` (`config.test.ts` enforces parity).
3. Add the language as a target in the Crowdin project (and a `languages_mapping` entry in
   `crowdin.yml` if Crowdin uses a region code, e.g. `zh-CN`).
4. Run `pnpm --filter @aivo/web i18n:mt -- --locales <code>` for an instant first pass.
