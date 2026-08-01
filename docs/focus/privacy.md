# AIVO Focus — privacy pack (data inventory, retention, store declarations)

The honest, repo-grounded answer to "what does Focus know about my child?"
Every claim below cites the schema or contract that enforces it. Companion
docs: `docs/focus/rollout.md` (rollout/rollback),
`docs/mobile-app/22-ios-family-controls.md` (iOS privacy invariants,
test-enforced), `docs/mobile-app/21-store-review-package.md` §2 (base-app
store matrices — the Focus rows below are additive deltas to those),
`docs/release/store-submission-checklist.md` (operator actions of record).

## 1. Data inventory — what Focus STORES

All rows are tenant- and learner-scoped, keyed by opaque ids, and reachable
only through the authenticated BFF (platform-scope surfaces show opaque ids
only). Sources: `apps/web/src/server/db/schema/focus.ts` (web BFF domain),
`packages/db/src/schema/focus-billing.ts` (billing-svc domain),
`packages/focus-contract/src/protocol.ts` (wire contract).

| Category | Table(s) | What is actually stored |
|---|---|---|
| Device capability | `focus_pairing_codes.capability_report`, device rows | Platform (`aivoos`/`android`/`ios`), management mode, capability **enum values** + verification status, app/OS versions. iOS app selection is stored as **counts only** — `{apps, categories, domains}` numbers (`FocusCapabilityReport.iosSelection`) |
| Counts + timestamps | `focus_sessions` | Session type, requested/verified capability tier, `started_at` / `local_deadline` / `settled_at`, outcome + release reason, policy version/checksum, idempotency `client_operation_id` |
| Policy | `focus_policies` | Parent policy config (protected session types, max duration, break allowance, reduced-protection permission, schedules) — versioned + checksummed, zod-validated at every edge |
| Session records | `focus_sessions` + `lock_sessions` v1 mirror | The tier-honest session history shown to parents; every transition audited with actor + method on the tamper-evident audit chain |
| Device links + pairing | `learner_device_links`, `focus_pairing_codes` | Which device is linked to which learner, by whom, when; pairing codes as **hashes** with TTL + single-use state |
| Release + recovery | `focus_release_commands`, `focus_recovery_challenges` | Release rail states (requested → delivered → acknowledged → verified) with actor + role; offline-recovery QR challenges as **token hashes**, single-use, 10-min TTL |
| Entitlement/billing | `focus_addon_entitlements` (web projection), `focus_addon_subscriptions` + `focus_addon_events` (billing-svc) | Add-on status, origin (`stripe`/`apple`/`google`/`device_included`/`contract`), external subscription reference, period/grace timestamps, catalog version. Never card data — payments live with Stripe/Apple/Google |

## 2. What Focus NEVER stores (enforced, not promised)

- **FamilyActivity tokens / selected app identities** — the parent's iOS
  app/category/website picks persist ONLY in on-device App Group storage;
  JS and the server receive counts. Enforced by
  `apps/mobile/src/__tests__/aivo-focus-*.test.ts` (counts-only privacy)
  and typed by `FocusCapabilityReport.iosSelection`.
- **Usage history of other apps** — Focus observes and controls only the
  AIVO session; it records no browsing, screen-time, or third-party app
  usage of any kind.
- **Raw passcodes** — the kiosk `exitPasscode` is write-only: hashed at
  rest on upsert, redacted from every GET, compared timing-safe.
- **Plaintext pairing codes / recovery tokens** — only hashes are stored
  (`code_hash`, `token_hash`); denial responses are generic by design.
- **Location, contacts, camera/mic capture** — Focus adds no such source;
  the base app's inventory (`docs/mobile-app/21` §2.1) is unchanged.
- No advertising/analytics SDK is added by Focus; learner events use
  opaque ids (`focus_*` analytics namespace, design doc 10).

## 3. Retention and deletion

Focus rows follow the platform's account lifecycle — they are learner- and
account-scoped records, not a separate silo:

- **User-initiated account deletion** (Apple 5.1.1(v) / Play data-deletion
  policy): `POST /api/account/deletion-request` creates the durable
  `account_deletion_requests` row (web migration `0047`, platform `0192`),
  with the published **30-day completion SLA**
  (`apps/web/src/content/legal/delete-account.md`). Execution runs through
  the admin-gated erasure workflow; the operator runbook enumerates the
  requester's learners, and **Focus tables are in scope for that erasure**:
  `learner_device_links`, `focus_pairing_codes`, `focus_sessions`,
  `focus_policies`, `focus_release_commands`, `focus_recovery_challenges`,
  `focus_addon_entitlements` are learner/tenant-scoped and are deleted with
  the learner's education record (FERPA erasure cascades every
  learner-scoped table).
- **Billing records** (`focus_addon_subscriptions`, `focus_addon_events`)
  are financial records: they are detached from deleted learner identities
  (opaque external refs remain for accounting/refund-dispute obligations)
  rather than silently dropped; the store keeps its own transaction history
  under Apple/Google account rules regardless of anything AIVO deletes.
- **The audit chain is retained** (tamper-evident, erasure itself is
  recorded) — audit entries reference opaque ids, never shielded-app data.
- **Self-expiring rows**: pairing codes and recovery challenges carry TTLs
  and single-use states; expired rows are purgeable at any time without
  user impact.
- **School-linked learners**: district/DPA governance applies exactly as
  for the rest of the education record (`docs/mobile-app/21` §4) — Focus
  adds no new exception.

## 4. Apple App Privacy declaration — Focus DELTAS (operator files in ASC)

Relative to the already-derived base matrix (`docs/mobile-app/21` §2.2).
Nothing moves to "used for tracking" — declare **no tracking**, unchanged.

| Apple data type | Delta | Exact answer |
|---|---|---|
| Purchases → Purchase History | Extend existing YES | Focus add-on subscription state (`aivo.focus.monthly`), server-verified; linked to user; app functionality |
| Usage Data → Product Interaction | Extend existing YES | Focus session records: session type, protection tier, start/end timestamps, outcome; linked to user; app functionality. NOT third-party app usage |
| Identifiers → Device ID | Extend existing YES | Adds the learner-device link (opaque device id) for Focus device management; linked to user; app functionality |
| Sensitive/Other → "Screen Time / Family Controls data" | **No new collection to declare** | Shielded-app selections never leave the device (counts only cross the wire). Do NOT declare collection of Screen Time data; App Review notes should state the counts-only design explicitly |
| Everything else (Location, Contacts, Browsing History, Financial Info, Search History, Diagnostics, Health) | Unchanged | Focus adds no source |

## 5. Google Play Data Safety — Focus DELTAS (operator files in Play Console)

Relative to the base matrix (`docs/mobile-app/21` §2.3). All collection
remains "required", encrypted in transit, not shared, not sold; deletion
URL unchanged (`https://app.aivolearning.com/delete-account`).

| Play category | Delta | Exact answer |
|---|---|---|
| App activity → App interactions | Extend existing YES | Focus session records (type, tier, timestamps, outcome) — AIVO sessions only, never other-app activity |
| Financial info → Purchase history | Extend existing YES | Focus add-on subscription state (`aivo.focus.monthly`), server-verified |
| Device or other IDs | Extend existing YES | Opaque learner-device link id for Focus device management (plus the existing push token row) |
| "Apps on device" / app inventory | **NO** | Screen pinning + Device Owner lock task manage the AIVO app itself; Focus never reads or transmits the device's app list |
| Audio / Location / Web browsing | NO (unchanged) | Focus adds no source |

Also note for the Play permissions declaration: the managed-Android path
uses Android Enterprise Device Owner provisioning (QR, dedicated devices) —
declared via the standard Device Admin/Enterprise questionnaire facts, not
a runtime dangerous permission; standard-Android pinning uses no special
permission at all.

## 6. Parent consent language (snippet of record)

Present at Focus setup (per learner, adult-role gated), in addition to the
platform's COPPA consent — keep in lockstep with the i18n catalogs:

> **Focus needs your OK.** Focus keeps {learnerName}'s AIVO learning
> sessions distraction-free on the devices you link. To do that, AIVO
> stores: which devices you linked, what protection each device can
> honestly provide, your Focus rules (like session length), and a record
> of each Focus session (when it started, how it was protected, how it
> ended). On iPhone and iPad, the apps you choose to shield **stay on the
> device — AIVO only ever sees how many** apps, categories, and websites
> you picked, never which ones. Focus never watches what {learnerName}
> does in other apps, never tracks location, and never blocks emergency
> help, breaks, or accessibility tools. You can unlink a device or turn
> Focus off at any time, and deleting your account deletes these records
> under our 30-day deletion promise.

## 7. COPPA / FERPA notes

- **COPPA**: Focus configuration is exclusively adult-initiated (pairing
  requires parent confirmation; the child never self-enrolls). Focus
  collects no new category of child personal information beyond the
  existing consented education record: session/device records fall under
  the platform's verifiable parental consent (`consent_records`,
  `COPPA_PARENTAL`), and the counts-only iOS design means no child app
  usage or app inventory is ever collected. No behavioral advertising, no
  tracking (unchanged, §2.1 of doc 21).
- **FERPA**: Focus session records attached to school-managed learners are
  part of the education record — district DPA governance, access logging
  on the audit chain, and the admin-gated erasure workflow apply. District
  Focus policies are versioned/checksummed and audited like every other
  PolicyConfig; accessibility allowances are additive-only by schema, so a
  district policy can never strip a learner's assistive tools.
- **Honesty invariant** (PRODUCT-SPEC): pending/delayed states never claim
  protection; "Device locked" renders only for verified lock-task tiers —
  enforced in CI by `pnpm audit:focus-truth`.
