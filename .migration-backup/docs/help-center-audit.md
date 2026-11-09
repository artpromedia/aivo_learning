# AIVO Help Center — Current-State Audit & Stub Inventory

_Deliverables 1 (current-state audit) and 2 (stub & dead-link inventory)._

## 1. What existed before

The "help center" was **two server components** in the marketing app, both reading
the same i18n blob `marketing.pages.help`:

| File | Route | What it did |
| --- | --- | --- |
| `apps/web/src/app/(marketing)/help/page.tsx` | `/help` | Rendered 6 category **`<div>`** cards (not links) + 5 static FAQ blocks + a support email string. |
| `apps/web/src/app/(marketing)/help/onboarding/page.tsx` | `/help/onboarding` | Same content + a "back to setup" CTA. The screenshot page. |

Everything was hardcoded copy. There were **no** category pages, no articles, no
search, no contact form, no feedback, no admin, no content model, and no database.

## 2. Stub & dead-link inventory

| ID | Current control | Current behavior | Defect |
| --- | --- | --- | --- |
| S1 | "Getting started" card | non-interactive `<div>` | Dead card — no link, no destination |
| S2 | "Virtual Brain & tutors" card | `<div>` | Dead card |
| S3 | "Families & care teams" card | `<div>` | Dead card |
| S4 | "Schools & districts" card | `<div>` | Dead card |
| S5 | "Privacy & data" card | `<div>` | Dead card |
| S6 | "Billing & plans" card | `<div>` | Dead card |
| F1 | FAQ "Is AIVO really free to start?" | static text: _"every plan includes a 30-day free trial with **no credit card required**"_ | Stub: not searchable or linkable. (The claim matches the approved no-card trial — see §3.) |
| F2 | FAQ "What ages…", "data…", "share a learner…", "replace IEP…" | static text | Not searchable, not linkable, no source of truth |
| C1 | "Still stuck? support@…" | plain string | No form, no ticket, no confirmation, no audit |
| A1 | Category cards | `<div>` with no role/tabindex | **WCAG fail** — not keyboard-reachable, not announced as links |

## 3. Plan model (approved: Free / Pro / Premium / Enterprise)

The approved customer-facing plan model is **four tiers** — **AIVO Free, AIVO Pro, AIVO
Premium, AIVO Enterprise** — with a **30-day free trial that requires no credit card** on the
paid self-serve tiers. Tutor access scales by tier: Free and Pro include a subset; Premium and
Enterprise include all 14 tutors. (The pricing-team confirmed the plans were updated to this
model.)

**How the help center implements it:** all billing content is generated from a single local
registry snapshot (`src/content/registry.ts`) — articles never hardcode plan facts. Pro/Premium
**prices are not hardcoded**; articles link to the canonical pricing page for current numbers
(no risk of a stale price). Real plan articles exist at `/articles/free-plan`, `/aivo-pro`,
`/aivo-premium`, and `/enterprise-sponsorship`; `/articles/plans-and-entitlements` answers
"How do AIVO Free, Pro, Premium, and Enterprise differ?". `/articles/trial-policy` states the
30-day no-card trial. Legacy `pro-plan` / `premium-plan` / `what-the-family-plan-includes`
slugs permanent-redirect to the new ones.

**Drift gate:** `registry.drift.test.ts` validates the snapshot against `@aivo/brand` (tutors)
and the canonical tutor SKU mapping in `@aivo/billing-entitlements` (the all-tutor tiers resolve
to all 14 SKUs; `enterprise` is the shared anchor), plus internal entitlement consistency.

> **Reconciliation note:** the in-repo `@aivo/billing-entitlements` / `services/billing-svc`
> still encode the prior `family | enterprise` tiering (with a card-required trial). Updating
> those packages to the 4-tier model is a **platform-wide billing change** affecting ~30
> services (PlanId type, SKU maps, Stripe products, subscription logic) and is **out of scope
> for the help-center task** — it is flagged here as a separate follow-up. The help center
> reflects the approved policy today; the drift gate validates the stable anchor + tutor
> mapping so it stays honest as billing-entitlements is reconciled.

## 4. Audited-surface resolution table

Each pre-existing surface, resolved end-to-end. Status legend: ✅ done.

| ID | Current route | Current control | Current behavior | Expected behavior | Destination | Content | Backend | Search | Support escalation | A11y | Fix | Tests | Final |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | /help | Getting started `<div>` | dead | links to populated category | `/getting-started` (14 articles) | ✅ | file catalog (+DB schema) | indexed | category + article escalation CTAs | links + focus ring | card → `<Link>` | integrity.test | ✅ |
| S2 | /help | Tutors `<div>` | dead | category page | `/ai-tutors` (19) | ✅ | catalog | indexed | CTA | ✅ | `<Link>` | integrity.test | ✅ |
| S3 | /help | Families `<div>` | dead | category page | `/families-care-teams` (17) | ✅ | catalog | indexed | CTA | ✅ | `<Link>` | integrity.test | ✅ |
| S4 | /help | Schools `<div>` | dead | category page | `/schools-districts` (20) | ✅ | catalog | indexed | CTA | ✅ | `<Link>` | integrity.test | ✅ |
| S5 | /help | Privacy `<div>` | dead | category page | `/privacy-data` (16) | ✅ | catalog | indexed | privacy-team CTA | ✅ | `<Link>` | integrity.test | ✅ |
| S6 | /help | Billing `<div>` | dead | category page | `/billing-plans` (18) | ✅ generated from registry | catalog | indexed | sales CTA | ✅ | `<Link>` | drift.test | ✅ |
| F1 | /help | trial FAQ | unlinkable stub | accurate, linked trial policy (30-day, no card) | `/articles/trial-policy` | ✅ | registry-driven | indexed | n/a | ✅ | real article + gate | drift.test | ✅ |
| F2 | /help | static FAQs | unlinkable | linked popular questions | 12 popular Qs → articles | ✅ | catalog | indexed | n/a | ✅ | real articles | integrity.test | ✅ |
| C1 | /help | support email string | no ticket | durable Contact Support flow | `/contact` → ticket + email + audit | ✅ | admin-svc/comms-svc (+ local store) | n/a | confirmation + request ID | labelled form, error assoc | full flow | support.test | ✅ |
| A1 | /help | card click target | WCAG fail | keyboard-accessible link cards | all cards `<Link>` | ✅ | n/a | n/a | n/a | focus-visible, 44px targets | semantics | integrity + manual a11y | ✅ |

## 5. Old artifacts

- `apps/web/src/app/(marketing)/help/*` — **deleted** (placeholder routes removed). `/help/*` now
  308-redirects to the help center (see route map).
- `marketing.pages.help` i18n blocks remain in `messages/*.json` but are **no longer rendered**
  (dead data). The corrected, canonical content lives in the help center. They can be pruned in a
  follow-up i18n cleanup.
