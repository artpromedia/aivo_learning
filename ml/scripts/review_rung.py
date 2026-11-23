"""Walk ONE reviewer through signing ONE approval rung, end to end.

A convenience wrapper that decides NOTHING: it finds the next rung from the
snapshot's current approvalState, stamps the reviewer identity + decidedAt
into the draft, opens the rationale in the reviewer's editor so the text is
genuinely theirs, then chains the two governed CLIs unchanged —
sign_approval.py (fails closed without AIVO_TRAINING_RECEIPT_KEY_V<N>,
prints the claim, asks for 'sign') and acquire_base_model.py approve
(verifies the signature and separation of duties before advancing the
snapshot). Every refusal those tools make still applies.

Usage:
  # each reviewer, in their own shell, with the ACTIVE key exported
  # (training-receipt activeVersion in ml/approvals/signing-policy.json;
  # confirm with ml/scripts/check_signing_identity.py --context real):
  python ml/scripts/review_rung.py --slug qwen3.8-27b
  # optional: --reviewer you@example.com   (otherwise prompted)
  #           --editor "code --wait"       (otherwise notepad / $EDITOR)
"""

from __future__ import annotations

import argparse
import json
import os
import shlex
import shutil
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]

#: snapshot approvalState -> the rung file that advances it
NEXT_RUNG_FILE = {
    "metadata_unverified": "01-security.json",
    "security_reviewed": "02-legal.json",
    "license_reviewed": "03-educational.json",
    "benchmark_qualified": "04-release.json",
}

PLACEHOLDER_MARKERS = ("DRAFT -", "REQUIRED -", "REVIEWER-SETS")


def fail(msg: str) -> int:
    print(f"REFUSED: {msg}", file=sys.stderr)
    return 1


def open_in_editor(path: Path, editor_override: str | None) -> bool:
    if editor_override:
        cmd = [*shlex.split(editor_override), str(path)]
    elif os.environ.get("EDITOR"):
        cmd = [*shlex.split(os.environ["EDITOR"]), str(path)]
    elif os.name == "nt":
        cmd = ["notepad", str(path)]
    else:
        cmd = ["nano", str(path)]
    # Windows CreateProcess ignores PATHEXT, so a bare `code` never finds code.cmd.
    executable = shutil.which(cmd[0])
    if executable is None:
        print(
            f"REFUSED: editor {cmd[0]!r} was not found on PATH — pass --editor with an "
            "installed editor (e.g. --editor notepad) or set EDITOR, then re-run.",
            file=sys.stderr,
        )
        return False
    cmd[0] = executable
    print(f"opening {path.name} — edit the rationale, save, and CLOSE the editor to continue…")
    subprocess.run(cmd, check=False)  # noqa: S603 — reviewer's own editor over their own file
    return True


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--slug", default="qwen2.5-7b-instruct")
    ap.add_argument("--approvals-dir", default=str(ML_ROOT / "approvals"))
    ap.add_argument("--reviewer", default=None)
    ap.add_argument("--editor", default=None, help='e.g. "code --wait"')
    args = ap.parse_args(argv)

    rung_dir = Path(args.approvals_dir) / args.slug
    snapshot_path = rung_dir / "00-snapshot.json"
    if not snapshot_path.exists():
        return fail(f"{snapshot_path} not found — has acquisition produced a snapshot document?")
    snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    state = str(snapshot.get("approvalState"))

    if state == "approved_for_adaptation":
        print("ladder complete: the snapshot is already approved_for_adaptation.")
        return 0
    if state not in NEXT_RUNG_FILE:
        return fail(f"snapshot approvalState {state!r} has no next rung (rejected is terminal).")

    record_path = rung_dir / NEXT_RUNG_FILE[state]
    if not record_path.exists():
        return fail(f"{record_path} not found — the rung draft is missing.")
    try:
        record = json.loads(record_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return fail(
            f"{record_path.name} is not valid JSON ({exc}) — a previous edit broke it. "
            "Fix the syntax (the rationale must be ONE quoted string; use \\n for "
            "line breaks) and re-run."
        )
    if record.get("signature") is not None:
        print(f"{record_path.name} is already signed — skipping to the apply step.")
    else:
        # identity + separation-of-duties pre-check (the approve step re-enforces)
        reviewer = (args.reviewer or input("your reviewer identity (e.g. email): ")).strip()
        if not reviewer:
            return fail("empty reviewer identity.")
        prior = {str(a.get("reviewer", "")).strip().lower() for a in snapshot.get("approvals", [])}
        if reviewer.lower() in prior:
            return fail(
                f"{reviewer} already signed another rung of this snapshot — "
                "four DISTINCT humans are required."
            )
        record["reviewer"] = reviewer
        record["decidedAt"] = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        record_path.write_text(
            json.dumps(record, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )

        print(f"\nrung: {record['reviewKind']}  ({record['fromState']} -> {record['toState']})")
        if not open_in_editor(record_path, args.editor):
            return 1

        # a hand edit can break the JSON — reopen instead of crashing
        while True:
            try:
                record = json.loads(record_path.read_text(encoding="utf-8"))
                break
            except json.JSONDecodeError as exc:
                print(
                    f"\n{record_path.name} is not valid JSON after your edit: {exc}\n"
                    "The rationale must stay ONE quoted string — for line breaks type \\n "
                    "inside the quotes; don't paste raw multi-line text.\n"
                )
                answer = input("press Enter to reopen the editor (or type 'abort'): ").strip()
                if answer.lower() == "abort":
                    return fail("aborted with invalid JSON — fix the file and re-run.")
                if not open_in_editor(record_path, args.editor):
                    return 1
        rationale = str(record.get("rationale", ""))
        stale = [
            m for m in PLACEHOLDER_MARKERS if m in rationale or m in str(record.get("reviewer", ""))
        ]
        if stale:
            return fail(
                f"the record still carries placeholder text ({', '.join(stale)}) — "
                "the rationale must be the reviewer's own verified judgment."
            )

        # sign_approval.py signs with the highest AIVO_TRAINING_RECEIPT_KEY_V<N>
        # present (V1 is retired); refuse early with a clear message if none is set
        if not any(
            k.startswith("AIVO_TRAINING_RECEIPT_KEY_V") and v for k, v in os.environ.items()
        ):
            return fail(
                "no AIVO_TRAINING_RECEIPT_KEY_V<N> is set in THIS shell. Export the active "
                "key (from Vault) and re-run — the edited draft is saved, nothing is lost."
            )
        proc = subprocess.run(  # noqa: S603 — fixed argv over repo-local scripts, no shell
            [
                sys.executable,
                str(ML_ROOT / "scripts" / "sign_approval.py"),
                "--record",
                str(record_path),
                "--snapshot",
                str(snapshot_path),
            ],
            check=False,
        )
        if proc.returncode != 0:
            return proc.returncode

    proc = subprocess.run(  # noqa: S603 — fixed argv over repo-local scripts, no shell
        [
            sys.executable,
            str(ML_ROOT / "scripts" / "acquire_base_model.py"),
            "approve",
            "--snapshot",
            str(snapshot_path),
            "--record",
            str(record_path),
            "--out",
            str(snapshot_path),
        ],
        check=False,
    )
    if proc.returncode != 0:
        return proc.returncode

    new_state = json.loads(snapshot_path.read_text(encoding="utf-8")).get("approvalState")
    print(f"\nrung applied — snapshot is now {new_state!r}.")
    print("NEXT: commit both files, then clear your key:")
    print(f"  git add {record_path} {snapshot_path}")
    print(f'  git commit -m "chore(ml): sign {record["reviewKind"]} rung for {args.slug}"')
    loaded = sorted(
        k for k, v in os.environ.items() if k.startswith("AIVO_TRAINING_RECEIPT_KEY_V") and v
    )
    for name in loaded or ["AIVO_TRAINING_RECEIPT_KEY_V<N>"]:
        print(f"  unset {name}   (bash)  /  Remove-Item Env:{name}   (PowerShell)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
