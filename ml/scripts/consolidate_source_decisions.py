"""Consolidate discovery into a human-approved acquisition plan (CC-23).

    python ml/scripts/consolidate_source_decisions.py consolidate \\
        --cards docs/aivo-model-program/evidence/cc-13/source-cards [--cards …] \\
        --out docs/aivo-model-program/evidence/cc-23 \\
        (--previous-ledger <last committed source-decision-ledger.json> | --first-ledger) \\
        [--discovery-root docs/aivo-model-program/evidence] [--matrix TRAINING_DATA_SOURCE_MATRIX.csv] \\
        [--now RFC3339] [--base-sha SHA] [--plan-id ID] [--json]

    python ml/scripts/consolidate_source_decisions.py verify   --plan <plan or envelope> --expected-digest sha256:… [--ledger …] [--now …]
    python ml/scripts/consolidate_source_decisions.py approve  --plan <envelope> --approver <id> --role <role> --rationale "…" --out <slot> [--ledger …]
    python ml/scripts/consolidate_source_decisions.py finalize --plan <envelope> --approvals <dir> --signer <id> --out <file> [--ledger …]
    python ml/scripts/consolidate_source_decisions.py check-retry --ledger <ledger.json> [--registry <source-card-registry.json>] --card <card.json | dir>
    python ml/scripts/consolidate_source_decisions.py refused-uses --option <key> --purpose <purpose> --family <model family>

`consolidate` imports every card through the CC-11 validator (schema artifact
+ cross-field rules + idempotent registry), runs the automated checks, records
conflicting licence claims (narrower wins), routes to reviewer ROLES, proposes
one of the seven explicit decisions per (source, version) and emits the
NOT_APPROVED plan envelope, empty signature slots, coverage budget and
outreach packets. It DECIDES nothing and DOWNLOADS nothing. It refuses to run
without an explicit chain declaration: `--previous-ledger <ledger>` seeds the
retry index with every source that ledger held or rejected (a held source can
never come back as a fresh candidate), `--first-ledger` starts a new chain and
is refused when `<out>/source-decision-ledger.json` already exists — a ledger
is never silently overwritten with one that forgot its holds.

`verify` runs the CC-24 downloader's verifier (schema, pinned digest, HMAC
signature, signed approvals, validity window) plus the separation-of-duties
policy. The expected digest MUST come from the operator (`--expected-digest`,
handed over out of band at `finalize`): the envelope's own `pinnedDigest` is
never used as the expectation — a re-signed file would verify against
itself. `approve`, `finalize` and `verify` BIND the plan to its
source-decision ledger: `--ledger` defaults to `source-decision-ledger.json`
next to the plan, the ledger's digest must equal
`plan.sourceDecisionLedgerDigest` (inside the signed payload), and the routed
roles are the UNION of the envelope's `requiredApprovalRoles` and the ledger's
`reviewerRoles.requiredForThisPlan` — no ledger, another ledger or an empty
role set is a refusal, never "no roles required". `approve` signs ONE
approval with the program key exported in the reviewer's shell; `finalize`
assembles the signed approvals, signs the plan as the issuer and prints the
pinned digest. `check-retry` refuses a card that retries a HOLD / REJECTED
source under another URL — by bytes / asset location (`retry-of-held-source`)
or by authority + edition / title or host + title with re-fetched bytes
(`possible-retry-of-held-source`).

Exit codes: 0 = ok / verified; 1 = refused or at least one problem (the
report says which); 2 = usage, missing inputs (no ledger reachable, no chain
flag, a ledger about to be overwritten), or BLOCKED_REAL_ENV (no signing key
in the environment).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

# The acquisition package is imported FIRST on purpose: aivo_ml.corpus.source_cards
# depends on aivo_ml.acquisition.receipts while the acquisition package's own
# __init__ imports the CC-24 downloader, which imports source_cards back.
from aivo_ml.acquisition.plan_verification import (  # noqa: E402
    plan_digest,
    validate_plan_document,
)
from aivo_ml.corpus.decision_ledger.consolidate import (  # noqa: E402
    DiscoveryContext,
    consolidate,
    ledger_digest,
    write_bundle,
)
from aivo_ml.corpus.decision_ledger.dedup import (  # noqa: E402
    RetryIndex,
    hierarchy_relatives,
    parent_map,
)
from aivo_ml.corpus.decision_ledger.plan_builder import (  # noqa: E402
    DECISION_OPTIONS,
    PLAN_STATUS_APPROVED,
    PLAN_STATUS_NOT_APPROVED,
    draft_structural_issues,
    refused_uses,
    unwrap_plan,
)
from aivo_ml.corpus.decision_ledger.signatures import (  # noqa: E402
    LEDGER_KIND,
    ApprovalPolicyRefused,
    approve,
    assemble_signed_plan,
    forbidden_identities,
    ledger_binding_issues,
    required_roles_for,
    slot_issues,
    verify_signed_plan,
)
from aivo_ml.corpus.source_cards import (  # noqa: E402
    SchemaUnsupported,
    SourceCardLedger,
    load_card_schema,
    load_cards_from_path,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402

DEFAULT_MATRIX = "TRAINING_DATA_SOURCE_MATRIX.csv"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _load_json(path: str) -> Any:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _rel(path: Path) -> str:
    try:
        return path.resolve().relative_to(REPO_ROOT.resolve()).as_posix()
    except ValueError:
        return path.as_posix()


def _sha256_file(path: Path) -> str:
    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()


def _emit(payload: dict[str, Any], as_json: bool) -> None:
    if as_json:
        print(json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False))
        return
    for key, value in payload.items():
        if isinstance(value, (dict, list)):
            print(f"{key}: {json.dumps(value, sort_keys=True, ensure_ascii=False)[:2000]}")
        else:
            print(f"{key}: {value}")


LEDGER_FILE = "source-decision-ledger.json"


class LedgerBinding:
    """The source-decision ledger a plan is BOUND to, resolved and checked.

    ``--ledger`` or, by default, ``source-decision-ledger.json`` next to the
    plan. ``missing`` is set when no file is reachable (a usage error, exit
    2); ``issues`` lists why the ledger offered is not the plan's
    (``ledger:digest-mismatch`` — the anchor is ``plan.sourceDecisionLedgerDigest``
    inside the signed payload) or why the role set is unusable
    (``policy:required-roles-empty``). Never fails open: without a bound
    ledger the routed roles are NOT ``[]`` — the command is refused.
    """

    def __init__(self, plan_arg: str, ledger_arg: str | None, doc: Mapping[str, Any]) -> None:
        self.path = Path(ledger_arg) if ledger_arg else Path(plan_arg).parent / LEDGER_FILE
        self.explicit = ledger_arg is not None
        self.ledger: dict[str, Any] | None = None
        self.missing = not self.path.is_file()
        self.issues: list[str] = []
        plan = unwrap_plan(doc)
        if not self.missing:
            loaded = _load_json(str(self.path))
            self.ledger = loaded if isinstance(loaded, dict) else {"kind": type(loaded).__name__}
        self.issues.extend(ledger_binding_issues(plan, self.ledger))
        self.roles = list(required_roles_for(doc, self.ledger if not self.issues else None))
        if not self.roles:
            self.issues.append(
                "policy:required-roles-empty (no routed reviewer seats: a bound ledger must name "
                "reviewerRoles.requiredForThisPlan)"
            )

    def report(self) -> dict[str, Any]:
        return {
            "ledger": str(self.path),
            "ledgerSource": "--ledger"
            if self.explicit
            else f"default: {LEDGER_FILE} next to the plan",
            "ledgerDigest": ledger_digest(self.ledger) if self.ledger is not None else None,
            "ledgerBound": not self.issues,
            "ledgerIssues": list(self.issues),
            "requiredRoles": list(self.roles),
            "requiredRolesSource": "union(envelope.requiredApprovalRoles, ledger.reviewerRoles.requiredForThisPlan)",
        }

    def refuse_if_unbound(self, command: str) -> int | None:
        """Print the refusal and return the exit code, or ``None`` when bound."""
        if self.missing:
            print(
                f"REFUSED: no {LEDGER_FILE} at {self.path}; {command} binds the plan to the ledger it "
                "was drafted from — pass --ledger <that ledger>. Nothing was written.",
                file=sys.stderr,
            )
            return 2
        if self.issues:
            print(
                f"REFUSED: the ledger at {self.path} is not the plan's: "
                + "; ".join(self.issues)
                + ". Nothing was written.",
                file=sys.stderr,
            )
            return 1
        return None


def cmd_consolidate(args: argparse.Namespace) -> int:
    now = args.now or _now()
    matrix = args.matrix
    if matrix is None:
        candidate = REPO_ROOT / DEFAULT_MATRIX
        matrix = str(candidate) if candidate.exists() else None
    ctx = DiscoveryContext.load(args.discovery_root, matrix, repo_root=REPO_ROOT)
    previous: dict[str, Any] | None = None
    previous_ref: dict[str, str] | None = None
    existing = Path(args.out) / LEDGER_FILE
    if args.previous_ledger:
        prev_path = Path(args.previous_ledger)
        previous = _load_json(str(prev_path))
        if not isinstance(previous, dict) or previous.get("kind") != LEDGER_KIND:
            print(f"REFUSED: {prev_path} is not a source-decision ledger", file=sys.stderr)
            return 2
        previous_ref = {"path": _rel(prev_path), "sha256": _sha256_file(prev_path)}
        if existing.is_file() and _sha256_file(existing) != previous_ref["sha256"]:
            # the ledger about to be overwritten is not the one being chained from:
            # its holds would vanish from the chain
            print(
                f"REFUSED: {existing} exists and is not the ledger passed as --previous-ledger "
                f"({_sha256_file(existing)} != {previous_ref['sha256']}); chain from the ledger "
                "you are about to overwrite, or write to another --out. Nothing was written.",
                file=sys.stderr,
            )
            return 2
    elif existing.is_file():
        # --first-ledger over an existing ledger: every source it held or rejected
        # would silently stop seeding the retry index
        print(
            f"REFUSED: a ledger already exists at {existing}; --first-ledger starts a NEW chain "
            f"and cannot overwrite it. Pass --previous-ledger {existing} (or move it away "
            "deliberately). Nothing was written.",
            file=sys.stderr,
        )
        return 2
    try:
        result = consolidate(
            [Path(p).resolve() for p in args.cards],
            now=now,
            context=ctx,
            base_sha=args.base_sha or "",
            plan_id=args.plan_id,
            validity_days=args.validity_days,
            require_pinned=not args.allow_unpinned,
            repo_root=REPO_ROOT,
            previous_ledger=previous,
            previous_ledger_ref=previous_ref,
        )
    except ValueError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 1
    digests = write_bundle(result, args.out, args.base_sha or "")
    payload = {
        "command": "consolidate",
        "nowIso": now,
        "out": str(args.out),
        "sourceDecisionLedgerDigest": result.ledger_digest,
        "registryDigest": result.registry.digest(),
        "planStatus": (result.envelope or {}).get("status", "NO_PLAN"),
        "planPayloadDigest": (result.envelope or {}).get("planPayloadDigest"),
        "pinnedDigest": None,
        "requiredApprovalRoles": list(result.required_roles),
        "chainMode": result.ledger["inputs"]["chainMode"],
        "previousLedger": result.ledger["inputs"]["previousLedger"],
        "summary": result.summary,
        "files": digests,
    }
    _emit(payload, args.json)
    return 0 if result.summary.get("cardsRejected", 0) == 0 else 1


def cmd_verify(args: argparse.Namespace) -> int:
    doc = _load_json(args.plan)
    binding = LedgerBinding(args.plan, args.ledger, doc)
    plan = unwrap_plan(doc)
    envelope_status = doc.get("status") if doc.get("kind") == "acquisition-plan-envelope" else None
    envelope_pin = doc.get("pinnedDigest") if envelope_status else None
    # The expectation comes from the operator, never from the file under test:
    # a document that carries its own "pinned" digest would verify against itself.
    expected = args.expected_digest or None
    now = args.now or _now()
    keyring = keyring_from_env()
    forbidden = forbidden_identities(binding.ledger if not binding.issues else None, plan)
    issues = verify_signed_plan(plan, expected, now, keyring, binding.roles, forbidden)
    # the ledger binding is refused in the same report (exit 1): a plan whose
    # ledger is missing, swapped or seat-less is never "verified with no roles"
    for problem in reversed(binding.issues):
        if binding.missing and problem.startswith("ledger:missing"):
            continue  # reported below with the path that was looked up
        issues.insert(0, problem)
    if binding.missing:
        issues.insert(0, f"ledger:missing:{binding.path} (pass --ledger <the plan's ledger>)")
    if expected is None:
        issues.insert(
            0,
            "pin:expected-digest-not-supplied (pass the pinned digest you were handed out of band "
            "via --expected-digest; the envelope's own pinnedDigest is never the expectation)",
        )
    if envelope_status == PLAN_STATUS_NOT_APPROVED:
        issues.insert(0, "envelope:status-NOT_APPROVED")
    issues = list(dict.fromkeys(issues))
    computed = plan_digest(plan)
    payload = {
        "command": "verify",
        "plan": args.plan,
        "planId": plan.get("planId"),
        "envelopeStatus": envelope_status,
        "expectedDigest": expected,
        "pinSource": "out-of-band:--expected-digest" if expected else "none",
        "envelopePinnedDigest": envelope_pin,
        "envelopePinMatchesExpected": (
            (envelope_pin == expected) if expected and envelope_pin else None
        ),
        "computedDigest": computed,
        "planLedgerDigest": plan.get("sourceDecisionLedgerDigest"),
        "keyringPresent": keyring is not None,
        **binding.report(),
        "issues": issues,
        "verdict": "VERIFIED" if not issues else "REFUSED",
    }
    _emit(payload, args.json)
    return 0 if not issues else 1


def cmd_approve(args: argparse.Namespace) -> int:
    doc = _load_json(args.plan)
    plan = unwrap_plan(doc)
    binding = LedgerBinding(args.plan, args.ledger, doc)
    refused_code = binding.refuse_if_unbound("approve")
    if refused_code is not None:
        return refused_code
    forbidden = forbidden_identities(binding.ledger, plan)
    structural = draft_structural_issues(plan)
    if structural:
        print(
            "REFUSED: plan is not structurally valid: " + "; ".join(structural[:10]),
            file=sys.stderr,
        )
        return 1
    keyring = keyring_from_env()
    if keyring is None:
        print(
            "BLOCKED_REAL_ENV: no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment. An approval is a "
            "signature; export the key in YOUR shell and re-run. Nothing was written.",
            file=sys.stderr,
        )
        return 2
    print("You are about to SIGN an acquisition-plan approval in your name:\n")
    print(f"  plan id    : {plan.get('planId')}")
    print(f"  entries    : {len(plan.get('entries') or [])}")
    print(f"  approver   : {args.approver}")
    print(f"  role       : {args.role}")
    print(f"  rationale  : {args.rationale}\n")
    if not args.yes:
        try:
            if input("Type 'approve' to confirm: ").strip().lower() != "approve":
                print("REFUSED: not confirmed.", file=sys.stderr)
                return 1
        except EOFError:
            print(
                "REFUSED: no TTY to confirm on; re-run with --yes if you intend to sign.",
                file=sys.stderr,
            )
            return 1
    try:
        approval = approve(
            plan, args.approver, args.role, args.now or _now(), args.rationale, keyring, forbidden
        )
    except ApprovalPolicyRefused as exc:
        print("REFUSED: " + "; ".join(exc.issues), file=sys.stderr)
        return 1
    out = Path(args.out)
    if out.exists():
        existing = _load_json(str(out))
        if isinstance(existing, dict) and existing.get("signature") is not None:
            print(
                f"REFUSED: {out} already carries a signature — refusing to overwrite.",
                file=sys.stderr,
            )
            return 1
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(approval, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"signed approval -> {out}")
    return 0


def cmd_finalize(args: argparse.Namespace) -> int:
    doc = _load_json(args.plan)
    plan = unwrap_plan(doc)
    binding = LedgerBinding(args.plan, args.ledger, doc)
    refused_code = binding.refuse_if_unbound("finalize")
    if refused_code is not None:
        return refused_code
    roles = binding.roles
    forbidden = forbidden_identities(binding.ledger, plan)
    approvals: list[dict[str, Any]] = []
    refused: list[str] = []
    for path in sorted(Path(args.approvals).glob("*.json")):
        slot = _load_json(str(path))
        problems = slot_issues(slot, plan) if isinstance(slot, dict) else ["slot:not-an-object"]
        if problems:
            refused.append(f"{path.name}: {'; '.join(problems)}")
            continue
        approvals.append(slot)
    keyring = keyring_from_env()
    if keyring is None:
        print(
            "BLOCKED_REAL_ENV: no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment; the plan signature fails closed.",
            file=sys.stderr,
        )
        return 2
    now = args.now or _now()
    try:
        signed, digest = assemble_signed_plan(
            plan, approvals, args.signer, keyring, now, roles, forbidden
        )
    except ApprovalPolicyRefused as exc:
        print("REFUSED: " + "; ".join([*exc.issues, *refused]), file=sys.stderr)
        return 1
    issues = verify_signed_plan(signed, digest, now, keyring, roles, forbidden)
    if issues:
        print("REFUSED: signed plan does not verify: " + "; ".join(issues), file=sys.stderr)
        return 1
    envelope = dict(doc) if doc.get("kind") == "acquisition-plan-envelope" else {}
    envelope.update(
        {
            "status": PLAN_STATUS_APPROVED,
            "statusReason": f"{len(approvals)} signed approvals attached; plan signed by {args.signer}; pinned digest emitted",
            "pinnedDigest": digest,
            "planPayloadDigest": digest,
            "finalizedAtUtc": now,
            "structuralIssues": validate_plan_document(signed),
            "plan": signed,
        }
    )
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(envelope, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    payload = {
        "command": "finalize",
        "out": str(out),
        "pinnedDigest": digest,
        "approvals": len(approvals),
        "ignoredSlots": refused,
        **binding.report(),
        "verdict": "VERIFIED",
    }
    _emit(payload, args.json)
    return 0


def cmd_check_retry(args: argparse.Namespace) -> int:
    ledger = _load_json(args.ledger)
    ledger_rows = list(ledger.get("rows") or [])
    if args.registry:
        registry = SourceCardLedger.load(args.registry, load_card_schema())
        cards = {
            f"{row['registry']['sourceId']}@{row['registry']['version']}": row["card"]
            for row in registry.to_dict()["revisions"]
        }
        index = RetryIndex.from_ledger_rows(ledger_rows, cards)
        index_basis = "fingerprints recomputed from the registry's cards"
    else:
        index = RetryIndex.from_recorded_rows(ledger_rows)
        index_basis = "fingerprints as recorded on the ledger rows (retryIdentity)"
    parents = parent_map(ledger_rows)
    rows: list[dict[str, Any]] = []
    refused = 0
    for file, card in load_cards_from_path(args.card):
        if not isinstance(card, dict) or "__unparseable__" in card:
            rows.append({"file": str(file), "outcome": "refused", "issues": ["json:unparseable"]})
            refused += 1
            continue
        sid = str(card.get("sourceId") or "")
        # the card's own declared parent (a legitimate new child of a held
        # collection is governed by the chain, not the retry rule)
        local_parents = dict(parents)
        if sid:
            local_parents[sid] = str(card["parentSourceId"]) if card.get("parentSourceId") else None
        relatives = hierarchy_relatives(sid, local_parents) if sid else set()
        matches = index.matches(card, exclude=relatives)
        issues = list(dict.fromkeys(m.issue for m in matches))
        rows.append(
            {
                "file": str(file),
                "sourceId": card.get("sourceId"),
                "version": card.get("version"),
                "outcome": "refused" if issues else "not-a-retry",
                "issues": issues,
                "matches": [m.to_dict() for m in matches],
                "relativesExcluded": sorted(relatives - {sid}),
            }
        )
        refused += 1 if issues else 0
    _emit(
        {
            "command": "check-retry",
            "heldSources": len(index.classifications),
            "indexBasis": index_basis,
            "fingerprintKinds": {
                "hard": index.to_dict()["hardFingerprintKinds"],
                "soft": index.to_dict()["softFingerprintKinds"],
            },
            "cards": rows,
            "summary": {"refused": refused, "ok": len(rows) - refused},
        },
        args.json,
    )
    return 0 if refused == 0 else 1


def cmd_refused_uses(args: argparse.Namespace) -> int:
    issues = refused_uses(args.option, args.purpose, args.family)
    _emit(
        {
            "command": "refused-uses",
            "option": args.option,
            "purpose": args.purpose,
            "family": args.family,
            "permitted": not issues,
            "issues": issues,
            "options": sorted(DECISION_OPTIONS),
        },
        args.json,
    )
    return 0 if not issues else 1


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    ap.add_argument("--now", help="RFC3339 instant for date-sensitive checks (default: now)")
    sub = ap.add_subparsers(dest="command", required=True)

    c = sub.add_parser(
        "consolidate",
        help="import every card through the CC-11 validator and emit the ledger + NOT_APPROVED plan",
    )
    c.add_argument(
        "--cards", action="append", required=True, help="card file or directory (repeatable)"
    )
    c.add_argument("--out", required=True)
    c.add_argument(
        "--discovery-root", default=str(REPO_ROOT / "docs" / "aivo-model-program" / "evidence")
    )
    c.add_argument(
        "--matrix", help="TRAINING_DATA_SOURCE_MATRIX.csv (default: repo root if present)"
    )
    c.add_argument("--base-sha", default="")
    c.add_argument("--plan-id")
    c.add_argument("--validity-days", type=int, default=90)
    c.add_argument(
        "--allow-unpinned",
        action="store_true",
        help="admit assets whose bytes were not fingerprinted at discovery (tests only)",
    )
    chain = c.add_mutually_exclusive_group(required=True)
    chain.add_argument(
        "--previous-ledger",
        help="the last committed source-decision-ledger.json: every source it held or rejected "
        "seeds the retry index (a held source cannot come back as a fresh candidate); refused "
        "when <out>/source-decision-ledger.json exists and is a different ledger",
    )
    chain.add_argument(
        "--first-ledger",
        action="store_true",
        help="start a NEW chain with no predecessor (inputs.chainMode = first-ledger); refused "
        "when <out>/source-decision-ledger.json already exists",
    )
    c.set_defaults(func=cmd_consolidate)

    ledger_help = (
        "the source-decision ledger the plan was drafted from (default: "
        f"{LEDGER_FILE} next to --plan); its digest must equal plan.sourceDecisionLedgerDigest "
        "and it names the routed roles — no ledger / another ledger is a refusal"
    )
    v = sub.add_parser("verify", help="CC-24 verification + separation-of-duties policy")
    v.add_argument("--plan", required=True)
    v.add_argument(
        "--expected-digest",
        help="the pinned digest handed over out of band at finalize; without it the verdict is "
        "REFUSED (the envelope's own pinnedDigest is never used as the expectation)",
    )
    v.add_argument("--ledger", help=ledger_help)
    v.set_defaults(func=cmd_verify)

    a = sub.add_parser("approve", help="sign ONE approval with the key exported in YOUR shell")
    a.add_argument("--plan", required=True)
    a.add_argument("--approver", required=True, help="opaque reviewer id (never an e-mail)")
    a.add_argument("--role", required=True)
    a.add_argument("--rationale", required=True)
    a.add_argument("--out", required=True)
    a.add_argument("--ledger", help=ledger_help)
    a.add_argument("--yes", action="store_true")
    a.set_defaults(func=cmd_approve)

    f = sub.add_parser(
        "finalize", help="attach signed approvals, sign the plan as issuer, print the pinned digest"
    )
    f.add_argument("--plan", required=True)
    f.add_argument("--approvals", required=True, help="directory of signed approval files")
    f.add_argument("--signer", required=True)
    f.add_argument("--out", required=True)
    f.add_argument("--ledger", help=ledger_help)
    f.set_defaults(func=cmd_finalize)

    r = sub.add_parser(
        "check-retry", help="refuse a card that retries a HOLD / REJECTED source under another URL"
    )
    r.add_argument("--ledger", required=True, help="source-decision-ledger.json")
    r.add_argument(
        "--registry",
        help="source-card-registry.json — recompute fingerprints from the cards instead of "
        "using the ledger rows' recorded retryIdentity",
    )
    r.add_argument("--card", required=True)
    r.set_defaults(func=cmd_check_retry)

    u = sub.add_parser(
        "refused-uses", help="may <family> use a source decided <option> for <purpose>?"
    )
    u.add_argument("--option", required=True)
    u.add_argument("--purpose", required=True)
    u.add_argument("--family", required=True)
    u.set_defaults(func=cmd_refused_uses)

    args = ap.parse_args(argv)
    try:
        return int(args.func(args))
    except FileNotFoundError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2
    except SchemaUnsupported as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
