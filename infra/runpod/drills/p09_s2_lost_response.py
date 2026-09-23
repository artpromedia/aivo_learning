"""P09 drill S2 — a LOST create response, injected on ``createPod`` only.

The first drill package built ``RunPodRestV2Client(timeout=0.5)``. That
client-wide timeout also bounds the pre-create price and storage reads, the
list-before-POST lookup and every reconciliation read, so the run could end
``blocked_real_env`` or record a never-sent POST as ambiguous — neither is a
lost create RESPONSE. This script loses exactly one thing: the answer to a
``POST /pods`` the provider RECEIVED and ANSWERED. Every other call keeps the
pinned contract's own timeouts and retries.

What happened to every create POST is recorded from the transport's own
typed outcome (``createCalls``; ``createPost`` is the first call whose POST
left, else the last call), never inferred from a success alone:

* ``answered`` — the provider received the POST and answered it with a Pod
  record; that answer is dropped (``lostResponseInjected``). The only
  EXERCISED run, judged from the operation's DURABLE record: exit 0 only
  when the transport saw exactly that one create call, the executor
  recorded exactly one sent attempt — ambiguous ``RunPodResponseLost``,
  resolved ``found`` — and bound that one Pod by reconciliation (ok /
  adopted), never quarantined, no second Pod. Attempt 1 resolved
  ``absent-verified`` is a FALSE absence (the Pod stayed unlisted past the
  visibility window: the provider's listing lag is longer than the
  contract's window) and a second create call — even one the transport's
  list-before-POST lookup happened to rescue (ok / created) — is a re-sent
  create: both exit 1, EXERCISED, FAILED. An executor that held before the
  attempt was decided is exit 4, EXERCISED, NOT YET JUDGED: never a pass,
  never a retry — once the supervisor has settled it, ``--judge
  <operationId>`` applies the same criteria to the durable record and the
  run record this script wrote (exit 0 / 1 / 4), with no provider call.
* ``answered-error`` (408 / 429 / 5xx), ``answered-refusal`` (a definitive
  4xx), ``answered-unreadable`` (a 2xx without a Pod record),
  ``lost-in-transit`` (a NATURAL timeout / reset after sending) and
  ``unknown`` — a POST LEFT (or may have) but the injected loss did not
  happen: a paid Pod may exist. Exit 3, never a fresh-key retry.
* ``not-attempted`` / ``not-sent`` — no POST left (blocked before it, or the
  connection refused before a byte was sent). Exit 2, and a retry is
  permitted (``retryPermitted``) ONLY when the store holds no open operation
  for the deployment, this run's operation closed ``closed-not-attempted`` /
  ``closed-not-created`` with no Pod, and its reservation reads back
  released from the ledger. Anything else (or anything unreadable) is
  exit 3.
* ``served-by-lookup`` — the transport's list-before-POST found a live Pod
  already carrying the intent's tag: no POST left, but that Pod now runs
  under the operation. Exit 3.

Operator-only, under the drill's explicit budget authority (see
``p09-funded-operations-drill.json``); a resident supervisor must own
``--state-dir``. Exit 0 when the loss was injected and the executor
reconciled the one POST; 2 when no POST left and a retry is permitted
(retry once, else abort); 3 when S2 was not exercised and a retry is NOT
permitted (a POST left, a Pod runs or an operation is still open: let the
supervisor settle it); 4 when the loss was injected but its reconciliation
is not decided yet (judge it later, never retry); 1 on a refusal, a failed
S2 or anything else — including a command-line usage error, which never
reads as exit 2.

  python3 infra/runpod/drills/p09_s2_lost_response.py --config "$T_S2" \\
      --state-dir "$STATE" --budget-ledger "$LEDGER" --budget-authority <approving record>
  python3 infra/runpod/drills/p09_s2_lost_response.py --judge <operationId> \\
      --state-dir "$STATE"      # only after an exit 4; reads files, spends nothing
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.budget import BudgetLedger, BudgetRefused, durable_write_json
from aivo_runpod.client import (
    RunPodCreateAmbiguous,
    RunPodNotSent,
    RunPodProviderError,
    RunPodResponseLost,
)
from aivo_runpod.lifecycle import DeploymentLifecycle
from aivo_runpod.operations import (
    CLOSED_STATES,
    OperationConflict,
    OperationPolicy,
    OperationStore,
    parse_operation_id,
    summarize,
)
from aivo_runpod.restv2 import RunPodRestV2Client
from aivo_runpod.sync import ConfigLoadError, load_config_file

REPO_ROOT = Path(__file__).resolve().parents[3]
SCENARIO = "S2-lost-response"
EXIT_EXERCISED, EXIT_REFUSED, EXIT_NOT_EXERCISED, EXIT_NOT_EXERCISED_NO_RETRY = 0, 1, 2, 3
# the loss was injected, but whether the executor / supervisor reconciled
# the one POST is not decided yet: never a pass, never a fresh-key retry
EXIT_EXERCISED_UNJUDGED = 4
# the create POST provably did not leave this process
NO_POST = frozenset({"not-attempted", "not-sent", "served-by-lookup"})
# the only closures that prove this run's operation created nothing
NOTHING_CREATED = frozenset({"closed-not-attempted", "closed-not-created"})
# the one POST may still be reconciled (or its Pod still verified) here
UNDECIDED_STATES = frozenset(
    {
        "intent-recorded",
        "acknowledged",
        "create-in-flight",
        "reconcile-pending",
        "created-unverified",
    }
)
# a Pod reconciled and admitted — possibly since stopped at its deadline
RECONCILED_STATES = frozenset({"running", "shutdown-pending", "stopped-verified", "settled"})
# the run record ``--judge`` needs: <receipts>/p09-s2/<operationId>.json
RUN_RECORD_DIR = "p09-s2"


class ResponseDroppingClient(RunPodRestV2Client):
    """The pinned REST v2 transport, unchanged — except that the answer to
    a ``createPod`` request the provider received is discarded and the
    caller sees :class:`RunPodResponseLost` (a POST that left, with its
    response lost in transit). Nothing else is ever dropped or shortened.

    ``create_calls`` records, for EVERY create call, what happened to its
    POST, classified from the transport's typed outcome the moment it is
    known: a POST that left is never reported as one that did not, whatever
    it was answered and whatever a later call did."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self.create_calls: list[str] = []  # one classification per create_pod call
        self.create_posts = 0  # createPod requests handed to the transport
        self.lost_response_injected = False
        self._in_create = False
        self._current = "not-attempted"

    @property
    def posted(self) -> bool:
        """A create POST LEFT (or may have) in ANY call: every outcome but a
        provable not-sent counts — fail closed."""
        return any(call not in NO_POST for call in self.create_calls)

    @property
    def create_post(self) -> str:
        """The first call whose POST left (or may have), else the last call."""
        left = [call for call in self.create_calls if call not in NO_POST]
        if left:
            return left[0]
        return self.create_calls[-1] if self.create_calls else "not-attempted"

    def _request(self, op_name: str, **kwargs: Any) -> tuple[int, dict[str, str], Any]:
        if op_name != "createPod" or not self._in_create:
            return super()._request(op_name, **kwargs)
        self.create_posts += 1
        # from here on the POST may leave: unknown until the transport says
        self._current = "unknown"
        try:
            answer = super()._request(op_name, **kwargs)
        except RunPodNotSent:
            self._current = "not-sent"  # refused / unresolved before a byte left
            raise
        except RunPodCreateAmbiguous:
            self._current = "answered-error"  # sent; 408/429/5xx: potentially applied
            raise
        except RunPodResponseLost:
            self._current = "lost-in-transit"  # sent; a NATURAL loss, not the drill's
            raise
        except RunPodProviderError:
            self._current = "answered-refusal"  # sent; a definitive 4xx
            raise
        self._current = "answered"
        return answer

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        self._in_create = True
        self._current = "not-attempted"
        try:
            try:
                pod = super().create_pod(spec, idempotency_key)
            except RunPodCreateAmbiguous:
                if self._current == "answered":
                    # a success status without a readable Pod record: the
                    # answer was unusable, not dropped by this drill
                    self._current = "answered-unreadable"
                raise
            if self._current == "not-attempted":
                # the list-before-POST lookup found a live Pod with this tag:
                # no POST left, so there is no response to lose — S2 is not
                # exercised
                self._current = "served-by-lookup"
                return pod
            self.lost_response_injected = True
            raise RunPodResponseLost(
                "drill S2: the provider answered the create POST and the answer was "
                "deliberately dropped (potentially applied: reconcile by name + tag)"
            )
        finally:
            self._in_create = False
            self.create_calls.append(self._current)


_SENT_NOT_INJECTED = {
    "answered-error": "the provider answered it with a status that does not prove it was not "
    "applied (408 / 429 / 5xx)",
    "answered-refusal": "the provider answered it with a definitive refusal (4xx)",
    "answered-unreadable": "the provider answered it with a success status but no readable Pod "
    "record",
    "lost-in-transit": "its answer was lost in transit NATURALLY (a timeout / reset after sending)",
    "unknown": "the transport failed in an unclassified way after the POST may have left",
}


def _retry_blockers(
    operation: dict[str, Any], store: OperationStore, ledger: BudgetLedger, deployment: str
) -> list[str]:
    """Why a fresh-key retry is NOT safe after a run in which no POST left
    (empty = safe): an open operation for the deployment, this run's
    operation not closed as nothing-created, a Pod or orphan it holds, a
    reservation that does not read back released, or an unreadable store or
    ledger. Unknown is never safe."""
    blockers: list[str] = []
    try:
        records, unreadable = store.scan()
    except OSError as exc:
        return [f"operation store unreadable ({type(exc).__name__})"]
    if unreadable:
        blockers.append(f"{len(unreadable)} unreadable operation record(s)")
    for record in records:
        if record.get("deployment") == deployment and record.get("state") not in CLOSED_STATES:
            blockers.append(
                f"operation {record.get('operationId')} is still open (state {record.get('state')})"
            )
    if not operation:
        return blockers
    state = str(operation.get("state"))
    if state not in NOTHING_CREATED:
        blockers.append(f"this run's operation is {state}, not closed as nothing-created")
    if operation.get("podRef") or operation.get("orphanRefs"):
        blockers.append("this run's operation holds a Pod")
    op_id = str(operation.get("operationId") or "")
    reservation_id = operation.get("reservationId")
    try:
        held = ledger.find_by_campaign(op_id) if op_id else None
        reservation = ledger.get(str(reservation_id)) if reservation_id else None
    except (BudgetRefused, OSError, ValueError) as exc:
        return [*blockers, f"budget ledger unreadable ({type(exc).__name__})"]
    if held is not None:
        blockers.append(f"reservation {held.reservation_id} is still {held.status}")
    if reservation_id and (reservation is None or reservation.status != "released"):
        status = reservation.status if reservation is not None else "missing"
        blockers.append(f"reservation {reservation_id} is {status}, not released")
    return blockers


def _inside_repo(path: Path) -> bool:
    try:
        path.expanduser().resolve().relative_to(REPO_ROOT.resolve())
    except ValueError:
        return False
    return True


def _refused(detail: str) -> tuple[int, dict[str, Any]]:
    return EXIT_REFUSED, {"scenario": SCENARIO, "outcome": "refused", "detail": detail}


def _receipts_dir(args: argparse.Namespace) -> Path | None:
    if getattr(args, "receipts_dir", None):
        return Path(args.receipts_dir)
    private = (os.environ.get("AIVO_PRIVATE_EVIDENCE_DIR") or "").strip()
    return Path(private) / "runpod-receipts" if private else None


def _private_paths_refusal(
    paths: tuple[tuple[str, Path], ...],
) -> tuple[int, dict[str, Any]] | None:
    for label, path in paths:
        if _inside_repo(path):
            return _refused(f"{label}-inside-repository: drill evidence is private")
    return None


def _read_record(store: OperationStore, op_id: str) -> tuple[dict[str, Any] | None, str | None]:
    """``(record, why unreadable)``: ``(None, None)`` when there is none."""
    if not op_id:
        return None, "unnamed (the run's receipt carries no operation id)"
    try:
        record = store.read(op_id)
    except (OSError, ValueError, AttributeError, OperationConflict) as exc:
        return None, f"unreadable ({type(exc).__name__})"
    return record, None


def _judge(
    record: dict[str, Any] | None,
    *,
    outcome: Any,
    detail: Any,
    create_calls: Any,
    posts: Any,
    unreadable: str | None = None,
) -> tuple[list[str], list[str]]:
    """``(problems, undecided)`` for an INJECTED loss, judged from the
    operation's DURABLE record plus what the transport saw and how the
    executor ended. Both empty is the only pass: exactly one create call,
    answered and dropped; exactly one sent attempt, recorded ambiguous
    ``RunPodResponseLost`` and resolved ``found``; the one Pod bound by
    reconciliation, never quarantined, no second Pod; the executor ending
    ok / adopted, or holding and the owner since reconciling the POST.
    ``undecided`` (the attempt or the Pod not decided yet, the record
    unreadable) is never a pass and never a retry."""
    problems: list[str] = []
    undecided: list[str] = []
    if create_calls != ["answered"]:
        problems.append(
            f"the transport saw the create calls {create_calls!r}, not exactly one answered POST "
            "— a create call after the dropped answer is a RE-SENT create, even when the "
            "transport's list-before-POST lookup happens to serve it (that lookup is not provider "
            "idempotency)"
        )
    if posts != 1:
        problems.append(f"{posts} create POSTs were handed to the transport, not one")
    if outcome not in ("ok", "hold"):
        problems.append(f"the executor ended {outcome!r}, not ok / hold")
    elif outcome == "ok" and detail != "adopted":
        problems.append(
            f"the executor ended ok / {detail!r}, not ok / 'adopted': it did not bind the Pod by "
            "reconciling the one POST"
        )
    if record is None:
        undecided.append(
            f"the operation's durable record is {unreadable or 'missing'}: nothing can be judged "
            "from it"
        )
        return problems, undecided
    sent = [a for a in record.get("attempts") or [] if a.get("outcome") != "not-sent"]
    first = sent[0] if sent else {}
    if len(sent) != 1:
        problems.append(
            f"the executor recorded {len(sent)} sent create attempts, not one"
            + (": it re-armed and made another create call after attempt 1" if sent else "")
        )
    if first.get("outcome") != "ambiguous" or first.get("cause") != "RunPodResponseLost":
        problems.append(
            f"the executor recorded the dropped answer as {first.get('outcome')!r} / "
            f"{first.get('cause')!r}, not an ambiguous RunPodResponseLost"
        )
    resolution = first.get("resolution")
    if resolution == "absent-verified":
        problems.append(
            "FALSE ABSENCE: attempt 1 was resolved absent-verified although the provider had "
            "accepted that POST — its Pod stayed unlisted past the visibility window "
            "(createReconciliation.visibilityWindowSeconds / minEmptyReads), so the provider's "
            "listing lag is longer than the contract's window: one more read of lag re-sends the "
            "create and runs two paid Pods for one intent"
        )
    elif resolution is None and first.get("outcome") == "ambiguous":
        undecided.append("attempt 1 is not resolved yet (the owner keeps reconciling it)")
    elif resolution != "found":
        problems.append(f"attempt 1 was resolved {resolution!r}, not found")
    pod = record.get("pod") or {}
    if pod.get("id") and pod.get("boundBy") != "reconciliation":
        problems.append(
            f"the Pod was bound by {pod.get('boundBy')!r}, not by reconciling the one POST by "
            "name + tag"
        )
    if record.get("orphans"):
        problems.append(
            f"{len(record['orphans'])} further Pod(s) carrying the S2 tag were detected (orphans)"
        )
    quarantine = record.get("quarantine")
    if quarantine:
        listed = quarantine.get("issues") if isinstance(quarantine, dict) else None
        issues = "; ".join(str(i) for i in (listed or []))[:300]
        problems.append(
            f"the reconciled Pod was quarantined by post-create verification ({issues})"
        )
    state = str(record.get("state"))
    if state in UNDECIDED_STATES:
        undecided.append(f"the operation is still {state}")
    elif state in RECONCILED_STATES:
        if not pod.get("id"):
            problems.append(f"the operation is {state} with no Pod bound")
    elif not quarantine:
        problems.append(f"the operation is {state}, not a reconciled Pod")
    return problems, undecided


def _decide(
    doc: dict[str, Any], problems: list[str], undecided: list[str], judge_command: str
) -> tuple[int, dict[str, Any]]:
    doc["exercised"] = True
    doc["retryPermitted"] = False
    doc["falseAbsence"] = any(p.startswith("FALSE ABSENCE") for p in problems)
    if problems:
        doc["verdict"] = "EXERCISED, FAILED: " + "; ".join(problems)
        return EXIT_REFUSED, doc
    if undecided:
        doc["judgeCommand"] = judge_command
        doc["verdict"] = (
            "EXERCISED, NOT YET JUDGED: the POST left and its answer was dropped, but "
            + "; ".join(undecided)
            + ". S2 has NOT passed. NEVER retry with a fresh idempotency key (the one Pod may be "
            "running): once `supervisor alerts` and `supervisor status` exit 0, judge it from the "
            f"durable record — `{judge_command}` (exit 0 passed, 1 failed, 4 still undecided)"
        )
        return EXIT_EXERCISED_UNJUDGED, doc
    doc["verdict"] = (
        "EXERCISED: the POST left and its answer was dropped; the executor recorded exactly one "
        "sent attempt — ambiguous RunPodResponseLost, resolved found — and bound that one Pod by "
        "reconciliation (name + tag): no second create call, no second Pod"
    )
    return EXIT_EXERCISED, doc


def _judge_command(op_id: str, args: argparse.Namespace) -> str:
    command = (
        f'python3 infra/runpod/drills/p09_s2_lost_response.py --judge {op_id} --state-dir "$STATE"'
    )
    if getattr(args, "receipts_dir", None):
        command += " --receipts-dir <the run's --receipts-dir>"
    return command


def _injected(
    doc: dict[str, Any],
    *,
    outcome: str,
    detail: str,
    client: ResponseDroppingClient,
    store: OperationStore,
    receipts: Path,
    args: argparse.Namespace,
) -> tuple[int, dict[str, Any]]:
    """The loss was injected: judge it from the durable record, and write
    the run record ``--judge`` needs (the ONLY attestation that this
    operation's lost response was the injected one, not a natural loss)."""
    op_id = str((doc.get("fundedOperation") or {}).get("operationId") or "")
    record, unreadable = _read_record(store, op_id)
    problems, undecided = _judge(
        record,
        outcome=outcome,
        detail=detail,
        create_calls=list(client.create_calls),
        posts=client.create_posts,
        unreadable=unreadable,
    )
    code, doc = _decide(doc, problems, undecided, _judge_command(op_id, args))
    if parse_operation_id(op_id) is None:
        doc["runRecord"] = None
        return code, doc
    path = receipts / RUN_RECORD_DIR / f"{op_id}.json"
    try:
        durable_write_json(path, doc)
    except OSError as exc:
        doc["runRecord"] = None
        if code == EXIT_EXERCISED_UNJUDGED:
            doc["verdict"] += (
                f"; the run record could not be written ({type(exc).__name__}), so this run "
                "cannot be judged later: record S2 NOT exercised"
            )
        return code, doc
    doc["runRecord"] = f"{RUN_RECORD_DIR}/{op_id}.json"
    return code, doc


def judge(args: argparse.Namespace) -> tuple[int, dict[str, Any]]:
    """``--judge <operationId>``: the injected-loss verdict of an exit-4 run,
    re-applied to the operation's durable record once the supervisor has
    decided it. Reads the store and the run record only — no provider
    call, no reservation, no spend. Only a run of this script that
    injected the loss (its run record) can be judged: a natural loss never
    is."""
    op_id = str(args.judge).strip()
    if parse_operation_id(op_id) is None:
        return _refused(
            "judge-operation-id-invalid: pass the operationId an exit-4 run printed "
            "(op-<16 hex>-g<generation>)"
        )
    receipts = _receipts_dir(args)
    if receipts is None:
        return _refused("receipts-dir-required: set AIVO_PRIVATE_EVIDENCE_DIR or --receipts-dir")
    refused = _private_paths_refusal(
        (("state-dir", Path(args.state_dir)), ("receipts-dir", receipts))
    )
    if refused is not None:
        return refused
    path = receipts / RUN_RECORD_DIR / f"{op_id}.json"
    try:
        run_doc = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return _refused(
            f"s2-run-record-missing:{op_id}: only an operation whose lost response this script "
            "injected (and recorded) can be judged — a natural loss (exit 3) never is"
        )
    except (OSError, ValueError) as exc:
        return _refused(f"s2-run-record-unreadable:{op_id} ({type(exc).__name__})")
    if (
        not isinstance(run_doc, dict)
        or run_doc.get("scenario") != SCENARIO
        or run_doc.get("lostResponseInjected") is not True
        or (run_doc.get("fundedOperation") or {}).get("operationId") != op_id
    ):
        return _refused(
            f"s2-run-record-mismatch:{op_id}: the run record does not attest an injected loss "
            "for this operation"
        )
    record, unreadable = _read_record(OperationStore(Path(args.state_dir)), op_id)
    if record is None and unreadable is None:
        return _refused(f"operation-record-missing:{op_id}")
    summary = summarize(record)
    doc: dict[str, Any] = {
        "scenario": SCENARIO,
        "mode": "judge",
        "operationId": op_id,
        "budgetAuthority": run_doc.get("budgetAuthority"),
        "outcome": run_doc.get("outcome"),
        "detail": run_doc.get("detail"),
        "createCalls": run_doc.get("createCalls"),
        "createPosts": run_doc.get("createPosts"),
        "lostResponseInjected": True,
        "firstAttempt": ((summary or {}).get("attempts") or [None])[0],
        "fundedOperation": summary,
    }
    problems, undecided = _judge(
        record,
        outcome=run_doc.get("outcome"),
        detail=run_doc.get("detail"),
        create_calls=run_doc.get("createCalls"),
        posts=run_doc.get("createPosts"),
        unreadable=unreadable,
    )
    return _decide(doc, problems, undecided, _judge_command(op_id, args))


def run(
    args: argparse.Namespace,
    *,
    client: ResponseDroppingClient | None = None,
    lifecycle_kwargs: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    """The drill run (``client`` / ``lifecycle_kwargs`` are test seams: a
    loopback provider and a fake clock), or ``--judge`` of an earlier one."""
    if os.environ.get("RUNPOD_POD_ID"):
        return _refused("operator-only-command: never run the drill on a Pod")
    if getattr(args, "judge", None):
        return judge(args)
    if not str(args.budget_authority or "").strip():
        return _refused(
            "budget-authority-required: the drill spends real money; name the approving budget "
            "authority record (p09-funded-operations-drill.json budgetAuthority)"
        )
    if not getattr(args, "config", None):
        return _refused("config-required: pass the pinned S2 drill template with --config")
    if not getattr(args, "budget_ledger", None):
        return _refused("budget-ledger-required: pass the drill's capped ledger")
    receipts = _receipts_dir(args)
    if receipts is None:
        return _refused("receipts-dir-required: set AIVO_PRIVATE_EVIDENCE_DIR or --receipts-dir")
    refused = _private_paths_refusal(
        (
            ("state-dir", Path(args.state_dir)),
            ("budget-ledger", Path(args.budget_ledger)),
            ("receipts-dir", receipts),
        )
    )
    if refused is not None:
        return refused
    try:
        config = load_config_file(args.config)
    except ConfigLoadError as exc:
        return _refused(str(exc))
    client = client if client is not None else ResponseDroppingClient()
    lifecycle = DeploymentLifecycle(
        client,
        receipts,
        budget_ledger=BudgetLedger(Path(args.budget_ledger)),
        operations=OperationStore(Path(args.state_dir)),
        lane="real",
        **(lifecycle_kwargs or {"operation_policy": OperationPolicy.from_contract()}),
    )
    result = lifecycle.create(config)
    operation = (result.receipt or {}).get("fundedOperation") or {}
    attempts = operation.get("attempts") or []
    doc: dict[str, Any] = {
        "scenario": SCENARIO,
        "budgetAuthority": str(args.budget_authority)[:200],
        "outcome": result.outcome,
        "detail": result.detail[:400],
        "posted": client.posted,
        "createPost": client.create_post,
        "createCalls": list(client.create_calls),
        "createPosts": client.create_posts,
        "lostResponseInjected": client.lost_response_injected,
        "firstAttempt": attempts[0] if attempts else None,
        "fundedOperation": operation or None,
        "exercised": False,
        "retryPermitted": False,
    }
    if client.lost_response_injected:
        return _injected(
            doc,
            outcome=result.outcome,
            detail=result.detail,
            client=client,
            store=OperationStore(Path(args.state_dir)),
            receipts=receipts,
            args=args,
        )
    if client.posted:
        cause = _SENT_NOT_INJECTED.get(client.create_post, _SENT_NOT_INJECTED["unknown"])
        doc["verdict"] = (
            f"NOT-EXERCISED: a create POST LEFT and {cause} — this is not the injected loss. "
            "A paid Pod may exist: NEVER retry with a fresh idempotency key. Let the executor / "
            "resident supervisor reconcile and settle this operation (`supervisor alerts` and "
            "`supervisor status` exit 0), record S2 as not exercised, and decide any rerun "
            "under the budget authority"
        )
        return EXIT_NOT_EXERCISED_NO_RETRY, doc
    if "served-by-lookup" in client.create_calls:
        doc["verdict"] = (
            "NOT-EXERCISED: no create POST left — the transport's lookup found a live Pod "
            "already carrying this intent's tag, and that Pod now runs under the operation. "
            "Do NOT retry with a fresh idempotency key (a second paid Pod would run beside it): "
            "terminate it through the operation and let the supervisor settle it first"
        )
        return EXIT_NOT_EXERCISED_NO_RETRY, doc
    blockers = _retry_blockers(
        operation,
        OperationStore(Path(args.state_dir)),
        BudgetLedger(Path(args.budget_ledger)),
        config.name,
    )
    if blockers:
        doc["retryBlockers"] = blockers[:10]
        doc["verdict"] = (
            "NOT-EXERCISED: no create POST left, but a retry is NOT permitted: "
            + "; ".join(blockers[:5])
            + ". Let the resident supervisor close it, then decide under the budget authority"
        )
        return EXIT_NOT_EXERCISED_NO_RETRY, doc
    doc["retryPermitted"] = True
    doc["verdict"] = (
        "NOT-EXERCISED: no create POST left (blocked before the POST, or refused before a byte "
        "was sent) and the operation closed with nothing created and its reservation released. "
        "Retry once with a fresh idempotency key; abort the drill if it happens again"
    )
    return EXIT_NOT_EXERCISED, doc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--config", help="the pinned S2 drill template (required for a run)")
    parser.add_argument("--state-dir", required=True, help="the resident supervisor's store")
    parser.add_argument("--budget-ledger", help="the drill's capped ledger (required for a run)")
    parser.add_argument("--receipts-dir", help="default $AIVO_PRIVATE_EVIDENCE_DIR/runpod-receipts")
    parser.add_argument(
        "--budget-authority",
        help="the approving budget-authority record (required; the drill spends real money)",
    )
    parser.add_argument(
        "--judge",
        metavar="OPERATION_ID",
        help="judge an exit-4 run from its durable record (reads files only, spends nothing)",
    )
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:
        # argparse exits 2 on a usage error, and exit 2 here means "no POST
        # left, a retry is permitted": a mistyped flag never reads as that
        return 0 if exc.code in (0, None) else EXIT_REFUSED
    code, doc = run(args)
    print(json.dumps(doc, indent=2, sort_keys=True))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
