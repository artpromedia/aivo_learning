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
| F1 | FAQ "Is AIVO really free to start?" | static text: _"every plan includes a 30-day free trial with **no credit card required**"_ | **Factually wrong** vs. the billing registry (see §3) |
| F2 | FAQ "What ages…", "data…", "share a learner…", "replace IEP…" | static text | Not searchable, not linkable, no source of truth |
| C1 | "Still stuck? support@…" | plain string | No form, no ticket, no confirmation, no audit |
| A1 | Category cards | `<div>` with no role/tabindex | **WCAG fail** — not keyboard-reachable, not announced as links |

## 3. Product-drift finding (critical)

The task brief lists a **Free / Pro / Premium / Enterprise** plan model and an existing FAQ
claiming a **30-day free trial with no credit card required**. The **canonical billing
registry** says otherwise:

- `@aivo/billing-entitlements` → `ALL_PLAN_IDS = ["family", "enterprise"]` — **two** tiers, not four. No `free`, `pro`, or `premium`.
- `services/billing-svc` `PLAN_CATALOG` → Family is **$39.99/mo per child** with a **30-day trial that REQUIRES a card** ("not charged until the trial ends"). Enterprise is **Contact Sales**.
- Both tiers include **all 14 tutors**; there are no per-tutor add-ons.

**Decision (per the brief's own rule "generate from / validate against the canonical
registry; do not publish unsupported claims"):** all billing content is generated from a
local registry snapshot (`src/content/registry.ts`) that is **drift-gated** against the real
packages (`registry.drift.test.ts`). The false "no credit card" claim is **corrected** in
`/articles/trial-policy` (with an explicit correction callout), and the plans article
(`/articles/plans-and-entitlements`) addresses the Free/Pro/Premium misconception directly.
Legacy `/articles/free-plan`, `/pro-plan`, `/premium-plan` slugs **permanent-redirect** to the
plans overview so any old "Pro/Premium" link still resolves.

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
| F1 | /help | "no credit card" FAQ | false claim | accurate trial policy | `/articles/trial-policy` | ✅ corrected | registry-validated | indexed | n/a | ✅ | rewrite + gate | drift.test | ✅ |
| F2 | /help | static FAQs | unlinkable | linked popular questions | 12 popular Qs → articles | ✅ | catalog | indexed | n/a | ✅ | real articles | integrity.test | ✅ |
| C1 | /help | support email string | no ticket | durable Contact Support flow | `/contact` → ticket + email + audit | ✅ | admin-svc/comms-svc (+ local store) | n/a | confirmation + request ID | labelled form, error assoc | full flow | support.test | ✅ |
| A1 | /help | card click target | WCAG fail | keyboard-accessible link cards | all cards `<Link>` | ✅ | n/a | n/a | n/a | focus-visible, 44px targets | semantics | integrity + manual a11y | ✅ |

## 5. Old artifacts

- `apps/web/src/app/(marketing)/help/*` — **deleted** (placeholder routes removed). `/help/*` now
  308-redirects to the help center (see route map).
- `marketing.pages.help` i18n blocks remain in `messages/*.json` but are **no longer rendered**
  (dead data). The corrected, canonical content lives in the help center. They can be pruned in a
  follow-up i18n cleanup.
