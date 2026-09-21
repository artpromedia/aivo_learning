# Aivo Learning, Production Slices (D01 / D02 / D03)

Framework-ready React + Tailwind implementations of the three Design prompts, wired
for **10 locales** with `next-intl`. These are the developer handoff of the interactive
prototype in `AIVO Design Prompts.dc.html`.

## Stack assumptions
- Next.js App Router (RSC + `"use client"` islands) or any React 18 host.
- Tailwind CSS with the token preset in `tailwind.aivo-preset.js` (maps the Aivo
  design-system tokens onto semantic class names, `text-primary`, `bg-gradient-primary`,
  `font-heading`, `shadow-purple`, tutor colors, radii).
- `next-intl` for i18n; `clsx` for class composition.
- Prices come from `@aivo/billing-entitlements` via `lib/plans.ts`, never hard-coded.

```
tailwind.config.ts  ->  presets: [require("./tailwind.aivo-preset.js")]
```

## Internationalization
- Locales: **en · es · fr · de · pt · zh · ja · ko · ar · hi** (`i18n/config.ts`).
- **Arabic is RTL**, `LocaleHtml` sets `dir` from `dirForLocale(locale)`; every slice is
  built with logical layout (flex/grid + gap), so RTL mirrors without extra work.
- One flat catalog per locale in `messages/<locale>.json`, namespaced by screen
  (`common`, `home`, `pricing`, `getStarted`, `discovery`, `enquiry`, `tour`, `journeys`).
- Interpolations use `{n}`, `{ref}`, `{name}`, `{who}`, `{child}`, `{version}`, `{action}`.

## Screen map (prompt → slice → repo source)
| Prompt | Slice | Built from |
|---|---|---|
| D01 Homepage | `marketing/Hero`, `WorkedExample`, `WaysIn` | `(marketing)/page.tsx`, `home/ProfileToLessonExample.tsx` |
| D01 Pricing | `marketing/PricingTable` | `pricing/FamilyPlanCards.tsx`, `billing-entitlements/plans.ts` |
| D01 Getting started | `marketing/GetStartedFlow` | `families/get-started` |
| D01 Discovery | `marketing/InstitutionalDiscovery` | `institutions/discovery/page.tsx` |
| D01 Partner enquiry | `marketing/PartnerEnquiry` | marketing ContactForm + lead pipeline |
| D02 Product tour | `tour/ProductTour` | `home/ProfileToLessonExample.tsx` |
| D03 Messaging | `journeys/MultiChildMessaging` | `parent/views/MessagesView.tsx` |
| D03 IEP consent | `journeys/IepConsent` | `staff-iep/decide/StaffConsentView.tsx`, `apply-saga-runner.ts` |
| D03 Safety ops | `journeys/SafetyCaseOps` | `services/safety/notify.ts` |

## Design decisions carried from the readiness pack
- **Honest states everywhere.** Messaging, IEP and safety each take a state prop and
  render the full matrix (loading, denied/expired, failed+retry, stale/refresh, revoked,
  success). "Queued is not delivered"; consent is bound to one recommendation **and** base version.
- **Synthetic data is labeled** on every marketing example; scoring keys stay server-side.
- **Neurodiverse-first copy**, support named by accommodation, never by deficit.
- Deliberately **not** carried over from the current live homepage: the word "wedge"
  and the "visible progress in the first week" claim (flagged M01/M03).

## Wiring state props (D03)
```tsx
<MultiChildMessaging state={connection.stale ? "stale" : send.failed ? "failed" : "normal"} />
<IepConsent state={consent.status} onGrant={grant} onDecline={decline} />
<SafetyCaseOps state={saga.status} />
```
