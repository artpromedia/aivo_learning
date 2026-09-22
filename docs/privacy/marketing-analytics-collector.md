# Marketing analytics collector — log sink, retention, aggregation

The public-site funnel (`apps/web/src/lib/marketing/analytics.ts` →
`POST /api/marketing/collect`) is a first-party, consent-gated collector. This
page states what actually happens to an accepted event today. It is
deliberately narrow: nothing here claims a pipeline or dashboard that does not
exist in this repository.

## What can be collected (the only source of truth)

`apps/web/src/lib/marketing/event-schema.ts` — `MARKETING_EVENTS`. It is a
runtime schema shared by the browser tracker and the server route; the
TypeScript `MarketingEvent` type callers use is derived from it, so there is
no second list to drift.

Every field is one of:

- an event-specific enum (plan slug, audience path, pilot type, trust
  resource, store, surface, locale, return cohort, referral channel);
- a bounded integer (tour step 1–7, form step 1–2, trial days 1–90, client
  timestamp within 2020–2100);
- a catalogued attribution id — `RECOGNIZED_CAMPAIGN_IDS` /
  `RECOGNIZED_PARTNER_IDS`. Attribution is a **catalog lookup**, not a
  pattern: a `?utm_campaign=` value that is not listed is dropped by the
  client and rejected by the server, however well-formed it looks;
- an approved **static** marketing route id (`MARKETING_ROUTE_IDS`, each one a
  real page under `src/app/(marketing)` or `(campaign)` with no dynamic
  segment). Learner, parent, IEP or app-host URLs are not marketing routes
  and are rejected.

There are no free-text fields. Field names outside an event's exact contract
are rejected; names matching the sensitive denylist
(`learner|child|student|answer|…|document|…`) are rejected as sensitive. The
one carve-out is `trust_document_requested.document`, whose values are the
four public trust resources (`dpa`, `security`, `subprocessors`,
`accessibility`) — the denylist itself is unchanged.

Rejections carry a constant reason code (`unknown_event`, `unknown_field`,
`sensitive_field`, `missing_field`, `invalid_enum`, `invalid_integer`,
`invalid_attribution`, `invalid_type`, `oversized_value`, `too_many_fields`,
`not_an_object`; transport: `bad_json`, `empty_body`, `unreadable_body`,
`payload_too_large`).
No client-supplied key or value is ever placed in a response, a log line or
a counter label.

## Consent

Nothing leaves the browser before the visitor opts in (events buffer in
memory, bounded to 50). Essential-only discards the buffer and sends nothing
afterwards; withdrawing consent stops sending immediately. Proven by
`src/lib/marketing/__tests__/consent-behavior.test.ts` and
`collector-consent-network.test.ts` (the latter replays the client's real
request body through the real route).

## The log sink — what it really is

An accepted event produces exactly one structured JSON line through
`logEvent` in `apps/web/src/server/core/observability.ts`:

```json
{"ts":"…","level":"info","msg":"marketing_event","correlationId":"cid_…","event":{"name":"plan_selected","plan":"free","ts":1720000000000,"campaign":"AIVO_US_FAMILIES_FREE_TEST_01"}}
```

`logEvent` writes to `console.log` — i.e. the web process's **stdout**. That
is the whole sink. There is no database table, no queue, no analytics
warehouse and no third-party analytics SDK for marketing events. A rejected
request produces one `warn` line `{"msg":"marketing_event_rejected","reason":"<code>"}`
with the reason code only.

### Retention

Retention is therefore the container-log retention of whatever runs the web
image. This repository does **not** configure a log-shipping pipeline for the
web app (no Loki/Promtail/Fluent Bit/Vector manifests exist under `infra/`),
so retention is an operational property of the hosting cluster's stdout
collection and is **not set or verified here**. Because the line contains
only enumerated marketing facts and a random correlation id, it holds no
personal data; a retention window is still an operational item to record when
the cluster's log collection is configured.

### Aggregation in production

The only aggregation that exists is **in-process, bounded counters**
(`recordMarketingCollectorOutcome` / `getMarketingCollectorMetrics` in
`observability.ts`): accepted total and per event name, rejected total and per
reason code. Labels are drawn only from the schema's event names and the
constant reason codes; the label maps are capped at 64 labels plus an `_other` overflow
bucket that absorbs anything beyond them. They are exposed
on `GET /api/health` as `marketingCollector`, are per replica, and reset on
process restart.

**There is no marketing dashboard.** `infra/grafana/` holds ops dashboards
for other domains; none reads these lines or counters. Anyone who needs a
funnel report must first build a consumer of the stdout lines (or a
Prometheus exporter of the counters) — that work is not done, and this page
must be updated when it is.

## Abuse posture

Per-IP rate limit (120 events / minute, rightmost `x-forwarded-for` hop),
a 4 KiB cap on the declared `content-length`, and a **bounded streamed read**
that cancels the request body the moment 4 KiB is exceeded (a chunked body
with no length header is never buffered whole). All failures are non-throwing
4xx responses; a rejected event never breaks a page.

## Tests of record

- `apps/web/src/lib/marketing/__tests__/event-schema.test.ts` — the real
  validator: inherited names, every event, exact fields, enums, integers,
  PII-shaped values, learner routes, PII-like keys, attribution catalog, schema
  self-checks against the file tree.
- `apps/web/src/app/api/marketing/collect/__tests__/route.test.ts` — the
  mounted route with the real rate limiter and the console sink captured:
  every event accepted, every rejection class, oversized/chunked bodies,
  proof that no rejected raw content reaches the sink/response/counters.
- `apps/web/src/lib/marketing/__tests__/collector-consent-network.test.ts` —
  consent deny/allow/withdraw at the network boundary, replayed into the route.

## Operational evidence

A deployed synthetic event receipt (a `200 {"ok":true,"received":true}` from a
running environment) and a matching stdout line / `/api/health`
`marketingCollector` increment on that replica are environment evidence. They
cannot be produced by the hermetic suites above and remain **unverified**
until the gated staging spec below has run against a deployed build.

The evidence is produced by `e2e/tests/staging/marketing-collector.spec.ts`
(Playwright project `staging-chromium`, the lane `deploy-staging.yml` runs
before stamping `staging-certified-<sha>`). It posts the synthetic event
`{"name":"trust_document_requested","document":"dpa"}` and asserts the
`200 {ok:true,received:true}` receipt; re-reads `GET /api/health` (up to
`E2E_HEALTH_READ_ATTEMPTS`, default 6, because the counters are per replica)
until `marketingCollector.acceptedByEvent.trust_document_requested >= 1`,
bound to the deployed commit through `data.sha === E2E_EXPECT_SHA`; and posts
one invalid-enum event carrying a sentinel to assert `400 Event rejected:
invalid_enum` with the sentinel absent from both the response and the health
counters. It self-skips without `E2E_BASE_URL`; under
`E2E_REQUIRE_STAGING_CREDS=1` (certification mode) a missing target is a hard
failure, so the lane cannot certify a build that never exercised the
collector.

The stdout `marketing_event` line is an **operator read**: the spec is
black-box and cannot see pod stdout. When the spec passes, read the
`{"msg":"marketing_event","event":{"name":"trust_document_requested","document":"dpa",…}}`
line from the container logs of the replica that took the POST and record it
alongside the spec's JSON report.
