# Genuine transactional enrollment receipt producer contract

This contract does not authorize a transaction or assert a deployed result.
P01 retains mutation authority; P11 alone decides launch GO. The installation
collector remains read-only and emits no transactional results. P11 now joins its
artifact with independently produced route receipts through
`--enrollment-route-run` / `enrollment_route_run_id`, read via the Actions API.

## Implemented producer; execution prerequisites remain blocked

`enrollment-route-certification.yml` executes the frozen parameterized runner,
not operator receipt JSON or synthetic real-Postgres tests. It makes real
canonical product requests (PUT subjects; POST the other routes), observes the serving primary database in READ ONLY
transactions with bound query parameters, and performs authenticated provider
GET readbacks. It has no inferred SKU, subject, learner, fixture, or approval.
The protected plan supplies those reviewed values; every source mutation is
performed once, never retried. A waiting/blocked product response fails.

The actual workflow is declared as `routeProducer`; its numeric registered ID
remains null until observed through the API after registration. Missing approved
catalog, authenticated fixture actors, complete durable/provider write-surface
queries, provider sandbox/production bindings, credentials and dispatch approval
are EXECUTION blockers, not a missing generic executor/consumer code path.

The runner verifies the GitHub environment really has independent required
reviewers, self-review prevention and a protected-ref policy. Staging requires
actual sandbox markers in provider readbacks. Production additionally requires a
current (five-minute), independently HMAC-verified P01 PHASE_PASS pre-mutation
verdict for the exact candidate, manifest and committed policy. Its canonical
JSON digest must equal the plan's mutation-authority digest. A P01 verdict is not
a launch GO, and a P11 certificate is never manufactured to bootstrap fixtures.
No dispatch, actual route/provider mutation, production claim or approval was
performed by this integration.

The contract requires its existing workflow path, registered numeric workflow ID
(never guessed), `branches: [main]`, `events: [workflow_dispatch]`,
`bindAttempt: true`, actual executor job names and artifact `{name, file}`.
`candidateBinding: record-and-title` permits a
protected-main dispatcher only when its run title includes the full candidate
SHA and its frozen executor checks out/verifies that SHA. Otherwise the run HEAD
must itself equal the candidate. Bind the environment in the producer's title
and validate it through `environmentFrom`; the record must agree.

## Artifact bytes

The declared main file has schema `aivo.enrollment-route-receipts/v1`,
`evidenceClass: deployed`, `candidateSha`, `manifestSha256`, `repository`,
`environment`, immutable `images`, `schemaJournals`, `observedAt` and
`workflowRun: {id, path, attempt}`. `receipts` contains exactly one
`{route, reportSha256}` for each canonical route:

- web-checkout
- billing-checkout
- free-enrollment
- subject-enrollment
- provider-assignment
- sponsored-seat

Each `<route>-report.json` must be in the SAME downloaded digest-verified archive.
P11 computes its file digest, not a caller's assertion. Reports have schema
`aivo.enrollment-route-report/v1`, the same deployed identities, `route`,
`observedAt`, `fixtureAuthorizationSha256` and `mutationAuthoritySha256`, plus
`allowed` and `denied`. All receipt/report timestamps are at most five minutes
old and not future-dated. Workflow observations must fall within the current
latest successful attempt; old-attempt archives and old candidate artifacts fail.

`allowed` records a completed product mutation, HTTP 200/201/204 and a
`requestSha256`. A waiting/blocked state is not a completed product journey.
`denied` records a different request digest, HTTP 409 and the canonical
`UNSUPPORTED_FEATURE` enrollment-qualification error — not an auth, rate-limit,
or wait-state error. Both carry `database` and `provider` outcomes:

- `source`: respectively `serving-database` and `provider-readback`.
- `writeCount`: nonnegative integer measured from actual scoped durable state and
  provider observations, not an HTTP mock/call counter.
- `beforeSha256`, `afterSha256`: digests of the scoped readbacks.

The completed allowed journey must perform a measured durable/provider mutation.
The unsupported denied journey must perform ZERO durable/provider writes and
leave BOTH readback digests unchanged. The executor must cover the route's full
durable and external write surfaces, include asynchronous effects before closing
the observation, and retain non-sensitive audited raw measurement sources. No
PII, tokens, customer payloads or provider secrets belong in the artifact.

## Executor plan (no invented values)

The approved secret plan has schema `aivo.enrollment-route-plan/v1`, candidate
SHA, exact manifest digest, environment, fixture/authority digests, exact HTTPS
`origins: {web, billing}`, an approved `providerOrigins` array, and a measured
`observationWindowMs`. The bounded complete run must fit the five-minute evidence
window; no product retry or infrastructure-labelled acceptance is allowed.

Each of the six `routes` supplies its canonical service and both method-bound variants
`{method, path, body, headers}`. `headers` maps names to protected
`AIVO_ROUTE_*` credential variables, never raw uploaded secrets; host/proxy
override headers are forbidden. `allowed.expectation: {path, equals}` asserts
the actual completed product response. No default fixture body exists.

Actual path bindings:

| Route               | Service | Canonical request                                                                            |
| ------------------- | ------- | -------------------------------------------------------------------------------------------- |
| web-checkout        | web     | `/api/billing/checkout[/session]`                                                            |
| billing-checkout    | billing | `/api/billing/checkout/session`                                                              |
| free-enrollment     | billing | `/api/billing/free/activate`                                                                 |
| subject-enrollment  | web     | PUT `/api/billing/learners/<learnerId>/subjects`                                             |
| provider-assignment | billing | `/api/billing/apple/verify`, `/api/billing/google/verify`, or `/api/billing/webhooks/stripe` |
| sponsored-seat      | billing | `/api/billing/<tenantId>/allocate`                                                           |

`database: {sql, params}` is a reviewed SELECT/WITH query, parameterized through
Postgres.js, returning ONE `snapshot: {state, writeIds}`. It must cover every
durable write surface and its scoped immutable write/audit identities; a replica
or incomplete snapshot is rejected. `provider` supplies its HTTPS GET URL,
credential references, `statePath`, `writeIdsPath` and `sandboxAssertion` path
plus expected marker (or `testPurchase` presence). These select ACTUAL provider
state and immutable write/audit identities, not an operator's claimed count.
Staging only accepts `livemode:false`, Apple `environment:Sandbox`, or a genuine
Google `testPurchase` marker. Required provider bindings remain operator-owned.

The runner computes digests and measures state/event changes before and after
each single product request plus the approved async observation window. A denied
mutation aborts before later routes execute. No request body, token, raw database
row or provider payload is uploaded. Additional approved actor/provider credential
references can be provided in the protected `AIVO_ROUTE_EXTRA_CREDENTIALS` map.

## Producer and consumer implemented; actual execution not claimed

The API-only adapter imports those files from the declared protected producer;
P11 binds candidate, manifest, images, schema journals, repository, environment,
workflow path/numeric ID/ref/event/latest attempt/archive digest/main-file digest
and every report digest. Inline observer booleans never satisfy this condition.
The consumer is executable and regression-tested with explicitly synthetic
fixtures; that is NOT evidence of deployed transactions or approved fixtures.
Missing numeric producer registration, approved catalog/fixtures/authority, actual reports or
current worker installation each independently preserve HOLD / deny PARTIAL_SCOPED.

## First-certificate cycle: owner-approved production-only CODE boundary

The prior guard required P11 GO for the first allowed receipt, while P11 required
that receipt for GO. The owner approved a bounded solution and explicitly chose
"prod only". Code implements a separate `aivo.enrollment-certification-permit/v1`
`CERTIFICATION_ONLY` authority, NOT interim GO or a public purchasing flag.
Ordinary requests still require genuine P11 FULL_GO/PARTIAL_SCOPED. A supplied
private token never falls back to public GO, including after expiry/replay.

The protected `enrollment-certification-permit.yml` issuer runs only from main,
checks out the exact frozen candidate, refuses reruns, and checks actual main/ref
protections and independent human environment review. The review comment must be
exactly `CERTIFICATION_ONLY <approved-plan-sha256>`. Its protected plan pins
repository, production, candidate, manifest, service configuration, canonical
policy/reader bytes, full signed catalog, requirements/matrix, and the actual
current signed P01 pre-mutation verdict and P11 assessment hashes/run IDs. It
downloads BOTH authorities through Actions API, verifies registered producer and
latest attempt plus archive/file digests, then verifies their separate HMACs.
P01 must be a current five-minute production PHASE_PASS. P11 may remain signed
HOLD/BLOCKED_REAL_ENV, but its canonical coverage must actually qualify every
complete approved offer, selected subject and explicit scope. No guessed SKU,
scope, learner mapping, narrowed slice list or unsigned operator assessment works.

Issuance is per service (`web` or `billing`), because their actual configuration
digests can differ. Permits bind approved authenticated actor, actor tenant, target
test tenant/learner (or explicitly approved full-offer prelearner), operation,
canonical route, entire offer and ALL signed subjects/scopes. The dedicated HMAC
key is at least 32 bytes and cannot be a catalog/P01/P11 key. TTL is at most five
minutes. Tokens are pre-approved hash-bound nonce references, never emitted in
the artifact. Runtime reads server-owned profiles and actual JWT/session actor
context, never actor/scope fields from request JSON. Shared Redis SET-NX plus its
audit is atomic before any provider/DB effect; production requires protected
`rediss:` storage. Replay/storage/audit failure denies; failed product transactions
do not release a nonce. Public cancellation/refund flows remain unchanged.

The route plan declares `authorizationClass: CERTIFICATION_ONLY` and
`certificationRuns: {web, billing}`. The runner imports both genuine issuer API
artifacts, compares every serving worker's ACTIVE service configuration and
permit, and joins the HTTPS origin to an observed worker/configuration. Allowed
and denied variants use DIFFERENT independently approved positive-control tokens
for the same qualified fixture; an invalid or already consumed token is not
out-of-scope proof. Actual response/readback assertions are unchanged. Receipts
bind per-service issuer run/attempt, archive/file/permit digests and per-route
authorization class/token hashes. P11 independently re-reads issuer approval and
both authority archives, verifies HMAC/current identities and serving installation,
then joins the SAME-archive route reports. It explicitly records
`CONTROLLED_CERTIFICATION_FIXTURE`, never treating a permit as public GO or
waiving any other launch condition. Staging permits/sandbox promotion are rejected.

Real Postgres/Redis consumer tests prove the actual Free journey can commit only
for its one-use approved fixture while P11 stays HOLD, with zero-effect public,
actor/tenant/learner/scope/permit negatives, rollback, replay/concurrent claims and
private capability closure. Synthetic transport/API regressions prove source and
receipt boundaries; NONE are deployed route/provider/hardware launch evidence.

### Configuration and operator transition remain HOLD

No issuance, dispatch, deployment, production/provider write or public activation
was authorized or performed. The numeric workflow IDs of the producers are now
registered in `docs/release/production-certificate-requirements.json`
(`enrollment-certification-permit.yml` 384682700,
`enrollment-route-certification.yml` 384682702,
`enrollment-runtime-evidence.yml` 384682703): they are the IDs GitHub assigned
to those workflow files on `main`. A registered ID only identifies which
workflow a run must come from. It is not evidence that the workflow ran: no
exact-candidate run of any of them has been observed, and their receipts remain
absent. Independently approved catalogs/profiles/test actors/scopes,
protected plan/credential references, dedicated keys/TLS nonce resources, current
signed P01/P11 sources and fresh operator approval are still required. Source
permission is not execution authority; absent resources preserve HOLD.

After future authorized controlled execution, ONLY canonical P11 may produce a
genuine signed GO after ALL mandatory evidence passes. An independently approved
operator must verify exact candidate/manifest/current requirements/matrix/full
catalog scope, install that certificate with the protected reader configuration,
and observe ALL serving workers ACTIVE on the updated configuration before any
separately authorized public transition. Installing a new certificate changes
the configuration digest: old fixture permits cannot follow that transition.
Retire private permits/credentials and re-observe configuration; normal requests
remain GO-only. No public flag, fallback or automatic activation exists here.

Other observed canonical response constraint: Stripe webhook transport claims a
durable inbox record before dispatch and converts dispatch failures to HTTP500.
It cannot satisfy a 409 UNSUPPORTED_FEATURE/zero-durable-write negative receipt
merely because its inner enrollment guard denied. Such an actual execution must
FAIL, never be relabelled. Apple/Google verify endpoints are canonical POST routes;
the public web subject selection endpoint is PUT (not POST). Approved fixtures
must reach real enrollment-qualification denial, not auth/conflict/422/wait-state
errors; all strict response/readback predicates remain unchanged.
