# Gate B Proposal 10 — Attribution, Campaign Registry, and Consented Audience Inputs (D18: MK-8, MK-9, MK-10)

**Status:** Gate B proposal (no product code, no migration applied).

## 1. What the screen shows without it
- UTM parameters and referral/coupon codes are dropped between public landing, sign-up, and subscription activation.
- Campaign metadata is a hardcoded constant instead of a persisted registry, marketing events are not stored, and audience exports lack product opt-in consent inputs.

## 2. Smallest option (recommended)
- Persist first-touch and last-touch attribution (`utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `coupon_code`) on sign-up (`user_attribution`) and carry it onto `subscriptions` at checkout completion.
- Add `marketing_campaigns` registry table and `marketing_events` append-only table (visit -> signup -> trial -> paid funnel counts, aggregate only — zero learner names or unconsented family emails).
- Wire product newsletter/marketing opt-in consent flags (`marketing_consent_at`, `marketing_consent_source`, `unsubscribed_at`) as the sole input to audience exports, refusing any row without active opt-in consent (MK-10, MK-14).

## 3. Schema changes (Gate B)
- New tables: `marketing_campaigns`, `marketing_events`, `user_attribution (user_id uuid PK, utm_source text, utm_medium text, utm_campaign text, coupon_code text, captured_at timestamptz)`.
- Additive columns on `users` (or `user_marketing_preferences`): `marketing_opt_in boolean NOT NULL DEFAULT false`, `marketing_opt_in_at timestamptz`, `marketing_opt_out_at timestamptz`.

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `GET / POST / PATCH /api/admin-svc/marketing/campaigns` | `price_campaigns.read` / `price_campaigns.draft` (`MARKETING`, `PLATFORM_ADMIN`) | Platform marketing | `SUPPORT`/`SALES` -> `403`. |
| `GET /api/admin-svc/marketing/funnel` | `reports.read` (`MARKETING`, `FINANCE`, `SALES`, `PLATFORM_ADMIN`) | Aggregate counts only | Response schema asserts zero email/learner-name fields. |
| `POST /api/admin-svc/marketing/audience-export` | `price_campaigns.draft` + step-up (`data:export`) | Adult opted-in accounts only | Unconsented parents, opted-out accounts, and all learner accounts are excluded; test verifies 0 unconsented rows exported. |

## 5. Audit & personal data
- **Audit:** Campaign writes and audience exports logged in `admin_audit_log` + `audit_events` with row count and filter criteria.
- **Personal data:** Funnel reads carry zero PII; audience export is strictly limited to explicitly opted-in adult contacts and excludes every learner record.
