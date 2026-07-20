# AIVO Pad — Screen Locking (Lesson Lock): legacy findings + build prompt

Date: 2026-07-20
Purpose: (1) map where the AIVO Pad screen-locking idea was implemented across the legacy repos, (2) provide a ready-to-run prompt for building the feature in this repo and adding the AIVO Pad to the marketing site.

---

## 1. Where the legacy implementation lives

The screen-locking idea ("AIVO opens and locks other apps until the lesson session is completed") was implemented **in pieces** across three legacy repos. No repo ever shipped the complete lesson-session lock — see §2.

### `aivo` — the deepest server-side stack (Python/FastAPI)

| Piece | Path | What it does |
|---|---|---|
| Policy store | `services/device-policy-svc/app/models.py` (Policy L73–122, PolicyType L26–33) | Generic versioned+checksummed `Policy` table; types: `kiosk`, `network`, `dns`, `study_window`, `allowlist` |
| Kiosk schema | `services/device-policy-svc/app/schemas.py` L183–201 | `KioskPolicyConfig`: `mode: single_app\|multi_app`, `apps[]` (`package_name`, `auto_launch=true`, `allow_exit=false`, `fullscreen=true`), `study_windows`, `restrictions` — defined but never enforced by routes |
| Device pull-sync | `services/device-policy-svc/app/routes.py` L194–245, `app/services.py` L231–354 | `POST /policy/sync` — device sends current policy versions, gets back diff `{action: add\|update\|remove, config, checksum}`; long-poll `GET /policy/sync` is a TODO stub |
| Policy templates | `routes.py` L373–601 | Create/list/apply-to-targets (school/district/grade_band/device_type)/rollback |
| MDM push (iPad) | `services/mdm-bridge-svc/app/jamf.py` (kiosk payloads L550–599), `app/airwatch.py` (single-app L316–337) | Pushes real Apple **Single App Mode** profiles (`com.apple.applicationaccess.new`, `com.apple.singleappmode`) with `allowed_apps`, `disable_home_button`, `disable_power_button`, `exit_kiosk_password` |
| Drift detection | `jamf.py` L276+/L647+, `airwatch.py` L212+ | Compares expected vs on-device settings; kiosk fields graded HIGH severity |
| Canonical fixture | `docs/fixtures/devices/policy_templates/kiosk_default.json` | `"kiosk": { "app_id": "com.aivo.pad.app", "lock_home": true, "block_status_bar": true }` + DNS filter + study windows M–F 8a–6p |
| Heartbeat | `services/device-ota-svc/app/heartbeat_metrics.py` | Device telemetry (incl. `lessons_accessed_count`) — no kiosk state |

### `aivo-platform` — policy model + Flutter client (TypeScript + Dart)

| Piece | Path | What it does |
|---|---|---|
| Policy config (canonical zod) | `services/device-mgmt-svc/src/routes/policies.ts` L13–37 | `kioskMode` ("locks device to Aivo app only"), `maxOfflineDays`, `gradeBand`, `dailyScreenTimeLimit`, `allowedStartHour/EndHour`, `restrictExternalLinks`, `requireWifiForSync`, `autoUpdateEnabled`, `minimumAppVersion` |
| Pool merge | `services/device-mgmt-svc/src/routes/devices.ts` L87–117 | Policies attach to device pools; device's effective policy = merge of all pools, **most restrictive wins** (kiosk = any, offlineDays = min, …) |
| Dart mirror + merge | `libs/flutter-common/lib/device/device_models.dart` L86–211 | Same fields + client-side merge |
| Client enforcement | `libs/flutter-common/lib/device/policy_enforcer.dart` | Compliance checks (offline/version/hours/screen-time/wifi) emitting warning/blocking violations — **advisory only; nothing pins the app** |
| Shared-device session flow | `libs/flutter-common/lib/shared_device/shared_device_service.dart` L160–260, `widgets/shared_device_flow.dart` | Class code → roster → PIN → session start/end. Pure app navigation; not coupled to any lock |
| Admin kiosk toggle UI | `apps/web-district/app/devices/pools/[poolId]/policy/page.tsx` L191–208 | Copy: "Lock device to Aivo app only. Prevents app switching and access to device settings." — **the code never implements this** |

### Marketing pages (three repos)

| Repo | Path | Notes |
|---|---|---|
| `aivo-v5` | `apps/marketing/src/app/aivo-pad/page.tsx` (+ nav badge "New" in `components/shared/navigation.tsx` L55) | Most polished; Next.js 14. Hero "Introducing AIVO Pad", **"Focus Mode"** badge, "Distraction-Free Mode" feature, specs, $299 incl. 1-yr AIVO Pro, pre-order + newsletter |
| `aivo-agentic-ai-learning-app` | `apps/web/src/pages/Devices.tsx` (900 lines) + `components/landing/AivoPadSection.tsx` | Deepest content: full hardware specs (11" IPS 2000×1200, octa-core Cortex-A78, 8GB/128GB, MIL-STD-810G, IP54, 7,500 mAh, **AivoOS — Android-based**), certifications, pricing ($149 Wi-Fi / $249 5G, volume discounts, $12–15/mo leasing), comparison table, FAQ. Landing teaser: "Built for Learning, Not Distractions" |
| `aivo-pro` | `apps/web/src/pages/AivoPad.tsx` | Early teaser: "Zero Distractions", $199 waitlist |

---

## 2. Gap analysis — what was never built

1. **The lesson-session lock does not exist anywhere.** No code in any of the 16 repos locks the device when a lesson starts or unlocks it when the lesson session completes. No `DevicePolicyManager`, `startLockTask`, screen pinning, or native kiosk code exists in any mobile app. The flagship behavior is **new work**.
2. In `aivo-platform`, `kioskMode` is a boolean that no caller acts on; the district admin UI over-promises.
3. In `aivo`, real single-app lockdown exists **only via MDM push for Apple devices** (Jamf/AirWatch). The AIVO Pad itself (AivoOS, Android-based) has no client.
4. The two legacy policy schemas diverge; a canonical schema must unify them (see prompt).

## 3. What already exists in THIS repo to build on

- **Device fleet backend (S6 port, backend-only):** `apps/web/src/server/services/devices/{service.ts,mdm.ts,PORT-NOTES.md}`; Drizzle schema `apps/web/src/server/db/schema/devices.ts` (`devices` status incl. `locked`; `device_commands` `lock|locate|wipe|push_ota`, bridges `jamf|airwatch`); API `apps/web/src/app/api/devices/**` gated on `device:manage`; tests `apps/web/src/server/__tests__/device-mdm.test.ts`; i18n `admin.deviceBilling.*` + `admin.nav.devices` already in `apps/web/messages/en.json`.
- **Known gap:** PORT-NOTES.md claims an admin UI (`/admin/devices`, `DeviceBilling.tsx`) that was never created, and `admin.nav.devices` is not wired into `apps/web/src/components/shell/nav-config.tsx`.
- **Mobile app:** `apps/mobile` is **React Native + Expo** (not Flutter), npm-managed outside the pnpm workspace, Maestro E2E, CI-enforced mobile↔web parity scripts.
- **Marketing site:** `apps/web/src/app/(marketing)/` route group; nav + footer both defined in `(marketing)/layout.tsx`; reusable components in `apps/web/src/components/marketing/`; copy via next-intl in `apps/web/messages/en.json` (`marketing.*`); SEO via `src/lib/seo`, `app/sitemap.ts`. No "AIVO Pad" mention exists yet anywhere in the repo.

---

## 4. The build prompt

Copy everything inside the block below into a fresh Claude Code session on `AIVO-LEARNING-ENTERPRISE-READY`.

```text
Implement the AIVO Pad "Lesson Lock" screen-locking feature end-to-end and add the AIVO
Pad to the marketing site. Work in this repo (pnpm + Turborepo; Next.js 15 App Router +
React 19 + next-intl + Drizzle in apps/web; React Native + Expo in apps/mobile).

PRODUCT CONTEXT
The AIVO Pad is our custom education tablet running AivoOS (Android-based) with the AIVO
app pre-installed. Flagship behavior: when the AIVO app opens and a lesson session starts,
the device locks to the AIVO app — home, app switching, and other apps are blocked — until
the lesson session is completed (or a teacher/parent enters an override passcode). Policy-
level kiosk plumbing existed in legacy repos but the lesson-completion lock was never
built; treat the schemas below as the canonical spec distilled from those repos.

PART 1 — POLICY + LESSON-LOCK BACKEND (extend the existing device backend in apps/web)
Build on what exists: apps/web/src/server/services/devices/{service.ts,mdm.ts},
schema apps/web/src/server/db/schema/devices.ts, routes apps/web/src/app/api/devices/**,
permission "device:manage", tests apps/web/src/server/__tests__/device-mdm.test.ts.

1. New Drizzle table device_policies (+ migration), one policy per device pool or fleet-
   wide default, with a versioned, checksummed JSON config validated by a single zod
   schema PolicyConfig that unifies the legacy shapes:
   - kiosk: { enabled: boolean, mode: 'single_app' | 'multi_app',
     allowedApps: string[] (default ['com.aivo.pad.app']), lockHome: boolean,
     blockStatusBar: boolean, autoLaunch: boolean, exitPasscode: string | null }
   - lessonLock: { enabled: boolean, lockOnSessionStart: boolean,
     unlockOn: 'lesson_complete' | 'session_end', allowTeacherOverride: boolean,
     maxSessionMinutes: number | null }
   - studyWindows: [{ days: string[], start: 'HH:MM', end: 'HH:MM', timezone: string }]
   - restrictions: { camera: boolean, bluetooth: boolean, installUnknownApps: boolean }
   - limits: { dailyScreenTimeMinutes?, allowedStartHour?, allowedEndHour?,
     maxOfflineDays (default 7), minimumAppVersion?, gradeBand? }
   - flags: { restrictExternalLinks (default true), requireWifiForSync,
     autoUpdateEnabled (default true) }
2. New Drizzle table lock_sessions: id, deviceId, learnerId, lessonRef (lesson/session
   id from the learning domain), state: 'locked' | 'completed' | 'overridden' | 'expired',
   startedAt, endedAt, overriddenBy nullable. Audit every transition the same way
   remoteAction audits device commands.
3. API routes (all zod-validated; policy management gated on "device:manage"; the
   device-facing sync/lock endpoints authenticated as the enrolled device):
   - GET/PUT /api/devices/policies — read/update policy config (bump version + checksum)
   - POST /api/devices/sync — device pull: body { deviceId, policyVersions }; response
     is a diff [{ action: 'add'|'update'|'remove', config, version, checksum }] plus the
     device's active lock_session state, modeled on the legacy POST /policy/sync protocol
   - POST /api/devices/lock-sessions — device reports lesson session start → creates a
     'locked' session
   - POST /api/devices/lock-sessions/[id]/complete — lesson completed → unlock
   - POST /api/devices/lock-sessions/[id]/override — teacher/admin unlock with
     exitPasscode verification; audited with actor
4. Extend the MDM bridges in mdm.ts (JamfBridge + AirwatchBridge, keeping the
   sandbox-when-unconfigured pattern): deployKioskProfile(policy) building single-app-
   mode payloads (Jamf: com.apple.applicationaccess.new with allowed bundle ids;
   AirWatch: com.apple.singleappmode with DisableSleepWakeButton etc.), and
   scanDrift(deviceId) that flags kiosk-field mismatches as high severity. These cover
   managed iPads; the AIVO Pad itself is enforced natively in Part 2.
5. Tests: extend device-mdm.test.ts + new tests covering the policy diff/versioning
   protocol and the full lock_session state machine (locked → completed / overridden /
   expired via maxSessionMinutes).

PART 2 — ON-DEVICE LOCK ENFORCEMENT (apps/mobile, React Native + Expo)
1. Android (this is the AIVO Pad path — AivoOS is Android-based): add an Expo config
   plugin + native module exposing startLessonLock()/stopLessonLock() built on Android
   Lock Task Mode (DevicePolicyManager). When the app is a device owner / dedicated
   device (AivoOS or MDM provisioning) use full lock-task mode; otherwise fall back to
   screen pinning. Manifest: android:lockTaskMode="if_whitelisted"; keep screen on
   during an active lesson. Never block emergency calls (lock-task default).
2. iOS: no programmatic app-locking exists — rely on MDM Single App Mode (Part 1.4) and
   implement the in-app session gate UI only. Document this platform difference.
3. LessonLockProvider (TypeScript, in apps/mobile/src): subscribes to lesson session
   lifecycle; on session start (when the synced policy has lessonLock.enabled) → POST
   /api/devices/lock-sessions, engage native lock, enter fullscreen/immersive; on lesson
   completion → POST .../complete, release the lock; override path prompts for the
   exitPasscode and calls .../override. Queue lock-session events offline and flush on
   reconnect (maxOfflineDays applies). An AppState watchdog re-engages the lock if the
   app is backgrounded while a session is 'locked'.
4. Tests: unit tests for the provider state machine + a Maestro flow (start lesson →
   attempt to leave → blocked → complete lesson → unlocked).

PART 3 — ADMIN UI (close the gap left by PORT-NOTES.md)
1. Create /admin/devices in apps/web (the DeviceBilling/fleet page PORT-NOTES.md
   describes but which was never built): fleet table from the existing getFleet service,
   policy editor for the PolicyConfig above (kiosk + lessonLock + studyWindows +
   restrictions), live lock-session activity, and the existing remote actions
   (lock/locate/wipe/OTA). Reuse existing admin.deviceBilling.* strings; add new keys as
   needed.
2. Wire "admin.nav.devices" into apps/web/src/components/shell/nav-config.tsx for
   admin roles, honoring the "device:manage" permission.
3. Keep UI copy honest: it must describe what the code actually enforces.

PART 4 — MARKETING: ADD THE AIVO PAD
1. New page apps/web/src/app/(marketing)/aivo-pad/page.tsx (server component, styled
   with the existing marketing components in apps/web/src/components/marketing/ and the
   established page patterns). Structure:
   - Hero: "Meet the AIVO Pad" + a Lesson Lock badge; subhead: a dedicated learning
     tablet for neurodiverse learners — opens into AIVO and stays there.
   - Feature grid (Lesson Lock FIRST): "Lesson Lock — when a lesson starts, the Pad
     locks to AIVO. Games, social media, and every other app stay locked out until the
     session is complete."; plus Distraction-free by design, Built-in accessibility
     (WCAG 2.1 AA), School-rugged (MIL-STD-810G drop, IP54), 10+ hour battery,
     COPPA/FERPA compliant with hardware encryption.
   - Specs band (from the legacy spec sheet): 11" IPS 2000x1200, octa-core Cortex-A78,
     8GB RAM / 128GB storage, Wi-Fi 6E + optional 5G/LTE, 7,500 mAh, AivoOS
     (Android-based) with 5-year security updates, kid-proof case included.
   - For-schools band: fleet enrollment, MDM (Jamf/Workspace ONE) integration, volume
     pricing and leasing, district dashboards.
   - FAQ + pre-order CTA. Pricing: $299 including 1 year of AIVO Pro (the most recent
     legacy positioning; adjust only if the business owner says otherwise). Label it
     pre-order/coming-soon — do not claim shipping availability.
2. Navigation: in apps/web/src/app/(marketing)/layout.tsx add "AIVO Pad" with a "New"
   badge to the header nav and to the footer "platform" column.
3. Homepage teaser: add a dark-band AIVO Pad section to (marketing)/page.tsx
   ("Built for learning, not distractions") linking to /aivo-pad.
4. i18n: ALL copy via next-intl keys under marketing.aivoPad.* in
   apps/web/messages/en.json (other locales flow through the existing Crowdin setup).
5. SEO: metadata via src/lib/seo, JsonLd Product schema, add /aivo-pad to app/sitemap.ts.

ACCEPTANCE CRITERIA
- pnpm lint / typecheck / test green, including the new policy, lock-session, and MDM
  tests; mobile-web parity CI scripts unaffected.
- Policy sync returns correct versioned diffs; lock_session state machine fully covered.
- /admin/devices reachable from the admin nav, gated on device:manage.
- /aivo-pad renders in en, linked from header + footer + homepage teaser, in sitemap.
- Marketing and admin copy never claims behavior the code doesn't implement.
- Commit in logical chunks with clear messages and push to the designated branch.
```

---

## 5. Suggested follow-ups (not in the prompt)

- Decide final hardware pricing/SKUs with the business owner ($299 bundle vs $149/$249 tiers vs both).
- AivoOS device-owner provisioning (making the AIVO app the device owner at factory image time) is a hardware/OS workstream the app-side lock depends on for full lock-task mode — track it separately.
- The legacy `aivo` repo's policy templates + apply/rollback and drift reports are good phase-2 candidates once the core lock ships.
