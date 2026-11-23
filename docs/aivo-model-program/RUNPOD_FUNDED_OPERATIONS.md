# Funded RunPod operations — recoverable, supervised, fully accounted (P09)

Release review 2026-09-23, finding **F7** (prompt **P09**). Source pin of the
review: `125545ab2036017d4d0741a12b815b3be4b47211`.

## 1. What was wrong (reproduced before any fix)

The review's three exact-method synthetic probes were first committed as
strict xfails (`ml/tests/test_runpod_funded_operations.py`, commit
`test(runpod): reproduce the three F7 paid-operation probes …`) and fail on
the pinned source:

| Probe | Observed on `125545ab` | Root cause |
| --- | --- | --- |
| (a) HTTP 503 answering `POST /pods` | the transport sent a **second** create POST | `restv2_schema.json` retried every 429/5xx "for every method (the provider answered, so nothing was half-applied)" — false for a create: a gateway 503 can follow an accepted create, and the provider documents no idempotency for `POST /pods` |
| (b) compensation where stop **and** delete fail | the reservation was **released** while the Pod kept running | `lifecycle.create` called `_release()` after `_compensate()` regardless of its outcome |
| (c) created Pod reporting no price and no volume | `issues == []` → **ok** | `_post_create_verify` only flagged OBSERVED mismatches; unknown was compliant |

Plus the admission gap: `watchdog start` wrote `lease.json` and exited, and
`lifecycle.create` accepted that file as proof a controller would stop the
Pod. `client.normalize_pod_record` dropped `createdAt` / `startedAt`, so the
watchdog anchored runtime on its own state file — losing that file (or
recreating the lease) restarted the Pod's maximum runtime.

Other paid-create paths had the same gaps: `scripts/replace_training_pod.py
--execute` (REST v1, no ledger, an in-process "watchdog", missing GPU/DC
treated as compliant) and `provision.mjs apply` (admitted by an environment
marker). The orchestration's `cleanup` step released every `reserved`
reservation **before** terminating Pods.

A review of the first implementation then found five more ways to leave
spend unenforced or unaccounted; each was reproduced with a probe and is now
covered by a test that fails on the earlier code:

| Finding | What happened | Fix |
| --- | --- | --- |
| Owner fail-open on an unreadable Pod | with `GET /pods/{id}` failing, the owner's pass returned `observe-failed` before any breach: a training Pod ran 5 h past its fixed deadline and over its spend cap, an operator shutdown was never sent, and no alert was raised; `shutdown_step` (and so `terminate`) sent no stop/delete when its pre-read failed | invariant 12 |
| Operator gate trusted a dead owner's file | after a `kill -9` (no `stoppedAt`) `supervisor alerts` printed the last `0 unresolved` — and `ok` with no `alerts.json` at all — while a funded Pod ran unsupervised | invariant 11 |
| A slow create call lost its claim | the claim was heartbeated only between steps; a paged list-before-POST plus the POST outlasts the 300 s TTL, so the owner took the live executor for dead, anchored the window at the pre-lookup mark, "verified" absence and released the budget while the POST was in flight; a late response could also rewind the owner's `shutdown-pending` | invariants 2 and 5 |
| Orchestration adopted by name | a resumed `provision` side effect committed ANY same-named, non-terminated Pod — including a quarantined wrong-DC Pod still being stopped — as the training Pod and trained on it | invariant 13 |
| Untested absence guards | weakening `minEmptyReads` to one read, or carrying an earlier send's empty streak over, survived the suite | §6 |

A third review round found two more, each reproduced by the reviewer's
probe before the fix:

| Finding | What happened | Fix |
| --- | --- | --- |
| A hung executor held its Pod forever | the keeper thread renews the executor's claim for as long as the PROCESS lives, and the owner returned `executor-owns` for every live executor — so an executor hung inside a post-create read kept a `created-unverified` Pod RUNNING 6 h past its fixed deadline; the gate raised `deadline-passed` / `spend-cap-reached` only for `running`, so `supervisor alerts` exited 0 | invariants 2 and 14 |
| Unreadable records were skipped | `OperationStore.all()` silently dropped a record it could not parse; the tick, the orphan scan and the gate all used it, so a torn record's Pod ran 30 h against a 24 h deadline with `supervisor alerts` at 0 — and `durable_write_json` ignored the byte count `os.write` returned, so a short write could produce exactly such a record | invariant 15 |

The review rounds also left minor findings that stayed open through the
merge; the release-hardening pass (h5) closed each one with a test that
fails on the merged sources (or, for a guard that already existed, kills the
reviewer's surviving mutant):

| Finding | What happened | Fix |
| --- | --- | --- |
| Unmanaged Pods were silent | a running, same-named Pod that no operation accounts for and that carries no tag of this store (the REST v1 plane echoes none) was written only to `unmanaged.json`: `supervisor alerts` exited 0 and its spend was outside the ledger | invariant 10 |
| `sync --execute` was not cancellable | only `deploy.py create` turned SIGTERM / Ctrl-C into a recorded cancellation; `sync --execute` reaches the same executor but died on SIGTERM with nothing recorded (the owner waited out the executor TTL) and turned Ctrl-C into a traceback; the inline rehearsal owner was stopped only on the `create` path | invariant 16 |
| A crash inside `record_intent` | the intent is written, reserved, then its reservation id recorded; a crash between the last two left a held reservation the record did not name — the resumed dispatch was refused (`budget-reservation-missing`) and told "its reservation released" while it was still held | invariant 1 |
| The ack did not cover the POSTed body | the training-replacement lane acknowledged a 5-field spec while its client POSTed its own payload (env, ports, disks, mount path, registry credential outside the ack); nothing checked that any executor POSTs the acknowledged spec | invariant 3 |
| Drill S2 did not lose a response | `RunPodRestV2Client(timeout=0.5)` cut every price, storage, lookup and reconcile read too: the run could end `blocked_real_env` or mark a never-sent POST ambiguous | §7 |
| `supervisor status` said "ok" over unresolved alerts | it embedded the re-evaluated alerts but always exited 0 with outcome `ok` | invariant 11 |
| Untested guards | the price-drift, worker-exited, missing, idle and orphan-stop-retry breaches, the single-404 rule, the evidence-volume re-read, the late-response orphan, the acknowledged-intent unsupervised alert, the orphan stop verification and the resume's configuration check could each be removed with the suites green | §6 |
| Stale operator text | `DUAL_MODEL_ROUTING_RUNBOOK.md` still told operators to run `provision.mjs apply` (retired, always refuses); `restv2.py` claimed a timed-out convergent write is retried inside the call (it is not; the owner re-sends it next pass) | runbook, `restv2.py` docstring |
| The S2 injector called a POST that left "no POST" | it set `posted` only when the create POST was answered with success: a POST the provider received and answered 503 / 4xx, or whose answer timed out naturally, was reported "NOT-EXERCISED: no create POST left … retry with a fresh idempotency key" while a paid Pod existed; a 2xx without a Pod record was reported EXERCISED (exit 0) though nothing was injected; a second run adopting the still-running operation also said "retry" | §7 |
| The S2 judge passed a false absence | an injected loss passed (exit 0, "reconciled by name + tag … never a second POST") on the first attempt's outcome / cause, the POST count and ok / hold alone: a Pod unlisted just past the visibility window got a FALSE `absent-verified`, the executor re-armed a second create that only the transport's list-before-POST lookup happened to serve, and ended ok / created — the very failure S2 measures, one read of listing lag from two paid Pods; and a `hold` passed before anyone had reconciled anything | §7 |

## 2. Invariants the code now enforces

1. **Intent before mutation.** Before any provider write, a durable operation
   record (`<state-dir>/operations/<op-id>.json`, fsync + atomic rename,
   cross-process `fcntl` lock) holds the deterministic identity (template
   name + `AIVO_IDEMPOTENCY_KEY` tag), config/spec digests, limits, a FIXED
   `shutdownDeadline`, and a ledger reservation bound to the operation id.
   One open operation per idempotency key; a concurrent or restarted caller
   resumes it (`operation-in-progress` / adopted) and sends nothing. The
   reservation is keyed by the operation id (idempotent in the ledger): a
   caller that died between writing the intent and recording its
   reservation leaves an intent the next caller re-binds to THAT
   reservation (reserving it if the crash came first), the owner binds at
   acknowledgment, and a close releases — never a second reservation, never
   one left held. Results read the ledger back before saying a reservation
   was released.
2. **One accountable executor.** The executor claims the operation
   (compare-and-set, TTL 300 s) and a daemon keeper thread renews the claim
   every 30 s for as long as the executor PROCESS lives — including while a
   provider call blocks. An attempt still `sending` and younger than
   `createCallMaxSeconds` (420 s: the transport's bounded lookup + the single
   POST, see 5) also counts as live, so nobody else reconciles a POST that
   may still be in flight even if the keeper cannot beat. A dead executor's
   claim goes stale and the supervisor owns the reconciliation; a send it
   never resolved is recorded `ambiguous` (`executor-lost-during-send`) at
   the END of its bounded call. A response that arrives after the owner
   moved the operation on is recorded (`lateResponse`,
   `abandonedResolution`) and never rewinds its state. A live claim is not
   unconditional ownership: see 14.
3. **Supervisor acknowledgment before the POST.** A RESIDENT supervisor —
   separate process (the executor refuses an ack from its own host+pid on the
   real lane), never on a Pod — registers with a fencing `generation`,
   heartbeats (TTL 120 s) and acknowledges the exact operation (ack digest
   over id, digests, limits, reservation, deadline). A lease file, a one-shot
   tick owner or a stale heartbeat never admits a create. The executor sends
   only the spec whose digest the ack covers (`spec-digest-mismatch` refuses
   anything else before a byte leaves); the training-replacement lane
   records its COMPLETE request body in that spec (`createBody`) and its
   client POSTs exactly that body, and only when it is the reviewed payload.
4. **No blind write retry.** `POST /pods` is `writeSafety: not-idempotent` in
   the pinned contract and is sent exactly once per attempt. 408/429/5xx, a
   2xx without a Pod record, and a timeout/reset are **potentially applied**
   (`RunPodCreateAmbiguous` / `RunPodResponseLost`). Only a request that
   provably never left (`RunPodNotSent`: no key, connection refused, DNS)
   proves nothing exists. Stop/start/terminate/delete are `convergent` and may
   be retried.
5. **Reconcile before anything else, over the visibility window.** After an
   ambiguous outcome the Pod list is read for the intent's name, matched on
   the tag. Found → adopted. `absent-verified` needs `minEmptyReads` (3)
   CONSECUTIVE successful empty reads, each taken at or after the send's
   RESOLUTION (the instant its call returned — never the pre-lookup mark),
   with the last at or after resolution + `visibilityWindowSeconds` (180 s);
   a failed read breaks the streak, a new send starts a new streak, and an
   unresolved send can be found but never proven absent. Only then may a
   bounded re-attempt happen (`maxCreateAttempts` 2) or the reservation be
   released. The supervisor never re-sends a create. The REST v2 create's
   list-before-POST is bounded by `lookupBudgetSeconds` (180 s, checked before
   every page and retry and again before the POST; past it nothing is POSTed
   → `RunPodNotSent`), so one create call lasts at most 180 s + the POST's
   120 s timeout, inside `createCallMaxSeconds` (420 s).
6. **Positive post-create observation.** Name, tag, image, GPU type/count,
   Secure Cloud, data center (∈ allowed and = the bound volume's DC), the
   bound network volume and a price ≤ ceiling must each be OBSERVED. A
   mismatch quarantines at once; an unknown that stays unknown past
   `observationWindowSeconds` (180 s) quarantines too. There is no verified
   enforceable provider cap for on-demand Pods (`providerCapGuaranteed:
   false`).
7. **The budget follows the Pod.** From the instant a POST may leave, the
   reservation is held (`reconcile-pending` → `quarantined` /
   `shutdown-pending`) and counts `max(estimate, accrued)`. `release()` is
   refused with a Pod attached, with a quarantine/shutdown hold, after a
   settlement, and for an operation without `never-attempted` / `not-sent` /
   `absent-verified` evidence. A Pod that ran is **settled** — only after a
   VERIFIED stop/delete (read back; a 404 counts only after our acknowledged
   delete or `minEmptyReads` consecutive passes) — at the accounted spend:
   earliest of send time / provider `createdAt` → verified stop, at
   max(observed price, ceiling), plus storage. Never zero, never below what
   accrued; a later billing measurement may replace it.
8. **Deadlines and spend survive restarts.** `shutdownDeadline` is fixed at
   intent time (training: `maxRunHours`; serving: one reservation horizon
   that is EXTENDED only by reserving another horizon under the aggregate cap
   before it lapses — refused past the cap → the Pod stops at the deadline).
   Accrued spend is monotonic. Provider `createdAt`/`startedAt` are kept in
   every normalized record; the per-Pod watchdog anchors on the earliest of
   them and its own state, so a wiped state file or a recreated lease resets
   nothing.
9. **Cleanup never touches evidence.** The provider protocol has no volume
   mutation; every shutdown re-reads the bound network volumes
   (`volumesPreserved`). Quarantine/compensation stop **and delete** a fresh
   Pod; deadline/spend/idle/crash stops keep the stopped Pod for evidence
   unless `--delete-after-stop`.
10. **Orphans are found and accounted.** Each tick lists the store's names:
    a tagged Pod no operation accounts for is either the duplicate of an open
    intent (attached to the SAME reservation and stopped + deleted at once) or
    gets its own quarantined operation with a reservation recorded even past
    the cap (`overCap`, alerted) — spend that is happening is never hidden. A
    tagged Pod of an intent still being reconciled is left to that
    reconciliation, and so is an UNTAGGED same-named Pod while an intent of
    that name reconciles (it is that reconciliation's candidate). Any other
    running Pod under a managed name whose tag is none of this store's keys
    (none echoed, or a foreign one) is UNMANAGED: its ownership cannot be
    proven, so the owner never stops or deletes it — but it is a critical
    `unmanaged-pod` alert (bounded `pod#` ref, deployment, reservation,
    projected spend, required action) at every read of the gate until it is
    VERIFIABLY stopped or gone, and its spend is ACCOUNTED: a reservation
    keyed by the Pod (`unmanaged-<hash>`, forced past the cap if need be,
    the Pod attached so it can never be released) accrues max(declared
    ceilings, observed price) from the provider `createdAt`, and is SETTLED
    once a read by id shows EXITED / TERMINATED or `minEmptyReads`
    consecutive 404s (one 404 proves nothing). The raw id lives only in the
    PRIVATE `unmanaged.json`; an unparsable file is a critical
    `unmanaged-record-unreadable`, and an open unmanaged reservation the file
    no longer tracks is alerted from the ledger.
11. **Operators see unresolved items — evaluated now, not remembered.** The
    owner writes `<state-dir>/alerts.json` each pass: `unresolved-shutdown`,
    `create-outcome-unknown`, `create-call-overrun`, `quarantined`,
    `orphan(-running)`, `serving-budget-exhausted`, `deadline-passed`,
    `spend-cap-reached` (spend projected from the durable record, so it
    shows with no owner running; both in every state in which a Pod may
    exist, see 14), `executor-stalled`, `observation-failing`,
    `operation-record-unreadable`, `operation-record-recovered`,
    `reservation-without-open-operation`, `budget-ledger-unreadable` (see
    15), `unmanaged-pod`, `unmanaged-record-unreadable` (see 10),
    `operations-unsupervised` and `budget-over-cap`,
    each with bounded identifiers (operation id, `pod#<sha256[:12]>`,
    reservation id — never a raw Pod id) and the required action (≤ 400
    chars). `supervisor alerts` / `status` do NOT just print that file: they
    re-derive every alert from the durable operation records at read time
    (`evaluatedAt`, `supervisorLive`). No LIVE owner (none registered, stopped,
    or a heartbeat older than its TTL — the `kill -9` case) while any funded
    operation is open is a critical `operations-unsupervised`
    (`reason: heartbeat-stale`, the operation ids); a missing `alerts.json`
    or one older than the owner's TTL + tick interval is a critical
    `alerts-stale`. `supervisor alerts` AND `supervisor status` exit 3
    (outcome `unresolved`) while any exist — a status embedding unresolved
    alerts is never `ok`. The owner also heartbeats between operations, so a
    long pass never makes it look dead.
12. **An unreadable provider never suspends enforcement.** The deadline, the
    spend cap (accrued from the durable record), an operator/dispatch
    shutdown and idleness are decided from the durable record on every pass,
    whether or not `GET /pods/{id}` succeeds; the stop (and, where the policy
    says, the delete) is sent by the RECORDED id — both are convergent — and
    only a later successful read verifies it (until then `shutdown-pending`,
    budget held, critical alert). A failed pre-read in `shutdown_step` (and
    so in `terminate`) no longer withholds the stop/delete. Crash / exit /
    price drift need a successful read; while reads fail the owner raises
    `observation-failing`, and a serving horizon is only extended after a
    successful, breach-free read.
13. **Resume adopts only what the operation verified.** The orchestration's
    pending-`provision` readback adopts a Pod only when THIS idempotency
    key's operation, under THIS configuration, is `running` (bound,
    positively observed, supervised). An unverified, quarantined or
    shutting-down operation — or a same-named Pod no operation accounts for —
    re-enters the funded executor, which resumes the durable operation
    (observe / quarantine / stop) and HOLDs; it is never committed as the
    training Pod.
14. **Fixed limits and progress never depend on the dispatch job.** The
    shutdown deadline and the spend cap bind in EVERY state in which a Pod
    may exist and is not verifiably stopped (`create-in-flight` …
    `shutdown-pending`), whoever owns the operation. The owner displaces a
    LIVE executor (fences its claim: every later write of it is refused;
    `cancelRequested` by `supervisor`) when its operation reaches a limit,
    or when the executor is STALLED — it has left the operation in one
    post-send state (`stateSince`, stamped with the controller's clock) for
    longer than any step it legitimately takes there
    (`executorStallSeconds` = max(inline reconcile budget 420 s,
    observation window 180 s, create call 420 s) + the claim TTL 300 s =
    720 s) while its keeper still beats. It then stops the Pod itself
    (`executorFenced` records why). The one thing never displaced is a
    create call that may still be in the transport's hands with no Pod
    bound (`create-call-overrun`); past a limit its Pod is LOOKED for (a
    read only — no `reconcile-pending`, never `absent-verified`), and a Pod
    that lists is bound, the executor displaced and the Pod stopped at the
    limit. The gate raises `deadline-passed` / `spend-cap-reached` in all
    those states and `executor-stalled` for a stalled executor. A verified
    absence re-arms a bounded re-attempt only by compare-and-set (never
    from a state an owner moved on, never with a Pod bound or a cancel).
15. **An operation record is never silently unreadable.** The store's
    `scan()` returns every well-formed record AND a bounded row for every
    `op-*.json` it cannot read or parse (or that is not an operation record
    of its own id). Each is a critical `operation-record-unreadable` in the
    gate (file name, problem, the matching reservation id and `pod#` refs —
    never content); it counts as open work for `operations-unsupervised` /
    `alerts-stale`; admission in that store is refused
    (`operation-store-unreadable`); a new intent of the same key is refused
    and can never reuse the damaged file's id (generations are counted from
    the file names). The owner then REBUILDS the operation from its budget
    reservation, the independent durable record of the same operation, and
    keeps the damaged bytes under `operations/damaged/`: a reservation with
    a Pod attached → `quarantined` (stopped by id and kept, verified,
    SETTLED under that same reservation from the reservation's creation);
    a held reservation without a Pod → `reconcile-pending` (a create may
    have left: reconciled by name + the key's hash from the operation id,
    with the window anchored at the end of a create call's bound from the
    recovery); a released / settled reservation → that closed record.
    Without a budget record of this store it guesses nothing: the alert and
    the refusal stay until an operator has checked the console and moved
    the file aside. The gate also cross-checks every held reservation of
    this store (`assumptions.operationStore`; a ledger shared by several
    stores never crosses them) against a READABLE OPEN operation —
    `reservation-without-open-operation` otherwise; a missing record is
    rebuilt like an unreadable one, and a close whose release was lost to a
    crash is released on the next pass with the operation's own evidence.
    A gate run without `--budget-ledger` uses the ledger the owner
    registered; an unreadable ledger is a critical `budget-ledger-unreadable`
    and an unparsable `alerts.json` reads as stale. `durable_write_json`
    writes every byte (or fails and leaves the previous document and no
    temp file) before the fsync + rename. The orchestration's `cleanup`
    HOLDs on an unreadable record.
16. **A cancelled dispatch is recorded, whatever its entry point.**
    `deploy.py create` and `deploy.py sync --execute` (the same funded
    executor) turn SIGTERM (a CI cancel) and Ctrl-C into a durable
    `cancelRequested` — an in-flight send is recorded `ambiguous` at that
    instant, the claim is handed to the owner — and exit 130. The exit text
    is read back from the store: a signal that lands before any operation
    exists says nothing was sent; one whose cancellation could not be
    written says so. The inline rehearsal owner leaves the state directory
    on every exit path.

## 3. The operation state machine

```
intent-recorded ─ack→ acknowledged ─POST→ create-in-flight
   │                    │                    ├─2xx Pod→ created-unverified ─verified→ running
   │                    │                    └─ambiguous→ reconcile-pending ─found→ created-unverified
   │                    │                                        └─absent-verified→ (re-attempt | closed-not-created)
   └─expired/cancelled/refused (nothing sent)→ closed-not-attempted
created-unverified ─mismatch / unknown past window→ quarantined → shutdown-pending ─verified stop→ stopped-verified → settled
running ─deadline│spend│idle│crash│exited│missing│price-drift│operator shutdown→ shutdown-pending → … → settled
```

Closed states: `settled`, `closed-not-attempted`, `closed-not-created`.
Deadline, spend, operator shutdown and idleness move `running` →
`shutdown-pending` from the durable record even while the Pod cannot be
read. The deadline and the spend cap (and a stalled executor) also move a
`created-unverified` / `quarantined` operation that a live executor still
holds to `shutdown-pending` under the supervisor. A create response that
arrives after the owner moved the operation on never moves it back. A
record rebuilt from the ledger enters as `quarantined`,
`reconcile-pending` or its closed state.

## 4. Where it lives

| Concern | File |
| --- | --- |
| Transport: never re-send a create; typed outcomes; convergent retries | `infra/runpod/aivo_runpod/restv2.py`, `restv2_schema.json` (`writeSafety`, `definitiveRefusalStatuses`, `providerIdempotency`, `createReconciliation`) |
| Typed errors, provider timestamps, faithful fake (503-after-accept, delayed visibility) | `infra/runpod/aivo_runpod/client.py` |
| Durable store, executor, reconcile/observe/shutdown/settle | `infra/runpod/aivo_runpod/operations.py` |
| Resident supervisor (ack, fencing, takeover, watch, orphans, alerts, serving horizons) | `infra/runpod/aivo_runpod/supervisor.py` |
| Ledger holds, guarded release, accrual, settlement, extensions | `infra/runpod/aivo_runpod/budget.py` |
| Create / terminate through the operation | `infra/runpod/aivo_runpod/lifecycle.py` |
| Watchdog anchored on the provider clock; lease is not admission | `infra/runpod/aivo_runpod/watchdog.py` |
| CLI: `supervisor run│tick│status│alerts│shutdown`, `create` / `sync --execute --state-dir`, SIGTERM / Ctrl-C → recorded cancellation, exit 130 | `infra/runpod/scripts/deploy.py`, `infra/runpod/scripts/watchdog.py` |
| Orchestration provision / release / cleanup | `ml/src/aivo_ml/orchestration/steps.py` |
| Training replacement through the executor | `infra/runpod/scripts/replace_training_pod.py` |
| Retired name-based lane: `apply` always refused, create code removed | `infra/runpod/provision.mjs` (dated P09 note in `fleet.json`) |
| Operator-status "launch training Pod" command (`--state-dir`, no lease) | `services/model-serving-svc/src/model_serving_svc/operator_status.py` |
| Capped real-provider drill package (prepared, not executed) | `infra/runpod/drills/p09-funded-operations-drill.json`, S2's lost-response injector `infra/runpod/drills/p09_s2_lost_response.py` |

## 5. Operating it

```bash
export AIVO_PRIVATE_EVIDENCE_DIR=<outside-the-repo>        # AIVO_RUNPOD_API_KEY on the operator host only
export RUNPOD_REGISTRY_AUTH_ID=<id of ghcr-artpromedia-pull>  # pull credential id (not a secret); see "Registry credential" below
STATE="$AIVO_PRIVATE_EVIDENCE_DIR/runpod-state/funded"; LEDGER="$AIVO_PRIVATE_EVIDENCE_DIR/budget-ledger.json"
# the ledger exists with the APPROVED cap (an explicit budget decision; never changed by a caller argument)
python3 infra/runpod/scripts/deploy.py budget status --budget-ledger "$LEDGER" --aggregate-cap-usd <approved cap>
# the resident owner (host A; a service that restarts on failure)
python3 infra/runpod/scripts/deploy.py supervisor run --state-dir "$STATE" --budget-ledger "$LEDGER" --interval-seconds 30
# the dispatch (another process/job, same filesystem)
python3 infra/runpod/scripts/deploy.py create --config <template> --state-dir "$STATE" --budget-ledger "$LEDGER"
python3 infra/runpod/scripts/deploy.py supervisor status --state-dir "$STATE" --budget-ledger "$LEDGER"
python3 infra/runpod/scripts/deploy.py supervisor alerts --state-dir "$STATE"          # exit 3 = unresolved (re-evaluated now; a dead owner is unresolved)
python3 infra/runpod/scripts/deploy.py supervisor shutdown --state-dir "$STATE" --operation-id <op-…>
```

Example service unit for the resident owner (adapt paths/users; the key comes
from the host's secret store, never from the unit file):

```ini
[Unit]
Description=AIVO RunPod funded-operation supervisor (P09)
After=network-online.target

[Service]
EnvironmentFile=/etc/aivo/runpod-supervisor.env   # AIVO_RUNPOD_API_KEY=… and RUNPOD_REGISTRY_AUTH_ID=… (root-only, 0600)
ExecStart=/usr/bin/python3 /opt/aivo/infra/runpod/scripts/deploy.py supervisor run \
  --state-dir /var/lib/aivo/runpod-state/funded --budget-ledger /var/lib/aivo/budget-ledger.json --interval-seconds 30
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

A restarted owner takes over automatically once the old heartbeat is older
than 120 s (`takeovers` in `supervisor.json`); `--takeover` fences a LIVE
owner and is only for a confirmed-dead host. A fenced generation can write
nothing. Open operations keep their deadlines across any number of restarts.

**Registry credential.** The program images (`ghcr.io/artpromedia/…`) are
private. Every create carries the RunPod container-registry credential
`ghcr-artpromedia-pull`: the spec's `registryAuthId`, else
`RUNPOD_REGISTRY_AUTH_ID` in the dispatch environment. The REST v2 client
refuses a private-image create without one before any request
(`RunPodNotSent`; the prefixes are `createRequest.privateImagePrefixes` in
`restv2_schema.json`). Without that refusal RunPod accepts the create, bills
the GPU and loops on `IMAGE_AUTH_ERROR`. The id is a provider identifier, not
a secret (the token stays in RunPod): read it with
`GET https://api.runpod.io/v2/registries` or from the console
(Settings → Container Registry Auth). A Pod created in the console needs the
same credential selected under "Container Registry Credentials".

**Unresolved shutdown runbook.** `supervisor alerts` names the operation,
`pod#…` and reservation. The raw Pod id is only in the PRIVATE record
`$STATE/operations/<op>.json`. Stop + delete it in the RunPod console (or let
the owner retry), then `supervisor tick` / wait one interval: the stop is read
back, the reservation settled, the alert cleared. Never `budget release` a
held reservation — the ledger refuses it by design.

**Unreadable record runbook.** `operation-record-unreadable` names the file,
the problem and — when the ledger has one — the reservation and `pod#`
refs. With a reservation, one supervisor pass rebuilds the record from it
(`operation-record-recovered` while open) and stops / reconciles and settles
it; the damaged bytes stay under `$STATE/operations/damaged/` for review.
With NO reservation (`reservationId: null`), check the RunPod console for
Pods of that deployment, stop any you find, then move the file into
`$STATE/operations/damaged/`; until then no funded create is admitted in
that store. `executor-stalled` needs no action unless it persists past one
supervisor interval (then the dispatch host itself is the problem).

**Unmanaged Pod runbook.** `unmanaged-pod` names the `pod#…` ref, the
deployment, the reservation accounting it and its projected spend; the raw
Pod id is only in the PRIVATE `$STATE/unmanaged.json`. Identify the Pod in
the RunPod console. Unless it is an authorized workload, stop it there (the
owner never stops a Pod it cannot prove is its own); the next pass reads it
back by id (EXITED / TERMINATED, or gone over `minEmptyReads` passes),
settles its reservation at the accounted spend and clears the alert. An
authorized workload must not run under a managed deployment name (every
reconciliation of that name would treat it as a candidate): the operator
responsible recreates it under its own name before this one is stopped.
Never `budget release` its reservation (the attached Pod makes the ledger
refuse it).

## 6. What the synthetic suite proves — and what it does not

`ml/tests/test_runpod_funded_operations.py` (runs in the
`model-runtime-qualification` workflow's P09 step, and in the full `ml/tests`
run of `model-intake-gpu-qualification`) covers, with a loopback REST v2 fake and the
in-memory plane under a fake clock: 503/408/429/5xx on create sent once;
503-after-acceptance over real HTTP bytes adopted after delayed visibility;
lost responses; a single empty read never proving absence; bounded
re-attempt only after the window; concurrent creates from threads AND from
three processes over the real transport (exactly one POST); missing
price/volume and every wrong-DC/identity variant quarantined; stop+delete
both failing (budget held, alert raised, later verified + settled at the
accounted spend); dispatch cancellation before the POST and during
reconciliation; executor death and restart; supervisor crash, fencing,
takeover and the original deadline enforced; worker crash; orphans; serving
horizon extensions and their refusal; the watchdog's provider-clock anchor;
the ledger's own guards; the CLI surfaces; and the drill package's caps.
The review follow-up adds: deadline, spend cap, operator shutdown and
terminate enforced by id while `GET /pods/{id}` fails (verified and settled
once reads recover); an unreadable serving Pod alerted and never extended;
the alerts gate after a `kill -9` (unsupervised + stale, a missing file, a
restarted owner clearing it); the owner staying live through a slow pass; a
create call outlasting the claim TTL (keeper thread — never a false absence,
never a release, with and without delayed visibility), the call bound alone
keeping the owner off, and a late response (Pod or lost) never rewinding
the owner's shutdown; the bounded pre-create lookup posting nothing when
late; sparse-read absence proofs (one empty read after the window is not
proof; a failed read restarts the streak; a new send starts a new streak;
the owner alone after an executor died mid-call). A local mutation run
reverting each new guard (21 of them) failed the suite every time.
The third review round adds: an executor hung in the post-create read, the
reconciling list or the compensating stop — kept within the stall bound,
displaced past it, its Pod stopped and settled, its later writes refused,
the gate naming it although the live owner's file says nothing; the stall
bound measured from the state's entry, not the claim; a live executor
displaced at the deadline or the spend cap in `created-unverified` (and the
gate naming the limit there); a create call held in the transport never
displaced, its Pod looked for by read only and stopped once it lists; the
re-arm compare-and-set; a torn record alerted, refusing admission and a
same-key intent, recovered from its reservation and the Pod stopped (kept)
and settled under it, the damaged bytes kept and the next generation
numbered past it; a torn record whose create outcome was unknown
reconciled by the key hash (Pod found → stopped; absence proven only after
a call bound + the window → released with evidence); a record with no
budget record blocking until an operator moves it; a missing record
rebuilt; a ledger shared by two stores never crossed; a lost release
completed; an unparsable alerts file or ledger alerted; short writes; and
the orchestration's `cleanup` holding on an unreadable record. Each of
these 18 cases fails on the previous sources, and a local mutation run
reverting each of this round's guards (37 of them) failed the suite every
time.
The hardening pass (h5) adds: the price-drift (stopped AND deleted),
worker-exited, missing (verified only after consecutive 404s — one 404
without our delete is never a stop), idle and orphan-stop-retry breaches
each driven through a supervisor tick; an acknowledged intent alerted
unsupervised; a vanished evidence volume recorded `volumesPreserved: false`
(an unreadable one `null`) in the settlement; a late create response naming
a second Pod accounted as an orphan; a crash on either side of the reserve
inside `record_intent` resumed onto the same intent and reservation, and a
crashed intent nobody resumes bound at ack and released in the pass that
closes it; a refusal that never claims a release the ledger refused; a
resumed dispatch never POSTing a spec other than the acknowledged one;
unmanaged Pods (untagged and foreign-tagged) alerted, accounted past the
cap, never stopped by the owner, settled at a verified stop or after
consecutive 404s, visible to the gate after the owner died, left to an
active reconciliation, and an unparsable `unmanaged.json` alerted; real CLI
processes (`create`, `sync --execute`) signalled with SIGTERM / SIGINT while
their POST is in flight — recorded, exit 130; the cancellation text read
back from the store; the S2 injector losing only an answered create
response (one POST, adopted by reconciliation); the S2 injector classifying
every create POST from the transport's typed outcome — a POST answered 503 /
400 / 2xx-without-a-Pod or timed out on a real socket is "a create POST
LEFT", exit 3, never a fresh-key retry; a retry (exit 2) only after a
provable not-sent with the operation closed and its reservation read back
released, failing closed on a held reservation, an open or unreadable
record or an unreadable ledger; an injected loss passing only as one
reconciled ambiguous POST, judged from the durable record — a false
`absent-verified` followed by a lookup-rescued second attempt (the
reviewer's probe, and a sweep of listing lag across the window) is exit 1
naming the false absence, a held executor is exit 4 until `--judge` finds
the supervisor adopted the one Pod (exit 0) or verified a false absence
(exit 1), `--judge` refuses a natural loss, a forged or foreign run record
and a bad id, and a usage error is exit 1, never exit 2; and no runbook
invoking `provision.mjs apply`. Each new test fails on the merged sources, and a mutation run of
the reviewer's surviving guard mutants is killed by it.
`ml/tests/test_orchestration_workflow.py` proves a crash-resume never adopts
the Pod of a `created-unverified`, `quarantined` or `shutdown-pending`
operation, nor a running Pod whose operation carries another configuration
under the same key. `ml/tests/test_runpod_training_replacement.py` proves
the replacement runs through the same executor and that the acknowledged
`specDigest` covers the exact body it POSTs.

It does **not** prove the real provider's visibility latency, status
vocabulary or stop/delete semantics. That is the drill below.

## 7. Capped real-provider drill package — PREPARED, NOT EXECUTED (BLOCKED_REAL_ENV)

`infra/runpod/drills/p09-funded-operations-drill.json` is the exact run
package: RTX 6000 Ada ×1, Secure Cloud, `US-KS-2`, ≤ $1.20/h, ≤ 0.25 h per
Pod, ≤ 2 concurrent, ≤ 5 Pods, worst-case compute $1.50 under a dedicated
ledger capped at **$5.00**; one EXISTING read-only cache volume, volumes
created 0 / deleted 0. Scenarios: S1 happy path, S2 lost response
(`infra/runpod/drills/p09_s2_lost_response.py`: the pinned transport
unchanged except that the ANSWER to a create POST the provider received is
dropped — every price, storage, lookup and reconcile read keeps the
contract's own timeouts; what happened to the POST is classified from the
transport's typed outcome (`createPost`). Exit 2 — NOT exercised, retry once
with a fresh key, abort the second time — only when no POST left
(`not-attempted` / `not-sent`) AND the script read back that no operation of
the deployment is open, this run's operation closed as nothing-created and
its reservation is released (`retryPermitted: true`). Exit 3 — NOT
exercised, NEVER a fresh-key retry — when a POST left but was answered with
an error / refusal / no Pod record or lost naturally, when the lookup served
a live Pod carrying the tag, or when an operation is still open
(`retryBlockers`); the supervisor settles it and a rerun is a new budget
decision. An injected loss is judged from the operation's DURABLE record:
exit 0 only for exactly one create call (answered, its answer dropped) and
exactly one sent attempt, recorded ambiguous `RunPodResponseLost` and
resolved `found`, its one Pod bound by reconciliation (ok / adopted), never
quarantined, no orphan. Attempt 1 resolved `absent-verified` is a FALSE
absence — the accepted Pod stayed unlisted past
`visibilityWindowSeconds`, so the provider's listing lag is longer than the
contract's window (the §9 residual, measured) — and a second create call is
a re-sent create even when the transport's list-before-POST lookup happens
to serve it (ok / created, no second POST): both exit 1 (`falseAbsence`),
and a false absence stops the drill before any further funded create. An
executor that held before attempt 1 was decided is exit 4, EXERCISED, NOT
YET JUDGED — never a pass, never a retry: once the supervisor has settled
it, `p09_s2_lost_response.py --judge <operationId> --state-dir "$STATE"`
re-applies the same criteria to the durable record and the run record the
script wrote (`<receipts>/p09-s2/<operationId>.json`, the only attestation
that the loss was the injected one — a natural loss is never judged), with
no provider call and no spend: exit 0 passed, 1 failed, 4 still undecided.
The script refuses without `--budget-authority`, and a usage error is
exit 1, never exit 2), S3 dispatch
cancellation (SIGTERM mid-create), S4 supervisor `kill -9` (the alerts gate
must exit 3 with `operations-unsupervised` while no owner runs) + takeover
with the original deadline enforced; then cleanup verification (no open
operation, no held reservation, `supervisor alerts` exit 0 as evaluated at
read time, no drill Pod running, volume present, billing-measured spend ≤
settled ≤ cap). It runs ONLY under
an existing explicit budget authority record (`budgetAuthority.reference`
is null in the committed file = not authorized) and needs
`AIVO_RUNPOD_API_KEY`, an operator host and the pinned drill template — none
of which exist in CI or in this change's authoring environment.

## 8. Status (reported separately, as required)

| State | Result |
| --- | --- |
| code-complete | yes — transport, store, executor, supervisor, ledger, watchdog, CLI, orchestration, replacement, provision lane |
| integrated | in-repo only: every paid-create path in this repository goes through the executor; CI runs the suites. Not merged/deployed anywhere by this change |
| deployed | **no** — no resident supervisor runs on any operator host yet (BLOCKED_REAL_ENV) |
| measured | **no** — no real-provider drill executed; visibility window (180 s) is a conservative contract value, not a measurement |
| stage-authorized | **no** — no funded operation is authorized by this change; the drill needs an explicit budget authority record |

## 9. Residual risks (honest)

* The operation store is a local-filesystem store: the supervisor and every
  dispatcher must share it (same host or a POSIX-lock-correct shared mount).
  A dispatch job on an ephemeral CI runner cannot use it and is refused
  (`supervisor-ack-required:no-supervisor`) rather than creating unsupervised.
* Between a supervisor crash and takeover (≤ TTL 120 s, plus however long
  the service takes to restart) no owner ticks; running Pods keep running
  under their unchanged deadlines until the restart. Within that TTL the
  crashed owner's still-fresh heartbeat can admit an already-acknowledged
  create; that Pod is then observed, deadline-enforced and settled by the
  next owner after takeover. Once the heartbeat is stale nothing is admitted.
* A provider that surfaces a created Pod later than the visibility window
  (measured from the send's resolution) can cause at most
  `maxCreateAttempts` Pods for one intent; the orphan scan stops the
  duplicate and accounts it (under the same reservation while the intent is
  open, otherwise under its own over-cap record). Drill S2 reports a lag
  past the window as a FAIL (`falseAbsence`, exit 1) even when the
  transport's lookup happens to prevent the second POST, so the drill
  measures whether the contract's window covers the real provider; the
  window itself stays a conservative contract value until then.
* `createCallMaxSeconds` is an enforced bound only on the REST v2 transport
  (its lookup is budgeted). The replacement script's REST v1 plane client
  relies on its own request timeouts plus the executor's keeper thread. An
  executor hung INSIDE a create call with no Pod bound is never displaced
  (the POST may still leave): the owner raises `create-call-overrun`, keeps
  the budget reserved, and past the deadline / spend cap looks for the Pod
  by read and stops it once it lists; an operator must look at the dispatch
  host. Every other hung executor is displaced after the 720 s stall bound.
* The stall bound can displace an executor that is merely very slow (a
  provider whose every call runs to its full timeout and retries). That is
  harmless by construction — displacement fences only post-send states,
  the owner then runs the same convergent stop / reconcile, and it never
  sends a create — but the dispatch then reports `hold`.
* A record rebuilt from the ledger knows what the reservation knows (Pod
  ids, deployment, rate, horizon, requested spend cap, creation time), not
  the configuration or the key itself (only its hash): its Pod is stopped
  rather than resumed, and its spend is accounted conservatively from the
  reservation's creation, without the network-volume storage estimate.
  A damaged record with NO budget record of its store (e.g. torn before
  its reservation was written) is only alerted; an operator must check the
  console and move it aside.
* While `GET /pods/{id}` keeps failing, a crash, an exit or a price drift is
  unobserved (deadline, spend, operator shutdown and idleness are still
  enforced by id; `observation-failing` is raised); a stop sent blind is
  verified only once a read succeeds, so its reservation stays held until
  then.
* A provider record that does not echo the Pod `env` (the REST v1 lane the
  replacement script still reads) carries no tag: during reconciliation a
  same-named untagged Pod is treated as a candidate (never proof of absence),
  and it is then observed with `identity.tag unknown` and quarantined unless
  the tag shows up — the conservative side of a double create.
* Settled spend is a conservative estimate until a billing export is
  recorded with `record_measured`.
* An UNMANAGED Pod (a managed name, no tag of this store) is never stopped
  by the owner — its ownership cannot be proven from the provider record;
  stopping it is an operator decision the critical alert asks for. Its
  spend is accounted meanwhile, conservatively; if a later reconciliation
  binds that same Pod to an operation, the operation accounts it too
  (from the Pod's `createdAt`), so the overlap is counted twice — over,
  never under.
* A vanished evidence volume is recorded (`volumesPreserved: false` in the
  operation, the receipt and the ledger settlement) but raises no gate
  alert of its own: an alert that outlives the settled operation needs an
  operator acknowledgment path, which does not exist yet.
