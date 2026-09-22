"""Signing-identity preflight — is the POLICY's active signing key present and clean?

Reads ``ml/approvals/signing-policy.json`` (names/versions only, no key
material), inspects the process environment for each keyring's
``<envPrefix><N>`` variables and prints a diagnostics report that carries
env NAMES, versions and statuses ONLY — never a value, never a length.
Replaces the old ``secrets.AIVO_TRAINING_RECEIPT_KEY_V1 != ''`` workflow
preflight, which stayed green (or red) on a version two rotations stale.

Exit codes (the house vocabulary; qualify_pod.py uses the same):
  0  PASS               every requested keyring's active key is present and clean
  1  FAIL               a prohibited key is present: test-pattern value, shorter than
                        the policy minimum, or an unknown version (real/ci context)
  2  BLOCKED_REAL_ENV   the active key is absent — the exact ``gh secret set <NAME>``
                        command is printed; nothing signs, nothing is faked
  4  refused            bad arguments or an invalid policy document

Usage:
  python3 ml/scripts/check_signing_identity.py \\
      --policy ml/approvals/signing-policy.json --context ci --keyring training-receipt \\
      [--out FILE] [--summary FILE]      # FILE receives the same names-only report

``--context test`` never fails on a synthetic key (the report still names
it); it exists so a smoke lane can diagnose without pretending to be real.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.signing_policy import (  # noqa: E402
    DEFAULT_POLICY_PATH,
    EXECUTION_CONTEXTS,
    SigningPolicy,
    SigningPolicyInvalid,
    blocking_issues,
    report_verdict,
    signing_identity_report,
)

EXIT_PASS = 0
EXIT_FAIL = 1
EXIT_BLOCKED = 2
EXIT_REFUSED = 4


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> None:  # type: ignore[override]
        raise ValueError(message)


def _markdown_summary(report: dict, verdict: str, context: str) -> str:
    lines = [f"## Signing identity preflight — {verdict}", "", f"context: `{context}`", ""]
    lines.append("| keyring | active env | present | verify-only | retired | status | issues |")
    lines.append("|---|---|---|---|---|---|---|")
    for name, entry in report.items():
        lines.append(
            f"| {name} | `{entry['activeEnv']}` | {entry['present'] or '—'} | "
            f"{entry['verifyOnlyPresent'] or '—'} | {entry['retiredPresent'] or '—'} | "
            f"{entry['status']} | {', '.join(entry['issues']) or '—'} |"
        )
    commands = [e["operatorCommand"] for e in report.values() if e.get("operatorCommand")]
    if commands:
        lines += ["", "Operator commands to unblock (values never in argv/logs):", "```"]
        lines += commands
        lines.append("```")
    lines.append("")
    return "\n".join(lines)


def main(argv: list[str] | None = None, env: dict[str, str] | None = None) -> int:
    ap = _Parser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--policy", default=str(DEFAULT_POLICY_PATH))
    ap.add_argument("--context", choices=EXECUTION_CONTEXTS, default="real")
    ap.add_argument(
        "--keyring",
        action="append",
        default=None,
        help="policy keyring name (repeatable); default: every keyring in the policy",
    )
    ap.add_argument("--out", help="write the names-only JSON report here")
    ap.add_argument("--summary", help="append a markdown summary here (e.g. $GITHUB_STEP_SUMMARY)")
    ap.add_argument("--quiet", action="store_true")
    try:
        args = ap.parse_args(argv)
    except ValueError as exc:
        print(f"refused: {exc}", file=sys.stderr)
        return EXIT_REFUSED

    try:
        policy = SigningPolicy.load(args.policy)
    except SigningPolicyInvalid as exc:
        print("refused: signing policy invalid: " + "; ".join(exc.args[0]), file=sys.stderr)
        return EXIT_REFUSED
    except (OSError, ValueError) as exc:
        print(f"refused: signing policy unreadable ({type(exc).__name__})", file=sys.stderr)
        return EXIT_REFUSED

    source = env if env is not None else dict(os.environ)
    try:
        report = signing_identity_report(source, policy, args.keyring)
    except ValueError as exc:
        print(f"refused: {exc}", file=sys.stderr)
        return EXIT_REFUSED

    verdict = report_verdict(report)
    if args.context == "test" and verdict == "FAIL":
        # a synthetic key is legitimate in a test lane; the report still names it
        verdict = "PASS"
    document = {
        "kind": "aivo.signing-identity-report/1",
        "policy": {
            "kind": policy.kind,
            "policyVersion": policy.policy_version,
            "path": args.policy,
        },
        "context": args.context,
        "verdict": verdict,
        "issues": blocking_issues(report),
        "keyrings": report,
        "note": "names, versions and statuses only — no key value or length appears anywhere",
    }
    rendered = json.dumps(document, indent=2, sort_keys=True)
    if not args.quiet:
        print(rendered)
        print(f"signing-identity: {verdict}")
    if args.out:
        Path(args.out).write_text(rendered + "\n", encoding="utf-8")
    if args.summary:
        with open(args.summary, "a", encoding="utf-8") as handle:
            handle.write(_markdown_summary(report, verdict, args.context))
    if verdict == "PASS":
        return EXIT_PASS
    if verdict == "BLOCKED_REAL_ENV":
        return EXIT_BLOCKED
    return EXIT_FAIL


if __name__ == "__main__":
    sys.exit(main())
