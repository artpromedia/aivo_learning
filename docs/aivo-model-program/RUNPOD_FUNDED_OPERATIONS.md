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

## 2. Invariants the code now enforces

1. **Intent before mutation.** Before any provider write, a durable operation
   record (`<state-dir>/operations/<op-id>.json`, fsync + atomic rename,
   cross-process `fcntl` lock) holds the deterministic identity (template
   name + `AIVO_IDEMPOTENCY_KEY` tag), config/spec digests, limits, a FIXED
   `shutdownDeadline`, and a ledger reservation bound to the operation id.
   One open operation per idempotency key; a concurrent or restarted caller
   resumes it (`operation-in-progress` / adopted) and sends nothing.
2. **One accountable executor.** The executor claims the operation
   (compare-and-set, heartbeated, TTL 300 s). A dead executor's claim goes
   stale and the supervisor owns the reconciliation.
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
   CONSECUTIVE successful empty reads with the last at or after
   send-time + `visibilityWindowSeconds` (180 s); a failed read breaks the
   streak. Only then may a bounded re-attempt happen (`maxCreateAttempts` 2)
   or the reservation be released. The supervisor never re-sends a create.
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
11. **Operators see unresolved items.** `<state-dir>/alerts.json` lists
    `unresolved-shutdown`, `create-outcome-unknown`, `quarantined`,
    `orphan(-running)`, `serving-budget-exhausted`, `operations-unsupervised`
    and `budget-over-cap`, each with bounded identifiers (operation id,
    `pod#<sha256[:12]>`, reservation id — never a raw Pod id) and the required
    action (≤ 400 chars). `supervisor alerts` exits 3 while any exist.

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
python3 infra/runpod/scripts/deploy.py supervisor alerts --state-dir "$STATE"          # exit 3 = unresolved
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
`ml/tests/test_runpod_training_replacement.py` proves the replacement runs
through the same executor.

It does **not** prove the real provider's visibility latency, status
vocabulary or stop/delete semantics. That is the drill below.

## 7. Capped real-provider drill package — PREPARED, NOT EXECUTED (BLOCKED_REAL_ENV)

`infra/runpod/drills/p09-funded-operations-drill.json` is the exact run
package: RTX 6000 Ada ×1, Secure Cloud, `US-KS-2`, ≤ $1.20/h, ≤ 0.25 h per
Pod, ≤ 2 concurrent, ≤ 5 Pods, worst-case compute $1.50 under a dedicated
ledger capped at **$5.00**; one EXISTING read-only cache volume, volumes
created 0 / deleted 0. Scenarios: S1 happy path, S2 lost response (a 0.5 s
client timeout on the create in the drill process only), S3 dispatch
cancellation (SIGTERM mid-create), S4 supervisor `kill -9` + takeover with
the original deadline enforced; then cleanup verification (no open
operation, no held reservation, no unresolved alert, no drill Pod running,
volume present, billing-measured spend ≤ settled ≤ cap). It runs ONLY under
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
* A provider that surfaces a created Pod later than the visibility window can
  cause at most `maxCreateAttempts` Pods for one intent; the orphan scan stops
  the duplicate and accounts it under the same reservation.
* A provider record that does not echo the Pod `env` (the REST v1 lane the
  replacement script still reads) carries no tag: during reconciliation a
  same-named untagged Pod is treated as a candidate (never proof of absence),
  and it is then observed with `identity.tag unknown` and quarantined unless
  the tag shows up — the conservative side of a double create.
* Settled spend is a conservative estimate until a billing export is
  recorded with `record_measured`.
