# Staging fixture controller — operator runbook

`scripts/ops/staging-fixture-controller.mts` (AIVO-DR-0021-C · Prompt 2) is the
idempotent controller that CONVERGES staging to the canonical required state in
`e2e/fixtures/required-state.yaml` and emits a `JourneyFixtureManifest`
(validated against `e2e/fixtures/schema.ts` / `journey-fixture.schema.json`).
It replaces manual repository-variable maintenance: instead of hand-curating
`MAESTRO_*` values, you run a verb and read the manifest.

```
node --experimental-strip-types scripts/ops/staging-fixture-controller.mts <verb> \
  --base https://staging.aivolearning.com \
  [--namespace <ns>] [--platform shared|android|ios|web] \
  [--manifest-out <path>] [--revision rYYYY-MM-DD.N] [--json] [--audit-log <path>] \
  [--only <alias1,alias2,...>] [--secrets-out <path>] [--lane <label>] [--lease-dir <path>]
```

Credentials come from **env only** (never argv — argv leaks into `ps`):
`E2E_STAGING_PARENT_EMAIL` / `E2E_STAGING_PARENT_PASSWORD` (`MAESTRO_PARENT_*`
fallbacks), `MAESTRO_LEARNER_PIN_D1..D4`, `MAESTRO_TEACHER_*`, etc. —
**plus `FIXTURE_AUTH_TOKEN`**, the shared secret that unlocks the staging
fixture routes (`/api/__test__/*` per service, reached through the BFF). When
`FIXTURE_AUTH_TOKEN` is absent, the `fixtures` capability group is not wired
and the aliases that need it fail honestly with the `fixture-auth:` class
(below) — never a silent pass. In CI, run it from the **Provision — Staging
E2E fixtures** workflow (`workflow_dispatch` inputs `verb` + `platform`); the
manifest uploads as artifact `journey-fixture-manifest-<run id>` and a
no-secrets table lands in the step summary.

### Preparing fixtures after staging migrations

Successful migrations establish the schema, not the fixture data. Run the
dispatch workflow with `verb=converge`, `import_bank=false` (when the approved
bank is already installed), and `legacy_provision=false` to create the missing
canonical learners, restore subject selection, and prepare content and fresh
invitation leases. This mutates shared test fixtures; coordinate with active
E2E runs and retain the workflow concurrency and fixture-lease guards.

`MAESTRO_CARE_TEAM_INVITE_EMAIL` must reach the controller from the repository
secret: it identifies the specific Beta fixture invitation, never arbitrary
care-team members. The manual workflow forwards it just like the mobile lane.
The match is exact (`required-state.yaml`), so store the secret exactly as
staging stores the address. A teacher whose address differs from it only in
letter case or spacing is not revoked; it is reported as a seat conflict by row
id, never by address, so the secret cannot reach the manifest or the step
summary in its stored spelling.

Do not use a full-contract `verify` as a substitute for convergence: write-only
content fixtures, fresh notification rows, and per-suite invite tokens cannot
be established by that verb. Those aliases fail explicitly rather than being
created or counted as ready. Entry-check verification does read the ordinary
adaptive-domains endpoint without resetting any existing session; a consumed
check is reported as drift. Use `--only` for a read-only diagnostic subset
(a CLI flag: the dispatch workflow has no such input and always runs the full
contract, so a dispatched `verify` is never green).

### `--only <alias1,alias2,...>`

Restricts the verb to a subset of aliases. Unselected aliases are **not
selected** (`not-selected` with an explicit `not selected: --only restricted
<verb> to …` reason in the manifest, listed in `readiness.notSelected`, printed
with `–` rather than ✗), never mutated, and never counted as blocking or as a
pass. Unknown names exit **2** with
the valid alias list. Device-lab jobs lease per-job invite tokens with:

```
node --experimental-strip-types scripts/ops/staging-fixture-controller.mts renew \
  --base <staging> \
  --only invite.identity_new_account,invite.collaboration_existing_account \
  --secrets-out "$RUNNER_TEMP/invite-lease-secrets.env"
```

The deployment's web convergence subset includes `billing.pro_upgrade_subject`
so it can reset subjects left selected by a previous mobile run to the exact
canonical contract. Omitting that alias leaves subject mutation unauthorized
and the readiness gate correctly fails; do not bypass the postcondition. The
web subset does NOT select `lesson_tutor.content_qualified`: no web journey
taps a tutor card, and the lesson-content gate belongs to the lanes that do.
The web subset DOES select `lesson.servable`: the Focus journeys open two
fresh lessons, and staging serves generated lessons only. The alias reads how
many reviewed lessons learner alpha's next lesson start for the lesson tutor
can claim (learning-svc `POST /api/__test__/lesson-reserve-depth`, counts
only). The route answers `claimable`, the rows matching the current cell by
the claim's own match (`shellReserveMatch`: objective, grade, rubric, profile
revision, learner-context digest, prompt, model and safety versions,
grounding key, due day), and `readyTotal`, every ready row for the tutor;
`readyLessons` is `claimable`. lesson-shell prepare plans the current cell
for the read (`reserveShare: "depth"`); a prepare that cannot answer that
probe reads 0 claimable. Rows stocked for the next objective never count.
Below the floor of 2 claimable, a mutating verb that holds
`learner.alpha.progress` opens one lesson through the ordinary prepare, which
asks learning-svc to refill the reserve for that plan, and waits up to 6
minutes. On failure the detail names `claimable`, `readyTotal` and the last
refusal code of that lesson start (for example
`lesson_gate_failed objective_drift`). It never writes a reserve row: a row
exists only after the served-lesson gate passed it. **Rule:** a
journey that opens a generated lesson selects this alias and reads
`resolvedIds.tutorSlug` from the manifest; it does not hardcode a tutor.
The deployment maps `MAESTRO_PARENT_*` into `E2E_STAGING_PARENT_*` for these
journeys. The standalone provisioning workflow instead uses its
`E2E_STAGING_PARENT_*` secrets directly, so it is not a reset for the same
account when those credentials differ.

### `--secrets-out <path>`

Leased raw invite tokens NEVER appear in the manifest (fingerprints only,
`sha256:<12 hex>`) or on stdout/stderr. `--secrets-out` writes the tokens
leased **this run** as an env-format file (`NAME=value` per line, file mode
**600**), keyed by the env names `e2e/fixtures/schema.ts` `ALIAS_ENV_BRIDGE`
assigns to the invite aliases (`MAESTRO_INVITE_TOKEN`,
`MAESTRO_COLLAB_INVITE_TOKEN`). Consumers (`mobile-e2e.yml`) mask each value
with `::add-mask::` before exporting it into the job.

Mobile shards acquire their mutable-fixture ownership before renewing invite
tokens. Trusted PR lanes also renew collaboration invitations; they must not
fall back to an empty or static token. The lease step checks that every selected
invite flow received its required token and fails before Maestro if authorization
or a token is missing. Renewal and preflight use the same platform-specific
parent credentials.

### Dedicated collaboration learner

`learner.collaboration` (`Collab E2E`) is a fourth durable learner in the
canonical primary roster. Its non-chargeable Pro assignment is converged in
both stores and verified through the ordinary billing read before offering an
invitation. `learner.alpha` remains Pro with its persistent `caregiver.primary`
grant: Pro has one caregiver seat, so transient invitation tests must never
compete with that grant or change the learner's plan to evade enforcement.

The collaboration manifest entry records its `learnerId`. Rotation and cleanup
list invitations and grants only for this dedicated learner, then act only on
the collaboration recipient's invitations and the grants those invitations
produced. Failed cancellation stops rotation rather than minting another seat
reservation. Renew never creates a learner or changes an entitlement; provision
or converge must establish the new roster first. Both entitlement fixture
endpoints update only the named learner's assignment. The exclusive
`invite.collaboration` lease protects that dedicated assignment as well as its
invitation/grant lifecycle, without sharing Alpha's billing mutation domain.
The fixture revision changed to `r2026-10-23.1`; older manifests must be
reconverged, not reused.

`r2026-11-04.1` split the lesson tutor content gate out of
`billing.pro_upgrade_subject` into its own alias, `lesson_tutor.content_qualified`
(depends on the entitlement alias; publishes `MAESTRO_LESSON_TUTOR_SLUG`). The
alias↔env bridge selects it only for lanes whose flows read that slug — the
lesson journeys — so a content gap at learner.alpha's band stops those lanes at
the fixture and never the deployment's web convergence subset (Deploy #1095,
run 41894826937, failed journey-evidence while the check lived inside the
entitlement alias).

`r2026-11-14.1` adds `curriculum.version_publishable` (depends on
`teacher.primary`; writes `teacher.curriculum.version`; publishes
`MAESTRO_CURRICULUM_VERSION_ID`), the re-arm of the teacher-curriculum lease —
see "A publishable curriculum draft" below. Older manifests carry no curriculum
draft and must be reconverged, not reused.

`r2026-11-14.2` makes that alias ONE draft PER teacher-curriculum flow and
platform (`MAESTRO_CURRICULUM_DIRTY_VERSION_ID`,
`MAESTRO_CURRICULUM_PUBLISH_VERSION_ID`, `MAESTRO_CURRICULUM_HANDOFF_VERSION_ID`,
carried in the manifest as `<name>_ANDROID` / `<name>_IOS`) and retires
`MAESTRO_CURRICULUM_VERSION_ID`: the three flows shared one draft and conflicted
in every order. An `r2026-11-14.1` manifest bridges only the retired name and
must be reconverged.

### Baseline handoff readiness

`learner.baseline_handoff` is a synthetic transient learner that must remain
`setup_needed`, with no completed baseline. Under its exclusive baseline lease,
convergence submits the parent assessment and, when canonical readiness reports
`required_guardian_consent` and `GET /api/compliance/consent` shows no active
grant, records consent through `POST /api/compliance/consent` as the fixture
parent. The web consent write inserts a row per call and reaches the governance
ledger asynchronously, so an already-active web grant is never re-recorded. The
consent is labelled `e2e-fixture:<namespace>:baseline-handoff` and never grants
speech capture or third-party-AI scope. Ownership and the transient E2E name are
verified before this write; no non-fixture learner is changed.

The controller still requires the assessment service's readiness to become
`ready` or `ready_optional_pending` with `canStart=true` within 60 seconds. A
successful local consent write is not proof of canonical delivery. Timeouts
report the final blocker codes (no member names or assessment answers); a
remaining `required_guardian_consent` points to consent forwarding into the
governance ledger. Verify-only runs and runs without the baseline lease never
grant consent or submit parent evidence. The guardian PIN write for this learner
is likewise limited to the verbs that re-arm mutable state (`provision`,
`converge`, `reset`, `preflight`); `verify`, `renew` and `cleanup` only read
whether a PIN is configured and fail the alias when none is. Do not waive
readiness or create a completed baseline to make this fixture pass.

### Completed session heads the parent Sessions list (`session.completed_alpha`)

The `session-review` flow taps `sessions-row-<MAESTRO_SESSION_ID>` on the parent
Sessions screen, which renders family-svc
`GET /api/family/learners/:learnerId/sessions` — the learner's **20 most recent**
lesson sessions by `startedAt`, newest first, with **no paging**. A completed
session outside that window is real, complete and untappable. Every lesson
flow of learner alpha (this run's lanes and any concurrent run) adds a row above
it, so "listed somewhere in the 20" is not enough: run 43622204165 reused a
session that sat at row 20 at seed time and two newer lesson runs pushed it off
before `session-review` ran (41819158346 lost one the same way). "Newest row"
below means the first row of that API response; the native `ParentSessions`
screen re-sorts the same 20 rows by `startsAt` ascending, so on device the
published session renders LAST and `session-review` scrolls down to it.

**NEWEST-ROW invariant.** A MUTATING verb (`provision`, `converge`) that holds
the alias's `learner.alpha.progress` lease always ends with a completed session
that is the **newest row** of that list: it reuses the top row with no write
when that row is itself completed (the summaries route proves completion), and
otherwise prepares and completes ONE fresh lesson-shell session
(`startedAt = now`, so it heads the list; `action: reset`, or `created` when
learner alpha had no completed session). The run then has 19 rows of headroom
for newer lesson sessions before the published row could leave the window. The
cost is at most one extra completed session per converge (none when nothing
newer was written since the last one); it does not touch the roster or
transient-learner bounds, and the lesson completion claim stays exactly-once
per session (the fresh session has its own claim). A mutating verb that does
not hold `learner.alpha.progress` writes nothing and is judged like a read-only
verb.

**Read-only readiness.** `verify`, `preflight`, `reset`, `renew` and `cleanup`
never prepare or complete a session. They publish the newest completed listed
session and call it ready only while it sits within the **top 10** rows (at
least 10 newer sessions of headroom); a session in the bottom half of the window
fails with its rank and the number of newer sessions that would make it
untappable, and the detail says the verb does not re-arm it. The manifest still
publishes `sessionId` / `MAESTRO_SESSION_ID` exactly as before.

The 20-row cap itself is a product limitation (parents cannot page to older
sessions); the fixture works within it rather than around it.

### A publishable curriculum draft per flow (`curriculum.version_publishable`)

The `teacher-curriculum` journey group (lease `teacher.curriculum.version`) has
three flows. Each opens `curriculum-version-<id>` from the teacher's **Mine**
list and types `Compare fractions using fraction strips.` into objective 1-1:

| Flow | Reads | What it does to its draft |
| --- | --- | --- |
| `teacher-curriculum-dirty-publish-blocked` | `MAESTRO_CURRICULUM_DIRTY_VERSION_ID` | proves publish is blocked while dirty, then **discards** (no write) |
| `teacher-curriculum-revision-publish` | `MAESTRO_CURRICULUM_PUBLISH_VERSION_ID` | saves + checks, then **publishes** it |
| `teacher-curriculum-web-handoff` (android) | `MAESTRO_CURRICULUM_HANDOFF_VERSION_ID` | **saves** the authored text, opens the source excerpt and the web hand-off |

A published version is immutable — family-svc answers `409 Version is already
published` and the Mine list no longer offers it — so a fixed seeded id (the
retired `vars.MAESTRO_CURRICULUM_VERSION_ID`) satisfied the publish flow exactly
once. The resource is therefore **re-armed**, not repeatable
(`REARMED_RESOURCES`).

**Why one draft per flow AND platform.** Until `r2026-11-14.2` the three flows
shared ONE draft and conflicted in any order: after revision-publish the draft
is published and web-handoff cannot open it from Mine; after web-handoff the
draft already reads the authored text, so revision-publish (and
dirty-publish-blocked) never see a dirty draft. The plan orders a group's flows
by guard slack (`orderFlows`, Jackson's rule) and has no supported way to pin
one flow last, and both device platforms run the group (android all three, iOS
dirty-publish-blocked and revision-publish) against the SAME shared manifest,
under the same lease one after the other — so the iOS revision-publish would
find the draft android had already published. Each flow therefore reads its
own slot's draft (`CURRICULUM_DRAFT_SLOTS` in the controller core) and each
platform gets its own set: the converge (`--platform shared`) arms six drafts,
titled `E2E <namespace> curriculum <slot> <platform>`, and bridges them as
`<name>_ANDROID` / `<name>_IOS`; `adopt-fixture-manifest.mts --platform <p>`
exports the lane's own value under the plain `<name>` the flow reads (bridge
entries marked `perPlatform` in `e2e/fixtures/schema.ts`). Postcondition
`curriculum-version.one-draft-per-flow` fails when two slots resolve to the same
version, and the mobile flow contract
(`apps/mobile/src/__tests__/e2e-flow-contracts.test.ts`) fails when two flows of
one group read the same consumed-fixture name.

**Why a fresh draft, not an un-publish.** Publication commits supersessions,
assignment rows, outbox events and the tamper-evident
`CURRICULUM_VERSION_PUBLISHED` audit row in one transaction. Returning that
version to a draft would mean deleting or contradicting evidence other reads
depend on (an assignment pointing at a draft, an audit chain describing a
publication that no longer exists) and adding a privileged write around the
publish authority. The re-arm instead makes the draft the way a teacher makes
one, through routes that already exist: AS THE FIXTURE TEACHER (native Bearer
session) it uploads a short pasted syllabus per draft it must replace (`POST
/api/bff/family/api/teacher/curriculum/documents`, `text/plain`, two units of
bulleted objectives and no standard codes), waits up to 180 s for the ordinary
parse jobs (one bounded window for the batch) to produce their `NEEDS_REVIEW`
drafts (`GET …/teacher/curriculum/documents` → `parseJob.resultVersionId`; a
`dead_letter`/failed parse fails the alias with the pipeline's reason), and
re-reads them. No version row, status or publication is ever written by the
controller; the flows still save, check and publish through the revision-bound
draft/save/validate/publish routes.

**Publishable** (postcondition `curriculum-version.publishable`, every verb,
every draft): the teacher reads the version (`GET …/teacher/curriculum/versions/:id`)
as an editable `NEEDS_REVIEW`/`APPROVED` draft, its objective 1-1 exists, its
text is not already the text the flows type (a draft a previous run saved that
text into would never turn dirty), it carries a source anchor, and its source
excerpt resolves (`GET …/objectives/:objectiveId/source` 200 — the web hand-off
flow opens it).

**Which version.** A pinned id in the controller's environment is checked
as-is: `<name>_<PLATFORM>`, or — in that platform's lane, after adoption — the
plain `<name>`. Otherwise the newest version in the teacher's own list with the
slot's title. The device jobs receive the ids ONLY from the adopted manifest
(ambient job env — the workflow declares no repository variable for them), so a
shard preflight (`--platform android|ios`) proves the very drafts its flows will
open, and judges only its own platform's.

- A MUTATING verb (`provision`, `converge`) holding `teacher.curriculum.version`
  reuses every publishable draft with **no write**, and prepares a fresh draft
  for each one that is not (`action: created`, or `reset` when a previous
  fixture version existed) — never for a ready one.
- A mutating verb WITHOUT that lease writes nothing and reports the drafts.
- `verify`, `preflight`, `reset`, `renew` and `cleanup` never upload: a
  published, edited, shared or missing draft fails the alias with the reason and
  the note that the verb does not re-arm it. The curriculum shard's preflight
  selects the alias (`preflightAliasesForFlows`) and blocks on it.

Run titles are namespace-scoped, so two runs never share a draft — which also
means every run's converge prepares a fresh set (up to six drafts).

**Pruning older drafts (D13).** After a re-arm, the same mutating verb holding
the lease ARCHIVES the teacher's older generated fixture drafts through the
teacher's own route (`POST …/teacher/curriculum/versions/:id/archive`, as the
fixture teacher): a version whose title is `E2E <any namespace> curriculum
<slot> <platform>`, whose status is `DRAFT`, `NEEDS_REVIEW` or `APPROVED`, that
this run did not resolve, and whose `createdAt` is at least 24 hours old
(`CURRICULUM_PRUNE_MIN_AGE_MS`: another run's lane may still adopt a younger
one, and a lane cannot re-arm). A row with no readable `createdAt`, any
`PUBLISHED` version (this prune never archives one; superseded publications go
through the unassigned-only archive below) and the teacher's non-fixture work
are never touched. An archive the
route refuses is reported on the alias detail; it never fails the re-armed
drafts. A converge that re-arms nothing prunes nothing.

**Deleting older documents (D13).** After the prune, the same re-arm deletes
the controller's own older uploads through the teacher's delete route
(`DELETE …/teacher/curriculum/documents/:id`, as the fixture teacher, family-svc
commit `7c0d1b9b8`). A document is the controller's when its file name is
`e2e-fixture-curriculum.txt` (`CURRICULUM_FIXTURE_FILENAME`) AND its parse
produced a version titled `E2E <any namespace> curriculum <slot> <platform>`;
that title names the flow and platform. Per flow and platform the newest
upload is kept, and an older one is deleted only when its draft is not one
this run resolved, is still an unpublished status, and was uploaded at least
24 hours ago (the same `CURRICULUM_PRUNE_MIN_AGE_MS`). A document whose upload
time or draft cannot be read, the teacher's own files and any published
version's document are never sent. At most `CURRICULUM_DOCUMENT_DELETE_LIMIT`
(20) are deleted per re-arm, oldest first; the rest wait for the next re-arm.
The documents list comes from the re-arm's last parse poll, so the cleanup
costs one versions read plus one request per delete. Answers:

| answer | what the controller does |
| --- | --- |
| 200 `deleted` | counted; `storedObjectRemoved: false` (the stored file was left behind) is logged and counted |
| 404 | already gone |
| 409 `document_has_published_version` / `document_in_use` | kept (evidence, or still referenced) |
| 409 `document_parse_in_progress`, 503 | left for the next re-arm |
| 500, anything else | reported, and the cleanup continues |

The tally is appended to the `curriculum.version_publishable` detail. A
cleanup with a failure, a deferral or a file left behind adds the WARNING
postcondition `curriculum-documents.cleaned` (status `warn`), which never fails
the arm: the drafts are armed either way.

**Archiving superseded publications (D13).** Owner decision D13 (accepted
recommended default, 2026-11-15): family-svc's versions list leaves out
`ARCHIVED` versions unless `status=ARCHIVED` is asked for, and after the draft
prune the same re-arm archives the published fixture versions it superseded:
a version titled `E2E <any namespace> curriculum <slot> <platform>`, status
`PUBLISHED`, not resolved by this run, with a `createdAt` at least 24 hours
old. Archiving a published version ends its assignments, and an assignment is
evidence, so the controller sends `{ "onlyIfUnassigned": true }`
(`archiveUnassignedVersion`) and family-svc refuses, changing nothing, any
version that was ever assigned (409 `version_has_assignments`). At most
`CURRICULUM_PUBLICATION_ARCHIVE_LIMIT` (20) per re-arm, oldest first.

| answer | what the controller does |
| --- | --- |
| 200 `archived` | counted |
| 409 `version_has_assignments` | kept as evidence, named on the alias detail, never retried as a failure |
| 404, 409 for a status the route no longer archives | already archived or gone |
| anything else | reported; the WARNING postcondition `curriculum-publications.archived` (status `warn`) |

The document cleanup reads the archived versions too (the default list no
longer has them) and never sends the document of a version that was once
published (`publishedAt` set), archived or not.

What still accumulates: an assigned published fixture version stays, with its
document, until someone ends its assignments.

## Verbs

| verb | what it does | exit-code scope |
| --- | --- | --- |
| `provision` | Converge everything convergeable, each write under its lease (see "Every write names its lease" in the lease model): verified login, with a parent register (409-tolerated) only when sign-in fails; learners **alpha + beta** created only when absent (canonical grade bands `g35`/`k2`, screened against the family-svc canonical feed); foreign-tenant family; learner PIN via the guardian PIN route; collaboration invite minted only when no unconsumed one is inside TTL; caregiver/therapist accounts, identity invite, quiz, homework, and lesson session via the **staging fixture routes** (needs `FIXTURE_AUTH_TOKEN`); caregiver-grant restriction; billing/resource reads. | any failed alias fails the run |
| `verify` | Read-only semantic health per the `verify:` blocks — **no mutations** (no registers, no creates, no fixture-route POSTs — those are converge WRITES, so the content fixture aliases report honestly that `verify` cannot converge them). Learner-PIN verification is a **config read** (`POST /api/auth/learner-profiles`, 409 `PIN_REQUIRED` = unset) — **never a sign-in attempt** (identity-svc's brute-force guard counts every attempt) and never a PIN write, for `learner.pin` and the `learner.baseline_handoff` learner alike. `notification.destination_rows` creates no row and fails explicitly; `learner.alpha.entry_check` is observed through the ordinary adaptive-domains read with no lease and no reset. `verify` takes no lease. A unit test arms a tripwire on every controller operation outside an allow-list of reads (every fixture route, every product-route write, the lease compare-and-set) and runs a full-contract `verify` against converged and drifted staging: it must record none. The allow-list also passes what is not fixture state: the session sign-ins `verify` cannot read without, and the run's own best-effort audit record (`POST /api/audit`). | any failed alias fails the run |
| `reset` | Re-arm mutated content state: re-converge the quiz via `/api/__test__/quiz-fixture` (clears submissions), replace the homework assignment (`replaceExisting: true`), re-seed the lesson session, and write the subject selection back to the **exact** canonical set. | content aliases only |
| `renew` | Re-lease per-suite tokens: the caregiver grant an EARLIER collaboration lease's acceptance produced is released first (bound through the accepted invitation's `grantId`; a grant that cannot be released fails the alias loudly and leaves the previous pending lease intact, because the next acceptance would answer `409 policy.denied_duplicate_grant`), then pending collaboration invitations are revoked and a **fresh** one is minted via the real parent product route; a fresh identity invite is minted via `/api/__test__/mint-invite` with `ttl = leases.inviteTtlMinutes`. Tokens are fingerprinted in the manifest and exported raw only via `--secrets-out`; the lease window is re-computed from now + `ttlMinutes`. | invite aliases only |
| `cleanup` | Mark the lease complete and remove per-run artifacts: pending invitations this controller created **and the caregiver grant this collaboration lease's acceptance produced** (revoked through the parent's own route; a grant that cannot be released is reported in the alias detail, not fatal — the next lease-offering verb retries it). **Never deletes the durable family accounts or learners.** | artifact-removal errors only |
| `preflight` | **Lane-local reconvergence, run immediately before a mutable device flow.** Acquires the EXCLUSIVE mutable-identity lease, re-arms the mutable state (subject selection) to the exact canonical set, re-asserts the exact E2E roster and grants, and **fails the job before Maestro starts** when the contract cannot be established. Creates nothing new: it repairs identities that already exist (readiness evidence, duplicates, extras) and reports honestly when one is missing. | roster + mutable aliases, and **every failed postcondition** |
| `converge` | Full convergence in ONE pass (mobile E2E delta, gap C — the non-PR CI lane's verb): `provision` semantics (create missing durable accounts/learners/PIN) **plus** `reset` semantics (quiz submissions cleared, homework `replaceExisting: true`, fresh lesson session, Pro subject deselected) **plus** fresh per-suite invite leases (both invite aliases rotate, like `renew`). Every selected alias is verified in the same pass; `renew` remains invitation-lease-only and is never a provisioning verb. | any failed selected alias fails the run |

## The exact canonical contract

`required-state.yaml`\'s `canonical:` block is the machine-readable contract:
the exact roster (aliases, names, grade bands, onboarding state, and the exact
`rosterCount`), the exact grant count and scopes, the entitlement, the exact
subject selection, the expected role memberships, and — just as importantly —
`allowedToVary`, the records the contract deliberately does not describe.

Convergence is an **equality over the E2E namespace**, not a subset check. A
learner is E2E-managed **iff its stored display name\'s last token is the
namespace marker** (`Alpha E2E`, `Ghost E2E`). Inside that namespace:

- a required alias must resolve **exactly once** — duplicates are repaired down
  to a deterministic survivor (smallest id, so every lane repairs in the same
  direction),
- an **unexpected** E2E-managed learner is removed; when the repair route is
  unavailable it is **reported and the verb fails** — it is never tolerated,
  which is exactly what the old subset check did wrong,
- a **duplicate ACCEPTED caregiver grant** is revoked down to the contract\'s
  `grantCount`.

Outside that namespace nothing is ever counted, repaired, or deleted. A real
family\'s learner sharing the fixture parent (`Mia`, `E2E Notes`,
`Sam e2e-kid` — none of which end in the marker) is reported as
`roster.nonE2ePreserved` and left alone. The removal path is guarded twice:
the controller refuses to hand a non-E2E learner to the capability at all, and
`family-svc POST /api/__test__/e2e-learner-remove` pins the marker server-side
(`E2E_LEARNER_NAME_MARKER`), re-derives the stored name, and answers **409
`not_in_e2e_namespace`** for anything else — a caller passing a different marker
gets **409 `marker_mismatch`** and deletes nothing.

Removal counts are **measured, not reported**: `extraRemoved` is the difference
between what the run found and what the final roster re-read still lists, so a
route answering "already absent" for a web-local ghost the web roster still
shows cannot be counted as a repair. Duplicate repair likewise prefers a
family-svc-canonical survivor, so a ghost can never outlive the real learner.

## Lease model

The `learner.alpha.entry_check` holder verifies a fresh offer through the
ordinary Cadence domain read: `available=true`, `sessionId=null`, and
`status=null` must all be explicit. Missing or malformed data is not an empty
session and fails preflight. After a fixture reset, the same read must confirm
these values; the reset response alone is never readiness evidence.

Who may evaluate it: the lane that holds the exclusive
`learner.alpha.entry_check` lease reads and, when a session is left over,
resets. `verify` performs the same read with no lease and never resets — a
consumed check is reported as drift (`entry-check.offerable` fails). Any other
verb that selects the alias without holding the lease fails it with
`blocked: learner.alpha.entry_check exclusive lease is required to evaluate or
re-arm this lane` and neither reads nor resets, so an unleased lane can never
judge (or disturb) a check another lane is consuming.

`notification.destination_rows` follows the same authority rule for its write:
fresh rows are created only by a mutating verb (`provision`, `converge`) that
holds the exclusive `parent.notifications.read-state` lease. A mutating verb
without it fails with `blocked: parent.notifications.read-state exclusive lease
is required to create notification rows`; every other verb fails with `fresh
notification rows require a converge WRITE` and creates nothing.

**Every write names its lease (O33).** `ALIAS_WRITE_LEASES` in the controller
core maps each alias that writes to the lease resource(s) that license it. A
lease-governed verb (`provision`, `converge`, `reset`, `preflight`) makes a
write for an alias only while none of its leases was refused AND it holds the
resource that write names exclusively; a write site naming a resource the
table does not list for its alias throws. So a converge whose leases are
refused writes nothing at all (no account register, PIN, content route,
invite, relationship or classroom), and a scoped run writes only what it
holds — including a lane preflight's learner-readiness repair, which now needs
`parent.roster` like every other roster write (the seeding converge, which
holds every resource, repairs readiness before the lanes start). The
baseline hand-off PIN is written only under
`learner.baseline_handoff.baseline`, never on the verb alone. Two writes stand
outside the table: the parent account's register, which now runs only when the
parent cannot sign in (an absent account has no tenant any lane could hold),
and `renew`, which takes no lease of its own (below). The tests prove a
refused converge and provision make zero writes against converged, drifted and
fresh staging, that every alias seen writing has a table entry (a new alias
with a write and none fails), and that a converge holding everything except an
alias's resources makes no write for that alias.

**Shard-local invite work (S8).** A shard's `renew` rotates the collaboration
invitation only while the store shows THIS lane (`--lane`, the same one its
preflight used) holding a live `invite.collaboration` record; otherwise it
fails the alias with `blocked: renew rotates the collaboration invitation only
while lane … holds the invite.collaboration lease` and revokes nothing. A
run with NO `--lane` never holds that lease: a manual `renew` from the
provision workflow and the seed converge's failure cleanup. Such a run rotates or revokes only while no OTHER owner holds a live
`invite.collaboration` record (an unheld pending invitation is no lane's, and
every consuming shard mints its own under its lease), and otherwise fails the
renew with `blocked: renew without a lane …` or leaves the invitations in
place on cleanup. A lane-bound `cleanup` revokes pending collaboration
invitations only when it finds its own live `invite.collaboration` record
before releasing, so another lane's pending invitation stays in place. The identity invitation `renew` mints is
addressed to a fresh derived address each time, so no lane can consume
another's; it needs no lease.

**A renew that holds the collaboration lease (round four).** A lane-bound
`renew --lease-resources invite.collaboration [--lease-wait-seconds N]`
acquires `invite.collaboration` exclusively, waiting up to N seconds for a
live holder (a mobile invitations shard, another web worker), rotates the
invitation under it and, like a preflight, keeps the lease after it returns
(manifest `cleanup.status` `pending`); the same lane's `cleanup
--lease-resources invite.collaboration` revokes what is left and releases it.
When the wait runs out it rotates nothing and fails with `lease-held: … held by
<owner>` and `blocked: renew could not take the invite.collaboration lease for
lane …`. renew may hold only that resource, only exclusively and only with a
`--lane`; anything else is refused before any API call. The web Playwright
invitation lease (`e2e/utils/invitation-lease.ts`) uses this for the
collaboration invitation, under a lane hashed from its namespace
(`web-inv-<16 hex>`), with a bounded wait (`E2E_INVITATION_LEASE_WAIT_SECONDS`,
default 180, at most 900) that it adds to the running test's timeout. It runs
the cleanup on every outcome, including a setup that failed after the lease
was taken.

Two distinct leases:

**The run lease** `{namespace, platform, lane, leaseOwner, createdAt,
expiresAt}` is recorded in the manifest. `namespace` defaults to
`<platform>-<GITHUB_RUN_ID>-<attempt>` (locally `<platform>-local-<user>`);
TTLs come from `required-state.yaml` `leases.ttlMinutes`. `createdAt` is stamped
when the verb starts, before any lease wait. In mobile-e2e the seed manifest
must stay valid until the LAST job adopts it at entry: the device lanes, behind
every shard lane. `apps/mobile/scripts/e2e-plan.mjs` (`manifestAdoptionChain`)
derives that worst case from the job caps and refuses to plan a run the TTL
cannot cover (P06 review: 403 min + 45 min queueing against a 300-minute
lease).

**Two lease disciplines.** `preflight` **holds** its lease across the device
flow that follows — that is the exclusivity the flow depends on, and the lane's
own cleanup step releases it. Every other converging verb (`provision`,
`reset`, `converge`) **cycles**: it holds the lease only while it writes and
releases it before returning. The shared seeding job finishes long before the
lane jobs start, so a lease left behind by it would refuse every lane preflight
until the TTL ran out — a green plane going red on nothing but timing.

**The exclusive mutable-identity lease** (`mutableLeases:` in
`required-state.yaml`, implemented in `scripts/ops/fixture-lease.mts`) is what
actually isolates a mutable flow. Job serialization prevented concurrent
*writes* but never reconverged state between consumers — an Android run that
saved a Pro subject handed that selection to iOS — and it does nothing at all
for parallel shards. A lane now takes exclusive ownership of the identity it is
about to mutate:

- **unique owner** — `${repo}/${runId}/${attempt}#${lane}`; shards, platforms,
  attempts and runs are all distinct lanes (`--lane android-shard2`),
- **atomic acquisition** — one compare-and-set against the exact version read
  (`INSERT ... ON CONFLICT DO NOTHING` / `UPDATE ... WHERE version = $n`), so
  of two racing lanes exactly one wins and the loser is told it lost,
- **expiry** — `mutableLeases.ttlMinutes`; a lane that dies never wedges staging,
- **stale recovery** — the next lane takes an expired lease over, recorded as
  `stale-takeover`, never a silent overwrite,
- **idempotent release** — releasing twice, or releasing a lease you never held,
  succeeds; another owner\'s live lease is left strictly alone,
- **no cross-tenant access** — a lease minted under another tenant is refused
  outright, expired or not.

The store is the shared authority every runner reaches:
`family-svc POST /api/__test__/fixture-lease` (table
`e2e_fixture_leases`, migration `0244`). `--lease-dir <path>` gives a local run
a real, `O_EXCL`-atomic store on a shared directory with no staging dependency.
A lane whose lease is **refused writes nothing** and fails before Maestro.

**Fixture families.** With `FIXTURE_FAMILY=<name>` in the environment the
controller keeps every lease under `<name>::<resource>` instead of the bare
resource name. A family is one parent account and everything converged under
it, in its own tenant; the store refuses a record minted under another tenant,
so two families must not meet on one key. The mobile lanes set it when lane
groups run on separate families (`ios`, `android-dev`, `ios-dev`;
`docs/mobile-app/28-fixture-lease-authority.md` §5.1). Unset, the keys are
the bare names, as before.

**Readers participate too (mobile E2E P06).** Exclusive leases alone only
serialized writers: nightly 35815707186's android shard 3 asserted English on
the canonical parent (deeplink-parent-curriculum-tab, 04:34:41–04:36:41) while
shard 2's `language-settings-restart-later` had saved Arabic to the same
account (04:34:23–04:37:06) — the reader leased nothing. A lane now holds
`--lease-shared-resources` for what its flows CONSUME (the journey groups'
`reads`):

- a writer (`--lease-resources`) of another lane records its exclusive
  intent first — no new reader is admitted — and waits (`reason: readers`)
  until every other lane's reader slot drains or expires;
- a reader is refused while another lane holds or awaits the exclusive record;
- a lane's own reader slot never blocks its own writer (read, then upgrade);
- all acquisitions run in ONE sorted order across both modes (no inversion
  deadlocks), and slots carry the same TTL / stale takeover / tenant rules.

**Mutation needs the lease.** A preflight writes only what it holds
exclusively: the locale (`parent.language-preferences`, or shared — a reader
may heal a dead writer's residue, since no writer can be active), the roster
(`parent.roster`: namespace repair and transient reaping), the subject
selection (`subjects:learner.alpha`) and the plan (`tenant.entitlements`).
`cleanup` of a lane that still holds the exclusive locale lease returns the
account canonical **before** releasing it (restore on release).

**Transient learners.** `canonical.namespace.transientLearners` names the
per-run learners the onboarding journeys add (`Ext<run>s<shard> E2E`): inside
the namespace, never counted against the exact roster, reaped by the
`parent.roster` holder, and bounded (`maxResident`) for every other lane
(`roster.transient-bounded`). `canonical.legacyDebris` separately declares
pre-namespace per-run names and retired marker-first canon names such as
`E2E Alpha`; only those explicitly declared legacy names are reaped by the
roster holder, while every other non-E2E learner remains preserved. If the
server refuses removal of an in-namespace transient and the remaining count
stays within the bound, the postcondition is reported as a non-blocking
warning until an authorized cleanup can remove it.

**Bounded therapist caseload** (P06 review). `canonical.therapistCaseload`
bounds the E2E therapist's client list (nightly 35815707186: 14 "E2E Alpha"
chips beside the canonical "Alpha E2E", linked by a pre-#182 converge and
never unlinked). The therapist.primary pass classifies the therapist's own
caseload read: a client of THIS parent other than learner.alpha whose name is
E2E-managed or exactly one of `retiredCanonNames` (each validated as the old
"E2E <Token>" spelling of a canonical row) is a STALE link. The `parent.roster`
holder on a converging verb (the seeding converge cycles every lease) revokes
the E2E therapist's membership on those learners through the parent's own
learner-team route (`DELETE /api/learners/:id/team/members/:memberId`: soft
REVOKED, history kept, no learner deleted), re-reads the caseload, and requires
none to remain; every other lane fails above `maxStaleResident`
(`therapist.caseload.bounded`). Clients on OTHER parents' learners are counted
and reported, never touched. Clients the web roster mirror lists under this
parent but family-svc does not (Mobile E2E #596: the parent-owner team read
answers 403) are tolerated test learners, kept as-is — trusted only when learner.alpha's team read succeeds in
the same pass, so a route-wide 403 still fails the bound.

## Manifest evidence

Beyond the per-alias entries, every manifest now carries:

| field | what it answers |
| --- | --- |
| `stateHashes.{before,canonical,after}` | `canonical` is derived from the contract alone; `before`/`after` hash the observed E2E-namespace projection. `after === canonical` **is** the convergence claim, and repeated convergence reproduces the same `after` (the idempotence proof). A run that read nothing cannot claim convergence — `state.converged` fails instead. |
| `roster` | `expectedCount` / `actualCount`, resolved aliases, `extraFound` + `extraRemoved`, `duplicatesRepaired`, and `nonE2ePreserved` (data deliberately untouched). |
| `grants` | expected vs actual ACCEPTED grant count, duplicates repaired, the withheld permission key. |
| `subjectSelection` | plan, the exact selected set, the target subject, whether it is **unselected**, and whether this run re-armed it. |
| `lease.lane` / `lease.leaseOwner` / `lease.mutable[]` | which lane holds which mutable resource, how it was acquired, and when it expires. |
| `postconditions[]` | every named assertion with pass/fail detail. A failed postcondition **blocks** any verb that converges anything. |

Aliases are sanitized labels throughout — `assertValidManifest` rejects a lane,
lease owner, roster name or subject label that looks like an address or an
opaque credential, on top of the existing secret self-scan.

## Production rejection (fail closed, no bypass)

Before any network call, the controller parses
`rejectedEnvironments` from `required-state.yaml` and refuses (exit **3**)
when:

- the `--base` host **equals** a rejected host, or is a subdomain of a rejected
  fully-qualified production host (`app.` / `api.` / `www.aivolearning.com`;
  the apex rejects exact matches so `staging.aivolearning.com` stays legal), or
- the namespace matches any `namespacePatterns` entry (`^aivo-prod`, `^prod`,
  `production`).

This check lives **inside** `runController` in
`staging-fixture-controller-core.mts`, ahead of every API call. There is
deliberately **no flag** that skips it, and a `required-state.yaml` missing the
rejection rules also refuses to run. The unit tests pin both axes.

## What converges via real APIs today

Through the product's own public staging surface (web BFF), same as the
existing provisioner — plus the staging fixture routes (next section):

| alias | converge / verify APIs |
| --- | --- |
| `parent.primary` | `POST /api/auth/register` (409 tolerated) → `POST /api/auth/login`; verify `POST /api/auth/token` (native) + `GET /api/bff/identity/api/users/me` + roster lists alpha+beta |
| `learner.alpha`, `learner.beta` | `GET/POST /api/parent/learners` + canonical screen via `GET /api/bff/family/api/family/activity-feed/:userId` (web-local ghost rows are never trusted). DOB: the create route carries no DOB, so the manifest records **explicit unknown-age semantics** (legal per the contract — never age 0 as data). Profile completion converges through the web `learner-readiness` fixture route (final delta gap A) and is then **re-verified through the ordinary roster read** — never a hardcoded boolean. |
| `learner.setup_incomplete` | Same create chain — a THIRD canonical learner ("Setup E2E") that DELIBERATELY stays pre-Setup for setup/baseline-resume journeys; drift toward completeness is repaired by REMOVING the evidence rows (`learner-readiness` direction `setup_needed`), never by overriding a status field. Never doubles as a ready learner. |
| `learner.foreign` | Same chain as the derived foreign family (`+e2e-foreign`), tenant distinctness asserted |
| `learner.pin` | Converge `POST /api/parent/learners/:id/pin` (trusted guardian transaction); verify `POST /api/auth/learner-profiles` config read — **never** a PIN sign-in |
| `invite.collaboration_existing_account` | `POST /api/bff/family/api/access/learner/:id/invite/caregiver` — the REAL parent product route, in the required `family` capability group (raw token is returned only at creation; the manifest gets a `sha256:<12>` fingerprint and `--secrets-out` gets the raw value); list/revoke via `/api/access/.../invitations`. **Lease hygiene:** on provision / renew / converge (before the lease is offered) and on cleanup (release), every ACCEPTED E2E invitation addressed to the configured collaboration address is bound to the grant it recorded (`grantId`) and that grant is revoked through the parent's own `POST /api/access/grants/:id/revoke` if still active (PENDING/ACCEPTED/SUSPENDED — the index's own active set) — family-svc allows one active caregiver grant per holder and learner, so a grant left by an earlier lease would turn the next acceptance into `409 policy.denied_duplicate_grant`. The binding is by invitation → `grantId` for that address only: a grant another address's invitation produced is never selected, addresses are compared trimmed + lowercased (family-svc's stored form), the alias refuses to run when `E2E_STAGING_COLLAB_EMAIL` aliases another fixture identity, and read-only verbs never revoke. Rotation and hygiene are lane-exclusive by scheduling (they do not acquire `invite.collaboration`): a web run must not overlap a mobile invitations shard. |
| `caregiver.primary` (grant half) | the REAL product invitation chain (final delta gap B): `POST /api/bff/family/api/access/learner/:id/invite/caregiver` AS THE PARENT → `POST /api/bff/family/api/access/invitations/:id/accept` AS THE CAREGIVER (native token session) → ACCEPTED `learner_access_grants` row with the catalogue default permissions; re-verified via the grants read. Never a direct grant insert. **Holder-bound on every verb:** the grant is selected by the caregiver account's own id (from `seed-account` on provision/converge, from the caregiver's native token session on verify/preflight/reset/renew/cleanup), falling back to the `grantId` of the ACCEPTED invitation(s) addressed to the caregiver address when the grants wire carries no holder id — never "whichever ACCEPTED caregiver grant sorts first". A coexisting caregiver grant held by the collaboration recipient is therefore neither claimed, revoked as a duplicate, nor restricted; an unresolvable holder fails the alias, `caregiver.restricted` and `grants.exact` closed instead of acting on another holder's grant. |
| `therapist.primary` (caseload half) | the REAL parent learner-team route `POST /api/bff/family/api/learners/:id/team/therapists/invite` (auto-accepts for the seeded account; SEAT-GATED by learner.alpha's plan — the Pro entitlement converges FIRST); verified through the therapist's own ordinary caseload read `GET /api/bff/family/api/family/therapist/caseload`. |
| `caregiver.restricted` (policy half) | `PATCH /api/bff/family/api/access/grants/:id/permissions` + grants read. The section label (e.g. `Reports`) maps to its catalogue permission key `caregiver.<section>.view` — the PATCH removes exactly that key and the re-read must show it absent while `caregiver.dashboard.view` survives (grant status vocabulary is `ACCEPTED`, never "ACTIVE"). |
| `teacher.primary` | `POST /api/auth/register` role `TEACHER` + native token verify |
| `curriculum.version_publishable` | AS THE TEACHER: `GET /api/bff/family/api/teacher/curriculum/versions` (+ `/:id`, `/:id/objectives/:objectiveId/source`) to judge each flow's draft; re-arm (mutating verb + `teacher.curriculum.version` lease only) through `POST …/teacher/curriculum/documents` (pasted text) and the ordinary parse job (`GET …/teacher/curriculum/documents`). Publishes `MAESTRO_CURRICULUM_{DIRTY,PUBLISH,HANDOFF}_VERSION_ID_{ANDROID,IOS}` (one draft per flow and platform). See "A publishable curriculum draft per flow". |
| `resource.article` | `GET /api/parent/resources` slug resolution (content is code-shipped; read-only contract) |
| `billing.catalog` | `GET /api/bff/billing/api/billing/plans` — asserts plan **ids** `free/pro/premium` (never copy) |
| `billing.pro_upgrade_subject` | the ordinary subjects surface the app uses: `GET/PUT /api/bff/billing/api/billing/learners/:id/subjects` (billing-svc), web-local fallback only when the BFF hop is unavailable. Wire shape is `{planId, eligibleSubjects: [{id,name}], selectedSubjects: [{id,name}]}`; `MAESTRO_PRO_SUBJECT` matches by display NAME or id, deselects by id, and resolves to the display name the flow taps. When `planId !== "pro"`, converge establishes the non-chargeable entitlement via the two `pro-entitlement` fixture routes and RE-READS this ordinary API. |
| `care-team.beta.teacher-seat` | Converges a non-chargeable Premium assignment in both fixture stores under the entitlement lease, because Pro has no teacher seat. Under the care-team lease, revokes only the configured fixture teacher and verifies a free seat through the ordinary entitlement read. |
| `lesson_tutor.content_qualified` | the two reads the Tutors card makes before it enables start: the family learner detail (`GET /api/bff/family/api/family/learners/:id/detail` → `gradeBand`, the label the app sends) and tutor-svc's D02 effective availability (`GET /api/bff/tutor/api/tutors/:key/availability?learnerId=&gradeBand=`) for `canonical.lessonTutor.slug`. `available` / `starter_floor_only` verify; anything else fails postcondition `lesson-tutor.content-qualified` with the content gap named (seed registry + CMS packs). Read-only — content is a property of the release, never of the fixture account. Publishes `MAESTRO_LESSON_TUTOR_SLUG` only when verified. |

## The `fixtures` capability group (staging fixture routes)

Nine aliases converge through the staging-only fixture routes — per-service
`/api/__test__/*` surfaces reached through the BFF
(`{base}/api/bff/{identity|family|tutor|learning}/api/__test__/...`) plus the
web app's own direct routes (`{base}/api/__test__/...` — the web app IS the
BFF), each gated by the surface's test-mode flag + an anti-production hard
refusal (`NODE_ENV !== "production"` for the services; `AIVO_DEPLOY_ENV !==
"production"` for the web surface, whose Dockerfile pins NODE_ENV) + the
shared-secret header `x-fixture-auth: $FIXTURE_AUTH_TOKEN` (wrong/missing
header or test mode off ⇒ 404, indistinguishable from a route that does not
exist):

| alias | fixture route (all POST, all via the BFF) | contract |
| --- | --- | --- |
| `invite.identity_new_account` | identity-svc `/api/__test__/mint-invite` `{email, ttlMinutes}` | 201 `{token, publicRef?, expiresAt, kind:"identity"}` — token TTL = `leases.inviteTtlMinutes`; verified via the REAL preview `GET /api/auth/invite/:token` (through the BFF proxy — the web origin serves no such route itself) |
| `notification.destination_rows` | comms-svc `/api/__test__/in-app-notification` `{parentId, learnerId?, title, body, link?}` — one linked row (deep link to `session.completed_alpha`) + one legacy row (no link) per MUTATING run (`provision`, `converge`) that holds the exclusive `parent.notifications.read-state` lease — `verify`, `preflight`, `reset`, `renew` and `cleanup` never call the route; on the MUTATING verbs (`provision`, `converge`) the parent's ordinary inbox (`GET /api/comms/in-app-notifications` via the BFF) is measured and topped up ONCE to 12 informational rows (`E2E <namespace> filler N`, no link) | 200/201 `{id}` per row; the manifest resolves `sessionId` (linked row id) + `legacyId`. **Depth contract:** the web notification-destinations journey needs a real ≥200px departure scroll, so a fresh inbox is filled to the minimum once; a mature inbox adds only the two fresh rows. Scope is the PARENT's inbox (shared across lanes acting as the same parent), bounded by the minimum — never unbounded. An unmeasurable inbox (relayed 5xx) is reported in the detail and the two rows still count. |
| `caregiver.primary` | identity-svc `/api/__test__/seed-account` `{email, password, role:"CAREGIVER", name?}` | 200/201 `{userId, created}`; 409 on role mismatch; verified via native token sign-in |
| `therapist.primary` | identity-svc `/api/__test__/seed-account` (role `THERAPIST`) | same |
| `quiz.assigned_unsubmitted` | family-svc `/api/__test__/quiz-fixture` `{teacherEmail, learnerId}` | 200 `{quizId, linked, published, questionCount, submissionsCleared, availableToLearner, unavailableReason?}` — published+teacher-linked, submissions cleared. `availableToLearner` is family-svc's own list/take condition for this learner and quiz, read back after the converge. The accepted link is the authorization whatever tenant the teacher's account is in (owner decision 2026-11-15), so the staging shape (the fixture teacher registered themself and is in another tenant than the learner) reports `true` and the alias verifies. `false` (`unavailableReason: "not_available_to_learner"`; a family-svc build from before that decision reports `"quiz_in_another_tenant"` for the staging shape) means the learner's quiz list does not show the quiz and the take answers 404, and **fails the alias**; a build that does not report it verifies as before |
| `homework.ready` | tutor-svc `/api/__test__/homework-assignment` `{learnerId, replaceExisting?}` | 201 `{assignmentId, status:"READY", problemCount}` (`reset` sends `replaceExisting: true`) |
| `lesson_run.beta_not_started` | learning-svc `/api/__test__/lesson-session` `{learnerId, tenantId}` | 201 `{sessionId, status:"CONTENT_READY"}` for `learner.beta` — `tenantId` travels explicitly because a freshly created learner has no prior session for the route to infer one from (422 otherwise) |
| `brain.approved` | learning-svc `/api/__test__/brain-state` `{learnerId, tenantId?}` AND the web app's own `/api/__test__/brain-state` `{learnerId}` (web-LOCAL `brain_states`), for every resolved ready learner (alpha required; beta when selected) | 200 reused / 201 appended in BOTH stores — APPROVED `brain_states` rows for the two lesson-shell `missing_brain` gates: learning-svc's (mobile run 237) and the web `/api/lesson-shell/prepare` the browser Focus journeys use (Deploy — Staging #926: a backend brain with no web-local one answered a non-ready state and no sessionId) |
| `baseline.completed` | learning-svc `/api/__test__/baseline-profile` `{learnerId, tenantId?}` for alpha AND beta | 200 reused / 201 created — minimal canonical `learner_profiles` row (lesson-shell `baseline_required` gate, mobile run 33412259339; the web `learner-readiness` evidence only feeds the web mirror's fallback store) |
| `learner.alpha`/`beta`/`setup_incomplete` (readiness) | web `/api/__test__/learner-readiness` `{learnerId, direction: "ready"\|"setup_needed"}` | 200 `{status, assessed, baselined}` — status RE-DERIVED via `resolveSetupState` after the transactional evidence write/removal; the controller additionally re-reads the ordinary roster |
| `billing.pro_upgrade_subject` (entitlement) | family-svc `/api/__test__/pro-entitlement` `{learnerId, planId?}` (canonical) + web `/api/__test__/pro-entitlement` (web-local twin) | 200 `{planId, status}` — a live, non-chargeable consumer plan assignment; verified through the ordinary subjects read |
| `learner.alpha.entry_check` | learning-svc `/api/__test__/entry-check-reset` `{learnerId, domain, tenantId?}` | 200 `{deletedSessions}` — deletes every `entry_check_sessions` row for (tenantId, learnerId, domain) with its attempts and evidence in one transaction, so a completed or abandoned check can never hide the offer for the next lane; idempotent (0 on repeat) |

These routes are converge **writes** with no read companion, so `provision`
and `reset` call them; `verify` stays read-only and reports honestly that it
cannot converge content fixtures. Converging `caregiver.primary` also unblocks
the chained `caregiver.restricted`.

## Honest failure classes when the fixture path is dark

When the fixture path is unavailable the six aliases above fail with a
machine-readable class (never `not-selected`, never silently ok), and they fail
the verbs scoped to them:

| class (detail prefix) | meaning | fix |
| --- | --- | --- |
| `fixture-auth: FIXTURE_AUTH_TOKEN not provided — staging fixture routes stay dark without it (scripts/ops/staging-fixture-controller.md)` | the run has no `FIXTURE_AUTH_TOKEN`, so the `fixtures` capability group was never wired | provide the `FIXTURE_AUTH_TOKEN` secret to the workflow/job |
| `staging-test-mode: <svc> is not exposing /api/__test__ fixture routes — enable <FLAG>=1 and FIXTURE_AUTH_TOKEN in <location>` | the token was sent but the surface answered **404** — its test-mode flag is off (or the shared secret does not match). The location is `infra/helm/aivo-service/values-staging.yaml` for the four services and `infra/k8s/web/overlays/staging` (aivo-web-flags) for the web surface | enable the flags in the named location (next section) |

Source of truth: `FIXTURE_AUTH_MISSING_DETAIL` / `stagingTestModeDetail()` in
`staging-fixture-controller-core.mts` (asserted verbatim by the unit tests).

Setup completion is no longer on the honest-failure list (final delta gap A):
the web `learner-readiness` fixture route transactionally establishes the
genuine evidence rows for the READY-state learners, and the baseline-resume
concern is answered structurally — `learner.setup_incomplete` is a SEPARATE
canonical learner that deliberately stays pre-Setup, so setup/resume journeys
never share a learner with the quiz/homework/deeplink flows.

## Enabling the routes in staging

The fixture routes ship dark. To light them up, set the per-service test-mode
flags **and** the shared secret in
`infra/helm/aivo-service/values-staging.yaml` (staging values only — the
routes additionally refuse to register when `NODE_ENV === "production"`):

- `IDENTITY_TEST_MODE: "1"` (identity-svc — mint-invite, seed-account)
- `FAMILY_TEST_MODE: "1"` (family-svc — quiz-fixture)
- `TUTOR_TEST_MODE: "1"` (tutor-svc — homework-assignment)
- `LEARNING_TEST_MODE: "1"` (learning-svc — lesson-session)
- `FIXTURE_AUTH_TOKEN: <shared secret>` on each of those services, matching
  the CI secret of the same name

Every controller call sends `x-fixture-auth: $FIXTURE_AUTH_TOKEN`; a service
missing its flag or secret answers 404 and the controller reports the exact
`staging-test-mode:` detail naming the flag to fix.

## Security posture — the safe-architecture ladder

1. **Staging-only fixture-control API (now live for six aliases).**
   Service-side, header-authenticated (`x-fixture-auth`), staging-gated
   (`*_TEST_MODE=1` + `NODE_ENV !== "production"`) converge routes — the
   `fixtures` capability group above maps 1:1 onto them; the deps builder in
   `staging-fixture-controller.mts` (`buildFixturesApi`) is the only live
   wiring, and the convergence logic, manifest and unit tests are
   transport-agnostic.
2. **This CLI (everything else).** A trusted operations CLI driving the same
   public staging HTTP APIs the product uses — every other mutation stays on
   the product's own audited, scoped write paths. Where no API exists it fails
   honestly (see above), never stubs.
3. **Direct DB access from CI (rejected).** **Never happens in this CLI**: no
   DB connection, no `STAGING_DATABASE_URL`, no kubeconfig, no relay pod.
   (The separate `import-bank` workflow job keeps its tunnel for the frozen
   assessment bank — content import, not fixture mutation.)

Secret hygiene: manifests carry `sha256:<12 hex>` fingerprints only; a
self-check scans the serialized manifest for every secret env value **and
every token leased this run** and refuses to write on a hit (including
adversarial API responses that echo a secret back). Leased raw tokens exist
outside process memory only in the `--secrets-out` file (mode 600) — never on
stdout/stderr, never in the audit log. Audit: every invocation appends a JSONL
line (timestamp, verb, namespace, aliases touched, outcome) to `--audit-log`
(default `$GITHUB_WORKSPACE/journey-fixture-audit.jsonl`) and best-effort
POSTs to the session-scoped web `/api/audit` ingestion route; there is no
unauthenticated staging audit API, so the local log + the workflow step
summary is the audit record when that POST is refused.

## Tests

`scripts/__tests__/staging-fixture-controller.test.mjs` (node:test, no
network — the HTTP layer is injected): idempotent re-provision creates no
duplicates; missing `learner.beta` is repaired exactly once; a consumed
collaboration invite is rotated on `renew`; the fixtures capability converges
all six routed aliases with the exact contract bodies (and `reset` re-arms
quiz/homework); ops-absent yields the exact `fixture-auth:` class and a dark
route the exact `staging-test-mode:` class; `--only` excludes unselected
aliases without mutations (unknown alias exits 2 with the valid list);
`--secrets-out` writes the env file with mode 600 while the manifest stays
token-free; `buildFixturesApi` hits the exact BFF routes with the
`x-fixture-auth` header (injected fetch); both production-rejection axes;
manifest validity + planted-secret scan; structural round-trip against
`journey-fixture.schema.json`. Runs under `pnpm release:gate:meta`.

## Rate limits, retries and the request budget (Mobile E2E #588/#595)

Every request goes through `scripts/ops/http-retry-policy.mts`:

- **429** is waited out for as long as the server asks: `Retry-After` in
  delta-seconds or HTTP-date form is a minimum, never clamped. Without a usable
  value the backoff is 5, 10, 20, 30, 30 s (plus up to 25 % jitter), which
  outlasts family-svc's one-minute window on its own. Defaults: 6 attempts and
  a 180 s elapsed budget per request, 30 s per attempt. A wait is taken only if
  a full 30 s attempt still fits after it (an attempt's timeout is never
  shortened); otherwise the request fails at once with
  `rate-limit-budget-exhausted`.
- **Replay safety** (`WRITE_REPLAY` / `FIXTURE_ROUTE_REPLAY` in the controller):
  - `read` / `idempotent` (safe even overlapping an earlier attempt: the lease
    compare-and-set, set-to-value writes, sign-ins) replay a 429, a timeout and
    a network error;
  - `sequential-idempotent` (check-then-insert converge routes, register, grant
    revoke, the learner-team invite) replay a 429, never a timeout: the first
    attempt may still be inserting;
  - `pre-handler-429` (routes that create a row per call) replay a 429 only when
    it carries @fastify/rate-limit's own signature (`x-ratelimit-remaining: 0`
    plus its error body; family-svc's 429 response schema is
    `rateLimitedResponse` so the body survives serialization);
  - anything else fails with `rate-limited-write-not-replayed`, and no write is
    ever replayed after a 5xx.
- **Cancellation:** the first SIGINT/SIGTERM aborts in-flight requests,
  rate-limit waits and any lease WAIT, and stops further acquisition; leases
  already held are still given back (lease traffic is not cancelled; bounded by
  the same policy). A second signal exits at once (130/143). A forced runner
  kill is never assumed to have cleaned up: the next run's stale takeover
  does, after expiry. If cleanup cannot read the locale lease, it WITHHOLDS
  that release (the account was not verified canonical) and fails
  `lease.released`.
- **Diagnostics:** one `[http-retry]` line per replay, with the endpoint
  template (ids, emails and tokens replaced by `:id`), alias, status, attempt,
  wait, elapsed, the parsed Retry-After and the random `x-request-id` the
  controller sent (family-svc echoes and logs it). The run ends with a
  `requests:` summary per endpoint template, which is also written to the audit
  line as `requests`.
- **Budget:** the lease manager reads a resource's 12 reader slots with one
  `read-many` call (family-svc fixture-lease route) instead of 12 reads, so
  acquiring and releasing the 8 converge resources costs 40 requests instead of
  128. A deployment without `read-many` answers 422, and the store falls back to
  single reads.

The web BFF relays `Retry-After`, `x-ratelimit-*`, `ratelimit-*` and
`x-request-id` on 429 and 503 only. family-svc's global limiter counts the
**verified principal** (`services/family-svc/src/lib/rate-limit.ts`): users
behind one web pod no longer share one 120/min bucket. Unauthenticated or
unverifiable requests are still counted per socket address.

## Readiness vs. component convergence (manifest schema v3)

`stateHashes.converged` only says the OBSERVED components equal the canonical
projection. `readiness` is the whole verdict: `ready` exactly when every alias
the verb was required to verify is `verified` and no blocking postcondition
failed. That is the same decision as the exit code. `adopt-fixture-manifest.mts`
refuses any manifest that is not `ready`. `roles.exact` never calls a selected
alias that FAILED "not exercised": it fails when that alias is in the verb's
blocking scope, and names it as failed (non-blocking) otherwise. A lease-store
error during acquisition or cleanup is recorded (`store-error: …`) instead of
aborting the run without a manifest.
