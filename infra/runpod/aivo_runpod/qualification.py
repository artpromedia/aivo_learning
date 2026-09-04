"""Qualification step records, the §12 decision rule and the checklist
rendering for the CC-02 evidence bundle.

Every step writes ONE record with a status from the fixed vocabulary
(PASS / FAIL / HOLD / BLOCKED_REAL_ENV / NOT_APPLICABLE), the exact
command that produced (or would produce) it, and the host role. The
decision rule is the checklist's: the Pod is PASS only when every
mandatory gate is PASS on a real Pod; a local rehearsal, an estimate or
a skipped step can never make it PASS. Stdlib-only.
"""

from __future__ import annotations

import json
import os
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

STATUSES: tuple[str, ...] = ("PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE")
EXIT_CODES: dict[str, int] = {
    "PASS": 0,
    "NOT_APPLICABLE": 0,
    "FAIL": 1,
    "BLOCKED_REAL_ENV": 2,
    "HOLD": 3,
}

#: (step id, checklist section, output file, mandatory-for-training).
STEPS: tuple[tuple[str, str, str, bool], ...] = (
    ("control-plane", "§2", "runpod-pod-qualification.redacted.json", True),
    ("probe", "§3", "environment-probe.redacted.json", True),
    ("storage", "§4", "storage-persistence.json", True),
    ("image", "§5", "image-supply-chain.json", True),
    ("repo-tests", "§6", "repository-verification.json", True),
    ("capacity", "§7", "capacity-probe.json", True),
    ("dry-run", "§7", "qlora-dry-run-receipt.json", True),
    ("smoke", "§8", "smoke-campaign-receipt.json", True),
    ("recovery", "§4/§8", "recovery-test.json", True),
    ("security", "§9", "security-identity-checks.json", True),
    ("cost", "§10", "cost-lifecycle-evidence.json", True),
)

#: Checklist §1 gates → the steps that evidence them.
GATES: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("Pod identity and actual configuration measured", "PASS", ("control-plane",)),
    ("GPU type/count/VRAM measured", "PASS", ("probe",)),
    ("Driver/CUDA/PyTorch compatibility", "PASS", ("probe",)),
    ("Persistent checkpoint storage", "PASS", ("storage", "recovery")),
    ("Immutable image digest", "PASS", ("image",)),
    ("Separate training/serving identities", "PASS", ("security",)),
    ("Object-store read/write and verification", "PASS", ("storage",)),
    ("Repository/model-program tests", "PASS", ("repo-tests",)),
    ("Capacity probe", "VERIFIED_FIT", ("capacity",)),
    ("QLoRA dry run", "PASS", ("dry-run",)),
    ("Bounded smoke campaign", "PASS", ("smoke",)),
    ("Cancel/restart/resume/recover", "PASS", ("recovery", "smoke")),
    ("Spend and idle controls", "PASS", ("cost", "control-plane")),
    ("Production inference readiness", "NOT_APPLICABLE", ()),
)


def now_utc() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


#: The only directory roots whose paths are evidence: the Pod's mounts.
POD_MOUNT_ROOTS: tuple[str, ...] = ("/workspace", "/models", "/runpod-volume")
CHECKPOINT_DIR_PLACEHOLDER = "<checkpoint-dir>"


def evidence_path(path: str | Path, host_role: str) -> str:
    """A machine path is never evidence. On a Pod the checkpoint directory IS
    the checklist's mount path (``/workspace/checkpoints``) and is kept;
    anywhere else (a rehearsal host, a temp dir) it is recorded as
    ``<checkpoint-dir>``."""
    text = str(path)
    if host_role == "pod" and any(
        text == root or text.startswith(root + "/") for root in POD_MOUNT_ROOTS
    ):
        return text
    return CHECKPOINT_DIR_PLACEHOLDER


def sign_if_possible(payload: dict[str, Any], signer: str) -> dict[str, Any]:
    """HMAC-sign with the training receipt keyring when configured; otherwise
    record UNSIGNED with the reason (an unsigned record is never PASS
    evidence for a signed gate)."""
    ml_src = Path(__file__).resolve().parents[3] / "ml" / "src"
    if str(ml_src) not in sys.path:
        sys.path.insert(0, str(ml_src))
    body = {k: v for k, v in payload.items() if k not in ("signature", "unsigned")}
    try:
        from aivo_ml.acquisition.receipts import SigningRequired, sign_document

        try:
            return {**body, "signature": sign_document(body, signer)}
        except SigningRequired:
            return {
                **body,
                "signature": None,
                "unsigned": "no AIVO_TRAINING_RECEIPT_KEY_V<N> configured",
            }
    except ImportError:
        return {**body, "signature": None, "unsigned": "signer unavailable"}


def step_record(
    step: str,
    status: str,
    detail: str,
    command: str,
    host_role: str,
    **extra: Any,
) -> dict[str, Any]:
    if status not in STATUSES:
        raise ValueError(f"unknown-status:{status}")
    if status == "PASS" and host_role != "pod":
        # A local rehearsal can never PASS a real-environment gate.
        status = "BLOCKED_REAL_ENV"
        detail = f"local rehearsal measured; not Pod evidence — {detail}"
    section = next((s for s, _, _, _ in STEPS if s == step), None)
    return {
        "kind": "runpod-qualification-step",
        "step": step,
        "checklistSection": next((sec for s, sec, _, _ in STEPS if s == step), None)
        if section
        else None,
        "status": status,
        "detail": detail,
        "command": command,
        "hostRole": host_role,
        "at": now_utc(),
        **extra,
    }


def write_record(out_dir: Path, filename: str, record: dict[str, Any], signer: str) -> Path:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    signed = sign_if_possible(record, signer)
    path = out_dir / filename
    path.write_text(json.dumps(signed, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return path


def load_records(out_dir: Path) -> dict[str, dict[str, Any]]:
    records: dict[str, dict[str, Any]] = {}
    for step, _, filename, _ in STEPS:
        path = Path(out_dir) / filename
        if path.is_file():
            try:
                records[step] = json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                records[step] = {"step": step, "status": "FAIL", "detail": "unreadable record"}
    return records


def decide(records: dict[str, dict[str, Any]], host_role: str) -> tuple[str, list[str]]:
    """§12: PASS only when every mandatory step is PASS on a real Pod."""
    reasons: list[str] = []
    statuses: dict[str, str] = {}
    for step, _, _, mandatory in STEPS:
        record = records.get(step)
        status = str(record.get("status")) if record else "HOLD"
        statuses[step] = status
        if not record:
            reasons.append(f"{step}:not-run")
        elif status != "PASS" and mandatory:
            reasons.append(f"{step}:{status}")
    if host_role != "pod":
        reasons.append("host-role:local-rehearsal")
    if any(s == "FAIL" for s in statuses.values()):
        return "FAIL", reasons
    if not reasons:
        return "PASS", reasons
    if any(s == "BLOCKED_REAL_ENV" for s in statuses.values()) or host_role != "pod":
        return "BLOCKED_REAL_ENV", reasons
    return "HOLD", reasons


def build_summary(
    out_dir: Path,
    host_role: str,
    base_sha: str,
    started_at: str,
    halted_at_step: str | None = None,
    run_head_sha: str | None = None,
) -> dict[str, Any]:
    records = load_records(out_dir)
    decision, reasons = decide(records, host_role)
    gates: list[dict[str, Any]] = []
    for gate, required, steps in GATES:
        if not steps:
            gates.append(
                {
                    "gate": gate,
                    "required": required,
                    "status": "NOT_APPLICABLE",
                    "steps": [],
                    "detail": "a training Pod is not an HA serving topology",
                }
            )
            continue
        step_statuses = [str(records.get(s, {}).get("status", "HOLD")) for s in steps]
        if "FAIL" in step_statuses:
            status = "FAIL"
        elif all(s == "PASS" for s in step_statuses):
            status = "PASS"
        elif "BLOCKED_REAL_ENV" in step_statuses:
            status = "BLOCKED_REAL_ENV"
        else:
            status = "HOLD"
        if gate == "Capacity probe" and status == "PASS":
            status = "PASS" if records.get("capacity", {}).get("verifiedFit") else "FAIL"
        gates.append({"gate": gate, "required": required, "status": status, "steps": list(steps)})
    return {
        "kind": "runpod-pod-qualification-summary",
        "baseSha": base_sha,
        "runHeadSha": run_head_sha or base_sha,
        "hostRole": host_role,
        "startedAt": started_at,
        "finishedAt": now_utc(),
        "decision": decision,
        "decisionReasons": reasons,
        "haltedAtStep": halted_at_step,
        "productionInferenceReady": False,
        "gates": gates,
        "steps": {
            step: {
                "status": records.get(step, {}).get("status", "HOLD"),
                "detail": records.get(step, {}).get("detail", "not run in this invocation"),
                "command": records.get(step, {}).get("command"),
                "file": filename,
            }
            for step, _, filename, _ in STEPS
        },
        "decisionRule": "PASS only when every mandatory step is PASS on a real Pod (hostRole=pod); "
        "any FAIL halts; estimates, local rehearsals, unsigned records and skipped steps never PASS.",
    }


def render_checklist_markdown(summary: dict[str, Any], operator_commands: dict[str, str]) -> str:
    lines = [
        "# RunPod Training Pod — Security, Cost and Lifecycle Checklist (CC-02)",
        "",
        f"- **Base SHA:** `{summary['baseSha']}`",
        f"- **Host role:** `{summary['hostRole']}` (only `pod` can produce PASS for a Pod gate)",
        f"- **Run:** {summary['startedAt']} → {summary['finishedAt']}",
        f"- **Decision (§12):** **{summary['decision']}**",
        "- Vocabulary: `PASS` `FAIL` `HOLD` `BLOCKED_REAL_ENV` `NOT_APPLICABLE` only. A local"
        " rehearsal, an estimate, an unsigned record or a skipped step is never `PASS`.",
        "",
        "## 1. Qualification status record (checklist §1)",
        "",
        "| Gate | Required | Status | Evidence step(s) |",
        "|---|---:|---|---|",
    ]
    for gate in summary["gates"]:
        lines.append(
            f"| {gate['gate']} | {gate['required']} | `{gate['status']}` | {', '.join(gate['steps']) or '—'} |"
        )
    lines += [
        "",
        "## 2. Steps (checklist §2 to §10) with the exact command",
        "",
        "| Step | Section | Status | Detail | Command | Record |",
        "|---|---|---|---|---|---|",
    ]
    for step, section, filename, _ in STEPS:
        row = summary["steps"][step]
        command = row.get("command") or operator_commands.get(step, "")
        detail = str(row.get("detail", "")).replace("|", "\\|")
        lines.append(
            f"| {step} | {section} | `{row['status']}` | {detail} | `{command}` | `{filename}` |"
        )
    lines += [
        "",
        "## 3. Decision reasons",
        "",
    ]
    lines += [f"- {r}" for r in summary["decisionReasons"]] or ["- none"]
    if summary.get("haltedAtStep"):
        lines += ["", f"**Halted at step `{summary['haltedAtStep']}` (FAIL refuses to proceed).**"]
    lines += [
        "",
        "## 4. Production inference readiness",
        "",
        "`NOT_APPLICABLE` — a training Pod is not an HA serving topology. Production serving needs"
        " separate immutable inference replicas, a real model bundle, load/quality/safety/privacy/"
        "isolation tests, failover, rollback, kill switch and canary evidence (CC-36).",
        "",
    ]
    return "\n".join(lines)


def environ_presence(names: tuple[str, ...]) -> dict[str, bool]:
    return {name: bool(os.environ.get(name)) for name in names}
