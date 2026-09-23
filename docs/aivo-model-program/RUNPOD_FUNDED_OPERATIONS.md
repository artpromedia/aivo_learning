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

## 2. Invariants the code now enforces

1. **Intent before mutation.** Before any provider write, a durable operation
   record (`<state-dir>/operations/<op-id>.json`, fsync + atomic rename,
   cross-process `fcntl` lock) holds the deterministic identity (template
   name + `AIVO_IDEMPOTENCY_KEY` tag), config/spec digests, limits, a FIXED
   `shutdownDeadline`, and a ledger reservation bound to the operation id.
   One open operation per idempotency key; a concurrent or restarted caller
   resumes it (`operation-in-progress` / adopted) and sends nothing.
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
   tick owner or a stale heartbeat never admits a create.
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
    reconciliation; an untagged Pod with a managed name is only reported
    (`unmanaged.json`), never touched.
11. **Operators see unresolved items — evaluated now, not remembered.** The
    owner writes `<state-dir>/alerts.json` each pass: `unresolved-shutdown`,
    `create-outcome-unknown`, `create-call-overrun`, `quarantined`,
    `orphan(-running)`, `serving-budget-exhausted`, `deadline-passed`,
    `spend-cap-reached` (spend projected from the durable record, so it
    shows with no owner running; both in every state in which a Pod may
    exist, see 14), `executor-stalled`, `observation-failing`,
    `operation-record-unreadable`, `operation-record-recovered`,
    `reservation-without-open-operation`, `budget-ledger-unreadable` (see
    15), `operations-unsupervised` and `budget-over-cap`,
    each with bounded identifiers (operation id, `pod#<sha256[:12]>`,
    reservation id — never a raw Pod id) and the required action (≤ 400
    chars). `supervisor alerts` / `status` do NOT just print that file: they
    re-derive every alert from the durable operation records at read time
    (`evaluatedAt`, `supervisorLive`). No LIVE owner (none registered, stopped,
    or a heartbeat older than its TTL — the `kill -9` case) while any funded
    operation is open is a critical `operations-unsupervised`
    (`reason: heartbeat-stale`, the operation ids); a missing `alerts.json`
    or one older than the owner's TTL + tick interval is a critical
    `alerts-stale`. `supervisor alerts` exits 3 while any exist. The owner
    also heartbeats between operations, so a long pass never makes it look
    dead.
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
| CLI: `supervisor run│tick│status│alerts│shutdown`, `create --state-dir`, SIGTERM → recorded cancellation | `infra/runpod/scripts/deploy.py`, `infra/runpod/scripts/watchdog.py` |
| Orchestration provision / release / cleanup | `ml/src/aivo_ml/orchestration/steps.py` |
| Training replacement through the executor | `infra/runpod/scripts/replace_training_pod.py` |
| Retired name-based lane: `apply` always refused, create code removed | `infra/runpod/provision.mjs` (dated P09 note in `fleet.json`) |
| Operator-status "launch training Pod" command (`--state-dir`, no lease) | `services/model-serving-svc/src/model_serving_svc/operator_status.py` |
| Capped real-provider drill package (prepared, not executed) | `infra/runpod/drills/p09-funded-operations-drill.json` |

## 5. Operating it

```bash
export AIVO_PRIVATE_EVIDENCE_DIR=<outside-the-repo>        # AIVO_RUNPOD_API_KEY on the operator host only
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
EnvironmentFile=/etc/aivo/runpod-supervisor.env   # AIVO_RUNPOD_API_KEY=… (root-only, 0600)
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
`ml/tests/test_orchestration_workflow.py` proves a crash-resume never adopts
the Pod of a `created-unverified`, `quarantined` or `shutdown-pending`
operation. `ml/tests/test_runpod_training_replacement.py` proves the
replacement runs through the same executor.

It does **not** prove the real provider's visibility latency, status
vocabulary or stop/delete semantics. That is the drill below.

## 7. Capped real-provider drill package — PREPARED, NOT EXECUTED (BLOCKED_REAL_ENV)

`infra/runpod/drills/p09-funded-operations-drill.json` is the exact run
package: RTX 6000 Ada ×1, Secure Cloud, `US-KS-2`, ≤ $1.20/h, ≤ 0.25 h per
Pod, ≤ 2 concurrent, ≤ 5 Pods, worst-case compute $1.50 under a dedicated
ledger capped at **$5.00**; one EXISTING read-only cache volume, volumes
created 0 / deleted 0. Scenarios: S1 happy path, S2 lost response (a 0.5 s
client timeout on the create in the drill process only), S3 dispatch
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
  open, otherwise under its own over-cap record).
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
