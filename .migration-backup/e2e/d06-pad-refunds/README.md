# D06 Pad deposit refund browser harness

Isolated, loopback-only runtime tests of the **production components and HTTP
adapters**, backed by the real B05 refund/listing services, repository migrations,
persisted PGlite, and a deterministic **fake payment provider**. This is not a
deployed Next application, real authentication/BFF, admin-svc authorization, or
Stripe sandbox. Do not expose this server beyond loopback or use an application DB.

## Reproduce

Use Node 24 in each terminal. The repository blueprint already installs workspace
dependencies, e2e dependencies, Chromium and Prettier. If starting from a fresh
checkout, its relevant maintenance commands are:

```sh
source ~/.nvm/nvm.sh && nvm use 24
pnpm install --frozen-lockfile
(cd e2e && npm install --no-audit --no-fund)
(cd e2e && npx playwright install chromium)
```

From the repository root, create the **ignored, local-only** dependency-resolution
symlink if it does not exist, then build:

```sh
source ~/.nvm/nvm.sh && nvm use 24
test -e e2e/d06-pad-refunds/node_modules ||
  ln -s ../../apps/web/node_modules e2e/d06-pad-refunds/node_modules
node e2e/d06-pad-refunds/build.mjs
```

In a dedicated terminal, first check whether the existing harness owns port 4326;
reuse it if appropriate. Never start two processes against the same PGlite folder.

```sh
ss -ltnp '( sport = :4326 )'
source ~/.nvm/nvm.sh && nvm use 24
D06_DB=/tmp/aivo-d06-browser-db \
  apps/web/node_modules/.bin/tsx \
  --tsconfig e2e/d06-pad-refunds/tsconfig.json \
  e2e/d06-pad-refunds/server.mts > /tmp/d06-server.log 2>&1
```

The server deliberately removes `DATABASE_URL`, migrates its dedicated PGlite
folder, and resets the synthetic Pad fixtures on startup. **Reset deletes Pad
reservation/refund/attempt/signup tables in this test DB.** The suite also resets
those fixtures before each case. It is destructive test setup, not a production
data utility. SQL diagnostics go to `/tmp/d06-sql.log`.

In another terminal:

```sh
source ~/.nvm/nvm.sh && nvm use 24
e2e/node_modules/.bin/playwright test \
  -c e2e/d06-pad-refunds/playwright.config.ts
```

One worker, no retries, and stop after the first failure are intentional: cases
share one deterministic provider/DB. This separate config is not collected by the
normal e2e API suite. Do not run concurrently with another D06 harness suite.
Rebuild after product changes; the browser does not have development hot reload.

## Surfaces and identities

- `http://127.0.0.1:4326/parent`: production `PadDepositsPanel`, API adapter,
  translations, modal/toast primitives and warm-theme styles.
- `http://127.0.0.1:4326/admin`: production `PadWaitlistClient`,
  `PadRefundDialog`, HTTP adapter and grid/drawer primitives.
- `http://127.0.0.1:4326/admin?reservation=held`: URL-selected detail example.
  Select the operator before navigating to a detail URL; the modal makes the
  background identity controls inert.
- `parent-a`: `depositor@example.com`, owns all canonical and main action rows.
- `parent-b`: `other@example.com`, owns only `other`.
- `operator-a` / `operator-b`: synthetic `billing:manage=true` operators.
- `operator-denied`: `reader@example.com`, support role, `billing:manage=false`.

Identity buttons install a synthetic HttpOnly cookie and update the component's
actor props. They are **not** an authentication or account-switch implementation.
Parent fixtures also have a harness manage flag; neither its value nor the
test-only server's checks prove deployed role policy. Browser evidence verifies
the fixture identity before checking authorization-sensitive behavior.

## Persisted states and provider controls

`GET /__evidence` exposes synthetic identities, reservation/refund DB rows,
canonical receipts, provider calls/ledger, held requests and HTTP event actors.
Every test saves its final snapshot as `service-evidence.json`.

Canonical fixtures are projected from persisted reservation/operation states
before rendered assertions:

| Fixture              | Stored reservation / operation             | Canonical UI state   |
| -------------------- | ------------------------------------------ | -------------------- |
| `payment_pending`    | `created` / none                           | `payment_pending`    |
| `held`               | `held` / none                              | `held`               |
| `canceled`           | `canceled` / none                          | `canceled`           |
| `refund_pending`     | `refund_pending` / `pending`               | `refund_pending`     |
| `refund_reconciling` | `refund_pending` / `reconciling`           | `refund_reconciling` |
| `refund_failed`      | `held` / `failed`                          | `refund_failed`      |
| `refunded`           | `refunded` / `succeeded`, provider ID/time | `refunded`           |
| `refund_unverified`  | `refunded` / no proof                      | `refund_unverified`  |
| `unknown`            | `future_status` / none                     | `unknown`            |

`signup-subscribed` is a separate free signup, admin-only `subscribed`.
The failure/timeout/concurrent/completion action fixtures start paid, HELD,
10000 cents USD, owned by parent A, with `stripe` and `pi_d06_<fixture>` charge
references. The provider name and returned `sandbox:true` are fake fixture
metadata, **not evidence of a Stripe connection**.

Test-only `POST /__control` accepts:

- `{"reset":true}`: reset DB, ledger, modes, read holds and event history.
- `{"modes":{"pi_d06_failure":"failed","pi_d06_timeout":"timeout"}}`.
  Other modes: `success` (default), `pending`, `hold`.
- `{"release":["pi_d06_concurrent"]}`: release a held provider refund.
- `{"readMode":"ready"}` / `"failed"` / `"denied"`: normal reads, HTTP 503,
  or HTTP 403.
- `{"readHold":true}`: hold a read response after capturing its actor/data.
- `{"readHold":false,"releaseReads":true}`: stop holding future reads and release
  existing reads together.

Controls/evidence are unauthenticated **test infrastructure** and use no secrets.
They must not be installed as production routes. Refund writes in the browser
flow go through the actual adapters to the real service; seeded exhaustive
historical states supplement, rather than replace, those writes.

The admin 504 case uses a Playwright response fault, not a control-server mode:
`route.fetch()` first executes the real service/DB mutation, then `route.fulfill()`
replaces only its response with HTTP 504. Subsequent UI reads use the real
persisted operation. No fabricated completed receipt replaces that operation.

## Assertions and evidence limits

The 11 cases cover canonical labels/action gating; refusal without false success;
3–500-character audit reason boundaries and scoped draft persistence;
timeout/reconciliation and reload; concurrent parent/admin exactly-once provider
payment; denied fixture operator and 403/no-write probe; stale parent/operator/
reservation responses; operational read failure; and admin 504 readback.

Widths 390/834/1440 run native Tab/Shift-Tab/Enter/Escape focus checks, computed
nontransparent indicators, dialog containment/restoration, 200% **root text
sizing** and document overflow checks. This is not full-page browser zoom.
Reduced motion is emulated. Both dialogs are axe-scanned; button geometry is
attached. Buttons meet the tested 24px minimum, but ordinary buttons are 40px high
and the parent close icon is 36px, below the recommended 44px touch target.

The parent A→B race first proves an outstanding A request and cleared A rows,
then releases A and asserts B-only data. It does not require B's identical-URL GET
to complete while A's response headers remain held: Chromium may serialize those
requests. A DOM observer checks that no late A row paints under B.

Boundaries:

- Real: imported UI, translations, HTTP client adapters, B05 service functions,
  migrations, PGlite writes, operation idempotency and fake-provider lookup.
- Synthetic: identity cookie/permissions, server HTTP routing and admin DTO
  mapping, provider ledger/faults, Next navigation/link hooks and font fallbacks.
- Not exercised: deployed Next routes/middleware/BFF/RBAC/cache behavior, real
  admin-svc transport, Stripe sandbox/live payments, production historical data,
  manual screen reader, real touch/hardware, native device or non-Chromium browser.
- Axe is scoped to the two dialogs, not a full-application accessibility audit.
  Reduced-motion preference is set; no physical-device motion assessment occurred.

`build.mjs` appends the **actual esbuild-emitted CSS modules** after generated
production global CSS. This is essential: Tailwind writes the same output path
and would otherwise erase the parent focus module. No substitute focus CSS is
injected. Font loading and Next routing remain explicitly shimmed.

## Latest runtime result and source-only handoff

2026-11-01: **11 passed, 0 failed/skipped/flaky**, 23.3 seconds, on the final
focus/containing-block revision. An earlier rebuild/run also passed all 11;
the final run added reason-boundary and parent target measurements.

Generated, ignored evidence:

- `output/results.json`: results plus axe and target attachments.
- `output/results/*/service-evidence.json`: DB/service/provider snapshots.
- `output/results/*/*.png`: state, responsive and reflow screenshots.
- `output/recording-evidence.json`: separate primary-recording ledger snapshot.
- `output/*-modules.json`: bundled production source inventory.

See `docs/billing/pad-deposit-refunds.md` for the route/state/evidence inventory.
The final user-facing recording/screenshots/report are separate local artifacts,
not source files in this folder.

Only `.gitignore`, this README, `browser.tsx`, `build.mjs`, `next-shim.tsx`,
`playwright.config.ts`, `refunds.spec.ts`, `server.mts` and `tsconfig.json` are
source handoff files. **Do not include `output/`, DBs, `node_modules` symlinks,
generated bundles or any `e2e/d10-support` files in D06.**

Formatting command (source-only):

```sh
source ~/.nvm/nvm.sh && nvm use 24
prettier --write e2e/d06-pad-refunds/{browser.tsx,build.mjs,next-shim.tsx,playwright.config.ts,refunds.spec.ts,server.mts,tsconfig.json,README.md}
```
