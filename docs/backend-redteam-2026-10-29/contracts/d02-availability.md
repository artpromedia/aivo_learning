# D02/B04 tutor availability consumer

**CONSUMED (real) — tutor-svc tutorAvailability.ts @ claude/fervent-thompson-90mq4f 8c8cdc6f0**

Source reviewed without merging the backend branch:
`services/tutor-svc/src/routes/tutorAvailability.ts` and D02 in
`docs/release/2026-10-30-devin-frontend-handoff.md`.
This replaces the obsolete proposed learning-svc contract entirely. Source
inspection and synthetic unit responses are not live production availability evidence.

## Exact wire consumed

```http
GET /api/tutors/:tutorKey/availability?learnerId=<id>[&gradeBand=<server band>]
```

Service: tutor-svc. Client path:
`/api/bff/tutor/api/tutors/<encodeURIComponent(tutorKey)>/availability`.
The hub makes 14 parallel independent reads for the canonical tutor keys:
nova, sage, spark, chrono, pixel, echo, harmony, atlas, cadence, vigor,
lingua, forge, compass, muse. Entry and fresh Start each read one tutor.
No local, registry, fixture, or authored-count success fallback exists.

Learner surfaces always send `learnerId`, so `session` MUST be present.
The route authorizes the learner via `loadAuthorizedLearner`; service callers
also use `requireNamedServiceCaller`. A 401/403 is an authorization problem,
not a plan lock or an availability decision. 404 (unknown tutor), other
non-success HTTP responses, network errors and timeouts are unavailable.

The optional band comes only from a successful, same-learner server profile read:
`api.getLearner` → family-svc learner detail → `adaptLearnerDetail`.
The wire field is `gradeBand`, not `gradeLevel`; the adapter copies
`w.gradeBand ?? ""`, and the empty value is omitted, never replaced with a
client default. Web uses the presentation hook's raw `learner` result, not
its cached presentation envelope; native uses the existing `useData` learner
read. Neither URL inputs nor age/presentation-derived bands are used. Reads
wait for the pending profile and reject old-learner profile data. On profile
failure/no band, the client omits the band and refuses to treat available
content as level-confirmed.

```ts
type TutorAvailability = {
  tutorKey: string;
  gradeBand: string | null;
  content: {
    state:
      | "available"
      | "starter_floor_only"
      | "unavailable"
      | "unsupported_band";
    sources: string[];
  };
  agenticSession: {
    state:
      | "available"
      | "disabled"
      | "unreviewed"
      | "not_configured"
      | "unsupported";
    reason: string;
    stage: string | null;
    rolloutPercent: number | null;
  };
  tools: Array<{
    toolId: string;
    state: "available" | "disabled";
    reason?: string;
  }>;
  session?: {
    state: "allowed" | "quota_exhausted" | "not_entitled";
    detail?: Record<string, unknown>;
  };
  asOf: string; // ISO timestamp
};
```

The validator rejects wrong tutor/band echoes (including another learner's
band), missing learner-session data, unknown enums in content/agentic/tools/
session, non-ISO `asOf`, malformed tools/sources, and non-object session detail.
There is no learnerId echo: equal-band cross-learner payloads cannot be detected
from this schema. Authorization is server-owned; client caches are isolated
by authenticated session user ID, learner ID, tutor key and band.

## Actor isolation and logout

Web route pages pass `getCurrentUser().id` (the authenticated session's
`userId`) explicitly as `sessionUserId`, independently of the target learner
prop. A caller without an actor prop never caches: every read fetches fresh.
Native uses `useSessionUserId()` (`currentUser.userId`) for the actor and
`useLearnerApiId()` for the selected learner; neither derives actor from learner.

The shared cache observes actors on reads and clears all entries on identity
change, including changes to/from a missing actor. There is no shared cross-platform
identity subscription; new-actor observation is the invalidation boundary.
A generation guard prevents old in-flight responses from repopulating the cache
after logout or actor change. Hook/Start scope keys include actor and reject late
old-scope updates. Start always bypasses cache.

Web `SignOutForm` clears availability before submitting logout;
Clerk `SignOutScreen` also clears it. Native `auth.signOut()` clears it before
asynchronous credential teardown, covering logout and terminal refresh failure.
Full document navigations also discard this memory-only cache.

## Learner mapping and priority

| Priority | Returned fact / client condition                                   | Learner state / start                                                          |
| -------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| 1        | HTTP 401/403                                                       | unauthorized, separate permission/sign-in copy; deny                           |
| 2        | HTTP/network failure, invalid payload, stale snapshot, missing row | unavailable / invalid / stale / unknown; deny                                  |
| 3        | session.not_entitled                                               | locked_by_plan; ask a grown-up; deny                                           |
| 4        | session.quota_exhausted                                            | quota_exhausted; weekly lesson time exhausted; deny                            |
| 5        | content.unsupported_band                                           | unsupported_band; deny                                                         |
| 6        | content.unavailable                                                | content_not_qualified; lessons for your level still being checked; deny        |
| 7        | no server band, even with available or starter content             | not_confirmed; could not confirm for your level; deny                          |
| 8        | content.starter_floor_only + session.allowed + band                | practice_only; allow, explicitly labelled practice-only, not reviewed coverage |
| 9        | content.available + session.allowed + band                         | available; allow                                                               |

Agentic and tool decisions do **not** gate a normal lesson. Their raw reasons
remain in validated data for operator consumers and are never rendered to
learners. Unknown enum additions still invalidate the response. One failed hub
request affects that tile only; a polite notice can report the partial failure.
All tiles remain visible. Existing independently owned readiness navigation
restrictions are unchanged.

## Freshness and Start

The server provides `asOf`, not an expiry or revision. The client conservatively
uses a **60-second receipt TTL** in memory only. A response with `asOf` more
than 60 seconds old or more than 5 seconds in the future at receipt is stale.
At receipt TTL expiry, the hook marks stale and re-reads; stale never enables
Start. Already-stale server responses are retried after one second rather than
spinning. Old-key responses and late Start decisions cannot affect a new key.
Requests use `cache: "no-store"`; no storage cache is used.

Every Start bypasses cache and revalidates one tutor; only current available or
practice-only results can navigate. Server session preparation remains the
authoritative access check; this read is not a reservation or authorization
token. The assigned-goal note remains visible whenever objectiveId,
objectiveVersion, or assignmentId is on the entry route. The existing Start
navigation supported only tutor ID (web path / native stage intent), not these
query parameters; this change does not invent new Start params. The read cannot
confirm that assigned objective's availability.

## Missing dimensions (honest unsupported scope)

Each is a backend requirement for a future version, not something this client
fabricates or gates on:

- **Objective ID/version and assignment scope:** no objective confirmation.
- **Language:** no language-scoped availability claim.
- **Response-method/accommodation support:** no support state.
- **Provider health:** no normal-lesson provider-health state.
- **Operator pause of normal lessons:** agentic lifecycle/tools are not this.
- **Alternatives:** no server alternatives and no alternatives UI.
- **Reviewed-coverage counts:** no reviewed n-of-m line or completion claim.
- **Authority revision:** no revision/provenance claim.
- **Authority expiry:** client receipt TTL is not a server expiry guarantee.

These were fields in the old proposal; that proposal and its learning-svc
allowlist request are no longer consumed. No K–12-complete or covered-subject
claim is made from starter content.

## Potential backend fail-open bugs (for Claude, not worked around)

These are source-reachable conditional failure paths, not observations of a
live production failure. Backend fault-injection route tests are still needed;
no backend tests or code were changed here.

1. **Lifecycle failure:** the route calls
   `getTutorLifecycle(db, tutorKey).catch(() => null)`. With a declared toolset/
   action policy, flag on, evidence available, and a rejected lifecycle read,
   `lifecycle` is null. The `lifecycle && !LEARNER_FACING_STAGES.has(...)`
   branch is skipped and agenticSession falls through to available.
   Repro/test: stub getTutorLifecycle to reject, flag on, evidence available;
   expect **temporarily_unavailable** (the file's B04 vocabulary), currently
   **available**. Discriminating check: flag off or evidence unavailable reaches
   disabled/unreviewed instead, so this is not unconditional.
   The underlying loader also catches DB failures: it uses an existing cache
   when present, or an empty map on a cold failure, which becomes null here.
   A cached persisted non-learner-facing stage therefore changes the outcome.

2. **Tool-control failure:** the route calls
   `listToolControls(db).catch(() => [])`. With declared tools, an empty controls
   list means no disabledById matches, so all tools are published available.
   Repro/test: persist a disabled tool control, stub listToolControls to reject;
   expect tools **temporarily_unavailable**, or route **503**, currently all
   **available**. Without declared tools the returned list is empty, not an
   available-tool claim. The underlying loader can retain cached controls on DB
   failure; cold-cache failure is the additional empty-map path to test.

3. **Null entitlement gate — verified meaning, not an error fallback:**
   `checkLearnerSessionAccess` in `services/tutor-svc/src/lib/entitlements.ts`
   returns null only when module-load `AIVO_ALLOW_UNGATED_TUTORS=true`
   (case-insensitive), explicitly documented as dev/test ungated mode.
   Otherwise it returns `resolveTutorSessionAccess`; it does not catch authority
   failures and turn them into null. Thus route `!gate || gate.access.allowed`
   allows the deliberate dev/test bypass, not a verified DB-failure fallback.
   Verify production never sets this flag and add a route test for its intended
   boundary. Production flag configuration was **not checked** here.

The content resolver's catch maps to content.unavailable: this is fail-closed
and fine. Requested backend fix: typed **temporarily_unavailable** for unreadable
agenticSession/tools/session authorities (already named in the route comment),
or a truthful 503, instead of silently publishing availability. A frontend
follow-up must map the new enum before rollout: the current strict validator
will reject any unknown enum as invalid, not silently accept it. This consumer
does not reinterpret disabled tools/agentic states as normal-lesson denials.

## BFF integration and inventory

Integration agent: add this exact entry in the **tutor** section of
`apps/web/src/lib/services/bff-allowlist.ts`, without a wildcard:

```ts
{ method: "GET", pattern: "/api/tutors/:param/availability" }
```

The consumer uses the same BFF tutor prefix/encoded-path convention as
`apps/web/src/lib/api/lesson-shell.ts` agent-session calls. The allowlist is not
edited here. The extractor reports one uncovered web call with exactly that pattern; no
MANUAL_REVIEW entries are required for web or native. Native shares the web
source, not a separate call site.

Journey inventory gate: 364 routes, 719 controls (513 service-wired, 206
next-local, 28 audited handlers), PASS with zero findings. No route/control
inventory regeneration is required by that gate. BFF extraction remains an
expected integration failure until the exact entry above ships.

## Sources and tests

- Shared: `apps/web/src/lib/api/{effective-availability,useEffectiveAvailability}.ts`.
- Web: `apps/web/src/components/learner/{StagesClient,TutorPreviewClient,TutorAvailability}.tsx`.
- Native: `apps/mobile/src/screens/{Tutors,TutorPreview}.tsx`,
  `apps/mobile/src/components/NativeTutorAvailability.tsx`.
- Shared catalogs: `apps/web/messages/{en,es,fr,de,pt,ar,hi,ja,ko,zh}.json`.
- Web tests: `apps/web/src/lib/api/__tests__/effective-availability.test.tsx`,
  `apps/web/src/components/learner/{StagesClient,TutorPreviewClient}.test.tsx`,
  existing `__tests__/tutor-readiness-intake.test.tsx`, i18n coverage.
- Native tests: `apps/mobile/src/__tests__/components/effective-availability.test.tsx`,
  `tutor-discovery-w1.test.tsx`, `tutor-preview-locked.test.tsx`.

Unavailable evidence: live endpoint/tenant checks, backend fault injection,
production configuration and visual web/native verification. No backend branch
was merged; this branch still needs backend/BFF integration before real journeys
can exercise the read.
