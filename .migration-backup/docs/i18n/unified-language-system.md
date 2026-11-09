# Unified language-switching system — architecture and decisions

Status: implemented on `claude/unified-i18n-system-hvgg9b` (remediation of the
gaps in `docs/i18n-localization-gap-report.md` and `docs/super-app-i18n-gap-report.md`).
This document records the load-bearing decisions; the contracts live in code
(`packages/i18n-contract`, `packages/language-picker`) and in the tests named below.

## The one-registry rule

`@aivo/i18n-contract` is the sole locale registry: tags, endonyms, direction,
readiness, publication, cookie/storage/header names, error codes, resolver
precedence. Nothing else may declare a supported-locale array or a native-name
map. Enforced by `scripts/check-locale-single-registry.mjs` (release gate
`i18n:single-registry`) — test files may pin the canonical list as a drift
assertion; runtime source may not.

## The option-source contract (anonymous is never empty)

Every switcher renders rows through a three-layer overlay, strongest first:

1. **Account payload** — `GET /api/account/language-preferences` (authenticated):
   stored + effective preference, organization availability, policy locks,
   readiness, and server-computed `capabilities`.
2. **Public endpoint** — `GET /api/public/locale-options` (anonymous, cacheable,
   no account/tenant/policy data): the contract's `publicLocaleOptions()` rows.
3. **Bundled registry** — the same `publicLocaleOptions()` computed in the
   client from the contract shipped in the bundle: synchronous, offline-safe.

A 401 from the account endpoint therefore means *anonymous mode* — never an
empty or broken picker (asserted in `apps/web/src/components/i18n/
LanguageSwitcher.test.tsx` and `e2e/tests/ui/language-picker.ui.spec.ts`).

**Publication truth** is the registry's `translationStatus`
(`isLocalePublished`) — there is deliberately no second publication flag for
switcher options. An unpublished locale renders as a visible, disabled row with
the worded `disabledReason: "released"` chip (`language.status.notReleased`),
so it can never be navigated to. The marketing flag `locale.ar.published`
remains only as a *commercial content* gate (government-partner surfaces); it
no longer gates any language control, and the unreachable `/ar` placeholder
page it guarded was deleted (the middleware locale rewrite had already
shadowed it).

## Scope separation and the write path

Interface (`uiLocale`), notification and learning-content language are separate
scopes; a `uiLocale` PATCH never touches the others (pinned in
`services/identity-svc/tests/language-preferences.test.ts`). Signed in, the
account write is authoritative and happens FIRST; the cookie is a cache
refreshed after a 2xx, and the route re-issues the CURRENT logical location —
path, query, hash — under the new prefix. Signed out, the cookie is the store,
and the panel says so (`prefs.signedOutNote`).

**Device→account seeding:** after sign-in, an account with *no stored row* and
a device cookie choice gets that choice written once as `source: "device_hint"`
(`explicit: false` — an org default may still overlay it; a real choice
replaces it; a stored preference is never overwritten). Implemented in
`useLocalePreferences` (web) and `useAccountLocale` (mobile); not a user
action, so it announces nothing.

## Capability-gated family cascade

The preferences payload now carries
`capabilities: { canManageFamilyLanguage: boolean }`, computed **on the
server** from authoritative guardianship: `learners.parent_id`,
ACCEPTED/ACTIVE `learner_parents` seats, ACCEPTED `guardian` access grants
(identity-svc), or `learners.guardian_ids` (web-local topology). Role strings,
pathnames and shells are never consulted. The cascade offer and the family
card render only on `true`; the cascade endpoints (web BFF and family-svc)
independently refuse callers who guard no learners with
`LANGUAGE_PREFERENCE_FORBIDDEN` — hidden UI is a courtesy, not the
enforcement. `family-svc` learner listing carries an explicit tenant predicate
in addition to RLS, so a guardian identity under a foreign tenant's token
resolves to zero learners even on privileged connections.

## Announcements

Exactly one `LocaleLiveRegion` pair mounts at each app root (web root layout;
help-center layout; platform-admin layout). Success announces politely in the
NEW language, failure assertively in the OLD; never a toast plus a region for
the same event.

## The shared picker primitive

`packages/language-picker` holds the single keyboard/focus/screen-reader
implementation (APG combobox/listbox hybrid; diacritic-fold search; worded
chips; per-row `lang`; LTR-pinned tag lines; ≥44px targets; logical CSS) used
by help-center and platform-admin. It is data-agnostic: hosts supply
already-translated labels, contract-derived options, and the commit handler,
so it can never become a second registry or persistence path. `apps/web` keeps
its in-app implementation of the same interaction contract (it predates the
package and carries the account overlay); folding it onto the package is
follow-up work, tracked as a residual, not claimed.

## Marketing surface placement

Header (from `lg`), drawer (below `md`), footer control (below `lg`) — the
footer exists precisely because the measured Arabic header at 768–1023px has
zero slack for any added control (the mission's rule: a footer control only
where the header/drawer pair is not persistently discoverable).

## Platform Admin localization decision

The former "English-only by design" policy (`apps/platform-admin/src/copy.ts`,
decision record 04.3) is superseded: Platform Admin now carries the shared
i18n foundation (next-intl over the contract, cookie `aivo_admin_locale`, no
locale-prefixed routes so deep links and query params survive, dynamic
`html[lang]/[dir]`, per-key English fallback) and localized **global chrome,
auth, navigation, settings and errors**. Deep console bodies remain English,
inventoried in the ratcheted baseline of
`scripts/check-language-surface-copy.mjs` (release gate `i18n:surface-copy`),
which may only shrink.

## Release gates added

| Gate | Script | Fails when |
| --- | --- | --- |
| `i18n:single-registry` | `check-locale-single-registry.mjs` | a supported-locale array or native-name map appears outside the contract |
| `i18n:surface-copy` | `check-language-surface-copy.mjs` | switcher-adjacent chrome carries hard-coded user-facing copy (baseline shrink-only) |
| `i18n:audit` (existing) | `i18n-audit.mjs` | a locale exists without complete catalogs, or any EN-identical/missing value regresses |

Adding a locale to the contract without catalogs fails `i18n:audit` (P0);
without a publication decision it cannot compile (`translationStatus` is a
required field of `LocaleDefinition`).
