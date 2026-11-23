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
  # explicitly re-sign the latest rung after an attestation update:
  python ml\\scripts\\review_rung.py --slug omni-edu-9b --resign-last --reviewer you@example.com --archive-dir "$env:TEMP\\aivo-approval-archive"
"""

from __future__ import annotations

import argparse
import json
import os
import shlex
import shutil
import subprocess
import sys
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.approvals import verify_ladder  # noqa: E402

#: snapshot approvalState -> the rung file that advances it
NEXT_RUNG_FILE = {
    "metadata_unverified": "01-security.json",
    "security_reviewed": "02-legal.json",
    "license_reviewed": "03-educational.json",
    "benchmark_qualified": "04-release.json",
}

RUNG_FILE_BY_TO_STATE = {
    "security_reviewed": "01-security.json",
    "license_reviewed": "02-legal.json",
    "benchmark_qualified": "03-educational.json",
    "approved_for_adaptation": "04-release.json",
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


def _resign_last_rung(
    *,
    rung_dir: Path,
    snapshot_path: Path,
    snapshot: dict,
    args: argparse.Namespace,
) -> int:
    approvals = snapshot.get("approvals")
    if not isinstance(approvals, list) or not approvals:
        return fail("there is no signed rung to re-sign.")
    if not args.archive_dir:
        return fail("--resign-last requires --archive-dir outside the repository.")
    archive_dir = Path(args.archive_dir).expanduser().resolve()
    if archive_dir == REPO_ROOT.resolve() or archive_dir.is_relative_to(REPO_ROOT.resolve()):
        return fail("--archive-dir must resolve outside the repository.")

    original_embedded = approvals[-1]
    if not isinstance(original_embedded, dict):
        return fail("the last snapshot approval is malformed.")
    to_state = str(original_embedded.get("toState", ""))
    record_name = RUNG_FILE_BY_TO_STATE.get(to_state)
    if record_name is None:
        return fail(f"the last approval has unsupported toState {to_state!r}.")
    record_path = rung_dir / record_name
    if not record_path.is_file():
        return fail(f"{record_path} not found — the last rung file is missing.")
    original_record_bytes = record_path.read_bytes()
    original_snapshot_bytes = snapshot_path.read_bytes()
    try:
        original_record = json.loads(original_record_bytes.decode("utf-8"))
    except json.JSONDecodeError as exc:
        return fail(f"{record_path.name} is not valid JSON ({exc}).")
    if not isinstance(original_record, dict):
        return fail(f"{record_path.name} must contain a JSON object.")
    if original_record != original_embedded:
        return fail(
            "the last signed rung file does not exactly match the snapshot's embedded approval."
        )
    if snapshot.get("approvalState") != to_state:
        return fail(
            "only the current last rung can be re-signed; the snapshot state does not match it."
        )

    verdict = verify_ladder(snapshot)
    if not verdict.signature_verifiable or verdict.structural_issues or verdict.signature_issues:
        return fail(
            "the existing signed ladder cannot be verified in this shell; "
            f"structural={verdict.structural_issues}, signatures={verdict.signature_issues}"
        )
    if verdict.verified_state != to_state:
        return fail(f"the verified ladder ends at {verdict.verified_state!r}, not {to_state!r}.")

    old_reviewer = str(original_record.get("reviewer", "")).strip()
    reviewer = (
        args.reviewer or input(f"confirm re-signing reviewer identity [{old_reviewer}]: ")
    ).strip()
    if reviewer.casefold() != old_reviewer.casefold():
        return fail("re-signing must be confirmed by the original reviewer identity.")
    if not any(
        key.startswith("AIVO_TRAINING_RECEIPT_KEY_V") and value for key, value in os.environ.items()
    ):
        return fail(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> is set in THIS shell. Export the active "
            "key in the original reviewer's own shell and re-run."
        )

    try:
        archive_dir.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        return fail(f"cannot create the re-sign archive directory {archive_dir}: {exc}")
    archive_tag = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid4().hex[:8]
    archive_slug = (
        "".join(char if char.isalnum() or char in "-_." else "_" for char in args.slug).strip("._")
        or "candidate"
    )
    archived_record = archive_dir / f"{archive_slug}-{record_name}.{archive_tag}.superseded.json"
    archived_snapshot = archive_dir / f"{archive_slug}-00-snapshot.{archive_tag}.superseded.json"
    if archived_record.exists() or archived_snapshot.exists():
        return fail(
            "the re-sign archive destination already exists; choose another archive directory."
        )

    print(
        f"\nre-signing the last {original_record.get('reviewKind')} rung "
        f"({original_record.get('fromState')} -> {to_state}) as {old_reviewer}."
    )
    print("The prior signed rung and snapshot will be archived outside the repository.")

    with tempfile.TemporaryDirectory(prefix=".resign-rung-", dir=rung_dir) as temp_name:
        temp_dir = Path(temp_name)
        staged_record = temp_dir / record_name
        staged_snapshot = temp_dir / "00-snapshot.json"

        updated_record = dict(original_record)
        updated_record["signature"] = None
        resigned_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        updated_record["decidedAt"] = resigned_at
        staged_record.write_text(
            json.dumps(updated_record, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )

        rolled_back = dict(snapshot)
        rolled_back["approvalState"] = str(original_record.get("fromState", ""))
        rolled_back["approvals"] = approvals[:-1]
        staged_snapshot.write_text(
            json.dumps(rolled_back, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )

        if not open_in_editor(staged_record, args.editor):
            return 1
        try:
            updated_record = json.loads(staged_record.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            return fail(f"{record_name} is not valid JSON after editing ({exc}).")

        immutable_fields = set(original_record) - {"signature", "decidedAt", "rationale"}
        if (
            set(updated_record) != set(original_record)
            or any(updated_record.get(key) != original_record.get(key) for key in immutable_fields)
            or updated_record.get("decidedAt") != resigned_at
        ):
            return fail(
                "re-signing may change only the rationale; reviewer and rung bindings must stay fixed."
            )
        if updated_record.get("signature") is not None:
            return fail("the staged re-sign record must not contain a signature.")
        if (
            str(updated_record.get("rationale", "")).strip()
            == str(original_record.get("rationale", "")).strip()
        ):
            return fail(
                "the rationale was not updated; refusing to re-sign an unchanged attestation."
            )
        stale = [
            marker
            for marker in PLACEHOLDER_MARKERS
            if marker in str(updated_record.get("rationale", ""))
        ]
        if stale:
            return fail(
                f"the rationale still carries placeholder text ({', '.join(stale)}); "
                "replace it with the reviewer's own updated attestation."
            )

        sign_proc = subprocess.run(  # noqa: S603 — fixed argv over repo-local scripts, no shell
            [
                sys.executable,
                str(ML_ROOT / "scripts" / "sign_approval.py"),
                "--record",
                str(staged_record),
                "--snapshot",
                str(staged_snapshot),
            ],
            check=False,
        )
        if sign_proc.returncode != 0:
            return sign_proc.returncode

        apply_proc = subprocess.run(  # noqa: S603 — fixed argv over repo-local scripts, no shell
            [
                sys.executable,
                str(ML_ROOT / "scripts" / "acquire_base_model.py"),
                "approve",
                "--snapshot",
                str(staged_snapshot),
                "--record",
                str(staged_record),
                "--out",
                str(staged_snapshot),
            ],
            check=False,
        )
        if apply_proc.returncode != 0:
            return apply_proc.returncode

        final_record = json.loads(staged_record.read_text(encoding="utf-8"))
        final_snapshot = json.loads(staged_snapshot.read_text(encoding="utf-8"))
        final_verdict = verify_ladder(final_snapshot)
        final_approvals = final_snapshot.get("approvals")
        if (
            final_snapshot.get("approvalState") != to_state
            or final_verdict.verified_state != to_state
            or final_verdict.structural_issues
            or final_verdict.signature_issues
            or not isinstance(final_approvals, list)
            or not final_approvals
            or final_approvals[-1] != final_record
        ):
            return fail(
                "the re-signed output did not pass ladder verification; originals were not changed."
            )

        try:
            archived_record.write_bytes(original_record_bytes)
            archived_snapshot.write_bytes(original_snapshot_bytes)
        except OSError as exc:
            return fail(f"could not archive the prior signed files; originals are unchanged: {exc}")
        try:
            os.replace(staged_record, record_path)
            os.replace(staged_snapshot, snapshot_path)
        except OSError as exc:
            record_path.write_bytes(original_record_bytes)
            snapshot_path.write_bytes(original_snapshot_bytes)
            return fail(
                f"could not install the re-signed files ({exc}); originals restored from the archive."
            )

    print(f"\nlast rung re-signed and verified — snapshot remains {to_state!r}.")
    print(f"superseded files archived at {archive_dir}")
    print("NEXT: commit both files, then clear your key:")
    print(f"  git add {record_path} {snapshot_path}")
    loaded = sorted(
        key
        for key, value in os.environ.items()
        if key.startswith("AIVO_TRAINING_RECEIPT_KEY_V") and value
    )
    for name in loaded or ["AIVO_TRAINING_RECEIPT_KEY_V<N>"]:
        print(f"  unset {name}   (bash)  /  Remove-Item Env:{name}   (PowerShell)")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--slug", default="qwen2.5-7b-instruct")
    ap.add_argument("--approvals-dir", default=str(ML_ROOT / "approvals"))
    ap.add_argument("--reviewer", default=None)
    ap.add_argument("--editor", default=None, help='e.g. "code --wait"')
    ap.add_argument(
        "--resign-last",
        action="store_true",
        help="edit and re-sign the latest rung as its original reviewer",
    )
    ap.add_argument(
        "--archive-dir",
        default=None,
        help="required for --resign-last; must be outside the repository",
    )
    args = ap.parse_args(argv)

    rung_dir = Path(args.approvals_dir) / args.slug
    snapshot_path = rung_dir / "00-snapshot.json"
    if not snapshot_path.exists():
        return fail(f"{snapshot_path} not found — has acquisition produced a snapshot document?")
    snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    if args.resign_last:
        return _resign_last_rung(
            rung_dir=rung_dir,
            snapshot_path=snapshot_path,
            snapshot=snapshot,
            args=args,
        )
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
