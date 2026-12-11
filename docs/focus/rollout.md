# AIVO Focus — rollout order, flag flips, and rollback procedures

Operator playbook for taking AIVO Focus from dark code to GA, and for
turning any part of it off again without stranding a child or corrupting
billing state. Everything here binds to real controls in this repo:

- **Flags**: `packages/feature-flags/src/enterprise-flags.ts`
  (`AIVO_FEATURE_FOCUS_*`, registered defaults + `ENTERPRISE_FLAG_META`) —
  mounted for web pods via `infra/k8s/web/base/feature-flags-configmap.yaml`
  (`aivo-web-flags`; the ONLY map web pods envFrom) and for backend services
  via `infra/k8s/base/enterprise/feature-flags-configmap.yaml`, kept in
  lockstep by `pnpm ci:web-feature-flags`.
- **Kills**: `AIVO_KILL_FOCUS` (family-wide) and per-flag
  `AIVO_KILL_FOCUS_<SUFFIX>` — resolved by the tenant flag resolver with
  precedence kill > tenant override > env default.
- **Readiness**: the "AIVO Focus readiness (per surface)" section of
  `pnpm readiness:ops-report`
  (`scripts/ci/generate-operational-readiness-report.mjs`), fed by
  `docs/release/focus-external-requirements.json` (fail-closed ledger) and
  the live exit status of `pnpm aivoos:evidence`.
- **Truth gate**: `pnpm audit:focus-truth`
  (`scripts/ci/check-focus-truth.mjs`) — release-gate lint binding every
  protection claim to the `FocusCapability` enum.
- **Physical certification**: `pnpm focus:certification`
  (`scripts/focus/check-certification-evidence.mjs`, fail-closed against
  `docs/release/focus-certification-evidence.json`; runbooks in
  `docs/focus/certification.md`). Steps 2, 3, 4, 5 and 6 below each have a
  matching certification target; a step's hardware entry criterion is met
  only when its target's run is recorded and the gate accepts it.

Cross-references: `docs/focus/qualification-report.md` (per-surface
code-ready / build-ready / externally-approved / physically-qualified
status and the concrete external blockers), `docs/release/focus-browser-matrix.json`
(fail-closed browser certification matrix), `docs/devices/aivoos-release-readiness.md`
(AivoOS hardware evidence ledger), `docs/mobile-app/22-ios-family-controls.md`
(Apple entitlement, fail-closed), `docs/focus/privacy.md` (data inventory +
store declarations), `docs/release/store-submission-checklist.md`
(console-only actions).

## Kill-switch semantics (read before any flip)

### P08 scoped-release proposal — UNAPPROVED, not an evidence waiver

Every advertised inclusive/device tier remains HOLD while its human,
physical, Apple and exact-candidate proof is absent. A proposed narrower
release must be approved as a new product scope by product/legal/accessibility,
evaluated by P11, then enforced by P01's controlled rollout. Do not merely
change `inclusive=false`, relabel browser guard as OS lockdown, or treat this
paragraph as approval. The only path to `inclusive=false` is the committed,
approval-backed decision record in §6. Accessibility requirements for any still-offered
learner/device/profile are NOT removed by excluding a Focus protection tier.

The existing mobile-store-contract `initial` profile is the concrete
no-native-Focus proposal: use its canonical EAS/build flags, with
`AIVO_FOCUS_IOS` and JS Focus enablement both off. The Focus plugin must exclude
the native module/extensions/entitlements from the actual archive, not leave
dormant Family Controls code. Verify the resulting signed binary identities
and existing release-scope drift tests. The actual inclusive contract remains
unchanged unless the product and launch authorities approve a distinct scope.

For a browser/guard-only pilot proposal, keep all new-device-tier flags off:
`AIVO_FEATURE_FOCUS_IOS_SHIELDS`, `AIVO_FEATURE_FOCUS_ANDROID_PINNING`,
`AIVO_FEATURE_FOCUS_MANAGED_ANDROID`. Scope master
`AIVO_FEATURE_FOCUS_SESSIONS` to approved internal/qualified tenant slices
only through the existing resolver; no global activation. Read back both
mounted configmaps and tenant overrides/kills, plus client/native verdicts.
Do not claim the default values prove the effective deployed configuration.
The read-back is `node scripts/ops/focus-production-readback.mjs --context
<kube-context> --database-url-env <ENV_NAME>`: it only `get`s the web and
billing deployments/configmaps (never secrets) and reads `focusSessions`
tenant overrides inside a read-only transaction, printing flag values,
tenant ids and tenant types only (never tenant names, which can carry a
parent's name).
Billing/catalog/native-store and enrollment owners must prevent purchase or
entitlement of excluded tiers BEFORE provider or persistence side effects;
P06/P07/P10 must supply exact approved SKU-to-scope mapping and negative-path
integration tests. No unsupported-purchase prevention is asserted here.

The operator acceptance record must include frozen candidate/manifest,
deployed images/schema/model identities, approved public and translated
protection claims, effective flag read-backs, actual qualifying browser/AT
journeys, denied excluded-tier checkout/starts, and preserved existing-session
release/recovery behavior. Do not flag-gate AAC, breaks, emergency assistance
or release of already-active sessions. Hardware tiers graduate separately:
AIVO Pad user/SELinux proof → `aivoos_verified`; actual Device Owner lock task
→ `managed_android_lock_task`; user-confirmed standard pinning →
`android_screen_pinning` (exitable, NOT lockdown); actual iOS read-back →
`ios_family_controls` (selected-app shielding, NOT full-device lockdown).
An unqualified verdict must never be promoted because a flag is enabled.

**Specific blocked owners/actions:** Accessibility QA/product freeze the exact
device/OS/AT/profile configuration and perform independent human sign-off;
device QA run all five physical certification targets including escape,
restart/deadline and adult-release/server-settlement observations; Apple
Account Holder obtain the per-ID distribution grant and provision/sign all
four actual bundles, then provide physical TestFlight evidence; billing/product
approve scope and enforce excluded-tier denial; release operator/P10 declare
verified latest-attempt artifact producers; P11 decide GO and P01 alone operate
the approved flags/rollout. No flag, ledger approval or deployment is changed
by this proposal.

**A kill blocks NEW Focus session starts. It NEVER strands active
sessions.** Sessions already running keep their pinned policy and settle
through their idempotent terminal path: completion, verified adult release
(request → delivered → device-acknowledged → native-verified), or the lazy
max-duration/offline expiry that is the final guarantee on every platform.
Emergency exit, breaks, read-aloud, AAC, and switch-scanning are never
flag-gated at all. This is why no rollback step below ever requires waiting
for sessions to drain before flipping a flag — flip first, then let active
sessions settle on their own.

## 1. The 8-step rollout order

Each step names its gate flips (tenant overrides via
`district_settings.feature_overrides` where scoped; env/configmap where
platform-wide) and its entry criteria. A step never starts while the
previous step's exit criteria are unmet — and no step may outrun the
external-requirements ledger.

Staging has been an exception to step 1 since 2026-12-03 (owner decision):
its configmaps set `AIVO_FEATURE_FOCUS_SESSIONS` to `true` for the whole
environment, because the strict-lock journey of Deploy — Staging starts a
real browser Focus session
(`infra/k8s/web/overlays/staging/kustomization.yaml`). Production follows the
table.

| # | Stage | Flag flips | Entry criteria / notes |
|---|---|---|---|
| 1 | **Internal test accounts** (staff tenant only) | `AIVO_FEATURE_FOCUS_SESSIONS` → tenant override `true` for the internal tenant(s) only; configmaps stay `false` | Release gate green incl. `audit:focus-truth`; billing in Stripe TEST mode for the internal tenant; v2 protocol flag already `true` (shipped default) |
| 2 | **Aivo Pad canary pool on the unified engine** | keep step-1 scope; Pad canary devices selected via existing `pool:` policy scopes | Pads run the v2 unified engine while `lock_sessions` v1 mirror rows keep old admin surfaces truthful (see §2); watch drift/native-fail queues in Focus Ops |
| 3 | **Standard Android internal** | `AIVO_FEATURE_FOCUS_ANDROID_PINNING` → `true` (internal tenants) | Pinning tier only — labels verified honest ("pinned, exitable via the device's own gesture"; never a lock claim). Pinning-exited event telemetry sane |
| 4 | **Managed Android internal** | `AIVO_FEATURE_FOCUS_MANAGED_ANDROID` → `true` (internal tenants) | Physical Device-Owner tablet passed the 6-test lock-task suite (home/recents/notifications/relaunch/restart/adult-release); factory-reset warning flow reviewed |
| 5 | **iOS dev-entitlement devices** | `AIVO_FEATURE_FOCUS_IOS_SHIELDS` → `true` (internal tenants) | Development Family Controls entitlement only; shield engage/clear + counts-only privacy verified on hardware; `focus-external-requirements.json` still `false` — production stays dark |
| 6 | **iOS TestFlight with production entitlement** | keep flag scope; TestFlight distribution | HARD GATE: Apple Family Controls DISTRIBUTION entitlement granted for the app + all 3 extensions and recorded (with evidenceRef) in `docs/release/focus-external-requirements.json` — the readiness report row must flip off PENDING-OPERATOR first |
| 7 | **Limited paid parent cohort** | `AIVO_FEATURE_FOCUS_SESSIONS` → tenant overrides for the cohort; billing live (`STRIPE_PRICE_FOCUS` live-mode, store products `aivo.focus.monthly` live in their own Apple subscription group) | Store checklist focus rows executed (no PENDING-OPERATOR left); grace/retry/hold paths observed in production telemetry; refund/revoke drill run once |
| 8 | **GA** | `AIVO_FEATURE_FOCUS_SESSIONS: "true"` in BOTH configmaps (web + enterprise, lockstep); per-platform flags to `true` per supported tier | All readiness rows DERIVED or explicitly risk-accepted by the release owner; AivoOS row per §4.7 for Pad hardware claims; rollback drill (§4) executed at least once in staging |

## 2. Old-Pad-API preservation rules

Protocol v1 is the legacy Aivo Pad lock-session exchange; v2 is the
idempotent unified-engine protocol (`packages/focus-contract/src/protocol.ts`,
`FOCUS_PROTOCOL_VERSION = 2`). During the entire rollout **both are
served**:

- Every v2 session maintains a silent `lock_sessions` v1 MIRROR row
  (`apps/web/src/server/services/focus/sessions.ts`), so v1 admin surfaces,
  audit trails, and district consoles stay truthful for devices already in
  the field.
- The v1 routes stay fully functional for old Pad firmware; nothing about
  enabling v2 rejects a v1 caller.
- OTA never force-migrates a Pad mid-session; a Pad adopts v2 at its next
  app update + session boundary.

**The four removal preconditions** — the v1 Pad API may be retired only
when ALL FOUR hold, evidenced (not asserted):

1. **Adoption threshold**: fleet telemetry shows the agreed share of active
   Pads (release owner sets the number; ≥ 99% of 30-day-active devices is
   the working default) sessioning exclusively over v2.
2. **No active old lock sessions**: zero open `lock_sessions` rows created
   by v1 callers (mirror rows from v2 don't count — they carry the v2
   session reference).
3. **Telemetry-confirmed recovery**: every v1-era stuck/stranded-device
   recovery path (lazy expiry, manual OS recovery) has fired and completed
   successfully in telemetry within the observation window — no device
   class depends on a v1-only recovery behavior.
4. **Rollback evidence**: a recorded, dated staging drill proving the
   v2→v1 flag rollback (§4.6) works end-to-end, attached to the removal PR.

Until then, any PR deleting or breaking a v1 route is a release blocker.

## 3. What each flag gates (summary)

| Flag | Default | Gates |
|---|---|---|
| `AIVO_FEATURE_FOCUS_SESSIONS` | `false` | Master: server refuses NEW Focus session starts when off |
| `AIVO_FEATURE_FOCUS_IOS_SHIELDS` | `false` | iOS shield engagement (Family Controls); off → honest guard-only tier |
| `AIVO_FEATURE_FOCUS_ANDROID_PINNING` | `false` | Standard-Android screen-pinning tier; off → guard-only |
| `AIVO_FEATURE_FOCUS_MANAGED_ANDROID` | `false` | Managed provisioning + lock-task tier; off → no new managed sessions (policy sync continues) |
| `AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL` | `true` (kill switch) | v2 protocol acceptance for NEW sessions; off → v1-only |
| `AIVO_KILL_FOCUS` | unset | Family-wide kill: forces every flag above off (incl. v2→v1-only) at resolver level |

## 4. Rollback procedures

Every rollback is a forward-only state change plus flag/config flips —
never a data rewrite. Record each executed rollback (who/when/why +
evidence link) in the release record; §2.4 requires that evidence.

### 4.1 Billing catalog (web/Stripe self-serve off)

`packages/billing-entitlements/src/addons.ts`: set
`ADDON_CATALOG.focus.active: false` **and bump `ADDON_CATALOG_VERSION`**
(date-suffixed, e.g. `2026-08-01.1` → `2026-08-02.1`). Semantics: the
version is stamped onto every add-on subscription row, so historical rows
stay interpretable after the change; `active:false` stops NEW self-serve
checkout everywhere the catalog is consulted while existing subscriptions
keep renewing until individually cancelled/refunded (entitlement
consumers never re-price or drop rows on a catalog flip). Ship as a normal
PR — catalog drift tests will force the mirrors (pricing i18n, help-center
registry) to update in the same change.

### 4.2 Store product availability (operator — consoles)

Apple: App Store Connect → Subscriptions → (Focus's own subscription
group) → `aivo.focus.monthly` → remove from sale (per territory or all).
Google: Play Console → Products → Subscriptions → `aivo.focus.monthly` →
deactivate the `monthly` base plan (existing subscribers keep renewing
unless the subscription itself is also cancelled by policy). Both actions
stop NEW purchases only; server-side verification and entitlement state
machines continue to honor existing receipts, ASN/RTDN notifications, and
refund/revoke events exactly as before. Record the console action in
`docs/release/store-submission-checklist.md`.

### 4.3 iOS shield flag

Flip `AIVO_FEATURE_FOCUS_IOS_SHIELDS` to `false` (or set
`AIVO_KILL_FOCUS_IOS_SHIELDS=1` for the instant ops path). New iOS
sessions start guard-only with the honest reduced-protection label.
Devices with an engaged shield finish their session normally: the
DeviceActivity monitor clears shields at interval end, and the
app↔extension reconciliation with lazy deadline expiry guarantees no
stranded child even if the app never relaunches.

### 4.4 Android pinning flag

Flip `AIVO_FEATURE_FOCUS_ANDROID_PINNING` to `false` (kill:
`AIVO_KILL_FOCUS_ANDROID_PINNING=1`). New sessions start guard-only. A
currently pinned session finishes and settles via its terminal path — the
OS's own unpin gesture always remains available to an adult, so there is
no stranding mode to manage.

### 4.5 Managed Android flag

Flip `AIVO_FEATURE_FOCUS_MANAGED_ANDROID` to `false` (kill:
`AIVO_KILL_FOCUS_MANAGED_ANDROID=1`). Blocks NEW managed provisioning and
new lock-task sessions. Devices currently locked release through the
verified release rail (request → delivered → acknowledged →
native-verified) or lazy max-duration expiry. Enrolled fleets keep policy
sync and the command channel — the flag never un-enrolls a Device Owner
(that is an explicit per-device admin wipe/retire action, which keeps the
command channel until the device ACKs).

### 4.6 Focus session v2 protocol → v1-only

Flip `AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL` to `false` (or
`AIVO_KILL_FOCUS`, which forces it with the rest of the family). NEW
sessions are accepted on v1 only; **in-flight v2 sessions are not
rejected** — their terminal events remain accepted and they settle via
their idempotent terminal path (`clientOperationId` upsert: a terminal
settles its operation even when the start response was lost; replays
return the settled result). The v1 `lock_sessions` mirror rows mean admin
surfaces lose nothing during the window. Re-enabling v2 later is the same
flip back; idempotency makes the transition order-safe.

### 4.7 AivoOS rollout (evidence ledger + OTA hold)

AivoOS image rollout is governed by the fail-closed evidence ledger
`os/aivoos/release-evidence.json` (`pnpm aivoos:evidence`,
`scripts/aivoos/check-release-evidence.mjs`; rolling items expire after
168 h). To roll back / halt: **hold OTA** (do not promote the image to the
update channel; `otaUpdated` is only ever recorded on device
acknowledgement, so unacknowledged devices simply stay put) and let the
ledger enforce the freeze — bumping `os/aivoos/VERSION` invalidates the
ledger until fresh evidence lands, and an expired rolling item fails the
gate by itself. Never edit evidence to force a pass; the readiness report
row binds to the checker's live exit status. Details:
`docs/devices/aivoos-release-readiness.md`.

## 5. Incident quick card

| Symptom | Control | Effect |
|---|---|---|
| Anything Focus is hurting learners/billing | `AIVO_KILL_FOCUS=1` on web + backend deployments | Whole family off: no new sessions, v1-only protocol; active sessions settle safely |
| One platform tier misbehaving | `AIVO_KILL_FOCUS_<IOS_SHIELDS\|ANDROID_PINNING\|MANAGED_ANDROID>=1` | That tier's new sessions start guard-only |
| v2 wire bug | `AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL=false` | §4.6 |
| Bad price/catalog | §4.1 + §4.2 | New purchases stop; existing entitlements untouched |
| Bad AivoOS image | §4.7 OTA hold | Fleet stays on the previous acknowledged image |

After any incident flip: re-run `pnpm readiness:ops-report` so the report
reflects the held state, and file the rollback evidence per §2.4.

## 6. Focus scope decision (an out-of-scope release)

A release leaves Focus out only when product, legal and accessibility owners
have approved that scope and someone commits their decision to the frozen
candidate as `docs/release/focus-scope-decision.json`. No tool generates this
file: it is written only from the values the owners approved, and a committed
record must be complete (the ledger producer's tests check this). With no
file, nothing changes: the release is Focus-inclusive and needs the full
physical certification. The record approved on 2026-12-11 points at
`docs/release/focus-scope-approval-2026-12-11.md`.

```json
{
  "schema": "aivo.focus-scope-decision/v1",
  "decision": "focus-out-of-scope",
  "approvers": { "product": "<name>", "legal": "<name>", "accessibility": "<name>" },
  "approvalRef": "<link to the recorded approval>",
  "approvedAt": "YYYY-MM-DD"
}
```

- **Ledger producer** (`scripts/release/produce-launch-ledger-block.mjs
  --block focus`) reads the record from the candidate commit itself (an
  uncommitted file is ignored). A complete record writes the `focus` block
  with `inclusive: false` and a `scopeDecision` naming the path, sha256,
  approvers, `approvalRef` and `approvedAt`. An incomplete record (any
  approver, the reference or the date missing, a future date, another schema
  or decision), invalid JSON, or a record supplied alongside
  `AIVO_FOCUS_EVIDENCE_JSON` fails the run and writes nothing.
- **Production certificate**: `focus.candidate-certification` is
  NOT_APPLICABLE only when the ledger's `focus` block is bound to the
  candidate, says `inclusive: false` and carries a complete decision. The
  condition then records `focusScope` and a `scope-decision` reason naming the
  decision. The outcome can be at most PARTIAL_SCOPED, never FULL_GO. Without
  a complete decision the observation stays required, exactly as before.
- Leaving Focus out of the certificate does not remove any accessibility
  requirement for the learners, devices or profiles still offered, and it
  does not change any flag. Keep `AIVO_FEATURE_FOCUS_SESSIONS` off and read
  it back (§ Kill-switch semantics).
- To bring Focus back, delete the record in a new candidate; the next ledger
  run needs full Focus evidence again.
