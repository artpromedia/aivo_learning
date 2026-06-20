# PORT-NOTES — Device fleet + international billing (S6)

Builds `design_handoff_aivo_lms/designs/DeviceBilling.dc.html` (Device fleet · International billing)
on the in-app backend. Admin-gated (`device:manage` / `billing:manage`).

## Source
- **Device/MDM** model ported from the legacy `aivo` device-* services (`device-enroll-svc`,
  `device-policy-svc`, `device-ota-svc`, `mdm-bridge-svc`): enrolment, staged OTA rings + auto-rollback,
  remote lock/locate/wipe, Jamf Pro / VMware AirWatch bridges + config-drift.
- **International payments** ported from `aivolearning` billing — the **country→gateway factory**
  (US→Stripe, IN→Razorpay, KE→M-Pesa) with localized price + trust copy.

## What was built
- `services/devices/service.ts`: `getFleet` (KPIs + device table + OTA ring progress + bridges, all
  computed from real `devices` rows), `remoteAction` (lock/locate/wipe — **high-sensitivity, always
  audited**; wipe unassigns), and the `getCheckout`/`createCheckout` country→gateway factory.
- schema `devices` (migration `0007`) + seed fleet. routes `GET /api/devices`,
  `POST /api/devices/:id/action`, `GET|POST /api/billing/checkout` (deny-by-default + zod).
- contract `DeviceFleet`/`DeviceRowView`/`OtaRing`/`CheckoutOption` + lib/api; UI
  `components/admin/DeviceBilling.tsx` at `/admin/devices` (fits the admin shell; wipe is
  **confirm-gated** in the UI; reduced-motion safe). strings `admin.deviceBilling.*`.

## Deferred seams (documented)
- Remote actions update device state + audit; the actual **MDM push** (Jamf/AirWatch REST, APNs/FCM
  device commands) plugs in behind `remoteAction` — the vendor clients are the legacy `jamf.py` /
  `airwatch.py` ports.
- Checkout returns the **selected gateway + initiated reference**; the real charge (Razorpay
  subscription / M-Pesa STK push / Stripe) is the S-tier billing-svc integration (deferred per the
  repo's "Stripe integration deferred" note). The country→gateway **selection logic is real**.
- OTA ring progress + bridge sync are computed from device rows; live agent heartbeats/firmware push
  extend the same model.

## Tests
`__tests__/devices.test.ts` (4): fleet KPIs/rings/bridges + tenant scope, lock/wipe + audit +
cross-tenant denial, country→gateway selection (incl. default), checkout initiation + audit.
`tsc` clean · `next lint` clean · full web suite **156 green**.
